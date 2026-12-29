// Objetivo: implementar listado paginado de conversaciones sin inventar estados.
package api

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/jad21/codex-remote/internal/protocol/dynamic"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

var threadSummaryFields = []string{"id", "name", "preview", "forkedFromId", "cwd", "model", "ephemeral", "recencyAt", "updatedAt", "createdAt", "status"}

func (s service) threadList(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.ThreadListRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		status := http.StatusBadRequest
		if err == errProtoContentType {
			status = http.StatusUnsupportedMediaType
		} else if err == errProtoTooLarge {
			status = http.StatusRequestEntityTooLarge
		}
		responseError(w, status, "Invalid conversation list request")
		return
	}
	var cursorText *string
	if request.Cursor != nil {
		if *request.Cursor == "" || len(*request.Cursor) > 16384 {
			responseError(w, http.StatusBadRequest, "Invalid conversation list request")
			return
		}
		cursorText = request.Cursor
	}
	cursor := json.RawMessage("null")
	if cursorText != nil {
		encoded, _ := json.Marshal(*cursorText)
		cursor = encoded
	}
	params := map[string]any{"limit": 50, "sourceKinds": []string{"cli", "vscode", "appServer"}, "sortKey": "recency_at", "sortDirection": "desc", "cursor": cursor}
	ctx, cancel := requestContext(r, 20*time.Second)
	defer cancel()
	result, err := s.call(ctx, "codex_web_threads", "thread/list", params)
	if err != nil {
		if ctx.Err() != nil {
			responseError(w, http.StatusGatewayTimeout, "Conversation list timed out. Try again.")
		} else {
			responseError(w, http.StatusBadGateway, "Could not load conversations. Try again.")
		}
		return
	}
	page, err := parsePage(result, cursorText)
	if err != nil || len(page.Data) > 50 {
		responseError(w, http.StatusBadGateway, "Could not load conversations. Try again.")
		return
	}
	summaries := make([]map[string]json.RawMessage, 0, len(page.Data))
	for _, raw := range page.Data {
		var record map[string]json.RawMessage
		if json.Unmarshal(raw, &record) != nil {
			responseError(w, http.StatusBadGateway, "Could not load conversations. Try again.")
			return
		}
		var id string
		if json.Unmarshal(record["id"], &id) != nil || id == "" {
			responseError(w, http.StatusBadGateway, "Could not load conversations. Try again.")
			return
		}
		summary := make(map[string]json.RawMessage)
		for _, key := range threadSummaryFields {
			if value, ok := record[key]; ok {
				summary[key] = value
			}
		}
		summaries = append(summaries, summary)
	}
	response := &protocol.ThreadListResponse{Data: make([]*protocol.JsonValue, 0, len(summaries))}
	for _, summary := range summaries {
		encoded, marshalErr := json.Marshal(summary)
		if marshalErr != nil {
			responseError(w, http.StatusBadGateway, "Could not load conversations. Try again.")
			return
		}
		value, conversionErr := dynamic.FromJSON(encoded)
		if conversionErr != nil {
			responseError(w, http.StatusBadGateway, "Could not load conversations. Try again.")
			return
		}
		response.Data = append(response.Data, value)
	}
	if page.NextCursor != nil {
		response.NextCursor = page.NextCursor
	}
	_ = writeProtoResponse(w, http.StatusOK, response)
}

type dataPage struct {
	Data       []json.RawMessage `json:"data"`
	NextCursor *string           `json:"nextCursor"`
}

func parsePage(raw json.RawMessage, previous *string) (dataPage, error) {
	var page dataPage
	if err := json.Unmarshal(raw, &page); err != nil || page.Data == nil {
		return dataPage{}, errInvalidPage
	}
	if page.NextCursor != nil && (*page.NextCursor == "" || (previous != nil && *page.NextCursor == *previous)) {
		return dataPage{}, errInvalidPage
	}
	if len(page.Data) == 0 && page.NextCursor != nil {
		return dataPage{}, errInvalidPage
	}
	return page, nil
}

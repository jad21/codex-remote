// Objetivo: implementar listado paginado de conversaciones sin inventar estados.
package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"time"
)

var threadSummaryFields = []string{"id", "name", "preview", "forkedFromId", "cwd", "model", "ephemeral", "recencyAt", "updatedAt", "createdAt", "status"}

func (s service) threadList(w http.ResponseWriter, r *http.Request) {
	body, err := readObject(w, r)
	if err != nil {
		responseError(w, http.StatusBadRequest, "Invalid conversation list request")
		return
	}
	cursor := json.RawMessage("null")
	if value, exists := body["cursor"]; exists {
		if !bytes.Equal(bytes.TrimSpace(value), []byte("null")) {
			var text string
			if json.Unmarshal(value, &text) != nil || text == "" || len(text) > 16384 {
				responseError(w, http.StatusBadRequest, "Invalid conversation list request")
				return
			}
			cursor = value
		}
	}
	var cursorText *string
	if string(cursor) != "null" {
		var text string
		_ = json.Unmarshal(cursor, &text)
		cursorText = &text
	}
	params := map[string]any{"limit": 50, "sourceKinds": []string{"cli", "vscode", "appServer"}, "sortKey": "recency_at", "sortDirection": "desc", "cursor": json.RawMessage(cursor)}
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
	w.Header().Set("Vary", "Accept-Encoding")
	writeJSON(w, http.StatusOK, map[string]any{"data": summaries, "nextCursor": page.NextCursor})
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

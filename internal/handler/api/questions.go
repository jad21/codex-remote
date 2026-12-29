// Objetivo: proyectar estado pendiente sin cargar historial completo al navegador.
package api

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

func (s service) threadQuestions(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.ThreadQuestionsRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		status := http.StatusBadRequest
		if err == errProtoContentType {
			status = http.StatusUnsupportedMediaType
		} else if err == errProtoTooLarge {
			status = http.StatusRequestEntityTooLarge
		}
		responseError(w, status, "Invalid question status request")
		return
	}
	threadID := request.GetThreadId()
	if threadID == "" {
		responseError(w, http.StatusBadRequest, "Invalid question status request")
		return
	}
	ctx, cancel := requestContext(r, 15*time.Second)
	defer cancel()
	result, err := s.pendingQuestions(ctx, threadID)
	if err != nil {
		if ctx.Err() != nil {
			responseError(w, http.StatusGatewayTimeout, "Question status timed out")
		} else {
			responseError(w, http.StatusBadGateway, "Could not load question status")
		}
		return
	}
	response := &protocol.ThreadQuestionsResponse{ThreadId: threadID}
	if value, ok := result["turnId"].(string); ok {
		response.TurnId = &value
	}
	response.Pending, _ = result["pending"].(bool)
	_ = writeProtoResponse(w, http.StatusOK, response)
}

func (s service) pendingQuestions(ctx context.Context, threadID string) (map[string]any, error) {
	return readPendingQuestions(ctx, func(method string, params any) (json.RawMessage, error) {
		return s.call(ctx, "codex_web_questions", method, params)
	}, threadID)
}

func readPendingQuestions(ctx context.Context, rpc func(string, any) (json.RawMessage, error), threadID string) (map[string]any, error) {
	turns, err := rpc("thread/turns/list", map[string]any{"threadId": threadID, "itemsView": "notLoaded", "sortDirection": "desc", "limit": 1, "cursor": nil})
	if err != nil {
		return nil, err
	}
	page, err := parsePage(turns, nil)
	if err != nil {
		return nil, err
	}
	var turn map[string]json.RawMessage
	if len(page.Data) > 0 {
		if err := json.Unmarshal(page.Data[0], &turn); err != nil {
			return nil, errInvalidPage
		}
	}
	result := map[string]any{"threadId": threadID, "turnId": nil, "pending": false}
	if turn == nil {
		return result, nil
	}
	var turnID, status string
	if json.Unmarshal(turn["id"], &turnID) != nil || turnID == "" {
		return nil, errInvalidPage
	}
	// Missing or non-string status is non-pending, matching the Python contract.
	_ = json.Unmarshal(turn["status"], &status)
	result["turnId"] = turnID
	if status != "inProgress" {
		return result, nil
	}
	var cursor *string
	seen := map[string]struct{}{}
	for {
		rowsRaw, err := rpc("thread/items/list", map[string]any{"threadId": threadID, "turnId": turnID, "sortDirection": "desc", "limit": 1, "cursor": cursor})
		if err != nil {
			return nil, err
		}
		page, err := parsePage(rowsRaw, cursor)
		if err != nil {
			return nil, err
		}
		for _, raw := range page.Data {
			var row map[string]json.RawMessage
			if json.Unmarshal(raw, &row) != nil {
				return nil, errInvalidPage
			}
			var rowTurn string
			if json.Unmarshal(row["turnId"], &rowTurn) != nil || rowTurn != turnID {
				return nil, errInvalidPage
			}
			var item map[string]json.RawMessage
			if json.Unmarshal(row["item"], &item) != nil || item == nil {
				return nil, errInvalidPage
			}
			var kind string
			_ = json.Unmarshal(item["type"], &kind)
			if kind == "userMessage" {
				return result, nil
			}
			if kind == "agentMessage" {
				var questions []json.RawMessage
				if rawQuestions := item["questions"]; len(rawQuestions) > 0 && json.Unmarshal(rawQuestions, &questions) == nil && len(questions) > 0 {
					result["pending"] = true
					return result, nil
				}
				var phase string
				_ = json.Unmarshal(item["phase"], &phase)
				if phase == "final_answer" {
					return result, nil
				}
			}
		}
		if page.NextCursor == nil {
			return result, nil
		}
		if _, exists := seen[*page.NextCursor]; exists {
			return nil, errInvalidPage
		}
		seen[*page.NextCursor] = struct{}{}
		cursor = page.NextCursor
	}
}

// Objetivo: validar y conservar cursores de continuación del historial.
package api

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
)

type historyTurn struct {
	ID          string          `json:"id"`
	Status      string          `json:"status"`
	StartedAt   json.RawMessage `json:"startedAt,omitempty"`
	CompletedAt json.RawMessage `json:"completedAt,omitempty"`
	DurationMS  json.RawMessage `json:"durationMs,omitempty"`
	Model       json.RawMessage `json:"model,omitempty"`
}

type historyCursor struct {
	ThreadID   string       `json:"threadId"`
	Turn       *historyTurn `json:"turn"`
	TurnCursor *string      `json:"turnCursor"`
	Stage      string       `json:"stage"`
	ItemCursor *string      `json:"itemCursor"`
	Offset     int          `json:"offset"`
	Digest     string       `json:"digest,omitempty"`
}

func decodeHistoryCursor(encoded, threadID string) (*historyCursor, error) {
	if encoded == "" {
		return &historyCursor{ThreadID: threadID, Stage: "turn"}, nil
	}
	if len(encoded) > 16384 {
		return nil, errors.New("cursor too large")
	}
	raw, err := base64.URLEncoding.DecodeString(encoded)
	if err != nil {
		raw, err = base64.RawURLEncoding.DecodeString(encoded)
	}
	if err != nil {
		return nil, err
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(raw, &fields) != nil {
		return nil, errInvalidPage
	}
	for _, key := range []string{"threadId", "turn", "turnCursor", "stage", "itemCursor", "offset"} {
		if _, ok := fields[key]; !ok {
			return nil, errInvalidPage
		}
	}
	var cursor historyCursor
	if json.Unmarshal(raw, &cursor) != nil || cursor.ThreadID != threadID || cursor.Offset < 0 || (cursor.Stage != "turn" && cursor.Stage != "items") {
		return nil, errInvalidPage
	}
	if cursor.Turn == nil && (cursor.Stage != "turn" || cursor.Offset != 0) {
		return nil, errInvalidPage
	}
	if cursor.Turn != nil && (cursor.Turn.ID == "" || cursor.Turn.Status == "") {
		return nil, errInvalidPage
	}
	if cursor.Offset > 0 && cursor.Digest == "" {
		return nil, errInvalidPage
	}
	return &cursor, nil
}

func encodeHistoryCursor(cursor *historyCursor) string {
	if cursor == nil {
		return ""
	}
	encoded, err := json.Marshal(cursor)
	if err != nil {
		return ""
	}
	var normalized bytes.Buffer
	if err := appendCanonicalJSON(&normalized, encoded); err != nil {
		return ""
	}
	data := normalized.Bytes()
	return base64.URLEncoding.EncodeToString(data)
}

func copyCursor(cursor *historyCursor) *historyCursor {
	if cursor == nil {
		return nil
	}
	copied := *cursor
	if cursor.TurnCursor != nil {
		value := *cursor.TurnCursor
		copied.TurnCursor = &value
	}
	if cursor.ItemCursor != nil {
		value := *cursor.ItemCursor
		copied.ItemCursor = &value
	}
	if cursor.Turn != nil {
		turn := *cursor.Turn
		copied.Turn = &turn
	}
	return &copied
}

func parseHistoryTurn(raw json.RawMessage) (*historyTurn, error) {
	var source map[string]json.RawMessage
	if json.Unmarshal(raw, &source) != nil {
		return nil, errInvalidPage
	}
	var turn historyTurn
	if json.Unmarshal(source["id"], &turn.ID) != nil || turn.ID == "" || json.Unmarshal(source["status"], &turn.Status) != nil || turn.Status == "" {
		return nil, errInvalidPage
	}
	turn.StartedAt = source["startedAt"]
	turn.CompletedAt = source["completedAt"]
	turn.DurationMS = source["durationMs"]
	turn.Model = source["model"]
	return &turn, nil
}

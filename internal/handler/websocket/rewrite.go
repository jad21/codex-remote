// Objetivo: conservar las transformaciones JSON-RPC locales sin cambiar métodos ajenos.
package websocket

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"math/big"
	"strings"
	"unicode/utf8"
)

// InterruptAudit records only the validated identifiers and source for a stop action.
type InterruptAudit struct {
	RequestID                any
	RequestKey               string
	ThreadID, TurnID, Source string
}

// RewriteClientPayload injects local instructions and removes private interrupt metadata.
func RewriteClientPayload(raw []byte, instructions string) ([]byte, *InterruptAudit, bool, error) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var payload map[string]any
	if err := decoder.Decode(&payload); err != nil {
		return nil, nil, false, err
	}
	if payload == nil {
		return nil, nil, false, errors.New("client message must be an object")
	}
	if err := decoder.Decode(new(any)); err == nil {
		return nil, nil, false, errors.New("client message must contain one JSON value")
	} else if !errors.Is(err, io.EOF) {
		return nil, nil, false, err
	}
	method, _ := payload["method"].(string)
	if method == "turn/interrupt" {
		delete(payload, "_codexWebAudit")
		audit := makeInterruptAudit(raw, payload)
		encoded, err := json.Marshal(payload)
		return encoded, audit, true, err
	}
	if instructions == "" || (method != "thread/start" && method != "thread/resume" && method != "thread/fork") {
		return raw, nil, false, nil
	}
	params, ok := payload["params"].(map[string]any)
	if !ok {
		return raw, nil, false, nil
	}
	existing, present := params["developerInstructions"]
	current := ""
	if present {
		var valid bool
		current, valid = existing.(string)
		if !valid {
			return raw, nil, false, nil
		}
	}
	parts := make([]string, 0, 2)
	if strings.TrimSpace(current) != "" {
		parts = append(parts, strings.TrimSpace(current))
	}
	if strings.TrimSpace(instructions) != "" {
		parts = append(parts, strings.TrimSpace(instructions))
	}
	params["developerInstructions"] = strings.Join(parts, "\n\n")
	encoded, err := json.Marshal(payload)
	return encoded, nil, true, err
}

func makeInterruptAudit(raw []byte, payload map[string]any) *InterruptAudit {
	var original map[string]any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	_ = decoder.Decode(&original)
	id, key := interruptRequestID(original["id"])
	params, _ := payload["params"].(map[string]any)
	if params == nil {
		params = map[string]any{}
	}
	source := "unattributed_client"
	if metadata, ok := original["_codexWebAudit"].(map[string]any); ok {
		if candidate, ok := metadata["source"].(string); ok && candidate == "composer_stop_button" {
			source = candidate
		}
	}
	return &InterruptAudit{RequestID: id, RequestKey: key, ThreadID: auditString(params["threadId"]), TurnID: auditString(params["turnId"]), Source: source}
}

func interruptRequestID(value any) (any, string) {
	switch id := value.(type) {
	case json.Number:
		if strings.ContainsAny(id.String(), ".eE") {
			return nil, ""
		}
		integer, ok := new(big.Int).SetString(id.String(), 10)
		if !ok {
			return nil, ""
		}
		canonical := integer.String()
		return json.Number(canonical), "number:" + canonical
	case string:
		if auditIdentifier(id) {
			return id, "string:" + id
		}
	}
	return nil, ""
}

func interruptResponseKey(raw json.RawMessage) string {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var value any
	if decoder.Decode(&value) != nil {
		return ""
	}
	_, key := interruptRequestID(value)
	return key
}

func auditIdentifier(value string) bool {
	return value != "" && utf8.RuneCountInString(value) <= 256
}

func auditString(value any) string {
	text, ok := value.(string)
	if !ok || !auditIdentifier(text) {
		return ""
	}
	return text
}

// Package websocket translates browser Protobuf envelopes to daemon JSON-RPC.
package websocket

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jad21/codex-remote/internal/protocol/dynamic"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

var errEnvelope = errors.New("invalid WebSocket JSON-RPC envelope")

// FromJSON wraps one daemon-compatible JSON-RPC payload without rounding values.
func FromJSON(input []byte) (*protocol.WebSocketEnvelope, error) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(input, &fields); err != nil || fields == nil {
		return nil, errEnvelope
	}
	if len(fields) == 0 {
		return nil, errEnvelope
	}
	var envelope protocol.WebSocketEnvelope
	envelope.Version = 1
	id, hasID := fields["id"]
	method, hasMethod := fields["method"]
	result, hasResult := fields["result"]
	errRaw, hasError := fields["error"]
	params, hasParams := fields["params"]
	audit, hasAudit := fields["_codexWebAudit"]
	if hasMethod {
		var name string
		if json.Unmarshal(method, &name) != nil || name == "" {
			return nil, errEnvelope
		}
		var value *protocol.JsonValue
		var err error
		if hasParams {
			value, err = dynamic.FromJSON(params)
			if err != nil {
				return nil, fmt.Errorf("invalid params: %w", err)
			}
		}
		if hasID {
			idValue, err := dynamic.FromJSON(id)
			if err != nil {
				return nil, fmt.Errorf("invalid id: %w", err)
			}
			id := rpcID(idValue)
			if id == nil {
				return nil, errEnvelope
			}
			request := &protocol.RpcRequest{Id: id, Method: name, Params: value}
			if hasAudit {
				request.AuditMetadata, err = dynamic.FromJSON(audit)
				if err != nil {
					return nil, fmt.Errorf("invalid audit metadata: %w", err)
				}
			}
			envelope.Payload = &protocol.WebSocketEnvelope_Request{Request: request}
		} else {
			envelope.Payload = &protocol.WebSocketEnvelope_Notification{Notification: &protocol.RpcNotification{Method: name, Params: value}}
		}
		return &envelope, nil
	}
	if !hasID || (hasResult == hasError) || hasParams {
		return nil, errEnvelope
	}
	idValue, err := dynamic.FromJSON(id)
	if err != nil {
		return nil, fmt.Errorf("invalid id: %w", err)
	}
	rpcIdentifier := rpcID(idValue)
	if rpcIdentifier == nil {
		return nil, errEnvelope
	}
	response := &protocol.RpcResponse{Id: rpcIdentifier}
	if hasResult {
		value, err := dynamic.FromJSON(result)
		if err != nil {
			return nil, fmt.Errorf("invalid result: %w", err)
		}
		response.Outcome = &protocol.RpcResponse_Result{Result: value}
	} else {
		var object map[string]json.RawMessage
		if json.Unmarshal(errRaw, &object) != nil || object == nil {
			return nil, errEnvelope
		}
		code := object["code"]
		if len(code) == 0 {
			return nil, errEnvelope
		}
		message := ""
		if raw := object["message"]; len(raw) > 0 && json.Unmarshal(raw, &message) != nil {
			return nil, errEnvelope
		}
		rpcError := &protocol.RpcError{CodeJson: string(code), Message: message}
		if data := object["data"]; len(data) > 0 {
			rpcError.Data, err = dynamic.FromJSON(data)
			if err != nil {
				return nil, fmt.Errorf("invalid error data: %w", err)
			}
		}
		response.Outcome = &protocol.RpcResponse_Error{Error: rpcError}
	}
	envelope.Payload = &protocol.WebSocketEnvelope_Response{Response: response}
	return &envelope, nil
}

// ToJSON converts a valid version-one envelope to daemon JSON-RPC shape.
func ToJSON(envelope *protocol.WebSocketEnvelope) ([]byte, error) {
	if envelope == nil || envelope.Version != 1 {
		return nil, errors.New("unsupported WebSocket protocol version")
	}
	valueBytes := func(value *protocol.JsonValue) (json.RawMessage, error) {
		raw, err := dynamic.ToJSON(value)
		return json.RawMessage(raw), err
	}
	switch payload := envelope.Payload.(type) {
	case *protocol.WebSocketEnvelope_Request:
		if payload.Request == nil || payload.Request.Id == nil || payload.Request.Method == "" {
			return nil, errEnvelope
		}
		id, err := rpcIDJSON(payload.Request.Id)
		if err != nil {
			return nil, err
		}
		object := map[string]json.RawMessage{"id": id, "method": json.RawMessage(strconvQuote(payload.Request.Method))}
		if payload.Request.Params != nil {
			object["params"], err = valueBytes(payload.Request.Params)
			if err != nil {
				return nil, err
			}
		}
		if payload.Request.AuditMetadata != nil {
			object["_codexWebAudit"], err = valueBytes(payload.Request.AuditMetadata)
			if err != nil {
				return nil, err
			}
		}
		return json.Marshal(object)
	case *protocol.WebSocketEnvelope_Notification:
		if payload.Notification == nil || payload.Notification.Method == "" {
			return nil, errEnvelope
		}
		object := map[string]json.RawMessage{"method": json.RawMessage(strconvQuote(payload.Notification.Method))}
		if payload.Notification.Params != nil {
			raw, err := valueBytes(payload.Notification.Params)
			if err != nil {
				return nil, err
			}
			object["params"] = raw
		}
		return json.Marshal(object)
	case *protocol.WebSocketEnvelope_Response:
		if payload.Response == nil || payload.Response.Id == nil {
			return nil, errEnvelope
		}
		id, err := rpcIDJSON(payload.Response.Id)
		if err != nil {
			return nil, err
		}
		object := map[string]json.RawMessage{"id": id}
		switch outcome := payload.Response.Outcome.(type) {
		case *protocol.RpcResponse_Result:
			object["result"], err = valueBytes(outcome.Result)
			if err != nil {
				return nil, err
			}
		case *protocol.RpcResponse_Error:
			if outcome.Error == nil || !validJSONScalar([]byte(outcome.Error.CodeJson)) {
				return nil, errEnvelope
			}
			errObject := map[string]any{"code": json.RawMessage(outcome.Error.CodeJson), "message": outcome.Error.Message}
			if outcome.Error.Data != nil {
				data, dataErr := valueBytes(outcome.Error.Data)
				if dataErr != nil {
					return nil, dataErr
				}
				errObject["data"] = data
			}
			object["error"], err = json.Marshal(errObject)
			if err != nil {
				return nil, err
			}
		default:
			return nil, errEnvelope
		}
		return json.Marshal(object)
	case *protocol.WebSocketEnvelope_LocalEvent:
		if payload.LocalEvent == nil || payload.LocalEvent.Method == "" {
			return nil, errEnvelope
		}
		object := map[string]json.RawMessage{"method": json.RawMessage(strconvQuote(payload.LocalEvent.Method))}
		if payload.LocalEvent.Params != nil {
			raw, err := valueBytes(payload.LocalEvent.Params)
			if err != nil {
				return nil, err
			}
			object["params"] = raw
		}
		return json.Marshal(object)
	default:
		return nil, errEnvelope
	}
}

func rpcID(value *protocol.JsonValue) *protocol.RpcId {
	switch kind := value.GetKind().(type) {
	case *protocol.JsonValue_StringValue:
		return &protocol.RpcId{Value: &protocol.RpcId_StringValue{StringValue: kind.StringValue}}
	case *protocol.JsonValue_NumberJson:
		return &protocol.RpcId{Value: &protocol.RpcId_NumberJson{NumberJson: kind.NumberJson}}
	default:
		return nil
	}
}

func rpcIDJSON(id *protocol.RpcId) (json.RawMessage, error) {
	switch value := id.Value.(type) {
	case *protocol.RpcId_StringValue:
		raw, _ := json.Marshal(value.StringValue)
		return raw, nil
	case *protocol.RpcId_NumberJson:
		if json.Valid([]byte(value.NumberJson)) {
			return json.RawMessage(value.NumberJson), nil
		}
	}
	return nil, errEnvelope
}

func strconvQuote(value string) string { raw, _ := json.Marshal(value); return string(raw) }

func validJSONScalar(raw []byte) bool {
	var value any
	if !json.Valid(raw) {
		return false
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if decoder.Decode(&value) != nil {
		return false
	}
	switch value.(type) {
	case string, json.Number:
		return true
	default:
		return false
	}
}

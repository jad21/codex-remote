// Package dynamic maps daemon-shaped JSON values to the versioned protobuf contract.
package dynamic

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

const maxDepth = 128

var errInvalidValue = errors.New("invalid dynamic JSON value")

// FromJSON converts one complete JSON value without rounding numeric tokens.
func FromJSON(input []byte) (*protocol.JsonValue, error) {
	decoder := json.NewDecoder(bytes.NewReader(input))
	decoder.UseNumber()
	var raw any
	if err := decoder.Decode(&raw); err != nil {
		return nil, fmt.Errorf("decode dynamic JSON: %w", err)
	}
	if err := decoder.Decode(new(any)); err == nil {
		return nil, errors.New("dynamic JSON contains trailing value")
	} else if !errors.Is(err, io.EOF) {
		return nil, fmt.Errorf("decode trailing dynamic JSON: %w", err)
	}
	value, err := fromValue(raw, 0)
	if err != nil {
		return nil, err
	}
	return value, nil
}

// ToJSON renders one protobuf dynamic value as one complete JSON value.
func ToJSON(value *protocol.JsonValue) ([]byte, error) {
	raw, err := toValue(value, 0)
	if err != nil {
		return nil, err
	}
	return json.Marshal(raw)
}

func fromValue(value any, depth int) (*protocol.JsonValue, error) {
	if depth > maxDepth {
		return nil, fmt.Errorf("dynamic JSON exceeds maximum depth %d", maxDepth)
	}
	result := &protocol.JsonValue{}
	switch value := value.(type) {
	case nil:
		result.Kind = &protocol.JsonValue_NullValue{NullValue: protocol.JsonNull_JSON_NULL_VALUE}
	case bool:
		result.Kind = &protocol.JsonValue_BoolValue{BoolValue: value}
	case json.Number:
		result.Kind = &protocol.JsonValue_NumberJson{NumberJson: value.String()}
	case string:
		result.Kind = &protocol.JsonValue_StringValue{StringValue: value}
	case []any:
		array := &protocol.JsonArray{Values: make([]*protocol.JsonValue, 0, len(value))}
		for _, item := range value {
			converted, err := fromValue(item, depth+1)
			if err != nil {
				return nil, err
			}
			array.Values = append(array.Values, converted)
		}
		result.Kind = &protocol.JsonValue_ArrayValue{ArrayValue: array}
	case map[string]any:
		object := &protocol.JsonObject{Fields: make(map[string]*protocol.JsonValue, len(value))}
		for key, item := range value {
			converted, err := fromValue(item, depth+1)
			if err != nil {
				return nil, err
			}
			object.Fields[key] = converted
		}
		result.Kind = &protocol.JsonValue_ObjectValue{ObjectValue: object}
	default:
		return nil, fmt.Errorf("%w: unsupported Go value %T", errInvalidValue, value)
	}
	return result, nil
}

func toValue(value *protocol.JsonValue, depth int) (any, error) {
	if depth > maxDepth || value == nil {
		return nil, errInvalidValue
	}
	switch kind := value.Kind.(type) {
	case *protocol.JsonValue_NullValue:
		if kind.NullValue != protocol.JsonNull_JSON_NULL_VALUE {
			return nil, fmt.Errorf("%w: null enum is unset", errInvalidValue)
		}
		return nil, nil
	case *protocol.JsonValue_BoolValue:
		return kind.BoolValue, nil
	case *protocol.JsonValue_NumberJson:
		var number any
		decoder := json.NewDecoder(bytes.NewBufferString(kind.NumberJson))
		decoder.UseNumber()
		if err := decoder.Decode(&number); err != nil {
			return nil, fmt.Errorf("%w: invalid number token", errInvalidValue)
		}
		if _, ok := number.(json.Number); !ok {
			return nil, fmt.Errorf("%w: number token is not numeric", errInvalidValue)
		}
		if err := decoder.Decode(new(any)); err == nil || !errors.Is(err, io.EOF) {
			return nil, fmt.Errorf("%w: trailing number token", errInvalidValue)
		}
		return number, nil
	case *protocol.JsonValue_StringValue:
		return kind.StringValue, nil
	case *protocol.JsonValue_ArrayValue:
		if kind.ArrayValue == nil {
			return nil, errInvalidValue
		}
		array := make([]any, 0, len(kind.ArrayValue.Values))
		for _, item := range kind.ArrayValue.Values {
			converted, err := toValue(item, depth+1)
			if err != nil {
				return nil, err
			}
			array = append(array, converted)
		}
		return array, nil
	case *protocol.JsonValue_ObjectValue:
		if kind.ObjectValue == nil {
			return nil, errInvalidValue
		}
		object := make(map[string]any, len(kind.ObjectValue.Fields))
		for key, item := range kind.ObjectValue.Fields {
			converted, err := toValue(item, depth+1)
			if err != nil {
				return nil, err
			}
			object[key] = converted
		}
		return object, nil
	default:
		return nil, fmt.Errorf("%w: oneof is unset", errInvalidValue)
	}
}

// Objetivo: serializar NDJSON con el orden de claves y reglas de json.dumps de Python.
package api

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"math/big"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

type historyTurnRecord struct {
	Turn *historyTurn `json:"turn"`
}

type historyItemRecord struct {
	TurnID        string
	Item          json.RawMessage
	StartedAtMS   json.RawMessage
	CompletedAtMS json.RawMessage
}

func marshalHistoryRecord(record any) ([]byte, error) {
	var output bytes.Buffer
	switch value := record.(type) {
	case historyTurnRecord:
		encoded, err := json.Marshal(value)
		if err != nil {
			return nil, err
		}
		if err := appendCanonicalJSON(&output, encoded); err != nil {
			return nil, err
		}
	case historyItemRecord:
		output.WriteString(`{"turnId":`)
		if err := appendJSONString(&output, value.TurnID); err != nil {
			return nil, err
		}
		output.WriteString(`,"item":`)
		extra := make(map[string]json.RawMessage, 2)
		for _, field := range []struct {
			name  string
			value json.RawMessage
		}{{"startedAtMs", value.StartedAtMS}, {"completedAtMs", value.CompletedAtMS}} {
			if len(field.value) > 0 && !bytes.Equal(bytes.TrimSpace(field.value), []byte("null")) {
				extra[field.name] = field.value
			}
		}
		if err := appendHistoryItem(&output, value.Item, extra); err != nil {
			return nil, err
		}
		output.WriteByte('}')
	default:
		return nil, errors.New("unsupported history record type")
	}
	output.WriteByte('\n')
	return output.Bytes(), nil
}

func appendHistoryItem(output *bytes.Buffer, raw json.RawMessage, extra map[string]json.RawMessage) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	token, err := decoder.Token()
	if err != nil || token != json.Delim('{') {
		return errors.New("history item must be a JSON object")
	}
	output.WriteByte('{')
	seen := make(map[string]bool, len(extra))
	first := true
	for decoder.More() {
		keyToken, err := decoder.Token()
		if err != nil {
			return err
		}
		key, ok := keyToken.(string)
		if !ok {
			return errors.New("history item key must be a string")
		}
		if !first {
			output.WriteByte(',')
		}
		first = false
		if err := appendJSONString(output, key); err != nil {
			return err
		}
		output.WriteByte(':')
		if replacement, exists := extra[key]; exists {
			if err := skipJSONValue(decoder); err != nil {
				return err
			}
			if err := appendCanonicalJSON(output, replacement); err != nil {
				return err
			}
			seen[key] = true
		} else if err := appendCanonicalValue(decoder, output); err != nil {
			return err
		}
	}
	if _, err := decoder.Token(); err != nil {
		return err
	}
	for _, key := range []string{"startedAtMs", "completedAtMs"} {
		value, exists := extra[key]
		if !exists || seen[key] {
			continue
		}
		if !first {
			output.WriteByte(',')
		}
		first = false
		if err := appendJSONString(output, key); err != nil {
			return err
		}
		output.WriteByte(':')
		if err := appendCanonicalJSON(output, value); err != nil {
			return err
		}
	}
	output.WriteByte('}')
	if err := decoder.Decode(new(any)); err != io.EOF {
		return errors.New("history item contains trailing JSON")
	}
	return nil
}

func appendCanonicalJSON(output *bytes.Buffer, raw []byte) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if err := appendCanonicalValue(decoder, output); err != nil {
		return err
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return errors.New("history value contains trailing JSON")
	}
	return nil
}

func appendCanonicalValue(decoder *json.Decoder, output *bytes.Buffer) error {
	token, err := decoder.Token()
	if err != nil {
		return err
	}
	switch value := token.(type) {
	case json.Delim:
		switch value {
		case '{':
			output.WriteByte('{')
			first := true
			for decoder.More() {
				keyToken, err := decoder.Token()
				if err != nil {
					return err
				}
				key, ok := keyToken.(string)
				if !ok {
					return errors.New("JSON object key must be a string")
				}
				if !first {
					output.WriteByte(',')
				}
				first = false
				if err := appendJSONString(output, key); err != nil {
					return err
				}
				output.WriteByte(':')
				if err := appendCanonicalValue(decoder, output); err != nil {
					return err
				}
			}
			closing, err := decoder.Token()
			if err != nil || closing != json.Delim('}') {
				return errors.New("invalid JSON object")
			}
			output.WriteByte('}')
		case '[':
			output.WriteByte('[')
			first := true
			for decoder.More() {
				if !first {
					output.WriteByte(',')
				}
				first = false
				if err := appendCanonicalValue(decoder, output); err != nil {
					return err
				}
			}
			closing, err := decoder.Token()
			if err != nil || closing != json.Delim(']') {
				return errors.New("invalid JSON array")
			}
			output.WriteByte(']')
		default:
			return errors.New("unexpected JSON delimiter")
		}
	case string:
		return appendJSONString(output, value)
	case json.Number:
		return appendPythonNumber(output, value)
	case bool:
		output.WriteString(strconv.FormatBool(value))
	case nil:
		output.WriteString("null")
	default:
		return fmt.Errorf("unsupported JSON token %T", token)
	}
	return nil
}

func appendJSONString(output *bytes.Buffer, value string) error {
	var encoded bytes.Buffer
	encoder := json.NewEncoder(&encoded)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(value); err != nil {
		return err
	}
	return appendASCIIJSON(output, bytes.TrimSuffix(encoded.Bytes(), []byte{'\n'}))
}

func appendASCIIJSON(output *bytes.Buffer, encoded []byte) error {
	for len(encoded) > 0 {
		r, size := utf8.DecodeRune(encoded)
		if r == utf8.RuneError && size == 1 {
			return errors.New("invalid UTF-8 in history JSON")
		}
		if r > 0x7f {
			for _, unit := range utf16.Encode([]rune{r}) {
				output.WriteString(`\u` + hex4(unit))
			}
		} else {
			output.Write(encoded[:size])
		}
		encoded = encoded[size:]
	}
	return nil
}

func appendPythonNumber(output *bytes.Buffer, number json.Number) error {
	text := number.String()
	if !strings.ContainsAny(text, ".eE") {
		integer, ok := new(big.Int).SetString(text, 10)
		if !ok {
			return errors.New("invalid history integer")
		}
		output.WriteString(integer.String())
		return nil
	}
	value, err := strconv.ParseFloat(text, 64)
	if err != nil || math.IsInf(value, 0) || math.IsNaN(value) {
		return errors.New("invalid history float")
	}
	if value == 0 {
		if math.Signbit(value) {
			output.WriteString("-0.0")
		} else {
			output.WriteString("0.0")
		}
		return nil
	}
	if math.Abs(value) >= 1e16 || math.Abs(value) < 1e-4 {
		scientific := strconv.FormatFloat(value, 'e', -1, 64)
		parts := strings.SplitN(scientific, "e", 2)
		exponent, parseErr := strconv.Atoi(parts[1])
		if parseErr != nil {
			return parseErr
		}
		output.WriteString(parts[0])
		output.WriteByte('e')
		output.WriteString(fmt.Sprintf("%+03d", exponent))
		return nil
	}
	fixed := strconv.FormatFloat(value, 'f', -1, 64)
	output.WriteString(fixed)
	if !strings.ContainsRune(fixed, '.') {
		output.WriteString(".0")
	}
	return nil
}

func skipJSONValue(decoder *json.Decoder) error {
	var discarded bytes.Buffer
	return appendCanonicalValue(decoder, &discarded)
}

func hex4(value uint16) string {
	const digits = "0123456789abcdef"
	return string([]byte{digits[(value>>12)&15], digits[(value>>8)&15], digits[(value>>4)&15], digits[value&15]})
}

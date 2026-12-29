package dynamic

import (
	"bytes"
	"encoding/json"
	"reflect"
	"testing"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

func TestFromJSONPreservesDynamicJSONNumbersAndNull(t *testing.T) {
	// Objetivo: preservar tokens numéricos y la forma de los datos dinámicos del daemon.
	// Flujo: JSON bytes → JsonValue protobuf → JSON bytes → mismos tokens.
	// Mermaid: flowchart LR; A[JSON input] --> B[FromJSON]; B --> C[JsonValue]; C --> D[ToJSON]; D --> E[Compare semantics]
	input := []byte(`{"future":{"n":9007199254740993,"fraction":1.2300e+42,"nil":null},"enabled":true,"text":"ok"}`)

	value, err := FromJSON(input)
	if err != nil {
		t.Fatalf("FromJSON() error = %v", err)
	}
	root := value.GetObjectValue().GetFields()
	future := root["future"].GetObjectValue().GetFields()
	if got := future["n"].GetNumberJson(); got != "9007199254740993" {
		t.Fatalf("large number token = %q", got)
	}
	if got := future["fraction"].GetNumberJson(); got != "1.2300e+42" {
		t.Fatalf("decimal number token = %q", got)
	}
	if got := future["nil"].GetNullValue(); got != protocol.JsonNull_JSON_NULL_VALUE {
		t.Fatalf("null value = %v", got)
	}

	encoded, err := ToJSON(value)
	if err != nil {
		t.Fatalf("ToJSON() error = %v", err)
	}
	var got, want any
	gotDecoder := json.NewDecoder(bytes.NewReader(encoded))
	gotDecoder.UseNumber()
	if err := gotDecoder.Decode(&got); err != nil {
		t.Fatal(err)
	}
	wantDecoder := json.NewDecoder(bytes.NewReader(input))
	wantDecoder.UseNumber()
	if err := wantDecoder.Decode(&want); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("round-trip = %#v, want %#v", got, want)
	}
}

func TestFromJSONRejectsInvalidAndTrailingInput(t *testing.T) {
	// Objetivo: no aceptar payloads JSON ambiguos ni valores concatenados.
	// Flujo: bytes → decoder estricto → error antes de producir un mensaje.
	// Mermaid: flowchart LR; A[Input] --> B{Valid JSON and EOF?}; B -->|no| C[Reject]; B -->|yes| D[Accept]
	for _, input := range [][]byte{nil, []byte(`{`), []byte(`{} {}`), []byte(`NaN`)} {
		if _, err := FromJSON(input); err == nil {
			t.Errorf("FromJSON(%q) unexpectedly succeeded", input)
		}
	}
}

func TestToJSONRejectsInvalidNumberTokensAndUnsetValues(t *testing.T) {
	// Objetivo: rechazar mensajes Proto que no tienen representación JSON válida.
	// Flujo: JsonValue protobuf → valida oneof/tokens → error explícito o JSON.
	// Mermaid: flowchart LR; A[Proto value] --> B{valid kind/number?}; B -->|no| C[Reject]; B -->|yes| D[Encode]
	for _, value := range []*protocol.JsonValue{
		{},
		{Kind: &protocol.JsonValue_NumberJson{NumberJson: "01"}},
		{Kind: &protocol.JsonValue_NumberJson{NumberJson: "Infinity"}},
	} {
		if _, err := ToJSON(value); err == nil {
			t.Errorf("ToJSON(%v) unexpectedly succeeded", value)
		}
	}
}

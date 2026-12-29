package websocket

import (
	"bytes"
	"testing"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"google.golang.org/protobuf/proto"
)

func TestJSONRoundTripPreservesRPCShape(t *testing.T) {
	// Objetivo: conservar IDs, números exactos, nulls y campos futuros al cruzar JSON-RPC.
	input := []byte(`{"id":9007199254740993,"method":"example/call","params":{"future":{"n":1.2300},"nothing":null}}`)
	message, err := FromJSON(input)
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := proto.Marshal(message)
	if err != nil {
		t.Fatal(err)
	}
	decoded := new(protocol.WebSocketEnvelope)
	if err := proto.Unmarshal(encoded, decoded); err != nil {
		t.Fatal(err)
	}
	output, err := ToJSON(decoded)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(output, []byte(`9007199254740993`)) || !bytes.Contains(output, []byte(`1.2300`)) || !bytes.Contains(output, []byte(`"future"`)) || !bytes.Contains(output, []byte(`null`)) {
		t.Fatalf("round trip lost JSON detail: %s", output)
	}
}

func TestJSONRejectsUnknownVersionAndMalformedEnvelope(t *testing.T) {
	// Objetivo: fallar explícitamente cuando el sobre no cumple el contrato de transporte.
	for _, input := range [][]byte{[]byte(`{}`), []byte(`{"method":7}`), []byte(`{"id":1,"result":null,"error":{"code":1}}`), []byte(`{"id":null,"method":"call"}`)} {
		if _, err := FromJSON(input); err == nil {
			t.Fatalf("FromJSON(%s) unexpectedly succeeded", input)
		}
	}
}

func TestLargeRequestIDCanCorrelateResponseWithoutChangingJSONType(t *testing.T) {
	// Objetivo: garantizar que la respuesta use el mismo ID numérico exacto del request.
	request, err := FromJSON([]byte(`{"id":9007199254740993,"method":"example/call","params":{"n":1.2300}}`))
	if err != nil {
		t.Fatal(err)
	}
	rpcRequest := request.GetRequest()
	response := &protocol.WebSocketEnvelope{Version: 1, Payload: &protocol.WebSocketEnvelope_Response{Response: &protocol.RpcResponse{Id: rpcRequest.Id, Outcome: &protocol.RpcResponse_Result{Result: &protocol.JsonValue{Kind: &protocol.JsonValue_ObjectValue{ObjectValue: &protocol.JsonObject{Fields: map[string]*protocol.JsonValue{"ok": {Kind: &protocol.JsonValue_BoolValue{BoolValue: true}}}}}}}}}}
	wire, err := proto.Marshal(response)
	if err != nil {
		t.Fatal(err)
	}
	decoded := new(protocol.WebSocketEnvelope)
	if err := proto.Unmarshal(wire, decoded); err != nil {
		t.Fatal(err)
	}
	output, err := ToJSON(decoded)
	if err != nil {
		t.Fatal(err)
	}
	if string(output) != `{"id":9007199254740993,"result":{"ok":true}}` {
		t.Fatalf("response correlation changed ID: %s", output)
	}
}

func TestAuditMetadataSurvivesEnvelopeBeforeRewrite(t *testing.T) {
	// Objetivo: preservar a través del codec los metadatos de auditoría que el relay inspecciona y retira al daemon.
	input := []byte(`{"id":17,"method":"turn/interrupt","params":{"turnId":"t"},"_codexWebAudit":{"source":"composer_stop_button","extra":{"future":true}}}`)
	envelope, err := FromJSON(input)
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := proto.Marshal(envelope)
	if err != nil {
		t.Fatal(err)
	}
	decoded := new(protocol.WebSocketEnvelope)
	if err := proto.Unmarshal(encoded, decoded); err != nil {
		t.Fatal(err)
	}
	output, err := ToJSON(decoded)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(output, []byte(`"_codexWebAudit"`)) || !bytes.Contains(output, []byte(`"composer_stop_button"`)) || !bytes.Contains(output, []byte(`"future":true`)) {
		t.Fatalf("audit metadata lost: %s", output)
	}
}

func TestNumericJSONRPCErrorCodeRoundTripsLosslessly(t *testing.T) {
	// Objetivo: conservar códigos numéricos JSON-RPC comunes sin aceptar escalares inválidos.
	message, err := FromJSON([]byte(`{"id":9,"error":{"code":-32600,"message":"Invalid Request","data":{"retry":false}}}`))
	if err != nil {
		t.Fatal(err)
	}
	wire, err := proto.Marshal(message)
	if err != nil {
		t.Fatal(err)
	}
	decoded := new(protocol.WebSocketEnvelope)
	if err := proto.Unmarshal(wire, decoded); err != nil {
		t.Fatal(err)
	}
	output, err := ToJSON(decoded)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(output, []byte(`"code":-32600`)) || !bytes.Contains(output, []byte(`"message":"Invalid Request"`)) {
		t.Fatalf("numeric error code lost: %s", output)
	}
	for _, code := range []string{`null`, `true`, `{}`, `[]`} {
		bad := &protocol.WebSocketEnvelope{Version: 1, Payload: &protocol.WebSocketEnvelope_Response{Response: &protocol.RpcResponse{Id: &protocol.RpcId{Value: &protocol.RpcId_NumberJson{NumberJson: `9`}}, Outcome: &protocol.RpcResponse_Error{Error: &protocol.RpcError{CodeJson: code}}}}}
		if _, err := ToJSON(bad); err == nil {
			t.Errorf("error code %s was accepted", code)
		}
	}
}

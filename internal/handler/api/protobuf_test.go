package api

import (
	"bytes"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"google.golang.org/protobuf/proto"
)

func TestProtoRequestRequiresBinaryMediaTypeAndDecodesMessage(t *testing.T) {
	// Objetivo: aceptar solo el v1 binario y rechazar JSON sin fallback.
	// Flujo: request headers/body → strict media check → proto unmarshal or 415/400.
	// Mermaid: flowchart LR; A[HTTP request] --> B{application/protobuf?}; B -->|no| C[415]; B -->|yes| D[Decode protobuf]
	want := &protocol.ThreadListRequest{Cursor: protoString("cursor-1")}
	body, err := proto.Marshal(want)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "/api/threads", bytes.NewReader(body))
	request.Header.Set("Content-Type", protoMediaType)
	got := new(protocol.ThreadListRequest)
	if err := readProtoRequest(request, got, 1024); err != nil {
		t.Fatalf("readProtoRequest() error = %v", err)
	}
	if got.GetCursor() != want.GetCursor() {
		t.Fatalf("cursor = %q, want %q", got.GetCursor(), want.GetCursor())
	}

	jsonRequest := httptest.NewRequest(http.MethodPost, "/api/threads", bytes.NewBufferString(`{"cursor":"cursor-1"}`))
	jsonRequest.Header.Set("Content-Type", "application/json")
	if err := readProtoRequest(jsonRequest, new(protocol.ThreadListRequest), 1024); err == nil {
		t.Fatal("JSON request unexpectedly accepted")
	} else if !errors.Is(err, errProtoContentType) {
		t.Fatalf("JSON error = %v, want unsupported media type", err)
	}
}

func TestProtoResponseWritesBinaryMessageAndStrictErrors(t *testing.T) {
	// Objetivo: responder con Protobuf real y límites de transporte verificables.
	// Flujo: message → proto marshal → content type/status/body → typed decode.
	// Mermaid: flowchart LR; A[Proto message] --> B[Marshal]; B --> C[HTTP response]; C --> D[Decode]
	want := &protocol.ThreadQuestionsResponse{ThreadId: "thread-1", Pending: true}
	response := httptest.NewRecorder()
	if err := writeProtoResponse(response, http.StatusOK, want); err != nil {
		t.Fatalf("writeProtoResponse() error = %v", err)
	}
	if response.Code != http.StatusOK || response.Header().Get("Content-Type") != protoMediaType {
		t.Fatalf("status/content-type = %d/%q", response.Code, response.Header().Get("Content-Type"))
	}
	got := new(protocol.ThreadQuestionsResponse)
	if err := proto.Unmarshal(response.Body.Bytes(), got); err != nil {
		t.Fatal(err)
	}
	if got.GetThreadId() != want.GetThreadId() || !got.GetPending() {
		t.Fatalf("decoded response = %v", got)
	}
}

func TestProtoRequestRejectsMalformedAndOversizedBodies(t *testing.T) {
	// Objetivo: limitar cada cuerpo binario y distinguir payload truncado de exceso de bytes.
	// Flujo: content-type válido → tamaño máximo → unmarshal estricto → 400/413.
	// Mermaid: flowchart LR; A[Binary request] --> B{size within limit?}; B -->|no| C[413]; B -->|yes| D{valid protobuf?}; D -->|no| E[400]
	malformed := httptest.NewRequest(http.MethodPost, "/api/threads", bytes.NewReader([]byte{0x0a, 0x05, 0x01}))
	malformed.Header.Set("Content-Type", protoMediaType)
	if err := readProtoRequest(malformed, new(protocol.ThreadListRequest), 16); !errors.Is(err, errProtoMalformed) {
		t.Fatalf("malformed body error = %v", err)
	}
	oversized := httptest.NewRequest(http.MethodPost, "/api/threads", bytes.NewReader(bytes.Repeat([]byte{0}, 17)))
	oversized.Header.Set("Content-Type", protoMediaType)
	if err := readProtoRequest(oversized, new(protocol.ThreadListRequest), 16); !errors.Is(err, errProtoTooLarge) {
		t.Fatalf("oversized body error = %v", err)
	}
}

func TestResponseErrorUsesStructuredProtobufEnvelope(t *testing.T) {
	// Objetivo: devolver errores con un contrato tipado sin volver a JSON.
	// Flujo: HTTP status/message → ApiError → protobuf bytes → typed decode.
	// Mermaid: flowchart LR; A[Error message] --> B[ApiError]; B --> C[Protobuf response]
	response := httptest.NewRecorder()
	responseError(response, http.StatusBadRequest, "invalid request")
	got := new(protocol.ApiError)
	if err := proto.Unmarshal(response.Body.Bytes(), got); err != nil {
		t.Fatal(err)
	}
	if response.Header().Get("Content-Type") != protoMediaType || got.GetCode() != "invalid_argument" || got.GetMessage() != "invalid request" {
		t.Fatalf("error response = status %d, content-type %q, message %q, code %q", response.Code, response.Header().Get("Content-Type"), got.GetMessage(), got.GetCode())
	}
}

func protoString(value string) *string { return &value }

func encodeProtoForTest(t testing.TB, message proto.Message) []byte {
	t.Helper()
	body, err := proto.Marshal(message)
	if err != nil {
		t.Fatal(err)
	}
	return body
}

func newProtoTestRequest(t testing.TB, method, path string, message proto.Message) *http.Request {
	t.Helper()
	request := httptest.NewRequest(method, path, bytes.NewReader(encodeProtoForTest(t, message)))
	request.Header.Set("Content-Type", protoMediaType)
	return request
}

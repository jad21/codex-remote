package api

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"

	"google.golang.org/protobuf/encoding/protowire"
)

type pushRegistrationFixture struct{ registered, removed string }

func (f *pushRegistrationFixture) Register(token string) error { f.registered = token; return nil }
func (f *pushRegistrationFixture) Remove(token string) error   { f.removed = token; return nil }
func (f *pushRegistrationFixture) Tokens() ([]string, error)   { return nil, nil }

func TestPushRegistrationRequiresProtobufAndSupportsRevocation(t *testing.T) {
	// Objetivo: aceptar alta/baja binaria de instalación sin exponer el destino FCM en respuestas.
	// Mermaid: flowchart LR; C[Protobuf token] -->|POST| A[Alta]; C -->|DELETE| R[Baja]; A --> N[204 sin cuerpo]
	fixture := &pushRegistrationFixture{}
	mux := http.NewServeMux()
	if err := RegisterPushRegistrations(mux, fixture); err != nil {
		t.Fatal(err)
	}
	request := func(method, contentType string) *httptest.ResponseRecorder {
		body := protowire.AppendTag(nil, 1, protowire.BytesType)
		body = protowire.AppendString(body, "fcm-test-token-0123456789")
		req := httptest.NewRequest(method, "/api/push/registrations", bytes.NewReader(body))
		req.Header.Set("Content-Type", contentType)
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, req)
		return response
	}
	if response := request(http.MethodPost, "application/protobuf"); response.Code != http.StatusNoContent || response.Body.Len() != 0 || fixture.registered == "" {
		t.Fatalf("registration status=%d body=%d", response.Code, response.Body.Len())
	}
	if response := request(http.MethodDelete, "application/protobuf"); response.Code != http.StatusNoContent || fixture.removed != fixture.registered {
		t.Fatalf("revocation status=%d", response.Code)
	}
	if response := request(http.MethodPost, "application/json"); response.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("JSON status=%d", response.Code)
	}
}

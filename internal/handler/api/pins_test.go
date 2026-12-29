package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jad21/codex-remote/internal/config"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/repository/pins"
	"google.golang.org/protobuf/proto"
)

// Objetivo: preservar revisión/store ID y rechazo de formularios en el API de pins.
// Flujo: GET vacío → JSON only PUT → revisión 1 → GET refleja el pin.
func TestPinsExposeSnapshotAndRequireJSONWrites(t *testing.T) {
	store, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{}, store, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	get := httptest.NewRecorder()
	handler.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/pins", nil))
	var initial protocol.PinsResponse
	if err := proto.Unmarshal(get.Body.Bytes(), &initial); err != nil || get.Code != http.StatusOK {
		t.Fatalf("GET status=%d", get.Code)
	}
	if get.Header().Get("Vary") != "Accept-Encoding" {
		t.Fatalf("protobuf pins responses should vary by Accept-Encoding: %q", get.Header().Get("Vary"))
	}
	form := httptest.NewRequest(http.MethodPut, "/api/pins", strings.NewReader(`{"threadId":"thread-1","pinned":true}`))
	form.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	unsupported := httptest.NewRecorder()
	handler.ServeHTTP(unsupported, form)
	if unsupported.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("form status=%d", unsupported.Code)
	}
	request := newProtoTestRequest(t, http.MethodPut, "/api/pins", &protocol.PinUpdateRequest{ThreadId: "thread-1", Pinned: proto.Bool(true)})
	updated := httptest.NewRecorder()
	handler.ServeHTTP(updated, request)
	if updated.Code != http.StatusOK {
		t.Fatalf("PUT status=%d body=%s", updated.Code, updated.Body)
	}
	var body protocol.PinsResponse
	if err := proto.Unmarshal(updated.Body.Bytes(), &body); err != nil || body.GetRevision() != 1 || len(body.GetThreadIds()) != 1 {
		t.Fatalf("snapshot=%s err=%v", updated.Body, err)
	}
	post := httptest.NewRecorder()
	postRequest := newProtoTestRequest(t, http.MethodPost, "/api/pins", &protocol.PinUpdateRequest{ThreadId: "thread-2", Pinned: proto.Bool(true)})
	handler.ServeHTTP(post, postRequest)
	if post.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST /api/pins should not be registered; status=%d", post.Code)
	}
}

// Objetivo: contar caracteres en IDs como Python, no UTF-8 bytes.
// Criterio: 200 emojis son válidos aunque su codificación UTF-8 supere 256 bytes.
func TestValidPinIDUsesUnicodeCharacterCount(t *testing.T) {
	value := strings.Repeat("🦜", 200)
	if !validPinID(value) {
		t.Fatal("valid Unicode conversation ID was rejected by byte length")
	}
	if validPinID(strings.Repeat("🦜", 257)) {
		t.Fatal("conversation ID beyond Python's character limit was accepted")
	}
}

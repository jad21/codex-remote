package api

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/repository/soundpreferences"
	"google.golang.org/protobuf/proto"
)

// Objetivo: aceptar solo temas reales y compartir una preferencia durable entre clientes.
// Flujo: GET vacío → migrar tema → PUT sistema → migración tardía no reemplaza.
func TestThemePreferenceHTTP(t *testing.T) {
	store, err := soundpreferences.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	RegisterThemePreferences(mux, store, filepath.Join("..", "..", "..", "src", "codex-web", "themes"))
	call := func(method, path string, body *protocol.ThemePreference) *httptest.ResponseRecorder {
		var req *http.Request
		if method == http.MethodGet {
			req = httptest.NewRequest(method, path, nil)
		} else {
			req = newProtoTestRequest(t, method, path, body)
		}
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		return res
	}
	initial := call(http.MethodGet, "/api/preferences/theme", nil)
	initialValue := new(protocol.ThemePreference)
	if err := proto.Unmarshal(initial.Body.Bytes(), initialValue); err != nil || initial.Code != 200 || initialValue.GetUnset() == nil {
		t.Fatalf("initial: %d %s", initial.Code, initial.Body)
	}
	if r := call(http.MethodPost, "/api/preferences/theme/migrate", &protocol.ThemePreference{Theme: &protocol.ThemePreference_ThemeId{ThemeId: "monokai"}}); r.Code != 200 {
		t.Fatalf("migrate: %d %s", r.Code, r.Body)
	}
	if r := call(http.MethodPut, "/api/preferences/theme", &protocol.ThemePreference{Theme: &protocol.ThemePreference_ThemeId{ThemeId: "system"}}); r.Code != 200 {
		t.Fatalf("set: %d %s", r.Code, r.Body)
	}
	late := call(http.MethodPost, "/api/preferences/theme/migrate", &protocol.ThemePreference{Theme: &protocol.ThemePreference_ThemeId{ThemeId: "dark"}})
	lateValue := new(protocol.ThemePreference)
	if err := proto.Unmarshal(late.Body.Bytes(), lateValue); err != nil || late.Code != 200 || lateValue.GetThemeId() != "system" {
		t.Fatalf("late: %d %s", late.Code, late.Body)
	}
	for _, value := range []*protocol.ThemePreference{
		{Theme: &protocol.ThemePreference_ThemeId{ThemeId: "unknown"}},
		{},
	} {
		if r := call(http.MethodPut, "/api/preferences/theme", value); r.Code != 400 {
			t.Errorf("invalid %v: %d", value, r.Code)
		}
	}
}

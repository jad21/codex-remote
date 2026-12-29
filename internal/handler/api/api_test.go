package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gorilla/websocket"
	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/protocol/dynamic"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/repository/pins"
	"google.golang.org/protobuf/proto"
)

// Objetivo: asegurar que la composición expone búsqueda y todos los recursos de archivos.
// Flujo: solicitud inválida → respuesta del manejador, nunca ruta ausente.
func TestNewRegistersSearchAndFileRoutes(t *testing.T) {
	store, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{}, store, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/search"},
		{http.MethodGet, "/api/files"},
		{http.MethodGet, "/api/attachments"},
		{http.MethodGet, "/api/host-images"},
		{http.MethodPost, "/api/uploads"},
		{http.MethodGet, "/api/preferences/sound"},
		{http.MethodGet, "/api/themes"},
	} {
		t.Run(tc.path, func(t *testing.T) {
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, httptest.NewRequest(tc.method, tc.path, nil))
			if response.Code == http.StatusNotFound {
				t.Errorf("route %s is not registered", tc.path)
			}
		})
	}
}

// Objetivo: descubrir temas JSON desde la carpeta dedicada sin exponer acceso a rutas elegidas por el cliente.
// ```mermaid
// flowchart LR
//
//	GET /api/themes --> Root[CustomAssetDir/themes fijo]
//	Root --> Catalog[catálogo validado por Go]
//	Catálogo --> JSON[respuesta pública allowlisted]
//
// ```
func TestThemeCatalogUsesOnlyConfiguredThemeDirectory(t *testing.T) {
	customRoot := t.TempDir()
	themeDir := filepath.Join(customRoot, "themes")
	if err := os.Mkdir(themeDir, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(themeDir, "invalid.json"), []byte(`{"id":`), 0o600); err != nil {
		t.Fatal(err)
	}
	store, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{CustomAssetDir: customRoot}, store, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/themes", nil))
	var catalog protocol.ThemesResponse
	if err := proto.Unmarshal(response.Body.Bytes(), &catalog); err != nil || response.Code != http.StatusOK || catalog.GetInvalidCount() != 1 || catalog.GetFallback() != "dark" {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
	if strings.Contains(response.Body.String(), customRoot) {
		t.Fatal("filesystem path leaked through catalog")
	}
}

// Objetivo: conservar parámetros y proyección pública del listado de conversaciones.
// Flujo: POST válido → initialize/initialized → thread/list paginado → resumen permitido.
func TestThreadListPreservesSummaryContract(t *testing.T) {
	upgrader := websocket.Upgrader{}
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		var message map[string]any
		if err := conn.ReadJSON(&message); err != nil {
			t.Error(err)
			return
		}
		_ = conn.WriteJSON(map[string]any{"id": message["id"], "result": map[string]any{}})
		if err := conn.ReadJSON(&message); err != nil {
			t.Error(err)
			return
		}
		if message["method"] != "initialized" {
			t.Errorf("message=%#v", message)
		}
		if err := conn.ReadJSON(&message); err != nil {
			t.Error(err)
			return
		}
		if message["method"] != "thread/list" {
			t.Errorf("message=%#v", message)
		}
		params := message["params"].(map[string]any)
		if params["limit"] != float64(50) || params["sortDirection"] != "desc" {
			t.Errorf("params=%#v", params)
		}
		if params["cursor"] != nil {
			t.Errorf("null cursor should be preserved as null: %#v", params["cursor"])
		}
		_ = conn.WriteJSON(map[string]any{"id": message["id"], "result": map[string]any{"data": []any{map[string]any{"id": "t1", "name": "Thread", "cwd": "/work", "extra": "omit"}}, "nextCursor": "page-2"}})
	}))
	defer backend.Close()
	settings := config.Settings{AppServerURL: "ws" + strings.TrimPrefix(backend.URL, "http"), MaxMessageBytes: 1 << 20}
	store, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(settings, store, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	request := newProtoTestRequest(t, http.MethodPost, "/api/threads", &protocol.ThreadListRequest{})
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
	if response.Header().Get("Vary") != "Accept-Encoding" {
		t.Fatalf("thread list Protobuf Vary=%q", response.Header().Get("Vary"))
	}
	body := new(protocol.ThreadListResponse)
	if err := proto.Unmarshal(response.Body.Bytes(), body); err != nil {
		t.Fatal(err)
	}
	if body.GetNextCursor() != "page-2" || len(body.GetData()) != 1 {
		t.Fatalf("body=%s", response.Body)
	}
	encodedSummary, err := dynamic.ToJSON(body.GetData()[0])
	if err != nil {
		t.Fatal(err)
	}
	var summary map[string]json.RawMessage
	if err := json.Unmarshal(encodedSummary, &summary); err != nil {
		t.Fatal(err)
	}
	if _, ok := summary["extra"]; ok {
		t.Fatal("unapproved summary field leaked")
	}
}

// Objetivo: mantener los headers específicos de preguntas separados de respuestas comprimibles.
// Criterio: errores ApiError Protobuf anuncian la negociación de encoding.
func TestQuestionErrorVariesByAcceptEncoding(t *testing.T) {
	store, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{}, store, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	request := newProtoTestRequest(t, http.MethodPost, "/api/thread-questions", &protocol.ThreadQuestionsRequest{})
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest || response.Header().Get("Vary") != "Accept-Encoding" {
		t.Fatalf("status=%d Vary=%q", response.Code, response.Header().Get("Vary"))
	}
}

// Objetivo: rechazar cursores inválidos antes de consultar el daemon.
// Flujo: cuerpo mal formado → HTTP 400 → no se abre conexión externa.
func TestThreadListRejectsInvalidCursor(t *testing.T) {
	store, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{AppServerURL: "ws://127.0.0.1:1", MaxMessageBytes: 1 << 20}, store, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	request := newProtoTestRequest(t, http.MethodPost, "/api/threads", &protocol.ThreadListRequest{Cursor: protoString("")})
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest {
		t.Fatalf("status=%d", response.Code)
	}
}

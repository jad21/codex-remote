package app

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strconv"
	"strings"
	"testing"

	"github.com/gorilla/websocket"
)

// Objetivo: preservar la configuración pública entregada a la interfaz web.
// Regla: configuración válida → HTTP 200 → contrato JSON con límites y rutas.
func TestConfigEndpointPreservesBrowserContract(t *testing.T) {
	server, err := New(Config{
		StaticDir:        "../../vendor/sjtrny-codex-web/static",
		CustomAssetDir:   "../../src/codex-web",
		InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace/project",
		WorkspaceRoot:    "/workspace",
		AppServerSocket:  "/tmp/codex.sock",
		UploadDir:        t.TempDir(),
		UploadHostDir:    "/workspace/uploads",
		Host:             "127.0.0.1",
		Port:             "4176",
		ChatDefaults: map[string]string{
			"model": "gpt-6-astra", "effort": "medium", "serviceTier": "", "personality": "none",
			"summary": "auto", "approvalPolicy": "on-request", "permissions": ":workspace",
		},
		HistoryChunkBytes: 1_000_000,
		ShowToolActivity:  true,
	})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodGet, "/api/config", nil)
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
	var body map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{
		"defaultCwd": "/workspace/project", "workspaceRoot": "/workspace",
		"chatDefaults": map[string]any{
			"model": "gpt-6-astra", "effort": "medium", "serviceTier": "", "personality": "none",
			"summary": "auto", "approvalPolicy": "on-request", "permissions": ":workspace",
		},
		"showToolActivity": true, "historyChunkBytes": float64(1_000_000), "threadListHttp": true,
		"uploads": map[string]any{"maxBytes": float64(50 * 1024 * 1024), "maxFiles": float64(12), "maxTotalBytes": float64(200 * 1024 * 1024)},
		"version": "0.9.3",
	}
	if !reflect.DeepEqual(body, want) {
		t.Fatalf("configuration contract mismatch:\n got %#v\nwant %#v", body, want)
	}
}

// Objetivo: conservar backend y estado real en healthz sin acceder al daemon.
// Flujo: URL websocket configurada → ready; socket ausente → unavailable y backend unix.
func TestHealthEndpointPreservesBackendContract(t *testing.T) {
	settings := Config{
		StaticDir: "../../vendor/sjtrny-codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace", UploadDir: t.TempDir(),
		AppServerSocket: t.TempDir() + "/absent.sock", AppServerURL: "ws://127.0.0.1:1",
	}
	for _, test := range []struct {
		url     string
		status  int
		backend string
		ready   bool
	}{
		{"ws://127.0.0.1:1", http.StatusOK, "websocket", true},
		{"", http.StatusServiceUnavailable, "unix", false},
	} {
		settings.AppServerURL = test.url
		current, err := New(settings)
		if err != nil {
			t.Fatal(err)
		}
		response := httptest.NewRecorder()
		current.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/healthz", nil))
		var body map[string]any
		if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		want := map[string]any{"ok": test.ready, "backend": test.backend}
		if response.Code != test.status || !reflect.DeepEqual(body, want) {
			t.Errorf("health status=%d body=%#v, want status=%d body=%#v", response.Code, body, test.status, want)
		}
	}
}

// Objetivo: servir el upstream sin alterar rutas ni tipos de contenido.
// Regla: recurso existente → mismo cuerpo y Content-Type detectable.
func TestStaticResourcesRemainAvailable(t *testing.T) {
	server, err := New(Config{
		StaticDir:        "../../vendor/sjtrny-codex-web/static",
		CustomAssetDir:   "../../src/codex-web",
		InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace",
		AppServerSocket: "/tmp/codex.sock", UploadDir: t.TempDir(),
		UploadHostDir: "/workspace/uploads", Host: "127.0.0.1", Port: "4176",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/", "/thread/fixture", "/manifest.webmanifest", "/service-worker.js", "/static/app.js", "/codex-web/app.js", "/codex-web/images/preview.js"} {
		response := httptest.NewRecorder()
		server.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusOK {
			t.Errorf("%s: status = %d", path, response.Code)
		}
		if path == "/codex-web/app.js" && !strings.Contains(response.Body.String(), "threadStatusWidget") {
			t.Error("adapted application script was not served")
		}
		if path == "/" && !strings.Contains(response.Body.String(), "composer-fold-toggle") {
			t.Error("adapted index was not served")
		}
		if path == "/codex-web/images/preview.js" && !strings.Contains(response.Body.String(), "openImagePreview") {
			t.Error("image preview module was not served")
		}
	}
	adapted, err := os.ReadFile("../../src/codex-web/generated/app.js")
	if err != nil {
		t.Fatal(err)
	}
	response := httptest.NewRecorder()
	server.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/codex-web/app.js", nil))
	if response.Body.String() != string(adapted) {
		t.Error("composed app serves a different adapted script than the verified reference")
	}
}

// Objetivo: igualar la semántica HTTP de HEAD a GET sin devolver cuerpo ni abrir requests POST.
// Flujo: ruta GET/solo POST → mismo status que GET → headers representativos y cuerpo vacío.
func TestHeadMatchesGetRouteStatusAndSuppressesBody(t *testing.T) {
	handler, err := New(Config{
		StaticDir: "../../vendor/sjtrny-codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace", AppServerURL: "ws://127.0.0.1:1",
		UploadDir: t.TempDir(), UploadHostDir: "/workspace/uploads", AppServerSocket: "/tmp/not-used.sock",
	})
	if err != nil {
		t.Fatal(err)
	}
	paths := []string{
		"/", "/manifest.webmanifest", "/service-worker.js", "/static/style.css",
		"/codex-web/app.js", "/codex-web/images/preview.js", "/codex-web/grouping.js",
		"/codex-web/context/usage.js", "/codex-web/context/widget.js", "/codex-web/skills/catalog.js",
		"/codex-web/agents/transitions.js", "/codex-web/threads/title.js", "/codex-web/workspaces.css",
		"/codex-web/assets/notification-beep.ogg", "/api/config", "/api/pins",
		"/api/preferences/sound",
		"/api/files", "/api/attachments", "/api/host-images", "/api/history", "/api/threads",
		"/api/thread-questions", "/api/search", "/api/uploads", "/api/pins/migrate", "/healthz", "/ws",
	}
	for _, path := range paths {
		get := httptest.NewRecorder()
		handler.ServeHTTP(get, httptest.NewRequest(http.MethodGet, path, nil))
		head := httptest.NewRecorder()
		handler.ServeHTTP(head, httptest.NewRequest(http.MethodHead, path, nil))
		if head.Code != get.Code {
			t.Errorf("HEAD %s status=%d, GET status=%d", path, head.Code, get.Code)
		}
		if head.Body.Len() != 0 {
			t.Errorf("HEAD %s returned %d body bytes", path, head.Body.Len())
		}
		if path == "/api/config" && head.Header().Get("Content-Length") != strconv.Itoa(get.Body.Len()) {
			t.Errorf("HEAD /api/config content-length=%q, GET body bytes=%d", head.Header().Get("Content-Length"), get.Body.Len())
		}
		if path != "/ws" && head.Header().Get("Content-Length") != strconv.Itoa(get.Body.Len()) {
			t.Errorf("HEAD %s content-length=%q, GET body bytes=%d", path, head.Header().Get("Content-Length"), get.Body.Len())
		}
	}
}

// Objetivo: preservar la preferencia compartida al reconstruir la aplicación con el mismo estado.
// ```mermaid
// flowchart LR
//
//	A[app 1] --> D[GET false]
//	D --> P[PUT true]
//	P --> B[app 2] --> T[GET true]
//
// ```
func TestSoundPreferenceSurvivesApplicationReconstruction(t *testing.T) {
	stateDir := t.TempDir()
	settings := Config{
		StaticDir: "../../vendor/sjtrny-codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace", UploadDir: t.TempDir(), StateDir: stateDir,
		AppServerURL: "ws://127.0.0.1:1", AppServerSocket: "/tmp/not-used.sock",
	}
	first, err := New(settings)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodGet, "/api/preferences/sound", nil)
	response := httptest.NewRecorder()
	first.ServeHTTP(response, request)
	if response.Code != http.StatusOK || strings.TrimSpace(response.Body.String()) != `{"enabled":false}` {
		t.Fatalf("initial preference status=%d body=%s", response.Code, response.Body)
	}
	put := httptest.NewRequest(http.MethodPut, "/api/preferences/sound", strings.NewReader(`{"enabled":true}`))
	put.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	first.ServeHTTP(response, put)
	if response.Code != http.StatusOK {
		t.Fatalf("PUT status=%d body=%s", response.Code, response.Body)
	}
	second, err := New(settings)
	if err != nil {
		t.Fatal(err)
	}
	response = httptest.NewRecorder()
	second.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/preferences/sound", nil))
	if response.Code != http.StatusOK || strings.TrimSpace(response.Body.String()) != `{"enabled":true}` {
		t.Fatalf("restored preference status=%d body=%s", response.Code, response.Body)
	}
}

// Objetivo: demostrar que Ki conserva el hijack HTTP requerido por la ruta WebSocket.
// Flujo: /ws bajo router Ki → handshake 101 → frames binarios/texto conservados.
func TestKiRouterSupportsWebSocketUpgrade(t *testing.T) {
	upgrader := websocket.Upgrader{}
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		kind, message, err := conn.ReadMessage()
		if err == nil {
			_ = conn.WriteMessage(kind, message)
		}
	}))
	defer backend.Close()
	settings := Config{
		StaticDir: "../../vendor/sjtrny-codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace", AppServerURL: "ws" + strings.TrimPrefix(backend.URL, "http"),
		UploadDir: t.TempDir(), UploadHostDir: "/workspace/uploads", Host: "127.0.0.1", Port: "4176",
	}
	handler, err := New(settings)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	defer server.Close()
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http")+"/ws", nil)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	_, notice, err := conn.ReadMessage()
	if err != nil || !strings.Contains(string(notice), "codex-web/connected") {
		t.Fatalf("notice=%s err=%v", notice, err)
	}
	if err := conn.WriteMessage(websocket.TextMessage, []byte(`{"id":3,"method":"thread/list","params":{}}`)); err != nil {
		t.Fatal(err)
	}
	_, response, err := conn.ReadMessage()
	if err != nil || string(response) != `{"id":3,"method":"thread/list","params":{}}` {
		t.Fatalf("response=%s err=%v", response, err)
	}
}

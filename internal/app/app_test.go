package app

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strconv"
	"strings"
	"testing"

	"github.com/gorilla/websocket"
	"github.com/jad21/codex-remote/internal/protocol/dynamic"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	wirews "github.com/jad21/codex-remote/internal/protocol/websocket"
	"google.golang.org/protobuf/proto"
)

// Objetivo: componer la app desde el módulo sin rutas locales de recursos.
// Flujo: recursos omitidos → bundle e instrucciones embebidas → handler listo.
func TestNewUsesEmbeddedResourcesAndInstructions(t *testing.T) {
	root := t.TempDir()
	_, err := New(Config{
		DefaultCWD: root, WorkspaceRoot: root, UploadDir: t.TempDir(), UploadHostDir: root,
		AppServerSocket: "/tmp/codex-remote-test.sock", Host: "127.0.0.1", Port: "0",
	})
	if err != nil {
		t.Fatal(err)
	}
}

// Objetivo: preservar la configuración pública entregada a la interfaz web.
// Regla: configuración válida → HTTP 200 → contrato Protobuf con límites y rutas.
func TestConfigEndpointPreservesBrowserContract(t *testing.T) {
	server, err := New(Config{
		StaticDir:        "../../upstream/codex-web/static",
		CustomAssetDir:   "../../src/codex-web",
		InstructionsPath: "../../upstream/codex-web/codex-web-instructions.md",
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
	var body protocol.PublicConfig
	if err := proto.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	chatDefaultsJSON, err := dynamic.ToJSON(body.GetChatDefaults())
	if err != nil {
		t.Fatal(err)
	}
	var chatDefaults map[string]any
	if err := json.Unmarshal(chatDefaultsJSON, &chatDefaults); err != nil {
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
	got := map[string]any{
		"defaultCwd": body.GetDefaultCwd(), "workspaceRoot": body.GetWorkspaceRoot(),
		"chatDefaults": chatDefaults, "showToolActivity": body.GetShowToolActivity(),
		"historyChunkBytes": float64(body.GetHistoryChunkBytes()), "threadListHttp": body.GetThreadListHttp(),
		"uploads": map[string]any{"maxBytes": float64(body.GetUploads().GetMaxBytes()), "maxFiles": float64(body.GetUploads().GetMaxFiles()), "maxTotalBytes": float64(body.GetUploads().GetMaxTotalBytes())},
		"version": body.GetVersion(),
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("configuration contract mismatch:\n got %#v\nwant %#v", got, want)
	}
}

// Objetivo: conservar backend y estado real en healthz sin acceder al daemon.
// Flujo: URL websocket configurada → ready; socket ausente → unavailable y backend unix.
func TestHealthEndpointPreservesBackendContract(t *testing.T) {
	settings := Config{
		StaticDir: "../../upstream/codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../upstream/codex-web/codex-web-instructions.md",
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
		StaticDir:        "../../upstream/codex-web/static",
		CustomAssetDir:   "../../src/codex-web",
		InstructionsPath: "../../upstream/codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace",
		AppServerSocket: "/tmp/codex.sock", UploadDir: t.TempDir(),
		UploadHostDir: "/workspace/uploads", Host: "127.0.0.1", Port: "4176",
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/", "/thread/fixture", "/manifest.webmanifest", "/service-worker.js", "/static/app.js", "/codex-web/app.js", "/codex-web/images/preview.js", "/codex-web/protocol/runtime.js", "/codex-web/protocol/generated.js", "/codex-web/protocol/client.js"} {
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
	response := httptest.NewRecorder()
	server.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/codex-web/app.js", nil))
	if !strings.Contains(response.Body.String(), "CodexWebProtocolClient.encodeRPC(message)") {
		t.Error("adapted Protobuf application script was not served")
	}

}

// Objetivo: igualar la semántica HTTP de HEAD a GET sin devolver cuerpo ni abrir requests POST.
// Flujo: ruta GET/solo POST → mismo status que GET → headers representativos y cuerpo vacío.
func TestHeadMatchesGetRouteStatusAndSuppressesBody(t *testing.T) {
	handler, err := New(Config{
		StaticDir: "../../upstream/codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../upstream/codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace", AppServerURL: "ws://127.0.0.1:1",
		UploadDir: t.TempDir(), UploadHostDir: "/workspace/uploads", AppServerSocket: "/tmp/not-used.sock",
	})
	if err != nil {
		t.Fatal(err)
	}
	paths := []string{
		"/", "/manifest.webmanifest", "/service-worker.js", "/static/style.css",
		"/codex-web/app.js", "/codex-web/images/preview.js", "/codex-web/protocol/runtime.js", "/codex-web/protocol/generated.js", "/codex-web/protocol/client.js", "/codex-web/grouping.js",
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
		StaticDir: "../../upstream/codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../upstream/codex-web/codex-web-instructions.md",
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
	preference := new(protocol.SoundPreference)
	if err := proto.Unmarshal(response.Body.Bytes(), preference); err != nil || response.Code != http.StatusOK || preference.Enabled == nil || preference.GetEnabled() {
		t.Fatalf("initial preference status=%d body=%s", response.Code, response.Body)
	}
	putBody, err := proto.Marshal(&protocol.SoundPreference{Enabled: proto.Bool(true)})
	if err != nil {
		t.Fatal(err)
	}
	put := httptest.NewRequest(http.MethodPut, "/api/preferences/sound", bytes.NewReader(putBody))
	put.Header.Set("Content-Type", "application/protobuf")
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
	preference.Reset()
	if err := proto.Unmarshal(response.Body.Bytes(), preference); err != nil || response.Code != http.StatusOK || preference.Enabled == nil || !preference.GetEnabled() {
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
		StaticDir: "../../upstream/codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../upstream/codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace", AppServerURL: "ws" + strings.TrimPrefix(backend.URL, "http"),
		UploadDir: t.TempDir(), UploadHostDir: "/workspace/uploads", Host: "127.0.0.1", Port: "4176",
	}
	handler, err := New(settings)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	defer server.Close()
	dialer := *websocket.DefaultDialer
	dialer.Subprotocols = []string{"codexweb.protobuf.v1"}
	requestHeaders := http.Header{"Origin": []string{server.URL}}
	conn, _, err := dialer.Dial("ws"+strings.TrimPrefix(server.URL, "http")+"/ws", requestHeaders)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if conn.Subprotocol() != "codexweb.protobuf.v1" {
		t.Fatalf("subprotocol=%q", conn.Subprotocol())
	}
	_, notice, err := conn.ReadMessage()
	if err != nil {
		t.Fatal(err)
	}
	noticeJSON, err := wirews.ToJSON(decodeWSFrame(t, notice))
	if err != nil || !strings.Contains(string(noticeJSON), "codex-web/connected") {
		t.Fatalf("notice=%s err=%v", noticeJSON, err)
	}
	request, err := wirews.FromJSON([]byte(`{"id":3,"method":"thread/list","params":{}}`))
	if err != nil {
		t.Fatal(err)
	}
	frame, err := proto.Marshal(request)
	if err != nil {
		t.Fatal(err)
	}
	if err := conn.WriteMessage(websocket.BinaryMessage, frame); err != nil {
		t.Fatal(err)
	}
	kind, response, err := conn.ReadMessage()
	responseJSON, decodeErr := wirews.ToJSON(decodeWSFrame(t, response))
	if err != nil || decodeErr != nil || kind != websocket.BinaryMessage || string(responseJSON) != `{"id":3,"method":"thread/list","params":{}}` {
		t.Fatalf("response=%s err=%v decode=%v", responseJSON, err, decodeErr)
	}
}

func decodeWSFrame(t *testing.T, frame []byte) *protocol.WebSocketEnvelope {
	t.Helper()
	envelope := new(protocol.WebSocketEnvelope)
	if err := proto.Unmarshal(frame, envelope); err != nil {
		t.Fatalf("decode WebSocket frame: %v", err)
	}
	return envelope
}

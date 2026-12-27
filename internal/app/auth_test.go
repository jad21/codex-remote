package app

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	protocol "github.com/jad21/remoto/internal/protocol/gen/codexweb/v1"
	"google.golang.org/protobuf/encoding/protowire"
	"google.golang.org/protobuf/proto"
)

// Objetivo: impedir acceso HTTP y WebSocket antes de iniciar sesión y aceptar el canje correcto.
// Flujo: ruta privada -> 401; canje same-origin -> cookie -> API; logout -> sesión revocada.
// ```mermaid
// flowchart LR
// A[Petición sin sesión] --> B[401 / formulario]
// B --> C[Código válido]
// C --> D[Cookie]
// D --> E[API autorizada]
// ```
func TestAccessCodeProtectsApplicationRoutes(t *testing.T) {
	settings := Config{
		StaticDir: "../../vendor/sjtrny-codex-web/static", CustomAssetDir: "../../src/codex-web",
		InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md",
		DefaultCWD:       "/workspace", WorkspaceRoot: "/workspace", UploadDir: t.TempDir(),
		UploadHostDir: "/workspace/uploads", Host: "127.0.0.1", Port: "4176", AccessCode: "000042",
		StateDir: filepath.Join(t.TempDir(), "state"),
	}
	services, err := NewWithServices(settings)
	if err != nil {
		t.Fatal(err)
	}
	handler := services.Handler
	page := httptest.NewRecorder()
	pageRequest := httptest.NewRequest(http.MethodGet, "http://codex.test/", nil)
	pageRequest.Header.Set("Accept", "text/html")
	handler.ServeHTTP(page, pageRequest)
	if page.Code != http.StatusOK || !strings.Contains(page.Body.String(), "Código de acceso de seis dígitos") || page.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("access page status=%d cache=%q", page.Code, page.Header().Get("Cache-Control"))
	}
	if !strings.Contains(page.Body.String(), "/codex-web/protocol/client.js") || !strings.Contains(page.Body.String(), "/codex-web/auth/login.js") || strings.Contains(page.Body.String(), "<style>") || strings.Contains(page.Body.String(), "<script>\n(()") {
		t.Fatal("access UI must load its separately owned script and stylesheet")
	}
	for _, asset := range []string{"/codex-web/auth/login.js", "/codex-web/auth/login.css", "/codex-web/protocol/runtime.js", "/codex-web/protocol/generated.js", "/codex-web/protocol/client.js"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "http://codex.test"+asset, nil))
		if response.Code != http.StatusOK || response.Header().Get("Cache-Control") == "public" {
			t.Errorf("public access asset %s status=%d cache=%q", asset, response.Code, response.Header().Get("Cache-Control"))
		}
	}
	for _, path := range []string{"/api/config", "/ws", "/static/app.js", "/codex-web/app.js"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "http://codex.test"+path, nil))
		if response.Code != http.StatusUnauthorized {
			t.Errorf("unauthorized %s status=%d", path, response.Code)
		}
	}
	body, err := proto.Marshal(&protocol.AuthSessionRequest{Code: "000042"})
	if err != nil {
		t.Fatal(err)
	}
	badOrigin := httptest.NewRequest(http.MethodPost, "http://codex.test/auth/session", bytes.NewReader(body))
	badOrigin.Header.Set("Origin", "https://attacker.test")
	badOrigin.Header.Set("Content-Type", "application/protobuf")
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, badOrigin)
	if rejected.Code != http.StatusForbidden {
		t.Fatalf("cross-origin code exchange status=%d", rejected.Code)
	}

	login := httptest.NewRequest(http.MethodPost, "http://codex.test/auth/session", bytes.NewReader(body))
	login.Header.Set("Origin", "http://codex.test")
	login.Header.Set("Content-Type", "application/protobuf")
	loggedIn := httptest.NewRecorder()
	handler.ServeHTTP(loggedIn, login)
	if loggedIn.Code != http.StatusOK || loggedIn.Header().Get("Content-Type") != "application/protobuf" || len(loggedIn.Result().Cookies()) != 1 {
		t.Fatalf("same-origin authorization status=%d cookies=%d", loggedIn.Code, len(loggedIn.Result().Cookies()))
	}
	loginResult := new(protocol.AuthSessionResponse)
	if err := proto.Unmarshal(loggedIn.Body.Bytes(), loginResult); err != nil || !loginResult.GetOk() {
		t.Fatalf("auth Protobuf response=%+v decode error=%v", loginResult, err)
	}
	apiRequest := httptest.NewRequest(http.MethodGet, "http://codex.test/api/config", nil)
	apiRequest.AddCookie(loggedIn.Result().Cookies()[0])
	apiResponse := httptest.NewRecorder()
	handler.ServeHTTP(apiResponse, apiRequest)
	if apiResponse.Code != http.StatusOK {
		t.Fatalf("authorized API status=%d", apiResponse.Code)
	}
	if refreshed := apiResponse.Result().Cookies(); len(refreshed) != 1 || refreshed[0].Name != "codex_web_session" || refreshed[0].MaxAge <= 0 {
		t.Fatalf("active session cookie was not refreshed: %#v", refreshed)
	}
	csrf := httptest.NewRecorder()
	csrfRequest := httptest.NewRequest(http.MethodPost, "http://codex.test/api/files", nil)
	csrfRequest.AddCookie(loggedIn.Result().Cookies()[0])
	handler.ServeHTTP(csrf, csrfRequest)
	if csrf.Code != http.StatusForbidden {
		t.Fatalf("cross-origin capable mutation without Origin status=%d", csrf.Code)
	}
	uiRequest := httptest.NewRequest(http.MethodGet, "http://codex.test/", nil)
	uiRequest.Header.Set("Accept", "text/html")
	uiRequest.AddCookie(loggedIn.Result().Cookies()[0])
	uiResponse := httptest.NewRecorder()
	handler.ServeHTTP(uiResponse, uiRequest)
	if uiResponse.Code != http.StatusOK || !strings.Contains(uiResponse.Body.String(), "/codex-web/auth/widget.js") {
		t.Fatalf("authorized UI did not load session control: status=%d", uiResponse.Code)
	}
	assetRequest := httptest.NewRequest(http.MethodGet, "http://codex.test/codex-web/auth/widget.js", nil)
	assetRequest.AddCookie(loggedIn.Result().Cookies()[0])
	assetResponse := httptest.NewRecorder()
	handler.ServeHTTP(assetResponse, assetRequest)
	if assetResponse.Code != http.StatusOK || !strings.Contains(assetResponse.Body.String(), "Cerrar sesión") {
		t.Fatalf("logout widget asset status=%d", assetResponse.Code)
	}

	logout := httptest.NewRequest(http.MethodPost, "http://codex.test/auth/logout", nil)
	logout.Header.Set("Origin", "http://codex.test")
	logout.AddCookie(loggedIn.Result().Cookies()[0])
	closed := httptest.NewRecorder()
	handler.ServeHTTP(closed, logout)
	if closed.Code != http.StatusNoContent {
		t.Fatalf("logout status=%d", closed.Code)
	}
	apiAfterLogout := httptest.NewRecorder()
	handler.ServeHTTP(apiAfterLogout, apiRequest)
	if apiAfterLogout.Code != http.StatusUnauthorized {
		t.Fatalf("revoked session API status=%d", apiAfterLogout.Code)
	}
}

func TestPushRegistrationRequiresSessionAndSameOrigin(t *testing.T) {
	// Objetivo: comprobar que el endpoint FCM solo muta tokens tras sesión válida y origen coincidente.
	// Mermaid: flowchart LR; U[sin cookie] -->|401| X[denegar]; C[cookie válida] --> O{same-origin?}; O -->|no| F[403]; O -->|sí| P[alta/baja Protobuf 204]
	settings := Config{StaticDir: "../../vendor/sjtrny-codex-web/static", CustomAssetDir: "../../src/codex-web", InstructionsPath: "../../vendor/sjtrny-codex-web/codex-web-instructions.md", DefaultCWD: "/workspace", WorkspaceRoot: "/workspace", UploadDir: t.TempDir(), UploadHostDir: "/workspace/uploads", Host: "127.0.0.1", Port: "4176", AccessCode: "000042", StateDir: filepath.Join(t.TempDir(), "state")}
	services, err := NewWithServices(settings)
	if err != nil {
		t.Fatal(err)
	}
	handler := services.Handler
	body := protowire.AppendTag(nil, 1, protowire.BytesType)
	body = protowire.AppendString(body, "fcm/token+with=opaque-1234567890")
	request := func(method, origin string, cookie *http.Cookie) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "http://codex.test/api/push/registrations", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/protobuf")
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		if cookie != nil {
			req.AddCookie(cookie)
		}
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, req)
		return response
	}
	if response := request(http.MethodPost, "http://codex.test", nil); response.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated registration status=%d", response.Code)
	}
	loginBody, err := proto.Marshal(&protocol.AuthSessionRequest{Code: "000042"})
	if err != nil {
		t.Fatal(err)
	}
	login := httptest.NewRequest(http.MethodPost, "http://codex.test/auth/session", bytes.NewReader(loginBody))
	login.Header.Set("Origin", "http://codex.test")
	login.Header.Set("Content-Type", "application/protobuf")
	loggedIn := httptest.NewRecorder()
	handler.ServeHTTP(loggedIn, login)
	if loggedIn.Code != http.StatusOK || len(loggedIn.Result().Cookies()) != 1 {
		t.Fatalf("login status=%d", loggedIn.Code)
	}
	cookie := loggedIn.Result().Cookies()[0]
	if response := request(http.MethodPost, "https://attacker.test", cookie); response.Code != http.StatusForbidden {
		t.Fatalf("cross-origin registration status=%d", response.Code)
	}
	if response := request(http.MethodPost, "http://codex.test", cookie); response.Code != http.StatusNoContent || response.Body.Len() != 0 {
		t.Fatalf("same-origin registration status=%d body=%d", response.Code, response.Body.Len())
	}
	// The observer receives this same store instance from Services; read immediately, without reopening.
	tokens, err := services.PushRegistrations.Tokens()
	if err != nil || len(tokens) != 1 || tokens[0] != "fcm/token+with=opaque-1234567890" {
		t.Fatalf("shared observer destinations=%d err=%v", len(tokens), err)
	}
	if response := request(http.MethodDelete, "http://codex.test", cookie); response.Code != http.StatusNoContent {
		t.Fatalf("same-origin revocation status=%d", response.Code)
	}
	tokens, err = services.PushRegistrations.Tokens()
	if err != nil || len(tokens) != 0 {
		t.Fatalf("shared observer destinations after revocation=%d err=%v", len(tokens), err)
	}
}

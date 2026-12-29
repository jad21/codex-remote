package auth

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"google.golang.org/protobuf/proto"
)

// Objetivo: validar seis dígitos y conservar sesiones independientes del código.
// Flujo: código correcto -> sesión aleatoria persistida -> rotar código -> sesión válida.
// ```mermaid
// flowchart LR
// A[Código] --> B[Autorizar]
// B --> C[Guardar hash de sesión]
// C --> D[Rotar código]
// D --> E[Sesión anterior válida]
// ```
func TestSessionPersistsAcrossCodeRotation(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sessions.json")
	manager, err := New("012345", path)
	if err != nil {
		t.Fatal(err)
	}
	issued, err := manager.Authorize("012345", "192.0.2.20", time.Now())
	if err != nil || issued == "" {
		t.Fatalf("authorize: issued=%t err=%v", issued != "", err)
	}
	rotated, err := New("654321", path)
	if err != nil || !rotated.Valid(issued, time.Now()) {
		t.Fatalf("session did not survive code rotation: %v", err)
	}
}

// Objetivo: limitar códigos malformados y autorizar únicamente una sesión válida.
// Flujo: validar forma -> verificar código -> emitir o rechazar sin filtrar secretos.
// ```mermaid
// flowchart LR
// A[Entrada] --> B{6 dígitos?}
// B -->|no| C[Rechazar]
// B -->|sí| D{Código actual?}
// D -->|sí| E[Emitir sesión]
// D -->|no| C
// ```
func TestAuthorizeRejectsMalformedOrWrongCode(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	for _, code := range []string{"12345", "1234567", "abcdef", "999999"} {
		if token, err := manager.Authorize(code, "192.0.2.20", time.Now()); err == nil || token != "" {
			t.Fatalf("accepted invalid code %q", code)
		}
	}
}

// Objetivo: proteger rutas de API y soportar extracción de cookie y revocación.
// Flujo: middleware -> cookie -> handler; revocar -> la misma cookie deja de autorizar.
// ```mermaid
// flowchart LR
// A[Request] --> B{Sesión válida?}
// B -->|no| C[401]
// B -->|sí| D[Handler]
// D --> E[Logout]
// E --> F[Cookie inválida]
// ```
func TestMiddlewareRequiresSessionAndSupportsRevoke(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	protected := manager.Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(204) }))
	unauthorized := httptest.NewRecorder()
	protected.ServeHTTP(unauthorized, httptest.NewRequest("GET", "/api/config", nil))
	if unauthorized.Code != 401 {
		t.Fatalf("unauthorized status=%d", unauthorized.Code)
	}
	token, err := manager.Authorize("012345", "192.0.2.20", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest("GET", "/api/config", nil)
	request.AddCookie(&http.Cookie{Name: CookieName, Value: token})
	allowed := httptest.NewRecorder()
	protected.ServeHTTP(allowed, request)
	if allowed.Code != 204 {
		t.Fatalf("authorized status=%d", allowed.Code)
	}
	if err := manager.Revoke(token); err != nil || manager.Valid(token, time.Now()) {
		t.Fatalf("revoke failed: %v", err)
	}
}

// Objetivo: cambiar el código efímero por cookie únicamente tras decodificar AuthSessionRequest binario.
func TestSessionExchangeUsesProtobufAndPreservesSameOriginCookie(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	routes := http.NewServeMux()
	manager.Routes(routes)
	body, err := proto.Marshal(&protocol.AuthSessionRequest{Code: "012345"})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "http://example.test/auth/session", bytes.NewReader(body))
	request.Header.Set("Origin", "http://example.test")
	request.Header.Set("Content-Type", "application/protobuf")
	response := httptest.NewRecorder()
	routes.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Header().Get("Content-Type") != "application/protobuf" || response.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("response status=%d headers=%v", response.Code, response.Header())
	}
	decoded := new(protocol.AuthSessionResponse)
	if err := proto.Unmarshal(response.Body.Bytes(), decoded); err != nil || !decoded.GetOk() {
		t.Fatalf("response=%+v decode error=%v", decoded, err)
	}
	cookies := response.Result().Cookies()
	if len(cookies) != 1 || cookies[0].Name != CookieName || !cookies[0].HttpOnly || cookies[0].Value == "" {
		t.Fatalf("session cookie was not preserved: %+v", cookies)
	}
}

// Objetivo: rechazar JSON, origen cruzado y Protobuf inválido sin reflejar el código secreto.
func TestSessionExchangeRejectsIncompatibleAndCrossOriginRequests(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	routes := http.NewServeMux()
	manager.Routes(routes)
	for _, test := range []struct {
		name        string
		body        []byte
		contentType string
		origin      string
		status      int
	}{
		{"json is not accepted", []byte(`{"code":"012345"}`), "application/json", "http://example.test", http.StatusUnsupportedMediaType},
		{"cross origin is rejected", nil, "application/protobuf", "https://attacker.test", http.StatusForbidden},
		{"malformed protobuf is rejected", []byte{0xff}, "application/protobuf", "http://example.test", http.StatusBadRequest},
		{"oversized body is rejected", bytes.Repeat([]byte{0}, 257), "application/protobuf", "http://example.test", http.StatusRequestEntityTooLarge},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "http://example.test/auth/session", bytes.NewReader(test.body))
			request.Header.Set("Origin", test.origin)
			request.Header.Set("Content-Type", test.contentType)
			response := httptest.NewRecorder()
			routes.ServeHTTP(response, request)
			if response.Code != test.status || response.Header().Get("Content-Type") != "application/protobuf" || bytes.Contains(response.Body.Bytes(), []byte("012345")) {
				t.Fatalf("response status=%d body=%q", response.Code, response.Body.Bytes())
			}
			failure := new(protocol.ApiError)
			if err := proto.Unmarshal(response.Body.Bytes(), failure); err != nil || failure.GetMessage() == "" {
				t.Fatalf("error response=%+v decode error=%v", failure, err)
			}
		})
	}
}

// Objetivo: cargar los codecs públicos antes del login para que el único canje de credencial use Protobuf.
func TestLoginPageLoadsOnlyAllowlistedProtocolAssetsBeforeLoginScript(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	handler := manager.Middleware(http.NotFoundHandler())
	request := httptest.NewRequest(http.MethodGet, "http://example.test/auth", nil)
	request.Header.Set("Accept", "text/html")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	body := response.Body.String()
	for _, path := range []string{"protocol/runtime.js", "protocol/generated.js", "protocol/client.js", "auth/login.js"} {
		if !strings.Contains(body, path) {
			t.Errorf("login page missing %q", path)
		}
	}
	if strings.Index(body, "protocol/client.js") > strings.Index(body, "auth/login.js") {
		t.Fatal("login client loaded before Protobuf bridge")
	}
}

// Objetivo: no incluir el código autorizado dentro del identificador de sesión.
func TestIssuedSessionIsIndependentOpaqueValue(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	token, err := manager.Authorize("012345", "192.0.2.20", time.Now())
	if err != nil || strings.Contains(token, "012345") || len(token) < 32 {
		t.Fatalf("session is not opaque: %q, %v", token, err)
	}
}

// Objetivo: mantener distribución y ancho del código, incluidos ceros iniciales posibles.
func TestNewCodeIsSixNumericDigits(t *testing.T) {
	pattern := regexp.MustCompile(`^[0-9]{6}$`)
	for range 128 {
		code, err := NewCode()
		if err != nil || !pattern.MatchString(code) {
			t.Fatalf("invalid generated code %q, %v", code, err)
		}
	}
}

// Objetivo: limitar intentos por cliente y globalmente con estado temporal acotado.
func TestAuthorizeRateLimitsPerOriginAndGlobally(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	for range maxFailures - 1 {
		if _, err := manager.Authorize("999999", "192.0.2.10", now); err == nil {
			t.Fatal("accepted an invalid code")
		}
	}
	if _, err := manager.Authorize("999999", "192.0.2.10", now); err == nil || !strings.Contains(err.Error(), "too many") {
		t.Fatalf("per-origin rate limit not enforced: %v", err)
	}
	if _, err := manager.Authorize("012345", "192.0.2.10", now); err == nil || !strings.Contains(err.Error(), "too many") {
		t.Fatalf("correct code bypassed active per-origin cooldown: %v", err)
	}
	for index := 0; index < maxGlobalFailures; index++ {
		_, _ = manager.Authorize("999999", "198.51.100."+strconv.Itoa(index+1), now)
	}
	if _, err := manager.Authorize("999999", "203.0.113.20", now); err == nil || !strings.Contains(err.Error(), "too many") {
		t.Fatalf("global rate limit not enforced: %v", err)
	}
}

// Objetivo: no conceder una sesión cuyo registro ya caducó.
func TestExpiredSessionIsRejected(t *testing.T) {
	manager, err := New("012345", filepath.Join(t.TempDir(), "sessions.json"))
	if err != nil {
		t.Fatal(err)
	}
	token, err := manager.Authorize("012345", "client", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	manager.mu.Lock()
	manager.sessions[sessionHash(token)] = record{ExpiresAt: time.Now().Add(-time.Minute)}
	manager.mu.Unlock()
	if manager.Valid(token, time.Now()) {
		t.Fatal("accepted an expired browser session")
	}
}

// Objetivo: fallar explícitamente si una sesión válida no puede renovar su persistencia.
func TestSessionValidationSurfacesStoreWriteFailure(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sessions.json")
	manager, err := New("012345", path)
	if err != nil {
		t.Fatal(err)
	}
	token, err := manager.Authorize("012345", "client", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	manager.path = filepath.Dir(path)
	if valid, err := manager.validate(token, time.Now()); err == nil || valid {
		t.Fatalf("store failure was not explicit: valid=%t err=%v", valid, err)
	}
}

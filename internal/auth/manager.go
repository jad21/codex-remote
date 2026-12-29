// Package auth owns the startup access code and persistent browser sessions.
package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"mime"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"google.golang.org/protobuf/proto"
)

const (
	CookieName        = "codex_web_session"
	sessionTTL        = 30 * 24 * time.Hour
	maxFailures       = 5
	maxGlobalFailures = 50
	failureWindow     = 15 * time.Minute
	maxFailureOrigins = 2048
)

var codePattern = regexp.MustCompile(`^[0-9]{6}$`)

type record struct {
	ExpiresAt time.Time `json:"expires_at"`
}

type persisted struct {
	Sessions map[string]record `json:"sessions"`
}

type Manager struct {
	mu       sync.Mutex
	code     string
	path     string
	sessions map[string]record
	failures map[string][]time.Time
}

// New validates the ephemeral startup code and loads the durable session hashes.
func New(code, path string) (*Manager, error) {
	if !codePattern.MatchString(code) {
		return nil, errors.New("access code must contain exactly six digits")
	}
	if !filepath.IsAbs(path) {
		return nil, errors.New("session store path must be absolute")
	}
	manager := &Manager{code: code, path: path, sessions: make(map[string]record), failures: make(map[string][]time.Time)}
	if err := manager.load(); err != nil {
		return nil, err
	}
	return manager, nil
}

// NewCode creates a uniformly distributed six-digit startup code, preserving leading zeros.
func NewCode() (string, error) {
	value, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", errors.New("generate startup access code")
	}
	return fmt.Sprintf("%06d", value.Int64()), nil
}

// Authorize exchanges the ephemeral code for an opaque durable browser session.
func (manager *Manager) Authorize(code, origin string, now time.Time) (string, error) {
	manager.mu.Lock()
	defer manager.mu.Unlock()
	if manager.blocked(origin, now) {
		return "", errors.New("too many failed access attempts")
	}
	if !codePattern.MatchString(code) || subtle.ConstantTimeCompare([]byte(code), []byte(manager.code)) != 1 {
		manager.failures[origin] = append(manager.failures[origin], now)
		manager.failures["*"] = append(manager.failures["*"], now)
		manager.trimFailures(now)
		if manager.blocked(origin, now) {
			return "", errors.New("too many failed access attempts")
		}
		return "", errors.New("invalid access code")
	}
	delete(manager.failures, origin)
	var raw [32]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", errors.New("generate browser session")
	}
	token := base64.RawURLEncoding.EncodeToString(raw[:])
	manager.sessions[sessionHash(token)] = record{ExpiresAt: now.Add(sessionTTL)}
	if err := manager.save(); err != nil {
		delete(manager.sessions, sessionHash(token))
		return "", err
	}
	return token, nil
}

// Valid checks and slides the inactivity timeout for an opaque session.
func (manager *Manager) Valid(token string, now time.Time) bool {
	valid, _ := manager.validate(token, now)
	return valid
}

func (manager *Manager) validate(token string, now time.Time) (bool, error) {
	if token == "" || len(token) > 128 {
		return false, nil
	}
	manager.mu.Lock()
	defer manager.mu.Unlock()
	hash := sessionHash(token)
	item, exists := manager.sessions[hash]
	if !exists || !item.ExpiresAt.After(now) {
		if exists {
			delete(manager.sessions, hash)
			if err := manager.save(); err != nil {
				return false, err
			}
		}
		return false, nil
	}
	item.ExpiresAt = now.Add(sessionTTL)
	manager.sessions[hash] = item
	if err := manager.save(); err != nil {
		return false, err
	}
	return true, nil
}

// Revoke immediately removes one session from persistent storage.
func (manager *Manager) Revoke(token string) error {
	manager.mu.Lock()
	defer manager.mu.Unlock()
	delete(manager.sessions, sessionHash(token))
	return manager.save()
}

// Middleware protects every non-public route before handlers can access state.
func (manager *Manager) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, request *http.Request) {
		if request.URL.Path == "/auth" {
			if request.Method != http.MethodGet {
				http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Referrer-Policy", "no-referrer")
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write([]byte(loginPage))
			return
		}
		if isPublicPath(request.URL.Path) {
			next.ServeHTTP(w, request)
			return
		}
		if !safeMethod(request.Method) && !sameOrigin(request) {
			http.Error(w, "same-origin request required", http.StatusForbidden)
			return
		}
		cookie, err := request.Cookie(CookieName)
		valid := false
		if err == nil {
			valid, err = manager.validate(cookie.Value, time.Now())
		} else if errors.Is(err, http.ErrNoCookie) {
			err = nil
		}
		if err != nil {
			http.Error(w, "authentication storage unavailable", http.StatusServiceUnavailable)
			return
		}
		if !valid {
			if request.Method == http.MethodGet && acceptsHTML(request) {
				w.Header().Set("Cache-Control", "no-store")
				w.Header().Set("Referrer-Policy", "no-referrer")
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				_, _ = w.Write([]byte(loginPage))
				return
			}
			http.Error(w, "authentication required", http.StatusUnauthorized)
			return
		}
		writeSessionCookie(w, request, cookie.Value, time.Now())
		next.ServeHTTP(w, request)
	})
}

// Routes registers the only public authentication exchange and logout handlers.
func (manager *Manager) Routes(mux *http.ServeMux) {
	mux.HandleFunc("POST /auth/session", manager.exchange)
	mux.HandleFunc("POST /auth/logout", manager.logout)
}

func (manager *Manager) exchange(w http.ResponseWriter, request *http.Request) {
	if !sameOrigin(request) {
		writeAuthError(w, http.StatusForbidden, "forbidden", "same-origin request required")
		return
	}
	mediaType, _, mediaErr := mime.ParseMediaType(request.Header.Get("Content-Type"))
	if mediaErr != nil || !strings.EqualFold(mediaType, "application/protobuf") {
		writeAuthError(w, http.StatusUnsupportedMediaType, "unsupported_media_type", "application/protobuf required")
		return
	}
	request.Body = http.MaxBytesReader(w, request.Body, 256)
	body, err := io.ReadAll(request.Body)
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeAuthError(w, http.StatusRequestEntityTooLarge, "request_too_large", "access request too large")
			return
		}
		writeAuthError(w, http.StatusBadRequest, "invalid_request", "invalid access request")
		return
	}
	input := new(protocol.AuthSessionRequest)
	if err := proto.Unmarshal(body, input); err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_request", "invalid access request")
		return
	}
	token, err := manager.Authorize(input.GetCode(), originKey(request), time.Now())
	if err != nil {
		status := http.StatusUnauthorized
		code := "invalid_access_code"
		message := "access code rejected"
		if strings.Contains(err.Error(), "too many") {
			status = http.StatusTooManyRequests
			code = "too_many_attempts"
			message = "too many failed access attempts"
		}
		writeAuthError(w, status, code, message)
		return
	}
	writeSessionCookie(w, request, token, time.Now())
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/protobuf")
	body, err = proto.Marshal(&protocol.AuthSessionResponse{Ok: true})
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "internal", "could not encode session response")
		return
	}
	_, _ = w.Write(body)
}

func writeAuthError(writer http.ResponseWriter, status int, code, message string) {
	body, err := proto.Marshal(&protocol.ApiError{Code: code, Message: message})
	if err != nil {
		writer.WriteHeader(http.StatusInternalServerError)
		return
	}
	writer.Header().Set("Content-Type", "application/protobuf")
	writer.Header().Set("Cache-Control", "no-store")
	writer.WriteHeader(status)
	_, _ = writer.Write(body)
}

func (manager *Manager) logout(w http.ResponseWriter, request *http.Request) {
	if !sameOrigin(request) {
		http.Error(w, "same-origin request required", http.StatusForbidden)
		return
	}
	if cookie, err := request.Cookie(CookieName); err == nil {
		if err := manager.Revoke(cookie.Value); err != nil {
			http.Error(w, "could not close session", http.StatusInternalServerError)
			return
		}
	}
	http.SetCookie(w, &http.Cookie{Name: CookieName, Value: "", Path: "/", HttpOnly: true, Secure: request.TLS != nil, SameSite: http.SameSiteLaxMode, MaxAge: -1})
	w.WriteHeader(http.StatusNoContent)
}

func (manager *Manager) load() error {
	data, err := os.ReadFile(manager.path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return errors.New("read browser session store")
	}
	var saved persisted
	if err := json.Unmarshal(data, &saved); err != nil || saved.Sessions == nil {
		return errors.New("browser session store is invalid")
	}
	manager.sessions = saved.Sessions
	return nil
}

func (manager *Manager) save() error {
	if err := os.MkdirAll(filepath.Dir(manager.path), 0700); err != nil {
		return errors.New("prepare browser session store")
	}
	data, err := json.Marshal(persisted{Sessions: manager.sessions})
	if err != nil {
		return errors.New("encode browser session store")
	}
	temporary := manager.path + ".tmp"
	if err := os.WriteFile(temporary, data, 0600); err != nil {
		return errors.New("write browser session store")
	}
	if err := os.Rename(temporary, manager.path); err != nil {
		_ = os.Remove(temporary)
		return errors.New("replace browser session store")
	}
	if err := os.Chmod(manager.path, 0600); err != nil {
		return errors.New("restrict browser session store permissions")
	}
	return nil
}

func (manager *Manager) blocked(origin string, now time.Time) bool {
	manager.trimFailures(now)
	return len(manager.failures[origin]) >= maxFailures || len(manager.failures["*"]) >= maxGlobalFailures
}

func (manager *Manager) trimFailures(now time.Time) {
	cutoff := now.Add(-failureWindow)
	for origin, attempts := range manager.failures {
		kept := attempts[:0]
		for _, attempt := range attempts {
			if attempt.After(cutoff) {
				kept = append(kept, attempt)
			}
		}
		if len(kept) == 0 {
			delete(manager.failures, origin)
		} else {
			manager.failures[origin] = kept
		}
	}
	if len(manager.failures) > maxFailureOrigins {
		for origin := range manager.failures {
			if origin != "*" {
				delete(manager.failures, origin)
				if len(manager.failures) <= maxFailureOrigins {
					break
				}
			}
		}
	}
}

func sessionHash(token string) string {
	digest := sha256.Sum256([]byte(token))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}

func isPublicPath(path string) bool {
	return path == "/healthz" || path == "/auth/session" || path == "/auth/logout" ||
		path == "/codex-web/auth/login.js" || path == "/codex-web/auth/login.css" ||
		path == "/codex-web/protocol/runtime.js" || path == "/codex-web/protocol/generated.js" || path == "/codex-web/protocol/client.js"
}

func acceptsHTML(request *http.Request) bool {
	return strings.Contains(request.Header.Get("Accept"), "text/html")
}

func sameOrigin(request *http.Request) bool {
	origin := request.Header.Get("Origin")
	if origin == "" {
		return false
	}
	scheme := "http"
	if request.TLS != nil {
		scheme = "https"
	}
	return strings.EqualFold(origin, scheme+"://"+request.Host)
}

func safeMethod(method string) bool {
	return method == http.MethodGet || method == http.MethodHead
}

func writeSessionCookie(w http.ResponseWriter, request *http.Request, token string, now time.Time) {
	http.SetCookie(w, &http.Cookie{Name: CookieName, Value: token, Path: "/", HttpOnly: true, Secure: request.TLS != nil, SameSite: http.SameSiteLaxMode, Expires: now.Add(sessionTTL), MaxAge: int(sessionTTL.Seconds())})
}

func originKey(request *http.Request) string {
	host, _, err := net.SplitHostPort(request.RemoteAddr)
	if err == nil {
		return host
	}
	return request.RemoteAddr
}

const loginPage = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><link rel="stylesheet" href="/codex-web/auth/login.css"><title>Acceso a Codex Web</title></head><body><main class="card"><h1>Ingresa el código de acceso</h1><p>Escribe o pega el código de seis dígitos mostrado al iniciar el servicio.</p><form id="access-form"><div class="digits" role="group" aria-label="Código de acceso de seis dígitos"><input inputmode="numeric" autocomplete="one-time-code" aria-label="Dígito 1" maxlength="1" required><input inputmode="numeric" aria-label="Dígito 2" maxlength="1" required><input inputmode="numeric" aria-label="Dígito 3" maxlength="1" required><input inputmode="numeric" aria-label="Dígito 4" maxlength="1" required><input inputmode="numeric" aria-label="Dígito 5" maxlength="1" required><input inputmode="numeric" aria-label="Dígito 6" maxlength="1" required></div><button type="submit">Autorizar este dispositivo</button><p id="error" class="error" role="status" aria-live="polite"></p></form></main><script src="/codex-web/protocol/runtime.js" defer></script><script src="/codex-web/protocol/generated.js" defer></script><script src="/codex-web/protocol/client.js" defer></script><script src="/codex-web/auth/login.js" defer></script></body></html>`

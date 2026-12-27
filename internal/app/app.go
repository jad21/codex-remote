// Package app composes the HTTP application while keeping handlers in their owning subdomains.
package app

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/jad21/ki"
	"github.com/jad21/remoto/internal/auth"
	"github.com/jad21/remoto/internal/config"
	apiHandler "github.com/jad21/remoto/internal/handler/api"
	assetHandler "github.com/jad21/remoto/internal/handler/assets"
	wsproxy "github.com/jad21/remoto/internal/handler/websocket"
	"github.com/jad21/remoto/internal/models"
	"github.com/jad21/remoto/internal/notifications/registrations"
	"github.com/jad21/remoto/internal/protocol/dynamic"
	protocol "github.com/jad21/remoto/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/remoto/internal/protocol/httpcompress"
	"github.com/jad21/remoto/internal/repository/pins"
	"github.com/jad21/remoto/internal/repository/soundpreferences"
	"github.com/jad21/remoto/internal/repository/tags"
	"github.com/jad21/remoto/internal/service/daemon"
	"google.golang.org/protobuf/proto"
)

// Config is the explicit application boundary; values are injected by startup and tests.
type Config = config.Settings

// Services exposes the composed handler and shared instance-wide push store to startup workers.
type Services struct {
	Handler           http.Handler
	PushRegistrations models.PushRegistrationStore
}

const appVersion = "0.9.3"

// New builds the Codex Web HTTP application without starting a listener.
func New(settings Config) (http.Handler, error) {
	services, err := NewWithServices(settings)
	if err != nil {
		return nil, err
	}
	return services.Handler, nil
}

// NewWithServices composes HTTP handlers and returns the shared stores used by background workers.
func NewWithServices(settings Config) (*Services, error) {
	if strings.TrimSpace(settings.StaticDir) == "" {
		return nil, errors.New("static directory is required")
	}
	if strings.TrimSpace(settings.CustomAssetDir) == "" {
		settings.CustomAssetDir = "src/codex-web"
	}
	if !filepath.IsAbs(settings.WorkspaceRoot) || !filepath.IsAbs(settings.DefaultCWD) || !filepath.IsAbs(settings.UploadDir) {
		return nil, errors.New("workspace and upload paths must be absolute")
	}
	if info, err := os.Stat(settings.StaticDir); err != nil || !info.IsDir() {
		return nil, errors.New("static directory is unavailable")
	}
	assets, err := assetHandler.New(settings)
	if err != nil {
		return nil, err
	}
	instructions, err := os.ReadFile(settings.InstructionsPath)
	if err != nil {
		return nil, errors.New("Codex Web instructions are unavailable")
	}
	if strings.TrimSpace(string(instructions)) == "" {
		return nil, errors.New("Codex Web instructions must not be empty")
	}
	stateDir := settings.StateDir
	if stateDir == "" {
		stateDir = filepath.Join(settings.UploadDir, ".codex-web")
	}
	pinStore, err := pins.New(stateDir)
	if err != nil {
		return nil, err
	}
	tagStore, err := tags.New(stateDir)
	if err != nil {
		return nil, err
	}
	soundPreferenceStore, err := soundpreferences.New(stateDir)
	if err != nil {
		return nil, err
	}
	pushRegistrationStore, err := registrations.NewFileStore(filepath.Join(stateDir, "push", "fcm-registrations.json"))
	if err != nil {
		return nil, err
	}
	hub := wsproxy.NewHub()
	proxy := wsproxy.NewProxy(daemon.Endpoint{URL: settings.AppServerURL, Token: settings.AppServerToken, Socket: settings.AppServerSocket}, strings.TrimSpace(string(instructions)), settings.MaxMessageBytes, hub)
	proxy.PinStore = pinStore
	api, err := apiHandler.NewWithTags(settings, pinStore, hub, soundPreferenceStore, tagStore, pushRegistrationStore)
	if err != nil {
		return nil, err
	}

	app := ki.New()
	app.Get("/api/config", func(ctx *ki.Context) {
		httpcompress.Serve(ctx.Writer, ctx.Request, func(writer http.ResponseWriter) {
			maxBytes := settings.MaxUploadBytes
			maxFiles := settings.MaxUploadFiles
			maxTotal := settings.MaxUploadTotalBytes
			if maxBytes == 0 {
				maxBytes = config.DefaultMaxUploadBytes
			}
			if maxFiles == 0 {
				maxFiles = config.DefaultMaxUploadFiles
			}
			if maxTotal == 0 {
				maxTotal = config.DefaultMaxUploadTotalBytes
			}
			chatDefaultsJSON, err := json.Marshal(settings.ChatDefaults)
			if err != nil {
				writeProtoError(writer, http.StatusInternalServerError, "Could not encode public configuration")
				return
			}
			chatDefaults, err := dynamic.FromJSON(chatDefaultsJSON)
			if err != nil {
				writeProtoError(writer, http.StatusInternalServerError, "Could not encode public configuration")
				return
			}
			body := &protocol.PublicConfig{
				DefaultCwd: settings.DefaultCWD, WorkspaceRoot: settings.WorkspaceRoot,
				ChatDefaults: chatDefaults, ShowToolActivity: settings.ShowToolActivity,
				HistoryChunkBytes: uint64(settings.HistoryChunkBytes), ThreadListHttp: true,
				Uploads: &protocol.UploadLimits{MaxBytes: uint64(maxBytes), MaxFiles: uint32(maxFiles), MaxTotalBytes: uint64(maxTotal)},
				Version: appVersion,
			}
			writeProto(writer, http.StatusOK, body)
		})
	})
	app.Get("/healthz", func(ctx *ki.Context) {
		ready := true
		if settings.AppServerURL == "" {
			if info, err := os.Stat(settings.AppServerSocket); err != nil || info.Mode()&os.ModeSocket == 0 {
				ready = false
			}
		}
		status := http.StatusOK
		if !ready {
			status = http.StatusServiceUnavailable
		}
		backend := "unix"
		if settings.AppServerURL != "" {
			backend = "websocket"
		}
		writeJSON(ctx.Writer, status, map[string]any{"ok": ready, "backend": backend})
	})
	app.Get("/ws", func(ctx *ki.Context) { proxy.ServeHTTP(ctx.Writer, ctx.Request) })
	app.PathPrefix("/api/").Handle(func(ctx *ki.Context) { api.ServeHTTP(ctx.Writer, ctx.Request) })
	app.Get("/", func(ctx *ki.Context) { assets.ServeHTTP(ctx.Writer, ctx.Request) })
	// Las rutas de conversación entregan el mismo index sin interceptar otras rutas.
	app.PathPrefix("/thread/").Handle(func(ctx *ki.Context) { assets.ServeHTTP(ctx.Writer, ctx.Request) })
	app.Get("/manifest.webmanifest", func(ctx *ki.Context) { assets.ServeHTTP(ctx.Writer, ctx.Request) })
	app.Get("/service-worker.js", func(ctx *ki.Context) { assets.ServeHTTP(ctx.Writer, ctx.Request) })
	app.PathPrefix("/static/").Handle(func(ctx *ki.Context) { assets.ServeHTTP(ctx.Writer, ctx.Request) })
	app.PathPrefix("/codex-web/").Handle(func(ctx *ki.Context) { assets.ServeHTTP(ctx.Writer, ctx.Request) })
	var handler http.Handler = headSemantics(securityHeaders(app.Router))
	if settings.AccessCode != "" {
		accessManager, err := auth.New(settings.AccessCode, filepath.Join(stateDir, "browser-sessions.json"))
		if err != nil {
			return nil, err
		}
		secured := http.NewServeMux()
		accessManager.Routes(secured)
		secured.Handle("/", accessManager.Middleware(handler))
		handler = secured
	}
	return &Services{Handler: handler, PushRegistrations: pushRegistrationStore}, nil
}

// headSemantics mirrors aiohttp web.get: GET routes accept HEAD, retain GET headers/status,
// and suppress bodies. File handlers receive HEAD directly so large files are never buffered.
func headSemantics(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, request *http.Request) {
		if request.Method != http.MethodHead {
			next.ServeHTTP(w, request)
			return
		}
		if request.URL.Path == "/ws" {
			headWebSocket(next, w, request)
			return
		}
		if staticOrFileRoute(request.URL.Path) {
			response := &discardBody{ResponseWriter: w}
			next.ServeHTTP(response, request)
			response.finish()
			return
		}
		get := request.Clone(request.Context())
		get.Method = http.MethodGet
		result := &headCapture{header: make(http.Header)}
		next.ServeHTTP(result, get)
		copyHeaders(w.Header(), result.header)
		status := result.status
		if status == 0 {
			status = http.StatusOK
		}
		if status >= 200 && status != http.StatusNoContent && status != http.StatusNotModified {
			if w.Header().Get("Content-Length") == "" {
				w.Header().Set("Content-Length", strconv.Itoa(result.body.Len()))
			}
		}
		w.WriteHeader(status)
	})
}

func staticOrFileRoute(path string) bool {
	return strings.HasPrefix(path, "/static/") || strings.HasPrefix(path, "/codex-web/") ||
		path == "/api/files" || path == "/api/attachments" || path == "/api/host-images"
}

func headWebSocket(next http.Handler, w http.ResponseWriter, request *http.Request) {
	result := &headCapture{header: make(http.Header)}
	next.ServeHTTP(result, request)
	copyHeaders(w.Header(), result.header)
	status := http.StatusBadRequest
	if strings.EqualFold(request.Header.Get("Upgrade"), "websocket") {
		status = http.StatusMethodNotAllowed
		w.Header().Set("Allow", http.MethodGet)
	}
	w.WriteHeader(status)
}

type headCapture struct {
	header http.Header
	status int
	body   bytes.Buffer
}

func (capture *headCapture) Header() http.Header { return capture.header }
func (capture *headCapture) WriteHeader(status int) {
	if capture.status == 0 {
		capture.status = status
	}
}
func (capture *headCapture) Write(data []byte) (int, error) {
	if capture.status == 0 {
		capture.status = http.StatusOK
	}
	return capture.body.Write(data)
}

type discardBody struct {
	http.ResponseWriter
	status int
	bytes  int
}

func (response *discardBody) WriteHeader(status int) {
	if response.status == 0 {
		response.status = status
	}
}

func (response *discardBody) Write(data []byte) (int, error) {
	if response.status == 0 {
		response.status = http.StatusOK
	}
	response.bytes += len(data)
	return len(data), nil
}

func (response *discardBody) finish() {
	status := response.status
	if status == 0 {
		status = http.StatusOK
	}
	if status >= 200 && status != http.StatusNoContent && status != http.StatusNotModified && response.Header().Get("Content-Length") == "" {
		response.Header().Set("Content-Length", strconv.Itoa(response.bytes))
	}
	response.ResponseWriter.WriteHeader(status)
}

func copyHeaders(destination, source http.Header) {
	for key, values := range source {
		for _, value := range values {
			destination.Add(key, value)
		}
	}
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cache := "no-store"
		if strings.HasPrefix(r.URL.Path, "/static/") {
			cache = "no-cache"
		}
		w.Header().Set("Cache-Control", cache)
		w.Header().Set("Content-Security-Policy", "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		if r.URL.Path == "/" || strings.HasPrefix(r.URL.Path, "/static/") {
			w.Header().Set("Vary", "Accept-Encoding")
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeProto(w http.ResponseWriter, status int, message proto.Message) {
	body, err := proto.Marshal(message)
	if err != nil {
		writeProtoError(w, http.StatusInternalServerError, "Could not encode Protobuf response")
		return
	}
	w.Header().Set("Content-Type", "application/protobuf")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_, _ = w.Write(body)
}

func writeProtoError(w http.ResponseWriter, status int, message string) {
	writeProto(w, status, &protocol.ApiError{Code: "internal", Message: message})
}

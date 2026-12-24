// Package assets owns browser resources and local adaptations of Codex Web.
package assets

import (
	"bytes"
	"errors"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/jad21/remoto/internal/config"
)

var immutableAsset = regexp.MustCompile(`^/static/vendor/(?:[\w-]+-[0-9a-f]{16}\.(?:js|css)|fonts/[\w-]+-[A-Z0-9]{8}\.(?:woff2?|ttf))$`)

var customAssets = map[string]string{
	"agents/dismiss.js":            "agents/dismiss.cjs",
	"agents/transitions.js":        "agents/transitions.cjs",
	"agents/widget.js":             "agents/widget.js",
	"composer/widget.js":           "composer/widget.js",
	"context/usage.js":             "context/usage.cjs",
	"context/widget.js":            "context/widget.js",
	"grouping.js":                  "grouping.cjs",
	"images/preview.js":            "images/preview.cjs",
	"queue/model.js":               "queue/model.cjs",
	"queue/widget.js":              "queue/widget.js",
	"questions/model.js":           "questions/model.cjs",
	"questions/widget.js":          "questions/widget.js",
	"skills/catalog.js":            "skills/catalog.cjs",
	"skills/widget.js":             "skills/widget.js",
	"sound/notifications.js":       "sound/notifications.cjs",
	"themes/model.js":              "themes/model.cjs",
	"themes/widget.js":             "themes/widget.js",
	"threads/navigation.js":        "threads/navigation.cjs",
	"threads/settings.js":          "threads/settings.cjs",
	"threads/activity.js":          "threads/activity.cjs",
	"threads/activity-dom.js":      "threads/activity-dom.cjs",
	"threads/status.js":            "threads/status.cjs",
	"threads/subagents-widget.js":  "threads/subagents-widget.js",
	"threads/subagents.js":         "threads/subagents.cjs",
	"threads/title-widget.js":      "threads/title-widget.js",
	"threads/title.js":             "threads/title.cjs",
	"threads/widget.js":            "threads/widget.js",
	"workspaces.css":               "workspaces.css",
	"assets/notification-beep.ogg": "assets/notification-beep.ogg",
	"assets/question-beep.ogg":     "assets/question-beep.ogg",
}

// Handler serves upstream static files and explicit local browser resources.
type Handler struct {
	staticRoot  string
	customRoot  string
	index       string
	application string
}

// New validates and resolves resource roots before any route is registered.
func New(settings config.Settings) (*Handler, error) {
	staticRoot, err := resourceRoot(settings.StaticDir)
	if err != nil {
		return nil, err
	}
	customRoot, err := resourceRoot(settings.CustomAssetDir)
	if err != nil {
		return nil, err
	}
	upstreamIndex, err := os.ReadFile(filepath.Join(staticRoot, "index.html"))
	if err != nil {
		return nil, errors.New("Codex Web upstream index is unavailable")
	}
	upstreamApp, err := os.ReadFile(filepath.Join(staticRoot, "app.js"))
	if err != nil {
		return nil, errors.New("Codex Web upstream application script is unavailable")
	}
	index, err := AdaptIndex(string(upstreamIndex))
	if err != nil {
		return nil, err
	}
	application, err := AdaptScript(string(upstreamApp))
	if err != nil {
		return nil, err
	}
	return &Handler{staticRoot: staticRoot, customRoot: customRoot, index: index, application: application}, nil
}

// Register exposes the browser resource contract on a standard HTTP mux.
func Register(mux *http.ServeMux, handler *Handler) {
	mux.Handle("GET /{$}", http.HandlerFunc(handler.serveIndex))
	mux.Handle("GET /thread/{id}", handler)
	mux.Handle("GET /manifest.webmanifest", handler.fixedStatic("manifest.webmanifest"))
	mux.Handle("GET /service-worker.js", handler.fixedStatic("service-worker.js"))
	mux.Handle("GET /static/{path...}", handler)
	mux.Handle("GET /codex-web/{path...}", handler)
}

// ServeHTTP dispatches only known static namespaces; application APIs remain separate.
func (handler *Handler) ServeHTTP(w http.ResponseWriter, request *http.Request) {
	if request.Method != http.MethodGet && request.Method != http.MethodHead {
		http.NotFound(w, request)
		return
	}
	switch {
	case request.URL.Path == "/":
		handler.serveIndex(w, request)
	case validThreadPagePath(request.URL.Path):
		handler.serveIndex(w, request)
	case request.URL.Path == "/manifest.webmanifest":
		handler.fixedStatic("manifest.webmanifest").ServeHTTP(w, request)
	case request.URL.Path == "/service-worker.js":
		handler.fixedStatic("service-worker.js").ServeHTTP(w, request)
	case strings.HasPrefix(request.URL.Path, "/static/"):
		handler.serveStatic(w, request, strings.TrimPrefix(request.URL.Path, "/static/"))
	case strings.HasPrefix(request.URL.Path, "/codex-web/"):
		handler.serveCustom(w, request, strings.TrimPrefix(request.URL.Path, "/codex-web/"))
	default:
		http.NotFound(w, request)
	}
}

// Sirve únicamente la ruta de conversación de un segmento, sin convertir otras rutas en SPA.
func validThreadPagePath(value string) bool {
	if !strings.HasPrefix(value, "/thread/") {
		return false
	}
	id := strings.TrimPrefix(value, "/thread/")
	return id != "" && id != "." && id != ".." && len(id) <= 256 && !strings.Contains(id, "/")
}

func (handler *Handler) serveIndex(w http.ResponseWriter, request *http.Request) {
	handler.serveBytes(w, request, "index.html", []byte(handler.index))
}

func (handler *Handler) fixedStatic(name string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, request *http.Request) {
		if request.Method != http.MethodGet && request.Method != http.MethodHead {
			http.NotFound(w, request)
			return
		}
		if !handler.serveFile(w, request, handler.staticRoot, name, true) {
			http.NotFound(w, request)
		}
	})
}

func (handler *Handler) serveStatic(w http.ResponseWriter, request *http.Request, relative string) {
	if !handler.serveFile(w, request, handler.staticRoot, relative, true) {
		http.NotFound(w, request)
	}
}

func (handler *Handler) serveCustom(w http.ResponseWriter, request *http.Request, route string) {
	if route == "app.js" {
		handler.serveBytes(w, request, "app.js", []byte(handler.application))
		return
	}
	name, ok := customAssets[route]
	if !ok || !handler.serveFile(w, request, handler.customRoot, name, false) {
		http.NotFound(w, request)
	}
}

func (handler *Handler) serveBytes(w http.ResponseWriter, request *http.Request, name string, content []byte) {
	w.Header().Set("Cache-Control", "no-store")
	if request.URL.Path == "/" {
		w.Header().Set("Vary", "Accept-Encoding")
	}
	if strings.HasSuffix(name, ".js") {
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	}
	http.ServeContent(w, request, name, time.Time{}, bytes.NewReader(content))
}

func (handler *Handler) serveFile(w http.ResponseWriter, request *http.Request, root, relative string, upstream bool) bool {
	name, ok := safeFile(root, relative)
	if !ok {
		return false
	}
	file, err := os.Open(name)
	if err != nil {
		return false
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return false
	}
	if upstream && strings.HasPrefix(request.URL.Path, "/static/") {
		if immutableAsset.MatchString(request.URL.Path) {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
	} else {
		w.Header().Set("Cache-Control", "no-store")
	}
	if request.URL.Path == "/" || strings.HasPrefix(request.URL.Path, "/static/") {
		w.Header().Set("Vary", "Accept-Encoding")
	}
	if strings.HasSuffix(name, ".ogg") {
		w.Header().Set("Content-Type", "audio/ogg")
	} else if strings.HasSuffix(name, ".js") || strings.HasSuffix(name, ".cjs") {
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	} else if filepath.Base(name) == "manifest.webmanifest" {
		w.Header().Set("Content-Type", "application/manifest+json")
	}
	if request.URL.Path == "/service-worker.js" {
		w.Header().Set("Service-Worker-Allowed", "/")
	}
	http.ServeContent(w, request, filepath.Base(name), info.ModTime(), file)
	return true
}

func resourceRoot(value string) (string, error) {
	if strings.TrimSpace(value) == "" {
		return "", os.ErrInvalid
	}
	root, err := filepath.Abs(value)
	if err != nil {
		return "", err
	}
	root, err = filepath.EvalSymlinks(root)
	if err != nil {
		return "", err
	}
	info, err := os.Stat(root)
	if err != nil {
		return "", err
	}
	if !info.IsDir() {
		return "", os.ErrInvalid
	}
	return root, nil
}

func safeFile(root, relative string) (string, bool) {
	if relative == "" || strings.Contains(relative, `\`) {
		return "", false
	}
	clean := path.Clean(relative)
	if clean != relative || clean == "." || strings.HasPrefix(clean, "../") || path.IsAbs(clean) {
		return "", false
	}
	name := filepath.Join(root, filepath.FromSlash(clean))
	resolved, err := filepath.EvalSymlinks(name)
	if err != nil {
		return "", false
	}
	if resolved != root && !strings.HasPrefix(resolved, root+string(os.PathSeparator)) {
		return "", false
	}
	return resolved, true
}

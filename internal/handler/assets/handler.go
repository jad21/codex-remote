// Package assets owns browser resources and local adaptations of Codex Web.
package assets

import (
	"bytes"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/resources"
)

var immutableAsset = regexp.MustCompile(`^/static/vendor/(?:[\w-]+-[0-9a-f]{16}\.(?:js|css)|fonts/[\w-]+-[A-Z0-9]{8}\.(?:woff2?|ttf))$`)

var customAssets = map[string]string{
	"agents/dismiss.js":                 "agents/dismiss.cjs",
	"agents/transitions.js":             "agents/transitions.cjs",
	"agents/widget.js":                  "agents/widget.js",
	"auth/widget.js":                    "auth/widget.js",
	"auth/login.js":                     "auth/login.js",
	"auth/login.css":                    "auth/login.css",
	"composer/widget.js":                "composer/widget.js",
	"composer/implement-plan/model.js":  "composer/implement-plan/model.cjs",
	"composer/implement-plan/widget.js": "composer/implement-plan/widget.js",
	"composer/options.js":               "composer/options.js",
	"composer/submission.js":            "composer/submission.js",
	"conversation-actions/hold.js":      "conversation-actions/hold.js",
	"context/usage.js":                  "context/usage.cjs",
	"context/widget.js":                 "context/widget.js",
	"collaboration-mode/model.js":       "collaboration-mode/model.cjs",
	"collaboration-mode/widget.js":      "collaboration-mode/widget.js",
	"grouping.js":                       "grouping.cjs",
	"images/preview.js":                 "images/preview.cjs",
	"protocol/runtime.js":               "protocol/third-party/protobuf.min.js",
	"protocol/generated.js":             "protocol/generated/codex-web-proto.min.js",
	"protocol/client.js":                "protocol/client.cjs",
	"queue/model.js":                    "queue/model.cjs",
	"queue/widget.js":                   "queue/widget.js",
	"questions/model.js":                "questions/model.cjs",
	"questions/widget.js":               "questions/widget.js",
	"skills/catalog.js":                 "skills/catalog.cjs",
	"skills/widget.js":                  "skills/widget.js",
	"sound/notifications.js":            "sound/notifications.cjs",
	"themes/model.js":                   "themes/model.cjs",
	"themes/bootstrap.js":               "themes/bootstrap.js",
	"branding/favicon-32.png":           "branding/favicon-32.png",
	"branding/apple-touch-icon.png":     "branding/apple-touch-icon.png",
	"branding/icon-192.png":             "branding/icon-192.png",
	"branding/icon-512.png":             "branding/icon-512.png",
	"themes/widget.js":                  "themes/widget.js",
	"tags/model.js":                     "tags/model.cjs",
	"tags/widget.js":                    "tags/widget.js",
	"tags/tags.css":                     "tags/tags.css",
	"threads/navigation.js":             "threads/navigation.cjs",
	"threads/processes/model.js":        "threads/processes/model.cjs",
	"threads/processes/widget.js":       "threads/processes/widget.js",
	"threads/subagent-settings.js":      "threads/subagent-settings.cjs",
	"threads/settings.js":               "threads/settings.cjs",
	"threads/activity.js":               "threads/activity.cjs",
	"threads/activity-dom.js":           "threads/activity-dom.cjs",
	"threads/status.js":                 "threads/status.cjs",
	"threads/subagents-widget.js":       "threads/subagents-widget.js",
	"threads/subagents.js":              "threads/subagents.cjs",
	"threads/title-widget.js":           "threads/title-widget.js",
	"threads/title.js":                  "threads/title.cjs",
	"threads/widget.js":                 "threads/widget.js",
	"files/panel.js":                    "files/panel.js",
	"files/panel.css":                   "files/panel.css",
	"files/vendor/quercus-treeview.js":  "files/third-party/quercus-treeview.js",
	"files/vendor/quercus-treeview.css": "files/third-party/quercus-treeview.css",
	"workspaces.css":                    "workspaces.css",
	"assets/notification-beep.ogg":      "assets/notification-beep.ogg",
	"assets/question-beep.ogg":          "assets/question-beep.ogg",
}

// Handler serves upstream static files and explicit local browser resources.
type Handler struct {
	staticRoot  string
	customRoot  string
	staticFS    fs.FS
	customFS    fs.FS
	index       string
	application string
	authEnabled bool
}

// New validates and resolves resource roots before any route is registered.
func New(settings config.Settings) (*Handler, error) {
	var staticRoot, customRoot string
	var staticFS, customFS fs.FS
	var err error
	if strings.TrimSpace(settings.StaticDir) == "" {
		staticFS = resources.Static()
	} else if staticRoot, err = resourceRoot(settings.StaticDir); err != nil {
		return nil, err
	}
	if strings.TrimSpace(settings.CustomAssetDir) == "" {
		customFS = resources.Custom()
	} else if customRoot, err = resourceRoot(settings.CustomAssetDir); err != nil {
		return nil, err
	}
	upstreamIndex, err := readResource(staticRoot, staticFS, "index.html")
	if err != nil {
		return nil, errors.New("Codex Web upstream index is unavailable")
	}
	upstreamApp, err := readResource(staticRoot, staticFS, "app.js")
	if err != nil {
		return nil, errors.New("Codex Web upstream application script is unavailable")
	}
	index, err := AdaptIndex(string(upstreamIndex))
	if err != nil {
		return nil, err
	}
	index, err = injectThemeBootstrap(index)
	if err != nil {
		return nil, err
	}
	index, err = injectBranding(index)
	if err != nil {
		return nil, err
	}
	index, err = injectWorkspacePanel(index)
	if err != nil {
		return nil, err
	}
	if settings.AccessCode != "" {
		index, err = injectAuthWidget(index)
		if err != nil {
			return nil, err
		}
	}
	application, err := AdaptScript(string(upstreamApp))
	if err != nil {
		return nil, err
	}
	return &Handler{staticRoot: staticRoot, customRoot: customRoot, staticFS: staticFS, customFS: customFS, index: index, application: application, authEnabled: settings.AccessCode != ""}, nil
}

// readResource selects one configured source; it never falls back after an explicit path fails.
func readResource(root string, source fs.FS, relative string) ([]byte, error) {
	if source != nil {
		return fs.ReadFile(source, relative)
	}
	return os.ReadFile(filepath.Join(root, filepath.FromSlash(relative)))
}

// injectBranding utiliza los iconos propios sin modificar el HTML del proveedor.
func injectBranding(index string) (string, error) {
	const favicon = `<link rel="icon" href="/static/icons/app-icon.svg" type="image/svg+xml">`
	const apple = `<link rel="apple-touch-icon" sizes="180x180" href="/static/icons/apple-touch-icon.png">`
	const brand = `<a class="brand-home" href="/"><strong>Codex</strong></a>`
	if strings.Count(index, favicon) != 1 || strings.Count(index, apple) != 1 || strings.Count(index, brand) != 1 {
		return "", errors.New("branding icon anchors are unavailable")
	}
	index = strings.Replace(index, favicon, `<link rel="icon" href="/codex-web/branding/favicon-32.png" type="image/png" sizes="32x32">`, 1)
	index = strings.Replace(index, apple, `<link rel="apple-touch-icon" sizes="180x180" href="/codex-web/branding/apple-touch-icon.png">`, 1)
	// Objetivo: mostrar la misma identidad en el menú sin duplicar el nombre accesible.
	return strings.Replace(index, brand, `<a class="brand-home" href="/"><img class="brand-icon" src="/codex-web/branding/favicon-32.png" width="24" height="24" alt=""><strong>Codex</strong></a>`, 1), nil
}

func injectAuthWidget(index string) (string, error) {
	const anchor = "</body>"
	if strings.Count(index, anchor) != 1 {
		return "", errors.New("authentication widget anchor is unavailable")
	}
	script := `<script src="/codex-web/auth/widget.js" defer></script>` + "\n"
	return strings.Replace(index, anchor, script+anchor, 1), nil
}

// injectThemeBootstrap aplica la paleta local antes del primer script sin modificar el proveedor.
func injectThemeBootstrap(index string) (string, error) {
	const legacyTheme = `<script src="/static/theme.js"></script>`
	const stylesheet = `<link rel="stylesheet" href="/static/style.css">`
	if strings.Count(index, legacyTheme) != 1 || strings.Count(index, stylesheet) != 1 || strings.Index(index, legacyTheme) > strings.Index(index, stylesheet) {
		return "", errors.New("theme bootstrap anchors are unavailable")
	}
	return strings.Replace(index, legacyTheme, `<script src="/codex-web/themes/bootstrap.js"></script>`+"\n    "+legacyTheme, 1), nil
}

// Register exposes the browser resource contract on a standard HTTP mux.
func Register(mux *http.ServeMux, handler *Handler) {
	mux.Handle("GET /{$}", http.HandlerFunc(handler.serveIndex))
	mux.Handle("GET /thread/{id}", handler)
	mux.Handle("GET /manifest.webmanifest", handler)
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
		if !handler.serveFile(w, request, handler.customRoot, handler.customFS, "branding/manifest.webmanifest", false) {
			http.NotFound(w, request)
		}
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
	if handler.authEnabled {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
	}
	handler.serveBytes(w, request, "index.html", []byte(handler.index))
}

func (handler *Handler) fixedStatic(name string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, request *http.Request) {
		if request.Method != http.MethodGet && request.Method != http.MethodHead {
			http.NotFound(w, request)
			return
		}
		if !handler.serveFile(w, request, handler.staticRoot, handler.staticFS, name, true) {
			http.NotFound(w, request)
		}
	})
}

func (handler *Handler) serveStatic(w http.ResponseWriter, request *http.Request, relative string) {
	// Mantener las URL upstream mientras el árbol distribuible evita carpetas vendor.
	if strings.HasPrefix(relative, "vendor/") {
		relative = "third-party/" + strings.TrimPrefix(relative, "vendor/")
	}
	if !handler.serveFile(w, request, handler.staticRoot, handler.staticFS, relative, true) {
		http.NotFound(w, request)
	}
}

func (handler *Handler) serveCustom(w http.ResponseWriter, request *http.Request, route string) {
	if route == "app.js" {
		handler.serveBytes(w, request, "app.js", []byte(handler.application))
		return
	}
	name, ok := customAssets[route]
	if !ok || !handler.serveFile(w, request, handler.customRoot, handler.customFS, name, false) {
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

func (handler *Handler) serveFile(w http.ResponseWriter, request *http.Request, root string, source fs.FS, relative string, upstream bool) bool {
	if relative == "" || !fs.ValidPath(relative) {
		return false
	}
	name := relative
	var content []byte
	var modTime time.Time
	if source != nil {
		file, err := source.Open(relative)
		if err != nil {
			return false
		}
		defer file.Close()
		info, err := file.Stat()
		if err != nil || !info.Mode().IsRegular() {
			return false
		}
		content, err = io.ReadAll(file)
		if err != nil {
			return false
		}
		modTime = info.ModTime()
	} else {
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
		content, err = io.ReadAll(file)
		if err != nil {
			return false
		}
		modTime = info.ModTime()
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
	http.ServeContent(w, request, filepath.Base(name), modTime, bytes.NewReader(content))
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

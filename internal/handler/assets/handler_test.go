package assets

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jad21/codex-remote/internal/config"
)

// Objetivo: servir los recursos incluidos cuando no hay checkout ni rutas locales configuradas.
// Flujo: configuración de recursos vacía → distribución embebida → rutas públicas disponibles.
func TestServesEmbeddedDistributionWithoutLocalPaths(t *testing.T) {
	handler, err := New(config.Settings{})
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/", "/static/style.css", "/codex-web/protocol/runtime.js"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusOK || response.Body.Len() == 0 {
			t.Errorf("%s status=%d body size=%d", path, response.Code, response.Body.Len())
		}
	}
}

// Objetivo: mantener las URL upstream aunque el árbol distribuible renombre vendor a third-party.
// Flujo: GET público /static/vendor → lectura segura desde third-party → mismo MIME y contenido.
func TestPublicStaticVendorURLMapsToThirdPartyDirectory(t *testing.T) {
	settings := fixture(t)
	name := filepath.Join(settings.StaticDir, "third-party", "module.js")
	if err := os.MkdirAll(filepath.Dir(name), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(name, []byte("third-party-module"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := fixtureHandler(settings)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/static/vendor/module.js", nil))
	if response.Code != http.StatusOK || response.Body.String() != "third-party-module" || !strings.HasPrefix(response.Header().Get("Content-Type"), "text/javascript") {
		t.Fatalf("status=%d type=%q body=%q", response.Code, response.Header().Get("Content-Type"), response.Body.String())
	}
}

// Objetivo: conservar el index local adaptado y los nombres públicos de los recursos.
// Flujo: GET index/app.js → se sirven las versiones propias y no los originales upstream.
func TestServesAdaptedIndexAndApplication(t *testing.T) {
	settings := fixture(t)
	if err := os.MkdirAll(filepath.Join(settings.CustomAssetDir, "generated"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(settings.CustomAssetDir, "generated", "index.html"), []byte("adapted-index"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(settings.CustomAssetDir, "generated", "app.js"), []byte("adapted-script"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := fixtureHandler(settings)
	for path, want := range map[string]string{"/": "adapted-index", "/codex-web/app.js": "adapted-script"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusOK || strings.TrimSpace(response.Body.String()) != want {
			t.Fatalf("%s status=%d body=%q", path, response.Code, response.Body.String())
		}
	}
}

// Objetivo: abrir conversaciones por rutas legibles sin exponer otras rutas de la aplicación.
// Flujo: ruta de chat válida → index; segmentos extra o ausentes → no encontrado.
func TestChatPathsServeIndex(t *testing.T) {
	handler := fixtureHandler(fixture(t))
	mux := http.NewServeMux()
	Register(mux, handler)
	for _, item := range []struct {
		path string
		want int
	}{
		{"/thread/abc-123", http.StatusOK}, {"/thread/", http.StatusNotFound},
		{"/thread/a/b", http.StatusNotFound},
	} {
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, httptest.NewRequest(http.MethodGet, item.path, nil))
		if response.Code != item.want {
			t.Errorf("%s: got %d, want %d", item.path, response.Code, item.want)
		}
	}
}

// Objetivo: conservar las rutas de módulos locales, incluido el binding previo a los widgets de conversación.
// Flujo: GET ruta pública .js → archivo local mapeado → JavaScript servido con el MIME correcto.
func TestServesCustomModulesAndImagePreview(t *testing.T) {
	settings := fixture(t)
	for path, content := range map[string]string{
		"images/preview.cjs":           "preview-module",
		"threads/title.cjs":            "title-module",
		"threads/activity.cjs":         "activity-module",
		"conversation-actions/hold.js": "hold-action-binding",
	} {
		name := filepath.Join(settings.CustomAssetDir, filepath.FromSlash(path))
		if err := os.MkdirAll(filepath.Dir(name), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	handler := fixtureHandler(settings)
	for path, want := range map[string]string{
		"/codex-web/images/preview.js":            "preview-module",
		"/codex-web/threads/title.js":             "title-module",
		"/codex-web/threads/activity.js":          "activity-module",
		"/codex-web/conversation-actions/hold.js": "hold-action-binding",
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusOK || strings.TrimSpace(response.Body.String()) != want || !strings.HasPrefix(response.Header().Get("Content-Type"), "text/javascript") {
			t.Fatalf("%s status=%d type=%q body=%q", path, response.Code, response.Header().Get("Content-Type"), response.Body.String())
		}
	}
}

// Objetivo: publicar únicamente recursos dentro de sus raíces configuradas.
// Flujo: traversal, método no permitido o ruta oculta → no se lee archivo local.
func TestRejectsTraversalUnknownAndUnsupportedMethod(t *testing.T) {
	settings := fixture(t)
	secret := filepath.Join(filepath.Dir(settings.CustomAssetDir), "secret.txt")
	if err := os.WriteFile(secret, []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := fixtureHandler(settings)
	for _, request := range []*http.Request{
		httptest.NewRequest(http.MethodGet, "/codex-web/../secret.txt", nil),
		httptest.NewRequest(http.MethodPost, "/codex-web/threads/title.js", nil),
		httptest.NewRequest(http.MethodGet, "/codex-web/private.txt", nil),
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusNotFound && response.Code != http.StatusMethodNotAllowed {
			t.Fatalf("%s status=%d body=%q", request.URL.Path, response.Code, response.Body.String())
		}
		if strings.Contains(response.Body.String(), "secret") {
			t.Fatal("se filtró un archivo fuera de la raíz local")
		}
	}
}

// Objetivo: mantener las rutas PWA y las reglas de caché de upstream.
// Flujo: Register → GET estático mutable/inmutable y service worker → tipos y cabeceras públicas.
func TestRegisterPreservesPWAAndStaticCacheContract(t *testing.T) {
	settings := fixture(t)
	branding := filepath.Join(settings.CustomAssetDir, "branding")
	if err := os.MkdirAll(branding, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(branding, "manifest.webmanifest"), []byte(`{"name":"Codex"}`), 0o600); err != nil {
		t.Fatal(err)
	}
	for name, content := range map[string]string{
		"manifest.webmanifest":                   `{"name":"Codex"}`,
		"service-worker.js":                      "self.skipWaiting()",
		"third-party/module-1234567890abcdef.js": "immutable-module",
		"third-party/module.js":                  "mutable-module",
	} {
		path := filepath.Join(settings.StaticDir, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	handler := fixtureHandler(settings)
	mux := http.NewServeMux()
	Register(mux, handler)
	for path, want := range map[string]struct {
		cache, contentType, workerAllowed string
	}{
		"/manifest.webmanifest":                     {"no-store", "application/manifest+json", ""},
		"/service-worker.js":                        {"no-store", "text/javascript", "/"},
		"/static/vendor/module-1234567890abcdef.js": {"public, max-age=31536000, immutable", "text/javascript", ""},
		"/static/vendor/module.js":                  {"no-cache", "text/javascript", ""},
	} {
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusOK || response.Header().Get("Cache-Control") != want.cache || !strings.HasPrefix(response.Header().Get("Content-Type"), want.contentType) || response.Header().Get("Service-Worker-Allowed") != want.workerAllowed {
			t.Fatalf("%s status=%d headers=%v", path, response.Code, response.Header())
		}
	}
}

func fixture(t *testing.T) config.Settings {
	t.Helper()
	root := t.TempDir()
	static := filepath.Join(root, "static")
	custom := filepath.Join(root, "custom")
	if err := os.MkdirAll(static, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(custom, 0o700); err != nil {
		t.Fatal(err)
	}
	return config.Settings{StaticDir: static, CustomAssetDir: custom}
}

func fixtureHandler(settings config.Settings) *Handler {
	return &Handler{staticRoot: settings.StaticDir, customRoot: settings.CustomAssetDir,
		index: "adapted-index", application: "adapted-script"}
}

// Objetivo: aplicar la paleta local antes de que el CSS pueda pintar la página.
// Flujo: index adaptado → bootstrap síncrono → primer script → hoja de estilos.
func TestThemeBootstrapPrecedesStylesheet(t *testing.T) {
	index := `<head><script src="/static/theme.js"></script><link rel="stylesheet" href="/static/style.css"></head>`
	got, err := injectThemeBootstrap(index)
	if err != nil {
		t.Fatal(err)
	}
	script := strings.Index(got, `<script src="/codex-web/themes/bootstrap.js"></script>`)
	legacy := strings.Index(got, `<script src="/static/theme.js"></script>`)
	css := strings.Index(got, `<link rel="stylesheet" href="/static/style.css">`)
	if script < 0 || legacy < 0 || css < 0 || script >= legacy || legacy >= css {
		t.Fatalf("bootstrap not before stylesheet: %s", got)
	}
	if _, err := injectThemeBootstrap(`<head></head>`); err == nil {
		t.Fatal("missing stylesheet must fail explicitly")
	}
}

// Objetivo: reemplazar ambos iconos del documento sin modificar la distribución upstream.
// Flujo: index adaptado → favicon y Apple Touch apuntan a recursos propios.
func TestBrandingReplacesDocumentIcons(t *testing.T) {
	index := `<head><link rel="icon" href="/static/icons/app-icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" sizes="180x180" href="/static/icons/apple-touch-icon.png"></head><a class="brand-home" href="/"><strong>Codex</strong></a>`
	got, err := injectBranding(index)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(got, `/codex-web/branding/favicon-32.png`) || !strings.Contains(got, `/codex-web/branding/apple-touch-icon.png`) || strings.Contains(got, `/static/icons/`) {
		t.Fatalf("branding not replaced: %s", got)
	}
	if _, err := injectBranding(`<head></head>`); err == nil {
		t.Fatal("missing icon anchors must fail explicitly")
	}
}

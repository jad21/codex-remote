package assets

import (
	"encoding/json"
	"image"
	_ "image/png"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jad21/codex-remote/internal/config"
)

// Objetivo: comprobar que el HTML, el manifiesto y los tamaños servidos usan el icono propio.
// Flujo: GET index → iconos propios; GET manifiesto → recursos válidos con tamaños correctos.
func TestOwnBrandingServedByRealHandler(t *testing.T) {
	root, err := filepath.Abs(filepath.Join("..", "..", ".."))
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{StaticDir: filepath.Join(root, "upstream/codex-web/static"), CustomAssetDir: filepath.Join(root, "src/codex-web")})
	if err != nil {
		t.Fatal(err)
	}
	get := func(path string) *httptest.ResponseRecorder {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != 200 {
			t.Fatalf("%s: %d", path, response.Code)
		}
		return response
	}
	index := get("/").Body.String()
	// Criterio: la marca visible conserva el enlace y muestra el icono junto al nombre.
	// Flujo: HTML servido → enlace de marca → imagen decorativa + nombre accesible.
	if !strings.Contains(index, `<a class="brand-home" href="/"><img`) || !strings.Contains(index, `alt=""`) || !strings.Contains(index, `<strong>Codex</strong></a>`) {
		t.Fatal("sidebar brand missing its icon or accessible name")
	}
	if !strings.Contains(index, "/codex-web/branding/favicon-32.png") || !strings.Contains(index, "/codex-web/branding/apple-touch-icon.png") {
		t.Fatal("index missing own icons")
	}
	if !strings.Contains(index, "/codex-web/themes/bootstrap.js") {
		t.Fatal("theme bootstrap missing")
	}
	var manifest struct {
		Icons []struct {
			Src   string `json:"src"`
			Sizes string `json:"sizes"`
		} `json:"icons"`
	}
	if err := json.Unmarshal(get("/manifest.webmanifest").Body.Bytes(), &manifest); err != nil || len(manifest.Icons) != 2 {
		t.Fatalf("manifest invalid: %v", err)
	}
	for path, size := range map[string]int{"/codex-web/branding/favicon-32.png": 32, "/codex-web/branding/apple-touch-icon.png": 180, "/codex-web/branding/icon-192.png": 192, "/codex-web/branding/icon-512.png": 512} {
		response := get(path)
		cfg, kind, err := image.DecodeConfig(response.Body)
		if err != nil || kind != "png" || cfg.Width != size || cfg.Height != size {
			t.Fatalf("%s invalid image: %v", path, err)
		}
	}
	for _, icon := range manifest.Icons {
		if !strings.HasPrefix(icon.Src, "/codex-web/branding/") {
			t.Fatalf("manifest references upstream icon: %s", icon.Src)
		}
	}
}

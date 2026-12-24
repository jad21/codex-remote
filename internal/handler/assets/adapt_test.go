package assets

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/jad21/remoto/internal/config"
)

// Objetivo: producir exactamente la salida de app.py/adapter.py para upstream fijado.
// Flujo: cargar upstream y referencia generada → adaptar en Go → comparación byte por byte.
func TestPinnedAdaptationMatchesExistingReference(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	settings := config.Settings{
		StaticDir:      filepath.Join(root, "vendor/sjtrny-codex-web/static"),
		CustomAssetDir: filepath.Join(root, "src/codex-web"),
	}
	handler, err := New(settings)
	if err != nil {
		t.Fatal(err)
	}
	for name, got := range map[string]string{"index.html": handler.index, "app.js": handler.application} {
		want, err := os.ReadFile(filepath.Join(settings.CustomAssetDir, "generated", name))
		if err != nil {
			t.Fatal(err)
		}
		if string(want) != got {
			t.Fatalf("Go adaptation differs from existing Python reference for %s", name)
		}
	}
}

// Objetivo: detectar cualquier cambio upstream, incluso uno fuera de los anclajes editados.
// Flujo: fuente fijada con bytes añadidos → rechazo explícito antes de servir recursos.
func TestPinnedAdaptationRejectsUpstreamDrift(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	source, err := os.ReadFile(filepath.Join(root, "vendor/sjtrny-codex-web/static/app.js"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := AdaptScript(string(source) + "\n// upstream drift\n"); err == nil {
		t.Fatal("upstream no fijado debe rechazarse")
	}
}

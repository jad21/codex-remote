package assets

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jad21/remoto/internal/config"
)

// Objetivo: verificar que la adaptación versionada sirve los codecs y negocia WebSocket Protobuf.
// Flujo: cargar upstream fijado → aplicar parches estrictos → comprobar scripts y sobre binario.
func TestPinnedAdaptationIncludesProtobufTransport(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	settings := config.Settings{StaticDir: filepath.Join(root, "vendor/sjtrny-codex-web/static"), CustomAssetDir: filepath.Join(root, "src/codex-web")}
	handler, err := New(settings)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"/codex-web/protocol/runtime.js", "/codex-web/protocol/generated.js", "/codex-web/protocol/client.js"} {
		if !strings.Contains(handler.index, want) {
			t.Fatalf("adapted index missing %q", want)
		}
	}
	for _, want := range []string{"CodexWebProtocolClient.encodeRPC(message)", "codexweb.protobuf.v1", "CodexWebProtocolClient.decodeRPC(event.data)"} {
		if !strings.Contains(handler.application, want) {
			t.Fatalf("adapted application missing %q", want)
		}
	}
	for _, want := range []string{"preparedAsyncQuestionDrafts", "appendAsyncResponseDraft(", "key, turnDrafts.questions"} {
		if !strings.Contains(handler.application, want) {
			t.Fatalf("adapted application missing async question accumulation contract %q", want)
		}
	}
}

// Objetivo: asegurar que el contrato de limpieza del compositor se sirve junto con el app.js adaptado.
// Flujo: GET del asset → HTTP 200 → helper de ACK disponible en el recurso enviado al navegador.
func TestComposerSubmissionAssetIsServed(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{
		StaticDir:      filepath.Join(root, "vendor/sjtrny-codex-web/static"),
		CustomAssetDir: filepath.Join(root, "src/codex-web"),
	})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest("GET", "/codex-web/composer/submission.js", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != 200 || !strings.Contains(response.Body.String(), "shouldClearConfirmedComposerText") {
		t.Fatalf("composer submission asset missing or stale: status=%d", response.Code)
	}
}

// Objetivo: servir y cargar el acceso directo del menú sin depender de archivos generados.
// Flujo: index adaptado referencia el recurso → GET devuelve el widget esperado.
func TestComposerOptionsAssetIsServed(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{StaticDir: filepath.Join(root, "vendor/sjtrny-codex-web/static"), CustomAssetDir: filepath.Join(root, "src/codex-web")})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(handler.index, "/codex-web/composer/options.js") {
		t.Fatal("options script missing from index")
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest("GET", "/codex-web/composer/options.js", nil))
	if response.Code != 200 || !strings.Contains(response.Body.String(), "answer-options-shortcut") {
		t.Fatalf("options asset missing: status=%d", response.Code)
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

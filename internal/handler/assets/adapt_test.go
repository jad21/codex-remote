package assets

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jad21/remoto/internal/config"
)

// Objetivo: el primer HTML oculta la aplicación y muestra el indicador antes de cargar scripts o estilos externos.
func TestStartupOverlayExistsBeforeApplication(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{StaticDir: filepath.Join(root, "vendor/sjtrny-codex-web/static"), CustomAssetDir: filepath.Join(root, "src/codex-web")})
	if err != nil {
		t.Fatal(err)
	}
	loader := strings.Index(handler.index, `id="startup-loader"`)
	shell := strings.Index(handler.index, `id="shell"`)
	if loader < 0 || shell < 0 || loader >= shell || !strings.Contains(handler.index, `id="shell" class="shell" inert`) || !strings.Contains(handler.index, `#shell[inert]`) {
		t.Fatal("startup overlay and inert shell must be present in the initial HTML")
	}
	if !strings.Contains(handler.application, `codex-web/thread-list-ready`) {
		t.Fatal("rendered thread list must signal startup readiness")
	}
}

// Objetivo: conservar los accesos de sesión y búsqueda juntos con nombres accesibles desde el HTML inicial.
func TestSessionShortcutsInInitialHTML(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{StaticDir: filepath.Join(root, "vendor/sjtrny-codex-web/static"), CustomAssetDir: filepath.Join(root, "src/codex-web")})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`class="session-shortcuts"`, `aria-label="Nueva sesión"`, `aria-label="Buscar chats"`} {
		if !strings.Contains(handler.index, want) {
			t.Fatalf("session shortcuts missing %q", want)
		}
	}
	if strings.Index(handler.index, `class="session-shortcuts"`) > strings.Index(handler.index, `id="sidebar-content"`) {
		t.Fatal("session shortcuts must be in the sidebar header")
	}
}

// Objetivo: recuperar el modo confirmado también al reanudar historiales paginados.
func TestPagedHistoryHydratesCollaborationMode(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{StaticDir: filepath.Join(root, "vendor/sjtrny-codex-web/static"), CustomAssetDir: filepath.Join(root, "src/codex-web")})
	if err != nil {
		t.Fatal(err)
	}
	start := strings.Index(handler.application, "async function refreshPagedHistoryOnce(threadId)")
	end := strings.Index(handler.application, "function renderThreadHistory(thread)")
	if start < 0 || end <= start || !strings.Contains(handler.application[start:end], `collaborationModeWidget?.applyResume(threadId, result?.collaborationMode`) {
		t.Fatal("paged resume must hydrate the selected thread's confirmed collaboration mode")
	}
}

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
	if strings.Count(handler.application, `document.dispatchEvent(new Event("conversation-selection-changed"));`) < 2 {
		t.Fatal("both selecting a conversation and returning to a new thread must cancel pending hold actions")
	}
	if !strings.Contains(handler.application, "state.threadId = null;\n  document.dispatchEvent(new Event(\"conversation-selection-changed\"));") {
		t.Fatal("new-thread selection must invalidate an action still awaiting preflight")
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

// Objetivo: servir el contrato y el control de modo de colaboración referenciados por el compositor.
// Flujo: index adaptado → GET de modelo/widget → recursos disponibles con la API de modo.
// ```mermaid
// flowchart LR
// I[index] --> M[modelo]
// I --> W[widget]
// M --> O[GET 200]
// W --> O
// ```
func TestCollaborationModeAssetsAreServed(t *testing.T) {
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
	for _, integration := range []string{
		"collaborationModeWidget.turnParams(state.threadId, chatSettings)",
		"collaborationModeWidget?.confirmNew(targetThreadId, collaborationModeForTurn)",
		"collaborationModeWidget?.applyResume(threadId, result?.collaborationMode || thread?.collaborationMode, modeResumeToken)",
		"state.pendingComposerSubmissions.delete(submissionComposerKey)",
		"try { Object.assign(turnParams, collaborationModeWidget.turnParams(state.threadId, chatSettings)); }",
		"collaborationModeWidget?.connectionChanged()",
	} {
		if !strings.Contains(handler.application, integration) {
			t.Errorf("adapted application missing collaboration mode integration %q", integration)
		}
	}
	for _, route := range []struct{ path, contains string }{
		{"/codex-web/collaboration-mode/model.js", "function updateRequest"},
		{"/codex-web/collaboration-mode/widget.js", "createCollaborationModeWidget"},
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest("GET", route.path, nil))
		if response.Code != 200 || !strings.Contains(response.Body.String(), route.contains) {
			t.Errorf("collaboration mode asset %s missing: status=%d", route.path, response.Code)
		}
		if !strings.Contains(handler.index, route.path) {
			t.Errorf("adapted index does not load %s", route.path)
		}
	}
}

// Objetivo: servir el atajo solo junto con la detección formal del plan y preservar el borrador en envío.
// Flujo: índice → modelo/widget → app adaptada → modo normal confirmado → instrucción de implementación.
// ```mermaid
// flowchart LR
// I[index] --> M[modelo del último mensaje]
// I --> W[atajo]
// W --> N[modo normal confirmado]
// N --> S[submit preservando borrador]
// ```
func TestImplementPlanAssetsAndIntegrationAreServed(t *testing.T) {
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
	for _, integration := range []string{
		"createPlanImplementWidget({",
		"collaborationModeWidget.setMode(threadId, \"default\")",
		"submitPrompt({ preventDefault() {} }, source)",
		"preserveComposerDraft && typeof source?.text === \"string\"",
		"ui.messages.dataset.threadId = String(thread.id)",
		"ui.messages.removeAttribute(\"data-thread-id\")",
		"if (!preserveComposerDraft) {",
	} {
		if !strings.Contains(handler.application, integration) {
			t.Errorf("adapted application missing implement-plan integration %q", integration)
		}
	}
	for _, route := range []struct{ path, contains string }{
		{"/codex-web/composer/implement-plan/model.js", "function latestCompletePlan"},
		{"/codex-web/composer/implement-plan/widget.js", "createPlanImplementWidget"},
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest("GET", route.path, nil))
		if response.Code != 200 || !strings.Contains(response.Body.String(), route.contains) {
			t.Errorf("implement-plan asset %s missing: status=%d", route.path, response.Code)
		}
		if !strings.Contains(handler.index, route.path) {
			t.Errorf("adapted index does not load %s", route.path)
		}
	}
}

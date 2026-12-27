package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// Objetivo: conectar por defecto al mismo daemon compartido de Codex que la interfaz anterior.
// Flujo: socket sin configurar → raíz del usuario → socket de control de Codex.
func TestLoadDefaultsToSharedCodexDaemonSocket(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
	t.Setenv("CODEX_APP_SERVER_SOCKET", "")
	settings, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if settings.AppServerSocket != filepath.Join(home, ".codex", "app-server-control", "app-server-control.sock") {
		t.Fatal("default socket does not point to the shared Codex daemon")
	}
}

// Objetivo: conservar configuraciones explícitas para otros despliegues autorizados.
// Flujo: socket configurado → valor elegido prevalece sobre el predeterminado.
func TestLoadPreservesExplicitDaemonSocket(t *testing.T) {
	t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
	socket := filepath.Join(t.TempDir(), "alternate.sock")
	t.Setenv("CODEX_APP_SERVER_SOCKET", socket)
	settings, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if settings.AppServerSocket != socket {
		t.Fatal("explicit socket was not preserved")
	}
}

// Objetivo: delegar modelo y razonamiento predeterminados a la configuración efectiva del daemon.
// ```mermaid
// flowchart LR
//
//	EnvCodexWeb[valor heredado de Codex Web] -->|ignorar| Empty[sin override]
//	ConfigDaemon[config/read del daemon] --> Default[modelo y razonamiento efectivos]
//
// ```
func TestChatDefaultsDelegateModelAndEffortToDaemon(t *testing.T) {
	settings := defaultChatSettings(func(name, fallback string) string {
		if name == "CODEX_DEFAULT_MODEL" || name == "CODEX_DEFAULT_REASONING_EFFORT" {
			return "legacy-codex-web-override"
		}
		return fallback
	})
	want := map[string]string{"model": "", "effort": "", "serviceTier": "", "personality": "none", "summary": "auto", "approvalPolicy": "on-request", "permissions": ":workspace"}
	for key, value := range want {
		if settings[key] != value {
			t.Errorf("%s=%q, want %q", key, settings[key], value)
		}
	}
}

// Objetivo: fallar al configurar rutas relativas del workspace antes de servir tráfico.
// Flujo: root relativo → error de configuración explícito.
func TestLoadRejectsRelativeWorkspaceRoot(t *testing.T) {
	t.Setenv("CODEX_WORKSPACE_ROOT", "relative/workspace")
	if _, err := Load(); err == nil {
		t.Fatal("relative workspace root accepted")
	}
}

// Objetivo: aceptar exactamente los booleanos de entorno documentados por Codex Web.
// ```mermaid
// flowchart LR
//
//	Raw --> TrimFold --> TrueFalseTokens --> Boolean
//	Unknown --> ExplicitError
//
// ```
func TestLoadParsesToolActivityBooleanTokens(t *testing.T) {
	root := t.TempDir()
	cases := []struct {
		value string
		want  bool
	}{
		{"", true}, {"true", true}, {"1", true}, {" YES ", true}, {"On", true},
		{"false", false}, {"0", false}, {" NO ", false}, {"OFF", false},
	}
	for _, tc := range cases {
		t.Run(tc.value, func(t *testing.T) {
			t.Setenv("CODEX_WORKSPACE_ROOT", root)
			t.Setenv("CODEX_WEB_SHOW_TOOL_ACTIVITY", tc.value)
			settings, err := Load()
			if err != nil {
				t.Fatal(err)
			}
			if settings.ShowToolActivity != tc.want {
				t.Fatalf("got %v, want %v", settings.ShowToolActivity, tc.want)
			}
		})
	}
}

// Objetivo: rechazar valores booleanos desconocidos en vez de interpretarlos como true.
// ```mermaid
// flowchart LR
//
//	InvalidToken --> Load --> ConfigurationError
//
// ```
func TestLoadRejectsInvalidToolActivityBoolean(t *testing.T) {
	t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
	t.Setenv("CODEX_WEB_SHOW_TOOL_ACTIVITY", "maybe")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "CODEX_WEB_SHOW_TOOL_ACTIVITY must be a boolean") {
		t.Fatalf("unexpected error: %v", err)
	}
}

// Objetivo: tratar valores vacíos de límites como ausentes, igual que env_int upstream.
// ```mermaid
// flowchart LR
//
//	EmptyEnv --> Defaults --> Settings
//
// ```
func TestLoadUsesDefaultsForEmptyIntegerEnvironment(t *testing.T) {
	t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
	for _, name := range []string{"CODEX_UPLOAD_MAX_BYTES", "CODEX_UPLOAD_TOTAL_BYTES", "CODEX_BACKEND_MAX_MESSAGE_BYTES", "CODEX_WEB_HISTORY_CHUNK_BYTES", "CODEX_UPLOAD_MAX_FILES"} {
		t.Setenv(name, " ")
	}
	settings, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if settings.MaxUploadBytes != DefaultMaxUploadBytes || settings.MaxUploadTotalBytes != DefaultMaxUploadTotalBytes || settings.MaxMessageBytes != DefaultMaxMessageBytes || settings.HistoryChunkBytes != DefaultHistoryChunkBytes || settings.MaxUploadFiles != DefaultMaxUploadFiles {
		t.Fatalf("empty values did not preserve defaults: %+v", settings)
	}
}

// Objetivo: resolver enlaces y rechazar raíces ausentes o que no sean directorios.
// ```mermaid
// flowchart LR
//
//	ConfiguredPath --> ResolveStrict --> DirectoryCheck --> CanonicalRoot
//	MissingOrFile --> ExplicitError
//
// ```
func TestLoadResolvesAndValidatesWorkspaceRoot(t *testing.T) {
	base := t.TempDir()
	target := filepath.Join(base, "target")
	if err := os.Mkdir(target, 0o700); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(base, "workspace-link")
	if err := os.Symlink(target, link); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CODEX_WORKSPACE_ROOT", link)
	settings, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	resolved, err := filepath.EvalSymlinks(target)
	if err != nil {
		t.Fatal(err)
	}
	if settings.WorkspaceRoot != resolved {
		t.Fatalf("workspace root=%q want canonical %q", settings.WorkspaceRoot, resolved)
	}

	file := filepath.Join(base, "plain-file")
	if err := os.WriteFile(file, []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, invalid := range []string{filepath.Join(base, "missing"), file} {
		t.Setenv("CODEX_WORKSPACE_ROOT", invalid)
		if _, err := Load(); err == nil {
			t.Fatalf("accepted non-directory workspace root %q", invalid)
		}
	}
}

// Objetivo: rechazar límites vacíos no-default, no enteros o no positivos de forma explícita.
// ```mermaid
// flowchart LR
//
//	EnvInteger --> ParsePositiveInt -->|invalid| NamedError
//	EnvInteger --> ParsePositiveInt -->|valid| Settings
//
// ```
func TestLoadRejectsInvalidIntegerEnvironment(t *testing.T) {
	for _, name := range []string{"CODEX_UPLOAD_MAX_BYTES", "CODEX_UPLOAD_TOTAL_BYTES", "CODEX_BACKEND_MAX_MESSAGE_BYTES", "CODEX_WEB_HISTORY_CHUNK_BYTES", "CODEX_UPLOAD_MAX_FILES"} {
		for _, value := range []string{"nope", "0", "-1"} {
			t.Run(name+"/"+value, func(t *testing.T) {
				t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
				t.Setenv(name, value)
				if _, err := Load(); err == nil || !strings.Contains(err.Error(), name) {
					t.Fatalf("unexpected error: %v", err)
				}
			})
		}
	}
}

// Objetivo: rechazar rutas de uploads relativas como exige upload_roots upstream.
// ```mermaid
// flowchart LR
//
//	RelativeUploadPath --> Load --> ExplicitPathError
//
// ```
func TestLoadRejectsRelativeUploadPaths(t *testing.T) {
	for _, name := range []string{"CODEX_UPLOAD_DIR", "CODEX_UPLOAD_HOST_DIR"} {
		t.Run(name, func(t *testing.T) {
			t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
			t.Setenv(name, "relative/uploads")
			if _, err := Load(); err == nil || !strings.Contains(err.Error(), "upload paths must be absolute") {
				t.Fatalf("unexpected error: %v", err)
			}
		})
	}
}

func TestLoadConfiguresFCMOnlyWithProjectAndAbsoluteCredentialPath(t *testing.T) {
	// Objetivo: no arrancar el envío de notificaciones con una configuración FCM parcial o ruta relativa.
	// Mermaid: flowchart LR; P[project + absolute credentials] --> E[FCM enabled]; M[missing/relative] --> X[configuration error]
	t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
	t.Setenv("REMOTO_FCM_PROJECT_ID", "remoto-android")
	t.Setenv("REMOTO_FCM_SERVICE_ACCOUNT_FILE", "/run/secrets/fcm-service-account.json")
	settings, err := Load()
	if err != nil || settings.FCMProjectID != "remoto-android" || settings.FCMServiceAccountFile != "/run/secrets/fcm-service-account.json" {
		t.Fatalf("settings=%+v err=%v", settings, err)
	}
	t.Setenv("REMOTO_FCM_SERVICE_ACCOUNT_FILE", "relative/service-account.json")
	if _, err := Load(); err == nil {
		t.Fatal("relative FCM credential path accepted")
	}
	t.Setenv("REMOTO_FCM_PROJECT_ID", "")
	if _, err := Load(); err == nil {
		t.Fatal("partial FCM configuration accepted")
	}
}

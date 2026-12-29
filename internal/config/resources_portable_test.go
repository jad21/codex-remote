package config

import (
	"os"
	"path/filepath"
	"testing"
)

// Objetivo: usar recursos incorporados cuando no se configura una ruta externa.
// Flujo: rutas ausentes → selección incorporada → sin dependencia del directorio actual.
func TestLoadDefaultsToEmbeddedResources(t *testing.T) {
	t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
	for _, name := range []string{"CODEX_WEB_STATIC_DIR", "CODEX_WEB_CUSTOM_ASSET_DIR", "CODEX_WEB_INSTRUCTIONS_PATH"} {
		t.Setenv(name, "")
		if err := os.Unsetenv(name); err != nil {
			t.Fatal(err)
		}
	}
	settings, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if settings.StaticDir != "" || settings.CustomAssetDir != "" || settings.InstructionsPath != "" {
		t.Fatal("unconfigured resources must select the embedded distribution")
	}
}

// Objetivo: hacer que el arranque remoto use workspace y datos escribibles del usuario.
// Flujo: overrides ausentes → cwd como workspace → uploads persistentes bajo HOME.
func TestLoadUsesPortableWorkspaceAndUserDataDefaults(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	originalCWD, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	workingCWD := t.TempDir()
	if err := os.Chdir(workingCWD); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := os.Chdir(originalCWD); err != nil {
			t.Errorf("restore working directory: %v", err)
		}
	})
	for _, name := range []string{"CODEX_WORKSPACE_ROOT", "CODEX_DEFAULT_CWD", "CODEX_UPLOAD_DIR", "CODEX_UPLOAD_HOST_DIR", "CODEX_WEB_STATE_DIR"} {
		t.Setenv(name, "")
		if err := os.Unsetenv(name); err != nil {
			t.Fatal(err)
		}
	}
	settings, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if settings.WorkspaceRoot != workingCWD || settings.DefaultCWD != workingCWD {
		t.Fatalf("workspace defaults root=%q cwd=%q, want %q", settings.WorkspaceRoot, settings.DefaultCWD, workingCWD)
	}
	wantUploads := filepath.Join(home, ".local", "share", "codex-remote", "uploads")
	if settings.UploadDir != wantUploads || settings.UploadHostDir != wantUploads || settings.StateDir != filepath.Join(wantUploads, ".codex-web") {
		t.Fatalf("portable data paths not under user data directory: uploads=%q host=%q state=%q", settings.UploadDir, settings.UploadHostDir, settings.StateDir)
	}
}

// Objetivo: conservar rutas locales elegidas explícitamente para make run y otros usos.
// Flujo: overrides válidos → valores exactos preservados sin sustituirlos por el bundle.
func TestLoadPreservesExplicitResourcePaths(t *testing.T) {
	root := t.TempDir()
	static := filepath.Join(root, "static")
	custom := filepath.Join(root, "custom")
	instructions := filepath.Join(root, "instructions.md")
	for _, dir := range []string{static, custom} {
		if err := os.Mkdir(dir, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(instructions, []byte("instructions"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CODEX_WORKSPACE_ROOT", root)
	t.Setenv("CODEX_WEB_STATIC_DIR", static)
	t.Setenv("CODEX_WEB_CUSTOM_ASSET_DIR", custom)
	t.Setenv("CODEX_WEB_INSTRUCTIONS_PATH", instructions)
	settings, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if settings.StaticDir != static || settings.CustomAssetDir != custom || settings.InstructionsPath != instructions {
		t.Fatalf("explicit resource paths changed: static=%q custom=%q instructions=%q", settings.StaticDir, settings.CustomAssetDir, settings.InstructionsPath)
	}
}

// Objetivo: no convertir un override presente pero vacío en un fallback a recursos embebidos.
// Flujo: variable de ruta definida vacía → error explícito para esa configuración.
func TestLoadRejectsExplicitlyEmptyResourcePath(t *testing.T) {
	t.Setenv("CODEX_WORKSPACE_ROOT", t.TempDir())
	for _, name := range []string{"CODEX_WEB_STATIC_DIR", "CODEX_WEB_CUSTOM_ASSET_DIR", "CODEX_WEB_INSTRUCTIONS_PATH"} {
		t.Run(name, func(t *testing.T) {
			t.Setenv(name, " \t")
			if _, err := Load(); err == nil {
				t.Fatalf("explicit empty override %s was accepted", name)
			}
		})
	}
}

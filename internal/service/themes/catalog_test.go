package themes

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

// Objetivo: descubrir exclusivamente temas JSON válidos del directorio dedicado y aislar entradas inválidas.
// ```mermaid
// flowchart LR
//
//	D[directorio fijo] --> J[JSON regular]
//	J --> V{esquema, nombre y paleta válidos?}
//	V -->|sí| C[catálogo]
//	V -->|no| I[invalidCount, omitir archivo]
//
// ```
func TestDiscoverLoadsValidThemeAndReportsInvalidFiles(t *testing.T) {
	dir := t.TempDir()
	valid := testTheme("monokai", "Monokai", "dark")
	writeTheme(t, dir, "monokai.json", valid)
	if err := os.WriteFile(filepath.Join(dir, "broken.json"), []byte(`{"id":`), 0o600); err != nil {
		t.Fatal(err)
	}
	catalog, err := Discover(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(catalog.Themes) != 1 || catalog.Themes[0].ID != "monokai" || catalog.InvalidCount != 1 || catalog.Fallback != "dark" {
		t.Fatalf("unexpected catalog: %+v", catalog)
	}
}

// Objetivo: rechazar nombres o colores que no pertenezcan al esquema seguro de variables hexadecimales.
// ```mermaid
// flowchart TD
//
//	T[tema JSON] --> I{id coincide con archivo y paleta allowlisted?}
//	I -->|sí| V[validar contraste]
//	I -->|no| R[rechazar solo esa entrada]
//
// ```
func TestDiscoverRejectsPathLikeIDsUnknownTokensAndUnsafeColors(t *testing.T) {
	for name, mutate := range map[string]func(*Theme){
		"path id":       func(theme *Theme) { theme.ID = "../outside" },
		"unknown token": func(theme *Theme) { theme.Colors["background-image"] = "url(https://invalid)" },
		"unsafe color":  func(theme *Theme) { theme.Colors["page-bg"] = "#fff; color:red" },
		"low contrast":  func(theme *Theme) { theme.Colors["page-bg"] = "#ffffff" },
	} {
		t.Run(name, func(t *testing.T) {
			dir := t.TempDir()
			theme := testTheme("candidate", "Candidate", "dark")
			mutate(&theme)
			writeTheme(t, dir, "candidate.json", theme)
			catalog, err := Discover(dir)
			if err != nil {
				t.Fatal(err)
			}
			if len(catalog.Themes) != 0 || catalog.InvalidCount != 1 {
				t.Fatalf("unsafe or invalid theme accepted: %+v", catalog)
			}
		})
	}
}

// Objetivo: no seguir enlaces ni archivos de otro tipo al descubrir temas configurables.
// ```mermaid
// flowchart LR
//
//	E[entrada de directorio] --> F{archivo regular .json?}
//	F -->|sí| S[validación de contenido]
//	F -->|no: symlink/otro| O[omitir]
//
// ```
func TestDiscoverIgnoresSymlinksAndNonJSONFiles(t *testing.T) {
	dir := t.TempDir()
	outside := filepath.Join(t.TempDir(), "external.json")
	data, err := json.Marshal(testTheme("external", "External", "dark"))
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(outside, data, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(dir, "linked.json")); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "notes.txt"), data, 0o600); err != nil {
		t.Fatal(err)
	}
	catalog, err := Discover(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(catalog.Themes) != 0 || catalog.InvalidCount != 0 {
		t.Fatalf("non-theme entries were considered: %+v", catalog)
	}
}

// Objetivo: validar por el parser real cada plantilla mantenible incluida en el directorio del proyecto.
// ```mermaid
// flowchart LR
//   JSON[tema versionado] --> Discover[esquema + contraste]
//   Discover -->|todos válidos| UI[catálogo disponible]
// ```
func TestBundledThemesAreValidAndAccessible(t *testing.T) {
	catalog, err := Discover(filepath.Join("..", "..", "..", "src", "codex-web", "themes"))
	if err != nil {
		t.Fatal(err)
	}
	if len(catalog.Themes) < 5 || catalog.InvalidCount != 0 {
		t.Fatalf("bundled themes not available or invalid: %+v", catalog)
	}
}

func testTheme(id, name, mode string) Theme {
	colors := make(map[string]string, len(colorTokens))
	for _, token := range colorTokens {
		colors[token] = "#000000"
	}
	colors["page-bg"] = "#000000"
	colors["text"] = "#ffffff"
	colors["muted"] = "#ffffff"
	colors["link"] = "#ffffff"
	colors["focus"] = "#ffffff"
	colors["notice-text"] = "#000000"
	colors["notice-bg"] = "#ffffff"
	colors["success-text"] = "#ffffff"
	return Theme{ID: id, Name: name, Mode: mode, Colors: colors}
}

func writeTheme(t *testing.T, dir, filename string, theme Theme) {
	t.Helper()
	data, err := json.Marshal(theme)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, filename), data, 0o600); err != nil {
		t.Fatal(err)
	}
}

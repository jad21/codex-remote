package assets

import (
	"strings"
	"testing"
)

// Objetivo: conservar un único aside accesible y publicar sus módulos locales sin tocar el HTML proveedor.
// Flujo: insertar markup en anclas únicas → verificar controles/recursos → fallar ante ancla ambigua.
func TestWorkspacePanelInjectionAndAssetRoutes(t *testing.T) {
	index, err := injectWorkspacePanel("<html><head></head><body><main></main></body></html>")
	if err != nil {
		t.Fatal(err)
	}
	for _, expected := range []string{"id=\"workspace-aside\"", "data-workspace-tab=\"files\"", "data-workspace-tab=\"changes\"", "/codex-web/files/panel.css", "/codex-web/files/panel.js", "/codex-web/files/vendor/quercus-treeview.css", "/codex-web/files/vendor/quercus-treeview.js"} {
		if !strings.Contains(index, expected) {
			t.Fatalf("panel output is missing %q", expected)
		}
	}
	if _, err := injectWorkspacePanel("<head></head><main></main><main></main><body></body>"); err == nil {
		t.Fatal("ambiguous main insertion anchor was accepted")
	}
	if customAssets["files/panel.js"] != "files/panel.js" || customAssets["files/panel.css"] != "files/panel.css" {
		t.Fatalf("panel asset routes are incomplete: js=%q css=%q", customAssets["files/panel.js"], customAssets["files/panel.css"])
	}
	if customAssets["files/vendor/quercus-treeview.js"] != "files/third-party/quercus-treeview.js" || customAssets["files/vendor/quercus-treeview.css"] != "files/third-party/quercus-treeview.css" {
		t.Fatal("vendored tree assets are not served from local paths")
	}
}

package assets

import (
	"errors"
	"strings"
)

// injectWorkspacePanel añade el aside propio tras la composición del HTML upstream.
func injectWorkspacePanel(index string) (string, error) {
	const head = `</head>`
	const main = `</main>`
	const body = `</body>`
	if strings.Count(index, head) != 1 || strings.Count(index, main) != 1 || strings.Count(index, body) != 1 {
		return "", errors.New("workspace panel insertion anchors are unavailable")
	}
	index = strings.Replace(index, head, `<link rel="stylesheet" href="/codex-web/files/vendor/quercus-treeview.css"><link rel="stylesheet" href="/codex-web/files/panel.css">`+head, 1)
	panel := `<aside id="workspace-aside" class="workspace-aside" aria-label="Archivos y cambios" hidden>
  <header class="workspace-aside-header"><h2 class="workspace-file-name">Archivos del proyecto</h2><button class="workspace-close" type="button" aria-label="Cerrar panel de archivos">×</button></header>
  <nav class="workspace-aside-tabs" role="tablist" aria-label="Panel del proyecto"><button type="button" role="tab" data-workspace-tab="files" aria-selected="true">Archivos</button><button type="button" role="tab" data-workspace-tab="changes" aria-selected="false">Cambios</button></nav>
  <div class="workspace-aside-body workspace-files-view"><nav id="workspace-tree" class="workspace-tree" aria-label="Árbol de archivos"></nav><section class="workspace-preview" aria-label="Vista previa y editor"></section></div>
  <section class="workspace-aside-body workspace-git-view" hidden><div class="workspace-changes" aria-label="Cambios de Git"></div><footer class="workspace-commit-tools"><label for="workspace-commit-message">Mensaje del commit</label><textarea id="workspace-commit-message" class="workspace-commit-message" rows="2" maxlength="500"></textarea><button class="workspace-refresh" type="button">Actualizar</button><button class="workspace-commit" type="button" disabled>Crear commit</button></footer></section>
  <p class="workspace-status" role="status" aria-live="polite"></p>
</aside>
<dialog id="workspace-unsaved-dialog" class="workspace-unsaved-dialog" aria-labelledby="workspace-unsaved-title"><h2 id="workspace-unsaved-title">Cambios sin guardar</h2><p>¿Qué quieres hacer con el archivo actual?</p><button type="button" data-unsaved-action="save">Guardar</button><button type="button" data-unsaved-action="discard">Descartar</button><button type="button" data-unsaved-action="cancel">Cancelar</button></dialog>
`
	index = strings.Replace(index, main, panel+main, 1)
	return strings.Replace(index, body, `<script src="/codex-web/files/vendor/quercus-treeview.js" defer></script><script src="/codex-web/files/panel.js" defer></script>`+body, 1), nil
}

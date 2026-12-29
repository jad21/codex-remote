const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const panelModule = path.resolve(__dirname, '../../src/codex-web/files/panel.js');
const panelStyles = path.resolve(__dirname, '../../src/codex-web/files/panel.css');
const treeModule = path.resolve(__dirname, '../../src/codex-web/files/third-party/quercus-treeview.js');
const treeStyles = path.resolve(__dirname, '../../src/codex-web/files/third-party/quercus-treeview.css');

// Objetivo: el aside permite explorar, guardar texto con revisión y gestionar cambios Git en ambos tamaños.
// Flujo: abrir árbol → preview/edit/save → cambios → stage/diff → commit explícito.
test('workspace aside previews edits and stages files on mobile and desktop', async (t) => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => require('node:fs').existsSync(candidate));
  if (!executablePath) return t.skip('Chromium is unavailable');
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    let staged = false;
    let committed = false;
    let failCommit = false;
    let lastFilePath = '';
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 600, hasTouch: width < 600 });
    t.after(() => page.close());
    await page.route('http://workspace.test/', async (route) => route.fulfill({ body: '<html></html>', contentType: 'text/html' }));
    await page.goto('http://workspace.test/');
    await page.setContent(`<main><section class="topbar"><h1 id="thread-title">Fixture</h1></section><a id="file-link" href="/api/files?path=%2Fworkspace%2Fsrc%2Fmain.go">src/main.go</a><a id="attachment-image" href="/api/attachments?path=%2Fworkspace%2Fimage.png&amp;name=fixture.png">fixture.png</a><a id="attachment-download" href="/api/attachments?path=%2Fworkspace%2Fblob.bin&amp;name=blob.bin">blob.bin</a><a id="attachment-missing" href="/api/attachments?path=%2Fworkspace%2Fmissing.bin&amp;name=missing.bin">missing.bin</a></main><aside id="workspace-aside" class="workspace-aside" aria-label="Archivos y cambios" hidden><header class="workspace-aside-header"><h2 class="workspace-file-name">Archivos</h2><button class="workspace-close" aria-label="Cerrar panel">×</button></header><nav class="workspace-aside-tabs"><button data-workspace-tab="files">Archivos</button><button data-workspace-tab="changes">Cambios</button></nav><div class="workspace-aside-body workspace-files-view"><nav id="workspace-tree" class="workspace-tree"></nav><section class="workspace-preview"></section></div><section class="workspace-aside-body workspace-git-view" hidden><div class="workspace-changes"></div><footer class="workspace-commit-tools"><textarea class="workspace-commit-message"></textarea><button class="workspace-refresh">Actualizar</button><button class="workspace-commit" disabled>Crear commit</button></footer></section><p class="workspace-status"></p></aside><dialog id="workspace-unsaved-dialog"><button data-unsaved-action="save">Guardar</button><button data-unsaved-action="discard">Descartar</button><button data-unsaved-action="cancel">Cancelar</button></dialog>`);
    await page.evaluate(() => { const meta = document.createElement('meta'); meta.name = 'viewport'; meta.content = 'width=device-width, initial-scale=1'; document.head.append(meta); });
    await page.evaluate(() => { const prompt = document.createElement('textarea'); prompt.id = 'prompt'; prompt.value = 'Borrador '; document.querySelector('main').append(prompt); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copiedReference = text; } } }); });
    await page.addStyleTag({ path: treeStyles });
    await page.addStyleTag({ path: panelStyles });
    await page.route('**/api/workspace/tree**', async (route) => {
      const url = new URL(route.request().url());
      const entries = url.searchParams.get('path') === '/workspace/src/nested'
        ? [{ name: 'child.go', path: 'src/nested/child.go', directory: false }]
        : url.searchParams.get('path') === '/workspace/src'
        ? [{ name: 'main.go', path: 'src/main.go', directory: false, worktree: 'modified' }, { name: 'nested', path: 'src/nested', directory: true }]
        : [{ name: 'src', path: 'src', directory: true }, { name: 'new.go', path: 'new.go', directory: false, worktree: 'untracked' }];
      await route.fulfill({ json: { root: '/workspace', treeRoot: '/workspace', entries, gitAvailable: true } });
    });
    await page.route('**/api/workspace/file**', async (route) => {
      if (route.request().method() === 'PUT') return route.fulfill({ json: { revision: 'revision-2' } });
      const requestedPath = new URL(route.request().url()).searchParams.get('path');
      lastFilePath = requestedPath;
      if (requestedPath.endsWith(':2')) return route.fulfill({ status: 404, json: { error: 'not found' } });
      if (requestedPath === '/workspace/README.md') return route.fulfill({ json: { path: 'README.md', content: '# Guía\n\n**Importante**\n\n<script>window.fixtureXss=1</script>\n\n' + 'palabra '.repeat(120), revision: 'markdown-1' } });
      if (requestedPath === '/workspace/image.png' || requestedPath === '/workspace/blob.bin' || requestedPath === '/workspace/missing.bin') return route.fulfill({ status: 415, json: { error: 'not editable' } });
      if (requestedPath === '/workspace/src/client.js') return route.fulfill({ json: { path: 'src/client.js', content: 'const message = "<script>"; // note\nconsole.log(message);', revision: 'revision-js' } });
      return route.fulfill({ json: { path: 'src/main.go', content: 'package main\r\n\r\nfunc main() {}', revision: 'revision-1' } });
    });
    await page.route('**/api/thread-files**', async (route) => {
      const url = new URL(route.request().url());
      const requested = url.searchParams.get('path');
      if (url.searchParams.get('threadId') !== 'fixture' || !['/tmp/report.tsv', '/home/fixture/doc.md', 'src/main.go'].includes(requested)) return route.fulfill({ status: 403, json: { error: 'not linked' } });
      return route.fulfill({ json: { path: requested === 'src/main.go' ? '/workspace/src/main.go' : requested, content: 'pedido\testado\n', readOnly: true } });
    });
    await page.route('**/api/attachments**', async (route) => {
      const url = new URL(route.request().url());
      const requestedPath = url.searchParams.get('path');
      if (requestedPath === '/workspace/image.png' && url.searchParams.get('preview') === '1') return route.fulfill({ status: 200, headers: { 'Content-Type': 'image/png', 'Content-Disposition': 'inline; filename="fixture.png"' }, body: '' });
      if (requestedPath === '/workspace/missing.bin') return route.fulfill({ status: 404, body: 'missing' });
      if (route.request().method() === 'GET' || route.request().method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="blob.bin"' }, body: 'blob' });
      return route.fulfill({ status: 415, body: 'preview unavailable' });
    });
    await page.route('**/api/git/status**', async (route) => route.fulfill({ json: { repository: '.', indexRevision: staged ? 'index-2' : 'index-1', files: [{ path: 'src/main.go', staged: staged ? 'modified' : '', worktree: staged ? '' : 'modified' }] } }));
    await page.route('**/api/git/diff**', async (route) => route.fulfill({ json: { diff: '--- a/src/main.go\n+++ b/src/main.go\n+func main() {}' } }));
    await page.route('**/api/git/stage', async (route) => { staged = true; await route.fulfill({ json: { ok: true } }); });
    await page.route('**/api/git/unstage', async (route) => { staged = false; await route.fulfill({ json: { ok: true } }); });
    await page.route('**/api/git/commit', async (route) => { if (failCommit) return route.fulfill({ status: 409, json: { error: 'pre-commit rejected' } }); staged = false; committed = true; await route.fulfill({ json: { output: '[main abc123] fixture commit' } }); });
    await page.evaluate(() => { window.state = { threadId: 'fixture' }; window.cachedThread = () => ({ thread: { cwd: '/workspace' } }); window.openThread = async () => { window.threadOpened = true; }; window.beginNewThread = () => { window.newThreadOpened = true; }; });
    await page.addScriptTag({ path: treeModule });
    await page.addScriptTag({ path: path.resolve(__dirname, '../../upstream/codex-web/static/third-party/markdown.js') });
    await page.addScriptTag({ path: panelModule });
    assert.equal(await page.locator('.workspace-open').getAttribute('aria-label'), 'Archivos del proyecto');
    assert.equal(await page.locator('.workspace-open').evaluate((node) => getComputedStyle(node).borderTopWidth), '0px');
    await page.locator('.workspace-open').click();
    assert.equal(await page.locator('.workspace-aside').isVisible(), true);
    // Objetivo: el árbol legible aprovecha el móvil cuando el visor está vacío.
    // Flujo: abrir → árbol amplio y contraste del tema → elegir archivo → visor amplio.
    await page.locator('.workspace-aside').evaluate((node) => node.style.setProperty('--text', 'rgb(240, 240, 240)'));
    await page.waitForSelector('.workspace-node[data-path="src"]');
    assert.equal(await page.locator('.workspace-node[data-path="src"]').evaluate((node) => getComputedStyle(node).color), 'rgb(240, 240, 240)');
    if (width < 600) assert.ok((await page.locator('.workspace-tree').boundingBox()).width > width * .75, 'empty mobile preview does not take tree space');
    // Objetivo: liberar el visor sin perder el árbol ni su estado de navegación.
    // Flujo: árbol visible → ocultar → restaurar.
    const treeToggle = page.getByRole('button', { name: 'Ocultar árbol de archivos' });
    await treeToggle.click();
    assert.equal(await page.locator('.workspace-tree').isVisible(), false);
    // Objetivo: al ocultar el árbol, el visor debe ocupar el espacio liberado.
    // Flujo: ocultar árbol → comprobar ancho y botón de restauración → mostrar árbol.
    const collapsedView = await page.locator('.workspace-files-view').boundingBox();
    assert.ok((await page.locator('.workspace-preview').boundingBox()).width > collapsedView.width * .8, 'the preview fills the panel when the tree is hidden');
    assert.ok((await page.getByRole('button', { name: 'Mostrar árbol de archivos' }).boundingBox()).x >= 0, 'the restore control remains onscreen');
    await page.getByRole('button', { name: 'Mostrar árbol de archivos' }).click();
    assert.equal(await page.locator('.workspace-tree').isVisible(), true);
    // Objetivo: ajustar el reparto de espacio por arrastre y teclado en ambos tamaños.
    // Flujo: borde → arrastrar → flecha → conservar árbol y visor.
    const divider = page.getByRole('separator', { name: 'Ajustar ancho del árbol de archivos' });
    const startWidth = (await page.locator('.workspace-tree').boundingBox()).width;
    const edge = await divider.boundingBox();
    await page.mouse.move(edge.x + edge.width / 2, edge.y + 20);
    await page.mouse.down(); await page.mouse.move(edge.x + edge.width / 2 - 30, edge.y + 20); await page.mouse.up();
    const draggedWidth = (await page.locator('.workspace-tree').boundingBox()).width;
    assert.ok(draggedWidth < startWidth, 'dragging resizes the tree');
    await divider.focus(); await page.keyboard.press('ArrowLeft');
    assert.ok((await page.locator('.workspace-tree').boundingBox()).width < draggedWidth, 'keyboard also resizes the tree');
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.workspace-status').textContent(), '2 elementos');
    assert.equal(await page.locator('.workspace-node.is-added').count(), 1, await page.locator('#workspace-tree').innerHTML());
    assert.equal(await page.locator('#workspace-tree [role="tree"]').count(), 1);
    assert.equal(await page.locator('.workspace-node[data-path="new.go"]').getAttribute('aria-label'), 'Archivo Go new.go, Git untracked');
    assert.equal(await page.locator('.workspace-node').first().evaluate((node) => getComputedStyle(node).borderTopWidth), '0px');
    const expander = page.locator('#workspace-tree .treeview-expander').first();
    // Objetivo: una sola carpeta indica visualmente si el nodo está abierto.
    // Flujo: carpeta cerrada → expandir → carpeta abierta, sin icono duplicado.
    assert.equal(await expander.evaluate((node) => getComputedStyle(node, '::before').content), '"📁"');
    assert.equal(await page.locator('.workspace-node[data-path="src"] .is-folder').count(), 0);
    assert.equal(await expander.getAttribute('aria-expanded'), 'false');
    assert.equal(await expander.evaluate((node) => getComputedStyle(node).borderTopWidth), '0px');
    assert.ok(await expander.evaluate((node) => node.getBoundingClientRect().height >= 36), 'folder control keeps a touch-sized hit area');
    await expander.focus();
    await expander.press('Enter');
    assert.equal(await expander.evaluate((node) => getComputedStyle(node, '::before').content), '"📂"');
    assert.equal(await expander.evaluate((node) => getComputedStyle(node).outlineStyle), 'solid', 'keyboard focus remains visible without a border');
    await page.waitForSelector('.workspace-node[data-path="src/main.go"]');
    // Objetivo: reconocer archivos modificados sin añadir texto al nombre visible.
    // Flujo: estado modificado → nombre verde y estado accesible.
    const changedFile = page.locator('.workspace-node[data-path="src/main.go"]');
    assert.equal(await changedFile.locator('span').last().textContent(), 'main.go');
    assert.match(await changedFile.getAttribute('aria-label'), /Git modified/);
    assert.equal(await changedFile.evaluate((node) => getComputedStyle(node).color), 'rgb(69, 189, 119)');
    // Objetivo: navegar varios niveles sin regresar al contenido de la raíz.
    // Flujo: expandir carpeta hija → ver archivo nieto.
    await page.locator('.workspace-node[data-path="src/nested"]').click();
    await page.waitForSelector('.workspace-node[data-path="src/nested/child.go"]', { state: 'visible' });
    // Objetivo: el diff debe verse en Cambios incluso si aún no se abrió ningún archivo.
    // Flujo: Cambios → archivo → diff visible → ver archivo normal.
    await page.locator('[data-workspace-tab="changes"]').click();
    await page.locator('.workspace-change button').first().click();
    await page.locator('.workspace-diff').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-workspace-tab="changes"]').getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('.workspace-git-view .workspace-diff').count(), 1);
    assert.ok((await page.locator('.workspace-diff').boundingBox()).width > width * .25);
    await page.getByRole('button', { name: 'Volver a cambios' }).click();
    await page.getByRole('button', { name: 'Mostrar cambios en árbol' }).click();
    await page.locator('.workspace-change button').first().click();
    await page.locator('.workspace-git-view .workspace-diff').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Volver a cambios' }).click();
    await page.getByRole('button', { name: 'Mostrar cambios en lista' }).click();
    await page.locator('.workspace-change button').first().click();
    await page.locator('.workspace-git-view .workspace-diff').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Ver archivo' }).click();
    await page.locator('.workspace-code').waitFor({ state: 'visible' });
    await page.locator('#file-link').dispatchEvent('click');
    await page.waitForSelector('.workspace-line-number');
    // Objetivo: compartir una ubicación relativa sin borrar ni enviar el borrador.
    // Flujo: seleccionar línea → copiar → insertar en el escritor.
    await page.locator('.workspace-line-number').nth(1).click();
    await page.getByRole('button', { name: 'Copiar referencia de archivo' }).click({ timeout: 3000 });
    await page.waitForFunction(() => window.copiedReference === 'src/main.go:2');
    // Objetivo: copiar también desde HTTP cuando Clipboard API no está disponible.
    // Flujo: portapapeles moderno ausente → copia compatible → misma referencia.
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.execCommand = (command) => { window.fallbackCopied = command === 'copy' ? document.activeElement.value : ''; return command === 'copy'; }; });
    await page.getByRole('button', { name: 'Copiar referencia de archivo' }).click();
    await page.waitForFunction(() => window.fallbackCopied === 'src/main.go:2');
    await page.getByRole('button', { name: 'Insertar referencia en el escritor' }).click();
    assert.equal(await page.locator('#prompt').inputValue(), 'Borrador src/main.go:2');
    // Objetivo: abrir enlaces con ubicación de línea sin enviar el sufijo como nombre de archivo.
    // Flujo: enlace archivo:2 → ruta base + línea seleccionada.
    await page.evaluate(() => { const link = document.createElement('a'); link.id = 'line-file'; link.href = '/api/files?path=%2Fworkspace%2Fsrc%2Fmain.go%3A2&line=2'; document.body.append(link); });
    await page.locator('#line-file').dispatchEvent('click');
    await page.waitForFunction(() => new URL(location.href).searchParams.get('workspace_line') === '2');
    await page.waitForFunction(() => document.querySelector('.workspace-status')?.textContent === 'Vista previa de texto');
    assert.equal(lastFilePath, '/workspace/src/main.go');
    if (width < 600) {
      assert.equal(await page.locator('.workspace-tree').isVisible(), false, 'opening a file gives the mobile viewer space');
      assert.ok((await page.locator('.workspace-code').boundingBox()).width > width * .7, 'the file content is not squeezed into the divider');
    }
    for (const action of ['Editar archivo', 'Guardar archivo']) {
      const button = page.getByRole('button', { name: action });
      assert.equal(await button.locator('svg').count(), 1);
      assert.equal(await button.evaluate((node) => getComputedStyle(node).borderTopWidth), '0px');
    }
    assert.equal(await page.locator('.syntax-keyword').first().textContent(), 'package', 'Go source receives language-aware token highlighting');
    assert.equal(await page.locator('.workspace-line-number').count(), 3);
    assert.equal(await page.locator('.workspace-code code').evaluate((code) => code.textContent), '1package main\r\n2\r\n3func main() {}');
    const rowGeometry = await page.locator('.workspace-line').evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().top));
    const lineHeight = await page.locator('.workspace-code').evaluate((code) => parseFloat(getComputedStyle(code).lineHeight));
    assert.ok(Math.abs((rowGeometry[1] - rowGeometry[0]) - lineHeight) < 1.5, `line rows must be one line-height apart, got ${rowGeometry}`);
    assert.ok(Math.abs((rowGeometry[2] - rowGeometry[1]) - lineHeight) < 1.5, `blank line must occupy exactly one line, got ${rowGeometry}`);
    await page.locator('.workspace-file-tools button').first().click();
    const editor = page.locator('.workspace-editor');
    await editor.fill('package main\r\n\r\nfunc changed() {}');
    const navigation = page.evaluate(() => window.openThread('other'));
    await page.locator('[data-unsaved-action="cancel"]').click();
    assert.equal(await navigation, false, 'cancel prevents switching away from a dirty file');
    assert.equal(await page.evaluate(() => window.threadOpened), undefined);
    await page.locator('#file-link').dispatchEvent('click');
    await page.locator('[data-unsaved-action="cancel"]').click();
    assert.equal(await editor.isVisible(), true, 'cancel preserves the unsaved editor');
    assert.equal(await editor.inputValue(), 'package main\n\nfunc changed() {}', 'textarea normalizes platform line endings while preview retains the original CRLF');
    await page.locator('.workspace-file-tools button').nth(1).click();
    await page.waitForFunction(() => document.querySelector('.workspace-status').textContent === 'Guardado');
    await page.locator('.workspace-file-tools button').first().click();
    await editor.fill('first\nsecond\n');
    await page.locator('.workspace-file-tools button').nth(1).click();
    await page.waitForFunction(() => document.querySelector('.workspace-status').textContent === 'Guardado');
    assert.equal(await page.locator('.workspace-line-number').count(), 3, 'trailing newline retains its final empty line');
    assert.equal(await page.locator('.workspace-code code').textContent(), '1first\n2second\n3');
    await page.locator('.workspace-file-tools button').first().click();
    await editor.fill('temporary edit');
    assert.equal(await page.locator('.workspace-file-tools button').nth(1).isDisabled(), false);
    await editor.fill('first\nsecond\n');
    assert.equal(await page.locator('.workspace-file-tools button').nth(1).isDisabled(), true, 'reverting to the latest saved contents clears dirty state');
    await page.evaluate(() => { const link = document.createElement('a'); link.id = 'javascript-file'; link.href = '/api/files?path=%2Fworkspace%2Fsrc%2Fclient.js&line=2'; link.textContent = 'client.js'; document.body.append(link); });
    await page.locator('#javascript-file').dispatchEvent('click');
    assert.equal(await page.locator('.syntax-keyword').first().textContent(), 'const');
    assert.equal(await page.locator('.syntax-string').first().textContent(), '"<script>"');
    assert.equal(await page.locator('.syntax-comment').first().textContent(), '// note');
    assert.equal(await page.locator('.workspace-code script').count(), 0, 'highlighting treats HTML-looking code as text');
    await page.locator('#attachment-image').dispatchEvent('click');
    await page.waitForFunction(() => document.querySelector('.workspace-status').textContent.includes('Vista previa de imagen'));
    assert.equal(await page.locator('.workspace-attachment-image').getAttribute('alt'), 'fixture.png');
    await page.locator('#attachment-download').dispatchEvent('click');
    await page.waitForFunction(() => document.querySelector('.workspace-status').textContent.includes('Vista previa no disponible'));
    assert.match(await page.locator('.workspace-preview a').getAttribute('href'), /api\/attachments/);
    const downloadEvent = page.waitForEvent('download');
    await page.locator('.workspace-preview a').click();
    assert.ok(await downloadEvent, 'fallback link downloads instead of being intercepted as another preview');
    await page.locator('#attachment-missing').dispatchEvent('click');
    await page.waitForFunction(() => document.querySelector('.workspace-status').textContent.includes('no está disponible'));
    assert.equal(await page.locator('.workspace-preview a[download]').count(), 0, 'an inaccessible server file does not get a false download affordance');
    await page.locator('[data-workspace-tab="files"]').click();
    await page.locator('#file-link').dispatchEvent('click');
    await page.locator('.workspace-file-tools button').first().click();
    await editor.fill('dirty while switching to diff');
    await page.locator('[data-workspace-tab="changes"]').click();
    // Objetivo: alternar lista y árbol de cambios sin perder las acciones de cada archivo.
    // Flujo: lista → árbol por carpeta → lista.
    await page.getByRole('button', { name: 'Mostrar cambios en árbol' }).click();
    assert.equal(await page.locator('.workspace-changes [role="tree"]').count(), 1);
    assert.equal(await page.getByRole('button', { name: /Agregar al stage.*src\/main.go/ }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /Carpeta src/ }).count(), 1);
    await page.getByRole('button', { name: /Agregar al stage.*src\/main.go/ }).click();
    await page.getByRole('button', { name: /Quitar del stage.*src\/main.go/ }).waitFor();
    await page.getByRole('button', { name: /Quitar del stage.*src\/main.go/ }).click();
    await page.getByRole('button', { name: /Agregar al stage.*src\/main.go/ }).waitFor();
    await page.getByRole('button', { name: 'Mostrar cambios en lista' }).click();
    assert.equal(await page.locator('.workspace-change').count(), 1);
    // Objetivo: acciones Git compactas con iconos, sin perder nombres accesibles.
    // Flujo: mostrar cambios → preparar → retirar, con controles sin borde.
    for (const label of ['Actualizar cambios', 'Crear commit']) {
      const control = page.getByRole('button', { name: label });
      assert.equal(await control.locator('svg').count(), 1);
      assert.equal(await control.evaluate((node) => getComputedStyle(node).borderTopWidth), '0px');
    }
    const stageControl = page.getByRole('button', { name: /Agregar al stage/ });
    assert.equal(await stageControl.locator('svg').count(), 1);
    assert.equal(await stageControl.evaluate((node) => getComputedStyle(node).borderTopWidth), '0px');
    await page.locator('.workspace-change button').last().click();
    await page.getByRole('button', { name: /Quitar del stage/ }).waitFor();
    assert.equal(await page.getByRole('button', { name: /Quitar del stage/ }).locator('svg').count(), 1);
    await page.locator('.workspace-change button').first().click();
    await page.locator('[data-unsaved-action="cancel"]').click();
    assert.equal(await editor.inputValue(), 'dirty while switching to diff');
    await page.locator('.workspace-change button').first().click();
    await page.locator('[data-unsaved-action="discard"]').click();
    await page.waitForSelector('.workspace-diff');
    // Objetivo: ir desde el diff al archivo real y conservar su ruta para F5.
    // Flujo: diff → vista de archivo → URL de archivo, sin contenido diff.
    await page.getByRole('button', { name: 'Ver archivo' }).click({ timeout: 3000 });
    await page.locator('.workspace-code').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.workspace-diff').count(), 0);
    assert.equal(await page.evaluate(() => new URL(location.href).searchParams.get('workspace_file')), '/workspace/src/main.go');
    await page.locator('[data-workspace-tab="changes"]').click();
    await page.locator('.workspace-commit-message').fill('fixture commit');
    await page.evaluate(() => window.confirm = () => true);
    failCommit = true;
    await page.locator('.workspace-commit').click();
    await page.waitForFunction(() => document.querySelector('.workspace-status').textContent.includes('pre-commit rejected'));
    assert.equal(await page.locator('.workspace-status').textContent(), 'No se pudo crear el commit: pre-commit rejected');
    failCommit = false;
    await page.locator('.workspace-commit').click();
    await page.waitForFunction(() => document.querySelector('.workspace-status').textContent.includes('fixture commit'));
    assert.equal(committed, true);
    // Objetivo: alternar desplazamiento/ajuste y vista Markdown segura sin perder el texto editable.
    // Flujo: abrir Markdown → ajuste → preview → código → editar/guardar.
    await page.evaluate(() => { const link = document.createElement('a'); link.id = 'readme-file'; link.href = '/api/files?path=%2Fworkspace%2FREADME.md'; document.body.append(link); });
    await page.locator('#readme-file').dispatchEvent('click');
    // Objetivo: un Markdown abre directamente en vista renderizada, sin exigir otro toque.
    // Flujo: abrir README → contenido visible → cambiar a código fuente.
    await page.locator('.workspace-markdown h1').waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await page.locator('.workspace-markdown h1').textContent(), 'Guía');
    await page.getByRole('button', { name: 'Ver código fuente' }).click();
    await page.waitForSelector('.workspace-code');
    const wrap = page.getByRole('button', { name: 'Ajustar líneas' });
    await wrap.click();
    assert.equal(await page.locator('.workspace-code').evaluate((node) => getComputedStyle(node).whiteSpace), 'pre-wrap');
    await page.getByRole('button', { name: 'Desplazamiento horizontal' }).click();
    assert.equal(await page.locator('.workspace-code').evaluate((node) => getComputedStyle(node).whiteSpace), 'pre');
    await page.getByRole('button', { name: 'Vista previa de Markdown' }).click();
    // Objetivo: comprobar que la vista renderizada ocupa espacio y no queda oculta por el código.
    // Flujo: activar preview → Markdown visible → código oculto.
    assert.equal(await page.locator('.workspace-markdown').isVisible(), true);
    assert.equal(await page.locator('.workspace-code').isVisible(), false);
    assert.equal(await page.locator('.workspace-markdown h1').textContent(), 'Guía');
    assert.equal(await page.locator('.workspace-markdown strong').textContent(), 'Importante');
    assert.equal(await page.evaluate(() => window.fixtureXss), undefined);
    await page.getByRole('button', { name: 'Ver código fuente' }).click();
    assert.match(await page.locator('.workspace-code').textContent(), /# Guía/);
    await page.getByRole('button', { name: 'Editar archivo' }).click();
    assert.match(await page.locator('.workspace-editor').inputValue(), /^# Guía/);
    assert.equal(await page.getByRole('button', { name: 'Vista previa de Markdown' }).isDisabled(), true);
    await page.locator('.workspace-editor').fill('# Actualizado');
    await page.getByRole('button', { name: 'Guardar archivo' }).click();
    await page.getByRole('button', { name: 'Vista previa de Markdown' }).click();
    assert.equal(await page.locator('.workspace-markdown h1').textContent(), 'Actualizado');
    // Objetivo: abrir enlaces temporales de la sesión como lectura, sin exponer edición.
    // Flujo: enlace /tmp → lectura autorizada por sesión → vista de texto sin guardar.
    await page.evaluate(() => { const link = document.createElement('a'); link.id = 'temp-file'; link.href = '/tmp/report.tsv'; document.body.append(link); });
    await page.locator('#temp-file').dispatchEvent('click');
    await page.waitForFunction(() => document.querySelector('.workspace-code')?.textContent.includes('pedido'));
    assert.equal(await page.getByRole('button', { name: 'Editar archivo' }).count(), 0);
    // Objetivo: detectar rutas de texto sin modificar su contenido ni enlaces o bloques de código.
    // Flujo: mensaje → rutas enlazadas; URL y bloque de código preservados.
    await page.evaluate(() => {
      const messages = document.createElement('div'); messages.id = 'messages';
      messages.innerHTML = '<article class="message agent"><div class="body"><p>Abre /home/fixture/doc.md y <code>src/main.go:7</code>, también manual.pdf. Visita https://example.org/docs.</p><pre>echo /tmp/script.sh</pre><a href="https://example.org">existente</a></div></article>';
      document.body.append(messages);
    });
    await page.waitForSelector('#messages [data-file-reference]', { timeout: 3000 });
    const message = page.locator('#messages .body');
    assert.equal(await message.textContent(), 'Abre /home/fixture/doc.md y src/main.go:7, también manual.pdf. Visita https://example.org/docs.echo /tmp/script.shexistente');
    assert.equal(await page.locator('#messages [data-file-reference]').count(), 3);
    assert.equal(await page.locator('#messages pre [data-file-reference]').count(), 0);
    assert.equal(await page.locator('#messages a[href="https://example.org"]').count(), 1);
    await page.locator('#messages [data-file-reference]').first().dispatchEvent('click');
    await page.waitForFunction(() => new URL(location.href).searchParams.get('workspace_file') === '/home/fixture/doc.md');
    await page.locator('.workspace-markdown').waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Editar archivo' }).count(), 0);
    await page.locator('#messages [data-file-reference="src/main.go"]').dispatchEvent('click');
    await page.waitForFunction(() => new URL(location.href).searchParams.get('workspace_file') === '/workspace/src/main.go');
    await page.locator('.workspace-code').waitFor({ state: 'visible' });
    assert.equal(new URL(page.url()).searchParams.get('workspace_line'), '7');
    assert.equal(new URL(page.url()).searchParams.get('workspace_file_thread'), 'fixture');
    // Objetivo: abrir un archivo del hogar enlazado por la sesión sin habilitar edición.
    // Flujo: enlace del hogar → endpoint autenticado por sesión → lectura.
    await page.evaluate(() => { const link = document.createElement('a'); link.id = 'home-file'; link.href = '/home/fixture/doc.md'; document.body.append(link); });
    await page.locator('#home-file').dispatchEvent('click');
    await page.waitForFunction(() => new URL(location.href).searchParams.get('workspace_file') === '/home/fixture/doc.md', null, { timeout: 3000 });
    await page.waitForFunction(() => document.querySelector('.workspace-code')?.textContent.includes('pedido'));
    assert.equal(await page.getByRole('button', { name: 'Editar archivo' }).count(), 0);
    await page.close();
  }
});

// Objetivo: restaurar el archivo al recargar sin borrar la ruta ni parámetros de la sesión.
// Flujo: abrir archivo → F5 → mismo contenido → cerrar visor sin borrar sesión.
test('file URL restores the viewer after reload', async (t) => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => fs.existsSync(candidate));
  if (!executablePath) return t.skip('Chromium is unavailable');
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.addInitScript(() => { window.state = { threadId: 'fixture' }; window.cachedThread = () => ({ thread: { cwd: '/workspace' } }); });
  const html = `<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/panel.css"><main><section class="topbar"></section><a id="file" href="/api/files?path=%2Fworkspace%2Fa%20b.go">Archivo</a></main><aside id="workspace-aside" class="workspace-aside" hidden><header><h2 class="workspace-file-name"></h2><button class="workspace-close">Cerrar</button></header><nav><button data-workspace-tab="files">Archivos</button><button data-workspace-tab="changes">Cambios</button></nav><div class="workspace-files-view"><nav id="workspace-tree" class="workspace-tree"></nav><section class="workspace-preview"></section></div><section class="workspace-git-view" hidden><div class="workspace-changes"></div><textarea class="workspace-commit-message"></textarea><button class="workspace-refresh"></button><button class="workspace-commit"></button></section><p class="workspace-status"></p></aside><script src="/panel.js" defer></script>`;
  await page.route('http://workspace.test/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/thread/fixture') return route.fulfill({ contentType: 'text/html', body: html });
    if (url.pathname === '/panel.js') return route.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(panelModule, 'utf8') });
    if (url.pathname === '/panel.css') return route.fulfill({ contentType: 'text/css', body: fs.readFileSync(panelStyles, 'utf8') });
    if (url.pathname === '/api/workspace/file') return route.fulfill({ json: { path: 'a b.go', content: 'package restored', revision: 'one' } });
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://workspace.test/thread/fixture?other=keep');
  await page.locator('#file').click();
  await page.locator('.workspace-code').waitFor({ state: 'visible' });
  assert.equal(new URL(page.url()).searchParams.get('workspace_file'), '/workspace/a b.go');
  await page.reload();
  await page.locator('.workspace-code').waitFor({ state: 'visible' });
  assert.match(await page.locator('.workspace-code').textContent(), /package restored/);
  assert.equal(new URL(page.url()).pathname, '/thread/fixture');
  assert.equal(new URL(page.url()).searchParams.get('other'), 'keep');
  await page.locator('.workspace-close').click();
  assert.equal(new URL(page.url()).searchParams.has('workspace_file'), false);
  assert.equal(new URL(page.url()).searchParams.get('other'), 'keep');
});

// Objetivo: impedir que el árbol o Git usen la carpeta del proceso cuando el cwd de sesión es desconocido.
test('workspace blocks tree and Git actions without a known session cwd', async (t) => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => require('node:fs').existsSync(candidate));
  if (!executablePath) return t.skip('Chromium is unavailable');
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  let apiCalls = 0;
  let cwd = null;
  let gitPaths = [];
  let commits = 0;
  await page.setContent(`<head><base href="http://workspace.test/"></head><main><section class="topbar"><h1 id="thread-title">Unknown</h1></section></main><aside id="workspace-aside" hidden><header><h2 class="workspace-file-name"></h2><button class="workspace-close"></button></header><nav class="workspace-aside-tabs"><button data-workspace-tab="files"></button><button data-workspace-tab="changes"></button></nav><div class="workspace-files-view"><nav id="workspace-tree" class="workspace-tree"></nav><section class="workspace-preview"></section></div><section class="workspace-git-view" hidden><div class="workspace-changes"></div><textarea class="workspace-commit-message"></textarea><button class="workspace-refresh"></button><button class="workspace-commit"></button></section><p class="workspace-status"></p></aside>`);
  await page.addStyleTag({ path: treeStyles });
  await page.addStyleTag({ path: panelStyles });
  await page.route('**/api/**', async (route) => {
    apiCalls++;
    const url = new URL(route.request().url());
    if (url.pathname === '/api/git/status') { gitPaths.push(url.searchParams.get('path')); return route.fulfill({ json: { repository: '.', indexRevision: 'snapshot', files: [{ path: 'staged.go', staged: 'modified', worktree: '' }] } }); }
    if (url.pathname === '/api/git/commit') commits++;
    return route.fulfill({ json: {} });
  });
  await page.evaluate(() => { window.state = { threadId: 'unknown' }; window.fixtureCwd = null; window.cachedThread = () => ({ thread: { cwd: window.fixtureCwd } }); window.confirm = () => true; });
  await page.addScriptTag({ path: treeModule });
  await page.addScriptTag({ path: panelModule });
  await page.locator('.workspace-open').click();
  assert.match(await page.locator('.workspace-status').textContent(), /directorio de la sesión/);
  await page.locator('[data-workspace-tab="changes"]').click();
  assert.match(await page.locator('.workspace-status').textContent(), /Git no disponible/);
  assert.equal(apiCalls, 0, 'unknown cwd must never fall back to the server process directory');
  await page.evaluate(() => { window.fixtureCwd = '/workspace'; });
  assert.equal(await page.evaluate(() => window.cachedThread('unknown').thread.cwd), '/workspace');
  await page.locator('.workspace-refresh').click();
  assert.deepEqual(gitPaths, ['/workspace'], await page.locator('.workspace-status').textContent());
  await page.locator('.workspace-commit-message').fill('must not cross sessions');
  await page.evaluate(() => { window.fixtureCwd = '/different-session'; });
  await page.locator('.workspace-commit').click();
  await page.waitForFunction(() => document.querySelector('.workspace-status').textContent.includes('cambió la sesión'));
  assert.equal(commits, 0, 'stale staged state must not commit after the active session cwd changes');
  assert.match(await page.locator('.workspace-status').textContent(), /cambió la sesión/);
  assert.deepEqual(gitPaths, ['/workspace', '/different-session']);
  const callsBeforeUnknownRefresh = apiCalls;
  await page.evaluate(() => { window.fixtureCwd = null; });
  await page.locator('.workspace-refresh').click();
  assert.equal(apiCalls, callsBeforeUnknownRefresh, 'unknown cwd blocks Git requests instead of falling back to dot');
});

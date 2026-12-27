// Objetivo: verificar el gesto móvil y la ruta de teclado del título en Chromium emulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

test('mobile title double tap opens editor without hijacking long-press or native context', { timeout: 60000 }, async (t) => {
  // Criterio: reservar el doble toque para editar, mantener toque corto/F2 y respetar menú nativo.
  // ```mermaid
  // flowchart TD
  //   T[touch long-press] --> C[sin edición ni preventDefault]
  //   D[doble toque] --> E[editor]
  //   F[F2] --> E
  //   K[tap corto] --> X[expandir título]
  // ```
  const root = path.resolve(__dirname, '../..');
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><header class="topbar"><button id="menu">Chats</button><button id="thread-title" aria-expanded="false">Sesión larga</button><button id="settings-toggle" class="composer-settings">Configuración</button></header><form id="composer" class="composer"><div class="model-status">Modelo</div><textarea id="prompt"></textarea></form>');
  await page.addStyleTag({ content: read('vendor/sjtrny-codex-web/static/style.css') });
  await page.addStyleTag({ content: read('src/codex-web/workspaces.css') });
  await page.addScriptTag({ content: read('src/codex-web/grouping.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/threads/title.cjs') });
  await page.addScriptTag({ content: `window.threadSubagentsWidget={updateName(){}};window.agentStatusToasts={rename(){}};` });
  await page.addScriptTag({ content: read('src/codex-web/threads/title-widget.js') });
  await page.evaluate(() => { threadTitleWidget.configure({ rpc: async () => ({}), getContext: () => ({ threadId: 'fixture', cwd: '/home/equipo/remoto', branch: 'master', isReadOnly: false, isReady: true }) }); threadTitleWidget.select('fixture', 'Sesión larga'); });
  const project = page.locator('.thread-project-path');
  assert.equal(await project.textContent(), 'equipo/remoto · rama inicial: master');
  assert.equal(await project.evaluate(node => getComputedStyle(node).whiteSpace), 'nowrap');
  assert.ok((await project.boundingBox()).y < (await page.locator('#prompt').boundingBox()).y);
  await page.locator('#thread-title').dispatchEvent('contextmenu');
  assert.equal(await page.locator('#thread-title').evaluate(button => button.getAttribute('aria-keyshortcuts')), 'F2');
  assert.equal(await page.locator('.thread-title-rename').isHidden(), true);
  await page.evaluate(async () => {
    const title = document.querySelector('#thread-title');
    title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 4, pointerType: 'touch', button: 0, clientX: 30, clientY: 20 }));
    await new Promise(resolve => setTimeout(resolve, 500));
    title.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 4, pointerType: 'touch', button: 0, clientX: 30, clientY: 20 }));
  });
  assert.equal(await page.getByRole('textbox', { name: 'Nuevo título de la sesión' }).isHidden(), true);
  await page.evaluate(() => {
    const title = document.querySelector('#thread-title');
    title.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    title.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
  });
  await page.getByRole('textbox', { name: 'Nuevo título de la sesión' }).waitFor({ state: 'visible' });
  assert.equal(await page.locator('.thread-title-rename').isHidden(), true);
  // Objetivo: mantener edición y acciones en la misma fila sin configuración durante el renombrado.
  assert.equal(await page.locator('#settings-toggle').isHidden(), true);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const positions = await Promise.all(['.thread-title-input', '[aria-label="Guardar título"]', '[aria-label="Cancelar renombrado"]'].map(selector => page.locator(selector).boundingBox()));
    assert.ok(positions.every(rect => rect && Math.abs(rect.y - positions[0].y) < 2), `acciones alineadas a ${width}px`);
  }
  await page.getByRole('button', { name: 'Cancelar renombrado' }).click();
  assert.equal(await page.locator('#settings-toggle').isVisible(), true);
  await page.waitForTimeout(400);
  await page.locator('#thread-title').press('F2');
  await page.getByRole('textbox', { name: 'Nuevo título de la sesión' }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Cancelar renombrado' }).click();
  await page.locator('#thread-title').dispatchEvent('click', { detail: 1 });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#thread-title').getAttribute('aria-expanded'), 'true');
  await context.close();
});

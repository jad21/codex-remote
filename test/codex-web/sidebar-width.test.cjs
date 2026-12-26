// Objetivo: mantener el menú de sesiones amplio y sus controles accesibles en móvil.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

// Criterio: ocupar el 97% móvil sin modificar el ancho de escritorio ni ocultar el cierre.
// ```mermaid
// flowchart LR
// A[Pantalla móvil] --> B[Menú 97%] --> C[Cierre visible]
// ```
test('session sidebar occupies 97 percent on mobile and retains desktop width', { timeout: 60000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 390, 760, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><main class="shell"><button id="sidebar-scrim" class="sidebar-scrim" aria-label="Cerrar menú"></button><aside id="sidebar" class="sidebar open"><div class="brand"><a class="brand-home">Codex</a><button id="close-sidebar" class="close-sidebar" aria-label="Cerrar sesiones">×</button></div><div id="sidebar-content" class="sidebar-content"><nav id="threads">Conversación</nav></div></aside><section class="chat"></section></main>');
    await page.addStyleTag({ content: read('vendor/sjtrny-codex-web/static/style.css') });
    await page.addStyleTag({ content: read('src/codex-web/workspaces.css') });
    const sidebar = await page.locator('#sidebar').boundingBox();
    const expected = width <= 760 ? width * 0.97 : 260;
    assert.ok(Math.abs(sidebar.width - expected) < 1, `sidebar ${sidebar.width}px, expected ${expected}px at ${width}px`);
    if (width <= 760) {
      const close = await page.locator('#close-sidebar').boundingBox();
      assert.ok(close && close.x >= 0 && close.x + close.width <= width, 'close control must be visible');
      assert.ok(sidebar.x + sidebar.width < width, 'scrim remains reachable');
    }
    await page.close();
  }
});

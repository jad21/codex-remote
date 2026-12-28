// Objetivo: distinguir el estado de la sesión del color del nombre del proyecto.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

test('el color pertenece al nombre del proyecto y no reemplaza el punto de estado', { timeout: 60000 }, async (t) => {
  // Criterio: dos nombres se distinguen por ruta y el punto conserva el color de estado.
  // ```mermaid
  // flowchart LR
  //   S[estado] --> D[punto de estado]
  //   P[ruta de proyecto] --> N[color del nombre]
  // ```
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 700 } });
    await page.setContent('<div><a class="thread running" aria-busy="true"><span class="thread-heading"><strong>Activa</strong></span></a><a class="thread"><span class="thread-heading"><strong>Inactiva</strong></span></a><span class="session-status-indicator status-active">●</span><div class="status-group-heading status-ready">Listo</div><span class="thread-unread-badge">●</span><span class="thread-workspace-path" style="--project-color: rgb(120, 30, 80)">padre/proyecto</span><span class="thread-workspace-path" style="--project-color: rgb(20, 80, 130)">otro/proyecto</span></div>');
    await page.addStyleTag({ path: path.resolve(__dirname, '../../src/codex-web/workspaces.css') });
    assert.deepEqual(await page.locator('.thread-workspace-path').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color)), ['rgb(120, 30, 80)', 'rgb(20, 80, 130)']);
    assert.equal(await page.locator('.thread-workspace-path').first().evaluate(node => getComputedStyle(node, '::before').content), 'none');
    assert.equal(await page.locator('.session-status-indicator').evaluate(node => getComputedStyle(node).color), 'rgb(61, 187, 115)');
    assert.equal(await page.locator('.status-ready').evaluate(node => getComputedStyle(node).color), 'rgb(99, 187, 240)');
    assert.equal(await page.locator('.thread-unread-badge').evaluate(node => getComputedStyle(node).color), 'rgb(99, 187, 240)');
    // Objetivo: mostrar animación solo donde el estado real indica trabajo activo.
    const active = page.locator('.thread.running .thread-heading');
    assert.equal(await active.evaluate(node => getComputedStyle(node, '::after').animationName), 'session-active-dots');
    assert.notEqual(await active.evaluate(node => getComputedStyle(node, '::after').content), 'none');
    assert.equal(await page.locator('.thread:not(.running) .thread-heading').evaluate(node => getComputedStyle(node, '::after').content), 'none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await active.evaluate(node => getComputedStyle(node, '::after').animationName), 'none');
    await page.close();
  }
});

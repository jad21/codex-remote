// Objetivo: preparar opciones textuales sin enviar ni perder borradores en móvil y escritorio.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

test('el último menú ofrece accesos directos y conserva el borrador', { timeout: 60000 }, async (t) => {
  // Criterio: aceptar solo el último mensaje del agente y disparar input sin enviar el formulario.
  // ```mermaid
  // flowchart LR
  //   M[menú vigente del agente] --> B[abrir opciones]
  //   B --> D[insertar texto en borrador]
  //   U[respuesta posterior] --> H[ocultar menú antiguo]
  // ```
  const root = path.resolve(__dirname, '../..');
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    page.setDefaultTimeout(3000);
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><section class="chat" style="height:700px"><div class="messages-region"><main id="messages" class="messages"><article class="message agent"><div class="body"></div></article><div id="thinking-indicator">Thinking</div></main></div><form id="composer" class="composer"><div id="selected-model-status" class="model-status">Modelo</div><textarea id="prompt"></textarea><button type="submit">Enviar</button></form></section>');
    await page.addScriptTag({ path: path.join(root, 'vendor/sjtrny-codex-web/static/vendor/markdown.js') });
    await page.evaluate(() => window.CodexMarkdown.renderInto(document.querySelector('.message.agent .body'), '**✨ Resultado**\n\n## Menu de opciones\n\n1. Investigar los registros históricos. [10/10]\n2. Revisar una alternativa. [9/10]\n\nResponda 1 o 2.'));
    await page.addStyleTag({ path: path.join(root, 'vendor/sjtrny-codex-web/static/style.css') });
    await page.addStyleTag({ path: path.join(root, 'src/codex-web/workspaces.css') });
    await page.addScriptTag({ path: path.join(root, 'src/codex-web/composer/options.js') });
    // Objetivo: ofrecer cada alternativa directamente sin un menú intermedio.
    const shortcut = page.getByRole('button', { name: /Opción 1: Investigar/ });
    assert.equal((await shortcut.textContent()).trim(), '1');
    assert.equal((await page.getByRole('button', { name: /Opción 2: Revisar/ }).textContent()).trim(), '2');
    assert.equal(await shortcut.evaluate(node => Boolean(node.closest('#composer'))), false);
    const positions = await Promise.all([shortcut.boundingBox(), page.locator('#selected-model-status').boundingBox()]);
    assert.ok(positions[0].y + positions[0].height <= positions[1].y);
    await page.evaluate(() => { window.__inputs = 0; window.__submits = 0; document.querySelector('#prompt').addEventListener('input', () => window.__inputs++); document.querySelector('#composer').addEventListener('submit', e => { e.preventDefault(); window.__submits++; }); });
    await page.locator('#prompt').fill('Contexto previo');
    await shortcut.click();
    assert.match(await page.locator('#prompt').inputValue(), /Contexto previo.*Investigar los registros históricos\. \[10\/10\]/s);
    assert.equal(await page.evaluate(() => window.__submits), 0);
    assert.ok(await page.evaluate(() => window.__inputs >= 2));
    await page.evaluate(() => document.querySelector('#messages').insertAdjacentHTML('beforeend', '<article class="message user"><div class="body">Ya respondí</div></article>'));
    await page.waitForFunction(() => document.querySelector('.answer-options-shortcut')?.hidden === true);
    await page.evaluate(() => document.querySelector('#messages').insertAdjacentHTML('beforeend', '<article class="message agent"><div class="body"><h2>Resultados</h2><ol><li>Otro texto</li></ol></div></article>'));
    assert.equal(await page.locator('.answer-options-shortcut').isVisible(), false);
    await page.evaluate(() => document.querySelector('#messages').insertAdjacentHTML('beforeend', '<article class="message agent"><div class="body"><h2>Menú de opciones</h2><ol type="a"><li>Primera alternativa</li><li>Segunda alternativa</li></ol></div></article>'));
    await page.getByRole('button', { name: 'Opción a: Primera alternativa' }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Opción b: Segunda alternativa' }).textContent(), 'b');
    await page.evaluate(() => document.querySelector('#messages').insertAdjacentHTML('beforeend', '<article class="message agent"><div class="body"><h2>Menú de opciones</h2><p>A. Alternativa de prueba<br>B. Otra alternativa</p></div></article>'));
    await page.getByRole('button', { name: 'Opción A: Alternativa de prueba' }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Opción B: Otra alternativa' }).textContent(), 'B');
    await page.evaluate(() => document.querySelector('#messages').insertAdjacentHTML('beforeend', '<article class="message agent"><div class="body"><h2>Menú de opciones</h2><p>a. Primera</p><p>b. Segunda</p></div></article>'));
    await page.getByRole('button', { name: 'Opción b: Segunda' }).waitFor({ state: 'visible' });
    await page.evaluate(() => document.querySelector('#messages').insertAdjacentHTML('beforeend', '<article class="message agent"><div class="body"><h2>Menú de opciones</h2><ol><li>Única alternativa</li></ol></div></article>'));
    await page.getByRole('button', { name: 'Opción 1: Única alternativa' }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('.answer-options-shortcut button').count(), 1);
    await page.close();
  }
});

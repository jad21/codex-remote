const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

test('conversation actions show icons and labels for tags and both pin states', async (t) => {
  // Objetivo: mantener visibles y comprensibles ambas acciones del menú al fijar o desfijar.
  // ```mermaid
  // flowchart LR
  //   M[menú de conversación] --> T[icono y texto Tags]
  //   M --> P[icono y texto Fijar]
  //   P --> D[icono y texto Desfijar]
  // ```
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width === 390 });
    await page.setContent('<aside id="sidebar-content"><div class="thread-view-controls"></div></aside><nav id="threads"><div class="thread-row" data-thread-id="a"><a href="#"><span class="thread-heading"><strong>Sesión</strong></span></a><button class="thread-pin" aria-pressed="false" aria-label="Pin conversation: Sesión"><svg viewBox="0 0 24 24"><path d="M2 2h8"></path></svg></button></div></nav>');
    await page.addStyleTag({ path: path.resolve(__dirname, '../../vendor/sjtrny-codex-web/static/style.css') });
    await page.addStyleTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/tags.css') });
    await page.evaluate(() => { window.fetch = async () => new Response(JSON.stringify({ storeId: 'test', revision: 0, tags: [], assignments: {} })); });
    await page.addScriptTag({ path: path.resolve(__dirname, '../../src/codex-web/conversation-actions/hold.js') });
    await page.addScriptTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/model.cjs') });
    await page.addScriptTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/widget.js') });
    await page.evaluate(() => {
      const row = document.querySelector('.thread-row');
      const pin = row.querySelector('.thread-pin');
      if (!pin) throw new Error('The rendered conversation row must contain its upstream pin control.');
      tagsWidget.configureConversationActions({ rpc: async () => ({}), isReady: () => true,
        selectedThreadId: () => null, isActive: () => false, validateRemoval: async () => true, refreshThreads: async () => {} });
      pin.addEventListener('click', () => { pin.setAttribute('aria-pressed', String(pin.getAttribute('aria-pressed') !== 'true')); tagsWidget.decorateRow(row, 'a', null); });
      tagsWidget.decorateRow(row, 'a', null);
    });
    const row = page.locator('.thread-row');
    await row.locator('summary').click();
    const tags = row.locator('[data-action="tags"]');
    const pin = row.locator('.thread-pin');
    assert.equal(await tags.locator('svg').isVisible(), true, `tag icon visible at ${width}px`);
    assert.equal(await tags.getByText('Tags', { exact: true }).isVisible(), true);
    assert.equal(await pin.locator('svg').isVisible(), true, `pin icon visible at ${width}px`);
    assert.equal(await pin.getByText('Fijar', { exact: true }).isVisible(), true);
    await pin.click();
    await row.locator('summary').click();
    assert.equal(await pin.getByText('Desfijar', { exact: true }).isVisible(), true);
    assert.equal(await pin.getAttribute('aria-pressed'), 'true');
    await page.close();
  }
});

test('an open conversation menu stays above following rows and closes when another opens', async (t) => {
  // Objetivo: impedir que los tres puntos de otras filas tapen el menú o que se acumulen menús abiertos.
  // ```mermaid
  // flowchart LR
  //   A[abrir primer menú] --> Z[opciones por encima de la fila siguiente]
  //   Z --> B[abrir segundo menú] --> C[cerrar primero]
  // ```
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width === 390 });
    await page.setContent('<aside id="sidebar-content"><div class="thread-view-controls"></div><button id="outside">Fuera</button></aside><nav id="threads"><div class="thread-row" data-thread-id="a"><a href="#"><span class="thread-heading"><strong>Primera</strong></span></a><button class="thread-pin" aria-pressed="false"></button></div><div class="thread-row" data-thread-id="b"><a href="#"><span class="thread-heading"><strong>Segunda</strong></span></a><button class="thread-pin" aria-pressed="false"></button></div></nav>');
    await page.addStyleTag({ path: path.resolve(__dirname, '../../vendor/sjtrny-codex-web/static/style.css') });
    await page.addStyleTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/tags.css') });
    await page.evaluate(() => { window.fetch = async () => new Response(JSON.stringify({ storeId: 'test', revision: 0, tags: [], assignments: {} })); });
    await page.addScriptTag({ path: path.resolve(__dirname, '../../src/codex-web/conversation-actions/hold.js') });
    await page.addScriptTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/model.cjs') });
    await page.addScriptTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/widget.js') });
    await page.evaluate(() => {
      tagsWidget.configureConversationActions({ rpc: async () => ({}), isReady: () => true,
        selectedThreadId: () => null, isActive: () => false, validateRemoval: async () => true, refreshThreads: async () => {} });
      document.querySelectorAll('.thread-row').forEach((row) => tagsWidget.decorateRow(row, row.dataset.threadId, null));
    });
    const first = page.locator('[data-thread-id="a"] .thread-row-actions');
    const second = page.locator('[data-thread-id="b"] .thread-row-actions');
    await first.locator('summary').click();
    const coversNext = await page.evaluate(() => {
      const firstMenu = document.querySelector('[data-thread-id="a"] .thread-row-actions');
      const next = document.querySelector('[data-thread-id="b"] summary').getBoundingClientRect();
      const hit = document.elementFromPoint(next.x + next.width / 2, next.y + next.height / 2);
      return hit?.closest('.thread-row-actions') === firstMenu;
    });
    assert.equal(coversNext, true, `open menu covers the following trigger at ${width}px`);
    await second.evaluate((element) => { element.open = true; });
    await page.waitForFunction(() => !document.querySelector('[data-thread-id="a"] .thread-row-actions').open);
    assert.equal(await second.evaluate((element) => element.open), true);
    // Objetivo: cerrar solo el menú al interactuar fuera y permitir cerrar con Escape desde teclado.
    // ```mermaid
    // flowchart LR
    //   A[menú abierto] --> F[activar control externo] --> C[menú cerrado, acción externa conservada]
    //   A --> E[Escape] --> C
    // ```
    await page.evaluate(() => { window.outsideClicks = 0; document.querySelector('#outside').addEventListener('click', () => { window.outsideClicks += 1; }); });
    await page.locator('#outside').click();
    assert.equal(await second.evaluate((element) => element.open), false, `outside click closes at ${width}px`);
    assert.equal(await page.evaluate(() => window.outsideClicks), 1, 'outside action still runs');
    await second.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.equal(await second.evaluate((element) => element.open), true);
    await page.keyboard.press('Escape');
    assert.equal(await second.evaluate((element) => element.open), false, `Escape closes at ${width}px`);
    assert.equal(await second.locator('summary').evaluate((element) => element === document.activeElement), true);
    await page.close();
  }
});

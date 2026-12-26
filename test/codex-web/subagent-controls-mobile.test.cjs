// Objetivo: validar en Chromium que el hijo usa controles del padre y contexto aislado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

test('hijo confirmado muestra selectores parent-style y solo su contexto en móvil y escritorio', { timeout: 60000 }, async (t) => {
  // Criterio: doble viewport, controles accesibles idénticos en patrón y datos tokenUsage aislados por hilo.
  // ```mermaid
  // flowchart LR
  //   P[padre con ventana real] --> C[seleccionar hijo]
  //   C -->|sin dato propio| U[desconocido]
  //   C -->|tokenUsage hijo| H[contexto del hijo]
  //   H --> S[ajustar modelo/esfuerzo futuro]
  //   H --> P2[volver: último contexto del padre]
  // ```
  const root = path.resolve(__dirname, '../..');
  const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: width < 600, hasTouch: width < 600 });
    const page = await context.newPage();
    await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><header id="topbar"><button id="thread-title">Parent</button><button id="settings-toggle">Settings</button></header><main id="chat"><div id="selected-model-status"></div><form id="composer"><textarea id="prompt"></textarea></form><div id="requests"></div><div id="pending-questions"></div></main><section id="settings-dialog"><div class="preferences-body"></div></section>`);
    await page.addStyleTag({ content: read('src/codex-web/workspaces.css') });
    for (const file of [
      'src/codex-web/context/usage.cjs', 'src/codex-web/threads/title.cjs',
      'src/codex-web/threads/navigation.cjs', 'src/codex-web/threads/status.cjs',
      'src/codex-web/threads/subagents.cjs', 'src/codex-web/threads/subagent-settings.cjs',
      'src/codex-web/context/widget.js', 'src/codex-web/threads/subagents-widget.js',
    ]) await page.addScriptTag({ content: read(file) });
    await page.evaluate(() => {
      const child = { id: 'child-fixture', parentThreadId: 'parent-fixture', name: 'Child', status: { type: 'idle' } };
      const catalog = [
        { model: 'm1', displayName: 'Model One', supportedReasoningEfforts: ['low', 'high'] },
        { model: 'm2', displayName: 'Model Two', supportedReasoningEfforts: ['high'] },
      ];
      window.__settingsRequests = [];
      window.__settingsAcks = [];
      window.__rejectNextSettings = false;
      threadSubagentsWidget.configure({
        rpc: async (method, params) => method === 'thread/read'
          ? { thread: { id: params.threadId, model: 'm1', reasoningEffort: 'low' } }
          : (window.__settingsRequests.push([method, params]), window.__rejectNextSettings
            ? (window.__rejectNextSettings = false, Promise.reject(new Error('fixture rejection')))
            : new Promise((resolve) => window.__settingsAcks.push(resolve))),
        modelCatalog: () => catalog,
        listPage: async () => ({ data: [child], nextCursor: null }),
        navigate: (id) => { contextWidget.select(id); threadSubagentsWidget.select(id, { ...child, id, parentThreadId: 'parent-fixture' }); },
        read() {}, isUnread: () => false, unreadChildren: () => [],
      });
      contextWidget.select('parent-fixture');
      threadSubagentsWidget.select('parent-fixture', { id: 'parent-fixture', name: 'Parent' });
      contextWidget.handleNotification('thread/tokenUsage/updated', { threadId: 'parent-fixture', tokenUsage: { last: { totalTokens: 20 }, modelContextWindow: 100 } });
    });
    try { await page.locator('.subagents-toggle').waitFor({ state: 'visible', timeout: 5000 }); }
    catch (error) { throw new Error(`${error.message}; trigger=${JSON.stringify(await page.locator('.subagents-toggle').evaluate((node) => ({ hidden: node.hidden, label: node.getAttribute('aria-label'), parent: node.parentElement?.className })))}; panel=${await page.locator('#subagents-panel').count()}`); }
    await page.locator('.subagents-toggle').click();
    await page.locator('.subagents-row').waitFor({ state: 'visible' });
    await page.locator('.subagents-row').click();
    await page.locator('.subagent-settings').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.context-indicator').evaluate((node) => node.parentElement.classList.contains('subagent-settings')), true, `context ring joins the child controls at ${width}px`);
    const controlRows = await page.locator('.subagent-settings .composer-inline-selector, .subagent-settings .context-indicator').evaluateAll((nodes) => nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { top: rect.top, height: rect.height, width: rect.width };
    }));
    assert.equal(controlRows.length, 3);
    assert.ok(Math.max(...controlRows.map((row) => row.top)) - Math.min(...controlRows.map((row) => row.top)) <= 1, `model, reasoning and context share one row at ${width}px`);
    assert.ok(controlRows.every((row) => row.height >= 40 && row.width >= 40), `all three controls remain comfortably touchable at ${width}px`);
    assert.match(await page.locator('.context-progress-toggle').getAttribute('aria-label'), /no disponible/i, `parent usage is not attributed to the child at ${width}px`);
    assert.equal(await page.locator('.subagent-settings .composer-inline-selector').count(), 2, `child uses the same selector pattern as the parent at ${width}px`);
    // Objetivo: igualar la fila compacta del padre sin bordes ni etiquetas visuales redundantes.
    assert.equal(await page.locator('.subagent-settings .subagents-toggle').count(), 1);
    assert.deepEqual(await page.locator('.subagent-settings .composer-inline-selector').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).borderTopWidth)), ['0px', '0px']);
    assert.deepEqual(await page.locator('.subagent-settings .composer-inline-selector > span').allTextContents(), ['Model One', 'low']);
    const rowWithTrigger = await page.locator('.subagent-settings .composer-inline-selector, .subagent-settings .subagents-toggle, .subagent-settings .context-indicator').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    assert.ok(Math.max(...rowWithTrigger) - Math.min(...rowWithTrigger) <= 1);
    assert.equal(await page.getByRole('button', { name: 'Guardar ajustes del subagente' }).count(), 0, `settings apply on each selection without a save button at ${width}px`);
    await page.waitForFunction(() => document.querySelector('[aria-label="Modelo del subagente para turnos posteriores"]')?.value === 'm1');
    assert.equal(await page.getByRole('combobox', { name: 'Modelo del subagente para turnos posteriores' }).inputValue(), 'm1');
    assert.equal(await page.getByRole('combobox', { name: 'Razonamiento del subagente para turnos posteriores' }).inputValue(), 'low');
    await page.evaluate(() => contextWidget.handleNotification('thread/tokenUsage/updated', { threadId: 'child-fixture', tokenUsage: { last: { totalTokens: 25 }, modelContextWindow: 100 } }));
    assert.match(await page.locator('.context-progress-toggle').getAttribute('aria-label'), /75%/);
    const modelControl = page.getByRole('combobox', { name: 'Modelo del subagente para turnos posteriores' });
    const effortControl = page.getByRole('combobox', { name: 'Razonamiento del subagente para turnos posteriores' });
    await modelControl.selectOption('m2');
    await page.waitForFunction(() => window.__settingsRequests.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__settingsRequests[0]), ['thread/settings/update', { threadId: 'child-fixture', model: 'm2' }]);
    await effortControl.selectOption('high');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.__settingsRequests.length), 1, 'the next field waits for the current ACK');
    await page.evaluate(() => window.__settingsAcks.shift()({}));
    await page.waitForFunction(() => window.__settingsRequests.length === 2);
    assert.deepEqual(await page.evaluate(() => window.__settingsRequests[1]), ['thread/settings/update', { threadId: 'child-fixture', effort: 'high' }]);
    await page.evaluate(() => window.__settingsAcks.shift()({}));
    await page.getByRole('status').filter({ hasText: 'Razonamiento confirmado para turnos posteriores' }).waitFor({ state: 'visible' });
    await page.evaluate(() => { window.__rejectNextSettings = true; });
    await modelControl.selectOption('m1');
    await page.getByRole('status').filter({ hasText: 'fixture rejection' }).waitFor({ state: 'visible' });
    assert.equal(await modelControl.inputValue(), 'm2', `a rejected field change rolls back to the child's last ACK at ${width}px`);
    await modelControl.selectOption('m1');
    await page.waitForFunction(() => window.__settingsRequests.length === 4);
    await page.evaluate(() => { contextWidget.select('parent-fixture'); threadSubagentsWidget.select('parent-fixture', { id: 'parent-fixture', name: 'Parent' }); });
    await page.evaluate(() => window.__settingsAcks.shift()({}));
    await page.evaluate(() => { contextWidget.select('parent-fixture'); threadSubagentsWidget.select('parent-fixture', { id: 'parent-fixture', name: 'Parent' }); });
    assert.equal(await page.locator('.context-indicator').evaluate((node) => node.parentElement.id === 'selected-model-status'), true, `context ring returns to its parent location at ${width}px`);
    assert.match(await page.locator('.context-progress-toggle').getAttribute('aria-label'), /80%/);
    await context.close();
  }
});

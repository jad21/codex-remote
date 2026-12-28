const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const holdModule = path.resolve(__dirname, '../../src/codex-web/conversation-actions/hold.js');

// Objetivo: no cancelación de gesto puede emitir archive/delete; el 3 s sostenido sí ejecuta una sola vez.
// Flujo: bind → probar canceladores → confirmar progreso accesible → hold completo → un RPC simulado.
test('hold actions cancel safely and execute once on mobile and desktop', async (t) => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => {
    try { return require('node:fs').existsSync(candidate); } catch { return false; }
  });
  if (!executablePath) return t.skip('Chromium is unavailable');
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());

  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 600, hasTouch: width < 600 });
    t.after(() => page.close());
    await page.clock.install();
    await page.setContent('<details open><summary>Acciones</summary><button class="thread-hold-action" id="archive">Archivar</button><button class="thread-hold-action" id="delete">Borrar</button></details>');
    await page.addStyleTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/tags.css') });
    await page.addScriptTag({ path: holdModule });
    await page.evaluate(() => {
      window.actionCalls = [];
      const menu = document.querySelector('details');
      for (const [id, label, description] of [
        ['archive', 'Archivar', 'Mantén 3 segundos para archivar esta conversación.'],
        ['delete', 'Borrar', 'Borra permanentemente esta conversación y sus conversaciones descendientes.'],
      ]) {
        const button = document.getElementById(id);
        button.__hold = bindHoldAction(button, { menu, label, description, enabled: true, run: async () => {
          window.actionCalls.push(id);
          if (id === 'delete') await new Promise((resolve) => { window.resolveDelete = resolve; });
        } });
        if (id === 'archive') window.archiveController = button.__hold.controller;
      }
    });
    const archive = page.locator('#archive');
    // Objetivo: ocultar leyendas sin perder sus descripciones accesibles ni los errores.
    // Flujo: reposo → descripción accesible oculta → indisponible visible → progreso numérico.
    const description = archive.locator('.conversation-hold-description');
    const status = archive.locator('.conversation-hold-status');
    assert.ok((await archive.getAttribute('aria-describedby')).includes(await description.getAttribute('id')));
    assert.ok((await description.boundingBox()).width <= 1, 'the instructional legend is visually hidden');
    assert.ok((await status.boundingBox()).width <= 1, 'idle instructions do not occupy the menu');
    // Objetivo: el relleno y el porcentaje solo aparecen sobre el botón durante la pulsación.
    // Flujo: reposo invisible → mantener con relleno superpuesto → soltar y ocultar.
    const progress = archive.locator('.conversation-hold-progress');
    assert.equal(await progress.evaluate((node) => getComputedStyle(node).opacity), '0');
    await archive.evaluate((button) => button.__hold.setAvailability(false, 'Sin conexión'));
    assert.ok((await status.boundingBox()).width > 1, 'unavailability remains visible');
    assert.match(await status.textContent(), /Sin conexión/);
    await archive.evaluate((button) => button.__hold.setAvailability(true));
    const start = async (pointerId = 1) => archive.dispatchEvent('pointerdown', { pointerId, isPrimary: true, button: 0, clientX: 20, clientY: 20 });
    const assertCancelled = async (cancel) => {
      const callsBefore = await page.evaluate(() => [...window.actionCalls]);
      await start();
      await page.clock.runFor(250);
      await cancel();
      await page.clock.runFor(50);
      assert.equal(await archive.locator('.conversation-hold-progress').getAttribute('aria-valuenow'), '0');
      assert.deepEqual(await page.evaluate(() => window.actionCalls), callsBefore);
    };

    await assertCancelled(() => archive.dispatchEvent('pointerup', { pointerId: 1, button: 0 }));
    assert.equal(await progress.evaluate((node) => getComputedStyle(node).opacity), '0');
    await assertCancelled(() => archive.dispatchEvent('pointercancel', { pointerId: 1 }));
    await assertCancelled(() => page.evaluate(() => document.dispatchEvent(new PointerEvent('pointermove', {
      pointerId: 1, clientX: 40, clientY: 20, bubbles: true,
    }))));
    await assertCancelled(() => page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', {
      pointerId: 1, button: 0, bubbles: true,
    }))));
    await assertCancelled(() => page.evaluate(() => document.dispatchEvent(new Event('scroll'))));
    await assertCancelled(() => page.evaluate(() => window.dispatchEvent(new Event('blur'))));
    await assertCancelled(() => page.evaluate(() => document.dispatchEvent(new Event('conversation-selection-changed'))));
    await assertCancelled(async () => {
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); });
    });
    await assertCancelled(async () => {
      await page.locator('details').evaluate((menu) => { menu.open = false; });
      await page.clock.runFor(20);
      await page.locator('details').evaluate((menu) => { menu.open = true; });
    });
    await assertCancelled(() => archive.press('Escape'));
    const beforeKeyboardRelease = await page.evaluate(() => [...window.actionCalls]);
    await archive.dispatchEvent('keydown', { key: ' ', repeat: false });
    await page.clock.runFor(250);
    await archive.dispatchEvent('keyup', { key: ' ' });
    assert.deepEqual(await page.evaluate(() => window.actionCalls), beforeKeyboardRelease);
    await archive.dispatchEvent('keydown', { key: 'Enter', repeat: false });
    await page.clock.runFor(3100);
    await archive.dispatchEvent('keyup', { key: 'Enter' });
    await page.clock.runFor(0);
    assert.deepEqual(await page.evaluate(() => window.actionCalls), ['archive']);
    await page.locator('details').evaluate((menu) => { menu.open = true; });
    await page.clock.runFor(20);
    await start();
    await page.clock.runFor(250);
    await archive.evaluate((button) => button.remove());
    await page.clock.runFor(50);
    assert.equal(await page.evaluate(() => window.archiveController.getState().percent), 0);
    assert.deepEqual(await page.evaluate(() => window.actionCalls), ['archive']);

    const deleteButton = page.locator('#delete');
    await assert.match(await deleteButton.locator('.conversation-hold-description').textContent(), /permanentemente.*descendientes/);
    await deleteButton.dispatchEvent('pointerdown', { pointerId: 2, isPrimary: true, button: 0, clientX: 20, clientY: 20 });
    await page.clock.runFor(1600);
    assert.ok(Number(await deleteButton.locator('.conversation-hold-progress').getAttribute('aria-valuenow')) >= 49);
    assert.match(await deleteButton.locator('.conversation-hold-status').textContent(), /^\d+ %$/);
    const overlay = deleteButton.locator('.conversation-hold-progress');
    assert.equal(await overlay.evaluate((node) => getComputedStyle(node).opacity), '1');
    const buttonBox = await deleteButton.boundingBox();
    const overlayBox = await overlay.boundingBox();
    const statusBox = await deleteButton.locator('.conversation-hold-status').boundingBox();
    assert.ok(Math.abs(overlayBox.width - buttonBox.width) < 5 && Math.abs(overlayBox.height - buttonBox.height) < 5, 'the fill overlays the whole button');
    assert.ok(statusBox.y >= buttonBox.y && statusBox.y + statusBox.height <= buttonBox.y + buttonBox.height, 'the percentage stays inside the button');
    assert.equal(await deleteButton.getAttribute('aria-pressed'), 'true');
    await page.clock.runFor(1500);
    await page.clock.runFor(0);
    assert.deepEqual(await page.evaluate(() => window.actionCalls), ['archive', 'delete']);
    assert.equal(await deleteButton.locator('.conversation-hold-progress').getAttribute('aria-valuenow'), '100');
    assert.equal(await deleteButton.isDisabled(), true, 'the action stays disabled while its RPC is in flight');
    await deleteButton.evaluate((button) => button.__hold.setAvailability(true));
    assert.equal(await deleteButton.isDisabled(), true, 'a rerender cannot re-enable a pending destructive RPC');
    await page.evaluate(() => window.resolveDelete());
    await page.clock.runFor(0);

    const repeated = await page.evaluate(() => window.actionCalls.length);
    await deleteButton.dispatchEvent('pointerup', { pointerId: 2, button: 0 });
    await page.evaluate(() => document.dispatchEvent(new Event('conversation-selection-changed')));
    assert.equal(await page.evaluate(() => window.actionCalls.length), repeated);
    await page.evaluate(() => {
      window.stressCalls = 0;
      const container = document.createElement('div');
      document.body.append(container);
      window.stressButtons = Array.from({ length: 200 }, (_, index) => {
        const button = document.createElement('button');
        container.append(button);
        bindHoldAction(button, { label: `test ${index}`, enabled: true, run: () => { window.stressCalls += 1; } });
        return button;
      });
      container.remove();
    });
    await page.clock.runFor(0);
    await page.evaluate(() => window.stressButtons[0].dispatchEvent(new PointerEvent('pointerdown', {
      pointerId: 33, isPrimary: true, button: 0, clientX: 0, clientY: 0,
    })));
    await page.clock.runFor(3200);
    assert.equal(await page.evaluate(() => window.stressCalls), 0, 'removing many rows disposes their shared-observer bindings');
    await page.close();
  }
});

// Objetivo: validar el menú real de conversación contra un app-server simulado, sin mutar sesiones reales.
// Diagrama: menú → hold 3s → inventario completo → conexión/actividad final → exactamente un RPC con el ID de fila.
test('conversation menu gates archive and delete on full descendant inventory and live connection', async (t) => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => fs.existsSync(candidate));
  if (!executablePath) return t.skip('Chromium is unavailable');
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const source = (file) => fs.readFileSync(path.resolve(__dirname, '../../src/codex-web', file), 'utf8');
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 600, hasTouch: width < 600 });
    t.after(() => page.close());
    await page.clock.install();
    await page.setContent('<aside id="sidebar-content"><div class="thread-view-controls"></div></aside><div class="thread-row" data-thread-id="root"><a href="#"><strong>Root</strong></a><button class="thread-pin" aria-label="Fijar conversación Root">Pin</button></div>');
    await page.addScriptTag({ content: source('conversation-actions/hold.js') });
    await page.addScriptTag({ content: source('tags/model.cjs') });
    await page.addScriptTag({ content: source('threads/navigation.cjs') });
    await page.addScriptTag({ content: source('tags/widget.js') });
    await page.evaluate(() => {
      window.rpcCalls = [];
      window.validationCalls = [];
      window.connected = true;
      window.selectedThreadId = 'root';
      window.descendants = [{ id: 'invisible-active-child', parentThreadId: 'root', status: { type: 'active' } }];
      window.refreshCalls = 0;
      window.activeCloseTurn = false;
      window.closedEvents = [];
      document.addEventListener('codex-web/thread-closed', event => window.closedEvents.push(event.detail));
      const rpc = async (method, params) => {
        window.rpcCalls.push({ method, params });
        if (window.rejectNextRPC) { window.rejectNextRPC = false; throw new Error('synthetic RPC timeout'); }
        if (method === 'turn/interrupt') { window.activeCloseTurn = 'interrupted'; return {}; }
        if (method === 'thread/read') return { thread: { id: params.threadId, status: { type: 'notLoaded' } } };
        return method === 'thread/unsubscribe' ? { status: 'unsubscribed' } : method === 'thread/turns/list' ? { data: window.activeCloseTurn ? [{ id: 'turn-1', status: window.activeCloseTurn }] : [] } : {};
      };
      tagsWidget.configureConversationActions({
        rpc,
        isReady: () => window.connected,
        selectedThreadId: () => window.selectedThreadId,
        isActive: () => false,
        validateRemoval: (threadId, action) => {
          window.validationCalls.push({ threadId, action });
          if (window.deferValidation) return new Promise((resolve) => { window.resolveValidation = resolve; });
          const tree = [{ id: threadId, status: { type: 'idle' } }, ...window.descendants];
          return tree.every((thread) => thread.status?.type === 'idle')
            && !hasActiveConversationDescendant(threadId, tree, (id) =>
            window.descendants.some((thread) => thread.id === id && thread.status?.type === 'active'));
        },
        refreshThreads: async () => { window.refreshCalls += 1; },
      });
      tagsWidget.decorateRow(document.querySelector('.thread-row'), 'root');
    });
    const menu = page.locator('.thread-row-actions');
    const openMenu = async () => { await menu.evaluate((node) => { node.open = true; }); await page.clock.runFor(0); };
    const action = (name) => page.locator(`[data-action="${name}"]`);
    const start = async (name, pointerId = 1) => action(name).dispatchEvent('pointerdown', { pointerId, isPrimary: true, button: 0, clientX: 20, clientY: 20 });
    // Criterio: soltar antes de 3 s no cierra ni altera una conversación.
    await openMenu();
    assert.equal(await action('close').count(), 1);
    await start('close', 11);
    await page.clock.runFor(1000);
    await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, button: 0, bubbles: true })));
    await page.clock.runFor(0);
    assert.equal(await page.evaluate(() => window.rpcCalls.length), 0);
    // Criterio: al completar la pulsación se libera solo la suscripción del hilo elegido.
    await openMenu();
    await start('close', 12);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.closedEvents.length === 1, null, { timeout: 2000 });
    assert.deepEqual(await page.evaluate(() => window.rpcCalls), [
      { method: 'thread/turns/list', params: { threadId: 'root', limit: 1, sortDirection: 'desc' } },
      { method: 'thread/unsubscribe', params: { threadId: 'root' } },
      { method: 'thread/read', params: { threadId: 'root', includeTurns: false } },
    ]);
    assert.deepEqual(await page.evaluate(() => window.closedEvents[0]), { threadId: 'root', status: { type: 'notLoaded' } });
    assert.equal(await page.locator('.thread-copy-status').textContent(), '');
    await page.waitForFunction(() => !document.querySelector('.thread-row-actions').open);
    assert.equal(await menu.evaluate(node => node.open), false);
    await page.evaluate(() => { window.rpcCalls = []; window.refreshCalls = 0; });
    // Criterio: la sesión activa se interrumpe y solo después se libera la suscripción.
    await page.evaluate(() => { window.activeCloseTurn = 'inProgress'; });
    await openMenu();
    await start('close', 13);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.closedEvents.length === 2);
    assert.deepEqual(await page.evaluate(() => window.rpcCalls.map(call => call.method)), ['thread/turns/list', 'turn/interrupt', 'thread/turns/list', 'thread/unsubscribe', 'thread/read']);
    await page.evaluate(() => { window.activeCloseTurn = false; window.rpcCalls = []; window.refreshCalls = 0; });
    await openMenu();
    const archive = action('archive');
    await start('archive');
    await page.clock.runFor(1000);
    assert.equal(await page.evaluate(() => window.validationCalls.length), 0, 'preflight is not performed before the hold threshold');
    await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, button: 0, bubbles: true })));
    await page.clock.runFor(0);
    assert.equal(await page.evaluate(() => window.rpcCalls.length), 0, 'early release never sends an action');

    await openMenu();
    await start('archive', 2);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.validationCalls.length === 1);
    assert.deepEqual(await page.evaluate(() => window.rpcCalls), [], 'an active descendant absent from visible rows blocks archive');
    assert.deepEqual(await page.evaluate(() => window.validationCalls), [{ threadId: 'root', action: 'archive' }]);

    await page.evaluate(() => { window.descendants = [{ id: 'unloaded-child', parentThreadId: 'root', status: { type: 'notLoaded' } }]; });
    await openMenu();
    await start('archive', 5);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.validationCalls.length === 2);
    assert.equal(await page.evaluate(() => window.rpcCalls.length), 0, 'notLoaded only describes this daemon and fails closed');

    await page.evaluate(() => { window.descendants = [{ id: 'idle-hidden-child', parentThreadId: 'root', status: { type: 'idle' } }]; });
    await openMenu();
    await start('delete', 6);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.rpcCalls.length === 1);
    assert.deepEqual(await page.evaluate(() => window.rpcCalls), [{ method: 'thread/delete', params: { threadId: 'root' } }]);
    assert.deepEqual(await page.evaluate(() => window.validationCalls.at(-1)), { threadId: 'root', action: 'delete' });

    await page.evaluate(() => { window.rejectNextRPC = true; });
    await openMenu();
    await start('archive', 4);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => [...document.querySelectorAll('.conversation-hold-status')]
      .some((node) => node.textContent.includes('synthetic RPC timeout')));
    assert.deepEqual(await page.evaluate(() => window.rpcCalls), [
      { method: 'thread/delete', params: { threadId: 'root' } },
      { method: 'thread/archive', params: { threadId: 'root' } },
    ]);
    assert.equal(await page.evaluate(() => window.refreshCalls), 2, 'success and uncertain RPC each refresh once instead of retrying');
    await page.clock.runFor(3500);
    assert.equal(await page.evaluate(() => window.rpcCalls.length), 2, 'a timeout never triggers an automatic second mutation');

    await page.evaluate(() => { window.deferValidation = true; });
    await openMenu();
    await start('archive', 8);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.validationCalls.length === 5);
    await page.evaluate(() => {
      window.selectedThreadId = null;
      document.dispatchEvent(new Event('conversation-selection-changed'));
      window.resolveValidation(true);
    });
    await page.clock.runFor(0);
    assert.equal(await page.evaluate(() => window.rpcCalls.length), 2, 'a new-thread selection invalidates a pending preflight');

    await page.evaluate(() => { window.selectedThreadId = 'root'; window.deferValidation = true; });
    await openMenu();
    await start('archive', 9);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.validationCalls.length === 6);
    await page.evaluate(() => { window.selectedThreadId = null; window.resolveValidation(true); });
    await page.clock.runFor(0);
    assert.equal(await page.evaluate(() => window.rpcCalls.length), 2, 'selection identity guards the preflight even without a notification event');

    await page.evaluate(() => { window.deferValidation = true; });
    await openMenu();
    await start('archive', 10);
    await page.clock.runFor(3100);
    await page.waitForFunction(() => window.validationCalls.length === 7);
    await page.evaluate(() => {
      document.querySelector('.thread-row-actions').open = false;
      window.resolveValidation(true);
    });
    await page.clock.runFor(0);
    assert.equal(await page.evaluate(() => window.rpcCalls.length), 2, 'closing the row menu invalidates a pending preflight');

    const secondPage = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 600, hasTouch: width < 600 });
    t.after(() => secondPage.close());
    await secondPage.clock.install();
    await secondPage.setContent('<aside id="sidebar-content"><div class="thread-view-controls"></div></aside><div class="thread-row" data-thread-id="offline-root"><a href="#"><strong>Offline</strong></a></div>');
    await secondPage.addScriptTag({ content: source('conversation-actions/hold.js') });
    await secondPage.addScriptTag({ content: source('tags/model.cjs') });
    await secondPage.addScriptTag({ content: source('threads/navigation.cjs') });
    await secondPage.addScriptTag({ content: source('tags/widget.js') });
    await secondPage.evaluate(() => {
      window.rpcCalls = []; window.connected = true;
      tagsWidget.configureConversationActions({ rpc: async (...args) => window.rpcCalls.push(args), isReady: () => window.connected,
        isActive: () => false, validateRemoval: async () => true, refreshThreads: async () => {} });
      tagsWidget.decorateRow(document.querySelector('.thread-row'), 'offline-root');
    });
    const offlineMenu = secondPage.locator('.thread-row-actions');
    await offlineMenu.evaluate((node) => { node.open = true; });
    await secondPage.locator('[data-action="delete"]').dispatchEvent('pointerdown', {
      pointerId: 9, isPrimary: true, button: 0, clientX: 15, clientY: 15,
    });
    await secondPage.clock.runFor(1600);
    assert.ok(Number(await secondPage.locator('[data-action="delete"] .conversation-hold-progress').getAttribute('aria-valuenow')) > 0);
    await secondPage.evaluate(() => {
      window.connected = false;
      tagsWidget.connectionChanged();
    });
    assert.equal(await secondPage.locator('[data-action="archive"]').isDisabled(), true);
    assert.equal(await secondPage.locator('[data-action="delete"]').isDisabled(), true);
    assert.equal(await secondPage.locator('[data-action="delete"] .conversation-hold-progress').getAttribute('aria-valuenow'), '0');
    assert.deepEqual(await secondPage.evaluate(() => window.rpcCalls), []);

    await page.close();
    await secondPage.close();
  }
});

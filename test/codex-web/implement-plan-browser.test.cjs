// Objetivo: comprobar el atajo formal del último proposed_plan con dependencias sintéticas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
async function launch(t) {
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  return browser;
}
const markup = '<!doctype html><meta name="viewport" content="width=device-width"><main><section id="messages-region"><div id="messages" data-thread-id="thread-a"><article class="message agent"><div class="body"><proposed_plan><h2>Objetivo</h2><p>Implementar el cambio aprobado.</p><ol><li>Definir contrato.</li><li>Verificar integración.</li></ol></proposed_plan></div></article></div><textarea id="draft">Borrador original</textarea></section></main>';

test('no envía cuando cambia el código original aunque el DOM siga igual', { timeout: 30000 }, async (t) => {
  // Criterio: el guard compara el plan fuente, no una presentación potencialmente incompleta.
  // A[plan autorizado] --> B[ACK pendiente] --> C[código modificado] --> D[no enviar]
  const browser = await launch(t);
  const page = await browser.newPage();
  await page.setContent(markup);
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
  await page.evaluate(() => {
    window.source = '<proposed_plan>```js\nconst x = 1\n```</proposed_plan>';
    window.sent = 0; window.release = null;
    window.widget = createPlanImplementWidget({ messages: document.querySelector('#messages'), getThreadId: () => 'thread-a',
      getPlanEntries: () => [{ role: 'assistant', content: source }], isReadOnly: () => false, isBusy: () => false,
      ensureDefaultMode: () => new Promise(resolve => { release = resolve; }), submitPrompt: async () => { sent++; return true; } });
    widget.mount(document.querySelector('#messages-region'));
  });
  await page.locator('.plan-implementation-shortcut button').click();
  await page.waitForFunction(() => typeof release === 'function');
  await page.evaluate(() => { source = source.replace('x = 1', 'x = 2'); release(true); });
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => sent), 0);
});

test('compacta antes de implementar y conserva el plan íntegro y el borrador', { timeout: 30000 }, async (t) => {
  // Criterio: solo el turno de compactación finalizado habilita el envío del plan capturado.
  // A[compactar] --> B[item + turno completado] --> C[modo normal] --> D[enviar]
  const browser = await launch(t);
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await page.setContent(markup);
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
  await page.evaluate(() => {
    window.calls = [];
    window.widget = createPlanImplementWidget({ messages: document.querySelector('#messages'), getThreadId: () => 'thread-a',
      getPlanEntries: () => [{ role: 'assistant', content: '<proposed_plan>Usar `x`</proposed_plan>' }],
      isReadOnly: () => false, isBusy: () => false, isReady: () => true,
      rpc: async (method, params) => { calls.push([method, params]); return {}; },
      ensureDefaultMode: async () => { calls.push(['mode']); return true; },
      submitPrompt: async params => { calls.push(['submit', params]); return true; } });
    widget.mount(document.querySelector('#messages-region'));
  });
  await page.getByRole('button', { name: 'Compactar e implementar el plan propuesto' }).click();
  await page.waitForFunction(() => calls.length === 1);
  assert.equal(await page.evaluate(() => calls.length), 1);
  await page.evaluate(() => {
    widget.handleNotification('turn/started', { threadId: 'thread-a', turn: { id: 'turn-a' } });
    widget.handleNotification('item/completed', { threadId: 'thread-a', turnId: 'turn-a', item: { type: 'contextCompaction' } });
    widget.handleNotification('turn/completed', { threadId: 'thread-a', turn: { id: 'turn-a', status: 'completed' } });
  });
  await page.waitForFunction(() => calls.some(call => call[0] === 'submit'));
  assert.deepEqual(await page.evaluate(() => calls), [
    ['thread/compact/start', { threadId: 'thread-a' }], ['mode'],
    ['submit', { text: 'Implement the plan.\n\nUsar `x`', preserveComposerDraft: true }],
  ]);
  assert.equal(await page.locator('#draft').inputValue(), 'Borrador original');
});

test('el control manual sigue a adjuntar y solo compacta el hilo seleccionado', { timeout: 30000 }, async (t) => {
  // Criterio: el control manual no envía el borrador ni inicia implementación.
  // A[adjuntar] --> B[compactar] --> C[RPC de compactación]
  const browser = await launch(t);
  const page = await browser.newPage({ viewport: { width: 320, height: 700 } });
  await page.setContent(`${markup}<div class="composer-tools"><label class="file-picker">Adjuntar</label></div>`);
  await page.addStyleTag({ content: read('src/codex-web/workspaces.css') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
  await page.evaluate(() => {
    window.calls = [];
    window.widget = createPlanImplementWidget({ messages: document.querySelector('#messages'), getThreadId: () => 'thread-a',
      getPlanEntries: () => [], isReadOnly: () => false, isBusy: () => false, isReady: () => true,
      rpc: async (method, params) => { calls.push([method, params]); return {}; },
      submitPrompt: async () => { calls.push(['submit']); return true; } });
    widget.mount(document.querySelector('#messages-region'));
    widget.mountCompact(document.querySelector('.composer-tools'));
  });
  assert.equal(await page.locator('.file-picker + button').getAttribute('aria-label'), 'Compactar contexto');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Compactar contexto' }).click();
  assert.deepEqual(await page.evaluate(() => calls), [], 'cancelar la confirmación no compacta');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Compactar contexto' }).click();
  await page.waitForFunction(() => calls.length === 1);
  await page.evaluate(() => {
    widget.handleNotification('turn/started', { threadId: 'thread-a', turn: { id: 'turn-a' } });
    widget.handleNotification('item/completed', { threadId: 'thread-a', turnId: 'turn-a', item: { type: 'contextCompaction' } });
    widget.handleNotification('turn/completed', { threadId: 'thread-a', turn: { id: 'turn-a', status: 'completed' } });
  });
  assert.deepEqual(await page.evaluate(() => calls), [['thread/compact/start', { threadId: 'thread-a' }]]);
  assert.equal(await page.locator('#draft').inputValue(), 'Borrador original');
});

// A[last assistant plan] --> B[normal ACK] --> C[submit instruction]
// C --> D[draft remains unchanged]
test('shows only the complete assistant plan and preserves draft through normal-mode ACK and send', { timeout: 30000 }, async (t) => {
  const browser = await launch(t);
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.setContent(markup);
    await page.addStyleTag({ content: read('src/codex-web/workspaces.css') });
    await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
    await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
    await page.evaluate(() => {
      window.planCalls = [];
      window.widget = createPlanImplementWidget({
        messages: document.querySelector('#messages'), getThreadId: () => 'thread-a',
        isReadOnly: () => false, isBusy: () => false,
        ensureDefaultMode: async id => { planCalls.push(['mode', id]); return true; },
        submitPrompt: async options => { planCalls.push(['submit', options]); return true; },
      });
      widget.mount(document.querySelector('#messages-region'));
    });
    const button = page.getByRole('button', { name: 'Implementar el plan propuesto' });
    await button.waitFor({ state: 'visible' });
    const box = await button.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, `touch target at ${width}px`);
    await button.click();
    await page.waitForFunction(() => planCalls.some(([kind]) => kind === 'submit'));
    const calls = await page.evaluate(() => planCalls);
    assert.deepEqual(calls, [
      ['mode', 'thread-a'],
      ['submit', { text: 'Implement the plan.', preserveComposerDraft: true }],
    ]);
    assert.equal(await page.locator('#draft').inputValue(), 'Borrador original');
    await page.close();
  }
});

test('hides for questions or incomplete plans; a revision during mode switch prevents stale send', { timeout: 30000 }, async (t) => {
  const browser = await launch(t);
  const page = await browser.newPage();
  await page.setContent(markup);
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
  await page.evaluate(() => {
    window.releaseMode = null; window.submissions = 0; window.messages = document.querySelector('#messages');
    window.widget = createPlanImplementWidget({ messages, getThreadId: () => 'thread-a', isReadOnly: () => false, isBusy: () => false,
      ensureDefaultMode: () => new Promise(resolve => { releaseMode = resolve; }), submitPrompt: async () => { submissions++; return true; } });
    widget.mount(document.querySelector('#messages-region'));
  });
  const root = page.locator('.plan-implementation-shortcut');
  await root.waitFor({ state: 'visible' });
  await root.locator('button').click();
  await page.waitForFunction(() => typeof releaseMode === 'function');
  await page.evaluate(() => {
    messages.querySelector('.message.agent .body').innerHTML = '<p>¿Qué alcance prefieres?</p>';
    releaseMode(true);
  });
  await page.waitForFunction(() => document.querySelector('.plan-implementation-shortcut')?.hidden === true);
  assert.equal(await page.evaluate(() => submissions), 0, 'a clarification superseding the plan prevents sending');
  await page.close();
});

test('requires mode confirmation, hides in read-only threads, and recovers on the next complete revision', { timeout: 30000 }, async (t) => {
  const browser = await launch(t);
  const page = await browser.newPage();
  await page.setContent(markup);
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
  await page.evaluate(() => {
    window.readOnly = true; window.submissions = 0; window.notices = [];
    window.widget = createPlanImplementWidget({ messages: document.querySelector('#messages'), getThreadId: () => 'thread-a',
      isReadOnly: () => readOnly, isBusy: () => false, ensureDefaultMode: async () => false,
      submitPrompt: async () => { submissions++; return true; }, showNotice: message => notices.push(message) });
    widget.mount(document.querySelector('#messages-region'));
  });
  const shortcut = page.locator('.plan-implementation-shortcut');
  await page.waitForFunction(() => document.querySelector('.plan-implementation-shortcut')?.hidden === true);
  await page.evaluate(() => { readOnly = false; widget.refresh(); });
  await page.waitForFunction(() => document.querySelector('.plan-implementation-shortcut')?.hidden === false);
  await shortcut.locator('button').click();
  await page.waitForFunction(() => notices.length === 1);
  assert.equal(await page.evaluate(() => submissions), 0, 'no instruction is submitted unless normal mode is confirmed');
  await page.evaluate(() => {
    document.querySelector('.message.agent .body').innerHTML = '<proposed_plan>Versión completa nueva</proposed_plan>';
  });
  await page.waitForFunction(() => document.querySelector('.plan-implementation-shortcut')?.hidden === false);
  assert.equal(await shortcut.locator('button').isEnabled(), true);
  await page.close();
});

test('does not carry an old thread plan across a selection change while mode confirmation is pending', { timeout: 30000 }, async (t) => {
  const browser = await launch(t);
  const page = await browser.newPage();
  await page.setContent(markup);
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
  await page.evaluate(() => {
    window.threadId = 'thread-a'; window.releaseMode = null; window.submissions = 0;
    window.widget = createPlanImplementWidget({ messages: document.querySelector('#messages'), getThreadId: () => threadId,
      isReadOnly: () => false, isBusy: () => false,
      ensureDefaultMode: () => new Promise(resolve => { releaseMode = resolve; }),
      submitPrompt: async () => { submissions++; return true; } });
    widget.mount(document.querySelector('#messages-region'));
  });
  await page.locator('.plan-implementation-shortcut button').click();
  await page.waitForFunction(() => typeof releaseMode === 'function');
  await page.evaluate(() => {
    threadId = 'thread-b';
    const messages = document.querySelector('#messages');
    messages.removeAttribute('data-thread-id');
    document.dispatchEvent(new Event('conversation-selection-changed'));
    releaseMode(true);
  });
  await page.waitForFunction(() => document.querySelector('.plan-implementation-shortcut')?.hidden === true);
  assert.equal(await page.evaluate(() => submissions), 0, 'thread A plan must never be sent into thread B');
  await page.close();
});

test('does not implement a different complete plan that replaces the authorized plan during mode confirmation', { timeout: 30000 }, async (t) => {
  const browser = await launch(t);
  const page = await browser.newPage();
  await page.setContent(markup);
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/composer/implement-plan/widget.js') });
  await page.evaluate(() => {
    window.releaseMode = null; window.submissions = 0;
    window.widget = createPlanImplementWidget({ messages: document.querySelector('#messages'), getThreadId: () => 'thread-a',
      isReadOnly: () => false, isBusy: () => false,
      ensureDefaultMode: () => new Promise(resolve => { releaseMode = resolve; }),
      submitPrompt: async () => { submissions++; return true; } });
    widget.mount(document.querySelector('#messages-region'));
  });
  await page.locator('.plan-implementation-shortcut button').click();
  await page.waitForFunction(() => typeof releaseMode === 'function');
  await page.evaluate(() => {
    document.querySelector('.message.agent .body').innerHTML = '<proposed_plan><h2>Otra versión completa</h2><p>Trabajo distinto.</p></proposed_plan>';
    releaseMode(true);
  });
  await page.waitForFunction(() => document.querySelector('.plan-implementation-shortcut')?.hidden === false);
  assert.equal(await page.evaluate(() => submissions), 0, 'a different complete revision needs a fresh click');
  await page.close();
});

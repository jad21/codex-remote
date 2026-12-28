// Objetivo: cubrir el control de modo con RPC sintético en móvil y escritorio.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

//   C[capacidad anunciada] --> B[botón accesible]
//   B --> U[settings/update o selección nueva]
//   U -->|ACK| F[modo confirmado]
//   U -->|rechazo| E[error sin falso estado]
test('collaboration mode keeps confirmed per-thread state and applies new-thread choice only on turn start', { timeout: 60000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const executable = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath: executable, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><main><div class="model-status"><span>Model</span><span class="skill-picker" aria-hidden="true"></span><span class="context-indicator"></span></div><textarea id="draft">Preserve this draft</textarea></main>');
    await page.addStyleTag({ content: read('src/codex-web/workspaces.css') });
    await page.addScriptTag({ content: read('src/codex-web/collaboration-mode/model.cjs') });
    await page.addScriptTag({ content: read('src/codex-web/collaboration-mode/widget.js') });
    await page.evaluate(() => {
      window.calls = [];
      window.selected = 'a';
      window.model = 'model-a';
      window.effort = 'high';
      window.widget = createCollaborationModeWidget({
        rpc: async (method, params) => {
          calls.push({ method, params });
          if (method === 'collaborationMode/list') return { collaborationModes: [{ mode: 'default' }, { mode: 'plan' }] };
          if (method === 'thread/settings/update') return {};
          throw new Error(`unexpected RPC: ${method}`);
        },
        getThreadId: () => selected,
        getThread: () => null,
        getSettings: () => ({ model, effort }),
      });
      widget.mount(document.querySelector('.model-status'));
    });
    const button = page.getByRole('button', { name: 'Activar modo de planificación' });
    await button.waitFor({ state: 'visible' });
    assert.equal(await page.locator('.skill-picker').evaluate(node => node.nextElementSibling.classList.contains('collaboration-mode-control')), true, 'control stays directly next to Skills in the same row');
    assert.equal(await button.isDisabled(), false);
    const box = await button.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, `touch target at ${width}px: ${JSON.stringify(box)}`);
    await button.click();
    await page.waitForFunction(() => window.calls.some(call => call.method === 'thread/settings/update'));
    const request = await page.evaluate(() => calls.find(call => call.method === 'thread/settings/update').params);
    assert.deepEqual(request, { threadId: 'a', collaborationMode: { mode: 'plan', settings: { model: 'model-a', reasoning_effort: 'high', developer_instructions: null } } });
    assert.equal(await page.getByRole('button', { name: 'Modo de planificación activado' }).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#draft').inputValue(), 'Preserve this draft');
    await page.evaluate(() => { model = 'model-a-new'; effort = 'low'; widget.connectionChanged(); });
    await page.waitForFunction(() => calls.filter(call => call.method === 'collaborationMode/list').length >= 2);
    assert.equal(await page.getByRole('button', { name: 'Modo de planificación activado' }).getAttribute('aria-pressed'), 'true', 'reconnection keeps daemon-confirmed mode');
    await page.getByRole('button', { name: 'Modo de planificación activado' }).click();
    await page.waitForFunction(() => calls.filter(call => call.method === 'thread/settings/update').length === 2);
    const nextRequest = await page.evaluate(() => calls.filter(call => call.method === 'thread/settings/update')[1].params);
    assert.equal(nextRequest.collaborationMode.mode, 'default');
    assert.equal(nextRequest.collaborationMode.settings.model, 'model-a-new');
    assert.equal(nextRequest.collaborationMode.settings.reasoning_effort, 'low');

    await page.evaluate(() => { selected = null; widget.select(null); });
    const newModeButton = page.locator('.collaboration-mode-toggle');
    await newModeButton.click();
    assert.equal(await newModeButton.getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('.collaboration-mode-status').textContent(), /pendiente de confirmar/);
    await newModeButton.click();
    assert.equal(await newModeButton.getAttribute('aria-pressed'), 'false', 'new-thread mode toggle can select default before any turn starts');
    await newModeButton.click();
    assert.equal(await newModeButton.getAttribute('aria-pressed'), 'true');
    const pending = await page.evaluate(() => widget.modeForTurn(null));
    assert.equal(pending, 'plan');
    const params = await page.evaluate(() => widget.turnParams(null, { model: 'new-model', effort: 'medium' }));
    assert.deepEqual(params, { collaborationMode: { mode: 'plan', settings: { model: 'new-model', reasoning_effort: 'medium', developer_instructions: null } } });
    assert.equal(await newModeButton.getAttribute('aria-pressed'), 'true', 'plan selection is visibly selected while still unconfirmed');
    await page.evaluate(() => widget.confirmNew('new-thread', 'plan'));
    assert.equal(await page.getByRole('button', { name: 'Modo de planificación activado' }).getAttribute('aria-pressed'), 'true');
    await page.close();
  }
});

test('missing capability and rejected settings update are not presented as confirmed', { timeout: 30000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<main><div id="row"></div></main>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/model.cjs'), 'utf8') });
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/widget.js'), 'utf8') });
  await page.evaluate(() => {
    window.rpcCalls = [];
    window.widget = createCollaborationModeWidget({ rpc: async method => {
      rpcCalls.push(method);
      if (method === 'collaborationMode/list') return { collaborationModes: [{ mode: 'plan' }] };
      throw new Error('fixture rejected update');
    }, getThreadId: () => 'thread', getSettings: () => ({ model: 'm1' }) });
    widget.mount(document.querySelector('#row'));
  });
  const unavailable = page.getByRole('button', { name: 'Activar modo de planificación' });
  await unavailable.waitFor({ state: 'visible' });
  assert.equal(await unavailable.isDisabled(), true);
  assert.match(await page.locator('.collaboration-mode-status').textContent(), /no disponible/);
  await page.close();
});

test('a rejected daemon update restores the last confirmed value', { timeout: 30000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<main><div id="row"></div></main>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/model.cjs'), 'utf8') });
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/widget.js'), 'utf8') });
  await page.evaluate(() => {
    window.widget = createCollaborationModeWidget({ rpc: async method => {
      if (method === 'collaborationMode/list') return { collaborationModes: ['default', 'plan'] };
      throw new Error('fixture rejection');
    }, getThreadId: () => 'thread', getThread: () => ({ collaborationMode: { mode: 'default' } }), getSettings: () => ({ model: 'm1', effort: 'medium' }) });
    widget.mount(document.querySelector('#row'));
  });
  const button = page.locator('.collaboration-mode-toggle');
  await button.waitFor({ state: 'visible' });
  await button.click();
  await page.waitForFunction(() => document.querySelector('.collaboration-mode-status').textContent.includes('fixture rejection'));
  assert.equal(await button.getAttribute('aria-pressed'), 'false');
  await page.close();
});

test('double clicks are blocked and external settings win over a delayed ACK after navigation', { timeout: 30000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await page.setContent('<main><div id="row"></div></main>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/model.cjs'), 'utf8') });
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/widget.js'), 'utf8') });
  await page.evaluate(() => {
    window.selected = 'a'; window.requests = []; window.resolveUpdate = null; window.notices = [];
    window.preference = {};
    Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify(preference), setItem: (_key, value) => { preference = JSON.parse(value); } } });
    window.widget = createCollaborationModeWidget({ rpc: (method, params) => {
      if (method === 'collaborationMode/list') return Promise.resolve({ collaborationModes: ['default', 'plan'] });
      requests.push({ method, params });
      return new Promise(resolve => { resolveUpdate = resolve; });
    }, getThreadId: () => selected, getThread: () => ({ collaborationMode: { mode: 'default' } }), getSettings: () => ({ model: 'm1', effort: 'high' }), isTurnActive: () => true, showNotice: value => notices.push(value) });
    widget.mount(document.querySelector('#row'));
  });
  const button = page.locator('.collaboration-mode-toggle');
  await button.waitFor({ state: 'visible' });
  await button.click();
  await page.waitForFunction(() => requests.length === 1);
  assert.equal(await button.isDisabled(), true, 'active update disables repeated activation');
  await page.evaluate(() => {
    selected = 'b';
    widget.select('b', { collaborationMode: { mode: 'default' } });
    resolveUpdate({});
  });
  await page.waitForFunction(() => widget.modeForTurn('a') === 'plan');
  assert.equal(await page.evaluate(() => widget.modeForTurn('b')), 'default');

  await page.evaluate(() => {
    selected = 'a';
    widget.select('a', { collaborationMode: { mode: 'default' } });
  });
  await button.click();
  await page.waitForFunction(() => requests.length === 2);
  await page.evaluate(() => {
    widget.handleNotification('thread/settings/updated', { threadId: 'a', threadSettings: { collaborationMode: { mode: 'default' } } });
    resolveUpdate({});
  });
  await page.waitForFunction(() => widget.modeForTurn('a') === 'default');
  const staleConfirmation = await page.evaluate(() => ({ preference: preference['thread:a'], notices: [...notices] }));
  assert.equal(staleConfirmation.preference, 'default', 'late ACK does not overwrite the newer stored server state');
  assert.equal(staleConfirmation.notices.length, 1, 'late ACK does not announce a second false confirmation');
  assert.match(staleConfirmation.notices[0], /Modo confirmado/);
  await page.evaluate(() => { selected = 'b'; widget.select('b', { collaborationMode: { mode: 'default' } }); });
  assert.equal(await page.evaluate(() => widget.modeForTurn('b')), 'default', 'a late A response cannot change selected B');
  assert.equal(await page.evaluate(() => requests.length), 2, 'one request per click; external state is not overwritten by the late ACK');
  await page.close();
});

test('stored preference remains pending and explicit server mode overrides it', { timeout: 30000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<main><div id="row"></div></main>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/model.cjs'), 'utf8') });
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/widget.js'), 'utf8') });
  await page.evaluate(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: () => '{"thread:thread":"plan"}', setItem() {} } });
    window.widget = createCollaborationModeWidget({ rpc: async method => method === 'collaborationMode/list'
      ? { collaborationModes: ['default', 'plan'] } : {}, getThreadId: () => 'thread', getThread: () => null,
    getSettings: () => ({ model: 'm1', effort: 'high' }) });
    widget.mount(document.querySelector('#row'));
  });
  const button = page.locator('.collaboration-mode-toggle');
  await button.waitFor({ state: 'visible' });
  assert.equal(await button.getAttribute('aria-pressed'), 'false', 'local recovery is not presented as confirmed');
  assert.match(await page.locator('.collaboration-mode-status').textContent(), /pendiente de confirmar/);
  await button.click();
  await page.waitForFunction(() => widget.modeForTurn('thread') === 'plan');

  await page.evaluate(() => {
    document.querySelector('#row').replaceChildren();
    window.widget = createCollaborationModeWidget({ rpc: async method => method === 'collaborationMode/list'
      ? { collaborationModes: ['default', 'plan'] } : {}, getThreadId: () => 'thread',
    getThread: () => ({ collaborationMode: { mode: 'default' } }), getSettings: () => ({ model: 'm1' }) });
    widget.mount(document.querySelector('#row'));
  });
  await page.waitForFunction(() => document.querySelector('.collaboration-mode-toggle')?.getAttribute('aria-pressed') === 'false');
  assert.match(await page.locator('.collaboration-mode-status').textContent(), /normal/);
  await page.close();
});

test('una reanudación paginada confirma el modo sin sobrescribir cambios o navegación posteriores', async t => {
  // Criterio: una respuesta tardía no reemplaza el modo nuevo ni modifica la sesión seleccionada.
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div id="row"></div>');
  await page.addScriptTag({ content: fs.readFileSync(path.resolve(__dirname, '../../src/codex-web/collaboration-mode/model.cjs'), 'utf8') });
  await page.addScriptTag({ content: fs.readFileSync(path.resolve(__dirname, '../../src/codex-web/collaboration-mode/widget.js'), 'utf8') });
  await page.evaluate(() => {
    window.selected = 'a';
    window.widget = createCollaborationModeWidget({ rpc: async () => ({ collaborationModes: ['default', 'plan'] }), getThreadId: () => selected, getSettings: () => ({ model: 'm1' }) });
    widget.mount(document.querySelector('#row'));
  });
  await page.evaluate(() => { const token = widget.captureResume('a'); widget.applyResume('a', { mode: 'plan' }, token); });
  assert.equal(await page.locator('.collaboration-mode-toggle').getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => {
    const token = widget.captureResume('a');
    widget.handleNotification('thread/settings/updated', { threadId: 'a', threadSettings: { collaborationMode: { mode: 'default' } } });
    widget.applyResume('a', { mode: 'plan' }, token);
  });
  assert.equal(await page.locator('.collaboration-mode-toggle').getAttribute('aria-pressed'), 'false');
  await page.evaluate(() => { const token = widget.captureResume('a'); selected = 'b'; widget.select('b', { collaborationMode: { mode: 'default' } }); widget.applyResume('a', { mode: 'plan' }, token); });
  assert.equal(await page.evaluate(() => widget.modeForTurn('a')), 'default');
});

test('mode capability is not queried before initialization and stale lookup cannot re-enable after disconnect', { timeout: 30000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<main><div id="row"></div></main>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/model.cjs'), 'utf8') });
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'src/codex-web/collaboration-mode/widget.js'), 'utf8') });
  await page.evaluate(() => {
    window.ready = false; window.calls = []; window.pendingCapabilities = [];
    window.widget = createCollaborationModeWidget({ rpc: method => {
      calls.push(method);
      return new Promise(resolve => pendingCapabilities.push(resolve));
    }, getThreadId: () => null, getSettings: () => ({ model: 'm1' }), isReady: () => ready });
    widget.mount(document.querySelector('#row'));
    widget.connectionChanged();
  });
  const button = page.locator('.collaboration-mode-toggle');
  await button.waitFor({ state: 'visible' });
  assert.deepEqual(await page.evaluate(() => calls), [], 'mount and early connected notification do not call RPC before initialize');
  assert.equal(await button.isDisabled(), true);
  await page.evaluate(() => { ready = true; widget.connectionChanged(true); });
  await page.waitForFunction(() => calls.length === 1);
  await page.evaluate(() => { ready = false; widget.connectionChanged(false); });
  assert.equal(await button.isDisabled(), true, 'disconnect invalidates capability immediately');
  await page.evaluate(() => pendingCapabilities[0]({ collaborationModes: ['default', 'plan'] }));
  await page.waitForTimeout(30);
  assert.equal(await button.isDisabled(), true, 'late pre-disconnect capability response cannot re-enable control');
  await page.evaluate(() => { ready = true; widget.connectionChanged(true); });
  await page.waitForFunction(() => calls.length === 2);
  await page.evaluate(() => pendingCapabilities[1]({ collaborationModes: ['default', 'plan'] }));
  await page.waitForFunction(() => !document.querySelector('.collaboration-mode-toggle').disabled);
  assert.equal(await button.isDisabled(), false, 'reconnect refreshes announced capabilities');
  await page.close();
});

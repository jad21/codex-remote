// Objetivo: validar la app Go real en Chrome móvil/escritorio con daemon WebSocket sintético.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
global.protobuf = require('../../../src/codex-web/protocol/third-party/protobuf.min.js');
require('../../../src/codex-web/protocol/generated/codex-web-proto.js');
require('../../../src/codex-web/protocol/client.cjs');
const protocolClient = global.CodexWebProtocolClient;

const root = path.resolve(__dirname, '../../..');
function port() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { const assigned = server.address().port; server.close(() => resolve(assigned)); });
  });
}

function browserExecutable() {
  const configured = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (configured) {
    if (!fs.existsSync(configured)) throw new Error('PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH does not exist');
    return configured;
  }
  const names = os.platform() === 'win32' ? ['chrome.exe', 'chromium.exe'] : ['google-chrome', 'chromium', 'chromium-browser', 'chrome'];
  for (const directory of (process.env.PATH || '').split(path.delimiter)) {
    for (const name of names) {
      const candidate = path.join(directory, name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

test('la aplicación completa mantiene protocolo, borrador y reconexión en móvil y desktop', { timeout: 120000 }, async (t) => {
  const listenPort = await port();
  // Permite reutilizar el fixture compilado cuando el compilador frío tarda demasiado.
  const fixtureBinary = process.env.REMOTO_GO_BROWSER;
  const server = spawn(fixtureBinary || 'go', fixtureBinary ? [] : ['run', '-mod=mod', './test/codex-web/go-browser'], {
    cwd: root, env: { ...process.env, BROWSER_FIXTURE_PORT: String(listenPort), GOCACHE: process.env.GOCACHE || '/tmp/remoto-go-cache' },
    stdio: ['ignore', 'pipe', 'pipe'], detached: true,
  });
  let serverOutput = '';
  server.stdout.on('data', (chunk) => { serverOutput += chunk.toString(); });
  server.stderr.on('data', (chunk) => { serverOutput += chunk.toString(); });
  t.after(() => { try { process.kill(-server.pid, 'SIGTERM'); } catch {} });
  const base = `http://127.0.0.1:${listenPort}`;
  const deadline = Date.now() + 60000;
  let ready = false;
  while (Date.now() < deadline && server.exitCode === null) {
    try { if ((await fetch(`${base}/healthz`)).ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  assert.ok(ready, `synthetic Go app must be ready${serverOutput ? `: ${serverOutput}` : ''}`);

  const browser = await chromium.launch({ executablePath: browserExecutable(), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    const qrContext = await browser.newContext({ viewport: { width, height: 900 } });
    const qrPage = await qrContext.newPage();
    const qrPageErrors = [];
    const qrConsoleErrors = [];
    const qrFailedResponses = [];
    qrPage.on('pageerror', (error) => qrPageErrors.push(error.message));
    qrPage.on('console', (message) => { if (message.type() === 'error') qrConsoleErrors.push(message.text()); });
    qrPage.on('response', (response) => { if (response.status() >= 400) qrFailedResponses.push(`${response.status()} ${response.url()}`); });
    await qrPage.goto(`${base}/#code=000042`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await qrPage.waitForSelector('#prompt', { state: 'attached', timeout: 15000 });
    assert.equal(new URL(qrPage.url()).hash, '', `QR code fragment is removed at ${width}px`);
    assert.equal(await qrPage.locator('#access-form').count(), 0, `QR session authorizes automatically at ${width}px`);
    const remembered = (await qrContext.cookies()).find((cookie) => cookie.name === 'codex_web_session');
    assert.ok(remembered?.httpOnly && remembered.expires > Date.now() / 1000, `HTTP-only session cookie is issued at ${width}px`);
    // El primer HTML debe mostrar el loader incluso con la hoja principal retenida.
    let releaseStyles;
    let styleRequested;
    const stylePending = new Promise(resolve => { styleRequested = resolve; });
    const allowStyles = new Promise(resolve => { releaseStyles = resolve; });
    await qrPage.route('**/static/style.css', async route => { styleRequested(); await allowStyles; await route.continue(); });
    await qrPage.reload({ waitUntil: 'commit' });
    await stylePending;
    await qrPage.locator('#startup-loader').waitFor({ state: 'visible' });
    assert.equal(await qrPage.locator('#shell').getAttribute('inert'), '', 'first HTML disables the shell before external styles load');
    assert.equal(await qrPage.locator('#shell').isVisible(), false, 'unformatted application is hidden on first paint');
    assert.equal(await qrPage.locator('#startup-loader svg').evaluate(node => Math.round(node.getBoundingClientRect().width)), 48);
    releaseStyles();
    await qrPage.locator('#startup-loader').waitFor({ state: 'hidden', timeout: 20000 });
    await qrPage.unroute('**/static/style.css');
    assert.equal(await qrPage.locator('#shell').getAttribute('inert'), null);
    // Un fallo inicial no muestra controles inutilizables y permite reintentar.
    await qrPage.route('**/api/config', route => route.fulfill({ status: 503, body: 'unavailable' }));
    await qrPage.reload({ waitUntil: 'domcontentloaded' });
    await qrPage.locator('#startup-error').waitFor({ state: 'visible' });
    assert.equal(await qrPage.locator('#shell').getAttribute('inert'), '');
    await qrPage.unroute('**/api/config');
    await qrPage.getByRole('button', { name: 'Reintentar' }).click();
    await qrPage.locator('#startup-loader').waitFor({ state: 'hidden', timeout: 20000 });
    assert.equal(await qrPage.locator('#shell').getAttribute('inert'), null);
    // Un enlace directo espera el historial, no solo la creación de una caché vacía.
    let releaseHistory;
    let historyRequested;
    const historyPending = new Promise(resolve => { historyRequested = resolve; });
    const allowHistory = new Promise(resolve => { releaseHistory = resolve; });
    await qrPage.route('**/api/history', async route => { historyRequested(); await allowHistory; await route.continue(); });
    await qrPage.goto(`${base}/thread/thread-fixture`, { waitUntil: 'domcontentloaded' });
    await historyPending;
    await qrPage.waitForTimeout(300);
    assert.equal(await qrPage.locator('#startup-loader').isVisible(), true);
    assert.equal(await qrPage.locator('#shell').getAttribute('inert'), '');
    releaseHistory();
    await qrPage.locator('#startup-loader').waitFor({ state: 'hidden', timeout: 20000 });
    await qrPage.unroute('**/api/history');
    assert.equal(await qrPage.locator('#shell').getAttribute('inert'), null);
    await qrPage.waitForSelector('#prompt', { state: 'attached', timeout: 15000 });
    assert.equal(await qrPage.locator('#access-form').count(), 0, `remembered QR session survives navigation at ${width}px`);
    // El cierre de sesión está en el menú lateral; en móvil debe abrirse antes de usarlo.
    if (width <= 760) {
      const menu = qrPage.locator('#menu');
      if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
      try {
        await qrPage.waitForFunction(() => document.querySelector('#menu')?.getAttribute('aria-expanded') === 'true', null, { timeout: 5000 });
      } catch (error) {
        const menuState = await qrPage.evaluate(() => ({
          expanded: document.querySelector('#menu')?.getAttribute('aria-expanded'),
          hidden: document.querySelector('#menu')?.hidden,
          sidebarClass: document.querySelector('#sidebar')?.className,
          appReady: (() => { try { return eval('state.ready'); } catch { return 'unavailable'; } })(),
          resources: performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => /app\.js|widget\.js/.test(name)),
        }));
        throw new Error(`${error.message}; mobile menu state=${JSON.stringify(menuState)}; pageErrors=${qrPageErrors.join(' | ')}; consoleErrors=${qrConsoleErrors.join(' | ')}; responses=${qrFailedResponses.join(' | ')}`);
      }
      await qrPage.locator('#codex-web-auth-logout').scrollIntoViewIfNeeded();
    }
    await qrPage.getByRole('button', { name: /cerrar sesión/i }).click();
    await qrPage.waitForSelector('#access-form', { timeout: 10000 });
    assert.equal((await qrContext.cookies()).some((cookie) => cookie.name === 'codex_web_session'), false, `logout revokes the remembered cookie at ${width}px`);
    await qrContext.close();

    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    let appSocketCount = 0;
    const pageErrors = [];
    const consoleErrors = [];
    const failedResponses = [];
    page.on('websocket', () => { appSocketCount += 1; });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('response', (response) => { if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`); });
    await page.addInitScript(() => {
      const originalSetInterval = window.setInterval.bind(window);
      window.__codexCapturedIntervals = [];
      window.setInterval = (callback, delay, ...args) => {
        if (delay === 60000) window.__codexCapturedIntervals.push(callback);
        return originalSetInterval(callback, delay, ...args);
      };
    });
    const socketDiagnostics = [];
    let resolveSocketReady;
    const socketReady = new Promise((resolve) => { resolveSocketReady = resolve; });
    page.on('websocket', (socket) => {
      socketDiagnostics.push(`open ${socket.url()}`);
      const summarize = (direction, frame) => {
        const bytes = Buffer.isBuffer(frame.payload) || ArrayBuffer.isView(frame.payload)
          ? new Uint8Array(frame.payload.buffer, frame.payload.byteOffset, frame.payload.byteLength)
          : frame.payload instanceof ArrayBuffer ? new Uint8Array(frame.payload)
            : typeof frame.payload === 'string' ? new Uint8Array(Buffer.from(frame.payload, 'binary')) : null;
        try {
          const message = bytes ? protocolClient.decodeRPC(bytes) : JSON.parse(String(frame.payload));
          socketDiagnostics.push(`${direction} ${message.method || (message.result !== undefined ? 'result' : message.error ? 'error' : 'event')} id=${message.id ?? 'none'}`);
          if (direction === 'received' && message.id === 1 && message.result !== undefined) resolveSocketReady();
        } catch {
          socketDiagnostics.push(`${direction} undecoded bytes=${bytes?.byteLength ?? String(frame.payload ?? '').length}`);
        }
      };
      socket.on('framesent', (frame) => summarize('sent', frame));
      socket.on('framereceived', (frame) => summarize('received', frame));
      socket.on('socketerror', (error) => socketDiagnostics.push(`error ${error}`));
      socket.on('close', () => socketDiagnostics.push('closed'));
    });
    await page.goto(`${base}/#code=000042`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (width <= 760) {
      await page.waitForFunction(() => document.querySelector('.shell')?.classList.contains('sessions-page'));
      assert.equal(await page.locator('.chat').isVisible(), false, 'mobile starts with sessions as a page');
    } else {
      await page.locator('.chat').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.chat').isVisible(), true, 'desktop keeps the new conversation beside sessions');
    }
    const threadLink = page.locator('#threads a').filter({ hasText: 'Browser fixture' });
    await threadLink.waitFor({ state: 'visible', timeout: 15000 });
    // Criterio: ambas acciones quedan a la derecha, en una fila y con controles accesibles.
    const shortcuts = await page.locator('.session-shortcuts').evaluate(group => {
      const bar = group.getBoundingClientRect();
      const buttons = [...group.querySelectorAll('button')].map(button => {
        const box = button.getBoundingClientRect();
        return { id: button.id, label: button.getAttribute('aria-label'), hasIcon: Boolean(button.querySelector('svg')),
          x: box.x, y: box.y, right: box.right, width: box.width, height: box.height };
      });
      return { right: bar.right, buttons };
    });
    assert.deepEqual(shortcuts.buttons.map(item => [item.id, item.label, item.hasIcon]), [['new-thread', 'Nueva sesión', true], ['search-chats', 'Buscar chats', true]]);
    assert.ok(shortcuts.buttons.every(item => item.width >= 44 && item.height >= 44));
    assert.ok(Math.abs(shortcuts.buttons[0].y - shortcuts.buttons[1].y) < 1 && Math.abs(shortcuts.right - shortcuts.buttons[1].right) < 2);
    // Objetivo: imágenes devueltas por el daemon no muestran su carga Base64 como texto.
    const inlineImage = await page.evaluate(() => {
      const data = 'data:image/png;base64,aGVsbG8=';
      const content = [{ type: 'text', text: 'Revisa' }, { type: 'image', url: data }];
      const presentation = userMessagePresentation(content);
      return { text: presentation.text, attachmentCount: presentation.attachments.length,
        previewMatches: attachmentPreviewUrl(presentation.attachments[0]) === data,
        summary: inputText(content) };
    });
    assert.deepEqual(inlineImage, { text: 'Revisa', attachmentCount: 1, previewMatches: true, summary: 'Revisa\n[Imagen adjunta]' });
    const timedMeta = await page.evaluate(() => {
      const meta = document.querySelector('#threads .thread-meta');
      if (!meta) return { found: false, callbacks: window.__codexCapturedIntervals.length };
      const originalTimestamp = meta.dataset.activityTimestamp;
      const originalLabel = meta.textContent;
      meta.dataset.activityTimestamp = String((Date.now() - 15000) / 1000);
      window.__codexCapturedIntervals.at(-1)?.();
      const refreshedLabel = meta.textContent;
      meta.dataset.activityTimestamp = originalTimestamp;
      window.__codexCapturedIntervals.at(-1)?.();
      return { found: true, callbacks: window.__codexCapturedIntervals.length, originalLabel, refreshedLabel };
    });
    assert.equal(timedMeta.found, true, `session metadata is marked for time refresh at ${width}px`);
    assert.ok(timedMeta.callbacks > 0, `time refresh interval is connected at ${width}px`);
    assert.notEqual(timedMeta.refreshedLabel, timedMeta.originalLabel, `periodic callback refreshes real session metadata at ${width}px`);
    // Objetivo: reproducir en la app Go real que activar/cambiar/limpiar un filtro actualice `hidden`.
    // Criterio: al filtrar desaparece la otra sesión y al limpiar reaparece sin alterar el estado de carpeta.
    const firstTagRow = page.locator('.thread-row[data-thread-id="thread-fixture"]');
    const secondTagRow = page.locator('.thread-row[data-thread-id="thread-other-fixture"]');
    await firstTagRow.locator('.thread-row-actions-trigger').click();
    await firstTagRow.getByRole('button', { name: 'Tags de la conversación Browser fixture' }).click();
    const tagDialog = page.getByRole('dialog', { name: 'Tags de la conversación' });
    await tagDialog.getByRole('textbox', { name: 'Nombre del tag' }).fill('Trabajo');
    await tagDialog.getByRole('button', { name: 'Crear y asignar' }).click();
    await page.waitForFunction(() => document.querySelector('[data-thread-id="thread-fixture"] .conversation-tag')?.textContent === 'Trabajo');
    await tagDialog.getByRole('button', { name: 'Cerrar' }).click();
    await page.evaluate(() => { setSidebarOpen(false, false); setSearchOpen(true, false); });
    const tagFilter = page.locator('.tag-filter');
    await tagFilter.locator('summary').click();
    const tagCheckbox = tagFilter.locator('label').filter({ hasText: 'Trabajo' }).getByRole('checkbox');
    await tagCheckbox.check();
    await page.waitForFunction(() => document.querySelector('[data-thread-id="thread-other-fixture"]')?.hidden === true);
    await tagFilter.getByRole('button', { name: 'Limpiar filtro' }).click();
    await page.waitForFunction(() => document.querySelector('[data-thread-id="thread-other-fixture"]')?.hidden === false);
    await tagFilter.locator('summary').click();
    await page.evaluate(() => { setSearchOpen(false, false); setSidebarOpen(true, false); });
    assert.equal(await secondTagRow.isVisible(), true, `clearing a tag filter restores other conversations at ${width}px`);
    const appStateBeforeOpen = await page.evaluate(() => eval('({ready: state.ready, threadId: state.threadId, chunk: state.historyChunkBytes, connected: state.connectionStatus, notice: document.querySelector("#notice")?.textContent})'));
    await threadLink.click();
    await page.waitForURL('**/thread/thread-fixture', { timeout: 10000 });
    await page.locator('#prompt').waitFor({ state: 'visible' });
    const appStateAfterOpen = await page.evaluate(() => eval('({ready: state.ready, threadId: state.threadId, chunk: state.historyChunkBytes, connected: state.connectionStatus, notice: document.querySelector("#notice")?.textContent})'));
    try {
      await page.locator('#messages').getByText('fixture-history', { exact: false }).waitFor({ state: 'visible', timeout: 15000 });
    } catch (error) {
      throw new Error(`${error.message}; before=${JSON.stringify(appStateBeforeOpen)}; after=${JSON.stringify(appStateAfterOpen)}; messages=${await page.locator('#messages').innerText()}; pageErrors=${pageErrors.join(' | ')}; consoleErrors=${consoleErrors.join(' | ')}; failedResponses=${failedResponses.join(' | ')}; sockets=${socketDiagnostics.join(' | ')}`);
    }
    if (width <= 760) {
      // Objetivo: el borde derecho navega a un resultado listo sin perder el borrador del hilo anterior.
      await page.locator('#prompt').fill('borrador del gesto');
      await page.evaluate(() => {
        agentStatusToasts.completed('thread-other-fixture', 'synthetic-ready-turn', 'completed', 'Other workspace fixture', false);
        renderThreads(state.threads);
        const edge = document.querySelector('.next-session-swipe-edge');
        for (const [type, x, y] of [['pointerdown',innerWidth-5,200],['pointermove',innerWidth-95,205],['pointerup',innerWidth-95,205]]) {
          edge.dispatchEvent(new PointerEvent(type, { pointerId: 8, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true }));
        }
      });
      await page.waitForURL('**/thread/thread-other-fixture');
      await page.evaluate(() => openThread('thread-fixture'));
      await page.waitForURL('**/thread/thread-fixture');
      assert.equal(await page.locator('#prompt').inputValue(), 'borrador del gesto');
      await page.locator('#prompt').fill('');
    }
    const question = page.locator('#pending-questions-list .pending-question').filter({ hasText: 'Fixture question' }).first();
    try { await question.waitFor({ state: 'visible', timeout: 15000 }); }
    catch (error) {
      throw new Error(`${error.message}; pendingQuestions=${await page.locator('#pending-questions').innerText()}; threadStatus=${JSON.stringify(await page.evaluate(() => eval('({active: [...state.activeTurns], turns: state.threadCache.get(state.threadId)?.thread.turns})')))}; sockets=${socketDiagnostics.join(' | ')}`);
    }
    assert.equal(await page.locator('#pending-questions').isVisible(), true, `unanswered question is rendered at ${width}px`);
    const questionCards = page.locator('#pending-questions-list .pending-question');
    assert.equal(await questionCards.count(), 2, `both fixture questions remain visible at ${width}px`);
    const firstQuestion = questionCards.nth(0);
    const secondQuestion = questionCards.nth(1);
    await page.locator('#prompt').fill('Nota manual del usuario');
    await firstQuestion.getByRole('radio', { name: 'Yes' }).check();
    await firstQuestion.getByRole('button', { name: 'Preparar respuesta' }).click();
    await secondQuestion.getByRole('textbox', { name: 'Respuesta' }).fill('Tomorrow');
    await secondQuestion.getByRole('button', { name: 'Preparar respuesta' }).click();
    const accumulated = await page.locator('#prompt').inputValue();
    assert.match(accumulated, /^Nota manual del usuario\n---\nFixture question\nRespuesta seleccionada: Yes\n---\nSecond fixture question\nWhen should it happen\?\nRespuesta: Tomorrow$/,
      `different answers and manual text accumulate in the writer at ${width}px`);
    const secondBlock = 'Second fixture question\nWhen should it happen?\nRespuesta: Tomorrow';
    await page.locator('#prompt').fill(`Nota manual del usuario\n---\n${secondBlock}`);
    const firstPrepareAgain = firstQuestion.getByRole('button', { name: 'Preparar respuesta' });
    await firstPrepareAgain.waitFor({ state: 'visible' });
    assert.equal(await firstPrepareAgain.isEnabled(), true, `removing one prepared block re-enables its question at ${width}px`);
    await firstPrepareAgain.click();
    const recovered = await page.locator('#prompt').inputValue();
    assert.match(recovered, /Fixture question\nRespuesta seleccionada: Yes/);
    assert.ok(recovered.includes(secondBlock), `second prepared block remains intact after recovery at ${width}px`);
    assert.equal(socketDiagnostics.some((line) => /sent (?:turn\/start|turn\/steer)/.test(line)), false,
      `preparing answers does not send a turn at ${width}px`);
    await page.locator('#prompt').fill('draft-survives-reconnect-fixture');

    if (width <= 760) await page.locator('#menu').click();
    await page.locator('#search-chats').click();
    await page.locator('#search-query').fill('fixture-search');
    await page.locator('#search-submit').click();
    const searchResult = page.locator('#search-results .search-result-button').filter({ hasText: 'fixture-search' }).first();
    try { await searchResult.waitFor({ state: 'visible', timeout: 15000 }); }
    catch (error) { throw new Error(`${error.message}; searchStatus=${await page.locator('#search-status').innerText()}; errors=${consoleErrors.join(' | ')}; responses=${failedResponses.join(' | ')}`); }
    await searchResult.click();
    await page.locator('#messages').getByText('fixture-history', { exact: false }).waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await page.locator('#prompt').inputValue(), 'draft-survives-reconnect-fixture', `composer draft survives search navigation at ${width}px`);

    const rpc = await page.evaluate(async () => new Promise((resolve, reject) => {
      const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`, 'codexweb.protobuf.v1');
      socket.binaryType = 'arraybuffer';
      const timer = setTimeout(() => reject(new Error('synthetic WS timed out')), 10000);
      socket.addEventListener('open', () => socket.send(CodexWebProtocolClient.encodeRPC({ id: 74, method: 'thread/list', params: {} })));
      socket.addEventListener('message', (event) => {
        try {
          const data = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : event.data;
          const message = CodexWebProtocolClient.decodeRPC(data);
          if (message.id !== 74) return;
          clearTimeout(timer); socket.close(); resolve(message);
        } catch (error) { clearTimeout(timer); reject(error); }
      });
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('synthetic WS failed')); });
    }));
    assert.equal(rpc.id, 74, `binary WS round trip at ${width}px`);

    await context.setOffline(true);
    await page.waitForTimeout(300);
    await context.setOffline(false);
    await page.waitForFunction(() => document.readyState === 'complete');
    await page.waitForTimeout(1500);
    assert.ok(appSocketCount >= 2, `app WebSocket reconnects at ${width}px (observed ${appSocketCount})`);
    assert.equal(await page.locator('#prompt').inputValue(), 'draft-survives-reconnect-fixture', `composer draft survives reconnect at ${width}px`);
    assert.deepEqual(pageErrors, [], `no uncaught browser errors at ${width}px: ${consoleErrors.join(' | ')}`);
    const openFixtureThread = async (id, label) => {
      if (width <= 760) await page.locator('#menu').click();
      await page.locator('#threads a').filter({ hasText: label }).click();
      await page.waitForURL(`**/thread/${id}`, { timeout: 10000 });
      await page.locator('#prompt').waitFor({ state: 'visible' });
    };
    await openFixtureThread('thread-fixture', 'Browser fixture');
    await page.locator('#prompt').fill('borrador del hilo B');
    await openFixtureThread('thread-other-fixture', 'Other workspace fixture');
    await page.evaluate(() => {
      const original = window.rpc;
      window.__raceMode = '';
      window.rpc = (method, params) => {
        if (method === 'turn/start' && window.__raceMode) {
          window.__raceParams = params;
          const mode = window.__raceMode;
          window.__raceMode = '';
          return new Promise((resolve, reject) => {
            window.__racePending = true;
            window.__raceResolve = (value) => { window.__raceResolved = true; resolve(value); };
            window.__raceReject = reject;
            window.__raceOutcome = mode;
          });
        }
        return original(method, params);
      };
    });
    await page.locator('#prompt').fill('mensaje enviado y pendiente');
    await page.evaluate(() => {
      window.__raceDone = false;
      window.__raceMode = 'success';
      window.__racePromise = submitPrompt({ preventDefault() {} }).finally(() => { window.__raceDone = true; });
    });
    await page.waitForFunction(() => window.__racePending === true);
    await openFixtureThread('thread-fixture', 'Browser fixture');
    assert.equal(await page.locator('#prompt').inputValue(), 'borrador del hilo B');
    await openFixtureThread('thread-other-fixture', 'Other workspace fixture');
    assert.equal(await page.locator('#prompt').inputValue(), 'mensaje enviado y pendiente', 'A→B→A restores the pending send before ACK');
    await page.evaluate(() => window.__raceResolve({ turn: { id: 'synthetic-ack-turn', status: 'completed' } }));
    await page.waitForFunction(() => window.__raceDone === true);
    assert.equal(await page.locator('#prompt').inputValue(), '', 'successful ACK clears only the restored sent text');
    await openFixtureThread('thread-fixture', 'Browser fixture');
    assert.equal(await page.locator('#prompt').inputValue(), 'borrador del hilo B', 'ACK does not clear another thread draft');
    await openFixtureThread('thread-other-fixture', 'Other workspace fixture');
    await page.locator('#prompt').fill('mensaje que debe recuperarse al fallar');
    await page.evaluate(() => {
      window.__raceDone = false;
      window.__raceMode = 'failure';
      window.__racePromise = submitPrompt({ preventDefault() {} }).finally(() => { window.__raceDone = true; });
    });
    await page.waitForFunction(() => window.__racePending === true && window.__raceOutcome === 'failure');
    await openFixtureThread('thread-fixture', 'Browser fixture');
    await openFixtureThread('thread-other-fixture', 'Other workspace fixture');
    await page.evaluate(() => window.__raceReject(new Error('fixture rejection')));
    await page.waitForFunction(() => window.__raceDone === true);
    assert.equal(await page.locator('#prompt').inputValue(), 'mensaje que debe recuperarse al fallar', 'rejected send restores its exact draft');
    // Un toque durante composición espera el input final antes de iniciar el turno real simulado.
    await page.evaluate(() => {
      const p = document.querySelector('#prompt');
      window.__racePending = false; window.__raceDone = false; window.__raceMode = 'success';
      p.value = 'primera línea\núlti'; p.dispatchEvent(new InputEvent('input', { bubbles: true }));
      p.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      document.querySelector('#send').click();
      p.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      p.value = 'primera línea\núltima línea'; p.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    await page.waitForFunction(() => window.__racePending === true);
    assert.ok(JSON.stringify(await page.evaluate(() => window.__raceParams.input)).includes('primera línea\\núltima línea'), 'the complete composed message reaches turn/start');
    await page.evaluate(() => window.__raceResolve({ turn: { id: 'synthetic-ime-turn', status: 'completed' } }));
    await page.waitForFunction(() => !eval('state.submittingThreads.has("thread-other-fixture")'));
    assert.equal(await page.locator('#prompt').inputValue(), '');
    if (width <= 760) await page.locator('#menu').click();
    await page.getByRole('button', { name: 'Estado', exact: true }).click();
    await page.locator('.status-group-heading').first().waitFor({ state: 'visible' });
    assert.equal(await page.locator('.workspace-group-header').count(), 0, `status view has no project subgroups at ${width}px`);
    // Objetivo: conservar no cargadas históricas y reclasificar solo tras ver una sesión cargada en esta pestaña.
    await page.waitForFunction(() => {
      const row = document.querySelector('[data-thread-id="thread-unloaded-fixture"]');
      if (!row) return false;
      let node = row.previousElementSibling;
      while (node && !node.classList.contains('status-group-heading')) node = node.previousElementSibling;
      return node?.classList.contains('status-not-loaded');
    });
    await page.evaluate(() => {
      state.liveThreadStatuses.set('thread-unloaded-fixture', {type:'idle'});
      renderThreads(state.threads);
      state.liveThreadStatuses.set('thread-unloaded-fixture', {type:'notLoaded'});
      renderThreads(state.threads);
    });
    await page.waitForFunction(() => {
      const row = document.querySelector('[data-thread-id="thread-unloaded-fixture"]');
      if (!row || row.hidden) return false;
      let node = row.previousElementSibling;
      while (node && !node.classList.contains('status-group-heading')) node = node.previousElementSibling;
      return node?.classList.contains('status-idle');
    });
    assert.deepEqual(await page.locator('.thread-workspace-path').allTextContents(), ['workspace', 'workspace-other/deep', 'workspace-extra/proj'], `project names and parents appear as secondary metadata at ${width}px`);
    assert.ok(await page.locator('.thread-workspace-path').first().evaluate(node => node.style.getPropertyValue('--project-color')), 'project color is present');
    assert.deepEqual(await page.locator('.thread-workspace-path').evaluateAll(nodes => nodes.map(node => node.title)), ['/workspace', '/workspace-other/deep', '/workspace-extra/proj'], 'full paths remain available');
    // Objetivo: en Estados el proyecto comparte la línea de fecha sin repetir el estado del grupo.
    const metadata = await page.locator('.thread-workspace-path').evaluateAll(nodes => nodes.map(node => ({
      text: node.parentElement.textContent, display: getComputedStyle(node).display,
    })));
    assert.ok(metadata.every(item => !/\b(active|idle|unknown)\b/.test(item.text) && item.display === 'inline'), `status is not repeated beside the project at ${width}px`);
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (width <= 760) await page.locator('#menu').click();
    await page.getByRole('button', { name: 'Estado', exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Estado', exact: true }).getAttribute('aria-pressed'), 'true', `status preference survives reload at ${width}px`);
    await page.getByRole('button', { name: 'Carpetas', exact: true }).click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (width <= 760) await page.locator('#menu').click();
    await page.getByRole('button', { name: 'Carpetas', exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Carpetas', exact: true }).getAttribute('aria-pressed'), 'true', `project preference survives reload at ${width}px`);
    await context.close();
  }
});

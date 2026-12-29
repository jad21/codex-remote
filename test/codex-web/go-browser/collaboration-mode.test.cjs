// Objetivo: validar montaje, settings y turn/start de modo contra la app Go y daemon sintético.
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

//   G[Go assets adaptados] --> C[daemon sintético]
//   C --> R[capacidad + resume + update]
//   U[usuario selecciona modo] --> T[turn/start con settings efectivos]
const root = path.resolve(__dirname, '../../..');
function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { const value = server.address().port; server.close(() => resolve(value)); });
  });
}
function executable() {
  const configured = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (configured && fs.existsSync(configured)) return configured;
  return ['google-chrome', 'chromium', 'chromium-browser'].map(name => {
    for (const directory of (process.env.PATH || '').split(path.delimiter)) {
      const candidate = path.join(directory, name);
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  }).find(Boolean);
}

test('app Go monta junto a Skills, hidrata resume e envia modo/modelo/razonamiento en turn/start', { timeout: 120000 }, async (t) => {
  const listenPort = await freePort();
  const fixtureBinary = process.env.REMOTO_GO_BROWSER;
  const server = spawn(fixtureBinary || 'go', fixtureBinary ? [] : ['run', '-mod=mod', './test/codex-web/go-browser'], {
    cwd: root,
    env: { ...process.env, BROWSER_FIXTURE_PORT: String(listenPort), GOCACHE: process.env.GOCACHE || '/tmp/remoto-go-cache' },
    stdio: ['ignore', 'pipe', 'pipe'], detached: true,
  });
  let output = '';
  server.stdout.on('data', chunk => { output += chunk.toString(); });
  server.stderr.on('data', chunk => { output += chunk.toString(); });
  t.after(() => { try { process.kill(-server.pid, 'SIGTERM'); } catch {} });
  const base = `http://127.0.0.1:${listenPort}`;
  const deadline = Date.now() + 60000;
  let ready = false;
  while (Date.now() < deadline && server.exitCode === null) {
    try { if ((await fetch(`${base}/healthz`)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  assert.ok(ready, `synthetic app startup failed${output ? `: ${output}` : ''}`);

  const browser = await chromium.launch({ executablePath: executable(), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    const calls = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('websocket', socket => socket.on('framesent', frame => {
      try { const message = protocolClient.decodeRPC(new Uint8Array(frame.payload)); if (message?.method) calls.push(message); } catch (_) { /* Ignorar frames que no son solicitudes. */ }
    }));
    await page.goto(`${base}/#code=000042`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.collaboration-mode-toggle', { state: 'attached', timeout: 30000 });
    await page.waitForFunction(() => eval('state.ready'));
    await page.evaluate(async () => { await openThread('thread-fixture'); });
    await page.waitForFunction(() => eval('state.ready && state.threadId === "thread-fixture"'));

    const adjacent = await page.locator('.skill-picker').evaluate(node => ({
      sameRow: node.parentElement?.classList.contains('composer-tools'),
      next: node.nextElementSibling?.classList.contains('collaboration-mode-control'),
    }));
    assert.deepEqual(adjacent, { sameRow: true, next: true }, `mode button follows Skills in the composer toolbar at ${width}px`);

    // Criterio: recuperar el modo del servidor al navegar y al recargar un historial paginado.
    await page.evaluate(() => openThread('thread-other-fixture'));
    await page.waitForFunction(() => document.querySelector('.collaboration-mode-toggle')?.getAttribute('aria-pressed') === 'true');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#startup-loader').waitFor({ state: 'hidden', timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('.collaboration-mode-toggle')?.getAttribute('aria-pressed') === 'true');
    await page.evaluate(() => openThread('thread-fixture'));
    await page.waitForFunction(() => document.querySelector('.collaboration-mode-toggle')?.getAttribute('aria-pressed') === 'false');

    const active = page.locator('.collaboration-mode-toggle');
    await active.click();
    await page.waitForFunction(() => document.querySelector('.collaboration-mode-toggle')?.getAttribute('aria-pressed') === 'true');
    const update = calls.find(call => call.method === 'thread/settings/update')?.params;
    assert.deepEqual(update, { threadId: 'thread-fixture', collaborationMode: {
      mode: 'plan', settings: { model: 'gpt-6-astra', reasoning_effort: 'medium', developer_instructions: null },
    } });

    await page.evaluate(() => beginNewThread());
    await active.click();
    assert.equal(await active.getAttribute('aria-pressed'), 'true', `new-thread plan selection is visibly pending at ${width}px`);
    await page.locator('#prompt').fill('synthetic collaboration-mode turn');
    await page.locator('#send').click();
    for (let i = 0; i < 50 && !calls.some(call => call.method === 'turn/start'); i++) await page.waitForTimeout(100);
    const start = calls.find(call => call.method === 'turn/start')?.params;
    assert.ok(start, 'turn/start must be sent');
    assert.deepEqual(start.collaborationMode, {
      mode: 'plan', settings: { model: 'gpt-6-astra', reasoning_effort: 'medium', developer_instructions: null },
    });
    assert.deepEqual(errors, [], `no browser errors at ${width}px`);
    await page.close();
  }
});

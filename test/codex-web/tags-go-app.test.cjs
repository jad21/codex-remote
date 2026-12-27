const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { chromium } = require('playwright');

// Objetivo: validar tags sobre la app Go real, dos clientes WebSocket y reconexión.
// Flujo: crear/sincronizar → activar/cambiar/limpiar filtro → mutación desconectada → rehidratación.
const root = path.resolve(__dirname, '../..');

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const value = server.address().port;
      server.close(() => resolve(value));
    });
  });
}

function chromeExecutable() {
  const configured = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (configured && fs.existsSync(configured)) return configured;
  return ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => fs.existsSync(candidate));
}

test('tags filter and reconnect work in Go app with two real browser clients', { timeout: 90000 }, async (t) => {
  const port = await findFreePort();
  const builtFixture = process.env.REMOTO_TAGS_GO_BROWSER || '/tmp/remoto-tags-go-browser';
  const useBinary = fs.existsSync(builtFixture);
  const command = useBinary ? builtFixture : 'go';
  const args = useBinary ? [] : ['run', '-mod=mod', './test/codex-web/go-browser'];
  const server = spawn(command, args, {
    cwd: root,
    env: { ...process.env, BROWSER_FIXTURE_PORT: String(port), GOCACHE: process.env.GOCACHE || '/tmp/remoto-go-cache' },
    stdio: ['ignore', 'pipe', 'pipe'], detached: true,
  });
  let serverOutput = '';
  server.stdout.on('data', (chunk) => { serverOutput += chunk.toString(); });
  server.stderr.on('data', (chunk) => { serverOutput += chunk.toString(); });
  t.after(() => { try { process.kill(-server.pid, 'SIGTERM'); } catch {} });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  const deadline = Date.now() + 25000;
  while (!ready && Date.now() < deadline && server.exitCode === null) {
    try {
      const response = await fetch(`${base}/healthz`, { signal: AbortSignal.timeout(500) });
      ready = response.ok;
    } catch {}
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, `synthetic Go app must be ready${serverOutput ? `: ${serverOutput}` : ''}`);

  const executablePath = chromeExecutable();
  assert.ok(executablePath, 'Chromium is required for app-level tag verification');
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  async function openClient(width) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: width < 600, hasTouch: width < 600 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/#code=000042`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.locator('#prompt').waitFor({ state: 'visible', timeout: 15000 });
    if (width < 600 && await page.locator('#menu').getAttribute('aria-expanded') !== 'true') await page.locator('#menu').click();
    await page.locator('[data-thread-id="thread-fixture"] .thread-row-actions-trigger').waitFor({ state: 'visible', timeout: 10000 });
    assert.deepEqual(errors, [], `page errors at ${width}px`);
    return { context, page };
  }

  const clientA = await openClient(1280);
  const clientB = await openClient(390);
  const pageA = clientA.page;
  const pageB = clientB.page;
  const rowA = pageA.locator('[data-thread-id="thread-fixture"]');
  const rowB = pageA.locator('[data-thread-id="thread-other-fixture"]');

  await rowA.locator('.thread-row-actions-trigger').click();
  await rowA.getByRole('button', { name: 'Tags de la conversación Browser fixture' }).click();
  const editorA = pageA.getByRole('dialog', { name: 'Tags de la conversación' });
  await editorA.getByRole('textbox', { name: 'Nombre del tag' }).fill('Trabajo');
  await editorA.getByRole('button', { name: 'Crear y asignar' }).click();
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-fixture"] .conversation-tag')?.textContent === 'Trabajo');
  await editorA.getByRole('button', { name: 'Cerrar' }).click();
  await pageB.waitForFunction(() => document.querySelector('[data-thread-id="thread-fixture"] .conversation-tag')?.textContent === 'Trabajo');

  const filter = pageA.locator('.tag-filter');
  await filter.locator('summary').click();
  const work = filter.locator('label').filter({ hasText: 'Trabajo' }).getByRole('checkbox');
  await work.check();
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-other-fixture"]').hidden === true);
  await filter.locator('label').filter({ hasText: 'Sin tags' }).getByRole('checkbox').check();
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-other-fixture"]').hidden === false);
  await work.uncheck();
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-fixture"]').hidden === true);
  await filter.getByRole('button', { name: 'Limpiar filtro' }).click();
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-fixture"]').hidden === false
    && document.querySelector('[data-thread-id="thread-other-fixture"]').hidden === false);

  const otherWorkspace = pageA.locator('.workspace-group-heading').filter({ hasText: 'workspace-other/deep' });
  await otherWorkspace.click();
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-other-fixture"]').hidden === true);
  await filter.locator('label').filter({ hasText: 'Trabajo' }).getByRole('checkbox').check();
  await filter.getByRole('button', { name: 'Limpiar filtro' }).click();
  assert.equal(await rowB.evaluate((row) => row.hidden), true, 'tag changes must not expand a collapsed workspace');
  await otherWorkspace.click();
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-other-fixture"]').hidden === false);

  await pageA.evaluate(() => eval('state.ws.close()'));
  const disconnectedDeadline = Date.now() + 5000;
  while (await pageA.evaluate(() => eval('state.ready')) && Date.now() < disconnectedDeadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(await pageA.evaluate(() => eval('state.ready')), false, 'client A must enter disconnected state');
  const rowBMain = pageB.locator('[data-thread-id="thread-fixture"]');
  const editorB = pageB.getByRole('dialog', { name: 'Tags de la conversación' });
  await rowBMain.locator('.thread-row-actions-trigger').click();
  await rowBMain.getByRole('button', { name: 'Tags de la conversación Browser fixture' }).click();
  const workRow = editorB.locator('.tag-editor-row').filter({ hasText: 'Trabajo' });
  await workRow.getByRole('button', { name: 'Editar' }).click();
  await editorB.getByRole('textbox', { name: 'Editar nombre de Trabajo' }).fill('Trabajo remoto');
  await editorB.getByRole('button', { name: 'Guardar' }).click();
  await pageB.waitForFunction(() => document.querySelector('[data-thread-id="thread-fixture"] .conversation-tag')?.textContent === 'Trabajo remoto');
  await pageA.waitForFunction(() => document.querySelector('[data-thread-id="thread-fixture"] .conversation-tag')?.textContent === 'Trabajo remoto', { timeout: 15000 });
  assert.deepEqual(await Promise.all([clientA.context.close(), clientB.context.close()]), [undefined, undefined]);
});

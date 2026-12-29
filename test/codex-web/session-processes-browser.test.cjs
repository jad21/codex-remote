const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('una consulta fallida no muestra avisos ni procesos inventados', { timeout: 30000 }, async t => {
  // Criterio: el listado opcional falla sin aviso y puede recuperarse en otra consulta.
  // A[thread no disponible] --> B[oculto y sin aviso] --> C[reintento]
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<section id="message-queue"></section><div class="composer-tools"></div>');
  await page.addScriptTag({ content: read('src/codex-web/threads/processes/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/threads/processes/widget.js') });
  await page.evaluate(() => {
    window.notices = []; window.called = 0;
    const widget = createSessionProcessesWidget({ rpc: async () => { called++; throw new Error('thread not found'); }, getThreadId: () => 't', getThread: () => null, isReady: () => true, isReadOnly: () => false, showNotice: text => notices.push(text) });
    widget.mount(document.querySelector('.composer-tools'));
  });
  await page.waitForFunction(() => called > 0);
  await page.waitForTimeout(50);
  assert.deepEqual(await page.evaluate(() => notices), []);
  assert.equal(await page.locator('.session-processes-region:visible').count(), 0);
});

test('muestra procesos junto a la cola solo mientras ejecutan', { timeout: 30000 }, async t => {
  // Criterio: los comandos activos aparecen sobre el escritor y desaparecen al terminar.
  // A[activo] --> B[fila con acciones] --> C[finalizado: oculto]
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<main><section id="message-queue"></section><form id="composer"><div class="composer-tools"></div></form></main>');
  await page.addScriptTag({ content: read('src/codex-web/threads/processes/model.cjs') });
  await page.addScriptTag({ content: read('src/codex-web/threads/processes/widget.js') });
  await page.evaluate(() => {
    window.thread = { id: 't', turns: [] };
    window.calls = []; window.background = [];
    window.widget = createSessionProcessesWidget({ rpc: async (...args) => { calls.push(args); if (args[0] === 'thread/backgroundTerminals/list') return { data: background }; return { terminated: true }; }, getThreadId: () => 't', getThread: () => thread, isReady: () => true, isReadOnly: () => false });
    widget.mount(document.querySelector('.composer-tools'));
  });
  await page.waitForFunction(() => calls.some(call => call[0] === 'thread/backgroundTerminals/list'));
  assert.equal(await page.locator('.session-processes-region:visible').count(), 0);
  await page.evaluate(() => { thread.turns = [{ id: 'u', status: 'inProgress', items: [{ id: 'i', type: 'commandExecution', status: 'inProgress', command: 'go test' }] }]; widget.render(); });
  assert.equal(await page.locator('.session-processes-region:visible').count(), 0, 'foreground no es background');
  await page.evaluate(() => { background = [{ processId: 'p', itemId: 'i', command: 'go test', cwd: '/repo' }]; widget.handleNotification('item/completed', { threadId: 't' }); });
  await page.waitForSelector('.session-processes-region:visible');
  assert.equal(await page.locator('#message-queue + .session-processes-region:visible').count(), 1);
  assert.equal(await page.getByRole('button', { name: /Ver log/ }).count(), 1);
  assert.equal(await page.getByRole('button', { name: /Detener proceso/ }).count(), 1);
  await page.getByRole('button', { name: /Ver log/ }).click();
  assert.equal(await page.locator('.session-process-command').textContent(), 'go test');
  await page.evaluate(() => { widget.handleNotification('item/commandExecution/outputDelta', { threadId: 't' }); thread.turns[0].items[0].aggregatedOutput = 'salida nueva'; });
  await page.waitForFunction(() => document.querySelector('.session-process-output')?.textContent === 'salida nueva');
  await page.getByRole('button', { name: 'Cerrar log' }).click();
  await page.getByRole('button', { name: /Detener proceso/ }).click();
  assert.deepEqual(await page.evaluate(() => calls.filter(call => call[0].endsWith('/terminate'))), [['thread/backgroundTerminals/terminate', { threadId: 't', processId: 'p' }]]);
  await page.evaluate(() => { background = []; widget.handleNotification('item/completed', { threadId: 't' }); thread.turns[0].status = 'completed'; });
  await page.waitForFunction(() => document.querySelector('.session-processes-region')?.hidden);
  assert.equal(await page.locator('.session-processes-region:visible').count(), 0);
});

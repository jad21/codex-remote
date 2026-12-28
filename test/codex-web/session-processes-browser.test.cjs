const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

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
    window.calls = [];
    window.widget = createSessionProcessesWidget({ rpc: async (...args) => calls.push(args), getThreadId: () => 't', getThread: () => thread, isReady: () => true, isReadOnly: () => false });
    widget.mount(document.querySelector('.composer-tools'));
  });
  assert.equal(await page.locator('.session-processes-region:visible').count(), 0);
  await page.evaluate(() => { thread.turns = [{ id: 'u', status: 'inProgress', items: [{ id: 'i', type: 'commandExecution', status: 'inProgress', command: 'go test' }] }]; widget.render(); });
  assert.equal(await page.locator('#message-queue + .session-processes-region:visible').count(), 1);
  assert.equal(await page.getByRole('button', { name: /Ver log/ }).count(), 1);
  assert.equal(await page.getByRole('button', { name: /Interrumpir turno/ }).count(), 1);
  await page.getByRole('button', { name: /Ver log/ }).click();
  assert.equal(await page.locator('.session-process-command').textContent(), 'go test');
  await page.evaluate(() => { widget.handleNotification('item/commandExecution/outputDelta', { threadId: 't' }); thread.turns[0].items[0].aggregatedOutput = 'salida nueva'; });
  await page.waitForFunction(() => document.querySelector('.session-process-output')?.textContent === 'salida nueva');
  await page.getByRole('button', { name: 'Cerrar log' }).click();
  await page.getByRole('button', { name: /Interrumpir turno/ }).click();
  assert.deepEqual(await page.evaluate(() => calls), [['turn/interrupt', { threadId: 't', turnId: 'u' }]]);
  await page.evaluate(() => { widget.handleNotification('item/completed', { threadId: 't' }); thread.turns[0].status = 'completed'; });
  await page.waitForFunction(() => document.querySelector('.session-processes-region')?.hidden);
  assert.equal(await page.locator('.session-processes-region:visible').count(), 0);
});

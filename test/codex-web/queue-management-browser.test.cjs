// Objetivo: probar iconos accesibles, acciones de cola y escritor en Chromium móvil/escritorio con daemon simulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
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

test('cola accesible, en una línea y sin overflow a 320px y escritorio', { timeout: 60000 }, async (t) => {
  const browser = await chromium.launch({ executablePath: browserExecutable(), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 700 }, isMobile: width === 320, hasTouch: width === 320 });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#222;color:#fff;font:16px sans-serif}#composer{display:flex;align-items:center;gap:4px}#prompt{flex:1;min-width:0}.sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}</style></head><body>
      <section id="message-queue" aria-label="Mensajes pendientes" hidden><ol id="message-queue-list" aria-live="polite"></ol></section>
      <form id="composer"><textarea id="prompt" aria-label="Mensaje"></textarea>
        <button id="send" type="submit" aria-label="Enviar"><svg aria-hidden="true"></svg></button>
        <button id="enqueue-message" type="submit" aria-label="Encolar mensaje" title="Encolar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h11M4 12h8M4 17h11M17 13v8m-4-4h8"></path></svg><span class="sr-only">Encolar mensaje</span></button>
      </form></body></html>`);
    await page.addStyleTag({ path: path.join(root, 'src/codex-web/workspaces.css') });
    await page.addScriptTag({ content: 'const ATTACHED_FILES_HEADING = "upstream app constant";' });
    await page.addScriptTag({ path: path.join(root, 'src/codex-web/queue/model.cjs') });
    assert.equal(await page.evaluate(() => typeof window.CodexQueue?.createQueueEdit), 'function',
      `queue model loads beside an upstream classic-script constant at ${width}px`);
    await page.addScriptTag({ path: path.join(root, 'src/codex-web/queue/widget.js') });
    await page.evaluate(() => {
      const prompt = document.getElementById('prompt');
      const queue = [{ id: 'q1', input: [{ type: 'text', text: 'texto queue largo para truncar en telefono\n\nAttached files are available locally at these paths:\n- config.toml: /tmp/config.toml' }, { type: 'localImage', path: '/tmp/image.png' }], clientUserMessageId: 'c1', responsesapiClientMetadata: { source: 'fixture' } }];
      window.__queueCalls = [];
      const rpc = async (method, params) => {
        window.__queueCalls.push({ method, params });
        if (method === 'thread/queue/list') return { data: [...queue], nextCursor: null };
        if (method === 'thread/queue/update') {
          const index = queue.findIndex((entry) => entry.id === params.queuedSubmissionId);
          if (index < 0) throw new Error('missing queued item');
          queue[index] = { ...queue[index], input: params.input, responsesapiClientMetadata: params.responsesapiClientMetadata };
          return { queuedSubmission: queue[index] };
        }
        if (method === 'thread/queue/start') {
          const index = queue.findIndex((entry) => entry.id === params.queuedSubmissionId);
          if (index < 0) throw new Error('missing queued item');
          queue.splice(index, 1);
          queue.push({ id: 'q2', input: [{ type: 'text', text: 'mensaje para cancelar' }], clientUserMessageId: 'c2', responsesapiClientMetadata: null });
          return { turn: { id: 'turn-fixture' } };
        }
        if (method === 'thread/queue/delete') {
          const index = queue.findIndex((entry) => entry.id === params.queuedSubmissionId);
          if (index < 0) return { deleted: false };
          queue.splice(index, 1);
          return { deleted: true };
        }
        if (method === 'thread/queue/add') {
          queue.push({ id: 'q3', ...params, responsesapiClientMetadata: null });
          return { queuedSubmission: queue.at(-1) };
        }
        throw new Error(`unexpected ${method}`);
      };
      const widget = createQueueWidget({ rpc, getThreadId: () => 'thread-fixture', isReadOnly: () => false, isReady: () => true,
        getDraft: () => prompt.value, clearDraft: () => { prompt.value = ''; }, getAttachments: () => [], clearAttachments() {}, showNotice() {} });
      widget.select('thread-fixture');
      let submitCount = 0;
      document.getElementById('composer').addEventListener('submit', (event) => {
        event.preventDefault();
        submitCount += 1;
        if (event.submitter?.id !== 'enqueue-message') return;
        const text = prompt.value.trim();
        void widget.enqueue({ threadId: 'thread-fixture', input: [{ type: 'text', text }], draftText: prompt.value,
          composerKey: 'thread-fixture', attachments: [] });
      });
      window.__fixture = { widget, submitCount: () => submitCount };
    });
    assert.equal(await page.locator('#submission-mode').count(), 0, `the mode select is absent at ${width}px`);
    await page.locator('#message-queue-list .message-queue-item').waitFor({ state: 'visible' });

    const row = page.locator('.message-queue-item').first();
    const edit = row.getByRole('button', { name: 'Editar mensaje en cola q1' });
    const start = row.getByRole('button', { name: 'Enviar ahora mensaje en cola q1' });
    for (const button of [edit, start]) {
      assert.equal(await button.count(), 1, `accessible queue control exists at ${width}px`);
      const box = await button.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44, `touch target is at least 44px at ${width}px`);
      assert.equal(await button.evaluate((node) => getComputedStyle(node).borderStyle), 'none', `queue actions are borderless at ${width}px`);
      assert.equal(await button.innerText(), '', `queue action shows only its icon at ${width}px`);
    }
    const layout = await row.evaluate((item) => {
      const text = item.querySelector('.message-queue-item-text').getBoundingClientRect();
      const controls = item.querySelector('.message-queue-controls').getBoundingClientRect();
      const label = item.querySelector('.message-queue-item-text').getAttribute('aria-label');
      return { sameLine: text.right <= controls.left + 1 && text.bottom >= controls.top && text.top <= controls.bottom,
        scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, label };
    });
    assert.equal(layout.sameLine, true, `message and actions share one line at ${width}px`);
    assert.ok(layout.scrollWidth <= layout.clientWidth, `no horizontal overflow at ${width}px`);
    assert.match(layout.label, /texto queue largo.*adjunto incluido/);

    await edit.focus();
    await page.keyboard.press('Enter');
    const editor = page.getByRole('textbox', { name: 'Editar mensaje en cola' });
    await editor.fill('edición descartada con teclado');
    await page.getByRole('button', { name: 'Cancelar mensaje en cola q1' }).click();
    assert.equal(await page.evaluate(() => window.__queueCalls.some((call) => call.method === 'thread/queue/update')), false,
      `canceling an edit sends no update at ${width}px`);
    await page.getByRole('button', { name: 'Editar mensaje en cola q1' }).focus();
    await page.keyboard.press('Enter');
    const editorAgain = page.getByRole('textbox', { name: 'Editar mensaje en cola' });
    await editorAgain.fill('texto actualizado por teclado');
    await page.getByRole('button', { name: 'Guardar mensaje en cola q1' }).click();
    await page.waitForFunction(() => window.__queueCalls.some((call) => call.method === 'thread/queue/update'));
    const update = await page.evaluate(() => window.__queueCalls.find((call) => call.method === 'thread/queue/update').params);
    assert.equal(update.queuedSubmissionId, 'q1');
    assert.equal(update.input[0].text, 'texto actualizado por teclado\n\nAttached files are available locally at these paths:\n- config.toml: /tmp/config.toml');
    assert.equal(update.input[0].text.split('Attached files are available locally at these paths:').length - 1, 1);
    assert.equal(update.input[1].type, 'localImage');
    assert.deepEqual(update.responsesapiClientMetadata, { source: 'fixture' });
    await page.getByRole('button', { name: 'Enviar ahora mensaje en cola q1' }).focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__queueCalls.some((call) => call.method === 'thread/queue/start'));
    const startCall = await page.evaluate(() => window.__queueCalls.find((call) => call.method === 'thread/queue/start').params);
    assert.deepEqual(startCall, { threadId: 'thread-fixture', queuedSubmissionId: 'q1' });
    const cancelSecond = page.getByRole('button', { name: 'Cancelar mensaje en cola q2' });
    await cancelSecond.waitFor({ state: 'visible' });
    await cancelSecond.click();
    await page.waitForFunction(() => document.querySelectorAll('.message-queue-item').length === 0);
    await page.locator('#prompt').fill('mensaje nuevo en cola');
    const enqueue = page.getByRole('button', { name: 'Encolar mensaje' });
    const enqueueStyle = await enqueue.evaluate((node) => ({ svg: Boolean(node.querySelector('svg')), border: getComputedStyle(node).borderStyle,
      hiddenLabel: getComputedStyle(node.querySelector('.sr-only')).clip, box: node.getBoundingClientRect().toJSON() }));
    assert.equal(enqueueStyle.svg, true);
    assert.equal(enqueueStyle.border, 'none');
    assert.match(enqueueStyle.hiddenLabel, /rect/);
    assert.ok(enqueueStyle.box.width >= 44 && enqueueStyle.box.height >= 44);
    await enqueue.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__queueCalls.some((call) => call.method === 'thread/queue/add'));
    const addCount = await page.evaluate(() => window.__queueCalls.filter((call) => call.method === 'thread/queue/add').length);
    const submitCount = await page.evaluate(() => window.__fixture.submitCount());
    assert.equal(addCount, 1, `one click queues once at ${width}px`);
    assert.equal(submitCount, 1, `one click triggers one submit at ${width}px`);
    assert.equal(await page.locator('#prompt').inputValue(), '', `accepted queued draft clears at ${width}px`);
    assert.deepEqual(pageErrors, [], `no uncaught browser errors at ${width}px`);
    await context.close();
  }
});

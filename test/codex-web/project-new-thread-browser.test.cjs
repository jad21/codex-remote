// Objetivo: crear conversaciones en el proyecto elegido y recordar el último visitado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

test('los botones de proyecto y nueva sesión conservan la carpeta correcta', async (t) => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 700 } });
    await page.route('http://codex.test/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto('http://codex.test/');
    await page.setContent('<button id="new-thread">Nueva sesión</button><input id="cwd"><div id="threads"><div class="workspace-group-header"><button class="workspace-group-heading" data-workspace="/proyectos/uno">Uno</button><button class="workspace-unloaded-toggle">⋯</button></div></div>');
    await page.addScriptTag({ content: `let state = {threadId:'a', threads:[{id:'a', cwd:'/proyectos/ultimo'}], newThreadSettings:{}}; let started = 0; function beginNewThread(){started++;state.threadId=null;} function persistChatSettings(){} function renderWorkingFolder(){document.querySelector('#cwd').value=state.newThreadSettings.cwd || '';} function setSidebarOpen(){} document.querySelector('#new-thread').addEventListener('click',()=>beginNewThread());` });
    const widget = fs.readFileSync(require.resolve('../../src/codex-web/threads/widget.js'), 'utf8');
    await page.addScriptTag({ content: widget.slice(widget.indexOf('// PROJECT_NEW_THREAD_WIDGET'), widget.indexOf('// END_PROJECT_NEW_THREAD_WIDGET')) });
    await page.waitForSelector('.workspace-new-thread', { timeout: 1500 });
    await page.locator('.workspace-new-thread').click();
    await page.waitForFunction(() => document.querySelector('#cwd').value === '/proyectos/uno', null, { timeout: 1500 });
    assert.equal(await page.locator('#cwd').inputValue(), '/proyectos/uno');
    await page.evaluate(() => { state.threadId = 'a'; document.dispatchEvent(new Event('conversation-selection-changed')); });
    await page.locator('#new-thread').click();
    await page.waitForFunction(() => document.querySelector('#cwd').value === '/proyectos/ultimo');
    assert.equal(await page.locator('#cwd').inputValue(), '/proyectos/ultimo');
    // Abrir un grupo de carpeta también establece el destino de la siguiente sesión general.
    await page.locator('.workspace-group-heading').click();
    await page.locator('#new-thread').click();
    await page.waitForFunction(() => document.querySelector('#cwd').value === '/proyectos/uno', null, { timeout: 1500 });
    assert.equal(await page.evaluate(() => started), 3);
    await page.close();
  }
});

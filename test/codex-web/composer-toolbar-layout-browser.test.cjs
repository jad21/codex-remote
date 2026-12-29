// Objetivo: mantener acciones compactas bajo el escritor y con áreas táctiles accesibles.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

test('la barra inferior agrupa skills, plan y adjuntar a la izquierda; enviar y cola a la derecha', async t => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><form class="composer"><div id="selected-model-status" class="model-status"><span>Modelo</span><span class="context-indicator"></span></div><textarea id="prompt"></textarea><div class="composer-tools"><label class="file-picker"><input id="file-input" type="file"></label><div class="submission-control"><button id="send" type="button">Enviar</button><button id="enqueue-message" type="button">Cola</button></div></div></form>');
    await page.addStyleTag({ path: require.resolve('../../upstream/codex-web/static/third-party/style.css') });
    await page.addStyleTag({ path: require.resolve('../../src/codex-web/workspaces.css') });
    await page.addScriptTag({ path: require.resolve('../../src/codex-web/composer/widget.js') });
    await page.addScriptTag({ path: require.resolve('../../src/codex-web/skills/widget.js') });
    await page.addScriptTag({ path: require.resolve('../../src/codex-web/collaboration-mode/model.cjs') });
    await page.addScriptTag({ path: require.resolve('../../src/codex-web/collaboration-mode/widget.js') });
    await page.evaluate(() => {
      const tools = document.querySelector('.composer-tools');
      placeComposerAttachment(tools, document.querySelector('#file-input'));
      orderComposerSubmission(tools);
      createSkillPicker({ listSkills: async () => [], getCwd: () => '/', prompt: document.querySelector('#prompt') }).mount(tools);
      createCollaborationModeWidget({ rpc: async () => ({ collaborationModes: [{mode:'default'}, {mode:'plan'}] }), getThreadId: () => null, getSettings: () => ({model:'x'}) }).mount(tools);
    });
    const boxes = await page.evaluate(() => Object.fromEntries(['#prompt', '.skills-toggle', '.collaboration-mode-toggle', '.file-picker', '#send', '#enqueue-message'].map(selector => { const b = document.querySelector(selector).getBoundingClientRect(); return [selector, { x:b.x, y:b.y, right:b.right, bottom:b.bottom, width:b.width, height:b.height }]; })));
    const prompt = boxes['#prompt'];
    const controls = ['.skills-toggle', '.collaboration-mode-toggle', '.file-picker', '#send', '#enqueue-message'].map(key => boxes[key]);
    assert.ok(controls.every(box => box.y >= prompt.bottom - 1 && box.width >= 44 && box.height >= 44), JSON.stringify(boxes));
    assert.ok(controls.every(box => Math.abs(box.y - controls[0].y) < 2), JSON.stringify(boxes));
    assert.ok(controls[0].x < controls[1].x && controls[1].x < controls[2].x && controls[2].right < controls[4].x && controls[4].x < controls[3].x, JSON.stringify(boxes));
    assert.ok(controls[3].right <= width, JSON.stringify(boxes));
    assert.deepEqual(await page.locator('.submission-control button').evaluateAll(nodes => nodes.map(node => node.id)), ['enqueue-message', 'send']);
    await page.close();
  }
});

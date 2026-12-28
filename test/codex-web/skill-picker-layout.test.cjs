// Objetivo: mantener el selector de skills visible y utilizable en móvil y escritorio.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

// Criterio: el panel no queda fuera de pantalla y permite elegir sin perder el borrador.
// ```mermaid
// flowchart LR
// A[Abrir Skills] --> B[Panel visible] --> C[Elegir] --> D[Borrador conservado]
// ```
test('skills picker stays within the viewport and selects an option', { timeout: 60000 }, async (t) => {
  const root = path.resolve(__dirname, '../..');
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const [width, height] of [[320, 568], [360, 450], [390, 844], [1280, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><main class="shell"><section class="chat"><div class="composer"><div id="selected-model-status" class="model-status"><span id="selected-model">GPT-6.1 Terra</span><span id="selected-reasoning">default</span><span class="context-indicator"></span></div><textarea id="prompt">Borrador</textarea><div class="composer-tools"></div></div></section></main>');
    await page.addStyleTag({ content: read('vendor/sjtrny-codex-web/static/style.css') });
    await page.addStyleTag({ content: read('src/codex-web/workspaces.css') });
    await page.addScriptTag({ content: read('src/codex-web/skills/catalog.cjs') });
    await page.addScriptTag({ content: read('src/codex-web/skills/widget.js') });
    await page.evaluate(() => {
      const prompt = document.querySelector('#prompt');
      prompt.setSelectionRange(prompt.value.length, prompt.value.length);
      createSkillPicker({ prompt, getCwd: () => '/test', listSkills: async () => ({ data: [{ cwd: '/test', skills: [{ name: 'audiogen:generate-audio', description: 'Generar audio de prueba', enabled: true }] }] }) }).mount(document.querySelector('.composer-tools'));
    });
    await page.getByRole('button', { name: 'Skills', exact: true }).click();
    const result = page.getByRole('button', { name: /audiogen:generate-audio/ });
    await result.waitFor({ state: 'visible' });
    const geometry = await page.locator('.skills-panel').evaluate(element => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: innerWidth };
    });
    assert.ok(geometry.left >= 0 && geometry.right <= width && geometry.top >= 0 && geometry.bottom <= height, `panel clipped at ${width}x${height}: ${JSON.stringify(geometry)}`);
    if (width <= 760) assert.ok(Math.abs((geometry.left + geometry.right) / 2 - width / 2) <= 8, `panel not centered at ${width}px`);
    assert.equal(await page.locator('.skills-result strong').evaluate(element => element.scrollWidth <= element.clientWidth), true, 'skill identifier is readable');
    await result.click();
    assert.equal(await page.locator('#prompt').inputValue(), 'Borrador $audiogen:generate-audio ');
    assert.equal(await page.locator('.skills-panel').isHidden(), true);
    await page.close();
  }
});

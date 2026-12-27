const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const light = require('../../src/codex-web/themes/solarized-light.json');
const dark = require('../../src/codex-web/themes/monokai.json');

test('tag controls follow live light and dark theme colors on mobile and desktop', async (t) => {
  // Objetivo: mantener legibles el filtro y las acciones al cambiar el tema sin recargar.
  // ```mermaid
  // flowchart LR
  //   T[tema claro u oscuro] --> P[panel y texto adaptados]
  //   T --> I[campo, acciones y diálogo adaptados]
  // ```
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.setContent('<div class="tag-filter-panel"><input type="search" placeholder="Buscar tags"><label>Sin tags</label><button>Limpiar filtro</button></div><div class="thread-row-actions-panel"><button>Tags</button></div><div class="tag-editor-dialog"><input type="text"></div>');
    await page.addStyleTag({ path: path.resolve(__dirname, '../../vendor/sjtrny-codex-web/static/style.css') });
    await page.addStyleTag({ path: path.resolve(__dirname, '../../src/codex-web/tags/tags.css') });
    for (const theme of [light, dark]) {
      const actual = await page.evaluate((colors) => {
        for (const [name, value] of Object.entries(colors)) document.documentElement.style.setProperty(`--${name}`, value);
        document.body.style.color = 'var(--text)';
        const style = (selector) => { const item = getComputedStyle(document.querySelector(selector)); return { bg: item.backgroundColor, color: item.color, border: item.borderTopColor }; };
        return { filter: style('.tag-filter-panel'), input: style('.tag-filter-panel input'), menu: style('.thread-row-actions-panel'), editor: style('.tag-editor-dialog') };
      }, theme.colors);
      const rgb = (hex) => `rgb(${[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(', ')})`;
      assert.equal(actual.filter.bg, rgb(theme.colors['panel-bg']), `${theme.id} filter background at ${width}px`);
      assert.equal(actual.filter.color, rgb(theme.colors.text), `${theme.id} filter text at ${width}px`);
      assert.equal(actual.input.bg, rgb(theme.colors['control-bg']), `${theme.id} search background at ${width}px`);
      assert.equal(actual.input.color, rgb(theme.colors['input-text']), `${theme.id} search text at ${width}px`);
      assert.equal(actual.menu.bg, rgb(theme.colors['panel-bg']), `${theme.id} action menu at ${width}px`);
      assert.equal(actual.editor.bg, rgb(theme.colors['panel-bg']), `${theme.id} editor at ${width}px`);
    }
    await page.close();
  }
});

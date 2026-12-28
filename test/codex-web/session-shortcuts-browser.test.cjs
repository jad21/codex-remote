// Objetivo: conservar accesos de sesión alineados, accesibles y funcionales en cada tamaño.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

test('nueva sesión y búsqueda comparten una fila alineada a la derecha', async (t) => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const width of [320, 390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 700 } });
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><aside class="sidebar" style="width:100%"><div class="brand"><a class="brand-home">Codex</a><div class="session-shortcuts" role="group" aria-label="Accesos de sesiones"><button id="new-thread" type="button" aria-label="Nueva sesión"><svg viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"></path></svg></button><button id="search-chats" type="button" aria-label="Buscar chats" aria-pressed="false"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"></circle></svg></button></div><button id="preferences-toggle" class="settings-cog" aria-label="Configuración">⚙</button><button id="close-sidebar" class="close-sidebar" aria-label="Cerrar">×</button></div><div id="sidebar-content"></div></aside>');
    await page.addStyleTag({ path: require.resolve('../../vendor/sjtrny-codex-web/static/style.css') });
    await page.addStyleTag({ path: require.resolve('../../src/codex-web/workspaces.css') });
    const widget = fs.readFileSync(require.resolve('../../src/codex-web/threads/widget.js'), 'utf8');
    await page.addScriptTag({ content: widget.slice(widget.indexOf('// SESSION_SHORTCUTS_COMPAT'), widget.indexOf('// END_SESSION_SHORTCUTS_COMPAT')) });
    const result = await page.locator('.session-shortcuts').evaluate(group => {
      const bar = group.getBoundingClientRect();
      return { right: bar.right, controls: [...group.querySelectorAll('button')].map(button => {
        const r = button.getBoundingClientRect();
        return { label: button.getAttribute('aria-label'), x: r.x, y: r.y, right: r.right, width: r.width, height: r.height, border: getComputedStyle(button).borderWidth };
      }) };
    });
    assert.deepEqual(result.controls.map(item => item.label), ['Nueva sesión', 'Buscar chats']);
    assert.ok(result.controls.every(item => item.width >= 44 && item.height >= 44 && item.border === '0px'));
    assert.ok(Math.abs(result.controls[0].y - result.controls[1].y) < 1);
    assert.ok(result.controls[0].x < result.controls[1].x && Math.abs(result.right - result.controls[1].right) < 2);
    const positions = await page.locator('.brand').evaluate(node => [...node.querySelectorAll('button')].filter(button => getComputedStyle(button).display !== 'none').map(button => { const box = button.getBoundingClientRect(); const icon = button.querySelector('svg')?.getBoundingClientRect(); return { y: box.y, right: box.right, width: box.width, height: box.height, icon: icon && { x: icon.x + icon.width / 2, y: icon.y + icon.height / 2, width: icon.width, height: icon.height }, centerX: box.x + box.width / 2, centerY: box.y + box.height / 2 }; }));
    assert.ok(positions.every(item => Math.abs(item.y - positions[0].y) < 1 && item.right <= width && item.width === 44 && item.height === 44 && item.icon && item.icon.width === 19 && item.icon.height === 19 && Math.abs(item.icon.x - item.centerX) < 1 && Math.abs(item.icon.y - item.centerY) < 1), JSON.stringify(positions));
    await page.getByRole('button', { name: 'Nueva sesión' }).focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'search-chats');
    if (width > 760) {
      await page.evaluate(() => { const shell = document.createElement('main'); shell.className = 'shell sidebar-collapsed'; document.body.append(shell); shell.append(document.querySelector('.sidebar')); });
      assert.equal(await page.locator('.session-shortcuts').isHidden(), true);
    }
    await page.close();
  }
});

test('la interfaz servida antes de actualizarse conserva sus botones al agruparlos', async (t) => {
  // Criterio: una recarga del HTML anterior aplica la misma fila sin sustituir los controles originales.
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 700 } });
  await page.setContent('<meta name="viewport" content="width=device-width"><aside class="sidebar" style="position:static;width:100%;transform:none"><div class="brand"><a class="brand-home">Codex</a><button id="preferences-toggle" class="settings-cog" aria-label="Configuración">⚙</button><button id="close-sidebar" class="close-sidebar" aria-label="Cerrar">×</button></div><div id="sidebar-content"><button id="new-thread" class="wide">+ New thread</button><button id="search-chats" class="wide sidebar-action" aria-controls="search-view" aria-pressed="false"><span>⌕</span><span>Search chats</span></button><nav id="threads"></nav></div></aside>');
  await page.addStyleTag({ path: require.resolve('../../vendor/sjtrny-codex-web/static/style.css') });
  await page.addStyleTag({ path: require.resolve('../../src/codex-web/workspaces.css') });
  await page.evaluate(() => { window.hits = []; for (const node of document.querySelectorAll('#new-thread, #search-chats')) node.addEventListener('click', () => hits.push(node.id)); });
  const widget = fs.readFileSync(require.resolve('../../src/codex-web/threads/widget.js'), 'utf8');
  const start = widget.indexOf('// SESSION_SHORTCUTS_COMPAT');
  assert.notEqual(start, -1, 'el HTML anterior debe tener adaptación');
  await page.addScriptTag({ content: widget.slice(start, widget.indexOf('// END_SESSION_SHORTCUTS_COMPAT')) });
  assert.equal(await page.locator('.brand > .session-shortcuts').count(), 1);
  const create = page.getByRole('button', { name: 'Nueva sesión' });
  const search = page.getByRole('button', { name: 'Buscar chats' });
  const a = await create.boundingBox(); const b = await search.boundingBox();
  assert.ok(Math.abs(a.y - b.y) < 1 && a.x < b.x && b.x + b.width <= 320);
  // Criterio: los márgenes del HTML anterior no desalinean sus cuatro controles.
  const headerButtons = await page.locator('.brand button').evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).display !== 'none').map(node => {
    const r = node.getBoundingClientRect(); return { y: r.y, height: r.height, marginBottom: getComputedStyle(node).marginBottom };
  }));
  assert.equal(headerButtons.length, 4);
  assert.ok(headerButtons.every(item => Math.abs(item.y - headerButtons[0].y) < 1 && item.height === 44 && item.marginBottom === '0px'), JSON.stringify(headerButtons));
  await create.click(); await search.click();
  assert.deepEqual(await page.evaluate(() => hits), ['new-thread', 'search-chats']);
  await page.evaluate(() => document.getElementById('sidebar-content').prepend(document.querySelector('.session-shortcuts')));
  await page.addScriptTag({ content: widget.slice(start, widget.indexOf('// END_SESSION_SHORTCUTS_COMPAT')) });
  assert.equal(await page.locator('.brand > .session-shortcuts').count(), 1);
});

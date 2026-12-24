const assert = require('node:assert/strict');
const test = require('node:test');
const { mount } = require('../../src/codex-web/auth/widget.js');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

// Criterio: la acción de cerrar sesión invalida la cookie de este navegador y vuelve al acceso.
// ```mermaid
// flowchart LR
// A[Final del menú de sesiones] --> B[POST same-origin] --> C[Acceso]
// ```
test('logout widget revokes the current device session', async () => {
  let handler;
  let appended;
  const icons = [];
  const button = {
    style: {},
    children: [],
    append(...children) { this.children.push(...children); },
    setAttribute() {},
    addEventListener(name, callback) { assert.equal(name, 'click'); handler = callback; },
  };
  const sidebar = { append(value) { appended = value; } };
  const documentRef = {
    body: {},
    getElementById(id) { return id === 'sidebar-content' ? sidebar : null; },
    createElement(name) { if (name === 'button') return button; assert.equal(name, 'span'); return {}; },
    createElementNS(namespace, name) {
      assert.equal(namespace, 'http://www.w3.org/2000/svg');
      const node = { name, attributes: {}, setAttribute(key, value) { this.attributes[key] = value; }, append() {} };
      icons.push(node);
      return node;
    },
  };
  const requests = [];
  const locationRef = { replace(url) { assert.equal(url, '/'); } };
  assert.equal(mount(documentRef, async (...args) => { requests.push(args); return { ok: true }; }, locationRef), button);
  await handler();
  assert.equal(appended, button);
  assert.equal(button.className, 'sidebar-logout');
  assert.equal(icons[0].name, 'svg');
  assert.equal(icons[0].attributes['aria-hidden'], 'true');
  assert.equal(button.children[1].textContent, 'Cerrar sesión');
  assert.deepEqual(requests, [['/auth/logout', { method: 'POST', credentials: 'same-origin' }]]);
});

// Criterio: el cierre permanece dentro del menú y debajo de los chats en ambas pantallas.
// ```mermaid
// flowchart LR
// A[Menú abierto] --> B[Chats] --> C[Cerrar sesión]
// ```
test('logout is at the bottom of the session menu on mobile and desktop', () => {
  const root = path.resolve(__dirname, '../..');
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  assert.ok(chrome, 'Chromium is required for layout verification');
  const css = pathToFileURL(path.join(root, 'vendor/sjtrny-codex-web/static/style.css')).href;
  const ownCss = pathToFileURL(path.join(root, 'src/codex-web/workspaces.css')).href;
  const widget = fs.readFileSync(path.join(root, 'src/codex-web/auth/widget.js'), 'utf8');
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${ownCss}"><main class="shell"><aside id="sidebar" class="sidebar open"><div class="brand">Sesiones</div><div id="sidebar-content" class="sidebar-content"><button>Nuevo chat</button><nav id="threads"><a href="#">Chat de prueba</a></nav></div></aside><section class="chat"></section></main><output id="result"></output><script>${widget}
  addEventListener('load',()=>{const panel=document.querySelector('#sidebar'),menu=document.querySelector('#sidebar-content'),list=document.querySelector('#threads'),button=document.querySelector('#codex-web-auth-logout'); const b=button.getBoundingClientRect(),p=panel.getBoundingClientRect(); document.querySelector('#result').textContent=JSON.stringify({inside:button.parentNode===menu,after:list.compareDocumentPosition(button)===Node.DOCUMENT_POSITION_FOLLOWING,bottom:b.bottom<=p.bottom&&b.bottom>=p.bottom-30,uncovered:b.top>=list.getBoundingClientRect().bottom});});</script>`;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-logout-layout-'));
  try {
    const file = path.join(temp, 'test.html');
    fs.writeFileSync(file, html);
    for (const width of [390, 1280]) {
      const out = execFileSync(chrome, ['--headless', '--no-sandbox', '--disable-gpu', `--user-data-dir=${temp}/p${width}`, `--window-size=${width},844`, '--dump-dom', pathToFileURL(file).href], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] });
      assert.deepEqual(JSON.parse(out.match(/<output id="result">([^<]+)<\/output>/)[1]), { inside: true, after: true, bottom: true, uncovered: true });
    }
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

// Objetivo: comprobar el contexto de una notificación binaria en la interfaz real.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

// Criterio: el estado desconocido se distingue de cero y el evento real dibuja su porcentaje.
// ```mermaid
// flowchart LR
// A[Sin dato] --> B[?] --> C[Evento Protobuf] --> D[60% disponible]
// ```
test('context indicator renders a decoded notification on mobile and desktop', () => {
  const root = path.resolve(__dirname, '../..');
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  assert.ok(chrome);
  const file = relative => pathToFileURL(path.join(root, relative)).href;
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="${file('vendor/sjtrny-codex-web/static/style.css')}"><link rel="stylesheet" href="${file('src/codex-web/workspaces.css')}"><div id="selected-model-status"></div><div id="settings-dialog"><div class="preferences-body"></div></div><output id="result"></output><script src="${file('src/codex-web/protocol/vendor/protobuf.min.js')}"></script><script src="${file('src/codex-web/protocol/generated/codex-web-proto.js')}"></script><script src="${file('src/codex-web/protocol/client.cjs')}"></script><script src="${file('src/codex-web/context/usage.cjs')}"></script><script src="${file('src/codex-web/context/widget.js')}"></script><script>
  contextWidget.select('fixture-context'); const button=document.querySelector('.context-progress-toggle');
  const unknown=button.dataset.contextState==='unavailable'&&getComputedStyle(button,'::before').content.includes('?');
  const bytes=CodexWebProtocolClient.encodeRPC({method:'thread/tokenUsage/updated',params:{threadId:'fixture-context',tokenUsage:{last:{totalTokens:80},modelContextWindow:200}}});
  const message=CodexWebProtocolClient.decodeRPC(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)); contextWidget.handleNotification(message.method,message.params);
  document.querySelector('#result').textContent=JSON.stringify({unknown,available:button.dataset.contextState==='available',percent:button.style.getPropertyValue('--context-percent'),label:button.getAttribute('aria-label')});</script>`;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-context-layout-'));
  try {
    const page = path.join(temp, 'test.html'); fs.writeFileSync(page, html);
    for (const width of [390, 1280]) {
      const out = execFileSync(chrome, ['--headless', '--no-sandbox', '--disable-gpu', `--user-data-dir=${temp}/p${width}`, `--window-size=${width},844`, '--dump-dom', pathToFileURL(page).href], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] });
      const result = JSON.parse(out.match(/<output id="result">([^<]+)<\/output>/)[1]);
      assert.deepEqual(result, { unknown: true, available: true, percent: '60%', label: 'Contexto disponible: 60%. Abrir estatus' });
    }
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

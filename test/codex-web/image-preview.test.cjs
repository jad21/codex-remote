const test = require('node:test');
const assert = require('node:assert/strict');
const { hostImageUrl, attachImagePreview } = require('../../src/codex-web/images/preview.cjs');

test('host image fallback uses the original absolute path without changing it', () => {
  // Objetivo: recuperar una imagen del anfitrión sin tratar rutas relativas como archivos autorizados.
  // ```mermaid
  // flowchart LR
  //   P[ruta] --> A{absoluta?} -->|sí| H[URL de imagen anfitriona]
  //   A -->|no| N[sin respaldo]
  // ```
  assert.equal(hostImageUrl('/tmp/a b.png'), '/api/host-images?path=%2Ftmp%2Fa+b.png');
  assert.equal(hostImageUrl('relative.png'), null);
});

test('image clicks open a preview and loading failure falls back only once', () => {
  // Objetivo: abrir el modal sin descargar y no entrar en un ciclo de errores de carga.
  // ```mermaid
  // flowchart LR
  //   I[imagen] --> C[clic: abrir modal]
  //   I --> E[error: intentar anfitrión una vez]
  // ```
  const events = {};
  const image = { src: '/api/attachments', addEventListener: (name, fn) => { events[name] = fn; } };
  const link = { removeAttribute: () => {}, setAttribute: () => {}, addEventListener: (name, fn) => { events[name] = fn; } };
  let opened;
  attachImagePreview(link, image, { path: '/tmp/a.png', name: 'a.png' }, (src, name) => { opened = [src, name]; });
  events.error();
  assert.equal(image.src, '/api/host-images?path=%2Ftmp%2Fa.png');
  image.src = 'failed';
  events.error();
  assert.equal(image.src, 'failed');
  let prevented = false;
  events.click({ preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(opened, ['failed', 'a.png']);
});

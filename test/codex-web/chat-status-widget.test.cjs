const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const threadStatusDomain = require('../../src/codex-web/threads/status.cjs');

test('el acceso a chats representa el estado con un único indicador', () => {
  // Objetivo: evitar un glifo adicional sobre el badge y conservar la descripción accesible.
  // Flujo: conversación activa → badge visible único + nombre de estado.
  function element() {
    return { children: [], attributes: {}, listeners: {}, classList: { toggle() {} },
      append(...items) { this.children.push(...items); }, prepend(item) { this.children.unshift(item); }, setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(type, callback) { this.listeners[type] = callback; }, querySelector() { return this.marker; } };
  }
  const marker = element(), chatButton = element();
  chatButton.marker = marker;
  const model = element(), sidebar = element();
  const document = { body: { nodeType: 1 }, createElement: element, getElementById(id) { return id === 'selected-model-status' ? model : sidebar; },
    querySelectorAll() { return [chatButton]; }, addEventListener() {} };
  const window = { localStorage: null, addEventListener() {} };
  const code = fs.readFileSync(require.resolve('../../src/codex-web/threads/widget.js'), 'utf8');
  const MutationObserver = class { observe() {} };
  const widget = vm.runInNewContext(`${code}\nthreadStatusWidget`, { document, window, threadStatusDomain, MutationObserver, setTimeout() {}, setInterval() {} });
  widget.updateOverview([{ status: { type: 'active' } }]);
  assert.equal(marker.hidden, false);
  assert.ok(!marker.textContent);
  assert.ok(chatButton.attributes['aria-label']);
  // Objetivo: las dos vistas se ofrecen directamente al comienzo del menú y conservan selección accesible.
  // Flujo: menú de chats → selector visible → elegir estado.
  const control = sidebar.children[0];
  assert.equal(control.className, 'thread-view-controls');
  assert.equal(control.attributes.role, 'group');
  assert.deepEqual(control.children.map(item => item.textContent), ['Carpetas', 'Estado']);
  control.children[1].listeners.click();
  assert.equal(widget.viewMode(), 'status');
  assert.equal(control.children[1].attributes['aria-pressed'], 'true');
});

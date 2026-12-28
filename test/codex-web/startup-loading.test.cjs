const test = require('node:test');
const assert = require('node:assert/strict');
const { mountStartupLoader } = require('../../src/codex-web/threads/status.cjs');

function fixture() {
  const handlers = {};
  const loader = { removed: false, remove() { this.removed = true; } };
  const shell = { inert: true, removeAttribute(name) { if (name === 'inert') this.inert = false; } };
  const error = { hidden: true, textContent: '' };
  const retry = { hidden: true, addEventListener() {} };
  const doc = { getElementById(id) { return ({ 'startup-loader': loader, shell, 'startup-error': error, 'startup-retry': retry })[id]; }, addEventListener(type, fn) { handlers[type] = fn; }, removeEventListener(type) { delete handlers[type]; } };
  const callbacks = {};
  const win = { fetch: async () => ({ ok: true }), setInterval(fn) { callbacks.tick = fn; return 1; }, clearInterval() {}, setTimeout(fn) { callbacks.timeout = fn; return 2; }, clearTimeout() {}, location: { reload() {} } };
  return { doc, win, loader, shell, error, retry, handlers, callbacks };
}

test('el HTML inicial permanece bloqueado hasta conexión y listado renderizado', () => {
  // Criterio: un listado recibido pero aún no renderizado no habilita la interfaz.
  const f = fixture(); const state = { ready: false, connectionStatus: 'connecting' };
  mountStartupLoader({ ...f, getState: () => state });
  state.ready = true; f.callbacks.tick();
  assert.equal(f.shell.inert, true);
  f.handlers['codex-web/thread-list-ready'](); f.callbacks.tick();
  assert.equal(f.loader.removed, true); assert.equal(f.shell.inert, false);
});

test('una conversación enlazada permanece cubierta hasta que su historial esté disponible', () => {
  // Criterio: una sesión elegida no se muestra antes de cargar su estado inicial.
  const f = fixture(); const state = { ready: true, threadId: 't', historyChunkBytes: 1024, threadCache: new Map(), connectionStatus: 'online' };
  mountStartupLoader({ ...f, getState: () => state });
  f.handlers['codex-web/thread-list-ready'](); f.callbacks.tick();
  assert.equal(f.shell.inert, true);
  state.threadCache.set('t', { thread: { id: 't' }, history: { initialized: false } }); f.callbacks.tick();
  assert.equal(f.shell.inert, true);
  state.threadCache.get('t').history.initialized = true; f.callbacks.tick();
  assert.equal(f.shell.inert, false);
});

test('fallos y timeout muestran error y reintento sin exponer una interfaz inutilizable', async () => {
  // Criterio: tanto errores HTTP como timeouts conservan la pantalla inicial y ofrecen recuperación.
  for (const cause of ['http', 'timeout']) {
    const f = fixture();
    f.win.fetch = async () => ({ ok: false });
    mountStartupLoader({ ...f, getState: () => ({ ready: false, connectionStatus: 'connecting' }) });
    if (cause === 'http') { await f.win.fetch('/api/config'); await new Promise(resolve => setImmediate(resolve)); }
    else f.callbacks.timeout();
    assert.equal(f.loader.removed, false); assert.equal(f.shell.inert, true);
    assert.equal(f.error.hidden, false); assert.equal(f.retry.hidden, false);
  }
});

test('una conexión cerrada durante el arranque ofrece reintento sin revelar la aplicación', () => {
  // Criterio: la desconexión explícita no se interpreta como arranque exitoso.
  const f = fixture(); const state = { ready: false, connectionStatus: 'connecting' };
  mountStartupLoader({ ...f, getState: () => state });
  f.callbacks.tick(); state.connectionStatus = 'offline'; f.callbacks.tick();
  assert.equal(f.error.hidden, false); assert.equal(f.retry.hidden, false); assert.equal(f.shell.inert, true);
});

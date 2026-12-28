// Objetivo: reconciliar el menú con el estado real recibido tras cerrar una suscripción.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('solo propaga estados válidos confirmados por el daemon', () => {
  const listeners = {};
  const notifications = [];
  const source = fs.readFileSync(require.resolve('../../src/codex-web/threads/widget.js'), 'utf8');
  const prefix = source.slice(0, source.indexOf('// SESSION_SHORTCUTS_COMPAT'));
  vm.runInNewContext(prefix, {
    document: { addEventListener: (name, listener) => { listeners[name] = listener; } },
    window: {}, threadStatusDomain: { mountStartupLoader() {} },
    handleNotification: (method, params) => notifications.push({ method, params }),
  });
  listeners['codex-web/thread-closed']({ detail: { threadId: 't', status: { type: 'notLoaded' } } });
  listeners['codex-web/thread-closed']({ detail: { threadId: 't', status: { type: 'active' } } });
  listeners['codex-web/thread-closed']({ detail: { threadId: 't', status: { type: 'invented' } } });
  assert.deepEqual(JSON.parse(JSON.stringify(notifications)), [
    { method: 'thread/status/changed', params: { threadId: 't', status: { type: 'notLoaded' } } },
    { method: 'thread/status/changed', params: { threadId: 't', status: { type: 'active' } } },
  ]);
});

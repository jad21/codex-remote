const assert = require('node:assert/strict');
const test = require('node:test');
const { mount } = require('../../src/codex-web/auth/login.js');

// Criterio: el fragmento del QR se limpia y se intercambia automáticamente; pegar llena las seis casillas.
// Flujo: fragmento -> borrar historial -> POST de código -> sesión; pegado -> campos numéricos.
test('QR auto-authorizes and manual paste fills six numeric fields', async () => {
  const listeners = new Map();
  const fields = Array.from({ length: 6 }, () => ({ value: '', focus() {}, addEventListener(name, callback) { listeners.set(`${fields.indexOf(this)}:${name}`, callback); } }));
  const formListeners = new Map();
  const form = {
    addEventListener(name, callback) { formListeners.set(name, callback); },
    requestSubmit() { formListeners.get('submit')({ preventDefault() {} }); },
  };
  const error = { textContent: '' };
  const documentRef = { querySelectorAll() { return fields; }, querySelector(selector) { return selector === '#access-form' ? form : error; } };
  const locationRef = { hash: '#code=000042', pathname: '/', search: '', replace(url) { assert.equal(url, '/'); } };
  const historyCalls = [];
  const historyRef = { replaceState(...args) { historyCalls.push(args); } };
  const bridgeCalls = [];
  const protocolClient = { async bridgeFetch(...args) { bridgeCalls.push(args); return { ok: true }; } };
  mount(documentRef, locationRef, historyRef, protocolClient);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(historyCalls, [[null, '', '/']]);
  assert.deepEqual(bridgeCalls, [['/auth/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: '{"code":"000042"}' }]]);
  listeners.get('0:paste')({ preventDefault() {}, clipboardData: { getData() { return '12a3456'; } } });
  assert.deepEqual(fields.map((field) => field.value), ['1', '2', '3', '4', '5', '6']);
});

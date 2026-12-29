const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../../src/codex-web/threads/processes/model.cjs');

test('solo los terminales explícitos del daemon son procesos de fondo', () => {
  // Criterio: un comando foreground no se confunde con una terminal persistente.
  // A[respuesta backgroundTerminals] --> B[terminales con identidad]
  const result = model.backgroundProcesses({ data: [{ processId: 'p', itemId: 'i', command: 'tail', cwd: '/repo' }] }, 't');
  assert.deepEqual(result, [{ id: 'p', itemId: 'i', threadId: 't', command: 'tail', cwd: '/repo' }]);
  assert.deepEqual(model.backgroundProcesses({ data: [{ itemId: 'foreground' }] }, 't'), []);
});

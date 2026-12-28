const test = require('node:test');
const assert = require('node:assert/strict');
const mode = require('../../src/codex-web/collaboration-mode/model.cjs');

test('availability requires both daemon-announced collaboration modes', () => {
  // Criterio: no habilitar una transición si el servidor no anunció sus dos destinos.
  //   A[leer catálogo] --> B{default y plan presentes}
  //   B -->|sí| C[disponible]
  //   B -->|no| D[no disponible]
  assert.deepEqual(mode.capabilities({ collaborationModes: [{ mode: 'default' }, { mode: 'plan' }] }), { available: true });
  assert.deepEqual(mode.capabilities({ collaborationModes: [{ mode: 'plan' }] }), { available: false });
  assert.deepEqual(mode.capabilities(new Error('offline')), { available: false });
});

test('mode requests carry the effective model and nullable built-in instructions', () => {
  // Criterio: un update no cruza configuraciones de conversación y conserva el contrato del daemon.
  //   H[settings del hilo] --> M{modelo efectivo existe}
  //   M -->|no| E[rechazar solicitud]
  //   M -->|sí| R[request de modo + modelo + esfuerzo]
  assert.deepEqual(mode.updateRequest('thread-a', 'plan', { model: 'm1', effort: 'high' }), {
    threadId: 'thread-a', collaborationMode: { mode: 'plan', settings: { model: 'm1', reasoning_effort: 'high', developer_instructions: null } },
  });
  assert.throws(() => mode.updateRequest('thread-a', 'plan', { model: '' }), /model/i);
  assert.throws(() => mode.updateRequest('', 'plan', { model: 'm1' }), /thread/i);
});

test('confirmed state changes only after an acknowledgement for the current selection generation', () => {
  // Criterio: respuestas tardías ni rechazos reemplazan el modo confirmado actual.
  //   S[plan confirmado] --> R[solicitar default]
  //   R --> A{ACK actual}
  //   A -->|sí| C[default confirmado]
  //   A -->|no| S[restaurar plan confirmado]
  const state = mode.initialState();
  mode.selectThread(state, 'a', 'plan');
  const request = mode.beginUpdate(state, 'a', 'default');
  assert.equal(mode.view(state, 'a').status, 'pending');
  mode.selectThread(state, 'b', 'default');
  assert.equal(mode.confirmUpdate(state, request, {}), true);
  assert.equal(mode.view(state, 'a').confirmed, 'default');
  assert.equal(mode.view(state, 'b').confirmed, 'default');
  const current = mode.beginUpdate(state, 'b', 'plan');
  assert.equal(mode.rejectUpdate(state, current, new Error('no')), true);
  assert.deepEqual(mode.view(state, 'b'), { status: 'error', inFlight: false, confirmed: 'default', requested: null, error: 'no' });
});

test('new-thread selection remains unconfirmed until accepted in turn/start', () => {
  // Criterio: la preferencia nueva no se muestra confirmada antes de que turn/start la acepte.
  //   N[sin hilo] --> P[selección plan pendiente]
  //   P -->|ACK| C[plan confirmado para hilo creado]
  const state = mode.initialState();
  mode.selectThread(state, null, null);
  mode.selectNew(state, 'plan');
  assert.equal(mode.view(state, null).status, 'pending');
  assert.deepEqual(mode.turnParams('plan', { model: 'm1', effort: 'medium' }), {
    collaborationMode: { mode: 'plan', settings: { model: 'm1', reasoning_effort: 'medium', developer_instructions: null } },
  });
  assert.deepEqual(mode.turnParams(null, { model: 'm1' }), {});
});

test('queued work and turn steering never receive a mode retroactively', () => {
  // Criterio: el contrato limita colaboración a update y start, no altera turnos iniciados o cola existente.
  //   T[turno activo/cola] --> S[sin mutación de modo por elemento]
  assert.deepEqual(mode.turnParams(null, { model: 'm1' }), {});
  assert.throws(() => mode.turnParams('plan', { model: '' }), /model/i);
});

test('superseded update acknowledgements cannot overwrite the latest selection', () => {
  // Criterio: una respuesta tardía de una solicitud sustituida no puede confirmar un valor obsoleto.
  //   A[begin plan] --> B[begin default] --> C[ACK plan rechazado como obsoleto] --> D[ACK default vigente]
  const state = mode.initialState();
  mode.selectThread(state, 'thread', 'default');
  const older = mode.beginUpdate(state, 'thread', 'plan');
  const latest = mode.beginUpdate(state, 'thread', 'default');
  assert.equal(mode.confirmUpdate(state, older, {}), false);
  assert.equal(mode.confirmUpdate(state, latest, {}), true);
  assert.equal(mode.view(state, 'thread').confirmed, 'default');
});

test('an authoritative daemon update invalidates an outstanding local request', () => {
  // Criterio: el modo comunicado por el servidor prevalece sobre un ACK local que llegue tarde.
  //   P[plan local pendiente] --> D[daemon confirma default] --> A[ACK plan tardío ignorado]
  const state = mode.initialState();
  mode.selectThread(state, 'thread', 'default');
  const pending = mode.beginUpdate(state, 'thread', 'plan');
  mode.selectThread(state, 'thread', 'default');
  assert.equal(mode.confirmUpdate(state, pending, {}), false);
  assert.equal(mode.view(state, 'thread').confirmed, 'default');
});

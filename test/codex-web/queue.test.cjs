const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createQueueSubmission,
  normalizeQueuePage,
  queuePresentation,
} = require('../../src/codex-web/queue/model.cjs');

test('queue submissions preserve protocol input and client identity', () => {
  // Objetivo: encolar solo en una conversación identificada con una entrada válida y reconciliable.
  // ```mermaid
  // flowchart LR
  //   M[modo Encolar] --> V{thread, input e id válidos}
  //   V -->|sí| Q[thread/queue/add]
  //   V -->|no| R[rechazar sin enviar]
  // ```
  const input = [{ type: 'text', text: 'mensaje de prueba' }];
  assert.deepEqual(createQueueSubmission({ threadId: 'thread-1', input, clientUserMessageId: 'client-1' }), {
    threadId: 'thread-1', input, clientUserMessageId: 'client-1',
  });
  for (const request of [
    { threadId: '', input, clientUserMessageId: 'client-1' },
    { threadId: 'thread-1', input: [], clientUserMessageId: 'client-1' },
    { threadId: 'thread-1', input, clientUserMessageId: '' },
  ]) assert.throws(() => createQueueSubmission(request), /queue submission/);
});

test('queue pages validate data and preserve pagination metadata', () => {
  // Objetivo: tratar páginas válidas como datos del servidor y rechazar respuestas ambiguas.
  // ```mermaid
  // flowchart LR
  //   P[respuesta del daemon] --> S{data es lista?}
  //   S -->|sí| N[items y nextCursor]
  //   S -->|no| E[estado de error, no lista vacía]
  // ```
  assert.deepEqual(normalizeQueuePage({ data: [{ id: 'q1' }], nextCursor: 'next' }), {
    items: [{ id: 'q1' }], nextCursor: 'next',
  });
  assert.deepEqual(normalizeQueuePage({ data: [], nextCursor: null }), { items: [], nextCursor: null });
  assert.throws(() => normalizeQueuePage({}), /queue page/);
  assert.throws(() => normalizeQueuePage({ data: {} }), /queue page/);
});

test('queue presentation distinguishes loading, empty, error, and accepted items', () => {
  // Objetivo: la aceptación de una cola no se presenta como ejecución y los fallos no se ocultan.
  // ```mermaid
  // flowchart LR
  //   S[estado consulta] --> L[loading]
  //   S --> E[empty]
  //   S --> X[error]
  //   S --> A[En cola, no implica ejecución]
  // ```
  assert.deepEqual(queuePresentation({ loading: true, items: [] }), { kind: 'loading', label: 'Cargando cola…' });
  assert.deepEqual(queuePresentation({ loading: false, items: [] }), { kind: 'empty', label: 'No hay mensajes en cola.' });
  assert.deepEqual(queuePresentation({ loading: false, error: 'offline', items: [] }), {
    kind: 'error', label: 'No se pudo consultar la cola.', detail: 'offline',
  });
  assert.deepEqual(queuePresentation({ loading: false, items: [{ id: 'q1' }] }), {
    kind: 'items', label: 'Mensajes en cola', count: 1,
  });
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHoldController, createConversationActionRequest, hasActiveConversationDescendant, collectConversationDescendants, collectConversationInventory } = require('../../src/codex-web/conversation-actions/hold.js');

function clockFixture() {
  let time = 0;
  let nextId = 0;
  const frames = new Map();
  return {
    now: () => time,
    requestFrame(callback) { const id = ++nextId; frames.set(id, callback); return id; },
    cancelFrame(id) { frames.delete(id); },
    frameAt(value) {
      time = value;
      const [id, callback] = frames.entries().next().value || [];
      assert.ok(callback, 'a pending frame should exist while holding');
      frames.delete(id);
      callback(time);
    },
  };
}

// Objetivo: una liberación antes del umbral cancela la intención y no muta ninguna conversación.
// Diagrama: idle → holding → release antes de 3s → idle; run nunca se invoca.
test('early release resets progress without invoking the destructive operation', async () => {
  const clock = clockFixture();
  const changes = [];
  let executions = 0;
  const hold = createHoldController({ ...clock, onChange: (state) => changes.push(state), run: () => { executions += 1; } });
  assert.equal(hold.start(), true);
  clock.frameAt(1200);
  assert.equal(hold.getState().percent, 40);
  hold.release();
  await Promise.resolve();
  assert.equal(hold.getState().phase, 'idle');
  assert.equal(hold.getState().percent, 0);
  assert.equal(executions, 0);
  assert.equal(changes.at(-1).message, 'released-early');
});

// Objetivo: alcanzar los 3 s ejecuta una sola vez aunque el puntero se suelte después del umbral.
// Diagrama: idle → holding → 100% → executing → complete; eventos posteriores son idempotentes.
test('threshold executes once and reports confirmed completion', async () => {
  const clock = clockFixture();
  let executions = 0;
  const states = [];
  const hold = createHoldController({ ...clock, onChange: (state) => states.push(state), run: async () => { executions += 1; } });
  assert.equal(hold.start(), true);
  clock.frameAt(1800);
  assert.equal(hold.getState().percent, 60);
  clock.frameAt(3000);
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  hold.release();
  assert.equal(executions, 1);
  assert.equal(hold.getState().phase, 'complete');
  assert.equal(hold.getState().percent, 100);
  assert.equal(states.some((state) => state.phase === 'executing'), true);
});

// Objetivo: un RPC rechazado queda visible como error y nunca se reenvía automáticamente.
// Diagrama: holding → 100% → executing → error; la siguiente activación requiere un hold nuevo.
test('failed operation reports error and is not automatically retried', async () => {
  const clock = clockFixture();
  let executions = 0;
  const hold = createHoldController({ ...clock, run: async () => { executions += 1; throw new Error('daemon rejected action'); } });
  hold.start();
  clock.frameAt(3000);
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(hold.getState().phase, 'error');
  assert.match(hold.getState().message, /daemon rejected action/);
  assert.equal(executions, 1);
  assert.equal(hold.start(), true);
  hold.cancel('menu-closed');
  assert.equal(executions, 1);
});

// Objetivo: mapear cerrar, archivar y borrar a sus RPC oficiales sin alterar la sesión seleccionada.
// Diagrama: tipo permitido + threadId → método protocolar exacto; entrada desconocida/vacía → error sin RPC.
test('conversation actions produce only the confirmed app-server requests', () => {
  assert.deepEqual(createConversationActionRequest('archive', 'thread-a'), {
    method: 'thread/archive', params: { threadId: 'thread-a' },
  });
  assert.deepEqual(createConversationActionRequest('delete', 'thread-b'), {
    method: 'thread/delete', params: { threadId: 'thread-b' },
  });
  assert.deepEqual(createConversationActionRequest('close', 'thread-c'), {
    method: 'thread/unsubscribe', params: { threadId: 'thread-c' },
  });
  assert.throws(() => createConversationActionRequest('purge-files', 'thread-a'), /unsupported conversation action/);
  assert.throws(() => createConversationActionRequest('delete', '  '), /threadId is required/);
});

// Objetivo: interrumpir el turno activo y esperar su finalización antes de liberar la suscripción.
test('closing an active conversation waits for confirmed interruption', async () => {
  const { interruptConversationBeforeClose } = require('../../src/codex-web/conversation-actions/hold.js');
  const calls = [];
  const snapshots = [{ status: 'inProgress', id: 'turn-1' }, { status: 'inProgress', id: 'turn-1' }, { status: 'interrupted', id: 'turn-1' }];
  await interruptConversationBeforeClose({ threadId: 'thread-a', rpc: async (method, params) => {
    calls.push({ method, params });
    if (method === 'thread/turns/list') return { data: [snapshots.shift()] };
    return {};
  }, delay: async () => {}, isCurrent: () => true });
  assert.deepEqual(calls.map(call => call.method), ['thread/turns/list', 'turn/interrupt', 'thread/turns/list', 'thread/turns/list']);
  assert.deepEqual(calls[1].params, { threadId: 'thread-a', turnId: 'turn-1' });
});

// Objetivo: no liberar la sesión cuando el daemon rechaza la interrupción o cambia el turno.
test('closing stops on interrupt failure or a replacement active turn', async () => {
  const { interruptConversationBeforeClose } = require('../../src/codex-web/conversation-actions/hold.js');
  const states = [{ id: 'old', status: 'inProgress' }, { id: 'new', status: 'inProgress' }];
  await assert.rejects(interruptConversationBeforeClose({ threadId: 't', rpc: async method => method === 'thread/turns/list' ? { data: [states.shift()] } : {}, delay: async () => {}, isCurrent: () => true }), /turno.*cambió/i);
  await assert.rejects(interruptConversationBeforeClose({ threadId: 't', rpc: async method => { if (method === 'turn/interrupt') throw new Error('rechazado'); return { data: [{ id: 'x', status: 'inProgress' }] }; }, delay: async () => {}, isCurrent: () => true }), /rechazado/);
});

// Objetivo: una acción sobre un padre se bloquea si cualquier descendiente conocido sigue activo.
// Diagrama: raíz → hijo → nieto activo ⇒ bloqueado; una sesión activa ajena no bloquea el árbol.
test('active descendants block the conversation root without affecting unrelated threads', () => {
  const threads = [
    { id: 'root' },
    { id: 'child', parentThreadId: 'root' },
    { id: 'grandchild', parentThreadId: 'child' },
    { id: 'other', parentThreadId: null },
  ];
  assert.equal(hasActiveConversationDescendant('root', threads, (id) => id === 'grandchild'), true);
  assert.equal(hasActiveConversationDescendant('root', threads, (id) => id === 'other'), false);
  assert.equal(hasActiveConversationDescendant('', threads, () => false), true, 'unknown root fails closed');
});

// Objetivo: la autorización no depende de filas visibles y falla cerrada si una página del inventario falta.
// Diagrama: root → pages(cursores) → descendants completos; cursor repetido, respuesta rota o límite → bloquear.
test('descendant inventory follows every page and fails closed on incomplete pagination', async () => {
  const calls = [];
  const children = await collectConversationDescendants('root', async (ancestorId, cursor) => {
    calls.push([ancestorId, cursor]);
    return cursor
      ? { data: [{ id: 'hidden-active', parentThreadId: 'root', status: { type: 'active' } }], nextCursor: null }
      : { data: [{ id: 'child', parentThreadId: 'root', status: { type: 'idle' } }], nextCursor: 'page-2' };
  });
  assert.equal(children.some((thread) => thread.id === 'hidden-active'), true);
  assert.deepEqual(calls, [['root', null], ['root', 'page-2']]);
  await assert.rejects(collectConversationDescendants('root', async () => ({ nextCursor: null })), /incomplete/);
  await assert.rejects(collectConversationDescendants('root', async () => ({ data: [], nextCursor: 'same' }), { maxPages: 2 }), /pagination/);
});

// Objetivo: no omitir descendientes archivados de la cascada ni confiar en un filtro que no devuelve ambas categorías.
// Diagrama: root archived ∈ {false,true}; children false ∪ true → árbol; raíz ausente o ID duplicado → bloquear.
test('complete inventory reads archived and unarchived roots and descendants', async () => {
  const requests = [];
  const tree = await collectConversationInventory('root', async (params) => {
    requests.push(params);
    if ('includedThreadIds' in params) return params.archived
      ? { data: [] }
      : { data: [{ id: 'root', status: { type: 'idle' }, archived: false }] };
    if (params.archived) return { data: [{ id: 'archived-child', parentThreadId: 'root', status: { type: 'idle' } }] };
    return { data: [{ id: 'open-child', parentThreadId: 'root', status: { type: 'idle' } }] };
  });
  assert.deepEqual(tree.map((thread) => thread.id), ['root', 'open-child', 'archived-child']);
  assert.equal(requests.filter((params) => params.archived === true).length, 2);
  assert.equal(requests.filter((params) => params.archived === false).length, 2);
  await assert.rejects(collectConversationInventory('root', async (params) =>
    'includedThreadIds' in params ? (params.archived ? { data: [] } : { data: [{ id: 'root' }] }) : { data: [{ id: 'child' }] }), /overlap/);
  await assert.rejects(collectConversationInventory('root', async (params) =>
    'includedThreadIds' in params
      ? { data: params.archived ? [] : [{ id: 'root' }], nextCursor: params.archived ? null : 'unexpected' }
      : { data: [] }), /unexpected cursor/);
});

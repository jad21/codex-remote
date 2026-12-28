const test = require('node:test');
const assert = require('node:assert/strict');
const plan = require('../../src/codex-web/composer/implement-plan/model.cjs');

test('retiene el código y los enlaces originales para distinguir revisiones', () => {
  // Criterio: el plan autorizado conserva cada carácter significativo de su contenido.
  // A[plan original] --> B[identidad íntegra] --> C[detecta revisión]
  const body = 'Paso `x`: [documento](https://example.org/a)\n```js\nconst v = 1;\n```';
  const first = plan.latestCompletePlan([{ role: 'assistant', content: `<proposed_plan>${body}</proposed_plan>` }]);
  const second = plan.latestCompletePlan([{ role: 'assistant', content: `<proposed_plan>${body.replace('v = 1', 'v = 2')}</proposed_plan>` }]);
  assert.equal(first.text, body);
  assert.notEqual(first.text, second.text);
});

test('acepta el elemento final de plan sin reconstruir sus fragmentos', () => {
  // Criterio: el elemento final del daemon conserva identidad y texto definitivos.
  // A[item completado] --> B[plan íntegro y vigente]
  assert.deepEqual(plan.latestCompletePlan([{ role: 'plan', content: 'Plan final `x`', threadId: 't', turnId: 'u', itemId: 'i' }]),
    { text: 'Plan final `x`', threadId: 't', turnId: 'u', itemId: 'i' });
});

test('compactación exige elemento y final de turno correlacionados, no solo ACK', async () => {
  // Criterio: el ACK no autoriza implementar antes de terminar la compactación correcta.
  // A[RPC] --> B[turno] --> C[item compactado] --> D[turno completado]
  const coordinator = plan.createCompactionCoordinator(async () => ({}), { timeoutMs: 1000 });
  let finished = false;
  const operation = coordinator.start('t').then(() => { finished = true; });
  await Promise.resolve();
  assert.equal(finished, false);
  coordinator.notify('turn/started', { threadId: 't', turn: { id: 'u' } });
  coordinator.notify('item/completed', { threadId: 't', turnId: 'u', item: { type: 'contextCompaction' } });
  assert.equal(finished, false);
  coordinator.notify('turn/completed', { threadId: 't', turn: { id: 'u', status: 'completed' } });
  await operation;
  assert.equal(finished, true);
});

test('compactación rechaza turnos concurrentes ambiguos', async () => {
  // Criterio: jamás se atribuye un turno concurrente sin evidencia suficiente.
  // A[dos turnos] --> B[identidad incierta] --> C[error]
  const coordinator = plan.createCompactionCoordinator(async () => ({}), { timeoutMs: 1000 });
  const operation = coordinator.start('t');
  coordinator.notify('turn/started', { threadId: 't', turn: { id: 'u' } });
  coordinator.notify('turn/started', { threadId: 't', turn: { id: 'v' } });
  await assert.rejects(operation, /ambigu/);
});

test('una desconexión conserva el intento incierto al reconstruir el coordinador', async () => {
  // Criterio: recargar no habilita otro RPC mientras el resultado anterior sea incierto.
  // A[inicio] --> B[desconexión] --> C[recarga] --> D[bloqueo]
  const data = new Map();
  const before = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  try {
    const first = plan.createCompactionCoordinator(async () => ({}));
    const operation = first.start('t');
    first.notify('connection/lost', {});
    await assert.rejects(operation, /incierto/);
    const next = plan.createCompactionCoordinator(async () => ({}));
    assert.equal(next.isBusy('t'), true);
    await assert.rejects(next.start('t'), /incierto/);
  } finally { globalThis.sessionStorage = before; }
});

test('reconcilia una compactación terminada mediante el turno real del daemon', async () => {
  // Criterio: solo la evidencia persistida del mismo turno permite liberar el bloqueo.
  // A[turno identificado] --> B[desconexión] --> C[lectura] --> D[confirmación]
  const data = new Map();
  const before = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  try {
    const first = plan.createCompactionCoordinator(async () => ({}));
    const operation = first.start('t');
    first.notify('turn/started', { threadId: 't', turn: { id: 'u' } });
    first.notify('connection/lost', {});
    await assert.rejects(operation, /incierto/);
    const next = plan.createCompactionCoordinator(async () => ({ thread: { turns: [
      { id: 'u', status: 'completed', items: [{ type: 'contextCompaction' }] },
    ] } }));
    assert.equal(await next.reconcile('t'), true);
    assert.equal(next.isBusy('t'), false);
  } finally { globalThis.sessionStorage = before; }
});

test('no libera el bloqueo si el turno registrado terminó sin item contextCompaction', async () => {
  // Criterio: turno completado sin evidencia de compactación conserva la protección.
  // A[turno registrado] --> B[completed sin item] --> C[bloqueado]
  const data = new Map();
  const before = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  try {
    const first = plan.createCompactionCoordinator(async () => ({}));
    const operation = first.start('t');
    first.notify('turn/started', { threadId: 't', turn: { id: 'u' } });
    first.notify('connection/lost', {});
    await assert.rejects(operation, /incierto/);
    const next = plan.createCompactionCoordinator(async () => ({ thread: { turns: [
      { id: 'u', status: 'completed', items: [{ type: 'agentMessage', text: 'Turno finalizado' }] },
    ] } }));
    assert.equal(await next.reconcile('t'), false);
    assert.equal(next.isBusy('t'), true);
  } finally { globalThis.sessionStorage = before; }
});

test('reconcilia tras reconectar si el evento de inicio se perdió y solo hay un turno nuevo compacto', async () => {
  // Criterio: la lectura del hilo desempata solo una única compactación posterior al baseline.
  // A[baseline] --> B[reconexión] --> C[un turno nuevo compacto] --> D[liberar]
  const data = new Map();
  const before = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  try {
    const first = plan.createCompactionCoordinator(async () => ({}), { getThread: () => ({ turns: [{ id: 'old' }] }) });
    const operation = first.start('t');
    first.notify('connection/lost', {});
    await assert.rejects(operation, /incierto/);
    const next = plan.createCompactionCoordinator(async () => ({ thread: { turns: [
      { id: 'old', status: 'completed', items: [] },
      { id: 'new', status: 'completed', items: [{ type: 'contextCompaction' }] },
    ] } }));
    assert.equal(await next.reconcile('t'), true);
    assert.equal(next.isBusy('t'), false);
  } finally { globalThis.sessionStorage = before; }
});

test('only the latest assistant message with a closed proposed plan is ready', () => {
  // Criterio: un plan completo formal solo queda listo si el último mensaje del asistente lo contiene.
  //   A[historial] --> L[último mensaje]
  //   L -->|assistant + proposed_plan cerrado y con contenido| R[listo]
  //   L -->|usuario/pregunta/sin cierre| H[oculto]
  const messages = [
    { role: 'assistant', content: '<proposed_plan>Plan completo anterior</proposed_plan>' },
    { role: 'assistant', content: '¿Quieres confirmar el alcance de este plan?' },
  ];
  assert.equal(plan.latestCompletePlan(messages), null);
  assert.deepEqual(plan.latestCompletePlan([{ role: 'assistant', content: '<proposed_plan>Plan aprobado con pasos</proposed_plan>' }]), {
    text: 'Plan aprobado con pasos',
  });
  assert.equal(plan.latestCompletePlan([{ role: 'assistant', content: '<proposed_plan>Plan a medio escribir' }]), null);
  assert.equal(plan.latestCompletePlan([{ role: 'user', content: '<proposed_plan>No es una sugerencia de Codex</proposed_plan>' }]), null);
});

test('later complete plan replaces the prior version while quoted examples do not activate the shortcut', () => {
  // Criterio: revisiones completas sustituyen la versión previa; ejemplos citados/incompletos no habilitan.
  //   P1[plan vigente] --> P2[nuevo plan completo]
  //   P2 --> C[usar solo P2]
  //   Q[código o cita] --> H[ocultar]
  const result = plan.latestCompletePlan([
    { role: 'assistant', content: '<proposed_plan>Primera versión</proposed_plan>' },
    { role: 'assistant', content: '<proposed_plan>Segunda versión revisada</proposed_plan>' },
  ]);
  assert.deepEqual(result, { text: 'Segunda versión revisada' });
  assert.equal(plan.latestCompletePlan([{ role: 'assistant', content: '```xml\n<proposed_plan>Ejemplo</proposed_plan>\n```' }]), null);
  assert.equal(plan.latestCompletePlan([{ role: 'assistant', content: '> <proposed_plan>Cita</proposed_plan>' }]), null);
  assert.equal(plan.latestCompletePlan([{ role: 'assistant', content: '<proposed_plan>Anterior</proposed_plan>\n<proposed_plan>Nuevo incompleto' }]), null);
});

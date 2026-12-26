const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const CodexQueue = require('../../src/codex-web/queue/model.cjs');

function setup(rpc) {
  const list = { replaceChildren() {}, append() {}, querySelector() { return null; } };
  const region = { hidden: true };
  const document = {
    getElementById(id) { return ({ 'message-queue': region, 'message-queue-list': list })[id] || null; },
    createElement() { return { dataset: {}, append() {}, setAttribute() {}, addEventListener() {}, className: '', textContent: '' }; },
    createElementNS() { return { append() {}, setAttribute() {} }; },
  };
  const context = { document, CodexQueue, crypto: { randomUUID: () => 'client-new' }, CSS: { escape: (value) => value } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/queue/widget.js'), 'utf8'), context);
  const notices = [];
  const widget = context.createQueueWidget({ rpc, getThreadId: () => 'thread-1', isReadOnly: () => false,
    isReady: () => true, getDraft: () => 'draft', getAttachments: () => [], clearDraft() {}, clearAttachments() {},
    showNotice: (notice) => notices.push(notice) });
  widget.select('thread-1');
  return { widget, notices, list, region };
}

const item = () => ({ id: 'q1', input: [{ type: 'text', text: 'viejo' }, { type: 'localImage', path: '/tmp/a.png' }],
  clientUserMessageId: 'client-1', responsesapiClientMetadata: { source: 'fixture' } });

test('la cola vacía se oculta sin ocultar errores de consulta', async () => {
  // Objetivo: no ocupar espacio si no hay mensajes y mantener visibles los errores reales.
  // ```mermaid
  // flowchart LR
  //   Q[consulta] -->|vacía| H[ocultar]
  //   Q -->|error| E[mostrar error]
  // ```
  const empty = setup(async () => ({ data: [], nextCursor: null }));
  await empty.widget.refresh();
  assert.equal(empty.region.hidden, true);
  const failed = setup(async () => { throw new Error('sin conexión'); });
  await failed.widget.refresh();
  assert.equal(failed.region.hidden, false);
});

test('editar envía update por identidad, conservando adjuntos, id cliente y metadata', async () => {
  // Objetivo: aplicar el texto editado al elemento exacto y conservar todo dato que no se editó.
  // ```mermaid
  // flowchart LR
  //   E[editar q1] --> F[refrescar y comparar baseline]
  //   F -->|igual| U[queue/update con input+metadata preservados]
  //   U --> A[ACK de q1 y recarga]
  //   F -->|cambió| C[conflicto sin sobrescritura]
  // ```
  const calls = [];
  const rpc = async (method, params) => {
    calls.push([method, params]);
    if (method === 'thread/queue/list') return { data: [item()], nextCursor: null };
    if (method === 'thread/queue/update') return { queuedSubmission: { ...item(), input: params.input } };
    throw new Error(`unexpected ${method}`);
  };
  const { widget } = setup(rpc);
  await widget.refresh();
  widget.edit('q1');
  const saved = await widget.saveEdit('q1');
  assert.equal(saved, true);
  const [, params] = calls.find(([method]) => method === 'thread/queue/update');
  assert.equal(params.threadId, 'thread-1');
  assert.equal(params.queuedSubmissionId, 'q1');
  assert.equal(params.input[0].text, 'viejo');
  assert.deepEqual(params.input[1], { type: 'localImage', path: '/tmp/a.png' });
  assert.deepEqual(params.responsesapiClientMetadata, { source: 'fixture' });
});

test('no sobrescribe una edición si el elemento cambió antes de guardar', async () => {
  // Objetivo: conservar la edición local y declarar conflicto si el snapshot del daemon ya difiere.
  // ```mermaid
  // flowchart LR
  //   E[abrir editor con v1] --> S[servidor publica v2]
  //   S --> C[comparar snapshot]
  //   C -->|distinto| K[no llamar update, conservar cambios]
  // ```
  let listCalls = 0; const methods = [];
  const rpc = async (method) => {
    methods.push(method);
    if (method === 'thread/queue/list') {
      listCalls += 1;
      return { data: [{ ...item(), input: [{ type: 'text', text: listCalls < 3 ? 'viejo' : 'cambio externo' }] }], nextCursor: null };
    }
    throw new Error(`unexpected ${method}`);
  };
  const { widget, notices } = setup(rpc);
  await widget.refresh();
  widget.edit('q1');
  assert.equal(await widget.saveEdit('q1'), false);
  assert.equal(methods.includes('thread/queue/update'), false);
  assert.match(notices.join(' '), /servidor/i);
});

test('Enviar ahora apunta solo al id y evita solicitudes simultáneas duplicadas', async () => {
  // Objetivo: iniciar una sola acción sobre el elemento escogido y actualizar tras ACK real.
  // ```mermaid
  // flowchart LR
  //   A[primer click q1] --> P[pending q1]
  //   P -->|segundo click| X[sin segunda petición]
  //   P -->|ACK turno| R[refresh cola]
  // ```
  let release; const methods = []; const notices = [];
  const rpc = (method, params) => {
    methods.push([method, params]);
    if (method === 'thread/queue/list') return Promise.resolve({ data: [item()], nextCursor: null });
    if (method === 'thread/queue/start') return new Promise((resolve) => { release = () => resolve({ turn: { id: 'turn-1' } }); });
    throw new Error(`unexpected ${method}`);
  };
  const state = setup(rpc);
  await state.widget.refresh();
  const first = state.widget.sendNow('q1');
  const second = await state.widget.sendNow('q1');
  assert.equal(second, false);
  release();
  assert.equal(await first, true);
  const starts = methods.filter(([method]) => method === 'thread/queue/start');
  assert.equal(starts.length, 1);
  assert.deepEqual(starts[0][1], { threadId: 'thread-1', queuedSubmissionId: 'q1' });
  assert.match(state.notices.join(' '), /turn-1/);
});

test('error o deleted=false conserva el elemento y no afirma cancelación', async () => {
  // Objetivo: conservar la cola si el daemon no confirma el borrado exacto.
  // ```mermaid
  // flowchart LR
  //   D[delete q1] -->|false/error| K[refresh, conservar estado]
  //   K --> N[aviso sin afirmar cancelación]
  // ```
  const methods = [];
  const rpc = async (method, params) => {
    methods.push([method, params]);
    if (method === 'thread/queue/list') return { data: [item()], nextCursor: null };
    if (method === 'thread/queue/delete') return { deleted: false };
    throw new Error(`unexpected ${method}`);
  };
  const { widget, notices } = setup(rpc);
  await widget.refresh();
  assert.equal(await widget.deleteItem('q1'), false);
  assert.equal(methods.filter(([method]) => method === 'thread/queue/delete').length, 1);
  assert.deepEqual(methods.find(([method]) => method === 'thread/queue/delete')[1], { threadId: 'thread-1', queuedSubmissionId: 'q1' });
  assert.match(notices.join(' '), /no confirmó/i);
});

test('una respuesta tardía de otro hilo no cambia la selección ni permite enviar allí', async () => {
  // Objetivo: mantener cada respuesta y operación ligada al hilo de origen aunque cambie la selección.
  // ```mermaid
  // flowchart LR
  //   A[iniciar q1 en hilo A] --> P[respuesta pendiente]
  //   P --> B[cambiar selección a hilo B]
  //   B --> X[no iniciar q1 en B]
  //   P -->|ACK tardío| K[refrescar solo la selección vigente]
  // ```
  let resolveStart;
  const methods = [];
  const rpc = (method, params) => {
    methods.push([method, params]);
    if (method === 'thread/queue/list') return Promise.resolve({ data: params.threadId === 'thread-1' ? [item()] : [], nextCursor: null });
    if (method === 'thread/queue/start') return new Promise((resolve) => { resolveStart = () => resolve({ turn: { id: 'turn-a' } }); });
    throw new Error(`unexpected ${method}`);
  };
  let selected = 'thread-1';
  const state = setup(rpc);
  await state.widget.refresh();
  const first = state.widget.sendNow('q1');
  selected = 'thread-2';
  state.widget.select('thread-2');
  await state.widget.refresh();
  assert.equal(await state.widget.sendNow('q1'), false);
  resolveStart();
  assert.equal(await first, true);
  const starts = methods.filter(([method]) => method === 'thread/queue/start');
  assert.equal(starts.length, 1);
  assert.equal(starts[0][1].threadId, 'thread-1');
  assert.equal(state.notices.length, 0);
});

test('Guardar bloquea duplicados incluso mientras verifica el snapshot del daemon', async () => {
  // Objetivo: impedir dos updates si se pulsa Guardar repetidamente durante la lectura previa.
  // ```mermaid
  // flowchart LR
  //   C[primer Guardar] --> P[pending antes de refrescar]
  //   P -->|segundo Guardar| X[rechazar duplicado]
  //   P -->|baseline igual| U[un solo update]
  // ```
  let releaseUpdate; const updates = [];
  const rpc = (method, params) => {
    if (method === 'thread/queue/list') return Promise.resolve({ data: [item()], nextCursor: null });
    if (method === 'thread/queue/update') {
      updates.push(params);
      return new Promise((resolve) => { releaseUpdate = () => resolve({ queuedSubmission: { ...item(), input: params.input } }); });
    }
    throw new Error(`unexpected ${method}`);
  };
  const { widget } = setup(rpc);
  await widget.refresh();
  widget.edit('q1');
  const first = widget.saveEdit('q1');
  assert.equal(await widget.saveEdit('q1'), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(updates.length, 1);
  releaseUpdate();
  assert.equal(await first, true);
});

test('si el daemon rechaza Enviar ahora, se conserva el item y no hay reintento automático', async () => {
  // Objetivo: convertir un rechazo del inicio en estado incierto explícito, sin eliminar ni reenviar.
  // ```mermaid
  // flowchart LR
  //   S[thread/queue/start q1] -->|rechazo| N[aviso de no confirmación]
  //   N --> L[refresh conserva q1]
  //   L --> X[ningún segundo start]
  // ```
  const methods = [];
  const rpc = async (method, params) => {
    methods.push([method, params]);
    if (method === 'thread/queue/list') return { data: [item()], nextCursor: null };
    if (method === 'thread/queue/start') throw new Error('thread busy');
    throw new Error(`unexpected ${method}`);
  };
  const { widget, notices } = setup(rpc);
  await widget.refresh();
  assert.equal(await widget.sendNow('q1'), false);
  assert.equal(methods.filter(([method]) => method === 'thread/queue/start').length, 1);
  assert.equal(methods.at(-1)[0], 'thread/queue/list');
  assert.match(notices.join(' '), /no se reintentó/i);
});

test('no limpia un texto idéntico si cambió su revisión durante el ACK de cola', async () => {
  // Objetivo: distinguir el snapshot enviado de una reescritura idéntica realizada antes del ACK.
  // ```mermaid
  // flowchart LR
  //   S[texto T, revisión 4] --> Q[queue/add pendiente]
  //   Q --> W[usuario reescribe T, revisión 5]
  //   W -->|ACK tardío| K[conservar el borrador nuevo]
  // ```
  let revision = 4; let releaseAdd; let clears = 0;
  const rpc = (method) => {
    if (method === 'thread/queue/list') return Promise.resolve({ data: [], nextCursor: null });
    if (method === 'thread/queue/add') return new Promise((resolve) => { releaseAdd = () => resolve({}); });
    throw new Error(`unexpected ${method}`);
  };
  const context = { document: { getElementById: () => null }, CodexQueue, crypto: { randomUUID: () => 'fixture' } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/queue/widget.js'), 'utf8'), context);
  const widget = context.createQueueWidget({ rpc, getThreadId: () => 'thread-1', getComposerKey: () => 'thread-1:1',
    getDraftRevision: () => revision, isReadOnly: () => false, isReady: () => true, getDraft: () => 'texto igual',
    getAttachments: () => [], clearDraft: () => { clears += 1; }, clearAttachments() {}, showNotice() {} });
  widget.select('thread-1');
  await widget.refresh();
  const pending = widget.enqueue({ threadId: 'thread-1', input: [{ type: 'text', text: 'texto igual' }],
    draftText: 'texto igual', draftRevision: 4, composerKey: 'thread-1:1', attachments: [] });
  revision = 5;
  releaseAdd();
  assert.equal(await pending, true);
  assert.equal(clears, 0);
});

test('no limpia el borrador al volver a seleccionar el mismo hilo con otra composerKey', async () => {
  // Objetivo: proteger borradores cuando la selección regresa al hilo pero crea una clave de compositor nueva.
  // ```mermaid
  // flowchart LR
  //   A[cola desde key 1] --> B[cambiar a otro hilo]
  //   B --> C[volver al hilo con key 3]
  //   C -->|ACK| K[no limpiar key 3]
  // ```
  let currentKey = 'thread-1:1'; let releaseAdd; let clears = 0;
  const rpc = (method) => {
    if (method === 'thread/queue/list') return Promise.resolve({ data: [], nextCursor: null });
    if (method === 'thread/queue/add') return new Promise((resolve) => { releaseAdd = () => resolve({}); });
    throw new Error(`unexpected ${method}`);
  };
  const context = { document: { getElementById: () => null }, CodexQueue, crypto: { randomUUID: () => 'fixture' } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/queue/widget.js'), 'utf8'), context);
  const widget = context.createQueueWidget({ rpc, getThreadId: () => 'thread-1', getComposerKey: () => currentKey,
    getDraftRevision: () => 7, isReadOnly: () => false, isReady: () => true, getDraft: () => 'mismo texto',
    getAttachments: () => [], clearDraft: () => { clears += 1; }, clearAttachments() {}, showNotice() {} });
  widget.select('thread-1');
  await widget.refresh();
  const pending = widget.enqueue({ threadId: 'thread-1', input: [{ type: 'text', text: 'mismo texto' }],
    draftText: 'mismo texto', draftRevision: 7, composerKey: 'thread-1:1', attachments: [] });
  currentKey = 'thread-1:3';
  releaseAdd();
  assert.equal(await pending, true);
  assert.equal(clears, 0);
});

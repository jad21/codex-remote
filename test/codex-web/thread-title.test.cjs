const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeThreadNameUpdate, selectedThreadTitle, threadTitlePresentation, resolveSelectedThreadTitle, threadDisplayTitle } = require('../../src/codex-web/threads/title.cjs');

test('valid title updates identify selected conversations without coupling to sidebar mode', () => {
  // Objetivo: un evento del daemon afecta solo el hilo identificado y el encabezado seleccionado.
  // ```mermaid
  // flowchart LR
  //   E[evento válido] --> I[threadId y name]
  //   I -->|id seleccionado| H[actualizar encabezado]
  //   I -->|otro id| M[actualizar metadatos solamente]
  // ```
  const event = normalizeThreadNameUpdate('thread/name/updated', {
    threadId: 'child-1', name: 'Nuevo título',
  });
  assert.deepEqual(event, { threadId: 'child-1', name: 'Nuevo título' });
  assert.equal(selectedThreadTitle(event, 'child-1'), 'Nuevo título');
  assert.equal(selectedThreadTitle(event, 'parent'), null);
});

test('invalid and incomplete name events preserve the previous title', () => {
  // Objetivo: datos ausentes, vacíos o de otro método no borran ni renombran sesiones.
  // ```mermaid
  // flowchart LR
  //   E[evento] --> V{método, id y nombre válidos?}
  //   V -->|no| P[preservar título]
  //   V -->|sí| U[aplicar nombre]
  // ```
  for (const params of [null, {}, { threadId: 'p' }, { threadId: 'p', name: '' },
    { threadId: '', name: 'New' }, { threadId: 'p', name: '   ' }]) {
    assert.equal(normalizeThreadNameUpdate('thread/name/updated', params), null);
  }
  assert.equal(normalizeThreadNameUpdate('thread/name/changed', { threadId: 'p', name: 'New' }),
    null, 'wrong method must be ignored');
});

test('subagent names reuse valid title updates and preserve role metadata', () => {
  // Objetivo: un cambio de nombre de hijo actualiza su fila sin alterar rol ni parentesco.
  // ```mermaid
  // flowchart LR
  //   U[nombre nuevo] --> C[registro del hijo]
  //   C -->|rol y parent intactos| R[fila renderizada]
  // ```
  const event = normalizeThreadNameUpdate('thread/name/updated', { threadId: 'c', name: 'Indexación' });
  const child = { id: 'c', name: 'Antes', parentThreadId: 'p', agentRole: 'researcher' };
  const next = { ...child, name: event.name };
  assert.deepEqual(next, { id: 'c', name: 'Indexación', parentThreadId: 'p', agentRole: 'researcher' });
});

test('selected titles expose a stable browser title and safe fallback', () => {
  // Objetivo: la pestaña refleja el nombre disponible y nunca inventa un título vacío.
  // ```mermaid
  // flowchart LR
  //   N[nombre seleccionado] --> P[presentación completa]
  //   E[nombre ausente o vacío] --> F[respaldo claro]
  // ```
  assert.deepEqual(threadTitlePresentation('Análisis extenso'), {
    full: 'Análisis extenso', fallback: false,
  });
  assert.deepEqual(threadTitlePresentation('   '), { full: 'Nueva conversación', fallback: true });
  assert.deepEqual(threadTitlePresentation(null), { full: 'Nueva conversación', fallback: true });
});

test('asynchronous title resolution accepts only the currently selected conversation', () => {
  // Objetivo: un hilo no cacheado puede resolver su nombre real sin restaurar uno anterior.
  // ```mermaid
  // flowchart LR
  //   L[carga tardía de hilo] --> I{coincide selección actual?}
  //   I -->|sí| N[nombre o respaldo]
  //   I -->|no| X[descartar resultado obsoleto]
  // ```
  assert.equal(resolveSelectedThreadTitle('child', 'Revisión', 'child'), 'Revisión');
  assert.equal(resolveSelectedThreadTitle('child', null, 'child'), 'Nueva conversación');
  assert.equal(resolveSelectedThreadTitle('parent', 'Anterior', 'child'), null);
});

// Objetivo: identificar subagentes localmente sin título, usando nombre real disponible y sin renombrar remotamente.
// ```mermaid
// flowchart TD
//   A[Subagente seleccionado] --> B{¿Tiene título?}
//   B -->|sí| T[Título existente]
//   B -->|no| C{¿Tiene nombre real?}
//   C -->|sí| N[Nombre real local]
//   C -->|no| F[Subagente, fallback claro]
// ```
test('usa el nombre real como título local de subagente si falta título', () => {
  assert.equal(threadDisplayTitle({name: 'Exploradora', parentThreadId: 'parent'}), 'Exploradora');
  assert.equal(threadDisplayTitle({name: '   ', agentNickname: 'worker-2', parentThreadId: 'parent'}), 'worker-2');
  assert.equal(threadDisplayTitle({parentThreadId: 'parent'}), 'Subagente');
  assert.equal(threadDisplayTitle({name: 'Sesión titular'}), 'Sesión titular');
  assert.equal(threadDisplayTitle({}), null);
});

test('prefiere el path canónico del agente y nunca confunde la ruta del historial', () => {
  // Objetivo: mostrar el identificador del agente, no el archivo local de su conversación.
  // Flujo: source.thread_spawn.agent_path → título; path del historial → ignorar.
  const child = {name:'Investigación',parentThreadId:'parent',agentNickname:'worker',path:'/tmp/history.jsonl',
    source:{subAgent:{thread_spawn:{agent_path:'/root/research'}}}};
  assert.equal(threadDisplayTitle(child), '/root/research');
  assert.equal(threadDisplayTitle({parentThreadId:'parent',agentNickname:'worker',path:'/tmp/history.jsonl'}), 'worker');
});

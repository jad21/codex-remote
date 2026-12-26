const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeThreadNameUpdate, selectedThreadTitle, threadTitlePresentation, resolveSelectedThreadTitle, threadDisplayTitle,
  normalizeThreadRename, threadRenameEligibility, threadRenameRequest, threadRenameResult } = require('../../src/codex-web/threads/title.cjs');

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

test('rename contracts trim Unicode names and reject empty or ineligible sessions', () => {
  // Objetivo: solo una sesión principal identificada, lista y editable puede producir una petición válida.
  // ```mermaid
  // flowchart LR
  //   C[contexto seleccionado] --> E{principal, id y conexión listos?}
  //   E -->|no| B[bloquear edición]
  //   E -->|sí| N[recortar nombre Unicode]
  //   N --> V{no vacío?}
  //   V -->|no| B
  //   V -->|sí| R[thread/name/set con id y nombre]
  // ```
  assert.equal(normalizeThreadRename('  Café 🧉  '), 'Café 🧉');
  assert.equal(normalizeThreadRename(' \n\t '), null);
  assert.equal(normalizeThreadRename(null), null);
  assert.equal(threadRenameEligibility({threadId:'main',isReadOnly:false,isReady:true}), true);
  for (const context of [
    {threadId:null,isReadOnly:false,isReady:true},
    {threadId:'child',isReadOnly:true,isReady:true},
    {threadId:'main',isReadOnly:false,isReady:false},
  ]) assert.equal(threadRenameEligibility(context), false);
  assert.deepEqual(threadRenameRequest({threadId:'main',selectedThreadId:'main',name:'  Revisión 🧪  ',isReadOnly:false,isReady:true}),
    {threadId:'main',name:'Revisión 🧪'});
  assert.equal(threadRenameRequest({threadId:'old',selectedThreadId:'new',name:'Nuevo',isReadOnly:false,isReady:true}), null);
});

test('rename results remain bound to their original selected thread and reject conflicting names', () => {
  // Objetivo: una respuesta tardía jamás se atribuye a otra conversación y la notificación confirmada manda.
  // ```mermaid
  // flowchart LR
  //   A[respuesta o notificación] --> I{mismo id vigente?}
  //   I -->|no| D[descartar como obsoleta]
  //   I -->|sí y nombre válido| U[aceptar título confirmado]
  //   I -->|nombre inválido| D
  // ```
  assert.equal(threadRenameResult({requestThreadId:'a',selectedThreadId:'b',name:'A nuevo'}), null);
  assert.equal(threadRenameResult({requestThreadId:'a',selectedThreadId:'a',name:'  Nuevo 🧪  '}), 'Nuevo 🧪');
  assert.equal(threadRenameResult({requestThreadId:'a',selectedThreadId:'a',name:'  '}), null);
});

test('read titles apply only for the same selection revision with a valid daemon name',()=>{
  // Objetivo: descartar lecturas tardías si cambió el hilo o una notificación más reciente ya actualizó el título.
  // ```mermaid
  // flowchart LR
  //   R[thread/read con id y revisión] --> V{selección y versión aún iguales?}
  //   V -->|no| X[descartar lectura]
  //   V -->|sí, nombre válido| U[aplicar nombre real]
  //   V -->|sin nombre| P[preservar título anterior]
  // ```
  const { threadTitleReadResult }=require('../../src/codex-web/threads/title.cjs');
  assert.equal(threadTitleReadResult({requestThreadId:'a',selectedThreadId:'a',requestRevision:2,currentRevision:2,name:' Nuevo 🧪 '}),'Nuevo 🧪');
  assert.equal(threadTitleReadResult({requestThreadId:'a',selectedThreadId:'b',requestRevision:2,currentRevision:2,name:'Nuevo'}),null);
  assert.equal(threadTitleReadResult({requestThreadId:'a',selectedThreadId:'a',requestRevision:2,currentRevision:3,name:'Viejo'}),null);
  assert.equal(threadTitleReadResult({requestThreadId:'a',selectedThreadId:'a',requestRevision:2,currentRevision:2,name:' '}),null);
});

test('completed title tool events require an explicit successful target and stable dedupe identity', () => {
  // Objetivo: refrescar el título solo por un evento final exitoso del tool dirigido explícitamente a un hilo.
  // ```mermaid
  // flowchart TD
  //   E[item/completed] --> V{tipo, servidor y tool correctos?}
  //   V -->|no| X[ignorar]
  //   V -->|sí| S{status completado sin error e ID explícito?}
  //   S -->|no| X
  //   S -->|sí| R[devolver threadId y clave estable]
  // ```
  const { completedTitleToolTarget } = require('../../src/codex-web/threads/title.cjs');
  const good = { threadId:'child-1', turnId:'turn-2', item:{id:'item-3',type:'mcpToolCall',server:'codex_tui',tool:'set_thread_title',status:'completed'} };
  assert.deepEqual(completedTitleToolTarget('item/completed', good), {threadId:'child-1', eventKey:'child-1:turn-2:item-3'});
  assert.deepEqual(completedTitleToolTarget('item/completed', {...good, item:{...good.item,arguments:{threadId:'other-thread'}}}),
    {threadId:'other-thread',eventKey:'other-thread:turn-2:item-3'});
  assert.equal(completedTitleToolTarget('item/completed', {...good, item:{...good.item,arguments:{threadId:17}}}),null,
    'an invalid explicit tool destination is ambiguous and must fail closed');
  for (const [method, params] of [
    ['item/started', good],
    ['item/completed', {...good, threadId:''}],
    ['item/completed', {...good, item:{...good.item,status:'failed'}}],
    ['item/completed', {...good, item:{...good.item,error:'rejected'}}],
    ['item/completed', {...good, item:{...good.item,result:{error:'tool failed'}}}],
    ['item/completed', {...good, item:{...good.item,result:{isError:true}}}],
    ['item/completed', {...good, item:{...good.item,server:'other'}}],
    ['item/completed', {...good, item:{...good.item,tool:'other'}}],
    ['item/completed', {...good, item:{...good.item,id:undefined}}],
  ]) assert.equal(completedTitleToolTarget(method, params), null);
});

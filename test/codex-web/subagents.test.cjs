const test = require('node:test');
const assert = require('node:assert/strict');
const {
  directSubagents,
  createSubagentRegistry,
  formatSubagentLabel,
  subagentTogglePresentation,
  parentThreadToPrefetch,
} = require('../../src/codex-web/threads/subagents.cjs');

test('only confirmed direct children survive discovery and duplicate ids collapse', () => {
  // Objetivo: no inferir parentesco ni mostrar descendientes de otros padres.
  // ```mermaid
  // flowchart LR
  //   P[padre] --> C[hijo directo]
  //   X[otro padre] --> N[hijo ajeno]
  //   P --> G[nieto]
  // ```
  assert.deepEqual(directSubagents('parent', [
    { id: 'child', parentThreadId: 'parent', name: 'Worker' },
    { id: 'child', parentThreadId: 'parent', name: 'Worker latest' },
    { id: 'other', parentThreadId: 'elsewhere' },
    { id: 'grandchild', parentThreadId: 'child' },
    { id: 'missing-parent' },
    { parentThreadId: 'parent' },
  ]), [{ id: 'child', parentThreadId: 'parent', name: 'Worker latest' }]);
});

test('registry exhausts cursor pages and exposes empty only after full success', async () => {
  // Objetivo: esperar todas las páginas antes de declarar que no hay hijos.
  // ```mermaid
  // flowchart LR
  //   A[Primera página] -->|cursor| B[Última página]
  //   B --> C[ready: lista completa]
  // ```
  const calls = [];
  const registry = createSubagentRegistry(async (parentThreadId, cursor) => {
    calls.push([parentThreadId, cursor]);
    return cursor === null
      ? { data: [{ id: 'a', parentThreadId: 'p' }], nextCursor: 'next' }
      : { data: [{ id: 'b', parentThreadId: 'p' }], nextCursor: null };
  });
  const loading = registry.load('p');
  assert.equal(registry.get('p').status, 'loading');
  assert.equal(registry.get('p').children.length, 0);
  await loading;
  assert.deepEqual(calls, [['p', null], ['p', 'next']]);
  assert.equal(registry.get('p').status, 'ready');
  assert.deepEqual(registry.get('p').children.map((child) => child.id), ['a', 'b']);
});

test('invalid pagination or RPC errors become unavailable, never an empty result', async () => {
  // Objetivo: distinguir un fallo experimental de una consulta vacía válida.
  // ```mermaid
  // flowchart LR
  //   Q[consulta] -->|error o cursor repetido| U[unavailable]
  //   Q -->|página final vacía| E[ready sin hijos]
  // ```
  const rpcFailure = createSubagentRegistry(async () => { throw new Error('experimental filter unsupported'); });
  await rpcFailure.load('p');
  assert.equal(rpcFailure.get('p').status, 'unavailable');
  assert.match(rpcFailure.get('p').error, /experimental filter unsupported/);
  assert.deepEqual(rpcFailure.get('p').children, []);

  const repeatedCursor = createSubagentRegistry(async () => ({ data: [], nextCursor: 'same' }));
  await repeatedCursor.load('p');
  assert.equal(repeatedCursor.get('p').status, 'unavailable');
  assert.match(repeatedCursor.get('p').error, /cursor/);

  const empty = createSubagentRegistry(async () => ({ data: [], nextCursor: null }));
  await empty.load('p');
  assert.equal(empty.get('p').status, 'ready');
  assert.deepEqual(empty.get('p').children, []);
});

test('status events update known children and do not invent unknown children', async () => {
  // Objetivo: aplicar estados confirmados sin crear relaciones desde eventos aislados.
  // ```mermaid
  // flowchart LR
  //   E[evento de estado] -->|id conocido| U[actualizar fila]
  //   E -->|id desconocido| I[ignorar]
  // ```
  const registry = createSubagentRegistry(async () => ({
    data: [{ id: 'child', parentThreadId: 'p', status: { type: 'idle' } }], nextCursor: null,
  }));
  await registry.load('p');
  assert.equal(registry.updateStatus('child', { type: 'active', activeFlags: ['waitingOnApproval'] }), true);
  assert.equal(registry.get('p').children[0].status.activeFlags[0], 'waitingOnApproval');
  assert.equal(registry.updateStatus('unknown', { type: 'idle' }), false);
});

test('title updates affect a known child without changing its relation or role', async () => {
  // Objetivo: propagar títulos por id y conservar los demás metadatos confirmados.
  // ```mermaid
  // flowchart LR
  //   E[evento title/id] --> C[child existente]
  //   C --> U[solo name cambia]
  //   E -->|id desconocido| N[sin alta sintética]
  // ```
  const registry = createSubagentRegistry(async () => ({
    data: [{ id: 'child', parentThreadId: 'p', name: 'Antes', agentRole: 'researcher' }], nextCursor: null,
  }));
  await registry.load('p');
  assert.equal(registry.updateName('child', 'Después'), true);
  assert.deepEqual(registry.get('p').children[0], {
    id: 'child', parentThreadId: 'p', name: 'Después', agentRole: 'researcher',
  });
  assert.equal(registry.updateName('unknown', 'No añadir'), false);
  assert.equal(registry.updateName('child', '  '), false);
});

test('names and roles fall back without inventing agent metadata', () => {
  // Objetivo: mostrar solo metadatos existentes y un nombre neutral de respaldo.
  // ```mermaid
  // flowchart LR
  //   M[metadatos] -->|name/nickname disponible| L[etiqueta confirmada]
  //   M -->|ausente| F[Subagente]
  // ```
  assert.deepEqual(formatSubagentLabel({ name: 'Investigación', agentRole: 'researcher' }), {
    name: 'Investigación', role: 'researcher',
  });
  assert.deepEqual(formatSubagentLabel({ agentNickname: 'worker-2', agentRole: null }), {
    name: 'worker-2', role: '',
  });
  assert.deepEqual(formatSubagentLabel({ id: 'child' }), { name: 'Subagente', role: '' });
});

test('the subagent icon appears only when an agent is confirmed', () => {
  // Objetivo: ocultar el acceso sin evidencia de agentes y conservarlo para hijos conocidos.
  // ```mermaid
  // flowchart LR
  //   Q[consulta] -->|ningún hijo confirmado| H[ocultar]
  //   Q -->|hijo confirmado| V[mostrar]
  // ```
  assert.equal(subagentTogglePresentation({status:'ready',children:[]}).visible, false);
  for (const status of ['idle', 'loading', 'unavailable', 'ready']) {
    const result = subagentTogglePresentation({status,children:[]});
    assert.equal(result.visible, false);
    assert.equal(subagentTogglePresentation({status,children:[{id:'a'}]}).visible, true);
  }
  assert.equal(subagentTogglePresentation({status:'loading',children:[]}, {isChild:true}).visible, true);
  assert.match(subagentTogglePresentation({status:'unavailable',children:[{id:'a'}]}).ariaLabel, /reintentar/i);
});

test('a known child uses icon-only accessible control and preserves unread count', () => {
  // Objetivo: mostrar el acceso solo con agentes presentes y anunciar resultados no leídos.
  // ```mermaid
  // flowchart LR
  //   R[resultado hijo] --> B[badge parent]
  //   B --> A[aria-label con cantidad y navegación]
  // ```
  const result = subagentTogglePresentation({status:'ready',children:[{id:'a'}]}, {
    isChild:false, unreadCount:2,
  });
  assert.equal(result.visible, true);
  assert.equal(result.visibleText, '');
  assert.match(result.ariaLabel, /2 resultados sin leer/);
  const child = subagentTogglePresentation({status:'ready',children:[{id:'a'}]}, {isChild:true});
  assert.match(child.ariaLabel, /otros subagentes/i);
});

test('selection prefetches only its confirmed parent without opening or navigating children', () => {
  // Objetivo: descubrir la lista al seleccionar padre o hijo usando solo relación confirmada.
  // ```mermaid
  // flowchart LR
  //   S[selección] --> C{parentThreadId confirmado y clasificado?}
  //   C -->|sí| P[consultar listado de ese padre]
  //   C -->|pendiente| N[no consultar ni inferir]
  // ```
  assert.equal(parentThreadToPrefetch({threadId:'p', parentThreadId:'p', classificationPending:false}), 'p');
  assert.equal(parentThreadToPrefetch({threadId:'c', parentThreadId:'p', isChild:true, classificationPending:false}), 'p');
  assert.equal(parentThreadToPrefetch({threadId:'c', parentThreadId:null, classificationPending:true}), null);
  assert.equal(parentThreadToPrefetch({threadId:'p', parentThreadId:null, classificationPending:false}), null);
});

test('el pie del subagente muestra únicamente modelo y razonamiento comunicados', () => {
  // Objetivo: conservar la procedencia real de cada dato, sin inferir desde la sesión principal.
  // Flujo: metadatos completos o parciales → texto explícito; sin datos → no disponible.
  const { subagentModelPresentation } = require('../../src/codex-web/threads/subagents.cjs');
  assert.equal(subagentModelPresentation({model:'gpt-6',reasoningEffort:'high'}), 'Modelo: gpt-6 · Razonamiento: high');
  assert.equal(subagentModelPresentation({model:'gpt-6'}), 'Modelo: gpt-6 · Razonamiento: no disponible');
  assert.equal(subagentModelPresentation(null), 'Modelo: no disponible · Razonamiento: no disponible');
});

test('el listado identifica al subagente por su path canónico', () => {
  // Objetivo: distinguir agentes sin confundir el archivo de historial con el path lógico.
  // Flujo: source.thread_spawn.agent_path válido → etiqueta visible.
  const { formatSubagentLabel } = require('../../src/codex-web/threads/subagents.cjs');
  assert.deepEqual(formatSubagentLabel({name:'Tarea',agentRole:'worker',parentThreadId:'p',
    source:{subAgent:{thread_spawn:{agent_path:'/root/analista'}}}}), {name:'/root/analista',role:'worker'});
});

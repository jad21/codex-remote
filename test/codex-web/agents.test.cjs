const test = require('node:test');
const assert = require('node:assert/strict');
const { createAgentTransitions } = require('../../src/codex-web/agents/transitions.cjs');

// El primer inventario establece la base y no debe producir falsos avisos.
test('ignora el primer snapshot', () => {
  const tracker = createAgentTransitions();
  assert.deepEqual(tracker.observe([{id:'a',active:false,pending:false}]), []);
});

// Una pregunta solo avisa al cambiar de ausente a pendiente.
test('avisa una vez cuando aparece una pregunta', () => {
  const tracker = createAgentTransitions();
  tracker.observe([{id:'a',active:true,pending:false}]);
  assert.deepEqual(tracker.observe([{id:'a',active:true,pending:true,title:'Build'}]), [
    {threadId:'a',kind:'waiting',title:'Build'},
  ]);
  assert.deepEqual(tracker.observe([{id:'a',active:true,pending:true,title:'Build'}]), []);
});

// Solo una transición nueva a completed emite el aviso y las tareas interrumpidas no.
test('deduplica finalización por turno y omite interrupciones', () => {
  const tracker = createAgentTransitions();
  assert.deepEqual(tracker.completed('a','t1','completed','Build'), [{threadId:'a',kind:'completed',title:'Build'}]);
  assert.deepEqual(tracker.completed('a','t1','completed','Build'), []);
  assert.deepEqual(tracker.completed('a','t2','interrupted','Build'), []);
});

// El cambio de estado y el evento explícito describen el mismo fin de turno.
test('no duplica aviso entre inventario y notificación de finalización', () => {
  const tracker = createAgentTransitions();
  tracker.observe([{id:'a',active:true,pending:false,title:'Build'}]);
  assert.equal(tracker.observe([{id:'a',active:false,pending:false,title:'Build'}]).length, 1);
  assert.deepEqual(tracker.completed('a','t1','completed','Build'), []);
  tracker.turnStarted('a');
  assert.equal(tracker.completed('a','t2','completed','Build').length, 1);
});

// Una transición activa a inactiva queda sin leer hasta abrir la conversación.
test('marca finalización no visible como no leída y la limpia al abrir', () => {
  const storage = {value:null, getItem(){return this.value;}, setItem(_key,value){this.value=value;}};
  const tracker = createAgentTransitions(storage);
  assert.deepEqual(tracker.observe([{id:'a',active:true,pending:false,title:'Build'}]), []);
  assert.deepEqual(tracker.observe([{id:'a',active:false,pending:false,title:'Build'}]), [
    {threadId:'a',kind:'completed',title:'Build'},
  ]);
  assert.equal(tracker.isUnread('a'), true);
  tracker.read('a');
  assert.equal(tracker.isUnread('a'), false);
});

// Las finalizaciones visibles no se marcan y la preferencia persiste al recrear el tracker.
test('respeta visibilidad y recupera marca no leída', () => {
  const storage = {value:null, getItem(){return this.value;}, setItem(_key,value){this.value=value;}};
  const tracker = createAgentTransitions(storage);
  tracker.observe([{id:'a',active:true,pending:false,title:'Build'}]);
  tracker.observe([{id:'a',active:false,pending:false,title:'Build'}], {visibleThreadId:'a', visible:true});
  assert.equal(tracker.isUnread('a'), false);
  tracker.completed('b','t1','completed','Other');
  assert.equal(createAgentTransitions(storage).isUnread('b'), true);
});

test('no muestra alerta de finalización de la sesión visible por evento ni inventario', () => {
  // Objetivo: evitar avisos de lo que ya se está viendo, sin perder avisos de otras sesiones.
  // ```mermaid
  // flowchart LR
  //   F[finalización] --> V{sesión visible?}
  //   V -->|sí| N[sin alerta ni marca]
  //   V -->|no| A[alerta y marca]
  // ```
  const options = { visible: true, visibleThreadId: 'a' };
  const snapshot = createAgentTransitions();
  snapshot.observe([{ id: 'a', active: true }], options);
  assert.deepEqual(snapshot.observe([{ id: 'a', active: false }], options), []);
  assert.deepEqual(snapshot.completed('a', 't1', 'completed', 'Actual', true), []);
  assert.equal(snapshot.isUnread('a'), false);
  const event = createAgentTransitions();
  event.observe([{ id: 'a', active: true }], options);
  assert.deepEqual(event.completed('a', 't1', 'completed', 'Actual', true), []);
  assert.deepEqual(event.observe([{ id: 'a', active: false }], options), []);
  assert.equal(event.isUnread('a'), false);
  assert.equal(event.completed('b', 't2', 'completed', 'Otra', false).length, 1);
  assert.equal(event.isUnread('b'), true);
});

test('terminar un hijo no alerta pero conserva el resultado no leído bajo su padre', () => {
  // Objetivo: una relación padre-hijo confirmada agrupa el resultado nuevo sin toast de fin.
  // ```mermaid
  // flowchart LR
  //   C[hijo finaliza] --> U[marcar hijo no leído]
  //   U --> P[indicador del padre]
  //   C -.->|sin toast| T[avisos]
  // ```
  const tracker = createAgentTransitions();
  assert.deepEqual(tracker.completed('child-a', 'turn-1', 'completed', 'Revisión', false, 'parent'), []);
  assert.equal(tracker.isUnread('child-a'), true);
  assert.deepEqual(tracker.unreadChildren('parent'), ['child-a']);
});

test('el indicador de padre conserva varios hijos hasta que cada conversación se lee', () => {
  // Objetivo: leer un hijo no oculta resultados nuevos de sus hermanos.
  // ```mermaid
  // flowchart LR
  //   A[ hijo A no leído ] --> G[agregado padre]
  //   B[hijo B no leído] --> G
  //   R[leer hijo A] --> G
  //   G -->|hijo B pendiente| V[punto aún visible]
  // ```
  const tracker = createAgentTransitions();
  tracker.completed('child-a', 'turn-1', 'completed', 'A', false, 'parent');
  tracker.completed('child-b', 'turn-2', 'completed', 'B', false, 'parent');
  tracker.read('child-a');
  assert.deepEqual(tracker.unreadChildren('parent'), ['child-b']);
  tracker.read('child-b');
  assert.deepEqual(tracker.unreadChildren('parent'), []);
});

test('los snapshots iniciales no marcan los hijos históricos como nuevos', () => {
  // Objetivo: cargar historial terminado no genera avisos ni marcas nuevas.
  // ```mermaid
  // flowchart LR
  //   S[snapshot inicial] --> B[establecer línea base]
  //   B -->|sin transición| N[sin notificación]
  // ```
  const tracker = createAgentTransitions();
  assert.deepEqual(tracker.observe([{id:'child', parentThreadId:'parent', active:false, pending:false}]), []);
  assert.deepEqual(tracker.unreadChildren('parent'), []);
});

test('un evento sin metadatos conserva la relación de hijo confirmada previamente', () => {
  // Objetivo: omitir parentThreadId en un evento no convierte un hijo conocido en aviso global.
  // ```mermaid
  // flowchart LR
  //   I[inventario confirma padre] --> R[guardar relación]
  //   E[evento sin padre] --> R
  //   R -->|hijo finaliza| U[solo marca agregada, sin toast]
  // ```
  const tracker = createAgentTransitions();
  tracker.observe([{id:'child', parentThreadId:'parent', active:true, pending:false}]);
  assert.deepEqual(tracker.completed('child', 'turn-1', 'completed', 'Hijo'), []);
  assert.deepEqual(tracker.unreadChildren('parent'), ['child']);
});

test('un cambio de snapshot sin metadata usa la relación confirmada y suprime el toast', () => {
  // Objetivo: snapshots parciales no degradan la clasificación confirmada de subagente.
  // ```mermaid
  // flowchart LR
  //   I[snapshot confirma relación] --> M[mapa padre/hijo]
  //   F[snapshot parcial] --> M
  //   M -->|transición de fin| N[sin toast de subagente]
  // ```
  const tracker = createAgentTransitions();
  tracker.observe([{id:'child', parentThreadId:'parent', active:true, pending:false}]);
  assert.deepEqual(tracker.observe([{id:'child', active:false, pending:false, title:'Hijo'}]), []);
  assert.deepEqual(tracker.unreadChildren('parent'), ['child']);
});

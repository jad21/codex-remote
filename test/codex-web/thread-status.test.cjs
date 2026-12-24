const test = require('node:test');
const assert = require('node:assert/strict');
const { threadStatusInfo, headerStatusPresentation, groupThreadsByStatus, createThreadGroupingPreference } = require('../../src/codex-web/threads/status.cjs');

// Los estados server-owned tienen texto estable y se ordenan por prioridad visible.
test('mapea estados reales y da prioridad al error sobre espera', () => {
  assert.deepEqual(threadStatusInfo({type:'systemError'}, {pending:true}), {key:'error',label:'Error'});
  assert.deepEqual(threadStatusInfo({type:'active',activeFlags:['waitingOnUserInput']}), {key:'waiting',label:'Esperando respuesta'});
  assert.deepEqual(threadStatusInfo({type:'active',activeFlags:['waitingOnApproval']}), {key:'approval',label:'Esperando aprobación'});
  assert.deepEqual(threadStatusInfo({type:'idle'}), {key:'idle',label:'Inactivo'});
  assert.deepEqual(threadStatusInfo({type:'notLoaded'}), {key:'not-loaded',label:'No cargado'});
  assert.deepEqual(threadStatusInfo(undefined), {key:'unknown',label:'Desconocido'});
});

// Preguntas, incluidas aprobaciones representadas por el estado de petición, vencen idle o notLoaded.
test('prioriza espera pendiente y actividad local sin inventar estado desconocido', () => {
  assert.deepEqual(threadStatusInfo({type:'idle'}, {pending:true}), {key:'waiting',label:'Esperando respuesta'});
  assert.deepEqual(threadStatusInfo({type:'notLoaded'}, {pending:true}), {key:'waiting',label:'Esperando respuesta'});
  assert.deepEqual(threadStatusInfo({type:'idle'}, {active:true}), {key:'active',label:'Activo'});
  assert.deepEqual(threadStatusInfo({type:'systemError'}, {active:true}), {key:'error',label:'Error'});
  assert.deepEqual(threadStatusInfo({type:'active',activeFlags:['waitingOnApproval']}, {pending:true}), {key:'approval',label:'Esperando aprobación'});
});

// La vista por estado agrupa con el mismo mapeo y coloca primero errores y esperas.
test('ordena grupos por atención y conserva sesiones de estado desconocido', () => {
  const groups = groupThreadsByStatus([
    {thread:{id:'idle'},status:{type:'idle'}},
    {thread:{id:'wait'},status:{type:'active'},pending:true},
    {thread:{id:'error'},status:{type:'systemError'}},
    {thread:{id:'missing'}},
  ]);
  assert.deepEqual(groups.map(group => [group.key, group.threads.map(thread => thread.id)]), [
    ['error',['error']], ['waiting',['wait']], ['idle',['idle']], ['unknown',['missing']],
  ]);
});

// La organización conserva Carpetas por defecto y recuerda el modo alterno Estados.
test('persiste el modo de agrupación permitido y vuelve al modo por carpetas', () => {
  const values = new Map();
  const storage = {getItem:key => values.get(key) ?? null, setItem:(key,value) => values.set(key,value)};
  const preference = createThreadGroupingPreference(storage);
  assert.equal(preference.get(), 'folders');
  preference.set('status');
  assert.equal(createThreadGroupingPreference(storage).get(), 'status');
  preference.set('folders');
  assert.equal(createThreadGroupingPreference(storage).get(), 'folders');
  assert.throws(() => preference.set('other'), TypeError);
});

// El punto ahorra espacio, mientras el menú, tooltip y nombre accesible conservan el estado textual.
test('presenta el estado compacto con nombre accesible y texto en menú', () => {
  // Objetivo: mantener un control táctil y entendible sin etiqueta visible permanente.
  // ```mermaid
  // flowchart LR
  //   S[estado server] --> P[punto compacto]
  //   P -->|aria-label + tooltip| A[estado accesible]
  //   P -->|pulsar| M[menú con estado textual y vistas]
  // ```
  assert.deepEqual(headerStatusPresentation({type:'active', activeFlags:['waitingOnApproval']}), {
    key: 'approval', label: 'Esperando aprobación', buttonText: '', marker: '●',
    ariaLabel: 'Estado de la sesión: Esperando aprobación. Abrir organización de conversaciones.',
    title: 'Estado de la sesión: Esperando aprobación', menuText: 'Estado actual: Esperando aprobación', minTarget: 44,
  });
  assert.equal(headerStatusPresentation(undefined).label, 'Desconocido');
});

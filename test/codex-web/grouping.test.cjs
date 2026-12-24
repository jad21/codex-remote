const test = require('node:test');
const assert = require('node:assert/strict');
const { groupByWorkspace, shouldHideUnloadedThread, createNotLoadedVisibility } = require('../../src/codex-web/grouping.cjs');

// Los grupos distinguen rutas completas y conservan el orden recibido.
test('agrupa por carpeta de trabajo sin mezclar proyectos homónimos', () => {
  const threads = [{id:'a',cwd:'/uno/app'}, {id:'b',cwd:'/dos/app'}, {id:'c',cwd:'/uno/app'}];
  assert.deepEqual(groupByWorkspace(threads).map(group => [group.path, group.threads.map(thread => thread.id)]), [
    ['/uno/app', ['a', 'c']], ['/dos/app', ['b']],
  ]);
});

// Las conversaciones sin carpeta siguen disponibles en un grupo explícito.
test('conserva conversaciones sin carpeta', () => {
  assert.deepEqual(groupByWorkspace([{id:'a'}, {id:'b',cwd:''}]).map(group => [group.path, group.threads.length]), [['', 2]]);
});

// Cada ruta conserva su estado de forma independiente durante las actualizaciones.
test('contrae y expande espacios sin afectar otros grupos', () => {
  const { createWorkspaceVisibility } = require('../../src/codex-web/grouping.cjs');
  const visibility = createWorkspaceVisibility();
  assert.equal(visibility.isCollapsed('/uno'), false);
  assert.equal(visibility.toggle('/uno'), true);
  assert.equal(visibility.isCollapsed('/uno'), true);
  assert.equal(visibility.isCollapsed('/dos'), false);
  assert.equal(visibility.toggle('/uno'), false);
  assert.equal(visibility.isCollapsed('/uno'), false);
});

// El título abreviado conserva los dos últimos componentes sin alterar la ruta real.
test('muestra dos componentes y contempla rutas cortas y vacías', () => {
  const { workspaceLabel } = require('../../src/codex-web/grouping.cjs');
  assert.equal(workspaceLabel('/home/jad21/codes/jad21/remoto'), 'jad21/remoto');
  assert.equal(workspaceLabel('~/codes/jad21/remoto/'), 'jad21/remoto');
  assert.equal(workspaceLabel('/remoto'), 'remoto');
  assert.equal(workspaceLabel('/'), '/');
  assert.equal(workspaceLabel(''), 'Sin espacio de trabajo');
});

// La prioridad de una conversación fijada no debe colocar su carpeta por encima de otra más reciente.
test('ordena carpetas por la actividad más reciente de cada una', () => {
  const threads = [
    {id:'fijada',cwd:'/antigua',updatedAt:10},
    {id:'reciente',cwd:'/nueva',updatedAt:30},
    {id:'segunda',cwd:'/antigua',recencyAt:20},
    {id:'sin-fecha',cwd:'/desconocida'},
  ];
  assert.deepEqual(groupByWorkspace(threads).map(group => group.path), ['/nueva', '/antigua', '/desconocida']);
  assert.deepEqual(groupByWorkspace(threads)[1].threads.map(thread => thread.id), ['fijada', 'segunda']);
});

// La preferencia debe sobrevivir a una nueva instancia y conservar grupos independientes.
test('guarda y recupera las carpetas contraídas', () => {
  const { createWorkspaceVisibility } = require('../../src/codex-web/grouping.cjs');
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  createWorkspaceVisibility(storage).toggle('/uno');
  const restored = createWorkspaceVisibility(storage);
  assert.equal(restored.isCollapsed('/uno'), true);
  assert.equal(restored.isCollapsed('/dos'), false);
  restored.toggle('/uno');
  assert.equal(createWorkspaceVisibility(storage).isCollapsed('/uno'), false);
});

// Las etiquetas de carpetas homónimas deben mostrar los componentes necesarios para distinguirlas.
test('desambigua rutas con los mismos dos últimos componentes', () => {
  const { workspaceLabels } = require('../../src/codex-web/grouping.cjs');
  const labels = workspaceLabels(['/a/equipo/app', '/b/equipo/app', '/otro/proyecto']);
  assert.equal(labels.get('/a/equipo/app'), 'a/equipo/app');
  assert.equal(labels.get('/b/equipo/app'), 'b/equipo/app');
  assert.equal(labels.get('/otro/proyecto'), 'otro/proyecto');
});

// Una misma conversación puede estar activa y tener una pregunta pendiente.
test('cuenta actividad y preguntas sin confundir ambos estados', () => {
  const { summarizeWorkspace } = require('../../src/codex-web/grouping.cjs');
  const threads = [{id:'a'}, {id:'b'}, {id:'c'}];
  assert.deepEqual(summarizeWorkspace(threads, t => t.id !== 'c', t => t.id === 'b'), {active:2, pending:1});
});

// Dos pestañas no deben perder cambios cuando guardan selecciones diferentes.
test('conserva cambios de otras pestañas antes de guardar', () => {
  const { createWorkspaceVisibility } = require('../../src/codex-web/grouping.cjs');
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const first = createWorkspaceVisibility(storage);
  const second = createWorkspaceVisibility(storage);
  first.toggle('/uno');
  second.toggle('/dos');
  const restored = createWorkspaceVisibility(storage);
  assert.equal(restored.isCollapsed('/uno'), true);
  assert.equal(restored.isCollapsed('/dos'), true);
});

// Solo el estado explícito notLoaded permite ocultar; unknown y errores quedan visibles.
test('oculta por defecto únicamente conversaciones notLoaded no protegidas', () => {
  assert.equal(shouldHideUnloadedThread({id:'n',status:{type:'notLoaded'}}), true);
  for (const type of ['loaded', 'idle', 'active', 'systemError', undefined]) {
    assert.equal(shouldHideUnloadedThread({id:'x',status:type ? {type} : undefined}), false, type);
  }
});

// Selección, actividad, pregunta o resultado no leído prevalecen sobre notLoaded transitorio.
test('mantiene visible notLoaded si la conversación debe protegerse', () => {
  const thread = {id:'n',status:{type:'notLoaded'}};
  assert.equal(shouldHideUnloadedThread(thread, {selectedThreadId:'n'}), false);
  assert.equal(shouldHideUnloadedThread(thread, {active:true}), false);
  assert.equal(shouldHideUnloadedThread(thread, {pending:true}), false);
  assert.equal(shouldHideUnloadedThread(thread, {unread:true}), false);
});

// Cada espacio abre/cierra su lista aparte y la decisión sobrevive a recargas del navegador.
test('persiste la expansión de no cargadas independientemente por espacio', () => {
  const values = new Map();
  const storage = { getItem:key => values.get(key) ?? null, setItem:(key,value) => values.set(key,value) };
  const visibility = createNotLoadedVisibility(storage);
  assert.equal(visibility.isExpanded('/uno'), false);
  assert.equal(visibility.toggle('/uno'), true);
  assert.equal(visibility.isExpanded('/dos'), false);
  assert.equal(createNotLoadedVisibility(storage).isExpanded('/uno'), true);
  assert.equal(visibility.toggle('/uno'), false);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { threadStatusInfo, headerStatusPresentation, groupThreadsByStatus, createThreadGroupingPreference, chatOverviewPresentation } = require('../../src/codex-web/threads/status.cjs');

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

test('clasifica no cargada solo si el último turno terminó de forma confirmada', () => {
  // Objetivo: distinguir finalización verificable de ausencia de datos sin alterar el estado del daemon.
  // ```mermaid
  // flowchart LR
  //   N[no cargada] --> T{último turno}
  //   T -->|completado| I[inactiva o lista]
  //   T -->|sin confirmar| U[no cargada]
  // ```
  assert.equal(threadStatusInfo({type:'notLoaded'}, {lastTurnStatus:'completed'}).key, 'idle');
  assert.equal(threadStatusInfo({type:'notLoaded'}, {lastTurnStatus:'completed',unread:true}).key, 'ready');
  assert.equal(threadStatusInfo({type:'notLoaded'}, {lastTurnStatus:'inProgress'}).key, 'not-loaded');
  assert.equal(threadStatusInfo({type:'notLoaded'}, {lastTurnStatus:'completed',pending:true}).key, 'waiting');
  assert.equal(threadStatusInfo({type:'active'}, {lastTurnStatus:'completed'}).key, 'active');
  assert.equal(groupThreadsByStatus([{thread:{id:'a'},status:{type:'notLoaded'},lastTurnStatus:'completed'}])[0].key, 'idle');
});

test('consulta el último turno sin reanudar y descarta respuestas de versiones anteriores', async () => {
  // Objetivo: limitar consultas y evitar que una lectura antigua cambie el estado actualizado.
  // ```mermaid
  // flowchart LR
  //   R[resumen] --> Q[consulta limitada]
  //   Q -->|misma versión| C[caché]
  //   Q -->|versión cambió| X[descartar]
  // ```
  const { createUnloadedTurnResolver } = require('../../src/codex-web/threads/status.cjs');
  const requests=[]; const releases=[]; let updates=0;
  const resolver=createUnloadedTurnResolver({rpc:(method,params)=>{requests.push([method,params]);return new Promise(resolve=>releases.push(resolve));},onUpdate:()=>updates++});
  assert.equal(resolver.get({id:'never-loaded',updatedAt:1}, {type:'notLoaded'}), null);
  assert.equal(requests.length,0,'no se consulta una sesión que esta pestaña nunca vio cargada');
  resolver.get({id:'a',updatedAt:1}, {type:'idle'});
  assert.equal(resolver.get({id:'a',updatedAt:1}, {type:'notLoaded'}), null);
  resolver.get({id:'a',updatedAt:1}, {type:'notLoaded'});
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0],['thread/turns/list',{threadId:'a',limit:1,sortDirection:'desc'}]);
  resolver.get({id:'a',updatedAt:2}, {type:'notLoaded'});
  releases[0]({data:[{status:'completed'}]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(resolver.get({id:'a',updatedAt:2}, {type:'notLoaded'}), null);
  releases[1]({data:[{status:'completed'}]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(resolver.get({id:'a',updatedAt:2}, {type:'notLoaded'}), 'completed');
  assert.equal(updates,1);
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

// Un resultado sin leer queda en «Listo»; al leerlo vuelve al estado real del daemon.
test('agrupa resultados listos no leídos sin ocultar actividad ni preguntas pendientes', () => {
  const entries = [
    {thread:{id:'ready'},status:{type:'idle'},unread:true},
    {thread:{id:'error'},status:{type:'systemError'}},
    {thread:{id:'idle'},status:{type:'idle'}},
    {thread:{id:'running'},status:{type:'active'},unread:true},
    {thread:{id:'waiting'},status:{type:'idle'},pending:true,unread:true},
  ];
  const groups = groupThreadsByStatus(entries);
  assert.deepEqual(groups.map(group => [group.key, group.label, group.threads.map(thread => thread.id)]), [
    ['ready','Listo',['ready']],
    ['error','Error',['error']],
    ['waiting','Esperando respuesta',['waiting']],
    ['active','Activo',['running']],
    ['idle','Inactivo',['idle']],
  ]);
  entries[0].unread = false;
  assert.deepEqual(groupThreadsByStatus(entries).map(group => [group.key, group.threads.map(thread => thread.id)]), [
    ['error',['error']], ['waiting',['waiting']], ['active',['running']], ['idle',['ready','idle']],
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

// Objetivo: resumir estados globales en un icono priorizando atención, actividad y resultados no leídos.
// ```mermaid
// flowchart TD
//   A[Conversaciones conocidas] --> B{¿Alguna espera respuesta o aprobación?}
//   B -->|sí| W[Bloqueado]
//   B -->|no| C{¿Alguna activa?}
//   C -->|sí| R[En proceso]
//   C -->|no| D{¿Algún resultado sin leer?}
//   D -->|sí| U[Listo para revisar]
//   D -->|no| N[Sin indicador]
// ```
test('prioriza chats bloqueados, activos y listos sin inferir estado ausente', () => {
  assert.equal(chatOverviewPresentation([]).key, 'none');
  assert.equal(chatOverviewPresentation([{}]).key, 'none');
  assert.equal(chatOverviewPresentation([{status: {type: 'active'}}]).key, 'running');
  assert.equal(chatOverviewPresentation([{status: {type: 'idle'}, unread: true}]).key, 'ready');
  assert.equal(chatOverviewPresentation([
    {status: {type: 'active'}}, {status: {type: 'idle'}, unread: true},
  ]).key, 'running');
  for (const flag of ['waitingOnUserInput', 'waitingOnApproval']) {
    assert.equal(chatOverviewPresentation([
      {status: {type: 'active'}}, {status: {type: 'active', activeFlags: [flag]}},
    ]).key, 'blocked');
  }
  assert.equal(chatOverviewPresentation([{status: {type: 'idle'}, pending: true}]).key, 'blocked');
  assert.equal(chatOverviewPresentation([{status: {type: 'systemError'}, pending: true}]).key, 'blocked');
});

test('las marcas de hoy muestran la hora y las anteriores conservan fecha', () => {
  // Objetivo: abreviar solo fechas del día local sin perder fechas antiguas o futuras.
  // Flujo: fecha local → mismo día: hora; otro día: fecha y hora.
  const { formatRecentMessageTime } = require('../../src/codex-web/threads/status.cjs');
  const now = new Date(2026, 11, 24, 17, 0);
  const today = new Date(2026, 11, 24, 13, 35);
  const yesterday = new Date(2026, 11, 23, 13, 35);
  const tomorrow = new Date(2026, 11, 25, 13, 35);
  const formatted = formatRecentMessageTime(today, now, 'en-US');
  assert.equal(formatted, '1:35 PM');
  assert.match(formatRecentMessageTime(yesterday, now, 'en-US'), /Dec 23, 2026/);
  assert.match(formatRecentMessageTime(new Date(2026, 11, 24, 18, 5), now, 'en-US'), /Dec 24, 2026/);
  assert.match(formatRecentMessageTime(tomorrow, now, 'en-US'), /Dec 25, 2026/);
});

test('la hora del mensaje se ubica al final sin mover marcas de actividad', () => {
  // Objetivo: conservar el mismo elemento de fecha después del contenido del mensaje.
  // Flujo: fecha en cabecera → mover al mensaje; actividad → sin cambios.
  const { placeMessageTimestamp } = require('../../src/codex-web/threads/status.cjs');
  const message = { append(node) { node.parentElement = this; } };
  const header = {};
  const timestamp = { parentElement: header, closest(selector) { return selector === '.message' ? message : null; } };
  placeMessageTimestamp(timestamp);
  assert.equal(timestamp.parentElement, message);
  const activity = { parentElement: header, closest() { return null; } };
  placeMessageTimestamp(activity);
  assert.equal(activity.parentElement, header);
});

test('la hora relativa del mensaje propio usa el tiempo real transcurrido', () => {
  // Objetivo: mostrar antigüedad legible sin inventar duración ni ocultar fechas futuras.
  // Flujo: fecha y reloj → minutos, horas o días relativos en el idioma indicado.
  const { formatUserRelativeTime } = require('../../src/codex-web/threads/status.cjs');
  const now = new Date('2026-12-24T18:00:00Z');
  assert.equal(formatUserRelativeTime(new Date('2026-12-24T17:55:00Z'), now, 'es'), 'hace 5 minutos');
  assert.equal(formatUserRelativeTime(new Date('2026-12-24T16:00:00Z'), now, 'es'), 'hace 2 horas');
  assert.equal(formatUserRelativeTime(new Date('2026-12-22T18:00:00Z'), now, 'es'), 'hace 2 días');
  assert.equal(formatUserRelativeTime(new Date('2026-12-24T18:05:00Z'), now, 'es'), 'dentro de 5 minutos');
});

test('muestra duración real únicamente en la respuesta final del turno completado', () => {
  // Objetivo: usar duración oficial una sola vez, sin inferirla en turnos incompletos o sin dato.
  // Flujo: entradas y turnos → respuesta final del turno con durationMs válido.
  const { completedTurnDurations, formatWorkedDuration } = require('../../src/codex-web/threads/status.cjs');
  const entries = [{kind:'message',role:'agent',turnId:'a'}, {kind:'message',role:'agent',turnId:'a'}, {kind:'message',role:'agent',turnId:'b'}];
  const result = completedTurnDurations(entries, [{id:'a',status:'completed',durationMs:221000}, {id:'b',status:'completed'}]);
  assert.equal(result.length, 1);
  assert.equal(result[0].entry, entries[1]);
  assert.equal(formatWorkedDuration(result[0].milliseconds), '3 min 41 s');
  assert.equal(completedTurnDurations(entries, [{id:'a',status:'inProgress',durationMs:1000}]).length, 0);
  assert.equal(completedTurnDurations(entries, [{id:'a',status:'completed',durationMs:-1}]).length, 0);
});

test('la fecha precede al tiempo relativo solo durante las primeras 24 horas', () => {
  // Objetivo: conservar la fecha real y omitir antigüedades expresadas en días o fechas futuras.
  // Flujo: hora + antigüedad menor a 24 h → ambas; otros casos → fecha únicamente.
  const { formatMessageTimeLabel } = require('../../src/codex-web/threads/status.cjs');
  const now = new Date(2026, 11, 24, 17, 0);
  assert.equal(formatMessageTimeLabel(new Date(2026, 11, 24, 16, 0), now, 'en-US'), '4:00 PM · 1 hour ago');
  assert.equal(formatMessageTimeLabel(new Date(2026, 11, 23, 17, 0), now, 'en-US'), 'Dec 23, 2026, 05:00:00 PM');
  assert.equal(formatMessageTimeLabel(new Date(2026, 11, 24, 18, 0), now, 'en-US'), 'Dec 24, 2026, 06:00:00 PM');
});

test('el menú de sesiones muestra timeago durante menos de 24 horas', () => {
  // Objetivo: presentar actividad reciente relativa y volver a fecha completa al cumplir 24 horas.
  // Flujo: fecha real válida → relativa antes de 24 h; límite o dato ausente → fecha absoluta.
  const { formatThreadListTime } = require('../../src/codex-web/threads/status.cjs');
  const now = new Date('2026-12-24T18:00:00Z');
  assert.equal(formatThreadListTime(new Date('2026-12-24T17:00:00Z'), now, 'es'), 'hace 1 hora');
  assert.match(formatThreadListTime(new Date('2026-12-23T18:00:00Z'), now, 'es'), /2026/);
  assert.match(formatThreadListTime(null, now, 'es'), /No disponible/);
});

test('el refresco periódico conserva el callback sin recrear el contenedor', () => {
  // Objetivo: actualizar etiquetas con el reloj sin reinstanciar nodos ni cambiar foco.
  const { scheduleThreadListRefresh } = require('../../src/codex-web/threads/status.cjs');
  let callback; let delay; let cleared;
  const win = { setInterval(fn, ms) { callback = fn; delay = ms; return 9; }, clearInterval(id) { cleared = id; } };
  let refreshes = 0;
  const stop = scheduleThreadListRefresh(() => refreshes++, win);
  callback();
  assert.equal(delay, 60000);
  assert.equal(refreshes, 1);
  stop();
  assert.equal(cleared, 9);
});

test('el tiempo en curso usa el inicio real y no inventa valores ausentes', () => {
  // Objetivo: medir el turno activo desde el inicio informado, sin usar datos inválidos o terminados.
  // Flujo: turno activo + inicio válido → milisegundos; de otro modo → sin dato.
  const { activeTurnElapsed } = require('../../src/codex-web/threads/status.cjs');
  const now = 1766600000000;
  assert.equal(activeTurnElapsed({status:'inProgress',startedAt:1766599940}, now), 60000);
  assert.equal(activeTurnElapsed({status:'inProgress'}, now), null);
  assert.equal(activeTurnElapsed({status:'completed',startedAt:1766599940}, now), null);
  assert.equal(activeTurnElapsed({status:'inProgress',startedAt:1766600001}, now), null);
});

test('el loading inicial termina al completar conexión y listado o ante un error', () => {
  // Objetivo: no ocultar el inicio antes de cargar ni bloquear la interfaz si hay fallo.
  // Flujo: conexión + listado exitoso → cerrar; fallo o tiempo agotado → liberar interfaz.
  const { startupLoadingState } = require('../../src/codex-web/threads/status.cjs');
  assert.equal(startupLoadingState({ready:false,listDone:false}), 'loading');
  assert.equal(startupLoadingState({ready:true,listDone:false}), 'loading');
  assert.equal(startupLoadingState({ready:true,listDone:true}), 'complete');
  assert.equal(startupLoadingState({failed:true}), 'error');
  assert.equal(startupLoadingState({timedOut:true}), 'error');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('reconnects after a dropped socket and restores the selected thread without resending', async () => {
  // Objetivo: reconectar tras un corte y recuperar la conversación sin reenviar acciones.
  // Flujo: socket listo → cierre → espera → nuevo socket → initialize y lectura del hilo.
  const app = fs.readFileSync(path.join(__dirname, '../../src/codex-web/generated/app.js'), 'utf8');
  const source = app.slice(app.indexOf('async function connect() {'), app.indexOf('\nfunction handleMessage(message) {'));
  assert.ok(source.startsWith('async function connect()'));
  const sockets = [];
  const timers = [];
  const actions = [];
  const titleContextChanges = [];
  class FakeSocket {
    constructor(url) { this.url = url; this.listeners = {}; sockets.push(this); }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    async emit(name, event = {}) { await this.listeners[name]?.(event); }
    close() {}
  }
  const state = {
    ws: null, reconnectTimer: null, ready: false, connectionGeneration: 0,
    startupThreadList: null, threadId: 'synthetic-thread', threads: [],
    activeTurns: new Map(), activeModels: new Map(), liveThreadStatuses: new Map(),
    threadQuestionReads: new Map(), threadRefreshId: 0, submittingThreads: new Set(),
    submittingViews: new Set(), threadReconciliations: new Map(),
  };
  const context = {
    state, WebSocket: FakeSocket, location: { protocol: 'http:', host: 'fixture.invalid' },
    window: { clearTimeout() {}, setTimeout(fn, delay) { timers.push({ fn, delay }); return timers.length; } },
    setStatus() {}, updateControls() {}, notice() {}, refreshUsageLimits() {},
    queueWidget: { connectionChanged() {} }, threadSubagentsWidget: { connectionChanged() {} },
    threadTitleWidget: { contextChanged() { titleContextChanges.push('changed'); } },
    accountControls: { connectionChanged() {} }, agentStatusToasts: { resetBaseline() {} },
    rpc: async (method) => { actions.push(method); return {}; }, notify: (method) => actions.push(method),
    loadPinnedThreads: async () => {}, refreshThreads: async () => {}, refreshThreadQuestions: async () => {},
    loadChatSettingsCatalog: async () => {}, openThread: async (id) => actions.push(`read:${id}`),
    disconnectRequests() {}, failPending() {}, APP_VERSION: 'fixture',
  };
  vm.runInNewContext(source + '\nthis.connect = connect;', context);
  await context.connect();
  await sockets[0].emit('open');
  await sockets[0].emit('close');
  assert.equal(state.ready, false);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, 1800);
  await timers[0].fn();
  await sockets[1].emit('open');
  assert.equal(state.ready, true);
  assert.equal(state.connectionGeneration, 2);
  assert.deepEqual(actions, ['initialize', 'initialized', 'read:synthetic-thread', 'initialize', 'initialized', 'read:synthetic-thread']);
  assert.equal(titleContextChanges.length, 3, 'the title widget refreshes context on connect, disconnect, and reconnect');
  await sockets[0].emit('close');
  assert.equal(timers.length, 1, 'un cierre obsoleto no debe programar otra reconexión');
});

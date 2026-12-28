const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../../src/codex-web/threads/processes/model.cjs');

test('lista comandos activos solo de turnos activos y conserva salida de previsualización', () => {
  // Criterio: actividad completada o de otro hilo no se presenta como proceso actual.
  // T[turno activo] --> C[comando inProgress] --> P[previsualización];
  // T2[turno final] --> X[excluir]
  const thread = { id: 'thread-a', turns: [
    { id: 'turn-a', status: 'inProgress', items: [
      { id: 'cmd-a', type: 'commandExecution', status: 'inProgress', command: 'go test', aggregatedOutput: 'ok' },
      { id: 'cmd-done', type: 'commandExecution', status: 'completed', command: 'old' },
    ] },
    { id: 'turn-done', status: 'completed', items: [{ id: 'cmd-old', type: 'commandExecution', status: 'inProgress', command: 'stale' }] },
  ] };
  assert.deepEqual(model.activeCommandProcesses(thread), [{
    id: 'cmd-a', threadId: 'thread-a', turnId: 'turn-a', command: 'go test', output: 'ok', cwd: '', startedAt: null,
  }]);
});

test('detener un comando se traduce al turno exacto y rechaza identificadores obsoletos', () => {
  // Criterio: nunca deriva el target del hilo seleccionado sin verificar el item.
  // A[proceso activo] --> B[turno exacto]
  // X[otro hilo o item] --> E[rechazar]
  const processes = model.activeCommandProcesses({ id: 'thread-a', turns: [{ id: 'turn-a', status: 'inProgress', items: [
    { id: 'cmd-a', type: 'commandExecution', status: 'inProgress', command: ['go', 'test'] },
  ] }] });
  assert.deepEqual(model.interruptTurnRequest(processes, 'cmd-a', 'thread-a'), { threadId: 'thread-a', turnId: 'turn-a' });
  assert.throws(() => model.interruptTurnRequest(processes, 'cmd-a', 'thread-b'), /hilo seleccionado/);
  assert.throws(() => model.interruptTurnRequest(processes, 'missing', 'thread-a'), /hilo seleccionado/);
});

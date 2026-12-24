const test = require('node:test');
const assert = require('node:assert/strict');
const { createSoundVolumeController } = require('../../src/codex-web/sound/notifications.cjs');

test('restores and saves independent sound volumes', async () => {
  // Objetivo: recuperar los dos niveles y guardar solo el control modificado.
  // Flujo: GET → aplicar niveles → PUT pregunta → conservar finalización.
  const applied = [];
  const saved = { completed: 20, question: 70 };
  const fetch = async (_path, options = {}) => {
    if (options.method === 'PUT') { const update = JSON.parse(options.body); saved[update.kind] = update.volume; }
    return { ok: true, json: async () => ({ ...saved }) };
  };
  const controller = createSoundVolumeController({ fetch, notifications: { setVolume: (...args) => applied.push(args) } });
  assert.deepEqual(await controller.load(), { completed: 20, question: 70 });
  assert.deepEqual(await controller.save('question', 35), { completed: 20, question: 35 });
  assert.deepEqual(applied.slice(-2), [['completed', 20], ['question', 35]]);
});

test('reports save failure and restores the last persisted levels', async () => {
  // Objetivo: no presentar como guardado un cambio rechazado por el servidor.
  // Flujo: cargar → intentar PUT fallido → volver al estado confirmado.
  const applied = [];
  const fetch = async (_path, options = {}) => options.method === 'PUT'
    ? { ok: false, status: 503 } : { ok: true, json: async () => ({ completed: 40, question: 90 }) };
  const controller = createSoundVolumeController({ fetch, notifications: { setVolume: (...args) => applied.push(args) } });
  await controller.load();
  await assert.rejects(controller.save('completed', 5));
  assert.deepEqual(applied.slice(-2), [['completed', 40], ['question', 90]]);
});

test('late volume reads do not overwrite a newer saved change', async () => {
  // Objetivo: una consulta remota lenta no debe revertir la selección recién guardada.
  // Flujo: GET pendiente → PUT nuevo → GET anterior termina → volumen nuevo intacto.
  let finishRead;
  const applied = [];
  const fetch = (_path, options = {}) => options.method === 'PUT'
    ? Promise.resolve({ok:true,json:async()=>({completed:25,question:70})})
    : new Promise(resolve=>{finishRead=resolve});
  const controller = createSoundVolumeController({fetch,notifications:{setVolume:(...args)=>applied.push(args)}});
  const loading = controller.load();
  await controller.save('completed',25);
  finishRead({ok:true,json:async()=>({completed:100,question:100})});
  await loading;
  assert.deepEqual(controller.current(), {completed:25,question:70});
  assert.deepEqual(applied.slice(-2), [['completed',25],['question',70]]);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { mountStartupLoader } = require('../../src/codex-web/threads/status.cjs');

test('muestra un SVG central hasta tener conexión y listado, sin consumir la respuesta', async () => {
  // Objetivo: mostrar progreso real de arranque y liberar la interfaz al completar ambos pasos.
  // Flujo: montaje → listado resuelto → conexión lista → ocultar.
  const nodes=[]; let tick; const response={ok:true};
  const doc={body:{append(node){nodes.push(node)}},createElement(){return {attributes:{},setAttribute(k,v){this.attributes[k]=v},remove(){this.removed=true}}}};
  const win={fetch:async()=>response,setInterval(fn){tick=fn;return 1},clearInterval(){},setTimeout(){return 2},clearTimeout(){}};
  const state={ready:false};
  mountStartupLoader({doc,win,getState:()=>state});
  assert.match(nodes[0].innerHTML,/<svg/);
  assert.equal(nodes[0].attributes.role,'status');
  assert.equal(await win.fetch('/api/threads',{method:'POST'}),response);
  tick(); assert.equal(nodes[0].removed,undefined);
  state.ready=true; tick(); assert.equal(nodes[0].removed,true);
});

test('un error de carga retira el overlay sin bloquear la aplicación', async () => {
  // Objetivo: los fallos iniciales no dejan una pantalla de carga infinita.
  // Flujo: configuración rechazada → se retira el indicador para mostrar el error existente.
  const nodes=[]; const doc={body:{append(node){nodes.push(node)}},createElement(){return {setAttribute(){},remove(){this.removed=true}}}};
  const win={fetch:async()=>({ok:false}),setInterval(){return 1},clearInterval(){},setTimeout(){return 2},clearTimeout(){}};
  mountStartupLoader({doc,win,getState:()=>({ready:false})});
  await win.fetch('/api/config');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes[0].removed,true);
});

test('la desconexión durante el arranque libera la interfaz', async () => {
  // Objetivo: mostrar el error de conexión existente sin esperar el timeout completo.
  // Flujo: intentando conectar → conexión cerrada → retirar loading.
  const nodes=[]; let tick;
  const doc={body:{append(node){nodes.push(node)}},createElement(){return {setAttribute(){},remove(){this.removed=true}}}};
  const win={fetch:async()=>({ok:true}),setInterval(fn){tick=fn;return 1},clearInterval(){},setTimeout(){return 2},clearTimeout(){}};
  const state={ready:false,connectionStatus:'connecting'};
  mountStartupLoader({doc,win,getState:()=>state}); tick();
  state.connectionStatus='offline'; tick();
  assert.equal(nodes[0].removed,true);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { availableWaitTargets } = require('../../src/codex-web/threads/activity.cjs');
const { appendConfirmedTargets } = require('../../src/codex-web/threads/activity-dom.cjs');

test('una espera genérica enlaza paths reales como contexto sin atribuirles la espera', () => {
  // Objetivo: exponer agentes confirmados manteniendo explícita la falta de destinatario.
  // Flujo: wait sin IDs → hijos confirmados → path enlazado → abrir hijo.
  const title = {};
  const summary = {querySelector:()=>title,after(node){this.next=node}};
  const activity = {dataset:{},querySelector(selector){return selector === ':scope > summary' ? summary : null}};
  function element() { return {children:[],attributes:{},append(...x){this.children.push(...x)},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,fn){this[k]=fn}}; }
  const document = {createElement:element,createTextNode:text=>({text})};
  const child={id:'c',parentThreadId:'p',source:{subAgent:{thread_spawn:{agent_path:'/root/analista'}}}};
  global.state={items:new Map([['i',{node:activity,threadId:'p'}]])};
  global.threadSubagentsWidget={threads:()=>[child]};
  global.threadActivityDomain={availableWaitTargets};
  let opened='';
  try {
    assert.equal(appendConfirmedTargets({activity,action:'Esperando subagentes',targets:[],document,onOpen:id=>{opened=id}}),true);
    assert.match(title.textContent,/destino no informado/);
    const link=summary.next.children[0];
    assert.equal(link.textContent,'/root/analista');
    link.click({stopPropagation(){}});
    assert.equal(opened,'c');
  } finally { delete global.state; delete global.threadSubagentsWidget; delete global.threadActivityDomain; }
});

test('la actividad sin identidad ofrece detalle plegado con metadatos redactados', () => {
  // Objetivo: permitir revisar el evento sin exponer contenido libre ni inventar agente.
  // Flujo: espera sin destino → detalle colapsado → campos de identidad visibles al abrir.
  const domain=require('../../src/codex-web/threads/activity.cjs');
  const title={},body={};
  const summary={querySelector:()=>title,addEventListener(){}};
  const activity={dataset:{},open:true,querySelector(selector){return selector===':scope > summary'?summary:selector===':scope > pre'?body:null},addEventListener(){}};
  global.state={items:new Map([['i',{node:activity,threadId:'p',turnId:'t',itemId:'i'}]])};
  global.cachedThread=()=>({thread:{turns:[{id:'t',items:[{id:'i',type:'collabAgentToolCall',tool:'wait',prompt:'secreto',receiverThreadIds:[]}]}]}});
  global.threadSubagentsWidget={threads:()=>[]}; global.threadActivityDomain=domain;
  try {
    appendConfirmedTargets({activity,action:'Esperando subagentes',targets:[],document:{},onOpen(){}});
    assert.equal(activity.open,false);
    assert.equal(activity.dataset.agentDiagnostic,'true');
    assert.match(body.textContent,/"tool": "wait"/);
    assert.doesNotMatch(body.textContent,/secreto/);
    assert.match(body.textContent,/\[omitido\]/);
  } finally { delete global.state; delete global.cachedThread; delete global.threadSubagentsWidget; delete global.threadActivityDomain; }
});

test('recupera el nombre y enlace de un ID explícito antes de que cargue el listado', async () => {
  // Objetivo: resolver mediante el daemon un ID conocido sin enlazar agentes de otro padre.
  // Flujo: destino sin nombre → thread/read → verificar relación → enlace con path.
  const domain=require('../../src/codex-web/threads/activity.cjs');
  const title={},body={},summary={querySelector:()=>title,after(node){this.next=node},addEventListener(){}};
  const activity={dataset:{},open:true,isConnected:true,querySelector(selector){return selector===':scope > summary'?summary:selector===':scope > pre'?body:null}};
  function element(){return {children:[],setAttribute(){},append(...items){this.children.push(...items)},addEventListener(k,fn){this[k]=fn}}}
  const document={createElement:element,createTextNode:text=>({text})};
  const child={id:'c',parentThreadId:'p',source:{subAgent:{thread_spawn:{agent_path:'/root/investigadora'}}}};
  global.state={items:new Map([['i',{node:activity,threadId:'p',turnId:'t',itemId:'i'}]])};
  global.cachedThread=()=>({thread:{turns:[{id:'t',items:[{id:'i',type:'collabAgentToolCall',tool:'wait',receiverThreadIds:['c']}]}]}});
  global.threadActivityDomain=domain;
  global.rpc=async ()=>({thread:child});
  try {
    appendConfirmedTargets({activity,action:'Esperando subagente',targets:[{id:'',name:'Subagente'}],document,onOpen(){}});
    for(let i=0;i<5;i++) await new Promise(resolve=>setImmediate(resolve));
    assert.equal(summary.next.children[0].textContent,'/root/investigadora');
    assert.equal(activity.open,true);
  } finally {delete global.state;delete global.cachedThread;delete global.threadActivityDomain;delete global.rpc;}
});

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const CodexQueue = require('../../src/codex-web/queue/model.cjs');

test('elegir encolar dispara una sola acción y restaura Ahora', () => {
  // Objetivo: una selección explícita encola inmediatamente sin dejar un modo persistente.
  // Flujo: elegir Encolar → submit con modo cola → retorno a Ahora.
  const mode = {value:'now', listeners:{},addEventListener(k,fn){this.listeners[k]=fn}};
  let widget, calls=0, observed='';
  const composer = {requestSubmit(){calls++;observed=widget.mode()}};
  const document={getElementById(id){return ({'submission-mode':mode,composer})[id] || null}};
  const context={document,CodexQueue,crypto:{randomUUID:()=> 'fixture'},console};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/queue/widget.js'),'utf8'),context);
  widget=context.createQueueWidget({rpc:async()=>({data:[],nextCursor:null}),getThreadId:()=> 't',isReadOnly:()=>false,isReady:()=>true,
    getDraft:()=> 'texto',getAttachments:()=>[],clearDraft(){},clearAttachments(){},showNotice(){}});
  widget.select('t');
  mode.value='queue'; mode.listeners.change();
  assert.equal(calls,1);
  assert.equal(observed,'queue');
  assert.equal(mode.value,'now');
});

test('no encola un borrador vacío y siempre vuelve a Ahora', () => {
  // Objetivo: evitar peticiones vacías y explicar por qué no se ejecutó la acción.
  // Flujo: elegir Encolar sin texto ni adjuntos → aviso → Ahora.
  const mode={value:'now',listeners:{},addEventListener(k,fn){this.listeners[k]=fn}};
  let calls=0,notice='';
  const document={getElementById(id){return ({'submission-mode':mode,composer:{requestSubmit(){calls++}}})[id] || null}};
  const context={document,CodexQueue,crypto:{randomUUID:()=> 'fixture'},console};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/queue/widget.js'),'utf8'),context);
  const widget=context.createQueueWidget({rpc:async()=>({data:[],nextCursor:null}),getThreadId:()=> 't',isReadOnly:()=>false,isReady:()=>true,
    getDraft:()=> ' ',getAttachments:()=>[],clearDraft(){},clearAttachments(){},showNotice:value=>{notice=value}});
  widget.select('t'); mode.value='queue'; mode.listeners.change();
  assert.equal(calls,0); assert.equal(mode.value,'now'); assert.match(notice,/mensaje|adjunto/i);
});

test('la acción inmediata conserva el borrador si el daemon no confirma la cola', async () => {
  // Objetivo: no perder el borrador ni reenviarlo si la aceptación es incierta.
  // Flujo: selección → llamada de cola fallida → aviso y borrador intacto → Ahora.
  const mode={value:'now',listeners:{},addEventListener(k,fn){this.listeners[k]=fn}};
  let widget, pending, attempts=0, cleared=false, notice='';
  const composer={requestSubmit(){pending=widget.enqueue({threadId:'t',input:[{type:'text',text:'hola'}],draftText:'hola',composerKey:'t',attachments:[]})}};
  const document={getElementById(id){return ({'submission-mode':mode,composer})[id] || null}};
  const context={document,CodexQueue,crypto:{randomUUID:()=> 'fixture'},console};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/queue/widget.js'),'utf8'),context);
  widget=context.createQueueWidget({rpc:async method=>{if(method==='thread/queue/add'){attempts++;throw new Error('timeout')}return {data:[],nextCursor:null}},
    getThreadId:()=> 't',isReadOnly:()=>false,isReady:()=>true,getDraft:()=> 'hola',getAttachments:()=>[],
    clearDraft(){cleared=true},clearAttachments(){},showNotice:value=>{notice=value}});
  widget.select('t'); mode.value='queue'; mode.listeners.change();
  assert.equal(mode.value,'now');
  assert.equal(await pending,false);
  assert.equal(attempts,1); assert.equal(cleared,false); assert.match(notice,/borrador se conservó/);
});

test('la aceptación de cola no muestra un aviso redundante', async () => {
  // Objetivo: mantener el mensaje encolado como confirmación visual sin añadir un banner.
  // Flujo: selección → aceptación del daemon → sin aviso adicional.
  const mode={value:'now',listeners:{},addEventListener(k,fn){this.listeners[k]=fn}};
  let widget,pending; const notices=[];
  const composer={requestSubmit(){pending=widget.enqueue({threadId:'t',input:[{type:'text',text:'hola'}],draftText:'hola',composerKey:'t',attachments:[]})}};
  const document={getElementById(id){return ({'submission-mode':mode,composer})[id] || null}};
  const context={document,CodexQueue,crypto:{randomUUID:()=> 'fixture'},console};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/queue/widget.js'),'utf8'),context);
  widget=context.createQueueWidget({rpc:async method=>method==='thread/queue/add'?{}:{data:[],nextCursor:null},getThreadId:()=> 't',isReadOnly:()=>false,isReady:()=>true,
    getDraft:()=> 'hola',getAttachments:()=>[],clearDraft(){},clearAttachments(){},showNotice:value=>notices.push(value)});
  widget.select('t'); mode.value='queue'; mode.listeners.change();
  assert.equal(await pending,true); assert.equal(notices.length,0);
});

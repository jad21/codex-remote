const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const domain = require('../../src/codex-web/threads/title.cjs');
const workspaceGrouping = require('../../src/codex-web/grouping.cjs');

class Element {
  constructor(tag='div') { this.tagName=tag.toUpperCase(); this.children=[]; this.attributes={}; this.listeners={}; this.classNames=new Set(); this.classList={
    add:name=>this.classNames.add(name), remove:name=>this.classNames.delete(name),
    toggle:(name,force)=>{if(force===undefined)force=!this.classNames.has(name);force?this.classNames.add(name):this.classNames.delete(name);return force;},
  }; this.hidden=false; this.disabled=false; this.textContent=''; this.value=''; this.parentElement=null; }
  append(...items) { for(const item of items){item.parentElement=this;this.children.push(item);} }
  setAttribute(name,value){this.attributes[name]=String(value);}
  getAttribute(name){return this.attributes[name] ?? null;}
  removeAttribute(name){delete this.attributes[name];}
  addEventListener(name,fn){(this.listeners[name] ||= []).push(fn);}
  dispatch(name,event={}){for(const fn of this.listeners[name]||[])fn({preventDefault(){},...event});}
  focus(){this.focused=true;}
  select(){this.selected=true;}
}

function setup({rpc=async()=>({}),context={threadId:'main',isReadOnly:false,isReady:true},onReadError=()=>{}}={}) {
  const title=new Element('button'); title.parentElement=new Element('header');
  const timers=new Map();let timerId=0;
  const composer=new Element('form');
  const document={title:'',getElementById:id=>id==='thread-title'?title:id==='composer'?composer:null,createElement:tag=>new Element(tag)};
  const sandbox={document,threadTitleDomain:domain,workspaceGrouping,threadSubagentsWidget:{updateName(){}},agentStatusToasts:{rename(){}},
    MutationObserver:class{observe(){}},setTimeout(fn){const id=++timerId;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},
    Math,Promise};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/threads/title-widget.js'),'utf8')+'\nthis.widget=threadTitleWidget;',sandbox);
  sandbox.widget.configure({rpc,getContext:()=>context,onReadError});
  return {widget:sandbox.widget,title,host:title.parentElement,composer,timers,fireTimers(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}}};
}

test('muestra proyecto abreviado del hilo seleccionado y no reutiliza rutas de otro hilo', () => {
  // Objetivo: conservar solo las dos carpetas visibles y mantener la ruta completa accesible.
  // ```mermaid
  // flowchart LR
  //   S[selección] --> P[carpeta padre y actual]
  //   C[cambio de hilo] --> H[sin ruta hasta recibir datos]
  // ```
  const context={threadId:'main',isReadOnly:false,isReady:true,cwd:'/home/jad21/proyectos/remoto',branch:'master'};
  const state=setup({context});
  state.widget.select('main','Título');
  const project=state.composer.children.find(node=>node.className==='thread-project-path');
  assert.equal(project.textContent,'proyectos/remoto · rama inicial: master');
  assert.equal(project.title,context.cwd);
  state.widget.contextChanged({id:'main',cwd:'/home/equipo/otro',gitInfo:{branch:'desarrollo'}});
  assert.equal(project.textContent,'equipo/otro · rama inicial: desarrollo');
  context.threadId='other';context.cwd='';context.branch='';state.widget.select('other','Otra');
  assert.equal(project.hidden,true);
  state.widget.contextChanged({id:'main',cwd:'/home/stale/incorrecto'});
  assert.equal(project.hidden,true);
});

test('short activation expands title while double click opens editor and saves one scoped request', async()=>{
  // Objetivo: separar la activación única del doble clic y confirmar el RPC sin modificar otros hilos.
  // ```mermaid
  // flowchart TD
  //   C[primer clic] --> T{segundo clic en 350 ms?}
  //   T -->|no| X[expandir y leer]
  //   T -->|sí| E[editor accesible]
  //   E --> S[un RPC thread/name/set]
  //   S --> N[notificación del mismo ID confirma]
  // ```
  const calls=[];const state=setup({rpc:async(method,params)=>{calls.push([method,params]);return {};}});
  state.widget.select('main','Título anterior');
  state.title.dispatch('click');
  assert.equal(state.title.getAttribute('aria-expanded'),'true');
  const rename=state.host.children[0];
  assert.equal(rename.hidden,true,'no hay botón visible de renombrado');
  assert.equal(state.title.getAttribute('aria-keyshortcuts'),'F2');
  state.title.dispatch('keydown',{key:'F2'});
  assert.equal(state.host.children.find(child=>child.className==='thread-title-editor').hidden,false);
  state.host.children.find(child=>child.className==='thread-title-editor').children[0].dispatch('keydown',{key:'Escape'});
  state.title.dispatch('dblclick',{detail:2});
  assert.equal(state.title.hidden,true);
  const editor=state.host.children.find(child=>child.className==='thread-title-editor');
  const [input,save,cancel]=editor.children;
  // Objetivo: mantener acciones identificables sin mostrar etiquetas de texto.
  assert.equal(save.getAttribute('aria-label'), 'Guardar título');
  assert.equal(cancel.getAttribute('aria-label'), 'Cancelar renombrado');
  assert.equal(save.textContent, '');
  assert.equal(cancel.textContent, '');
  input.value='  Revisión 🧪  ';
  save.dispatch('click');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls.filter(([method])=>method==='thread/name/set'),[['thread/name/set',{threadId:'main',name:'Revisión 🧪'}]]);
  assert.equal(calls.filter(([method])=>method==='thread/read').length,1,'only the earlier standalone activation read the title');
  assert.equal(editor.hidden,true,'an empty success result is still an RPC acknowledgement');
  state.widget.handleNotification('thread/name/updated',{threadId:'main',name:'Revisión 🧪'});
  assert.equal(state.title.textContent,'Revisión 🧪');
  assert.equal(state.title.hidden,false);
});

test('A to B to A selection invalidates an older pending save generation',async()=>{
  // Objetivo: una respuesta tardía de la primera selección A no debe cerrar ni cambiar la edición nueva de A.
  // ```mermaid
  // flowchart LR
  //   A1[selección A generación 1] --> P[petición pendiente]
  //   P --> B[selección B]
  //   B --> A2[selección A generación 3]
  //   P -->|respuesta antigua| D[descartar]
  // ```
  let finish;const context={threadId:'A',isReadOnly:false,isReady:true};
  const state=setup({rpc:()=>new Promise(resolve=>{finish=resolve;}),context});
  state.widget.select('A','Título A');state.title.dispatch('click');state.title.dispatch('keydown',{key:'F2'});
  const editor=state.host.children.find(child=>child.className==='thread-title-editor');
  editor.children[0].value='A nuevo';editor.children[1].dispatch('click');
  context.threadId='B';state.widget.select('B','Título B');context.threadId='A';state.widget.select('A','Título A revisado');
  state.title.dispatch('click');state.title.dispatch('keydown',{key:'F2'});
  const currentEditor=state.host.children.find(child=>child.className==='thread-title-editor');
  currentEditor.children[0].value='Edición nueva';
  finish({name:'A nuevo'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(currentEditor.hidden,false);
  assert.equal(currentEditor.children[0].value,'Edición nueva');
  assert.equal(state.title.textContent,'Título A revisado');
});

test('an external update during save remains authoritative and requires conflict resolution',async()=>{
  // Objetivo: una notificación ajena recibida durante el RPC no se reemplaza por la respuesta tardía de la edición.
  // ```mermaid
  // flowchart TD
  //   S[guardado pendiente] --> X[notificación externa]
  //   X --> C[preservar título externo y borrador]
  //   R[respuesta RPC] --> C
  //   C --> D[resolver antes de otro guardado]
  // ```
  let finish;const state=setup({rpc:()=>new Promise(resolve=>{finish=resolve;})});
  state.widget.select('main','Original');state.title.dispatch('click');state.title.dispatch('keydown',{key:'F2'});
  const editor=state.host.children.find(child=>child.className==='thread-title-editor');
  editor.children[0].value='Mi edición';editor.children[1].dispatch('click');
  state.widget.handleNotification('thread/name/updated',{threadId:'main',name:'Título externo'});
  finish({name:'Mi edición'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.title.textContent,'Título externo');
  assert.equal(editor.children[0].value,'Mi edición');
  assert.equal(editor.children[1].disabled,true);
  assert.equal(editor.children[4].hidden,false);
  editor.children[4].dispatch('click');
  assert.equal(state.title.textContent,'Título externo');
});

test('an own notification before the empty RPC acknowledgement confirms once without an extra rename',async()=>{
  // Objetivo: aceptar ambos órdenes posibles de notificación y RPC sin repetir la petición.
  // ```mermaid
  // flowchart LR
  //   Q[un RPC] --> N[notificación propia]
  //   N --> T[confirmar título y cerrar]
  //   Q --> A[ack vacío tardío]
  //   A --> T
  // ```
  let finish;let calls=0;const state=setup({rpc:method=>{if(method==='thread/name/set')calls++;return new Promise(resolve=>{finish=resolve;});}});
  state.widget.select('main','Antes');state.title.dispatch('click');state.title.dispatch('keydown',{key:'F2'});
  const editor=state.host.children.find(child=>child.className==='thread-title-editor');
  editor.children[0].value='Confirmado';editor.children[1].dispatch('click');editor.children[1].dispatch('click');
  assert.equal(calls,1);
  state.widget.handleNotification('thread/name/updated',{threadId:'main',name:'Confirmado'});
  assert.equal(editor.hidden,true);
  finish({});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.title.textContent,'Confirmado');assert.equal(calls,1);
});

test('cancel and RPC failure preserve the prior title or typed retry draft without unintended writes',async()=>{
  // Objetivo: cancelar no llama al daemon y un error de escritura conserva el borrador para reintentar.
  // ```mermaid
  // flowchart TD
  //   E[editor] -->|Escape| C[cerrar sin RPC]
  //   E -->|Guardar y falla| P[conservar texto y error]
  //   P --> R[permitir reintento]
  // ```
  let calls=0;const state=setup({rpc:async method=>{if(method==='thread/name/set')calls++;throw new Error('timeout sintético');}});
  state.widget.select('main','Título original');state.title.dispatch('click');state.title.dispatch('keydown',{key:'F2'});
  let editor=state.host.children.find(child=>child.className==='thread-title-editor');
  editor.children[0].value='Borrador intacto';editor.children[0].dispatch('keydown',{key:'Escape'});
  assert.equal(calls,0);assert.equal(state.title.textContent,'Título original');
  state.title.dispatch('keydown',{key:'F2'});editor.children[0].value='Borrador intacto';
  editor.children[1].dispatch('click');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,1);assert.equal(editor.children[0].value,'Borrador intacto');
  assert.match(editor.children[3].textContent,/timeout sintético/);assert.equal(editor.children[1].disabled,false);
});

test('pointer movement never opens the editor and a notification conflict preserves the typed draft',()=>{
  // Objetivo: permitir scroll/selección nativa y requerir resolución explícita del cambio externo.
  // ```mermaid
  // flowchart TD
  //   D[pointerdown] --> M[scroll o selección nativa]
  //   M --> X[sin temporizador ni edición]
  //   E[edición activa] --> U[actualización externa]
  //   U --> C[conservar borrador y pedir resolución]
  // ```
  const state=setup();state.widget.select('main','Original');
  state.title.dispatch('click');state.title.dispatch('pointerdown',{button:0,clientX:2,clientY:2});
  state.title.dispatch('pointermove',{clientX:20,clientY:2});state.fireTimers();
  assert.equal(state.title.hidden,false);
  state.title.dispatch('keydown',{key:'F2'});
  const editor=state.host.children.find(child=>child.className==='thread-title-editor');
  const [input,save,cancel,status,accept,keep]=editor.children;
  input.value='Mi borrador';
  state.widget.handleNotification('thread/name/updated',{threadId:'main',name:'Cambio remoto'});
  assert.equal(input.value,'Mi borrador');
  assert.equal(save.disabled,true);
  assert.equal(accept.hidden,false);assert.equal(keep.hidden,false);
  keep.dispatch('click');
  assert.equal(input.value,'Mi borrador');assert.equal(save.disabled,false);
});

test('selection changes and readonly or disconnected contexts cannot send rename RPC',async()=>{
  // Objetivo: mantener la política de solo lectura y descartar respuestas que pertenezcan a otra selección.
  // ```mermaid
  // flowchart LR
  //   C[contexto de selección] --> R{editable y conectado?}
  //   R -->|no| B[no enviar RPC]
  //   R -->|sí| Q[petición ligada al ID]
  //   Q --> S{selección aún coincide?}
  //   S -->|no| D[descartar efecto visual]
  // ```
  let calls=0;const context={threadId:'child',isReadOnly:true,isReady:true};
  const state=setup({rpc:async()=>{calls++;return {};},context});
  state.widget.select('child','Subagente');
  state.title.dispatch('keydown',{key:'F2'});
  assert.equal(state.host.children.find(child=>child.className==='thread-title-editor').hidden,true);
  state.widget.select('main','Principal');
  context.threadId='main';context.isReadOnly=false;context.isReady=false;
  state.widget.select('main','Principal');
  assert.equal(state.host.children[0].hidden,true);
  assert.equal(calls,0);
});

test('a short title click expands and reads the current daemon name without mutating the thread',async()=>{
  // Objetivo: mantener la expansión y refrescar solo el nombre leído de la selección actual.
  // ```mermaid
  // flowchart TD
  //   C[click corto] --> E[alternar expansión]
  //   C --> R[thread/read, includeTurns=false]
  //   R -->|mismo ID y nombre válido| U[actualizar título]
  //   R -->|error o nombre ausente| P[preservar título anterior]
  // ```
  const calls=[];const errors=[];const state=setup({rpc:async(method,params)=>{calls.push([method,params]);return {thread:{id:'main',name:'Nombre remoto'}};},onReadError:error=>errors.push(error.message)});
  state.widget.select('main','Nombre cacheado');state.title.dispatch('click');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.title.getAttribute('aria-expanded'),'true');
  assert.equal(state.title.textContent,'Nombre remoto');
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'thread/read');
  assert.equal(calls[0][1].threadId,'main');
  assert.equal(calls[0][1].includeTurns,false);
  assert.deepEqual(errors,[]);
});

test('a newer WebSocket title and a changed selection win over late title reads',async()=>{
  // Objetivo: descartar lecturas fuera de orden y no reemplazar una notificación más reciente.
  // ```mermaid
  // flowchart LR
  //   R1[read de A pendiente] --> N[notificación A más nueva]
  //   R1 -->|tardía| D[descartar]
  //   R2[read de A] --> B[selección B]
  //   R2 -->|tardía| D
  // ```
  const pending=[];const context={threadId:'A',isReadOnly:false,isReady:true};
  const state=setup({rpc:(method,params)=>new Promise(resolve=>pending.push({method,params,resolve})),context});
  state.widget.select('A','A inicial');state.title.dispatch('click');
  state.widget.handleNotification('thread/name/updated',{threadId:'A',name:'A notificación'});
  pending[0].resolve({thread:{id:'A',name:'A lectura vieja'}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.title.textContent,'A notificación');
  state.title.dispatch('click');
  context.threadId='B';state.widget.select('B','B título');state.title.dispatch('click');
  const last=pending.at(-1);last.resolve({thread:{id:'B',name:'B remoto'}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.title.textContent,'B remoto');
  assert.equal(pending.length,3);
});

test('title reads deduplicate in flight, skip selections without an ID, and report failures without changing the title',async()=>{
  // Objetivo: limitar lecturas redundantes y explicitar fallos sin inventar nombres ni mutar el hilo.
  // ```mermaid
  // flowchart TD
  //   C[click corto] --> I{lectura de esta selección en curso?}
  //   I -->|sí| D[reusar petición]
  //   I -->|no e ID presente| R[thread/read]
  //   I -->|sin ID o falla| P[preservar título]
  // ```
  let finish;const errors=[];let calls=0;
  const state=setup({rpc:()=>{calls++;return new Promise((resolve,reject)=>{finish={resolve,reject};});},onReadError:error=>errors.push(error.message)});
  state.widget.select(null,null);state.title.dispatch('click');assert.equal(calls,0);
  state.widget.select('main','Conservado');state.title.dispatch('click');state.title.dispatch('click');
  assert.equal(calls,1);
  finish.reject(new Error('desconexión sintética'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.title.textContent,'Conservado');
  assert.deepEqual(errors,['desconexión sintética']);
});

test('a successful explicit set_thread_title completion refreshes only the selected target and deduplicates repeats',async()=>{
  // Objetivo: leer el título confirmado del hilo indicado solo tras finalización exitosa y una vez por evento.
  // ```mermaid
  // flowchart TD
  //   C[item/completed válido] --> D{evento repetido?}
  //   D -->|sí| X[no volver a leer]
  //   D -->|no y destino seleccionado| R[thread/read de destino]
  //   D -->|otro hilo o evento fallido| X
  // ```
  const calls=[];
  const state=setup({rpc:async(method,params)=>{calls.push([method,params]);return method==='thread/read'?{thread:{id:params.threadId,name:'Título confirmado'}}:{};}});
  state.widget.select('child-1','Título anterior');
  const event={threadId:'child-1',turnId:'turn-1',item:{id:'item-1',type:'mcpToolCall',server:'codex_tui',tool:'set_thread_title',status:'completed'}};
  state.widget.handleNotification('item/completed',event);
  state.widget.handleNotification('item/completed',event);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls.filter(([method])=>method==='thread/read').map(([,params])=>params.threadId),['child-1']);
  assert.equal(state.title.textContent,'Título confirmado');
  state.widget.select('main','Principal');
  state.widget.handleNotification('item/completed',{...event,turnId:'turn-2',item:{...event.item,id:'item-2'}});
  state.widget.handleNotification('item/completed',{...event,turnId:'turn-3',item:{...event.item,id:'item-3',status:'failed'}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.filter(([method])=>method==='thread/read').length,1,'other-thread and failed events do not refresh the current header');
});

test('long press and context menu remain native while F2 and double click rename',()=>{
  // Objetivo: no interferir con selección/contexto nativos y mantener gestos de renombrado accesibles.
  // ```mermaid
  // flowchart TD
  //   L[long-press] --> N[sin edición]
  //   C[contextmenu del navegador] --> P[menú nativo]
  //   D[doble clic] --> E[editor]
  //   F[F2 con foco] --> E
  // ```
  const state=setup();state.widget.select('main','Título');
  let prevented=false;
  state.title.dispatch('contextmenu',{preventDefault(){prevented=true;}});
  assert.equal(prevented,false);
  assert.equal(state.host.children[0].hidden,true);
  state.title.dispatch('pointerdown',{button:0,clientX:1,clientY:1});state.fireTimers();
  assert.equal(state.host.children.find(child=>child.className==='thread-title-editor').hidden,true);
  state.title.dispatch('keydown',{key:'F2'});
  assert.equal(state.host.children.find(child=>child.className==='thread-title-editor').hidden,false);
});

test('a tool argument targeting another thread cannot refresh the currently selected header',async()=>{
  // Objetivo: respetar destino explícito del tool y fallar cerrado frente a una sesión distinta seleccionada.
  // ```mermaid
  // flowchart LR
  //   E[threadId del evento + target en argumentos] --> D{target seleccionado?}
  //   D -->|no| X[no leer ni cambiar encabezado]
  //   D -->|sí| R[thread/read target]
  // ```
  const calls=[];
  const state=setup({rpc:async(method,params)=>{calls.push([method,params]);return {thread:{id:params.threadId,name:'no debe aplicarse'}};}});
  state.widget.select('child-visible','Título visible');
  state.widget.handleNotification('item/completed',{threadId:'child-parent',turnId:'turn-1',item:{id:'item-1',type:'mcpToolCall',server:'codex_tui',tool:'set_thread_title',status:'completed',arguments:{threadId:'child-target'}}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.some(([method])=>method==='thread/read'),false);
  assert.equal(state.title.textContent,'Título visible');
});

test('a title read started before editing reports a conflict when an external name arrives late',async()=>{
  // Objetivo: una lectura tardía no permite sobrescribir un título externo ni descarta la edición activa.
  // ```mermaid
  // flowchart TD
  //   C[click inicia thread/read] --> E[abrir editor y escribir borrador]
  //   C --> R[respuesta con título externo]
  //   R --> X[conservar borrador y marcar conflicto]
  // ```
  let finishRead;
  const state=setup({rpc:()=>new Promise(resolve=>{finishRead=resolve;})});
  state.widget.select('main','Título original');
  state.title.dispatch('click');
  state.title.dispatch('keydown',{key:'F2'});
  const editor=state.host.children.find(child=>child.className==='thread-title-editor');
  editor.children[0].value='Mi borrador intacto';
  finishRead({thread:{id:'main',name:'Nombre externo'}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(editor.children[0].value,'Mi borrador intacto');
  assert.equal(state.title.textContent,'Nombre externo');
  assert.equal(editor.children[1].disabled,true);
  assert.equal(editor.children[4].hidden,false);
  assert.equal(editor.children[5].hidden,false);
});

test('single tap refreshes after its window and double tap edits once without a duplicate read',async()=>{
  // Objetivo: distinguir toque único de doble toque sin ejecutar lecturas ni alternar dos veces durante el gesto.
  // ```mermaid
  // flowchart TD
  //   C[primer click/tap] --> W[espera ventana breve]
  //   W -->|sin segundo| R[leer y expandir]
  //   C -->|segundo dentro de ventana| E[editar una vez, sin leer]
  // ```
  const calls=[];const state=setup({rpc:async(method,params)=>{calls.push([method,params]);return {thread:{id:'main',name:'Actualizado'}};}});
  state.widget.select('main','Anterior');
  state.title.dispatch('click',{detail:1});
  assert.equal(calls.length,0);
  state.title.dispatch('click',{detail:2});
  assert.equal(state.host.children.find(child=>child.className==='thread-title-editor').hidden,false);
  assert.equal(calls.length,0,'double tap does not read the title');
  state.host.children.find(child=>child.className==='thread-title-editor').children[2].dispatch('click');
  state.widget.select('main','Anterior');
  state.title.dispatch('click',{detail:1});
  assert.equal(calls.length,0);
  state.fireTimers();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.filter(([method])=>method==='thread/read').length,1);
  assert.equal(state.title.getAttribute('aria-expanded'),'true');
  assert.equal(state.title.textContent,'Actualizado');
});

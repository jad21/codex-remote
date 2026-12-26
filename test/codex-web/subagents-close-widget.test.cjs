const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const navigation = require('../../src/codex-web/threads/navigation.cjs');

test('el botón de cierre del panel de agentes actúa sin esperar el temporizador', () => {
  // Objetivo: cerrar inmediatamente y devolver el foco sin alterar la sesión.
  // Flujo: panel visible → clic en cerrar → oculto y aria-expanded falso.
  const nodes=[];
  function element(tag){const node={tag,children:[],attributes:{},listeners:{},dataset:{},classList:{toggle(){}},
    append(...items){this.children.push(...items);items.forEach(item=>{item.parentElement=this})},
    setAttribute(k,v){this.attributes[k]=v}, addEventListener(k,fn){this.listeners[k]=fn},
    contains(){return false},remove(){this.removed=true},focus(){this.focused=true},querySelector(){return null},insertBefore(){}};
    nodes.push(node);return node;}
  const topbar=element('topbar'), title=element('title'), chat=element('chat'), model=element('model'); title.parentElement=topbar;
  const document={createElement:element,createElementNS:(_,tag)=>element(tag),getElementById(id){return ({'thread-title':title,chat,'selected-model-status':model})[id] || element(id)},querySelector(){return null},addEventListener(){},dispatchEvent(){}};
  const window={addEventListener(){},matchMedia:()=>({matches:true})};
  const context={document,window,threadNavigationDomain:navigation,Event:class{},setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/threads/subagents-widget.js'),'utf8'),context);
  const panel=nodes.find(node=>node.className==='subagents-panel');
  const trigger=nodes.find(node=>node.className==='subagents-toggle');
  const close=nodes.find(node=>node.className==='subagents-close');
  panel.hidden=false; trigger.setAttribute('aria-expanded','true');
  close.listeners.click();
  assert.equal(panel.hidden,true); assert.equal(trigger.attributes['aria-expanded'],'false'); assert.equal(trigger.focused,true);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const skillCatalog = require('../../src/codex-web/skills/catalog.cjs');

test('el selector se cierra al tocar fuera y conserva el borrador', () => {
  // Objetivo: distinguir la interacción dentro del selector de un toque externo.
  // Flujo: abrir → tocar dentro: mantener → tocar fuera: cerrar sin alterar borrador.
  const nodes = [];
  const documentListeners = {};
  function element(tag) {
    const node = { tag, children: [], attributes: {}, listeners: {}, value: '',
      append(...items) { this.children.push(...items); },
      prepend(item) { this.children.unshift(item); },
      insertBefore(item, reference) { const index = this.children.indexOf(reference); this.children.splice(index < 0 ? this.children.length : index, 0, item); },
      querySelector(selector) { return selector === '.context-indicator' ? this.context : null; },
      replaceChildren(...items) { this.children = items; },
      setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(type, fn) { this.listeners[type] = fn; },
      contains(target) { return this === target || this.children.some(child => child.contains(target)); },
      focus() {} };
    nodes.push(node); return node;
  }
  const model = element('model');
  model.context = element('context');
  model.append(model.context);
  const document = { createElement: element, createElementNS: (_, tag) => element(tag), getElementById: () => model,
    addEventListener(type, fn) { documentListeners[type] = fn; } };
  const prompt = { value: 'Borrador intacto' };
  const code = fs.readFileSync(require.resolve('../../src/codex-web/skills/widget.js'), 'utf8');
  const create = vm.runInNewContext(`${code}\ncreateSkillPicker`, { document, skillCatalog });
  const picker = create({ listSkills: () => new Promise(() => {}), getCwd: () => '/test', prompt });
  const toolbar = element('parent');
  picker.mount(toolbar);
  const button = nodes.find(node => node.className === 'skills-toggle');
  const panel = nodes.find(node => node.className === 'skills-panel');
  // Objetivo: colocar Skills en la barra inferior sin alterar el indicador de contexto.
  // Flujo: montar → barra del compositor → nombre accesible.
  assert.equal(toolbar.children[0].className, 'skill-picker');
  assert.equal(model.children[0], model.context);
  assert.equal(button.attributes['aria-label'], 'Skills');
  button.listeners.click();
  assert.equal(panel.hidden, false);
  // Objetivo: permitir cerrar el panel inmediatamente sin modificar el borrador.
  // Flujo: abrir → cerrar con botón → abrir nuevamente.
  const close = nodes.find(node => node.className === 'skills-close');
  close.listeners.click();
  assert.equal(panel.hidden, true);
  button.listeners.click();
  assert.equal(panel.hidden, false);
  documentListeners.pointerdown({ target: panel.children[0] });
  assert.equal(panel.hidden, false);
  documentListeners.pointerdown({ target: element('outside') });
  assert.equal(panel.hidden, true);
  assert.equal(button.attributes['aria-expanded'], 'false');
  assert.equal(prompt.value, 'Borrador intacto');
});

test('filtra resultados descriptivos e inserta una skill al seleccionarla', async () => {
  // Objetivo: elegir un resultado directamente sin botón adicional y sin perder el borrador.
  // Flujo: abrir → filtrar nombre o descripción → tocar resultado → insertar y cerrar.
  const nodes = [];
  function element(tag) {
    const node = {tag,children:[],attributes:{},listeners:{},value:'',
      append(...items){this.children.push(...items)}, prepend(item){this.children.unshift(item)},
      insertBefore(item,ref){this.children.splice(Math.max(0,this.children.indexOf(ref)),0,item)},
      querySelector(selector){return selector === '.context-indicator' ? this.context || null : null}, replaceChildren(...items){this.children=items},
      setAttribute(k,v){this.attributes[k]=v}, addEventListener(k,fn){this.listeners[k]=fn},
      contains(target){return this===target || this.children.some(child=>child.contains(target))}, focus(){}};
    nodes.push(node); return node;
  }
  const model=element('model'); model.context=element('context'); model.append(model.context);
  const document={createElement:element,createElementNS:(_,tag)=>element(tag),getElementById:()=>model,addEventListener(){}};
  const prompt={value:'Hola',selectionStart:4,selectionEnd:4,setSelectionRange(){},dispatchEvent(){},focus(){}};
  const Event = class { constructor(type){this.type=type} };
  const code=fs.readFileSync(require.resolve('../../src/codex-web/skills/widget.js'),'utf8');
  const create=vm.runInNewContext(`${code}\ncreateSkillPicker`,{document,skillCatalog,Event});
  const picker=create({getCwd:()=>'/test',prompt,listSkills:async()=>({data:[{cwd:'/test',skills:[
    {name:'arch-go',description:'Diseña paquetes',enabled:true,interface:{displayName:'Arquitectura Go'}},
    {name:'goal',description:'Ejecuta planes',enabled:true},
  ]}]})});
  picker.mount(element('parent'));
  const button=nodes.find(node=>node.className==='skills-toggle');
  button.listeners.click();
  await new Promise(resolve=>setImmediate(resolve));
  const query=nodes.find(node=>node.tag==='input'); query.value='paquetes'; query.listeners.input();
  const list=nodes.find(node=>node.className==='skills-results');
  assert.equal(list.children.length,1);
  const option=list.children[0].children[0];
  assert.equal(option.children[0].textContent,'Arquitectura Go · $arch-go');
  assert.equal(option.children[1].textContent,'Diseña paquetes');
  option.listeners.click();
  assert.equal(prompt.value,'Hola $arch-go ');
  assert.equal(nodes.find(node=>node.className==='skills-panel').hidden,true);
});

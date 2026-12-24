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
  picker.mount(element('parent'));
  const button = nodes.find(node => node.className === 'skills-toggle');
  const panel = nodes.find(node => node.className === 'skills-panel');
  // Objetivo: ubicar Skills junto al contexto manteniendo un nombre accesible para el icono.
  // Flujo: montar → fila del modelo → Skills antes del indicador.
  assert.equal(model.children[0].className, 'skill-picker');
  assert.equal(model.children[1], model.context);
  assert.equal(button.attributes['aria-label'], 'Skills');
  button.listeners.click();
  assert.equal(panel.hidden, false);
  documentListeners.pointerdown({ target: panel.children[0] });
  assert.equal(panel.hidden, false);
  documentListeners.pointerdown({ target: element('outside') });
  assert.equal(panel.hidden, true);
  assert.equal(button.attributes['aria-expanded'], 'false');
  assert.equal(prompt.value, 'Borrador intacto');
});

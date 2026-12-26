const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const contextDomain = require('../../src/codex-web/context/usage.cjs');

test('el indicador abre estatus con el contexto real incluso sin límites de cuenta', () => {
  // Objetivo: el indicador compacto es un control accesible que reutiliza el diálogo existente.
  // Flujo: contexto real → indicador → clic → diálogo con datos reales.
  const nodes = [];
  function element(tag) {
    const node = { tag, children: [], attributes: {}, style: { setProperty() {} }, open: false,
      append(...items) { this.children.push(...items); }, prepend(item) { this.children.unshift(item); },
      replaceChildren(...items) { this.children = items; }, setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(type, fn) { this[type] = fn; }, showModal() { this.open = true; }, close() { this.open = false; }, remove() {} };
    nodes.push(node); return node;
  }
  const model = element('div'), settings = element('div'), body = element('body');
  const document = { createElement: element, body, getElementById: () => model, querySelector: () => settings };
  const code = fs.readFileSync(require.resolve('../../src/codex-web/context/widget.js'), 'utf8');
  const widget = vm.runInNewContext(`${code}\ncontextWidget`, { document, contextDomain });
  widget.select('thread');
  // Objetivo: permitir abrir estatus sin inventar un porcentaje antes de recibir datos.
  // Flujo: contexto ausente → círculo neutro → estatus disponible.
  const button = nodes.find(n => n.className === 'context-progress-toggle');
  assert.equal(button.hidden, false);
  assert.match(button.attributes['aria-label'], /no disponible/i);
  assert.equal(button.attributes['data-context-state'], 'unavailable');
  button.click();
  const dialog = nodes.find(n => n.tag === 'dialog');
  assert.equal(dialog.open, true);
  assert.ok(nodes.some(n => n.textContent === 'No disponible'));
  dialog.close();
  widget.handleNotification('thread/tokenUsage/updated', { threadId: 'thread', tokenUsage: { last: { totalTokens: 80 }, modelContextWindow: 200 } });
  assert.equal(button.tag, 'button');
  assert.match(button.attributes['aria-label'], /60%/);
  assert.equal(button.attributes['data-context-state'], 'available');
  button.click();
  assert.equal(dialog.open, true);
  assert.ok(nodes.some(n => n.textContent === '60% disponible · 80 / 200 tokens usados'));
});

test('el indicador sigue el ID seleccionado y no mezcla ventanas de padre e hijo', () => {
  // Objetivo: demostrar que navegar entre padre e hijo conserva datos separados y el último dato propio.
  // ```mermaid
  // flowchart LR
  //   P[actualización padre] --> S[seleccionar hijo: desconocido]
  //   C[actualización hijo] --> H[mostrar ventana hija]
  //   P2[otra actualización padre] --> H
  //   H -->|volver al padre| P
  // ```
  const nodes = [];
  function element(tag) {
    const node = { tag, children: [], attributes: {}, style: { setProperty() {} }, open: false,
      append(...items) { this.children.push(...items); }, prepend(item) { this.children.unshift(item); },
      replaceChildren(...items) { this.children = items; }, setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(type, fn) { this[type] = fn; }, showModal() { this.open = true; }, close() { this.open = false; }, remove() {} };
    nodes.push(node); return node;
  }
  const document = { createElement: element, body: element('body'), getElementById: () => element('model'), querySelector: () => element('settings') };
  const code = fs.readFileSync(require.resolve('../../src/codex-web/context/widget.js'), 'utf8');
  const widget = vm.runInNewContext(`${code}\ncontextWidget`, { document, contextDomain });
  const button = nodes.find((node) => node.className === 'context-progress-toggle');
  widget.select('parent');
  widget.handleNotification('thread/tokenUsage/updated', { threadId: 'parent', tokenUsage: { last: { totalTokens: 40 }, modelContextWindow: 100 } });
  assert.match(button.attributes['aria-label'], /60%/);
  widget.select('child');
  assert.match(button.attributes['aria-label'], /no disponible/i);
  widget.handleNotification('thread/tokenUsage/updated', { threadId: 'parent', tokenUsage: { last: { totalTokens: 90 }, modelContextWindow: 100 } });
  assert.match(button.attributes['aria-label'], /no disponible/i);
  widget.handleNotification('thread/tokenUsage/updated', { threadId: 'child', tokenUsage: { last: { totalTokens: 25 }, modelContextWindow: 100 } });
  assert.match(button.attributes['aria-label'], /75%/);
  widget.select('parent');
  assert.match(button.attributes['aria-label'], /10%/);
});

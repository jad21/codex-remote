const test = require('node:test');
const assert = require('node:assert/strict');
require('../../src/codex-web/questions/model.cjs');

class ElementStub {
  constructor(tagName) { this.tagName = tagName.toUpperCase(); this.children = []; this.listeners = new Map(); this.value = ''; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = [...children]; }
  addEventListener(name, callback) { this.listeners.set(name, callback); }
  setAttribute(name, value) { this[name] = value; }
  focus() {}
  fire(name) { this.listeners.get(name)?.({ target: this }); }
}

global.document = {
  createElement: (tag) => new ElementStub(tag),
  createTextNode: (text) => ({ textContent: text }),
};
require('../../src/codex-web/questions/widget.js');

function find(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.children || []) {
    const found = find(child, predicate);
    if (found) return found;
  }
  return null;
}

test('keeps multiple async question cards separate and prepares an editable draft', () => {
  // Objetivo: cada pregunta tiene selección propia, texto adicional y acción explícita al escritor.
  // ```mermaid
  // flowchart LR
  //   Q1/Q2[question cards] --> S[select option + context]
  //   S --> P[prepare reviewable draft]
  //   P --> N[no automatic send]
  // ```
  const prepared = [];
  const widget = global.createAsyncQuestionsWidget({ onPrepare: (value) => { prepared.push(value); return true; } });
  const first = new ElementStub('li');
  const second = new ElementStub('li');
  widget.render(first, { title: 'Destino', question: '¿Dónde?', options: ['Local', 'Remoto'] }, 't1/i1/0', {
    ready: true, context: { itemId: 'i1', index: 0 },
  });
  widget.render(second, { question: '¿Qué detalle?' }, 't1/i2/0', { ready: true, context: { itemId: 'i2', index: 0 } });
  const firstOptions = [];
  const collectOptions = (node) => {
    if (node.tagName === 'INPUT') firstOptions.push(node);
    for (const child of node.children || []) collectOptions(child);
  };
  collectOptions(first);
  const firstText = find(first, (item) => item.className === 'async-question-additional');
  const firstPrepare = find(first, (item) => item.className === 'async-question-prepare');
  assert.equal(firstPrepare.disabled, true);
  firstOptions[0].fire('change');
  firstOptions[1].fire('change');
  firstText.value = 'Solo lectura';
  firstText.fire('input');
  assert.equal(firstPrepare.disabled, false);
  firstPrepare.fire('click');
  assert.equal(prepared.length, 1);
  assert.equal(prepared[0].draft, 'Destino\n¿Dónde?\nRespuesta seleccionada: Remoto\nContexto adicional: Solo lectura');
  assert.equal(prepared[0].context.itemId, 'i1');
  firstOptions[0].fire('change');
  firstPrepare.fire('click');
  assert.equal(prepared.length, 1, 'a prepared question must be edited in the writer, not appended twice');
  assert.equal(firstPrepare.disabled, true);
  const secondPrepare = find(second, (item) => item.className === 'async-question-prepare');
  assert.equal(secondPrepare.disabled, true, 'otra tarjeta no hereda la selección');
});

test('disables preparation for read-only child sessions and stale questions', () => {
  // Objetivo: no permitir preparar respuestas editables en un hilo hijo de solo lectura.
  // Flujo: readOnly → fieldset/botón bloqueados → ningún callback.
  let prepared = 0;
  const widget = global.createAsyncQuestionsWidget({ onPrepare: () => { prepared += 1; } });
  const root = new ElementStub('li');
  widget.render(root, { question: '¿Qué necesitas?' }, 'child/q/0', { ready: true, readOnly: true });
  const fieldset = find(root, (item) => item.className === 'structured-question async-question');
  const button = find(root, (item) => item.className === 'async-question-prepare');
  assert.equal(fieldset.disabled, true);
  assert.equal(button.disabled, true);
  button.fire('click');
  assert.equal(prepared, 0);
});

test('allows a prepared question to be prepared again after its writer block is removed', () => {
  // Objetivo: habilitar de nuevo la pregunta cuando el usuario elimina su respuesta del borrador.
  // ```mermaid
  // flowchart LR
  //   P[respuesta preparada] --> D[usuario la borra]
  //   D --> R[tarjeta se habilita]
  //   R --> P2[preparar de nuevo]
  // ```
  let preparations = 0;
  const widget = global.createAsyncQuestionsWidget({ onPrepare: () => { preparations += 1; return true; } });
  const root = new ElementStub('li');
  widget.render(root, { question: '¿Qué necesitas?' }, 'thread/turn/item/0', {
    ready: true, context: { threadId: 'thread', turnId: 'turn', itemId: 'item', index: 0 },
  });
  const answer = find(root, (item) => item.className === 'async-question-additional');
  const prepare = find(root, (item) => item.className === 'async-question-prepare');
  answer.value = 'Una explicación';
  answer.fire('input');
  prepare.fire('click');
  assert.equal(prepare.disabled, true);
  assert.equal(preparations, 1);
  widget.draftChanged('Nota manual; borré la respuesta preparada');
  assert.equal(prepare.disabled, false);
  prepare.fire('click');
  assert.equal(preparations, 2);
});

test('accumulates distinct answers with manual text and recovers a deleted answer', () => {
  // Objetivo: probar el ciclo completo de dos tarjetas y el borrador vigente sin enviar.
  // ```mermaid
  // flowchart LR
  //   M[texto manual] --> Q1[preparar respuesta 1]
  //   Q1 --> Q2[preparar respuesta 2]
  //   Q2 --> D[borrador acumulado]
  //   D --> E[eliminar bloque 1]
  //   E --> R[preparar bloque 1 otra vez]
  // ```
  const appended = new Map();
  let writer = 'Nota manual';
  const widget = global.createAsyncQuestionsWidget({
    onPrepare: ({ key, draft }) => {
      writer = global.CodexQuestions.appendAsyncResponseDraft(writer, draft, key, appended);
      widget.draftChanged(writer);
      return true;
    },
  });
  const firstRoot = new ElementStub('li');
  const secondRoot = new ElementStub('li');
  widget.render(firstRoot, { question: 'Primera pregunta' }, 'thread/turn/item/0', { ready: true });
  widget.render(secondRoot, { question: 'Segunda pregunta' }, 'thread/turn/item/1', { ready: true });
  const firstAnswer = find(firstRoot, (item) => item.className === 'async-question-additional');
  const secondAnswer = find(secondRoot, (item) => item.className === 'async-question-additional');
  firstAnswer.value = 'A'; firstAnswer.fire('input');
  find(firstRoot, (item) => item.className === 'async-question-prepare').fire('click');
  secondAnswer.value = 'B'; secondAnswer.fire('input');
  find(secondRoot, (item) => item.className === 'async-question-prepare').fire('click');
  assert.match(writer, /^Nota manual\n---\nPrimera pregunta\nRespuesta: A\n---\nSegunda pregunta\nRespuesta: B$/);
  writer = 'Nota manual\n---\nSegunda pregunta\nRespuesta: B';
  widget.draftChanged(writer);
  const firstPrepare = find(firstRoot, (item) => item.className === 'async-question-prepare');
  assert.equal(firstPrepare.disabled, false);
  firstPrepare.fire('click');
  assert.match(writer, /Primera pregunta\nRespuesta: A/);
  assert.match(writer, /Segunda pregunta\nRespuesta: B/);
});

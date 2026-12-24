const test = require('node:test');
const assert = require('node:assert/strict');
const { syncComposerSelector, applyComposerSelection } = require('../../src/codex-web/composer/widget.js');

test('mirrors real catalog options and preserves unavailable and blocked states', () => {
  // Objetivo: reflejar únicamente el catálogo existente y no habilitar opciones indisponibles.
  // Flujo: catálogo del diálogo → selector compacto → valores y estado equivalentes.
  const source = { options: [{ value: 'a', disabled: false }, { value: 'b', disabled: true }], value: 'a', disabled: false };
  const target = { replaceChildren(...items) { this.options = items; }, value: '', disabled: false };
  source.options.forEach(option => { option.cloneNode = () => ({ value: option.value, disabled: option.disabled }); });
  syncComposerSelector(source, target, false);
  assert.deepEqual(target.options, [{ value: 'a', disabled: false }, { value: 'b', disabled: true }]);
  assert.equal(target.value, 'a');
  assert.equal(target.disabled, false);
  syncComposerSelector(source, target, true);
  assert.equal(target.disabled, true);
});

test('applies a compact selection through the existing settings change event', () => {
  // Objetivo: reutilizar la validación y persistencia existentes del diálogo.
  // Flujo: elegir valor → actualizar control original → disparar change.
  const events = [];
  const source = { value: '', dispatchEvent(event) { events.push(event.type); } };
  applyComposerSelection(source, { value: 'high' });
  assert.equal(source.value, 'high');
  assert.deepEqual(events, ['change']);
});

test('places the existing attachment control immediately after skills', () => {
  // Objetivo: mover el control original sin reemplazar su input ni sus adjuntos.
  // Flujo: etiqueta de adjuntos → fila del escritor → después de Skills.
  const { placeComposerAttachment } = require('../../src/codex-web/composer/widget.js');
  const attachment = {}, input = {closest: () => attachment};
  const skill = {after(node) { this.next = node; }};
  const row = {querySelector: selector => selector === '.skill-picker' ? skill : null};
  placeComposerAttachment(row, input);
  assert.equal(skill.next, attachment);
});

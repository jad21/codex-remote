const test = require('node:test');
const assert = require('node:assert/strict');
const tags = require('../../src/codex-web/tags/model.cjs');

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.has(key) ? values.get(key) : null, setItem: (key, value) => values.set(key, value) };
}

// Objetivo: separar filtros y recientes por navegador mientras ordena recencia antes del catálogo.
// Flujo: navegador A usa tag B → preferencias locales → catálogo compartido ordenado.
test('tag preferences persist local filter and recently-used ordering', () => {
  const storage = memoryStorage();
  const first = tags.createTagPreferences(storage);
  first.setFilter({ tagIds: ['tag-b'], untagged: false });
  first.touch('tag-b');
  const second = tags.createTagPreferences(storage);
  const anotherDevice = tags.createTagPreferences(memoryStorage());
  assert.deepEqual(second.filter(), { tagIds: ['tag-b'], untagged: false });
  assert.deepEqual(anotherDevice.filter(), { tagIds: [], untagged: false });
  assert.deepEqual(tags.orderTags([
    { id: 'tag-a', name: 'Alpha' }, { id: 'tag-b', name: 'Beta' }, { id: 'tag-c', name: 'Gamma' },
  ], second.recent()).map((item) => item.id), ['tag-b', 'tag-a', 'tag-c']);
});

// Objetivo: filtrar por cualquiera de varios tags o por conversaciones sin tags.
// Criterio: el estado compartido solo aporta asignaciones; la selección permanece local.
test('tag filters match any selected tag and the untagged group', () => {
  const snapshot = { assignments: { 'thread-a': ['tag-a'], 'thread-b': ['tag-b'], 'thread-c': [] } };
  assert.equal(tags.matchesTagFilter('thread-a', snapshot, { tagIds: ['tag-a', 'tag-b'], untagged: false }), true);
  assert.equal(tags.matchesTagFilter('thread-b', snapshot, { tagIds: ['tag-a', 'tag-b'], untagged: false }), true);
  assert.equal(tags.matchesTagFilter('thread-c', snapshot, { tagIds: ['tag-a'], untagged: true }), true);
  assert.equal(tags.matchesTagFilter('thread-b', snapshot, { tagIds: ['tag-a'], untagged: true }), false);
});

// Objetivo: combinar filtro de tags con ocultamiento base de carpeta/no cargada en un solo lugar.
// Criterio: cambiar/limpiar tags restaura visibilidad normal sin levantar un colapso ajeno.
test('row visibility recalculates tags while preserving workspace-hidden state', () => {
  const calls = [];
  const row = { hidden: false, classList: { toggle: (...args) => calls.push(args) } };
  assert.equal(tags.applyTagVisibility(row, { baseHidden: false, filtered: true }), true);
  assert.equal(row.hidden, true);
  assert.equal(tags.applyTagVisibility(row, { baseHidden: false, filtered: false }), false);
  assert.equal(row.hidden, false);
  assert.equal(tags.applyTagVisibility(row, { baseHidden: true, filtered: false }), true);
  assert.equal(row.hidden, true);
  assert.deepEqual(calls.map(([name, enabled]) => [name, enabled]), [
    ['tag-filter-hidden', true], ['tag-filter-hidden', false], ['tag-filter-hidden', false],
  ]);
});

// Objetivo: encontrar tags por nombre sin exponer HTML dinámico.
// Criterio: búsqueda parcial, sin distinguir mayúsculas, y consulta vacía devuelve todo.
test('tag search uses names and is case insensitive', () => {
  const catalog = [{ id: 'a', name: 'Trabajo' }, { id: 'b', name: 'Casa' }];
  assert.deepEqual(tags.searchTags(catalog, 'TRA').map((item) => item.id), ['a']);
  assert.equal(tags.searchTags(catalog, '').length, 2);
});

// Objetivo: escoger texto legible en el picker y advertir solo si no se alcanza contraste AA.
// Criterio: colores válidos ofrecen negro/blanco; el color no reemplaza el nombre del tag.
test('tag color preview computes readable text and low-contrast warning', () => {
  assert.equal(tags.colorContrast('#ffffff').text, '#111111');
  assert.equal(tags.colorContrast('#000000').text, '#ffffff');
  assert.equal(tags.colorContrast('#777777').warning, true);
  assert.equal(tags.colorContrast('invalid').warning, true);
  assert.equal(tags.colorContrast('#ffffff').warning, false);
});

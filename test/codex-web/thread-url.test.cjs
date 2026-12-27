const test = require('node:test');
const assert = require('node:assert/strict');
const { threadIdFromLocation, threadPath } = require('../../src/codex-web/threads/navigation.cjs');

// Objetivo: mantener URLs legibles, estables y compatibles con enlaces anteriores.
// Flujo: path nuevo o consulta legacy → ID; formato inválido → sin selección.
test('thread URLs use a stable path and accept old query links', () => {
  assert.equal(threadPath('abc-123'), '/thread/abc-123');
  assert.equal(threadPath('á b'), '/thread/%C3%A1%20b');
  assert.equal(threadIdFromLocation('/thread/abc-123', ''), 'abc-123');
  assert.equal(threadIdFromLocation('/thread/%C3%A1%20b', ''), 'á b');
  assert.equal(threadIdFromLocation('/', '?thread=old-id'), 'old-id');
  assert.equal(threadIdFromLocation('/thread/new', '?thread=old'), 'new');
  for (const invalid of ['/thread/', '/thread/a/b', '/thread/%2F', '/thread/%ZZ', '/unknown']) {
    assert.equal(threadIdFromLocation(invalid, ''), null);
  }
});

// Objetivo: conservar el archivo solo al restaurar la misma sesión, sin mezclar sesiones.
// Flujo: URL de sesión con archivo → misma sesión conserva; otra sesión no lo hereda.
test('thread route preserves the current file only for the same thread', () => {
  const current = { pathname: '/thread/abc', search: '?workspace_file=%2Fworkspace%2Ffile.md&workspace_attachment=1' };
  assert.equal(threadPath('abc', current), '/thread/abc?workspace_file=%2Fworkspace%2Ffile.md&workspace_attachment=1');
  assert.equal(threadPath('other', current), '/thread/other');
});

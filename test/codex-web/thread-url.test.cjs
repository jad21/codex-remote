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

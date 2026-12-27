const test = require('node:test');
const assert = require('node:assert/strict');
const { initialSessionView } = require('../../src/codex-web/threads/navigation.cjs');

test('selecciona la vista inicial según viewport sin reemplazar enlaces directos', () => {
  // Objetivo: priorizar destino explícito y mostrar sesiones de inicio en móvil.
  // Flujo: enlace → conversación; sin enlace móvil → sesiones; sin enlace escritorio → chat nuevo.
  assert.equal(initialSessionView({ mobile: true, requestedThreadId: 't1' }), 'thread');
  assert.equal(initialSessionView({ mobile: true }), 'sessions');
  assert.equal(initialSessionView({ mobile: false }), 'new-thread');
});

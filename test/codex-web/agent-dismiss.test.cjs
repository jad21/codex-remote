const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldDismissToastGesture } = require('../../src/codex-web/agents/dismiss.cjs');

test('descarta al superar umbral horizontal hacia ambos lados', () => {
  // Objetivo: un gesto horizontal intencional descarta el aviso sin abrir el agente.
  // ```mermaid
  // flowchart LR
  //   D[desplazamiento horizontal] -->|umbral superado| X[descartar]
  //   D -->|izquierda o derecha| X
  // ```
  assert.equal(shouldDismissToastGesture(100, 20, 40, 23), true);
  assert.equal(shouldDismissToastGesture(20, 20, 85, 22), true);
});

test('conserva desplazamiento vertical, gestos cortos e igualdad diagonal', () => {
  // Objetivo: el swipe no roba scroll, tap ni gestos diagonales ambiguos.
  // ```mermaid
  // flowchart LR
  //   D[gesto] --> H{horizontal suficiente y dominante?}
  //   H -->|no| K[conservar aviso y scroll]
  // ```
  assert.equal(shouldDismissToastGesture(10, 10, 13, 80), false);
  assert.equal(shouldDismissToastGesture(10, 10, 45, 12), false);
  assert.equal(shouldDismissToastGesture(10, 10, 70, 70), false);
});

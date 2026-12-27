// Objetivo: navegar entre sesiones disponibles sin confundir gestos verticales con navegación.
const test = require('node:test');
const assert = require('node:assert/strict');
const { nextAvailableThread, isNextSessionSwipe } = require('../../src/codex-web/threads/navigation.cjs');

test('prioriza listos y recorre activos excluyendo la sesión actual', () => {
  // Criterio: la prioridad se aplica antes del orden circular y nunca inventa destinos.
  // ```mermaid
  // flowchart LR
  //   S[sesiones] --> R{hay listo distinto?}
  //   R -->|sí| L[siguiente listo]
  //   R -->|no| A[siguiente activo]
  // ```
  const entries=[{id:'a',key:'active'},{id:'b',key:'ready'},{id:'c',key:'ready'},{id:'d',key:'active'}];
  assert.equal(nextAvailableThread(entries,'a'),'b');
  assert.equal(nextAvailableThread(entries,'b'),'c');
  assert.equal(nextAvailableThread(entries.filter(item=>item.key==='active'),'a'),'d');
  assert.equal(nextAvailableThread([{id:'a',key:'active'}],'a'),null);
  assert.equal(nextAvailableThread([{id:'x',key:'idle'}],null),null);
});

test('requiere arrastre horizontal desde el borde derecho hacia adentro', () => {
  // Objetivo: conservar taps, desplazamiento vertical y gestos desde el centro.
  // ```mermaid
  // flowchart LR
  //   P[pointer] --> G{borde y desplazamiento válido?}
  //   G -->|sí| N[siguiente sesión]
  //   G -->|no| X[no navegar]
  // ```
  const gesture={width:390,startX:382,startY:200,endX:300,endY:206};
  assert.equal(isNextSessionSwipe(gesture),true);
  assert.equal(isNextSessionSwipe({...gesture,startX:300}),false);
  assert.equal(isNextSessionSwipe({...gesture,endX:375}),false);
  assert.equal(isNextSessionSwipe({...gesture,endY:300}),false);
  assert.equal(isNextSessionSwipe({...gesture,endX:390}),false);
});

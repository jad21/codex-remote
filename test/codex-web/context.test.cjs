const test = require('node:test');
const assert = require('node:assert/strict');
const { contextSnapshot, contextIndicatorPresentation, createContextStore } = require('../../src/codex-web/context/usage.cjs');

// La ventana se compara con la última petición, no con el consumo histórico acumulado.
test('calcula el contexto restante con el uso reciente', () => {
  const value = contextSnapshot({last:{totalTokens:80},total:{totalTokens:900},modelContextWindow:200});
  assert.deepEqual(value, {used:80, window:200, remaining:60});
});

// Cuando Codex no da ventana o uso reciente no debe inventarse un porcentaje.
test('no calcula datos ausentes o inválidos', () => {
  for (const value of [null, {}, {last:{totalTokens:3}}, {last:{totalTokens:-1},modelContextWindow:100}, {last:{totalTokens:3},modelContextWindow:0}]) {
    assert.equal(contextSnapshot(value), null);
  }
});

// Los eventos de una conversación no deben mostrarse en otra.
test('conserva el contexto por conversación y limita el porcentaje', () => {
  const store = createContextStore();
  store.update('a', {last:{totalTokens:300},modelContextWindow:200});
  assert.equal(store.get('a').remaining, 0);
  assert.equal(store.get('b'), null);
  store.update('b', {last:{totalTokens:50},modelContextWindow:200});
  assert.equal(store.get('b').remaining, 75);
});

// Objetivo: recuperar únicamente el último dato real por sesión tras recargar el navegador.
// ```mermaid
// flowchart LR
// A[Evento del daemon] --> B[Guardar por sesión] --> C[Recargar como último dato]
// ```
test('recupera el último contexto recibido sin mezclar sesiones y lo invalida al limpiar', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const first = createContextStore(storage);
  first.update('a', { last: { totalTokens: 80 }, modelContextWindow: 200 });
  const restored = createContextStore(storage);
  assert.equal(restored.get('a').remaining, 60);
  assert.equal(restored.isRestored('a'), true);
  assert.equal(restored.get('b'), null);
  assert.match(contextIndicatorPresentation(restored.get('a'), true).description, /último dato recibido/i);
  restored.update('a', { last: { totalTokens: 100 }, modelContextWindow: 200 });
  assert.equal(restored.isRestored('a'), false);
  restored.clear('a');
  assert.equal(createContextStore(storage).get('a'), null);
});

// Objetivo: ignorar valores guardados corruptos y seguir mostrando solo datos válidos.
// ```mermaid
// flowchart LR
// A[Almacenamiento inválido] --> B[Sin dato] --> C[Esperar daemon]
// ```
test('ignora contexto guardado inválido y almacenamiento inaccesible', () => {
  assert.equal(createContextStore({getItem: () => '{mal'}).get('a'), null);
  const denied = createContextStore({getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }});
  assert.equal(denied.get('a'), null);
  assert.equal(denied.update('a', { last: { totalTokens: 80 }, modelContextWindow: 200 }).remaining, 60);
});

// El botón global solo debe existir cuando el daemon informa porcentajes válidos.
test('extrae límites de cuenta sin inventar ventanas ausentes', () => {
  const { accountLimits } = require('../../src/codex-web/context/usage.cjs');
  assert.deepEqual(accountLimits({rateLimits:null}), []);
  assert.deepEqual(accountLimits({rateLimits:{primary:{usedPercent:20,windowDurationMins:300},secondary:null}}), [
    {name:'Principal', used:20, minutes:300, resetsAt:null},
  ]);
  assert.deepEqual(accountLimits({rateLimits:{primary:{usedPercent:null}}}), []);
});

// El estado conserva los datos disponibles sin convertir valores ausentes en información real.
test('recoge la información adicional de la cuenta, incluidas estructuras anidadas', () => {
  const { accountDetails } = require('../../src/codex-web/context/usage.cjs');
  const details = accountDetails({ordinaryUsageAllowed:true, rateLimits:{planType:'plus', credits:{hasCredits:true, balance:'12'}, primary:{usedPercent:30,windowDurationMins:300}, secondary:null}});
  assert.ok(details.some(item => item.path === 'ordinaryUsageAllowed' && item.value === true));
  assert.ok(details.some(item => item.path === 'rateLimits.planType' && item.value === 'plus'));
  assert.ok(details.some(item => item.path === 'rateLimits.credits.balance' && item.value === '12'));
  assert.equal(details.some(item => item.path.includes('primary')), false);
  assert.equal(details.some(item => item.path.includes('secondary')), false);
});

// La barra compacta resume datos reales y no suplanta la ausencia por cero.
test('prepara una barra accesible compacta solo con contexto conocido', () => {
  // Objetivo: ofrecer porcentaje legible por tecnología asistiva y conservar vacío cuando falta dato.
  // ```mermaid
  // flowchart LR
  //   D[datos reales] --> B[barra con porcentaje y detalle]
  //   N[sin dato] --> U[oculta, no disponible]
  // ```
  assert.deepEqual(contextIndicatorPresentation({used:80, window:200, remaining:60}), {
    available: true, value: 60, ariaLabel: 'Contexto disponible: 60%',
    description: 'Contexto disponible: 60% · 80 / 200 tokens usados',
  });
  assert.deepEqual(contextIndicatorPresentation(null), {
    available: false, value: null, ariaLabel: 'Contexto no disponible', description: 'Contexto no disponible',
  });
});

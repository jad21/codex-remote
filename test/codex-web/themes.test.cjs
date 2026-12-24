const test = require('node:test');
const assert = require('node:assert/strict');
const { createThemePreference } = require('../../src/codex-web/themes/model.cjs');

const validTheme = (id = 'monokai') => ({
  id, name: 'Monokai', mode: 'dark',
  colors: Object.fromEntries(require('../../src/codex-web/themes/model.cjs').colorTokens.map((token) => [token, '#272822'])),
});

// Objetivo: conservar valores legacy system/light/dark y persistir la selección JSON específica.
// ```mermaid
// flowchart LR
//   S[preferencia almacenada] --> C{catálogo validado}
//   C -->|id conocido| P[restaurar preferencia]
//   C -->|id ausente| F[tema fallback explícito]
//   U[selección] -->|válida| W[persistir id]
// ```
test('preserves legacy theme preference and persists a selected JSON theme', () => {
  const values = new Map([['codex-web-theme-v1', 'dark']]);
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const preference = createThemePreference(storage);
  assert.equal(preference.get(), 'dark');
  preference.loadCatalog({ themes: [validTheme()], invalidCount: 0, fallback: 'dark' });
  preference.set('monokai');
  assert.equal(values.get('codex-web-theme-v1'), 'dark');
  assert.equal(values.get('codex-web-theme-selection-v2'), 'monokai');
  const restored = createThemePreference(storage);
  restored.loadCatalog({ themes: [validTheme()], invalidCount: 0, fallback: 'dark' });
  assert.equal(restored.get(), 'monokai');
  assert.equal(restored.options().find((theme) => theme.id === 'system').id, 'system');
});

// Objetivo: descartar preferencias inexistentes y valores de paleta capaces de interpolar CSS arbitrario.
// ```mermaid
// flowchart TD
//   R[catálogo/API] --> V{ID, modo, allowlist, hex y completitud válidos?}
//   V -->|sí| A[aplicar tokens validados]
//   V -->|no| F[tema fallback seguro + resumen explícito]
// ```
test('rejects malformed palettes and falls back to a supported theme', () => {
  const values = new Map([['codex-web-theme-v1', 'missing-theme']]);
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const preference = createThemePreference(storage);
  const unsafe = validTheme('unsafe');
  unsafe.colors['page-bg'] = 'url(javascript:alert(1))';
  preference.loadCatalog({ themes: [unsafe], invalidCount: 0, fallback: 'dark' });
  assert.equal(preference.get(), 'dark');
  assert.equal(values.get('codex-web-theme-v1'), 'dark');
  assert.equal(preference.status().invalidCount, 1);
  assert.equal(preference.options().some((theme) => theme.id === 'unsafe'), false);
});

// Objetivo: aceptar solo una selección presente y exponer CSS properties derivadas exclusivamente de JSON válido.
// ```mermaid
// flowchart LR
//   I[ID del control] --> L{catálogo incluye ID?}
//   L -->|no| E[TypeError]
//   L -->|sí| P[properties --token con valor hex]
// ```
test('maps only validated allowlisted JSON tokens to custom properties', () => {
  const preference = createThemePreference(null);
  preference.loadCatalog({ themes: [validTheme()], invalidCount: 0, fallback: 'dark' });
  assert.throws(() => preference.set('outside'), TypeError);
  assert.equal(preference.palette('monokai')['--page-bg'], '#272822');
  assert.equal(preference.palette('monokai')['--background-image'], undefined);
});

// Objetivo: la base prevalece, migra solo una vez y no pisa cambios recientes del usuario.
// Flujo: lectura compartida → migración si falta → selección nueva → escritura secuencial.
test('shared theme preference migrates safely and saves selections in order', async () => {
  const { createSharedThemeSync } = require('../../src/codex-web/themes/model.cjs');
  const writes = [], adopted = [], errors = [];
  let saved = null;
  const sync = createSharedThemeSync({
    read: async () => ({theme:saved}),
    write: async (id, migrate) => { writes.push([id,migrate]); if (!migrate || saved === null) saved = id; return {theme:saved}; },
    adopt: id => adopted.push(id), onError: error => errors.push(error),
  });
  await sync.load('monokai');
  assert.deepEqual(writes, [['monokai',true]]);
  assert.deepEqual(adopted, ['monokai']);
  await Promise.all([sync.save('dark'), sync.save('light')]);
  assert.equal(saved, 'light');
  await sync.load('monokai');
  assert.equal(adopted.at(-1), 'light');
  assert.deepEqual(errors.filter(Boolean), []);
});

// Objetivo: informar fallos de persistencia sin afirmar que la base guardó la preferencia.
// Flujo: selección → error HTTP → estado de error disponible para la interfaz.
test('shared theme preference reports persistence failure', async () => {
  const { createSharedThemeSync } = require('../../src/codex-web/themes/model.cjs');
  const errors = [];
  const sync = createSharedThemeSync({read: async () => ({theme:null}), write: async () => { throw new Error('offline'); }, adopt() {}, onError: error => errors.push(error)});
  await sync.save('dark');
  assert.ok(errors.at(-1));
});

// Objetivo: una lectura tardía no debe reemplazar una selección realizada mientras se consultaba la base.
// Flujo: GET pendiente → usuario elige → GET anterior termina → se conserva la elección nueva.
test('a late shared read never overwrites a newer local selection', async () => {
  const { createSharedThemeSync } = require('../../src/codex-web/themes/model.cjs');
  let finishRead;
  const adopted = [], saved = [];
  const sync = createSharedThemeSync({ read: () => new Promise(resolve => { finishRead = resolve; }),
    write: async id => { saved.push(id); return {theme:id}; }, adopt: id => adopted.push(id), onError() {} });
  const loading = sync.load('dark');
  await sync.save('light');
  finishRead({theme:'dark'});
  await loading;
  assert.deepEqual(saved, ['light']);
  assert.deepEqual(adopted, []);
});

// Objetivo: iniciar en modo claro antes de cargar el catálogo sin perder el tema personalizado.
// Flujo: elegir paleta clara → almacenamiento legacy claro → identificador exacto separado.
test('a custom light palette saves the base mode for the first render', () => {
  const values=new Map();
  const storage={getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const light={...validTheme('solarized-light'),name:'Solarized Light',mode:'light'};
  const preference=createThemePreference(storage);
  preference.loadCatalog({themes:[light],fallback:'dark'});
  preference.set('solarized-light');
  assert.equal(values.get('codex-web-theme-v1'),'light');
  assert.equal(values.get('codex-web-theme-selection-v2'),'solarized-light');
  const restored=createThemePreference(storage);
  restored.loadCatalog({themes:[light],fallback:'dark'});
  assert.equal(restored.get(),'solarized-light');
});

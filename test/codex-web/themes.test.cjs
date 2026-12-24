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
  assert.equal(values.get('codex-web-theme-v1'), 'monokai');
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

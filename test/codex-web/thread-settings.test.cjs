const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveDaemonModelDefaults, applyDaemonDefaults, turnParams } = require('../../src/codex-web/threads/settings.cjs');

const catalog = [{
  model: 'daemon-model', defaultReasoningEffort: 'medium',
  supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'medium' }],
}];

// Objetivo: representar el default efectivo de config/read/model/list sin imponer valores propios a Codex.
// ```mermaid
// flowchart TD
//   C[config/read.cwd] --> M[modelo daemon]
//   C --> E[razonamiento daemon]
//   E --> V{soportado por modelo?}
//   V -->|sí| D[usar valor configurado]
//   V -->|no| F[fallback a modelo o no disponible]
// ```
test('uses the effective daemon model and reasoning effort', () => {
  assert.deepEqual(resolveDaemonModelDefaults({
    model: 'daemon-model', model_reasoning_effort: 'low',
  }, catalog), { model: 'daemon-model', effort: 'low' });
});

// Objetivo: resolver discrepancias y datos ausentes sin presentar como configuración un valor inventado.
// ```mermaid
// flowchart LR
//   E[esfuerzo config] --> V{catalog lo admite?}
//   V -->|sí| C[default config]
//   V -->|no| M[default del modelo]
//   C/M -->|sin datos| U[no disponible]
// ```
test('falls back only to the catalogued model default when daemon effort is incompatible', () => {
  assert.deepEqual(resolveDaemonModelDefaults({
    model: 'daemon-model', model_reasoning_effort: 'xhigh',
  }, catalog), { model: 'daemon-model', effort: 'medium' });
  assert.deepEqual(resolveDaemonModelDefaults({ model: 'unknown', model_reasoning_effort: 'high' }, []), {
    model: 'unknown', effort: 'high',
  });
  assert.deepEqual(resolveDaemonModelDefaults({}, []), { model: '', effort: '' });
});

// Objetivo: verificar el trayecto completo desde config/read hasta los parámetros de turn/start y la precedencia del usuario.
// ```mermaid
// flowchart LR
//   C[config/read cwd] --> D[configDefaults]
//   D --> E[effective settings]
//   E --> P[turn/start params]
//   U[override explícito] -->|precede| E
// ```
test('daemon defaults reach turn/start params unless an explicit user setting overrides them', () => {
  const defaults = resolveDaemonModelDefaults({
    model: 'daemon-model', model_reasoning_effort: 'low',
  }, catalog);
  const effective = applyDaemonDefaults({ cwd: '/workspace', model: '', effort: '' }, defaults);
  assert.deepEqual(turnParams(effective, ['cwd', 'model', 'effort', 'toolActivity']), {
    cwd: '/workspace', model: 'daemon-model', effort: 'low',
  });
  const explicit = applyDaemonDefaults({ model: 'user-model', effort: 'medium' }, defaults);
  assert.deepEqual(turnParams(explicit, ['model', 'effort']), { model: 'user-model', effort: 'medium' });
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSoundPreferenceController } = require('../../src/codex-web/sound/notifications.cjs');

function harness({ enabled = false, failPut = false, failUnlock = false } = {}) {
  const calls = [];
  const status = { textContent: '' };
  const toggle = {
    textContent: '', disabled: false, attributes: {},
    setAttribute(key, value) { this.attributes[key] = value; },
  };
  const activation = {
    textContent: '', hidden: true, disabled: false,
    setAttribute(key, value) { this[key] = value; },
  };
  const notifications = {
    active: false,
    unlock() { calls.push('unlock'); this.active = !failUnlock; return Promise.resolve(!failUnlock); },
    disable() { calls.push('disable'); this.active = false; },
    isEnabled() { return this.active; },
  };
  const fetch = async (path, options = {}) => {
    calls.push(options.method || 'GET');
    if (options.method === 'PUT' && failPut) return { ok: false, status: 503, json: async () => ({}) };
    if (options.method === 'PUT') enabled = JSON.parse(options.body).enabled;
    return { ok: true, json: async () => ({ enabled }) };
  };
  return { calls, status, toggle, activation, notifications,
    controller: createSoundPreferenceController({ notifications, fetch, toggle, activation, status }) };
}

test('restores database preference without pretending autoplay was unlocked', async () => {
  // Objetivo: distinguir preferencia durable de permiso de reproducción del navegador tras recargar.
  // ```mermaid
  // flowchart LR
  //   G[GET enabled=true] --> S[mostrar preferencia]
  //   S --> U[esperar gesto para unlock]
  // ```
  const state = harness({ enabled: true });
  assert.equal(await state.controller.load(), true);
  assert.equal(state.notifications.isEnabled(), false);
  assert.equal(state.toggle.textContent, 'Desactivar sonidos');
  assert.equal(state.toggle.attributes['aria-pressed'], 'true');
  assert.equal(state.activation.hidden, false);
  assert.match(state.status.textContent, /activa/);
});

test('deactivates a stored preference without trying to unlock audio', async () => {
  // Objetivo: poder apagar la preferencia global en un navegador sin permiso de autoplay.
  // ```mermaid
  // flowchart LR
  //   G[preferencia guardada true] --> C[clic desactivar]
  //   C --> P[PUT false]
  //   P --> N[sin unlock]
  // ```
  const state = harness({ enabled: true });
  await state.controller.load();
  const result = await state.controller.toggle();
  assert.deepEqual(result, { enabled: false });
  assert.deepEqual(state.calls, ['GET', 'PUT', 'disable']);
  assert.equal(state.notifications.isEnabled(), false);
  assert.equal(state.toggle.attributes['aria-pressed'], 'false');
});

test('unlocks an already saved preference only from its separate gesture button', async () => {
  // Objetivo: una preferencia durable puede activarse localmente sin escribirla de nuevo.
  // Flujo: clic explícito local → unlock → sin PUT ni cambio de preferencia.
  const state = harness({ enabled: true });
  await state.controller.load();
  assert.equal(await state.controller.activateAudio(), true);
  assert.deepEqual(state.calls, ['GET', 'unlock']);
  assert.equal(state.notifications.isEnabled(), true);
  assert.equal(state.toggle.textContent, 'Desactivar sonidos');
});

test('keeps the saved preference but reports a blocked audio unlock', async () => {
  // Objetivo: persistir el opt-in sin afirmar que el navegador desbloqueó la reproducción.
  // Flujo: GET true → gesto bloqueado → preferencia sigue activa → aviso de bloqueo.
  const state = harness({ enabled: true, failUnlock: true });
  await state.controller.load();
  assert.equal(await state.controller.activateAudio(), false);
  assert.equal(state.toggle.attributes['aria-pressed'], 'true');
  assert.match(state.status.textContent, /navegador bloqueó el audio/);
  assert.deepEqual(state.calls, ['GET', 'unlock']);
});

test('saves an explicit opt-in while keeping runtime audio disabled if unlock is blocked', async () => {
  // Objetivo: separar la preferencia global del permiso efectivo de reproducción local.
  // Flujo: clic activar → unlock false → PUT true → preferencia activa, audio apagado.
  const state = harness({ failUnlock: true });
  assert.deepEqual(await state.controller.toggle(), { enabled: true });
  assert.equal(state.toggle.attributes['aria-pressed'], 'true');
  assert.equal(state.notifications.isEnabled(), false);
  assert.match(state.status.textContent, /Preferencia guardada, pero el navegador bloqueó/);
  assert.deepEqual(state.calls, ['unlock', 'PUT']);
});

test('enables audio from the explicit action and saves the instance preference', async () => {
  // Objetivo: desbloquear dentro del gesto y confirmar el ajuste solo tras un PUT exitoso.
  // Flujo: clic → unlock síncrono → PUT true → control activo.
  const state = harness();
  await state.controller.toggle();
  assert.deepEqual(state.calls, ['unlock', 'PUT']);
  assert.equal(state.notifications.isEnabled(), true);
  assert.equal(state.toggle.attributes['aria-pressed'], 'true');
});

test('reports storage failures and turns an unpersisted activation back off', async () => {
  // Objetivo: no afirmar persistencia cuando falla la base de datos.
  // Flujo: unlock → PUT 503 → disable → error visible.
  const state = harness({ failPut: true });
  assert.equal(await state.controller.toggle(), false);
  assert.deepEqual(state.calls, ['unlock', 'PUT', 'disable']);
  assert.equal(state.notifications.isEnabled(), false);
  assert.match(state.status.textContent, /No se pudo guardar/);
});

test('applies another tab disabling the shared preference locally', async () => {
  // Objetivo: mantener pestañas coherentes con la preferencia global, sin autoplay remoto.
  // Flujo: mensaje enabled=false → silenciar y actualizar control.
  const state = harness();
  await state.controller.toggle();
  state.controller.receive({ enabled: false });
  assert.equal(state.notifications.isEnabled(), false);
  assert.equal(state.toggle.textContent, 'Activar sonidos');
});

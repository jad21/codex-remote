const test = require('node:test');
const assert = require('node:assert/strict');
const { createSoundNotifications } = require('../../src/codex-web/sound/notifications.cjs');

function makeAudioHarness({ reject = false, rejectMuted = false } = {}) {
  const players = [];
  class AudioStub {
    constructor(source) {
      this.source = source;
      this.muted = false;
      this.currentTime = 0;
      this.paused = true;
      this.audiblePlays = 0;
      this.volume = 1;
      this.playedVolumes = [];
      this.listeners = new Map();
      players.push(this);
    }
    play() {
      if (!this.muted) { this.audiblePlays += 1; this.playedVolumes.push(this.volume); }
      this.paused = false;
      return (reject && !this.muted) || (rejectMuted && this.muted)
        ? Promise.reject(new Error('autoplay bloqueado')) : Promise.resolve();
    }
    pause() { this.paused = true; }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
    finish() { this.listeners.get('ended')?.(); }
  }
  return { AudioStub, players };
}

test('applies independent levels to previews and actual notifications', async () => {
  // Objetivo: la prueba y el aviso real usan el volumen elegido para cada sonido.
  // Flujo: ajustar porcentajes → preview y aviso → niveles separados.
  const { notifications, players } = create();
  notifications.setVolume('completed', 20);
  notifications.setVolume('question', 65);
  await notifications.preview('completed');
  await notifications.unlock();
  await notifications.notify({ kind: 'completed', threadId: 'p', eventId: 'a', isNew: true });
  await notifications.notify({ kind: 'question', threadId: 'p', eventId: 'b', isNew: true });
  assert.deepEqual(players.map(p => p.playedVolumes), [[0.2], [0.2], [0.65]]);
  assert.throws(() => notifications.setVolume('question', 101));
});

function create({ reject = false, rejectMuted = false, storage = null, locks = null } = {}) {
  const harness = makeAudioHarness({ reject, rejectMuted });
  const errors = [];
  const notifications = createSoundNotifications({
    Audio: harness.AudioStub,
    storage,
    locks,
    completionFile: '/assets/notification-beep.ogg',
    questionFile: '/assets/question-beep.ogg',
    onError: (error) => errors.push(error),
  });
  return { ...harness, errors, notifications };
}

test('previews each clip on demand without enabling notifications or claiming events', async () => {
  // Objetivo: permitir oír cada sonido desde configuración sin alterar preferencias ni deduplicación.
  // Flujo: pulsar prueba → reproducir recurso elegido una vez → avisos siguen desactivados.
  const { notifications, players } = create();
  assert.equal(await notifications.preview('completed'), 'played');
  assert.equal(await notifications.preview('question'), 'played');
  assert.equal(await notifications.preview('invalid'), 'ignored');
  assert.equal(notifications.isEnabled(), false);
  assert.deepEqual(players.map(({ source, audiblePlays }) => [source, audiblePlays]), [
    ['/assets/notification-beep.ogg', 1], ['/assets/question-beep.ogg', 1],
  ]);
});

test('reports blocked sound previews without enabling notifications', async () => {
  // Objetivo: comunicar el bloqueo del navegador sin cambiar el estado de notificaciones.
  // Flujo: play rechaza → error reportado → configuración sin cambios.
  const { notifications, errors } = create({ reject: true });
  assert.equal(await notifications.preview('completed'), 'blocked');
  assert.equal(notifications.isEnabled(), false);
  assert.equal(errors.length, 1);
});

test('reports a blocked muted gesture unlock and keeps notifications disabled', async () => {
  // Objetivo: que el navegador no devuelva éxito cuando bloquea la preparación de audio.
  // ```mermaid
  // flowchart LR
  //   G[gesto] --> P[play muted]
  //   P -->|rechazado| B[unlock false]
  //   B --> D[notificaciones desactivadas]
  // ```
  const { notifications } = create({ rejectMuted: true });
  assert.equal(await notifications.unlock(), false);
  assert.equal(notifications.isEnabled(), false);
});

test('dispatches one distinct clip for each eligible event', async () => {
  // Objetivo: asignar un archivo por evento; el efecto de pregunta ya contiene sus dos tonos.
  // ```mermaid
  // flowchart LR
  //   F[fin principal] --> C[clip de un pitido]
  //   Q[pregunta nueva] --> P[clip distinto de dos pitidos]
  // ```
  const { notifications, players } = create();
  await notifications.unlock();
  await notifications.notify({ kind: 'completed', threadId: 'main', eventId: 'turn-1', isNew: true });
  await notifications.notify({ kind: 'question', threadId: 'main', eventId: 'request-1', isNew: true });
  assert.deepEqual(players.map(({ source }) => source), [
    '/assets/notification-beep.ogg', '/assets/question-beep.ogg',
  ]);
  assert.equal(players[0].audiblePlays, 1);
  players[1].finish();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(players[1].audiblePlays, 1, 'el recurso de pregunta ya contiene los dos tonos');
});

test('never plays completion for a child agent', async () => {
  // Objetivo: respetar la regla visual existente de fin de subagentes sin sonido global.
  // ```mermaid
  // flowchart LR
  //   H[hijo finaliza] --> G{tiene padre?}
  //   G -->|sí| S[sin sonido]
  //   G -->|no| C[sonido de finalización]
  // ```
  const { notifications, players } = create();
  await notifications.unlock();
  const result = await notifications.notify({
    kind: 'completed', threadId: 'child', parentThreadId: 'main', eventId: 'turn-2', isNew: true,
  });
  assert.equal(result, 'ignored');
  assert.deepEqual(players.map(({ audiblePlays }) => audiblePlays), [0, 0]);
});

test('ignores historical, incomplete and duplicate events', async () => {
  // Objetivo: no reproducir la línea base ni volver a avisar un mismo evento.
  // ```mermaid
  // flowchart LR
  //   E[evento] --> N{nuevo y con id?}
  //   N -->|no| I[ignorar]
  //   N -->|sí, ya visto| I
  //   N -->|sí, único| P[reproducir]
  // ```
  const { notifications, players } = create();
  await notifications.unlock();
  assert.equal(await notifications.notify({ kind: 'completed', threadId: 'main', eventId: 'old' }), 'ignored');
  assert.equal(await notifications.notify({ kind: 'question', threadId: 'main', eventId: 'new', isNew: false }), 'ignored');
  assert.equal(await notifications.notify({ kind: 'question', threadId: 'main', isNew: true }), 'ignored');
  assert.equal(await notifications.notify({ kind: 'question', threadId: 'main', eventId: 'new', isNew: true }), 'played');
  assert.equal(await notifications.notify({ kind: 'question', threadId: 'main', eventId: 'new', isNew: true }), 'duplicate');
  assert.deepEqual(players.map(({ source }) => source), [
    '/assets/notification-beep.ogg', '/assets/question-beep.ogg',
  ]);
  assert.deepEqual(players.map(({ audiblePlays }) => audiblePlays), [0, 1]);
  players[1].finish();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(players[1].audiblePlays, 1, 'un único evento reproduce una vez su recurso');
});

test('persists event claims so a second tab cannot replay a handled event', async () => {
  // Objetivo: compartir la deduplicación entre pestañas mediante el almacenamiento disponible.
  // ```mermaid
  // flowchart LR
  //   A[primera pestaña reclama evento] --> L[almacenamiento compartido]
  //   B[segunda pestaña lee reclamo] --> D[deduplicar]
  // ```
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const first = create({ storage });
  const second = create({ storage });
  await first.notifications.unlock();
  await second.notifications.unlock();
  const event = { kind: 'question', threadId: 'main', eventId: 'request-2', isNew: true };
  assert.equal(await first.notifications.notify(event), 'played');
  assert.equal(await second.notifications.notify(event), 'duplicate');
  assert.deepEqual(second.players.map(({ audiblePlays }) => audiblePlays), [0, 0]);
});

test('does not let autoplay failure prevent the caller or future events', async () => {
  // Objetivo: capturar el rechazo de reproducción sin bloquear avisos visuales ni interacciones.
  // ```mermaid
  // flowchart LR
  //   P[play rechaza] --> E[capturar error]
  //   E --> R[resolver notificación]
  //   R --> V[UI continúa]
  // ```
  const { notifications, errors } = create({ reject: true });
  await notifications.unlock();
  assert.equal(await notifications.notify({ kind: 'completed', threadId: 'main', eventId: 'turn-3', isNew: true }), 'blocked');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(errors.length, 1);
});

test('disabling audio cancels a pending browser unlock', async () => {
  // Objetivo: una desactivación remota prevalece aunque el desbloqueo local termine después.
  // Flujo: unlock pendiente → desactivar → reproducción preparada termina → sigue desactivado.
  const completions = [];
  class AudioStub {
    play() { return new Promise(resolve => completions.push(resolve)); }
    pause() {}
  }
  const sound = createSoundNotifications({Audio:AudioStub,completionFile:'/a',questionFile:'/b'});
  const pending = sound.unlock();
  sound.disable();
  completions.forEach(resolve => resolve());
  assert.equal(await pending, false);
  assert.equal(sound.isEnabled(), false);
});

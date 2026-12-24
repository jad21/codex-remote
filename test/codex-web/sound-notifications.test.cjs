const test = require('node:test');
const assert = require('node:assert/strict');
const { createSoundNotifications } = require('../../src/codex-web/sound/notifications.cjs');

function makeAudioHarness({ reject = false } = {}) {
  const players = [];
  class AudioStub {
    constructor(source) {
      this.source = source;
      this.muted = false;
      this.currentTime = 0;
      this.paused = true;
      this.audiblePlays = 0;
      this.listeners = new Map();
      players.push(this);
    }
    play() {
      if (!this.muted) this.audiblePlays += 1;
      this.paused = false;
      return reject && !this.muted ? Promise.reject(new Error('autoplay bloqueado')) : Promise.resolve();
    }
    pause() { this.paused = true; }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
    finish() { this.listeners.get('ended')?.(); }
  }
  return { AudioStub, players };
}

function create({ reject = false, storage = null, locks = null } = {}) {
  const harness = makeAudioHarness({ reject });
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
  assert.equal(players[1].audiblePlays, 2);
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
  assert.equal(players[1].audiblePlays, 2);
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

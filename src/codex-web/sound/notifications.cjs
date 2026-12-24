// Reproduce avisos breves solo para eventos nuevos y elegibles sin acoplar sonido a los toasts.
const STORAGE_KEY = 'codex-web-sound-notifications-v1';
const STORAGE_LIMIT = 256;

function createSoundNotifications({
  Audio = globalThis.Audio,
  storage = null,
  locks = null,
  completionFile,
  questionFile,
  onError = () => {},
} = {}) {
  const seenInPage = new Set();
  const players = new Map();
  let enabled = false;
  let primed = false;
  let activation = Promise.resolve();

  function report(error) {
    try { onError(error); } catch (_) { /* El sonido nunca debe interrumpir la interfaz. */ }
  }

  function claimStorageEvent(eventKey) {
    if (seenInPage.has(eventKey)) return false;
    seenInPage.add(eventKey);
    try {
      if (!storage) return true;
      const raw = storage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : [];
      const keys = Array.isArray(saved) ? saved.filter((item) => typeof item === 'string') : [];
      if (keys.includes(eventKey)) return false;
      storage.setItem(STORAGE_KEY, JSON.stringify([...keys.slice(-(STORAGE_LIMIT - 1)), eventKey]));
      return JSON.parse(storage.getItem(STORAGE_KEY) || '[]').includes(eventKey);
    } catch (error) {
      // El almacenamiento puede estar deshabilitado; se conserva deduplicación local a esta pestaña.
      report(error);
      return true;
    }
  }

  async function claimEvent(eventKey) {
    if (locks && typeof locks.request === 'function') {
      try {
        return await locks.request(`codex-web-sound:${eventKey}`, { mode: 'exclusive' }, () => claimStorageEvent(eventKey));
      } catch (error) {
        report(error);
      }
    }
    // Sin Web Locks, localStorage ofrece deduplicación entre pestañas de mejor esfuerzo.
    return claimStorageEvent(eventKey);
  }

  function play(file, repeat) {
    if (typeof Audio !== 'function' || !file) {
      report(new Error('No está disponible el recurso de audio de notificación.'));
      return Promise.resolve(false);
    }
    return activation.then(() => new Promise((resolve) => {
      const player = players.get(file);
      if (!player) {
        report(new Error('El audio de notificación no se preparó desde una interacción del usuario.'));
        resolve(false);
        return;
      }
      let remaining = repeat;
      const finished = () => {
        remaining -= 1;
        if (remaining <= 0) {
          resolve(true);
          return;
        }
        try {
          player.currentTime = 0;
          void Promise.resolve(player.play()).catch((error) => { report(error); resolve(false); });
        } catch (error) { report(error); resolve(false); }
      };
      if (repeat > 1) player.addEventListener('ended', finished, { once: true });
      try {
        player.pause();
        player.currentTime = 0;
        player.muted = false;
        void Promise.resolve(player.play()).then(() => resolve(true)).catch((error) => {
          report(error);
          resolve(false);
        });
      } catch (error) { report(error); resolve(false); }
    }));
  }

  return {
    // Debe llamarse directamente desde el clic/tap de «Activar sonidos» para obtener activación del navegador.
    unlock() {
      enabled = true;
      if (primed) return activation;
      try {
        const preparations = [];
        for (const file of new Set([completionFile, questionFile])) {
          if (!file) continue;
          const player = players.get(file) || new Audio(file);
          player.muted = true;
          players.set(file, player);
          // El play sucede sincrónicamente dentro del gesto; se silencia, pausa y conserva el mismo elemento.
          preparations.push(Promise.resolve(player.play()).then(() => {
            player.pause();
            player.currentTime = 0;
            player.muted = false;
          }).catch(report));
        }
        primed = true;
        activation = Promise.all(preparations);
      } catch (error) {
        report(error);
      }
      return activation;
    },
    disable() { enabled = false; primed = false; },
    isEnabled: () => enabled,
    async notify(event) {
      if (!event || !['completed', 'question'].includes(event.kind)
          || typeof event.threadId !== 'string' || !event.threadId
          || typeof event.eventId !== 'string' || !event.eventId
          || event.isNew !== true) return 'ignored';
      if (event.kind === 'completed' && event.parentThreadId) return 'ignored';
      const eventKey = `${event.kind}\u0000${event.threadId}\u0000${event.eventId}`;
      if (!await claimEvent(eventKey)) return 'duplicate';
      if (!enabled) return 'locked';
      const isQuestion = event.kind === 'question';
      const started = await play(isQuestion ? questionFile : completionFile, isQuestion ? 2 : 1);
      return started ? 'played' : 'blocked';
    },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createSoundNotifications };
} else {
  globalThis.createSoundNotifications = createSoundNotifications;
}

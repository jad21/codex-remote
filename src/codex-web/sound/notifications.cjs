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
  const volumes = { completed: 100, question: 100 };
  let enabled = false;
  let primed = false;
  let activationRevision = 0;
  let activation = Promise.resolve(false);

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

  function play(file, kind) {
    if (typeof Audio !== 'function' || !file) {
      report(new Error('No está disponible el recurso de audio de notificación.'));
      return Promise.resolve(false);
    }
    return activation.then((unlocked) => new Promise((resolve) => {
      if (!unlocked || !enabled) { resolve(false); return; }
      const player = players.get(file);
      if (!player) {
        report(new Error('El audio de notificación no se preparó desde una interacción del usuario.'));
        resolve(false);
        return;
      }
      try {
        player.pause();
        player.currentTime = 0;
        player.muted = false;
        player.volume = volumes[kind] / 100;
        void Promise.resolve(player.play()).then(() => resolve(true)).catch((error) => {
          report(error);
          resolve(false);
        });
      } catch (error) { report(error); resolve(false); }
    }));
  }

  return {
    // Ambos recursos usan porcentajes independientes, también en sus pruebas.
    setVolume(kind, value) {
      if (!Object.hasOwn(volumes, kind) || !Number.isInteger(value) || value < 0 || value > 100) throw new TypeError('Volumen inválido');
      volumes[kind] = value;
    },
    // La prueba es una acción explícita y no habilita ni deduplica notificaciones.
    async preview(kind) {
      const file = kind === 'completed' ? completionFile : kind === 'question' ? questionFile : null;
      if (!file) return 'ignored';
      try {
        if (typeof Audio !== 'function') throw new Error('No está disponible el audio de notificación.');
        const player = new Audio(file);
        player.volume = volumes[kind] / 100;
        await player.play();
        return 'played';
      } catch (error) {
        report(error);
        return 'blocked';
      }
    },
    // Debe llamarse directamente desde el clic/tap de «Activar sonidos» para obtener activación del navegador.
    unlock() {
      if (primed) return activation;
      const current = ++activationRevision;
      enabled = true;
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
            return true;
          }).catch((error) => {
            player.pause();
            player.currentTime = 0;
            player.muted = false;
            report(error);
            return false;
          }));
        }
        activation = Promise.all(preparations).then((results) => {
          if (current !== activationRevision) return false;
          const unlocked = results.length > 0 && results.every(Boolean);
          primed = unlocked;
          enabled = unlocked;
          return unlocked;
        });
      } catch (error) {
        report(error);
        primed = false;
        enabled = false;
        activation = Promise.resolve(false);
      }
      return activation;
    },
    disable() { activationRevision++; enabled = false; primed = false; },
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
      // El archivo de pregunta ya incorpora los dos tonos previstos.
      const started = await play(isQuestion ? questionFile : completionFile, event.kind);
      return started ? 'played' : 'blocked';
    },
  };
}

// Conserva niveles confirmados y falla explícitamente si no se guardan.
function createSoundVolumeController({ notifications, fetch: request = globalThis.fetch }) {
  let saved = { completed: 100, question: 100 };
  let revision = 0;
  let loadSequence = 0;
  function apply(value) {
    if (!value || !['completed', 'question'].every((kind) => Number.isInteger(value[kind]) && value[kind] >= 0 && value[kind] <= 100)) throw new Error('Volumen inválido');
    saved = { completed: value.completed, question: value.question };
    for (const kind of ['completed', 'question']) notifications.setVolume(kind, saved[kind]);
    return { ...saved };
  }
  return {
    current: () => ({ ...saved }),
    async load(canApply = () => true) {
      const current = revision;
      const sequence = ++loadSequence;
      const response = await request('/api/preferences/sound/volume', { cache: 'no-store' });
      if (!response.ok) throw new Error('No se pudieron cargar los volúmenes');
      const value = await response.json();
      return current === revision && sequence === loadSequence && canApply() ? apply(value) : { ...saved };
    },
    async save(kind, volume) {
      revision++;
      try {
        const response = await request('/api/preferences/sound/volume', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, volume }),
        });
        if (!response.ok) throw new Error('No se pudo guardar el volumen');
        return apply(await response.json());
      } catch (error) { apply(saved); throw error; }
    },
  };
}

// Añade pruebas y controles de volumen accesibles sin alterar el opt-in.
function mountSoundPreviewControls(doc, AudioClass) {
  const section = doc.querySelector('.sound-notifications-setting');
  const status = doc.getElementById('sound-notifications-status');
  if (!section || !status || section.querySelector('.sound-preview-controls')) return;
  const controls = doc.createElement('div');
  controls.className = 'sound-preview-controls';
  const preview = typeof soundNotifications !== 'undefined' && soundNotifications || createSoundNotifications({
    Audio: AudioClass, completionFile: '/codex-web/assets/notification-beep.ogg', questionFile: '/codex-web/assets/question-beep.ogg',
  });
  const controller = createSoundVolumeController({ notifications: preview });
  const sliders = {};
  const values = {};
  let editing = false;
  let refreshing = false;
  function render(levels) {
    for (const kind of ['completed', 'question']) {
      sliders[kind].value = String(levels[kind]);
      values[kind].textContent = `${levels[kind]} %`;
    }
  }
  for (const [kind, label, volumeLabel] of [['completed', 'Probar sonido de finalización', 'Volumen de finalización'], ['question', 'Probar sonido de pregunta', 'Volumen de pregunta']]) {
    const group = doc.createElement('div');
    group.className = 'sound-preview-item';
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      const result = await preview.preview(kind);
      status.textContent = result === 'played' ? 'Sonido de prueba reproducido.' : 'No se pudo reproducir el sonido de prueba.';
    });
    const volume = doc.createElement('input');
    volume.type = 'range'; volume.min = '0'; volume.max = '100'; volume.step = '1'; volume.value = '100'; volume.disabled = true;
    volume.setAttribute('aria-label', volumeLabel);
    const value = doc.createElement('output'); value.textContent = '100 %';
    sliders[kind] = volume; values[kind] = value;
    volume.addEventListener('input', () => { editing = true; preview.setVolume(kind, Number(volume.value)); value.textContent = `${volume.value} %`; });
    volume.addEventListener('change', async () => {
      for (const slider of Object.values(sliders)) slider.disabled = true;
      try { render(await controller.save(kind, Number(volume.value))); status.textContent = 'Volumen guardado.'; }
      catch (_) { render(controller.current()); status.textContent = 'No se pudo guardar el volumen.'; }
      finally { editing = false; for (const slider of Object.values(sliders)) slider.disabled = false; }
    });
    group.append(button, volume, value);
    controls.append(group);
  }
  section.insertBefore(controls, status);
  async function refresh() {
    if (editing || refreshing) return;
    refreshing = true;
    try {
      const levels = await controller.load(() => !editing);
      if (!editing) {
        render(levels);
        for (const slider of Object.values(sliders)) slider.disabled = false;
      }
    } catch (_) { status.textContent = 'No se pudieron cargar los volúmenes.'; }
    finally { refreshing = false; }
  }
  void refresh();
  doc.defaultView?.addEventListener('focus', refresh);
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') void refresh(); });
  globalThis.setInterval(() => { if (doc.visibilityState === 'visible') void refresh(); }, 15000);
}

// Sincroniza la preferencia SQLite y deja el desbloqueo de audio ligado a un gesto real.
function createSoundPreferenceController({ notifications, fetch: request = globalThis.fetch, toggle, activation, status }) {
  let revision = 0;
  let loadSequence = 0;
  let saving = false;
  let savedEnabled = false;
  let activating = false;

  function render(message = '') {
    const audioUnlocked = notifications.isEnabled();
    toggle.textContent = savedEnabled ? 'Desactivar sonidos' : 'Activar sonidos';
    toggle.setAttribute('aria-pressed', String(savedEnabled));
    if (activation) {
      activation.hidden = !savedEnabled || audioUnlocked;
      activation.disabled = false;
    }
    status.textContent = message || (savedEnabled
      ? audioUnlocked ? 'Sonidos activados en este navegador.' : 'La preferencia está activada; autoriza el audio en este navegador.'
      : 'Sonidos desactivados.');
  }

  async function save(enabled) {
    const response = await request('/api/preferences/sound', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const saved = await response.json();
    if (typeof saved?.enabled !== 'boolean' || saved.enabled !== enabled) throw new Error('Respuesta inválida');
    return saved;
  }

  // Solo una interacción genuina permite preparar audio sin cambiar la preferencia compartida.
  async function activateAudio() {
    if (!savedEnabled || activating) return false;
    activating = true;
    try {
      const unlocked = await notifications.unlock();
      if (!savedEnabled) { notifications.disable(); render(); return false; }
      if (!unlocked || !notifications.isEnabled()) {
        render('La preferencia sigue guardada, pero el navegador bloqueó el audio.');
        return false;
      }
      render('Sonidos activados en este navegador; la preferencia ya estaba guardada.');
      return true;
    } catch (_) {
      notifications.disable();
      render('El navegador bloqueó el audio. Vuelve a autorizarlo desde aquí.');
      return false;
    } finally { activating = false; }
  }

  return {
    async load() {
      if (saving) return false;
      const currentRevision = revision;
      const sequence = ++loadSequence;
      try {
        const response = await request('/api/preferences/sound', { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const preference = await response.json();
        if (typeof preference?.enabled !== 'boolean') throw new Error('Respuesta inválida');
        if (saving || currentRevision !== revision || sequence !== loadSequence) return true;
        savedEnabled = preference.enabled;
        if (!savedEnabled && notifications.isEnabled()) notifications.disable();
        render();
        return true;
      } catch (_) {
        if (currentRevision === revision && sequence === loadSequence) render('No se pudo cargar la preferencia de sonido.');
        return false;
      }
    },
    async toggle() {
      revision++;
      saving = true;
      const enabling = !savedEnabled;
      toggle.disabled = true;
      try {
        if (enabling) {
          // Esta llamada ocurre antes del primer await para conservar el gesto de usuario.
          const activation = notifications.unlock();
          const unlocked = await activation;
          await save(true);
          savedEnabled = true;
          render(unlocked && notifications.isEnabled()
            ? 'Sonidos activados y preferencia guardada.'
            : 'Preferencia guardada, pero el navegador bloqueó el audio. Usa Activar audio en este navegador.');
          return { enabled: true };
        }
        await save(false);
        savedEnabled = false;
        notifications.disable();
        render('Sonidos desactivados y preferencia guardada.');
        return { enabled: false };
      } catch (_) {
        if (enabling) notifications.disable();
        render('No se pudo guardar la preferencia de sonido.');
        return false;
      } finally {
        saving = false;
        toggle.disabled = false;
      }
    },
    activateAudio,
    activateFromInteraction(event) {
      if (!event?.isTrusted || !savedEnabled || notifications.isEnabled()) return Promise.resolve(false);
      return activateAudio();
    },
    receive(preference) {
      if (saving || typeof preference?.enabled !== 'boolean') return;
      revision++;
      savedEnabled = preference.enabled;
      if (!savedEnabled && notifications.isEnabled()) notifications.disable();
      render(savedEnabled ? 'Preferencia de sonido actualizada desde otra pestaña.' : 'Sonidos desactivados en otra pestaña.');
    },
  };
}

function mountSoundPreferenceControls(doc, AudioClass) {
  const toggle = doc.getElementById('sound-notifications-toggle');
  const status = doc.getElementById('sound-notifications-status');
  if (!toggle || !status || toggle.dataset.preferenceBound) return;
  const notifications = typeof soundNotifications !== 'undefined' ? soundNotifications : null;
  if (!notifications) return;
  toggle.dataset.preferenceBound = 'true';
  const controller = createSoundPreferenceController({
    notifications,
    fetch: globalThis.fetch.bind(globalThis),
    toggle,
    activation: (() => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.textContent = 'Activar audio en este navegador';
      button.hidden = true;
      button.setAttribute('aria-label', 'Activar audio en este navegador');
      toggle.insertAdjacentElement('afterend', button);
      return button;
    })(),
    status,
  });
  let channel = null;
  try { channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('codex-web-sound-preference') : null; } catch (_) { /* La API HTTP sigue siendo la fuente compartida. */ }
  toggle.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    void controller.toggle().then((result) => {
      if (result && channel) channel.postMessage(result);
    });
  }, true);
  if (channel) channel.addEventListener('message', (event) => controller.receive(event.data));
  const activation = toggle.nextElementSibling;
  activation?.addEventListener('click', (event) => {
    event.preventDefault();
    void controller.activateAudio();
  });
  // El navegador puede exigir un gesto propio aunque la preferencia global ya esté activa.
  const activateFromInteraction = (event) => {
    if (event.target === toggle || toggle.contains?.(event.target) || event.target === activation || activation?.contains?.(event.target)) return;
    void controller.activateFromInteraction(event);
  };
  doc.addEventListener('pointerdown', activateFromInteraction, true);
  doc.addEventListener('keydown', activateFromInteraction, true);
  const refresh = () => { void controller.load(); };
  doc.defaultView?.addEventListener('focus', refresh);
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') refresh(); });
  globalThis.setInterval(() => { if (doc.visibilityState === 'visible') refresh(); }, 15000);
  void controller.load();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createSoundNotifications, createSoundPreferenceController, createSoundVolumeController, mountSoundPreviewControls };
} else {
  globalThis.createSoundNotifications = createSoundNotifications;
  document.addEventListener('DOMContentLoaded', () => {
    mountSoundPreviewControls(document, globalThis.Audio);
    mountSoundPreferenceControls(document, globalThis.Audio);
  });
}

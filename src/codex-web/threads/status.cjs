// Centraliza el estado informado por app-server y la vista de organización elegida.
function threadStatusInfo(status, { pending = false, active = false, unread = false, lastTurnStatus = null } = {}) {
  if (status?.type === 'systemError') return { key: 'error', label: 'Error' };
  if (status?.type === 'active' && status.activeFlags?.includes('waitingOnApproval')) {
    return { key: 'approval', label: 'Esperando aprobación' };
  }
  if (pending || status?.type === 'active' && status.activeFlags?.includes('waitingOnUserInput')) {
    return { key: 'waiting', label: 'Esperando respuesta' };
  }
  if (active || status?.type === 'active') return { key: 'active', label: 'Activo' };
  const completedUnloaded = status?.type === 'notLoaded' && lastTurnStatus === 'completed';
  if ((status?.type === 'idle' || completedUnloaded) && unread) return { key: 'ready', label: 'Listo' };
  if (status?.type === 'idle' || completedUnloaded) return { key: 'idle', label: 'Inactivo' };
  if (status?.type === 'notLoaded') return { key: 'not-loaded', label: 'No cargado' };
  return { key: 'unknown', label: 'Desconocido' };
}

// Consulta únicamente el último turno, sin reanudar la sesión ni duplicar lecturas.
function createUnloadedTurnResolver({ rpc, onUpdate, maxConcurrent = 3 }) {
  const records = new Map();
  const loadedInTab = new Set();
  const queue = [];
  let running = 0;
  function drain() {
    while (running < maxConcurrent && queue.length) {
      const entry = queue.shift();
      if (records.get(entry.id) !== entry) continue;
      running++;
      let request;
      try { request = rpc('thread/turns/list', { threadId: entry.id, limit: 1, sortDirection: 'desc' }); }
      catch (error) { request = Promise.reject(error); }
      Promise.resolve(request).then((result) => {
        if (records.get(entry.id) !== entry) return;
        entry.result = result?.data?.[0]?.status || null;
        entry.done = true;
        onUpdate();
      }, () => { if (records.get(entry.id) === entry) entry.done = true; })
        .finally(() => { running--; drain(); });
    }
  }
  return {
    get(thread, status) {
      if (!thread?.id) return null;
      if (status?.type !== 'notLoaded') {
        if (['idle', 'active', 'systemError'].includes(status?.type)) loadedInTab.add(thread.id);
        records.delete(thread.id);
        return null;
      }
      if (!loadedInTab.has(thread.id)) return null;
      const version = JSON.stringify([thread.updatedAt ?? null, thread.recencyAt ?? null]);
      let entry = records.get(thread.id);
      if (!entry || entry.version !== version) {
        entry = { id: thread.id, version, result: null, done: false };
        records.set(thread.id, entry);
        queue.push(entry);
        drain();
      }
      return entry.done ? entry.result : null;
    },
    clear() { records.clear(); queue.length = 0; },
  };
}

// Mantiene el control visual compacto y comunica el nombre fuera del color.
function headerStatusPresentation(status, options = {}) {
  const info = threadStatusInfo(status, options);
  return {
    ...info,
    buttonText: '',
    marker: '●',
    ariaLabel: `Estado de la sesión: ${info.label}. Abrir organización de conversaciones.`,
    title: `Estado de la sesión: ${info.label}`,
    menuText: `Estado actual: ${info.label}`,
    minTarget: 44,
  };
}

// Resume conversaciones con la misma semántica de estados del daemon y de resultados no leídos.
function chatOverviewPresentation(entries) {
  let blocked = false;
  let running = false;
  let ready = false;
  for (const entry of entries || []) {
    const info = threadStatusInfo(entry?.status, { pending: entry?.pending, active: entry?.active });
    if (entry?.pending === true || info.key === 'waiting' || info.key === 'approval') blocked = true;
    else if (info.key === 'active') running = true;
    if (entry?.unread === true) ready = true;
  }
  if (blocked) return { key: 'blocked', label: 'Chats bloqueados', marker: '●' };
  if (running) return { key: 'running', label: 'Chats en proceso', marker: '●' };
  if (ready) return { key: 'ready', label: 'Resultados listos para revisar', marker: '●' };
  return { key: 'none', label: 'Chats', marker: '' };
}

// La vista alternativa reúne estados sin descartar sesiones con metadatos ausentes.
function groupThreadsByStatus(entries) {
  const priority = ['ready', 'error', 'approval', 'waiting', 'active', 'idle', 'not-loaded', 'unknown'];
  const groups = new Map();
  for (const entry of entries || []) {
    const info = threadStatusInfo(entry?.status, { pending: entry?.pending, active: entry?.active, unread: entry?.unread, lastTurnStatus: entry?.lastTurnStatus });
    if (!groups.has(info.key)) groups.set(info.key, { ...info, threads: [] });
    if (entry?.thread) groups.get(info.key).threads.push(entry.thread);
  }
  return [...groups.values()].sort((left, right) => priority.indexOf(left.key) - priority.indexOf(right.key));
}

// Conserva carpetas como vista inicial y valida el modo persistido del menú.
function createThreadGroupingPreference(storage = null) {
  const key = 'codex-web-thread-grouping-mode-v1';
  let mode = 'folders';
  try {
    const saved = storage?.getItem(key);
    if (saved === 'folders' || saved === 'status') mode = saved;
  } catch (error) {
    console.warn('No se pudo leer la organización de conversaciones.', error);
  }
  return {
    get: () => mode,
    reload() {
      try {
        const saved = storage?.getItem(key);
        mode = saved === 'status' ? 'status' : 'folders';
      } catch (error) {
        console.warn('No se pudo recargar la organización de conversaciones.', error);
      }
      return mode;
    },
    set(next) {
      if (next !== 'folders' && next !== 'status') throw new TypeError('Vista de conversaciones inválida');
      mode = next;
      try { storage?.setItem(key, mode); }
      catch (error) { console.warn('No se pudo guardar la organización de conversaciones.', error); }
      return mode;
    },
  };
}

// Abrevia únicamente marcas del mismo día local y conserva fecha en los demás casos.
function formatRecentMessageTime(date, now = new Date(), locale = undefined) {
  const sameDay = date.getTime() <= now.getTime()
    && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  const options = sameDay ? { hour: 'numeric', minute: '2-digit' } : {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  };
  return new Intl.DateTimeFormat(locale, options).format(date);
}

// Mueve la misma marca al pie del mensaje sin alterar actividades ni su metadato accesible.
function placeMessageTimestamp(timestamp) {
  const message = timestamp.closest('.message');
  if (message && timestamp.parentElement !== message) message.append(timestamp);
}

// Resume la antigüedad del mensaje propio con el reloj y el idioma del navegador.
function formatUserRelativeTime(date, now = new Date(), locale = undefined) {
  const seconds = (date.getTime() - now.getTime()) / 1000;
  const absolute = Math.abs(seconds);
  const [unit, size] = absolute < 60 ? ['second', 1] : absolute < 3600 ? ['minute', 60] : absolute < 86400 ? ['hour', 3600] : ['day', 86400];
  return new Intl.RelativeTimeFormat(locale, { numeric: 'always' }).format(Math.trunc(seconds / size), unit);
}

// La fecha precede a la antigüedad, que solo se muestra dentro de las primeras 24 horas.
function formatMessageTimeLabel(date, now = new Date(), locale = undefined) {
  const absolute = formatRecentMessageTime(date, now, locale);
  const elapsed = now.getTime() - date.getTime();
  return elapsed >= 0 && elapsed < 86400000 ? `${absolute} · ${formatUserRelativeTime(date, now, locale)}` : absolute;
}

// La lista usa antigüedad relativa solo para fechas reales menores a 24 horas.
function formatThreadListTime(date, now = new Date(), locale = undefined) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return 'No disponible';
  const elapsed = now.getTime() - date.getTime();
  return elapsed >= 0 && elapsed < 86400000 ? formatUserRelativeTime(date, now, locale) : formatRecentMessageTime(date, now, locale);
}

// Mantiene la presentación relativa actual sin reconstruir filas ni mover el foco.
function scheduleThreadListRefresh(refresh, win = globalThis.window) {
  if (typeof refresh !== 'function' || typeof win?.setInterval !== 'function') return () => {};
  const timer = win.setInterval(refresh, 60000);
  return () => win.clearInterval?.(timer);
}

// Solo se presenta duración explícita y válida del daemon, una vez por turno finalizado.
function completedTurnDurations(entries, turns) {
  const last = new Map();
  for (const entry of entries) {
    if (entry.kind !== 'message' || entry.role !== 'agent' || !entry.turnId) continue;
    const previous = last.get(entry.turnId);
    if (!previous || previous.phase !== 'final_answer' || entry.phase === 'final_answer') last.set(entry.turnId, entry);
  }
  return turns.flatMap(turn => {
    const entry = last.get(turn.id);
    return entry && turn.status === 'completed' && typeof turn.durationMs === 'number' && Number.isFinite(turn.durationMs) && turn.durationMs >= 0
      ? [{ entry, milliseconds: turn.durationMs }] : [];
  });
}

function formatWorkedDuration(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  return [hours ? `${hours} h` : '', minutes ? `${minutes} min` : '', `${seconds % 60} s`].filter(Boolean).join(' ');
}

// La duración en curso se calcula solo a partir del inicio oficial del turno, en segundos Unix.
function activeTurnElapsed(turn, now = Date.now()) {
  if (turn?.status !== 'inProgress' || typeof turn.startedAt !== 'number' || !Number.isFinite(turn.startedAt) || turn.startedAt <= 0) return null;
  const elapsed = now - turn.startedAt * 1000;
  return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : null;
}

// El indicador no debe ocultar fallos ni mantener la interfaz bloqueada indefinidamente.
function startupLoadingState({ ready = false, listDone = false, selectedReady = true, failed = false, timedOut = false } = {}) {
  if (failed || timedOut) return 'error';
  return ready && listDone && selectedReady ? 'complete' : 'loading';
}

// Observa únicamente el primer arranque sin modificar los cuerpos ni las respuestas HTTP.
function mountStartupLoader({ doc, win, getState }) {
  const loader = doc?.getElementById('startup-loader');
  const shell = doc?.getElementById('shell');
  const error = doc?.getElementById('startup-error');
  const retry = doc?.getElementById('startup-retry');
  if (!loader || !shell || !error || !retry || typeof win?.fetch !== 'function') return null;
  const original = win.fetch;
  let listDone = false;
  let finished = false;
  let connectionAttempted = false;
  let interval = null;
  let timeout = null;
  function cleanup() {
    if (finished) return;
    finished = true;
    if (interval !== null) win.clearInterval(interval);
    if (timeout !== null) win.clearTimeout(timeout);
    if (win.fetch === observeFetch) win.fetch = original;
    doc.removeEventListener('codex-web/thread-list-ready', onListReady);
  }
  function finish() { if (finished) return; cleanup(); shell.removeAttribute('inert'); loader.remove(); }
  function fail(message) {
    if (finished) return;
    cleanup();
    loader.classList?.add('startup-failed');
    error.textContent = message;
    error.hidden = false;
    retry.hidden = false;
  }
  function onListReady() { listDone = true; }
  doc.addEventListener('codex-web/thread-list-ready', onListReady);
  retry.addEventListener('click', () => win.location.reload());
  function observeFetch(input, options) {
    const path = typeof input === 'string' ? input.split('?')[0] : '';
    const tracked = path === '/api/config' || path === '/api/threads' || path === '/api/history';
    let request;
    try { request = original.apply(this, arguments); }
    catch (error) { if (tracked) fail('No se pudo iniciar la aplicación.'); throw error; }
    if (tracked) Promise.resolve(request).then((response) => {
      if (!response.ok) fail('No se pudieron cargar los datos iniciales.');
    }, () => fail('No se pudieron cargar los datos iniciales.'));
    return request;
  }
  win.fetch = observeFetch;
  interval = win.setInterval(() => {
    let snapshot;
    try { snapshot = getState(); } catch (_) { return; }
    if (snapshot?.connectionStatus === 'connecting') connectionAttempted = true;
    if (connectionAttempted && snapshot?.connectionStatus === 'offline') { fail('No se pudo conectar con el servicio.'); return; }
    const entry = snapshot?.threadId ? snapshot?.threadCache?.get?.(snapshot.threadId) : null;
    const selectedReady = !snapshot?.threadId || Boolean(entry && (snapshot.historyChunkBytes
      ? entry.history?.initialized === true && !entry.history.error
      : entry.generation === snapshot.connectionGeneration));
    if (startupLoadingState({ ready: snapshot?.ready, listDone, selectedReady }) === 'complete') finish();
  }, 100);
  timeout = win.setTimeout(() => fail('El arranque tardó demasiado. Vuelve a intentarlo.'), 20000);
  return { close: finish };
}

const threadStatusDomain = { threadStatusInfo, createUnloadedTurnResolver, headerStatusPresentation, chatOverviewPresentation, groupThreadsByStatus, createThreadGroupingPreference, formatRecentMessageTime, placeMessageTimestamp, formatUserRelativeTime, formatMessageTimeLabel, formatThreadListTime, scheduleThreadListRefresh, completedTurnDurations, formatWorkedDuration, activeTurnElapsed, startupLoadingState, mountStartupLoader };
if (typeof module !== 'undefined') module.exports = threadStatusDomain;

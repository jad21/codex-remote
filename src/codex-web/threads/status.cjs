// Centraliza el estado informado por app-server y la vista de organización elegida.
function threadStatusInfo(status, { pending = false, active = false } = {}) {
  if (status?.type === 'systemError') return { key: 'error', label: 'Error' };
  if (status?.type === 'active' && status.activeFlags?.includes('waitingOnApproval')) {
    return { key: 'approval', label: 'Esperando aprobación' };
  }
  if (pending || status?.type === 'active' && status.activeFlags?.includes('waitingOnUserInput')) {
    return { key: 'waiting', label: 'Esperando respuesta' };
  }
  if (active || status?.type === 'active') return { key: 'active', label: 'Activo' };
  if (status?.type === 'idle') return { key: 'idle', label: 'Inactivo' };
  if (status?.type === 'notLoaded') return { key: 'not-loaded', label: 'No cargado' };
  return { key: 'unknown', label: 'Desconocido' };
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
  const priority = ['error', 'approval', 'waiting', 'active', 'idle', 'not-loaded', 'unknown'];
  const groups = new Map();
  for (const entry of entries || []) {
    const info = threadStatusInfo(entry?.status, { pending: entry?.pending, active: entry?.active });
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
  const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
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

const threadStatusDomain = { threadStatusInfo, headerStatusPresentation, chatOverviewPresentation, groupThreadsByStatus, createThreadGroupingPreference, formatRecentMessageTime, placeMessageTimestamp, formatUserRelativeTime, formatMessageTimeLabel, completedTurnDurations, formatWorkedDuration };
if (typeof module !== 'undefined') module.exports = threadStatusDomain;

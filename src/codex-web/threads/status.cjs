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

const threadStatusDomain = { threadStatusInfo, headerStatusPresentation, groupThreadsByStatus, createThreadGroupingPreference };
if (typeof module !== 'undefined') module.exports = threadStatusDomain;

// Agrupa por ruta completa para no confundir proyectos con el mismo nombre.
function groupByWorkspace(threads) {
  const groups = new Map();
  for (const thread of threads) {
    const path = typeof thread.cwd === 'string' ? thread.cwd.trim() : '';
    if (!groups.has(path)) groups.set(path, { path, threads: [] });
    groups.get(path).threads.push(thread);
  }
  // Ordena los grupos por su actividad más reciente, sin alterar el orden interno.
  const lastActivity = (group) => Math.max(0, ...group.threads.map((thread) => {
    for (const value of [thread.recencyAt, thread.updatedAt, thread.createdAt]) {
      const timestamp = Number(value);
      if (Number.isFinite(timestamp) && timestamp > 0) return timestamp;
    }
    return 0;
  }));
  return [...groups.values()].sort((left, right) => lastActivity(right) - lastActivity(left));
}

// Conserva la elección por navegador; la memoria sigue funcionando si falla el almacenamiento.
function createWorkspaceVisibility(storage = null) {
  const key = 'codex-web-collapsed-workspaces-v1';
  const collapsed = new Set();
  function reload() {
    if (!storage) return;
    try {
      const saved = storage.getItem(key);
      const paths = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(paths) || !paths.every((path) => typeof path === 'string')) {
        throw new Error('Formato inválido de carpetas guardadas');
      }
      collapsed.clear();
      for (const path of paths) collapsed.add(path);
    } catch (error) {
      console.warn('No se pudieron cargar las preferencias de carpetas.', error);
    }
  }
  reload();
  return {
    reload,
    isCollapsed: (path) => collapsed.has(path),
    toggle(path) {
      // Antes de escribir, incorpora los cambios hechos en otras pestañas.
      reload();
      if (collapsed.has(path)) collapsed.delete(path);
      else collapsed.add(path);
      try {
        storage?.setItem(key, JSON.stringify([...collapsed]));
      } catch (error) {
        console.warn('No se pudieron guardar las preferencias de carpetas.', error);
      }
      return collapsed.has(path);
    },
  };
}

// Oculta solo un notLoaded explícito y no contradicho por estados que requieren atención.
function shouldHideUnloadedThread(thread, { selectedThreadId = null, active = false, pending = false, unread = false } = {}) {
  if (thread?.status?.type !== 'notLoaded' || typeof thread.id !== 'string' || !thread.id) return false;
  const protectedVisible = thread.id === selectedThreadId || active === true || pending === true || unread === true;
  return !protectedVisible;
}

// Guarda la expansión de conversaciones no cargadas sin interferir con el colapso del espacio.
function createNotLoadedVisibility(storage = null) {
  const key = 'codex-web-not-loaded-expanded-workspaces-v1';
  const expanded = new Set();
  function reload() {
    if (!storage) return;
    try {
      const saved = storage.getItem(key);
      const paths = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(paths) || !paths.every((path) => typeof path === 'string')) {
        throw new Error('Formato inválido de espacios expandidos');
      }
      expanded.clear();
      for (const path of paths) expanded.add(path);
    } catch (error) {
      console.warn('No se pudo cargar la expansión de conversaciones no cargadas.', error);
    }
  }
  reload();
  return {
    reload,
    isExpanded: (path) => expanded.has(path),
    toggle(path) {
      reload();
      if (expanded.has(path)) expanded.delete(path);
      else expanded.add(path);
      try {
        storage?.setItem(key, JSON.stringify([...expanded]));
      } catch (error) {
        console.warn('No se pudo guardar la expansión de conversaciones no cargadas.', error);
      }
      return expanded.has(path);
    },
  };
}

// Abrevia solo la etiqueta; la identidad del grupo sigue siendo la ruta completa.
function workspaceLabel(path) {
  if (!path) return 'Sin espacio de trabajo';
  const parts = path.split('/').filter(Boolean);
  return parts.length ? parts.slice(-2).join('/') : '/';
}

// Identifica visualmente cada ruta de manera estable sin depender del orden de las sesiones.
function workspacePathPresentation(thread, labels = new Map()) {
  const path = typeof thread?.cwd === 'string' ? thread.cwd.trim() : '';
  let hash = 2166136261;
  for (const character of path) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  return path
    ? { text: labels.get(path) || workspaceLabel(path), accessibleName: `Proyecto: ${path}`, title: path, available: true, color: `hsl(${(hash >>> 0) % 360} 65% 48%)` }
    : { text: 'Ruta no disponible', accessibleName: 'Ruta de proyecto no disponible', title: '', available: false };
}

// Evita repetir el estado cuando ya identifica el grupo de la conversación.
function threadMetadataText(timestamp, statusMode, running, status) {
  return statusMode ? timestamp : `${timestamp} · ${running ? 'active' : status || 'unknown'}`;
}

// Amplía el sufijo hasta distinguir las carpetas que comparten nombre visible.
function workspaceLabels(paths) {
  const parts = new Map(paths.map((path) => [path, path.split('/').filter(Boolean)]));
  const labels = new Map();
  for (const path of paths) {
    const components = parts.get(path);
    let size = 2;
    let label = workspaceLabel(path);
    while (path && components.length > size && paths.some((other) => (
      other !== path && parts.get(other).slice(-size).join('/') === label
    ))) {
      size += 1;
      label = components.slice(-size).join('/');
    }
    if (path && paths.some((other) => other !== path && parts.get(other).join('/') === components.join('/'))) {
      label = path;
    }
    labels.set(path, label);
  }
  return labels;
}

// Los contadores se derivan de los mismos estados que usan las conversaciones.
function summarizeWorkspace(threads, isActive, hasPending) {
  return threads.reduce((summary, thread) => ({
    active: summary.active + Number(isActive(thread)),
    pending: summary.pending + Number(hasPending(thread)),
  }), { active: 0, pending: 0 });
}

const workspaceGrouping = { groupByWorkspace, createWorkspaceVisibility, shouldHideUnloadedThread, createNotLoadedVisibility, workspaceLabel, workspaceLabels, summarizeWorkspace, workspacePathPresentation, threadMetadataText };
let workspaceStorage = null;
try {
  if (typeof window !== 'undefined') workspaceStorage = window.localStorage;
} catch (error) {
  console.warn('No se puede acceder al almacenamiento de carpetas.', error);
}
const workspaceVisibility = createWorkspaceVisibility(workspaceStorage);
const notLoadedVisibility = createNotLoadedVisibility(workspaceStorage);
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (['codex-web-collapsed-workspaces-v1', 'codex-web-not-loaded-expanded-workspaces-v1'].includes(event.key)
        || event.key === null) {
      workspaceVisibility.reload();
      notLoadedVisibility.reload();
      document.dispatchEvent(new Event('workspace-visibility-changed'));
    }
  });
}
if (typeof module !== 'undefined') module.exports = workspaceGrouping;

// Mantiene solo hijos confirmados por el protocolo y nunca confunde error con vacío.
function directSubagents(parentThreadId, candidates) {
  if (typeof parentThreadId !== 'string' || !parentThreadId || !Array.isArray(candidates)) return [];
  const byId = new Map();
  for (const candidate of candidates) {
    if (candidate?.parentThreadId !== parentThreadId || typeof candidate.id !== 'string' || !candidate.id) continue;
    byId.set(candidate.id, candidate);
  }
  return [...byId.values()];
}

// Pagina atómicamente las consultas por padre y descarta respuestas obsoletas.
function createSubagentRegistry(listPage) {
  if (typeof listPage !== 'function') throw new TypeError('Se requiere el lector de subagentes');
  const entries = new Map();
  const liveStatuses = new Map();

  function get(parentThreadId) {
    return entries.get(parentThreadId) || { status: 'idle', children: [], pages: 0, error: '' };
  }

  async function load(parentThreadId, { force = false, onPage = () => {} } = {}) {
    if (typeof parentThreadId !== 'string' || !parentThreadId) {
      throw new TypeError('Se requiere el id de la sesión principal');
    }
    const previous = entries.get(parentThreadId);
    if (previous?.status === 'loading' && previous.promise) return previous.promise;
    if (!force && previous?.status === 'ready') return get(parentThreadId);
    const entry = {
      status: 'loading', children: previous?.children || [], pages: 0, error: '', promise: null,
    };
    entries.set(parentThreadId, entry);
    entry.promise = (async () => {
      const all = new Map();
      const seenCursors = new Set();
      let cursor = null;
      let pages = 0;
      while (true) {
        const result = await listPage(parentThreadId, cursor);
        if (!Array.isArray(result?.data)) throw new Error('El daemon devolvió una página inválida');
        pages += 1;
        for (const child of directSubagents(parentThreadId, result.data)) {
          all.set(child.id, { ...child, ...(liveStatuses.has(child.id) ? { status: liveStatuses.get(child.id) } : {}) });
        }
        entry.pages = pages;
        entry.children = [...all.values()];
        if (entries.get(parentThreadId) !== entry) return get(parentThreadId);
        onPage(get(parentThreadId));
        cursor = result.nextCursor;
        if (cursor == null) break;
        if (typeof cursor !== 'string' || !cursor || seenCursors.has(cursor)) {
          throw new Error('El daemon devolvió un cursor de paginación inválido');
        }
        seenCursors.add(cursor);
      }
      entry.status = 'ready';
      entry.error = '';
      delete entry.promise;
      return get(parentThreadId);
    })().catch((error) => {
      if (entries.get(parentThreadId) === entry) {
        entry.status = 'unavailable';
        entry.error = error instanceof Error ? error.message : 'Error al consultar subagentes';
        delete entry.promise;
      }
      return get(parentThreadId);
    });
    return entry.promise;
  }

  function updateStatus(threadId, status) {
    if (typeof threadId !== 'string' || !threadId || !status || typeof status.type !== 'string') return false;
    let found = false;
    liveStatuses.set(threadId, status);
    for (const entry of entries.values()) {
      const child = entry.children.find((candidate) => candidate.id === threadId);
      if (child) { child.status = status; found = true; }
    }
    return found;
  }

  function updateName(threadId, name) {
    if (typeof threadId !== 'string' || !threadId || typeof name !== 'string' || !name.trim()) return false;
    let found = false;
    for (const entry of entries.values()) {
      const child = entry.children.find((candidate) => candidate.id === threadId);
      if (child) { child.name = name; found = true; }
    }
    return found;
  }

  function remove(threadId) {
    let found = false;
    for (const entry of entries.values()) {
      const next = entry.children.filter((child) => child.id !== threadId);
      if (next.length !== entry.children.length) { entry.children = next; found = true; }
    }
    liveStatuses.delete(threadId);
    return found;
  }

  return { get, load, updateStatus, updateName, remove };
}

// Usa solo título, nickname y rol disponibles en la respuesta del daemon.
function formatSubagentLabel(thread) {
  const path = thread?.source?.subAgent?.thread_spawn?.agent_path;
  const canonicalPath = typeof path === 'string' && path.startsWith('/') && !/[\u0000-\u001f\u007f]/.test(path) ? path : null;
  const suppliedName = [canonicalPath, thread?.name, thread?.agentNickname].find((value) => typeof value === 'string' && value.trim());
  const role = typeof thread?.agentRole === 'string' ? thread.agentRole.trim() : '';
  return { name: suppliedName?.trim() || 'Subagente', role };
}

// Muestra el acceso únicamente si hay al menos un subagente confirmado.
function subagentTogglePresentation(state, { isChild = false, unreadCount = 0 } = {}) {
  const status = state?.status || 'idle';
  const children = Array.isArray(state?.children) ? state.children : [];
  if (!isChild && children.length === 0) {
    return { visible: false, visibleText: '', ariaLabel: '', title: '' };
  }
  const subject = isChild ? 'otros subagentes' : 'subagentes de la sesión';
  const statusLabel = status === 'loading' ? `Cargando ${subject}`
    : status === 'unavailable' ? `No se pudieron cargar ${subject}; abrir para reintentar`
      : status === 'ready' ? `Mostrar ${subject}: ${children.length}`
        : `Consultar ${subject}`;
  const unread = Number.isInteger(unreadCount) && unreadCount > 0
    ? `. ${unreadCount} resultados sin leer` : '';
  const ariaLabel = `${statusLabel}${unread}`;
  return { visible: true, visibleText: '', ariaLabel, title: ariaLabel };
}

// Precarga solo la relación devuelta por clasificación; no infiere hijos de un nombre.
function parentThreadToPrefetch(selection) {
  if (!selection || selection.classificationPending || typeof selection.parentThreadId !== 'string'
    || !selection.parentThreadId || typeof selection.threadId !== 'string' || !selection.threadId) return null;
  return selection.parentThreadId;
}

// Usa exclusivamente metadatos comunicados para el propio subagente.
function subagentModelPresentation(thread) {
  const value = (field) => typeof thread?.[field] === 'string' && thread[field].trim() ? thread[field].trim() : 'no disponible';
  return `Modelo: ${value('model')} · Razonamiento: ${value('reasoningEffort')}`;
}

const subagentDomain = {
  directSubagents, createSubagentRegistry, formatSubagentLabel,
  subagentTogglePresentation, parentThreadToPrefetch, subagentModelPresentation,
};
if (typeof module !== 'undefined') module.exports = subagentDomain;

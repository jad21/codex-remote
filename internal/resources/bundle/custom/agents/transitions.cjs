// Detecta transiciones visibles y mantiene el registro no leído por navegador.
function createAgentTransitions(storage = null) {
  const key = 'codex-web-finished-unread-v1';
  const previous = new Map();
  const completedTurns = new Set();
  const completedThreads = new Set();
  const unread = new Set();
  const parentByChild = new Map();
  let seeded = false;
  function save() {
    try { storage?.setItem(key, JSON.stringify([...unread])); }
    catch (error) { console.warn('No se pudo guardar el estado no leído de agentes.', error); }
  }
  try {
    const saved = storage?.getItem(key);
    const ids = saved ? JSON.parse(saved) : [];
    if (Array.isArray(ids)) for (const id of ids) if (typeof id === 'string') unread.add(id);
  } catch (error) { console.warn('No se pudo cargar el estado no leído de agentes.', error); }
  function markUnread(id, visible) {
    if (visible || unread.has(id)) return;
    unread.add(id);
    save();
  }
  return {
    observe(threads, options = {}) {
      const notices = [];
      const currentIds = new Set();
      for (const thread of threads || []) {
        if (!thread?.id) continue;
        currentIds.add(thread.id);
        if (typeof thread.parentThreadId === 'string' && thread.parentThreadId) parentByChild.set(thread.id, thread.parentThreadId);
        const parentThreadId = parentByChild.get(thread.id) || null;
        const state = { active: thread.active === true, pending: thread.pending === true };
        const before = previous.get(thread.id);
        const visible = options.visible === true && options.visibleThreadId === thread.id;
        if (seeded && before && before.active && !state.active && !completedThreads.has(thread.id)) {
          completedThreads.add(thread.id);
          markUnread(thread.id, visible);
          if (!parentThreadId && !visible) {
            notices.push({ threadId: thread.id, kind: 'completed', title: thread.title || 'Conversación' });
          }
        }
        if (before && !before.active && state.active) completedThreads.delete(thread.id);
        if (seeded && before && !before.pending && state.pending) {
          notices.push({ threadId: thread.id, kind: 'waiting', title: thread.title || 'Conversación' });
        }
        previous.set(thread.id, state);
      }
      for (const id of previous.keys()) if (!currentIds.has(id)) previous.delete(id);
      seeded = true;
      return notices;
    },
    completed(threadId, turnId, status, title, visible = false, parentThreadId = null) {
      if (status !== 'completed' || !threadId || !turnId) return [];
      const key = `${threadId}\0${turnId}`;
      if (completedTurns.has(key)) return [];
      completedTurns.add(key);
      if (typeof parentThreadId === 'string' && parentThreadId) parentByChild.set(threadId, parentThreadId);
      const confirmedParentId = parentByChild.get(threadId) || null;
      // Si el inventario ya emitió esta finalización, el evento explícito no duplica el toast.
      if (completedThreads.has(threadId)) return [];
      completedThreads.add(threadId);
      markUnread(threadId, visible);
      // La sesión visible ya muestra el resultado; el sonido se gestiona por separado.
      if (confirmedParentId || visible) return [];
      return [{ threadId, kind: 'completed', title: title || 'Conversación' }];
    },
    turnStarted(threadId) { if (threadId) completedThreads.delete(threadId); },
    read(threadId) {
      if (unread.delete(threadId)) save();
      return !unread.has(threadId);
    },
    resetBaseline() { previous.clear(); seeded = false; completedThreads.clear(); },
    isUnread: (threadId) => unread.has(threadId),
    unreadChildren(parentThreadId) {
      return [...unread].filter((threadId) => parentByChild.get(threadId) === parentThreadId);
    },
  };
}
const agentTransitions = { createAgentTransitions };
if (typeof module !== 'undefined') module.exports = agentTransitions;

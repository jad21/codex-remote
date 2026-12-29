// Objetivo: habilitar implementación solo ante un proposed_plan cerrado en el último mensaje del asistente.
function latestCompletePlan(messages) {
  if (!Array.isArray(messages) || !messages.length) return null;
  const latest = messages[messages.length - 1];
  if (latest?.role === 'plan' && typeof latest.content === 'string' && latest.content.trim()) {
    return { text: latest.content, threadId: latest.threadId, turnId: latest.turnId, itemId: latest.itemId };
  }
  if (latest?.role !== 'assistant') return null;
  const source = String(latest.content ?? '');
  // Ocultar ejemplos conserva posiciones para extraer el contenido original íntegro.
  const masked = source.replace(/<(pre|code|blockquote)\b[^>]*>[\s\S]*?<\/\1\s*>|```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|^\s*>.*$/gim,
    match => match.replace(/[^\n]/g, ' '));
  const opening = /<proposed_plan\b[^>]*>/gi;
  const closing = /<\/proposed_plan\s*>/gi;
  const openTags = [...masked.matchAll(opening)];
  const closeTags = [...masked.matchAll(closing)];
  if (!openTags.length || !closeTags.length) return null;
  const lastOpen = openTags[openTags.length - 1];
  const lastClose = closeTags[closeTags.length - 1];
  if (lastOpen.index >= lastClose.index) return null;
  const closeStart = lastClose.index;
  const previousClose = closeTags.length > 1 ? closeTags[closeTags.length - 2].index : -1;
  if (previousClose >= lastOpen.index) return null;
  const openEnd = lastOpen.index + lastOpen[0].length;
  const text = source.slice(openEnd, closeStart);
  return text.trim() ? { text } : null;
}

// Coordina eventos antes y después del ACK; una operación incierta no se repite automáticamente.
function createCompactionCoordinator(rpc, { timeoutMs = 120000, getThread = () => null } = {}) {
  let pending = null;
  let uncertain = false;
  let storage = null;
  try { storage = globalThis.sessionStorage || null; } catch {}
  const key = threadId => `codex-web:compact-pending:${threadId}`;
  function isLocked(threadId) {
    try { return Boolean(threadId && storage?.getItem(key(threadId))); } catch { return true; }
  }
  function finish(error) {
    const current = pending;
    if (!current) return;
    clearTimeout(current.timer);
    pending = null;
    if (error) { uncertain = true; current.reject(error); }
    else {
      try { storage?.removeItem(key(current.threadId)); } catch {}
      current.resolve(true);
    }
  }
  function maybeFinish() {
    if (pending?.ack && pending.item && pending.completed) finish(null);
  }
  function ambiguous(message) {
    try { if (pending) storage?.setItem(key(pending.threadId), 'pending'); } catch {}
    finish(new Error(message));
  }
  return {
    start(threadId) {
      if (!threadId || pending || uncertain || isLocked(threadId)) return Promise.reject(new Error('Compactación no disponible o resultado anterior incierto.'));
      const baselineTurnIds = (getThread(threadId)?.turns || []).map(turn => String(turn.id)).filter(Boolean);
      return new Promise((resolve, reject) => {
        pending = { threadId, resolve, reject, ack: false, item: false, completed: false, turnId: null, baselineTurnIds };
        try { storage?.setItem(key(threadId), JSON.stringify({ baselineTurnIds })); } catch { finish(new Error('No se pudo registrar la compactación de forma segura.')); return; }
        pending.timer = setTimeout(() => finish(new Error('Tiempo agotado: resultado de compactación incierto.')), timeoutMs);
        Promise.resolve().then(() => pending?.threadId === threadId ? rpc('thread/compact/start', { threadId }) : null).then(() => {
          if (pending?.threadId === threadId) { pending.ack = true; maybeFinish(); }
        }, error => finish(error));
      });
    },
    notify(method, params) {
      if (method === 'connection/lost' && pending) return finish(new Error('Conexión perdida: resultado de compactación incierto.'));
      if (!pending || params?.threadId !== pending.threadId) return;
      if (method === 'turn/started') {
        const id = params.turn?.id;
        if (!id || (pending.turnId && pending.turnId !== id)) return ambiguous('Turnos ambiguos durante la compactación.');
        pending.turnId = id;
        try { storage?.setItem(key(pending.threadId), JSON.stringify({ turnId: id, baselineTurnIds: pending.baselineTurnIds })); }
        catch { return finish(new Error('No se pudo registrar el turno de compactación.')); }
      }
      if (method === 'item/completed' && params.item?.type === 'contextCompaction') {
        if (!pending.turnId || params.turnId !== pending.turnId) return ambiguous('Compactación con turno ambiguo.');
        pending.item = true;
      }
      if (method === 'turn/completed') {
        if (!pending.turnId || params.turn?.id !== pending.turnId) return ambiguous('Final de turno ambiguo.');
        if (params.turn.status !== 'completed') return finish(new Error('La compactación no terminó correctamente.'));
        pending.completed = true;
      }
      maybeFinish();
    },
    async reconcile(threadId) {
      if (pending || !isLocked(threadId)) return false;
      let recorded;
      try { recorded = JSON.parse(storage.getItem(key(threadId))); } catch { return false; }
      if (!recorded?.turnId && !Array.isArray(recorded?.baselineTurnIds)) return false;
      const result = await rpc('thread/read', { threadId, includeTurns: true });
      const turns = result?.thread?.turns || [];
      const candidates = recorded.turnId ? turns.filter(candidate => candidate.id === recorded.turnId)
        : turns.filter(candidate => !recorded.baselineTurnIds?.includes(String(candidate.id))
          && candidate.status === 'completed' && candidate.items?.some(item => item.type === 'contextCompaction'));
      const turn = candidates.length === 1 ? candidates[0] : null;
      if (!turn) return false;
      if (turn.status !== 'completed') return false;
      const succeeded = turn.items?.some(item => item.type === 'contextCompaction');
      if (!succeeded) return false;
      storage.removeItem(key(threadId));
      uncertain = false;
      return true;
    },
    isBusy(threadId) { return Boolean(pending) || uncertain || isLocked(threadId); },
  };
}

const implementPlanDomain = { latestCompletePlan, createCompactionCoordinator };
if (typeof module !== 'undefined') module.exports = implementPlanDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexImplementPlan = implementPlanDomain;

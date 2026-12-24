// Calcula la ocupación a partir de la última petición, nunca del acumulado histórico.
function contextSnapshot(usage) {
  const used = usage?.last?.totalTokens;
  const window = usage?.modelContextWindow;
  if (!Number.isFinite(used) || used < 0 || !Number.isFinite(window) || window <= 0) return null;
  return { used, window, remaining: Math.max(0, Math.min(100, Math.round(100 * (1 - used / window)))) };
}

// Mantiene un resumen accesible y deja claro cuando el servidor no aportó contexto.
function contextIndicatorPresentation(snapshot, restored = false) {
  if (!snapshot) return { available: false, value: null, ariaLabel: 'Contexto no disponible', description: 'Contexto no disponible' };
  const description = `Contexto disponible: ${snapshot.remaining}% · ${snapshot.used.toLocaleString()} / ${snapshot.window.toLocaleString()} tokens usados${restored ? ' · último dato recibido' : ''}`;
  return { available: true, value: snapshot.remaining, ariaLabel: `Contexto disponible: ${snapshot.remaining}%${restored ? ', último dato recibido' : ''}`, description };
}

// Aísla los datos por sesión para no atribuir el contexto de otro chat al actual.
function createContextStore(storage = null) {
  const sessions = new Map();
  const restored = new Set();
  const keyFor = threadId => `codex-web-context-v1:${threadId}`;
  const remove = threadId => { try { storage?.removeItem(keyFor(threadId)); } catch {} };
  return {
    update(threadId, usage) {
      const snapshot = contextSnapshot(usage);
      restored.delete(threadId);
      if (snapshot) {
        sessions.set(threadId, snapshot);
        try { storage?.setItem(keyFor(threadId), JSON.stringify({ used: snapshot.used, window: snapshot.window })); } catch {}
      } else { sessions.delete(threadId); remove(threadId); }
      return snapshot;
    },
    get(threadId) {
      if (sessions.has(threadId)) return sessions.get(threadId);
      try {
        const saved = JSON.parse(storage?.getItem(keyFor(threadId)) || 'null');
        const snapshot = contextSnapshot({ last: { totalTokens: saved?.used }, modelContextWindow: saved?.window });
        if (snapshot) { sessions.set(threadId, snapshot); restored.add(threadId); return snapshot; }
      } catch {}
      return null;
    },
    isRestored: threadId => restored.has(threadId),
    clear(threadId) { sessions.delete(threadId); restored.delete(threadId); remove(threadId); },
  };
}

// Expone exclusivamente ventanas de cuenta con porcentajes realmente informados.
function accountLimits(result) {
  if (!result || typeof result !== 'object') return [];
  const buckets = [result.rateLimits, ...Object.values(result.rateLimitsByLimitId || {})];
  const windows = [];
  const seen = new Set();
  for (const bucket of buckets) {
    if (!bucket || typeof bucket !== 'object') continue;
    for (const [field, fallback] of [['primary', 'Principal'], ['secondary', 'Secundaria']]) {
      const value = bucket[field];
      if (!value || !Number.isFinite(value.usedPercent) || value.usedPercent < 0 || value.usedPercent > 100) continue;
      const name = bucket.limitName ? `${bucket.limitName} · ${fallback}` : fallback;
      const entry = {
        name,
        used: value.usedPercent,
        minutes: Number.isFinite(value.windowDurationMins) && value.windowDurationMins > 0 ? value.windowDurationMins : null,
        resetsAt: Number.isFinite(value.resetsAt) && value.resetsAt > 0 ? value.resetsAt : null,
      };
      const fingerprint = JSON.stringify(entry);
      if (!seen.has(fingerprint)) { seen.add(fingerprint); windows.push(entry); }
    }
  }
  return windows;
}

// Conserva la información adicional entregada sin duplicar las ventanas con barras.
function accountDetails(result) {
  const details = [];
  function visit(value, path) {
    if (value === null || value === undefined) return;
    if (typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      details.push({path, value});
    } else if (typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (key === 'primary' || key === 'secondary') continue;
        visit(child, path ? `${path}.${key}` : key);
      }
    }
  }
  if (result && typeof result === 'object') visit(result, '');
  return details;
}

const contextDomain = { contextSnapshot, contextIndicatorPresentation, createContextStore, accountLimits, accountDetails };
if (typeof module !== 'undefined') module.exports = contextDomain;

// Valida la notificación oficial de nombre antes de propagarla a vistas.
function normalizeThreadNameUpdate(method, params) {
  if (method !== 'thread/name/updated' || typeof params?.threadId !== 'string' || !params.threadId
    || typeof params.name !== 'string' || !params.name.trim()) return null;
  return { threadId: params.threadId, name: params.name };
}

// Solo reemplaza el encabezado cuando el evento corresponde a la selección actual.
function selectedThreadTitle(update, selectedThreadId) {
  return update?.threadId && update.threadId === selectedThreadId && update.name?.trim()
    ? update.name : null;
}

// Centraliza un título completo estable y el respaldo visible para una selección sin nombre.
function threadTitlePresentation(name) {
  const full = typeof name === 'string' && name.trim() ? name.trim() : 'Nueva conversación';
  return { full, fallback: !(typeof name === 'string' && name.trim()) };
}

// Solo acepta la resolución asíncrona del hilo aún seleccionado; un nombre ausente usa respaldo.
function resolveSelectedThreadTitle(threadId, name, selectedThreadId) {
  if (typeof threadId !== 'string' || !threadId || threadId !== selectedThreadId) return null;
  return threadTitlePresentation(name).full;
}

// Presenta el título real del subagente solo en la interfaz, sin mutar su sesión remota.
function threadDisplayTitle(thread) {
  // El path lógico de colaboración es distinto de la ruta física del historial.
  const agentPath = thread?.source?.subAgent?.thread_spawn?.agent_path;
  if (thread?.parentThreadId && typeof agentPath === 'string' && agentPath.startsWith('/') && !/[\u0000-\u001f\u007f]/.test(agentPath)) return agentPath;
  const title = typeof thread?.name === 'string' ? thread.name.trim() : '';
  if (title) return title;
  if (typeof thread?.parentThreadId === 'string' && thread.parentThreadId) {
    const nickname = typeof thread?.agentNickname === 'string' ? thread.agentNickname.trim() : '';
    return nickname || 'Subagente';
  }
  return null;
}

const threadTitleDomain = {
  normalizeThreadNameUpdate, selectedThreadTitle, threadTitlePresentation, resolveSelectedThreadTitle,
  threadDisplayTitle,
};
if (typeof module !== 'undefined') module.exports = threadTitleDomain;

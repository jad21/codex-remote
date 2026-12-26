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

// Normaliza el nombre editable sin restringir caracteres Unicode ni recortar el título confirmado.
function normalizeThreadRename(name) {
  if (typeof name !== 'string') return null;
  const normalized = name.trim();
  return normalized ? normalized : null;
}

// Solo permite escritura cuando el daemon confirmó una sesión principal conectada.
function threadRenameEligibility(context = {}) {
  return typeof context.threadId === 'string' && Boolean(context.threadId)
    && context.isReadOnly === false && context.isReady === true;
}

// Liga la mutación al identificador actual para impedir enviar un borrador obsoleto.
function threadRenameRequest(context = {}) {
  const name = normalizeThreadRename(context.name);
  if (!threadRenameEligibility(context) || context.threadId !== context.selectedThreadId || !name) return null;
  return { threadId: context.threadId, name };
}

// Una respuesta o notificación solo confirma el título si sigue seleccionada la sesión original.
function threadRenameResult({ requestThreadId, selectedThreadId, name } = {}) {
  if (typeof requestThreadId !== 'string' || !requestThreadId || requestThreadId !== selectedThreadId) return null;
  return normalizeThreadRename(name);
}

// Una lectura solo aplica si conserva la selección y no quedó detrás de una notificación nueva.
function threadTitleReadResult({ requestThreadId, selectedThreadId, requestRevision, currentRevision, name } = {}) {
  if (typeof requestThreadId !== 'string' || !requestThreadId || requestThreadId !== selectedThreadId
    || !Number.isInteger(requestRevision) || requestRevision !== currentRevision) return null;
  return normalizeThreadRename(name);
}

// A refresh target comes only from an explicitly completed successful tool item, never from its text.
function completedTitleToolTarget(method, params) {
  const item = params?.item;
  if (method !== 'item/completed' || typeof params?.threadId !== 'string' || !params.threadId
    || typeof params?.turnId !== 'string' || !params.turnId || typeof item?.id !== 'string' || !item.id
    || item.type !== 'mcpToolCall' || item.server !== 'codex_tui' || item.tool !== 'set_thread_title'
    || item.status !== 'completed' || item.error || item.result?.error || item.result?.isError === true
    || item.result?.success === false) return null;
  let argumentsValue = item.arguments;
  if (typeof argumentsValue === 'string') {
    try { argumentsValue = JSON.parse(argumentsValue); }
    catch { return null; }
  }
  if (argumentsValue !== undefined && (argumentsValue === null || typeof argumentsValue !== 'object' || Array.isArray(argumentsValue))) return null;
  const hasArgumentTarget = argumentsValue && Object.prototype.hasOwnProperty.call(argumentsValue, 'threadId');
  const targetThreadId = hasArgumentTarget ? argumentsValue.threadId : params.threadId;
  if (typeof targetThreadId !== 'string' || !targetThreadId.trim()) return null;
  const threadId = targetThreadId.trim();
  return { threadId, eventKey: `${threadId}:${params.turnId}:${item.id}` };
}

const threadTitleDomain = {
  normalizeThreadNameUpdate, selectedThreadTitle, threadTitlePresentation, resolveSelectedThreadTitle,
  threadDisplayTitle, normalizeThreadRename, threadRenameEligibility, threadRenameRequest, threadRenameResult,
  threadTitleReadResult,
  completedTitleToolTarget,
};
if (typeof module !== 'undefined') module.exports = threadTitleDomain;

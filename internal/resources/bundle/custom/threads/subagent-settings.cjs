// Objetivo: validar ajustes experimentales solo para el subagente confirmado y el hilo aún seleccionado.
function canUpdateSubagentSettings({ threadId, selectedThreadId, isChild, confirmed } = {}) {
  return isChild === true && confirmed === true && typeof threadId === 'string' && Boolean(threadId)
    && threadId === selectedThreadId;
}

// El catálogo del daemon es la única fuente de modelos y esfuerzos permitidos.
function settingsRequest(context = {}, catalog = []) {
  if (!canUpdateSubagentSettings(context)) return null;
  const field = context.field;
  const model = typeof context.model === 'string' ? context.model : '';
  const effort = typeof context.effort === 'string' ? context.effort : '';
  const entry = catalog.find((item) => item?.model === model || item?.id === model);
  if (field === 'model') {
    if (!catalog.some((item) => item?.model === model || item?.id === model)) return null;
    return { threadId: context.threadId, model };
  }
  if (field !== 'effort' || !entry || !effort) return null;
  const supported = (entry.supportedReasoningEfforts || []).map((item) =>
    typeof item === 'string' ? item : item?.reasoningEffort);
  if (!supported.includes(effort)) return null;
  return { threadId: context.threadId, effort };
}

// Un ACK solo se presenta si la misma selección y petición siguen vigentes.
function settingsResult({ requestThreadId, selectedThreadId, model, effort } = {}) {
  if (typeof requestThreadId !== 'string' || !requestThreadId || requestThreadId !== selectedThreadId
    || typeof model !== 'string' || !model || typeof effort !== 'string' || !effort) return null;
  return { model, effort };
}

// Confirma por ACK únicamente el campo enviado para el mismo hijo seleccionado.
function settingsFieldResult({ requestThreadId, selectedThreadId, field, value } = {}) {
  if (typeof requestThreadId !== 'string' || !requestThreadId || requestThreadId !== selectedThreadId
    || !['model', 'effort'].includes(field) || typeof value !== 'string' || !value) return null;
  return { field, value };
}

// Resolve only values confirmed by thread/read or selected by the user; never choose the first catalog entry implicitly.
function resolveSettingsSelection({ catalog = [], confirmedModel = '', confirmedEffort = '', priorModel = '', priorEffort = '' } = {}) {
  const exists = (value) => catalog.some((item) => item?.model === value || item?.id === value);
  const model = exists(confirmedModel) ? confirmedModel : exists(priorModel) ? priorModel : '';
  const entry = catalog.find((item) => item?.model === model || item?.id === model);
  const efforts = (entry?.supportedReasoningEfforts || []).map((item) =>
    typeof item === 'string' ? item : item?.reasoningEffort).filter(Boolean);
  const effort = efforts.includes(confirmedEffort) ? confirmedEffort : efforts.includes(priorEffort) ? priorEffort : '';
  return { model, effort, modelNeedsChoice: !model, effortNeedsChoice: !effort };
}

const subagentSettingsDomain = { canUpdateSubagentSettings, settingsRequest, settingsResult, settingsFieldResult, resolveSettingsSelection };
if (typeof module !== 'undefined') module.exports = subagentSettingsDomain;
if (typeof globalThis !== 'undefined') globalThis.subagentSettingsDomain = subagentSettingsDomain;

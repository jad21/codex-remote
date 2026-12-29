// Objetivo: convertir únicamente defaults efectivos reportados por el daemon en opciones visibles.
function resolveDaemonModelDefaults(config, catalog) {
  const model = typeof config?.model === 'string' ? config.model : '';
  const configuredEffort = typeof config?.model_reasoning_effort === 'string'
    ? config.model_reasoning_effort : '';
  const entry = (catalog || []).find((item) => item?.model === model || item?.id === model);
  const supported = (entry?.supportedReasoningEfforts || []).map((item) =>
    typeof item === 'string' ? item : item?.reasoningEffort);
  let effort = configuredEffort;
  if (effort && supported.length && !supported.includes(effort)) effort = '';
  if (!effort && typeof entry?.defaultReasoningEffort === 'string') effort = entry.defaultReasoningEffort;
  return { model, effort };
}

// Completa solo campos no seleccionados y deja que overrides explícitos prevalezcan.
function applyDaemonDefaults(settings, defaults) {
  return {
    ...settings,
    model: settings?.model || defaults?.model || '',
    effort: settings?.effort || defaults?.effort || '',
  };
}

// Construye exactamente los campos no vacíos que turn/start debe recibir.
function turnParams(settings, fields) {
  const params = {};
  for (const field of fields || []) {
    if (field === 'toolActivity') continue;
    const value = field === 'cwd' ? settings?.cwd?.trim() : settings?.[field];
    if (value) params[field] = value;
  }
  return params;
}

const threadSettingsDomain = { resolveDaemonModelDefaults, applyDaemonDefaults, turnParams };
if (typeof module !== 'undefined') module.exports = threadSettingsDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexThreadSettings = threadSettingsDomain;

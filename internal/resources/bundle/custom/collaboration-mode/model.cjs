// Objetivo: validar modos de colaboración y separar selección solicitada de estado confirmado.
function announcedModes(result) {
  const values = Array.isArray(result?.collaborationModes) ? result.collaborationModes
    : Array.isArray(result?.data) ? result.data : [];
  return new Set(values.map((item) => typeof item === 'string' ? item : item?.mode || item?.id).filter((item) => typeof item === 'string'));
}

function capabilities(result) {
  const modes = announcedModes(result);
  return { available: modes.has('default') && modes.has('plan') };
}

function modeValue(value) {
  if (value === 'default' || value === 'plan') return value;
  throw new TypeError('Invalid collaboration mode');
}

function collaborationMode(mode, settings) {
  const value = modeValue(mode);
  const model = typeof settings?.model === 'string' ? settings.model.trim() : '';
  if (!model) throw new TypeError('Collaboration mode requires an effective model');
  const reasoningEffort = typeof settings?.effort === 'string' ? settings.effort.trim() : '';
  return {
    mode: value,
    settings: {
      model,
      ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
      developer_instructions: null,
    },
  };
}

function updateRequest(threadId, mode, settings) {
  if (typeof threadId !== 'string' || !threadId.trim()) throw new TypeError('Invalid thread for collaboration mode');
  return { threadId, collaborationMode: collaborationMode(mode, settings) };
}

function initialState() {
  return { selectedKey: 'new', generation: 0, serial: 0, records: new Map([['new', { confirmed: null, requested: null, error: '', pending: null }]]) };
}

function keyFor(threadId) { return typeof threadId === 'string' && threadId ? `thread:${threadId}` : 'new'; }

function selectThread(state, threadId, confirmed) {
  state.generation += 1;
  const key = keyFor(threadId);
  const record = state.records.get(key) || { confirmed: null, requested: null, error: '', pending: null };
  if (confirmed === 'default' || confirmed === 'plan') {
    record.confirmed = confirmed;
    record.requested = null;
    record.error = '';
    record.pending = null;
  }
  state.records.set(key, record);
  state.selectedKey = key;
  return state.generation;
}

function selectNew(state, mode) {
  const value = modeValue(mode);
  const record = state.records.get('new') || { confirmed: null, requested: null, error: '', pending: null };
  record.requested = value;
  record.error = '';
  state.records.set('new', record);
  state.selectedKey = 'new';
  state.generation += 1;
  return state.generation;
}

function beginUpdate(state, threadId, mode) {
  const key = keyFor(threadId);
  const record = state.records.get(key) || { confirmed: null, requested: null, error: '', pending: null };
  record.requested = modeValue(mode);
  record.error = '';
  record.pending = { key, generation: ++state.serial, mode: record.requested };
  state.records.set(key, record);
  return { ...record.pending };
}

function confirmUpdate(state, request) {
  const record = state.records.get(request?.key);
  if (!record || record.pending?.generation !== request.generation) return false;
  record.confirmed = request.mode;
  record.requested = null;
  record.error = '';
  record.pending = null;
  return true;
}

function rejectUpdate(state, request, error) {
  const record = state.records.get(request?.key);
  if (!record || record.pending?.generation !== request.generation) return false;
  record.requested = null;
  record.error = error?.message || 'No se pudo confirmar el modo.';
  record.pending = null;
  return true;
}

function view(state, threadId) {
  const record = state.records.get(keyFor(threadId));
  if (!record) return { status: 'unknown', confirmed: null, requested: null, error: '' };
  return {
    status: record.pending || record.requested ? 'pending' : record.error ? 'error' : record.confirmed ? 'confirmed' : 'unknown',
    inFlight: Boolean(record.pending),
    confirmed: record.confirmed,
    requested: record.pending?.mode || record.requested,
    error: record.error,
  };
}

function turnParams(mode, settings) {
  if (mode == null) return {};
  return { collaborationMode: collaborationMode(mode, settings) };
}

const api = { capabilities, updateRequest, initialState, selectThread, beginUpdate, confirmUpdate, rejectUpdate, view, selectNew, turnParams };
if (typeof module !== 'undefined') module.exports = api;
if (typeof globalThis !== 'undefined') globalThis.CodexCollaborationMode = api;

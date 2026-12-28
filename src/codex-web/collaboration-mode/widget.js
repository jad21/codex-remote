// Objetivo: mostrar y cambiar el modo confirmado de colaboración para turnos posteriores.
function createCollaborationModeWidget({ rpc, getThreadId, getThread, getSettings, isTurnActive, showNotice, isReady }) {
  const model = globalThis.CodexCollaborationMode;
  const wrapper = document.createElement('div');
  wrapper.className = 'collaboration-mode-control';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'collaboration-mode-toggle';
  button.setAttribute('aria-label', 'Modo de planificación');
  button.setAttribute('aria-pressed', 'false');
  button.title = 'Modo de planificación';
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  icon.innerHTML = '<path d="M8 5h12M8 12h12M8 19h12M3 5h.01M3 12h.01M3 19h.01"/><path d="m3.5 12 1.5 1.5L7 11"/>';
  const label = document.createElement('span');
  label.className = 'sr-only';
  button.append(icon, label);
  const status = document.createElement('span');
  status.className = 'collaboration-mode-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  wrapper.append(button, status);
  const state = model.initialState();
  let available = false;
  let capabilityLoaded = false;
  let capabilityGeneration = 0;
  let connectionEpoch = 0;
  let selectionEpoch = 0;
  let observedSelection = undefined;
  const modeVersions = new Map();
  const versionOf = threadId => modeVersions.get(threadId) || 0;
  const invalidateResume = threadId => modeVersions.set(threadId, versionOf(threadId) + 1);
  const storageKey = 'codex-web-collaboration-mode-v1';
  const preferences = readPreferences();

  function readPreferences() {
    try { const value = JSON.parse(window.localStorage.getItem(storageKey) || '{}'); return value && typeof value === 'object' ? value : {}; }
    catch (_) { return {}; }
  }
  function savePreference(key, mode) {
    if (mode !== 'default' && mode !== 'plan') return;
    preferences[key] = mode;
    try { window.localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch (_) { /* Server state remains authoritative. */ }
  }

  function explicitMode(thread) {
    const value = thread?.collaborationMode?.mode ?? thread?.collaborationMode;
    return value === 'default' || value === 'plan' ? value : null;
  }

  function currentView() { return model.view(state, getThreadId()); }

  function render() {
    const view = currentView();
    const isNewThread = !getThreadId();
    const plan = view.confirmed === 'plan' || (isNewThread && view.requested === 'plan');
    button.setAttribute('aria-pressed', String(plan));
    button.classList.toggle('is-plan', plan);
    button.disabled = !capabilityLoaded || !available || view.inFlight;
    if (!capabilityLoaded) status.textContent = 'Modo de planificación: comprobando disponibilidad';
    else if (!available) status.textContent = 'Modo de planificación no disponible';
    else if (view.status === 'pending') status.textContent = view.confirmed
      ? `Cambio pendiente; último modo confirmado: ${view.confirmed === 'plan' ? 'plan' : 'normal'}.`
      : `Modo ${view.requested === 'plan' ? 'plan' : 'normal'} seleccionado, pendiente de confirmar.`;
    else if (view.status === 'error') status.textContent = `No se confirmó el cambio: ${view.error}`;
    else if (view.status === 'confirmed') status.textContent = `Modo confirmado: ${plan ? 'plan' : 'normal'}.`;
    else status.textContent = 'Modo de planificación disponible; estado de esta sesión no confirmado.';
    label.textContent = plan ? 'Modo plan activado' : 'Modo plan desactivado';
    button.title = view.status === 'confirmed'
      ? `Modo ${plan ? 'plan' : 'normal'} confirmado; activar el otro modo para turnos posteriores`
      : 'Activar modo de planificación para turnos posteriores';
    button.setAttribute('aria-label', view.status === 'confirmed'
      ? `Modo de planificación ${plan ? 'activado' : 'desactivado'}`
      : isNewThread && view.requested
        ? `Modo ${view.requested === 'plan' ? 'plan' : 'normal'} seleccionado, pendiente de confirmar`
        : 'Activar modo de planificación');
  }

  async function refreshCapabilities() {
    const generation = ++capabilityGeneration;
    capabilityLoaded = false;
    available = false;
    render();
    let result = null;
    try { result = await rpc('collaborationMode/list', {}); } catch (_) { /* No se confirma capacidad sin una respuesta válida. */ }
    if (generation !== capabilityGeneration || (isReady && !isReady())) return false;
    available = model.capabilities(result).available;
    capabilityLoaded = true;
    render();
    return available;
  }

  function select(threadId, thread = getThread?.()) {
    if (threadId === getThreadId() && observedSelection !== threadId) { observedSelection = threadId; selectionEpoch += 1; }
    const key = threadId ? `thread:${threadId}` : 'new';
    const confirmed = explicitMode(thread);
    if (confirmed && threadId) invalidateResume(threadId);
    model.selectThread(state, threadId, confirmed);
    const record = state.records.get(key);
    if (confirmed) savePreference(key, confirmed);
    else if (record && !record.confirmed && !record.requested && (preferences[key] === 'default' || preferences[key] === 'plan')) {
      record.requested = preferences[key];
      record.error = '';
    }
    render();
  }

  function modeForTurn(threadId) {
    const view = model.view(state, threadId);
    if (threadId == null) return view.requested;
    return view.confirmed;
  }

  // Una reanudación solo puede confirmar un modo si ningún cambio más reciente la invalidó.
  function captureResume(threadId) {
    return { threadId, version: versionOf(threadId), connectionEpoch, selectionEpoch };
  }
  function applyResume(threadId, collaborationMode, token) {
    if (!token || token.threadId !== threadId || getThreadId() !== threadId
      || token.version !== versionOf(threadId) || token.connectionEpoch !== connectionEpoch
      || token.selectionEpoch !== selectionEpoch || model.view(state, threadId).inFlight) return false;
    const mode = explicitMode({ collaborationMode });
    if (!mode) return false;
    select(threadId, { collaborationMode });
    return true;
  }

  function confirmNew(threadId, mode) {
    if (mode !== 'default' && mode !== 'plan') return false;
    model.selectThread(state, threadId, mode);
    savePreference(`thread:${threadId}`, mode);
    const pendingNew = state.records.get('new');
    if (pendingNew?.requested === mode) {
      pendingNew.requested = null;
      pendingNew.confirmed = mode;
      savePreference('new', mode);
    }
    render();
    return true;
  }

  function rejectNew(mode, error) {
    const pendingNew = state.records.get('new');
    if (!pendingNew || pendingNew.requested !== mode) return false;
    pendingNew.requested = null;
    pendingNew.error = error?.message || 'turn/start rechazó el modo seleccionado.';
    render();
    return true;
  }

  async function setMode(threadId, target) {
    if (target !== 'default' && target !== 'plan') return false;
    if (!capabilityLoaded || !available) return false;
    if (!threadId) {
      model.selectNew(state, target);
      savePreference('new', target);
      render();
      return true;
    }
    const view = model.view(state, threadId);
    if (!view.inFlight && view.confirmed === target) return true;
    let request;
    try { request = model.updateRequest(threadId, target, getSettings()); }
    catch (error) { status.textContent = `No disponible: ${error.message}`; return false; }
    const pending = model.beginUpdate(state, threadId, target);
    invalidateResume(threadId);
    render();
    try {
      await rpc('thread/settings/update', request);
      const confirmed = model.confirmUpdate(state, pending, {});
      if (!confirmed) { render(); return false; }
      savePreference(`thread:${threadId}`, target);
      if (isTurnActive?.(threadId)) showNotice?.('Modo confirmado para turnos posteriores; el turno activo no cambia.');
      render();
      return true;
    } catch (error) {
      const rejected = model.rejectUpdate(state, pending, error);
      if (rejected) savePreference(`thread:${threadId}`, view.confirmed);
      render();
      return false;
    }
  }

  button.addEventListener('click', async () => {
    if (!capabilityLoaded || !available) return;
    const threadId = getThreadId();
    const view = currentView();
    const target = view.confirmed === 'plan' ? 'default' : view.confirmed === 'default' ? 'plan'
      : threadId ? (view.requested || 'plan') : (view.requested === 'plan' ? 'default' : 'plan');
    await setMode(threadId, target);
  });

  return {
    mount(parent) {
      const skills = document.querySelector('.skill-picker') || parent?.querySelector('.skill-picker');
      if (skills) skills.after(wrapper);
      else parent?.append(wrapper);
      select(getThreadId(), getThread?.());
      render();
      if (!isReady) void refreshCapabilities();
      return wrapper;
    },
    select,
    captureResume,
    applyResume,
    render,
    modeForTurn,
    turnParams(threadId, settings) { const selected = modeForTurn(threadId); return model.turnParams(selected, settings); },
    setMode,
    confirmNew,
    rejectNew,
    connectionChanged(connected) {
      if (connected === false) { connectionEpoch += 1; capabilityGeneration += 1; capabilityLoaded = false; available = false; render(); return; }
      if (isReady && !isReady()) return;
      select(getThreadId(), getThread?.());
      void refreshCapabilities();
    },
    handleNotification(method, params) {
      if (method === 'thread/settings/updated' && params?.threadId) {
        const mode = explicitMode({ collaborationMode: params?.threadSettings?.collaborationMode });
        if (mode) select(params.threadId, { collaborationMode: params.threadSettings.collaborationMode });
      }
    },
  };
}
if (typeof globalThis !== 'undefined') globalThis.createCollaborationModeWidget = createCollaborationModeWidget;

// Objetivo: convertir una pulsación sostenida en una operación única con progreso monótono y cancelación explícita.
const mountedHoldBindings = new Set();
let mountedHoldObserver = null;

function watchHoldBinding(binding) {
  mountedHoldBindings.add(binding);
  if (mountedHoldObserver || typeof MutationObserver !== 'function' || !globalThis.document?.documentElement) return;
  mountedHoldObserver = new MutationObserver(() => {
    for (const mounted of [...mountedHoldBindings]) if (!mounted.button.isConnected) mounted.dispose();
  });
  mountedHoldObserver.observe(document.documentElement, { childList: true, subtree: true });
}

function unwatchHoldBinding(binding) {
  mountedHoldBindings.delete(binding);
  if (mountedHoldBindings.size || !mountedHoldObserver) return;
  mountedHoldObserver.disconnect();
  mountedHoldObserver = null;
}

// Objetivo: limitar solicitudes al protocolo app-server confirmado y conservar el hilo elegido por la fila.
function createConversationActionRequest(action, threadId) {
  const methods = { archive: 'thread/archive', delete: 'thread/delete', close: 'thread/unsubscribe' };
  const method = methods[action];
  if (!method) throw new TypeError(`unsupported conversation action: ${action}`);
  if (typeof threadId !== 'string' || !threadId.trim()) throw new TypeError('threadId is required');
  return { method, params: { threadId } };
}

// Objetivo: confirmar que el turno de la sesión terminó antes de soltar su suscripción.
async function interruptConversationBeforeClose({ threadId, rpc, isCurrent = () => true, delay = ms => new Promise(resolve => setTimeout(resolve, ms)), maxChecks = 60 }) {
  if (!threadId || typeof rpc !== 'function') throw new TypeError('threadId and rpc are required');
  const readTurn = async () => {
    if (!isCurrent()) throw new Error('La intención de cierre cambió.');
    const result = await rpc('thread/turns/list', { threadId, limit: 1, sortDirection: 'desc' });
    if (!Array.isArray(result?.data) || result.data.length > 1) throw new Error('No se pudo confirmar el turno de la conversación.');
    const turn = result.data[0];
    if (!turn) return null;
    if (typeof turn.id !== 'string' || !turn.id || !['inProgress', 'completed', 'failed', 'interrupted'].includes(turn.status)) throw new Error('Estado del turno no disponible.');
    return turn;
  };
  const active = await readTurn();
  if (!active || active.status !== 'inProgress') return;
  if (!isCurrent()) throw new Error('La intención de cierre cambió.');
  await rpc('turn/interrupt', { threadId, turnId: active.id });
  for (let attempt = 0; attempt < maxChecks; attempt++) {
    const latest = await readTurn();
    if (!latest || latest.id !== active.id) throw new Error('El turno cambió durante el cierre.');
    if (latest.status !== 'inProgress') return;
    await delay(500);
  }
  throw new Error('La interrupción no se confirmó; la conversación sigue abierta.');
}

// Objetivo: detectar actividad en todo el árbol conocido antes de permitir una operación sobre su raíz.
function hasActiveConversationDescendant(threadId, threads, isActiveThread) {
  if (typeof threadId !== 'string' || !threadId.trim() || !Array.isArray(threads) || typeof isActiveThread !== 'function') return true;
  const related = new Set([threadId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const thread of threads) {
      if (typeof thread?.id === 'string' && related.has(thread.parentThreadId) && !related.has(thread.id)) {
        related.add(thread.id);
        changed = true;
      }
    }
  }
  return [...related].some((id) => isActiveThread(id));
}

// Objetivo: exigir un inventario paginado completo de descendientes antes de autorizar una operación irreversible.
async function collectConversationDescendants(threadId, listPage, { maxPages = 1000 } = {}) {
  if (typeof threadId !== 'string' || !threadId.trim() || typeof listPage !== 'function') {
    throw new TypeError('threadId and listPage are required');
  }
  const descendants = [];
  const seenIds = new Set();
  const seenCursors = new Set();
  let cursor = null;
  for (let pageNumber = 0; pageNumber < maxPages; pageNumber += 1) {
    const response = await listPage(threadId, cursor);
    if (!response || !Array.isArray(response.data)) throw new Error('Descendant inventory is incomplete.');
    for (const thread of response.data) {
      if (typeof thread?.id !== 'string' || !thread.id || thread.id === threadId || seenIds.has(thread.id)) {
        throw new Error('Descendant inventory contains an invalid or duplicate thread.');
      }
      seenIds.add(thread.id);
      descendants.push(thread);
    }
    const next = response.nextCursor ?? null;
    if (next === null) return descendants;
    if (typeof next !== 'string' || !next || seenCursors.has(next)) throw new Error('Descendant inventory pagination is invalid.');
    seenCursors.add(next);
    cursor = next;
  }
  throw new Error('Descendant inventory exceeded the safe pagination limit.');
}

// Objetivo: cubrir ambas secciones de archivo porque la cascada de borrado incluye descendientes archivados y no archivados.
async function collectConversationInventory(threadId, listPage, { maxPages = 1000 } = {}) {
  if (typeof threadId !== 'string' || !threadId.trim() || typeof listPage !== 'function') {
    throw new TypeError('threadId and listPage are required');
  }
  let root = null;
  const descendants = [];
  const seen = new Set();
  for (const archived of [false, true]) {
    const rootPage = await listPage({ includedThreadIds: [threadId], archived, limit: 2 });
    if (!rootPage || !Array.isArray(rootPage.data)) throw new Error('Root inventory is incomplete.');
    if (rootPage.nextCursor != null) throw new Error('Root inventory returned an unexpected cursor.');
    for (const candidate of rootPage.data) {
      if (candidate?.id !== threadId || root) throw new Error('Root inventory is invalid or duplicated.');
      root = candidate;
    }
    const children = await collectConversationDescendants(threadId, (ancestorThreadId, cursor) => listPage({
      ancestorThreadId, archived, limit: 100, ...(cursor ? { cursor } : {}),
    }), { maxPages });
    for (const child of children) {
      if (seen.has(child.id)) throw new Error('Archived descendant inventories overlap.');
      seen.add(child.id);
      descendants.push(child);
    }
  }
  if (!root) throw new Error('Root inventory did not contain the selected conversation.');
  return [root, ...descendants];
}

const createHoldController = ({
  durationMs = 3000,
  now = () => globalThis.performance?.now?.() ?? Date.now(),
  requestFrame = (callback) => globalThis.requestAnimationFrame(callback),
  cancelFrame = (id) => globalThis.cancelAnimationFrame(id),
  onChange = () => {},
  run = async () => {},
} = {}) => {
  if (!Number.isFinite(durationMs) || durationMs <= 0) throw new TypeError('durationMs must be positive');
  let state = { phase: 'idle', percent: 0, message: '' };
  let startedAt = 0;
  let frameId = null;
  let generation = 0;

  function publish(phase, percent, message = '') {
    state = { phase, percent, message };
    onChange({ ...state });
  }

  function stopFrame() {
    if (frameId !== null) cancelFrame(frameId);
    frameId = null;
  }

  function execute(activation) {
    if (activation !== generation || state.phase !== 'holding') return false;
    stopFrame();
    publish('executing', 100, 'Ejecutando…');
    Promise.resolve().then(run).then(
      () => { if (activation === generation) publish('complete', 100, 'Acción completada.'); },
      (error) => { if (activation === generation) publish('error', 100, error?.message || 'No se pudo confirmar la acción.'); },
    );
    return true;
  }

  function tick(activation) {
    if (activation !== generation || state.phase !== 'holding') return;
    const elapsed = Math.max(0, now() - startedAt);
    const percent = Math.min(100, Math.floor((elapsed / durationMs) * 100));
    if (percent !== state.percent) publish('holding', percent, `Mantén pulsado: ${percent} %`);
    if (elapsed >= durationMs) {
      execute(activation);
      return;
    }
    frameId = requestFrame(() => tick(activation));
  }

  function start() {
    if (state.phase === 'holding' || state.phase === 'executing') return false;
    generation += 1;
    startedAt = now();
    publish('holding', 0, 'Mantén pulsado: 0 %');
    frameId = requestFrame(() => tick(generation));
    return true;
  }

  function release() {
    if (state.phase !== 'holding') return false;
    if (now() - startedAt >= durationMs) return execute(generation);
    cancel('released-early');
    return false;
  }

  function cancel(reason = 'cancelled') {
    if (state.phase !== 'holding') return false;
    generation += 1;
    stopFrame();
    publish('idle', 0, reason);
    return true;
  }

  return { start, release, cancel, getState: () => ({ ...state }) };
};

// Objetivo: enlazar el controlador de 3 s a puntero/teclado y cancelar toda intención incompleta.
const bindHoldAction = (button, {
  menu,
  label,
  description,
  durationMs = 3000,
  enabled = false,
  unavailableMessage = 'Acción no disponible.',
  run = async () => {},
} = {}) => {
  const progress = document.createElement('span');
  progress.className = 'conversation-hold-progress';
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  progress.setAttribute('aria-valuenow', '0');
  progress.setAttribute('aria-label', `Progreso para ${label}`);
  const fill = document.createElement('span');
  fill.className = 'conversation-hold-progress-fill';
  progress.append(fill);
  const status = document.createElement('span');
  status.className = 'conversation-hold-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.textContent = enabled ? `Mantén 3 s para ${label}.` : unavailableMessage;
  const descriptionNode = document.createElement('small');
  descriptionNode.className = 'conversation-hold-description';
  descriptionNode.textContent = description || `Mantén pulsado 3 segundos para ${label}.`;
  button.append(descriptionNode, progress, status);
  const progressId = `conversation-hold-${Math.random().toString(36).slice(2)}`;
  progress.id = progressId;
  status.id = `${progressId}-status`;
  descriptionNode.id = `${progressId}-description`;
  button.setAttribute('aria-describedby', `${descriptionNode.id} ${progressId} ${status.id}`);
  button.setAttribute('aria-keyshortcuts', 'Enter Space');
  button.dataset.holdAction = label;
  button.dataset.holdPhase = 'idle';
  button.disabled = !enabled;

  let available = enabled;
  let unavailable = unavailableMessage;
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let disposed = false;
  let intentGeneration = 0;

  function render(state) {
    button.dataset.holdPhase = state.phase;
    progress.setAttribute('aria-valuenow', String(state.percent));
    progress.style.setProperty('--hold-progress', `${state.percent}%`);
    button.setAttribute('aria-pressed', String(state.phase === 'holding'));
    status.setAttribute('aria-live', state.phase === 'holding' ? 'off' : 'polite');
    if (state.phase === 'holding') status.textContent = `${state.percent} %`;
    else if (state.phase === 'executing') status.textContent = `Ejecutando ${label.toLocaleLowerCase()}…`;
    else if (state.phase === 'complete') status.textContent = state.message;
    else if (state.phase === 'error') status.textContent = `No se pudo confirmar ${label.toLocaleLowerCase()}: ${state.message}`;
    else if (state.message && state.message !== 'idle') status.textContent = 'Cancelado. Mantén pulsado durante 3 segundos para intentar de nuevo.';
    else status.textContent = available ? `Mantén 3 s para ${label}.` : unavailable;
    button.disabled = !available || state.phase === 'executing';
  }

  const controller = createHoldController({
    durationMs,
    onChange: render,
    run: async () => {
      const activation = intentGeneration;
      const isCurrent = () => !disposed && activation === intentGeneration && button.isConnected && (!menu || menu.open);
      await run({ isCurrent });
      if (isCurrent() && menu) menu.open = false;
    },
  });

  function start(event) {
    if (!available || button.disabled) return;
    if (event?.isPrimary === false || (event?.button !== undefined && event.button !== 0)) return;
    activePointerId = event?.pointerId ?? null;
    startX = event?.clientX ?? 0;
    startY = event?.clientY ?? 0;
    controller.start();
  }
  function release(event) {
    if (activePointerId !== null && event?.pointerId !== undefined && event.pointerId !== activePointerId) return;
    activePointerId = null;
    controller.release();
  }
  function cancel(reason) {
    intentGeneration += 1;
    activePointerId = null;
    controller.cancel(reason);
  }
  function onPointerMove(event) {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > 12) cancel('pointer-moved');
  }
  function onPointerDown(event) { start(event); }
  function onPointerUp(event) { release(event); }
  function onPointerCancel() { cancel('pointer-cancelled'); }
  function onKeyDown(event) {
    if (event.key === 'Escape' && controller.getState().phase === 'holding') {
      event.preventDefault();
      event.stopPropagation();
      cancel('escape');
      return;
    }
    if (event.repeat || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    start();
  }
  function onKeyUp(event) {
    if (!['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    release();
  }
  function onClick(event) { event.preventDefault(); event.stopPropagation(); }
  function onMenuToggle() { if (menu && !menu.open) cancel('menu-closed'); }
  function onScroll() { cancel('scrolled'); }
  function onBlur() { cancel('focus-lost'); }
  function onVisibilityChange() { if (document.visibilityState === 'hidden') cancel('page-hidden'); }
  function onSelectionChange() { cancel('conversation-changed'); }

  button.addEventListener('pointerdown', onPointerDown);
  button.addEventListener('pointermove', onPointerMove);
  button.addEventListener('pointerup', onPointerUp);
  button.addEventListener('pointercancel', onPointerCancel);
  button.addEventListener('lostpointercapture', onPointerCancel);
  button.addEventListener('keydown', onKeyDown);
  button.addEventListener('keyup', onKeyUp);
  button.addEventListener('click', onClick);
  menu?.addEventListener('toggle', onMenuToggle);
  document.addEventListener('pointermove', onPointerMove, true);
  document.addEventListener('pointerup', onPointerUp, true);
  document.addEventListener('pointercancel', onPointerCancel, true);
  document.addEventListener('scroll', onScroll, true);
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('conversation-selection-changed', onSelectionChange);
  window.addEventListener('blur', onBlur);

  function setAvailability(nextEnabled, reason = unavailableMessage) {
    available = Boolean(nextEnabled);
    unavailable = reason;
    if (!available) cancel('unavailable');
    const phase = controller.getState().phase;
    button.disabled = !available || phase === 'executing';
    if (phase === 'idle') {
      status.textContent = available ? `Mantén 3 s para ${label}.` : unavailable;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancel('control-removed');
    unwatchHoldBinding(binding);
    button.removeEventListener('pointerdown', onPointerDown);
    button.removeEventListener('pointermove', onPointerMove);
    button.removeEventListener('pointerup', onPointerUp);
    button.removeEventListener('pointercancel', onPointerCancel);
    button.removeEventListener('lostpointercapture', onPointerCancel);
    button.removeEventListener('keydown', onKeyDown);
    button.removeEventListener('keyup', onKeyUp);
    button.removeEventListener('click', onClick);
    menu?.removeEventListener('toggle', onMenuToggle);
    document.removeEventListener('pointermove', onPointerMove, true);
    document.removeEventListener('pointerup', onPointerUp, true);
    document.removeEventListener('pointercancel', onPointerCancel, true);
    document.removeEventListener('scroll', onScroll, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.removeEventListener('conversation-selection-changed', onSelectionChange);
    window.removeEventListener('blur', onBlur);
  }

  const binding = { button, controller, setAvailability, dispose };
  watchHoldBinding(binding);
  return binding;
};

if (typeof module !== 'undefined' && module.exports) module.exports = {
  createHoldController, createConversationActionRequest, interruptConversationBeforeClose, hasActiveConversationDescendant, collectConversationDescendants, collectConversationInventory,
};
if (typeof globalThis !== 'undefined') {
  globalThis.createHoldController = createHoldController;
  globalThis.createConversationActionRequest = createConversationActionRequest;
  globalThis.interruptConversationBeforeClose = interruptConversationBeforeClose;
  globalThis.hasActiveConversationDescendant = hasActiveConversationDescendant;
  globalThis.collectConversationDescendants = collectConversationDescendants;
  globalThis.collectConversationInventory = collectConversationInventory;
  globalThis.bindHoldAction = bindHoldAction;
}

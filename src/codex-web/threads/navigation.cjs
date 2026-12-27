// Clasifica únicamente relaciones padre/hijo confirmadas y conserva el acceso de borrador.
function createSubagentNavigation() {
  const parents = new Map();
  const knownParents = new Set();
  let selected = {
    threadId: null, parentThreadId: null, isChild: false, readOnly: false, classificationPending: false,
  };
  // El origen de subagente sin padre explícito queda pendiente y cerrado hasta resolver filiación.
  function hasSubagentSource(metadata) {
    const values = [metadata?.source, metadata?.threadSource];
    return values.some((source) => {
      if (typeof source === 'string') return /sub.?agent/i.test(source);
      if (!source || typeof source !== 'object') return false;
      return [source.type, source.kind, source.sourceType, source.name]
        .some((value) => typeof value === 'string' && /sub.?agent/i.test(value));
    });
  }
  function select(threadId, metadata = null) {
    if (typeof threadId !== 'string' || !threadId) {
      selected = {
        threadId: null, parentThreadId: null, isChild: false, readOnly: false, classificationPending: false,
      };
      return { ...selected };
    }
    const explicitParent = typeof metadata?.parentThreadId === 'string' && metadata.parentThreadId
      ? metadata.parentThreadId : parents.get(threadId);
    const isChild = Boolean(explicitParent && explicitParent !== threadId);
    if (isChild) parents.set(threadId, explicitParent);
    const sourceNeedsParent = hasSubagentSource(metadata) && !explicitParent;
    const rootConfirmed = !sourceNeedsParent && (Boolean(metadata && !isChild) || knownParents.has(threadId));
    const classificationPending = !isChild && (!rootConfirmed || sourceNeedsParent);
    selected = {
      threadId,
      parentThreadId: isChild ? explicitParent : rootConfirmed ? threadId : null,
      isChild,
      readOnly: isChild || classificationPending,
      classificationPending,
    };
    return { ...selected };
  }
  function openChild(parentThreadId, child) {
    if (typeof parentThreadId !== 'string' || !parentThreadId || typeof child?.id !== 'string'
      || !child.id || child.parentThreadId !== parentThreadId || child.id === parentThreadId) return false;
    parents.set(child.id, parentThreadId);
    knownParents.add(parentThreadId);
    selected = {
      threadId: child.id, parentThreadId, isChild: true, readOnly: true, classificationPending: false,
    };
    return true;
  }
  return { select, openChild, current: () => ({ ...selected }) };
}

// Cada vista abre la lista desde sus controles inferiores.
function resolveSubagentPanelPlacement({ isChild = false } = {}) {
  return isChild ? 'child-footer' : 'composer';
}

// Una interacción externa cierra el panel sin interferir con el control pulsado.
function shouldDismissSubagentPanel({ expanded, insidePanel, insideTrigger }) {
  return Boolean(expanded && !insidePanel && !insideTrigger);
}

// Evita que un cierre diferido afecte una interacción o reapertura posterior.
function createDelayedSubagentClose({ close, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null;
  function cancel() { if (timer !== null) clearTimer(timer); timer = null; }
  return {
    cancel,
    schedule() { cancel(); timer = setTimer(() => { timer = null; close(); }, 1500); },
  };
}

// Sitúa agentes junto a Skills; en hijos mantiene acceso fuera del escritor inerte.
function placeSessionControls({ topbar, childFooter, modelStatus, settings, trigger, readOnly = false }) {
  if (settings && settings.parentElement !== topbar) topbar.append(settings);
  if (readOnly) {
    if (trigger.parentElement !== childFooter) childFooter.append(trigger);
    return;
  }
  if (trigger.parentElement !== modelStatus) modelStatus.insertBefore(trigger, modelStatus.querySelector('.skill-picker') || modelStatus.querySelector('.context-indicator'));
}

// Identifica el destino sin sustituir títulos ausentes por datos inventados.
function parentReturnPresentation(name) {
  const title = typeof name === 'string' ? name.trim() : '';
  return title
    ? { text: `‹ ${title}`, label: `Volver a la sesión principal: ${title}` }
    : { text: '‹ Sesión principal', label: 'Volver a la sesión principal' };
}

// Usa las mismas claves thread:* que el composer upstream para texto pendiente.
function saveDraftText(drafts, key, text) {
  if (!(drafts instanceof Map) || typeof key !== 'string' || !key) return false;
  if (typeof text === 'string' && text) drafts.set(key, text);
  else drafts.delete(key);
  return true;
}

// Leer una clave no consume el texto; openThread puede navegar ida y vuelta sin perderlo.
function restoreDraftText(drafts, key) {
  if (!(drafts instanceof Map) || typeof key !== 'string' || !key) return '';
  return typeof drafts.get(key) === 'string' ? drafts.get(key) : '';
}

// Aísla adjuntos por la misma clave de borrador que usa el composer upstream.
function saveDraftAttachments(drafts, key, attachments) {
  if (!(drafts instanceof Map) || typeof key !== 'string' || !key) return false;
  if (Array.isArray(attachments) && attachments.length) drafts.set(key, [...attachments]);
  else drafts.delete(key);
  return true;
}

// Consume la copia al restaurarla para que futuras navegaciones vuelvan a guardarla.
function restoreDraftAttachments(drafts, key) {
  if (!(drafts instanceof Map) || typeof key !== 'string' || !key) return [];
  const attachments = drafts.get(key);
  drafts.delete(key);
  return Array.isArray(attachments) ? [...attachments] : [];
}

// Conserva enlaces antiguos y evita interpretar rutas ajenas como conversaciones.
function initialSessionView({ mobile = false, requestedThreadId = null } = {}) {
  if (typeof requestedThreadId === 'string' && requestedThreadId.trim()) return 'thread';
  return mobile ? 'sessions' : 'new-thread';
}

// Da prioridad a resultados listos y recorre activos sin volver al hilo actual.
function nextAvailableThread(entries, currentId) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const currentIndex = entries.findIndex((entry) => entry?.id === currentId);
  const ordered = currentIndex < 0 ? entries : [...entries.slice(currentIndex + 1), ...entries.slice(0, currentIndex + 1)];
  for (const key of ['ready', 'active']) {
    const target = ordered.find((entry) => entry?.key === key && typeof entry.id === 'string' && entry.id && entry.id !== currentId);
    if (target) return target.id;
  }
  return null;
}

// Un gesto válido sale del borde derecho y avanza horizontalmente hacia el interior.
function isNextSessionSwipe({ width, startX, startY, endX, endY } = {}) {
  if (![width, startX, startY, endX, endY].every(Number.isFinite) || width <= 0) return false;
  const horizontal = startX - endX;
  return startX >= width - 24 && startX <= width && horizontal >= 48 && horizontal >= Math.abs(endY - startY) * 1.5;
}

// Mantiene scroll vertical y solo navega al completar un gesto de borde válido.
function mountNextSessionSwipe({ edge, win, getEnabled, getEntries, getCurrent, onNavigate, onError = () => {} }) {
  let gesture = null;
  let navigating = false;
  edge.addEventListener('pointerdown', (event) => {
    if (!getEnabled() || navigating || event.isPrimary === false || event.pointerType !== 'touch' || event.button !== 0) return;
    gesture = { id: event.pointerId, width: win.innerWidth, startX: event.clientX, startY: event.clientY };
    try { edge.setPointerCapture(event.pointerId); } catch (_) { /* El navegador puede no admitir captura táctil. */ }
  });
  edge.addEventListener('pointermove', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = gesture.startX - event.clientX;
    if (dx > 10 && dx > Math.abs(event.clientY - gesture.startY) * 1.5) event.preventDefault();
  });
  edge.addEventListener('pointercancel', () => { gesture = null; });
  edge.addEventListener('pointerup', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const valid = isNextSessionSwipe({ ...gesture, endX: event.clientX, endY: event.clientY });
    gesture = null;
    if (!valid || !getEnabled() || navigating) return;
    const target = nextAvailableThread(getEntries(), getCurrent());
    if (!target) return;
    navigating = true;
    Promise.resolve().then(() => onNavigate(target)).catch(onError).finally(() => { navigating = false; });
  });
}

function threadIdFromLocation(pathname = '/', search = '') {
  try {
    const match = /^\/thread\/([^/]+)$/.exec(pathname);
    if (match) {
      const id = decodeURIComponent(match[1]);
      return id && id.length <= 256 && id !== '.' && id !== '..' && !id.includes('/') ? id : null;
    }
    if (pathname !== '/') return null;
    const id = new URLSearchParams(search).get('thread')?.trim();
    return id || null;
  } catch { return null; }
}

// La ruta no depende del título, que puede cambiar durante la sesión.
function threadPath(threadId, current = globalThis.location) {
  const path = `/thread/${encodeURIComponent(String(threadId))}`;
  // Mantener la vista de archivo al normalizar la misma sesión, nunca al cambiar de sesión.
  if (current && threadIdFromLocation(current.pathname || '/', current.search || '') === String(threadId)) {
    const params = new URLSearchParams(current.search || '');
    if (params.has('workspace_file')) {
      params.delete('thread');
      const search = params.toString();
      return `${path}${search ? `?${search}` : ''}`;
    }
  }
  return path;
}

const threadNavigationDomain = {
  nextAvailableThread,
  isNextSessionSwipe,
  mountNextSessionSwipe,
  initialSessionView,
  threadIdFromLocation,
  threadPath,
  createSubagentNavigation,
  placeSessionControls,
  resolveSubagentPanelPlacement,
  shouldDismissSubagentPanel,
  createDelayedSubagentClose,
  parentReturnPresentation,
  saveDraftText,
  restoreDraftText,
  saveDraftAttachments,
  restoreDraftAttachments,
};
if (typeof module !== 'undefined') module.exports = threadNavigationDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexThreadNavigation = threadNavigationDomain;

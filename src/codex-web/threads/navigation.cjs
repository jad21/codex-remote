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
function threadPath(threadId) {
  return `/thread/${encodeURIComponent(String(threadId))}`;
}

const threadNavigationDomain = {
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

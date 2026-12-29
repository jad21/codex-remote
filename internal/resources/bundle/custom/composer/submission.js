// Objetivo: cerrar una entrega confirmada sin consumir borradores o adjuntos posteriores.
function clearConfirmedComposerDraft({ drafts, revisions, key, sentText, sentRevision, currentText, currentRevision, accepted } = {}) {
  if (accepted !== true || !(drafts instanceof Map) || !(revisions instanceof Map)
    || typeof key !== 'string' || !key || typeof sentText !== 'string'
    || drafts.get(key) !== sentText
    || revisions.get(key) !== sentRevision || currentRevision !== sentRevision) return false;
  drafts.delete(key);
  revisions.delete(key);
  return true;
}

// Clear the visible composer only when the restored text is exactly the acknowledged snapshot for its unchanged key.
function shouldClearConfirmedComposerText({ accepted, key, currentKey, sentText, currentText, sentRevision, currentRevision } = {}) {
  return accepted === true && typeof key === 'string' && Boolean(key) && key === currentKey
    && typeof sentText === 'string' && sentText === currentText
    && typeof sentRevision === 'number' && sentRevision === currentRevision;
}

// Ante rechazo recupera el mensaje en su clave y lo combina con cualquier borrador escrito después.
function restoreFailedComposerDraft({ drafts, revisions, key, sentText, sentRevision, currentText, currentRevision, isCurrentComposer } = {}) {
  if (!(drafts instanceof Map) || !(revisions instanceof Map) || typeof key !== 'string' || !key
    || typeof sentText !== 'string' || typeof sentRevision !== 'number') return false;
  const currentDraft = drafts.get(key);
  const visibleDraft = isCurrentComposer === true && typeof currentText === 'string' ? currentText : '';
  const recoverableDraft = typeof currentDraft === 'string' && currentDraft ? currentDraft : visibleDraft;
  if (recoverableDraft === sentText || recoverableDraft.startsWith(`${sentText}\n\n`)) return true;
  drafts.set(key, recoverableDraft ? `${sentText}\n\n${recoverableDraft}` : sentText);
  if (!revisions.has(key)) revisions.set(key, sentRevision);
  return true;
}

// El ACK consume los objetos enviados por identidad y conserva cualquier adjunto agregado después.
function settleSubmittedAttachments(current, submitted, accepted) {
  const active = Array.isArray(current) ? current : [];
  if (accepted !== true || !Array.isArray(submitted) || !submitted.length) return [...active];
  const sent = new Set(submitted);
  return active.filter((attachment) => !sent.has(attachment));
}

// Mantiene adjuntos nuevos guardados para una sesión distinta a la entrega confirmada.
function settleStoredSubmittedAttachments(drafts, key, submitted, accepted) {
  if (!(drafts instanceof Map) || typeof key !== 'string' || !key || accepted !== true) return false;
  if (!drafts.has(key)) return true;
  const remaining = settleSubmittedAttachments(drafts.get(key), submitted, true);
  if (remaining.length) drafts.set(key, remaining);
  else drafts.delete(key);
  return true;
}

// En un fallo recupera adjuntos enviados una sola vez y conserva adjuntos nuevos por identidad.
function restoreFailedSubmittedAttachments(current, submitted) {
  const active = Array.isArray(current) ? current : [];
  const sent = Array.isArray(submitted) ? submitted : [];
  return [...sent.filter((attachment) => !active.includes(attachment)), ...active];
}

// IME usa Enter para confirmar texto antes de que el navegador despache su input definitivo.
function shouldSubmitPromptKeydown(event = {}, composing = false) {
  return event.key === 'Enter' && !event.shiftKey && event.isComposing !== true
    && event.keyCode !== 229 && composing !== true;
}

const composerSubmissionDomain = {
  clearConfirmedComposerDraft, shouldClearConfirmedComposerText, restoreFailedComposerDraft, settleSubmittedAttachments,
  settleStoredSubmittedAttachments, restoreFailedSubmittedAttachments, shouldSubmitPromptKeydown,
};
if (typeof module !== 'undefined') module.exports = composerSubmissionDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexComposerSubmission = composerSubmissionDomain;

// Objetivo: validar contratos de cola y evitar presentar aceptación como ejecución.
'use strict';

// Objetivo: aislar los nombres internos porque los scripts clásicos comparten el ámbito léxico de la página.
(() => {

function createQueueSubmission({ threadId, input, clientUserMessageId } = {}) {
  if (typeof threadId !== 'string' || !threadId.trim()
    || !Array.isArray(input) || input.length === 0
    || typeof clientUserMessageId !== 'string' || !clientUserMessageId.trim()) {
    throw new TypeError('Invalid queue submission');
  }
  return { threadId, input, clientUserMessageId };
}

function normalizeQueuePage(page) {
  if (!page || !Array.isArray(page.data)
    || (page.nextCursor != null && typeof page.nextCursor !== 'string')) {
    throw new TypeError('Invalid queue page');
  }
  return { items: page.data, nextCursor: page.nextCursor ?? null };
}

// Objetivo: ligar las acciones de edición, inicio y cancelación a contratos v2 con id estable.
function normalizeQueuedSubmission(item) {
  if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()
    || !Array.isArray(item.input) || item.input.length === 0
    || typeof item.clientUserMessageId !== 'string' || !item.clientUserMessageId.trim()
    || (item.responsesapiClientMetadata != null
      && (typeof item.responsesapiClientMetadata !== 'object' || Array.isArray(item.responsesapiClientMetadata)))) {
    throw new TypeError('Invalid queued submission');
  }
  return item;
}

const ATTACHED_FILES_HEADING = 'Attached files are available locally at these paths:';

function textPartOf(item) {
  return item?.input?.find((part) => part?.type === 'text') || null;
}

function splitQueuedFileReferences(text) {
  const markerIndex = text.lastIndexOf(ATTACHED_FILES_HEADING);
  if (markerIndex < 0) return null;
  const markerEnd = markerIndex + ATTACHED_FILES_HEADING.length;
  if (text[markerEnd] !== '\n') throw new TypeError('Referencias de adjuntos no válidas en el mensaje en cola');
  const prefix = text.slice(0, markerIndex);
  if (prefix && !prefix.endsWith('\n\n')) {
    throw new TypeError('Referencias de adjuntos no válidas en el mensaje en cola');
  }
  const lines = text.slice(markerEnd + 1).split(/\r?\n/);
  if (!lines.length || lines.some((line) => !line || !/^- (.*): (\/[^\r\n]+)$/.test(line))) {
    throw new TypeError('Referencias de adjuntos no válidas en el mensaje en cola');
  }
  let editableText = prefix ? prefix.slice(0, -2) : '';
  const syntheticPrompt = `Please inspect the attached file${lines.length === 1 ? '' : 's'}.`;
  const isSyntheticPrompt = editableText === syntheticPrompt;
  if (isSyntheticPrompt) editableText = '';
  return {
    editableText,
    referenceBlock: text.slice(markerIndex),
    separator: prefix ? '\n\n' : '',
    syntheticPrompt: isSyntheticPrompt ? syntheticPrompt : `Please inspect the attached file${lines.length === 1 ? '' : 's'}.`,
    count: lines.length,
  };
}

function editableQueueText(item) {
  const part = textPartOf(item);
  const text = typeof part?.text === 'string' ? part.text : '';
  try { return splitQueuedFileReferences(text)?.editableText ?? text; }
  catch { return text; }
}

function queueAttachmentReferenceCount(item) {
  const part = textPartOf(item);
  const text = typeof part?.text === 'string' ? part.text : '';
  try { return splitQueuedFileReferences(text)?.count || 0; }
  catch { return 0; }
}

function validatedTextElements(part, text) {
  const hasSnakeCase = Object.hasOwn(part, 'text_elements');
  const hasCamelCase = Object.hasOwn(part, 'textElements');
  if (hasSnakeCase && hasCamelCase) throw new TypeError('Rangos byte de texto ambiguos');
  if (!hasSnakeCase && !hasCamelCase) return { field: null, elements: [] };
  const field = hasSnakeCase ? 'text_elements' : 'textElements';
  const elements = part[field];
  if (!Array.isArray(elements)) throw new TypeError('Rangos byte de texto no válidos');
  const byteLength = new TextEncoder().encode(text).length;
  for (const element of elements) {
    const range = element?.byte_range || element?.byteRange;
    if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end)
      || range.start < 0 || range.end < range.start || range.end > byteLength) {
      throw new TypeError('Rango byte de texto no válido');
    }
  }
  return { field, elements };
}

function createQueueEdit({ threadId, item, text } = {}) {
  try { normalizeQueuedSubmission(item); }
  catch { throw new TypeError('Invalid queue edit'); }
  if (typeof threadId !== 'string' || !threadId.trim() || typeof text !== 'string') {
    throw new TypeError('Invalid queue edit');
  }
  let replaced = false;
  const input = item.input.map((part) => {
    if (!replaced && part?.type === 'text') {
      replaced = true;
      if (typeof part.text !== 'string') throw new TypeError('Invalid queue edit text');
      const elements = validatedTextElements(part, part.text);
      const references = splitQueuedFileReferences(part.text);
      if (references && text.includes(ATTACHED_FILES_HEADING)) {
        throw new TypeError('Edit text must not duplicate attached-file references');
      }
      const referenceSeparator = references ? (references.separator || '\n\n') : '';
      const editedText = references
        ? `${text.trim() || references.syntheticPrompt}${referenceSeparator}${references.referenceBlock}`
        : text;
      if (elements.elements.length && editedText !== part.text) {
        throw new TypeError('No se puede editar texto con rangos byte activos de forma segura');
      }
      return { ...part, text: editedText };
    }
    return part;
  });
  if (!replaced && text.trim()) input.unshift({ type: 'text', text });
  if (input.length === 0) throw new TypeError('Invalid queue edit');
  const request = { threadId, queuedSubmissionId: item.id, input };
  if (item.responsesapiClientMetadata && Object.keys(item.responsesapiClientMetadata).length) {
    request.responsesapiClientMetadata = item.responsesapiClientMetadata;
  }
  return request;
}

function createQueueStart({ threadId, queuedSubmissionId } = {}) {
  if (typeof threadId !== 'string' || !threadId.trim()
    || typeof queuedSubmissionId !== 'string' || !queuedSubmissionId.trim()) {
    throw new TypeError('Invalid queue start');
  }
  return { threadId, queuedSubmissionId };
}

function createQueueDelete({ threadId, queuedSubmissionId } = {}) {
  if (typeof threadId !== 'string' || !threadId.trim()
    || typeof queuedSubmissionId !== 'string' || !queuedSubmissionId.trim()) {
    throw new TypeError('Invalid queue delete');
  }
  return { threadId, queuedSubmissionId };
}

function queueDeleteConfirmed(response) {
  return response?.deleted === true;
}

function queuePresentation({ loading, error, items = [] } = {}) {
  if (loading) return { kind: 'loading', label: 'Cargando cola…' };
  if (error) return { kind: 'error', label: 'No se pudo consultar la cola.', detail: String(error) };
  if (items.length === 0) return { kind: 'empty', label: 'No hay mensajes en cola.' };
  return { kind: 'items', label: 'Mensajes en cola', count: items.length };
}

const queueDomain = {
  createQueueSubmission,
  normalizeQueuePage,
  normalizeQueuedSubmission,
  createQueueEdit,
  editableQueueText,
  queueAttachmentReferenceCount,
  createQueueStart,
  createQueueDelete,
  queueDeleteConfirmed,
  queuePresentation,
};
if (typeof module !== 'undefined') module.exports = queueDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexQueue = queueDomain;
})();

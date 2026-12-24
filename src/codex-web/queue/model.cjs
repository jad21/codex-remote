// Objetivo: validar contratos de cola y evitar presentar aceptación como ejecución.
'use strict';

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

function queuePresentation({ loading, error, items = [] } = {}) {
  if (loading) return { kind: 'loading', label: 'Cargando cola…' };
  if (error) return { kind: 'error', label: 'No se pudo consultar la cola.', detail: String(error) };
  if (items.length === 0) return { kind: 'empty', label: 'No hay mensajes en cola.' };
  return { kind: 'items', label: 'Mensajes en cola', count: items.length };
}

const queueDomain = { createQueueSubmission, normalizeQueuePage, queuePresentation };
if (typeof module !== 'undefined') module.exports = queueDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexQueue = queueDomain;

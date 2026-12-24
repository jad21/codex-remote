// Objetivo: elegir envío inmediato o cola y mostrar solo el estado real devuelto por el daemon.
(() => {
  const domain = globalThis.CodexQueue;
  if (!domain) return;

  globalThis.createQueueWidget = ({ rpc, getThreadId, isReadOnly, isReady, getDraft, clearDraft, getAttachments,
    clearAttachments, showNotice, getInput, onPending }) => {
    const mode = document.getElementById('submission-mode');
    const composer = document.getElementById('composer');
    const region = document.getElementById('message-queue');
    const list = document.getElementById('message-queue-list');
    let selectedThreadId = null;
    let revision = 0;
    let loading = false;
    let error = '';
    let items = [];
    let submitting = false;

    function render() {
      if (!region || !list) return;
      const view = domain.queuePresentation({ loading, error, items });
      region.hidden = !selectedThreadId || isReadOnly();
      list.replaceChildren();
      if (view.kind !== 'items') {
        const status = document.createElement('p');
        status.className = `message-queue-status queue-${view.kind}`;
        status.textContent = view.kind === 'error' ? `${view.label} ${view.detail}` : view.label;
        list.append(status);
        return;
      }
      const heading = document.createElement('p');
      heading.className = 'message-queue-heading';
      heading.textContent = `${view.label} · ${view.count}`;
      list.append(heading);
      for (const [index, item] of items.entries()) {
        const row = document.createElement('li');
        row.className = 'message-queue-item';
        const state = document.createElement('span');
        state.className = 'message-queue-item-state';
        state.textContent = 'En cola';
        const text = document.createElement('span');
        const firstText = (item.input || []).find((part) => part.type === 'text')?.text;
        text.textContent = typeof firstText === 'string' && firstText.trim()
          ? firstText.trim() : 'Mensaje con adjunto';
        text.className = 'message-queue-item-text';
        const ordinal = document.createElement('span');
        ordinal.className = 'message-queue-item-number';
        ordinal.textContent = String(index + 1);
        row.append(ordinal, state, text);
        list.append(row);
      }
    }

    async function refresh() {
      const threadId = selectedThreadId;
      if (!threadId || !rpc || isReadOnly()) { items = []; loading = false; error = ''; render(); return; }
      if (isReady && !isReady()) { items = []; loading = false; error = 'conexión desconectada'; render(); return; }
      const currentRevision = ++revision;
      loading = true; error = ''; render();
      try {
        const all = [];
        let cursor = null;
        for (let pageNumber = 0; pageNumber < 50; pageNumber += 1) {
          const response = await rpc('thread/queue/list', { threadId, ...(cursor ? { cursor } : {}) });
          const page = domain.normalizeQueuePage(response);
          all.push(...page.items);
          cursor = page.nextCursor;
          if (!cursor) break;
          if (pageNumber === 49) throw new Error('La cola tiene más páginas de las que se pueden mostrar ahora.');
        }
        if (currentRevision !== revision || threadId !== selectedThreadId) return;
        items = all; error = '';
      } catch (cause) {
        if (currentRevision !== revision || threadId !== selectedThreadId) return;
        error = cause?.message || 'Error desconocido';
      } finally {
        if (currentRevision === revision) { loading = false; render(); }
      }
    }

    async function enqueue({ threadId, input, draftText, composerKey, attachments }) {
      if (!threadId || isReadOnly() || submitting) return false;
      let clientUserMessageId;
      try { clientUserMessageId = globalThis.crypto.randomUUID(); }
      catch { clientUserMessageId = `queue-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
      let params;
      try { params = domain.createQueueSubmission({ threadId, input, clientUserMessageId }); }
      catch (cause) { showNotice(cause.message); return false; }
      submitting = true;
      if (mode) mode.disabled = true;
      try {
        await rpc('thread/queue/add', params);
        // Solo limpiar la versión que se confirmó; una edición posterior permanece intacta.
        if (getThreadId() === threadId && getDraft() === draftText) {
          clearDraft(composerKey);
          if (getAttachments().length === attachments.length
            && getAttachments().every((attachment, index) => attachment === attachments[index])) clearAttachments();
        }
        // La lista de cola confirma el estado sin mostrar un aviso redundante.
        void refresh();
        return true;
      } catch (cause) {
        // Un timeout puede ocultar la aceptación; conservar borrador y nunca reenviar automáticamente.
        showNotice(`No se confirmó la cola; el borrador se conservó y no se reenvió. ${cause?.message || ''}`.trim());
        void refresh();
        return false;
      } finally {
        submitting = false;
        if (mode) mode.disabled = false;
      }
    }

    if (mode) mode.addEventListener('change', () => {
      if (mode.value !== 'queue') return;
      try {
        if (!selectedThreadId || selectedThreadId !== getThreadId() || isReadOnly()) {
          showNotice('La cola requiere una conversación principal cargada.');
          return;
        }
        if (submitting || (isReady && !isReady())) {
          showNotice('La cola no está disponible mientras se procesa una operación o falta conexión.');
          return;
        }
        if (!getDraft().trim() && !getAttachments().length) {
          showNotice('Escribe un mensaje o agrega un adjunto para encolar.');
          return;
        }
        if (!composer?.requestSubmit) {
          showNotice('No se pudo iniciar la acción de encolar.');
          return;
        }
        // El submit consume el modo de cola sin esperar otra pulsación de Enviar.
        composer.requestSubmit();
      } catch (_) {
        showNotice('No se pudo iniciar la acción de encolar.');
      } finally {
        mode.value = 'now';
      }
    });
    if (onPending) onPending(() => refresh());
    return {
      mode: () => mode?.value || 'now',
      select(threadId) {
        if (threadId !== selectedThreadId) { selectedThreadId = threadId; items = []; error = ''; }
        if (!threadId && mode) mode.value = 'now';
        void refresh();
      },
      connectionChanged(ready) { if (ready) void refresh(); else { revision += 1; loading = false; error = 'conexión desconectada'; render(); } },
      handleNotification(method, params) {
        if (method === 'thread/queue/changed' && params?.threadId === selectedThreadId) void refresh();
      },
      enqueue,
      refresh,
    };
  };
})();

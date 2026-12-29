// Objetivo: controlar cada mensaje de cola por su identidad y reflejar únicamente respuestas reales del daemon.
(() => {
  const domain = globalThis.CodexQueue;
  if (!domain) return;

  globalThis.createQueueWidget = ({ rpc, getThreadId, getComposerKey, getDraftRevision, isReadOnly, isReady,
    getDraft, clearDraft, getAttachments, clearAttachments, showNotice, onPending }) => {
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
    const pending = new Map();
    const edits = new Map();

    const actionKey = (threadId, id) => JSON.stringify([threadId, id]);
    const canAct = (threadId) => Boolean(threadId && threadId === selectedThreadId
      && threadId === getThreadId() && rpc && !isReadOnly() && (!isReady || isReady()));
    const stableValue = (value) => {
      if (Array.isArray(value)) return value.map(stableValue);
      if (value && typeof value === 'object') {
        return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
      }
      return value;
    };
    const signature = (item) => JSON.stringify(stableValue(item));
    const textOf = (item) => domain.editableQueueText(item);

    function actionButton(label, action, id, disabled = false) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `message-queue-action queue-${action}`;
      button.title = `${label} mensaje en cola ${id}`;
      button.setAttribute('aria-label', `${label} mensaje en cola ${id}`);
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      icon.setAttribute('focusable', 'false');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const glyphs = {
        edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z',
        start: 'M6 4v16l13-8Z',
        delete: 'M5 5l14 14M19 5 5 19',
        save: 'm5 12 5 5L20 7',
        discard: 'M5 5l14 14M19 5 5 19',
        rebase: 'M20 7v5h-5M4 17v-5h5M5.6 9a7 7 0 0 1 11.7-2L20 12M4 12l2.7 5a7 7 0 0 0 11.7-2',
      };
      path.setAttribute('d', glyphs[action] || glyphs.edit);
      icon.append(path);
      button.append(icon);
      button.disabled = disabled;
      button.addEventListener('click', () => { void actionFor(id, action); });
      return button;
    }

    function renderEdit(row, item, edit) {
      const editor = document.createElement('div');
      editor.className = 'message-queue-editor';
      const input = document.createElement('textarea');
      input.rows = 3;
      input.value = edit.text;
      input.setAttribute('aria-label', 'Editar mensaje en cola');
      input.addEventListener('input', () => { edit.text = input.value; });
      editor.append(input);
      const attachedReferenceCount = domain.queueAttachmentReferenceCount(item);
      if (attachedReferenceCount) {
        const attachments = document.createElement('p');
        attachments.className = 'message-queue-attachments-note';
        attachments.textContent = attachedReferenceCount === 1
          ? 'Se conservará 1 referencia a archivo adjunto.'
          : `Se conservarán ${attachedReferenceCount} referencias a archivos adjuntos.`;
        editor.append(attachments);
      }
      if (edit.error) {
        const conflict = document.createElement('p');
        conflict.className = 'message-queue-conflict';
        conflict.setAttribute('role', 'status');
        conflict.textContent = edit.error;
        editor.append(conflict);
        editor.append(actionButton('Descartar edición', 'discard', item.id));
        const current = items.find((candidate) => candidate.id === item.id);
        if (current) editor.append(actionButton('Conservar cambios sobre versión actual', 'rebase', item.id));
      } else {
        const busy = pending.has(actionKey(selectedThreadId, item.id));
        editor.append(actionButton('Guardar', 'save', item.id, busy));
        editor.append(actionButton('Cancelar', 'discard', item.id, busy));
      }
      row.append(editor);
    }

    function render() {
      if (!region || !list) return;
      region.hidden = !selectedThreadId || isReadOnly() || (!loading && !error && items.length === 0);
      list.replaceChildren();
      if (loading || error) {
        const status = document.createElement('p');
        status.className = `message-queue-status queue-${loading ? 'loading' : 'error'}`;
        status.textContent = loading ? 'Cargando cola…' : `No se pudo consultar la cola. ${error}`;
        list.append(status);
        return;
      }
      if (!items.length) return;
      const heading = document.createElement('p');
      heading.className = 'message-queue-heading';
      heading.textContent = `Mensajes en cola · ${items.length}`;
      list.append(heading);
      for (const [index, item] of items.entries()) {
        const row = document.createElement('li');
        row.className = 'message-queue-item';
        row.dataset.queueId = item.id;
        const ordinal = document.createElement('span');
        ordinal.className = 'message-queue-item-number';
        ordinal.textContent = String(index + 1);
        const state = document.createElement('span');
        state.className = 'message-queue-item-state';
        const activity = pending.get(actionKey(selectedThreadId, item.id));
        state.textContent = activity === 'start' ? 'Iniciando solicitud…'
          : activity === 'delete' ? 'Cancelando…'
            : activity === 'save' || activity === 'validate' ? 'Guardando…' : 'En cola';
        const content = document.createElement('span');
        content.className = 'message-queue-item-text';
        const messageText = textOf(item).trim();
        const hasAttachment = item.input.some((part) => part?.type !== 'text') || domain.queueAttachmentReferenceCount(item) > 0;
        const fullContent = `${messageText || 'Mensaje con adjunto'}${hasAttachment && messageText ? ' · adjunto incluido' : ''}`;
        content.textContent = fullContent;
        content.title = fullContent;
        content.setAttribute('aria-label', fullContent);
        row.append(ordinal, state, content);
        const unavailable = !item.id || !canAct(selectedThreadId);
        if (edits.has(item.id)) {
          renderEdit(row, item, edits.get(item.id));
        } else {
          const controls = document.createElement('div');
          controls.className = 'message-queue-controls';
          controls.setAttribute('role', 'group');
          controls.setAttribute('aria-label', `Acciones del mensaje en cola ${item.id}`);
          const busy = pending.has(actionKey(selectedThreadId, item.id));
          controls.append(
            actionButton('Editar', 'edit', item.id, unavailable || busy),
            actionButton('Enviar ahora', 'start', item.id, unavailable || busy),
            actionButton('Cancelar', 'delete', item.id, unavailable || busy),
          );
          row.append(controls);
        }
        list.append(row);
      }
    }

    async function refresh() {
      const threadId = selectedThreadId;
      if (!threadId || !rpc || isReadOnly()) {
        items = []; loading = false; error = ''; render(); return false;
      }
      if (isReady && !isReady()) {
        items = []; loading = false; error = 'conexión desconectada'; render(); return false;
      }
      const currentRevision = ++revision;
      let refreshed = false;
      loading = true; error = ''; render();
      try {
        const all = [];
        let cursor = null;
        for (let pageNumber = 0; pageNumber < 50; pageNumber += 1) {
          const response = await rpc('thread/queue/list', { threadId, ...(cursor ? { cursor } : {}) });
          const page = domain.normalizeQueuePage(response);
          all.push(...page.items.map((item) => domain.normalizeQueuedSubmission(item)));
          cursor = page.nextCursor;
          if (!cursor) break;
          if (pageNumber === 49) throw new Error('La cola tiene más páginas de las que se pueden mostrar ahora.');
        }
        if (currentRevision !== revision || threadId !== selectedThreadId) return false;
        items = all; error = '';
        refreshed = true;
        for (const [id, edit] of edits) {
          const latest = items.find((item) => item.id === id);
          if (!latest) edit.error = 'Este mensaje ya no aparece en la cola. Cancela la edición; no se guardó ningún cambio.';
          else if (signature(latest) !== signature(edit.baseline)) {
            edit.error = 'El mensaje cambió en el servidor. Tus cambios siguen aquí; revisa la versión actual antes de guardar.';
          }
        }
      } catch (cause) {
        if (currentRevision !== revision || threadId !== selectedThreadId) return false;
        error = cause?.message || 'Error desconocido';
      } finally {
        if (currentRevision === revision) { loading = false; render(); }
      }
      return refreshed;
    }

    function enterEdit(id) {
      const item = items.find((candidate) => candidate.id === id);
      if (!item || !canAct(selectedThreadId)) return;
      edits.set(id, { baseline: item, text: textOf(item), error: '' });
      render();
      list.querySelector(`[data-queue-id="${CSS.escape(id)}"] textarea`)?.focus();
    }

    function focusRowAction(id, action) {
      const row = [...(list?.children || [])].find((candidate) => candidate.dataset?.queueId === id);
      row?.querySelector?.(`.queue-${action}`)?.focus?.();
    }

    function discardEdit(id) { edits.delete(id); render(); focusRowAction(id, 'edit'); }

    function rebaseEdit(id) {
      const latest = items.find((candidate) => candidate.id === id);
      if (!latest) return;
      const edit = edits.get(id);
      edits.set(id, { baseline: latest, text: edit?.text ?? textOf(latest), error: '' });
      render();
      list.querySelector(`[data-queue-id="${CSS.escape(id)}"] textarea`)?.focus();
    }

    async function saveEdit(id) {
      const edit = edits.get(id);
      const requestKey = actionKey(selectedThreadId, id);
      if (!edit || pending.has(requestKey) || !canAct(selectedThreadId)) return false;
      const threadId = selectedThreadId;
      pending.set(requestKey, 'validate');
      render();
      try {
        const verified = await refresh();
        if (threadId !== selectedThreadId || !canAct(threadId)) return false;
        if (!verified || error) {
          edit.error = `No se pudo verificar la versión actual. La edición sigue aquí, sin guardar. ${error}`;
          showNotice(edit.error);
          render();
          return false;
        }
        const latest = items.find((candidate) => candidate.id === id);
        if (!latest || signature(latest) !== signature(edit.baseline)) {
          edit.error = latest
            ? 'El mensaje cambió en el servidor. Revisa la versión actual antes de guardar.'
            : 'Este mensaje ya no aparece en la cola. No se guardó ningún cambio.';
          showNotice(edit.error);
          render();
          return false;
        }
        const params = domain.createQueueEdit({ threadId, item: latest, text: edit.text });
        pending.set(requestKey, 'save'); render();
        const response = await rpc('thread/queue/update', params);
        const updated = domain.normalizeQueuedSubmission(response?.queuedSubmission);
        if (updated.id !== id) throw new Error('El daemon devolvió otro mensaje; se conservó la edición local.');
        if (selectedThreadId !== threadId) return false;
        edits.delete(id);
        await refresh();
        return true;
      } catch (cause) {
        if (selectedThreadId === threadId) {
          const currentEdit = edits.get(id);
          if (currentEdit) currentEdit.error = `No se confirmó la edición; se conserva el texto. ${cause?.message || ''}`.trim();
          showNotice(`No se confirmó la edición; se conserva el texto. ${cause?.message || ''}`.trim());
          await refresh();
        }
        return false;
      } finally { pending.delete(requestKey); render(); }
    }

    async function sendNow(id) {
      const requestKey = actionKey(selectedThreadId, id);
      if (!canAct(selectedThreadId) || pending.has(requestKey)) return false;
      const threadId = selectedThreadId;
      if (!items.some((item) => item.id === id)) return false;
      pending.set(requestKey, 'start'); render();
      try {
        const response = await rpc('thread/queue/start', domain.createQueueStart({ threadId, queuedSubmissionId: id }));
        if (!response?.turn || typeof response.turn.id !== 'string' || !response.turn.id) {
          throw new Error('La respuesta no confirmó un turno válido. No se reintentó.');
        }
        if (selectedThreadId === threadId) {
          showNotice(`El daemon inició el turno ${response.turn.id}.`);
          await refresh();
        }
        return true;
      } catch (cause) {
        if (selectedThreadId === threadId) {
          showNotice(`No se confirmó «Enviar ahora». El mensaje se conserva; no se reintentó. ${cause?.message || ''}`.trim());
          await refresh();
        }
        return false;
      } finally { pending.delete(requestKey); render(); }
    }

    async function deleteItem(id) {
      const requestKey = actionKey(selectedThreadId, id);
      if (!canAct(selectedThreadId) || pending.has(requestKey) || !items.some((item) => item.id === id)) return false;
      const threadId = selectedThreadId;
      pending.set(requestKey, 'delete'); render();
      try {
        const response = await rpc('thread/queue/delete', domain.createQueueDelete({ threadId, queuedSubmissionId: id }));
        if (!domain.queueDeleteConfirmed(response)) {
          if (selectedThreadId === threadId) {
            showNotice('El daemon no confirmó la cancelación. El estado del mensaje se conserva.');
            await refresh();
          }
          return false;
        }
        if (selectedThreadId === threadId) await refresh();
        return true;
      } catch (cause) {
        if (selectedThreadId === threadId) {
          showNotice(`No se confirmó la cancelación; el estado se conserva. ${cause?.message || ''}`.trim());
          await refresh();
        }
        return false;
      } finally { pending.delete(requestKey); render(); }
    }

    async function actionFor(id, action) {
      if (action === 'edit') return enterEdit(id);
      if (action === 'discard') return discardEdit(id);
      if (action === 'rebase') return rebaseEdit(id);
      if (action === 'save') return saveEdit(id);
      if (action === 'start') return sendNow(id);
      if (action === 'delete') return deleteItem(id);
      return false;
    }

    async function enqueue({ threadId, input, draftText, draftRevision, composerKey, attachments }) {
      if (submitting) return false;
      if (!canAct(threadId)) {
        showNotice('Encolar requiere una conversación principal identificada y conexión activa.');
        return false;
      }
      let clientUserMessageId;
      try { clientUserMessageId = globalThis.crypto.randomUUID(); }
      catch { clientUserMessageId = `queue-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
      let params;
      try { params = domain.createQueueSubmission({ threadId, input, clientUserMessageId }); }
      catch (cause) { showNotice(cause.message); return false; }
      const sentDraftRevision = typeof draftRevision === 'number' ? draftRevision
        : typeof getDraftRevision === 'function' ? getDraftRevision(composerKey) : null;
      submitting = true;
      if (mode) mode.disabled = true;
      render();
      try {
        await rpc('thread/queue/add', params);
        const sameComposer = typeof getComposerKey !== 'function' || getComposerKey() === composerKey;
        const sameRevision = sentDraftRevision === null || typeof getDraftRevision !== 'function'
          || getDraftRevision(composerKey) === sentDraftRevision;
        if (getThreadId() === threadId && sameComposer && sameRevision && getDraft() === draftText) {
          clearDraft(composerKey);
          const current = getAttachments();
          if (current.length === attachments.length && current.every((attachment, index) => attachment === attachments[index])) clearAttachments();
        }
        void refresh();
        return true;
      } catch (cause) {
        showNotice(`No se confirmó la cola; el borrador se conservó y no se reenvió. ${cause?.message || ''}`.trim());
        void refresh();
        return false;
      } finally { submitting = false; if (mode) mode.disabled = false; render(); }
    }

    // Compatibilidad con fixtures/hosts anteriores; la interfaz actual no expone este selector.
    if (mode) mode.addEventListener('change', () => {
      if (mode.value !== 'queue') return;
      if (!canAct(selectedThreadId)) showNotice('La cola requiere una conversación principal cargada y conexión activa.');
      else if (!getDraft().trim() && !getAttachments().length) showNotice('Escribe un mensaje o agrega un adjunto para encolar.');
      else composer?.requestSubmit?.();
      mode.value = 'now';
    });



    if (onPending) onPending(() => refresh());
    return {
      enqueue,
      sendNow,
      deleteItem,
      edit: enterEdit,
      saveEdit,
      discardEdit,
      rebaseEdit,
      refresh,
      busy: () => submitting || pending.size > 0,
      mode: () => mode?.value || 'now',
      canEnqueue: () => canAct(selectedThreadId) && !submitting
        && Boolean(getDraft().trim() || getAttachments().length),
      select(threadId) {
        if (threadId !== selectedThreadId) { selectedThreadId = threadId; items = []; error = ''; edits.clear(); }
        void refresh();
      },
      connectionChanged(ready) {
        if (ready) void refresh();
        else { revision += 1; loading = false; error = 'conexión desconectada'; render(); }
      },
      handleNotification(method, params) {
        if (method === 'thread/queue/changed' && params?.threadId === selectedThreadId) void refresh();
      },
    };
  };
})();

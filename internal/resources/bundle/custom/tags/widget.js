// Objetivo: editar tags compartidos, filtrar conversaciones y conservar las preferencias locales.
const tagsWidget = (() => {
  const model = tagsModel;
  const storage = (() => { try { return window.localStorage; } catch { return null; } })();
  const preferences = model.createTagPreferences(storage);
  const sidebar = document.getElementById('sidebar-content');
  const state = { snapshot: { storeId: '', revision: 0, tags: [], assignments: {} }, threadId: null, editorDraft: null, error: '', busy: false, conversationActions: null };
  let assignmentQueue = Promise.resolve();

  const toolbar = document.createElement('details');
  toolbar.className = 'tag-filter';
  toolbar.innerHTML = '<summary>Tags <span class="tag-filter-count" hidden></span></summary>';
  const filterPanel = document.createElement('div');
  filterPanel.className = 'tag-filter-panel';
  toolbar.append(filterPanel);
  // El filtro se configura dentro de buscar, sin duplicar controles en el menú.
  document.getElementById('search-form')?.append(toolbar);
  const searchResults = document.getElementById('search-results');

  const dialog = document.createElement('dialog');
  dialog.className = 'tag-editor-dialog';
  dialog.setAttribute('aria-labelledby', 'tag-editor-title');
  document.body.append(dialog);
  const copyStatus = document.createElement('span');
  copyStatus.className = 'thread-copy-status';
  copyStatus.setAttribute('role', 'status');
  copyStatus.setAttribute('aria-live', 'polite');
  document.body.append(copyStatus);

  function syncSnapshot(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.tags) || !snapshot.assignments) return;
    const current = state.snapshot;
    if (current.storeId && snapshot.storeId === current.storeId && Number(snapshot.revision) < Number(current.revision)) return;
    state.snapshot = snapshot;
    preferences.clearMissing(new Set(snapshot.tags.map((tag) => tag.id)));
    if (dialog.open && state.editorDraft) {
      if (!state.editorDraft.selectionTouched) state.editorDraft.selectedIds = [...assignment(state.editorDraft.threadId)];
      const focus = dialog.contains(document.activeElement) ? document.activeElement.dataset.editorFocus : '';
      renderEditor();
      if (focus) dialog.querySelector(`[data-editor-focus="${focus}"]`)?.focus();
    }
    renderFilter();
    renderRows();
  }

  async function refresh() {
    try {
      const response = await fetch('/api/tags', { cache: 'no-store' });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error || 'No se pudieron cargar los tags');
      state.error = '';
      syncSnapshot(value);
    } catch (error) {
      state.error = error.message || 'No se pudieron cargar los tags';
      renderFilter();
    }
  }

  function assignment(threadId) { return state.snapshot.assignments[threadId] || []; }

  // Copiar no navega ni marca como leído; el enlace nunca incluye fragmentos de acceso.
  async function copyThreadLink(threadId) {
    const url = new URL(threadNavigationDomain.threadPath(threadId), window.location.href).href;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); return true; }
    } catch (_) { /* HTTP o permisos pueden impedir Clipboard API; probar alternativa local. */ }
    const input = document.createElement('textarea');
    input.value = url;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.append(input);
    input.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch (_) { /* El navegador no permite copiar automáticamente. */ }
    input.remove();
    if (!copied) window.prompt('Copia el enlace de la conversación:', url);
    return copied;
  }
  function isFiltered(threadId, selectedThreadId = null) {
    return threadId !== selectedThreadId && !model.matchesTagFilter(threadId, state.snapshot, preferences.filter());
  }

  function renderFilter() {
    const filter = preferences.filter();
    const chosen = filter.tagIds.length + Number(filter.untagged);
    toolbar.querySelector('.tag-filter-count').hidden = chosen === 0;
    toolbar.querySelector('.tag-filter-count').textContent = String(chosen);
    const search = document.createElement('input');
    search.type = 'search'; search.placeholder = 'Buscar tags'; search.setAttribute('aria-label', 'Buscar tags');
    const list = document.createElement('div'); list.className = 'tag-filter-options';
    const clear = document.createElement('button'); clear.type = 'button'; clear.textContent = 'Limpiar filtro'; clear.disabled = chosen === 0;
    clear.addEventListener('click', () => { preferences.setFilter({ tagIds: [], untagged: false }); renderFilter(); renderRows(); });
    const status = document.createElement('p'); status.className = 'tag-status'; status.setAttribute('role', 'status'); status.textContent = state.error;
    function fill(query = '') {
      list.replaceChildren();
      const untagged = document.createElement('label');
      const empty = document.createElement('input'); empty.type = 'checkbox'; empty.checked = preferences.filter().untagged;
      empty.addEventListener('change', () => { const next = preferences.filter(); next.untagged = empty.checked; preferences.setFilter(next); renderFilter(); renderRows(); });
      untagged.append(empty, document.createTextNode(' Sin tags')); list.append(untagged);
      const ordered = model.orderTags(model.searchTags(state.snapshot.tags, query), preferences.recent());
      for (const tag of ordered) {
        const label = document.createElement('label');
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = preferences.filter().tagIds.includes(tag.id);
        checkbox.addEventListener('change', () => {
          const next = preferences.filter();
          next.tagIds = checkbox.checked ? [...next.tagIds, tag.id] : next.tagIds.filter((id) => id !== tag.id);
          preferences.setFilter(next); renderFilter(); renderRows();
        });
        const chip = document.createElement('span'); chip.className = 'conversation-tag'; chip.textContent = tag.name; chip.style.setProperty('--tag-color', tag.color); chip.style.setProperty('--tag-text-color', model.colorContrast(tag.color).text);
        label.append(checkbox, chip); list.append(label);
      }
      if (!ordered.length) { const empty = document.createElement('p'); empty.textContent = 'No hay tags que coincidan.'; list.append(empty); }
    }
    search.addEventListener('input', () => fill(search.value));
    fill();
    filterPanel.replaceChildren(search, list, clear, status);
  }

  function renderRows() {
    document.querySelectorAll('.thread-row[data-thread-id]').forEach((row) => decorateRow(
      row, row.dataset.threadId, row.dataset.selected === 'true' ? row.dataset.threadId : null, row.dataset.tagsBaseHidden === 'true',
    ));
    renderSearchResults();
  }

  // Los resultados del buscador también respetan la selección persistida de tags.
  function renderSearchResults() {
    if (!searchResults) return;
    const filter = preferences.filter();
    for (const row of searchResults.children) {
      const href = row.querySelector('a[href]')?.getAttribute('href');
      let threadId = null;
      try { const url = new URL(href, window.location.href); threadId = threadNavigationDomain.threadIdFromLocation(url.pathname, url.search); } catch (_) { /* Resultado sin ruta identificable. */ }
      const active = filter.tagIds.length > 0 || filter.untagged;
      row.hidden = Boolean(active && (!threadId || !model.matchesTagFilter(threadId, state.snapshot, filter)));
    }
  }
  if (searchResults) new MutationObserver(renderSearchResults).observe(searchResults, { childList: true });

  function decorateRow(row, threadId, selectedThreadId = null, baseHidden = row.dataset.tagsBaseHidden === 'true') {
    row.dataset.threadId = threadId;
    row.dataset.selected = String(threadId === selectedThreadId);
    row.dataset.tagsBaseHidden = String(Boolean(baseHidden));
    model.applyTagVisibility(row, { baseHidden, filtered: isFiltered(threadId, selectedThreadId) });
    let holder = row.querySelector('.conversation-tags');
    if (!holder) {
      holder = document.createElement('span'); holder.className = 'conversation-tags';
      row.querySelector('a')?.append(holder);
    }
    holder.replaceChildren();
    for (const id of assignment(threadId)) {
      const tag = state.snapshot.tags.find((item) => item.id === id);
      if (!tag) continue;
      const chip = document.createElement('span'); chip.className = 'conversation-tag'; chip.textContent = tag.name;
      chip.style.setProperty('--tag-color', tag.color); chip.style.setProperty('--tag-text-color', model.colorContrast(tag.color).text); holder.append(chip);
    }
    const selectedOutsideFilter = threadId === selectedThreadId && !model.matchesTagFilter(threadId, state.snapshot, preferences.filter());
    let notice = row.querySelector('.tag-filter-notice');
    if (selectedOutsideFilter) {
      if (!notice) { notice = document.createElement('span'); notice.className = 'tag-filter-notice'; notice.setAttribute('role', 'status'); holder.append(notice); }
      notice.textContent = 'Fuera del filtro';
    } else notice?.remove();
    let actions = row.querySelector('.thread-row-actions');
    if (!actions) {
      actions = document.createElement('details');
      actions.className = 'thread-row-actions';
      const trigger = document.createElement('summary');
      trigger.className = 'thread-row-actions-trigger';
      trigger.textContent = '⋯';
      const panel = document.createElement('div');
      panel.className = 'thread-row-actions-panel';
      const manage = document.createElement('button');
      manage.type = 'button';
      manage.className = 'thread-tags-manage';
      manage.dataset.action = 'tags';
      // El icono y la etiqueta visibles identifican la acción también en pantallas táctiles.
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      icon.setAttribute('focusable', 'false');
      const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      shape.setAttribute('d', 'M20 13 13 20 4 11V4h7l9 9ZM8 8h.01');
      icon.append(shape);
      const manageLabel = document.createElement('span');
      manageLabel.className = 'thread-action-label';
      manageLabel.textContent = 'Tags';
      manage.append(icon, manageLabel);
      manage.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        actions.open = false;
        openEditor(threadId);
      });
      const pin = row.querySelector('.thread-pin');
      panel.append(manage);
      if (pin) panel.append(pin);
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.action = 'copy-link';
      copy.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5"/></svg><span>Copiar enlace</span>';
      copy.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        actions.open = false;
        const copied = await copyThreadLink(threadId);
        trigger.focus();
        if (copied) { trigger.title = 'Enlace copiado'; copyStatus.textContent = 'Enlace copiado'; window.setTimeout(() => { trigger.title = trigger.getAttribute('aria-label'); copyStatus.textContent = ''; }, 2000); }
      });
      panel.append(copy);
      function addHoldAction(action, label, description, iconPath) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'thread-hold-action';
        button.dataset.action = action;
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('aria-hidden', 'true'); icon.setAttribute('focusable', 'false');
        const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path'); shape.setAttribute('d', iconPath); icon.append(shape);
        const text = document.createElement('span'); text.className = 'thread-action-label'; text.textContent = label;
        button.append(icon, text);
        panel.append(button);
        const unavailableMessage = 'Conectando acciones de conversación.';
        button._conversationHold = globalThis.bindHoldAction(button, {
          menu: actions, label, description, enabled: false, unavailableMessage,
          run: async ({ isCurrent }) => {
            await runConversationAction(threadId, action, isCurrent);
            if (action === 'close') actions.open = false;
          },
        });
        return button;
      }
      addHoldAction('close', 'Cerrar', 'Mantén pulsado 3 segundos para interrumpir el turno activo y liberar la conversación de esta conexión sin borrarla ni archivarla.',
        'M4 4h12v16H4zM12 12h8m-3-3 3 3-3 3');
      addHoldAction('archive', 'Archivar', 'Mantén pulsado 3 segundos para archivar esta conversación.',
        'M4 5h16v14H4zM3 5V3h18v2M9 10h6');
      addHoldAction('delete', 'Borrar', 'Borra permanentemente esta conversación y sus conversaciones descendientes. Mantén pulsado 3 segundos.',
        'M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6');
      actions.append(trigger, panel);
      // Solo un menú abierto evita que sus opciones se oculten entre filas adyacentes.
      actions.addEventListener('toggle', () => {
        if (!actions.open) return;
        document.querySelectorAll('.thread-row-actions[open]').forEach((other) => {
          if (other !== actions) other.open = false;
        });
      });
      actions.addEventListener('click', (event) => {
        event.stopPropagation();
        if (event.target.closest('.thread-pin')) actions.open = false;
      });
      row.append(actions);
    }
    const title = row.querySelector('.thread-heading strong')?.textContent?.trim() || 'conversación';
    const label = `Acciones de la conversación ${title}`;
    actions.querySelector('summary').setAttribute('aria-label', label);
    actions.querySelector('summary').title = label;
    actions.querySelector('.thread-row-actions-panel').setAttribute('aria-label', `Acciones de ${title}`);
    actions.querySelector('[data-action="tags"]').setAttribute('aria-label', `Tags de la conversación ${title}`);
    const pin = actions.querySelector('.thread-pin');
    if (pin) {
      let pinLabel = pin.querySelector('.thread-action-label');
      if (!pinLabel) {
        pinLabel = document.createElement('span');
        pinLabel.className = 'thread-action-label';
        pin.append(pinLabel);
      }
      pinLabel.textContent = pin.getAttribute('aria-pressed') === 'true' ? 'Desfijar' : 'Fijar';
    }
    const activeReason = state.conversationActions?.isActive?.(threadId)
      ? 'No disponible mientras esta conversación o un descendiente siga activo.'
      : '';
    const offlineReason = state.conversationActions && state.conversationActions.isReady?.() === false
      ? 'Conéctate al daemon para ejecutar acciones.'
      : '';
    for (const action of ['close', 'archive', 'delete']) {
      const button = actions.querySelector(`[data-action="${action}"]`);
      if (!button?._conversationHold) continue;
      button.setAttribute('aria-label', `${action === 'close' ? 'Cerrar' : action === 'archive' ? 'Archivar' : 'Borrar'} conversación ${title}`);
      const unavailable = (action === 'close' ? '' : activeReason) || offlineReason;
      button._conversationHold.setAvailability(Boolean(state.conversationActions) && !unavailable,
        unavailable || 'Conectando acciones de conversación.');
    }
  }

  function openEditor(threadId) {
    state.threadId = threadId;
    state.editorDraft = { threadId, selectedIds: [...assignment(threadId)], selectionTouched: false, search: '', createName: '', createColor: '#4b8bf4', message: '', editingTagId: '', editName: '', editColor: '#4b8bf4' };
    renderEditor();
    if (!dialog.open) dialog.showModal();
  }

  function setEditorMessage(message, threadId = state.editorDraft?.threadId) {
    if (!state.editorDraft || state.editorDraft.threadId !== threadId) return;
    state.editorDraft.message = message;
    const output = dialog.querySelector('.tag-editor-message');
    if (output) output.textContent = message;
  }

  function renderEditor() {
    const draft = state.editorDraft;
    if (!draft) return;
    const threadId = draft.threadId;
    const selected = new Set(draft.selectedIds);
    const form = document.createElement('form'); form.className = 'tag-editor';
    const title = document.createElement('h2'); title.id = 'tag-editor-title'; title.textContent = 'Tags de la conversación';
    const search = document.createElement('input'); search.type = 'search'; search.value = draft.search; search.dataset.editorFocus = 'search'; search.placeholder = 'Buscar tags'; search.setAttribute('aria-label', 'Buscar tags');
    const list = document.createElement('div'); list.className = 'tag-editor-list';
    const create = document.createElement('fieldset'); create.className = 'tag-create';
    const legend = document.createElement('legend'); legend.textContent = 'Crear tag';
    const name = document.createElement('input'); name.type = 'text'; name.maxLength = 48; name.value = draft.createName; name.dataset.editorFocus = 'create-name'; name.placeholder = 'Nombre'; name.setAttribute('aria-label', 'Nombre del tag');
    const color = document.createElement('input'); color.type = 'color'; color.value = draft.createColor; color.dataset.editorFocus = 'create-color'; color.setAttribute('aria-label', 'Color del tag');
    const preview = document.createElement('span'); preview.className = 'conversation-tag';
    const warning = document.createElement('p'); warning.className = 'tag-contrast-warning'; warning.setAttribute('role', 'status');
    const createButton = document.createElement('button'); createButton.type = 'button'; createButton.textContent = 'Crear y asignar';
    function updatePreview() {
      draft.createName = name.value; draft.createColor = color.value;
      const contrast = model.colorContrast(color.value); preview.textContent = name.value.trim() || 'Vista previa';
      preview.style.setProperty('--tag-color', color.value); preview.style.setProperty('--tag-text-color', contrast.text);
      warning.textContent = contrast.warning ? 'El texto es legible, pero no alcanza el contraste reforzado de 7:1.' : '';
    }
    name.addEventListener('input', updatePreview); color.addEventListener('input', updatePreview); updatePreview();
    create.append(legend, name, color, preview, warning, createButton);
    const message = document.createElement('p'); message.className = 'tag-editor-message'; message.setAttribute('role', 'status'); message.textContent = draft.message;

    function fill() {
      list.replaceChildren();
      const ordered = model.orderTags(model.searchTags(state.snapshot.tags, draft.search), preferences.recent());
      for (const tag of ordered) {
        const row = document.createElement('div'); row.className = 'tag-editor-row';
        const label = document.createElement('label'); const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = selected.has(tag.id);
        checkbox.addEventListener('change', () => {
          checkbox.checked ? selected.add(tag.id) : selected.delete(tag.id);
          draft.selectedIds = [...selected]; draft.selectionTouched = true;
          void saveAssignment(draft.selectedIds, threadId).then((result) => {
            if (!result.ok) setEditorMessage(result.message, threadId);
          });
        });
        const chip = document.createElement('span'); chip.className = 'conversation-tag'; chip.dataset.tagId = tag.id; chip.textContent = tag.name; chip.style.setProperty('--tag-color', tag.color); chip.style.setProperty('--tag-text-color', model.colorContrast(tag.color).text); label.append(checkbox, chip);
        row.append(label);
        if (draft.editingTagId === tag.id) {
          renderInlineEdit(tag, row, threadId);
        } else {
          const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Editar'; edit.addEventListener('click', () => {
            draft.editingTagId = tag.id; draft.editName = tag.name; draft.editColor = tag.color; fill();
            list.querySelector(`[data-editor-focus="edit-name-${tag.id}"]`)?.focus();
          });
          row.append(edit);
        }
        const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Eliminar'; remove.addEventListener('click', () => deleteTag(tag, threadId));
        row.append(remove); list.append(row);
      }
    }
    function renderInlineEdit(tag, row, editingThreadID) {
      const editor = document.createElement('div'); editor.className = 'tag-inline-edit';
      const editName = document.createElement('input'); editName.type = 'text'; editName.maxLength = 48; editName.value = draft.editName; editName.dataset.editorFocus = `edit-name-${tag.id}`; editName.setAttribute('aria-label', `Editar nombre de ${tag.name}`);
      const editColor = document.createElement('input'); editColor.type = 'color'; editColor.value = draft.editColor; editColor.dataset.editorFocus = `edit-color-${tag.id}`; editColor.setAttribute('aria-label', `Editar color de ${tag.name}`);
      editName.addEventListener('input', () => { draft.editName = editName.value; });
      editColor.addEventListener('input', () => { draft.editColor = editColor.value; });
      const save = document.createElement('button'); save.type = 'button'; save.textContent = 'Guardar';
      const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancelar';
      editor.append(editName, editColor, save, cancel); row.append(editor);
      cancel.addEventListener('click', () => { draft.editingTagId = ''; fill(); });
      save.addEventListener('click', async () => {
        save.disabled = true;
        try {
          const response = await post('/api/tags', 'PUT', { id: tag.id, name: draft.editName, color: draft.editColor, storeId: state.snapshot.storeId, revision: state.snapshot.revision });
          draft.editingTagId = ''; setEditorMessage('Tag actualizado.', editingThreadID); syncSnapshot(response);
        } catch (error) { setEditorMessage(error.message, editingThreadID); await refresh(); }
        finally { save.disabled = false; }
      });
    }
    search.addEventListener('input', () => { draft.search = search.value; fill(); }); fill();

    createButton.addEventListener('click', async () => {
      const createName = name.value.trim();
      if (!createName) { setEditorMessage('Escribe un nombre para el tag.', threadId); name.focus(); return; }
      let createdTag;
      try {
        state.busy = true;
        const response = await post('/api/tags', 'POST', { name: createName, color: color.value, storeId: state.snapshot.storeId, revision: state.snapshot.revision });
        createdTag = response.tags.find((item) => item.name.toLocaleLowerCase() === createName.toLocaleLowerCase());
        syncSnapshot(response);
      } catch (error) {
        setEditorMessage(error.message, threadId); await refresh(); return;
      } finally { state.busy = false; }
      if (!createdTag) { setEditorMessage('El servidor guardó el catálogo sin devolver el tag creado; actualiza antes de reintentar.', threadId); return; }
      const desired = [...new Set([...(state.editorDraft?.threadId === threadId ? state.editorDraft.selectedIds : assignment(threadId)), createdTag.id])];
      if (state.editorDraft?.threadId === threadId) { state.editorDraft.selectedIds = desired; state.editorDraft.selectionTouched = true; }
      const result = await saveAssignment(desired, threadId);
      if (result.ok) {
        if (state.editorDraft?.threadId === threadId) {
          state.editorDraft.createName = '';
          const liveName = dialog.querySelector('[data-editor-focus="create-name"]'); if (liveName) liveName.value = '';
        }
        setEditorMessage('Tag creado y asignado.', threadId);
      } else setEditorMessage(`Tag creado, pero no asignado: ${result.message}`, threadId);
    });
    const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Cerrar'; close.addEventListener('click', () => dialog.close());
    form.append(title, search, list, create, message, close);
    dialog.replaceChildren(form);
  }

  async function saveAssignment(requestedIDs, threadId) {
    const tagIDs = [...new Set(requestedIDs)];
    let result = { ok: false, message: 'No se pudo guardar la asignación.' };
    const operation = assignmentQueue.catch(() => {}).then(async () => {
      try {
        const response = await post('/api/tags/assign', 'PUT', { threadId, tagIds: tagIDs, storeId: state.snapshot.storeId, revision: state.snapshot.revision });
        syncSnapshot(response); tagIDs.forEach((id) => preferences.touch(id));
        if (state.editorDraft?.threadId === threadId) { state.editorDraft.selectedIds = tagIDs; state.editorDraft.selectionTouched = false; }
        result = { ok: true, message: '' };
      } catch (error) {
        await refresh();
        result = { ok: false, message: error.message || 'No se pudo guardar la asignación.' };
      }
    });
    assignmentQueue = operation.then(() => undefined);
    await operation;
    return result;
  }

  async function deleteTag(tag, threadId) {
    const count = Object.values(state.snapshot.assignments).filter((ids) => ids.includes(tag.id)).length;
    if (!window.confirm(`Eliminar “${tag.name}” y quitarlo de ${count} conversaciones?`)) return;
    try {
      const response = await post('/api/tags', 'DELETE', { id: tag.id, storeId: state.snapshot.storeId, revision: state.snapshot.revision, expectedAssignments: count });
      setEditorMessage(`Tag eliminado de ${response.affectedConversations} conversaciones.`, threadId); syncSnapshot(response);
    } catch (error) { setEditorMessage(error.message, threadId); await refresh(); }
  }

  async function post(path, method, value) {
    const response = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudo guardar el tag');
    return result;
  }

  // Objetivo: enviar solo acciones sostenidas y confirmadas por app-server; los errores no se reintentan.
  async function runConversationAction(threadId, action, isIntentCurrent = () => true) {
    const integration = state.conversationActions;
    if (!integration?.rpc) throw new Error('El transporte de acciones todavía no está disponible.');
    const selectionAtStart = integration.selectedThreadId?.();
    const intentIsCurrent = () => isIntentCurrent()
      && selectionAtStart === integration.selectedThreadId?.();
    if (!intentIsCurrent()) throw new Error('La conversación o el menú cambió; no se envió la acción.');
    if (integration.isReady?.() === false) throw new Error('El daemon está desconectado; no se envió la acción.');
    if (action !== 'close' && integration.isActive?.(threadId)) throw new Error('No se puede modificar una conversación activa.');
    if (action === 'close') await globalThis.interruptConversationBeforeClose({ threadId, rpc: integration.rpc, isCurrent: intentIsCurrent });
    const safeToModify = action === 'close' ? true : await integration.validateRemoval?.(threadId, action);
    if (!intentIsCurrent()) throw new Error('La conversación o el menú cambió durante la comprobación; no se envió la acción.');
    if (safeToModify !== true) throw new Error('No se pudo confirmar el estado completo de la conversación y sus descendientes; no se ejecutó la acción.');
    if (integration.isReady?.() === false) throw new Error('El daemon se desconectó antes de enviar la acción.');
    if (action !== 'close' && integration.isActive?.(threadId)) throw new Error('La conversación o un descendiente pasó a estar activo; no se ejecutó la acción.');
    const request = globalThis.createConversationActionRequest(action, threadId);
    // No se intercala ningún await entre la comprobación final del socket y la mutación.
    try {
      const response = await integration.rpc(request.method, request.params);
      if (action === 'close') {
        if (!['unsubscribed', 'notSubscribed', 'notLoaded'].includes(response?.status)) throw new Error('El daemon no confirmó el cierre de esta conexión.');
        // Consultar el estado real: otra conexión puede mantener el hilo cargado.
        const snapshot = await integration.rpc('thread/read', { threadId, includeTurns: false });
        const status = snapshot?.thread?.id === threadId ? snapshot.thread.status : null;
        if (!['notLoaded', 'idle', 'active', 'systemError'].includes(status?.type)) throw new Error('Se liberó la suscripción, pero no se pudo confirmar el estado actualizado.');
        document.dispatchEvent(new CustomEvent('codex-web/thread-closed', { detail: { threadId, status } }));
      }
      await integration.refreshThreads?.();
    } catch (error) {
      void integration.refreshThreads?.();
      throw error;
    }
  }

  function configureConversationActions({ rpc, isActive, isReady, selectedThreadId, validateRemoval, refreshThreads } = {}) {
    if (typeof rpc !== 'function') return false;
    state.conversationActions = { rpc, isActive, isReady, selectedThreadId, validateRemoval, refreshThreads };
    renderRows();
    return true;
  }

  function connectionChanged() { renderRows(); }

  // Cerrar el menú al activar algo fuera sin bloquear la acción del elemento pulsado.
  document.addEventListener('click', (event) => {
    document.querySelectorAll('.thread-row-actions[open]').forEach((menu) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const menu = document.querySelector('.thread-row-actions[open]');
    if (!menu) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
    event.preventDefault();
  });
  window.addEventListener('storage', (event) => {
    if ([null, 'codex-web-tag-filter-v1', 'codex-web-tag-recents-v1'].includes(event.key)) { preferences.reload(); renderFilter(); renderRows(); }
  });
  dialog.addEventListener('close', () => { state.threadId = null; state.editorDraft = null; });
  void refresh();
  return {
    isFiltered,
    decorateRow,
    handleNotification(method, params) {
      if (method === 'codex-web/tags/updated') syncSnapshot(params);
    },
    refresh,
    configureConversationActions,
    connectionChanged,
    select(threadId) { state.threadId = threadId; renderRows(); },
  };
})();

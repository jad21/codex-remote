// Objetivo: presentar títulos confirmados y ofrecer renombrado accesible sin alterar otras sesiones.
const threadTitleWidget = (() => {
  const title = document.getElementById('thread-title');
  const host = title.parentElement;
  let selectedThreadId = null;
  let selectedTitle = threadTitleDomain.threadTitlePresentation(null).full;
  let selectedPath = '';
  let selectedBranch = '';
  let rpc = null;
  let getContext = () => ({ threadId: selectedThreadId, selectedThreadId, isReadOnly: true, isReady: false });
  let editing = false;
  let saving = false;
  let conflict = false;
  let originalTitle = '';
  let pendingName = null;
  let selectionGeneration = 0;
  let editGeneration = 0;
  let attemptSequence = 0;
  let activeAttempt = null;
  let onSaved = () => {};
  let onReadError = () => {};
  let titleRevision = 0;
  let inFlightRead = null;
  const completedTitleEvents = new Set();
  let activationTimer = null;
  let firstActivationAt = 0;

  const renameButton = document.createElement('button');
  renameButton.type = 'button';
  renameButton.className = 'thread-title-rename';
  renameButton.textContent = 'Renombrar sesión';
  renameButton.hidden = true;
  renameButton.setAttribute('aria-hidden', 'true');

  const editor = document.createElement('div');
  editor.className = 'thread-title-editor';
  editor.hidden = true;
  editor.setAttribute('role', 'group');
  editor.setAttribute('aria-label', 'Renombrar sesión');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'thread-title-input';
  input.setAttribute('aria-label', 'Nuevo título de la sesión');
  input.autocomplete = 'off';
  const saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'thread-title-action';
  saveButton.setAttribute('aria-label', 'Guardar título');
  saveButton.title = 'Guardar título';
  saveButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12 4 4L19 6"/></svg>';
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'thread-title-action';
  cancelButton.setAttribute('aria-label', 'Cancelar renombrado');
  cancelButton.title = 'Cancelar renombrado';
  cancelButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const status = document.createElement('span');
  status.className = 'thread-title-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const acceptExternalButton = document.createElement('button');
  acceptExternalButton.type = 'button';
  acceptExternalButton.textContent = 'Usar título actualizado';
  acceptExternalButton.hidden = true;
  const keepDraftButton = document.createElement('button');
  keepDraftButton.type = 'button';
  keepDraftButton.textContent = 'Conservar mi edición';
  keepDraftButton.hidden = true;
  editor.append(input, saveButton, cancelButton, status, acceptExternalButton, keepDraftButton);
  const projectPath = document.createElement('small');
  projectPath.className = 'thread-project-path';
  projectPath.hidden = true;
  host.append(renameButton, editor);
  document.getElementById('composer')?.append(projectPath);

  // Conserva la ruta real del hilo seleccionado sin inferir la de otros proyectos.
  function updateProjectPath(path, branch) {
    selectedPath = typeof path === 'string' ? path.trim() : '';
    selectedBranch = typeof branch === 'string' ? branch.trim() : '';
    projectPath.hidden = !selectedThreadId || !selectedPath;
    projectPath.textContent = projectPath.hidden ? '' : [workspaceGrouping.workspaceLabel(selectedPath), selectedBranch ? `rama inicial: ${selectedBranch}` : ''].filter(Boolean).join(' · ');
    projectPath.title = projectPath.hidden ? '' : selectedPath;
    if (!projectPath.hidden) projectPath.setAttribute('aria-label', `Proyecto: ${selectedPath}${selectedBranch ? ` · Rama al crear la sesión: ${selectedBranch}` : ''}`);
    else projectPath.removeAttribute('aria-label');
  }

  const presentation = () => threadTitleDomain.threadTitlePresentation(selectedThreadId ? selectedTitle : null);
  function syncDocumentTitle() {
    const current = presentation();
    if (title.textContent !== current.full) title.textContent = current.full;
    document.title = current.full;
    title.title = current.full;
    title.setAttribute('aria-label', current.full);
    title.setAttribute('aria-keyshortcuts', 'F2');
    title.setAttribute('aria-description', 'Toca o haz clic dos veces para renombrar; un toque o clic expande. Presiona F2 para renombrar.');
    renameButton.disabled = !threadTitleDomain.threadRenameEligibility({ ...getContext(), selectedThreadId });
    if (renameButton.disabled) renameButton.setAttribute('aria-description', 'Renombrado no disponible para esta sesión.');
    else renameButton.removeAttribute('aria-description');
  }
  const observer = new MutationObserver(syncDocumentTitle);
  observer.observe(title, { childList: true, characterData: true, subtree: true });

  function resetConflict() {
    conflict = false;
    acceptExternalButton.hidden = true;
    keepDraftButton.hidden = true;
    saveButton.disabled = saving;
  }

  function closeEditor({ focusTitle = true, force = false } = {}) {
    if (saving && !force) return false;
    editing = false;
    pendingName = null;
    conflict = false;
    activeAttempt = null;
    editor.hidden = true;
    renameButton.hidden = true;
    title.hidden = false;
    if (focusTitle) title.focus();
    return true;
  }

  function beginEdit() {
    const context = { ...getContext(), selectedThreadId };
    if (!threadTitleDomain.threadRenameEligibility(context) || editing) return false;
    editing = true;
    editGeneration += 1;
    originalTitle = selectedTitle;
    input.value = selectedTitle;
    status.textContent = '';
    resetConflict();
    title.hidden = true;
    renameButton.hidden = true;
    editor.hidden = false;
    input.focus();
    input.select?.();
    return true;
  }

  function refreshSelectedTitle() {
    const threadId = selectedThreadId;
    if (!threadId || typeof rpc !== 'function') return Promise.resolve(false);
    const requestGeneration = selectionGeneration;
    const requestRevision = titleRevision;
    if (inFlightRead?.threadId === threadId && inFlightRead.selectionGeneration === requestGeneration
      && inFlightRead.titleRevision === requestRevision) return inFlightRead.promise;
    const current = () => selectedThreadId === threadId && selectionGeneration === requestGeneration;
    let promise;
    promise = rpc('thread/read', { threadId, includeTurns: false }).then((result) => {
      if (!current() || titleRevision !== requestRevision) return false;
      const thread = result?.thread;
      if (thread?.id !== threadId) {
        onReadError(new Error('El daemon no devolvió la sesión solicitada.'));
        return false;
      }
      const resolvedTitle = threadTitleDomain.threadTitleReadResult({
        requestThreadId: threadId, selectedThreadId, requestRevision, currentRevision: titleRevision, name: thread.name,
      });
      if (resolvedTitle === null) {
        onReadError(new Error('El daemon no devolvió un nombre válido para esta sesión.'));
        return false;
      }
      titleRevision += 1;
      selectedTitle = resolvedTitle;
      title.textContent = resolvedTitle;
      if (editing && resolvedTitle !== originalTitle) {
        if (!conflict && saving && resolvedTitle === pendingName) {
          saving = false;
          closeEditor({ force: true });
          onSaved({ threadId, name: resolvedTitle });
        } else {
          conflict = true;
          saveButton.disabled = true;
          acceptExternalButton.hidden = false;
          keepDraftButton.hidden = false;
          status.textContent = 'El título cambió mientras editabas. Tu borrador se conserva; resuelve el conflicto antes de guardar.';
        }
      }
      syncDocumentTitle();
      return true;
    }).catch((error) => {
      if (current() && titleRevision === requestRevision) onReadError(error);
      return false;
    }).finally(() => {
      if (inFlightRead?.promise === promise) inFlightRead = null;
    });
    inFlightRead = { threadId, selectionGeneration: requestGeneration, titleRevision: requestRevision, promise };
    return promise;
  }

  async function save() {
    if (!editing || saving || conflict) return false;
    const context = { ...getContext(), selectedThreadId, name: input.value };
    const request = threadTitleDomain.threadRenameRequest(context);
    if (!request || typeof rpc !== 'function') {
      status.textContent = 'No se puede renombrar esta sesión ahora. El texto se conserva.';
      return false;
    }
    saving = true;
    pendingName = request.name;
    const selectionAtStart = selectionGeneration;
    const editAtStart = editGeneration;
    const attempt = ++attemptSequence;
    activeAttempt = attempt;
    saveButton.disabled = true;
    cancelButton.disabled = true;
    status.textContent = 'Guardando…';
    try {
      const result = await rpc('thread/name/set', request);
      if (activeAttempt !== attempt || selectionAtStart !== selectionGeneration || editAtStart !== editGeneration
        || selectedThreadId !== request.threadId || !editing) return false;
      if (conflict) {
        status.textContent = 'El daemon aceptó la solicitud, pero llegó un cambio externo. El título externo y tu borrador se conservaron para resolver el conflicto.';
      } else {
        // `thread/name/set` responde `{}` cuando acepta la escritura; esa respuesta confirma el guardado.
        selectedTitle = threadTitleDomain.threadRenameResult({
          requestThreadId: request.threadId, selectedThreadId, name: request.name,
        });
        saving = false;
        closeEditor({ force: true });
        syncDocumentTitle();
        onSaved(request);
      }
      return true;
    } catch (error) {
      if (activeAttempt === attempt && selectionAtStart === selectionGeneration && editAtStart === editGeneration
        && selectedThreadId === request.threadId && editing) {
        status.textContent = `No se pudo guardar: ${error?.message || 'error de conexión'}. El texto se conserva; puedes reintentar.`;
      }
      return false;
    } finally {
      if (activeAttempt === attempt) {
        activeAttempt = null;
        saving = false;
        pendingName = null;
        if (editing && selectionAtStart === selectionGeneration && editAtStart === editGeneration) {
          saveButton.disabled = conflict;
          cancelButton.disabled = false;
        }
      }
    }
  }

  function cancelActivation() {
    if (activationTimer !== null) clearTimeout(activationTimer);
    activationTimer = null;
    firstActivationAt = 0;
  }
  function expandAndRefresh() {
    void refreshSelectedTitle();
    const expanded = title.getAttribute('aria-expanded') !== 'true';
    title.setAttribute('aria-expanded', String(expanded));
    title.classList.toggle('thread-title-expanded', expanded);
    renameButton.hidden = true;
    syncDocumentTitle();
  }
  function activateRename(event) {
    cancelActivation();
    if (!editing && threadTitleDomain.threadRenameEligibility({ ...getContext(), selectedThreadId })) beginEdit();
    if (event?.preventDefault) event.preventDefault();
  }
  title.addEventListener('click', (event) => {
    // Keyboard-generated click (detail 0) remains a single, immediate expansion action.
    if (event.detail === 0 || event.detail === undefined) { cancelActivation(); expandAndRefresh(); return; }
    const now = Date.now();
    if (firstActivationAt && now - firstActivationAt <= 350) {
      activateRename(event);
      return;
    }
    cancelActivation();
    firstActivationAt = now;
    activationTimer = setTimeout(() => {
      activationTimer = null;
      firstActivationAt = 0;
      expandAndRefresh();
    }, 350);
  });
  title.addEventListener('dblclick', (event) => {
    // Mouse double-click is a direct rename gesture; the second click already owns the action.
    activateRename(event);
  });
  title.addEventListener('keydown', (event) => {
    if (event.key === 'F2') {
      cancelActivation();
      event.preventDefault();
      beginEdit();
      return;
    }
    if (event.key === 'Escape' && title.getAttribute('aria-expanded') === 'true') {
      title.setAttribute('aria-expanded', 'false');
      title.classList.remove('thread-title-expanded');
      renameButton.hidden = true;
      title.focus();
    }
  });
  saveButton.addEventListener('click', () => { void save(); });
  cancelButton.addEventListener('click', () => closeEditor());
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); void save(); }
    if (event.key === 'Escape') { event.preventDefault(); closeEditor(); }
  });
  acceptExternalButton.addEventListener('click', () => closeEditor());
  keepDraftButton.addEventListener('click', () => {
    resetConflict();
    status.textContent = 'Se guardará tu edición explícitamente sobre el título actualizado.';
    input.focus();
  });

  syncDocumentTitle();
  return {
    configure(options = {}) {
      rpc = options.rpc || null;
      getContext = typeof options.getContext === 'function' ? options.getContext : getContext;
      onSaved = typeof options.onSaved === 'function' ? options.onSaved : onSaved;
      onReadError = typeof options.onReadError === 'function' ? options.onReadError : onReadError;
      syncDocumentTitle();
    },
    contextChanged(thread = null) {
      if (thread && thread.id !== selectedThreadId) return;
      const context = getContext();
      updateProjectPath(thread ? (thread.cwd ?? selectedPath) : context.threadId === selectedThreadId ? context.cwd : '',
        thread ? (thread.gitInfo?.branch ?? selectedBranch) : context.threadId === selectedThreadId ? context.branch : '');
      syncDocumentTitle();
    },
    select(threadId, name = null) {
      cancelActivation();
      selectionGeneration += 1;
      editGeneration += 1;
      titleRevision += 1;
      activeAttempt = null;
      saving = false;
      editing = false;
      pendingName = null;
      conflict = false;
      selectedThreadId = typeof threadId === 'string' && threadId ? threadId : null;
      selectedTitle = threadTitleDomain.threadTitlePresentation(name).full;
      const context = getContext();
      updateProjectPath(context.threadId === selectedThreadId ? context.cwd : '', context.threadId === selectedThreadId ? context.branch : '');
      title.hidden = false;
      editor.hidden = true;
      renameButton.hidden = true;
      title.textContent = selectedTitle;
      title.setAttribute('aria-expanded', 'false');
      title.classList.remove('thread-title-expanded');
      syncDocumentTitle();
    },
    resolve(threadId, name) {
      const resolvedTitle = threadTitleDomain.resolveSelectedThreadTitle(threadId, name, selectedThreadId);
      if (resolvedTitle === null) return false;
      titleRevision += 1;
      selectedTitle = resolvedTitle;
      title.textContent = resolvedTitle;
      syncDocumentTitle();
      return true;
    },
    handleNotification(method, params) {
      const completedTarget = threadTitleDomain.completedTitleToolTarget(method, params);
      if (completedTarget) {
        if (completedTitleEvents.has(completedTarget.eventKey)) return true;
        completedTitleEvents.add(completedTarget.eventKey);
        if (completedTitleEvents.size > 128) completedTitleEvents.delete(completedTitleEvents.values().next().value);
        if (completedTarget.threadId === selectedThreadId) {
          // Invalidar lecturas iniciadas antes de la herramienta y pedir el nombre al daemon.
          titleRevision += 1;
          void refreshSelectedTitle();
        }
        return true;
      }
      const update = threadTitleDomain.normalizeThreadNameUpdate(method, params);
      if (!update) return false;
      if (update.threadId === selectedThreadId) {
        const nextTitle = threadTitleDomain.selectedThreadTitle(update, selectedThreadId);
        titleRevision += 1;
        if (editing && nextTitle !== originalTitle) {
          if (!conflict && nextTitle === pendingName) {
            selectedTitle = nextTitle;
            saving = false;
            closeEditor({ force: true });
          } else {
            conflict = true;
            selectedTitle = nextTitle;
            saveButton.disabled = true;
            acceptExternalButton.hidden = false;
            keepDraftButton.hidden = false;
            status.textContent = 'El título cambió en otra vista. Elige cuál conservar antes de guardar.';
          }
        } else selectedTitle = nextTitle;
        title.textContent = selectedTitle;
        syncDocumentTitle();
      }
      threadSubagentsWidget.updateName(update.threadId, update.name);
      agentStatusToasts.rename(update.threadId, update.name);
      return true;
    },
  };
})();

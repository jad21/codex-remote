// Muestra hijos confirmados, facilita navegación móvil y bloquea escritura en hijos.
const threadSubagentsWidget = (() => {
  const parentTitle = document.getElementById('thread-title');
  const topbar = parentTitle.parentElement;
  const chat = document.getElementById('chat');
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'subagents-toggle';
  trigger.hidden = true;
  const triggerIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  triggerIcon.setAttribute('viewBox', '0 0 24 24');
  triggerIcon.setAttribute('aria-hidden', 'true');
  triggerIcon.setAttribute('focusable', 'false');
  triggerIcon.innerHTML = '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m6-8a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7.5a3.5 3.5 0 0 1 0 6.8m3 2.7a3.5 3.5 0 0 1 2 3.2V20"></path>';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'subagents-panel');
  trigger.setAttribute('aria-label', 'Mostrar subagentes de la sesión');

  const panel = document.createElement('section');
  panel.id = 'subagents-panel';
  panel.className = 'subagents-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Subagentes de la sesión');
  const panelHeader = document.createElement('div');
  panelHeader.className = 'subagents-panel-header';
  const panelTitle = document.createElement('strong');
  panelTitle.textContent = 'Agentes';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'subagents-close';
  closeButton.setAttribute('aria-label', 'Cerrar agentes');
  closeButton.title = 'Cerrar';
  closeButton.textContent = '×';
  panelHeader.append(panelTitle, closeButton);
  const content = document.createElement('div');
  content.className = 'subagents-content';
  content.setAttribute('aria-live', 'polite');
  panel.append(panelHeader, content);

  const readOnlyStatus = document.createElement('span');
  readOnlyStatus.className = 'subagents-readonly-label';
  readOnlyStatus.setAttribute('role', 'status');
  readOnlyStatus.textContent = 'Solo lectura';
  readOnlyStatus.hidden = true;

  let listPage = null;
  let navigate = () => {};
  let read = () => {};
  let isUnread = () => false;
  let unreadChildren = () => [];
  let registry = null;
  let navigation = null;
  let parentNameUpdate = null;
  let metadataGeneration = 0;
  let metadataPendingThreadId = null;
  const knownParents = new Set();
  let settingsSaveGeneration = 0;
  let settingsSerial = Promise.resolve();
  const settingsFieldGeneration = { model: 0, effort: 0 };
  let rpc = null;
  let modelCatalog = () => [];
  let currentChildThread = null;

  const returnButton = document.createElement('button');
  returnButton.type = 'button';
  returnButton.className = 'subagents-return';
  returnButton.textContent = 'Volver a la sesión principal';
  returnButton.hidden = true;
  returnButton.addEventListener('click', () => {
    const parentId = navigation?.current().parentThreadId;
    if (parentId && navigation.current().isChild) navigate(parentId);
  });

  const modelStatus = document.getElementById('selected-model-status');
  const settingsButton = document.getElementById('settings-toggle');
  const childFooter = document.createElement('footer');
  childFooter.className = 'subagent-footer';
  childFooter.hidden = true;
  const childMetadata = document.createElement('div');
  childMetadata.className = 'subagent-metadata';
  childMetadata.setAttribute('role', 'status');
  const contextIndicator = document.querySelector('.context-indicator');
  const contextHome = contextIndicator?.parentElement || null;
  const contextHomeNext = contextIndicator?.nextSibling || null;
  const settingsPanel = document.createElement('section');
  settingsPanel.className = 'subagent-settings';
  settingsPanel.hidden = true;
  const settingsLabel = document.createElement('p');
  settingsLabel.className = 'subagent-settings-note';
  settingsLabel.textContent = 'Aplica desde el próximo turno.';
  const modelControl = document.createElement('span');
  modelControl.className = 'composer-inline-selector';
  const modelDisplay = document.createElement('span');
  modelDisplay.textContent = 'Elegir modelo…';
  const modelSelect = document.createElement('select');
  modelSelect.setAttribute('aria-label', 'Modelo del subagente para turnos posteriores');
  modelSelect.setAttribute('aria-description', 'Solo afecta turnos posteriores; no modifica el turno activo.');
  modelControl.append(modelDisplay, modelSelect);
  const effortControl = document.createElement('span');
  effortControl.className = 'composer-inline-selector';
  const effortDisplay = document.createElement('span');
  effortDisplay.textContent = 'Elegir razonamiento…';
  const effortSelect = document.createElement('select');
  effortSelect.setAttribute('aria-label', 'Razonamiento del subagente para turnos posteriores');
  effortSelect.setAttribute('aria-description', 'Solo afecta turnos posteriores; no modifica el turno activo.');
  effortControl.append(effortDisplay, effortSelect);
  const settingsStatus = document.createElement('span');
  settingsStatus.setAttribute('role', 'status');
  settingsStatus.setAttribute('aria-live', 'polite');
  settingsPanel.append(settingsLabel, modelControl, effortControl, settingsStatus);
  // El resumen solo alimenta estado interno; valores confirmados se presentan en los selectores compactos.
  childMetadata.hidden = true;
  childFooter.append(settingsPanel, returnButton);
  chat.append(childFooter);
  topbar.append(readOnlyStatus);
  threadNavigationDomain.placeSessionControls({ topbar, childFooter: settingsPanel, modelStatus, settings: settingsButton, trigger });

  function selected() {
    return navigation?.current() || {
      threadId: null, parentThreadId: null, isChild: false, readOnly: false, classificationPending: false,
    };
  }
  // Poblar controles únicamente con catálogo del daemon y limitar cada actualización al hijo confirmado.
  function fillSettings(thread) {
    const catalog = modelCatalog();
    const currentModel = typeof thread?.model === 'string' ? thread.model : '';
    const currentEffort = typeof thread?.reasoningEffort === 'string' ? thread.reasoningEffort : '';
    const priorModel = modelSelect.value;
    const priorEffort = effortSelect.value;
    const resolved = subagentSettingsDomain.resolveSettingsSelection({
      catalog, confirmedModel: currentModel, confirmedEffort: currentEffort, priorModel, priorEffort,
    });
    const addPlaceholder = (control, label) => {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = label;
      option.disabled = true;
      control.append(option);
    };
    modelSelect.replaceChildren();
    addPlaceholder(modelSelect, 'Elegir modelo…');
    for (const model of catalog) {
      const id = model?.model || model?.id;
      if (!id) continue;
      const option = document.createElement('option');
      option.value = id;
      option.textContent = model.displayName || id;
      modelSelect.append(option);
    }
    modelSelect.value = resolved.model;
    modelSelect.disabled = !catalog.length;
    const selectedModel = catalog.find((model) => model?.model === resolved.model || model?.id === resolved.model);
    modelDisplay.textContent = resolved.model ? selectedModel?.displayName || resolved.model : 'Elegir modelo…';
    const efforts = (selectedModel?.supportedReasoningEfforts || []).map((item) =>
      typeof item === 'string' ? item : item?.reasoningEffort).filter(Boolean);
    effortSelect.replaceChildren();
    addPlaceholder(effortSelect, 'Elegir razonamiento…');
    for (const effort of efforts) {
      const option = document.createElement('option');
      option.value = effort;
      option.textContent = effort;
      effortSelect.append(option);
    }
    effortSelect.value = resolved.effort;
    effortSelect.disabled = !selectedModel || !efforts.length;
    effortDisplay.textContent = resolved.effort || 'Elegir razonamiento…';
    const selection = selected();
    settingsPanel.hidden = !subagentSettingsDomain.canUpdateSubagentSettings({
      threadId: selection.threadId, selectedThreadId: selection.threadId,
      isChild: selection.isChild, confirmed: !selection.classificationPending,
    });
    settingsStatus.textContent = !catalog.length ? 'No disponible: el catálogo de modelos no está confirmado.'
      : resolved.modelNeedsChoice || resolved.effortNeedsChoice ? 'Elige modelo y razonamiento; cada cambio se confirma para turnos posteriores.' : '';
  }

  function restoreConfirmedField(field) {
    const value = typeof currentChildThread?.[field] === 'string' ? currentChildThread[field] : '';
    if (field === 'model') {
      modelSelect.value = value;
      fillSettings(currentChildThread);
    } else {
      effortSelect.value = value;
      effortDisplay.textContent = value ? `Razonamiento: ${value}` : 'Razonamiento: elegir…';
    }
  }

  // Serializa ACKs del hijo seleccionado y nunca envía campos ajenos al cambio del usuario.
  function enqueueChildSettingChange(field) {
    const selection = selected();
    const value = field === 'model' ? modelSelect.value : effortSelect.value;
    const fieldGeneration = ++settingsFieldGeneration[field];
    const selectionGeneration = settingsSaveGeneration;
    const requestedModel = modelSelect.value;
    const request = subagentSettingsDomain.settingsRequest({
      threadId: selection.threadId, selectedThreadId: selection.threadId,
      isChild: selection.isChild, confirmed: !selection.classificationPending,
      field, model: requestedModel, effort: value,
    }, modelCatalog());
    const control = field === 'model' ? modelSelect : effortSelect;
    if (!request || typeof rpc !== 'function') {
      restoreConfirmedField(field);
      settingsStatus.textContent = 'No disponible: el daemon no confirmó este ajuste; se conserva el último valor confirmado.';
      return;
    }
    settingsStatus.textContent = `Aplicando ${field === 'model' ? 'modelo' : 'razonamiento'} para turnos posteriores…`;
    settingsSerial = settingsSerial.catch(() => {}).then(async () => {
      const stillSelected = () => selectionGeneration === settingsSaveGeneration
        && selected().threadId === request.threadId && selected().isChild;
      if (!stillSelected()) return;
      if (field === 'effort' && currentChildThread?.model !== requestedModel) {
        if (settingsFieldGeneration[field] === fieldGeneration) restoreConfirmedField(field);
        settingsStatus.textContent = 'No disponible: primero debe confirmarse el modelo compatible del subagente.';
        return;
      }
      try {
        await rpc('thread/settings/update', request);
        if (!stillSelected()) return;
        const confirmed = subagentSettingsDomain.settingsFieldResult({
          requestThreadId: request.threadId, selectedThreadId: selected().threadId, field, value,
        });
        if (!confirmed) throw new Error('el daemon no confirmó el campo solicitado');
        currentChildThread = { ...(currentChildThread || { id: request.threadId }), [confirmed.field]: confirmed.value };
        if (settingsFieldGeneration[field] === fieldGeneration && control.value === value) {
          settingsStatus.textContent = `${field === 'model' ? 'Modelo' : 'Razonamiento'} confirmado para turnos posteriores: ${value}.`;
        }
      } catch (error) {
        if (!stillSelected()) return;
        if (settingsFieldGeneration[field] === fieldGeneration) {
          restoreConfirmedField(field);
          settingsStatus.textContent = `No disponible: ${error?.message || 'el daemon rechazó thread/settings/update'}. Se restauró el último valor confirmado.`;
        }
      }
    });
  }
  modelSelect.addEventListener('change', () => { fillSettings(null); enqueueChildSettingChange('model'); });
  effortSelect.addEventListener('change', () => enqueueChildSettingChange('effort'));
  function parentId() { return selected().parentThreadId; }
  function isMobile() { return window.matchMedia('(max-width: 760px)').matches; }
  function childFooterMenu() {
    return threadNavigationDomain.resolveSubagentPanelPlacement({
      mobile: isMobile(), isChild: selected().isChild,
    }) === 'child-footer';
  }
  function snapshot() { return parentId() ? registry?.get(parentId()) : null; }

  // Consulta el subagente seleccionado, descartando respuestas de selecciones anteriores.
  async function loadChildMetadata(threadId) {
    const generation = ++metadataGeneration;
    metadataPendingThreadId = threadId;
    childMetadata.textContent = 'Modelo y razonamiento: consultando…';
    try {
      const result = await rpc('thread/read', { threadId, includeTurns: false });
      if (generation !== metadataGeneration || selected().threadId !== threadId || !selected().isChild) return;
      metadataPendingThreadId = null;
      const thread = result?.thread?.id === threadId ? result.thread : null;
      currentChildThread = thread;
      childMetadata.textContent = subagentDomain.subagentModelPresentation(thread);
      fillSettings(thread);
    } catch {
      if (generation === metadataGeneration && selected().threadId === threadId && selected().isChild) {
        metadataPendingThreadId = null;
        currentChildThread = null;
        childMetadata.textContent = subagentDomain.subagentModelPresentation(null);
        fillSettings(null);
      }
    }
  }

  function announceLoaded(promise) {
    return promise.then((value) => {
      render();
      document.dispatchEvent(new Event('subagents-changed'));
      return value;
    });
  }

  function render() {
    const selection = selected();
    const parent = selection.parentThreadId;
    const registryState = snapshot();
    const children = registryState?.children || [];
    const readonly = selection.readOnly;
    threadNavigationDomain.placeSessionControls({ topbar, childFooter: settingsPanel, modelStatus, settings: settingsButton, trigger, readOnly: readonly });
    chat.classList.toggle('subagent-readonly', readonly);
    chat.setAttribute('aria-readonly', String(readonly));
    readOnlyStatus.hidden = !readonly;
    readOnlyStatus.textContent = selection.classificationPending ? 'Comprobando sesión…' : 'Solo lectura';
    const composer = document.getElementById('composer');
    const requests = document.getElementById('requests');
    const pendingQuestions = document.getElementById('pending-questions');
    for (const controlRegion of [composer, requests, pendingQuestions]) {
      controlRegion.inert = readonly;
      controlRegion.setAttribute('aria-hidden', String(readonly));
    }
    returnButton.hidden = !selection.isChild;
    childFooter.hidden = !selection.isChild;
    // El widget compartido lee su selección desde openThread: al ser hijo, su anillo representa solo ese hilo.
    if (selection.isChild && contextIndicator && contextIndicator.parentElement !== settingsPanel) {
      settingsPanel.insertBefore(contextIndicator, settingsStatus);
    } else if (!selection.isChild && contextIndicator && contextHome && contextIndicator.parentElement !== contextHome) {
      contextHome.insertBefore(contextIndicator, contextHomeNext?.parentElement === contextHome ? contextHomeNext : null);
    }
    if (!parent) {
      expanded = false;
      trigger.hidden = true;
      panel.remove();
      return;
    }
    const unreadCount = parent ? unreadChildren(parent).length : 0;
    const toggle = subagentDomain.subagentTogglePresentation(registryState, {
      isChild: readonly, unreadCount,
    });
    trigger.hidden = selection.classificationPending || !toggle.visible;
    // El título procede del evento oficial o de la sesión real ya cargada.
    const knownParent = parent && typeof cachedThread === 'function' ? cachedThread(parent, false)?.thread : null;
    const listedParent = parent && typeof state !== 'undefined' ? state.threads.find(thread => thread.id === parent) : null;
    const parentName = parentNameUpdate?.id === parent ? parentNameUpdate.name : threadTitleDomain.threadDisplayTitle(knownParent) || threadTitleDomain.threadDisplayTitle(listedParent);
    const returnLabel = threadNavigationDomain.parentReturnPresentation(parentName);
    returnButton.textContent = returnLabel.text;
    returnButton.title = returnLabel.label;
    returnButton.setAttribute('aria-label', returnLabel.label);
    if (!toggle.visible) {
      expanded = false;
      panel.remove();
      return;
    }
    trigger.replaceChildren(triggerIcon);
    trigger.setAttribute('aria-expanded', String(expanded));
    const ariaLabel = toggle.ariaLabel.replace(/^(Mostrar|Consultar|Cargando|No se pudieron cargar)/,
      expanded ? 'Ocultar' : '$1');
    trigger.setAttribute('aria-label', ariaLabel);
    trigger.title = ariaLabel;
    if (unreadCount) {
      const indicator = document.createElement('span');
      indicator.className = 'subagents-parent-unread';
      indicator.textContent = '●';
      indicator.setAttribute('role', 'img');
      indicator.setAttribute('aria-label', `${unreadCount} resultados de subagentes sin leer`);
      trigger.append(indicator);
    }
    panel.hidden = !expanded;
    content.replaceChildren();

    if (expanded) (childFooterMenu() ? childFooter : modelStatus).append(panel);
    else panel.remove();

    if (!registryState || registryState.status === 'idle') {
      content.textContent = 'Pulsa para consultar los subagentes de esta sesión.';
      return;
    }
    if (registryState.status === 'loading') {
      content.textContent = `Cargando subagentes… página ${Math.max(1, registryState.pages + 1)}`;
      return;
    }
    if (registryState.status === 'unavailable') {
      const message = document.createElement('p');
      message.textContent = 'Subagentes no disponibles';
      if (registryState.error) message.title = registryState.error;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'subagents-retry';
      retry.textContent = 'Reintentar';
      retry.addEventListener('click', () => {
        void announceLoaded(registry.load(parent, { force: true, onPage: render }));
      });
      content.append(message, retry);
      return;
    }
    if (children.length === 0) {
      content.textContent = 'Sin subagentes';
      return;
    }
    const list = document.createElement('ul');
    list.className = 'subagents-list';
    list.setAttribute('aria-label', 'Subagentes directos');
    for (const child of children) {
      const item = document.createElement('li');
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'subagents-row';
      row.dataset.threadId = child.id;
      const info = threadStatusDomain.threadStatusInfo(child.status);
      row.classList.add(`status-${info.key}`);
      const currentChild = child.id === selection.threadId;
      if (currentChild) row.classList.add('subagents-current');
      if (currentChild) row.setAttribute('aria-current', 'page');
      const label = subagentDomain.formatSubagentLabel(child);
      const name = document.createElement('span');
      name.className = 'subagents-name';
      name.textContent = label.role ? `${label.name} · ${label.role}` : label.name;
      const status = document.createElement('span');
      status.className = 'subagents-status';
      status.textContent = info.label;
      row.setAttribute('aria-label', `${name.textContent}. Estado: ${info.label}${currentChild ? '. Conversación actual' : ''}${isUnread(child.id) ? '. Resultado sin leer' : ''}`);
      row.append(name, status);
      if (isUnread(child.id)) {
        const unread = document.createElement('span');
        unread.className = 'subagents-unread';
        unread.textContent = '●';
        unread.setAttribute('role', 'img');
        unread.setAttribute('aria-label', 'Resultado nuevo sin leer');
        row.append(unread);
      }
      row.addEventListener('click', () => {
        if (!navigation.openChild(parent, child)) return;
        knownParents.add(parent);
        read(child.id);
        close();
        render();
        navigate(child.id);
      });
      item.append(row);
      list.append(item);
    }
    content.append(list);
  }

  let expanded = false;
  function close() {
    delayedClose.cancel();
    expanded = false;
    panel.hidden = true;
    panel.remove();
    trigger.setAttribute('aria-expanded', 'false');
    document.dispatchEvent(new Event('subagents-changed'));
  }

  const delayedClose = threadNavigationDomain.createDelayedSubagentClose({ close });
  // El cierre explícito actúa inmediatamente y devuelve el foco al control de apertura.
  closeButton.addEventListener('click', () => { close(); trigger.focus(); });

  trigger.addEventListener('click', () => {
    delayedClose.cancel();
    expanded = !expanded;
    const parent = parentId();
    if (expanded && parent) {
      const state = snapshot();
      if (!state || state.status === 'idle') {
        void announceLoaded(registry.load(parent, { onPage: render }));
      }
    }
    render();
    document.dispatchEvent(new Event('subagents-changed'));
  });
  // Un toque externo programa el cierre; volver al panel cancela la espera.
  document.addEventListener('pointerdown', (event) => {
    if (threadNavigationDomain.shouldDismissSubagentPanel({
      expanded, insidePanel: panel.contains(event.target), insideTrigger: trigger.contains(event.target),
    })) delayedClose.schedule();
    else delayedClose.cancel();
  }, true);
  for (const control of [trigger, panel]) {
    control.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { close(); trigger.focus(); }
    });
  }
  window.addEventListener('resize', () => {
    if (expanded) {
      render();
      document.dispatchEvent(new Event('subagents-changed'));
    }
  }, { passive: true });

  function configure(options) {
    rpc = options.rpc || null;
    modelCatalog = typeof options.modelCatalog === 'function' ? options.modelCatalog : () => [];
    listPage = options.listPage;
    navigate = options.navigate;
    read = options.read;
    isUnread = options.isUnread;
    unreadChildren = options.unreadChildren || (() => []);
    navigation = threadNavigationDomain.createSubagentNavigation();
    registry = subagentDomain.createSubagentRegistry((parentThreadIdValue, cursor) => listPage(parentThreadIdValue, cursor));
  }

  function select(threadId, thread = null) {
    const previous = selected();
    const next = navigation.select(threadId, thread);
    if (previous.threadId !== next.threadId) {
      settingsSaveGeneration++;
      delayedClose.cancel();
    }
    if (previous.threadId !== next.threadId || previous.isChild !== next.isChild) {
      metadataGeneration++;
      metadataPendingThreadId = null;
      currentChildThread = null;
    }
    // openChild preselects the ID before navigate() calls select(); request its metadata exactly once.
    if (next.isChild && currentChildThread?.id !== next.threadId && metadataPendingThreadId !== next.threadId) {
      void loadChildMetadata(next.threadId);
    }
    if (!next.isChild) knownParents.add(next.parentThreadId);
    if (previous.threadId !== next.threadId) expanded = false;
    const prefetchParent = subagentDomain.parentThreadToPrefetch(next);
    if (prefetchParent && registry && registry.get(prefetchParent).status === 'idle') {
      void announceLoaded(registry.load(prefetchParent, { onPage: render }));
    }
    render();
    if (!expanded) panel.remove();
    document.dispatchEvent(new Event('subagents-changed'));
  }

  function handleNotification(method, params) {
    const parent = parentId();
    if (method === 'turn/started' && selected().isChild && params?.threadId === selected().threadId) {
      void loadChildMetadata(selected().threadId);
    }
    if (method === 'thread/name/updated' && params?.threadId === parent && typeof params.name === 'string' && params.name.trim()) {
      parentNameUpdate = { id: parent, name: params.name };
      render();
    }
    if (method === 'thread/started' && params?.thread?.parentThreadId === parent && registry) {
      void announceLoaded(registry.load(parent, { force: true, onPage: render }));
      return;
    }
    if (method === 'thread/status/changed') {
      if (registry?.updateStatus(params?.threadId, params?.status)) render();
      return;
    }
    if (method === 'thread/deleted') {
      if (registry?.remove(params?.threadId)) render();
      return;
    }
    const item = params?.item;
    if (['item/started', 'item/completed'].includes(method) && item?.type === 'subAgentActivity'
      && params.threadId === parent && registry) {
      void announceLoaded(registry.load(parent, { force: true, onPage: render }));
    }
  }

  function updateName(threadId, name) {
    if (!registry?.updateName(threadId, name)) return false;
    render();
    return true;
  }

  document.addEventListener('agent-unread-changed', () => {
    if (parentId()) render();
  });

  return {
    configure,
    select,
    threads() {
      const unique = new Map();
      if (!registry) return [];
      for (const parent of knownParents) {
        for (const child of registry.get(parent).children) unique.set(child.id, child);
      }
      return [...unique.values()];
    },
    handleNotification,
    updateName,
    isReadOnly: () => selected().readOnly,
    panelFor() { return null; },
    refresh() {
      const parent = parentId();
      if (!parent || !registry) return Promise.resolve(null);
      return announceLoaded(registry.load(parent, { force: true, onPage: render }));
    },
    connectionChanged() {
      if (parentId() && registry) void this.refresh();
      if (selected().isChild) void loadChildMetadata(selected().threadId);
    },
    modelsChanged() { if (selected().isChild) fillSettings(currentChildThread); },
  };
})();

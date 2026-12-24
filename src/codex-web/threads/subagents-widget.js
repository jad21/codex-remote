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
  const content = document.createElement('div');
  content.className = 'subagents-content';
  content.setAttribute('aria-live', 'polite');
  panel.append(content);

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
  const knownParents = new Set();

  const returnButton = document.createElement('button');
  returnButton.type = 'button';
  returnButton.className = 'subagents-return';
  returnButton.textContent = 'Volver a la sesión principal';
  returnButton.hidden = true;
  returnButton.addEventListener('click', () => {
    const parentId = navigation?.current().parentThreadId;
    if (parentId && navigation.current().isChild) navigate(parentId);
  });

  topbar.append(readOnlyStatus, trigger, returnButton);

  function selected() {
    return navigation?.current() || {
      threadId: null, parentThreadId: null, isChild: false, readOnly: false, classificationPending: false,
    };
  }
  function parentId() { return selected().parentThreadId; }
  function isMobile() { return window.matchMedia('(max-width: 760px)').matches; }
  function topbarMenu() {
    return threadNavigationDomain.resolveSubagentPanelPlacement({
      mobile: isMobile(), isChild: selected().isChild,
    }) === 'topbar';
  }
  function snapshot() { return parentId() ? registry?.get(parentId()) : null; }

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
    const state = snapshot();
    const children = state?.children || [];
    const readonly = selection.readOnly;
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
    if (!parent) {
      expanded = false;
      trigger.hidden = true;
      panel.remove();
      return;
    }
    const unreadCount = parent ? unreadChildren(parent).length : 0;
    const toggle = subagentDomain.subagentTogglePresentation(state, {
      isChild: readonly, unreadCount,
    });
    trigger.hidden = selection.classificationPending || !toggle.visible;
    returnButton.textContent = isMobile() ? '‹ Padre' : 'Volver a la sesión principal';
    returnButton.setAttribute('aria-label', 'Volver a la sesión principal');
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

    if (expanded && topbarMenu()) topbar.append(panel);
    else if (panel.parentElement === topbar) panel.remove();

    if (!state || state.status === 'idle') {
      content.textContent = 'Pulsa para consultar los subagentes de esta sesión.';
      return;
    }
    if (state.status === 'loading') {
      content.textContent = `Cargando subagentes… página ${Math.max(1, state.pages + 1)}`;
      return;
    }
    if (state.status === 'unavailable') {
      const message = document.createElement('p');
      message.textContent = 'Subagentes no disponibles';
      if (state.error) message.title = state.error;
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
    expanded = false;
    panel.hidden = true;
    panel.remove();
    trigger.setAttribute('aria-expanded', 'false');
    document.dispatchEvent(new Event('subagents-changed'));
  }

  trigger.addEventListener('click', () => {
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
    if (!next.isChild) knownParents.add(next.parentThreadId);
    if (previous.threadId !== next.threadId) expanded = false;
    const prefetchParent = subagentDomain.parentThreadToPrefetch(next);
    if (prefetchParent && registry && registry.get(prefetchParent).status === 'idle') {
      void announceLoaded(registry.load(prefetchParent, { onPage: render }));
    }
    render();
    if (!expanded || !topbarMenu()) panel.remove();
    document.dispatchEvent(new Event('subagents-changed'));
  }

  function handleNotification(method, params) {
    const parent = parentId();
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
    panelFor(threadId) {
      if (!expanded || topbarMenu() || threadId !== parentId()) return null;
      render();
      return panel;
    },
    refresh() {
      const parent = parentId();
      if (!parent || !registry) return Promise.resolve(null);
      return announceLoaded(registry.load(parent, { force: true, onPage: render }));
    },
    connectionChanged() {
      if (parentId() && registry) void this.refresh();
    },
  };
})();

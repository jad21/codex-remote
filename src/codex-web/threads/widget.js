// El indicador se monta antes de que la aplicación inicie su carga de conversaciones.
threadStatusDomain.mountStartupLoader({ doc: document, win: window, getState: () => typeof state === 'undefined' ? null : state });

// Expone el estado de la sesión seleccionada y alterna organización accesible.
// Mantiene las fechas completas en atributos accesibles y abrevia visualmente las de hoy.
(() => {
  function updateTime(node) {
    if (!node.matches?.('time.message-timestamp[datetime]')) return;
    threadStatusDomain.placeMessageTimestamp(node);
    const date = new Date(node.getAttribute('datetime'));
    if (Number.isNaN(date.getTime())) return;
    const text = node.closest('.message')
      ? threadStatusDomain.formatMessageTimeLabel(date)
      : threadStatusDomain.formatRecentMessageTime(date);
    if (node.textContent !== text) node.textContent = text;
  }
  function updateTree(node) {
    if (node.nodeType !== 1) return;
    updateTime(node);
    node.querySelectorAll?.('time.message-timestamp[datetime]').forEach(updateTime);
  }
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'attributes') updateTime(record.target);
      else record.addedNodes.forEach(updateTree);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['datetime'] });
  updateTree(document.body);
  // Actualiza el tiempo relativo sin modificar la fecha real ni su descripción completa.
  setInterval(() => updateTree(document.body), 60000);
  function refreshAtMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    setTimeout(() => { updateTree(document.body); refreshAtMidnight(); }, next - now + 100);
  }
  refreshAtMidnight();

  // El daemon conserva durationMs por turno; se añade solo a la última respuesta visible.
  function renderWorkedDurations() {
    if (typeof state === 'undefined' || !state.threadId || typeof cachedThread !== 'function') return;
    const thread = cachedThread(state.threadId, false)?.thread;
    if (!thread) return;
    const entries = [...state.items.values()].filter(entry => entry.threadId === state.threadId && entry.node?.isConnected);
    const durations = threadStatusDomain.completedTurnDurations(entries, thread.turns || []);
    const byEntry = new Map(durations.map(item => [item.entry, item.milliseconds]));
    for (const entry of entries) {
      if (entry.kind !== 'message' || entry.role !== 'agent') continue;
      let label = entry.node.querySelector(':scope > .message-duration');
      if (!byEntry.has(entry)) { label?.remove(); continue; }
      if (!label) {
        label = document.createElement('span');
        label.className = 'message-duration';
        entry.node.insertBefore(label, entry.timestamp?.parentElement === entry.node ? entry.timestamp : null);
      }
      label.textContent = `Trabajó durante ${threadStatusDomain.formatWorkedDuration(byEntry.get(entry))}`;
    }
  }
  setInterval(renderWorkedDurations, 2000);

  // Muestra el tiempo del turno activo aun antes de que exista una respuesta final.
  const thinking = document.getElementById('thinking-indicator');
  if (thinking) {
    const timer = document.createElement('span');
    timer.className = 'active-turn-timer';
    timer.setAttribute('role', 'timer');
    timer.setAttribute('aria-label', 'Tiempo transcurrido del turno actual');
    timer.hidden = true;
    thinking.append(timer);
    setInterval(() => {
      if (typeof state === 'undefined' || !state.threadId || typeof cachedThread !== 'function') { timer.hidden = true; return; }
      const turnId = state.activeTurns.get(state.threadId);
      const turn = cachedThread(state.threadId, false)?.thread?.turns?.find(item => item.id === turnId);
      const elapsed = threadStatusDomain.activeTurnElapsed(turn);
      timer.hidden = elapsed === null;
      if (elapsed !== null) timer.textContent = `· Trabajando ${threadStatusDomain.formatWorkedDuration(elapsed)}`;
    }, 1000);
  }
})();

const threadStatusWidget = (() => {
  let storage = null;
  try { storage = window.localStorage; } catch (error) {
    console.warn('El navegador no permite recordar la vista de conversaciones.', error);
  }
  const preference = threadStatusDomain.createThreadGroupingPreference(storage);
  const modelStatus = document.getElementById('selected-model-status');
  const sidebar = document.getElementById('sidebar-content');
  const chatButtons = [...document.querySelectorAll('#menu, #search-menu')];
  const viewControl = document.createElement('div');
  viewControl.className = 'thread-view-controls';
  viewControl.setAttribute('role', 'group');
  viewControl.setAttribute('aria-label', 'Organizar conversaciones');
  const viewButtons = new Map();
  let onViewChanged = () => {};
  for (const [mode, label] of [['folders', 'Carpetas'], ['status', 'Estado']]) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'thread-view-option';
    option.textContent = label;
    option.setAttribute('aria-pressed', String(preference.get() === mode));
    option.addEventListener('click', () => {
      preference.set(mode);
      updateMenu();
      onViewChanged(mode);
    });
    viewButtons.set(mode, option);
    viewControl.append(option);
  }
  const statusLabel = document.createElement('span');
  statusLabel.className = 'session-status-indicator';
  statusLabel.setAttribute('role', 'img');
  statusLabel.setAttribute('aria-label', 'Estado de la sesión: Desconocido');
  modelStatus.append(statusLabel);
  // El selector permanece visible junto al encabezado del menú de conversaciones.
  sidebar.prepend(viewControl);

  function updateMenu() {
    for (const [mode, option] of viewButtons) {
      option.setAttribute('aria-pressed', String(preference.get() === mode));
    }
  }
  updateMenu();
  window.addEventListener('storage', (event) => {
    if (event.key === 'codex-web-thread-grouping-mode-v1' || event.key === null) {
      preference.reload();
      updateMenu();
      onViewChanged(preference.get());
    }
  });

  return {
    update(status, options = {}) {
      const info = threadStatusDomain.headerStatusPresentation(status, options);
      statusLabel.className = `session-status-indicator status-${info.key}`;
      statusLabel.textContent = info.marker;
      statusLabel.setAttribute('aria-label', `Estado de la sesión: ${info.label}`);
      statusLabel.title = info.title;
    },
    updateOverview(entries) {
      const info = threadStatusDomain.chatOverviewPresentation(entries);
      for (const chatButton of chatButtons) {
        const marker = chatButton.querySelector('.chat-menu-status');
        chatButton.classList.toggle('chat-menu-blocked', info.key === 'blocked');
        chatButton.classList.toggle('chat-menu-running', info.key === 'running');
        chatButton.classList.toggle('chat-menu-ready', info.key === 'ready');
        chatButton.setAttribute('aria-label', info.label);
        chatButton.title = info.label;
        if (marker) {
          // El círculo CSS ya representa el estado; otro glifo duplicaría el badge.
          marker.hidden = info.key === 'none';
        }
      }
    },
    viewMode: () => preference.get(),
    onViewChanged(callback) { onViewChanged = callback; },
  };
})();

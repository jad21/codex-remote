// Renderiza avisos accesibles, temporales y navegables para transiciones reales.
const agentStatusToasts = (() => {
  let navigate = () => {};
  let storage = null;
  try { storage = window.localStorage; } catch (error) {
    console.warn('El navegador no permite persistir el estado no leído de agentes.', error);
  }
  const tracker = agentTransitions.createAgentTransitions(storage);
  const region = document.createElement('div');
  region.className = 'agent-toast-region';
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', 'Avisos de agentes');
  document.body.append(region);
  const timers = new Map();

  // Ancla el aviso bajo el encabezado visible y acompaña cambios de tamaño o vista.
  const chat = document.getElementById('chat');
  const headers = [document.querySelector('#chat > .topbar'), document.querySelector('#chat .search-topbar')].filter(Boolean);
  function positionRegion() {
    const header = headers.find((element) => element.getClientRects().length > 0);
    if (header) region.style.top = `${Math.max(0, header.getBoundingClientRect().bottom) + 8}px`;
  }
  window.addEventListener('resize', positionRegion);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(positionRegion);
    headers.forEach((header) => observer.observe(header));
  }
  if (chat && typeof MutationObserver !== 'undefined') {
    new MutationObserver(positionRegion).observe(chat, { attributes: true, attributeFilter: ['class'] });
  }
  positionRegion();

  function renderUnread() {
    document.dispatchEvent(new Event('agent-unread-changed'));
  }
  function show(notices) {
    positionRegion();
    for (const notice of notices) {
      const previous = [...region.children].find((node) => node.dataset.threadId === notice.threadId);
      previous?.remove();
      if (timers.has(notice.threadId)) window.clearTimeout(timers.get(notice.threadId));
      const card = document.createElement('div');
      card.className = `agent-toast agent-toast-${notice.kind}`;
      card.dataset.threadId = notice.threadId;
      let pointerStart = null;
      card.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }, { passive: true });
      card.addEventListener('pointerup', (event) => {
        if (!pointerStart || pointerStart.id !== event.pointerId) return;
        const start = pointerStart;
        pointerStart = null;
        if (!agentDismiss.shouldDismissToastGesture(start.x, start.y, event.clientX, event.clientY)) return;
        event.preventDefault();
        event.stopPropagation();
        card.remove();
        window.clearTimeout(timers.get(notice.threadId));
        timers.delete(notice.threadId);
      });
      card.addEventListener('pointercancel', () => { pointerStart = null; }, { passive: true });
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'agent-toast-open';
      open.textContent = `${notice.kind === 'waiting' ? 'Esperando respuesta' : 'Agente terminado'} · ${notice.title}`;
      open.addEventListener('click', () => {
        tracker.read(notice.threadId);
        renderUnread();
        card.remove();
        window.clearTimeout(timers.get(notice.threadId));
        timers.delete(notice.threadId);
        navigate(notice.threadId);
      });
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'agent-toast-dismiss';
      dismiss.setAttribute('aria-label', `Cerrar aviso: ${notice.title}`);
      dismiss.textContent = '×';
      dismiss.addEventListener('click', () => {
        card.remove();
        window.clearTimeout(timers.get(notice.threadId));
        timers.delete(notice.threadId);
      });
      card.append(open, dismiss);
      region.append(card);
      timers.set(notice.threadId, window.setTimeout(() => {
        card.remove();
        timers.delete(notice.threadId);
      }, 7000));
    }
  }
  return {
    setNavigate(callback) { navigate = callback; },
    observe(threads, options) {
      show(tracker.observe(threads, options));
      renderUnread();
    },
    resetBaseline() { tracker.resetBaseline(); },
    completed(threadId, turnId, status, title, visible, parentThreadId = null) {
      const result = tracker.completed(threadId, turnId, status, title, visible, parentThreadId);
      show(result);
      renderUnread();
    },
    turnStarted(threadId) { tracker.turnStarted(threadId); },
    rename(threadId, title) {
      const card = [...region.children].find((node) => node.dataset.threadId === threadId);
      if (!card) return false;
      const label = card.classList.contains('agent-toast-waiting') ? 'Esperando respuesta' : 'Agente terminado';
      const open = card.querySelector('.agent-toast-open');
      const dismiss = card.querySelector('.agent-toast-dismiss');
      if (open) open.textContent = `${label} · ${title}`;
      if (dismiss) dismiss.setAttribute('aria-label', `Cerrar aviso: ${title}`);
      return true;
    },
    read(threadId) { tracker.read(threadId); renderUnread(); },
    isUnread: (threadId) => tracker.isUnread(threadId),
    unreadChildren: (parentThreadId) => tracker.unreadChildren(parentThreadId),
  };
})();

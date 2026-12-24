// Muestra el contexto y el estado comunicado por el daemon sin reconstruir el historial.
const contextWidget = (() => {
  let storage = null;
  try { storage = globalThis.localStorage; } catch {}
  const store = contextDomain.createContextStore(storage);
  let selected = null;
  let limits = [];
  let accountInfo = [];
  const container = document.createElement('div');
  container.className = 'context-indicator';
  container.setAttribute('aria-label', 'Contexto de la sesión');
  const label = document.createElement('span');
  const progress = document.createElement('button');
  progress.type = 'button';
  progress.className = 'context-progress-toggle';
  progress.setAttribute('aria-haspopup', 'dialog');
  container.append(label, progress);
  document.getElementById('selected-model-status').append(container);

  const settingsBody = document.querySelector('#settings-dialog .preferences-body');
  const dialog = document.createElement('dialog');
  dialog.className = 'preferences-dialog status-dialog';
  dialog.setAttribute('aria-labelledby', 'account-status-title');
  const header = document.createElement('header');
  header.className = 'preferences-header';
  const title = document.createElement('h2');
  title.id = 'account-status-title';
  title.textContent = 'Estatus';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'preferences-close';
  close.setAttribute('aria-label', 'Cerrar estatus');
  close.textContent = '×';
  close.addEventListener('click', () => dialog.close());
  header.append(title, close);
  const body = document.createElement('div');
  body.className = 'preferences-body status-body';
  dialog.append(header, body);
  document.body.append(dialog);
  let statusButton = null;

  // Ambas entradas abren el mismo estado real, aun sin límites de cuenta disponibles.
  function openStatus() {
    renderStatus();
    if (!dialog.open) dialog.showModal();
  }
  progress.addEventListener('click', openStatus);

  // El modal conserva únicamente datos devueltos y una barra por ventana conocida.
  function renderStatus() {
    body.replaceChildren();
    const context = selected ? store.get(selected) : null;
    const contextHeading = document.createElement('h3');
    contextHeading.textContent = 'Contexto de la sesión';
    body.append(contextHeading);
    const contextText = document.createElement('p');
    contextText.textContent = context
      ? `${context.remaining}% disponible · ${context.used.toLocaleString()} / ${context.window.toLocaleString()} tokens usados${store.isRestored(selected) ? ' · último dato recibido' : ''}`
      : 'No disponible';
    body.append(contextText);
    if (context) {
      const bar = document.createElement('progress');
      bar.max = 100;
      bar.value = context.remaining;
      bar.setAttribute('aria-label', 'Contexto disponible de la sesión');
      body.append(bar);
    }
    const limitsHeading = document.createElement('h3');
    limitsHeading.textContent = 'Límites de la cuenta';
    body.append(limitsHeading);
    for (const limit of limits) {
      const section = document.createElement('section');
      section.className = 'status-limit';
      const caption = document.createElement('strong');
      caption.textContent = limit.name;
      const meter = document.createElement('progress');
      meter.max = 100;
      meter.value = limit.used;
      meter.setAttribute('aria-label', `${limit.name}: porcentaje usado`);
      const detail = document.createElement('p');
      const duration = limit.minutes ? ` · duración: ${limit.minutes} min` : '';
      const reset = limit.resetsAt ? ` · reinicia: ${new Date(limit.resetsAt * 1000).toLocaleString()}` : '';
      detail.textContent = `${limit.used}% usado · ${Math.max(0, 100 - limit.used)}% disponible${duration}${reset}`;
      section.append(caption, meter, detail);
      body.append(section);
    }
    if (accountInfo.length) {
      const more = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Información adicional';
      const list = document.createElement('dl');
      for (const item of accountInfo) {
        const name = document.createElement('dt');
        name.textContent = item.path;
        const value = document.createElement('dd');
        value.textContent = typeof item.value === 'boolean' ? (item.value ? 'Sí' : 'No') : String(item.value);
        list.append(name, value);
      }
      more.append(summary, list);
      body.append(more);
    }
  }

  // La opción de ajustes solo existe cuando el daemon devuelve ventanas válidas.
  function renderLimits() {
    if (!limits.length) {
      statusButton?.remove();
      statusButton = null;
      if (dialog.open) dialog.close();
      return;
    }
    if (!statusButton) {
      statusButton = document.createElement('button');
      statusButton.type = 'button';
      statusButton.className = 'account-status-toggle';
      statusButton.textContent = 'Estatus';
      statusButton.setAttribute('aria-haspopup', 'dialog');
      statusButton.addEventListener('click', openStatus);
      settingsBody.prepend(statusButton);
    }
    if (dialog.open) renderStatus();
  }

  function render() {
    const value = selected ? store.get(selected) : null;
    const presentation = contextDomain.contextIndicatorPresentation(value, selected && store.isRestored(selected));
    label.textContent = presentation.description;
    // El anillo neutro no atribuye un porcentaje cuando el daemon aún no lo comunica.
    progress.hidden = false;
    progress.setAttribute('data-context-state', presentation.available ? 'available' : 'unavailable');
    progress.style.setProperty('--context-percent', `${presentation.available ? presentation.value : 0}%`);
    progress.setAttribute('aria-label', `${presentation.ariaLabel}. Abrir estatus`);
    container.title = presentation.description;
    if (dialog.open) renderStatus();
  }
  render();
  return {
    select(threadId) { selected = threadId; render(); },
    accountLimits(result) {
      limits = contextDomain.accountLimits(result);
      accountInfo = contextDomain.accountDetails(result);
      renderLimits();
    },
    handleNotification(method, params) {
      if (method === 'account/updated') { limits = []; accountInfo = []; renderLimits(); }
      if (method === 'thread/tokenUsage/updated' && typeof params.threadId === 'string') {
        store.update(params.threadId, params.tokenUsage);
        if (params.threadId === selected) render();
      }
      if (method === 'item/completed' && params.item?.type === 'contextCompaction' && params.threadId) {
        store.clear(params.threadId);
        if (params.threadId === selected) render();
      }
    },
  };
})();

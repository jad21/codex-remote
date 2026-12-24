// Expone el estado de la sesión seleccionada y alterna organización accesible.
const threadStatusWidget = (() => {
  let storage = null;
  try { storage = window.localStorage; } catch (error) {
    console.warn('El navegador no permite recordar la vista de conversaciones.', error);
  }
  const preference = threadStatusDomain.createThreadGroupingPreference(storage);
  const modelStatus = document.getElementById('selected-model-status');
  const sidebar = document.getElementById('sidebar-content');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'thread-view-toggle';
  button.setAttribute('aria-haspopup', 'true');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', 'Organizar conversaciones. Vista actual: por carpetas.');
  button.textContent = 'Vista: carpetas';
  const menu = document.createElement('div');
  menu.className = 'thread-view-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'Organizar conversaciones');
  const viewButtons = new Map();
  let onViewChanged = () => {};
  for (const [mode, label] of [['folders', 'Por carpetas'], ['status', 'Por estado']]) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'thread-view-option';
    option.textContent = label;
    option.setAttribute('aria-pressed', String(preference.get() === mode));
    option.addEventListener('click', () => {
      preference.set(mode);
      updateMenu();
      onViewChanged(mode);
      closeMenu();
      button.focus();
    });
    viewButtons.set(mode, option);
    menu.append(option);
  }
  const statusLabel = document.createElement('span');
  statusLabel.className = 'session-status-indicator';
  statusLabel.setAttribute('role', 'img');
  statusLabel.setAttribute('aria-label', 'Estado de la sesión: Desconocido');
  modelStatus.append(statusLabel);
  const viewControl = document.createElement('div');
  viewControl.className = 'thread-view-controls';
  viewControl.append(button, menu);
  sidebar.append(viewControl);

  function closeMenu() {
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  function updateMenu() {
    for (const [mode, option] of viewButtons) {
      option.setAttribute('aria-pressed', String(preference.get() === mode));
    }
    const modeLabel = preference.get() === 'status' ? 'estado' : 'carpetas';
    button.textContent = `Vista: ${modeLabel}`;
    button.setAttribute('aria-label', `Organizar conversaciones. Vista actual: por ${modeLabel}.`);
  }
  updateMenu();
  button.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    button.setAttribute('aria-expanded', String(!menu.hidden));
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { closeMenu(); button.focus(); }
  });
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target) && event.target !== button) closeMenu();
  });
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
    viewMode: () => preference.get(),
    onViewChanged(callback) { onViewChanged = callback; },
  };
})();

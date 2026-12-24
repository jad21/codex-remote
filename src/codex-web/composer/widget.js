// Conserva el escritor y sus borradores mientras el control solo cambia su visibilidad.
(() => {
  const composer = document.getElementById('composer');
  const toggle = document.getElementById('composer-fold-toggle');
  if (!composer || !toggle) return;
  const modelStatus = document.getElementById('selected-model-status');
  const slot = document.createElement('span');
  slot.className = 'composer-fold-slot';
  slot.append(toggle);
  const contextIndicator = modelStatus.querySelector('.context-indicator');
  modelStatus.insertBefore(slot, contextIndicator || null);
  function setExpanded(expanded) {
    composer.classList.toggle('composer-collapsed', !expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    const label = expanded ? 'Ocultar escritor' : 'Mostrar escritor';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }
  toggle.addEventListener('click', () => {
    setExpanded(toggle.getAttribute('aria-expanded') !== 'true');
  });
  toggle.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'false') {
      setExpanded(true);
      toggle.focus();
    }
  });
})();

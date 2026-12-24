// Ofrece búsqueda local de skills y las inserta como marcador en el borrador.
function createSkillPicker({ listSkills, getCwd, prompt, cwdInput }) {
  let skills = [];
  let requestId = 0;
  let mounted = false;
  const wrapper = document.createElement('div');
  wrapper.className = 'skill-picker';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'skills-toggle';
  button.setAttribute('aria-label', 'Skills');
  button.title = 'Skills';
  // El icono complementa el texto accesible sin cambiar el comportamiento del selector.
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  icon.innerHTML = '<path d="m12 3 1.8 5.7L19.5 10l-5.7 1.8L12 17.5l-1.8-5.7L4.5 10l5.7-1.3L12 3Zm6 12 .8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8L18 15Z"></path>';
  const label = document.createElement('span');
  label.textContent = 'Skills';
  button.append(icon, label);
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'available-skills-panel');
  const panel = document.createElement('div');
  panel.id = 'available-skills-panel';
  panel.className = 'skills-panel';
  panel.hidden = true;
  const query = document.createElement('input');
  query.type = 'search';
  query.placeholder = 'Filtrar skills…';
  query.setAttribute('aria-label', 'Filtrar skills por nombre o descripción');
  const heading = document.createElement('div');
  heading.className = 'skills-panel-header';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'skills-close';
  closeButton.setAttribute('aria-label', 'Cerrar Skills');
  closeButton.title = 'Cerrar';
  closeButton.textContent = '×';
  heading.append(query, closeButton);
  const results = document.createElement('ul');
  results.className = 'skills-results';
  results.setAttribute('aria-label', 'Skills disponibles');
  const status = document.createElement('span');
  status.className = 'skills-status';
  status.setAttribute('role', 'status');
  panel.append(heading, results, status);
  wrapper.append(button, panel);

  // Permite cerrar sin retraso y devuelve el foco solo cuando el cierre fue explícito.
  function closePanel(returnFocus = false) {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  }
  closeButton.addEventListener('click', () => closePanel(true));

  let filteredSkills = [];
  let resultButtons = [];
  // Inserta el marcador directamente en la selección existente del borrador.
  function insertSkill(selected) {
    try {
      const result = skillCatalog.insertSkillMarker(prompt.value, prompt.selectionStart, prompt.selectionEnd, selected.name);
      prompt.value = result.value;
      prompt.setSelectionRange(result.start, result.end);
      prompt.dispatchEvent(new Event('input', { bubbles: true }));
      closePanel();
      prompt.focus();
    } catch (_) { status.textContent = 'No se pudo insertar esta skill.'; }
  }

  function renderOptions() {
    filteredSkills = skillCatalog.filterSkills(skills, query.value);
    resultButtons = [];
    results.replaceChildren();
    if (!filteredSkills.length) {
      status.textContent = skills.length ? 'Sin coincidencias.' : 'No hay skills disponibles.';
      return;
    }
    for (const [index, skill] of filteredSkills.entries()) {
      const item = document.createElement('li');
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'skills-result';
      const name = document.createElement('strong');
      name.textContent = skill.displayName && skill.displayName !== skill.name
        ? `${skill.displayName} · $${skill.name}` : `$${skill.name}`;
      const description = document.createElement('span');
      description.textContent = skill.description || 'Sin descripción';
      option.title = skill.description;
      option.append(name, description);
      option.addEventListener('click', () => insertSkill(skill));
      option.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          resultButtons[Math.max(0, Math.min(resultButtons.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
        }
      });
      resultButtons.push(option);
      item.append(option);
      results.append(item);
    }
    status.textContent = `${filteredSkills.length} skills disponibles`;
  }

  async function load() {
    const id = ++requestId;
    const cwd = getCwd();
    skills = [];
    renderOptions();
    status.textContent = 'Cargando skills…';
    try {
      const result = await listSkills(cwd);
      if (id !== requestId || cwd !== getCwd()) return;
      skills = skillCatalog.skillsForCwd(result, cwd);
      renderOptions();
    } catch {
      if (id !== requestId) return;
      renderOptions();
      status.textContent = 'No se pudieron cargar las skills';
    }
  }

  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) { void load(); query.focus(); }
  });
  // El toque externo cierra el menú sin interferir con la acción ni el foco del destino.
  document.addEventListener('pointerdown', (event) => {
    if (!panel.hidden && !wrapper.contains(event.target)) {
      closePanel();
    }
  });
  query.addEventListener('input', renderOptions);
  query.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' && resultButtons.length) { event.preventDefault(); resultButtons[0].focus(); }
    if (event.key === 'Enter' && filteredSkills.length) { event.preventDefault(); insertSkill(filteredSkills[0]); }
  });
  wrapper.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      closePanel(true);
    }
  });
  // Cambios de hilo o carpeta invalidan resultados y vuelven a consultar el cwd actual.
  cwdInput?.addEventListener('change', () => { if (!panel.hidden) void load(); });
  return {
    mount(parent) {
      if (!mounted) {
        // Mantiene el selector junto al contexto sin añadir filas al escritor.
        const modelStatus = document.getElementById('selected-model-status');
        if (modelStatus) {
          modelStatus.insertBefore(wrapper, modelStatus.querySelector('.context-indicator'));
          const attachment = modelStatus.querySelector('.file-picker');
          if (attachment) wrapper.after(attachment);
        }
        else parent.prepend(wrapper);
        mounted = true;
      }
      return wrapper;
    },
    refresh() { if (!panel.hidden) void load(); },
  };
}

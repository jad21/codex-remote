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
  const select = document.createElement('select');
  select.size = 5;
  select.setAttribute('aria-label', 'Skills disponibles');
  const status = document.createElement('span');
  status.className = 'skills-status';
  status.setAttribute('role', 'status');
  const insert = document.createElement('button');
  insert.type = 'button';
  insert.textContent = 'Insertar';
  insert.disabled = true;
  panel.append(query, select, status, insert);
  wrapper.append(button, panel);

  function renderOptions() {
    const filtered = skillCatalog.filterSkills(skills, query.value);
    select.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('option');
      empty.value = '';
      empty.textContent = skills.length ? 'Sin coincidencias' : 'No hay skills disponibles';
      select.append(empty);
      select.disabled = true;
      insert.disabled = true;
      return;
    }
    for (const skill of filtered) {
      const option = document.createElement('option');
      option.value = skill.name;
      option.textContent = skill.displayName && skill.displayName !== skill.name
        ? `${skill.displayName} · $${skill.name}` : `$${skill.name}`;
      option.title = skill.description;
      select.append(option);
    }
    select.disabled = false;
    insert.disabled = false;
  }

  async function load() {
    const id = ++requestId;
    const cwd = getCwd();
    skills = [];
    status.textContent = 'Cargando skills…';
    renderOptions();
    try {
      const result = await listSkills(cwd);
      if (id !== requestId || cwd !== getCwd()) return;
      skills = skillCatalog.skillsForCwd(result, cwd);
      status.textContent = skills.length ? `${skills.length} skills disponibles` : 'No hay skills habilitadas para esta carpeta';
      renderOptions();
    } catch {
      if (id !== requestId) return;
      status.textContent = 'No se pudieron cargar las skills';
      renderOptions();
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
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  });
  query.addEventListener('input', renderOptions);
  select.addEventListener('change', () => { insert.disabled = !select.value; });
  insert.addEventListener('click', () => {
    const selected = skills.find((skill) => skill.name === select.value);
    if (!selected) return;
    const result = skillCatalog.insertSkillMarker(prompt.value, prompt.selectionStart, prompt.selectionEnd, selected.name);
    prompt.value = result.value;
    prompt.setSelectionRange(result.start, result.end);
    prompt.dispatchEvent(new Event('input', { bubbles: true }));
    prompt.focus();
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  });
  wrapper.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      button.focus();
    }
  });
  // Cambios de hilo o carpeta invalidan resultados y vuelven a consultar el cwd actual.
  cwdInput?.addEventListener('change', () => { if (!panel.hidden) void load(); });
  return {
    mount(parent) {
      if (!mounted) {
        // Mantiene el selector junto al contexto sin añadir filas al escritor.
        const modelStatus = document.getElementById('selected-model-status');
        if (modelStatus) modelStatus.insertBefore(wrapper, modelStatus.querySelector('.context-indicator'));
        else parent.prepend(wrapper);
        mounted = true;
      }
      return wrapper;
    },
    refresh() { if (!panel.hidden) void load(); },
  };
}

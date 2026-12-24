// Objetivo: renderizar nombres de subagentes como controles hermanos de summary para evitar controles anidados.
function appendConfirmedTargets({ activity, action, targets, document, onOpen }) {
  if (!activity || !document || !Array.isArray(targets) || !targets.some((target) => target?.id)) return false;
  const summary = activity.querySelector(':scope > summary');
  const title = summary?.querySelector('.activity-title');
  if (!summary || !title) return false;
  activity.querySelector(':scope > .collab-activity-targets')?.remove();
  title.textContent = `${action} · `;
  const group = document.createElement('span');
  group.className = 'collab-activity-targets';
  targets.forEach((target, index) => {
    if (index) group.append(document.createTextNode(', '));
    const name = typeof target?.name === 'string' && target.name ? target.name : 'Subagente';
    if (target?.id) {
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'collab-agent-link';
      link.textContent = name;
      link.setAttribute('aria-label', `Abrir conversación de ${name}, solo lectura`);
      link.addEventListener('click', (event) => {
        event.stopPropagation();
        onOpen(target.id);
      });
      group.append(link);
    } else {
      group.append(document.createTextNode(name));
    }
  });
  summary.after(group);
  return true;
}

// Muestra una actividad compacta sin interpolar HTML recibido del daemon.
function renderCompactTool(activity, presentation, document) {
  const summary = activity?.querySelector(':scope > summary');
  const title = summary?.querySelector('.activity-title');
  const body = activity?.querySelector(':scope > pre');
  if (!summary || !title || !body) return;
  activity.classList.add('compact-tool');
  for (const old of summary.querySelectorAll?.('.compact-tool-extra') || []) old.remove();
  if (presentation.kind === 'command') {
    activity.dataset.status = presentation.state;
    title.setAttribute('aria-label', `${presentation.title}. ${presentation.label}`);
    const marker = document.createElement('span');
    marker.className = 'compact-tool-extra tool-state';
    marker.setAttribute('aria-hidden', 'true');
    summary.prepend?.(marker);
    if (presentation.preview) {
      const preview = document.createElement('span');
      preview.className = 'compact-tool-extra tool-preview';
      preview.setAttribute('tabindex', '0');
      preview.setAttribute('role', 'region');
      preview.setAttribute('aria-label', 'Vista previa del comando; desplazamiento horizontal');
      preview.textContent = presentation.preview;
      summary.append(preview);
    }
  } else {
    activity.classList.add('compact-diff');
    activity.dataset.status = '';
    body.replaceChildren();
    const preview = document.createElement('span');
    preview.className = 'compact-tool-extra tool-diff-preview';
    preview.setAttribute('tabindex', '0');
    preview.setAttribute('role', 'region');
    preview.setAttribute('aria-label', 'Vista previa de cambios; desplazamiento horizontal');
    body.setAttribute('tabindex', '0');
    body.setAttribute('role', 'region');
    body.setAttribute('aria-label', 'Detalle de cambios; desplazamiento horizontal');
    let previewLines = 0;
    for (const file of presentation.files) {
      const heading = document.createElement('span');
      heading.className = 'diff-file';
      heading.textContent = file.path;
      body.append(heading);
      if (previewLines < 4) {
        const previewHeading = document.createElement('span');
        previewHeading.className = 'diff-file';
        previewHeading.textContent = file.path;
        preview.append(previewHeading);
      }
      for (const line of file.lines) {
        const element = document.createElement('span');
        element.className = `diff-${line.kind}`;
        element.textContent = line.text;
        body.append(element);
        if (previewLines < 4) {
          const copy = document.createElement('span');
          copy.className = `diff-${line.kind}`;
          copy.textContent = line.text;
          preview.append(copy);
          previewLines++;
        }
      }
    }
    if (presentation.files.length) summary.append(preview);
    body.hidden = !presentation.files.length;
  }
  if (presentation.kind === 'command') {
    body.setAttribute('tabindex', '0');
    body.setAttribute('role', 'region');
    body.setAttribute('aria-label', 'Detalle del comando; desplazamiento horizontal');
  }
  const toggle = document.createElement('span');
  toggle.className = 'compact-tool-extra tool-details-label';
  toggle.textContent = 'Show details';
  summary.append(toggle);
}

const threadActivityDOM = { appendConfirmedTargets, renderCompactTool };
if (typeof module !== 'undefined') module.exports = threadActivityDOM;
if (typeof globalThis !== 'undefined') globalThis.CodexThreadActivityDOM = threadActivityDOM;

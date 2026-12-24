// Recupera el evento ya cacheado sin modificar el historial ni la sesión.
function cachedActivityItem(activity) {
  const entry = typeof state !== 'undefined' ? [...state.items.values()].find((item) => item.node === activity) : null;
  const thread = entry && typeof cachedThread === 'function' ? cachedThread(entry.threadId, false)?.thread : null;
  const turn = thread?.turns?.find((item) => item.id === entry?.turnId);
  const item = turn?.items?.find((candidate) => String(candidate.id) === entry?.itemId);
  return { entry, item };
}

// Ofrece diagnóstico de identidad sin publicar prompts ni variables en el detalle.
function setAgentDiagnostic(activity, enabled) {
  const summary = activity.querySelector(':scope > summary');
  const body = activity.querySelector(':scope > pre');
  if (!summary || !body) return;
  if (!enabled) {
    if (activity.dataset.agentDiagnostic) activity.open = true;
    delete activity.dataset.agentDiagnostic;
    return;
  }
  if (!activity.dataset.agentDiagnostic) {
    activity.dataset.agentDiagnostic = 'true';
    activity.dataset.diagnosticOpen = 'false';
    if (!activity.dataset.diagnosticBound) {
      activity.dataset.diagnosticBound = 'true';
      summary.addEventListener('click', () => { activity.dataset.diagnosticOpen = String(!activity.open); });
    }
  }
  activity.open = activity.dataset.diagnosticOpen === 'true';
  const { item } = cachedActivityItem(activity);
  const diagnostic = typeof threadActivityDomain !== 'undefined' ? threadActivityDomain.agentActivityDiagnostic(item) : { detalle: 'No disponible' };
  body.textContent = JSON.stringify(diagnostic, null, 2);
}

// Consulta IDs explícitos y enlaza solo sesiones cuya filiación confirme el daemon.
function resolveActivityTargets({ activity, action, document, onOpen }) {
  if (typeof rpc !== 'function' || typeof threadActivityDomain === 'undefined') return;
  const { entry, item } = cachedActivityItem(activity);
  const ids = threadActivityDomain.threadActivityPresentation(item)?.targetIds || [];
  if (!entry?.threadId || !ids.length) return;
  const key = `${entry.threadId}:${ids.join(',')}`;
  if (activity.dataset.identityLookup === key) return;
  activity.dataset.identityLookup = key;
  Promise.allSettled(ids.map((id) => threadActivityDomain.resolveConfirmedAgent(entry.threadId, id,
    (threadId) => rpc('thread/read', { threadId, includeTurns: false })))).then((found) => {
    if (!activity.isConnected || activity.dataset.identityLookup !== key) return;
    const targets = found.flatMap((result) => result.status === 'fulfilled' && result.value ? [result.value] : []);
    if (found.some((result) => result.status === 'rejected')) activity.title = 'No se pudieron consultar todas las identidades de subagentes.';
    if (targets.length) appendConfirmedTargets({ activity, action, targets, document, onOpen });
  });
}

// Objetivo: renderizar nombres de subagentes como controles hermanos de summary para evitar controles anidados.
function appendConfirmedTargets({ activity, action, targets, document, onOpen }) {
  if (!activity || !document || !Array.isArray(targets)) return false;
  const summary = activity.querySelector(':scope > summary');
  const title = summary?.querySelector('.activity-title');
  if (!summary || !title) return false;
  const unknown = !targets.some((target) => typeof target?.name === 'string' && target.name.trim() && target.name !== 'Subagente');
  setAgentDiagnostic(activity, unknown);
  if (unknown) resolveActivityTargets({ activity, action, document, onOpen });
  if (action === 'Esperando subagentes' && !targets.some((target) => target?.id)) {
    // La lista es contexto actual: el daemon no identifica a quién esperaba ese evento.
    activity.dataset.unattributedWait = 'true';
    const entry = typeof state !== 'undefined' ? [...state.items.values()].find((item) => item.node === activity) : null;
    const children = typeof threadSubagentsWidget !== 'undefined' ? threadSubagentsWidget.threads() : [];
    targets = typeof threadActivityDomain !== 'undefined' ? threadActivityDomain.availableWaitTargets(entry?.threadId, children) : [];
    if (!targets.length) {
      activity.querySelector(':scope > .collab-activity-targets')?.remove();
      title.textContent = 'Esperando subagentes · destinatario no informado';
      return false;
    }
    action = 'Esperando subagentes (destino no informado) · Agentes de la sesión';
  } else {
    delete activity.dataset.unattributedWait;
  }
  if (!targets.some((target) => target?.id)) return false;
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
if (typeof document !== 'undefined') {
  // Actualiza los enlaces cuando llegan o cambian las relaciones confirmadas del daemon.
  document.addEventListener('subagents-changed', () => {
    for (const activity of document.querySelectorAll('.collab-activity[data-unattributed-wait="true"]')) {
      appendConfirmedTargets({ activity, action: 'Esperando subagentes', targets: [], document,
        onOpen: (id) => { void openThread(id); } });
    }
  });
}

// Objetivo: ofrecer la implementación del plan formal vigente sin consumir el borrador del compositor.
function createPlanImplementWidget({ messages, getThreadId, getThread, getPlanEntries, isReadOnly, isBusy, isReady, rpc, ensureDefaultMode, submitPrompt, showNotice }) {
  const root = document.createElement('section');
  root.className = 'plan-implementation-shortcut';
  root.hidden = true;
  root.setAttribute('aria-label', 'Implementación del plan');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plan-implementation-button';
  button.setAttribute('aria-label', 'Implementar el plan propuesto');
  button.title = 'Cambiar a modo normal e implementar el plan propuesto';
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  icon.innerHTML = '<path d="M5 12h13M13 6l6 6-6 6"/><path d="M4 5v14"/>';
  const label = document.createElement('span');
  label.textContent = 'Implementar plan';
  button.append(icon, label);
  const status = document.createElement('span');
  status.className = 'plan-implementation-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const compactAndImplement = button.cloneNode(true);
  compactAndImplement.setAttribute('aria-label', 'Compactar e implementar el plan propuesto');
  compactAndImplement.title = 'Compactar el contexto y después implementar el plan';
  compactAndImplement.querySelector('span').textContent = 'Compactar e implementar';
  compactAndImplement.hidden = !rpc;
  const compactButton = document.createElement('button');
  compactButton.type = 'button';
  compactButton.className = 'plan-implementation-button compact-context-button';
  compactButton.setAttribute('aria-label', 'Compactar contexto');
  const compactIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  compactIcon.setAttribute('viewBox', '0 0 24 24');
  compactIcon.setAttribute('aria-hidden', 'true');
  compactIcon.innerHTML = '<path d="M4 7h16M7 12h10M10 17h4"/>';
  compactButton.append(compactIcon);
  const coordinator = rpc ? globalThis.CodexImplementPlan.createCompactionCoordinator(rpc, { getThread }) : null;
  root.append(button);
  if (rpc) root.append(compactAndImplement);
  root.append(status);
  let running = false;

  function latestPlan() {
    if (messages.dataset.threadId !== String(getThreadId())) return null;
    const entries = getPlanEntries ? getPlanEntries() : [...messages.querySelectorAll('.message')].map((entry) => ({
      role: entry.classList.contains('agent') ? 'assistant' : entry.classList.contains('user') ? 'user' : 'other',
      content: entry.querySelector('.body')?.innerHTML || '',
    }));
    return globalThis.CodexImplementPlan.latestCompletePlan(entries);
  }

  function refresh() {
    const ready = Boolean(getThreadId() && latestPlan());
    const readOnly = Boolean(isReadOnly?.());
    root.hidden = !ready || readOnly;
    button.disabled = running || Boolean(isBusy?.()) || readOnly;
    compactAndImplement.disabled = button.disabled || Boolean(coordinator?.isBusy(getThreadId())) || isReady?.() === false;
    compactButton.disabled = running || Boolean(isBusy?.()) || Boolean(coordinator?.isBusy(getThreadId())) || readOnly || !getThreadId() || isReady?.() === false;
    compactButton.title = coordinator?.isBusy(getThreadId()) && !running
      ? 'Resultado de compactación incierto; verifica el estado de la sesión.' : 'Compactar el contexto de la sesión';
    if (running) status.textContent = 'Preparando el cambio a modo normal…';
    else if (ready && button.disabled) status.textContent = 'Espera a que termine el turno actual para implementar el plan.';
    else status.textContent = '';
    return ready && !readOnly;
  }

  async function implement(compact = false) {
    const authorizedPlan = latestPlan();
    if (!authorizedPlan || !refresh() || running) return false;
    const threadId = getThreadId();
    running = true;
    refresh();
    try {
      if (compact) {
        if (!coordinator) return false;
        status.textContent = 'Compactando el contexto…';
        await coordinator.start(threadId);
        const afterCompact = latestPlan();
        if (getThreadId() !== threadId || isReadOnly?.() || !afterCompact || JSON.stringify(afterCompact) !== JSON.stringify(authorizedPlan)) {
          showNotice?.('Compactación finalizada, pero el plan o la sesión cambiaron; no se envió la implementación.');
          return false;
        }
      }
      const changed = await ensureDefaultMode(threadId);
      if (changed !== true) {
        showNotice?.('No se envió la instrucción: no se confirmó el modo normal. El plan y el borrador siguen intactos.');
        return false;
      }
      const currentPlan = latestPlan();
      if (getThreadId() !== threadId || isReadOnly?.() || isBusy?.()
        || !currentPlan || JSON.stringify(currentPlan) !== JSON.stringify(authorizedPlan)) {
        showNotice?.('El modo normal se confirmó, pero no se envió la instrucción porque el hilo cambió, el plan dejó de estar listo o el turno se activó.');
        return false;
      }
      const text = compact ? `Implement the plan.\n\n${authorizedPlan.text}` : 'Implement the plan.';
      const sent = await submitPrompt({ text, preserveComposerDraft: true });
      if (sent !== true) {
        showNotice?.('El modo normal se confirmó, pero no se confirmó el envío. Revisa el hilo antes de reintentar; el borrador sigue intacto.');
        return false;
      }
      return true;
    } catch (error) {
      showNotice?.(`No se pudo confirmar la implementación: ${error?.message || 'error desconocido'}. Verifica el modo y el estado de la sesión; el borrador sigue intacto.`);
      return false;
    } finally {
      running = false;
      refresh();
    }
  }

  button.addEventListener('click', () => { void implement(); });
  compactAndImplement.addEventListener('click', () => { void implement(true); });
  compactButton.addEventListener('click', async () => {
    if (!coordinator || compactButton.disabled) return;
    if (!window.confirm('¿Compactar el contexto de esta sesión?')) return;
    if (compactButton.disabled) return;
    running = true; refresh();
    try { await coordinator.start(getThreadId()); showNotice?.('Compactación completada.'); }
    catch (error) { showNotice?.(`No se confirmó la compactación: ${error?.message || 'error desconocido'}.`); }
    finally { running = false; refresh(); }
  });
  const observer = new MutationObserver(refresh);
  observer.observe(messages, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-thread-id'] });
  function reconcile() {
    const threadId = getThreadId();
    if (!coordinator || !threadId || isReady?.() === false || !coordinator.isBusy(threadId) || running) return;
    void coordinator.reconcile(threadId).then(recovered => {
      if (recovered) showNotice?.('Se confirmó la compactación pendiente; ya puedes continuar.');
      refresh();
    }).catch(() => refresh());
  }
  document.addEventListener('conversation-selection-changed', () => queueMicrotask(() => { refresh(); reconcile(); }));
  return {
    mount(parent) { parent.append(root); refresh(); reconcile(); return root; },
    mountCompact(parent) { const attachment = parent?.querySelector('.file-picker'); if (attachment && coordinator) attachment.after(compactButton); refresh(); },
    handleNotification(method, params) { coordinator?.notify(method, params); if (method === 'codex-web/connected') reconcile(); },
    refresh,
    implement,
    dispose() { observer.disconnect(); },
  };
}
if (typeof globalThis !== 'undefined') globalThis.createPlanImplementWidget = createPlanImplementWidget;

// Objetivo: mostrar comandos activos junto a la cola sin confundir la interrupción del turno con una detención individual.
function createSessionProcessesWidget({ rpc, getThreadId, getThread, isReady, isReadOnly, showNotice = () => {} }) {
  const region = document.createElement('section');
  region.className = 'message-queue session-processes-region';
  region.setAttribute('aria-label', 'Procesos activos de la sesión');
  region.hidden = true;
  const list = document.createElement('div');
  list.className = 'message-queue-list';
  region.append(list);
  const dialog = document.createElement('dialog');
  dialog.className = 'session-processes-dialog';
  dialog.setAttribute('aria-label', 'Log del proceso');
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'session-processes-close';
  close.setAttribute('aria-label', 'Cerrar log'); close.textContent = '×';
  close.addEventListener('click', () => dialog.close());
  const command = document.createElement('code');
  command.className = 'session-process-command';
  const output = document.createElement('pre');
  output.className = 'session-process-output';
  dialog.append(close, command, output);
  document.body.append(dialog);
  const stopping = new Set();
  let selected = null;
  let refreshScheduled = false;
  function processes() { return getThreadId() ? globalThis.CodexSessionProcesses.activeCommandProcesses(getThread()) : []; }
  function action(label, path) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'message-queue-action';
    button.setAttribute('aria-label', label); button.title = label;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    icon.setAttribute('d', path); svg.append(icon); button.append(svg);
    return button;
  }
  function render() {
    const active = processes();
    region.hidden = active.length === 0;
    list.replaceChildren();
    for (const item of active) {
      const row = document.createElement('div'); row.className = 'message-queue-item session-process-item';
      const state = document.createElement('span'); state.className = 'message-queue-item-state'; state.textContent = 'En ejecución';
      const text = document.createElement('span'); text.className = 'message-queue-item-text'; text.textContent = item.command || 'Comando sin texto';
      const controls = document.createElement('div'); controls.className = 'message-queue-controls';
      const log = action('Ver log del proceso', 'M4 5h16v14H4zM7 9h10M7 13h10M7 16h7');
      log.addEventListener('click', () => { selected = { id: item.id, threadId: item.threadId }; command.textContent = item.command; output.textContent = item.output || 'Esperando salida…'; dialog.showModal(); });
      const stop = action('Interrumpir turno completo', 'M5 5l14 14M19 5 5 19');
      stop.disabled = stopping.has(item.turnId) || isReadOnly?.() || isReady?.() === false;
      stop.title = 'Interrumpir turno completo de Codex';
      stop.addEventListener('click', () => { void interruptTurn(item); });
      controls.append(log, stop); row.append(state, text, controls); list.append(row);
    }
    if (selected && dialog.open) {
      const item = active.find(entry => entry.id === selected.id && entry.threadId === selected.threadId);
      if (item) { command.textContent = item.command; output.textContent = item.output || 'Esperando salida…'; }
    }
  }
  async function interruptTurn(process) {
    const threadId = getThreadId();
    if (threadId !== process.threadId || isReadOnly?.() || isReady?.() === false || stopping.has(process.turnId)) return;
    let params;
    try { params = globalThis.CodexSessionProcesses.interruptTurnRequest(processes(), process.id, threadId); }
    catch (error) { showNotice(error.message); render(); return; }
    stopping.add(process.turnId); render();
    try { await rpc('turn/interrupt', params); showNotice('Se solicitó interrumpir el turno completo de Codex.'); }
    catch (error) { showNotice(`No se confirmó la interrupción: ${error?.message || 'error desconocido'}.`); }
    finally { stopping.delete(process.turnId); render(); }
  }
  document.addEventListener('conversation-selection-changed', () => { if (dialog.open) dialog.close(); selected = null; render(); });
  return {
    mount(parent) {
      const queue = document.getElementById('message-queue');
      if (queue) queue.after(region); else parent?.before(region);
      render(); return region;
    },
    handleNotification(method, params) {
      if ((['turn/started', 'turn/completed', 'thread/status/changed', 'item/started', 'item/completed', 'item/commandExecution/outputDelta'].includes(method)
        && params?.threadId === getThreadId()) || method === 'connection/lost' || method === 'codex-web/connected') {
        if (refreshScheduled) return;
        refreshScheduled = true;
        queueMicrotask(() => { refreshScheduled = false; render(); });
      }
    },
    render,
  };
}
if (typeof globalThis !== 'undefined') globalThis.createSessionProcessesWidget = createSessionProcessesWidget;

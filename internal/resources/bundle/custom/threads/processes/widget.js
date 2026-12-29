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
  let entries = [];
  let generation = 0;
  let loading = false;
  function processes() { return entries.filter(item => item.threadId === getThreadId()); }
  function outputFor(item) {
    const turns = getThread()?.turns || [];
    const match = turns.flatMap(turn => turn.items || []).find(entry => entry.id === item.itemId);
    return typeof match?.aggregatedOutput === 'string' ? match.aggregatedOutput : '';
  }
  async function refreshProcesses() {
    const threadId = getThreadId();
    if (!threadId || isReady?.() === false || loading) return;
    loading = true;
    const token = generation;
    try {
      const data = []; const seen = new Set(); let cursor = null;
      do {
        const result = await rpc('thread/backgroundTerminals/list', { threadId, ...(cursor ? { cursor } : {}) });
        if (!Array.isArray(result?.data)) throw new Error('Respuesta de terminales inválida');
        data.push(...result.data);
        cursor = result.nextCursor || null;
        if (cursor && seen.has(cursor)) throw new Error('Paginación de terminales inválida');
        if (cursor) seen.add(cursor);
      } while (cursor);
      if (token !== generation || threadId !== getThreadId()) return;
      entries = globalThis.CodexSessionProcesses.backgroundProcesses({ data }, threadId);
    } catch {
      if (token !== generation || threadId !== getThreadId()) return;
      // La consulta es opcional: ante un fallo no se muestra un estado sin confirmar.
      entries = [];
    } finally { loading = false; render(); }
  }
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
      const state = document.createElement('span'); state.className = 'message-queue-item-state'; state.textContent = 'En segundo plano';
      const text = document.createElement('span'); text.className = 'message-queue-item-text'; text.textContent = item.command || 'Comando sin texto';
      const controls = document.createElement('div'); controls.className = 'message-queue-controls';
      const log = action('Ver log del proceso', 'M4 5h16v14H4zM7 9h10M7 13h10M7 16h7');
      log.addEventListener('click', () => { selected = { id: item.id, threadId: item.threadId }; command.textContent = item.command; output.textContent = outputFor(item) || 'Salida no disponible'; dialog.showModal(); });
      const stop = action('Detener proceso en segundo plano', 'M5 5l14 14M19 5 5 19');
      stop.disabled = stopping.has(item.id) || isReadOnly?.() || isReady?.() === false;
      stop.addEventListener('click', () => { void stopProcess(item); });
      controls.append(log, stop); row.append(state, text, controls); list.append(row);
    }
    if (selected && dialog.open) {
      const item = active.find(entry => entry.id === selected.id && entry.threadId === selected.threadId);
      if (item) { command.textContent = item.command; output.textContent = outputFor(item) || 'Salida no disponible'; }
    }
  }
  async function stopProcess(process) {
    const threadId = getThreadId();
    if (threadId !== process.threadId || isReadOnly?.() || isReady?.() === false || stopping.has(process.id) || !processes().some(item => item.id === process.id)) return;
    stopping.add(process.id); render();
    try {
      const result = await rpc('thread/backgroundTerminals/terminate', { threadId, processId: process.id });
      if (result?.terminated !== true) throw new Error('el daemon no confirmó la detención');
      entries = entries.filter(item => item.threadId !== threadId || item.id !== process.id);
      showNotice('Proceso en segundo plano detenido.');
    } catch (error) { showNotice(`No se confirmó la detención: ${error?.message || 'error desconocido'}.`); }
    finally { stopping.delete(process.id); render(); }
  }
  document.addEventListener('conversation-selection-changed', () => { generation++; entries = []; if (dialog.open) dialog.close(); selected = null; render(); void refreshProcesses(); });
  // La lista de terminales puede cambiar sin un evento específico del hilo.
  setInterval(() => { if (!document.hidden) void refreshProcesses(); }, 3000);
  return {
    mount(parent) {
      const queue = document.getElementById('message-queue');
      if (queue) queue.after(region); else parent?.before(region);
      render(); void refreshProcesses(); return region;
    },
    handleNotification(method, params) {
      if (method === 'connection/lost') { generation++; entries = []; render(); return; }
      if ((['turn/started', 'turn/completed', 'thread/status/changed', 'item/started', 'item/completed', 'item/commandExecution/outputDelta'].includes(method)
        && params?.threadId === getThreadId()) || method === 'codex-web/connected') {
        if (refreshScheduled) return;
        refreshScheduled = true;
        queueMicrotask(() => { refreshScheduled = false; render(); void refreshProcesses(); });
      }
    },
    render,
  };
}
if (typeof globalThis !== 'undefined') globalThis.createSessionProcessesWidget = createSessionProcessesWidget;

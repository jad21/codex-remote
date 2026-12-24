// Resume únicamente acciones e identidades explícitas del protocolo de colaboración.
const collaborationActions = Object.freeze({
  spawnAgent: 'Creando subagente',
  sendInput: 'Enviando mensaje',
  sendMessage: 'Enviando mensaje',
  resumeAgent: 'Reanudando subagente',
  wait: 'Esperando subagente',
  closeAgent: 'Cerrando subagente',
  followupTask: 'Continuando tarea',
  interruptAgent: 'Interrumpiendo subagente',
  listAgents: 'Consultando subagentes',
});

const subagentActions = Object.freeze({
  started: 'Subagente iniciado',
  interacted: 'Subagente en actividad',
  interrupted: 'Subagente interrumpido',
  completed: 'Subagente completado',
});

function targetNames(ids, resolveName) {
  const names = [];
  for (const id of ids) {
    if (typeof id !== 'string' || !id) continue;
    const resolved = typeof resolveName === 'function' ? resolveName(id) : null;
    const name = typeof resolved === 'string' && resolved.trim() ? resolved.trim() : 'Subagente';
    if (!names.includes(name)) names.push(name);
  }
  return names.length ? names : ['Subagente'];
}

function threadActivityPresentation(item, resolveName = null) {
  if (item?.type === 'collabAgentToolCall') {
    const action = collaborationActions[item.tool] || 'Acción de subagente';
    const ids = Array.isArray(item.receiverThreadIds) ? item.receiverThreadIds : [];
    const stateIds = Object.keys(item.agentsStates || {});
    const names = targetNames(ids.length ? ids : stateIds, resolveName);
    return {
      kind: 'collaboration', action, targetIds: ids.filter((id) => typeof id === 'string' && id),
      text: `${action} · ${names.join(', ')}`,
    };
  }
  if (item?.type === 'subAgentActivity') {
    const action = subagentActions[item.kind];
    if (!action) return null;
    const names = targetNames([item.agentThreadId], resolveName);
    return { kind: 'subagent', action, targetIds: [item.agentThreadId].filter((id) => typeof id === 'string' && id),
      text: `${action} · ${names[0]}` };
  }
  return null;
}

// Permite navegación local únicamente para un hijo directo que el daemon confirmó.
function confirmedSubagentTarget(targetId, senderThreadId, threads) {
  if (typeof targetId !== 'string' || !targetId || typeof senderThreadId !== 'string' || !senderThreadId) return null;
  const target = (threads || []).find((thread) => thread?.id === targetId
    && thread.parentThreadId === senderThreadId);
  return target || null;
}

// Devuelve el resumen entregado para render Markdown sin transformar contenido de razonamiento.
function reasoningSummaryPresentation(summary) {
  const text = Array.isArray(summary)
    ? summary.map((part) => typeof part === 'string' ? part : (part?.text || '')).filter(Boolean).join('\n')
    : typeof summary === 'string' ? summary : '';
  return text ? { kind: 'markdown', text } : null;
}

// Presenta solo estados confirmados y limita la vista previa sin alterar la salida completa.
function commandPresentation(item = {}) {
  const state = item.status === 'inProgress' ? 'running'
    : item.status === 'failed' || item.status === 'declined' || (typeof item.exitCode === 'number' && item.exitCode !== 0) ? 'failed'
      : item.status === 'completed' && item.exitCode === 0 ? 'success' : 'unknown';
  const labels = { running: 'En proceso', success: 'Completado', failed: 'Falló o fue rechazado', unknown: 'Estado no disponible' };
  const output = typeof item.aggregatedOutput === 'string' ? item.aggregatedOutput : '';
  const command = typeof item.command === 'string' && item.command ? item.command : 'Comando';
  const firstLines = command.split(/\r?\n/).slice(0, 2).join('\n');
  const shortened = firstLines.length > 180 || firstLines.length !== command.length;
  const summary = `${firstLines.slice(0, 180)}${shortened ? '…' : ''}`;
  return { state, label: labels[state], title: `${state === 'running' ? 'Running' : 'Ran'} ${summary}`,
    preview: output.split('\n').slice(0, 2).join('\n').slice(0, 500), output,
    details: `$ ${command}${output ? `\n\n${output}` : ''}` };
}

// Clasifica únicamente las líneas de diff entregadas por el daemon.
function fileChangesPresentation(item = {}) {
  let remaining = 32 * 1024;
  const files = (Array.isArray(item.changes) ? item.changes : []).map((change) => ({
    path: typeof change?.path === 'string' && change.path ? change.path : 'Archivo',
    lines: (() => {
      if (typeof change?.diff !== 'string' || !change.diff || remaining <= 0) return [];
      const diff = change.diff.slice(0, remaining);
      remaining -= diff.length;
      const lines = diff.split('\n').map((text) => ({ text, kind: text.startsWith('+++') || text.startsWith('---')
        ? 'context' : text.startsWith('+') ? 'added' : text.startsWith('-') ? 'removed' : 'context' }));
      if (diff.length < change.diff.length) lines.push({ text: '… Diff truncado', kind: 'context' });
      return lines;
    })(),
  }));
  return { files };
}

const threadActivityDomain = { threadActivityPresentation, reasoningSummaryPresentation, confirmedSubagentTarget, commandPresentation, fileChangesPresentation };
if (typeof module !== 'undefined') module.exports = threadActivityDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexThreadActivity = threadActivityDomain;

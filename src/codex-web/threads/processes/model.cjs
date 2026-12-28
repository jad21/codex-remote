// Objetivo: exponer solo comandos de Codex que siguen activos en turnos de un hilo.
function activeCommandProcesses(thread) {
  return (thread?.turns || []).flatMap((turn) => {
    if (turn.status !== 'inProgress') return [];
    return (turn.items || [])
      .filter((item) => item?.type === 'commandExecution' && item.status === 'inProgress')
      .map((item) => ({
        id: String(item.id || ''),
        threadId: String(thread.id || ''),
        turnId: String(turn.id || ''),
        command: typeof item.command === 'string' ? item.command : Array.isArray(item.command) ? item.command.join(' ') : '',
        output: String(item.aggregatedOutput || ''),
        cwd: String(item.cwd || ''),
        startedAt: item.startedAt || null,
      }))
      .filter((item) => item.id && item.threadId && item.turnId);
  });
}

function interruptTurnRequest(processes, processId, threadId) {
  const process = processes.find((item) => item.id === processId && item.threadId === threadId);
  if (!process) throw new Error('El proceso ya no pertenece al hilo seleccionado.');
  return { threadId: process.threadId, turnId: process.turnId };
}

const sessionProcessesDomain = { activeCommandProcesses, interruptTurnRequest };
if (typeof module !== 'undefined') module.exports = sessionProcessesDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexSessionProcesses = sessionProcessesDomain;

// Objetivo: identificar únicamente terminales de fondo confirmadas por el daemon.
function backgroundProcesses(response, threadId) {
  if (!Array.isArray(response?.data) || !threadId) return [];
  return response.data.filter(item => typeof item?.processId === 'string' && item.processId && typeof item.itemId === 'string')
    .map(item => ({ id: item.processId, itemId: item.itemId, threadId, command: item.command || '', cwd: item.cwd || '' }));
}
const sessionProcessesDomain = { backgroundProcesses };
if (typeof module !== 'undefined') module.exports = sessionProcessesDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexSessionProcesses = sessionProcessesDomain;

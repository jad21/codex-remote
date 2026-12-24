const test = require('node:test');
const assert = require('node:assert/strict');
const { threadActivityPresentation, reasoningSummaryPresentation, confirmedSubagentTarget } = require('../../src/codex-web/threads/activity.cjs');

// Objetivo: presentar solo acciones confirmadas y la identidad de los subagentes, sin exponer el texto de trabajo.
// ```mermaid
// flowchart TD
//   I[item protocolario] --> T{tipo reconocido?}
//   T -->|colaboración| A[acción permitida]
//   T -->|otro| X[sin adaptación]
//   A --> N[nombre real o Subagente]
//   N --> L[línea compacta; no prompt]
// ```
test('resume una acción real de colaboración con el nombre destino y oculta prompt', () => {
  const result = threadActivityPresentation({
    type: 'collabAgentToolCall', tool: 'sendInput', receiverThreadIds: ['child'],
    prompt: 'CONTENIDO PRIVADO QUE NO SE DEBE MOSTRAR', status: 'inProgress',
  }, (id) => id === 'child' ? 'Exploradora' : null);
  assert.deepEqual(result, {
    kind: 'collaboration', action: 'Enviando mensaje', targetIds: ['child'],
    text: 'Enviando mensaje · Exploradora',
  });
  assert.equal(result.text.includes('CONTENIDO PRIVADO'), false);
});

test('usa fallback claro sin inventar nombres y conserva acciones de varios destinos', () => {
  assert.equal(threadActivityPresentation({
    type: 'collabAgentToolCall', tool: 'spawnAgent', receiverThreadIds: ['new'],
  }, () => null).text, 'Creando subagente · Subagente');
  assert.equal(threadActivityPresentation({
    type: 'collabAgentToolCall', tool: 'sendMessage', receiverThreadIds: ['a', 'b'],
  }, (id) => ({ a: 'Alba', b: 'Bruno' })[id]).text, 'Enviando mensaje · Alba, Bruno');
});

test('compacta actividad real de subagente y deja intactos tipos desconocidos', () => {
  assert.deepEqual(threadActivityPresentation({
    type: 'subAgentActivity', kind: 'completed', agentThreadId: 'child',
  }, () => 'Analista'), {
    kind: 'subagent', action: 'Subagente completado', targetIds: ['child'],
    text: 'Subagente completado · Analista',
  });
  assert.equal(threadActivityPresentation({ type: 'futureItem', text: 'untouched' }, () => null), null);
  assert.equal(threadActivityPresentation({ type: 'collabAgentToolCall', tool: 'futureTool' }, () => null).text,
    'Acción de subagente · Subagente');
});

// Objetivo: permitir abrir solo conversaciones cuyo ID y vínculo directo al agente emisor estén confirmados.
// ```mermaid
// flowchart TD
//   I[ID receptor] --> P{hijo directo del emisor?}
//   P -->|sí| L[enlace solo lectura]
//   P -->|no o ausente| T[nombre como texto]
// ```
test('solo autoriza navegación local cuando el ID y el parentThreadId confirman la relación', () => {
  const threads = [
    {id: 'child', parentThreadId: 'parent', name: 'Exploradora'},
    {id: 'unrelated', parentThreadId: 'other', name: 'Otra'},
  ];
  assert.equal(confirmedSubagentTarget('child', 'parent', threads)?.id, 'child');
  assert.equal(confirmedSubagentTarget('unrelated', 'parent', threads), null);
  assert.equal(confirmedSubagentTarget('', 'parent', threads), null);
  assert.equal(confirmedSubagentTarget('missing', 'parent', threads), null);
});

// Objetivo: conservar el resumen visible del daemon como Markdown directo, incluso en piezas de streaming.
// ```mermaid
// flowchart LR
//   S[summary string o fragmentos] --> N[normalizar texto]
//   N -->|vacío| O[omitir]
//   N -->|contenido| M[renderizar como mensaje Markdown, no details/pre]
// ```
test('normaliza resumen de razonamiento para render directo y omite contenido vacío', () => {
  assert.deepEqual(reasoningSummaryPresentation([{text: '**Paso**'}, ' siguiente']), {
    kind: 'markdown', text: '**Paso**\n siguiente',
  });
  assert.deepEqual(reasoningSummaryPresentation('## Resumen'), {kind: 'markdown', text: '## Resumen'});
  assert.equal(reasoningSummaryPresentation([{other: 'ignorada'}]), null);
});

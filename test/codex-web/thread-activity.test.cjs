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

test('espera conserva identidades confirmadas tanto en receptores como en estados', () => {
  // Objetivo: permitir enlaces a todos los agentes identificados sin inventar destinatarios.
  // Flujo: receptores + estados → IDs únicos → nombres reales y controles verificables.
  const item = {type:'collabAgentToolCall',tool:'wait',receiverThreadIds:['a'],agentsStates:{a:{},b:{}}};
  const result = threadActivityPresentation(item, id => ({a:'Analista',b:'Investigadora'})[id]);
  assert.deepEqual(result.targetIds, ['a','b']);
  assert.equal(result.text, 'Esperando subagente · Analista, Investigadora');
  const missing = threadActivityPresentation({type:'collabAgentToolCall',tool:'wait',receiverThreadIds:[],agentsStates:{}}, ()=>'No inferir');
  assert.deepEqual(missing.targetIds, []);
  assert.equal(missing.text, 'Esperando subagentes · destinatario no informado');
});

test('una espera sin destinatario solo ofrece agentes reales de la sesión como contexto', () => {
  // Objetivo: presentar enlaces de agentes confirmados sin atribuirles la espera genérica.
  // Flujo: padre + listado real → solo hijos directos con path conocido.
  const { availableWaitTargets } = require('../../src/codex-web/threads/activity.cjs');
  const children = [
    {id:'a',parentThreadId:'p',source:{subAgent:{thread_spawn:{agent_path:'/root/a'}}}},
    {id:'b',parentThreadId:'other',source:{subAgent:{thread_spawn:{agent_path:'/root/b'}}}},
    {id:'c',parentThreadId:'p'},
  ];
  const actual = availableWaitTargets('p', children);
  assert.deepEqual(actual, [{id:'a',name:'/root/a'}]);
});

test('el diagnóstico expone metadatos de identidad y oculta contenido sensible', () => {
  // Objetivo: revisar los campos del evento sin mostrar prompts ni variables de entorno.
  // Flujo: evento sin nombre → metadatos visibles → contenido sensible redactado.
  const { agentActivityDiagnostic } = require('../../src/codex-web/threads/activity.cjs');
  const result = agentActivityDiagnostic({type:'collabAgentToolCall',tool:'wait',senderThreadId:'p',receiverThreadIds:[],
    agentsStates:{},prompt:'privado',environment:{TOKEN:'privado'},agent_path:'/root/investigadora'});
  assert.equal(result.agent_path,'/root/investigadora');
  assert.equal(result.tool,'wait');
  assert.equal(result.prompt,'[omitido]');
  assert.equal(result.environment,'[omitido]');
  assert.deepEqual(result.receiverThreadIds,[]);
});

test('resuelve un ID de agente mediante lectura confirmada y conserva su path', async () => {
  // Objetivo: no depender de que el listado de subagentes ya haya terminado de cargar.
  // Flujo: ID explícito → lectura → verificar padre → path canónico; otro padre → sin enlace.
  const { resolveConfirmedAgent } = require('../../src/codex-web/threads/activity.cjs');
  const child={id:'child',parentThreadId:'parent',source:{subAgent:{thread_spawn:{agent_path:'/root/analista'}}}};
  const read=async id=>({thread:id==='child'?child:{id,parentThreadId:'other'}});
  assert.deepEqual(await resolveConfirmedAgent('parent','child',read),{id:'child',name:'/root/analista'});
  assert.equal(await resolveConfirmedAgent('parent','unrelated',read),null);
  assert.equal(await resolveConfirmedAgent('parent','',read),null);
});

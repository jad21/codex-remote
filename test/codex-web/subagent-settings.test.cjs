const test = require('node:test');
const assert = require('node:assert/strict');
const { canUpdateSubagentSettings, settingsRequest, settingsResult, settingsFieldResult, resolveSettingsSelection } = require('../../src/codex-web/threads/subagent-settings.cjs');

test('only a confirmed selected child can produce a future-turn settings request', () => {
  // Objetivo: limitar el método experimental a hijo confirmado y nunca permitir que alcance el hilo principal.
  // ```mermaid
  // flowchart TD
  //   S[selección] --> C{hijo confirmado e ID igual?}
  //   C -->|no| X[bloquear]
  //   C -->|sí| V{modelo y esfuerzo del catálogo?}
  //   V -->|no| X
  //   V -->|sí| R[thread/settings/update]
  // ```
  const models = [{model:'m1',supportedReasoningEfforts:[{reasoningEffort:'low'},{reasoningEffort:'high'}]}];
  assert.equal(canUpdateSubagentSettings({threadId:'child',selectedThreadId:'child',isChild:true,confirmed:true}),true);
  assert.equal(canUpdateSubagentSettings({threadId:'main',selectedThreadId:'main',isChild:false,confirmed:true}),false);
  assert.equal(canUpdateSubagentSettings({threadId:'child',selectedThreadId:'other',isChild:true,confirmed:true}),false);
  assert.deepEqual(settingsRequest({threadId:'child',selectedThreadId:'child',isChild:true,confirmed:true,field:'model',model:'m1'},models),
    {threadId:'child',model:'m1'});
  assert.deepEqual(settingsRequest({threadId:'child',selectedThreadId:'child',isChild:true,confirmed:true,field:'effort',model:'m1',effort:'high'},models),
    {threadId:'child',effort:'high'});
  assert.equal(settingsRequest({threadId:'child',selectedThreadId:'child',isChild:true,confirmed:true,field:'effort',model:'m1',effort:'xhigh'},models),null);
  assert.equal(settingsRequest({threadId:'child',selectedThreadId:'child',isChild:true,confirmed:true,field:'effort',model:'m2',effort:'low'},models),null);
});

test('a settings update is reported only after matching acknowledgment and stays scoped', () => {
  // Objetivo: reflejar solo ACK del hilo solicitado y rechazar resultados obsoletos o sin identidad.
  // Flujo: request child → ACK child → future-turn status; error/wrong ID → unavailable/error.
  assert.deepEqual(settingsResult({requestThreadId:'child',selectedThreadId:'child',model:'m1',effort:'low'}),{model:'m1',effort:'low'});
  assert.equal(settingsResult({requestThreadId:'child',selectedThreadId:'main',model:'m1',effort:'low'}),null);
  assert.equal(settingsResult({requestThreadId:'child',selectedThreadId:'child',model:'',effort:'low'}),null);
  assert.deepEqual(settingsFieldResult({requestThreadId:'child',selectedThreadId:'child',field:'model',value:'m1'}),{field:'model',value:'m1'});
  assert.equal(settingsFieldResult({requestThreadId:'child',selectedThreadId:'main',field:'model',value:'m1'}),null);
  assert.equal(settingsFieldResult({requestThreadId:'child',selectedThreadId:'child',field:'model',value:''}),null);
});

test('unknown current values need explicit placeholders and compatible user choices survive model changes', () => {
  // Objetivo: no representar la primera opción del catálogo como estado confirmado y conservar esfuerzo compatible.
  // ```mermaid
  // flowchart LR
  //   R[lectura del hijo] --> M{modelo conocido?}
  //   M -->|no| PM[placeholder: elegir modelo]
  //   M -->|sí| E{esfuerzo conocido?}
  //   E -->|no| PE[placeholder: elegir esfuerzo]
  //   U[elección previa] --> C{compatible con modelo nuevo?}
  //   C -->|sí| K[conservar]
  //   C -->|no| PE
  // ```
  const models=[{model:'m1',supportedReasoningEfforts:['low','high']},{model:'m2',supportedReasoningEfforts:['high']}];
  assert.deepEqual(resolveSettingsSelection({catalog:models}),{model:'',effort:'',modelNeedsChoice:true,effortNeedsChoice:true});
  assert.deepEqual(resolveSettingsSelection({catalog:models,confirmedModel:'m1'}),
    {model:'m1',effort:'',modelNeedsChoice:false,effortNeedsChoice:true});
  assert.deepEqual(resolveSettingsSelection({catalog:models,priorModel:'m2',priorEffort:'high'}),
    {model:'m2',effort:'high',modelNeedsChoice:false,effortNeedsChoice:false});
  assert.deepEqual(resolveSettingsSelection({catalog:models,priorModel:'m2',priorEffort:'low'}),
    {model:'m2',effort:'',modelNeedsChoice:false,effortNeedsChoice:true});
});

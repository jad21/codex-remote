const test = require('node:test');
const assert = require('node:assert/strict');
const { clearConfirmedComposerDraft, restoreFailedComposerDraft, settleSubmittedAttachments,
  settleStoredSubmittedAttachments, restoreFailedSubmittedAttachments, shouldSubmitPromptKeydown,
  shouldClearConfirmedComposerText } = require('../../src/codex-web/composer/submission.js');

test('pending and failed submissions preserve text and attachments; acknowledgement consumes only submitted identities',()=>{
  // Objetivo: no limpiar antes del ACK y retirar luego solo el texto/adjuntos capturados en esa entrega.
  // ```mermaid
  // flowchart TD
  //   S[instantánea de envío] --> A{daemon confirmó?}
  //   A -->|no| P[conservar borrador y adjuntos]
  //   A -->|sí, misma revisión| C[limpiar texto enviado]
  //   A -->|sí| F[quitar solo adjuntos enviados]
  //   F --> N[conservar adjuntos agregados después]
  // ```
  const drafts=new Map([['thread:a','mensaje completo']]);
  const revisions=new Map([['thread:a',4]]);
  const sent=[{id:'sent'}],current=[sent[0],{id:'new'}];
  assert.equal(clearConfirmedComposerDraft({drafts,revisions,key:'thread:a',sentText:'mensaje completo',sentRevision:4,
    currentText:'mensaje completo',currentRevision:4,accepted:false}),false);
  assert.equal(drafts.get('thread:a'),'mensaje completo');
  assert.deepEqual(settleSubmittedAttachments(current,sent,false),current);
  assert.deepEqual(restoreFailedSubmittedAttachments([{id:'new'}],sent),[sent[0],{id:'new'}]);
  assert.equal(clearConfirmedComposerDraft({drafts,revisions,key:'thread:a',sentText:'mensaje completo',sentRevision:4,
    currentText:'',currentRevision:4,accepted:true}),true);
  assert.equal(drafts.has('thread:a'),false);
  assert.deepEqual(settleSubmittedAttachments(current,sent,true),[{id:'new'}]);
  const stored=new Map([['thread:a',[sent[0],current[1]]]]);
  assert.equal(settleStoredSubmittedAttachments(stored,'thread:a',sent,true),true);
  assert.deepEqual(stored.get('thread:a'),[current[1]]);
});

test('new text, same-looking revisions, or another thread draft are never consumed by a late acknowledgement',()=>{
  // Objetivo: una respuesta tardía no borra texto nuevo ni el borrador guardado para otra conversación.
  // ```mermaid
  // flowchart LR
  //   Q[ACK para hilo A] --> R{clave, texto y revisión aún coinciden?}
  //   R -->|no| K[conservar todos los borradores]
  //   R -->|sí| D[eliminar únicamente hilo A enviado]
  // ```
  const drafts=new Map([['thread:a','mensaje anterior'],['thread:b','borrador B']]);
  const revisions=new Map([['thread:a',8],['thread:b',3]]);
  drafts.set('thread:a','mensaje anterior más nuevo');revisions.set('thread:a',9);
  assert.equal(clearConfirmedComposerDraft({drafts,revisions,key:'thread:a',sentText:'mensaje anterior',sentRevision:8,
    currentText:'mensaje anterior más nuevo',currentRevision:9,accepted:true}),false);
  assert.equal(drafts.get('thread:a'),'mensaje anterior más nuevo');
  assert.equal(clearConfirmedComposerDraft({drafts,revisions,key:'thread:a',sentText:'mensaje anterior',sentRevision:8,
    currentText:'mensaje anterior',currentRevision:9,accepted:true}),false);
  assert.equal(drafts.get('thread:b'),'borrador B');
  assert.equal(restoreFailedComposerDraft({drafts,revisions,key:'thread:a',sentText:'mensaje anterior',sentRevision:8,
    currentText:'mensaje nuevo',currentRevision:9,isCurrentComposer:true}),true);
  assert.equal(drafts.get('thread:a'),'mensaje anterior\n\nmensaje anterior más nuevo');
  assert.deepEqual(settleSubmittedAttachments([{id:'sent'},{id:'fresh'}],[{id:'sent'}],false),[{id:'sent'},{id:'fresh'}]);
});

test('IME Enter and the post-composition input are not split into a partial send and residual fragment',()=>{
  // Objetivo: el Enter de confirmación IME no envía; el Enter posterior captura la composición completa.
  // ```mermaid
  // flowchart TD
  //   C[compositionstart] --> I[input parcial]
  //   I --> E[Enter composing/keyCode 229]
  //   E -->|bloqueado| F[compositionend y input final]
  //   F --> N[Enter normal envía el valor completo]
  // ```
  assert.equal(shouldSubmitPromptKeydown({key:'Enter',isComposing:true}),false);
  assert.equal(shouldSubmitPromptKeydown({key:'Enter',keyCode:229}),false);
  assert.equal(shouldSubmitPromptKeydown({key:'Enter'},true),false);
  assert.equal(shouldSubmitPromptKeydown({key:'Enter',shiftKey:true}),false);
  assert.equal(shouldSubmitPromptKeydown({key:'Enter'}),true);
});

test('an unconfirmed send restores its snapshot after navigation, unless a newer draft exists for that key',()=>{
  // Objetivo: recuperar el mensaje fallido en su hilo original sin sustituir texto nuevo visible en otro hilo.
  // ```mermaid
  // flowchart TD
  //   F[fallo de envío] --> R{misma revisión y clave vacía?}
  //   R -->|sí, hilo actual| V[restaurar texto en UI y Map]
  //   R -->|sí, otro hilo visible| M[restaurar solo Map original]
  //   R -->|revisión nueva| P[conservar borrador nuevo]
  // ```
  const drafts=new Map();const revisions=new Map([['thread:a',2],['thread:b',7]]);
  assert.equal(restoreFailedComposerDraft({drafts,revisions,key:'thread:a',sentText:'recuperar',sentRevision:2,
    currentText:'',currentRevision:2,isCurrentComposer:false}),true);
  assert.equal(drafts.get('thread:a'),'recuperar');
  drafts.delete('thread:a');
  assert.equal(restoreFailedComposerDraft({drafts,revisions,key:'thread:a',sentText:'recuperar',sentRevision:2,
    currentText:'',currentRevision:3,isCurrentComposer:true}),true);
  assert.equal(drafts.get('thread:a'),'recuperar');
});

test('confirmed ACK clears a restored sent text only for the same key, revision, and exact text', () => {
  // Objetivo: al volver A→B→A antes del ACK, borrar el texto reencontrado del envío, no texto nuevo ni otro hilo.
  // ```mermaid
  // flowchart LR
  //   S[ACK confirmado] --> K{misma clave?}
  //   K -->|no| P[preservar otro hilo]
  //   K -->|sí| V{misma revisión y texto enviado?}
  //   V -->|sí| C[limpiar textarea restaurado]
  //   V -->|no| P2[preservar escritura nueva]
  // ```
  assert.equal(shouldClearConfirmedComposerText({accepted:true,key:'thread:a',currentKey:'thread:a',sentText:'enviado',currentText:'enviado',sentRevision:4,currentRevision:4}),true);
  assert.equal(shouldClearConfirmedComposerText({accepted:true,key:'thread:a',currentKey:'thread:a',sentText:'enviado',currentText:'texto nuevo',sentRevision:4,currentRevision:5}),false);
  assert.equal(shouldClearConfirmedComposerText({accepted:true,key:'thread:a',currentKey:'thread:b',sentText:'enviado',currentText:'otro borrador',sentRevision:4,currentRevision:4}),false);
  assert.equal(shouldClearConfirmedComposerText({accepted:false,key:'thread:a',currentKey:'thread:a',sentText:'enviado',currentText:'enviado',sentRevision:4,currentRevision:4}),false);
});

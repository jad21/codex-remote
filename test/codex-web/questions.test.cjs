const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeInputQuestion,
  buildQuestionAnswer,
  canRespondToInputRequest,
  normalizeAsyncQuestion,
  buildAsyncQuestionDraft,
  appendAsyncResponseDraft,
} = require('../../src/codex-web/questions/model.cjs');

test('structured question answers require explicit valid choices or permitted free text', () => {
  // Objetivo: responder con etiquetas de opciones y limitar el texto libre a los contratos permitidos.
  // ```mermaid
  // flowchart LR
  //   Q[pregunta] --> O{opciones?}
  //   O -->|sí, opción elegida| A[etiqueta elegida]
  //   O -->|isOther| T[texto libre]
  //   O -->|sin opciones| T
  //   O -->|sin selección| R[rechazar]
  // ```
  const question = normalizeInputQuestion({
    id: 'q1', question: '¿Cuál?', options: [{ label: 'A', description: 'Primera' }, { label: 'B' }], isOther: true,
  });
  assert.deepEqual(buildQuestionAnswer(question, { choice: 'A' }), { answers: ['A'], secret: false });
  assert.deepEqual(buildQuestionAnswer(question, { choice: '__other__', text: 'Otra' }), {
    answers: ['Otra'], secret: false,
  });
  assert.throws(() => buildQuestionAnswer(question, { choice: '__other__', text: '   ' }), /answer/);
  assert.throws(() => buildQuestionAnswer(question, { choice: 'desconocida' }), /answer/);
  assert.throws(() => buildQuestionAnswer(question, { text: 'no permitido' }), /answer/);
});

test('secret answers remain marked and are never exposed as answer text by presentation contracts', () => {
  // Objetivo: indicar respuestas secretas al consumidor sin serializarlas o hacerlas persistentes.
  // ```mermaid
  // flowchart LR
  //   I[question isSecret] --> A[answer object marked secret]
  //   A --> P[UI masks transcript]
  // ```
  const question = normalizeInputQuestion({ id: 'secret', question: 'Token', isSecret: true });
  assert.deepEqual(buildQuestionAnswer(question, { text: 'un-secreto' }), {
    answers: ['un-secreto'], secret: true,
  });
});

test('requests require a live matching thread and do not expose subagent reply controls', () => {
  // Objetivo: bloquear respuestas vencidas/desconectadas y mantener hijos en solo lectura.
  // ```mermaid
  // flowchart LR
  //   R[request] --> C{live, selected, writable?}
  //   C -->|sí| A[permitir respuesta explícita]
  //   C -->|no| X[rechazar]
  // ```
  assert.equal(canRespondToInputRequest({ requestLive: true, selected: true, readOnly: false }), true);
  assert.equal(canRespondToInputRequest({ requestLive: false, selected: true, readOnly: false }), false);
  assert.equal(canRespondToInputRequest({ requestLive: true, selected: false, readOnly: false }), false);
  assert.equal(canRespondToInputRequest({ requestLive: true, selected: true, readOnly: true }), false);
});

test('normalizes asynchronous question choices without requiring unsupported IDs', () => {
  // Objetivo: presentar opciones reales de agentMessage.questions y asociarlas mediante item/index.
  // ```mermaid
  // flowchart LR
  //   Q[question object] --> N[title + prompt + validated options]
  //   N --> K[key from turn/item/index, not question.id]
  // ```
  assert.deepEqual(normalizeAsyncQuestion({
    title: 'Entorno', question: '¿Cuál?', options: [{ label: 'Local', description: 'En este equipo' }, 'Remoto'],
  }), {
    title: 'Entorno', prompt: '¿Cuál?', options: [
      { label: 'Local', description: 'En este equipo' }, { label: 'Remoto', description: '' },
    ], allowOther: true,
  });
});

test('builds an explicit reviewable draft from a choice and optional additional context', () => {
  // Objetivo: convertir selección/texto opcional en un borrador explícito, sin responder automáticamente.
  // Flujo: opción elegida + contexto adicional → texto revisable → escritor.
  const question = normalizeAsyncQuestion({ title: 'Destino', question: '¿Dónde?', options: ['Local', 'Remoto'] });
  assert.equal(buildAsyncQuestionDraft(question, { choice: 'Remoto', additionalText: 'Solo lectura' }),
    'Destino\n¿Dónde?\nRespuesta seleccionada: Remoto\nContexto adicional: Solo lectura');
  assert.equal(buildAsyncQuestionDraft(question, { additionalText: 'Sin elegir' }),
    'Destino\n¿Dónde?\nRespuesta: Sin elegir');
  const freeText = normalizeAsyncQuestion({ question: '¿Qué necesitas?' });
  assert.equal(buildAsyncQuestionDraft(freeText, { additionalText: 'Una explicación breve' }),
    '¿Qué necesitas?\nRespuesta: Una explicación breve');
  assert.throws(() => buildAsyncQuestionDraft(freeText, {}), /answer/);
});

test('appends a prepared answer without altering existing writer text', () => {
  // Objetivo: preservar todo el borrador al preparar una respuesta y dejar el envío manual.
  // Flujo: borrador anterior + acción explícita → texto original intacto + separador revisable.
  const oldDraft = 'Conserva esta nota\n';
  const prepared = 'Destino\nRespuesta seleccionada: Remoto';
  const addedQuestions = new Map();
  assert.equal(appendAsyncResponseDraft(oldDraft, prepared, 'thread/turn/item/0', addedQuestions), `${oldDraft}\n---\n${prepared}`);
  assert.equal(appendAsyncResponseDraft(`${oldDraft}\n---\n${prepared}`, prepared, 'thread/turn/item/0', addedQuestions), `${oldDraft}\n---\n${prepared}`);
  assert.equal(appendAsyncResponseDraft('', prepared, 'thread/turn/item/1', new Map()), prepared);
});

test('preserves manual edits between different prepared question answers', () => {
  // Objetivo: añadir respuestas sucesivas al texto vigente del escritor, incluidas ediciones intermedias.
  // ```mermaid
  // flowchart LR
  //   M[nota manual] --> Q1[preparar respuesta 1]
  //   Q1 --> E[edición manual]
  //   E --> Q2[preparar respuesta 2]
  //   Q2 --> D[todo el texto intacto]
  // ```
  const keys = new Map();
  const firstAnswer = 'Primera pregunta\nRespuesta: A';
  const secondAnswer = 'Segunda pregunta\nRespuesta: B';
  const firstDraft = appendAsyncResponseDraft('Nota inicial', firstAnswer, 't/turn/item/0', keys);
  const editedDraft = `${firstDraft}\nAñadido manualmente entre respuestas`;
  const finalDraft = appendAsyncResponseDraft(editedDraft, secondAnswer, 't/turn/item/1', keys);
  assert.equal(finalDraft, `${editedDraft}\n---\n${secondAnswer}`);
  const afterDelete = appendAsyncResponseDraft('Nota editada; quité la respuesta 1', firstAnswer, 't/turn/item/0', keys);
  assert.equal(afterDelete, `Nota editada; quité la respuesta 1\n---\n${firstAnswer}`);
  assert.equal(appendAsyncResponseDraft('', firstAnswer, 't/turn/item/0', keys), firstAnswer,
    'clearing the writer must not keep a stale duplicate guard');
});

test('keeps identical answers from different questions as separate writer blocks', () => {
  // Objetivo: no confundir dos preguntas con respuestas iguales con una repetición accidental.
  // ```mermaid
  // flowchart LR
  //   Q1[Pregunta 1] --> K1[identidad 1]
  //   Q2[Pregunta 2] --> K2[identidad 2]
  //   K1/K2 --> A[misma respuesta]
  //   A --> D[dos bloques; repetir K2 no duplica]
  // ```
  const answer = 'Pregunta: ¿Confirmas?\nRespuesta: Sí';
  const addedQuestions = new Map();
  const manualDraft = 'Nota escrita por el usuario';
  const first = appendAsyncResponseDraft(manualDraft, answer, 'thread/turn/item/1', addedQuestions);
  const second = appendAsyncResponseDraft(first, answer, 'thread/turn/item/2', addedQuestions);
  assert.equal(second, `${manualDraft}\n---\n${answer}\n---\n${answer}`);
  assert.equal(appendAsyncResponseDraft(second, answer, 'thread/turn/item/2', addedQuestions), second);
  for (let index = 3; index < 132; index += 1) {
    appendAsyncResponseDraft('', `Respuesta ${index}`, `thread/turn/item/${index}`, addedQuestions);
  }
  assert.equal(addedQuestions.size, 128, 'per-turn duplicate tracking remains bounded');
  assert.throws(() => appendAsyncResponseDraft(second, answer, '', addedQuestions), /question key/);
});

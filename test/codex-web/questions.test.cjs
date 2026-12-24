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
  assert.equal(appendAsyncResponseDraft(oldDraft, prepared), `${oldDraft}\n---\n${prepared}`);
  assert.equal(appendAsyncResponseDraft('', prepared), prepared);
  assert.equal(appendAsyncResponseDraft(`${oldDraft}\n---\n${prepared}`, prepared), `${oldDraft}\n---\n${prepared}`);
});

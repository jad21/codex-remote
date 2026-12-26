const test = require('node:test');
const assert = require('node:assert/strict');
const queue = require('../../src/codex-web/queue/model.cjs');

test('normaliza mensajes de cola con identidad, contenido y metadatos del daemon', () => {
  // Objetivo: exigir la identidad estable que vincula cada control a un mensaje confirmado.
  // ```mermaid
  // flowchart LR
  //   D[respuesta del daemon] --> V{id, input, client id válidos}
  //   V -->|sí| S[snapshot accionable]
  //   V -->|no| E[rechazar datos ambiguos]
  // ```
  const item = { id: 'q1', input: [{ type: 'text', text: 'uno' }], clientUserMessageId: 'client-1', responsesapiClientMetadata: { origin: 'web' } };
  assert.deepEqual(queue.normalizeQueuedSubmission(item), item);
  for (const invalid of [null, {}, { ...item, id: '' }, { ...item, input: [] }, { ...item, clientUserMessageId: '' }]) {
    assert.throws(() => queue.normalizeQueuedSubmission(invalid), /queued submission/);
  }
});

test('editar texto conserva partes no editadas, identidad y metadatos', () => {
  // Objetivo: cambiar únicamente la parte de texto editable y conservar adjuntos/proveniencia.
  // ```mermaid
  // flowchart LR
  //   I[input original] --> T[reemplazar texto]
  //   I --> A[conservar partes restantes]
  //   T --> O[input editado + metadata intacta]
  //   A --> O
  // ```
  const item = { id: 'q1', input: [{ type: 'text', text: 'viejo' }, { type: 'localImage', path: '/tmp/a.png' }], clientUserMessageId: 'client-1', responsesapiClientMetadata: { source: 'composer' } };
  const result = queue.createQueueEdit({ threadId: 'thread-1', item, text: 'nuevo' });
  assert.deepEqual(result, {
    threadId: 'thread-1', queuedSubmissionId: 'q1',
    input: [{ type: 'text', text: 'nuevo' }, { type: 'localImage', path: '/tmp/a.png' }],
    responsesapiClientMetadata: { source: 'composer' },
  });
  assert.throws(() => queue.createQueueEdit({ item: { ...item, id: '' }, threadId: 'thread-1', text: 'x' }), /queue edit/);
});

test('la acción enviar ahora apunta al elemento exacto y no borra antes del ACK', () => {
  // Objetivo: iniciar solo el mensaje solicitado y dejar la confirmación de estado al servidor.
  // ```mermaid
  // flowchart LR
  //   C[click Enviar ahora] --> R[thread/queue/start con id]
  //   R -->|ACK| L[refrescar estado real]
  //   R -->|error/timeout| K[conservar mensaje, sin reintentar]
  // ```
  assert.deepEqual(queue.createQueueStart({ threadId: 'thread-1', queuedSubmissionId: 'q1' }), {
    threadId: 'thread-1', queuedSubmissionId: 'q1',
  });
  assert.throws(() => queue.createQueueStart({ threadId: 'thread-1' }), /queue start/);
});

test('cancelar requiere id estable y solo confirma borrado cuando deleted es true', () => {
  // Objetivo: evitar representar una cancelación ante false, respuesta inválida o error.
  // ```mermaid
  // flowchart LR
  //   C[click Cancelar] --> D[delete por thread + item]
  //   D -->|deleted true| R[actualizar desde servidor]
  //   D -->|false/error| U[conservar item y explicar resultado]
  // ```
  assert.deepEqual(queue.createQueueDelete({ threadId: 'thread-1', queuedSubmissionId: 'q1' }), {
    threadId: 'thread-1', queuedSubmissionId: 'q1',
  });
  assert.equal(queue.queueDeleteConfirmed({ deleted: true }), true);
  assert.equal(queue.queueDeleteConfirmed({ deleted: false }), false);
  assert.equal(queue.queueDeleteConfirmed({}), false);
});

test('la edición conserva referencias de adjuntos de archivo incorporadas al final del texto', () => {
  // Objetivo: reemplazar el texto del usuario sin perder las rutas que buildTurnInput añadió al final.
  // ```mermaid
  // flowchart LR
  //   I[texto + referencias generadas] --> P[separar bloque reconocido]
  //   P --> E[editar solo texto visible]
  //   E --> R[reunir referencias originales una sola vez]
  // ```
  const heading = 'Attached files are available locally at these paths:';
  const refs = `${heading}\n- informe: final.txt: /tmp/informe: final.txt\n- archivo.bin: /tmp/archivo.bin`;
  const item = { id: 'q-file', clientUserMessageId: 'client-file', input: [
    { type: 'text', text: `consulta anterior\n\n${refs}` },
  ] };
  assert.equal(queue.editableQueueText(item), 'consulta anterior');
  const edit = queue.createQueueEdit({ threadId: 'thread-1', item, text: 'consulta nueva' });
  assert.equal(edit.input[0].text, `consulta nueva\n\n${refs}`);
  assert.equal(edit.input[0].text.split(heading).length - 1, 1);
  assert.equal(queue.queueAttachmentReferenceCount(item), 2);
});

test('fallan explícitamente referencias de archivo ambiguas y rangos de texto inseguros', () => {
  // Objetivo: no guardar una edición que quite referencias malformadas ni offsets text_elements obsoletos.
  // ```mermaid
  // flowchart LR
  //   I[entrada original] --> V{referencias y byte ranges válidos?}
  //   V -->|no| X[rechazar edición]
  //   V -->|sí, ranges vacíos| E[editar texto]
  //   V -->|sí, ranges activos y mismo texto| K[conservar offsets]
  //   V -->|sí, ranges activos y texto distinto| X
  // ```
  const base = { id: 'q-safe', clientUserMessageId: 'client-safe' };
  const malformed = { ...base, input: [{ type: 'text', text: 'antes\n\nAttached files are available locally at these paths:\nno es una referencia válida' }] };
  assert.throws(() => queue.createQueueEdit({ threadId: 'thread-1', item: malformed, text: 'nuevo' }), /referencias de adjuntos/i);

  const withRanges = { ...base, input: [{ type: 'text', text: 'a🙂z', text_elements: [{ byte_range: { start: 1, end: 5 } }] }] };
  assert.equal(queue.createQueueEdit({ threadId: 'thread-1', item: withRanges, text: 'a🙂z' }).input[0].text, 'a🙂z');
  assert.throws(() => queue.createQueueEdit({ threadId: 'thread-1', item: withRanges, text: 'cambio' }), /rangos byte activos/i);
  const invalidRange = { ...base, input: [{ type: 'text', text: 'hola', text_elements: [{ byte_range: { start: 3, end: 9 } }] }] };
  assert.throws(() => queue.createQueueEdit({ threadId: 'thread-1', item: invalidRange, text: 'hola' }), /rango byte de texto/i);
});

test('al editar referencias que empiezan sin prefijo, inserta separación reutilizable en ediciones sucesivas', () => {
  // Objetivo: mantener el marcador y las rutas parseables aunque la entrada original no tenga prefijo.
  // ```mermaid
  // flowchart LR
  //   I[marcador inicia el texto] --> E[añadir prefijo con doble newline]
  //   E --> P[parser reconoce referencias]
  //   P --> E2[segunda edición conserva la misma ruta]
  // ```
  const refs = 'Attached files are available locally at these paths:\n- reporte final: /tmp/reporte final.txt';
  const item = { id: 'q-prefixless', clientUserMessageId: 'client-prefixless', input: [{ type: 'text', text: refs }] };
  const first = queue.createQueueEdit({ threadId: 'thread-1', item, text: 'primera edición' });
  assert.equal(first.input[0].text, `primera edición\n\n${refs}`);
  const updated = { ...item, input: first.input };
  assert.equal(queue.editableQueueText(updated), 'primera edición');
  const second = queue.createQueueEdit({ threadId: 'thread-1', item: updated, text: 'segunda edición' });
  assert.equal(second.input[0].text, `segunda edición\n\n${refs}`);
});

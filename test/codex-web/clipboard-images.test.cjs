const test = require('node:test');
const assert = require('node:assert/strict');
const { clipboardImages, mountComposerPaste } = require('../../src/codex-web/composer/widget.js');

function imageFile(name = '', type = 'image/png', size = 12) {
  return { name, type, size, lastModified: 1 };
}

test('extracts images exposed through items and files without duplicates', () => {
  // Objetivo: admitir la representación móvil por items y evitar subir dos veces la misma imagen.
  // ```mermaid
  // flowchart LR
  //   I[items + files] --> F[filtrar imagen]
  //   F --> D[deduplicar]
  //   D --> U[un adjunto]
  // ```
  const image = imageFile('photo.png');
  const textItem = { kind: 'string', type: 'text/plain', getAsFile: () => null };
  const imageItem = { kind: 'file', type: 'image/png', getAsFile: () => image };
  const result = clipboardImages({ items: [textItem, imageItem], files: [image] });
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0], image);
  assert.equal(result.hasImages, true);
});

test('normalizes unnamed image files and ignores non-image data', () => {
  // Objetivo: dar nombres seguros a blobs de portapapeles y no convertir texto en adjunto.
  // Flujo: blob image/jpeg anónimo → image-1.jpg; texto → sin archivo.
  const result = clipboardImages({
    items: [{ kind: 'file', type: 'image/jpeg', getAsFile: () => imageFile('', 'image/jpeg') }],
    files: [{ name: 'notes.txt', type: 'text/plain', size: 4 }],
  });
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].name, 'image-1.jpg');
  assert.equal(result.files[0].type, 'image/jpeg');
});

test('preserves distinct same-metadata images exposed by clipboard items', () => {
  // Objetivo: deduplicar las vistas paralelas del navegador sin descartar imágenes legítimas parecidas.
  // Flujo: dos items distintos con igual metadata → dos adjuntos; sus reflejos en files → ninguno extra.
  const first = imageFile('same.png');
  const second = imageFile('same.png');
  const result = clipboardImages({
    items: [first, second].map((file) => ({ kind: 'file', getAsFile: () => file })),
    files: [imageFile('same.png'), imageFile('same.png')],
  });
  assert.equal(result.files.length, 2);
});

test('returns an empty result when the browser exposes no images', () => {
  // Objetivo: no fingir un pegado de imagen cuando Clipboard API no expone archivos.
  // Flujo: items/ficheros no imagen → continuar pegado normal sin adjuntos.
  const result = clipboardImages({
    items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
    files: [],
  });
  assert.deepEqual(result, { files: [], hasImages: false });
});

test('captures mixed clipboard shapes once and preserves ordinary text paste', () => {
  // Objetivo: adelantarse al listener upstream y unir items/files sin uploads duplicados ni pérdida de texto.
  // ```mermaid
  // flowchart LR
  //   P[paste captura] --> I[items + files]
  //   I --> D[deduplicar] --> U[uploadFiles una vez]
  //   T[solo texto] --> N[default del navegador]
  // ```
  let listener;
  let capture;
  const composer = { addEventListener(_name, callback, options) { listener = callback; capture = options; } };
  const prompt = { id: 'prompt' };
  const fileInput = { disabled: false };
  const uploads = [];
  mountComposerPaste({ composer, prompt, fileInput, upload: (files) => uploads.push(files) });
  const first = imageFile('one.png');
  const second = imageFile('two.png', 'image/jpeg', 17);
  let prevented = 0;
  let stopped = 0;
  listener({
    target: prompt,
    clipboardData: {
      items: [{ kind: 'file', getAsFile: () => first }, { kind: 'file', getAsFile: () => second }],
      files: [first],
    },
    preventDefault() { prevented += 1; },
    stopPropagation() { stopped += 1; },
  });
  assert.equal(capture, true);
  assert.equal(prevented, 1);
  assert.equal(uploads.length, 1);
  assert.equal(stopped, 1, 'capture prevents the upstream paste listener from uploading the same files again');
  assert.deepEqual(uploads[0].map(({ name }) => name), ['one.png', 'two.png']);
  listener({ target: prompt, clipboardData: { items: [{ kind: 'string' }], files: [] }, preventDefault() { prevented += 1; } });
  assert.equal(prevented, 1, 'plain text continues through the browser default');
  listener({
    type: 'beforeinput', inputType: 'insertFromPaste', target: prompt,
    dataTransfer: { items: [{ kind: 'file', getAsFile: () => imageFile('android.png') }], files: [] },
    preventDefault() { prevented += 1; },
  });
  assert.equal(prevented, 2);
  assert.equal(uploads.length, 2, 'beforeinput media insertion uses the same upload path');
});

test('does not intercept image paste when the composer is read-only', () => {
  // Objetivo: respetar solicitudes pendientes y campos deshabilitados sin reclamar el portapapeles.
  // Flujo: fileInput disabled → no upload, no preventDefault.
  let listener;
  const composer = { addEventListener(_name, callback) { listener = callback; } };
  let uploads = 0;
  let prevented = 0;
  mountComposerPaste({ composer, prompt: { id: 'prompt' }, fileInput: { disabled: true }, upload: () => { uploads += 1; } });
  listener({
    target: { id: 'prompt' }, clipboardData: { items: [{ kind: 'file', getAsFile: () => imageFile('locked.png') }], files: [] },
    preventDefault() { prevented += 1; },
  });
  assert.equal(uploads, 0);
  assert.equal(prevented, 0);
});

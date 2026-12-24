const test = require('node:test');
const assert = require('node:assert/strict');
const { commandPresentation, fileChangesPresentation } = require('../../src/codex-web/threads/activity.cjs');

// Objetivo: reflejar el resultado real y mantener visible una vista previa sin perder salida.
// Flujo: estado y código → indicador accesible → resumen y primeras líneas.
test('command status and output preview distinguish running, success, failure and unknown', () => {
  assert.equal(commandPresentation({status:'inProgress'}).state, 'running');
  assert.equal(commandPresentation({status:'completed', exitCode:0}).state, 'success');
  assert.equal(commandPresentation({status:'completed', exitCode:2}).state, 'failed');
  assert.equal(commandPresentation({status:'declined'}).state, 'failed');
  assert.equal(commandPresentation({}).state, 'unknown');
  const result = commandPresentation({command:'ls', status:'completed', exitCode:0, aggregatedOutput:'uno\ndos\ntres'});
  assert.equal(result.title, 'Ran ls');
  assert.equal(result.preview, 'uno\ndos');
  assert.equal(result.output, 'uno\ndos\ntres');
});

// Objetivo: evitar que un comando multilínea ocupe toda la conversación sin perder su contenido.
// Flujo: comando largo → resumen acotado → detalle con comando completo y salida.
test('long or multiline commands stay compact and remain complete in details', () => {
  const command = 'cat > file <<EOF\n' + 'x'.repeat(300) + '\nEOF';
  const result = commandPresentation({command, status:'completed', exitCode:0, aggregatedOutput:'ok'});
  assert.ok(result.title.includes('\n'));
  assert.ok(result.title.split('\n').length <= 2);
  assert.ok(result.title.length <= 190);
  assert.ok(result.title.endsWith('…'));
  assert.equal(result.details, `$ ${command}\n\nok`);
});

// Objetivo: conservar rutas y diff real, diferenciando líneas sin inventar cambios ausentes.
// Flujo: archivos reportados → líneas tipadas → presentación segura sin HTML.
test('file changes classify actual diff lines and preserve absent data', () => {
  const result = fileChangesPresentation({changes:[{path:'a.txt',diff:'@@ -1 +1 @@\n-old\n+new\n unchanged'}]});
  assert.equal(result.files[0].path, 'a.txt');
  assert.deepEqual(result.files[0].lines.map(line => line.kind), ['context','removed','added','context']);
  assert.equal(fileChangesPresentation({changes:[{path:'a.txt'}]}).files[0].lines.length, 0);
  assert.equal(fileChangesPresentation({}).files.length, 0);
});

// Objetivo: la vista usa texto seguro, conserva detalles y expone el estado sin depender del color.
// Flujo: presentación → DOM → resumen accesible y líneas de diff clasificadas.
test('compact tool DOM preserves status, details and safe diff text', () => {
  const { renderCompactTool } = require('../../src/codex-web/threads/activity-dom.cjs');
  function node(tag) { return { tag, children: [], dataset: {}, classList: { add() {} }, append(...items) { this.children.push(...items); }, replaceChildren(...items) { this.children = items; }, setAttribute(key, value) { this[key] = value; } }; }
  const doc = { createElement: node };
  const summary = node('summary');
  const body = node('pre');
  const activity = node('details');
  activity.querySelector = (selector) => selector === ':scope > summary' ? summary : selector === ':scope > pre' ? body : null;
  summary.querySelector = (selector) => selector === '.activity-title' ? (summary.titleNode ||= node('span')) : null;
  renderCompactTool(activity, {kind:'command', ...commandPresentation({command:'ls',status:'inProgress',aggregatedOutput:'first\nsecond'})}, doc);
  assert.equal(activity.dataset.status, 'running');
  assert.equal(summary.titleNode['aria-label'], 'Running ls. En proceso');
  assert.ok(summary.children.some((item) => item.textContent === 'Show details'));
  renderCompactTool(activity, {kind:'files', ...fileChangesPresentation({changes:[{path:'<x>',diff:'-old\n+new'}]})}, doc);
  assert.deepEqual(body.children.map((child) => child.className), ['diff-file','diff-removed','diff-added']);
  assert.equal(body.children[0].textContent, '<x>');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { workspacePathPresentation, workspaceLabels } = require('../../src/codex-web/grouping.cjs');

test('en Estados el metadato no repite el estado y en Carpetas lo conserva', () => {
  // Objetivo: dejar espacio al proyecto sin perder el estado en la vista por carpetas.
  // ```mermaid
  // flowchart LR
  //   M[vista] -->|Estado| F[fecha]
  //   M -->|Carpetas| E[fecha y estado]
  // ```
  const { threadMetadataText } = require('../../src/codex-web/grouping.cjs');
  assert.equal(threadMetadataText('ayer', true, true, 'active'), 'ayer');
  assert.equal(threadMetadataText('ayer', false, true, 'idle'), 'ayer · active');
  assert.equal(threadMetadataText('ayer', false, false, 'idle'), 'ayer · idle');
});

test('status metadata shows the project name and preserves the full accessible route', () => {
  // Objetivo: reducir el texto visible sin perder la ruta para distinguir proyectos homónimos.
  // ```mermaid
  // flowchart LR
  //   T[sesión en estado] --> C{cwd real?}
  //   C -->|sí| P[nombre visible y ruta completa accesible]
  //   C -->|no| N[Ruta no disponible]
  // ```
  const route='/home/jad21/proyectos/una-ruta-muy-larga/remoto';
  const item = workspacePathPresentation({cwd:route});
  assert.equal(item.text, 'una-ruta-muy-larga/remoto');
  assert.equal(item.accessibleName, `Proyecto: ${route}`);
  assert.equal(item.title, route);
  assert.equal(item.available, true);
  assert.match(item.color, /^hsl\(\d+ 65% 48%\)$/);
  assert.equal(workspacePathPresentation({cwd:route}).color, item.color);
  assert.notEqual(workspacePathPresentation({cwd:'/otro/proyecto'}).color, item.color);
  assert.equal(workspacePathPresentation({cwd:'/home/jad21/remoto/'}).text, 'jad21/remoto');
  assert.equal(workspacePathPresentation({cwd:'/'}).text, '/');
  const labels = workspaceLabels(['/a/equipo/app', '/b/equipo/app']);
  assert.notEqual(workspacePathPresentation({cwd:'/a/equipo/app'}, labels).text, workspacePathPresentation({cwd:'/b/equipo/app'}, labels).text);
  assert.deepEqual(workspacePathPresentation({cwd:'  '}),{text:'Ruta no disponible',accessibleName:'Ruta de proyecto no disponible',title:'',available:false});
  assert.deepEqual(workspacePathPresentation({}),{text:'Ruta no disponible',accessibleName:'Ruta de proyecto no disponible',title:'',available:false});
});

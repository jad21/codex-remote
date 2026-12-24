const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createSubagentNavigation,
  placeSessionControls,
  resolveSubagentPanelPlacement,
  saveDraftText,
  restoreDraftText,
  saveDraftAttachments,
  restoreDraftAttachments,
} = require('../../src/codex-web/threads/navigation.cjs');

test('session controls place agents beside skills and retain read-only navigation', () => {
  // Objetivo: conservar acceso al agente junto a Skills y en hijos de solo lectura.
  // Flujo: padre → fila superior; hijo → acceso fuera del escritor inerte.
  const topbar = { children: [], append(node) { this.children.push(node); node.parentElement = this; } };
  const childFooter = { append(node) { node.parentElement = this; } };
  const modelStatus = { querySelector: () => skill, insertBefore(node) { node.parentElement = this; } };
  const skill = {};
  const settings = {};
  const trigger = {};
  placeSessionControls({ topbar, childFooter, modelStatus, settings, trigger, readOnly: false });
  assert.equal(settings.parentElement, topbar);
  assert.equal(trigger.parentElement, modelStatus);
  placeSessionControls({ topbar, childFooter, modelStatus, settings, trigger, readOnly: true });
  assert.equal(trigger.parentElement, childFooter);
  trigger.previousElementSibling = null;
  placeSessionControls({ topbar, childFooter, modelStatus, settings, trigger, readOnly: false });
  assert.equal(trigger.parentElement, modelStatus);
});

test('parent selection stays writable while only a confirmed child becomes read-only', () => {
  // Objetivo: el modo de solo lectura depende de filiación explícita del protocolo.
  // ```mermaid
  // flowchart LR
  //   P[principal] -->|parentThreadId exacto| C[hijo solo lectura]
  //   P -->|sin parentThreadId| W[principal escribible]
  // ```
  const navigation = createSubagentNavigation();
  assert.deepEqual(navigation.select('parent'), {
    threadId: 'parent', parentThreadId: null, isChild: false, readOnly: true, classificationPending: true,
  });
  assert.deepEqual(navigation.select('parent', { id: 'parent' }), {
    threadId: 'parent', parentThreadId: 'parent', isChild: false, readOnly: false, classificationPending: false,
  });
  assert.deepEqual(navigation.select('child', { parentThreadId: 'parent' }), {
    threadId: 'child', parentThreadId: 'parent', isChild: true, readOnly: true, classificationPending: false,
  });
});

test('subagent source without parent metadata remains fail-closed and cannot enable a writer', () => {
  // Objetivo: un marcador de subagente sin filiación suficiente nunca se habilita como raíz.
  // ```mermaid
  // flowchart LR
  //   S[source subAgent] -->|sin parentThreadId| P[pendiente y solo lectura]
  //   R[relación exacta confirmada] --> C[hijo solo lectura]
  // ```
  const navigation = createSubagentNavigation();
  assert.deepEqual(navigation.select('child', { id: 'child', source: 'subAgent' }), {
    threadId: 'child', parentThreadId: null, isChild: false, readOnly: true, classificationPending: true,
  });
  assert.equal(navigation.select('child', { id: 'child', threadSource: { type: 'subAgent' } }).readOnly, true);
  assert.equal(navigation.select('child', { id: 'child', source: 'subAgent', parentThreadId: 'parent' }).isChild, true);
});

test('opening a confirmed sibling preserves the same parent and cannot infer unrelated forks', () => {
  // Objetivo: cambiar entre hermanos conserva padre y una relación desconocida no bloquea escritura.
  // ```mermaid
  // flowchart LR
  //   P --> A[hijo A]
  //   P --> B[hijo B]
  //   X[forkedFromId solamente] -. no filiación .-> W[no es hijo confirmado]
  // ```
  const navigation = createSubagentNavigation();
  assert.equal(navigation.openChild('parent', { id: 'first', parentThreadId: 'parent' }), true);
  assert.equal(navigation.select('first').readOnly, true);
  assert.equal(navigation.openChild('parent', { id: 'second', parentThreadId: 'parent' }), true);
  assert.deepEqual(navigation.select('second'), {
    threadId: 'second', parentThreadId: 'parent', isChild: true, readOnly: true, classificationPending: false,
  });
  assert.equal(navigation.openChild('parent', { id: 'bad', parentThreadId: 'other' }), false);
  assert.deepEqual(navigation.select('fork', { forkedFromId: 'parent' }), {
    threadId: 'fork', parentThreadId: 'fork', isChild: false, readOnly: false, classificationPending: false,
  });
});

test('returning to a known parent restores writable mode without losing child mapping', () => {
  // Objetivo: el padre sigue identificado al regresar desde un hilo de hijo.
  // ```mermaid
  // flowchart LR
  //   P --> C[solo lectura]
  //   C -->|volver| P[escritura restaurada]
  // ```
  const navigation = createSubagentNavigation();
  navigation.openChild('parent', { id: 'child', parentThreadId: 'parent' });
  navigation.select('child');
  assert.deepEqual(navigation.select('parent'), {
    threadId: 'parent', parentThreadId: 'parent', isChild: false, readOnly: false, classificationPending: false,
  });
  assert.deepEqual(navigation.select('child'), {
    threadId: 'child', parentThreadId: 'parent', isChild: true, readOnly: true, classificationPending: false,
  });
});

test('draft attachments stay scoped to the parent and are restored once', () => {
  // Objetivo: cambiar a un hijo no filtra adjuntos del padre y volver los recupera.
  // ```mermaid
  // flowchart LR
  //   P[draft + attachments] --> S[guardar por parent key]
  //   S --> C[hijo sin adjuntos]
  //   C -->|volver| R[restaurar parent attachments]
  // ```
  const drafts = new Map();
  const parentAttachments = [{ id: 'file-1', name: 'notes.txt' }];
  saveDraftAttachments(drafts, 'thread:parent', parentAttachments);
  assert.deepEqual(restoreDraftAttachments(drafts, 'thread:child'), []);
  assert.deepEqual(restoreDraftAttachments(drafts, 'thread:parent'), parentAttachments);
  assert.deepEqual(restoreDraftAttachments(drafts, 'thread:parent'), []);
  saveDraftAttachments(drafts, 'thread:parent', []);
  assert.equal(drafts.has('thread:parent'), false);
});

test('parent and child open agent lists above their respective footer controls', () => {
  // Objetivo: mostrar el menú junto al escritor sin perder navegación en hijos de solo lectura.
  // ```mermaid
  // flowchart LR
  //   P[padre] --> W[lista sobre el escritor]
  //   C[hijo seleccionado] --> F[lista sobre pie de navegación]
  // ```
  assert.equal(resolveSubagentPanelPlacement({ mobile: true, isChild: false }), 'composer');
  assert.equal(resolveSubagentPanelPlacement({ mobile: true, isChild: true }), 'child-footer');
  assert.equal(resolveSubagentPanelPlacement({ mobile: false, isChild: true }), 'child-footer');
  assert.equal(resolveSubagentPanelPlacement({ mobile: false, isChild: false }), 'composer');
});

test('parent composer text and attachments restore independently after visiting a child', () => {
  // Objetivo: preservar todos los datos del borrador del padre, sin filtrarlos al hijo.
  // ```mermaid
  // flowchart LR
  //   P[text + file] --> S[guardar con clave P]
  //   S --> C[clave C vacía]
  //   C --> R[restaurar texto y file en P]
  // ```
  const textDrafts = new Map();
  const attachmentDrafts = new Map();
  const attachments = [{ id: 'file-1', name: 'notes.txt' }];
  saveDraftText(textDrafts, 'thread:parent', 'borrador del padre');
  saveDraftAttachments(attachmentDrafts, 'thread:parent', attachments);
  assert.equal(restoreDraftText(textDrafts, 'thread:child'), '');
  assert.deepEqual(restoreDraftAttachments(attachmentDrafts, 'thread:child'), []);
  assert.equal(restoreDraftText(textDrafts, 'thread:parent'), 'borrador del padre');
  assert.deepEqual(restoreDraftAttachments(attachmentDrafts, 'thread:parent'), attachments);
});

test('el regreso muestra el título real del padre y conserva un respaldo claro', () => {
  // Objetivo: aprovechar el pie sin inventar nombres cuando falta el título.
  // Flujo: nombre válido → regreso con título; sin nombre → sesión principal.
  const { parentReturnPresentation } = require('../../src/codex-web/threads/navigation.cjs');
  assert.deepEqual(parentReturnPresentation('  Proyecto Alfa  '), { text: '‹ Proyecto Alfa', label: 'Volver a la sesión principal: Proyecto Alfa' });
  assert.deepEqual(parentReturnPresentation(null), { text: '‹ Sesión principal', label: 'Volver a la sesión principal' });
});

test('el menú de subagentes se cierra únicamente al interactuar fuera', () => {
  // Objetivo: cerrar el panel antes de abrir otro control sin impedir acciones internas.
  // Flujo: panel abierto + toque externo → cerrar; panel o botón propios → conservar.
  const { shouldDismissSubagentPanel } = require('../../src/codex-web/threads/navigation.cjs');
  assert.equal(shouldDismissSubagentPanel({expanded:true,insidePanel:false,insideTrigger:false}), true);
  assert.equal(shouldDismissSubagentPanel({expanded:true,insidePanel:true,insideTrigger:false}), false);
  assert.equal(shouldDismissSubagentPanel({expanded:true,insidePanel:false,insideTrigger:true}), false);
  assert.equal(shouldDismissSubagentPanel({expanded:false,insidePanel:false,insideTrigger:false}), false);
});

test('el cierre externo espera 1,5 segundos y puede cancelarse', () => {
  // Objetivo: retrasar el cierre sin afectar una reapertura o interacción posterior.
  // Flujo: toque externo → temporizador; toque interno → cancelación; nuevo toque → cierre.
  const { createDelayedSubagentClose } = require('../../src/codex-web/threads/navigation.cjs');
  let next=0, closed=0; const timers=new Map();
  const scheduler=createDelayedSubagentClose({close:()=>{closed++},setTimer:(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id},clearTimer:id=>timers.delete(id)});
  scheduler.schedule(); assert.equal(timers.get(1).ms,1500); assert.equal(closed,0);
  scheduler.cancel(); assert.equal(timers.size,0);
  scheduler.schedule(); timers.get(2).fn(); assert.equal(closed,1);
});

// Objetivo: conservar el escritor, sus borradores y adjuntos pegados desde el portapapeles móvil.
const IMAGE_EXTENSIONS = new Map([
  ['image/avif', 'avif'], ['image/gif', 'gif'], ['image/jpeg', 'jpg'],
  ['image/png', 'png'], ['image/webp', 'webp'], ['image/svg+xml', 'svg'],
]);

function clipboardImages(clipboardData) {
  const files = [];
  const itemFiles = [];
  const fileList = [...(clipboardData?.files || [])];
  for (const item of clipboardData?.items || []) {
    if (item?.kind !== 'file') continue;
    try {
      const file = item.getAsFile?.();
      if (file) itemFiles.push({ file, type: file.type || item.type || '' });
    } catch (_) { /* Algunos proveedores invalidan getAsFile durante paste. */ }
  }
  const itemSignatures = new Set();
  const objects = new Set();
  const normalize = ({ file, type }) => {
    if (!file || typeof type !== 'string' || !type.startsWith('image/')) return null;
    const name = file.name?.trim() || `image-${files.length + 1}.${IMAGE_EXTENSIONS.get(type.toLowerCase()) || 'png'}`;
    return file.name === name && file.type === type ? file : new File([file], name, {
      type,
      lastModified: file.lastModified || Date.now(),
    });
  };
  const signature = ({ file }) => `${file.name || ''}\u0000${file.size}\u0000${file.lastModified || 0}`;
  for (const candidate of itemFiles) {
    if (objects.has(candidate.file)) continue;
    objects.add(candidate.file);
    const normalized = normalize(candidate);
    if (!normalized) continue;
    files.push(normalized);
    itemSignatures.add(signature(candidate));
  }
  for (const file of fileList) {
    if (!file) continue;
    const candidate = { file, type: file?.type || '' };
    if (objects.has(file) || itemSignatures.has(signature(candidate))) continue;
    objects.add(file);
    const normalized = normalize(candidate);
    if (normalized) files.push(normalized);
  }
  return { files, hasImages: files.length > 0 };
}

if (typeof module !== 'undefined') module.exports = { clipboardImages };

function mountComposerPaste({ composer, prompt, fileInput, upload }) {
  const pasteImage = (event) => {
    if (event.target !== prompt && event.target?.id !== prompt?.id) return;
    if (event.type === 'beforeinput' && event.inputType !== 'insertFromPaste') return;
    const result = clipboardImages(event.clipboardData || event.dataTransfer);
    if (!result.hasImages || fileInput?.disabled || typeof upload !== 'function') return;
    if (upload(result.files) === false) return;
    event.preventDefault();
    event.stopPropagation?.();
  };
  composer.addEventListener('paste', pasteImage, true);
  composer.addEventListener('beforeinput', pasteImage, true);
}

if (typeof module !== 'undefined') module.exports.mountComposerPaste = mountComposerPaste;

// Refleja las opciones reales del diálogo sin duplicar sus reglas de negocio.
function syncComposerSelector(source, target, blocked) {
  target.replaceChildren(...[...source.options].map((option) => option.cloneNode(true)));
  target.value = source.value;
  target.disabled = Boolean(blocked || source.disabled || !source.options.length);
}

// Reutiliza el evento de configuración existente para mantener validación y persistencia.
function applyComposerSelection(source, target) {
  source.value = target.value;
  source.dispatchEvent(new Event('change', { bubbles: true }));
}

// Reubica la etiqueta original sin sustituir el input ni sus eventos.
function placeComposerAttachment(modelStatus, fileInput) {
  const attachment = fileInput?.closest('.file-picker');
  if (!modelStatus || !attachment) return;
  const skills = modelStatus.querySelector('.skill-picker');
  if (skills) skills.after(attachment);
  else modelStatus.insertBefore(attachment, modelStatus.querySelector('.submission-control, .context-indicator') || null);
}

if (typeof module !== 'undefined') Object.assign(module.exports, { syncComposerSelector, applyComposerSelection, placeComposerAttachment });

// El orden del DOM coincide con el visual y con la navegación por teclado.
function orderComposerSubmission(container) {
  const group = container?.querySelector('.submission-control');
  const send = group?.querySelector('#send');
  const enqueue = group?.querySelector('#enqueue-message');
  if (send && enqueue) group.insertBefore(enqueue, send);
}

// Objetivo: esperar la confirmación del teclado antes de procesar un toque de envío o cola.
function mountComposerImeSubmit({ composer, prompt, getComposerKey, report = () => {} }) {
  if (!composer || !prompt || typeof getComposerKey !== 'function') return;
  let composing = false;
  let settling = false;
  let pending = null;
  let replaying = false;
  let quietTimer = null;
  let timeout = null;
  function cancel() {
    pending = null;
    if (quietTimer !== null) clearTimeout(quietTimer);
    if (timeout !== null) clearTimeout(timeout);
    quietTimer = null;
    timeout = null;
    settling = false;
  }
  function settle() {
    if (quietTimer !== null) clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
      quietTimer = null;
      if (composing) return;
      settling = false;
      if (!pending) return;
      const intent = pending;
      cancel();
      if (getComposerKey() !== intent.key) return;
      if (!intent.button.isConnected || intent.button.disabled) { report('No se pudo enviar. El borrador se conserva.'); return; }
      replaying = true;
      try { composer.requestSubmit(intent.button); }
      finally { replaying = false; }
    }, 100);
  }
  prompt.addEventListener('compositionstart', () => { composing = true; });
  prompt.addEventListener('compositionend', () => { composing = false; settling = true; settle(); });
  prompt.addEventListener('input', () => { if (settling && !composing) settle(); });
  composer.addEventListener('submit', (event) => {
    const button = event.submitter;
    if (replaying || !button || !['send', 'enqueue-message'].includes(button.id)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (pending) return;
    pending = { key: getComposerKey(), button };
    settling = true;
    timeout = setTimeout(() => { cancel(); report('El teclado no confirmó el texto. Intenta enviar nuevamente; el borrador se conserva.'); }, 2500);
    if (composing) prompt.blur();
    else settle();
  }, true);
  document.addEventListener('conversation-selection-changed', cancel);
}

// Crea selectores nativos sobre el modelo y razonamiento para permitir selección táctil.
function mountComposerSelectors(doc) {
  const fields = doc.getElementById('settings-fields');
  if (!fields) return;
  const pairs = [];
  for (const [textId, sourceId, label] of [
    ['selected-model', 'setting-model', 'Modelo para el próximo turno'],
    ['selected-reasoning', 'setting-effort', 'Razonamiento para el próximo turno'],
  ]) {
    const text = doc.getElementById(textId);
    const source = doc.getElementById(sourceId);
    if (!text || !source || text.parentElement?.classList.contains('composer-inline-selector')) continue;
    const wrapper = doc.createElement('span');
    wrapper.className = 'composer-inline-selector';
    const select = doc.createElement('select');
    select.setAttribute('aria-label', label);
    text.before(wrapper);
    wrapper.append(text, select);
    select.addEventListener('change', () => applyComposerSelection(source, select));
    pairs.push({ source, select });
  }
  const sync = () => { for (const { source, select } of pairs) syncComposerSelector(source, select, fields.disabled); };
  if (pairs.length) {
    new MutationObserver(sync).observe(fields, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });
    sync();
  }
}

// La extracción se prueba sin DOM; el navegador activa el flujo existente de uploadFiles.
(() => {
  if (typeof document === 'undefined') return;
  const composer = document.getElementById('composer');
  const toggle = document.getElementById('composer-fold-toggle');
  if (!composer) return;
  mountComposerSelectors(document);
  const prompt = document.getElementById('prompt');
  const fileInput = document.getElementById('file-input');
  orderComposerSubmission(composer);
  if (prompt) mountComposerImeSubmit({
    composer, prompt,
    getComposerKey: () => { try { return state.composerKey; } catch (_) { return null; } },
    report: message => { if (typeof notice === 'function') notice(message); },
  });
  if (prompt) mountComposerPaste({
    composer,
    prompt,
    fileInput,
    upload: (files) => typeof window.uploadFiles === 'function' ? window.uploadFiles(files) : false,
  });
  if (!toggle) return;
  const modelStatus = document.getElementById('selected-model-status');
  placeComposerAttachment(composer.querySelector('.composer-tools'), fileInput);
  const slot = document.createElement('span');
  slot.className = 'composer-fold-slot';
  slot.append(toggle);
  const contextIndicator = modelStatus.querySelector('.context-indicator');
  modelStatus.insertBefore(slot, contextIndicator || null);
  function setExpanded(expanded) {
    composer.classList.toggle('composer-collapsed', !expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    const label = expanded ? 'Ocultar escritor' : 'Mostrar escritor';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }
  toggle.addEventListener('click', () => {
    setExpanded(toggle.getAttribute('aria-expanded') !== 'true');
  });
  toggle.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'false') {
      setExpanded(true);
      toggle.focus();
    }
  });
})();

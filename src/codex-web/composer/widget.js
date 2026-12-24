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
  else modelStatus.insertBefore(attachment, modelStatus.querySelector('.context-indicator') || null);
}

if (typeof module !== 'undefined') Object.assign(module.exports, { syncComposerSelector, applyComposerSelection, placeComposerAttachment });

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
  if (prompt) mountComposerPaste({
    composer,
    prompt,
    fileInput,
    upload: (files) => typeof window.uploadFiles === 'function' ? window.uploadFiles(files) : false,
  });
  if (!toggle) return;
  const modelStatus = document.getElementById('selected-model-status');
  placeComposerAttachment(modelStatus, fileInput);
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

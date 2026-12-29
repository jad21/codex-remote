// Objetivo: mostrar imágenes adjuntas en un diálogo y recuperar vistas del anfitrión cuando corresponda.
function hostImageUrl(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null;
  return `/api/host-images?${new URLSearchParams({ path })}`;
}

// Presenta únicamente imágenes rasterizadas inline y evita exponer sus bytes como texto.
function inlineImageSource(value) {
  return typeof value === 'string' && /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(value) ? value : null;
}

function imageContentLabel(value) {
  return typeof value === 'string' && /^data:/i.test(value) ? '[Imagen adjunta]' : `[Image: ${value || 'remote image'}]`;
}

function attachImagePreview(link, image, attachment, open) {
  let triedHost = false;
  image.addEventListener('error', () => {
    const fallback = hostImageUrl(attachment.path);
    if (!triedHost && fallback) { triedHost = true; image.src = fallback; }
  });
  link.removeAttribute('download');
  link.setAttribute('aria-label', `Ver imagen ${attachment.name}`);
  link.title = `Ver imagen ${attachment.name}`;
  link.addEventListener('click', (event) => {
    event.preventDefault();
    open(image.src, attachment.name);
  });
}

function openImagePreview(src, name) {
  const dialog = document.createElement('dialog');
  dialog.className = 'image-preview-dialog';
  dialog.setAttribute('aria-label', `Vista previa de ${name}`);
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'image-preview-close';
  close.setAttribute('aria-label', 'Cerrar vista previa'); close.textContent = '×';
  const image = document.createElement('img');
  image.src = src; image.alt = name;
  const error = document.createElement('p');
  error.textContent = 'No se pudo cargar esta imagen.'; error.hidden = true;
  image.addEventListener('error', () => { image.hidden = true; error.hidden = false; });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.append(close, image, error); document.body.append(dialog);
  dialog.showModal(); close.focus();
}

if (typeof module !== 'undefined' && module.exports) module.exports = { hostImageUrl, attachImagePreview, inlineImageSource, imageContentLabel };
if (typeof globalThis !== 'undefined') globalThis.CodexImagePreview = { attachImagePreview, openImagePreview, inlineImageSource, imageContentLabel };

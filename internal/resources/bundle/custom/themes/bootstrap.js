// Objetivo: aplicar la última paleta local validada antes de que se dibuje la interfaz.
(() => {
  try {
    const selected = localStorage.getItem('codex-web-theme-selection-v2') || localStorage.getItem('codex-web-theme-v1');
    const cached = JSON.parse(localStorage.getItem('codex-web-theme-palette-v1') || 'null');
    if (!cached || cached.id !== selected || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(cached.id)
      || !['light', 'dark'].includes(cached.mode) || !cached.colors || typeof cached.colors !== 'object'
      || Array.isArray(cached.colors)) return;
    const entries = Object.entries(cached.colors);
    if (!entries.length || entries.length > 64 || !cached.colors['--page-bg'] || !cached.colors['--text']
      || entries.some(([key, value]) => !/^--[a-z-]+$/.test(key) || typeof value !== 'string' || !/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value))) return;
    // El script legacy posterior solo entiende los modos base; conserva la selección exacta por separado.
    try {
      localStorage.setItem('codex-web-theme-selection-v2', selected);
      localStorage.setItem('codex-web-theme-v1', cached.mode);
    } catch (_) { /* El modo ya puede estar guardado aunque el almacenamiento sea de solo lectura. */ }
    document.documentElement.dataset.theme = cached.mode;
    for (const [key, value] of entries) document.documentElement.style.setProperty(key, value);
    globalThis.CodexThemeBootstrapTokens = entries.map(([key]) => key);
  } catch (_) { /* Sin caché local, el catálogo normal recupera la preferencia compartida. */ }
})();

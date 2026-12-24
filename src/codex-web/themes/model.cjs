// Valida catálogos locales antes de exponer IDs o valores como propiedades CSS.
(() => {
const colorTokens = Object.freeze([
  'page-bg', 'text', 'border', 'border-subtle', 'button-bg', 'button-hover', 'sidebar-bg', 'thread-active',
  'muted', 'muted-strong', 'input-text', 'panel-bg', 'control-bg', 'notice-text', 'notice-bg', 'notice-border',
  'jump-border', 'jump-bg', 'jump-hover', 'focus', 'empty', 'link', 'link-hover', 'quote-border', 'quote-text',
  'code-bg', 'pre-text', 'user-bg', 'activity-bg', 'activity-text', 'activity-output', 'request-border', 'request-bg',
  'request-output', 'request-control-border', 'drop-bg', 'attachment-text', 'composer-bg', 'success', 'success-text',
  'match-bg', 'match-outline', 'shadow', 'floating-shadow', 'scrim',
]);
const colorSet = new Set(colorTokens);
const colorPattern = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;
const idPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;
const STORAGE_KEY = 'codex-web-theme-v1';
const builtins = Object.freeze([
  { id: 'light', name: 'Light', mode: 'light', colors: null, builtIn: true },
  { id: 'dark', name: 'Dark', mode: 'dark', colors: null, builtIn: true },
]);

function validTheme(value) {
  if (!value || typeof value !== 'object' || !idPattern.test(value.id || '')
    || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 64
    || !['light', 'dark'].includes(value.mode) || !value.colors || typeof value.colors !== 'object'
    || Array.isArray(value.colors) || Object.keys(value.colors).length !== colorTokens.length) return false;
  return colorTokens.every((token) => Object.hasOwn(value.colors, token)
    && typeof value.colors[token] === 'string' && colorPattern.test(value.colors[token]))
    && Object.keys(value.colors).every((token) => colorSet.has(token));
}

function createThemePreference(storage = null) {
  let themes = [...builtins];
  let fallback = 'dark';
  let invalidCount = 0;
  let ready = false;
  let error = false;
  let preference = 'system';
  function stored(value) {
    try { return storage?.getItem(STORAGE_KEY) ?? value; }
    catch { return value; }
  }
  function persist(value) {
    try {
      if (value === 'system') storage?.removeItem(STORAGE_KEY);
      else storage?.setItem(STORAGE_KEY, value);
    } catch { /* La selección sigue aplicada aunque el navegador bloquee storage. */ }
  }
  preference = stored('system');
  if (!['system', 'light', 'dark'].includes(preference) && !idPattern.test(preference)) preference = 'system';
  function find(id) { return id === 'system' ? { id: 'system', name: 'System', mode: null, colors: null } : themes.find((theme) => theme.id === id) || null; }
  function options() { return [find('system'), ...themes]; }
  function sync(value) {
    if (value === 'system' || find(value)) preference = value;
    else preference = fallback;
    persist(preference);
    return preference;
  }
  return {
    loadCatalog(response) {
      if (!response || !Array.isArray(response.themes)) {
        error = true;
        ready = true;
        themes = [...builtins];
        fallback = 'dark';
        if (!find(preference)) sync(fallback);
        return options();
      }
      const seen = new Set();
      const valid = response.themes.filter((theme) => {
        if (!validTheme(theme) || seen.has(theme.id)) return false;
        seen.add(theme.id);
        return true;
      });
      for (const builtin of builtins) {
        if (!seen.has(builtin.id)) valid.push(builtin);
      }
      themes = valid;
      fallback = find(response.fallback)?.id || 'dark';
      invalidCount = Math.max(0, Number.isInteger(response.invalidCount) ? response.invalidCount : 0)
        + response.themes.filter((theme) => !validTheme(theme)).length;
      ready = true;
      error = false;
      if (!find(preference)) sync(fallback);
      return options();
    },
    fail() {
      error = true;
      ready = true;
      themes = [...builtins];
      fallback = 'dark';
      if (!find(preference)) sync(fallback);
      return options();
    },
    get: () => preference,
    set(value) {
      if (!find(value)) throw new TypeError('Tema no disponible');
      preference = value;
      persist(preference);
      return preference;
    },
    sync,
    options,
    theme: (id) => find(id),
    palette(id) {
      const selected = find(id);
      if (!selected?.colors) return null;
      return Object.fromEntries(colorTokens.map((token) => [`--${token}`, selected.colors[token]]));
    },
    status: () => ({ ready, error, invalidCount, fallback }),
  };
}

const domain = { colorTokens, createThemePreference, validTheme };
if (typeof module !== 'undefined') module.exports = domain;
if (typeof globalThis !== 'undefined') globalThis.CodexThemeDomain = domain;
})();

// Descubre temas validados por Go, mantiene la preferencia local y aplica solo tokens permitidos.
const codexThemeController = (() => {
  const legacy = globalThis.CodexTheme;
  const storageKey = 'codex-web-theme-v1';
  let storage = null;
  try { storage = window.localStorage; } catch (error) {
    console.warn('El navegador no permite persistir la selección de tema.', error);
  }
  const preference = CodexThemeDomain.createThemePreference(storage);
  const listeners = new Set();
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  let appliedTokens = [];

  function notify() {
    for (const listener of listeners) listener({
      preference: preference.get(), effective: effectiveTheme(), status: preference.status(),
    });
  }
  function effectiveTheme() {
    return preference.get() === 'system' ? (media.matches ? 'dark' : 'light') : preference.get();
  }
  function apply() {
    const selected = preference.theme(preference.get());
    if (!selected && preference.get() !== 'system') return;
    if (!selected || selected.id === 'system') {
      for (const token of appliedTokens) document.documentElement.style.removeProperty(token);
      appliedTokens = [];
      legacy?.setPreference('system');
      return;
    }
    const baseMode = selected.mode === 'light' ? 'light' : 'dark';
    legacy?.setPreference(baseMode);
    document.documentElement.dataset.theme = baseMode;
    for (const token of appliedTokens) document.documentElement.style.removeProperty(token);
    const palette = preference.palette(selected.id);
    appliedTokens = [];
    if (!palette) return;
    for (const [token, value] of Object.entries(palette)) {
      if (!/^--[a-z-]+$/.test(token) || !/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value)) continue;
      document.documentElement.style.setProperty(token, value);
      appliedTokens.push(token);
    }
    preference.set(selected.id);
  }
  function setPreference(value) {
    const result = preference.set(value);
    apply();
    notify();
    return result;
  }
  function catalog() {
    return preference.options().map((theme) => ({
      ...theme,
      description: theme.id === 'system' ? 'Browser / OS'
        : theme.colors ? (theme.mode === 'dark' ? 'Dark palette' : 'Light palette')
          : `Always ${theme.mode}`,
    }));
  }
  function nextPreference() {
    const options = catalog();
    const index = options.findIndex((theme) => theme.id === preference.get());
    return options[(index + 1) % options.length]?.id || 'system';
  }
  const controller = Object.freeze({
    catalog,
    cycle() { return setPreference(nextPreference()); },
    effectiveTheme,
    nextPreference,
    preference: () => preference.get(),
    setPreference,
    status: preference.status,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
  globalThis.CodexTheme = controller;

  function load() {
    fetch('/api/themes', { cache: 'no-store' }).then((response) => {
      if (!response.ok) throw new Error('Theme catalog is unavailable');
      return response.json();
    }).then((data) => {
      preference.loadCatalog(data);
      apply();
      notify();
    }).catch(() => {
      preference.fail();
      apply();
      notify();
    });
  }
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    preference.sync(event.key === null ? 'system' : event.newValue || 'system');
    apply();
    notify();
  });
  if (media.addEventListener) media.addEventListener('change', () => {
    if (preference.get() === 'system') { apply(); notify(); }
  });
  apply();
  load();
  return controller;
})();

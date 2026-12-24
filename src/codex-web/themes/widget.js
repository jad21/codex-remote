// Descubre temas validados y sincroniza la preferencia compartida sin perder el arranque local.
const codexThemeController = (() => {
  const legacy = globalThis.CodexTheme;
  const storageKey = 'codex-web-theme-v1';
  const selectionKey = 'codex-web-theme-selection-v2';
  let storage = null;
  try { storage = window.localStorage; } catch (error) {
    console.warn('El navegador no permite persistir la selección de tema.', error);
  }
  const preference = CodexThemeDomain.createThemePreference(storage);
  const listeners = new Set();
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  let appliedTokens = Array.isArray(globalThis.CodexThemeBootstrapTokens) ? globalThis.CodexThemeBootstrapTokens : [];
  const paletteCacheKey = 'codex-web-theme-palette-v1';
  function cachePalette(theme, colors) {
    try {
      if (theme && colors) storage?.setItem(paletteCacheKey, JSON.stringify({ id: theme.id, mode: theme.mode, colors }));
      else storage?.removeItem(paletteCacheKey);
    } catch (_) { /* El tema sigue funcionando aunque el navegador bloquee el almacenamiento. */ }
  }
  const persistenceStatus = document.createElement('p');
  persistenceStatus.className = 'preferences-note';
  persistenceStatus.setAttribute('role', 'status');
  document.getElementById('theme-summary')?.after(persistenceStatus);

  async function requestPreference(path, method, theme) {
    const options = { method, cache: 'no-store' };
    if (theme !== undefined) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify({ theme });
    }
    const response = await fetch(path, options);
    if (!response.ok) throw new Error('Theme preference unavailable');
    return response.json();
  }
  const shared = CodexThemeDomain.createSharedThemeSync({
    read: () => requestPreference('/api/preferences/theme', 'GET'),
    write: (id, migrate) => requestPreference(migrate ? '/api/preferences/theme/migrate' : '/api/preferences/theme', migrate ? 'POST' : 'PUT', id),
    adopt(id) { preference.set(id); apply(); notify(); },
    onError(error) { persistenceStatus.textContent = error ? 'No se pudo sincronizar la preferencia de tema con el servidor.' : ''; },
  });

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
      cachePalette(null, null);
      legacy?.setPreference('system');
      return;
    }
    const baseMode = selected.mode === 'light' ? 'light' : 'dark';
    legacy?.setPreference(baseMode);
    document.documentElement.dataset.theme = baseMode;
    for (const token of appliedTokens) document.documentElement.style.removeProperty(token);
    const palette = preference.palette(selected.id);
    appliedTokens = [];
    if (!palette) { cachePalette(null, null); return; }
    for (const [token, value] of Object.entries(palette)) {
      if (!/^--[a-z-]+$/.test(token) || !/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value)) continue;
      document.documentElement.style.setProperty(token, value);
      appliedTokens.push(token);
    }
    cachePalette(selected, palette);
    preference.set(selected.id);
  }
  function setPreference(value) {
    const result = preference.set(value);
    apply();
    notify();
    void shared.save(result);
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
      void shared.load(preference.get());
    }).catch(() => {
      preference.fail();
      apply();
      notify();
    });
  }
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== selectionKey && event.key !== null) return;
    // La clave legacy solo representa el modo de color cuando existe una selección v2.
    if (event.key === storageKey) {
      try { if (storage?.getItem(selectionKey)) return; } catch (_) { /* Usar el dato del evento. */ }
    }
    preference.sync(event.key === null ? 'system' : event.newValue || 'system');
    apply();
    notify();
  });
  // Al volver a la página se recuperan cambios realizados desde otro dispositivo.
  window.addEventListener('focus', () => { if (preference.status().ready) void shared.load(preference.get()); });
  if (media.addEventListener) media.addEventListener('change', () => {
    if (preference.get() === 'system') { apply(); notify(); }
  });
  apply();
  load();
  return controller;
})();

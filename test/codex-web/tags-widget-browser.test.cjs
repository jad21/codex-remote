const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

// Objetivo: comprobar en DOM real el picker, asignación y filtro en móvil y escritorio.
// Flujo: catálogo compartido → asignar/crear → filtrar → verificar interacción sin overflow.
test('tag editor and filter remain usable on mobile and desktop viewports', async (t) => {
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => fs.existsSync(candidate));
  assert.ok(chrome, 'Chromium is required for the real-DOM tag integration fixture');
  const model = fs.readFileSync(require.resolve('../../src/codex-web/tags/model.cjs'), 'utf8');
  const widget = fs.readFileSync(require.resolve('../../src/codex-web/tags/widget.js'), 'utf8');
  const hold = fs.readFileSync(require.resolve('../../src/codex-web/conversation-actions/hold.js'), 'utf8');
  const navigation = fs.readFileSync(require.resolve('../../src/codex-web/threads/navigation.cjs'), 'utf8');
  const css = fs.readFileSync(require.resolve('../../src/codex-web/tags/tags.css'), 'utf8');
  const fixture = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><body style="margin:0;color:#eee;background:#17191d;font:16px sans-serif"><aside id="sidebar-content"><div class="thread-view-controls"></div></aside><form id="search-form"></form><ol id="search-results"><li><a href="/thread/thread-a">A</a></li><li><a href="/thread/thread-b">B</a></li></ol><nav id="threads"><div class="thread-row" data-thread-id="thread-a"><a href="#"><strong>Conversación A</strong></a><button class="thread-pin" aria-label="Fijar conversación A">Pin</button></div><div class="thread-row" data-thread-id="thread-b"><a href="#"><strong>Conversación B</strong></a><button class="thread-pin" aria-label="Fijar conversación B">Pin</button></div></nav><output id="result"></output><script>window.addEventListener('error', (event) => { document.querySelector('#result').textContent = 'ERROR: ' + event.message; }); window.addEventListener('unhandledrejection', (event) => { document.querySelector('#result').textContent = 'REJECTION: ' + event.reason; });</script><script>
    let snapshot = { storeId: 'store-1', revision: 1, tags: [{ id: 'tag-a', name: 'Trabajo', color: '#336699' }], assignments: { 'thread-a': ['tag-a'] } };
    let failNextAssignment = false; let assignmentAttempts = 0;
    window.pinActionCount = 0;
    window.copiedLink = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.copiedLink = value; } } });
    document.querySelectorAll('.thread-pin').forEach((pin) => pin.addEventListener('click', () => { window.pinActionCount++; }));
    window.fetch = async (url, options = {}) => {
      if (options.method === 'POST') {
        const body = JSON.parse(options.body); const tag = { id: 'tag-new', name: body.name, color: body.color };
        snapshot = { ...snapshot, revision: snapshot.revision + 1, tags: [...snapshot.tags, tag] };
        return { ok: true, json: async () => snapshot };
      }
      if (options.method === 'PUT') {
        assignmentAttempts++;
        if (failNextAssignment) { failNextAssignment = false; return { ok: false, json: async () => ({ error: 'fixture assignment unavailable' }) }; }
        const body = JSON.parse(options.body); snapshot = { ...snapshot, revision: snapshot.revision + 1,
          assignments: { ...snapshot.assignments, [body.threadId]: body.tagIds } };
        return { ok: true, json: async () => snapshot };
      }
      return { ok: true, json: async () => snapshot };
    };
    ${hold}\n${model}\n${navigation}\n${widget}
    (async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      window.simulatedCalls = [];
      const simulatedRPC = async (method, params) => { window.simulatedCalls.push({ method, params }); return {}; };
      tagsWidget.configureConversationActions({ rpc: simulatedRPC, isReady: () => true, validateRemoval: async () => true, isActive: () => false, refreshThreads: async () => {} });
      for (const row of document.querySelectorAll('.thread-row')) tagsWidget.decorateRow(row, row.dataset.threadId, null);
      const rowB = document.querySelector('[data-thread-id="thread-b"]');
      const menu = rowB.querySelector('.thread-row-actions');
      const menuTrigger = menu?.querySelector('summary'); menuTrigger?.click();
      const hasSeparateActions = menu?.querySelector('[data-action="tags"]')?.textContent === 'Tags'
        && menu?.querySelector('.thread-pin')?.getAttribute('aria-label') === 'Fijar conversación B'
        && menu?.querySelector('[data-action="archive"]')?.disabled === false
        && menu?.querySelector('[data-action="delete"] .conversation-hold-description')?.textContent.includes('permanentemente esta conversación y sus conversaciones descendientes')
        && !rowB.querySelector('button button');
      tagsWidget.configureConversationActions({ rpc: simulatedRPC, isReady: () => true, validateRemoval: async () => true, isActive: (threadId) => threadId === 'thread-b', refreshThreads: async () => {} });
      const activeThreadActionsDisabled = rowB.querySelector('[data-action="archive"]').disabled && rowB.querySelector('[data-action="delete"]').disabled;
      tagsWidget.configureConversationActions({ rpc: simulatedRPC, isReady: () => true, validateRemoval: async () => true, isActive: () => false, refreshThreads: async () => {} });
      // Objetivo: copiar la ruta del hilo sin abrirlo ni marcarlo como leído.
      const beforePath = location.href;
      menu?.querySelector('[data-action="copy-link"]')?.click();
      await new Promise(resolve => setTimeout(resolve, 10));
      const copiedWithoutNavigation = window.copiedLink.endsWith('/thread/thread-b') && location.href === beforePath;
      menuTrigger?.click();
      // Objetivo: permitir copia manual si HTTP o el navegador bloquean el portapapeles.
      let manualLink = '';
      navigator.clipboard.writeText = async () => { throw new Error('blocked'); };
      document.execCommand = () => false;
      window.prompt = (_label, value) => { manualLink = value; return null; };
      menu?.querySelector('[data-action="copy-link"]')?.click();
      await new Promise(resolve => setTimeout(resolve, 10));
      const fallbackWithoutNavigation = manualLink.endsWith('/thread/thread-b') && location.href === beforePath;
      menuTrigger?.click();
      menu?.querySelector('.thread-pin')?.click();
      const pinActionPreserved = window.pinActionCount === 1;
      menuTrigger?.click();
      menu?.querySelector('[data-action="tags"]')?.click();
      const editorOpen = document.querySelector('.tag-editor-dialog').open;
      const name = document.querySelector('.tag-create input[type="text"]'); name.value = 'Urgente'; name.dispatchEvent(new Event('input', { bubbles: true }));
      const preview = document.querySelector('.tag-create .conversation-tag');
      const colorPicker = document.querySelector('.tag-create input[type="color"]');
      document.querySelector('.tag-create button').click();
      await new Promise((resolve) => setTimeout(resolve, 40));
      const assigned = snapshot.assignments['thread-b']?.includes('tag-new') === true;
      const dialog = document.querySelector('.tag-editor-dialog');
      const editorSearch = dialog.querySelector('input[type="search"]'); editorSearch.value = 'Trabajo'; editorSearch.dispatchEvent(new Event('input', { bubbles: true }));
      const editButton = [...dialog.querySelectorAll('.tag-editor-row button')].find((button) => button.textContent === 'Editar');
      editButton.click();
      const editName = dialog.querySelector('[aria-label="Editar nombre de Trabajo"]'); editName.value = 'Trabajo sin guardar'; editName.dispatchEvent(new Event('input', { bubbles: true }));
      snapshot = { ...snapshot, revision: snapshot.revision + 1, tags: [...snapshot.tags, { id: 'tag-external', name: 'Externo', color: '#FFFFFF' }] };
      tagsWidget.handleNotification('codex-web/tags/updated', snapshot);
      const editorPreserved = dialog.querySelector('input[type="search"]')?.value === 'Trabajo'
        && dialog.querySelector('[aria-label="Editar nombre de Trabajo"]')?.value === 'Trabajo sin guardar';
      dialog.querySelector('.tag-inline-edit button:last-child').click();
      const createName = dialog.querySelector('[aria-label="Nombre del tag"]'); createName.value = 'Sin asignar'; createName.dispatchEvent(new Event('input', { bubbles: true }));
      failNextAssignment = true;
      dialog.querySelector('.tag-create button').click();
      await new Promise((resolve, reject) => {
        const expected = 'Tag creado, pero no asignado: fixture assignment unavailable';
        const observer = new MutationObserver(() => {
          if (dialog.querySelector('.tag-editor-message')?.textContent !== expected) return;
          observer.disconnect(); clearTimeout(timeout); resolve();
        });
        observer.observe(dialog, { childList: true, subtree: true, characterData: true });
        const timeout = setTimeout(() => { observer.disconnect(); reject(new Error('assignment error was not rendered')); }, 1000);
      });
      const failureMessage = dialog.querySelector('.tag-editor-message')?.textContent || '';
      const createPreserved = dialog.querySelector('[aria-label="Nombre del tag"]')?.value === 'Sin asignar'
        && dialog.querySelector('input[type="search"]')?.value === 'Trabajo';
      const noFalseSuccess = failureMessage === 'Tag creado, pero no asignado: fixture assignment unavailable'
        && snapshot.assignments['thread-b']?.includes('tag-new') === true
        && !snapshot.assignments['thread-b']?.includes('tag-newer');
      dialog.querySelector('button:last-child').click();
      menuTrigger.click();
      const expectedAction = window.innerWidth < 600 ? 'archive' : 'delete';
      const holdAction = rowB.querySelector('[data-action="' + expectedAction + '"]');
      holdAction.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, isPrimary: true, button: 0, clientX: 10, clientY: 10 }));
      await new Promise((resolve) => setTimeout(resolve, 3100));
      document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, button: 0, bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 20));
      const actionCallCorrect = window.simulatedCalls.length === 1 && window.simulatedCalls[0].method === 'thread/' + expectedAction
        && window.simulatedCalls[0].params.threadId === 'thread-b';
      const filter = document.querySelector('.tag-filter'); filter.open = true;
      const options = [...document.querySelectorAll('.tag-filter-options label')];
      const workCheckbox = options.find((label) => label.textContent.includes('Trabajo'))?.querySelector('input');
      workCheckbox.checked = true; workCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
      // El filtro pertenece a buscar y limita sus resultados sin repetirlo en el menú.
      const filterInSearch = document.querySelector('#search-form .tag-filter') === filter && !document.querySelector('#sidebar-content .tag-filter');
      const filteredSearchResults = !document.querySelector('#search-results li:first-child').hidden && document.querySelector('#search-results li:last-child').hidden;
      const hiddenB = rowB.classList.contains('tag-filter-hidden');
      tagsWidget.decorateRow(rowB, 'thread-b', 'thread-b');
      const preservedSelected = !rowB.classList.contains('tag-filter-hidden') && rowB.querySelector('.tag-filter-notice')?.textContent === 'Fuera del filtro';
      const mobileSafe = [...document.querySelectorAll('.tag-filter, .tag-editor-dialog')].every((node) => node.getBoundingClientRect().right <= window.innerWidth + 1);
      document.querySelector('#result').textContent = JSON.stringify({ hasSeparateActions, activeThreadActionsDisabled, actionCallCorrect, copiedWithoutNavigation, fallbackWithoutNavigation, pinActionPreserved, editorOpen, assigned, preview: preview.textContent,
        colorPicker: colorPicker.type, editorPreserved, createPreserved, noFalseSuccess, assignmentAttempts,
        hiddenB, preservedSelected, mobileSafe, filterInSearch, filteredSearchResults });
    })();
  </script></body>`;
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  for (const viewportWidth of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width: viewportWidth, height: 844 }, isMobile: viewportWidth < 600, hasTouch: viewportWidth < 600 });
    t.after(() => page.close());
    await page.clock.install();
    await page.route('http://codex.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: fixture }));
    await page.goto('http://codex.test/');
    await page.clock.runFor(5000);
    await page.waitForFunction(() => Boolean(document.querySelector('#result')?.textContent));
    const result = await page.locator('#result').textContent();
    assert.ok(result, 'Playwright fixture must report its DOM assertions');
    assert.deepEqual(JSON.parse(result), { hasSeparateActions: true, activeThreadActionsDisabled: true, actionCallCorrect: true, copiedWithoutNavigation: true, fallbackWithoutNavigation: true, pinActionPreserved: true, editorOpen: true, assigned: true, preview: 'Urgente', colorPicker: 'color',
      editorPreserved: true, createPreserved: true, noFalseSuccess: true, assignmentAttempts: 2,
      hiddenB: true, preservedSelected: true, mobileSafe: true, filterInSearch: true, filteredSearchResults: true });
  }
});

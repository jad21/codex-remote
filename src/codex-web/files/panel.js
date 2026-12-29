// Objetivo: explorar, previsualizar, editar y gestionar el Git de la sesión sin enviar rutas fuera del workspace.
(() => {
  const aside = document.getElementById('workspace-aside');
  if (!aside) return;
  const tabs = [...aside.querySelectorAll('[data-workspace-tab]')];
  const tree = aside.querySelector('.workspace-tree');
  const preview = aside.querySelector('.workspace-preview');
  const filesView = aside.querySelector('.workspace-files-view');
  // Objetivo: ajustar u ocultar el árbol sin desmontarlo ni perder su navegación.
  const divider = document.createElement('div');
  divider.className = 'workspace-tree-divider';
  divider.setAttribute('role', 'separator');
  divider.setAttribute('aria-label', 'Ajustar ancho del árbol de archivos');
  divider.setAttribute('aria-orientation', 'vertical');
  divider.tabIndex = 0;
  const treeToggle = document.createElement('button');
  treeToggle.type = 'button'; treeToggle.className = 'workspace-tree-toggle';
  treeToggle.setAttribute('aria-controls', 'workspace-tree');
  divider.append(treeToggle); tree.after(divider);
  const setTreeHidden = (hidden) => {
    tree.hidden = hidden; filesView.classList.toggle('tree-collapsed', hidden);
    treeToggle.setAttribute('aria-label', hidden ? 'Mostrar árbol de archivos' : 'Ocultar árbol de archivos');
    treeToggle.title = treeToggle.getAttribute('aria-label');
    treeToggle.setAttribute('aria-expanded', String(!hidden));
    treeToggle.textContent = hidden ? '›' : '‹';
    divider.tabIndex = hidden ? -1 : 0;
  };
  const resizeTree = (width) => {
    const max = Math.max(96, filesView.clientWidth - (filesView.classList.contains('has-preview') ? 108 : 12));
    const value = Math.round(Math.min(max, Math.max(96, width)));
    filesView.classList.add('tree-manually-sized');
    filesView.style.setProperty('--workspace-tree-width', `${value}px`);
    divider.setAttribute('aria-valuemin', '96'); divider.setAttribute('aria-valuemax', String(max));
    divider.setAttribute('aria-valuenow', String(value));
  };
  treeToggle.addEventListener('click', () => setTreeHidden(!tree.hidden));
  divider.addEventListener('pointerdown', (event) => {
    if (tree.hidden || event.target === treeToggle || event.button !== 0) return;
    event.preventDefault(); divider.setPointerCapture(event.pointerId);
    resizeTree(event.clientX - filesView.getBoundingClientRect().left);
  });
  divider.addEventListener('pointermove', (event) => {
    if (divider.hasPointerCapture(event.pointerId)) resizeTree(event.clientX - filesView.getBoundingClientRect().left);
  });
  divider.addEventListener('keydown', (event) => {
    if (tree.hidden || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); resizeTree(tree.getBoundingClientRect().width + (event.key === 'ArrowLeft' ? -16 : 16));
  });
  setTreeHidden(false);
  const changes = aside.querySelector('.workspace-changes');
  const commitTools = aside.querySelector('.workspace-commit-tools');
  // El diff vive en Cambios; así el usuario no pierde el contexto de Git.
  const gitDiffView = document.createElement('section'); gitDiffView.className = 'workspace-git-diff-view'; gitDiffView.hidden = true;
  changes.after(gitDiffView);
  const status = aside.querySelector('.workspace-status');
  const commitMessage = aside.querySelector('.workspace-commit-message');
  const commitButton = aside.querySelector('.workspace-commit');
  const refreshButton = aside.querySelector('.workspace-refresh');
  // Objetivo: representar acciones Git con iconos compactos y nombres accesibles.
  const setGitIcon = (button, label, path) => {
    button.setAttribute('aria-label', label); button.title = label;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
  };
  setGitIcon(refreshButton, 'Actualizar cambios', 'M20 7v5h-5M4 17v-5h5M5.5 9a7 7 0 0 1 12-2L20 12M4 12l2.5 5a7 7 0 0 0 12-2');
  setGitIcon(commitButton, 'Crear commit', 'M3 12h6m6 0h6M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z');
  const unsavedDialog = document.getElementById('workspace-unsaved-dialog');
  const changesToggle = document.createElement('button'); changesToggle.type = 'button'; changesToggle.className = 'workspace-changes-toggle';
  changes.before(changesToggle);
  let changesTreeMode = false;
  let expandedChangeDirs = null;
  const panelState = { tab: 'files', cwd: null, root: '', selected: '', file: null, dirty: false, git: null, dir: '.' };

  const sessionCwd = () => {
    try {
      const threadId = typeof state !== 'undefined' ? state.threadId : '';
      if (threadId && typeof cachedThread === 'function') return cachedThread(threadId, false)?.thread?.cwd || null;
    } catch {}
    return null;
  };
  const query = (path) => `?path=${encodeURIComponent(path || '.')}`;
  // Conservar la navegación de sesión y solo los datos necesarios para restaurar el visor.
  function updateFileLocation(path = '', line = 0, attachmentHref = '', threadID = '') {
    const url = new URL(location.href);
    for (const key of ['workspace_file', 'workspace_line', 'workspace_attachment', 'workspace_name', 'workspace_file_thread']) url.searchParams.delete(key);
    if (path) {
      url.searchParams.set('workspace_file', path);
      if (threadID) url.searchParams.set('workspace_file_thread', threadID);
      if (line > 0) url.searchParams.set('workspace_line', String(line));
      if (attachmentHref) {
        url.searchParams.set('workspace_attachment', '1');
        const name = new URL(attachmentHref, location.href).searchParams.get('name');
        if (name) url.searchParams.set('workspace_name', name);
      }
    }
    history.replaceState(history.state, '', url.href);
  }
  const api = async (url, options) => {
    const response = await fetch(url, { cache: 'no-store', ...options });
    if (!response.ok) {
      let message = `${response.status} ${response.statusText}`;
      try { const body = await response.json(); message = body.error || message; } catch {}
      throw new Error(message);
    }
    return response.json();
  };
  const setStatus = (message = '') => { status.textContent = message; };
  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const extension = (path) => (String(path).split('.').pop() || '').toLowerCase();
  const fileKind = (path) => ({ js: 'JavaScript', cjs: 'JavaScript', mjs: 'JavaScript', ts: 'TypeScript', go: 'Go', py: 'Python', rs: 'Rust', md: 'Markdown', json: 'JSON', css: 'CSS', html: 'HTML', svg: 'SVG', png: 'imagen', jpg: 'imagen', jpeg: 'imagen', webp: 'imagen', sh: 'shell' })[extension(path)] || 'archivo';
  const fileGlyph = (node) => node.directory ? '▰' : ({ js: 'JS', cjs: 'JS', mjs: 'JS', ts: 'TS', go: 'Go', py: 'Py', rs: 'Rs', md: 'M', json: '{}', css: '#', html: '<>', svg: '◇', png: '▧', jpg: '▧', jpeg: '▧', webp: '▧', sh: '>_' })[extension(node.name)] || '•';
  // Objetivo: reconocer vocabulario básico de lenguajes de uso habitual sin ejecutar ni confiar en el texto del archivo.
  const languageKeywords = {
    go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var',
    js: 'async await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield',
    cjs: 'async await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield',
    mjs: 'async await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield',
    ts: 'abstract any as async await boolean break case catch class const continue debugger default delete do else enum export extends false finally for from function if implements import in instanceof interface let namespace never new null number object of private protected public readonly return static string super switch this throw true try type typeof undefined var void while with yield',
    py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield',
    rs: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
    json: 'false null true', yaml: 'false null true', yml: 'false null true',
    css: 'important', html: '', htm: '', xml: '', svg: '', sh: 'case do done elif else esac fi for function if in select then time until while'
  };

  function highlight(text, path) {
    const ext = extension(path);
    const value = String(text);
    if (['html', 'htm', 'xml', 'svg'].includes(ext)) {
      return value.split(/(<!--.*?-->|<\/?[A-Za-z][^>]*>)/g).map((part) => /^<!--/.test(part) ? `<span class="syntax-comment">${esc(part)}</span>` : /^<\/?[A-Za-z]/.test(part) ? `<span class="syntax-tag">${esc(part)}</span>` : esc(part)).join('');
    }
    const hashComments = ['py', 'sh', 'yaml', 'yml', 'toml', 'rb'].includes(ext);
    const comments = hashComments ? '#[^\\n]*' : ext === 'css' ? '/\\*[\\s\\S]*?\\*/' : '//[^\\n]*|/\\*[\\s\\S]*?\\*/';
    const tokenPattern = new RegExp(`(${comments}|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\\x60(?:\\\\.|[^\\x60\\\\])*\\x60|\\b\\d+(?:\\.\\d+)?\\b|\\b[A-Za-z_$][\\w$]*\\b)`, 'g');
    const keywords = new Set((languageKeywords[ext] || '').split(/\s+/).filter(Boolean));
    let result = '';
    let cursor = 0;
    for (const match of value.matchAll(tokenPattern)) {
      const part = match[0];
      result += esc(value.slice(cursor, match.index));
      const remainder = value.slice(match.index + part.length);
      let className = '';
      if (hashComments ? part.startsWith('#') : part.startsWith('//') || part.startsWith('/*')) className = 'syntax-comment';
      else if (/^("|'|`)/.test(part)) className = ext === 'json' && /^".*"\s*:/.test(`${part}${remainder}`) ? 'syntax-property' : 'syntax-string';
      else if (/^\d/.test(part)) className = 'syntax-number';
      else if (keywords.has(part)) className = 'syntax-keyword';
    else if (['css', 'yaml', 'yml'].includes(ext) && /^\s*:/.test(remainder)) className = 'syntax-property';
      else if (/^\s*\(/.test(remainder) && ['go', 'js', 'cjs', 'mjs', 'ts', 'py', 'rs', 'sh'].includes(ext)) className = 'syntax-function';
      result += className ? `<span class="${className}">${esc(part)}</span>` : esc(part);
      cursor = match.index + part.length;
    }
    return result + esc(value.slice(cursor));
  }
  function renderCode(code, text, path) {
    code.replaceChildren();
    const source = String(text);
    const parts = source.split(/(\r\n|\n|\r)/);
    const lines = [];
    for (let index = 0; index < parts.length; index += 2) lines.push({ value: parts[index], ending: parts[index + 1] || '' });
    lines.forEach(({ value, ending }, index) => {
      const row = document.createElement('span'); row.className = 'workspace-line'; row.id = `workspace-line-${index + 1}`;
      const number = document.createElement('span'); number.className = 'workspace-line-number'; number.setAttribute('aria-hidden', 'true'); number.textContent = String(index + 1);
      const sourceLine = document.createElement('span'); sourceLine.className = `language-${extension(path)}`; sourceLine.innerHTML = highlight(value, path);
      row.append(number, sourceLine); code.append(row);
      if (ending) code.append(document.createTextNode(ending));
    });
  }

  function showAside(tab = 'files') {
    aside.hidden = false;
    document.querySelector('.shell')?.classList.add('workspace-aside-open');
    selectTab(tab);
  }
  async function confirmPendingChanges() {
    if (!panelState.dirty) return true;
    if (!unsavedDialog?.showModal) return window.confirm('Hay cambios sin guardar. ¿Descartarlos?');
    return new Promise((resolve) => { panelState.resolveUnsaved = resolve; unsavedDialog.showModal(); });
  }
  async function closeAside() {
    if (!await confirmPendingChanges()) return;
    panelState.openGeneration = (panelState.openGeneration || 0) + 1;
    panelState.dirty = false; panelState.file = null; aside.hidden = true;
    updateFileLocation();
    document.querySelector('.shell')?.classList.remove('workspace-aside-open');
  }
  function selectTab(tab) {
    panelState.tab = tab;
    tabs.forEach((button) => button.setAttribute('aria-selected', String(button.dataset.workspaceTab === tab)));
    aside.querySelector('.workspace-files-view').hidden = tab !== 'files';
    aside.querySelector('.workspace-git-view').hidden = tab !== 'changes';
    if (tab === 'changes') { showChangesList(); void refreshGit(); }
  }

  function showChangesList() {
    gitDiffView.hidden = true; changes.hidden = false; changesToggle.hidden = false;
    if (commitTools) commitTools.hidden = false;
  }

  function toTreeNodes(entries) {
    return entries.map((entry) => {
      const absolutePath = `${panelState.root.replace(/\/$/, '')}/${entry.path}`;
      return {
        ...entry,
        id: entry.path,
        absolutePath,
        children: entry.directory ? [{ id: `${entry.path}::lazy`, name: 'Expandir para cargar', placeholder: true, selectable: false }] : []
      };
    });
  }

  function installTree(entries) {
    const data = toTreeNodes(entries);
    const renderNode = (node, wrapper) => {
      const button = document.createElement('button'); button.type = 'button';
      if (node.placeholder) { button.className = 'workspace-node workspace-tree-placeholder'; button.textContent = node.name; button.disabled = true; wrapper.append(button); return; }
      // El estado sigue disponible para accesibilidad sin ocupar espacio en el árbol.
      button.className = `workspace-node${node.staged === 'added' || node.worktree === 'untracked' || node.worktree === 'added' ? ' is-added' : ''}${node.staged === 'modified' || node.worktree === 'modified' ? ' is-modified' : ''}`;
      button.dataset.path = node.path; button.disabled = Boolean(node.symlink);
      const statusLabel = node.staged || node.worktree;
      button.setAttribute('aria-label', `${node.directory ? 'Carpeta' : `Archivo ${fileKind(node.name)}`} ${node.name}${node.symlink ? ', enlace simbólico no disponible' : ''}${statusLabel ? `, Git ${statusLabel}` : ''}`);
      const icon = document.createElement('span'); icon.className = `workspace-file-icon${node.directory ? ' is-folder' : ''}`; icon.setAttribute('aria-hidden', 'true'); icon.textContent = fileGlyph(node);
      const label = document.createElement('span'); label.textContent = node.name;
      if (!node.directory) button.append(icon);
      button.append(label);
      button.addEventListener('click', () => node.directory ? wrapper.querySelector('.treeview-expander')?.click() : void openFile(node.absolutePath));
      wrapper.append(button);
    };
    const expandNode = async (node) => {
      if (node.loaded || node.loading || !node.directory) return;
      node.loading = true; setStatus(`Cargando ${node.name}…`);
      try {
        const result = await api(`/api/workspace/tree${query(node.absolutePath)}`);
        const children = toTreeNodes(result.entries || []);
        node.loaded = true;
        panelState.treeInstance?.setChildren(node.id, children);
        setStatus(`${children.length} elementos en ${node.name}`);
      } catch (error) {
        node.loading = false;
        panelState.treeInstance?.setChildren(node.id, [{ id: `${node.id}::error`, name: `Error: ${error.message}`, placeholder: true, selectable: false }]);
        setStatus(`No se pudo cargar la carpeta: ${error.message}`);
      }
    };
    if (!panelState.treeInstance && typeof window.Treeview === 'function') {
      panelState.treeInstance = new window.Treeview({ containerId: 'workspace-tree', data, nodeSelectionEnabled: false, initiallyExpanded: false, onRenderNode: renderNode, onNodeExpand: expandNode });
      tree.setAttribute('role', 'tree');
    } else if (panelState.treeInstance) panelState.treeInstance.setData(data);
    else {
      tree.replaceChildren(); const list = document.createElement('ul'); list.setAttribute('role', 'tree'); tree.append(list);
      data.forEach((node) => { const item = document.createElement('li'); item.setAttribute('role', 'treeitem'); const button = document.createElement('button'); button.className = 'workspace-node'; button.textContent = node.name; button.addEventListener('click', () => node.directory ? void loadTree(node.absolutePath) : void openFile(node.absolutePath)); item.append(button); list.append(item); });
    }
  }

  async function loadTree(directory = sessionCwd()) {
    if (!directory) { tree.replaceChildren(); setStatus('Árbol no disponible: no se conoce el directorio de la sesión.'); return; }
    panelState.dir = directory; setStatus('Cargando archivos…');
    try {
      const result = await api(`/api/workspace/tree${query(directory)}&repository=1`);
      panelState.root = result.root || panelState.root;
      panelState.projectRoot = result.treeRoot || null; panelState.projectCwd = directory;
      installTree(result.entries || []);
      setStatus(`${result.entries?.length || 0} elementos${result.gitAvailable ? '' : ' · Git no disponible en esta carpeta'}`);
    } catch (error) { setStatus(`No se pudo cargar el árbol: ${error.message}`); }
  }

  async function previewAttachment(path, attachmentHref) {
    const original = new URL(attachmentHref, location.href);
    const download = new URL(original.href);
    download.searchParams.delete('preview');
    const name = original.searchParams.get('name') || path.split('/').pop() || 'archivo';
    const link = document.createElement('a'); link.href = download.href; link.textContent = `Guardar/descargar ${name}`; link.download = '';
    let downloadable = false;
    try { downloadable = (await fetch(download.href, { method: 'HEAD', cache: 'no-store' })).ok; } catch {}
    preview.replaceChildren();
    if (downloadable) preview.append(link);
    const imageProbe = new URL(original.href); imageProbe.searchParams.set('preview', '1');
    try {
      const response = await fetch(imageProbe.href, { method: 'HEAD', cache: 'no-store' });
      const type = response.headers.get('Content-Type') || '';
      if (response.ok && type.startsWith('image/')) {
        const image = document.createElement('img'); image.className = 'workspace-attachment-image'; image.src = imageProbe.href; image.alt = name;
        preview.append(image); setStatus(`Vista previa de imagen: ${name}`); return;
      }
    } catch {}
    if (path.startsWith('/')) {
      const mediaUrl = `/api/workspace/preview${query(path)}`;
      try {
        const response = await fetch(mediaUrl, { method: 'HEAD', cache: 'no-store' });
        const type = response.headers.get('Content-Type') || '';
        const disposition = response.headers.get('Content-Disposition') || '';
        if (response.ok && disposition.startsWith('inline;') && !type.includes('svg') && !type.includes('html')) {
          let media;
          if (type.startsWith('audio/')) { media = document.createElement('audio'); media.controls = true; }
          else if (type.startsWith('video/')) { media = document.createElement('video'); media.controls = true; }
          else { media = document.createElement('iframe'); media.title = `Vista previa de ${name}`; }
          media.className = 'workspace-media-preview'; media.src = mediaUrl; preview.append(media); setStatus(`Vista previa disponible: ${name}`); return;
        }
      } catch {}
    }
    setStatus(downloadable ? `Vista previa no disponible para ${name}; puedes descargar el archivo.` : `El archivo ${name} no está disponible para vista previa ni descarga.`);
  }

  async function openFile(path, line = 0, attachmentHref = '', threadID = '') {
    if (!threadID && !path.startsWith('/')) {
      const cwd = sessionCwd();
      if (!cwd) { setStatus('No se puede abrir esta ruta relativa: el directorio de la sesión no está disponible.'); return; }
      path = cwd.startsWith('/') ? `${cwd.replace(/\/$/, '')}/${path}` : path;
    }
    if (!await confirmPendingChanges()) return;
    const generation = panelState.openGeneration = (panelState.openGeneration || 0) + 1;
    updateFileLocation(path, line, attachmentHref, threadID);
    panelState.selected = path; panelState.dirty = false; showAside('files');
    document.querySelector('.workspace-open')?.setAttribute('aria-expanded', 'true');
    filesView.classList.add('has-preview');
    if (window.matchMedia('(max-width: 700px)').matches) setTreeHidden(true);
    const head = aside.querySelector('.workspace-file-name'); head.textContent = path;
    preview.replaceChildren(); setStatus('Abriendo archivo…');
    try {
      const file = await api(threadID ? `/api/thread-files${query(path)}&threadId=${encodeURIComponent(threadID)}` : `/api/workspace/file${query(path)}`);
      if (generation !== panelState.openGeneration || (threadID && (typeof state === 'undefined' || state.threadId !== threadID))) return;
      panelState.file = file;
      if (threadID && typeof file.path === 'string' && file.path.startsWith('/')) updateFileLocation(file.path, line, '', threadID);
      const toolbar = document.createElement('div'); toolbar.className = 'workspace-file-tools';
      const edit = document.createElement('button'); edit.type = 'button'; edit.setAttribute('aria-label', 'Editar archivo'); edit.title = 'Editar archivo'; edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-.8L19 8.2 15.8 5 4.8 16zM14.5 6.3l3.2 3.2"/></svg>';
      const save = document.createElement('button'); save.type = 'button'; save.setAttribute('aria-label', 'Guardar archivo'); save.title = 'Guardar archivo'; save.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h12l3 3v15H4V3zm3 0v6h8V3M8 21v-8h8v8"/></svg>'; save.disabled = true;
      const code = document.createElement('pre'); code.className = 'workspace-code'; code.tabIndex = 0; code.setAttribute('aria-label', `Vista previa de ${path}`);
      const body = document.createElement('code'); body.className = `language-${extension(path)}`; renderCode(body, file.content, path); code.append(body);
      const editor = document.createElement('textarea'); editor.className = 'workspace-editor'; editor.hidden = true; editor.value = file.content; editor.setAttribute('aria-label', `Editar ${path}`);
      // Objetivo: citar el archivo y la línea sin alterar ni enviar el borrador existente.
      let selectedLine = Number.isSafeInteger(line) && line > 0 ? line : 0;
      const selectedThread = typeof state !== 'undefined' ? state.threadId : '';
      function prepareLineSelection() {
        body.querySelectorAll('.workspace-line').forEach((row, index) => {
          const number = row.querySelector('.workspace-line-number');
          number.setAttribute('role', 'button'); number.setAttribute('tabindex', '0'); number.setAttribute('aria-label', `Seleccionar línea ${index + 1}`);
          number.setAttribute('aria-pressed', String(selectedLine === index + 1)); row.classList.toggle('is-selected', selectedLine === index + 1);
        });
      }
      const selectSourceLine = (target) => {
        const number = target.closest?.('.workspace-line-number'); if (!number || !body.contains(number)) return;
        const row = number.closest('.workspace-line'); selectedLine = Number(row.id.replace('workspace-line-', '')) || 0; prepareLineSelection();
      };
      code.addEventListener('click', (event) => selectSourceLine(event.target));
      code.addEventListener('keydown', (event) => { if ((event.key === 'Enter' || event.key === ' ') && event.target.closest?.('.workspace-line-number')) { event.preventDefault(); selectSourceLine(event.target); } });
      prepareLineSelection();
      async function fileReference() {
        const currentThread = typeof state !== 'undefined' ? state.threadId : '';
        if (!currentThread || currentThread !== selectedThread) throw new Error('Cambió la sesión; vuelve a abrir el archivo.');
        const cwd = sessionCwd(); if (!cwd) throw new Error('No se conoce la raíz del proyecto.');
        if (!panelState.projectRoot || panelState.projectCwd !== cwd) {
          const result = await api(`/api/workspace/tree${query(cwd)}&repository=1`);
          if (!result.treeRoot) throw new Error('No se pudo determinar la raíz del proyecto.');
          panelState.projectRoot = result.treeRoot; panelState.projectCwd = cwd;
        }
        if (typeof state === 'undefined' || state.threadId !== selectedThread) throw new Error('Cambió la sesión; vuelve a abrir el archivo.');
        const target = file.readOnly ? file.path : path;
        const project = panelState.projectRoot.replace(/\/$/, '');
        const relative = target.startsWith(`${project}/`) ? target.slice(project.length + 1) : target;
        const activeLine = !editor.hidden ? editor.value.slice(0, editor.selectionStart).split('\n').length : selectedLine;
        return `${relative}${activeLine > 0 ? `:${activeLine}` : ''}`;
      }
      const copyReference = document.createElement('button'); copyReference.type = 'button'; setGitIcon(copyReference, 'Copiar referencia de archivo', 'M8 8h11v12H8zM5 16H4V4h11v1');
      const insertReference = document.createElement('button'); insertReference.type = 'button'; setGitIcon(insertReference, 'Insertar referencia en el escritor', 'M12 3v12m-4-4 4 4 4-4M4 18v3h16v-3');
      async function copyText(value) {
        if (navigator.clipboard?.writeText) { try { await navigator.clipboard.writeText(value); return; } catch {} }
        // La alternativa mantiene el borrador intacto cuando la página usa HTTP.
        const active = document.activeElement;
        const field = document.createElement('textarea'); field.value = value; field.readOnly = true; field.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.append(field); field.focus(); field.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } finally { field.remove(); active?.focus?.({ preventScroll: true }); }
        if (!copied) throw new Error('El portapapeles no está disponible en este navegador.');
      }
      copyReference.addEventListener('click', async () => {
        try {
          const reference = await fileReference();
          await copyText(reference); setStatus('Referencia copiada.');
        } catch (error) { setStatus(`No se pudo copiar: ${error.message}`); }
      });
      insertReference.addEventListener('click', async () => {
        try {
          const reference = await fileReference(); const prompt = document.getElementById('prompt');
          if (!prompt || prompt.disabled || prompt.readOnly || (typeof threadSubagentsWidget !== 'undefined' && threadSubagentsWidget?.isReadOnly())) throw new Error('El escritor no está disponible para esta sesión.');
          prompt.setRangeText(reference, prompt.selectionStart, prompt.selectionEnd, 'end'); prompt.dispatchEvent(new Event('input', { bubbles: true }));
          setStatus('Referencia insertada en el escritor; no se ha enviado.');
        } catch (error) { setStatus(`No se pudo insertar: ${error.message}`); }
      });
      // Objetivo: permitir lectura con ajuste opcional y Markdown sin alterar el contenido fuente.
      const wrap = document.createElement('button'); wrap.type = 'button'; wrap.setAttribute('aria-label', 'Ajustar líneas'); wrap.title = 'Ajustar líneas'; wrap.setAttribute('aria-pressed', 'false'); wrap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 10h12a3 3 0 0 1 0 6h-3m2-2-2 2 2 2M4 14h4M4 18h4"/></svg>';
      wrap.addEventListener('click', () => { const active = wrap.getAttribute('aria-pressed') !== 'true'; wrap.setAttribute('aria-pressed', String(active)); wrap.setAttribute('aria-label', active ? 'Desplazamiento horizontal' : 'Ajustar líneas'); wrap.title = wrap.getAttribute('aria-label'); code.classList.toggle('is-wrapped', active); editor.classList.toggle('is-wrapped', active); });
      const markdown = document.createElement('article'); markdown.className = 'workspace-markdown'; markdown.hidden = true;
      let markdownMode = false;
      let editing = false;
      let markdownToggle = null;
      const updateView = () => {
        code.hidden = editing || markdownMode; editor.hidden = !editing; markdown.hidden = editing || !markdownMode;
        if (markdownToggle) { const label = markdownMode ? 'Ver código fuente' : 'Vista previa de Markdown'; markdownToggle.setAttribute('aria-label', label); markdownToggle.title = label; markdownToggle.setAttribute('aria-pressed', String(markdownMode)); markdownToggle.disabled = editing; }
        wrap.hidden = !editing && markdownMode;
      };
      if (['md', 'markdown'].includes(extension(path))) {
        markdownToggle = document.createElement('button'); markdownToggle.type = 'button'; markdownToggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>';
        markdownToggle.addEventListener('click', () => {
          if (editing) return;
          if (!markdownMode) {
            if (typeof globalThis.CodexMarkdown?.renderInto !== 'function') { setStatus('Vista previa Markdown no disponible; se conserva el código fuente.'); return; }
            globalThis.CodexMarkdown.renderInto(markdown, panelState.file.content);
          }
          markdownMode = !markdownMode; updateView();
        });
      }
      edit.addEventListener('click', () => { editing = true; markdownMode = false; updateView(); save.disabled = false; editor.focus(); });
      editor.addEventListener('input', () => { panelState.dirty = editor.value !== panelState.file?.content; save.disabled = !panelState.dirty; });
      panelState.saveCurrent = async () => {
        save.disabled = true; setStatus('Guardando…');
        try { const saved = await api(`/api/workspace/file${query(path)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: editor.value, revision: panelState.file.revision }) }); panelState.file = { ...panelState.file, content: editor.value, revision: saved.revision }; panelState.dirty = false; renderCode(body, editor.value, path); prepareLineSelection(); editing = false; markdownMode = false; updateView(); setStatus('Guardado'); return true; }
        catch (error) { save.disabled = false; setStatus(`No se pudo guardar: ${error.message}`); return false; }
      };
      save.addEventListener('click', () => { void panelState.saveCurrent(); });
      if (!file.readOnly) toolbar.append(edit, save);
      toolbar.append(wrap, copyReference, insertReference); if (markdownToggle) toolbar.append(markdownToggle);
      // Abrir Markdown como documento; conservar el código si el renderizador no está disponible.
      if (markdownToggle && typeof globalThis.CodexMarkdown?.renderInto === 'function') {
        globalThis.CodexMarkdown.renderInto(markdown, file.content);
        markdownMode = true;
      }
      preview.append(toolbar, code, editor, markdown); updateView();
      if (line > 0 && !markdownMode) code.querySelector(`#workspace-line-${line}`)?.scrollIntoView({ block: 'center' });
      setStatus(file.readOnly ? 'Vista previa de solo lectura' : markdownMode ? 'Vista previa de Markdown' : markdownToggle ? 'Vista previa Markdown no disponible; se muestra el código fuente.' : 'Vista previa de texto');
    } catch (error) {
      if (generation !== panelState.openGeneration) return;
      if (threadID) { preview.replaceChildren(); setStatus(`No se pudo abrir el archivo de la sesión: ${error.message}`); return; }
      if (attachmentHref) { await previewAttachment(path, attachmentHref); return; }
      const media = document.createElement('iframe'); media.className = 'workspace-media-preview'; media.title = `Vista previa de ${path}`;
      media.src = `/api/workspace/preview${query(path)}`;
      const download = document.createElement('a'); download.href = media.src; download.textContent = 'Guardar/descargar archivo'; download.download = '';
      media.addEventListener('error', () => media.remove());
      preview.replaceChildren(download, media);
      setStatus(error.message.includes('UTF-8') ? 'Formato no editable; se ofrece la vista del navegador o descarga.' : `Vista previa no disponible: ${error.message}`);
    }
  }

  // Objetivo: agrupar cambios por carpeta sin alterar sus rutas ni acciones Git.
  function changesAsTree(files, repository) {
    const root = []; const directories = new Map();
    const prefix = repository && repository !== '.' ? `${repository.replace(/\/$/, '')}/` : '';
    for (const file of files) {
      const display = prefix && file.path.startsWith(prefix) ? file.path.slice(prefix.length) : file.path;
      const segments = display.split('/'); const name = segments.pop(); let nodes = root; let path = '';
      for (const segment of segments) {
        path = path ? `${path}/${segment}` : segment;
        if (!directories.has(path)) { const node = { id: `dir:${path}`, name: segment, directory: true, children: [] }; directories.set(path, node); nodes.push(node); }
        nodes = directories.get(path).children;
      }
      nodes.push({ id: `file:${file.path}`, name, file });
    }
    return root;
  }
  function renderChanges() {
    const files = panelState.git?.files || [];
    if (changesTreeMode && changes.querySelector('[role="tree"]')) expandedChangeDirs = new Set([...changes.querySelectorAll('li.expanded[data-id^="dir:"]')].map((item) => item.dataset.id));
    changes.replaceChildren();
    setGitIcon(changesToggle, changesTreeMode ? 'Mostrar cambios en lista' : 'Mostrar cambios en árbol', changesTreeMode ? 'M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11' : 'M4 4v14h5M4 8h5M9 5h10v6H9zm0 10h10v6H9z');
    const renderFile = (file, name) => {
      const row = document.createElement('div'); row.className = `workspace-change${file.staged === 'deleted' || file.worktree === 'deleted' ? ' is-deleted' : file.staged === 'added' || file.worktree === 'untracked' ? ' is-added' : ''}`;
      const open = document.createElement('button'); open.type = 'button'; open.textContent = `${name} · ${file.staged || '—'} / ${file.worktree || '—'}`; open.title = file.path; open.addEventListener('click', () => void openDiff(file.path, Boolean(file.staged)));
      const stage = document.createElement('button'); stage.type = 'button'; stage.className = 'workspace-stage'; setGitIcon(stage, `${file.staged ? 'Quitar del stage' : 'Agregar al stage'} ${file.path}`, file.staged ? 'M5 12h14' : 'M5 12h14M12 5v14'); stage.addEventListener('click', async () => { try { await api(`/api/git/${file.staged ? 'unstage' : 'stage'}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({path:file.path}) }); await refreshGit(); } catch(error) { setStatus(`Git: ${error.message}`); } });
      row.append(open, stage); return row;
    };
    if (!changesTreeMode || typeof window.Treeview !== 'function') {
      for (const file of files) changes.append(renderFile(file, file.path));
      if (changesTreeMode) setStatus('Vista en árbol no disponible; se muestran los cambios en lista.');
      return;
    }
    const container = document.createElement('div'); container.id = 'workspace-changes-tree'; container.className = 'workspace-tree'; changes.append(container);
    new window.Treeview({ containerId: container.id, data: changesAsTree(files, panelState.git.repository), nodeSelectionEnabled: false, initiallyExpanded: true, onRenderNode: (node, wrapper) => {
      if (node.directory) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'workspace-node'; button.textContent = node.name; button.setAttribute('aria-label', `Carpeta ${node.name}`); button.addEventListener('click', () => wrapper.querySelector('.treeview-expander')?.click()); wrapper.append(button);
      } else wrapper.append(renderFile(node.file, node.name));
    } });
    if (expandedChangeDirs) container.querySelectorAll('li.expanded[data-id^="dir:"]').forEach((item) => { if (!expandedChangeDirs.has(item.dataset.id)) item.querySelector(':scope > .treeview-node-content > .treeview-expander')?.click(); });
  }
  changesToggle.addEventListener('click', () => { changesTreeMode = !changesTreeMode; renderChanges(); });
  setGitIcon(changesToggle, 'Mostrar cambios en árbol', 'M4 4v14h5M4 8h5M9 5h10v6H9zm0 10h10v6H9z');

  async function refreshGit() {
    panelState.cwd = sessionCwd();
    if (!panelState.cwd) { panelState.git = null; changes.replaceChildren(); commitButton.disabled = true; setStatus('Git no disponible: no se conoce el directorio de la sesión.'); return; }
    setStatus('Actualizando Git…');
    try {
      const result = await api(`/api/git/status${query(panelState.cwd)}`); panelState.git = result;
      renderChanges();
      commitButton.disabled = !(result.files || []).some((file) => file.staged) || !commitMessage.value.trim();
      setStatus(`${result.files?.length || 0} cambios · repositorio ${result.repository}`);
    } catch (error) { changes.replaceChildren(); commitButton.disabled = true; setStatus(`Git no disponible: ${error.message}`); }
  }

  async function openDiff(path, staged) {
    if (!await confirmPendingChanges()) return;
    if (!sessionCwd() || sessionCwd() !== panelState.cwd) { setStatus('Diff no disponible: cambió la sesión o no se conoce su directorio.'); return; }
    try {
      if (!path.startsWith('/') && !panelState.root) await loadTree(panelState.cwd);
      if (!path.startsWith('/') && !panelState.root) throw new Error('No se pudo determinar la raíz del espacio de trabajo.');
      const absolute = path.startsWith('/') ? path : `${panelState.root.replace(/\/$/, '')}/${path}`;
      const result = await api(`/api/git/diff${query(absolute)}&staged=${staged}`);
      if (!sessionCwd() || sessionCwd() !== panelState.cwd) throw new Error('Cambió la sesión mientras se cargaba el diff.');
      const pre = document.createElement('pre'); pre.className = 'workspace-diff';
      if (!result.diff) pre.textContent = 'No hay diferencias de texto para mostrar.';
      else for (const line of result.diff.split('\n')) { const span = document.createElement('span'); span.className = line.startsWith('+') ? 'diff-added' : line.startsWith('-') ? 'diff-deleted' : ''; span.textContent = `${line}\n`; pre.append(span); }
      const toolbar = document.createElement('div'); toolbar.className = 'workspace-file-tools';
      const back = document.createElement('button'); back.type = 'button'; setGitIcon(back, 'Volver a cambios', 'M15 18l-6-6 6-6M9 12h11'); back.addEventListener('click', showChangesList); toolbar.append(back);
      const open = document.createElement('button'); open.type = 'button'; setGitIcon(open, 'Ver archivo', 'M5 3h9l5 5v13H5zM14 3v5h5M8 13h8M8 17h8');
      open.addEventListener('click', async () => { await openFile(absolute); if (panelState.tab === 'files') { gitDiffView.replaceChildren(); showChangesList(); } }); toolbar.append(open);
      updateFileLocation(absolute);
      gitDiffView.replaceChildren(toolbar, pre); changes.hidden = true; changesToggle.hidden = true; if (commitTools) commitTools.hidden = true; gitDiffView.hidden = false;
      aside.querySelector('.workspace-file-name').textContent = path; setStatus(`Diff: ${path}`);
    } catch (error) { setStatus(`No se pudo cargar el diff: ${error.message}`); }
  }

  aside.querySelector('.workspace-close').addEventListener('click', closeAside);
  unsavedDialog?.querySelectorAll('[data-unsaved-action]').forEach((button) => button.addEventListener('click', async () => {
    const action = button.dataset.unsavedAction;
    if (action === 'cancel') { unsavedDialog.close(); panelState.resolveUnsaved?.(false); panelState.resolveUnsaved = null; return; }
    if (action === 'save' && !await panelState.saveCurrent?.()) return;
    if (action === 'discard') panelState.dirty = false;
    unsavedDialog.close(); panelState.resolveUnsaved?.(true); panelState.resolveUnsaved = null;
  }));
  unsavedDialog?.addEventListener('cancel', (event) => { event.preventDefault(); unsavedDialog.close(); panelState.resolveUnsaved?.(false); panelState.resolveUnsaved = null; });
  for (const method of ['openThread', 'beginNewThread']) {
    const original = window[method];
    if (typeof original !== 'function' || original.__workspaceUnsavedGuard) continue;
    const guarded = async function (...args) {
      if (!await confirmPendingChanges()) return false;
      return original.apply(this, args);
    };
    guarded.__workspaceUnsavedGuard = true;
    window[method] = guarded;
  }
  tabs.forEach((button) => button.addEventListener('click', () => selectTab(button.dataset.workspaceTab)));
  refreshButton.addEventListener('click', () => void refreshGit());
  commitMessage.addEventListener('input', () => { commitButton.disabled = !panelState.git?.indexRevision || !commitMessage.value.trim() || !(panelState.git.files || []).some((file) => file.staged); });
  commitButton.addEventListener('click', async () => {
    const currentCwd = sessionCwd();
    if (!currentCwd || currentCwd !== panelState.cwd) { await refreshGit(); setStatus('Commit bloqueado: cambió la sesión o no se conoce su directorio.'); return; }
    if (!panelState.git?.indexRevision || !commitMessage.value.trim()) return;
    if (!window.confirm(`Crear commit con los archivos preparados en ${panelState.git.repository}?`)) return;
    commitButton.disabled = true; setStatus('Creando commit…');
    try { const result = await api('/api/git/commit', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ path:panelState.cwd, message:commitMessage.value, indexRevision:panelState.git.indexRevision }) }); commitMessage.value = ''; const message = result.output.trim() || 'Commit creado'; await refreshGit(); setStatus(message); }
    catch (error) { const message = `No se pudo crear el commit: ${error.message}`; await refreshGit(); setStatus(message); }
  });
  const openButton = document.createElement('button'); openButton.type = 'button'; openButton.className = 'workspace-open'; openButton.setAttribute('aria-label', 'Archivos del proyecto'); openButton.title = 'Archivos del proyecto'; openButton.setAttribute('aria-controls', 'workspace-aside'); openButton.setAttribute('aria-expanded', 'false');
  const filesIcon = document.createElementNS('http://www.w3.org/2000/svg','svg'); filesIcon.setAttribute('viewBox','0 0 24 24'); filesIcon.setAttribute('aria-hidden','true'); filesIcon.setAttribute('focusable','false');
  const filesIconPath = document.createElementNS('http://www.w3.org/2000/svg','path'); filesIconPath.setAttribute('d','M3 5.5A1.5 1.5 0 0 1 4.5 4H10l2 2h7.5A1.5 1.5 0 0 1 21 7.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5zM3 9h18'); filesIcon.append(filesIconPath); openButton.append(filesIcon);
  openButton.addEventListener('click', () => { showAside('files'); panelState.cwd = sessionCwd(); panelState.dir = panelState.cwd; void loadTree(panelState.cwd); openButton.setAttribute('aria-expanded', 'true'); });
  document.querySelector('.topbar')?.append(openButton);
  aside.querySelector('.workspace-close').addEventListener('click', () => openButton.setAttribute('aria-expanded', 'false'));

  document.addEventListener('click', (event) => {
    const reference = event.target.closest?.('[data-file-reference]');
    if (reference) {
      const threadID = typeof state !== 'undefined' ? state.threadId : '';
      if (threadID) { event.preventDefault(); void openFile(reference.dataset.fileReference, Number(reference.dataset.fileLine) || 0, '', threadID); }
      return;
    }
    const file = event.target.closest?.('.diff-file');
    if (file) { const path = file.textContent.trim(); if (path && !/[\r\n]/.test(path)) { event.preventDefault(); void openFile(path); } return; }
    const link = event.target.closest?.('a[href]'); if (!link) return;
    if (link.hasAttribute('download')) return;
    try {
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === '/api/files') {
        const path = url.searchParams.get('path'); if (path) { event.preventDefault(); const line = Number(url.searchParams.get('line')) || 0; const suffix = /:(\d+)(?::\d+)?$/.exec(path); const sourcePath = line > 0 && suffix && Number(suffix[1]) === line ? path.slice(0, suffix.index) : path; void openFile(sourcePath, line); }
      } else if (/^\/(?:tmp|home|root|Users)\//.test(url.pathname)) {
        const threadID = typeof state !== 'undefined' ? state.threadId : '';
        if (threadID) { event.preventDefault(); const path = decodeURIComponent(url.pathname); const suffix = /:(\d+)(?::\d+)?$/.exec(path); void openFile(suffix ? path.slice(0, suffix.index) : path, suffix ? Number(suffix[1]) : 0, '', threadID); }
      } else if (url.pathname === '/api/attachments') {
        const path = url.searchParams.get('path');
        if (path) { event.preventDefault(); void openFile(path, 0, url.href); }
      }
    } catch {}
  }, true);
  // Enlazar referencias de texto sin modificar su contenido ni tocar enlaces o bloques de código.
  function linkFileReferences(bodies) {
    const pattern = /(?<![\p{L}\p{N}_:/.-])(?:\/(?:tmp|home|root|Users)\/[^\s<>"'`]+|~\/[^\s<>"'`]+|\$HOME\/[^\s<>"'`]+|(?:\.{1,2}\/)?[\w@.-]+(?:\/[\w@.-]+)+(?::\d+(?::\d+)?)?|(?:README(?:\.[\w-]+)?|Makefile|LICENSE|\.gitignore|[\p{L}_][\p{L}\p{N}_-]*\.[\p{L}\p{N}_-]+)(?::\d+(?::\d+)?)?)/giu;
    for (const body of bodies) {
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const texts = []; while (walker.nextNode()) texts.push(walker.currentNode);
      for (const text of texts) {
        if (text.parentElement?.closest('a, pre, button, textarea, input, [data-file-reference]')) continue;
        const original = text.nodeValue || ''; pattern.lastIndex = 0; let match; let cursor = 0; let fragment = null;
        while ((match = pattern.exec(original))) {
          let visible = match[0]; while (/[.,;!?)]$/.test(visible)) visible = visible.slice(0, -1);
          if (!visible) continue;
          const lineMatch = /:(\d+)(?::\d+)?$/.exec(visible);
          const filePath = lineMatch ? visible.slice(0, lineMatch.index) : visible;
          if (/(?:^|\/)\.env(?:\.|$)/i.test(filePath)) continue;
          if (!filePath.includes('/') && /\.(?:com|org|net|edu|gov|io|dev|app|co)$/i.test(filePath)) continue;
          if (!fragment) fragment = document.createDocumentFragment();
          fragment.append(document.createTextNode(original.slice(cursor, match.index)));
          const link = document.createElement('a'); link.href = '#'; link.className = 'workspace-reference'; link.dataset.fileReference = filePath;
          if (lineMatch) link.dataset.fileLine = lineMatch[1];
          link.setAttribute('aria-label', `Abrir archivo ${visible}`); link.textContent = visible; fragment.append(link);
          cursor = match.index + visible.length;
        }
        if (fragment) { fragment.append(document.createTextNode(original.slice(cursor))); text.replaceWith(fragment); }
      }
    }
  }
  let referenceScanPending = false;
  const pendingReferenceBodies = new Set();
  const addReferenceBodies = (node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const body = node.closest?.('#messages .message.agent .body'); if (body) pendingReferenceBodies.add(body);
    node.querySelectorAll?.('#messages .message.agent .body').forEach((item) => pendingReferenceBodies.add(item));
  };
  const scanReferences = () => { if (!referenceScanPending && pendingReferenceBodies.size) { referenceScanPending = true; queueMicrotask(() => { referenceScanPending = false; const bodies = [...pendingReferenceBodies]; pendingReferenceBodies.clear(); linkFileReferences(bodies); }); } };
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver((mutations) => { for (const mutation of mutations) { addReferenceBodies(mutation.target); mutation.addedNodes.forEach(addReferenceBodies); } scanReferences(); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  document.querySelectorAll('#messages .message.agent .body').forEach((body) => pendingReferenceBodies.add(body));
  scanReferences();
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !aside.hidden) closeAside(); });
  const syncThread = () => {
    const cwd = sessionCwd();
    if (cwd !== panelState.cwd) { panelState.cwd = cwd; if (!aside.hidden && panelState.tab === 'files') void loadTree(cwd); }
  };
  if (typeof MutationObserver !== 'undefined') {
    const title = document.getElementById('thread-title');
    if (title) new MutationObserver(syncThread).observe(title, { childList: true, characterData: true, subtree: true });
    const threads = document.getElementById('threads');
    if (threads) new MutationObserver(syncThread).observe(threads, { childList: true, attributes: true, subtree: true });
  }
  document.addEventListener('codex-thread-selected', (event) => { panelState.cwd = event.detail?.cwd || sessionCwd(); if (!aside.hidden) void loadTree(panelState.cwd); });
  const fileParams = new URLSearchParams(location.search);
  const restoredPath = fileParams.get('workspace_file');
  if (restoredPath && restoredPath.startsWith('/') && restoredPath.length <= 4096 && !restoredPath.includes('\0')) {
    const restoredLine = Number(fileParams.get('workspace_line')) || 0;
    let attachmentHref = '';
    if (fileParams.get('workspace_attachment') === '1') {
      const params = new URLSearchParams({ path: restoredPath });
      const name = fileParams.get('workspace_name'); if (name) params.set('name', name);
      attachmentHref = `/api/attachments?${params}`;
    }
    const threadID = fileParams.get('workspace_file_thread') || '';
    if (!threadID || (typeof state !== 'undefined' && state.threadId === threadID)) void openFile(restoredPath, restoredLine, attachmentHref, threadID);
  }
})();

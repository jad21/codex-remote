// Objetivo: convertir el menú textual vigente del agente en borradores fáciles de seleccionar.
(() => {
  const messages = document.getElementById('messages');
  const composer = document.getElementById('composer');
  const prompt = document.getElementById('prompt');
  if (!messages || !composer || !prompt) return;

  const root = document.createElement('section');
  root.className = 'answer-options-shortcut';
  root.hidden = true;
  root.setAttribute('aria-label', 'Opciones de la respuesta');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg><span>Opciones</span>';
  toggle.setAttribute('aria-label', 'Opciones de la respuesta');
  toggle.setAttribute('aria-expanded', 'false');
  const list = document.createElement('div');
  list.className = 'answer-options-list';
  list.hidden = true;
  root.append(toggle, list);
  messages.parentElement.append(root);

  // Solo un encabezado explícito seguido de una lista numerada constituye un menú.
  function currentOptions() {
    const entries = messages.querySelectorAll('.message');
    const last = entries[entries.length - 1];
    if (!last?.classList.contains('agent')) return [];
    const body = last.querySelector('.body');
    if (!body) return [];
    const heading = [...body.querySelectorAll('h1,h2,h3,h4,p')].find((node) => {
      if (node.closest('pre,blockquote,li')) return false;
      const text = node.textContent.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase();
      return text === 'menu de opciones' || text === 'menu de opciones:';
    });
    if (!heading) return [];
    let sibling = heading.nextElementSibling;
    while (sibling && sibling.tagName !== 'OL') {
      if (/^H[1-6]$/.test(sibling.tagName)) return [];
      sibling = sibling.nextElementSibling;
    }
    if (!sibling) return [];
    return [...sibling.children].filter((node) => node.tagName === 'LI')
      .map((node) => node.textContent.trim()).filter(Boolean);
  }

  let currentKey = '';
  function close() { list.hidden = true; toggle.setAttribute('aria-expanded', 'false'); }
  function refresh() {
    const options = currentOptions();
    const key = JSON.stringify(options);
    root.hidden = !options.length;
    if (key === currentKey) return;
    currentKey = key;
    close();
    list.replaceChildren();
    for (const [index, text] of options.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${index + 1}. ${text}`;
      button.addEventListener('click', () => {
        if (prompt.disabled || prompt.readOnly || !currentOptions().includes(text)) return;
        const start = prompt.selectionStart ?? prompt.value.length;
        const end = prompt.selectionEnd ?? start;
        const separator = start > 0 && !/\s$/.test(prompt.value.slice(0, start)) ? '\n' : '';
        prompt.setRangeText(separator + text, start, end, 'end');
        prompt.dispatchEvent(new Event('input', { bubbles: true }));
        close();
        prompt.focus();
      });
      list.append(button);
    }
  }
  toggle.addEventListener('click', () => {
    if (prompt.disabled || prompt.readOnly) return;
    list.hidden = !list.hidden;
    toggle.setAttribute('aria-expanded', String(!list.hidden));
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !list.hidden) { close(); toggle.focus(); }
  });
  new MutationObserver(refresh).observe(messages, { childList: true, subtree: true, characterData: true });
  refresh();
})();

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
  messages.parentElement.append(root);

  // Solo un encabezado explícito seguido de alternativas identificadas constituye un menú.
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
    const alpha = (number, upper) => {
      let result = '';
      for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode((n - 1) % 26 + (upper ? 65 : 97)) + result;
      return result;
    };
    let sibling = heading.nextElementSibling;
    while (sibling && !/^H[1-6]$/.test(sibling.tagName)) {
      if (sibling.tagName === 'OL') {
        let number = sibling.start || 1;
        const type = sibling.getAttribute('type');
        return [...sibling.children].filter(node => node.tagName === 'LI').map((node) => {
          if (node.hasAttribute('value')) number = node.value;
          const label = type === 'a' || type === 'A' ? alpha(number, type === 'A') : String(number);
          number++;
          return { label, text: node.textContent.trim() };
        }).filter(option => option.text && option.label);
      }
      const lines = sibling.tagName === 'UL'
        ? [...sibling.children].filter(node => node.tagName === 'LI').map(node => node.textContent.trim())
        : sibling.tagName === 'P' ? (sibling.innerText || sibling.textContent).split('\n') : [];
      const parsed = lines.map(line => line.trim().match(/^([A-Za-z]|\d{1,3})[.)]\s+(.+)$/)).filter(Boolean)
        .map(match => ({ label: match[1], text: match[2].trim() }));
      if (parsed.length && sibling.tagName === 'P') {
        let next = sibling.nextElementSibling;
        while (next?.tagName === 'P') {
          const match = next.textContent.trim().match(/^([A-Za-z]|\d{1,3})[.)]\s+(.+)$/);
          if (!match) break;
          parsed.push({ label: match[1], text: match[2].trim() });
          next = next.nextElementSibling;
        }
      }
      if (parsed.length) return parsed;
      sibling = sibling.nextElementSibling;
    }
    return [];
  }

  let currentKey = '';
  function refresh() {
    const options = currentOptions();
    const key = JSON.stringify(options);
    root.hidden = !options.length;
    if (key === currentKey) return;
    currentKey = key;
    root.replaceChildren();
    for (const { label, text } of options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', `Opción ${label}: ${text}`);
      button.title = `Opción ${label}: ${text}`;
      button.addEventListener('click', () => {
        if (prompt.disabled || prompt.readOnly || !currentOptions().some(option => option.label === label && option.text === text)) return;
        const start = prompt.selectionStart ?? prompt.value.length;
        const end = prompt.selectionEnd ?? start;
        const separator = start > 0 && !/\s$/.test(prompt.value.slice(0, start)) ? '\n' : '';
        prompt.setRangeText(separator + text, start, end, 'end');
        prompt.dispatchEvent(new Event('input', { bubbles: true }));
        prompt.focus();
      });
      root.append(button);
    }
  }
  new MutationObserver(refresh).observe(messages, { childList: true, subtree: true, characterData: true });
  refresh();
})();

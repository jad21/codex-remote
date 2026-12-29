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

  // Una instrucción explícita de respuesta permite identificar alternativas nombradas sin encabezado.
  function namedOptions(body) {
    const blocks = [...body.children].filter(node => !node.matches('pre,blockquote'));
    const lines = blocks.flatMap(node => node.tagName === 'P' ? (node.innerText || node.textContent).split('\n').map(line => line.trim()).filter(Boolean) : []);
    const instruction = lines.at(-1) || '';
    const match = instruction.match(/^respond(?:e|a|er)\s*:?\s*(\d+(?:\s*(?:,|o|y)\s*\d+)+)\s*[.!…]*$/i);
    if (!match) return [];
    const labels = match[1].match(/\d+/g) || [];
    if (labels.length < 2 || labels.length > 9 || labels.some((label, i) => label !== String(i + 1))) return [];
    const lastBlock = blocks.at(-1);
    const list = lastBlock?.previousElementSibling;
    if (lastBlock?.tagName === 'P' && list?.tagName === 'OL' && (!list.hasAttribute('type') || list.getAttribute('type') === '1') && (list.start || 1) === 1) {
      const items = [...list.children].filter(node => node.tagName === 'LI');
      if (items.length === labels.length && items.every((node, i) => (!node.hasAttribute('value') || node.value === i + 1) && node.textContent.trim())) {
        return items.map((node, i) => ({ label: labels[i], text: node.textContent.trim() }));
      }
      return [];
    }
    const candidates = lines.slice(-labels.length - 1, -1);
    if (candidates.length !== labels.length) return [];
    const options = candidates.map((line, i) => {
      const option = line.match(/^(?:[-•]\s*)?([^:]{1,60}):\s*(\S[\s\S]*)$/);
      return option ? { label: labels[i], text: `${option[1].trim()}: ${option[2].trim()}` } : null;
    });
    return options.every(Boolean) ? options : [];
  }

  // El menú explícito conserva su formato original; el alternativo exige una instrucción inequívoca.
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
    if (!heading) return namedOptions(body);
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

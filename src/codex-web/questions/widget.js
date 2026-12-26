// Objetivo: mostrar respuestas estructuradas explícitas sin persistir respuestas ni interferir con aprobaciones.
(() => {
  const domain = globalThis.CodexQuestions;
  if (!domain) return;

  globalThis.createQuestionsWidget = ({ root, onAnswer }) => {
    let renderedKey = '';
    let renderedSubmit = null;
    let renderedCanSubmit = false;
    function render(request, { readOnly = false, ready = false } = {}) {
      if (!request || !domain.canRespondToInputRequest({
        requestLive: !request.requestDisconnected,
        selected: true,
        readOnly,
      })) {
        root.replaceChildren();
        renderedKey = '';
        renderedSubmit = null;
        root.hidden = true;
        return;
      }
      const questions = request.requestParams.questions || [];
      const source = questions[request.inputIndex];
      if (!source) { root.replaceChildren(); renderedKey = ''; renderedSubmit = null; root.hidden = true; return; }
      const key = `${request.requestId}:${request.inputIndex}:${questionId(source)}`;
      if (key === renderedKey) {
        if (renderedSubmit) renderedSubmit.disabled = !ready || !renderedCanSubmit;
        return;
      }
      root.replaceChildren();
      renderedKey = key;
      const question = domain.normalizeInputQuestion(source);
      root.hidden = false;
      const fieldset = document.createElement('fieldset');
      fieldset.className = 'structured-question';
      const legend = document.createElement('legend');
      const label = question.title || question.question || 'Pregunta del agente';
      legend.textContent = questions.length > 1
        ? `${label} · ${request.inputIndex + 1}/${questions.length}` : label;
      fieldset.append(legend);

      let selected = '';
      const radios = [];
      const otherInput = document.createElement(question.isSecret ? 'input' : 'textarea');
      if (otherInput.tagName === 'INPUT') otherInput.type = 'password';
      otherInput.className = 'structured-question-other';
      otherInput.autocomplete = 'off';
      otherInput.spellcheck = !question.isSecret;
      otherInput.placeholder = question.isSecret ? 'Escribe una respuesta privada…' : 'Escribe otra respuesta…';
      otherInput.setAttribute('aria-label', question.isSecret ? 'Respuesta privada' : 'Otra respuesta');
      otherInput.hidden = question.options.length > 0 && !question.isOther;
      const submit = document.createElement('button');
      submit.type = 'button';
      submit.className = 'structured-question-submit';
      submit.textContent = 'Responder';
      submit.disabled = true;

      const choiceChanged = () => {
        const custom = selected === '__other__' || question.options.length === 0;
        otherInput.hidden = !custom;
        const valid = custom ? Boolean(otherInput.value.trim()) : Boolean(selected);
        renderedCanSubmit = valid;
        submit.disabled = !ready || !valid;
      };
      if (question.options.length) {
        for (const option of question.options) {
          const itemLabel = document.createElement('label');
          itemLabel.className = 'structured-question-option';
          const radio = document.createElement('input');
          radio.type = 'radio'; radio.name = `question-${request.requestId}-${question.id}`;
          radio.value = option.label;
          radio.addEventListener('change', () => { selected = radio.value; choiceChanged(); });
          radios.push(radio);
          itemLabel.append(radio, document.createTextNode(option.label));
          if (option.description) {
            const description = document.createElement('small');
            description.textContent = option.description;
            itemLabel.append(description);
          }
          fieldset.append(itemLabel);
        }
        if (question.isOther) {
          const itemLabel = document.createElement('label');
          itemLabel.className = 'structured-question-option';
          const radio = document.createElement('input');
          radio.type = 'radio'; radio.name = `question-${request.requestId}-${question.id}`;
          radio.value = '__other__';
          radio.addEventListener('change', () => { selected = radio.value; choiceChanged(); otherInput.focus(); });
          radios.push(radio);
          itemLabel.append(radio, document.createTextNode('Otra respuesta'));
          fieldset.append(itemLabel);
        }
      } else {
        selected = '__other__';
      }
      otherInput.addEventListener('input', choiceChanged);
      fieldset.append(otherInput, submit);
      renderedSubmit = submit;
      submit.addEventListener('click', () => {
        try {
          const answer = domain.buildQuestionAnswer(question, {
            choice: selected,
            text: otherInput.value,
          });
          submit.disabled = true;
          if (onAnswer(request, answer.answers[0]) === false) submit.disabled = false;
        } catch {
          submit.disabled = true;
        }
      });
      root.append(fieldset);
      choiceChanged();
    }
    function questionId(question) { return typeof question?.id === 'string' ? question.id : ''; }
    return { render };
  };

  // Las preguntas que llegan dentro de agentMessage se preparan como borrador textual,
  // nunca como respuesta nativa directa al daemon ni como envío automático.
  globalThis.createAsyncQuestionsWidget = ({ onPrepare }) => {
    const rendered = new WeakMap();
    const renderedByKey = new Map();
    function render(root, rawQuestion, key, { ready = false, readOnly = false, context = null } = {}) {
      const question = domain.normalizeAsyncQuestion(rawQuestion);
      const source = JSON.stringify(rawQuestion);
      const existing = rendered.get(root);
      if (existing?.key === key && existing.source === source) {
        existing.prepare.disabled = existing.prepared || !ready || readOnly || !existing.valid();
        return;
      }
      root.replaceChildren();
      const fieldset = document.createElement('fieldset');
      fieldset.className = 'structured-question async-question';
      fieldset.disabled = !ready || readOnly;
      const legend = document.createElement('legend');
      legend.textContent = question.title || question.prompt || 'Pregunta del agente';
      fieldset.append(legend);
      if (question.prompt && question.title && question.prompt !== question.title) {
        const prompt = document.createElement('p');
        prompt.className = 'async-question-prompt';
        prompt.textContent = question.prompt;
        fieldset.append(prompt);
      }

      let selected = '';
      const name = `async-question-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
      const additional = document.createElement('textarea');
      additional.className = 'async-question-additional';
      additional.rows = 2;
      additional.placeholder = question.options.length ? 'Otra respuesta o contexto adicional (opcional)…' : 'Escribe tu respuesta…';
      additional.setAttribute('aria-label', question.options.length ? 'Otra respuesta o contexto adicional' : 'Respuesta');
      const prepare = document.createElement('button');
      prepare.type = 'button';
      prepare.className = 'async-question-prepare';
      prepare.textContent = 'Preparar respuesta';
      prepare.disabled = true;
      const record = { key, source, root, prepare, prepared: false, preparedDraft: '' };
      let valid = () => false;
      const update = () => {
        valid = () => question.options.length
          ? (selected === '__other__' ? Boolean(additional.value.trim()) : Boolean(selected || additional.value.trim()))
          : Boolean(additional.value.trim());
        prepare.disabled = record.prepared || !ready || readOnly || !valid();
      };
      if (question.options.length) {
        for (const option of question.options) {
          const label = document.createElement('label');
          label.className = 'structured-question-option';
          const radio = document.createElement('input');
          radio.type = 'radio';
          radio.name = name;
          radio.value = option.label;
          radio.addEventListener('change', () => { selected = radio.value; update(); });
          label.append(radio, document.createTextNode(option.label));
          if (option.description) {
            const description = document.createElement('small');
            description.textContent = option.description;
            label.append(description);
          }
          fieldset.append(label);
        }
        if (question.allowOther) {
          const label = document.createElement('label');
          label.className = 'structured-question-option';
          const radio = document.createElement('input');
          radio.type = 'radio'; radio.name = name; radio.value = '__other__';
          radio.addEventListener('change', () => { selected = radio.value; update(); additional.focus(); });
          label.append(radio, document.createTextNode('Otra respuesta'));
          fieldset.append(label);
        }
      }
      additional.addEventListener('input', update);
      prepare.addEventListener('click', () => {
        if (prepare.disabled) return;
        try {
          const draft = domain.buildAsyncQuestionDraft(question, { choice: selected, additionalText: additional.value });
          if (onPrepare({ key, draft, question, context }) !== false) {
            record.prepared = true;
            record.preparedDraft = draft;
            prepare.textContent = 'Respuesta preparada';
            update();
          }
        } catch (_) { /* Datos cambiantes no deben convertir una selección inválida en una respuesta. */ }
      });
      fieldset.append(additional, prepare);
      root.append(fieldset);
      record.valid = () => valid();
      record.update = update;
      rendered.set(root, record);
      renderedByKey.set(key, record);
      update();
    }
    function draftChanged(currentDraft) {
      const text = typeof currentDraft === 'string' ? currentDraft : '';
      const prepared = [...renderedByKey.values()].filter((entry) => entry.prepared && entry.preparedDraft);
      for (const entry of prepared) {
        const sameBlocks = prepared.filter((candidate) => candidate.preparedDraft === entry.preparedDraft).length;
        const presentBlocks = text.split(entry.preparedDraft).length - 1;
        if (presentBlocks < sameBlocks) {
          entry.prepared = false;
          entry.preparedDraft = '';
          entry.prepare.textContent = 'Preparar respuesta';
          entry.update();
        }
      }
    }
    function syncPending(keys) {
      const current = new Set(keys);
      for (const [key, entry] of renderedByKey) {
        if (!current.has(key)) {
          renderedByKey.delete(key);
          if (rendered.get(entry.root) === entry) rendered.delete(entry.root);
        }
      }
    }
    return { render, draftChanged, syncPending };
  };
})();

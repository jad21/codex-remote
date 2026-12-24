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
})();

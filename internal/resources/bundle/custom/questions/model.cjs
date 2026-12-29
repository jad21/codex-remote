// Objetivo: expresar respuestas estructuradas de forma explícita, validada y no persistible.
'use strict';

function normalizeInputQuestion(question) {
  if (!question || typeof question !== 'object' || typeof question.id !== 'string' || !question.id.trim()) {
    throw new TypeError('Invalid input question');
  }
  const rawOptions = question.options ?? [];
  if (!Array.isArray(rawOptions)) throw new TypeError('Invalid input question options');
  const options = rawOptions.map((option) => {
    if (typeof option === 'string') return { label: option, description: '' };
    if (!option || typeof option.label !== 'string' || !option.label.trim()) {
      throw new TypeError('Invalid input question option');
    }
    return { label: option.label, description: typeof option.description === 'string' ? option.description : '' };
  });
  return {
    id: question.id,
    title: typeof question.title === 'string' ? question.title : '',
    question: typeof question.question === 'string' ? question.question : '',
    options,
    isOther: question.isOther === true,
    isSecret: question.isSecret === true,
  };
}

function buildQuestionAnswer(question, { choice, text } = {}) {
  let answer;
  if (choice && choice !== '__other__') {
    if (!question.options.some((option) => option.label === choice)) throw new TypeError('Invalid question answer');
    answer = choice;
  } else if ((question.options.length === 0 || (choice === '__other__' && question.isOther))
    && typeof text === 'string' && text.trim()) {
    answer = text.trim();
  } else {
    throw new TypeError('Invalid question answer');
  }
  return { answers: [answer], secret: question.isSecret };
}

function canRespondToInputRequest({ requestLive, selected, readOnly } = {}) {
  return requestLive === true && selected === true && readOnly !== true;
}

function normalizeAsyncQuestion(question) {
  if (!question || typeof question !== 'object' || Array.isArray(question)) {
    throw new TypeError('Invalid asynchronous question');
  }
  if (question.options !== undefined && !Array.isArray(question.options)) {
    throw new TypeError('Invalid asynchronous question options');
  }
  const options = (question.options || []).flatMap((option) => {
    if (typeof option === 'string' && option.trim()) return [{ label: option, description: '' }];
    if (option && typeof option.label === 'string' && option.label.trim()) {
      return [{ label: option.label, description: typeof option.description === 'string' ? option.description : '' }];
    }
    return [];
  });
  return {
    title: typeof question.title === 'string' ? question.title : '',
    prompt: typeof question.question === 'string' ? question.question : '',
    options,
    // Agent question arrays always allow a free-form response through turn/steer.
    allowOther: true,
  };
}

function buildAsyncQuestionDraft(question, { choice, additionalText } = {}) {
  const extra = typeof additionalText === 'string' ? additionalText.trim() : '';
  let answer = '';
  if (choice === '__other__' && question.allowOther && extra) answer = extra;
  else if (typeof choice === 'string' && question.options.some((option) => option.label === choice)) answer = choice;
  else if (extra) answer = extra;
  else throw new TypeError('Invalid asynchronous question answer');
  const lines = [question.title, question.prompt].filter((line) => line.trim());
  if (choice === '__other__') lines.push(`Respuesta: ${answer}`);
  else if (question.options.length && choice) lines.push(`Respuesta seleccionada: ${answer}`);
  else lines.push(`Respuesta: ${answer}`);
  if (extra && choice && choice !== '__other__') lines.push(`Contexto adicional: ${extra}`);
  return lines.join('\n');
}

function appendAsyncResponseDraft(existingDraft, preparedAnswer, questionKey, appendedQuestionDrafts) {
  if (typeof preparedAnswer !== 'string' || !preparedAnswer.trim()) {
    throw new TypeError('Invalid prepared asynchronous answer');
  }
  if (typeof questionKey !== 'string' || !questionKey.trim() || !(appendedQuestionDrafts instanceof Map)) {
    throw new TypeError('Invalid prepared question key');
  }
  const current = typeof existingDraft === 'string' ? existingDraft : '';
  // Identity—not text—distinguishes questions; inspect current blocks so deleting one permits preparing it again.
  const previousAnswer = appendedQuestionDrafts.get(questionKey);
  if (previousAnswer) {
    const expectedOccurrences = [...appendedQuestionDrafts.values()].filter((answer) => answer === previousAnswer).length;
    const actualOccurrences = current.split(previousAnswer).length - 1;
    if (actualOccurrences >= expectedOccurrences) return current;
    appendedQuestionDrafts.delete(questionKey);
  }
  const next = current ? `${current}\n---\n${preparedAnswer}` : preparedAnswer;
  appendedQuestionDrafts.set(questionKey, preparedAnswer);
  while (appendedQuestionDrafts.size > 128) appendedQuestionDrafts.delete(appendedQuestionDrafts.keys().next().value);
  return next;
}

const questionsDomain = {
  normalizeInputQuestion, buildQuestionAnswer, canRespondToInputRequest,
  normalizeAsyncQuestion, buildAsyncQuestionDraft, appendAsyncResponseDraft,
};
if (typeof module !== 'undefined') module.exports = questionsDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexQuestions = questionsDomain;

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

const questionsDomain = { normalizeInputQuestion, buildQuestionAnswer, canRespondToInputRequest };
if (typeof module !== 'undefined') module.exports = questionsDomain;
if (typeof globalThis !== 'undefined') globalThis.CodexQuestions = questionsDomain;

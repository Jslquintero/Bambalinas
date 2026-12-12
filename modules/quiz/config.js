import { validateTextEffect } from '../../shared/text-effects.js';

export const quizOutputPath = '/?quiz-output=1#tiktok.studio';

export const quizPositions = [
  ['center', 'Centro'],
  ['top-left', 'Arriba · izquierda'],
  ['top-center', 'Arriba · centro'],
  ['top-right', 'Arriba · derecha'],
  ['bottom-left', 'Abajo · izquierda'],
  ['bottom-center', 'Abajo · centro'],
  ['bottom-right', 'Abajo · derecha'],
];

export const quizModes = [
  ['trivia', 'Trivia'],
  ['hangman', 'Ahorcado'],
];

export const quizAnswerModes = [
  ['free', 'Respuesta libre'],
  ['options', 'Opciones A/B/C/D'],
];

const sampleQuestions = [
  {
    id: 'pregunta-1',
    mode: 'trivia',
    prompt: '¿Quién pintó la Mona Lisa?',
    image: '',
    answerMode: 'free',
    answers: ['Leonardo da Vinci', 'Leonardo'],
    options: [],
    correctIndex: 0,
    word: '',
  },
  {
    id: 'pregunta-2',
    mode: 'trivia',
    prompt: '¿Cuál es el planeta más grande del sistema solar?',
    image: '',
    answerMode: 'options',
    answers: [],
    options: ['Marte', 'Júpiter', 'Saturno', 'Venus'],
    correctIndex: 1,
    word: '',
  },
  {
    id: 'pregunta-3',
    mode: 'hangman',
    prompt: 'Adivina el animal que dice «miau».',
    image: '',
    answerMode: 'free',
    answers: [],
    options: [],
    correctIndex: 0,
    word: 'Gato',
  },
];

export const defaultQuiz = {
  enabled: true,
  title: 'QUIZ DEL CHAT',
  answerSeconds: 20,
  revealSeconds: 5,
  summarySeconds: 0,
  pointsPerCorrect: 50,
  questionsPerRound: 0,
  randomOrder: false,
  maxErrors: 6,
  questions: sampleQuestions.map(question => ({ ...question })),
  width: 640,
  fontSize: 24,
  background: '#171b24',
  color: '#ffffff',
  accent: '#a78bfa',
  opacity: 92,
  borderOpacity: 55,
  radius: 24,
  position: 'center',
  showTitle: true,
  previewInOutput: false,
  textEffect: 'solid',
  textEffectColor: '#ffffff',
  textEffectColor2: '#a78bfa',
  textEffectColor3: '#7eeaff',
  textEffectColor4: '#b7a3ff',
  textEffectColor5: '#ffd166',
};

const maxQuestions = 60;
const maxAnswers = 10;
const maxOptions = 4;
const maxTextLength = 300;
const maxAnswerLength = 80;
const maxWordLength = 80;
const questionIdPattern = /^[\w-]{1,80}$/;
const assetPath = /^\/quiz-assets\/[a-f0-9]{64}\.(png|gif|jpg|webp|svg)$/;

export function safeAvatar(value) {
  if (typeof value !== 'string' || value.length > 4096) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function quizImage(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return '';
  if (assetPath.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}

export function normalizeQuizText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeQuizLetter(value) {
  const text = normalizeQuizText(value);
  return /^[a-z]$/.test(text) ? text : '';
}

export function isQuizLetter(value) {
  return /^\p{L}$/u.test(String(value ?? ''));
}

function oneLine(value) {
  return typeof value === 'string' && !/[\r\n]/.test(value);
}

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error('Valor inválido: ' + label);
  return value;
}

function boolean(value, label) {
  if (typeof value !== 'boolean') throw new Error('Estado inválido: ' + label);
  return value;
}

function textList(input, { max, maxLength, label, min = 1, unique = false, singleLine = false }) {
  if (!Array.isArray(input)) throw new Error('La lista de ' + label + ' no es válida');
  const seen = new Set();
  const result = [];
  for (const row of input) {
    if (typeof row !== 'string') throw new Error('La lista de ' + label + ' no es válida');
    const text = row.replace(/\r/g, '').trim();
    if (!text) continue;
    if (singleLine && !oneLine(text)) throw new Error('Cada ' + label + ' debe ocupar una sola línea');
    if (text.length > maxLength) throw new Error('Cada ' + label + ' admite hasta ' + maxLength + ' caracteres');
    const key = normalizeQuizText(text);
    if (unique && seen.has(key)) throw new Error('No repitas ' + label);
    seen.add(key);
    result.push(text);
  }
  if (result.length < min) throw new Error('Añade al menos ' + min + ' ' + label);
  if (result.length > max) throw new Error('La lista admite hasta ' + max + ' ' + label);
  return result;
}

function cleanQuestion(row, index, ids) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Pregunta inválida');
  if (typeof row.id !== 'string' || !questionIdPattern.test(row.id) || ids.has(row.id)) {
    throw new Error('Identificador de pregunta inválido');
  }
  ids.add(row.id);
  const mode = row.mode === 'hangman' ? 'hangman' : row.mode === 'trivia' ? 'trivia' : null;
  if (!mode) throw new Error('Tipo de pregunta inválido');
  const prompt = typeof row.prompt === 'string' ? row.prompt.trim() : '';
  if (!prompt) throw new Error('La pregunta ' + (index + 1) + ' necesita un texto');
  if (prompt.length > maxTextLength) throw new Error('La pregunta admite hasta ' + maxTextLength + ' caracteres');
  const image = quizImage(row.image);
  if (row.image && !image) throw new Error('La imagen de la pregunta ' + (index + 1) + ' no es válida');
  if (mode === 'hangman') {
    const word = typeof row.word === 'string' ? row.word.trim() : '';
    if (!word || word.length > maxWordLength) throw new Error('La palabra del ahorcado debe tener entre 1 y ' + maxWordLength + ' caracteres');
    if (!/\p{L}/u.test(word)) throw new Error('La palabra del ahorcado debe contener letras');
    return {
      id: row.id,
      mode,
      prompt,
      image,
      answerMode: 'free',
      answers: [],
      options: [],
      correctIndex: 0,
      word,
    };
  }
  const answerMode = row.answerMode === 'options' ? 'options' : 'free';
  if (answerMode === 'options') {
    const options = textList(row.options, {
      max: maxOptions,
      maxLength: maxAnswerLength,
      label: 'opciones',
      min: 2,
      unique: true,
      singleLine: true,
    });
    const correctIndex = integer(row.correctIndex, 0, options.length - 1, 'opción correcta');
    return {
      id: row.id,
      mode,
      prompt,
      image,
      answerMode,
      answers: [],
      options,
      correctIndex,
      word: '',
    };
  }
  const answers = textList(row.answers, {
    max: maxAnswers,
    maxLength: maxAnswerLength,
    label: 'respuestas',
    min: 1,
    unique: true,
    singleLine: true,
  });
  return {
    id: row.id,
    mode,
    prompt,
    image,
    answerMode,
    answers,
    options: [],
    correctIndex: 0,
    word: '',
  };
}

export function validateQuestions(input) {
  if (!Array.isArray(input)) throw new Error('La lista de preguntas no es válida');
  if (input.length > maxQuestions) throw new Error('El quiz admite hasta ' + maxQuestions + ' preguntas');
  const ids = new Set();
  return input.map((row, index) => cleanQuestion(row, index, ids));
}

export const questionPackKind = 'quiz-questions';

export function questionPackData(questions) {
  return {
    app: 'bambalinas',
    kind: questionPackKind,
    version: 1,
    exportedAt: new Date().toISOString(),
    questions: (Array.isArray(questions) ? questions : []).map(question => ({
      id: typeof question?.id === 'string' ? question.id : '',
      mode: question?.mode === 'hangman' ? 'hangman' : 'trivia',
      prompt: typeof question?.prompt === 'string' ? question.prompt : '',
      image: typeof question?.image === 'string' ? question.image : '',
      answerMode: question?.answerMode === 'options' ? 'options' : 'free',
      answers: Array.isArray(question?.answers) ? [...question.answers] : [],
      options: Array.isArray(question?.options) ? [...question.options] : [],
      correctIndex: Number.isInteger(question?.correctIndex) ? question.correctIndex : 0,
      word: typeof question?.word === 'string' ? question.word : '',
    })),
  };
}

let importSequence = 0;

function defaultQuestionId() {
  importSequence += 1;
  return 'importada-' + Date.now().toString(36) + '-' + importSequence.toString(36) + '-' + Math.random().toString(36).slice(2, 5);
}

export function parseQuestionPack(input, createId = defaultQuestionId) {
  if (typeof createId !== 'function') throw new Error('Generador de identificadores inválido');
  let rows;
  if (Array.isArray(input)) {
    rows = input;
  } else if (input && typeof input === 'object' && Array.isArray(input.questions)) {
    if (input.kind !== undefined && input.kind !== questionPackKind) {
      throw new Error('El archivo no es una lista de preguntas del quiz');
    }
    rows = input.questions;
  } else {
    throw new Error('El archivo no contiene una lista de preguntas');
  }
  if (!rows.length) throw new Error('La lista de preguntas está vacía');
  const normalized = rows.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error('La pregunta ' + (index + 1) + ' no es válida');
    }
    const mode = row.mode === 'hangman' ? 'hangman' : 'trivia';
    const prompt = typeof row.prompt === 'string' ? row.prompt : '';
    const image = typeof row.image === 'string' ? row.image : '';
    let answerMode = 'free';
    if (mode === 'trivia') {
      if (row.answerMode === 'options' || row.answerMode === 'free') answerMode = row.answerMode;
      else if (Array.isArray(row.options) && row.options.length) answerMode = 'options';
    }
    return {
      id: createId(index),
      mode,
      prompt,
      image,
      answerMode,
      answers: mode === 'trivia' && answerMode === 'free' && Array.isArray(row.answers) ? row.answers : [],
      options: mode === 'trivia' && answerMode === 'options' && Array.isArray(row.options) ? row.options : [],
      correctIndex: mode === 'trivia' && answerMode === 'options' && Number.isInteger(Number(row.correctIndex)) ? Number(row.correctIndex) : 0,
      word: mode === 'hangman' && typeof row.word === 'string' ? row.word : '',
    };
  });
  return validateQuestions(normalized);
}

export const quizTemplateFormats = [
  ['libre', 'Trivia · respuesta libre'],
  ['opciones', 'Trivia · opciones A/B/C/D'],
  ['ahorcado', 'Ahorcado'],
  ['mixto', 'Mezcla de los tres'],
];

const templateExamples = {
  libre: [{
    mode: 'trivia',
    prompt: '¿Quién pintó la Mona Lisa?',
    image: '',
    answerMode: 'free',
    answers: ['Leonardo da Vinci', 'Leonardo'],
    options: [],
    correctIndex: 0,
    word: '',
  }],
  opciones: [{
    mode: 'trivia',
    prompt: '¿Cuál es el planeta más grande del sistema solar?',
    image: '',
    answerMode: 'options',
    answers: [],
    options: ['Marte', 'Júpiter', 'Saturno', 'Venus'],
    correctIndex: 1,
    word: '',
  }],
  ahorcado: [{
    mode: 'hangman',
    prompt: 'Adivina el campeón de League of Legends que empuña una espada oscura.',
    image: '',
    answerMode: 'free',
    answers: [],
    options: [],
    correctIndex: 0,
    word: 'Aatrox',
  }],
};
templateExamples.mixto = [...templateExamples.libre, ...templateExamples.opciones, ...templateExamples.ahorcado];

function templatePrompt(format, topic, count) {
  const formatRule = {
    libre: 'Usa solo preguntas de trivia con respuesta libre: mode "trivia", answerMode "free" y answers con una o varias variantes aceptadas.',
    opciones: 'Usa solo preguntas de trivia con opciones: mode "trivia", answerMode "options", options con 2 a 4 alternativas y correctIndex con el índice (0 = A) de la opción correcta.',
    ahorcado: 'Usa solo preguntas de ahorcado: mode "hangman", word con la palabra o frase secreta y prompt con la pista. No uses answers ni options.',
    mixto: 'Mezcla los tres formatos: trivia con respuesta libre, trivia con opciones y ahorcado.',
  }[format];
  return [
    'Actúa como generador de quizzes para Bambalinas.',
    'Este archivo es una plantilla. Devuelve únicamente un JSON válido, sin Markdown, sin comentarios fuera del JSON y sin explicaciones.',
    'Conserva "app", "kind" y "version". Sustituye el array "questions" por ' + count + ' preguntas sobre ' + (topic ? '"' + topic + '".' : 'el tema que te indique el usuario.'),
    formatRule,
    'Cada pregunta debe incluir mode, prompt (enunciado o pista, máximo 300 caracteres), image (URL https o ""), answerMode, answers, options, correctIndex y word. Usa solo los campos que correspondan al tipo y deja los demás vacíos.',
    'Si usas imagen, debe ser una URL https pública, por ejemplo una imagen de una wiki. No uses rutas locales ni data URLs.',
    'Los ids son opcionales y la app los regenera; puedes omitirlos.',
    'Límites: máximo 60 preguntas, cada respuesta u opción hasta 80 caracteres, entre 1 y 10 respuestas aceptadas, entre 2 y 4 opciones y palabra del ahorcado hasta 80 caracteres.',
    'El JSON resultante debe poder importarse directamente en Bambalinas desde la pestaña Preguntas con el botón Importar.',
  ].join('\n');
}

export function buildQuestionTemplate(format, { topic = '', count = 10 } = {}) {
  if (!quizTemplateFormats.some(([id]) => id === format)) throw new Error('Formato de plantilla inválido');
  const total = Number(count);
  if (!Number.isInteger(total) || total < 1 || total > maxQuestions) {
    throw new Error('Indica entre 1 y ' + maxQuestions + ' preguntas para la plantilla');
  }
  const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 120) : '';
  return {
    app: 'bambalinas',
    kind: questionPackKind,
    version: 1,
    formato: format,
    tema: cleanTopic,
    cantidad: total,
    prompt_para_el_agente: templatePrompt(format, cleanTopic, total),
    questions: (templateExamples[format] || []).map(question => ({
      ...question,
      answers: [...question.answers],
      options: [...question.options],
    })),
  };
}

export function validateQuiz(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración inválida');
  const value = { ...defaultQuiz, ...input };
  const result = {};
  if (input.rgbNames === true && input.textEffect === undefined) value.textEffect = 'prism';
  for (const key of ['enabled', 'randomOrder', 'showTitle', 'previewInOutput']) {
    result[key] = boolean(value[key], key);
  }
  if (typeof value.title !== 'string' || !value.title.trim() || value.title.length > 80) {
    throw new Error('Escribe un título de hasta 80 caracteres');
  }
  result.title = value.title.trim();
  for (const [key, min, max, label] of [
    ['answerSeconds', 5, 180, 'tiempo para responder'],
    ['revealSeconds', 0, 30, 'duración del revelado'],
    ['summarySeconds', 0, 600, 'duración del podio'],
    ['pointsPerCorrect', 0, 1000000, 'puntos por acierto'],
    ['questionsPerRound', 0, maxQuestions, 'preguntas por ronda'],
    ['maxErrors', 0, 12, 'fallos del ahorcado'],
    ['width', 280, 1200, 'ancho'],
    ['fontSize', 14, 64, 'tamaño de texto'],
    ['opacity', 0, 100, 'opacidad'],
    ['borderOpacity', 0, 100, 'opacidad del borde'],
    ['radius', 0, 80, 'bordes redondeados'],
  ]) {
    result[key] = integer(value[key], min, max, label);
  }
  for (const key of ['background', 'color', 'accent']) {
    if (typeof value[key] !== 'string' || !/^#[a-f0-9]{6}$/i.test(value[key])) throw new Error('Color inválido');
    result[key] = value[key];
  }
  if (!quizPositions.some(([id]) => id === value.position)) throw new Error('Posición inválida');
  result.position = value.position;
  result.questions = validateQuestions(value.questions);
  Object.assign(result, validateTextEffect(value, defaultQuiz));
  return result;
}

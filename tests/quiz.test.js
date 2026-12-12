import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createQuizModule } from '../modules/quiz/index.js';
import { buildQuestionTemplate, defaultQuiz, normalizeQuizText, parseQuestionPack, questionPackData, validateQuiz } from '../modules/quiz/config.js';

function scratch(t) {
  return fs.mkdtempSync(path.resolve('tests/scratch-quiz-'));
}

function cleanup(dataDir) {
  fs.rmSync(dataDir, { recursive: true, force: true });
}

function fixture(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  const dataDir = scratch(t);
  const awards = [];
  const module = createQuizModule({
    dataDir,
    changed() {},
    log() {},
    random: () => 1,
    award: info => {
      awards.push(info);
      return { ok: true, points: info.points };
    },
    ...options,
  });
  t.after(() => {
    module.close();
    cleanup(dataDir);
  });
  return { module, dataDir, awards };
}

const freeQuestion = (id, prompt, answers) => ({
  id,
  mode: 'trivia',
  prompt,
  image: '',
  answerMode: 'free',
  answers,
  options: [],
  correctIndex: 0,
  word: '',
});

const hangmanQuestion = (id, word, prompt = 'Adivina la palabra') => ({
  id,
  mode: 'hangman',
  prompt,
  image: '',
  answerMode: 'free',
  answers: [],
  options: [],
  correctIndex: 0,
  word,
});

const comment = (text, options = {}) => ({
  kind: 'comment',
  platform: 'tiktok',
  userId: '1',
  user: 'Ana',
  avatar: '',
  text,
  messageId: 'm-' + text,
  ...options,
});

test('quiz configuration validates questions, options, images and limits', () => {
  assert.deepEqual(validateQuiz(defaultQuiz), defaultQuiz);
  assert.equal(normalizeQuizText('  ¿Quién   pintó a Leonardo?  '), 'quien pinto a leonardo');

  const custom = {
    ...defaultQuiz,
    answerSeconds: 30,
    revealSeconds: 0,
    pointsPerCorrect: 100,
    questions: [
      freeQuestion('q1', '¿Quién pintó la Mona Lisa?', ['Leonardo da Vinci', 'Leonardo']),
      {
        ...freeQuestion('q2', '¿Planeta más grande?', []),
        answerMode: 'options',
        options: ['Marte', 'Júpiter', 'Saturno'],
        correctIndex: 1,
      },
      hangmanQuestion('q3', 'Gato'),
    ],
  };
  const validated = validateQuiz(custom);
  assert.equal(validated.answerSeconds, 30);
  assert.equal(validated.revealSeconds, 0);
  assert.equal(validated.pointsPerCorrect, 100);
  assert.equal(validated.questions.length, 3);
  assert.deepEqual(validated.questions[1].options, ['Marte', 'Júpiter', 'Saturno']);
  assert.equal(validated.questions[1].correctIndex, 1);
  assert.equal(validated.questions[2].word, 'Gato');

  assert.throws(() => validateQuiz({ ...custom, answerSeconds: 4 }));
  assert.throws(() => validateQuiz({ ...custom, answerSeconds: 181 }));
  assert.throws(() => validateQuiz({ ...custom, revealSeconds: 31 }));
  assert.throws(() => validateQuiz({ ...custom, pointsPerCorrect: -1 }));
  assert.throws(() => validateQuiz({ ...custom, questionsPerRound: 61 }));
  assert.throws(() => validateQuiz({ ...custom, maxErrors: 13 }));
  assert.throws(() => validateQuiz({ ...custom, position: 'middle' }));
  assert.throws(() => validateQuiz({ ...custom, accent: 'violeta' }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[0], answers: [] }] }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[0], prompt: '   ' }] }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[0], id: 'q1' }, { ...custom.questions[0], id: 'q1' }] }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[1], correctIndex: 9 }] }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[1], options: ['Solo una'] }] }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[2], word: '   ' }] }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[2], word: '1234' }] }));
  assert.throws(() => validateQuiz({ ...custom, questions: [{ ...custom.questions[0], image: 'http://example.com/a.png' }] }));
  assert.throws(() => validateQuiz({ ...custom, textEffect: 'hologram' }));
  assert.deepEqual(validateQuiz({ ...custom, questions: [] }).questions, []);
});

test('quiz question packs export and import pre-made lists', () => {
  const pack = questionPackData(defaultQuiz.questions);
  assert.equal(pack.kind, 'quiz-questions');
  assert.equal(pack.questions.length, 3);
  assert.equal(pack.questions[2].word, 'Gato');

  const parsed = parseQuestionPack(pack, index => 'importada-' + index);
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed.map(question => question.id), ['importada-0', 'importada-1', 'importada-2']);
  assert.equal(parsed[0].answers[0], 'Leonardo da Vinci');
  assert.equal(parsed[1].answerMode, 'options');
  assert.equal(parsed[1].correctIndex, 1);
  assert.equal(parsed[2].mode, 'hangman');
  assert.equal(parsed[2].word, 'Gato');

  const minimal = parseQuestionPack([{ prompt: '¿2 + 2?', answers: ['4'] }], index => 'mini-' + index);
  assert.equal(minimal[0].mode, 'trivia');
  assert.equal(minimal[0].answerMode, 'free');
  assert.deepEqual(minimal[0].answers, ['4']);
  assert.equal(minimal[0].image, '');
  assert.equal(minimal[0].word, '');

  const inferred = parseQuestionPack([{ prompt: '¿Planeta?', options: ['Marte', 'Júpiter'], correctIndex: 1 }], index => 'opt-' + index);
  assert.equal(inferred[0].answerMode, 'options');
  assert.deepEqual(inferred[0].options, ['Marte', 'Júpiter']);

  const remote = parseQuestionPack([{ prompt: '¿Quién es?', answers: ['Aatrox'], image: 'https://wiki.leagueoflegends.com/en-us/images/Aatrox_Deathbringer_Stance.png?e5b19' }], index => 'url-' + index);
  assert.equal(remote[0].image, 'https://wiki.leagueoflegends.com/en-us/images/Aatrox_Deathbringer_Stance.png?e5b19');

  assert.throws(() => parseQuestionPack({ kind: 'otra-cosa', questions: [] }, () => 'x'), /no es una lista de preguntas/i);
  assert.throws(() => parseQuestionPack([], () => 'x'), /vacía/i);
  assert.throws(() => parseQuestionPack([{ prompt: '' }], () => 'x'), /necesita un texto/i);
  assert.throws(() => parseQuestionPack([{ mode: 'hangman', prompt: 'Adivina', word: '' }], () => 'x'), /palabra/i);
  assert.throws(() => parseQuestionPack([{ prompt: '¿?', answers: ['x'], image: 'http://example.com/a.png' }], () => 'x'), /imagen/i);
});

test('quiz templates include an agent prompt and valid examples', () => {
  const template = buildQuestionTemplate('opciones', { topic: 'League of Legends', count: 8 });
  assert.equal(template.kind, 'quiz-questions');
  assert.equal(template.formato, 'opciones');
  assert.equal(template.tema, 'League of Legends');
  assert.equal(template.cantidad, 8);
  assert.match(template.prompt_para_el_agente, /League of Legends/);
  assert.match(template.prompt_para_el_agente, /8 preguntas/);
  assert.match(template.prompt_para_el_agente, /correctIndex/);
  const parsed = parseQuestionPack(template, index => 'plantilla-' + index);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].answerMode, 'options');

  const mixed = buildQuestionTemplate('mixto', { count: 3 });
  assert.equal(mixed.questions.length, 3);
  assert.equal(parseQuestionPack(mixed, index => 'mixto-' + index).length, 3);

  const hangman = buildQuestionTemplate('ahorcado', { count: 5 });
  const parsedHangman = parseQuestionPack(hangman, index => 'hang-' + index);
  assert.equal(parsedHangman[0].mode, 'hangman');
  assert.equal(parsedHangman[0].word, 'Aatrox');

  assert.throws(() => buildQuestionTemplate('otro'), /Formato/i);
  assert.throws(() => buildQuestionTemplate('libre', { count: 0 }), /entre 1 y 60/i);
  assert.throws(() => buildQuestionTemplate('libre', { count: 61 }), /entre 1 y 60/i);
});

test('free trivia closes on the first correct answer, awards once and moves to the next question', (t) => {
  const { module, awards } = fixture(t);
  module.save({
    ...defaultQuiz,
    answerSeconds: 10,
    revealSeconds: 5,
    summarySeconds: 0,
    pointsPerCorrect: 25,
    questions: [freeQuestion('q1', '¿Quién pintó la Mona Lisa?', ['Leonardo da Vinci', 'Leonardo']), freeQuestion('q2', '¿Cuál es la capital de Francia?', ['París'])],
  });
  module.startRound();
  assert.equal(module.state().phase, 'question');
  assert.equal(module.state().totalQuestions, 2);

  module.receive(comment('Mozart', { messageId: 'wrong-1' }), 'canal');
  assert.equal(module.state().phase, 'question');
  assert.equal(module.state().ranking.length, 0);

  module.receive(comment('  leonardo  ', { messageId: 'right-1', avatar: 'https://cdn.example/ana.jpg' }), 'canal');
  const reveal = module.state();
  assert.equal(reveal.phase, 'reveal');
  assert.equal(reveal.questionResult, 'correct');
  assert.equal(reveal.solvedBy[0].name, 'Ana');
  assert.equal(reveal.solvedBy[0].avatar, 'https://cdn.example/ana.jpg');
  assert.equal(reveal.ranking[0].correct, 1);
  assert.equal(reveal.ranking[0].points, 25);
  assert.equal(awards.length, 1);
  assert.equal(awards[0].points, 25);
  assert.equal(awards[0].id, 'tiktok:1');
  assert.equal(awards[0].name, 'Ana');
  assert.equal(awards[0].platform, 'tiktok');
  assert.match(awards[0].reason, /trivia/i);

  // A second correct answer during the reveal is ignored and never pays twice.
  module.receive(comment('Leonardo', { messageId: 'right-late' }), 'canal');
  assert.equal(awards.length, 1);

  t.mock.timers.tick(5000);
  assert.equal(module.state().phase, 'question');
  assert.equal(module.state().questionIndex, 1);
  module.receive(comment('paris', { messageId: 'right-2', user: 'Luis', userId: '2' }), 'canal');
  t.mock.timers.tick(5000);
  const summary = module.state();
  assert.equal(summary.phase, 'summary');
  assert.deepEqual(summary.summary.ranking.map(person => [person.name, person.correct]), [['Ana', 1], ['Luis', 1]]);
  assert.equal(summary.summary.ranking[0].name, 'Ana', 'the earlier correct answer wins the tie');
});

test('trivia options accept letters, numbers and the correct option text', (t) => {
  const optionsQuestion = {
    ...freeQuestion('opts', '¿Cuál es el planeta más grande?', []),
    answerMode: 'options',
    options: ['Marte', 'Júpiter', 'Saturno'],
    correctIndex: 1,
  };
  const { module } = fixture(t);
  module.save({ ...defaultQuiz, answerSeconds: 10, revealSeconds: 5, questions: [optionsQuestion] });
  module.startRound();
  module.receive(comment('B', { messageId: 'letter' }), 'canal');
  assert.equal(module.state().phase, 'reveal');
  assert.match(module.state().lastAnswer, /B\) Júpiter/);

  module.startRound();
  module.receive(comment('2', { messageId: 'number' }), 'canal');
  assert.equal(module.state().phase, 'reveal');

  module.startRound();
  module.receive(comment('jupiter', { messageId: 'text' }), 'canal');
  assert.equal(module.state().phase, 'reveal');
});

test('trivia reveals the answer when the time runs out and advances to the next question', (t) => {
  const { module, awards } = fixture(t);
  module.save({
    ...defaultQuiz,
    answerSeconds: 8,
    revealSeconds: 3,
    questions: [freeQuestion('q1', '¿Quién pintó la Mona Lisa?', ['Leonardo']), freeQuestion('q2', '¿Capital de Francia?', ['París'])],
  });
  module.startRound();
  t.mock.timers.tick(8000);
  const reveal = module.state();
  assert.equal(reveal.phase, 'reveal');
  assert.equal(reveal.questionResult, 'timeout');
  assert.equal(reveal.lastAnswer, 'Leonardo');
  assert.equal(reveal.solvedBy.length, 0);
  assert.equal(awards.length, 0);
  t.mock.timers.tick(3000);
  assert.equal(module.state().phase, 'question');
  assert.equal(module.state().questionIndex, 1);
});

test('hangman shares revealed letters, ignores duplicate wrong guesses and pays only the solver', (t) => {
  const { module, awards } = fixture(t);
  module.save({ ...defaultQuiz, answerSeconds: 30, revealSeconds: 4, maxErrors: 3, pointsPerCorrect: 40, questions: [hangmanQuestion('h1', 'Gato')] });
  module.startRound();
  module.receive(comment('g', { messageId: 'g' }), 'canal');
  let state = module.state();
  assert.equal(state.phase, 'question');
  assert.equal(state.revealedLetters.join(''), 'g');
  assert.equal(state.question.board.filter(cell => cell.letter && !cell.hidden).length, 1);

  module.receive(comment('x', { messageId: 'x', user: 'Luis', userId: '2' }), 'canal');
  module.receive(comment('x', { messageId: 'x-2', user: 'Marta', userId: '3' }), 'canal');
  state = module.state();
  assert.equal(state.wrong, 1, 'the same wrong letter only counts once');

  module.receive(comment('a', { messageId: 'a' }), 'canal');
  module.receive(comment('t', { messageId: 't', user: 'Luis', userId: '2' }), 'canal');
  assert.equal(module.state().phase, 'question');
  module.receive(comment('o', { messageId: 'o', user: 'Marta', userId: '3' }), 'canal');
  state = module.state();
  assert.equal(state.phase, 'reveal');
  assert.equal(state.questionResult, 'correct');
  assert.equal(state.solvedBy[0].name, 'Marta');
  assert.equal(state.ranking.find(person => person.name === 'Marta').correct, 1);
  assert.equal(awards.length, 1, 'only the solver receives points');
});

test('hangman fails after the allowed errors, reveals the word and accepts the full word', (t) => {
  const { module, awards } = fixture(t);
  module.save({ ...defaultQuiz, answerSeconds: 30, revealSeconds: 4, maxErrors: 1, questions: [hangmanQuestion('h1', 'Gato')] });
  module.startRound();
  module.receive(comment('x', { messageId: 'x' }), 'canal');
  const failed = module.state();
  assert.equal(failed.phase, 'reveal');
  assert.equal(failed.questionResult, 'failed');
  assert.equal(failed.lastAnswer, 'Gato');
  assert.equal(failed.solvedBy.length, 0);
  assert.equal(awards.length, 0);

  module.startRound();
  module.receive(comment('GATO', { messageId: 'word', user: 'Luis', userId: '2' }), 'canal');
  const solved = module.state();
  assert.equal(solved.phase, 'reveal');
  assert.equal(solved.solvedBy[0].name, 'Luis');
  assert.equal(awards.length, 1);
});

test('quiz rounds can use a subset of questions and a random order', (t) => {
  const { module } = fixture(t, { random: () => 0 });
  module.save({
    ...defaultQuiz,
    answerSeconds: 10,
    revealSeconds: 0,
    questionsPerRound: 2,
    randomOrder: true,
    questions: [freeQuestion('q1', 'Pregunta 1', ['uno']), freeQuestion('q2', 'Pregunta 2', ['dos']), freeQuestion('q3', 'Pregunta 3', ['tres'])],
  });
  module.startRound();
  const state = module.state();
  assert.equal(state.totalQuestions, 2);
  assert.ok(['Pregunta 1', 'Pregunta 2', 'Pregunta 3'].includes(state.question.prompt));
  assert.equal(state.question.prompt, 'Pregunta 2', 'random order is applied before slicing');
});

test('quiz persists the round and can clear or reset the results', (t) => {
  const { module, dataDir } = fixture(t);
  module.save({ ...defaultQuiz, answerSeconds: 10, revealSeconds: 5, questions: [freeQuestion('q1', '¿Quién pintó la Mona Lisa?', ['Leonardo'])] });
  module.startRound();
  module.receive(comment('Leonardo'), 'canal');
  assert.equal(module.state().phase, 'reveal');
  module.close();

  const reopened = createQuizModule({ dataDir, changed() {}, log() {}, award: () => ({ ok: true }) });
  t.after(() => {
    reopened.close();
    cleanup(dataDir);
  });
  const restored = reopened.state();
  assert.equal(restored.phase, 'reveal');
  assert.equal(restored.ranking[0].correct, 1);
  assert.equal(restored.solvedBy[0].name, 'Ana');
  t.mock.timers.tick(5000);
  assert.equal(reopened.state().phase, 'summary');
  assert.equal(reopened.state().summary.ranking[0].correct, 1);

  reopened.clear();
  assert.equal(reopened.state().phase, 'idle');
  assert.equal(reopened.state().ranking[0].correct, 1, 'clearing the podium keeps the ranking for review');
  reopened.reset();
  assert.equal(reopened.state().phase, 'idle');
  assert.equal(reopened.state().ranking.length, 0);
  assert.equal(reopened.state().lastSummary, null);
});

test('quiz refuses to start without questions or when disabled', (t) => {
  const { module } = fixture(t);
  module.save({ ...defaultQuiz, questions: [] });
  assert.throws(() => module.startRound(), /al menos una pregunta/i);
  module.save({ ...defaultQuiz, enabled: false });
  assert.throws(() => module.startRound(), /Activa el quiz/i);
});

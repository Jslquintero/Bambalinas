import fs from 'node:fs';
import path from 'node:path';
import { randomInt, randomUUID } from 'node:crypto';
import {
  defaultQuiz,
  isQuizLetter,
  normalizeQuizLetter,
  normalizeQuizText,
  quizOutputPath,
  safeAvatar,
  validateQuestions,
  validateQuiz,
} from './config.js';
import { quizAssets } from './assets.js';

const phases = ['idle', 'question', 'reveal', 'summary'];
const questionResults = ['', 'correct', 'timeout', 'failed', 'skipped'];

function storedNumber(value, max = Number.MAX_SAFE_INTEGER) {
  return Number.isFinite(value) && value >= 0 && value <= max ? Math.floor(value) : 0;
}

function storedString(value, max = 200) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function storedPlatform(value) {
  return value === 'twitch' ? 'twitch' : value === 'manual' ? 'manual' : 'tiktok';
}

function storedScore(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const id = storedString(value.id, 160);
  const name = storedString(value.name, 80).trim();
  if (!id || !name) return null;
  return {
    id,
    platform: storedPlatform(value.platform),
    name,
    avatar: safeAvatar(value.avatar),
    correct: storedNumber(value.correct, 1000000),
    points: storedNumber(value.points),
    lastCorrectAt: storedNumber(value.lastCorrectAt),
  };
}

function storedSolver(value) {
  const score = storedScore(value);
  if (!score) return null;
  return {
    id: score.id,
    platform: score.platform,
    name: score.name,
    avatar: score.avatar,
    at: storedNumber(value.at),
  };
}

function storedSummary(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const ranking = Array.isArray(value.ranking) ? value.ranking.map(storedScore).filter(Boolean).slice(0, 500) : [];
  return {
    roundId: storedString(value.roundId, 64),
    finishedAt: storedNumber(value.finishedAt),
    reason: ['complete', 'stopped', 'timeout'].includes(value.reason) ? value.reason : 'complete',
    totalQuestions: storedNumber(value.totalQuestions, 60),
    askedQuestions: storedNumber(value.askedQuestions, 60),
    ranking,
  };
}

function cleanName(value) {
  return String(value ?? '').replace(/^@/, '').trim().slice(0, 80);
}

function platformOf(event) {
  return event?.platform === 'twitch' ? 'twitch' : 'tiktok';
}

function identityFor(event) {
  const platform = platformOf(event);
  const id = typeof event?.userId === 'string' ? event.userId.trim() : '';
  if (id) return platform + ':' + id.slice(0, 120);
  const name = cleanName(event?.user).toLocaleLowerCase('es');
  return name ? platform + ':name:' + name.slice(0, 100) : '';
}

function answerText(question) {
  if (!question) return '';
  if (question.mode === 'hangman') return question.word;
  if (question.answerMode === 'options') {
    return String.fromCharCode(65 + question.correctIndex) + ') ' + question.options[question.correctIndex];
  }
  return question.answers.join(' / ').slice(0, 200);
}

function triviaCorrect(question, value) {
  const text = normalizeQuizText(value);
  if (!text) return false;
  if (question.answerMode === 'options') {
    const named = /^(?:opcion|letra)\s+([a-d])$/.exec(text);
    if (named) {
      const index = named[1].charCodeAt(0) - 97;
      return index < question.options.length && index === question.correctIndex;
    }
    const letter = normalizeQuizLetter(text);
    if (letter) {
      const index = letter.charCodeAt(0) - 97;
      if (index >= 0 && index < question.options.length) return index === question.correctIndex;
    }
    if (/^[1-9]$/.test(text)) return Number(text) - 1 === question.correctIndex;
    return normalizeQuizText(question.options[question.correctIndex]) === text;
  }
  return question.answers.some(answer => normalizeQuizText(answer) === text);
}

function questionView(question, { revealedLetters = new Set(), wrong = 0, maxErrors = 0, wrongLetters = new Set(), revealAll = false } = {}) {
  if (!question) return null;
  const board = question.mode === 'hangman'
    ? Array.from(question.word).map(char => {
      if (/\s/.test(char)) return { char: ' ', space: true };
      if (!isQuizLetter(char)) return { char, literal: true };
      const letter = normalizeQuizLetter(char);
      const revealed = revealAll || revealedLetters.has(letter);
      return { char: revealed ? char : '', letter: true, hidden: !revealed };
    })
    : null;
  return {
    id: question.id,
    mode: question.mode,
    prompt: question.prompt,
    image: question.image,
    answerMode: question.answerMode,
    options: question.answerMode === 'options' ? question.options : [],
    correctIndex: revealAll ? question.correctIndex : -1,
    board,
    wrong,
    maxErrors,
    wrongLetters: [...wrongLetters].sort(),
    revealedLetters: [...revealedLetters].sort(),
  };
}

export function createQuizModule({ dataDir, changed, log, award = null, random = null } = {}) {
  const file = path.join(dataDir, 'quiz.json');
  const assets = quizAssets(dataDir);
  let config = structuredClone(defaultQuiz);
  let revision = Date.now();
  let channel = '';
  let phase = 'idle';
  let roundId = '';
  let questionIndex = 0;
  let activeQuestions = [];
  let startedAt = 0;
  let endsAt = 0;
  let revealEndsAt = 0;
  let summaryEndsAt = 0;
  let scores = new Map();
  let solvedBy = [];
  let revealedLetters = new Set();
  let wrongLetters = new Set();
  let wrong = 0;
  let questionResult = '';
  let lastAnswer = '';
  let lastSummary = null;
  let seen = new Set();
  let error = '';
  let phaseTimer = null;
  let saveTimer = null;
  let updatedAt = 0;
  let savedAt = 0;

  function read(target) {
    const data = JSON.parse(fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    config = validateQuiz(data.config);
    if (!phases.includes(data.phase)) throw new Error('Estado del quiz inválido');
    phase = data.phase;
    roundId = storedString(data.roundId, 64);
    questionIndex = storedNumber(data.questionIndex, 60);
    try {
      activeQuestions = validateQuestions(Array.isArray(data.activeQuestions) ? data.activeQuestions : []);
    } catch {
      activeQuestions = [];
    }
    scores = new Map((Array.isArray(data.scores) ? data.scores : []).map(storedScore).filter(Boolean).map(score => [score.id, score]));
    solvedBy = (Array.isArray(data.solvedBy) ? data.solvedBy : []).map(storedSolver).filter(Boolean).slice(0, 1);
    revealedLetters = new Set((Array.isArray(data.revealedLetters) ? data.revealedLetters : []).map(normalizeQuizLetter).filter(Boolean));
    wrongLetters = new Set((Array.isArray(data.wrongLetters) ? data.wrongLetters : []).map(normalizeQuizLetter).filter(Boolean));
    wrong = storedNumber(data.wrong, 1000);
    questionResult = questionResults.includes(data.questionResult) ? data.questionResult : '';
    lastAnswer = storedString(data.lastAnswer, 200);
    lastSummary = storedSummary(data.lastSummary);
    startedAt = storedNumber(data.startedAt);
    endsAt = storedNumber(data.endsAt);
    revealEndsAt = storedNumber(data.revealEndsAt);
    summaryEndsAt = storedNumber(data.summaryEndsAt);
    channel = storedString(data.channel, 80);
    seen = new Set((Array.isArray(data.seen) ? data.seen : []).filter(id => typeof id === 'string').slice(-2000));
    revision = Number.isFinite(data.revision) ? data.revision : Date.now();
    updatedAt = storedNumber(data.updatedAt);
    savedAt = storedNumber(data.savedAt);
    if ((phase === 'question' || phase === 'reveal') && (!activeQuestions.length || questionIndex >= activeQuestions.length)) phase = 'idle';
    if (phase === 'question' && !endsAt) phase = 'idle';
    if (phase === 'reveal' && !revealEndsAt) phase = 'idle';
    if (phase === 'summary' && !lastSummary) phase = 'idle';
  }

  try {
    read(file);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      try {
        read(file + '.bak');
        error = 'Quiz recuperado de la copia local.';
      } catch {
        error = 'No se pudo cargar el quiz: ' + e.message;
      }
    }
  }

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const writtenAt = Date.now();
      fs.writeFileSync(file + '.tmp', JSON.stringify({
        schemaVersion: 1,
        config,
        revision,
        channel,
        phase,
        roundId,
        questionIndex,
        activeQuestions,
        startedAt,
        endsAt,
        revealEndsAt,
        summaryEndsAt,
        scores: [...scores.values()],
        solvedBy,
        revealedLetters: [...revealedLetters],
        wrongLetters: [...wrongLetters],
        wrong,
        questionResult,
        lastAnswer,
        lastSummary,
        updatedAt,
        savedAt: writtenAt,
        seen: [...seen].slice(-2000),
      }));
      if (fs.existsSync(file) && !error) fs.copyFileSync(file, file + '.bak');
      fs.renameSync(file + '.tmp', file);
      savedAt = writtenAt;
      error = '';
    } catch (e) {
      error = 'No se pudo guardar el quiz: ' + e.message;
      log?.(error);
    }
  }

  function schedule() {
    if (!saveTimer) {
      saveTimer = setTimeout(() => { persist(); changed?.(); }, 1000);
      saveTimer.unref?.();
    }
    changed?.();
  }

  function currentQuestion() {
    return activeQuestions[questionIndex] ?? null;
  }

  function sortedScores() {
    return [...scores.values()]
      .sort((a, b) => b.correct - a.correct || b.points - a.points || a.lastCorrectAt - b.lastCorrectAt || a.name.localeCompare(b.name, 'es'))
      .map(score => ({ ...score }));
  }

  function summaryData(reason, now) {
    return {
      roundId,
      finishedAt: now,
      reason,
      totalQuestions: activeQuestions.length,
      askedQuestions: Math.min(activeQuestions.length, questionIndex + 1),
      ranking: sortedScores(),
    };
  }

  function nextDeadline() {
    if (phase === 'question') return endsAt;
    if (phase === 'reveal') return revealEndsAt;
    if (phase === 'summary') return summaryEndsAt;
    return 0;
  }

  function schedulePhase() {
    clearTimeout(phaseTimer);
    phaseTimer = null;
    const deadline = nextDeadline();
    if (!deadline) return;
    phaseTimer = setTimeout(() => {
      phaseTimer = null;
      if (advance()) schedule();
      schedulePhase();
    }, Math.max(0, deadline - Date.now()));
    phaseTimer.unref?.();
  }

  function pickIndex(size) {
    if (size < 1) return 0;
    const value = typeof random === 'function' ? random(size) : randomInt(size);
    return Math.min(size - 1, Math.max(0, Number.isInteger(value) ? value : 0));
  }

  function shuffle(list) {
    const next = [...list];
    for (let index = next.length - 1; index > 0; index -= 1) {
      const target = pickIndex(index + 1);
      [next[index], next[target]] = [next[target], next[index]];
    }
    return next;
  }

  function startQuestion(index, now = Date.now()) {
    questionIndex = index;
    phase = 'question';
    startedAt = now;
    endsAt = now + config.answerSeconds * 1000;
    revealEndsAt = 0;
    solvedBy = [];
    revealedLetters = new Set();
    wrongLetters = new Set();
    wrong = 0;
    questionResult = '';
    lastAnswer = '';
    updatedAt = now;
    schedulePhase();
    schedule();
  }

  function finishRound(reason, now = Date.now()) {
    lastSummary = summaryData(reason, now);
    phase = 'summary';
    summaryEndsAt = config.summarySeconds > 0 ? now + config.summarySeconds * 1000 : 0;
    endsAt = 0;
    revealEndsAt = 0;
    updatedAt = now;
    schedulePhase();
    schedule();
  }

  function advance(now = Date.now()) {
    let didChange = false;
    if (phase === 'question' && endsAt && now >= endsAt) {
      finishQuestion('timeout', now);
      didChange = true;
    } else if (phase === 'reveal' && revealEndsAt && now >= revealEndsAt) {
      if (questionIndex + 1 >= activeQuestions.length) finishRound('complete', now);
      else startQuestion(questionIndex + 1, now);
      didChange = true;
    } else if (phase === 'summary' && summaryEndsAt && now >= summaryEndsAt) {
      phase = 'idle';
      summaryEndsAt = 0;
      updatedAt = now;
      schedulePhase();
      didChange = true;
    }
    return didChange;
  }

  function revealAllLetters(question) {
    if (!question || question.mode !== 'hangman') return;
    for (const char of question.word) {
      const letter = normalizeQuizLetter(char);
      if (letter) revealedLetters.add(letter);
    }
  }

  function allLettersRevealed(question) {
    return Array.from(question.word).every(char => !isQuizLetter(char) || revealedLetters.has(normalizeQuizLetter(char)));
  }

  function scoreFor(event, now) {
    const id = identityFor(event);
    if (!id) return null;
    let score = scores.get(id);
    if (!score) {
      score = {
        id,
        platform: platformOf(event),
        name: cleanName(event.user) || 'Espectador',
        avatar: safeAvatar(event.avatar),
        correct: 0,
        points: 0,
        lastCorrectAt: 0,
      };
      scores.set(id, score);
    } else {
      const name = cleanName(event.user);
      if (name) score.name = name;
      const avatar = safeAvatar(event.avatar);
      if (avatar) score.avatar = avatar;
    }
    return score;
  }

  function grant(score, reason) {
    const amount = config.pointsPerCorrect;
    if (amount <= 0) return 0;
    let granted = amount;
    if (typeof award === 'function') {
      try {
        const result = award({
          id: score.id,
          name: score.name,
          avatar: score.avatar,
          platform: score.platform,
          points: amount,
          reason,
        });
        if (result === false) granted = 0;
        else if (result && Number.isFinite(result.points)) granted = Math.max(0, Math.floor(result.points));
      } catch (e) {
        log?.('No se pudieron sumar los puntos del quiz: ' + e.message);
        granted = 0;
      }
    }
    return granted;
  }

  function markCorrect(event, now, label) {
    const score = scoreFor(event, now);
    if (!score) return;
    score.correct += 1;
    score.lastCorrectAt = now;
    score.points += grant(score, label);
    solvedBy = [{
      id: score.id,
      platform: score.platform,
      name: score.name,
      avatar: score.avatar,
      at: now,
    }];
  }

  function finishQuestion(result, now = Date.now()) {
    if (phase !== 'question') return;
    const question = currentQuestion();
    questionResult = result;
    if (result === 'correct') {
      lastAnswer = answerText(question);
    } else {
      lastAnswer = answerText(question);
      if (question?.mode === 'hangman') revealAllLetters(question);
    }
    phase = 'reveal';
    revealEndsAt = now + Math.max(0, config.revealSeconds) * 1000;
    updatedAt = now;
    schedulePhase();
    schedule();
  }

  function handleTrivia(question, event, now) {
    if (!triviaCorrect(question, event.text)) return;
    markCorrect(event, now, 'Quiz · pregunta ' + (questionIndex + 1) + ' · trivia');
    finishQuestion('correct', now);
  }

  function handleHangman(question, event, now) {
    const raw = String(event.text ?? '').trim();
    if (!raw) return;
    const normalized = normalizeQuizText(raw);
    if (normalized && normalized === normalizeQuizText(question.word)) {
      revealAllLetters(question);
      markCorrect(event, now, 'Quiz · pregunta ' + (questionIndex + 1) + ' · ahorcado');
      finishQuestion('correct', now);
      return;
    }
    const letter = normalizeQuizLetter(raw);
    if (!letter) return;
    const letters = new Set(Array.from(question.word).map(normalizeQuizLetter).filter(Boolean));
    if (!letters.has(letter)) {
      if (wrongLetters.has(letter)) return;
      wrongLetters.add(letter);
      wrong += 1;
      if (config.maxErrors > 0 && wrong >= config.maxErrors) {
        finishQuestion('failed', now);
        return;
      }
      updatedAt = now;
      schedulePhase();
      schedule();
      return;
    }
    if (revealedLetters.has(letter)) return;
    revealedLetters.add(letter);
    if (allLettersRevealed(question)) {
      markCorrect(event, now, 'Quiz · pregunta ' + (questionIndex + 1) + ' · ahorcado');
      finishQuestion('correct', now);
    } else {
      updatedAt = now;
      schedulePhase();
      schedule();
    }
  }

  function viewState() {
    return {
      question: questionView(currentQuestion(), {
        revealedLetters,
        wrong,
        maxErrors: config.maxErrors,
        wrongLetters,
        revealAll: phase === 'reveal',
      }),
      previewQuestion: questionView(config.questions[0] ?? null, {}),
      solvedBy: solvedBy.map(person => ({ ...person })),
      revealedLetters: [...revealedLetters].sort(),
      wrongLetters: [...wrongLetters].sort(),
      wrong,
      questionResult,
      lastAnswer,
    };
  }

  advance();
  schedulePhase();

  return {
    assets,
    state() {
      advance();
      return {
        available: true,
        running: true,
        config,
        revision,
        channel,
        phase,
        roundId,
        questionIndex,
        totalQuestions: activeQuestions.length,
        ...viewState(),
        startedAt,
        endsAt,
        revealEndsAt,
        summaryEndsAt,
        ranking: sortedScores(),
        lastSummary,
        summary: phase === 'summary' ? lastSummary : null,
        updatedAt,
        savedAt,
        error,
        url: quizOutputPath,
      };
    },
    output() {
      advance();
      const { questions, ...overlay } = config;
      return {
        available: true,
        revision,
        config: overlay,
        phase,
        roundId,
        questionIndex,
        totalQuestions: activeQuestions.length,
        ...viewState(),
        startedAt,
        endsAt,
        revealEndsAt,
        summaryEndsAt,
        lastSummary,
        summary: phase === 'summary' ? lastSummary : null,
        updatedAt,
        error,
        url: quizOutputPath,
      };
    },
    health: async () => { if (advance()) schedule(); },
    start: async () => changed?.(),
    receive(event, owner) {
      if (!event || event.kind !== 'comment' || typeof event.text !== 'string') return false;
      if (!config.enabled || phase !== 'question') return false;
      const text = event.text.trim();
      if (!text || text.startsWith('!')) return false;
      const messageId = String(event.messageId || '');
      if (messageId && seen.has(messageId)) return true;
      if (messageId) {
        seen.add(messageId);
        if (seen.size > 2000) seen.delete(seen.values().next().value);
      }
      const nextChannel = String(owner || '').replace(/^@/, '').toLowerCase().slice(0, 80);
      if (channel !== nextChannel) {
        channel = nextChannel;
        schedule();
      }
      const now = Date.now();
      const question = currentQuestion();
      if (!question) {
        finishRound('complete', now);
        return true;
      }
      if (question.mode === 'hangman') handleHangman(question, event, now);
      else handleTrivia(question, event, now);
      return true;
    },
    startRound() {
      if (!config.enabled) throw new Error('Activa el quiz antes de iniciar una ronda');
      if (!config.questions.length) throw new Error('Añade al menos una pregunta antes de iniciar la ronda');
      const now = Date.now();
      const pool = config.questions.map(question => structuredClone(question));
      const ordered = config.randomOrder ? shuffle(pool) : pool;
      const count = config.questionsPerRound > 0
        ? Math.min(config.questionsPerRound, ordered.length)
        : ordered.length;
      activeQuestions = ordered.slice(0, count);
      roundId = randomUUID();
      scores = new Map();
      questionIndex = 0;
      solvedBy = [];
      revealedLetters = new Set();
      wrongLetters = new Set();
      wrong = 0;
      questionResult = '';
      lastAnswer = '';
      seen.clear();
      startQuestion(0, now);
      return true;
    },
    nextQuestion() {
      if (phase === 'question') {
        finishQuestion('skipped');
        return true;
      }
      if (phase === 'reveal') {
        if (questionIndex + 1 >= activeQuestions.length) finishRound('complete');
        else startQuestion(questionIndex + 1);
        return true;
      }
      if (phase === 'summary') {
        phase = 'idle';
        summaryEndsAt = 0;
        updatedAt = Date.now();
        schedulePhase();
        schedule();
        return true;
      }
      return false;
    },
    skipQuestion() {
      if (phase !== 'question') return false;
      finishQuestion('skipped');
      return true;
    },
    endRound() {
      if (phase === 'idle' || phase === 'summary') return false;
      finishRound('stopped');
      return true;
    },
    clear() {
      phase = 'idle';
      activeQuestions = [];
      questionIndex = 0;
      solvedBy = [];
      revealedLetters = new Set();
      wrongLetters = new Set();
      wrong = 0;
      questionResult = '';
      lastAnswer = '';
      endsAt = 0;
      revealEndsAt = 0;
      summaryEndsAt = 0;
      updatedAt = Date.now();
      schedulePhase();
      schedule();
    },
    reset() {
      phase = 'idle';
      roundId = '';
      activeQuestions = [];
      questionIndex = 0;
      scores = new Map();
      solvedBy = [];
      revealedLetters = new Set();
      wrongLetters = new Set();
      wrong = 0;
      questionResult = '';
      lastAnswer = '';
      lastSummary = null;
      startedAt = 0;
      endsAt = 0;
      revealEndsAt = 0;
      summaryEndsAt = 0;
      seen.clear();
      updatedAt = Date.now();
      schedulePhase();
      schedule();
    },
    save(value) {
      config = validateQuiz(value);
      revision = Math.max(Date.now(), revision + 1);
      if (!config.enabled) {
        phase = 'idle';
        endsAt = 0;
        revealEndsAt = 0;
        summaryEndsAt = 0;
        schedulePhase();
      }
      persist();
      if (error) throw new Error(error);
      changed?.();
    },
    close() {
      clearTimeout(phaseTimer);
      phaseTimer = null;
      if (saveTimer) persist();
    },
  };
}

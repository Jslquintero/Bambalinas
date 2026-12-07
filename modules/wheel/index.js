import fs from 'node:fs';
import path from 'node:path';
import { randomInt, randomUUID } from 'node:crypto';
import { defaultWheel, validateWheel, wheelOutputPath, safeAvatar } from './config.js';

const phases = ['idle', 'spinning', 'result'];

function storedNumber(value, max = Number.MAX_SAFE_INTEGER) {
  return Number.isFinite(value) && value >= 0 && value <= max ? Math.floor(value) : 0;
}

export function createWheelModule({ dataDir, changed, log, charge = null, deny = null, random = null }) {
  const file = path.join(dataDir, 'wheel.json');
  let config = structuredClone(defaultWheel);
  let revision = Date.now();
  let channel = '';
  let phase = 'idle';
  let spinId = '';
  let chosenIndex = -1;
  let chosenText = '';
  let user = '';
  let avatar = '';
  let startedAt = 0;
  let endsAt = 0;
  let resultEndsAt = 0;
  let seen = new Set();
  let error = '';
  let phaseTimer = null;
  let saveTimer = null;
  let updatedAt = 0;
  let savedAt = 0;

  function read(target) {
    const data = JSON.parse(fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    config = validateWheel(data.config);
    if (!phases.includes(data.phase)) throw new Error('Estado de la rueda inválido');
    if (!Array.isArray(data.seen) || data.seen.some(id => typeof id !== 'string')) throw new Error('Mensajes vistos inválidos');
    phase = data.phase;
    spinId = typeof data.spinId === 'string' ? data.spinId.slice(0, 64) : '';
    chosenIndex = Number.isSafeInteger(data.chosenIndex) && data.chosenIndex >= 0 && data.chosenIndex < config.items.length ? data.chosenIndex : -1;
    chosenText = typeof data.chosenText === 'string' ? data.chosenText.slice(0, 80) : '';
    user = typeof data.user === 'string' ? data.user.slice(0, 80) : '';
    avatar = safeAvatar(data.avatar);
    startedAt = storedNumber(data.startedAt);
    endsAt = storedNumber(data.endsAt);
    resultEndsAt = storedNumber(data.resultEndsAt);
    channel = String(data.channel || '').slice(0, 80);
    seen = new Set(data.seen.slice(-2000));
    revision = Number.isFinite(data.revision) ? data.revision : Date.now();
    updatedAt = storedNumber(data.updatedAt);
    savedAt = storedNumber(data.savedAt);
    if (phase === 'spinning' && (!endsAt || !chosenText)) phase = 'idle';
    if (phase === 'result' && !chosenText) phase = 'idle';
  }
  try {
    read(file);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      try {
        read(file + '.bak');
        error = 'Rueda recuperada de la copia local.';
      } catch {
        error = 'No se pudo cargar la rueda: ' + e.message;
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
        schemaVersion: 1, config, revision, channel, phase, spinId, chosenIndex, chosenText, user, avatar,
        startedAt, endsAt, resultEndsAt, updatedAt, savedAt: writtenAt, seen: [...seen].slice(-2000),
      }));
      if (fs.existsSync(file) && !error) fs.copyFileSync(file, file + '.bak');
      fs.renameSync(file + '.tmp', file);
      savedAt = writtenAt;
      error = '';
    } catch (e) {
      error = 'No se pudo guardar la rueda: ' + e.message;
      log(error);
    }
  }
  function schedule() {
    if (!saveTimer) {
      saveTimer = setTimeout(() => { persist(); changed(); }, 1000);
      saveTimer.unref?.();
    }
    changed();
  }
  function remember(messageId) {
    if (!messageId) return;
    seen.add(messageId);
    if (seen.size > 2000) seen.delete(seen.values().next().value);
  }
  function advance(now = Date.now()) {
    let didChange = false;
    if (phase === 'spinning' && endsAt && now >= endsAt) {
      phase = 'result';
      resultEndsAt = config.resultDuration > 0 ? endsAt + config.resultDuration * 1000 : 0;
      if (resultEndsAt && now >= resultEndsAt) {
        phase = 'idle';
        resultEndsAt = 0;
      }
      updatedAt = now;
      didChange = true;
    } else if (phase === 'result' && resultEndsAt && now >= resultEndsAt) {
      phase = 'idle';
      resultEndsAt = 0;
      updatedAt = now;
      didChange = true;
    }
    return didChange;
  }
  function nextDeadline() {
    if (phase === 'spinning') return endsAt;
    if (phase === 'result') return resultEndsAt;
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
  function pickIndex() {
    const size = config.items.length;
    if (size < 1) return -1;
    const value = typeof random === 'function' ? random(size) : randomInt(size);
    return Math.min(size - 1, Math.max(0, Number.isInteger(value) ? value : 0));
  }
  function startSpin({ user: viewer = '', avatar: picture = '' } = {}) {
    if (config.items.length < 1) throw new Error('Añade al menos un desafío antes de girar la rueda');
    const index = pickIndex();
    const now = Date.now();
    phase = 'spinning';
    spinId = randomUUID();
    chosenIndex = index;
    chosenText = config.items[index].text;
    user = String(viewer || 'Espectador').replace(/^@/, '').slice(0, 80);
    avatar = safeAvatar(picture);
    startedAt = now;
    endsAt = now + config.duration * 1000;
    resultEndsAt = 0;
    updatedAt = now;
    schedulePhase();
    schedule();
    return true;
  }
  function matchesCommand(event) {
    if (!config.enabled || !event || event.kind !== 'comment' || typeof event.text !== 'string') return false;
    const keyword = (event.text.trim().split(/\s+/)[0] || '').toLowerCase();
    return Boolean(keyword) && keyword === config.command.toLowerCase();
  }
  function matchesRedemption(event) {
    if (!config.twitch.enabled || !event || event.kind !== 'redeem') return false;
    const wanted = config.twitch.reward.trim().toLowerCase();
    if (!wanted) return false;
    const id = typeof event.rewardId === 'string' ? event.rewardId.trim().toLowerCase() : '';
    const title = typeof event.rewardTitle === 'string' ? event.rewardTitle.trim().toLowerCase() : '';
    return wanted === id || wanted === title;
  }
  function reject(event, message) {
    try { deny?.(event, message); } catch (e) { log('No se pudo avisar del rechazo de la rueda: ' + e.message); }
  }
  function resultData() {
    if (!chosenText) return null;
    return { spinId, index: chosenIndex, text: chosenText, user, avatar, startedAt };
  }

  advance();
  schedulePhase();

  return {
    state() {
      advance();
      return {
        available: true, running: true, config, revision, channel, phase, spinId, chosenIndex, chosenText, user, avatar,
        startedAt, endsAt, resultEndsAt, lastResult: resultData(), result: phase === 'result' ? resultData() : null,
        updatedAt, savedAt, error, url: wheelOutputPath,
      };
    },
    output() {
      advance();
      return {
        available: true, revision, config, phase, spinId, chosenIndex, chosenText, user, avatar,
        startedAt, endsAt, resultEndsAt, updatedAt, error, url: wheelOutputPath,
      };
    },
    health: async () => { if (advance()) schedule(); },
    start: async () => changed(),
    matchesCommand,
    matchesRedemption,
    receive(event, owner) {
      if (!matchesCommand(event)) return false;
      const messageId = String(event.messageId || '');
      if (messageId && seen.has(messageId)) return true;
      const nextChannel = String(owner || '').replace(/^@/, '').toLowerCase().slice(0, 80);
      if (channel !== nextChannel) channel = nextChannel;
      if (phase === 'spinning') {
        reject(event, 'La rueda ya está girando. Espera un momento.');
        schedule();
        return true;
      }
      if (config.items.length < 2) {
        reject(event, 'La rueda no tiene desafíos configurados.');
        schedule();
        return true;
      }
      remember(messageId);
      if (config.cost > 0 && typeof charge === 'function') {
        const result = charge(event, config.cost, 'La rueda');
        if (!result?.ok) {
          schedule();
          return true;
        }
      }
      startSpin({ user: event.user, avatar: event.avatar });
      return true;
    },
    receiveTwitch(event, owner) {
      if (!matchesRedemption(event)) return false;
      const redemptionId = String(event.redemptionId || '').slice(0, 128);
      const key = redemptionId ? 'redeem:' + redemptionId : '';
      if (key && seen.has(key)) return 'duplicate';
      const nextChannel = String(owner || '').replace(/^@/, '').toLowerCase().slice(0, 80);
      if (nextChannel && channel !== nextChannel) channel = nextChannel;
      if (!config.enabled) {
        remember(key);
        reject(event, 'La rueda está oculta. Tu canje se ha reembolsado.');
        schedule();
        return 'canceled';
      }
      if (phase === 'spinning') {
        remember(key);
        reject(event, 'La rueda ya está girando. Tu canje se ha reembolsado.');
        schedule();
        return 'canceled';
      }
      if (config.items.length < 2) {
        remember(key);
        reject(event, 'La rueda no tiene desafíos configurados. Tu canje se ha reembolsado.');
        schedule();
        return 'canceled';
      }
      remember(key);
      startSpin({ user: event.user, avatar: event.avatar });
      return 'fulfilled';
    },
    spinManual(body = {}) {
      const viewer = typeof body.user === 'string' && body.user.trim() ? body.user.trim() : 'Streamer';
      return startSpin({ user: viewer });
    },
    clearResult() {
      phase = 'idle';
      resultEndsAt = 0;
      updatedAt = Date.now();
      schedulePhase();
      schedule();
    },
    save(value) {
      config = validateWheel(value);
      revision = Math.max(Date.now(), revision + 1);
      if (!config.enabled) {
        phase = 'idle';
        resultEndsAt = 0;
        schedulePhase();
      }
      persist();
      if (error) throw new Error(error);
      changed();
    },
    close() {
      clearTimeout(phaseTimer);
      phaseTimer = null;
      if (saveTimer) persist();
    },
  };
}

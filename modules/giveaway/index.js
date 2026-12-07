import fs from 'node:fs';
import path from 'node:path';
import { randomInt, randomUUID } from 'node:crypto';
import { defaultGiveaway, giveawayOutputPath, manualParticipantId, safeAvatar, validateGiveaway, validateParticipants } from './config.js';

const phases = ['idle', 'spinning', 'result'];

function storedNumber(value, max = Number.MAX_SAFE_INTEGER) {
  return Number.isFinite(value) && value >= 0 && value <= max ? Math.floor(value) : 0;
}

function storedId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 160 ? value : randomUUID();
}

function storedPeople(value, withPrize = false) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 40).flatMap(item => {
    if (!item || typeof item !== 'object' || typeof item.name !== 'string') return [];
    const name = item.name.trim().slice(0, 60);
    if (!name) return [];
    const id = storedId(item.id);
    const platform = item.platform === 'twitch' ? 'twitch' : item.platform === 'tiktok' ? 'tiktok' : id.startsWith('twitch:') ? 'twitch' : id.startsWith('tiktok:') ? 'tiktok' : 'manual';
    const person = { id, name, avatar: safeAvatar(item.avatar), platform };
    if (withPrize) person.prize = typeof item.prize === 'string' ? item.prize.trim().slice(0, 80) : '';
    return [person];
  });
}

function nameKey(name) {
  return 'name:' + String(name ?? '').trim().toLocaleLowerCase('es').slice(0, 120);
}

function storedDrawn(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (typeof item !== 'string') return [];
    if (/^(tiktok|twitch|manual|name):/.test(item)) return [item];
    return [manualParticipantId(item), nameKey(item)];
  }).slice(-2000);
}

export function createGiveawayModule({ dataDir, changed, log, random = null, activeViewers = null }) {
  const file = path.join(dataDir, 'giveaway.json');
  let config = structuredClone(defaultGiveaway);
  let revision = Date.now();
  let phase = 'idle';
  let spinId = '';
  let winners = [];
  let substitutes = [];
  let drawn = new Set();
  let startedAt = 0;
  let endsAt = 0;
  let resultEndsAt = 0;
  let error = '';
  let phaseTimer = null;
  let saveTimer = null;
  let updatedAt = 0;
  let savedAt = 0;

  function read(target) {
    const data = JSON.parse(fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    config = validateGiveaway(data.config);
    if (!phases.includes(data.phase)) throw new Error('Estado del sorteo inválido');
    phase = data.phase;
    spinId = typeof data.spinId === 'string' ? data.spinId.slice(0, 64) : '';
    winners = storedPeople(data.winners, true);
    substitutes = storedPeople(data.substitutes);
    drawn = new Set(storedDrawn(data.drawn));
    for (const person of [...winners, ...substitutes]) {
      drawn.add(person.id);
      drawn.add(nameKey(person.name));
    }
    startedAt = storedNumber(data.startedAt);
    endsAt = storedNumber(data.endsAt);
    resultEndsAt = storedNumber(data.resultEndsAt);
    revision = Number.isFinite(data.revision) ? data.revision : Date.now();
    updatedAt = storedNumber(data.updatedAt);
    savedAt = storedNumber(data.savedAt);
    if (phase === 'spinning' && (!endsAt || !winners.length)) phase = 'idle';
    if (phase === 'result' && !winners.length) phase = 'idle';
  }
  try {
    read(file);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      try {
        read(file + '.bak');
        error = 'Sorteo recuperado de la copia local.';
      } catch {
        error = 'No se pudo cargar el sorteo: ' + e.message;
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
        schemaVersion: 1, config, revision, phase, spinId, winners, substitutes, drawn: [...drawn].slice(-2000),
        startedAt, endsAt, resultEndsAt, updatedAt, savedAt: writtenAt,
      }));
      if (fs.existsSync(file) && !error) fs.copyFileSync(file, file + '.bak');
      fs.renameSync(file + '.tmp', file);
      savedAt = writtenAt;
      error = '';
    } catch (e) {
      error = 'No se pudo guardar el sorteo: ' + e.message;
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
  function eligibleParticipants() {
    return config.participants.filter(person => !drawn.has(person.id) && !drawn.has(nameKey(person.name)));
  }
  function remember(person) {
    drawn.add(person.id);
    drawn.add(nameKey(person.name));
    if (drawn.size > 2000) drawn.delete(drawn.values().next().value);
  }
  function prizeFor(index) {
    return config.prizes[index] ?? config.prizes[0] ?? '';
  }
  function resultData() {
    if (!winners.length) return null;
    return {
      winners: winners.map(person => ({ ...person })),
      substitutes: substitutes.map(person => ({ ...person })),
      startedAt,
    };
  }
  function draw() {
    if (!config.enabled) throw new Error('Activa el sorteo antes de sortear');
    if (phase === 'spinning') throw new Error('El sorteo ya está en marcha');
    const available = shuffle(eligibleParticipants());
    if (available.length < config.winnerCount) {
      throw new Error('No hay suficientes participantes nuevos. Añade más o reinicia el historial.');
    }
    const picked = available.slice(0, Math.min(available.length, config.winnerCount + config.substituteCount));
    const now = Date.now();
    phase = 'spinning';
    spinId = randomUUID();
    winners = picked.slice(0, config.winnerCount).map((person, index) => ({ ...person, prize: prizeFor(index) }));
    substitutes = picked.slice(config.winnerCount).map(person => ({ ...person }));
    for (const person of picked) remember(person);
    startedAt = now;
    endsAt = now + config.duration * 1000;
    resultEndsAt = 0;
    updatedAt = now;
    schedulePhase();
    schedule();
    return true;
  }

  advance();
  schedulePhase();

  return {
    state() {
      advance();
      return {
        available: true, running: true, config, revision, phase, spinId, winners: winners.map(person => ({ ...person })),
        substitutes: substitutes.map(person => ({ ...person })), drawn: [...drawn], eligible: eligibleParticipants().length,
        startedAt, endsAt, resultEndsAt, lastResult: resultData(), result: phase === 'result' ? resultData() : null,
        updatedAt, savedAt, error, url: giveawayOutputPath,
      };
    },
    output() {
      advance();
      return {
        available: true, revision, config, phase, spinId, winners: winners.map(person => ({ ...person })),
        substitutes: substitutes.map(person => ({ ...person })), eligible: eligibleParticipants().length,
        startedAt, endsAt, resultEndsAt, updatedAt, error, url: giveawayOutputPath,
      };
    },
    health: async () => { if (advance()) schedule(); },
    start: async () => changed(),
    draw: () => draw(),
    promote(index) {
      const target = Number.isInteger(index) ? index : -1;
      if (phase === 'spinning') throw new Error('Espera a que termine el sorteo antes de sustituir');
      if (!winners[target]) throw new Error('Elige un ganador válido');
      if (!substitutes.length) throw new Error('No quedan suplentes para reemplazar al ganador');
      const next = substitutes.shift();
      const previous = winners[target];
      const now = Date.now();
      winners[target] = { ...next, prize: previous.prize };
      remember(previous);
      remember(next);
      phase = 'result';
      resultEndsAt = config.resultDuration > 0 ? now + config.resultDuration * 1000 : 0;
      updatedAt = now;
      schedulePhase();
      schedule();
      return true;
    },
    async autoParticipants() {
      let viewers = [];
      try {
        viewers = typeof activeViewers === 'function' ? await activeViewers() : [];
      } catch (e) {
        log('No se pudieron leer los viewers activos del sorteo: ' + e.message);
      }
      const participants = validateParticipants(Array.isArray(viewers) ? viewers : []);
      if (!participants.length) throw new Error('No hay viewers activos de TikTok o Twitch. Espera actividad en el chat o añade participantes a mano.');
      config = { ...config, participants };
      revision = Math.max(Date.now(), revision + 1);
      persist();
      if (error) throw new Error(error);
      changed();
      return { count: participants.length, participants: config.participants };
    },
    clearResult() {
      phase = 'idle';
      resultEndsAt = 0;
      updatedAt = Date.now();
      schedulePhase();
      schedule();
    },
    reset() {
      phase = 'idle';
      spinId = '';
      winners = [];
      substitutes = [];
      drawn = new Set();
      startedAt = 0;
      endsAt = 0;
      resultEndsAt = 0;
      updatedAt = Date.now();
      schedulePhase();
      schedule();
    },
    save(value) {
      config = validateGiveaway(value);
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

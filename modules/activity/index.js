import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  activitySamples,
  activityTypeIds,
  activityOutputPath,
  activitySourcePath,
  cleanActivityEvent,
  defaultActivity,
  migrateActivity,
  validateActivity,
} from './config.js';

const maxStoredEvents = 200;

function emptyCounters() {
  return Object.fromEntries(activityTypeIds.map(id => [id, 0]));
}

export function createActivityModule({ dataDir, changed, log, isLive = () => false, platforms } = {}) {
  const file = path.join(dataDir, 'activity.json');
  let config = structuredClone(defaultActivity);
  let revision = Date.now();
  let error = '';
  let events = [];
  let counters = emptyCounters();
  const sessionCounters = { tiktok: emptyCounters(), twitch: emptyCounters() };
  const lastStreams = { tiktok: '', twitch: '' };
  let updatedAt = 0;
  // Cada plataforma informa de sus propios espectadores; el total es la suma y
  // el editor puede mostrar el desglose cuando ambas están activas.
  const viewersByPlatform = { tiktok: 0, twitch: 0 };
  const peakViewersByPlatform = { tiktok: 0, twitch: 0 };
  const viewersAt = { tiktok: 0, twitch: 0 };
  let closed = false;
  const seen = new Set();
  const joins = new Map();
  const subs = new Map();

  function totalCounters() {
    const result = emptyCounters();
    for (const platformCounters of Object.values(sessionCounters)) {
      for (const id of activityTypeIds) result[id] += platformCounters[id] || 0;
    }
    return result;
  }

  function totalViewers() {
    return viewersByPlatform.tiktok + viewersByPlatform.twitch;
  }

  function totalPeakViewers() {
    return peakViewersByPlatform.tiktok + peakViewersByPlatform.twitch;
  }

  // Plataformas activas en el selector superior. Sin datos se asume TikTok,
  // que es la única que informaba de espectadores antes de Twitch.
  function activePlatforms() {
    try {
      const list = typeof platforms === 'function' ? platforms() : platforms;
      const result = Array.isArray(list) ? list.filter(id => id === 'tiktok' || id === 'twitch') : [];
      return result.length ? result : ['tiktok'];
    } catch {
      return ['tiktok'];
    }
  }

  function read(target) {
    const data = JSON.parse(fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    config = migrateActivity(data.config ?? data);
  }

  try {
    read(file);
    revision = Math.max(revision, fs.statSync(file).mtimeMs);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      error = 'No se pudo cargar la actividad del directo: ' + e.message;
      try {
        read(file + '.bak');
        error = 'Configuración de actividad recuperada de la copia local.';
      } catch {}
    }
  }

  function touch() {
    revision = Math.max(Date.now(), revision + 1);
    changed?.();
  }

  // Dato de espectadores por plataforma: acepta bajadas, ignora ceros y
  // valores inválidos. El total se recalcula al consultar el estado.
  function setViewers(value, platform = 'tiktok') {
    const key = platform === 'twitch' ? 'twitch' : 'tiktok';
    const count = Math.floor(Number(value));
    if (!Number.isFinite(count) || count <= 0) return false;
    const next = Math.min(count, 100000000);
    viewersAt[key] = Date.now();
    if (next === viewersByPlatform[key]) return false;
    viewersByPlatform[key] = next;
    if (next > peakViewersByPlatform[key]) peakViewersByPlatform[key] = next;
    return true;
  }

  function push(event, force = false) {
    if (closed || (!force && !config.enabled)) return false;
    const clean = cleanActivityEvent(event);
    if (!clean) return false;
    if (clean.messageId) {
      if (seen.has(clean.messageId)) return false;
      seen.add(clean.messageId);
      if (seen.size > 2000) seen.delete(seen.values().next().value);
    }
    if (clean.type === 'join' && clean.userId) {
      const now = Date.now();
      const previous = joins.get(clean.userId) || 0;
      if (now - previous < 30000) return false;
      joins.set(clean.userId, now);
      if (joins.size > 2000) {
        for (const [id, time] of joins) if (now - time > 120000) joins.delete(id);
      }
      // TikTok incluye el total de la sala en cada entrada; úsalo solo si hace
      // mucho que no llega una actualización de RoomUserSeq.
      if (now - viewersAt.tiktok > 60000) setViewers(event.memberCount, 'tiktok');
    }
    if (clean.type === 'sub' && clean.userId) {
      const now = Date.now();
      const previous = subs.get(clean.userId) || 0;
      if (now - previous < 10000) return false;
      subs.set(clean.userId, now);
      if (subs.size > 2000) {
        for (const [id, time] of subs) if (now - time > 120000) subs.delete(id);
      }
    }
    sessionCounters[clean.platform][clean.type] = (sessionCounters[clean.platform][clean.type] || 0) + 1;
    counters = totalCounters();
    events.push({ id: randomUUID(), ...clean });
    if (events.length > maxStoredEvents) events.splice(0, events.length - maxStoredEvents);
    updatedAt = Date.now();
    touch();
    return true;
  }

  function resetState(message) {
    events = [];
    sessionCounters.tiktok = emptyCounters();
    sessionCounters.twitch = emptyCounters();
    counters = emptyCounters();
    updatedAt = 0;
    viewersByPlatform.tiktok = 0;
    viewersByPlatform.twitch = 0;
    peakViewersByPlatform.tiktok = 0;
    peakViewersByPlatform.twitch = 0;
    viewersAt.tiktok = 0;
    viewersAt.twitch = 0;
    seen.clear();
    joins.clear();
    subs.clear();
    if (message) log?.(message);
  }

  function visibleEvents() {
    return events
      .filter(event => config.platformTypes?.[event.platform === 'twitch' ? 'twitch' : 'tiktok']?.[event.type])
      .filter(event => !(config.hideCommands && event.type === 'comment' && event.text.startsWith('!')))
      .slice(-config.maxEvents);
  }

  return {
    state() {
      return {
        available: true,
        running: true,
        config,
        revision,
        events: events.slice(-60),
        counters: { ...counters },
        viewers: totalViewers(),
        peakViewers: totalPeakViewers(),
        viewersByPlatform: { ...viewersByPlatform },
        peakViewersByPlatform: { ...peakViewersByPlatform },
        platforms: activePlatforms(),
        total: Object.values(counters).reduce((sum, value) => sum + value, 0),
        updatedAt,
        live: Boolean(isLive()),
        error,
        url: activityOutputPath,
        sourceUrl: activitySourcePath,
      };
    },
    output() {
      return {
        available: true,
        running: true,
        config,
        revision,
        events: visibleEvents(),
        counters: { ...counters },
        viewers: totalViewers(),
        peakViewers: totalPeakViewers(),
        viewersByPlatform: { ...viewersByPlatform },
        peakViewersByPlatform: { ...peakViewersByPlatform },
        platforms: activePlatforms(),
        updatedAt,
        live: Boolean(isLive()),
        error,
        url: activityOutputPath,
        sourceUrl: activitySourcePath,
      };
    },
    health: async () => {},
    start: async () => changed?.(),
    save(value) {
      const next = validateActivity(value);
      try {
        persistConfig(next);
      } catch (e) {
        error = 'No se pudo guardar la actividad del directo: ' + e.message;
        log?.(error);
        throw new Error(error);
      }
      config = next;
      error = '';
      touch();
    },
    receive(event) {
      return push(event);
    },
    viewers(event) {
      const isObject = Boolean(event) && typeof event === 'object';
      const count = isObject ? event.viewers : event;
      const platform = isObject && event.platform === 'twitch' ? 'twitch' : 'tiktok';
      if (!setViewers(count, platform)) return false;
      touch();
      return true;
    },
    test(type = 'comment') {
      const kind = activityTypeIds.includes(type) ? type : 'comment';
      const sample = activitySamples[kind];
      const event = {
        kind,
        ...sample,
        userId: 'activity-test-' + randomUUID(),
        avatar: '',
        messageId: 'test-' + randomUUID(),
        createdAt: Date.now(),
      };
      const added = push(event, true);
      if (added) updatedAt = Date.now();
      return added;
    },
    beginStream(room, platform = 'tiktok') {
      const key = platform === 'twitch' ? 'twitch' : 'tiktok';
      const raw = typeof room === 'string' ? room : '';
      const next = key === 'twitch'
        ? (/^[a-z0-9_-]{1,64}$/i.test(raw) ? raw : '')
        : (/^\d{1,32}$/.test(raw) ? raw : '');
      if (!next || next === lastStreams[key]) return false;
      lastStreams[key] = next;
      events = events.filter(event => event.platform !== key);
      sessionCounters[key] = emptyCounters();
      counters = totalCounters();
      updatedAt = events.length ? Date.now() : 0;
      // TikTok reinicia la sala completa; Twitch solo retira su propia actividad
      // para no borrar la lista si ambas plataformas emiten a la vez.
      viewersByPlatform[key] = 0;
      peakViewersByPlatform[key] = 0;
      viewersAt[key] = 0;
      if (key === 'tiktok') {
        seen.clear();
        joins.clear();
        subs.clear();
      }
      log?.(key === 'twitch'
        ? 'Actividad del directo reiniciada: nuevo directo de Twitch detectado.'
        : 'Actividad del directo reiniciada: nuevo directo detectado.');
      touch();
      return true;
    },
    clear() {
      events = [];
      seen.clear();
      joins.clear();
      subs.clear();
      touch();
    },
    reset() {
      resetState();
      touch();
    },
    close() {
      closed = true;
    },
  };

  function persistConfig(next) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2));
    if (fs.existsSync(file)) {
      try {
        const previous = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        validateActivity(previous.config ?? previous);
        fs.copyFileSync(file, file + '.bak');
      } catch {}
    }
    fs.renameSync(file + '.tmp', file);
    if (!fs.existsSync(file + '.bak')) fs.copyFileSync(file, file + '.bak');
  }
}

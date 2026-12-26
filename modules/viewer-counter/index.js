import fs from 'node:fs';
import path from 'node:path';
import { defaultViewerCounter, viewerCounterOutputPath, validateViewerCounter, viewerCounterPlatforms } from './config.js';

function cleanPlatformList(value) {
  const list = Array.isArray(value) ? value.filter(id => viewerCounterPlatforms.includes(id)) : [];
  const unique = viewerCounterPlatforms.filter(id => list.includes(id));
  return unique.length ? unique : ['tiktok'];
}

function cleanCount(value) {
  const count = Math.floor(Number(value));
  return Number.isFinite(count) && count > 0 ? Math.min(count, 1000000000) : 0;
}

function snapshotSignature(snapshot) {
  return JSON.stringify([snapshot.platforms, snapshot.viewersByPlatform, snapshot.live]);
}

// Contador de espectadores por plataforma. No recibe eventos propios: lee los
// espectadores que ya mantiene Chat y eventos (RoomUserSeq de TikTok y Helix de
// Twitch) a través de `source`. La actividad emite su `state` con cada cambio;
// `state()`/`output()` solo leen y llevan la revisión al día, de modo que la
// salida obtiene siempre la instantánea más reciente. Fuera del centro,
// `refresh()` avisa con `changed` cuando la fuente cambia.
export function createViewerCounterModule({ dataDir, changed, log, source = null, platforms = null, isLive = null } = {}) {
  const file = path.join(dataDir, 'viewer-counter.json');
  let config = { ...defaultViewerCounter };
  let revision = Date.now();
  let error = '';
  let savedAt = 0;
  let lastSignature = '';
  let seenOnce = false;
  let updatedAt = 0;

  function read(target) {
    const data = JSON.parse(fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    config = validateViewerCounter(data.config ?? data);
    revision = data.revision || Date.now();
    savedAt = data.savedAt || 0;
  }

  try {
    read(file);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      error = 'No se pudo cargar el Contador de espectadores: ' + e.message;
      try {
        read(file + '.bak');
        error = 'Configuración del Contador de espectadores recuperada de la copia local.';
      } catch {}
    }
  }

  function persist() {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const writtenAt = Date.now();
      fs.writeFileSync(file + '.tmp', JSON.stringify({ config, revision, savedAt: writtenAt }));
      if (fs.existsSync(file) && !error) fs.copyFileSync(file, file + '.bak');
      fs.renameSync(file + '.tmp', file);
      savedAt = writtenAt;
      error = '';
    } catch (e) {
      error = 'No se pudo guardar el Contador de espectadores: ' + e.message;
      log?.(error);
    }
  }

  // Las plataformas visibles las elige el usuario en la configuración del
  // contador; el resto de plataformas del estudio no se muestran.
  function selectedPlatforms() {
    return cleanPlatformList(config.platforms);
  }

  function viewerSnapshot() {
    let raw = null;
    try {
      raw = typeof source === 'function' ? source() : source;
    } catch {
      raw = null;
    }
    const byPlatform = raw?.viewersByPlatform || raw || {};
    const active = selectedPlatforms();
    const viewersByPlatform = Object.fromEntries(
      viewerCounterPlatforms.map(id => [id, active.includes(id) ? cleanCount(byPlatform?.[id]) : 0]),
    );
    const total = active.reduce((sum, id) => sum + viewersByPlatform[id], 0);
    let live = false;
    try {
      live = typeof isLive === 'function' ? Boolean(isLive()) : false;
    } catch {
      live = false;
    }
    const snapshot = { platforms: active, viewersByPlatform, total, live };
    return { ...snapshot, signature: snapshotSignature(snapshot) };
  }

  function state() {
    const snapshot = viewerSnapshot();
    if (seenOnce && snapshot.signature !== lastSignature) {
      revision = Math.max(Date.now(), revision + 1);
      updatedAt = Date.now();
    }
    seenOnce = true;
    lastSignature = snapshot.signature;
    return {
      available: true,
      running: true,
      config,
      revision,
      savedAt,
      updatedAt,
      platforms: snapshot.platforms,
      viewersByPlatform: Object.fromEntries(snapshot.platforms.map(id => [id, snapshot.viewersByPlatform[id]])),
      total: snapshot.total,
      live: snapshot.live,
      error,
      url: viewerCounterOutputPath,
    };
  }

  function output() {
    return state();
  }

  // Emite `changed` si la instantánea no coincide con la última vista. Se usa
  // en usos sueltos del módulo y en `start()` dentro del centro.
  function refresh() {
    const signature = viewerSnapshot().signature;
    if (seenOnce && signature === lastSignature) return false;
    seenOnce = true;
    lastSignature = signature;
    revision = Math.max(Date.now(), revision + 1);
    changed?.();
    return true;
  }

  return {
    state,
    output,
    refresh,
    health: async () => {},
    start: async () => refresh(),
    save(value) {
      const next = validateViewerCounter(value);
      config = next;
      revision = Math.max(Date.now(), revision + 1);
      persist();
      if (error) throw new Error(error);
      changed?.();
    },
    close() {},
  };
}

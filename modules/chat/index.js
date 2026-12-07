import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { containsBlockedWords } from '../../shared/blocked-words.js';
import {
  chatOutputPath,
  chatSamples,
  cleanChatEvent,
  defaultChat,
  migrateChat,
  validateChat,
} from './config.js';

const maxBuffer = 120;
const maxSeen = 2000;

function cleanId(value) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 128);
}

export function createChatModule({ dataDir, changed, log, settings } = {}) {
  const file = path.join(dataDir, 'chat.json');
  let config = structuredClone(defaultChat);
  let revision = Date.now();
  let error = '';
  let comments = [];
  let testIndex = 0;
  const seen = new Set();

  function read(target) {
    const data = JSON.parse(fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    config = migrateChat(data.config ?? data);
  }

  try {
    read(file);
    revision = Math.max(revision, fs.statSync(file).mtimeMs);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      error = 'No se pudo cargar el Chat flotante: ' + e.message;
      try {
        read(file + '.bak');
        error = 'Configuración del Chat flotante recuperada de la copia local.';
      } catch {}
    }
  }

  function touch() {
    revision = Math.max(Date.now(), revision + 1);
    changed?.();
  }

  function persist(next) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2));
    if (fs.existsSync(file)) {
      try { fs.copyFileSync(file, file + '.bak'); } catch {}
    }
    fs.renameSync(file + '.tmp', file);
  }

  function reset() {
    comments = [];
    seen.clear();
  }

  function store(clean, messageId) {
    const id = cleanId(messageId) || randomUUID();
    if (seen.has(id)) return false;
    seen.add(id);
    if (seen.size > maxSeen) seen.delete(seen.values().next().value);
    comments.push({ id, ...clean });
    if (comments.length > maxBuffer) comments.splice(0, comments.length - maxBuffer);
    touch();
    return true;
  }

  function push(event) {
    if (!config.enabled) return false;
    const clean = cleanChatEvent(event, config);
    if (!clean) return false;
    if (containsBlockedWords(clean.text, blockedWords())) return false;
    return store(clean, event.messageId);
  }

  function blockedWords() {
    try {
      const list = settings?.read?.().Blocked;
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function snapshot() {
    return {
      available: true,
      running: true,
      config,
      revision,
      comments: comments.slice(-60),
      blocked: blockedWords(),
      error,
      url: chatOutputPath,
    };
  }

  return {
    state: snapshot,
    output: snapshot,
    health: async () => {},
    start: async () => changed?.(),
    save(value) {
      const next = validateChat(value);
      try {
        persist(next);
      } catch (e) {
        error = 'No se pudo guardar el Chat flotante: ' + e.message;
        log?.(error);
        throw new Error(error);
      }
      const platformChanged = next.platform !== config.platform;
      config = next;
      if (platformChanged) reset();
      error = '';
      touch();
    },
    receive(event) {
      return push(event);
    },
    // Manda un comentario de muestra a la salida real para colocar la fuente.
    test() {
      const sample = chatSamples[testIndex++ % chatSamples.length];
      return store({
        user: sample.user,
        text: sample.text,
        platform: config.platform,
        createdAt: Date.now(),
      }, 'test-' + randomUUID());
    },
    clear() {
      reset();
      touch();
    },
    close() {},
  };
}

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { defaultCommands, validateCommands, commandsOutputPath, commandsListOutputPath, screenTextBuiltin } from './config.js';
import { containsBlockedWords } from '../../shared/blocked-words.js';

const MAX_QUEUE = 10;
const textEffectKeys = ['textEffect', 'textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5'];

export function createCommandsModule({ dataDir, changed, charge, deny, reply, settings }) {
  const file = path.join(dataDir, 'commands.json');
  let config = structuredClone(defaultCommands), visual = null, audio = null, list = null, error = '';
  const timers = {};
  const cooldowns = new Map();
  const queue = [];
  let current = null;
  try { config = validateCommands(JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))); }
  catch (e) { if (e.code !== 'ENOENT') error = 'No se pudieron cargar los comandos: ' + e.message; }
  function clear() {
    clearTimeout(timers.list); list = null;
    clearTimeout(timers.job); timers.job = null;
    queue.length = 0; current = null; visual = null; audio = null;
    changed();
  }
  function showHelp(page = null) {
    const help = config.commands.filter(row => row.enabled).map(row => ({ command: row.command, cost: row.cost || 0 }));
    const startedAt = Date.now(), duration = config.listAlwaysVisible ? null : 12000;
    clearTimeout(timers.list);
    list = { id: randomUUID(), help, page, startedAt, expiresAt: duration ? startedAt + duration : null };
    if (duration) {
      timers.list = setTimeout(() => { list = null; changed(); }, duration);
      timers.list.unref();
    }
    changed(); return true;
  }
  function listReplyText(page = null) {
    const rows = config.commands.filter(row => row.enabled);
    if (!rows.length) return 'No hay comandos activos.';
    const pages = Math.max(1, Math.ceil(rows.length / 6));
    const current = page === null ? 0 : Math.max(0, Math.min(pages - 1, Number(page) - 1));
    const items = rows.slice(current * 6, current * 6 + 6).map(row => row.command + (row.cost > 0 ? ` (${row.cost} pts)` : ''));
    const suffix = pages > 1 ? ` · Página ${current + 1}/${pages}` : '';
    return String('Comandos: ' + items.join(' · ') + suffix).slice(0, 450);
  }
  function replyTwitch(event, message) {
    if (event?.platform !== 'twitch' || typeof reply !== 'function') return;
    try { reply(event, message); } catch {}
  }
  function play(job, at) {
    if (job.visual) visual = { id: job.id, ...job.visual.data, startedAt: at, expiresAt: at + job.visual.duration };
    if (job.audio) audio = { id: job.id, ...job.audio.data, expiresAt: at + job.audio.duration };
    current = { id: job.id, endsAt: at + job.duration };
    clearTimeout(timers.job);
    timers.job = setTimeout(() => advance(Date.now()), Math.max(1, job.duration));
    timers.job.unref();
  }
  function advance(now = Date.now(), notify = true) {
    let moved = false;
    while (current && current.endsAt <= now) {
      if (visual && visual.expiresAt <= now) visual = null;
      if (audio && audio.expiresAt <= now) audio = null;
      current = null;
      const next = queue.shift();
      if (!next) break;
      play(next, now);
      moved = true;
    }
    if (moved && notify) changed();
    return moved;
  }
  function enqueue(job) {
    advance(Date.now(), false);
    if (!current) { play(job, Date.now()); changed(); return true; }
    if (queue.length >= MAX_QUEUE) return false;
    queue.push(job); changed(); return true;
  }
  function playNow(job) {
    clearTimeout(timers.job);
    queue.length = 0;
    current = null;
    const now = Date.now();
    if (visual && visual.expiresAt <= now) visual = null;
    if (audio && audio.expiresAt <= now) audio = null;
    play(job, now);
    changed(); return true;
  }
  function commandJob(row, user) {
    const hasVisual = Boolean(row.image || row.video || row.text);
    const hasAudio = Boolean(row.audio || row.video);
    const visualMs = hasVisual ? row.duration * 1000 : 0;
    const fragment = row.audio && row.audioEnd > row.audioStart && row.audioEnd > 0 ? row.audioEnd - row.audioStart : 0;
    const audioMs = row.audio
      ? fragment ? Math.max(1000, fragment * 1000 + 1000)
        : row.audioDuration > 0 ? Math.max(1000, row.audioDuration * 1000 + 500)
        : 120000
      : row.video ? visualMs : 0;
    return {
      id: randomUUID(),
      duration: Math.max(1, visualMs, audioMs),
      visual: hasVisual ? { duration: visualMs, data: { video: row.video || '', videoStart: row.videoStart, videoEnd: row.videoEnd, videoDuration: row.videoDuration, volume: row.volume, image: row.image, text: row.text, user } } : null,
      audio: hasAudio ? { duration: audioMs, data: { src: row.audio || '', start: row.audioStart, end: row.audioEnd, volume: row.volume } } : null,
    };
  }
  function textJob(text, user, seconds, effect = {}) {
    const style = {};
    for (const key of textEffectKeys) if (typeof effect[key] === 'string') style[key] = effect[key];
    const duration = Math.max(1, Math.min(30, Number(seconds) || 10)) * 1000;
    return { id: randomUUID(), duration, visual: { duration, data: { text: text.trim().slice(0, 300), user: String(user || '').slice(0, 80), ...style } }, audio: null };
  }
  function showText({ text, user = '', duration = 10, effect = {} } = {}) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('Escribe un texto');
    return enqueue(textJob(text, user, duration, effect));
  }
  function blockedWords() {
    try { const list = settings?.read?.().Blocked; return Array.isArray(list) ? list : []; }
    catch { return []; }
  }
  function preparedScreenText(row, event, args) {
    const viewer = args.join(' ').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    const template = typeof row.text === 'string' && row.text.trim() ? row.text : '{texto}';
    const text = template.replace(/\{texto\}/gi, viewer).replace(/\{usuario\}/gi, String(event.user || '')).replace(/\s+/g, ' ').trim();
    if (!text) {
      deny?.(event, `Escribe algo después de ${row.command}`);
      return null;
    }
    if (containsBlockedWords(text, blockedWords())) {
      deny?.(event, 'El texto contiene una palabra no permitida');
      return null;
    }
    return text;
  }
  function screenText(row, event, args) {
    const text = preparedScreenText(row, event, args);
    return text ? showText({ text, user: event.user || 'usuario', duration: row.duration, effect: row }) : true;
  }
  function matches(event) {
    if (!config.enabled || !event || event.kind !== 'comment' || typeof event.text !== 'string') return false;
    const tokens = event.text.trim().split(/\s+/);
    const keyword = (tokens[0] || '').toLowerCase();
    if (!keyword) return false;
    if (keyword === config.listCommand.toLowerCase()) return true;
    const screen = config.commands.find(row => row.builtin === screenTextBuiltin);
    if (screen && keyword === screen.command.toLowerCase()) return true;
    const name = event.text.trim().toLowerCase();
    return config.commands.some(row => row.enabled && row.command.toLowerCase() === name);
  }
  return {
    state: () => {
      advance(Date.now(), false);
      return { available: true, running: true, config, visual, audio, list, queued: queue.length, error, blocked: blockedWords(), url: commandsOutputPath, listUrl: commandsListOutputPath };
    },
    health: async () => {}, start: async () => changed(), close: clear, clear, matches, showText,
    save(value) {
      const next = validateCommands(value);
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2)); fs.renameSync(file + '.tmp', file);
      config = next; error = ''; clear(); cooldowns.clear();
    },
    receive(event) {
      if (!config.enabled || event.kind !== 'comment' || typeof event.text !== 'string') return false;
      const now = Date.now();
      advance(now);
      const text = event.text.trim();
      const tokens = text.split(/\s+/);
      const keyword = (tokens[0] || '').toLowerCase();
      const args = tokens.slice(1);
      const name = text.toLowerCase();
      const isList = keyword === config.listCommand.toLowerCase() && (args.length === 0 || (args.length === 1 && /^\d+$/.test(args[0])));
      const page = isList && args.length ? Number(args[0]) : null;
      const pages = Math.max(1, Math.ceil(config.commands.filter(row => row.enabled).length / 6));
      if (isList && page !== null && (!Number.isSafeInteger(page) || page < 1 || page > pages)) {
        replyTwitch(event, `Usa una página entre 1 y ${pages}.`);
        return true;
      }
      const screen = config.commands.find(row => row.builtin === screenTextBuiltin);
      const isScreen = Boolean(screen && keyword === screen.command.toLowerCase());
      const row = isScreen ? screen : config.commands.find(row => row.enabled && row.command.toLowerCase() === name);
      if (!isList && !isScreen && !row) return false;
      if (isScreen && !row.enabled) return true;
      let screenValue = null;
      if (isScreen) {
        screenValue = preparedScreenText(row, event, args);
        if (!screenValue) return true;
      }
      for (const [key, expiresAt] of cooldowns) {
        if (expiresAt <= now) cooldowns.delete(key);
      }
      const user = String(event.userId || event.user || 'usuario').trim().toLowerCase();
      const platform = event.platform === 'twitch' ? 'twitch' : 'tiktok';
      const target = isList ? 'list' : row.id;
      const userKey = JSON.stringify(['user', platform, user, target]), globalKey = JSON.stringify(['global', target]);
      if (cooldowns.has(userKey) || cooldowns.has(globalKey)) return true;
      if (!isList && queue.length >= MAX_QUEUE) return true;
      if (!isList && row.cost > 0 && typeof charge === 'function') {
        const result = charge(event, row.cost, row.command);
        if (!result?.ok) return true;
      }
      const cooldown = isList ? config.listCooldown : row.cooldown;
      const globalCooldown = isList ? config.listGlobalCooldown : row.globalCooldown;
      if (cooldown > 0) cooldowns.set(userKey, now + cooldown * 1000);
      if (globalCooldown > 0) cooldowns.set(globalKey, now + globalCooldown * 1000);
      if (isList) {
        showHelp(page);
        replyTwitch(event, listReplyText(page));
        return true;
      }
      return isScreen ? showText({ text: screenValue, user: event.user || 'usuario', duration: row.duration, effect: row }) : enqueue(commandJob(row, String(event.user || 'usuario').slice(0, 80)));
    },
    test(id) {
      if (id === '!comandos') return showHelp();
      const row = config.commands.find(row => row.id === id);
      if (row?.builtin === screenTextBuiltin) {
        const text = preparedScreenText(row, { user: 'Usuario de prueba' }, ['Soy el más mejor']);
        return text ? playNow(textJob(text, 'Usuario de prueba', row.duration, row)) : true;
      }
      if (!row || (!row.image && !row.video && !row.audio && !row.text)) throw new Error('Configura y guarda un recurso antes de probar');
      playNow(commandJob(row, 'Usuario de prueba'));
    },
  };
}

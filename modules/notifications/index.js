import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { defaultNotifications, validateNotifications, migrateNotifications, notificationText, notificationTextParts, notificationCopy, eventNames, notificationOutputPath, notificationDesign } from './config.js';
import { notificationAssets } from './assets.js';
import { notificationFonts } from './fonts.js';

export function createNotificationsModule({ dataDir, changed, log }) {
  const file = path.join(dataDir, 'notifications.json');
  const fonts=notificationFonts(dataDir,changed);
  const assets=notificationAssets(dataDir);
  try { assets.seed(); } catch (e) { log('No se pudieron preparar los recursos de alerta: ' + e.message); }
  let revision=Date.now();
  let config = structuredClone(defaultNotifications), error = '', current = null, timer = null, closed = false, queueEpoch = 0;
  const queue = [];
  const read=target=>migrateNotifications(JSON.parse(fs.readFileSync(target,'utf8').replace(/^\uFEFF/,'')));
  try { config = read(file);revision=fs.statSync(file).mtimeMs; }
  catch (e) { if (e.code !== 'ENOENT') {error = 'No se pudo cargar la configuración de notificaciones: ' + e.message;try{config=read(file+'.bak');error='Configuración recuperada de la copia local.';}catch{}} }
  function next() {
    clearTimeout(timer); current = queue.shift() || null;
    if (current) {
      current.expiresAt = Date.now() + current.style.duration * 1000;
      timer = setTimeout(next, current.style.duration * 1000); timer.unref();
    }
    changed();
  }
  return {
    assets,
    fonts,
    state: () => ({ available: true, running: true, config, revision, fonts:fonts.state(), current, queued: queue.length, queueEpoch, error, url: notificationOutputPath }),
    health: async () => {}, start: async () => { changed(); },
    save(value) {
      const validated = validateNotifications(value);
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(validated, null, 2));
      if(fs.existsSync(file)){try{read(file);fs.copyFileSync(file,file+'.bak');}catch{}}
      fs.renameSync(file + '.tmp', file); config = validated; revision=Math.max(Date.now(),revision+1);error = '';
      if(!fs.existsSync(file+'.bak'))fs.copyFileSync(file,file+'.bak');
      if (!config.enabled) { queue.length = 0; clearTimeout(timer); current = null; queueEpoch += 1; }
      changed();
    },
    enqueue(type, data = {}, draft) {
      if (!Object.hasOwn(eventNames, type)) throw new Error('Tipo de notificación inválido');
      const style = draft ? validateNotifications(draft) : config;
      if (closed || !style.enabled || !style.events[type].enabled) return false;
      const platform = data.platform === 'twitch' ? 'twitch' : 'tiktok';
      const event = style.events[type];
      if (!event.sources.includes(platform)) return false;
      if (type === 'gift' && platform === 'twitch' && Math.max(0, Number(data.bits ?? data.count ?? 0)) < (event.minBits || 0)) return false;
      if (queue.length >= 30) return false;
      const template = notificationCopy(event, platform);
      queue.push({ id: randomUUID(), type, platform, image: event.image || '', video:event.video||'', videoStart:event.videoStart??0, videoEnd:event.videoEnd??6, videoMuted:event.videoMuted??true, audio: event.audio || '', audioStart:event.audioStart??0, audioEnd:event.audioEnd??0, audioDuration:event.audioDuration??0, volume: event.volume ?? 80, title: notificationText(template.title, data), message: notificationText(template.message, data), titleParts: notificationTextParts(template.title, data), messageParts: notificationTextParts(template.message, data), style: structuredClone(notificationDesign(style,type)) });
      if (!current) next(); else changed();
      return true;
    },
    clear() { queue.length = 0; clearTimeout(timer); current = null; queueEpoch += 1; changed(); },
    skip() { queueEpoch += 1; next(); },
    close() { closed = true; clearTimeout(timer); queue.length = 0; current = null; },
  };
}

import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { keyCodes, normalizeShortcut } from '../../shared/scene-keys.js';
import { readTikTokScenes } from './tiktok-scenes.js';

const execute = promisify(execFile);
const script = fileURLToPath(new URL('./scene-key.ps1', import.meta.url));
const types = { 'video/mp4': true, 'video/webm': true, 'video/ogg': true };
const defaults = { minutes: 15, shuffle: false, homeKey: '', adsKey: '', outputWidth: 1080, outputHeight: 1920 };
function validSize(value) { return Number.isInteger(value) && value >= 240 && value <= 7680; }
function outputSize(settings, current = defaults) {
  const width = Number(settings.outputWidth ?? current.outputWidth);
  const height = Number(settings.outputHeight ?? current.outputHeight);
  if (!validSize(width) || !validSize(height)) throw new Error('El tamaño de salida debe medir entre 240 y 7680 píxeles por lado.');
  return { outputWidth: width, outputHeight: height };
}
function videoHash(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    fs.createReadStream(file)
      .on('data', chunk => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}
function bindingKey(value) {
  const key = normalizeShortcut(value);
  keyCodes(key);
  return key;
}
function sceneBindings(settings) {
  let homeKey, adsKey;
  try { homeKey = bindingKey(settings.homeKey); }
  catch { throw new Error('Selecciona una tecla válida para la escena de inicio.'); }
  try { adsKey = bindingKey(settings.adsKey); }
  catch { throw new Error('Selecciona una tecla válida para la escena de anuncios.'); }
  if (homeKey === adsKey) throw new Error('Elige un atajo distinto para cada escena.');
  return { homeKey, adsKey };
}
async function sendKey(value) {
  try {
    await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, keyCodes(value).join(',')], { windowsHide: true, timeout: 10000 });
  } catch (failure) {
    const detail = String(failure?.stderr || failure?.message || '').trim().split(/\r?\n/)[0];
    throw new Error('No se pudo enviar el atajo al sistema.' + (detail ? ' ' + detail : '') + ' Comprueba que el programa de streaming esté abierto y que no se ejecute como administrador.');
  }
}

export function createAdsModule({ dataDir, changed, press = sendKey, sceneReader = readTikTokScenes }) {
  const directory = path.join(dataDir, 'ad-videos');
  const file = path.join(dataDir, 'ad-queue.json');
  let config = defaults, videos = [], error = '';
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (!saved.config || !Array.isArray(saved.videos) || saved.videos.some(v =>
      !v || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v.id) ||
      typeof v.name !== 'string' || !Object.hasOwn(types, v.mime) || !Number.isFinite(v.duration) || v.duration <= 0 ||
      (v.hash !== undefined && (typeof v.hash !== 'string' || !/^[a-f0-9]{64}$/.test(v.hash)))
    )) throw new Error('No se pudo leer la cola de anuncios guardada.');
    config = { ...defaults, ...saved.config };
    config.outputWidth = validSize(config.outputWidth) ? config.outputWidth : defaults.outputWidth;
    config.outputHeight = validSize(config.outputHeight) ? config.outputHeight : defaults.outputHeight;
    videos = saved.videos;
  } catch (failure) { if (failure.code !== 'ENOENT') error = failure.message; }
  let enabled = false, nextAt = 0, timer, current = null, sequence = [], inScene = false;
  let testing = false, playback = '';
  let pending = Promise.resolve();
  function serialize(task) {
    const result = pending.then(task);
    pending = result.catch(() => {});
    return result;
  }
  function persist(settings, items) {
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify({ config: settings, videos: items }));
    fs.renameSync(file + '.tmp', file);
    config = settings;
    videos = items;
    changed();
  }
  function reset() {
    clearTimeout(timer);
    nextAt = 0;
    sequence = [];
    current = null;
    testing = false;
    playback = '';
  }
  async function leave() {
    reset();
    try { if (inScene) await press(config.homeKey); }
    finally { inScene = false; changed(); }
  }
  async function fail(message) {
    if (testing) {
      error = message;
      finishTest();
      return;
    }
    enabled = false;
    error = message;
    try { await leave(); } catch { error += ' No se pudo ejecutar el atajo de inicio.'; changed(); }
  }
  function later(task, delay) {
    clearTimeout(timer);
    timer = setTimeout(() => serialize(task).catch(e => serialize(() => fail(e.message))), delay);
    timer.unref();
  }
  function schedule(deadline = Date.now() + config.minutes * 60000) {
    nextAt = deadline;
    later(async () => {
      if (!enabled) return;
      nextAt = 0;
      sequence = [...videos];
      if (config.shuffle) {
        for (let i = sequence.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
        }
      }
      await press(config.adsKey);
      inScene = true;
      advance();
    }, Math.max(0, deadline - Date.now()));
    changed();
  }
  function advance() {
    const { hash, ...video } = sequence.shift() || {};
    current = { ...video, ticket: randomUUID() };
    playback = 'waiting';
    later(() => fail(playback === 'blocked' ? 'La fuente no permitió la reproducción automática con audio. Revisa sus permisos de audio.' : 'La salida no inició el video. Abre el widget o activa su fuente de navegador.'), 30000);
    changed();
  }
  function finishTest() {
    const deadline = nextAt;
    reset();
    if (enabled) schedule(deadline);
    else changed();
  }
  function editable() {
    if (enabled || inScene || testing) throw new Error('Detén la reproducción o la programación para editar la cola.');
  }
  return {
    async openOutput(origin) {
      const url = new URL('/?ads-output=1#tiktok.studio', origin);
      if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw new Error('La salida requiere el servidor local.');
      await execute('rundll32.exe', ['url.dll,FileProtocolHandler', url.href], { windowsHide: true });
    },
    state: () => ({ available: true, running: true, config, videos: videos.map(({ hash, ...video }) => video), enabled, nextAt, testing, playback, current, error, url: '/?ads-output=1#tiktok.studio', scenes: sceneReader()?.scenes ?? [] }),
    output: () => ({ current, width: config.outputWidth, height: config.outputHeight }),
    start: async () => {}, health: async () => {},
    refreshScenes() {
      const result = sceneReader(undefined, true);
      return { scenes: result?.scenes?.length ?? 0, hotkeys: result?.scenes?.filter(scene => scene.hotkey).length ?? 0 };
    },
    async pressBinding(value) {
      await press(bindingKey(value));
    },
    upload(stream, name, duration, mime) {
      editable();
      if (!Object.hasOwn(types, mime) || !name || !Number.isFinite(duration) || duration <= 0) throw new Error('Selecciona un video MP4, WebM u Ogg con duración válida.');
      return serialize(async () => {
        editable();
        const id = randomUUID();
        const dest = path.join(directory, id);
        fs.mkdirSync(directory, { recursive: true });
        try {
          await pipeline(stream, fs.createWriteStream(dest, { flags: 'wx' }));
          editable();
          if (!fs.statSync(dest).size) throw new Error('El video está vacío.');
          const hash = await videoHash(dest);
          const known = new Set();
          let migrated = false;
          for (const video of videos) {
            let digest = video.hash;
            if (!digest) {
              try { digest = await videoHash(path.join(directory, video.id)); }
              catch { continue; }
              video.hash = digest;
              migrated = true;
            }
            known.add(digest);
          }
          if (known.has(hash)) {
            fs.rmSync(dest, { force: true });
            if (migrated) persist(config, videos);
            return false;
          }
          persist(config, [...videos, { id, name: name.slice(0, 255), duration, mime, hash }]);
          return true;
        } catch (failure) { fs.rmSync(dest, { force: true }); throw failure; }
      });
    },
    asset(id) {
      const video = videos.find(v => v.id === id);
      return video && { path: path.join(directory, id), mime: video.mime };
    },
    edit({ id, operation, ids }) {
      editable();
      if (operation === 'remove-many') {
        const remove = new Set(Array.isArray(ids) ? ids.filter(value => typeof value === 'string') : []);
        if (!remove.size) throw new Error('Selecciona al menos un video.');
        const items = videos.filter(v => !remove.has(v.id));
        if (items.length === videos.length) throw new Error('Los videos seleccionados ya no están en la cola.');
        persist(config, items);
        for (const video of videos) if (remove.has(video.id)) fs.rmSync(path.join(directory, video.id), { force: true });
        return;
      }
      const index = videos.findIndex(v => v.id === id);
      if (index < 0) throw new Error('Video desconocido.');
      const items = [...videos];
      if (operation === 'remove') {
        items.splice(index, 1);
        persist(config, items);
        fs.rmSync(path.join(directory, id), { force: true });
      } else {
        const other = index + ({ up: -1, down: 1 }[operation] ?? NaN);
        if (!items[other]) throw new Error('Posición inválida.');
        [items[index], items[other]] = [items[other], items[index]];
        persist(config, items);
      }
    },
    saveBindings(settings) {
      editable();
      persist({ ...config, ...sceneBindings(settings), ...outputSize(settings, config) }, videos);
    },
    arm(settings) {
      return serialize(() => {
        editable();
        const { minutes, shuffle } = settings;
        if (!Number.isFinite(minutes) || minutes <= 0 || minutes * 60000 > 2147483647 || typeof shuffle !== 'boolean') throw new Error('Introduce un intervalo válido en minutos.');
        const keys = sceneBindings(settings);
        const size = outputSize(settings, config);
        if (!videos.length) throw new Error('Añade al menos un video.');
        persist({ minutes, shuffle, ...keys, ...size }, videos);
        enabled = true;
        error = '';
        schedule();
      });
    },
    test() {
      return serialize(() => {
        if (current || inScene) throw new Error('Ya hay un video en la salida.');
        if (!videos.length) throw new Error('Añade al menos un video para probar la salida.');
        testing = true;
        error = '';
        sequence = [...videos];
        if (config.shuffle) {
          for (let i = sequence.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
          }
        }
        advance();
      });
    },
    cancelTest() { return serialize(() => { if (testing) finishTest(); }); },
    report(ticket, event, reason) {
      return serialize(async () => {
        if (!current || current.ticket !== ticket) return;
        if (event === 'blocked') {
          if (playback === 'waiting') { playback = 'blocked'; changed(); }
          return;
        }
        if (event === 'playing') {
          if (playback !== 'playing') {
            playback = 'playing';
            later(() => fail('La salida dejó de responder durante ' + current.name + '.'), Math.min(2147483647, current.duration * 1000 + 30000));
            changed();
          }
          return;
        }
        if (event === 'error') {
          const details = { network: 'Se interrumpió la descarga del video.', decode: 'El navegador no pudo decodificar el video.', format: 'El navegador no admite el formato o códec del video.' };
          return fail('La salida no pudo reproducir ' + current.name + '. ' + (Object.hasOwn(details, reason) ? details[reason] : 'Comprueba que el archivo esté disponible en el perfil.'));
        }
        if (event !== 'ended') return;
        if (testing) {
          if (sequence.length) return advance();
          return finishTest();
        }
        if (sequence.length) return advance();
        try { await leave(); schedule(); } catch (e) { await fail(e.message); }
      });
    },
    stop() { return serialize(async () => { enabled = false; await leave(); }); },
  };
}

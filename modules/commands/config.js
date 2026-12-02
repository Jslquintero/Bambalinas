import { textEffectDefaults, validateTextEffect } from '../../shared/text-effects.js';

export const commandsListOutputPath = '/commands?commands-list-output=1#tiktok.studio';
export const commandsOutputPath = '/commands?commands-output=1#tiktok.studio';
export const screenTextBuiltin = 'texto-pantalla';
export const screenTextDuration = 10;

const screenTextDefaults = {
  id: screenTextBuiltin,
  builtin: screenTextBuiltin,
  command: '!escribir',
  cost: 20,
  enabled: true,
  text: '{texto}',
  textEffect: 'solid',
  textEffectColor: '#ffffff',
  textEffectColor2: '#a78bfa',
  textEffectColor3: '#7eeaff',
  textEffectColor4: '#b7a3ff',
  textEffectColor5: '#ffd166',
  image: '',
  audio: '',
  audioStart: 0,
  audioEnd: 0,
  audioDuration: 0,
  video: '',
  videoStart: 0,
  videoEnd: 0,
  videoDuration: 0,
  duration: screenTextDuration,
  volume: 80,
  cooldown: 0,
  globalCooldown: 0,
};

export const defaultCommands = { enabled: true, listCommand: '!comandos', listCooldown: 20, listGlobalCooldown: 0, listAlwaysVisible: false, commands: [
  { id: 'aatrox', command: '!Aatrox', cost: 0, enabled: false, image: '', audio: '', audioStart: 0, audioEnd: 0, audioDuration: 0, video: '', videoStart: 0, videoEnd: 0, videoDuration: 0, text: '', duration: 5, volume: 80, cooldown: 0, globalCooldown: 0 },
  { id: 'sion', command: '!Sion', cost: 0, enabled: false, image: '', audio: '', audioStart: 0, audioEnd: 0, audioDuration: 0, video: '', videoStart: 0, videoEnd: 0, videoDuration: 0, text: '', duration: 5, volume: 80, cooldown: 0, globalCooldown: 0 },
  { ...screenTextDefaults },
] };

function media(value, kind) {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('Recurso inválido');
  if (!value) return '';
  const extensions = kind === 'image' ? 'png|gif|jpg|webp' : kind === 'video' ? 'mp4|webm' : 'mp3|wav|ogg';
  if (new RegExp('^/notification-assets/[a-f0-9]{64}\\.(' + extensions + ')$').test(value)) return value;
  try { const url = new URL(value); if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href; } catch {}
  throw new Error('Usa un enlace HTTP/HTTPS directo o sube un archivo');
}

function nextScreenCommand(used) {
  let name = screenTextDefaults.command, index = 2;
  while (used.has(name.toLowerCase())) name = '!escribir' + index++;
  return name;
}

export function validateCommands(value) {
  if (!value || typeof value.enabled !== 'boolean' || !Array.isArray(value.commands) || value.commands.length > 100) throw new Error('Configura hasta 100 comandos');
  const listCommand = value.listCommand === undefined ? '!comandos' : typeof value.listCommand === 'string' ? value.listCommand.trim() : '';
  if (!/^![\p{L}\p{N}_-]{1,40}$/u.test(listCommand)) throw new Error('Escribe una palabra para la lista como !comandos, sin espacios');
  const seconds = value => {
    if (!Number.isFinite(value) || value < 0 || value > 3600) throw new Error('Cooldown: entre 0 y 3600 segundos');
    return value;
  };
  const listCooldown = seconds(value.listCooldown ?? 20);
  const listGlobalCooldown = seconds(value.listGlobalCooldown ?? 0);
  const listAlwaysVisible = value.listAlwaysVisible ?? false;
  if (typeof listAlwaysVisible !== 'boolean') throw new Error('La opción de lista permanente debe estar activada o desactivada');
  const rows = [...value.commands];
  const builtins = rows.filter(row => row && row.builtin === screenTextBuiltin);
  if (builtins.length > 1) throw new Error('El comando de texto en pantalla no se puede duplicar');
  if (!builtins.length) {
    if (rows.length >= 100) throw new Error('Quita un comando para dejar espacio al texto en pantalla');
    rows.push({ ...screenTextDefaults, command: nextScreenCommand(new Set([listCommand.toLowerCase(), ...rows.map(row => String(row?.command ?? '').trim().toLowerCase())])) });
  }
  const names = new Set([listCommand.toLowerCase()]), ids = new Set();
  return { enabled: value.enabled, listCommand, listCooldown, listGlobalCooldown, listAlwaysVisible, commands: rows.map(row => {
    if (!row || typeof row.id !== 'string' || !/^[\w-]{1,80}$/.test(row.id) || ids.has(row.id)) throw new Error('Identificador de comando inválido');
    const command = typeof row.command === 'string' ? row.command.trim() : '';
    if (!/^![\p{L}\p{N}_-]{1,40}$/u.test(command)) throw new Error('Escribe un comando como !Aatrox, sin espacios');
    if (names.has(command.toLowerCase())) throw new Error('No repitas el mismo comando');
    names.add(command.toLowerCase());
    const cost = row.cost ?? 0;
    if (!Number.isInteger(cost) || cost < 0 || cost > 1000000) throw new Error('El coste debe ser un número entero entre 0 y 1 000 000 de puntos');
    if (typeof row.enabled !== 'boolean') throw new Error('El estado del comando debe ser válido');
    if (row.builtin === screenTextBuiltin) {
      if (row.id !== screenTextBuiltin || ids.has(screenTextBuiltin)) throw new Error('El comando de texto en pantalla no se puede duplicar');
      ids.add(screenTextBuiltin);
      const text = (typeof row.text === 'string' ? row.text.trim() : '') || '{texto}';
      if (text.length > 300) throw new Error('El texto en pantalla puede tener hasta 300 caracteres');
      return {
        ...screenTextDefaults, command, cost, enabled: row.enabled, text,
        ...validateTextEffect(row, { ...textEffectDefaults, textEffectColor: screenTextDefaults.textEffectColor, textEffectColor2: screenTextDefaults.textEffectColor2 }),
      };
    }
    ids.add(row.id);
    if (typeof row.text !== 'string' || row.text.length > 200) throw new Error('Notificación inválida');
    if (!Number.isFinite(row.duration) || row.duration < 1 || row.duration > 120 || !Number.isFinite(row.volume) || row.volume < 0 || row.volume > 100) throw new Error('Duración: 1–120 segundos. Volumen: 0–100');
    const image = media(row.image, 'image'), audio = media(row.audio, 'audio'), text = row.text.trim();
    const video = media(row.video ?? '', 'video');
    if (video && row.duration > 30) throw new Error('Los clips pueden durar hasta 30 segundos');
    const trim = (prefix, label, max) => {
      const start = row[prefix + 'Start'] ?? 0, end = row[prefix + 'End'] ?? 0, duration = row[prefix + 'Duration'] ?? 0;
      if (![start, end, duration].every(Number.isFinite) || [start, end, duration].some(value => value < 0 || value > 86400)) throw new Error('Recorte de ' + label + ' inválido');
      if (end > 0 && end <= start) throw new Error('El fin del ' + label + ' debe ser posterior al inicio');
      if (duration > 0 && end > duration + .001) throw new Error('El fin del ' + label + ' supera la duración del archivo');
      if (duration > 0 && start >= duration) throw new Error('El inicio del ' + label + ' supera la duración del archivo');
      if (end > 0 && end - start > max + .001) throw new Error('Elige un fragmento de ' + label + ' de hasta ' + max + ' segundos');
      return { [prefix + 'Start']: start, [prefix + 'End']: end, [prefix + 'Duration']: duration };
    };
    if (row.enabled && !video && !image && !audio && !text) throw new Error('Añade un recurso o texto antes de activar ' + command);
    return { id: row.id, cooldown: seconds(row.cooldown ?? 0), globalCooldown: seconds(row.globalCooldown ?? 0), command, cost, enabled: row.enabled, image, audio, ...trim('audio', 'audio', 120), video, ...trim('video', 'video', 30), text, duration: row.duration, volume: row.volume };
  }) };
}

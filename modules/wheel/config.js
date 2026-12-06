import { validateThemeCSS } from '../../shared/custom-themes.js';
import { validateTextEffect } from '../../shared/text-effects.js';

export const wheelOutputPath = '/?wheel-output=1#tiktok.studio';

export const wheelPositions = [
  ['center', 'Centro'],
  ['top-left', 'Arriba · izquierda'],
  ['top-center', 'Arriba · centro'],
  ['top-right', 'Arriba · derecha'],
  ['bottom-left', 'Abajo · izquierda'],
  ['bottom-center', 'Abajo · centro'],
  ['bottom-right', 'Abajo · derecha'],
];

export const wheelSampleItems = [
  { id: 'desafio-1', text: 'Canta el estribillo de tu canción favorita' },
  { id: 'desafio-2', text: 'Imita a otro streamer' },
  { id: 'desafio-3', text: 'Cuenta un chiste' },
  { id: 'desafio-4', text: 'Baila durante 10 segundos' },
  { id: 'desafio-5', text: 'Cuenta un secreto' },
  { id: 'desafio-6', text: 'Haz 10 sentadillas' },
];

export const defaultWheel = {
  enabled: true,
  title: 'RUEDA DE DESAFÍOS',
  command: '!rueda',
  cost: 50,
  twitch: { enabled: false, reward: '' },
  duration: 5,
  resultDuration: 12,
  soundEnabled: true,
  soundVolume: 80,
  items: wheelSampleItems.map(item => ({ ...item })),
  width: 520,
  fontSize: 24,
  background: '#171b24',
  color: '#ffffff',
  accent: '#a78bfa',
  opacity: 92,
  borderOpacity: 55,
  radius: 24,
  position: 'center',
  showTitle: true,
  customCss: '',
  cssEnabled: true,
  textEffect: 'solid',
  textEffectColor: '#ffffff',
  textEffectColor2: '#a78bfa',
  textEffectColor3: '#7eeaff',
  textEffectColor4: '#b7a3ff',
  textEffectColor5: '#ffd166',
  previewInOutput: false,
};

export function safeAvatar(value) {
  if (typeof value !== 'string' || value.length > 4096) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

const commandPattern = /^![\p{L}\p{N}_-]{1,40}$/u;
const itemIdPattern = /^[\w-]{1,80}$/;

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error('Valor inválido: ' + label);
  return value;
}

function boolean(value, label) {
  if (typeof value !== 'boolean') throw new Error('Estado inválido: ' + label);
  return value;
}

function validateItems(input, enabled) {
  if (!Array.isArray(input)) throw new Error('La lista de desafíos no es válida');
  if (input.length > 24) throw new Error('La rueda admite hasta 24 desafíos');
  const ids = new Set();
  const items = input.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Desafío inválido');
    if (typeof row.id !== 'string' || !itemIdPattern.test(row.id) || ids.has(row.id)) {
      throw new Error('Identificador de desafío inválido');
    }
    ids.add(row.id);
    const text = typeof row.text === 'string' ? row.text.trim() : '';
    if (!text || text.length > 80) throw new Error('El desafío ' + (index + 1) + ' debe tener entre 1 y 80 caracteres');
    return { id: row.id, text };
  });
  if (enabled && items.length < 2) throw new Error('Añade al menos 2 desafíos para activar la rueda');
  return items;
}

function validateTwitch(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const value = { ...defaultWheel.twitch, ...source };
  const reward = typeof value.reward === 'string' ? value.reward.trim() : '';
  if (reward.length > 100) throw new Error('El nombre de la recompensa de Twitch no puede superar 100 caracteres');
  return { enabled: boolean(value.enabled, 'canjes de Twitch'), reward };
}

export function validateWheel(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración inválida');
  const value = { ...defaultWheel, ...input };
  const result = {};
  if (input.rgbNames === true && input.textEffect === undefined) value.textEffect = 'prism';
  for (const key of ['enabled', 'showTitle', 'cssEnabled', 'soundEnabled', 'previewInOutput']) {
    result[key] = boolean(value[key], key);
  }
  const command = typeof value.command === 'string' ? value.command.trim() : '';
  if (!commandPattern.test(command)) throw new Error('Escribe un comando como !rueda, sin espacios');
  result.command = command;
  result.twitch = validateTwitch(value.twitch);
  if (typeof value.title !== 'string' || !value.title.trim() || value.title.length > 80) {
    throw new Error('Escribe un título de hasta 80 caracteres');
  }
  result.title = value.title;
  result.items = validateItems(value.items, result.enabled);
  for (const [key, min, max, label] of [
    ['cost', 0, 1000000, 'coste'],
    ['duration', 2, 15, 'duración del giro'],
    ['resultDuration', 0, 120, 'duración del resultado'],
    ['soundVolume', 0, 100, 'volumen'],
    ['width', 280, 1000, 'ancho'],
    ['fontSize', 14, 64, 'tamaño de texto'],
    ['opacity', 0, 100, 'opacidad'],
    ['borderOpacity', 0, 100, 'opacidad del borde'],
    ['radius', 0, 80, 'bordes redondeados'],
  ]) {
    result[key] = integer(value[key], min, max, label);
  }
  for (const key of ['background', 'color', 'accent']) {
    if (typeof value[key] !== 'string' || !/^#[a-f0-9]{6}$/i.test(value[key])) throw new Error('Color inválido');
    result[key] = value[key];
  }
  if (!wheelPositions.some(([id]) => id === value.position)) throw new Error('Posición inválida');
  result.position = value.position;
  result.customCss = validateThemeCSS(value.customCss);
  Object.assign(result, validateTextEffect(value, defaultWheel));
  return result;
}

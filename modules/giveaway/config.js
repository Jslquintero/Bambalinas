import { validateTextEffect } from '../../shared/text-effects.js';

export const giveawayOutputPath = '/?giveaway-output=1#tiktok.studio';

export const giveawayPositions = [
  ['center', 'Centro'],
  ['top-left', 'Arriba · izquierda'],
  ['top-center', 'Arriba · centro'],
  ['top-right', 'Arriba · derecha'],
  ['bottom-left', 'Abajo · izquierda'],
  ['bottom-center', 'Abajo · centro'],
  ['bottom-right', 'Abajo · derecha'],
];

export const giveawaySampleParticipants = ['Ana', 'Luis', 'Marta', 'Sofía', 'Diego', 'Leo', 'Carla', 'Iván'];

export const defaultGiveaway = {
  enabled: true,
  title: 'SORTEO EN DIRECTO',
  winnerCount: 1,
  substituteCount: 1,
  duration: 5,
  resultDuration: 20,
  soundEnabled: true,
  soundVolume: 80,
  participants: [],
  prizes: ['Premio principal'],
  width: 520,
  fontSize: 24,
  background: '#171b24',
  color: '#ffffff',
  accent: '#ffb347',
  opacity: 92,
  borderOpacity: 55,
  radius: 24,
  position: 'center',
  showTitle: true,
  previewInOutput: false,
  textEffect: 'solid',
  textEffectColor: '#ffffff',
  textEffectColor2: '#ffb347',
  textEffectColor3: '#7eeaff',
  textEffectColor4: '#b7a3ff',
  textEffectColor5: '#ffd166',
};

const nameLimit = 60;
const prizeLimit = 80;
const maxParticipants = 500;
const maxPrizes = 20;

export function safeAvatar(value) {
  if (typeof value !== 'string' || value.length > 4096) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function manualParticipantId(name) {
  return 'manual:' + encodeURIComponent(String(name ?? '').trim().toLocaleLowerCase('es')).slice(0, 140);
}

function participantPlatform(value, id) {
  if (value === 'tiktok' || value === 'twitch' || value === 'manual') return value;
  if (String(id || '').startsWith('twitch:')) return 'twitch';
  if (String(id || '').startsWith('manual:')) return 'manual';
  return 'tiktok';
}

function cleanParticipant(row) {
  const source = typeof row === 'string' ? { name: row } : row;
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('Participante inválido');
  const name = typeof source.name === 'string' ? source.name.trim() : '';
  if (!name) return null;
  if (name.length > nameLimit) throw new Error('Cada participante admite hasta ' + nameLimit + ' caracteres');
  const rawId = typeof source.id === 'string' ? source.id.trim().slice(0, 160) : '';
  const id = rawId || manualParticipantId(name);
  return {
    id,
    name,
    avatar: safeAvatar(source.avatar),
    platform: participantPlatform(source.platform, id),
  };
}

export function validateParticipants(input, max = maxParticipants) {
  if (!Array.isArray(input)) throw new Error('La lista de participantes no es válida');
  const ids = new Set();
  const names = new Set();
  const result = [];
  for (const row of input) {
    const person = cleanParticipant(row);
    if (!person) continue;
    // El mismo nombre visible nunca se repite, aunque venga de otra plataforma.
    const nameKey = person.name.toLocaleLowerCase('es');
    if (ids.has(person.id) || names.has(nameKey)) continue;
    ids.add(person.id);
    names.add(nameKey);
    result.push(person);
  }
  if (result.length > max) throw new Error('La lista admite hasta ' + max + ' participantes');
  return result;
}

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error('Valor inválido: ' + label);
  return value;
}

function boolean(value, label) {
  if (typeof value !== 'boolean') throw new Error('Estado inválido: ' + label);
  return value;
}

function textList(input, label, max, maxLength, dedupe = false) {
  if (!Array.isArray(input)) throw new Error('La lista de ' + label + ' no es válida');
  const seen = new Set();
  const result = [];
  for (const row of input) {
    if (typeof row !== 'string') throw new Error('La lista de ' + label + ' no es válida');
    const text = row.trim();
    if (!text) continue;
    if (text.length > maxLength) throw new Error('Cada ' + label + ' admite hasta ' + maxLength + ' caracteres');
    const key = text.toLocaleLowerCase('es');
    if (dedupe && seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  if (result.length > max) throw new Error('La lista admite hasta ' + max + ' ' + label);
  return result;
}

export function validateGiveaway(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración inválida');
  const value = { ...defaultGiveaway, ...input };
  const result = {};
  if (input.rgbNames === true && input.textEffect === undefined) value.textEffect = 'prism';
  for (const key of ['enabled', 'showTitle', 'soundEnabled', 'previewInOutput']) {
    result[key] = boolean(value[key], key);
  }
  if (typeof value.title !== 'string' || !value.title.trim() || value.title.length > 80) {
    throw new Error('Escribe un título de hasta 80 caracteres');
  }
  result.title = value.title;
  result.participants = validateParticipants(value.participants);
  result.prizes = textList(value.prizes, 'premios', maxPrizes, prizeLimit);
  for (const [key, min, max, label] of [
    ['winnerCount', 1, 20, 'número de ganadores'],
    ['substituteCount', 0, 20, 'número de suplentes'],
    ['duration', 2, 15, 'duración del sorteo'],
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
  if (!giveawayPositions.some(([id]) => id === value.position)) throw new Error('Posición inválida');
  result.position = value.position;
  Object.assign(result, validateTextEffect(value, defaultGiveaway));
  return result;
}

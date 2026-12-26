import { validateThemeCSS } from '../../shared/custom-themes.js';
import { validateTextEffect } from '../../shared/text-effects.js';

export const viewerCounterOutputPath = '/?viewer-counter-output=1#tiktok.studio';

export const viewerCounterPositions = [
  ['top', 'Arriba'],
  ['bottom', 'Abajo'],
  ['left', 'Izquierda'],
  ['right', 'Derecha'],
];

export const viewerCounterPlacements = [
  'top-left', 'top-center', 'top-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];

// Solo TikTok y Twitch están integrados: los espectadores reales de esas dos
// plataformas ya llegan a Chat y eventos.
export const viewerCounterPlatforms = ['tiktok', 'twitch'];

// Disposición de los contadores: en fila (horizontal) o en columna (vertical).
export const viewerCounterDirections = [
  ['row', 'Fila'],
  ['column', 'Columna'],
];

// Animación al cambiar el número de espectadores.
export const viewerCounterAnimations = [
  ['none', 'Sin animación'],
  ['count', 'Contar'],
  ['pop', 'Salto'],
  ['odometer', 'Odómetro'],
  ['flip', 'Voltear'],
  ['slide', 'Deslizar'],
];

export const viewerCounterPlatformNames = {
  tiktok: 'TikTok',
  twitch: 'Twitch',
};

// Color oficial de cada plataforma: se aplica siempre al icono.
export const viewerCounterPlatformColors = {
  tiktok: '#25f4ee',
  twitch: '#9146ff',
};

export const defaultViewerCounter = {
  enabled: true,
  platforms: ['tiktok', 'twitch'],
  direction: 'row',
  numberAnimation: 'pop',
  iconSize: 96,
  fontSize: 44,
  fontWeight: '700',
  color: '#ffffff',
  labelPosition: 'right',
  fontFamily: 'sans',
  textShadow: true,
  textEffect: 'solid',
  textEffectColor: '#ffffff',
  textEffectColor2: '#b9f678',
  textEffectColor3: '#7eeaff',
  textEffectColor4: '#b7a3ff',
  textEffectColor5: '#ffd166',
  background: '#171b24',
  accent: '#b9f678',
  opacity: 75,
  borderOpacity: 45,
  borderWidth: 1,
  radius: 18,
  padding: 14,
  gap: 14,
  itemGap: 36,
  position: 'top-left',
  cssEnabled: true,
  customCss: '',
  previewInOutput: false,
};

const colors = ['background', 'accent', 'color'];

export function validateViewerCounter(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración inválida');
  const value = { ...defaultViewerCounter, ...input };
  const result = {};
  for (const key of ['enabled', 'textShadow', 'cssEnabled', 'previewInOutput']) {
    if (typeof value[key] !== 'boolean') throw new Error('Estado inválido');
    result[key] = value[key];
  }
  for (const [key, min, max] of [
    ['iconSize', 24, 400],
    ['fontSize', 16, 200],
    ['opacity', 0, 100],
    ['borderOpacity', 0, 100],
    ['borderWidth', 0, 12],
    ['radius', 0, 120],
    ['padding', 0, 80],
    ['gap', 0, 200],
    ['itemGap', 0, 400],
  ]) {
    if (!Number.isInteger(value[key]) || value[key] < min || value[key] > max) throw new Error('Valor inválido: ' + key);
    result[key] = value[key];
  }
  for (const key of colors) {
    if (!/^#[a-f0-9]{6}$/i.test(value[key])) throw new Error('Color inválido');
    result[key] = value[key];
  }
  if (!viewerCounterPositions.some(([id]) => id === value.labelPosition)) throw new Error('Posición del número inválida');
  result.labelPosition = value.labelPosition;
  if (!viewerCounterPlacements.includes(value.position)) throw new Error('Posición en pantalla inválida');
  result.position = value.position;
  if (!viewerCounterDirections.some(([id]) => id === value.direction)) throw new Error('Disposición inválida');
  result.direction = value.direction;
  // Compatibilidad con configuraciones que guardaban el antiguo interruptor
  // booleano `animateNumbers`.
  const animation = input.numberAnimation ?? (input.animateNumbers === false ? 'none' : undefined) ?? defaultViewerCounter.numberAnimation;
  if (!viewerCounterAnimations.some(([id]) => id === animation)) throw new Error('Animación de número inválida');
  result.numberAnimation = animation;
  if (!Array.isArray(value.platforms) || !value.platforms.length || new Set(value.platforms).size !== value.platforms.length
    || value.platforms.some(id => !viewerCounterPlatforms.includes(id))) {
    throw new Error('Elige al menos una plataforma válida');
  }
  result.platforms = viewerCounterPlatforms.filter(id => value.platforms.includes(id));
  if (!['400', '600', '700', '900'].includes(String(value.fontWeight))) throw new Error('Grosor inválido');
  result.fontWeight = String(value.fontWeight);
  if (typeof value.fontFamily !== 'string' || !value.fontFamily.trim() || value.fontFamily.length > 120) throw new Error('Tipografía inválida');
  result.fontFamily = value.fontFamily;
  result.customCss = validateThemeCSS(value.customCss);
  Object.assign(result, validateTextEffect(value, defaultViewerCounter));
  return result;
}

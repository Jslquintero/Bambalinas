import { normalizeShortcut } from './scene-keys.js';

export const censorModes = [
  ['frosted', 'Vidrio esmerilado'],
  ['blur', 'Desenfoque gaussiano'],
  ['mosaic', 'Mosaico de píxeles'],
  ['solid', 'Color sólido'],
  ['image', 'Imagen'],
];

export const censorImageFits = [
  ['cover', 'Cubrir'],
  ['contain', 'Contener'],
];

export const censorAssetPattern = /^\/censor-assets\/[a-f0-9]{64}\.(png|gif|jpg|webp|svg)$/;

export const defaultCensor = {
  mode: 'frosted',
  color: '#0f1115',
  opacity: 96,
  intensity: 28,
  image: '',
  imageFit: 'cover',
  hotkey: 'Ctrl+Alt+C',
};

export function validateCensor(input = {}) {
  const value = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const mode = value.mode ?? defaultCensor.mode;
  if (!censorModes.some(([id]) => id === mode)) throw new Error('Tipo de censura inválido.');
  const color = value.color ?? defaultCensor.color;
  if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) throw new Error('El color debe usar el formato #RRGGBB.');
  const opacity = value.opacity === undefined ? defaultCensor.opacity : value.opacity;
  if (!Number.isInteger(opacity) || opacity < 50 || opacity > 100) throw new Error('La opacidad debe estar entre 50 y 100.');
  const intensity = value.intensity === undefined ? defaultCensor.intensity : value.intensity;
  if (!Number.isInteger(intensity) || intensity < 4 || intensity > 80) throw new Error('La intensidad debe estar entre 4 y 80.');
  const image = value.image ?? '';
  if (typeof image !== 'string' || (image !== '' && !censorAssetPattern.test(image))) throw new Error('La imagen de censura no es válida.');
  const imageFit = value.imageFit ?? defaultCensor.imageFit;
  if (!censorImageFits.some(([id]) => id === imageFit)) throw new Error('El ajuste de la imagen no es válido.');
  const hotkey = typeof value.hotkey === 'string' ? value.hotkey.trim() : '';
  if (!hotkey) throw new Error('Elige un atajo para la censura.');
  const normalizedHotkey = normalizeShortcut(hotkey);
  if (!normalizedHotkey.includes('+')) throw new Error('El atajo de censura debe incluir Ctrl, Alt o Shift.');
  return { mode, color: color.toLowerCase(), opacity, intensity, image, imageFit, hotkey: normalizedHotkey };
}

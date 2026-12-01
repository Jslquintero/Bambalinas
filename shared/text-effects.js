export const textEffects = [
  ['solid', 'Sólido'],
  ['gradient', 'Gradiente'],
  ['neon', 'Neón'],
  ['cartoon', 'Caricatura'],
  ['pop', 'Pop'],
  ['gummy', 'Gummy'],
  ['prism', 'Prisma'],
];

export const textEffectIds = textEffects.map(([id]) => id);
export const textEffectLabels = Object.fromEntries(textEffects);

export const textEffectColorCounts = {
  solid: 1,
  gradient: 2,
  neon: 1,
  cartoon: 1,
  pop: 1,
  gummy: 1,
  prism: 5,
};

export const textEffectColorKeys = ['textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5'];

export const textEffectDefaults = {
  textEffect: 'solid',
  textEffectColor: '#ffffff',
  textEffectColor2: '#ffffff',
  textEffectColor3: '#7eeaff',
  textEffectColor4: '#b7a3ff',
  textEffectColor5: '#ffd166',
};

export function textEffectColorCount(effect) {
  return textEffectColorCounts[effect] || 1;
}

export function textEffectColors(value = {}, fallback = textEffectDefaults) {
  return textEffectColorKeys.map(key => {
    const color = value?.[key];
    return typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color) ? color : (fallback?.[key] ?? textEffectDefaults[key]);
  });
}

export function validateTextEffect(value, fallback = textEffectDefaults) {
  const effect = value?.textEffect === undefined ? fallback.textEffect : value.textEffect;
  if (!textEffectIds.includes(effect)) throw new Error('Efecto de texto inválido');
  const result = { textEffect: effect };
  for (const key of textEffectColorKeys) {
    const defaultValue = fallback?.[key] ?? textEffectDefaults[key];
    const color = value?.[key] === undefined ? defaultValue : value[key];
    if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) throw new Error('Color del efecto inválido');
    result[key] = color;
  }
  return result;
}

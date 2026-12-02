export function resolveWidth(config, referenceWidth = 1920) {
  if (config?.widthMode === 'percent') {
    const percent = Math.max(1, Math.min(100, Number(config.widthPercent) || 50));
    return Math.max(120, Math.round(referenceWidth * percent / 100));
  }
  return Math.max(1, Number(config?.width) || 420);
}

export function boardStyle(prefix, config) {
  const alpha = value => Math.round(value * 2.55).toString(16).padStart(2, '0');
  const color = (value, fallback) => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
  return {
    [`--${prefix}-width`]: config.width + 'px',
    [`--${prefix}-font-size`]: config.fontSize + 'px',
    [`--${prefix}-color`]: config.color,
    [`--${prefix}-background`]: config.background + alpha(config.opacity),
    [`--${prefix}-border`]: config.accent + alpha(config.borderOpacity),
    [`--${prefix}-radius`]: config.radius + 'px',
    [`--${prefix}-accent`]: config.accent,
    [`--${prefix}-text-effect-color`]: color(config.textEffectColor, config.color || '#ffffff'),
    [`--${prefix}-text-effect-color-2`]: color(config.textEffectColor2, config.accent || '#ffffff'),
    [`--${prefix}-text-effect-color-3`]: color(config.textEffectColor3, '#7eeaff'),
    [`--${prefix}-text-effect-color-4`]: color(config.textEffectColor4, '#b7a3ff'),
    [`--${prefix}-text-effect-color-5`]: color(config.textEffectColor5, '#ffd166'),
  };
}

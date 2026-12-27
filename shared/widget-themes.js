import { validateThemeCSS } from './custom-themes.js';
import { defaultActivity, validateActivity } from '../modules/activity/config.js';
import { defaultAuction, auctionStyles, validateAuction } from '../modules/auction/config.js';
import { bannerStyles, defaultBanners, validateBanners } from '../modules/banners/config.js';
import { defaultGifters, giftersStyles, validateGifters } from '../modules/gifters/config.js';
import { defaultLikes, likesStyles, validateLikes } from '../modules/likes/config.js';
import { defaultPoints, pointsStyles, validatePoints, validatePointsOverlay } from '../modules/points/config.js';
import { defaultSocial, resolveSocialDesign, socialStyles, validateSocial } from '../modules/social/config.js';
import { appearanceDefaults, playerStyles, validateSpotifyConfig } from './spotify.js';
import { rankFormats, rankThemes, statLabels } from './riot-rank.js';

export const widgetThemeFormat = 'bambalinas-widget-theme';
export const legacyWidgetThemeFormat = 'stream-buddy-widget-theme';
export const widgetThemeVersion = 1;
export const widgetThemeAccept = '.json,.css,.bmtheme,.sbtheme,application/json,text/css';
export const maxWidgetThemeFileSize = 200000;

const styleIds = list => list.map(item => Array.isArray(item) ? item[0] : item);
const styleLabels = list => Object.fromEntries(list.map(item => Array.isArray(item) ? item : [item, item]));

function appearanceKeys(value, keys) {
  const source = value && typeof value === 'object' ? value : {};
  const result = {};
  for (const key of keys) {
    if (source[key] === undefined || source[key] === null) continue;
    result[key] = cloneValue(source[key]);
  }
  return result;
}

function cloneValue(value) {
  return Array.isArray(value) ? [...value] : value;
}

function normalizeName(value, fallback) {
  const name = typeof value === 'string' ? value.trim() : '';
  const resolved = name || fallback || 'Tema de la comunidad';
  if (resolved.length > 60 || /[\r\n]/.test(resolved)) throw new Error('El nombre del tema debe tener hasta 60 caracteres en una línea.');
  return resolved;
}

function slug(value) {
  return String(value || 'tema').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'tema';
}

function validateRiotAppearance(value) {
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'theme') {
      if (typeof item !== 'string' || !Object.hasOwn(rankThemes, item)) throw new Error('Tema de la tarjeta inválido.');
      result.theme = item;
    } else if (key === 'format') {
      if (typeof item !== 'string' || !Object.hasOwn(rankFormats, item)) throw new Error('Formato de la tarjeta inválido.');
      result.format = item;
    } else if (key === 'fontFamily') {
      if (typeof item !== 'string' || !item.trim() || item.length > 100) throw new Error('Fuente de la tarjeta inválida.');
      result.fontFamily = item.trim();
    } else if (key === 'visibleStats') {
      if (!Array.isArray(item) || item.length > Object.keys(statLabels).length || item.some(stat => typeof stat !== 'string' || !Object.hasOwn(statLabels, stat))) {
        throw new Error('Estadísticas visibles inválidas.');
      }
      result.visibleStats = [...new Set(item)];
    } else if (key === 'historyLimit') {
      if (![5, 10].includes(item)) throw new Error('El historial debe mostrar 5 o 10 partidas.');
      result.historyLimit = item;
    } else if (key === 'championIcons') {
      if (typeof item !== 'boolean') throw new Error('Estado de los iconos de campeón inválido.');
      result.championIcons = item;
    }
  }
  return result;
}

const specs = {
  likes: {
    id: 'likes',
    label: 'Top likes',
    cssMax: 20000,
    styles: styleIds(likesStyles),
    styleLabels: styleLabels(likesStyles),
    styleKey: 'style',
    defaultStyle: 'classic',
    appearance: ['style', 'width', 'widthMode', 'widthPercent', 'fontSize', 'background', 'color', 'accent', 'opacity', 'borderOpacity', 'radius', 'position', 'flipHorizontal', 'showTitle', 'showTotal', 'textEffect', 'textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5', 'animateNames', 'pulseHearts'],
    validate: validateLikes,
    validateAppearance: value => validateLikes({ ...defaultLikes, ...value }),
  },
  gifters: {
    id: 'gifters',
    label: 'Top gifters',
    cssMax: 20000,
    styles: styleIds(giftersStyles),
    styleLabels: styleLabels(giftersStyles),
    styleKey: 'style',
    defaultStyle: 'classic',
    appearance: ['style', 'width', 'widthMode', 'widthPercent', 'fontSize', 'background', 'color', 'accent', 'opacity', 'borderOpacity', 'radius', 'position', 'flipHorizontal', 'showTitle', 'showTotal', 'textEffect', 'textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5', 'animateNames', 'pulseGifts'],
    validate: validateGifters,
    validateAppearance: value => validateGifters({ ...defaultGifters, ...value }),
  },
  points: {
    id: 'points',
    label: 'Puntos del canal',
    cssMax: 20000,
    styles: styleIds(pointsStyles),
    styleLabels: styleLabels(pointsStyles),
    styleKey: 'style',
    defaultStyle: 'classic',
    appearance: ['style', 'width', 'widthMode', 'widthPercent', 'fontSize', 'background', 'color', 'accent', 'opacity', 'borderOpacity', 'radius', 'position', 'flipHorizontal', 'showTitle', 'showTotal', 'showBanner', 'bannerDuration', 'textEffect', 'textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5', 'animateNames', 'pulsePoints'],
    validate: validatePoints,
    validateAppearance: value => validatePointsOverlay({ ...defaultPoints.overlay, ...value }),
  },
  auction: {
    id: 'auction',
    label: 'Subasta',
    cssMax: 20000,
    styles: styleIds(auctionStyles),
    styleLabels: styleLabels(auctionStyles),
    styleKey: 'style',
    defaultStyle: 'classic',
    appearance: ['style', 'width', 'widthMode', 'widthPercent', 'fontSize', 'background', 'color', 'accent', 'opacity', 'borderOpacity', 'radius', 'position', 'flipHorizontal', 'showTitle', 'showItem', 'showTimer', 'showTotal', 'showRanking', 'textEffect', 'textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5', 'pulseLeader'],
    validate: validateAuction,
    validateAppearance: value => validateAuction({ ...defaultAuction, ...value }),
  },
  activity: {
    id: 'activity',
    label: 'Chat y eventos',
    cssMax: 20000,
    styles: ['default'],
    styleLabels: { default: 'Clásico' },
    styleKey: 'style',
    defaultStyle: 'default',
    appearance: ['style', 'width', 'widthMode', 'widthPercent', 'fontSize', 'gap', 'padding', 'background', 'color', 'accent', 'nameColorTiktok', 'nameColorTwitch', 'opacity', 'contentOpacity', 'borderOpacity', 'borderWidth', 'radius', 'fontFamily', 'position', 'animation', 'showHeader', 'showStatus', 'showCounters', 'showIcons', 'showAvatars', 'showPlatform', 'showTime', 'timeFormat', 'hideCommands', 'maxEvents', 'order'],
    validate: validateActivity,
    validateAppearance: value => validateActivity({ ...defaultActivity, ...value }),
  },
  banners: {
    id: 'banners',
    label: 'Anuncios rotativos',
    cssMax: 4000,
    styles: styleIds(bannerStyles),
    styleLabels: styleLabels(bannerStyles),
    styleKey: 'style',
    defaultStyle: 'corporate',
    appearance: ['layout', 'style', 'fit', 'fitToCreative', 'width', 'height', 'background', 'color', 'accent', 'textEffect', 'textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5', 'opacity', 'borderOpacity', 'borderWidth', 'radius', 'padding', 'position', 'showLabel', 'showProgress', 'showCaption', 'showAdvertiser', 'imageMotion', 'animation', 'exitAnimation', 'transition'],
    validate: validateBanners,
    validateAppearance: value => validateBanners({ ...defaultBanners, ...value }),
  },
  social: {
    id: 'social',
    label: 'Redes sociales',
    cssMax: 12000,
    styles: styleIds(socialStyles),
    styleLabels: styleLabels(socialStyles),
    styleKey: 'style',
    defaultStyle: 'clean',
    appearance: ['layout', 'style', 'animation', 'textAnimation', 'textAnimationDuration', 'fontFamily', 'fontWeight', 'fontSize', 'width', 'background', 'color', 'accent', 'opacity', 'borderOpacity', 'borderStyle', 'borderWidth', 'borderEffect', 'cornerStyle', 'radius', 'radiusTL', 'radiusTR', 'radiusBR', 'radiusBL', 'showIcon', 'iconPadding', 'iconGlow', 'iconShape', 'iconBackdropStyle', 'showLabel', 'showHandle', 'showUrl', 'iconSize', 'qrSize', 'qrPalette', 'qrShape', 'customHeight', 'imagePositionX', 'imagePositionY', 'imageWidth', 'imageHeight', 'imageGap', 'imageFit', 'imageOffsetX', 'imageOffsetY', 'imageZoom', 'imageRadius', 'imageCorners', 'imageRadiusTL', 'imageRadiusTR', 'imageRadiusBR', 'imageRadiusBL', 'imageShadow', 'cardShadow', 'textShadow', 'textEffect', 'textEffectColor', 'textEffectColor2', 'textEffectColor3', 'textEffectColor4', 'textEffectColor5', 'shadowColor'],
    validate: validateSocial,
    validateAppearance: value => validateSocial({ ...defaultSocial, ...value }),
  },
  spotify: {
    id: 'spotify',
    label: 'Canción actual',
    cssMax: 12000,
    styles: playerStyles,
    styleLabels: Object.fromEntries(playerStyles.map(style => [style, style])),
    styleKey: 'playerStyle',
    defaultStyle: 'compact',
    appearance: ['playerStyle', 'coverStyle', 'theme', 'coverGlow', 'coverBlur', 'magicColors', 'cardShadow', 'tintColor', 'revealAnimation', 'exitAnimation', 'titleMotion', 'hideVisualizer', 'outputWidth', 'outputHeight'],
    validate: validateSpotifyConfig,
    validateAppearance: value => validateSpotifyConfig({ ...appearanceDefaults, ...value }),
  },
  riot: {
    id: 'riot',
    label: 'Tarjeta de rango',
    cssMax: 48000,
    allowLayers: true,
    styles: Object.keys(rankThemes),
    styleLabels: rankThemes,
    styleKey: 'theme',
    defaultStyle: 'original',
    appearance: ['theme', 'format', 'fontFamily', 'visibleStats', 'historyLimit', 'championIcons'],
    validate: null,
    validateAppearance: validateRiotAppearance,
  },
};

export function widgetThemeSpec(widget) {
  const spec = specs[widget];
  if (!spec) throw new Error('Widget de tema desconocido.');
  return spec;
}

export function widgetThemeStyleLabel(widget, style) {
  const spec = widgetThemeSpec(widget);
  return spec.styleLabels[style] || style || 'Tema';
}

export function widgetThemeDefaultName(widget, style) {
  const spec = widgetThemeSpec(widget);
  return spec.label + ' · ' + (spec.styleLabels[style] || style || 'Tema');
}

export function widgetThemeAppearance(widget, source) {
  const spec = widgetThemeSpec(widget);
  return appearanceKeys(source, spec.appearance);
}

export function widgetThemeAppearancePatch(widget, appearance) {
  const spec = widgetThemeSpec(widget);
  if (appearance === undefined || appearance === null) return {};
  if (typeof appearance !== 'object' || Array.isArray(appearance)) throw new Error('La apariencia del tema no es válida.');
  const source = { ...appearance };
  if (['likes', 'gifters', 'auction'].includes(spec.id) && source.rgbNames !== undefined) {
    if (source.rgbNames === true && source.textEffect === undefined) source.textEffect = 'prism';
    delete source.rgbNames;
  }
  if (spec.id === 'activity') {
    const legacyNameColor = source.userColor !== undefined ? source.userColor : source.nameColor;
    if (legacyNameColor !== undefined) {
      if (source.nameColorTiktok === undefined) source.nameColorTiktok = legacyNameColor;
      if (source.nameColorTwitch === undefined) source.nameColorTwitch = legacyNameColor;
    }
    delete source.userColor;
    delete source.nameColor;
  }
  const allowed = new Set(spec.appearance);
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new Error('El tema incluye un ajuste no compatible con ' + spec.label + ': ' + key + '.');
  }
  const filtered = appearanceKeys(source, spec.appearance);
  if (!Object.keys(filtered).length) return {};
  const validated = spec.validateAppearance(filtered);
  return Object.fromEntries(Object.keys(filtered).map(key => [key, validated[key]]));
}

export function createWidgetTheme({ widget, name, style, css, appearance } = {}) {
  const spec = widgetThemeSpec(widget);
  const styleId = style || (appearance && typeof appearance === 'object' ? appearance[spec.styleKey] : undefined) || spec.defaultStyle;
  if (!spec.styles.includes(styleId)) throw new Error('El estilo del tema no pertenece a ' + spec.label + '.');
  if (typeof css !== 'string') throw new Error('El tema no incluye CSS.');
  const normalizedCss = validateThemeCSS(css, { maxLength: spec.cssMax, allowLayers: spec.allowLayers });
  if (!normalizedCss.trim()) throw new Error('Añade CSS antes de exportar el tema.');
  const normalizedAppearance = widgetThemeAppearancePatch(widget, appearance);
  if (normalizedAppearance[spec.styleKey] !== undefined && normalizedAppearance[spec.styleKey] !== styleId) {
    throw new Error('El estilo del tema no coincide con su apariencia.');
  }
  normalizedAppearance[spec.styleKey] = styleId;
  return {
    format: widgetThemeFormat,
    version: widgetThemeVersion,
    widget: spec.id,
    name: normalizeName(name, widgetThemeDefaultName(spec.id, styleId)),
    style: styleId,
    appearance: normalizedAppearance,
    css: normalizedCss,
    createdAt: new Date().toISOString(),
  };
}

export function validateWidgetTheme(value, { expectedWidget, fallbackName, fallbackStyle } = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('El archivo de tema no es válido.');
  if (value.format !== widgetThemeFormat && value.format !== legacyWidgetThemeFormat) throw new Error('El archivo no es un tema de widget de Bambalinas.');
  if (value.version !== widgetThemeVersion) throw new Error('La versión del tema no es compatible con esta versión de Bambalinas.');
  const widget = value.widget || expectedWidget;
  if (!widget) throw new Error('El tema no indica a qué widget pertenece.');
  const spec = widgetThemeSpec(widget);
  if (expectedWidget && spec.id !== expectedWidget) throw new Error('Este tema pertenece a ' + spec.label + ', no a ' + widgetThemeSpec(expectedWidget).label + '.');
  const appearanceStyle = value.appearance && typeof value.appearance === 'object' && !Array.isArray(value.appearance) ? value.appearance[spec.styleKey] : undefined;
  const styleId = value.style || appearanceStyle || fallbackStyle || spec.defaultStyle;
  if (!spec.styles.includes(styleId)) throw new Error('El estilo del tema no pertenece a ' + spec.label + '.');
  if (typeof value.css !== 'string') throw new Error('El tema no incluye CSS.');
  const css = validateThemeCSS(value.css, { maxLength: spec.cssMax, allowLayers: spec.allowLayers });
  if (!css.trim()) throw new Error('El tema no incluye CSS.');
  const appearance = widgetThemeAppearancePatch(spec.id, value.appearance);
  if (appearance[spec.styleKey] !== undefined && appearance[spec.styleKey] !== styleId) throw new Error('El estilo del tema no coincide con su apariencia.');
  appearance[spec.styleKey] = styleId;
  const createdAt = typeof value.createdAt === 'string' && value.createdAt.length <= 40 ? value.createdAt : new Date().toISOString();
  return {
    format: widgetThemeFormat,
    version: widgetThemeVersion,
    widget: spec.id,
    name: normalizeName(value.name, fallbackName || widgetThemeDefaultName(spec.id, styleId)),
    style: styleId,
    appearance,
    css,
    createdAt,
  };
}

export function parseWidgetTheme(text, { widget, style, name } = {}) {
  if (typeof text !== 'string') throw new Error('El archivo de tema no es válido.');
  const source = text.replace(/^\uFEFF/, '').trim();
  if (!source) throw new Error('El archivo de tema está vacío.');
  if (source.startsWith('{')) {
    let data;
    try { data = JSON.parse(source); }
    catch { throw new Error('El archivo de tema no contiene un JSON válido.'); }
    return validateWidgetTheme(data, { expectedWidget: widget, fallbackName: name, fallbackStyle: style });
  }
  const spec = widgetThemeSpec(widget);
  const css = validateThemeCSS(source, { maxLength: spec.cssMax, allowLayers: spec.allowLayers });
  if (!css.trim()) throw new Error('El archivo de tema está vacío.');
  const styleId = style || spec.defaultStyle;
  if (!spec.styles.includes(styleId)) throw new Error('El estilo actual no es válido para ' + spec.label + '.');
  return {
    format: widgetThemeFormat,
    version: widgetThemeVersion,
    widget: spec.id,
    name: normalizeName(name, widgetThemeDefaultName(spec.id, styleId)),
    style: styleId,
    appearance: { [spec.styleKey]: styleId },
    css,
    createdAt: new Date().toISOString(),
  };
}

export function widgetThemeFileName(theme) {
  const spec = widgetThemeSpec(theme?.widget);
  return spec.id + '-' + slug(theme.style || spec.defaultStyle) + '-' + slug(theme.name) + '.bmtheme.json';
}

export function applyPointsWidgetTheme(config, theme) {
  const patch = widgetThemeAppearancePatch('points', theme.appearance);
  if (patch.width !== undefined && patch.widthMode === undefined) patch.widthMode = 'px';
  return validatePointsOverlay({
    ...config,
    ...patch,
    style: theme.style || patch.style || config.style,
    customCss: theme.css,
    cssEnabled: true,
  });
}

export function applyActivityWidgetTheme(config, theme) {
  const patch = widgetThemeAppearancePatch('activity', theme.appearance);
  delete patch.style;
  return validateActivity({
    ...config,
    ...patch,
    customCss: theme.css,
    cssEnabled: true,
  });
}

export function applySimpleWidgetTheme(widget, config, theme) {
  const spec = widgetThemeSpec(widget);
  if (!['likes', 'gifters', 'auction', 'banners'].includes(spec.id)) throw new Error('Este widget necesita un aplicador específico.');
  const patch = widgetThemeAppearancePatch(spec.id, theme.appearance);
  if (patch.width !== undefined && patch.widthMode === undefined) patch.widthMode = 'px';
  return spec.validate({
    ...config,
    ...patch,
    style: theme.style || patch.style || config.style,
    customCss: theme.css,
    cssEnabled: true,
  });
}

export function applySpotifyWidgetTheme(config, theme) {
  const patch = widgetThemeAppearancePatch('spotify', theme.appearance);
  const style = theme.style || patch.playerStyle || config.playerStyle || 'compact';
  return validateSpotifyConfig({
    ...config,
    ...patch,
    playerStyle: style,
    customCss: { ...(config.customCss && typeof config.customCss === 'object' ? config.customCss : {}), [style]: theme.css },
    cssEnabled: true,
  });
}

export function applySocialWidgetTheme(config, channelId, theme) {
  const channel = config.channels?.find(item => item.id === channelId);
  if (!channel) throw new Error('La red seleccionada ya no existe.');
  const resolved = resolveSocialDesign(config, channel);
  const patch = widgetThemeAppearancePatch('social', theme.appearance);
  const style = theme.style || patch.style || resolved.style;
  const layout = patch.layout || channel.layout || config.layout;
  delete patch.layout;
  delete patch.style;
  const design = {
    ...(channel.design && typeof channel.design === 'object' ? channel.design : {}),
    ...patch,
    style,
    customCss: { ...(resolved.customCss && typeof resolved.customCss === 'object' ? resolved.customCss : {}), [style]: theme.css },
    cssEnabled: true,
  };
  return validateSocial({
    ...config,
    channels: config.channels.map(item => item.id === channelId ? { ...channel, layout, design } : item),
  });
}

export function riotThemePatch(theme) {
  const patch = widgetThemeAppearancePatch('riot', theme.appearance);
  return { ...patch, stylesheet: theme.css, cssEnabled: true };
}

import { validateThemeCSS } from '../../shared/custom-themes.js';

export const activityOutputPath = '/?activity-output=1#tiktok.studio';

// Salida limpia para fuentes o muelles de OBS: nunca abre la ventana flotante.
export const activitySourcePath = '/?activity-output=1&source=1#tiktok.studio';

export const activityTypes = [
  ['comment', 'Chat', 'Comentarios del chat'],
  ['follow', 'Seguidores', 'Nuevos seguidores'],
  ['share', 'Compartidos', 'Veces que comparten el directo'],
  ['gift', 'Regalos', 'Regalos recibidos'],
  ['sub', 'Suscripciones', 'Super Fan y suscripciones'],
  ['chest', 'Cofres', 'Cofres y sobres del directo'],
  ['join', 'Entradas', 'Espectadores que entran al directo'],
];

export const activityTypeIds = activityTypes.map(([id]) => id);

export const activityPlatforms = [
  ['tiktok', 'TikTok'],
  ['twitch', 'Twitch'],
];

// Tipos que puede emitir cada plataforma. El editor muestra una sección por
// plataforma para activar o desactivar sus eventos por separado.
export const activityPlatformTypeIds = {
  tiktok: ['comment', 'follow', 'share', 'gift', 'sub', 'chest', 'join'],
  twitch: ['comment', 'follow', 'gift', 'sub'],
};

// En Twitch los regalos son bits y no existe Super Fan. El editor usa estas
// etiquetas en la sección de Twitch sin cambiar el vocabulario de TikTok.
export const activityPlatformTypeMeta = {
  twitch: {
    gift: { label: 'Bits', description: 'Bits enviados en el chat' },
    sub: { label: 'Suscripciones', description: 'Suscripciones y resubs' },
  },
};

export const activityAnimations = [
  ['slide', 'Deslizar'],
  ['fade', 'Desvanecer'],
  ['pop', 'Aparecer'],
  ['none', 'Sin animación'],
];

export const activityFonts = [
  ['sans', 'Sans serif'],
  ['serif', 'Serif'],
  ['mono', 'Monoespaciada'],
  ['arial', 'Arial'],
  ['georgia', 'Georgia'],
  ['verdana', 'Verdana'],
  ['trebuchet', 'Trebuchet MS'],
  ['impact', 'Impact'],
  ['courier', 'Courier New'],
];

const googleFontPattern = /^google:[a-f0-9]{24}$/;

function allActivityTypes() {
  return Object.fromEntries(activityTypeIds.map(id => [id, true]));
}

export const activitySchemaVersion = 2;

export const defaultActivity = {
  schemaVersion: activitySchemaVersion,
  enabled: true,
  title: 'Actividad',
  showHeader: true,
  showStatus: true,
  showCounters: true,
  showViewers: true,
  showIcons: true,
  showAvatars: true,
  showPlatform: true,
  showTime: false,
  timeFormat: '24',
  hideCommands: false,
  placeholder: 'Los regalos y suscripciones aparecerán aquí.',
  position: 'top-left',
  maxEvents: 8,
  order: 'bottom',
  width: 380,
  widthMode: 'px',
  widthPercent: 28,
  fontSize: 15,
  gap: 8,
  background: '#0f1012',
  color: '#f4f5f6',
  accent: '#b9f678',
  nameColorTiktok: '#fe2c55',
  nameColorTwitch: '#9146ff',
  opacity: 92,
  borderOpacity: 18,
  borderWidth: 1,
  radius: 14,
  padding: 14,
  contentOpacity: 100,
  animation: 'slide',
  fontFamily: 'sans',
  customCss: '',
  cssEnabled: true,
  platformTypes: {
    tiktok: allActivityTypes(),
    twitch: allActivityTypes(),
  },
  window: { opacity: 100, clickThrough: false, alwaysOnTop: true, decorated: false, skipTaskbar: true },
};

export const activityTypeMeta = {
  comment: { icon: 'comment', label: 'escribió', color: '#8be9fd' },
  follow: { icon: 'follow', label: 'comenzó a seguirte', color: '#ff8fb1' },
  share: { icon: 'share', label: 'compartió el directo', color: '#7aa2ff' },
  gift: { icon: 'gift', label: 'envió un regalo', color: '#ffd166' },
  sub: { icon: 'sub', label: 'se suscribió', color: '#c8a6ff' },
  chest: { icon: 'chest', label: 'abrió un cofre', color: '#ffa94d' },
  join: { icon: 'join', label: 'entró al directo', color: '#9aa7b8' },
};

export const activitySamples = {
  comment: { platform: 'tiktok', user: 'Ana', text: '¡Hola a todos! ¿Cómo están?' },
  follow: { platform: 'twitch', user: 'María' },
  share: { platform: 'tiktok', user: 'Luis' },
  gift: { platform: 'tiktok', user: 'Carlos', gift: 'Rosa', count: 3 },
  sub: { platform: 'twitch', user: 'Sofía', subKind: 'subscribe' },
  chest: { platform: 'tiktok', user: 'Pedro', coins: 50 },
  join: { platform: 'tiktok', user: 'Diego' },
};

export function activityEventType(kind) {
  if (kind === 'superfan' || kind === 'sub') return 'sub';
  return activityTypeIds.includes(kind) ? kind : '';
}

export function safeAvatar(value) {
  if (typeof value !== 'string' || value.length > 4096) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

function oneLine(value) {
  return typeof value === 'string' && !/[\r\n]/.test(value);
}

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function cleanActivityEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
  const type = activityEventType(event.kind);
  if (!type) return null;
  const user = cleanText(event.user, 80) || 'usuario';
  const result = {
    type,
    platform: event.platform === 'twitch' ? 'twitch' : 'tiktok',
    userId: cleanText(event.userId, 128),
    user,
    avatar: safeAvatar(event.avatar),
    messageId: cleanText(event.messageId, 128),
    createdAt: Number.isSafeInteger(event.createdAt) && event.createdAt > 0 ? event.createdAt : Date.now(),
  };
  if (type === 'comment') {
    const text = cleanText(event.text, 500);
    if (!text) return null;
    result.text = text;
  }
  if (type === 'gift') {
    result.gift = cleanText(event.gift, 80) || 'Regalo';
    result.count = Number.isSafeInteger(event.count) && event.count > 0 ? Math.min(event.count, 1000000) : 1;
    result.diamonds = Number.isSafeInteger(event.diamonds) && event.diamonds > 0 ? event.diamonds : 0;
  }
  if (type === 'sub') {
    result.subKind = event.kind === 'superfan' || event.subKind === 'superfan'
      ? 'superfan'
      : ['gift', 'resub'].includes(event.subKind) ? event.subKind : 'subscribe';
    result.count = Number.isSafeInteger(event.count) && event.count > 0 ? Math.min(event.count, 1000000) : 1;
    result.months = Number.isSafeInteger(event.months) && event.months > 0 ? Math.min(event.months, 1000000) : 0;
  }
  if (type === 'chest') {
    result.coins = Number.isSafeInteger(event.coins) && event.coins > 0 ? Math.min(event.coins, 100000000) : 0;
  }
  return result;
}

function mergePlatformTypes(input, value) {
  // Las configuraciones anteriores compartían un único mapa `types`. Se copia a
  // ambas plataformas la primera vez para no perder lo que el usuario ocultó.
  const legacy = input && !input.platformTypes && input.types && typeof input.types === 'object' && !Array.isArray(input.types)
    ? input.types
    : {};
  const source = value.platformTypes && typeof value.platformTypes === 'object' && !Array.isArray(value.platformTypes)
    ? value.platformTypes
    : {};
  value.platformTypes = {};
  for (const [platform] of activityPlatforms) {
    value.platformTypes[platform] = {
      ...defaultActivity.platformTypes[platform],
      ...legacy,
      ...(source[platform] || {}),
    };
  }
}

export function migrateActivity(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const value = { ...defaultActivity, ...input };
  // Las versiones anteriores guardaban un único color (nameColor o userColor)
  // para todos los nombres; se conserva en ambas plataformas.
  const legacyNameColor = input.userColor !== undefined ? input.userColor : input.nameColor;
  if (input.nameColorTiktok == null && legacyNameColor !== undefined) value.nameColorTiktok = legacyNameColor;
  if (input.nameColorTwitch == null && legacyNameColor !== undefined) value.nameColorTwitch = legacyNameColor;
  mergePlatformTypes(input, value);
  value.window = { ...defaultActivity.window, ...(input.window || {}) };
  // Las ventanas flotantes se ocultan de la barra de tareas desde la versión 2.
  if (input.schemaVersion !== activitySchemaVersion) value.window.skipTaskbar = true;
  if (value.fontFamily === 'rounded') value.fontFamily = 'sans';
  if (!['12', '24'].includes(value.timeFormat)) value.timeFormat = '24';
  value.schemaVersion = activitySchemaVersion;
  return validateActivity(value);
}

export function validateActivity(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración de actividad inválida');
  const value = { ...defaultActivity, ...input };
  mergePlatformTypes(input, value);
  value.window = { ...defaultActivity.window, ...(input.window || {}) };
  const result = { schemaVersion: activitySchemaVersion };
  for (const key of ['enabled', 'showHeader', 'showStatus', 'showCounters', 'showViewers', 'showIcons', 'showAvatars', 'showPlatform', 'showTime', 'hideCommands', 'cssEnabled']) {
    if (typeof value[key] !== 'boolean') throw new Error('Estado inválido: ' + key);
    result[key] = value[key];
  }
  if (!oneLine(value.title) || !value.title.trim() || value.title.trim().length > 40) throw new Error('El título debe tener entre 1 y 40 caracteres');
  result.title = value.title.trim();
  if (!oneLine(value.placeholder) || value.placeholder.trim().length > 160) throw new Error('El texto de espera debe tener hasta 160 caracteres');
  result.placeholder = value.placeholder.trim();
  if (!['top', 'bottom'].includes(value.order)) throw new Error('Orden de la lista inválido');
  result.order = value.order;
  if (!['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'].includes(value.position)) throw new Error('Posición inválida');
  result.position = value.position;
  if (!activityAnimations.some(([id]) => id === value.animation)) throw new Error('Animación inválida');
  result.animation = value.animation;
  if (!activityFonts.some(([id]) => id === value.fontFamily) && !googleFontPattern.test(value.fontFamily)) throw new Error('Tipografía inválida');
  result.fontFamily = value.fontFamily;
  if (!['12', '24'].includes(value.timeFormat)) throw new Error('Formato de hora inválido');
  result.timeFormat = value.timeFormat;
  if (!['px', 'percent'].includes(value.widthMode)) throw new Error('Unidad de ancho inválida');
  result.widthMode = value.widthMode;
  for (const [key, min, max] of [
    ['maxEvents', 1, 50],
    ['width', 240, 1600],
    ['widthPercent', 10, 100],
    ['fontSize', 10, 40],
    ['gap', 0, 24],
    ['opacity', 0, 100],
    ['contentOpacity', 0, 100],
    ['borderOpacity', 0, 100],
    ['borderWidth', 0, 6],
    ['radius', 0, 60],
    ['padding', 0, 40],
  ]) {
    if (!Number.isInteger(value[key]) || value[key] < min || value[key] > max) throw new Error('Valor inválido: ' + key);
    result[key] = value[key];
  }
  for (const key of ['background', 'color', 'accent', 'nameColorTiktok', 'nameColorTwitch']) {
    if (typeof value[key] !== 'string' || !/^#[a-f0-9]{6}$/i.test(value[key])) throw new Error('Color inválido: ' + key);
    result[key] = value[key];
  }
  result.customCss = validateThemeCSS(value.customCss);
  result.platformTypes = {};
  for (const [platform] of activityPlatforms) {
    result.platformTypes[platform] = {};
    for (const id of activityTypeIds) {
      const enabled = value.platformTypes?.[platform]?.[id];
      if (typeof enabled !== 'boolean') throw new Error('Estado inválido del evento: ' + platform + '/' + id);
      result.platformTypes[platform][id] = enabled;
    }
  }
  const window = value.window;
  if (!window || typeof window !== 'object' || Array.isArray(window)) throw new Error('Configuración de ventana inválida');
  if (!Number.isInteger(window.opacity) || window.opacity < 20 || window.opacity > 100) throw new Error('Opacidad de ventana inválida');
  for (const key of ['clickThrough', 'alwaysOnTop', 'decorated', 'skipTaskbar']) {
    if (typeof window[key] !== 'boolean') throw new Error('Configuración de ventana inválida: ' + key);
  }
  result.window = {
    opacity: window.opacity,
    clickThrough: window.clickThrough,
    alwaysOnTop: window.alwaysOnTop,
    decorated: window.decorated,
    skipTaskbar: window.skipTaskbar,
  };
  return result;
}

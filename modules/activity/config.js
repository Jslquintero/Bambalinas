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
  userColor: '#ffffff',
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
  types: { comment: true, follow: true, share: true, gift: true, sub: true, chest: true, join: true },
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
  comment: { user: 'Ana', text: '¡Hola a todos! ¿Cómo están?' },
  follow: { user: 'María' },
  share: { user: 'Luis' },
  gift: { user: 'Carlos', gift: 'Rosa', count: 3 },
  sub: { user: 'Sofía', subKind: 'subscribe' },
  chest: { user: 'Pedro', coins: 50 },
  join: { user: 'Diego' },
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
    result.subKind = event.kind === 'superfan' || event.subKind === 'superfan' ? 'superfan' : 'subscribe';
  }
  if (type === 'chest') {
    result.coins = Number.isSafeInteger(event.coins) && event.coins > 0 ? Math.min(event.coins, 100000000) : 0;
  }
  return result;
}

export function migrateActivity(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const value = { ...defaultActivity, ...input };
  value.types = { ...defaultActivity.types, ...(input.types || {}) };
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
  value.types = { ...defaultActivity.types, ...(input.types || {}) };
  value.window = { ...defaultActivity.window, ...(input.window || {}) };
  const result = { schemaVersion: activitySchemaVersion };
  for (const key of ['enabled', 'showHeader', 'showStatus', 'showCounters', 'showViewers', 'showIcons', 'showAvatars', 'showTime', 'hideCommands', 'cssEnabled']) {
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
  for (const key of ['background', 'color', 'accent', 'userColor']) {
    if (typeof value[key] !== 'string' || !/^#[a-f0-9]{6}$/i.test(value[key])) throw new Error('Color inválido: ' + key);
    result[key] = value[key];
  }
  result.customCss = validateThemeCSS(value.customCss);
  result.types = {};
  for (const id of activityTypeIds) {
    if (typeof value.types?.[id] !== 'boolean') throw new Error('Estado inválido del evento: ' + id);
    result.types[id] = value.types[id];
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

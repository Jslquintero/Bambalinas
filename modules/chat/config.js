export const chatOutputPath = '/?chat-output=1#tiktok.studio';

export const chatPlatforms = [
  ['tiktok', 'TikTok'],
  ['twitch', 'Twitch'],
];

export const chatFonts = [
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

export const chatWeights = [
  [400, 'Normal'],
  [600, 'Seminegrita'],
  [700, 'Negrita'],
  [800, 'Extra negrita'],
  [900, 'Máxima'],
];

// Paleta inspirada en los colores clásicos de NicoNico Douga. El blanco se
// repite a propósito para que la mayoría de comentarios mantengan el estilo
// limpio y solo algunos destaquen con color.
export const chatPalette = [
  '#ffffff',
  '#ffffff',
  '#ffffff',
  '#ff6b6b',
  '#ffd93d',
  '#6bcb77',
  '#4d96ff',
  '#ff9ff3',
  '#ffa94d',
  '#a78bfa',
];

export const chatSamples = [
  { user: 'Ana', text: '¡Hola a todos!' },
  { user: 'Kira', text: '88888888' },
  { user: 'Luis', text: 'GG' },
  { user: 'Mika', text: 'かわいい！' },
  { user: 'Ren', text: '草' },
  { user: 'Sofía', text: '¿Cómo están?' },
  { user: 'Dani', text: '¡Qué buena jugada!' },
  { user: 'Yui', text: 'がんばれ！' },
  { user: 'Carlos', text: 'JAJAJA' },
  { user: 'Neko', text: 'にゃー' },
  { user: 'Elena', text: '¡Vamos!' },
  { user: 'Hiro', text: 'うまい！' },
];

const googleFontPattern = /^google:[a-f0-9]{24}$/;

export const chatSchemaVersion = 1;

export const defaultChat = {
  schemaVersion: chatSchemaVersion,
  enabled: true,
  // El overlay muestra un solo chat a la vez: mezclar mensajes de TikTok y
  // Twitch en la misma salida complica la moderación del directo.
  platform: 'tiktok',
  charLimit: 250,
  hideCommands: true,
  hiddenUsers: [],
  showName: false,
  maxOnScreen: 30,
  speed: 9,
  fontSize: 30,
  fontFamily: 'sans',
  fontWeight: 700,
  color: '#ffffff',
  outline: '#000000',
  outlineWidth: 2,
  opacity: 100,
  colorize: true,
  lanes: 0,
  areaTop: 0,
  areaHeight: 100,
  laneGap: 8,
  direction: 'rtl',
};

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function normalizeHiddenUsers(value) {
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\n,]/)
      : [];
  return [...new Set(list
    .map(item => cleanText(item, 64).replace(/^@/, '').toLowerCase())
    .filter(Boolean))].slice(0, 100);
}

// Tiempo mínimo antes de lanzar otro mensaje en la misma fila. Como todos
// cruzan en el mismo tiempo, los más anchos se mueven más rápido: hay que
// esperar según el más ancho de los dos para que el nuevo no alcance al anterior.
export function chatLaneWait(width, previousWidth, duration, viewport) {
  const reference = Math.max(Number(width) || 0, Number(previousWidth) || 0);
  const screen = Number(viewport) || 1280;
  return Math.max(500, (Number(duration) || 0) * reference / (reference + screen)) + 250;
}

export function chatColorForUser(user) {
  const name = String(user ?? '');
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.codePointAt(0)) >>> 0;
  return chatPalette[hash % chatPalette.length];
}

// Convierte un comentario del chat en el mensaje que se anima en pantalla.
// Los eventos de TikTok llegan sin plataforma; los de Twitch ya vienen
// normalizados desde el centro.
export function cleanChatEvent(event, config = defaultChat) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
  if (event.kind !== 'comment') return null;
  const platform = event.platform === 'twitch' ? 'twitch' : 'tiktok';
  if (platform !== config.platform) return null;
  const user = cleanText(event.user, 80) || 'usuario';
  const text = cleanText(event.text, 2000);
  if (!text) return null;
  if (text.length > config.charLimit) return null;
  if (config.hideCommands && text.startsWith('!')) return null;
  const hidden = new Set(normalizeHiddenUsers(config.hiddenUsers));
  if (hidden.has(user.toLowerCase().replace(/^@/, ''))) return null;
  return {
    user,
    text,
    platform,
    createdAt: Number.isSafeInteger(event.createdAt) && event.createdAt > 0 ? event.createdAt : Date.now(),
  };
}

export function migrateChat(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const value = { ...defaultChat, ...input };
  if (value.fontFamily === 'rounded') value.fontFamily = 'sans';
  value.schemaVersion = chatSchemaVersion;
  return validateChat(value);
}

export function validateChat(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración del chat inválida');
  const value = { ...defaultChat, ...input };
  const result = { schemaVersion: chatSchemaVersion };
  for (const key of ['enabled', 'hideCommands', 'showName', 'colorize']) {
    if (typeof value[key] !== 'boolean') throw new Error('Estado inválido: ' + key);
    result[key] = value[key];
  }
  if (!chatPlatforms.some(([id]) => id === value.platform)) throw new Error('Plataforma del chat inválida');
  result.platform = value.platform;
  if (!['rtl', 'ltr'].includes(value.direction)) throw new Error('Dirección del chat inválida');
  result.direction = value.direction;
  if (!chatFonts.some(([id]) => id === value.fontFamily) && !googleFontPattern.test(value.fontFamily)) throw new Error('Tipografía inválida');
  result.fontFamily = value.fontFamily;
  for (const [key, min, max] of [
    ['charLimit', 1, 500],
    ['maxOnScreen', 1, 60],
    ['speed', 3, 30],
    ['fontSize', 10, 80],
    ['fontWeight', 300, 900],
    ['outlineWidth', 0, 8],
    ['opacity', 0, 100],
    ['lanes', 0, 20],
    ['areaTop', 0, 100],
    ['areaHeight', 10, 100],
    ['laneGap', 0, 30],
  ]) {
    if (!Number.isInteger(value[key]) || value[key] < min || value[key] > max) throw new Error('Valor inválido: ' + key);
    result[key] = value[key];
  }
  if (result.areaTop + result.areaHeight > 100) throw new Error('La zona del chat se sale de la pantalla');
  for (const key of ['color', 'outline']) {
    if (typeof value[key] !== 'string' || !/^#[a-f0-9]{6}$/i.test(value[key])) throw new Error('Color inválido: ' + key);
    result[key] = value[key];
  }
  result.hiddenUsers = normalizeHiddenUsers(value.hiddenUsers);
  return result;
}

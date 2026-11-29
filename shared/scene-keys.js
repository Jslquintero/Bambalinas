const specialKeys = new Map(Object.entries({
  Backspace: 0x08, Enter: 0x0d, Escape: 0x1b, Space: 0x20,
  PageUp: 0x21, PageDown: 0x22, End: 0x23, Home: 0x24,
  ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28,
  Insert: 0x2d, Delete: 0x2e, '`': 0xc0,
}));
const modifiers = new Map([['Ctrl', 0x11], ['Alt', 0x12], ['Shift', 0x10]]);
const modifierOrder = ['Ctrl', 'Alt', 'Shift'];
export const sceneKeys = [...specialKeys.keys(), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...Array.from({length:24}, (_, i) => 'F' + (i + 1))];
const aliases = new Map(Object.entries({
  BACKQUOTE: '`', TILDE: '`', DEL: 'Delete', SUPR: 'Delete', PGDN: 'PageDown',
  'AVPÁG': 'PageDown', 'AVPAG': 'PageDown', PGUP: 'PageUp', 'REPÁG': 'PageUp', 'REPAG': 'PageUp',
  CONTROL: 'Ctrl', 'MAYÚS': 'Shift', MAYUS: 'Shift', ESC: 'Escape', RETURN: 'Enter',
  SPACEBAR: 'Space', INS: 'Insert', INICIO: 'Home', FIN: 'End',
}));

function virtualKey(key) {
  if (/^[A-Z0-9]$/.test(key)) return key.charCodeAt(0);
  if (/^F(?:[1-9]|1\d|2[0-4])$/.test(key)) return 0x70 + Number(key.slice(1)) - 1;
  return specialKeys.get(key);
}

function partName(part) {
  const name = part.trim().toUpperCase();
  return aliases.get(name)
    || [...modifiers.keys()].find(candidate => candidate.toUpperCase() === name)
    || [...specialKeys.keys()].find(candidate => candidate.toUpperCase() === name)
    || name;
}

export function normalizeShortcut(value) {
  const parts = (typeof value === 'string' ? value : '').split('+').map(part => part.trim()).filter(Boolean);
  if (!parts.length) throw new Error('Selecciona una tecla o combinación para la escena.');
  const key = partName(parts.pop());
  if (!virtualKey(key)) throw new Error('La tecla «' + key + '» no es válida. Usa letras, números, F1–F24 o una tecla de navegación.');
  const found = [];
  for (const part of parts) {
    const name = partName(part);
    if (!modifiers.has(name)) throw new Error('«' + part + '» no es un modificador válido. Usa Ctrl, Alt o Shift.');
    if (!found.includes(name)) found.push(name);
  }
  return [...modifierOrder.filter(name => found.includes(name)), key].join('+');
}

export function sceneShortcut(event, held = []) {
  if (event.metaKey) return;
  let key = event.key;
  if (event.code === 'Backquote') key = '`';
  else if (/^(Key[A-Z]|Digit\d)$/.test(event.code)) key = event.code.slice(-1);
  else if (specialKeys.has(event.code)) key = event.code;
  else if (key === ' ') key = 'Space';
  else if (/^[a-z]$/.test(key)) key = key.toUpperCase();
  if (!virtualKey(key)) key = [...specialKeys].find(([, vk]) => vk === event.keyCode)?.[0];
  if (virtualKey(key)) return [
    (event.ctrlKey || held.includes('Control')) && 'Ctrl',
    (event.altKey || held.includes('Alt')) && 'Alt',
    (event.shiftKey || held.includes('Shift')) && 'Shift', key,
  ].filter(Boolean).join('+');
}

export function keyCodes(value) {
  const parts = normalizeShortcut(value).split('+');
  const key = virtualKey(parts.pop());
  return [...parts.map(name => modifiers.get(name)), key];
}

export function shortcutFromKeycode(keycode) {
  if (!Array.isArray(keycode) || !keycode.length) return null;
  try { return normalizeShortcut(keycode.join('+')); } catch { return null; }
}

export function formatTypedShortcut(text) {
  if (typeof text !== 'string') return '';
  const parts = text.split('+').map(part => partName(part)).filter(Boolean);
  if (!parts.length) return '';
  try { return normalizeShortcut(parts.join('+')); } catch { return parts.join('+'); }
}

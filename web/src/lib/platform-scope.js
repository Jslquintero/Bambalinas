// Módulos que consumen eventos del chat/directo de TikTok. Mientras no exista
// un conector de eventos de Twitch, su estado depende de la conexión con TikTok.
export const tiktokEventModules = new Set([
  'notifications',
  'activity',
  'likes',
  'gifters',
  'points',
  'auction',
  'wheel',
  'commands',
]);

// Módulos que se ocultan del menú y de la vista general cuando solo está Twitch.
// Alertas se mantiene visible a propósito: su salida sirve para colocar la
// fuente desde ahora y más adelante se conectará a los eventos de Twitch.
export const hiddenWithoutTikTok = new Set([
  'activity',
  'likes',
  'gifters',
  'points',
  'auction',
  'wheel',
  'commands',
]);

const platformIds = ['tiktok', 'twitch'];

export function normalizePlatforms(value) {
  const list = Array.isArray(value)
    ? value.map(id => typeof id === 'string' ? id.trim().toLowerCase() : id).filter(id => platformIds.includes(id))
    : [];
  const normalized = platformIds.filter(id => list.includes(id));
  return normalized.length ? normalized : ['tiktok'];
}

export function availableModules(items, platforms) {
  const active = normalizePlatforms(platforms);
  return filterModules(items, active);
}

function filterModules(items, active) {
  const hideTikTok = !active.includes('tiktok');
  return (items || []).flatMap(item => {
    if (!item) return [];
    if (hideTikTok && hiddenWithoutTikTok.has(item.id)) return [];
    if (!Array.isArray(item.items)) return [item];
    const children = filterModules(item.items, active);
    return children.length ? [{ ...item, items: children }] : [];
  });
}

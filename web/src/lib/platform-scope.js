// Módulos que solo consumen eventos del chat/directo de TikTok. Alertas, Top
// gifters, la subasta, Puntos, la rueda y Comandos reciben eventos de ambas
// plataformas, así que se comprueban aparte.
export const tiktokEventModules = new Set([
  'activity',
  'likes',
]);

// Módulos que se ocultan del menú y de la vista general cuando solo está Twitch.
// Alertas, Top gifters, Subasta, Puntos, la rueda y Comandos se mantienen
// visibles a propósito: reciben eventos de ambas plataformas (puntos, bits,
// canjes y comandos de Twitch incluidos).
export const hiddenWithoutTikTok = new Set([
  'activity',
  'likes',
]);

const platformIds = ['tiktok', 'twitch'];

export const platformNames = Object.freeze({ tiktok: 'TikTok', twitch: 'Twitch' });

// Plataformas con las que funciona cada módulo. Los que no aparecen aquí
// sirven para ambas; activity y likes solo reciben eventos de TikTok y la
// pantalla de Plataformas no es un widget, así que no muestra compatibilidad.
export const modulePlatforms = Object.freeze({
  activity: Object.freeze(['tiktok']),
  likes: Object.freeze(['tiktok']),
  platforms: Object.freeze([]),
});

export function supportedPlatforms(moduleId) {
  return modulePlatforms[moduleId] ?? platformIds;
}

export function compatiblePlatforms(moduleId, platforms) {
  const supported = supportedPlatforms(moduleId);
  return normalizePlatforms(platforms).filter(id => supported.includes(id));
}

export function compatibilityLabel(platforms) {
  const names = (platforms || []).map(id => platformNames[id]).filter(Boolean);
  if (names.length < 2) return names[0] ?? '';
  return names.slice(0, -1).join(', ') + ' y ' + names[names.length - 1];
}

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

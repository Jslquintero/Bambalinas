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

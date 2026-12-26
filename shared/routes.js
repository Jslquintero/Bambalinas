export const rankCardOutputPath = '/output/rank-card';
export function rankCardUrl(id) {
  const design = id && id !== 'principal' ? '?design=' + encodeURIComponent(id) : '';
  return rankCardOutputPath + design + '#tiktok.studio';
}
export const songOutputPath = '/output/music';
export const routes = { riot: '/rank-card', home: '/', tts: '/tts', platforms: '/platforms', layout: '/layout', introOutro: '/intro-outro', censor: '/censor', ads: '/ads', notifications: '/notifications', activity: '/activity', chat: '/chat', likes:'/likes', gifters:'/gifters', auction:'/auction', points:'/points', wheel:'/wheel', giveaway:'/giveaway', quiz:'/quiz', commands:'/commands', spotify:'/music', social:'/social', banners:'/banners', viewerCounter:'/viewer-counter' };
export function viewForPath(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/riot') return 'riot';
  if(/^\/layout\/[a-zA-Z0-9-]{1,80}$/.test(path))return 'layout:'+path.split('/')[2];
  return Object.keys(routes).find(view => routes[view] === path) ?? null;
}

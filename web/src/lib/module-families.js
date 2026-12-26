// Familias del menú lateral y de «Salidas del directo». El orden de `modules`
// define el orden de las herramientas dentro de cada familia.
export const moduleFamilies = [
  { id: 'voice', title: 'Voz y chat', modules: ['tts', 'chat', 'commands', 'activity'] },
  { id: 'rankings', title: 'Clasificaciones y puntos', modules: ['likes', 'gifters', 'points', 'auction', 'viewerCounter'] },
  { id: 'scenes', title: 'Escenas y pantallas', modules: ['layout', 'introOutro', 'censor'] },
  { id: 'community', title: 'Comunidad y juego', modules: ['notifications', 'wheel', 'giveaway', 'quiz'] },
  { id: 'media', title: 'Música y publicidad', modules: ['spotify', 'ads', 'banners', 'social'] },
];

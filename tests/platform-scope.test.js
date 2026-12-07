import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availableModules, compatiblePlatforms, compatibilityLabel, hiddenWithoutTikTok, normalizePlatforms, supportedPlatforms, tiktokEventModules } from '../web/src/lib/platform-scope.js';

test('normaliza las plataformas activas con TikTok por defecto', () => {
  assert.deepEqual(normalizePlatforms(['tiktok']), ['tiktok']);
  assert.deepEqual(normalizePlatforms(['twitch']), ['twitch']);
  assert.deepEqual(normalizePlatforms(['twitch', 'tiktok']), ['tiktok', 'twitch']);
  assert.deepEqual(normalizePlatforms(['Twitch', 'TIKTOK']), ['tiktok', 'twitch']);
  assert.deepEqual(normalizePlatforms([]), ['tiktok']);
  assert.deepEqual(normalizePlatforms(['otra']), ['tiktok']);
  assert.deepEqual(normalizePlatforms(null), ['tiktok']);
});

test('distingue los módulos de eventos de TikTok de los que se ocultan con Twitch', () => {
  assert.deepEqual([...tiktokEventModules].sort(), [
    'likes',
  ]);
  assert.deepEqual([...hiddenWithoutTikTok].sort(), [
    'likes',
  ]);
  assert.equal(tiktokEventModules.has('activity'), false, 'Actividad también recibe chat y eventos de Twitch');
  assert.equal(hiddenWithoutTikTok.has('activity'), false, 'Actividad se puede configurar con solo Twitch');
  assert.equal(tiktokEventModules.has('commands'), false, 'Los comandos también se activan desde el chat de Twitch');
  assert.equal(hiddenWithoutTikTok.has('commands'), false, 'Los comandos se pueden configurar con solo Twitch');
  assert.equal(tiktokEventModules.has('auction'), false, 'La subasta también recibe bits de Twitch');
  assert.equal(hiddenWithoutTikTok.has('auction'), false, 'La subasta se puede configurar con solo Twitch');
  assert.equal(tiktokEventModules.has('gifters'), false);
  assert.equal(hiddenWithoutTikTok.has('gifters'), false, 'Top gifters también recibe bits de Twitch');
  assert.equal(tiktokEventModules.has('wheel'), false, 'La rueda también gira con canjes de Twitch');
  assert.equal(hiddenWithoutTikTok.has('wheel'), false, 'La rueda se puede configurar con solo Twitch');
  assert.equal(tiktokEventModules.has('points'), false, 'Los puntos también se ganan en Twitch');
  assert.equal(hiddenWithoutTikTok.has('points'), false, 'Los puntos se pueden configurar con solo Twitch');
  assert.equal(hiddenWithoutTikTok.has('notifications'), false);
  assert.equal(hiddenWithoutTikTok.has('tts'), false);
  assert.equal(hiddenWithoutTikTok.has('ads'), false);
});

test('la compatibilidad de cabecera respeta la plataforma activa', () => {
  assert.deepEqual(supportedPlatforms('activity'), ['tiktok', 'twitch']);
  assert.deepEqual(supportedPlatforms('likes'), ['tiktok']);
  assert.deepEqual(supportedPlatforms('notifications'), ['tiktok', 'twitch']);
  assert.deepEqual(supportedPlatforms('spotify'), ['tiktok', 'twitch']);
  assert.deepEqual(supportedPlatforms('platforms'), []);

  assert.deepEqual(compatiblePlatforms('activity', ['tiktok', 'twitch']), ['tiktok', 'twitch']);
  assert.deepEqual(compatiblePlatforms('activity', ['twitch']), ['twitch']);
  assert.deepEqual(compatiblePlatforms('notifications', ['tiktok', 'twitch']), ['tiktok', 'twitch']);
  assert.deepEqual(compatiblePlatforms('notifications', ['twitch']), ['twitch']);
  assert.deepEqual(compatiblePlatforms('layout', ['twitch']), ['twitch']);
  assert.deepEqual(compatiblePlatforms('platforms', ['tiktok', 'twitch']), []);
  assert.deepEqual(compatiblePlatforms('desconocido', ['twitch']), ['twitch']);
});

test('la etiqueta de compatibilidad nombra una o ambas plataformas', () => {
  assert.equal(compatibilityLabel([]), '');
  assert.equal(compatibilityLabel(['tiktok']), 'TikTok');
  assert.equal(compatibilityLabel(['twitch']), 'Twitch');
  assert.equal(compatibilityLabel(['tiktok', 'twitch']), 'TikTok y Twitch');
});

test('con TikTok o ambas plataformas conserva toda la navegación', () => {
  const groups = [
    { id: 'general', title: 'General', items: [{ id: 'home', title: 'Vista general' }, { id: 'tts', title: 'Chat en voz alta' }] },
    { id: 'widgets', title: 'Herramientas del directo', items: [
      { id: 'notifications', title: 'Alertas del directo' },
      { id: 'ads', title: 'Cola de anuncios' },
      { id: 'rankings', title: 'Clasificaciones', items: [{ id: 'likes', title: 'Top likes' }, { id: 'gifters', title: 'Top gifters' }] },
    ] },
  ];
  const tiktok = availableModules(groups, ['tiktok']);
  const both = availableModules(groups, ['tiktok', 'twitch']);

  assert.deepEqual(tiktok, groups);
  assert.deepEqual(both, groups);
});

test('con solo Twitch oculta los módulos de TikTok y los grupos que quedan vacíos', () => {
  const groups = [
    { id: 'general', title: 'General', items: [{ id: 'home', title: 'Vista general' }, { id: 'tts', title: 'Chat en voz alta' }] },
    { id: 'widgets', title: 'Herramientas del directo', items: [
      { id: 'notifications', title: 'Alertas del directo' },
      { id: 'ads', title: 'Cola de anuncios' },
      { id: 'publicidad', title: 'Publicidad', items: [{ id: 'ads', title: 'Cola de anuncios' }, { id: 'banners', title: 'Anuncios rotativos' }] },
      { id: 'rankings', title: 'Clasificaciones', items: [{ id: 'likes', title: 'Top likes' }, { id: 'gifters', title: 'Top gifters' }] },
    ] },
  ];

  assert.deepEqual(availableModules(groups, ['twitch']), [
    { id: 'general', title: 'General', items: [{ id: 'home', title: 'Vista general' }, { id: 'tts', title: 'Chat en voz alta' }] },
    { id: 'widgets', title: 'Herramientas del directo', items: [
      { id: 'notifications', title: 'Alertas del directo' },
      { id: 'ads', title: 'Cola de anuncios' },
      { id: 'publicidad', title: 'Publicidad', items: [{ id: 'ads', title: 'Cola de anuncios' }, { id: 'banners', title: 'Anuncios rotativos' }] },
      { id: 'rankings', title: 'Clasificaciones', items: [{ id: 'gifters', title: 'Top gifters' }] },
    ] },
  ]);
  assert.deepEqual(groups[1].items.map(item => item.id), ['notifications', 'ads', 'publicidad', 'rankings'], 'no muta la navegación original');
});

test('una lista plana de widgets aplica el mismo filtro', () => {
  const widgets = [{ id: 'layout' }, { id: 'notifications' }, { id: 'activity' }, { id: 'likes' }, { id: 'gifters' }, { id: 'auction' }, { id: 'commands' }, { id: 'spotify' }];
  assert.deepEqual(availableModules(widgets, ['twitch']).map(item => item.id), ['layout', 'notifications', 'activity', 'gifters', 'auction', 'commands', 'spotify']);
  assert.deepEqual(availableModules(widgets, ['tiktok']).map(item => item.id), ['layout', 'notifications', 'activity', 'likes', 'gifters', 'auction', 'commands', 'spotify']);
});

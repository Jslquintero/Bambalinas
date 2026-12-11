import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relativeTime, visibleCount, widgetStatus, widgetSummary } from '../web/src/lib/widget-status.js';

test('widget status distinguishes disconnected sources, hidden outputs and stopped tools', () => {
  const state = { tts: { connected: false } };
  assert.equal(widgetStatus({ id: 'likes', tool: { config: { enabled: true } }, state, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'likes', tool: { config: { enabled: false } }, state, online: true }).label, 'Oculto');
  assert.equal(widgetStatus({ id: 'layout', tool: { running: false }, state, online: true }).label, 'Detenido');
  assert.equal(widgetStatus({ id: 'introOutro', tool: { mode: 'intro' }, state, online: true }).label, 'Intro en pantalla');
  assert.equal(widgetStatus({ id: 'introOutro', tool: { mode: 'outro' }, state, online: true }).label, 'Outro en pantalla');
  assert.equal(widgetStatus({ id: 'introOutro', tool: { mode: 'hidden' }, state, online: true }).label, 'Oculto');
  assert.equal(widgetStatus({ id: 'introOutro', tool: { mode: 'intro', brb: { visible: true } }, state, online: true }).label, 'BRB en pantalla');
  assert.equal(widgetStatus({ id: 'social', tool: { config: { enabled: true } }, state, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'banners', tool: { config: { enabled: true, ads: [] } }, state, online: true }).label, 'Sin anuncios');
  assert.equal(widgetStatus({ id: 'banners', tool: { config: { enabled: false, ads: [] } }, state, online: true }).label, 'Oculto');
  assert.equal(widgetStatus({ id: 'banners', tool: { config: { enabled: true, ads: [{}] } }, state, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'activity', tool: { config: { enabled: true } }, state, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'activity', tool: { config: { enabled: true } }, state: { tts: { connected: true } }, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'notifications', tool: { config: { enabled: true } }, state, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'notifications', tool: { config: { enabled: true } }, state: { tts: { connected: false }, twitch: { connected: true } }, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'points', tool: { config: { enabled: true } }, state, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'points', tool: { config: { enabled: true } }, state: { tts: { connected: true } }, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'points', tool: { config: { enabled: true } }, state: { tts: { connected: false }, twitch: { connected: true } }, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'commands', tool: { config: { enabled: true } }, state, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'commands', tool: { config: { enabled: true } }, state: { tts: { connected: true } }, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'commands', tool: { config: { enabled: true } }, state: { tts: { connected: false }, twitch: { connected: true } }, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'wheel', tool: { config: { enabled: true, items: [{}] }, phase: 'idle' }, state, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'wheel', tool: { config: { enabled: true, items: [{}] }, phase: 'idle' }, state: { tts: { connected: true } }, online: true }).label, 'Lista');
  assert.equal(widgetStatus({ id: 'wheel', tool: { config: { enabled: true, items: [{}] }, phase: 'spinning' }, state: { tts: { connected: true } }, online: true }).label, 'Girando');
  assert.equal(widgetStatus({ id: 'wheel', tool: { config: { enabled: true, items: [] }, phase: 'idle' }, state: { tts: { connected: true } }, online: true }).label, 'Sin desafíos');
  assert.equal(widgetStatus({ id: 'wheel', tool: { config: { enabled: true, twitch: { enabled: true }, items: [{}] }, phase: 'idle' }, state: { tts: { connected: false }, twitch: { connected: true } }, online: true }).label, 'Lista');
  assert.equal(widgetStatus({ id: 'wheel', tool: { config: { enabled: true, twitch: { enabled: false }, items: [{}] }, phase: 'idle' }, state: { tts: { connected: false }, twitch: { connected: true } }, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'auction', tool: { config: { enabled: true }, source: 'twitch' }, state: { tts: { connected: false }, twitch: { connected: false } }, online: true }).label, 'Sin conectar');
  assert.equal(widgetStatus({ id: 'auction', tool: { config: { enabled: true }, source: 'twitch' }, state: { tts: { connected: false }, twitch: { connected: true } }, online: true }).label, 'En pantalla');
  assert.equal(widgetStatus({ id: 'layout', tool: { running: true }, state, online: false }).label, 'Sin conexión');
});

test('visible count ignores stopped tools and disabled outputs', () => {
  const widgets = [{ id: 'layout' }, { id: 'likes' }, { id: 'spotify' }, { id: 'introOutro' }];
  const tools = {
    layout: { running: true },
    likes: { config: { enabled: true } },
    spotify: { config: { enabled: false } },
    introOutro: { mode: 'hidden', brb: { visible: true } },
  };
  assert.equal(visibleCount(widgets, tools), 3);
});

test('widget summaries read counters and relative activity without inventing data', () => {
  const now = Date.now();
  assert.equal(relativeTime(now - 15000, now), 'hace 15 s');
  const summary = widgetSummary({
    id: 'likes',
    tool: { updatedAt: now - 15000, participants: 4, total: 2400 },
    state: {},
    now,
  });
  assert.match(summary, /4 usuarios/);
  assert.match(summary, /2[.,]?400 likes/);
  assert.match(summary, /hace 15 s/);
  assert.equal(widgetSummary({ id: 'likes', tool: {}, state: {}, now }), 'Esperando likes.');
  assert.equal(widgetSummary({ id: 'activity', tool: { events: [{}, {}] }, state: {}, now }), '2 eventos guardados');
  assert.equal(widgetSummary({ id: 'activity', tool: { events: [] }, state: {}, now }), 'Esperando actividad del directo.');
  assert.equal(widgetSummary({ id: 'banners', tool: { config: { ads: [{ enabled: true }, { enabled: false }], width: 728, height: 90 } }, state: {}, now }), '1 anuncio activo · tamaño original');
  assert.equal(widgetSummary({ id: 'banners', tool: { config: { fitToCreative: false, ads: [{ enabled: true }], width: 728, height: 90 } }, state: {}, now }), '1 anuncio activo · 728×90 px');
  assert.equal(widgetSummary({ id: 'banners', tool: { config: { ads: [] } }, state: {}, now }), 'Sube tu primer banner para empezar.');
  assert.equal(widgetSummary({ id: 'wheel', tool: { config: { items: [{}, {}], cost: 50 }, phase: 'idle' }, state: {}, now }), '2 desafíos · 50 puntos por giro');
  assert.equal(widgetSummary({ id: 'wheel', tool: { config: { items: [], cost: 0 }, phase: 'idle' }, state: {}, now }), '0 desafíos · giro gratis');
  assert.equal(widgetSummary({ id: 'wheel', tool: { config: { items: [{}] }, phase: 'spinning' }, state: {}, now }), 'Girando la rueda…');
  assert.equal(widgetSummary({ id: 'wheel', tool: { config: { items: [{}] }, phase: 'result', chosenText: 'Baila' }, state: {}, now }), 'Desafío: Baila');
  assert.equal(widgetSummary({ id: 'introOutro', tool: { mode: 'hidden', intro: { settings: { countdown: { durationMs: 600000 } } } }, state: {}, now }), 'Cuenta regresiva de 10 min · Salida oculta');
  assert.equal(widgetSummary({ id: 'introOutro', tool: { mode: 'hidden', brb: { visible: true }, intro: { settings: { countdown: { durationMs: 600000 } } } }, state: {}, now }), 'Cuenta regresiva de 10 min · BRB en pantalla');
  assert.match(widgetSummary({ id: 'auction', tool: { status: 'live', round: 2, participants: 3, remainingMs: 5000, source: 'twitch', totalBits: 250 }, state: {}, now }), /3 pujas · 250 bits · quedan 5 s/);
  assert.match(widgetSummary({ id: 'auction', tool: { status: 'live', round: 2, participants: 3, source: 'both', totalBits: 250, totalDiamonds: 900 }, state: {}, now }), /250 bits · 900 ◆/);
  assert.match(widgetSummary({ id: 'auction', tool: { status: 'idle', round: 0, participants: 0, source: 'tiktok', totalDiamonds: 900 }, state: {}, now }), /0 pujas · 900 ◆/);
});

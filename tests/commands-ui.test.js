import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultNotifications } from '../modules/notifications/config.js';
import { defaultLikes } from '../modules/likes/config.js';
import { defaultGifters } from '../modules/gifters/config.js';
import { defaultAuction } from '../modules/auction/config.js';
import { defaultSocial } from '../modules/social/config.js';
import { defaultBanners } from '../modules/banners/config.js';
import { defaultCommands } from '../modules/commands/config.js';
import { defaultPoints } from '../modules/points/config.js';

const pause = () => new Promise(resolve => setTimeout(resolve, 30));
async function until(check) {
  for (let i = 0; i < 120; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

async function boot(t) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  let stream;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  window.localStorage.setItem('live-studio.onboarding.tours.v1', JSON.stringify({ commands: true }));
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream);
  return { window, publish: state => stream?.onmessage({ data: JSON.stringify(state) }) };
}

function baseState({ platforms = ['tiktok'], twitchConnected = false, tiktokConnected = true } = {}) {
  return {
    token: 'test',
    settings: { ...defaults, Platforms: platforms, Username: 'usuario' },
    twitch: { connected: twitchConnected },
    tts: { connected: tiktokConnected, connector: true, resources: {}, queued: 0 },
    events: [],
    tools: {
      layout: { running: true, compositions: [] },
      ads: { config: { minutes: 15 }, videos: [], url: '/?ads-output=1#tiktok.studio', enabled: false },
      notifications: { config: structuredClone(defaultNotifications), revision: 1, queued: 0, url: '/?notifications-output=1#tiktok.studio' },
      likes: { config: structuredClone(defaultLikes), url: '/?likes-output=1#tiktok.studio' },
      gifters: { config: structuredClone(defaultGifters), url: '/?gifters-output=1#tiktok.studio' },
      points: {
        config: structuredClone(defaultPoints), revision: 1, updatedAt: Date.now(), participants: 1, totalPoints: 120,
        totalEarned: 150, totalSpent: 30, ranking: [{ id: '1', name: 'Ana', balance: 120, earned: 150 }],
        viewers: [{ id: '1', name: 'Ana', balance: 120, earned: 150, spent: 30, lastSeen: Date.now() }],
        url: '/?points-output=1#tiktok.studio',
      },
      auction: { config: structuredClone(defaultAuction), status: 'idle', round: 0, url: '/?auction-output=1#tiktok.studio' },
      social: { config: structuredClone(defaultSocial), url: '/?social-output=1#tiktok.studio' },
      banners: { config: structuredClone(defaultBanners), revision: 1, url: '/?banners-output=1#tiktok.studio' },
      commands: { config: structuredClone(defaultCommands), blocked: [], url: '/commands?commands-output=1#tiktok.studio' },
      spotify: { config: { enabled: true }, connected: false, playback: null, url: '/output/music#tiktok.studio' },
    },
  };
}

const nav = (doc, label) => [...doc.querySelectorAll('nav button')].find(button => button.textContent.trim() === label);

test('commands studio stays visible with Twitch and reports its connection state', async t => {
  const { window, publish } = await boot(t);
  const doc = window.document;
  publish(baseState({ platforms: ['twitch'], twitchConnected: true, tiktokConnected: false }));
  await until(() => doc.querySelector('.home-status'));

  assert.ok(nav(doc, 'Comandos de chat'), 'El módulo sigue visible con solo Twitch');
  nav(doc, 'Comandos de chat').click();
  await until(() => doc.querySelector('.commands-editor'));
  const header = () => doc.querySelector('[data-guide="commands-header"]');
  await until(() => /Twitch conectado/.test(header().textContent));
  assert.match(header().textContent, /Recibiendo mensajes de Twitch/);
  assert.doesNotMatch(header().textContent, /TikTok conectado/);

  publish(baseState({ platforms: ['twitch'], twitchConnected: false, tiktokConnected: false }));
  await until(() => /Conecta Twitch para recibir comandos/.test(header().textContent));

  publish(baseState({ platforms: ['tiktok', 'twitch'], twitchConnected: true, tiktokConnected: true }));
  await until(() => /TikTok conectado/.test(header().textContent) && /Twitch conectado/.test(header().textContent));
  assert.match(header().textContent, /Recibiendo mensajes de TikTok y Twitch/);
});

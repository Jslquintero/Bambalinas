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

const toursKey = 'live-studio.onboarding.tours.v1';
const pause = () => new Promise(resolve => setTimeout(resolve, 30));
async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

async function mount(t) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  let stream;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream);
  return {
    window,
    publish: state => stream.onmessage({ data: JSON.stringify(state) }),
  };
}

function baseState() {
  return {
    token: 'test',
    settings: { ...defaults, Username: 'usuario' },
    tts: { connected: false, connector: true, resources: {}, queued: 0 },
    events: [],
    tools: {
      layout: { running: true, compositions: [] },
      ads: { config: { minutes: 15 }, videos: [], url: '/?ads-output=1#tiktok.studio', enabled: false },
      notifications: { config: structuredClone(defaultNotifications), revision: 1, queued: 0, url: '/?notifications-output=1#tiktok.studio' },
      likes: { config: structuredClone(defaultLikes), url: '/?likes-output=1#tiktok.studio' },
      gifters: { config: structuredClone(defaultGifters), url: '/?gifters-output=1#tiktok.studio' },
      auction: { config: structuredClone(defaultAuction), status: 'idle', round: 0, url: '/?auction-output=1#tiktok.studio' },
      social: { config: structuredClone(defaultSocial), url: '/?social-output=1#tiktok.studio' },
      banners: { config: structuredClone(defaultBanners), revision: 1, url: '/?banners-output=1#tiktok.studio' },
      commands: { config: structuredClone(defaultCommands), url: '/?commands-output=1#tiktok.studio' },
      spotify: { config: { enabled: true }, connected: false, playback: null, url: '/output/music#tiktok.studio' },
    },
  };
}

function nav(doc, label) {
  return [...doc.querySelectorAll('nav button')].find(button => button.textContent.trim() === label);
}

function tourButton(doc) {
  return [...doc.querySelectorAll('.module-tour-card button')].find(button => button.textContent.includes('Siguiente'));
}

test('module tours open on the first visit and can be replayed from a discreet button', async t => {
  const { window, publish } = await mount(t);
  const doc = window.document;
  window.Element.prototype.getBoundingClientRect = function () {
    if (this.closest?.('[hidden]')) return { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} };
    return { top: 120, left: 80, width: 420, height: 90, right: 500, bottom: 210, x: 80, y: 120, toJSON() {} };
  };

  const state = baseState();
  publish(state);
  await until(() => doc.querySelector('.home-status'));

  nav(doc, 'Anuncios rotativos').click();
  await until(() => doc.querySelector('.module-tour-card'));
  assert.equal(doc.querySelectorAll('.module-guide').length, 0);
  assert.match(doc.querySelector('.module-tour-card h2').textContent, /Cabecera y enlace de salida/);

  tourButton(doc).click();
  await pause();
  assert.match(doc.querySelector('.module-tour-card h2').textContent, /Resumen y visibilidad/);

  [...doc.querySelectorAll('.module-tour-card button')].find(button => button.textContent.trim() === 'Cerrar').click();
  await until(() => !doc.querySelector('.module-tour-card'));
  assert.match(window.localStorage.getItem(toursKey), /"banners":true/);

  nav(doc, 'Vista general').click();
  await pause();
  nav(doc, 'Anuncios rotativos').click();
  await until(() => doc.querySelector('.banner-editor'));
  await pause();
  assert.equal(doc.querySelector('.module-tour-card'), null, 'the tour should not reopen on later visits');

  const reopen = doc.querySelector('.banner-editor .module-tour-button');
  assert.ok(reopen);
  assert.equal(reopen.getAttribute('aria-label'), 'Ver recorrido de la pantalla');
  reopen.click();
  await until(() => doc.querySelector('.module-tour-card'));
  assert.match(doc.querySelector('.module-tour-card h2').textContent, /Cabecera y enlace de salida/);

  doc.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await until(() => !doc.querySelector('.module-tour-card'));

  nav(doc, 'Alertas del directo').click();
  await until(() => doc.querySelector('.module-tour-card'));
  assert.match(doc.querySelector('.module-tour-card h2').textContent, /Cabecera y enlace de alertas/);
  assert.match(window.localStorage.getItem(toursKey), /"notifications":true/);
});

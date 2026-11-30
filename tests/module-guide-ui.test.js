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
import { moduleGuideKey } from '../web/src/lib/onboarding.js';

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

test('module guides appear, detect progress, copy, hide and reopen', async t => {
  const { window, publish } = await mount(t);
  let copied = '';
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async url => { copied = url; } } });
  const state = baseState();
  publish(state);
  const doc = window.document;
  await until(() => doc.querySelector('.home-status'));

  nav(doc, 'Anuncios rotativos').click();
  await until(() => doc.querySelector('.banner-editor'));
  await until(() => doc.querySelector('.module-guide[data-module="banners"]'));

  const guide = doc.querySelector('.module-guide[data-module="banners"]');
  assert.match(guide.textContent, /Tu primer banner en el directo/);
  assert.match(guide.textContent, /No necesitas conectar TikTok/);
  assert.match(guide.textContent, /Qué hace cada parte/);
  assert.equal(guide.querySelectorAll('.module-guide-elements li').length, 6);
  assert.match(guide.querySelector('.module-guide-elements').textContent, /Lista de anuncios/);
  for (const selector of ['banners-header', 'banners-summary', 'banners-list', 'banners-timing', 'banners-design', 'banners-preview']) {
    assert.ok(doc.querySelector(`[data-guide="${selector}"]`), 'missing ' + selector);
  }
  assert.equal(guide.querySelectorAll('.module-guide-steps li.is-done').length, 0);

  window.Element.prototype.getBoundingClientRect = () => ({ top: 120, left: 80, width: 420, height: 90, right: 500, bottom: 210, x: 80, y: 120, toJSON() {} });
  [...guide.querySelectorAll('.module-guide-elements button')][0].click();
  await until(() => doc.querySelector('.module-tour-card'));
  assert.match(doc.querySelector('.module-tour-card h2').textContent, /Cabecera y enlace de salida/);
  [...doc.querySelectorAll('.module-tour-card button')].find(button => button.textContent.includes('Siguiente')).click();
  await pause();
  assert.match(doc.querySelector('.module-tour-card h2').textContent, /Resumen y visibilidad/);
  [...doc.querySelectorAll('.module-tour-card button')].find(button => button.textContent.includes('Saltar recorrido')).click();
  await until(() => !doc.querySelector('.module-tour-card'));

  const ad = { id: 'ad-1', image: '/notification-assets/banner.png', imageName: 'banner.png', name: 'Banner de prueba', enabled: true };
  publish({
    ...state,
    tools: { ...state.tools, banners: { ...state.tools.banners, config: { ...state.tools.banners.config, ads: [ad] } } },
  });
  await until(() => doc.querySelector('.module-guide[data-module="banners"]')?.querySelectorAll('.module-guide-steps li.is-done').length >= 1);

  const current = doc.querySelector('.module-guide[data-module="banners"]');
  const copy = [...current.querySelectorAll('button')].find(button => button.textContent.trim() === 'Copiar enlace');
  assert.ok(copy);
  copy.click();
  await until(() => copied.endsWith('/?banners-output=1#tiktok.studio'));
  await until(() => window.localStorage.getItem(moduleGuideKey)?.includes('"copy":true'));

  const hide = [...current.querySelectorAll('button')].find(button => button.textContent.trim() === 'Ocultar guía');
  assert.ok(hide);
  hide.click();
  await until(() => !doc.querySelector('.module-guide[data-module="banners"]'));
  assert.match(window.localStorage.getItem(moduleGuideKey), /"dismissed":true/);

  const reopen = doc.querySelector('.banner-editor .module-guide-button');
  assert.ok(reopen);
  reopen.click();
  await until(() => doc.querySelector('.module-guide[data-module="banners"]'));

  nav(doc, 'Alertas del directo').click();
  await until(() => doc.querySelector('.module-guide[data-module="notifications"]'));
  const notifications = doc.querySelector('.module-guide[data-module="notifications"]');
  assert.match(notifications.textContent, /Tu primera alerta en el directo/);
  const connect = [...notifications.querySelectorAll('button')].find(button => button.textContent.trim() === 'Conectar');
  assert.ok(connect);
  connect.click();
  await until(() => doc.querySelector('#tiktok-panel'));
});

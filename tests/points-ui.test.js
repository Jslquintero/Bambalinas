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

async function boot(t, { url = 'http://127.0.0.1:17900/', fetchImpl } = {}) {
  const dom = new JSDOM('<div id="root"></div>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  let stream;
  const requests = [];
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.fetch = async (url, options) => {
    let body = null;
    try { body = options?.body ? JSON.parse(options.body) : null; } catch {}
    requests.push({ url: String(url), body });
    return fetchImpl ? fetchImpl(url, options) : { ok: true, json: async () => ({ ok: true }) };
  };
  window.localStorage.setItem('live-studio.onboarding.tours.v1', JSON.stringify({ points: true }));
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  if (!fetchImpl) await until(() => stream);
  return { window, requests, publish: state => stream?.onmessage({ data: JSON.stringify(state) }) };
}

function baseState() {
  return {
    token: 'test',
    settings: { ...defaults, Username: 'usuario' },
    tts: { connected: true, connector: true, resources: {}, queued: 0 },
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
        viewers: [{ id: '1', name: 'Ana', platform: 'tiktok', balance: 120, earned: 150, spent: 30, lastSeen: Date.now() }],
        url: '/?points-output=1#tiktok.studio',
      },
      auction: { config: structuredClone(defaultAuction), status: 'idle', round: 0, url: '/?auction-output=1#tiktok.studio' },
      social: { config: structuredClone(defaultSocial), url: '/?social-output=1#tiktok.studio' },
      banners: { config: structuredClone(defaultBanners), revision: 1, url: '/?banners-output=1#tiktok.studio' },
      commands: { config: structuredClone(defaultCommands), url: '/?commands-output=1#tiktok.studio' },
      spotify: { config: { enabled: true }, connected: false, playback: null, url: '/output/music#tiktok.studio' },
    },
  };
}

const nav = (doc, label) => [...doc.querySelectorAll('nav button')].find(button => button.textContent.trim() === label);

test('points studio renders earnings, viewers and design', async t => {
  const { window, publish } = await boot(t);
  const doc = window.document;
  publish(baseState());
  await until(() => doc.querySelector('.home-status'));

  nav(doc, 'Puntos del canal').click();
  await until(() => doc.querySelector('.points-editor'));
  assert.match(doc.querySelector('.points-stats').textContent, /Espectadores/);
  assert.match(doc.querySelector('.points-stats').textContent, /120/);
  assert.ok(doc.querySelector('.points-settings .editor-tabs > .editor-tabs-list'));
  assert.ok(doc.querySelector('.points-settings .points-tab-body'));
  assert.equal(doc.querySelector('.points-settings .points-preview-panel'), null);
  assert.ok(doc.querySelector('.points-workspace > .points-preview-panel'));
  assert.match(doc.querySelector('.points-toggle-cell').textContent, /Solo una vez por persona/);

  const tab = label => {
    const target = [...doc.querySelectorAll('.points-tab-nav [role="tab"]')].find(button => button.textContent.includes(label));
    target.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    target.click();
  };

  assert.match(doc.querySelector('.points-stats').textContent, /Gastados/);

  tab('Espectadores');
  await until(() => doc.querySelector('.points-table'));
  assert.match(doc.querySelector('.points-table').textContent, /Ana/);
  assert.ok(doc.querySelector('.points-picker'), 'The viewers tab shows a viewer picker');
  assert.match(doc.querySelector('.points-picker').textContent, /Ana/);
  assert.equal(doc.querySelector('.points-picker-item').getAttribute('aria-selected'), 'false');
  const search = doc.querySelector('.points-picker-search input');
  assert.ok(search, 'The viewer picker has a search field');
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setValue.call(search, 'Carlos');
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  await pause();
  assert.ok(doc.querySelector('.points-picker-empty'), 'The search filters the viewer list');
  setValue.call(search, '');
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  await pause();
  doc.querySelector('.points-picker-item').click();
  await pause();
  assert.equal(doc.querySelector('.points-picker-item').getAttribute('aria-selected'), 'true');
  assert.match(doc.querySelector('.points-adjust-form > .field label').textContent, /Ana/);
  assert.ok(![...doc.querySelectorAll('.points-adjust .field label')].some(label => label.textContent === 'Motivo'));
  assert.equal(doc.querySelector('input[placeholder="Ana o 123456"]'), null);
  assert.equal(doc.querySelector('.points-adjust-add').getAttribute('aria-pressed'), 'true');
  doc.querySelector('.points-adjust-remove').click();
  await pause();
  assert.equal(doc.querySelector('.points-adjust-remove').getAttribute('aria-pressed'), 'true');
  assert.equal(doc.querySelector('.points-adjust-add').getAttribute('aria-pressed'), 'false');
  assert.match(doc.querySelector('.points-adjust').textContent, /Puntos a quitar/);

  tab('Diseño');
  await until(() => doc.querySelector('.points-style-grid'));
  assert.equal(doc.querySelectorAll('.points-style-option').length, 4);
  assert.match(doc.querySelector('.points-preview-head-actions').textContent, /Ver ejemplo/);
  assert.ok(doc.querySelector('.points-preview .points-board'));
  doc.querySelector('.points-preview-head-actions .switch').click();
  await until(() => doc.querySelector('.points-banner-preview'));
  assert.match(doc.querySelector('.points-banner-preview').textContent, /María/);
  doc.querySelectorAll('.points-style-option')[2].click();
  await pause();
  assert.ok(doc.querySelector('.points-board.points-style-compact'));
});

test('voice reading filters charge TTS with points and reveal the cost field', async t => {
  const { window, requests, publish } = await boot(t);
  const doc = window.document;
  publish(baseState());
  await until(() => doc.querySelector('.home-status'));
  nav(doc, 'Chat en voz alta').click();
  await until(() => doc.querySelector('.voice-grid'));
  const rulesTab = [...doc.querySelectorAll('[role="tab"]')].find(tab => tab.textContent.includes('Lectura y filtros'));
  rulesTab.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
  rulesTab.click();
  await until(() => [...doc.querySelectorAll('label')].some(label => label.textContent === 'Leer por puntos'));
  const toggleLabel = [...doc.querySelectorAll('label')].find(label => label.textContent === 'Leer por puntos');
  assert.ok(toggleLabel, 'The reading filters expose a point toggle');
  const row = toggleLabel.closest('.toggle-row');
  row.querySelector('[role="switch"]').click();
  await until(() => [...doc.querySelectorAll('label')].some(label => label.textContent === 'Puntos por mensaje'));
  const costLabel = [...doc.querySelectorAll('label')].find(label => label.textContent === 'Puntos por mensaje');
  const input = doc.getElementById(costLabel.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, '42');
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  await pause();
  assert.ok(![...doc.querySelectorAll('button')].some(button => button.textContent.includes('Guardar cambios')));
  await until(() => requests.some(request => request.url === '/api/settings'));
  const saved = requests.find(request => request.url === '/api/settings').body;
  assert.equal(saved.ReadByPoints, true);
  assert.equal(saved.PointsCost, 42);
});

test('points output renders the ranking and the check-in banner', async t => {
  const { window } = await boot(t, {
    url: 'http://127.0.0.1:17900/?points-output=1#tiktok.studio',
    fetchImpl: async () => ({ ok: true, json: async () => ({ tools: { points: {
      config: { ...defaultPoints.overlay, previewInOutput: false },
      ranking: [{ id: '1', name: 'Ana', balance: 120 }, { id: '2', name: 'Luis', balance: 80 }],
      total: 200,
      banner: { kind: 'checkin', user: 'Ana', text: '+10 puntos', detail: '120 en total' },
    } } }) }),
  });
  const doc = window.document;
  await until(() => doc.querySelector('.points-board'));
  assert.match(doc.querySelector('.points-board').textContent, /TOP PUNTOS/);
  assert.match(doc.querySelector('.points-board').textContent, /Ana/);
  assert.ok(doc.querySelector('.points-board .points-score .points-platform[data-platform="tiktok"]'), 'The ranking keeps the selected platform icon');
  assert.match(doc.querySelector('.points-banner').textContent, /\+10 puntos/);
  assert.match(doc.querySelector('.points-board footer').textContent, /200 puntos/);
});

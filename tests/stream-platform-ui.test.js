import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';

const pause = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));
async function until(check) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

test('el top bar permite TikTok, Twitch o ambas plataformas y guarda el Client ID', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  const doc = window.document;
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  const requests = [];
  window.fetch = async (url, options) => {
    if (options?.method === 'POST') requests.push({ action: String(url).replace('/api/', ''), body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ ok: true }) };
  };
  let stream;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream);

  const state = {
    token: 'test',
    settings: { ...defaults, Username: 'usuario' },
    twitch: { clientId: '', configured: false, error: '', channel: '', platforms: ['tiktok'], connected: false, connecting: false },
    tts: { connected: false, connector: true, resources: {}, queued: 0 },
    network: { address: '', port: 17900 },
    events: [],
    tools: { layout: { running: true, compositions: [] } },
  };
  const publish = value => stream.onmessage({ data: JSON.stringify(value) });
  publish(state);

  await until(() => doc.querySelector('.stream-trigger'));
  const trigger = doc.querySelector('.stream-trigger');
  assert.match(trigger.textContent, /TikTok/);
  assert.match(trigger.textContent, /Sin conectar/);
  assert.equal(doc.querySelector('.topbar-actions').children[1].classList.contains('stream-platform'), true);

  trigger.click();
  await until(() => doc.querySelector('#stream-panel'));
  const option = id => [...doc.querySelectorAll('.stream-platform-option')].find(button => new RegExp(id, 'i').test(button.textContent));
  assert.equal(option('TikTok').getAttribute('aria-pressed'), 'true');
  assert.equal(option('Twitch').getAttribute('aria-pressed'), 'false');
  assert.ok(doc.querySelector('.tiktok-connection-panel'));
  assert.equal(doc.querySelector('.twitch-connection-panel'), null);

  option('Twitch').click();
  await until(() => requests.some(request => request.action === 'stream/save'));
  assert.deepEqual(requests.find(request => request.action === 'stream/save').body, { Platforms: ['tiktok', 'twitch'], TwitchChannel: '' });

  state.settings = { ...state.settings, Platforms: ['tiktok', 'twitch'] };
  publish(state);
  await until(() => /TikTok \+ Twitch/.test(doc.querySelector('.stream-trigger').textContent));
  assert.match(doc.querySelector('.stream-trigger').textContent, /Falta Client ID/);
  assert.ok(doc.querySelector('.tiktok-connection-panel'));
  assert.ok(doc.querySelector('.twitch-connection-panel'));
  await until(() => doc.querySelector('.stream-alert-dialog'));
  const alert = doc.querySelector('.stream-alert-dialog');
  assert.match(alert.textContent, /público y único/);
  assert.match(alert.textContent, /URL de redireccionamiento de OAuth/);
  assert.match(alert.textContent, /Application Integration/);
  assert.match(alert.textContent, /Tipo de cliente/);
  assert.match(alert.textContent, /Público/);
  assert.match(alert.querySelector('.stream-alert-code').textContent, /127\.0\.0\.1:17900\/api\/twitch\/callback/);
  assert.match(alert.textContent, /cifrado en este equipo/);
  assert.ok(doc.querySelector('.stream-alert-footer a[href="https://dev.twitch.tv/console/apps"]'));

  const accept = [...doc.querySelectorAll('.stream-alert-dialog button')].find(button => button.textContent === 'Entendido');
  assert.ok(accept);
  accept.click();
  await until(() => !doc.querySelector('.stream-alert-dialog'));

  const [clientInput, channelInput] = doc.querySelectorAll('.twitch-connection-panel input');
  assert.ok(clientInput);
  assert.ok(channelInput);
  assert.equal(clientInput.type, 'password');
  const toggle = doc.querySelector('.twitch-secret-toggle');
  assert.ok(toggle);
  assert.match(toggle.getAttribute('aria-label'), /Mostrar Client ID/);
  toggle.click();
  await pause();
  assert.equal(doc.querySelector('.twitch-connection-panel input').type, 'text');
  assert.match(doc.querySelector('.twitch-secret-toggle').getAttribute('aria-label'), /Ocultar Client ID/);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(clientInput, 'a'.repeat(30));
  clientInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(channelInput, 'MiCanal');
  channelInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  await pause();

  const save = [...doc.querySelectorAll('.twitch-connection-panel button')].find(button => button.textContent === 'Guardar');
  assert.ok(save);
  assert.equal(save.disabled, false);
  save.click();
  const saved = () => requests.find(request => request.action === 'stream/save' && request.body.TwitchClientId === 'a'.repeat(30));
  await until(saved);
  assert.deepEqual(saved().body, { Platforms: ['tiktok', 'twitch'], TwitchClientId: 'a'.repeat(30), TwitchChannel: 'micanal' });

  state.twitch = { clientId: 'a'.repeat(30), configured: true, error: '', channel: 'micanal', platforms: ['tiktok', 'twitch'], connected: false, connecting: false };
  state.settings = { ...state.settings, TwitchChannel: 'micanal' };
  publish(state);
  await until(() => /Client ID guardado/.test(doc.querySelector('.twitch-connection-panel').textContent));
  await until(() => /2 plataformas/.test(doc.querySelector('.stream-trigger').textContent));
  await until(() => doc.querySelector('.twitch-connection-panel input').type === 'password');

  option('TikTok').click();
  const onlyTwitch = () => requests.find(request => request.action === 'stream/save' && request.body.Platforms?.length === 1 && request.body.Platforms[0] === 'twitch');
  await until(onlyTwitch);
  assert.deepEqual(onlyTwitch().body, { Platforms: ['twitch'], TwitchChannel: 'micanal' });
  state.settings = { ...state.settings, Platforms: ['twitch'] };
  state.twitch = { ...state.twitch, platforms: ['twitch'] };
  publish(state);
  await until(() => {
    const text = doc.querySelector('.stream-trigger').textContent;
    return /Twitch/.test(text) && !/TikTok/.test(text);
  });
  assert.equal(doc.querySelector('.tiktok-connection-panel'), null);
  assert.ok(doc.querySelector('.twitch-connection-panel'));

  const before = requests.filter(request => request.action === 'stream/save').length;
  option('Twitch').click();
  await until(() => doc.querySelector('.toast-warning'));
  assert.match(doc.querySelector('.toast-warning').textContent, /al menos una plataforma/);
  await pause();
  assert.equal(requests.filter(request => request.action === 'stream/save').length, before);

  const sidebarText = () => doc.querySelector('.sidebar nav').textContent;
  assert.doesNotMatch(sidebarText(), /Quién da más|Comandos de chat|Actividad del directo/);
  assert.match(sidebarText(), /Vista general/);
  assert.match(sidebarText(), /Chat en voz alta/);
  assert.match(sidebarText(), /Editor de escenas/);
  assert.match(sidebarText(), /Intro y Outro/);
  assert.match(sidebarText(), /Cola de anuncios/);
  assert.match(sidebarText(), /Anuncios rotativos/);
  assert.match(sidebarText(), /Alertas del directo/);
  assert.match(sidebarText(), /Quién envía más regalos/);
  assert.match(sidebarText(), /Puntos del canal/);
  assert.match(sidebarText(), /Subasta con regalos/);
  assert.match(sidebarText(), /Mostrar redes sociales/);
  assert.match(sidebarText(), /Rueda de desafíos/);
  assert.match(sidebarText(), /Canción actual/);

  const homeTitles = () => [...doc.querySelectorAll('.home-widget-open')].map(button => button.textContent.trim());
  assert.deepEqual(homeTitles(), ['Editor de escenas', 'Intro y Outro', 'Cola de anuncios', 'Anuncios rotativos', 'Alertas del directo', 'Quién envía más regalos', 'Puntos del canal', 'Subasta con regalos', 'Mostrar redes sociales', 'Rueda de desafíos', 'Canción actual']);

  option('TikTok').click();
  await until(() => requests.some(request => request.action === 'stream/save' && request.body.Platforms?.includes('tiktok')));
  state.settings = { ...state.settings, Platforms: ['tiktok'] };
  state.twitch = { ...state.twitch, platforms: ['tiktok'] };
  publish(state);
  await until(() => sidebarText().includes('Quién da más «Me gusta»'));

  const likesNav = [...doc.querySelectorAll('.sidebar .nav-item')].find(button => button.textContent.trim() === 'Quién da más «Me gusta»');
  assert.ok(likesNav);
  likesNav.click();
  await until(() => window.location.pathname === '/likes');

  state.settings = { ...state.settings, Platforms: ['twitch'] };
  state.twitch = { ...state.twitch, platforms: ['twitch'] };
  publish(state);
  await until(() => window.location.pathname === '/' && doc.querySelector('.toast-info'));
  assert.match(doc.querySelector('.toast-info').textContent, /requiere TikTok/);
  assert.equal(doc.querySelector('.nav-item.active').textContent, 'Vista general');
});

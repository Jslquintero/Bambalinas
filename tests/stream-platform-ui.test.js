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

test('el menú superior elige y conecta ambas plataformas y Plataformas las configura por separado', async t => {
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
    profiles: { activeId: 'default', items: [{ id: 'default', name: 'Principal' }] },
    tools: { layout: { running: true, compositions: [] } },
  };
  const publish = value => stream.onmessage({ data: JSON.stringify(value) });
  publish(state);

  await until(() => doc.querySelector('.stream-trigger'));
  const trigger = doc.querySelector('.stream-trigger');
  await until(() => !/Sin conexión\b/.test(trigger.textContent));
  assert.match(trigger.textContent, /TikTok/);
  assert.match(trigger.textContent, /Sin conectar/);
  const topbarActions = doc.querySelector('.topbar-actions');
  assert.equal(topbarActions.children.length, 1, 'La barra superior usa un solo menú');
  assert.equal(topbarActions.firstElementChild.classList.contains('stream-platform'), true);

  trigger.click();
  await until(() => doc.querySelector('#stream-panel'));
  assert.ok(doc.querySelector('#stream-panel .profile-picker-trigger'), 'El perfil activo vive en el menú');
  const menuRow = label => [...doc.querySelectorAll('#stream-panel .studio-menu-row')].find(button => button.textContent.includes(label));
  const openRow = async label => {
    if (menuRow(label).getAttribute('aria-expanded') !== 'true') menuRow(label).click();
    await until(() => menuRow(label).getAttribute('aria-expanded') === 'true');
  };
  await openRow('Acceso desde otros equipos');
  assert.ok(doc.querySelector('#stream-panel .network-panel-inline'), 'El acceso desde otros equipos vive en el menú');
  menuRow('Acceso desde otros equipos').click();
  await openRow('Plataformas');
  assert.equal(doc.querySelectorAll('#stream-panel .stream-platform-option').length, 0, 'El desplegable ya no muestra la configuración');
  assert.equal(doc.querySelector('#stream-panel .tiktok-connection-panel'), null, 'La configuración vive en Plataformas');
  assert.equal(doc.querySelector('#stream-panel .twitch-connection-panel'), null);
  const pick = id => [...doc.querySelectorAll('#stream-panel .stream-platform-pick')].find(button => new RegExp(id, 'i').test(button.textContent));
  assert.equal(pick('TikTok').getAttribute('aria-pressed'), 'true');
  assert.equal(pick('Twitch').getAttribute('aria-pressed'), 'false');

  pick('Twitch').click();
  await until(() => requests.some(request => request.action === 'stream/save' && request.body.Platforms?.includes('twitch')));
  assert.deepEqual(requests.find(request => request.action === 'stream/save' && request.body.Platforms?.includes('twitch')).body, { Platforms: ['tiktok', 'twitch'], TwitchChannel: '' });

  state.settings = { ...state.settings, Platforms: ['tiktok', 'twitch'] };
  state.twitch = { ...state.twitch, platforms: ['tiktok', 'twitch'] };
  publish(state);
  await until(() => /Falta el Client ID de Twitch/.test(doc.querySelector('.stream-panel-status').textContent));
  assert.match(doc.querySelector('.stream-primary-action').textContent, /Configurar cuentas/);

  doc.querySelector('.stream-primary-action').click();
  await until(() => window.location.pathname === '/platforms' && doc.querySelector('.platforms-studio'));
  assert.match(doc.querySelector('.platforms-studio .module-header').textContent, /Plataformas del directo/);
  assert.match(doc.querySelector('.breadcrumb').textContent, /Plataformas/);
  assert.equal(doc.querySelectorAll('.platforms-studio .platforms-card').length, 2, 'La página se divide en TikTok y Twitch');
  assert.ok(doc.querySelector('.tiktok-connection-panel'));
  assert.ok(doc.querySelector('.twitch-connection-panel'));
  assert.equal([...doc.querySelectorAll('.twitch-connection-panel button')].some(button => /Conectar|Desconectar/.test(button.textContent)), false, 'Twitch se conecta desde el header');

  const tiktokInput = doc.querySelector('.tiktok-connection-panel input');
  assert.equal(tiktokInput.value, 'usuario');
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(tiktokInput, 'nuevo_usuario');
  tiktokInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  await pause();
  const saveTikTok = [...doc.querySelectorAll('.tiktok-connection-panel button')].find(button => button.textContent === 'Guardar');
  assert.ok(saveTikTok);
  assert.equal(saveTikTok.disabled, false);
  saveTikTok.click();
  await until(() => requests.some(request => request.action === 'settings' && request.body.Username === 'nuevo_usuario'));
  assert.equal(requests.find(request => request.action === 'settings' && request.body.Username === 'nuevo_usuario').body.Username, 'nuevo_usuario');
  state.settings = { ...state.settings, Username: 'nuevo_usuario' };
  publish(state);

  const help = [...doc.querySelectorAll('.twitch-connection-panel button')].find(button => /Client ID/.test(button.textContent));
  assert.ok(help);
  help.click();
  await until(() => doc.querySelector('.stream-alert-dialog'));
  const alert = doc.querySelector('.stream-alert-dialog');
  assert.match(alert.textContent, /público y único/);
  assert.match(alert.textContent, /URL de redireccionamiento de OAuth/);
  assert.match(alert.textContent, /Application Integration/);
  assert.match(alert.textContent, /Tipo de cliente/);
  assert.match(alert.textContent, /Público/);
  assert.match(alert.querySelector('.stream-alert-code').textContent, /localhost:17900\/api\/twitch\/callback/);
  assert.equal(alert.querySelectorAll('.stream-alert-figure img').length, 2, 'La guía muestra las capturas de registro y administración');
  assert.match(alert.querySelector('.stream-alert-figure img').getAttribute('src'), /twitch-register-app/);
  assert.match(alert.textContent, /ID de cliente/);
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

  const home = [...doc.querySelectorAll('.sidebar .nav-item')].find(button => button.textContent.trim() === 'Vista general');
  assert.ok(home);
  home.click();
  await until(() => window.location.pathname === '/' && doc.querySelector('.stream-trigger'));

  doc.querySelector('.stream-trigger').click();
  await until(() => doc.querySelector('#stream-panel'));
  [...doc.querySelectorAll('#stream-panel .studio-menu-row')]
    .find(button => button.textContent.includes('Plataformas')).click();
  await until(() => doc.querySelector('.stream-primary-action'));
  const connectBoth = [...doc.querySelectorAll('#stream-panel button')].find(button => button.getAttribute('aria-label') === 'Conectar TikTok y Twitch');
  assert.ok(connectBoth, 'El desplegable conecta ambas plataformas a la vez');
  assert.match(connectBoth.textContent, /Conectar ambas/);
  connectBoth.click();
  await until(() => requests.some(request => request.action === 'connect') && requests.some(request => request.action === 'twitch/connect'));
  assert.deepEqual(requests.find(request => request.action === 'connect').body, {});
  assert.deepEqual(requests.find(request => request.action === 'twitch/connect').body, {});

  state.tts.connected = true;
  state.twitch = { ...state.twitch, connected: true, live: true };
  publish(state);
  await until(() => /Todo conectado/.test(doc.querySelector('.stream-trigger').textContent));
  await until(() => /Desconectar ambas/.test(doc.querySelector('.stream-primary-action').textContent));

  pick('TikTok').click();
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
  assert.match(doc.querySelector('.stream-trigger').textContent, /En directo/);

  const before = requests.filter(request => request.action === 'stream/save').length;
  pick('Twitch').click();
  await until(() => doc.querySelector('.toast-warning'));
  assert.match(doc.querySelector('.toast-warning').textContent, /al menos una plataforma/);
  await pause();
  assert.equal(requests.filter(request => request.action === 'stream/save').length, before);

  const navigationText = () => doc.querySelector('.sidebar nav').textContent;
  assert.doesNotMatch(navigationText(), /Plataformas/);
  assert.match(navigationText(), /Vista general/);
  assert.doesNotMatch(doc.querySelector('.sidebar').textContent, /Ajustes/);
});

test('conectar TikTok pide un código en el panel y Twitch espera a la verificación', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  const doc = window.document;
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  const requests = [];
  const verification = { state: 'pending', uniqueId: 'ana', code: 'SB-7F3A9C', deadline: Date.now() + 300000, secondsLeft: 300, message: '' };
  window.fetch = async (url, options) => {
    const action = String(url).replace('/api/', '');
    const body = options?.method === 'POST' ? JSON.parse(options.body) : null;
    if (options?.method === 'POST') requests.push({ action, body });
    if (action === 'connect') return { ok: true, json: async () => ({ ok: true, verification }) };
    return { ok: true, json: async () => ({ ok: true }) };
  };
  let stream;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream);

  const state = {
    token: 'test',
    settings: { ...defaults, Username: 'ana', Platforms: ['tiktok', 'twitch'], TwitchChannel: 'micanal' },
    twitch: { clientId: 'a'.repeat(30), configured: true, error: '', channel: 'micanal', platforms: ['tiktok', 'twitch'], connected: false, connecting: false },
    tts: { connected: false, connecting: false, connector: true, resources: {}, queued: 0, verification: null, verified: false },
    network: { address: '', port: 17900 },
    events: [],
    tools: { layout: { running: true, compositions: [] } },
  };
  const publish = value => stream.onmessage({ data: JSON.stringify(value) });
  publish(state);

  await until(() => doc.querySelector('.stream-trigger'));
  doc.querySelector('.stream-trigger').click();
  await until(() => doc.querySelector('#stream-panel'));
  [...doc.querySelectorAll('#stream-panel .studio-menu-row')]
    .find(button => button.textContent.includes('Plataformas')).click();
  await until(() => doc.querySelector('.stream-panel-status'));
  assert.match(doc.querySelector('.stream-panel-status').textContent, /verifica que la cuenta es tuya/);
  doc.querySelector('.stream-primary-action').click();
  await until(() => requests.some(request => request.action === 'connect'));
  assert.deepEqual(requests.find(request => request.action === 'connect').body, {});
  assert.equal(requests.some(request => request.action === 'twitch/connect'), false, 'Twitch espera a que TikTok quede verificado');

  state.tts = { ...state.tts, connecting: true, verification };
  publish(state);
  await until(() => doc.querySelector('.tiktok-verify'));
  const card = doc.querySelector('.tiktok-verify');
  assert.match(card.querySelector('.tiktok-verify-code').textContent, /SB-7F3A9C/);
  assert.match(card.textContent, /dueño de la sala/);
  assert.match(card.textContent, /Nunca compartas este código/);
  assert.match(doc.querySelector('.stream-primary-action').textContent, /Esperando código/);
  assert.equal(doc.querySelector('.stream-primary-action').disabled, true);

  const showCode = [...doc.querySelectorAll('#stream-panel button')].find(button => /Ver código/.test(button.textContent));
  assert.ok(showCode, 'El menú permite recuperar el código');
  doc.querySelector('.tiktok-verify button[aria-label="Ocultar verificación"]').click();
  await until(() => !doc.querySelector('.tiktok-verify'));
  showCode.click();
  await until(() => doc.querySelector('.tiktok-verify'));

  state.tts = { ...state.tts, connecting: false, connected: true, verified: true, verification: { ...verification, state: 'verified', code: '', deadline: null, secondsLeft: 0 } };
  publish(state);
  await until(() => /Cuenta verificada/.test(doc.body.textContent));
  await until(() => requests.some(request => request.action === 'twitch/connect'));
});

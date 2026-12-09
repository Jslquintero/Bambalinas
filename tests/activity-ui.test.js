import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultActivity } from '../modules/activity/config.js';

const pause = () => new Promise(resolve => setTimeout(resolve, 20));
async function until(check) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

function prepare(window) {
  window.structuredClone = structuredClone;
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  window.HTMLMediaElement.prototype.pause = () => {};
  window.HTMLMediaElement.prototype.load = () => {};
}

function run() {
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  return fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8');
}

function examples() {
  return [
    { id: '1', type: 'comment', platform: 'tiktok', user: 'Ana', text: 'Hola a todos', userId: '1', createdAt: Date.now() },
    { id: '2', type: 'follow', platform: 'twitch', user: 'María', userId: '2', createdAt: Date.now() },
    { id: '3', type: 'gift', platform: 'tiktok', user: 'Carlos', gift: 'Rosa', count: 3, userId: '3', createdAt: Date.now() },
    { id: '4', type: 'sub', platform: 'twitch', user: 'Sofía', subKind: 'superfan', userId: '4', createdAt: Date.now() },
  ];
}

test('activity output renders the combined feed, counters and empty state', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/?activity-output=1#tiktok.studio', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  prepare(window);
  let tool = {
    config: structuredClone(defaultActivity),
    events: examples(),
    counters: { comment: 1, follow: 1, share: 0, gift: 1, sub: 1, chest: 0, join: 0 },
    viewers: 1234,
    peakViewers: 2000,
    live: true,
  };
  window.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ tools: { activity: tool } }) });
  window.eval(run());
  await until(() => window.document.querySelector('.activity-board'));
  const doc = window.document;
  assert.ok(doc.querySelector('.activity-source-board'));
  assert.equal(doc.querySelectorAll('.activity-row').length, 4);
  assert.match(doc.querySelector('.activity-board').textContent, /Hola a todos/);
  assert.match(doc.querySelector('.activity-board').textContent, /Rosa/);
  assert.match(doc.querySelector('.activity-board').textContent, /Super Fan/);
  assert.equal(doc.querySelectorAll('.activity-platform[data-platform="twitch"]').length, 2);
  assert.equal(doc.querySelectorAll('.activity-platform[data-platform="tiktok"]').length, 2);
  assert.equal(doc.querySelector('.activity-status').textContent.trim(), 'En directo');
  assert.equal(doc.querySelector('.activity-counters').textContent.replace(/\s/g, ''), '1101100');
  assert.equal(doc.querySelector('.activity-viewers').textContent.replace(/\s/g, ''), '1234');
  assert.match(doc.querySelector('.activity-viewers').getAttribute('title'), /pico 2000/);
  assert.equal(doc.documentElement.classList.contains('activity-output'), true);

  tool = { ...tool, config: { ...defaultActivity, showViewers: false } };
  await until(() => !doc.querySelector('.activity-viewers'));
  tool = { ...tool, config: structuredClone(defaultActivity) };

  tool = { ...tool, events: [], counters: { comment: 0, follow: 0, share: 0, gift: 0, sub: 0, chest: 0, join: 0 } };
  await until(() => doc.querySelector('.activity-empty'));
  assert.match(doc.querySelector('.activity-empty').textContent, /aparecerán aquí/);

  const at = new Date(2026, 0, 1, 21, 5).getTime();
  const timed = { ...examples()[0], createdAt: at };
  const fontId = 'a'.repeat(24);
  tool = {
    ...tool,
    config: { ...defaultActivity, showTime: true, timeFormat: '12', fontFamily: 'google:' + fontId },
    events: [timed],
  };
  await until(() => doc.querySelector('.activity-copy time')?.textContent === '9:05 PM');
  assert.equal(doc.querySelector('.activity-copy time').textContent, '9:05 PM');
  await until(() => doc.getElementById('notification-font-' + fontId));
  assert.equal(doc.getElementById('notification-font-' + fontId).getAttribute('href'), '/notification-fonts/' + fontId + '.css');

  tool = { ...tool, config: { ...defaultActivity, showTime: true, timeFormat: '24' } };
  await until(() => doc.querySelector('.activity-copy time')?.textContent === '21:05');
  assert.equal(doc.querySelector('.activity-copy time').textContent, '21:05');

  const customCss = '.activity-board { --activity-color: rgb(255, 0, 0); }';
  tool = { ...tool, config: { ...defaultActivity, customCss }, events: [timed] };
  await until(() => doc.querySelector('.activity-css-surface'));
  const host = doc.querySelector('.activity-css-surface');
  await until(() => host.shadowRoot?.querySelector('.activity-board'));
  assert.match(host.shadowRoot.textContent, /--activity-color: rgb\(255, 0, 0\)/);
  assert.equal(doc.querySelector('.activity-board'), null);
});

test('activity source output omits the floating window controls even inside the desktop app', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/?activity-output=1&source=1&studio=test#tiktok.studio', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  prepare(window);
  window.__BAMBALINAS_DESKTOP__ = true;
  window.__TAURI_INTERNALS__ = { invoke: async () => null };
  window.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ tools: { activity: {
    config: structuredClone(defaultActivity),
    events: examples(),
    counters: { comment: 1, follow: 1, share: 0, gift: 1, sub: 1, chest: 0, join: 0 },
    viewers: 10,
    peakViewers: 20,
    live: true,
  } } }) });
  window.eval(run());
  const doc = window.document;
  await until(() => doc.querySelector('.activity-board'));
  assert.ok(doc.querySelector('.activity-source-board'));
  assert.equal(doc.querySelector('.activity-window-board'), null);
  assert.equal(doc.querySelector('[aria-label="Mantener siempre encima"]'), null);
  assert.equal(doc.querySelector('[aria-label="Permitir clics a través"]'), null);
  assert.equal(doc.querySelector('[aria-label="Desactivar clics a través"]'), null);
  assert.equal(doc.querySelector('[aria-label="Ajustes de apariencia"]'), null);
  assert.equal(doc.querySelector('[aria-label="Cerrar ventana"]'), null);
});

test('activity editor previews sample rows and opens the floating window with overlay options', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/activity', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  prepare(window);
  let copied = '';
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async value => { copied = value; } }, configurable: true });
  const calls = [];
  let stream;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.__BAMBALINAS_DESKTOP__ = true;
  window.__TAURI_INTERNALS__ = { invoke: async (command, args) => { calls.push({ command, args }); return null; } };
  window.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  window.eval(run());
  await until(() => stream);
  const state = {
    token: 'test',
    settings: { ...defaults, Username: 'usuario' },
    tts: { connected: true, resources: {}, queued: 0 },
    network: { address: '', port: 17900 },
    events: [],
    tools: {
      layout: { running: true, compositions: [] },
      activity: {
        config: structuredClone(defaultActivity),
        revision: 1,
        events: [],
        counters: { comment: 0, follow: 0, share: 0, gift: 0, sub: 0, chest: 0, join: 0 },
        total: 0,
        live: true,
        url: '/?activity-output=1#tiktok.studio',
        sourceUrl: '/?activity-output=1&source=1#tiktok.studio',
      },
    },
  };
  const publish = value => stream.onmessage({ data: JSON.stringify(value) });
  publish(state);
  const doc = window.document;
  await until(() => doc.querySelector('.activity-editor'));
  const findCopy = () => [...doc.querySelectorAll('.module-header-actions button')].find(button => button.textContent.includes('Copiar salida'));
  const copyButton = findCopy();
  assert.ok(copyButton);
  copyButton.click();
  await until(() => copied);
  assert.equal(copied, 'http://127.0.0.1:17900/?activity-output=1&source=1#tiktok.studio');
  state.network = { address: '192.168.1.30', port: 18001 };
  publish(state);
  await until(() => findCopy()?.getAttribute('aria-label')?.includes('192.168.1.30:18001'));
  copied = '';
  findCopy().click();
  await until(() => copied);
  assert.equal(copied, 'http://192.168.1.30:18001/?activity-output=1&source=1#tiktok.studio');
  state.network.address = '';
  publish(state);
  await until(() => findCopy()?.getAttribute('aria-label')?.includes('127.0.0.1:17900'));
  assert.ok(doc.querySelector('.activity-preview-stage .activity-board'));
  const previewRows = doc.querySelectorAll('.activity-preview-stage .activity-row').length;
  assert.ok(previewRows >= 3 && previewRows <= 7, 'La vista previa va mostrando ejemplos poco a poco');
  assert.equal(doc.querySelectorAll('.activity-preview-stage .activity-platform[data-platform="twitch"]').length, 0);
  assert.equal(doc.querySelector('.activity-preview-stage .activity-viewers').textContent.replace(/\s/g, ''), '128');
  assert.match(doc.querySelector('.activity-preview-meta').textContent, /Pico: 342/);
  assert.ok([...doc.querySelectorAll('.activity-settings .toggle-row')].some(row => row.querySelector('label')?.textContent.trim() === 'Mostrar espectadores'));
  assert.ok(doc.querySelector('.activity-toolbar').textContent.includes('Ventana flotante'));
  assert.equal(doc.querySelector('.activity-toolbar').textContent.includes('Copiar salida'), false);
  assert.equal([...doc.querySelectorAll('.activity-settings .field label')].some(label => label.textContent.trim() === 'Texto cuando no hay eventos'), false);
  assert.equal([...doc.querySelectorAll('.activity-settings .field label')].some(label => label.textContent.trim() === 'Formato de hora'), false);
  const timeToggle = [...doc.querySelectorAll('.activity-settings .toggle-row')].find(row => row.querySelector('label')?.textContent.trim() === 'Mostrar hora');
  assert.ok(timeToggle);
  timeToggle.querySelector('[role="switch"]').click();
  await until(() => [...doc.querySelectorAll('.activity-settings .field label')].some(label => label.textContent.trim() === 'Formato de hora'));

  const eventsTab = [...doc.querySelectorAll('.editor-tabs-list .tabs-trigger')].find(button => button.textContent.trim() === 'Eventos');
  assert.ok(eventsTab);
  eventsTab.click();
  await until(() => doc.querySelector('.activity-type-group[data-platform="tiktok"]'));
  assert.equal(doc.querySelectorAll('.activity-type-group').length, 1);
  state.settings = { ...defaults, Username: 'usuario', Platforms: ['tiktok', 'twitch'] };
  publish(state);
  await until(() => doc.querySelector('.activity-type-group[data-platform="twitch"]'));
  assert.equal(doc.querySelectorAll('.activity-type-group').length, 2);
  assert.ok(doc.querySelector('.activity-type-group[data-platform="tiktok"]'));
  assert.ok(doc.querySelector('.activity-type-group[data-platform="twitch"]'));
  await until(() => doc.querySelector('.activity-preview-stage .activity-viewers-group'));
  assert.equal(doc.querySelectorAll('.activity-preview-stage .activity-viewers-group .activity-viewers').length, 2);
  assert.match(doc.querySelector('.activity-preview-stage .activity-viewers-group').textContent.replace(/\s/g, ''), /TikTok\d+\/Twitch\d+/);

  const cssTab = [...doc.querySelectorAll('.editor-tabs-list .tabs-trigger')].find(button => button.textContent.trim() === 'CSS');
  assert.ok(cssTab);
  cssTab.click();
  await until(() => doc.querySelector('.activity-css textarea'));
  assert.ok(doc.body.textContent.includes('Selectores y variables disponibles'));
  assert.ok([...doc.querySelectorAll('button')].some(button => button.textContent.includes('Insertar CSS actual')));
  assert.ok([...doc.querySelectorAll('button')].some(button => button.textContent.includes('Exportar tema')));

  const windowTab = [...doc.querySelectorAll('.editor-tabs-list .tabs-trigger')].find(button => button.textContent.trim() === 'Ventana');
  assert.equal(windowTab, undefined);
  assert.ok([...doc.querySelectorAll('.activity-toolbar button')].some(button => button.textContent.includes('Cerrar ventana flotante')));

  const open = [...doc.querySelectorAll('.activity-toolbar button')].find(button => button.textContent.includes('Ventana flotante'));
  assert.ok(open);
  open.click();
  await until(() => calls.some(call => call.command === 'open_output_window'));
  const call = calls.find(item => item.command === 'open_output_window');
  assert.equal(call.args.url, 'http://127.0.0.1:17900/?activity-output=1&studio=test#tiktok.studio');
  assert.equal(call.args.options.opacity, 100);
  assert.equal(call.args.options.clickThrough, false);
  assert.equal(call.args.options.alwaysOnTop, true);
  assert.equal(call.args.options.decorated, false);
  assert.equal(call.args.options.skipTaskbar, true);
});

test('activity floating window drags from the panel and edits opacity from the gear', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/?activity-output=1&studio=test#tiktok.studio', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  prepare(window);
  const calls = [];
  const tool = {
    config: structuredClone(defaultActivity),
    revision: 1,
    events: examples(),
    counters: { comment: 1, follow: 1, share: 0, gift: 1, sub: 1, chest: 0, join: 0 },
    live: true,
  };
  window.__TAURI_INTERNALS__ = { invoke: async (command, args) => { calls.push({ command, args }); } };
  window.fetch = async (url, options) => options?.method === 'POST'
    ? { ok: true, json: async () => ({ ok: true, notificationRevision: 2 }) }
    : { ok: true, headers: { get: () => null }, json: async () => ({ token: 'test', tools: { activity: tool } }) };
  window.eval(run());
  const doc = window.document;
  await until(() => doc.querySelector('.activity-board'));

  assert.equal(doc.querySelector('.activity-composer'), null);
  const pin = doc.querySelector('[aria-label="Mantener siempre encima"]');
  assert.ok(pin);
  assert.equal(pin.getAttribute('aria-pressed'), 'true');
  const gear = doc.querySelector('[aria-label="Ajustes de apariencia"]');
  assert.ok(gear);
  gear.click();
  await until(() => doc.querySelector('.activity-settings-panel'));
  const ranges = [...doc.querySelectorAll('.activity-settings-panel input[type=range]')];
  assert.equal(ranges.length, 3);
  assert.match(doc.querySelector('.activity-settings-panel').textContent, /Opacidad del fondo/);
  assert.match(doc.querySelector('.activity-settings-panel').textContent, /Opacidad del contenido/);
  assert.match(doc.querySelector('.activity-settings-panel').textContent, /Tamaño del contenido/);

  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(ranges[0], '40');
  ranges[0].dispatchEvent(new window.Event('input', { bubbles: true }));
  await until(() => doc.querySelector('.activity-settings-panel').textContent.includes('40%'));

  const panelText = [...doc.querySelectorAll('.activity-settings-panel label')].map(label => label.textContent);
  const taskbarSwitch = doc.querySelector('.activity-settings-panel [role="switch"]');
  assert.ok(taskbarSwitch);
  assert.equal(taskbarSwitch.getAttribute('aria-checked'), 'false');
  const taskbarLabel = panelText.findIndex(text => text.trim() === 'Mostrar en la barra de tareas');
  const sizeLabel = panelText.findIndex(text => text.includes('Tamaño del contenido'));
  assert.ok(taskbarLabel > sizeLabel, 'El interruptor de la barra de tareas debe ir debajo del tamaño del contenido');
  taskbarSwitch.click();
  await until(() => calls.some(call => call.command === 'update_output_window' && call.args.options.skipTaskbar === false));
  await until(() => taskbarSwitch.getAttribute('aria-checked') === 'true');

  // Con opacidad de fondo 0 el borde y la sombra también desaparecen.
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(ranges[0], '0');
  ranges[0].dispatchEvent(new window.Event('input', { bubbles: true }));
  await until(() => doc.querySelector('.activity-board')?.style.getPropertyValue('--activity-border').endsWith('00'));
  assert.match(doc.querySelector('.activity-board').style.getPropertyValue('--activity-shadow'), /00$/);

  doc.querySelector('[aria-label="Cerrar ajustes"]').click();
  await until(() => !doc.querySelector('.activity-settings-panel'));

  pin.click();
  await until(() => calls.some(call => call.command === 'update_output_window' && call.args.options.alwaysOnTop === false));
  await until(() => doc.querySelector('[aria-label="Mantener siempre encima"]')?.getAttribute('aria-pressed') === 'false');

  doc.querySelector('[aria-label="Permitir clics a través"]').click();
  await until(() => doc.querySelector('[aria-label="Desactivar clics a través"]'));
  const windowUpdate = calls.find(call => call.command === 'update_output_window' && call.args.options.clickThrough === true);
  assert.ok(windowUpdate);
  assert.equal(windowUpdate.args.options.alwaysOnTop, false);
  // El interruptor de la barra de tareas quedó activado arriba: skipTaskbar debe seguir en false.
  assert.equal(windowUpdate.args.options.skipTaskbar, false);
  await until(() => calls.some(call => call.command === 'sync_output_click_through' && Array.isArray(call.args.rect)));

  await pause();
  window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'l', ctrlKey: true, shiftKey: true }));
  await until(() => doc.querySelector('[aria-label="Permitir clics a través"]'));
  assert.ok(calls.some(call => call.command === 'update_output_window' && call.args.options.clickThrough === false));

  doc.querySelector('.activity-feed').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, button: 0 }));
  await until(() => calls.some(call => call.command === 'start_output_drag'));

  doc.querySelector('[aria-label="Cerrar ventana"]').click();
  await until(() => calls.some(call => call.command === 'close_current_output'));
});

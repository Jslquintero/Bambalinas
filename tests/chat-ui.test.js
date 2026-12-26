import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultChat } from '../modules/chat/config.js';

const pause = () => new Promise(resolve => setTimeout(resolve, 20));
async function until(check) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

function prepare(window) {
  window.structuredClone = structuredClone;
  window.__BAMBALINAS_POLL_MS__ = 30;
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
}

function run() {
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  return fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8');
}

test('chat output animates only new comments and follows the selected style', async t => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'http://127.0.0.1:17900/?chat-output=1#tiktok.studio',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  prepare(window);
  let tool = {
    config: structuredClone(defaultChat),
    comments: [{ id: 'old', user: 'Viejo', text: 'No debe repetirse', platform: 'tiktok', createdAt: Date.now() }],
  };
  window.fetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => ({ tools: { chat: tool } }),
  });
  window.eval(run());
  const doc = window.document;
  await until(() => doc.querySelector('.chat-stage'));
  await pause();
  assert.equal(doc.querySelectorAll('.chat-danmaku').length, 0, 'no debe repetir el historial al abrir la fuente');
  assert.equal(doc.documentElement.classList.contains('chat-output'), true);

  tool = {
    ...tool,
    comments: [...tool.comments, { id: 'new', user: 'Ana', text: '¡Hola a todos!', platform: 'tiktok', createdAt: Date.now() }],
  };
  await until(() => doc.querySelectorAll('.chat-danmaku').length === 1);
  const message = doc.querySelector('.chat-danmaku');
  assert.match(message.textContent, /¡Hola a todos!/);
  assert.equal(message.getAttribute('class'), 'chat-danmaku');

  tool = {
    ...tool,
    config: { ...defaultChat, showName: true, colorize: false, color: '#ff0000' },
    comments: [...tool.comments, { id: 'name', user: 'Luis', text: 'GG', platform: 'tiktok', createdAt: Date.now() }],
  };
  await until(() => [...doc.querySelectorAll('.chat-danmaku')].some(node => node.textContent === 'Luis: GG'));
  const named = [...doc.querySelectorAll('.chat-danmaku')].find(node => node.textContent === 'Luis: GG');
  assert.match(named.style.color, /^(#ff0000|rgb\(255, 0, 0\))$/);

  tool = { ...tool, config: { ...defaultChat, enabled: false } };
  await until(() => !doc.querySelector('.chat-stage'));
});

test('chat studio renders the preview, sends a test comment and saves the platform', async t => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'http://127.0.0.1:17900/chat',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  prepare(window);
  let stream;
  const requests = [];
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.localStorage.setItem('live-studio.onboarding.tours.v1', JSON.stringify({ chat: true }));
  window.fetch = async (url, options = {}) => {
    requests.push({ url, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null });
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ ok: true, notificationRevision: 2 }) };
  };
  window.eval(run());
  await until(() => stream);
  stream.onmessage({ data: JSON.stringify({
    token: 'test',
    settings: { ...defaults, Username: 'usuario', Platforms: ['tiktok', 'twitch'] },
    tts: { connected: false, connector: true, resources: {}, queued: 0 },
    twitch: { connected: false },
    events: [],
    tools: {
      layout: { running: true, compositions: [] },
      chat: { config: structuredClone(defaultChat), revision: 1, comments: [], blocked: ['tonto'], url: '/?chat-output=1#tiktok.studio' },
    },
  }) });
  const doc = window.document;
  await until(() => doc.querySelector('.chat-editor'));
  assert.match(doc.querySelector('.chat-editor .module-header-heading').textContent, /Chat flotante/);
  assert.ok(doc.querySelector('.chat-preview-stage'));
  await until(() => doc.querySelector('.chat-preview-stage .chat-danmaku'));

  const testButton = [...doc.querySelectorAll('.chat-toolbar button')].find(button => button.textContent.includes('Probar comentario'));
  assert.ok(testButton);
  testButton.click();
  await until(() => requests.some(request => request.url === '/api/chat/test'));

  const platformSelect = [...doc.querySelectorAll('.chat-editor select')].find(select => [...select.options].some(option => option.value === 'twitch'));
  assert.ok(platformSelect);
  platformSelect.value = 'twitch';
  platformSelect.dispatchEvent(new window.Event('change', { bubbles: true }));
  await until(() => requests.some(request => request.url === '/api/chat/save' && request.body?.platform === 'twitch'));

  const rowsField = [...doc.querySelectorAll('.chat-editor .field')].find(field => field.querySelector('label')?.textContent === 'Filas');
  assert.ok(rowsField, 'el editor permite elegir la cantidad de filas');
  const rowsInput = rowsField.querySelector('input[type="range"]');
  assert.equal(rowsInput.min, '0');
  assert.equal(rowsInput.max, '20');
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(rowsInput, '1');
  rowsInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  await until(() => requests.some(request => request.url === '/api/chat/save' && request.body?.lanes === 1));

  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(rowsInput, '40');
  rowsInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  await until(() => requests.some(request => request.url === '/api/chat/save' && request.body?.lanes === 20));
  assert.equal(rowsInput.value, '20', 'el campo limita las filas al máximo de 20');

  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(rowsInput, '0');
  rowsInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  await until(() => requests.some(request => request.url === '/api/chat/save' && request.body?.lanes === 0));

  const blockedInput = [...doc.querySelectorAll('.chat-editor textarea')].find(area => area.value === 'tonto');
  assert.ok(blockedInput, 'el editor muestra la lista compartida de palabras prohibidas');
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(blockedInput, 'tonto\nspam');
  blockedInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  await until(() => [...doc.querySelectorAll('.chat-editor button')].some(button => button.textContent.includes('Guardar palabras')));
  [...doc.querySelectorAll('.chat-editor button')].find(button => button.textContent.includes('Guardar palabras')).click();
  await until(() => requests.some(request => request.url === '/api/commands/blocked' && request.body?.blocked?.includes('spam')));
});


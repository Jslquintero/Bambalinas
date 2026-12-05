import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';

const pause = () => new Promise(resolve => setTimeout(resolve, 20));
async function until(check) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

test('el acceso desde otros equipos vive en la barra superior y comparte los widgets', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  const doc = window.document;
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  let copied = '';
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async value => { copied = value; } }, configurable: true });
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
    tts: { connected: false, connector: true, resources: {}, queued: 0 },
    network: { address: '', port: 17900 },
    events: [],
    tools: { layout: { running: true, compositions: [] } },
  };
  const publish = value => stream.onmessage({ data: JSON.stringify(value) });
  publish(state);

  await until(() => doc.querySelector('.network-trigger'));
  const actions = doc.querySelector('.topbar-actions');
  assert.ok(actions);
  assert.equal(actions.firstElementChild.classList.contains('network-access'), true);
  assert.equal(actions.children[1].classList.contains('tiktok-connection'), true);
  assert.equal(doc.querySelector('.home-network'), null);

  const trigger = doc.querySelector('.network-trigger');
  assert.match(trigger.textContent, /Otros equipos/);
  assert.match(trigger.textContent, /Inactivo/);
  trigger.click();
  await until(() => doc.querySelector('#network-panel'));
  assert.match(doc.querySelector('#network-panel').textContent, /Comparte tus widgets con equipos de la misma red/);

  doc.querySelector('#network-panel .switch').click();
  await until(() => requests.some(request => request.action === 'network/share'));
  assert.deepEqual(requests.find(request => request.action === 'network/share').body, { enabled: true });

  state.network = { address: '192.168.1.30', port: 18001 };
  publish(state);
  await until(() => /Activo/.test(doc.querySelector('.network-trigger').textContent));
  const link = doc.querySelector('.network-access-link a');
  assert.ok(link);
  assert.equal(link.href, 'http://192.168.1.30:18001/');
  const copy = [...doc.querySelectorAll('.network-access-link button')].find(button => button.textContent.includes('Copiar enlace'));
  assert.ok(copy);
  copy.click();
  await until(() => copied);
  assert.equal(copied, 'http://192.168.1.30:18001');
});

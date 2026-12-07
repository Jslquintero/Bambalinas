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

test('el acceso desde otros equipos vive en el menú superior y comparte los widgets', async t => {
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

  await until(() => doc.querySelector('.stream-trigger'));
  const actions = doc.querySelector('.topbar-actions');
  assert.ok(actions);
  assert.equal(actions.children.length, 1, 'La barra superior agrupa todo en un solo menú');
  assert.equal(actions.firstElementChild.classList.contains('stream-platform'), true);
  assert.equal(doc.querySelector('.network-trigger'), null);
  assert.equal(doc.querySelector('.home-network'), null);

  doc.querySelector('.stream-trigger').click();
  await until(() => doc.querySelector('#stream-panel'));
  const networkRow = [...doc.querySelectorAll('#stream-panel .studio-menu-row')]
    .find(button => button.textContent.includes('Acceso desde otros equipos'));
  networkRow.click();
  await until(() => doc.querySelector('#stream-panel .network-panel-inline'));
  assert.match(doc.querySelector('.network-panel-inline').textContent, /Comparte tus widgets con equipos de la misma red/);

  doc.querySelector('.network-panel-inline .switch').click();
  await until(() => requests.some(request => request.action === 'network/share'));
  assert.deepEqual(requests.find(request => request.action === 'network/share').body, { enabled: true });

  state.network = { address: '192.168.1.30', port: 18001 };
  publish(state);
  await until(() => doc.querySelector('.network-access-link a'));
  const link = doc.querySelector('.network-access-link a');
  assert.equal(link.href, 'http://192.168.1.30:18001/');
  const copy = [...doc.querySelectorAll('.network-access-link button')].find(button => button.textContent.includes('Copiar enlace'));
  assert.ok(copy);
  copy.click();
  await until(() => copied);
  assert.equal(copied, 'http://192.168.1.30:18001');
});

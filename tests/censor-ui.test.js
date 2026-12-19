import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultCensor } from '../modules/censor/config.js';

const pause = () => new Promise(resolve => setTimeout(resolve, 30));
async function until(check) {
  for (let i = 0; i < 240; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

async function mount(t, route) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900' + route, runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  let stream, latest = null, offline = false, polls = 0;
  const requests = [];
  const uploaded = '/censor-assets/' + 'c'.repeat(64) + '.png';
  window.structuredClone = structuredClone;
  window.__BAMBALINAS_POLL_MS__ = 5;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.fetch = async (url, options = {}) => {
    if (String(url).startsWith('/api/output')) {
      polls += 1;
      if (offline) throw new Error('sin conexión');
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => structuredClone(latest ?? { tools: {} }) };
    }
    const body = JSON.parse(options.body);
    requests.push({ url, body });
    if (url === '/api/censor/upload') return { ok: true, json: async () => ({ ok: true, image: uploaded }) };
    if (url === '/api/censor/save') return { ok: true, json: async () => ({ ok: true, censorRevision: 11 }) };
    if (url === '/api/censor/active') return { ok: true, json: async () => ({ ok: true, active: body.active }) };
    return { ok: true, json: async () => ({ ok: true }) };
  };
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream || polls > 0);
  return {
    window,
    requests,
    publish: state => { latest = state; offline = false; if (stream) stream.onmessage({ data: JSON.stringify(state) }); },
  };
}

const stateFor = (config, extra = {}) => ({
  token: 'test', settings: defaults, tts: { resources: {}, queued: 0 }, events: [],
  tools: {
    layout: {}, ads: {},
    censor: {
      available: true,
      running: true,
      url: '/output/censor#tiktok.studio',
      revision: 10,
      config: { ...defaultCensor, ...config },
      active: false,
      hotkeyStatus: 'active',
      hotkeyError: '',
      ...extra,
    },
  },
});

test('Censura rápida edits the cover, hotkey, image and live state', async t => {
  const { window, requests, publish } = await mount(t, '/censor');
  publish(stateFor({}));
  await until(() => window.document.querySelector('.censor-studio'));
  const doc = window.document;
  assert.equal(doc.querySelector('.nav-item.active').textContent, 'Censura rápida');
  assert.equal(doc.querySelector('.censor-studio .module-header-heading').textContent, 'Censura rápida');
  assert.ok(doc.querySelector('[data-guide="censor-mode"]'));
  assert.ok(doc.querySelector('[data-guide="censor-hotkey"]'));
  assert.ok(doc.querySelector('[data-guide="censor-preview"]'));
  const cover = () => doc.querySelector('.censor-preview-stage .censor-cover');
  assert.match(cover().className, /mode-frosted/);

  const modeButton = label => [...doc.querySelectorAll('.censor-mode-grid button')].find(button => button.textContent.trim() === label);
  assert.deepEqual([...doc.querySelectorAll('.censor-mode-grid button')].map(button => button.textContent.trim()), ['Vidrio esmerilado', 'Desenfoque gaussiano', 'Mosaico de píxeles', 'Color sólido', 'Imagen']);
  modeButton('Desenfoque gaussiano').click();
  await until(() => requests.some(request => request.url === '/api/censor/save' && request.body.mode === 'blur'));
  await until(() => cover().className.includes('mode-blur'));
  assert.match(doc.querySelector('.censor-mode-grid').parentElement.textContent, /Radio de desenfoque/);
  modeButton('Mosaico de píxeles').click();
  await until(() => requests.some(request => request.url === '/api/censor/save' && request.body.mode === 'mosaic'));
  await until(() => cover().className.includes('mode-mosaic'));

  [...doc.querySelectorAll('button')].find(button => button.textContent.includes('Censurar ahora')).click();
  await until(() => requests.some(request => request.url === '/api/censor/active' && request.body.active === true));

  [...doc.querySelectorAll('.censor-key-picker button')].find(button => button.textContent.trim() === 'Shift').click();
  await until(() => requests.some(request => request.url === '/api/censor/save' && request.body.hotkey === 'Ctrl+Alt+Shift+C'));

  modeButton('Imagen').click();
  await until(() => doc.querySelector('.censor-image-box'));
  const input = doc.querySelector('input[aria-label="Seleccionar imagen de censura"]');
  Object.defineProperty(input, 'files', { value: [new window.File(['png'], 'censura.png', { type: 'image/png' })], configurable: true });
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  await until(() => requests.some(request => request.url === '/api/censor/upload'));
  await until(() => requests.some(request => request.url === '/api/censor/save' && request.body.image === '/censor-assets/' + 'c'.repeat(64) + '.png'));
  await until(() => doc.querySelector('.censor-image-preview img')?.getAttribute('src') === '/censor-assets/' + 'c'.repeat(64) + '.png');
});

test('Censura rápida output stays transparent until active and renders the chosen cover', async t => {
  const { window, publish } = await mount(t, '/output/censor');
  publish({ tools: { censor: { active: false, config: { ...defaultCensor } } } });
  await pause();
  const doc = window.document;
  assert.ok(doc.documentElement.classList.contains('censor-output-page'));
  assert.equal(doc.querySelector('.censor-output-layer'), null);

  publish({ tools: { censor: { active: true, config: { ...defaultCensor, mode: 'mosaic', intensity: 40 } } } });
  await until(() => doc.querySelector('.censor-output-layer .censor-cover'));
  assert.match(doc.querySelector('.censor-output-layer .censor-cover').className, /mode-mosaic/);
  assert.equal(doc.querySelector('.censor-output-layer .censor-cover').style.getPropertyValue('--censor-intensity'), '40px');

  publish({ tools: { censor: { active: true, config: { ...defaultCensor, mode: 'image', image: '/censor-assets/' + 'd'.repeat(64) + '.png', imageFit: 'contain' } } } });
  await until(() => doc.querySelector('.censor-output-layer .censor-cover-image'));
  assert.equal(doc.querySelector('.censor-output-layer .censor-cover-image').getAttribute('src'), '/censor-assets/' + 'd'.repeat(64) + '.png');

  publish({ tools: { censor: { active: false, config: { ...defaultCensor } } } });
  await until(() => !doc.querySelector('.censor-output-layer'));
});

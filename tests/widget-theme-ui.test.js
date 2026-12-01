import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultBanners } from '../modules/banners/config.js';

const pause = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
async function until(check) {
  for (let i = 0; i < 240; i++) {
    if (check()) return;
    await pause();
  }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

async function mount(t) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/banners', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  let stream;
  const requests = [];
  window.structuredClone = structuredClone;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ ok: true, notificationRevision: 200 }) };
  };
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream);
  return { window, requests, publish: state => stream.onmessage({ data: JSON.stringify(state) }) };
}

const stateFor = config => ({
  token: 'test', settings: defaults, tts: { resources: {}, queued: 0 }, events: [],
  tools: { layout: {}, ads: {}, banners: { config, revision: 10, url: '/?banners-output=1#tiktok.studio' } },
});

const readBlob = (window, blob) => new Promise((resolve, reject) => {
  const reader = new window.FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsText(blob);
});

function setInput(window, input, value) {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
}

test('Ad banners export and import community widget theme files', async t => {
  const { window, requests, publish } = await mount(t);
  publish(stateFor({ ...structuredClone(defaultBanners), customCss: ''.trim() }));
  await until(() => window.document.querySelector('.banner-settings'));
  const doc = window.document;
  [...doc.querySelectorAll('.banner-settings [role="tab"]')].find(tab => tab.textContent === 'CSS').click();
  await until(() => doc.querySelector('input[aria-label="Archivo de tema de widget"]'));

  const importedCss = '.bn-card { border-radius: 24px; }';
  const theme = {
    format: 'stream-buddy-widget-theme', version: 1, widget: 'banners', name: 'Banner importado', style: 'glass',
    appearance: { style: 'glass', width: 800, height: 120, background: '#123456', color: '#ffffff', accent: '#00ffcc', opacity: 88, borderOpacity: 40, borderWidth: 2, radius: 24, padding: 8, position: 'top-left', layout: 'frame', fit: 'contain', fitToCreative: false, showLabel: true, showProgress: true, showCaption: false, showAdvertiser: false, imageMotion: false, animation: 'fade', exitAnimation: 'fade', transition: 500 },
    css: importedCss, createdAt: '2026-11-30T20:00:00.000Z',
  };
  const input = doc.querySelector('input[aria-label="Archivo de tema de widget"]');
  Object.defineProperty(input, 'files', { configurable: true, value: [new window.File([JSON.stringify(theme)], 'banner.sbtheme.json', { type: 'application/json' })] });
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  await until(() => doc.querySelector('.widget-theme-dialog'));
  [...doc.querySelectorAll('.widget-theme-dialog button')].find(button => button.textContent === 'Aplicar tema').click();
  await until(() => requests.some(request => request.url === '/api/banners/save' && request.body.customCss === importedCss));
  const imported = requests.find(request => request.url === '/api/banners/save' && request.body.customCss === importedCss).body;
  assert.equal(imported.style, 'glass');
  assert.equal(imported.width, 800);
  assert.equal(imported.height, 120);
  assert.equal(imported.position, 'top-left');
  assert.equal(imported.customCss, importedCss);

  const downloads = [], blobs = [];
  window.URL.createObjectURL = blob => { blobs.push(blob); return 'blob:widget-theme-' + blobs.length; };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, href: this.href }); };
  setInput(window, doc.querySelector('input[aria-label="Nombre del tema para exportar"]'), 'Mi banner');
  await pause(60);
  [...doc.querySelectorAll('.widget-theme-tools button')].find(button => button.textContent.includes('Exportar tema')).click();
  await until(() => downloads.length > 0);
  assert.equal(downloads[0].name, 'banners-glass-mi-banner.sbtheme.json');
  const exported = JSON.parse(await readBlob(window, blobs[0]));
  assert.equal(exported.format, 'stream-buddy-widget-theme');
  assert.equal(exported.widget, 'banners');
  assert.equal(exported.style, 'glass');
  assert.equal(exported.name, 'Mi banner');
  assert.equal(exported.css, importedCss);
  assert.equal(exported.appearance.width, 800);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultIntroOutro } from '../shared/intro-outro.js';
import { defaultLayout } from '../shared/layout.js';

const pause = () => new Promise(resolve => setTimeout(resolve, 25));
async function until(check) { for (let i = 0; i < 160; i++) { if (check()) return; await pause(); } assert.ok(check(), 'La interfaz no respondió a tiempo'); }

function mount(url) {
  const dom = new JSDOM('<div id="root"></div>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.HTMLElement.prototype.scrollIntoView = function() {};
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const asset = html.match(/src="([^"]+\.js)"/)[1];
  window.eval(fs.readFileSync(new URL('../dist' + asset, import.meta.url), 'utf8'));
  return { dom, window };
}

test('Intro y Outro mounts with tabs, countdown, themes, library and output controls', async t => {
  const { dom, window } = mount('http://127.0.0.1:17900/intro-outro');
  t.after(() => dom.window.close());
  let stream;
  const requests = [];
  window.EventSource = class { constructor(url) { assert.equal(url, '/api/events'); stream = this; } close() {} };
  window.fetch = async (url, options) => {
    requests.push({ url, ...options });
    return { ok: true, json: async () => ({ ok: true }) };
  };
  const tool = defaultIntroOutro();
  tool.available = true;
  tool.running = true;
  tool.url = '/output/intro-outro#tiktok.studio';
  tool.error = '';
  const state = {
    token: 'test-token',
    settings: { ...defaults, Username: 'usuario' },
    tools: {
      layout: { running: false, available: true, document: structuredClone(defaultLayout), compositions: [] },
      introOutro: tool,
    },
    tts: { queued: 0, connected: false, connector: true, resources: { voices: [], devices: [], models: [], catalog: [] } },
    events: [],
  };
  await until(() => stream);
  stream.onmessage({ data: JSON.stringify(state) });
  await until(() => window.document.body.textContent.includes('Intro y Outro'));
  const nav = [...window.document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Intro y Outro');
  assert.ok(nav, 'Falta el acceso a Intro y Outro');
  nav.click();
  await until(() => window.document.querySelector('.intro-outro-controls'));
  const studio = window.document.querySelector('.intro-outro-studio');
  assert.ok(studio, 'Falta el panel de Intro y Outro');
  assert.equal(window.location.pathname, '/intro-outro');
  assert.equal(studio.querySelector('.layout-countdown-value')?.textContent, '10:00');
  assert.ok(studio.querySelector('[data-guide="intro-outro-controls"]'));
  assert.ok([...studio.querySelectorAll('button')].some(button => button.textContent.trim() === 'Plantillas'));
  assert.ok([...studio.querySelectorAll('button')].some(button => button.textContent.trim().startsWith('Mis escenas')));

  const templates = [...studio.querySelectorAll('button')].find(button => button.textContent.trim() === 'Plantillas');
  templates.click();
  await until(() => studio.querySelector('.layout-template-card'));
  const neon = [...studio.querySelectorAll('.layout-template-card')].find(button => button.textContent.includes('Starting Soon neón'));
  assert.ok(neon, 'Falta la plantilla Starting Soon neón');
  neon.click();
  await until(() => studio.querySelector('.layout-canvas.theme-neon'));
  assert.match(studio.querySelector('.layout-countdown-value')?.textContent ?? '', /^\d{2}:\d{2}$/);

  templates.click();
  await until(() => studio.querySelector('.layout-template-card'));
  const xp = [...studio.querySelectorAll('.layout-template-card')].find(button => button.textContent.includes('Windows XP'));
  assert.ok(xp, 'Falta la plantilla Windows XP');
  xp.click();
  const customRoot = () => studio.querySelector('.custom-theme-host')?.shadowRoot;
  await until(() => studio.querySelector('.layout-canvas.theme-custom') && customRoot()?.querySelector('.layout-countdown-bar'));
  const welcomeTab = [...studio.querySelectorAll('.intro-outro-phase button')].find(button => button.textContent.trim() === 'Bienvenida');
  assert.ok(welcomeTab, 'Falta la vista previa de bienvenida');
  welcomeTab.click();
  await until(() => studio.querySelector('.intro-outro-phase button[aria-pressed="true"]')?.textContent === 'Bienvenida');
  assert.equal(customRoot()?.querySelector('.layout-fill'), null, 'La bienvenida no usa un elemento de fondo especial');
  assert.equal(customRoot()?.querySelector('.layout-countdown-bar'), null, 'La barra de carga no debe verse durante la bienvenida');

  const start = [...studio.querySelectorAll('button')].find(button => button.textContent.trim() === 'Iniciar cuenta regresiva');
  assert.ok(start);
  start.click();
  await until(() => requests.some(request => request.url === '/api/introOutro/countdown'));
  assert.deepEqual(JSON.parse(requests.find(request => request.url === '/api/introOutro/countdown').body), { action: 'start' });

  studio.querySelectorAll('.intro-outro-tab-list button')[1].click();
  await until(() => studio.querySelector('.intro-outro-controls')?.textContent.includes('Activar Outro'));
  assert.ok([...studio.querySelectorAll('button')].some(button => button.textContent.trim() === 'Activar Outro'));
  const outroTemplates = [...studio.querySelectorAll('button')].find(button => button.textContent.trim() === 'Plantillas');
  outroTemplates.click();
  await until(() => studio.querySelector('.layout-template-card'));
  const xpOutro = [...studio.querySelectorAll('.layout-template-card')].find(button => button.textContent.includes('Windows XP'));
  assert.ok(xpOutro, 'Falta la plantilla Windows XP del Outro');
  xpOutro.click();
  await until(() => studio.querySelector('.layout-canvas.theme-custom') && customRoot()?.textContent.includes('Apagando directo'));
});

test('the Intro y Outro output renders the intro layer and its live countdown', async t => {
  const { dom, window } = mount('http://127.0.0.1:17900/output/intro-outro');
  t.after(() => dom.window.close());
  const tool = defaultIntroOutro();
  const output = {
    revision: Date.now(),
    mode: 'intro',
    intro: {
      document: tool.intro.document,
      settings: tool.intro.settings,
      runtime: { status: 'running', endsAt: Date.now() + 9 * 60 * 1000, remainingMs: 9 * 60 * 1000 },
    },
    outro: {
      document: tool.outro.document,
      settings: tool.outro.settings,
    },
  };
  window.fetch = async () => ({ ok: true, json: async () => ({ tools: { introOutro: output } }), headers: { get: () => '' } });
  await until(() => window.document.querySelector('.intro-outro-layer'));
  assert.ok(window.document.querySelector('.intro-outro-layer.intro.is-visible'));
  assert.ok(window.document.querySelector('.intro-outro-layer.outro:not(.is-visible)'));
  assert.match(window.document.querySelector('.layout-countdown-value')?.textContent ?? '', /^(09|08):\d{2}$/);
});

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
  assert.equal(studio.querySelector('.intro-outro-phase'), null, 'La vista previa de bienvenida solo existe si está activada');
  assert.equal(studio.querySelector('input[aria-label="Segundos de la pantalla de bienvenida"]'), null, 'La duración de la bienvenida es opcional');
  const welcomeToggle = [...studio.querySelectorAll('.intro-outro-controls label.layout-check')].find(label => label.textContent.includes('Mostrar pantalla de bienvenida'));
  assert.ok(welcomeToggle, 'Falta la opción para activar la bienvenida');
  welcomeToggle.querySelector('input').click();
  await until(() => studio.querySelector('.intro-outro-phase button'));
  assert.ok(studio.querySelector('input[aria-label="Segundos de la pantalla de bienvenida"]'), 'La duración aparece al activar la bienvenida');
  const xpSound = [...studio.querySelectorAll('button')].find(button => button.textContent.trim() === 'Usar sonido de Windows XP');
  assert.ok(xpSound, 'Falta el sonido de bienvenida de Windows XP');
  xpSound.click();
  await until(() => [...studio.querySelectorAll('button')].some(button => button.textContent.trim() === 'Cambiar sonido'));
  assert.ok(studio.querySelector('.intro-outro-controls')?.textContent.includes('El aviso suena en cuanto termina la música del Intro, nunca a la vez.'), 'La interfaz avisa de que los sonidos no se solapan');
  const welcomeTab = [...studio.querySelectorAll('.intro-outro-phase button')].find(button => button.textContent.trim() === 'Bienvenida');
  assert.ok(welcomeTab, 'Falta la vista previa de bienvenida');
  welcomeTab.click();
  await until(() => studio.querySelector('.intro-outro-phase button[aria-pressed="true"]')?.textContent === 'Bienvenida');
  assert.equal(customRoot()?.querySelector('.layout-fill'), null, 'La bienvenida no usa un elemento de fondo especial');
  assert.equal(customRoot()?.querySelector('.layout-countdown-bar'), null, 'La barra de carga no debe verse durante la bienvenida');
  assert.deepEqual([...studio.querySelectorAll('.layout-layer-row')].map(row => row.dataset.elementId), ['xp-welcome-text'], 'En la bienvenida solo se listan sus elementos');
  const backgroundLabel = [...studio.querySelectorAll('.layout-scene-panel label')].find(label => label.textContent.startsWith('Color de fondo'));
  assert.ok(backgroundLabel, 'Falta el color de fondo de la bienvenida');
  const backgroundInput = backgroundLabel.querySelector('input[type="color"]');
  const setInputValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setInputValue.call(backgroundInput, '#123456');
  backgroundInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  backgroundInput.dispatchEvent(new window.Event('change', { bubbles: true }));
  await until(() => customRoot()?.querySelector('svg.layout-background > g > rect')?.getAttribute('fill') === '#123456');
  const countdownTab = [...studio.querySelectorAll('.intro-outro-phase button')].find(button => button.textContent.trim() === 'Cuenta regresiva');
  countdownTab.click();
  await until(() => [...studio.querySelectorAll('.layout-layer-row')].length === 5);
  assert.ok(![...studio.querySelectorAll('.layout-layer-row')].some(row => row.dataset.elementId === 'xp-welcome-text'), 'La cuenta regresiva oculta los elementos de la bienvenida');
  await until(() => customRoot()?.querySelector('svg.layout-background > g > rect')?.getAttribute('fill') === '#000000');
  assert.equal(customRoot()?.querySelector('svg.layout-background > g > rect')?.getAttribute('fill'), '#000000', 'La cuenta regresiva conserva su propio fondo');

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

function audioHarness(window) {
  const events = [];
  window.HTMLMediaElement.prototype.play = function () { events.push({ type: 'play', src: this.getAttribute('src') }); return Promise.resolve(); };
  window.HTMLMediaElement.prototype.pause = function () { events.push({ type: 'pause', src: this.getAttribute('src') }); };
  return events;
}

function welcomeOutput(introSrc, playAt) {
  const tool = defaultIntroOutro();
  tool.intro.settings.countdown = { durationMs: 600000, welcomeMs: 60000, welcomeEnabled: true };
  tool.intro.settings.audio = { url: introSrc, name: 'intro.mp3', volume: 80, loop: true, playAt };
  tool.intro.settings.welcomeAudio = { url: 'preset:xp-notification', name: '', volume: 80, loop: false };
  return {
    revision: Date.now(),
    mode: 'intro',
    intro: { document: tool.intro.document, settings: tool.intro.settings, runtime: { status: 'done', endsAt: Date.now() - 1000 } },
    outro: { document: tool.outro.document, settings: tool.outro.settings },
  };
}

test('the welcome sound plays after the intro music stops, never at the same time', async t => {
  const { dom, window } = mount('http://127.0.0.1:17900/output/intro-outro');
  t.after(() => dom.window.close());
  const events = audioHarness(window);
  const introSrc = '/notification-assets/' + 'a'.repeat(64) + '.mp3';
  const output = welcomeOutput(introSrc, 'start');
  window.fetch = async () => ({ ok: true, json: async () => ({ tools: { introOutro: output } }), headers: { get: () => '' } });
  await until(() => window.document.querySelector('.intro-outro-layer.intro.is-visible'));
  await until(() => events.some(event => event.type === 'play' && event.src !== introSrc) && events.some(event => event.type === 'pause' && event.src === introSrc));
  const pausedIntro = events.findIndex(event => event.type === 'pause' && event.src === introSrc);
  const welcomeStart = events.findIndex(event => event.type === 'play' && event.src !== introSrc);
  assert.ok(!events.some(event => event.type === 'play' && event.src === introSrc), 'La música del Intro no se reproduce durante la bienvenida');
  assert.ok(welcomeStart > pausedIntro, 'El aviso de bienvenida suena después de detener la música');
});

test('the welcome sound waits for music that starts at 00:00', async t => {
  const { dom, window } = mount('http://127.0.0.1:17900/output/intro-outro');
  t.after(() => dom.window.close());
  const events = audioHarness(window);
  const introSrc = '/notification-assets/' + 'b'.repeat(64) + '.mp3';
  const output = welcomeOutput(introSrc, 'countdownEnd');
  window.fetch = async () => ({ ok: true, json: async () => ({ tools: { introOutro: output } }), headers: { get: () => '' } });
  await until(() => events.some(event => event.type === 'play' && event.src === introSrc));
  assert.ok(!events.some(event => event.type === 'play' && event.src !== introSrc), 'El aviso no suena mientras la música del Intro está en marcha');
  const introElement = [...window.document.querySelectorAll('.intro-outro-layer.intro audio')].find(audio => audio.getAttribute('src') === introSrc);
  assert.ok(introElement, 'Falta el audio del Intro');
  assert.equal(introElement.loop, false, 'La música suena una vez para dar paso al aviso');
  introElement.dispatchEvent(new window.Event('ended'));
  await until(() => events.some(event => event.type === 'play' && event.src !== introSrc));
  assert.ok(events.findIndex(event => event.type === 'play' && event.src !== introSrc) > events.findIndex(event => event.type === 'play' && event.src === introSrc), 'El aviso suena al terminar la música');
});

test('the intro ends on the welcome screen without flashing the countdown again', async t => {
  const { dom, window } = mount('http://127.0.0.1:17900/output/intro-outro');
  t.after(() => dom.window.close());
  const tool = defaultIntroOutro();
  const document = {
    ...tool.intro.document,
    welcomeBackground: '#123456',
    welcomeBackgroundMode: 'color',
    elements: [
      { id: 'countdown', kind: 'countdown', title: 'El directo comienza en', text: '', x: 8, y: 40, w: 84, h: 22, fontSize: 96, hidden: false, phase: 'countdown' },
      { id: 'welcome', kind: 'text', title: '', text: '¡Bienvenido!', x: 8, y: 40, w: 84, h: 22, fontSize: 48, hidden: false, phase: 'welcome' },
    ],
  };
  tool.intro.settings.countdown = { durationMs: 600000, welcomeMs: 5000, welcomeEnabled: true };
  const output = {
    revision: Date.now(),
    mode: 'intro',
    intro: { document, settings: tool.intro.settings, runtime: { status: 'done', endsAt: Date.now() - 6000 } },
    outro: { document: tool.outro.document, settings: tool.outro.settings },
  };
  window.fetch = async () => ({ ok: true, json: async () => ({ tools: { introOutro: output } }), headers: { get: () => '' } });
  await until(() => window.document.querySelector('.intro-outro-layer.intro'));
  assert.equal(window.document.querySelector('.layout-countdown-value'), null, 'La cuenta regresiva no reaparece al terminar la bienvenida');
  assert.ok(window.document.querySelector('.layout-canvas')?.textContent.includes('¡Bienvenido!'), 'La pantalla se queda en la bienvenida mientras se desvanece');
  assert.equal(window.document.querySelector('svg.layout-background > g > rect')?.getAttribute('fill'), '#123456', 'La bienvenida usa su propio color de fondo');
});

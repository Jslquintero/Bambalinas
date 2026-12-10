import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createIntroOutroModule } from '../backend/modules/intro-outro.js';
import { bookendTemplates, createBookendLayout, defaultIntroOutro, formatCountdown, upgradeXpFlagTheme, welcomeRemainingFor } from '../shared/intro-outro.js';
import { introOutroOutputMatch, introOutroOutputURL } from '../shared/intro-outro-url.js';
import { defaultLayout, validateLayout } from '../shared/layout.js';

function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bambalinas-intro-outro-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const context = { dataDir, changed() {}, log() {} };
  return { dataDir, context, module: createIntroOutroModule(context) };
}

test('intro and outro start with editable scenes, a countdown and sensible defaults', t => {
  const { module } = setup(t);
  const state = module.state();
  assert.equal(state.mode, 'hidden');
  assert.equal(state.intro.settings.countdown.durationMs, 600000);
  assert.equal(state.intro.settings.countdown.welcomeEnabled, false);
  assert.deepEqual(state.intro.settings.welcomeAudio, { url: '', name: '', volume: 80, loop: false });
  assert.ok(state.intro.document.elements.some(element => element.kind === 'countdown'));
  assert.ok(!state.outro.document.elements.some(element => element.kind === 'countdown'));
  assert.equal(state.intro.compositions.length, 0);
  assert.equal(state.outro.compositions.length, 0);
});

test('documents, libraries and the active scene persist across restarts', t => {
  const { dataDir, context, module } = setup(t);
  const document = structuredClone(module.state().intro.document);
  document.elements[0].text = 'Texto guardado';
  module.saveDocument({ kind: 'intro', document });
  const created = module.create({ kind: 'intro', name: 'Variante', document });
  assert.ok(created.compositionId);
  module.activate({ kind: 'intro', id: created.compositionId });
  module.rename({ kind: 'intro', id: created.compositionId, name: 'Variante renombrada' });

  const reloaded = createIntroOutroModule(context).state();
  assert.equal(reloaded.intro.document.elements[0].text, 'Texto guardado');
  assert.equal(reloaded.intro.compositions[0].name, 'Variante renombrada');
  assert.equal(reloaded.intro.activeId, created.compositionId);
  assert.equal(reloaded.outro.compositions.length, 0);

  module.saveComposition({ kind: 'intro', id: created.compositionId, document: { ...document, elements: [] } });
  assert.equal(module.state().intro.compositions[0].document.elements.length, 0);
  module.deleteComposition({ kind: 'intro', id: created.compositionId });
  assert.equal(module.state().intro.activeId, null);
  assert.equal(module.state().intro.compositions.length, 0);
  assert.ok(fs.existsSync(path.join(dataDir, 'intro-outro.json')));
});

test('settings reject unsafe audio, invalid volume and impossible durations', t => {
  const { module } = setup(t);
  const document = module.state().intro.document;
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: 'https://example.com/a.mp3' } } }), /audio/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '', volume: 101 } } }), /volumen/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '', playAt: 'later' } } }), /audio/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '' }, countdown: { durationMs: 0 } } }), /cuenta regresiva/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '' }, countdown: { durationMs: 1000, welcomeMs: 120001 } } }), /bienvenida/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '' }, countdown: { durationMs: 1000, welcomeEnabled: 'yes' } } }), /bienvenida/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '' }, welcomeAudio: { url: 'https://example.com/a.mp3' } } }), /bienvenida/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '' }, welcomeAudio: { url: '', volume: 101 } } }), /volumen/i);
  assert.throws(() => module.saveSettings({ kind: 'intro', settings: { audio: { url: '' }, welcomeAudio: { url: '', loop: 'yes' } } }), /bucle/i);
  assert.throws(() => module.saveDocument({ kind: 'intro', document: { ...document, elements: [{ ...document.elements[0], kind: 'unknown' }] } }), /Elemento inválido/);
  module.saveSettings({ kind: 'intro', settings: { audio: { url: '', name: '', volume: 65, loop: false, playAt: 'countdownEnd' }, welcomeAudio: { url: 'preset:xp-notification', name: 'windows-xp-notification.mp3', volume: 70, loop: false }, countdown: { durationMs: 120000, welcomeMs: 4000 } } });
  const state = module.state();
  assert.equal(state.intro.settings.audio.volume, 65);
  assert.equal(state.intro.settings.audio.loop, false);
  assert.equal(state.intro.settings.audio.playAt, 'countdownEnd');
  assert.equal(state.intro.settings.welcomeAudio.url, 'preset:xp-notification');
  assert.equal(state.intro.settings.welcomeAudio.volume, 70);
  assert.equal(state.intro.settings.countdown.durationMs, 120000);
  assert.equal(state.intro.settings.countdown.welcomeMs, 4000);
  assert.equal(state.intro.settings.countdown.welcomeEnabled, true);
  assert.equal(state.intro.runtime.remainingMs, 120000);
  module.countdown({ action: 'start' });
  module.countdown({ action: 'pause' });
  const pausedRemaining = module.state().intro.runtime.remainingMs;
  module.saveSettings({ kind: 'intro', settings: { ...module.state().intro.settings, audio: { url: '', name: '', volume: 45, loop: true, playAt: 'start' } } });
  assert.equal(module.state().intro.runtime.remainingMs, pausedRemaining, 'Changing audio must not reset a paused countdown');
});

test('the countdown starts, pauses, resets and switches between intro and outro', t => {
  const { module } = setup(t);
  module.countdown({ action: 'start' });
  let state = module.state();
  assert.equal(state.mode, 'intro');
  assert.equal(state.intro.runtime.status, 'running');
  assert.ok(state.intro.runtime.endsAt > Date.now());
  assert.ok(state.intro.runtime.remainingMs > 0);

  module.countdown({ action: 'pause' });
  state = module.state();
  assert.equal(state.intro.runtime.status, 'paused');
  assert.equal(state.intro.runtime.endsAt, 0);
  assert.ok(state.intro.runtime.remainingMs > 0);

  module.setMode({ mode: 'outro' });
  assert.equal(module.state().mode, 'outro');
  module.setMode({ mode: 'hidden' });
  assert.equal(module.state().mode, 'hidden');
  assert.throws(() => module.setMode({ mode: 'unknown' }), /modo/i);

  module.countdown({ action: 'reset' });
  state = module.state();
  assert.equal(state.mode, 'hidden');
  assert.equal(state.intro.runtime.status, 'idle');
  assert.equal(state.intro.runtime.remainingMs, state.intro.settings.countdown.durationMs);
  assert.throws(() => module.countdown({ action: 'unknown' }), /cuenta regresiva/i);

  module.countdown({ action: 'start' });
  module.setMode({ mode: 'outro' });
  assert.equal(module.state().intro.runtime.status, 'paused', 'Activating the Outro pauses a running intro countdown');
});

test('the lightweight output contains the active intro and outro scenes', t => {
  const { module } = setup(t);
  const created = module.create({ kind: 'outro', name: 'Despedida', document: module.state().outro.document });
  module.activate({ kind: 'outro', id: created.compositionId });
  module.countdown({ action: 'start' });
  module.setMode({ mode: 'outro' });
  const output = module.output();
  assert.equal(output.mode, 'outro');
  assert.ok(output.intro.document);
  assert.ok(output.outro.document);
  assert.equal(output.intro.runtime.status, 'paused');
  assert.equal(output.intro.settings.countdown.durationMs, 600000);
});

test('countdown element validation and output URLs are safe', () => {
  const scene = { ...structuredClone(defaultLayout), elements: [{ id: 'countdown', title: 'Empieza en', text: '', kind: 'countdown', x: 8, y: 40, w: 84, h: 20, fontSize: 96, hidden: false, variant: 'bar' }] };
  assert.equal(validateLayout(scene).elements[0].kind, 'countdown');
  assert.equal(validateLayout(scene).elements[0].variant, 'bar');
  assert.throws(() => validateLayout({ ...scene, elements: [{ ...scene.elements[0], variant: 'unknown' }] }), /cuenta regresiva/i);
  const fill = validateLayout({ ...structuredClone(defaultLayout), elements: [{ id: 'fill', title: 'Fondo', text: '', kind: 'fill', preset: 'xp-welcome', color: '#245edb', phase: 'welcome', x: 0, y: 0, w: 100, h: 100, fontSize: 20, hidden: false }] });
  assert.equal(fill.elements[0].preset, 'xp-welcome');
  assert.equal(fill.elements[0].color, '#245edb');
  assert.equal(fill.elements[0].phase, 'welcome');
  assert.throws(() => validateLayout({ ...structuredClone(defaultLayout), elements: [{ ...fill.elements[0], phase: 'unknown' }] }), /fase/i);
  assert.throws(() => validateLayout({ ...structuredClone(defaultLayout), elements: [{ ...fill.elements[0], preset: 'Bad!' }] }), /fondo/i);
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(61000), '01:01');
  assert.equal(formatCountdown(3600000), '1:00:00');
  assert.equal(introOutroOutputMatch('/output/intro-outro'), true);
  assert.equal(introOutroOutputMatch('/output/intro-outro/'), true);
  assert.equal(introOutroOutputMatch('/output/layout'), false);
  assert.equal(introOutroOutputMatch('/intro-outro'), false);
  assert.equal(introOutroOutputURL('http://127.0.0.1:17900/?editor=1#old'), 'http://127.0.0.1:17900/output/intro-outro#tiktok.studio');
});

test('the welcome window and the Windows XP template are ready', () => {
  const now = Date.now();
  const scene = { runtime: { status: 'done', endsAt: now - 1000 }, settings: { countdown: { welcomeMs: 6000 } } };
  assert.equal(welcomeRemainingFor(scene, now), 5000);
  assert.equal(welcomeRemainingFor({ ...scene, runtime: { status: 'running', endsAt: now - 500 } }, now), 5500);
  assert.equal(welcomeRemainingFor({ ...scene, runtime: { status: 'done', endsAt: now - 7000 } }, now), 0);
  assert.equal(welcomeRemainingFor({ ...scene, settings: { countdown: { welcomeMs: 0 } } }, now), 0);
  assert.equal(welcomeRemainingFor({ ...scene, settings: { countdown: { welcomeMs: 6000, welcomeEnabled: false } } }, now), 0, 'La bienvenida desactivada no se muestra aunque conserve la duración');
  assert.equal(welcomeRemainingFor({ ...scene, settings: { countdown: { welcomeMs: 6000, welcomeEnabled: true } } }, now), 5000);
  const xp = createBookendLayout('intro', 'xp');
  assert.equal(xp.theme, 'custom-xp-intro');
  assert.ok(xp.customThemes?.some(theme => theme.id === 'custom-xp-intro'));
  assert.match(xp.customThemes[0].css, /data:image\/png;base64,/);
  assert.ok(xp.elements.some(element => element.kind === 'countdown' && element.variant === 'bar'));
  assert.ok(!xp.elements.some(element => element.kind === 'fill' && element.phase === 'welcome'));
  assert.ok(xp.elements.some(element => element.kind === 'text' && element.phase === 'welcome'));
  assert.doesNotThrow(() => validateLayout(xp));
  const welcomeBackground = validateLayout({ ...structuredClone(xp), welcomeBackground: '#123456', welcomeBackgroundMode: 'color' });
  assert.equal(welcomeBackground.welcomeBackground, '#123456');
  assert.equal(welcomeBackground.welcomeBackgroundMode, 'color');
  assert.throws(() => validateLayout({ ...structuredClone(xp), welcomeBackgroundMode: 'image' }), /bienvenida/i);
  const xpOutro = createBookendLayout('outro', 'xp');
  assert.equal(xpOutro.theme, 'custom-xp-intro');
  assert.ok(xpOutro.customThemes?.some(theme => theme.id === 'custom-xp-intro'));
  assert.ok(!xpOutro.elements.some(element => element.kind === 'fill'));
  assert.ok(xpOutro.elements.some(element => element.kind === 'text' && element.text === 'Apagando directo'));
  assert.doesNotThrow(() => validateLayout(xpOutro));
});

test('legacy Windows XP themes swap the drawn flag for the PNG logo', () => {
  const xp = createBookendLayout('intro', 'xp');
  const theme = xp.customThemes.find(item => item.id === 'custom-xp-intro');
  const legacy = {
    ...xp,
    customThemes: [{ ...theme, css: theme.css.replace(/data:image\/png;base64,[^"]+/, 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=') }],
  };
  const upgraded = upgradeXpFlagTheme(legacy);
  assert.match(upgraded.customThemes[0].css, /data:image\/png;base64,/);
  assert.ok(!upgraded.customThemes[0].css.includes('svg+xml'));
  assert.doesNotThrow(() => validateLayout(upgraded));
  assert.equal(upgradeXpFlagTheme(xp), xp);
});

test('the default templates are valid layouts', () => {
  const defaults = defaultIntroOutro();
  assert.equal(validateLayout(defaults.intro.document).format, 'portrait');
  assert.equal(validateLayout(defaults.outro.document).format, 'portrait');
  for (const kind of ['intro', 'outro']) {
    for (const id of Object.keys(bookendTemplates[kind])) {
      const layout = createBookendLayout(kind, id);
      assert.doesNotThrow(() => validateLayout(layout), kind + '/' + id + ' must be valid');
      assert.ok(layout.elements.length >= 1);
    }
  }
});

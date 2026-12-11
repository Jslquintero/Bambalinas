import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createIntroOutroModule } from '../backend/modules/intro-outro.js';
import { createGlobalHotkey } from '../backend/modules/global-hotkey.js';
import { bookendTemplates, createBookendLayout, defaultIntroOutro, formatCountdown, welcomeRemainingFor } from '../shared/intro-outro.js';
import { introOutroOutputMatch, introOutroOutputURL } from '../shared/intro-outro-url.js';
import { defaultLayout, validateLayout } from '../shared/layout.js';
import { EventEmitter } from 'node:events';

function fakeHotkey() {
  const state = { status: 'disabled', error: '', chord: '', press: null, stops: 0 };
  return {
    state,
    controller: {
      start(chord, handlers = {}) {
        state.chord = chord;
        state.press = handlers.onPress ?? null;
        state.status = 'active';
        state.error = '';
        return { status: 'active', error: '' };
      },
      stop() {
        state.status = 'disabled';
        state.error = '';
        state.press = null;
        state.stops += 1;
      },
      state() { return { status: state.status, error: state.error }; },
      get running() { return Boolean(state.press); },
    },
  };
}

function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bambalinas-intro-outro-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const hotkey = fakeHotkey();
  const context = { dataDir, changed() {}, log() {}, hotkey: hotkey.controller };
  return { dataDir, context, hotkey, module: createIntroOutroModule(context) };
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
  assert.equal(state.brb.visible, false);
  assert.equal(state.brb.settings.hotkey, 'Ctrl+Shift+B');
  assert.equal(state.brb.hotkeyStatus, 'disabled');
  assert.ok(state.brb.document.elements.length > 0);
  assert.equal(state.brb.compositions.length, 0);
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

test('the BRB scene saves its hotkey and toggles without rewriting the library', t => {
  const { module, hotkey, dataDir } = setup(t);
  assert.throws(() => module.saveSettings({ kind: 'brb', settings: { hotkey: 'B' } }), /Ctrl, Alt o Shift/);
  assert.throws(() => module.saveSettings({ kind: 'brb', settings: { hotkey: 'Ctrl+Tab' } }), /válida/);
  module.saveSettings({ kind: 'brb', settings: { hotkey: 'Ctrl+Alt+B' } });
  const file = path.join(dataDir, 'intro-outro.json');
  const saved = fs.readFileSync(file, 'utf8');
  assert.match(saved, /Ctrl\+Alt\+B/);

  module.enableHotkey();
  assert.equal(module.state().brb.hotkeyStatus, 'active');
  assert.equal(hotkey.state.chord, 'Ctrl+Alt+B');
  hotkey.state.press();
  assert.equal(module.state().brb.visible, true);
  assert.equal(fs.readFileSync(file, 'utf8'), saved, 'Mostrar BRB no debe reescribir las escenas guardadas');
  assert.equal(module.output().brb.visible, true);
  assert.ok(module.output().brb.document);

  module.setBrbVisible({ visible: false });
  assert.equal(module.state().brb.visible, false);
  assert.throws(() => module.setBrbVisible({ visible: 'yes' }), /BRB/);

  module.setBrbVisible({ visible: true });
  module.setMode({ mode: 'outro' });
  assert.equal(module.state().brb.visible, false, 'Cambiar de escena oculta el BRB');
  module.close();
  assert.equal(hotkey.state.status, 'disabled');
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
  assert.ok(output.brb.document);
  assert.equal(output.brb.visible, false);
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

test('the welcome window is ready and keeps its own background', () => {
  const now = Date.now();
  const scene = { runtime: { status: 'done', endsAt: now - 1000 }, settings: { countdown: { welcomeMs: 6000 } } };
  assert.equal(welcomeRemainingFor(scene, now), 5000);
  assert.equal(welcomeRemainingFor({ ...scene, runtime: { status: 'running', endsAt: now - 500 } }, now), 5500);
  assert.equal(welcomeRemainingFor({ ...scene, runtime: { status: 'done', endsAt: now - 7000 } }, now), 0);
  assert.equal(welcomeRemainingFor({ ...scene, settings: { countdown: { welcomeMs: 0 } } }, now), 0);
  assert.equal(welcomeRemainingFor({ ...scene, settings: { countdown: { welcomeMs: 6000, welcomeEnabled: false } } }, now), 0, 'La bienvenida desactivada no se muestra aunque conserve la duración');
  assert.equal(welcomeRemainingFor({ ...scene, settings: { countdown: { welcomeMs: 6000, welcomeEnabled: true } } }, now), 5000);
  const intro = createBookendLayout('intro', 'classic');
  assert.doesNotThrow(() => validateLayout(intro));
  const welcomeBackground = validateLayout({ ...structuredClone(intro), welcomeBackground: '#123456', welcomeBackgroundMode: 'color' });
  assert.equal(welcomeBackground.welcomeBackground, '#123456');
  assert.equal(welcomeBackground.welcomeBackgroundMode, 'color');
  assert.throws(() => validateLayout({ ...structuredClone(intro), welcomeBackgroundMode: 'image' }), /bienvenida/i);
});

test('the Windows XP template is no longer offered', () => {
  assert.equal(Object.hasOwn(bookendTemplates.intro, 'xp'), false);
  assert.equal(Object.hasOwn(bookendTemplates.outro, 'xp'), false);
  assert.equal(bookendTemplates.intro.gaming.theme, 'xp', 'El tema xp de la plantilla Gaming se mantiene');
});

test('the global hotkey controller reports registration, presses and errors', () => {
  const proc = new EventEmitter();
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.stdin = { destroy() {} };
  let killed = false;
  proc.kill = () => { killed = true; };
  let launched = null;
  const hotkey = createGlobalHotkey({
    platform: 'win32',
    script: 'brb-hotkey.ps1',
    spawnProcess: (command, args) => { launched = { command, args }; return proc; },
  });
  let presses = 0, updates = 0;
  assert.equal(hotkey.state().status, 'disabled');
  const started = hotkey.start('Ctrl+Shift+B', { onPress: () => { presses += 1; }, onStatus: () => { updates += 1; } });
  assert.equal(started.status, 'starting');
  assert.equal(launched.command, 'powershell.exe');
  assert.deepEqual(launched.args.slice(-2), ['brb-hotkey.ps1', '17,16,66']);
  proc.stdout.emit('data', 'ready\n');
  assert.equal(hotkey.state().status, 'active');
  assert.ok(updates > 0);
  proc.stdout.emit('data', 'press\n');
  assert.equal(presses, 1);
  proc.stderr.emit('data', 'No se pudo registrar el atajo global (código 1409).\n');
  assert.equal(hotkey.state().status, 'error');
  assert.match(hotkey.state().error, /1409/);
  hotkey.stop();
  assert.equal(hotkey.state().status, 'disabled');
  assert.equal(killed, true);

  const unsupported = createGlobalHotkey({ platform: 'linux', spawnProcess: () => { throw new Error('no debe lanzarse'); } });
  const result = unsupported.start('Ctrl+Shift+B');
  assert.equal(result.status, 'unsupported');
  assert.match(result.error, /Windows/);
});

test('the default templates are valid layouts', () => {
  const defaults = defaultIntroOutro();
  assert.equal(validateLayout(defaults.intro.document).format, 'portrait');
  assert.equal(validateLayout(defaults.outro.document).format, 'portrait');
  assert.equal(validateLayout(defaults.brb.document).format, 'portrait');
  for (const kind of ['intro', 'outro', 'brb']) {
    for (const id of Object.keys(bookendTemplates[kind])) {
      const layout = createBookendLayout(kind, id);
      assert.doesNotThrow(() => validateLayout(layout), kind + '/' + id + ' must be valid');
      assert.ok(layout.elements.length >= 1);
    }
  }
});

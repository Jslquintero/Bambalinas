import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createViewerCounterModule } from '../modules/viewer-counter/index.js';
import { defaultViewerCounter, validateViewerCounter } from '../modules/viewer-counter/config.js';

function scratch(t) {
  const dir = fs.mkdtempSync(path.resolve('tests/scratch-viewer-counter-'));
  t.after(() => {
    for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
    fs.rmdirSync(dir);
  });
  return dir;
}

test('viewer counter validates icon size, number position, colors, typography and CSS', () => {
  assert.deepEqual(validateViewerCounter(defaultViewerCounter), defaultViewerCounter);
  const custom = {
    ...defaultViewerCounter,
    iconSize: 160,
    fontSize: 72,
    color: '#ffcc00',
    labelPosition: 'top',
    fontFamily: 'google:Montserrat',
    fontWeight: '900',
    textEffect: 'neon',
    textEffectColor: '#00ffff',
    textEffectColor2: '#ff00ff',
    position: 'bottom-left',
    opacity: 0,
    previewInOutput: true,
    customCss: '.viewer-counter-value { letter-spacing: 1px; }',
  };
  assert.deepEqual(validateViewerCounter(custom), custom);
  for (const value of ['top', 'bottom', 'left', 'right']) {
    assert.equal(validateViewerCounter({ ...defaultViewerCounter, labelPosition: value }).labelPosition, value);
  }
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, labelPosition: 'center' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, iconSize: 10 }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, fontSize: 500 }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, color: 'red' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, position: 'center' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, fontWeight: 'bold' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, fontFamily: '' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, textEffect: 'hologram' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, customCss: '.a {' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, previewInOutput: 'true' }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, enabled: 1 }));
  assert.throws(() => validateViewerCounter(null));
  // Plataformas elegibles: solo las integradas (TikTok y Twitch), orden fijo y al menos una.
  assert.deepEqual(validateViewerCounter({ ...defaultViewerCounter, platforms: ['twitch', 'tiktok'] }).platforms, ['tiktok', 'twitch']);
  assert.deepEqual(validateViewerCounter({ ...defaultViewerCounter, platforms: ['tiktok'] }).platforms, ['tiktok']);
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, platforms: [] }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, platforms: ['tiktok', 'tiktok'] }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, platforms: ['tiktok', 'youtube'] }));
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, platforms: 'tiktok' }));
  assert.equal(validateViewerCounter({ ...defaultViewerCounter, direction: 'column' }).direction, 'column');
  assert.equal(validateViewerCounter({ ...defaultViewerCounter, direction: 'row' }).direction, 'row');
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, direction: 'grid' }));
  for (const value of ['none', 'count', 'pop', 'odometer', 'flip', 'slide']) {
    assert.equal(validateViewerCounter({ ...defaultViewerCounter, numberAnimation: value }).numberAnimation, value);
  }
  assert.throws(() => validateViewerCounter({ ...defaultViewerCounter, numberAnimation: 'spin' }));
  // Configuraciones antiguas con el booleano animateNumbers se migran.
  const { numberAnimation, ...withoutAnimation } = defaultViewerCounter;
  assert.equal(validateViewerCounter({ ...withoutAnimation, animateNumbers: false }).numberAnimation, 'none');
  assert.equal(validateViewerCounter({ ...withoutAnimation, animateNumbers: true }).numberAnimation, 'pop');
  assert.equal(validateViewerCounter(withoutAnimation).numberAnimation, 'pop');
});

test('viewer counter reads activity viewers by platform and persists config and restore it after restart', (t) => {
  const dataDir = scratch(t);
  const activity = { viewersByPlatform: { tiktok: 12, twitch: 0 } };
  let changes = 0;
  const context = {
    dataDir,
    changed() { changes += 1; },
    log() {},
    source: () => activity,
    platforms: () => ['tiktok', 'twitch'],
    isLive: () => true,
  };
  const module = createViewerCounterModule(context);
  t.after(() => module.close());
  const initial = module.state();
  assert.equal(initial.total, 12);
  assert.deepEqual(initial.viewersByPlatform, { tiktok: 12, twitch: 0 });
  assert.deepEqual(initial.platforms, ['tiktok', 'twitch']);
  assert.equal(initial.live, true);
  assert.equal(initial.url, '/?viewer-counter-output=1#tiktok.studio');
  assert.deepEqual(module.output(), initial);

  activity.viewersByPlatform.twitch = 340;
  activity.viewersByPlatform.tiktok = 25;
  const output = module.output();
  assert.equal(output.total, 365);
  assert.deepEqual(output.viewersByPlatform, { tiktok: 25, twitch: 340 });
  assert.equal(changes, 0, 'reading viewers does not emit on its own');

  module.save({ ...defaultViewerCounter, iconSize: 140, labelPosition: 'bottom', color: '#ffcc00', previewInOutput: true, platforms: ['tiktok'] });
  assert.equal(module.state().config.iconSize, 140);
  assert.equal(module.state().config.labelPosition, 'bottom');
  assert.deepEqual(module.state().platforms, ['tiktok']);
  assert.deepEqual(module.state().viewersByPlatform, { tiktok: 25 }, 'only selected platforms are exposed');
  assert.equal(module.state().total, 25);
  assert.throws(() => module.save({ ...defaultViewerCounter, iconSize: 1 }));
  assert.equal(module.state().config.iconSize, 140);
  assert.equal(changes, 1);
  module.close();

  const reopened = createViewerCounterModule(context);
  t.after(() => reopened.close());
  assert.equal(reopened.state().config.iconSize, 140);
  assert.equal(reopened.state().config.labelPosition, 'bottom');
  assert.equal(reopened.state().config.color, '#ffcc00');
  assert.equal(reopened.state().config.previewInOutput, true);
  assert.deepEqual(reopened.state().config.platforms, ['tiktok']);
  activity.viewersByPlatform.twitch = 500;
  activity.viewersByPlatform.tiktok = 30;
  assert.equal(reopened.output().total, 30, 'twitch is not selected so it does not add');
  reopened.save({ ...reopened.state().config, platforms: ['tiktok', 'twitch'] });
  assert.equal(reopened.output().total, 530);
});

test('viewer counter only exposes spectators of the selected integrated platforms and ignores invalid counts', (t) => {
  const dataDir = scratch(t);
  const activity = { viewersByPlatform: { tiktok: 'abc', twitch: 99, youtube: 15 } };
  const module = createViewerCounterModule({
    dataDir,
    changed() {},
    log() {},
    source: () => activity,
    isLive: () => false,
  });
  t.after(() => module.close());
  assert.deepEqual(module.state().platforms, ['tiktok', 'twitch']);
  assert.equal(module.state().total, 99);
  assert.deepEqual(module.state().viewersByPlatform, { tiktok: 0, twitch: 99 });
  assert.equal(module.state().live, false);
  module.save({ ...defaultViewerCounter, platforms: ['tiktok'] });
  assert.deepEqual(module.state().platforms, ['tiktok']);
  assert.deepEqual(module.state().viewersByPlatform, { tiktok: 0 });
  assert.equal(module.state().total, 0);
  assert.throws(() => module.save({ ...defaultViewerCounter, platforms: ['youtube'] }));
});

test('viewer counter refresh emits changes and advances the revision', (t) => {
  const dataDir = scratch(t);
  let changes = 0;
  const activity = { viewersByPlatform: { tiktok: 7, twitch: 0 } };
  const module = createViewerCounterModule({ dataDir, changed() { changes += 1; }, log() {}, source: () => activity });
  t.after(() => module.close());
  const before = module.state().revision;
  assert.equal(module.refresh(), false, 'no emit when the snapshot did not change');
  activity.viewersByPlatform.twitch = 15;
  assert.equal(module.refresh(), true);
  assert.equal(changes, 1);
  assert.ok(module.state().revision > before);
  assert.equal(module.refresh(), false, 'the same snapshot is not emitted twice');
  module.save({ ...defaultViewerCounter, iconSize: 120 });
  assert.equal(changes, 2);
  assert.equal(module.state().config.iconSize, 120);
});

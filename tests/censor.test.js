import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createCensorModule } from '../modules/censor/index.js';
import { censorOutputPath, defaultCensor, validateCensor } from '../modules/censor/config.js';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

function scratch(t) {
  const dataDir = fs.mkdtempSync(path.resolve('tests/scratch-censor-'));
  t.after(() => {
    const assets = path.join(dataDir, 'censor-assets');
    if (fs.existsSync(assets)) {
      for (const name of fs.readdirSync(assets)) fs.unlinkSync(path.join(assets, name));
      fs.rmdirSync(assets);
    }
    for (const name of fs.readdirSync(dataDir)) fs.unlinkSync(path.join(dataDir, name));
    fs.rmdirSync(dataDir);
  });
  return dataDir;
}

function fakeHotkey() {
  let status = 'disabled';
  let error = '';
  let onPress = null;
  let chord = '';
  return {
    state: () => ({ status, error }),
    start(nextChord, handlers = {}) {
      chord = nextChord;
      onPress = handlers.onPress;
      status = 'active';
      error = '';
      handlers.onStatus?.();
      return { status, error };
    },
    stop() {
      status = 'disabled';
      onPress = null;
    },
    press() { onPress?.(); },
    get chord() { return chord; },
  };
}

test('censor settings validate modes, colors, ranges, images and hotkey', () => {
  assert.deepEqual(validateCensor(defaultCensor), defaultCensor);
  assert.equal(validateCensor({ ...defaultCensor, mode: 'blur' }).mode, 'blur');
  const custom = {
    ...defaultCensor,
    mode: 'mosaic',
    color: '#AABBCC',
    opacity: 80,
    intensity: 42,
    image: '/censor-assets/' + 'a'.repeat(64) + '.png',
    imageFit: 'contain',
    hotkey: 'Ctrl+Alt+Shift+H',
  };
  assert.deepEqual(validateCensor(custom), { ...custom, color: '#aabbcc' });
  for (const [key, value] of [
    ['mode', 'spin'],
    ['color', 'red'],
    ['opacity', 49],
    ['opacity', 101],
    ['opacity', 90.5],
    ['intensity', 3],
    ['intensity', 81],
    ['image', 'https://example.com/censor.png'],
    ['image', '/banner-assets/' + 'a'.repeat(64) + '.png'],
    ['imageFit', 'stretch'],
    ['hotkey', ''],
    ['hotkey', 'C'],
    ['hotkey', 'Ctrl+Nope'],
  ]) {
    assert.throws(() => validateCensor({ ...custom, [key]: value }), undefined, key + ': ' + value);
  }
});

test('censor module toggles from the hotkey, saves settings and restores them', t => {
  const dataDir = scratch(t);
  let changes = 0;
  const hotkey = fakeHotkey();
  const context = { dataDir, changed() { changes++; }, log() {}, hotkey };
  const module = createCensorModule(context);
  t.after(() => module.close());
  assert.equal(module.state().url, censorOutputPath);
  assert.deepEqual(module.state().config, defaultCensor);
  assert.equal(module.state().active, false);

  module.setActive({ active: true });
  assert.equal(module.state().active, true);
  assert.equal(module.output().active, true);
  module.setActive({ active: false });
  assert.equal(module.state().active, false);
  assert.throws(() => module.setActive({ active: 'yes' }), /Estado de censura inválido/);

  module.start();
  assert.equal(module.state().hotkeyStatus, 'active');
  assert.equal(hotkey.chord, defaultCensor.hotkey);
  const beforePress = changes;
  hotkey.press();
  assert.equal(module.state().active, true);
  assert.ok(changes > beforePress);

  const custom = {
    ...defaultCensor,
    mode: 'mosaic',
    color: '#1b1f2a',
    opacity: 82,
    intensity: 36,
    imageFit: 'contain',
    hotkey: 'Ctrl+Alt+H',
  };
  module.save(custom);
  assert.equal(module.state().config.mode, 'mosaic');
  assert.equal(hotkey.chord, 'Ctrl+Alt+H');
  assert.ok(module.state().revision > 0);
  assert.throws(() => module.save({ ...custom, opacity: 10 }));
  assert.equal(module.state().config.opacity, 82);

  const reopened = createCensorModule({ ...context, hotkey: fakeHotkey() });
  t.after(() => reopened.close());
  assert.equal(reopened.state().config.mode, 'mosaic');
  assert.equal(reopened.state().config.hotkey, 'Ctrl+Alt+H');
  assert.equal(reopened.state().config.intensity, 36);
  assert.equal(reopened.state().error, '');
});

test('censor assets store raster images and sanitized SVGs', t => {
  const dataDir = scratch(t);
  const module = createCensorModule({ dataDir, changed() {}, log() {}, hotkey: fakeHotkey() });
  t.after(() => module.close());
  const upload = module.assets.upload({ data: 'data:image/png;base64,' + png });
  assert.match(upload.image, /^\/censor-assets\/[a-f0-9]{64}\.png$/);
  const stored = module.assets.read(upload.image.split('/').pop());
  assert.equal(stored.mime, 'image/png');
  assert.deepEqual(stored.bytes, Buffer.from(png, 'base64'));
  assert.equal(module.assets.upload({ data: 'data:image/png;base64,' + png }).image, upload.image);

  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{animation:pulse 1s infinite}@keyframes pulse{to{opacity:.5}}</style><script>alert(1)</script><rect class="a" width="8" height="8"/></svg>';
  const vector = module.assets.upload({ data: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') });
  assert.match(vector.image, /^\/censor-assets\/[a-f0-9]{64}\.svg$/);
  const savedSvg = module.assets.read(vector.image.split('/').pop());
  assert.equal(savedSvg.mime, 'image/svg+xml');
  assert.doesNotMatch(savedSvg.bytes.toString('utf8'), /script/i);
  assert.match(savedSvg.bytes.toString('utf8'), /@keyframes pulse/);

  assert.equal(module.assets.read('no-existe.png'), null);
  assert.throws(() => module.assets.upload({ data: 'data:image/png;base64,aGVsbG8=' }), /formato de imagen/);
  assert.throws(() => module.assets.upload({ data: 'data:text/plain;base64,aGVsbG8=' }), /PNG, JPG/);
});

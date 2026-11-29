import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { createAdsModule } from '../backend/modules/ads.js';
import { parseTikTokScenes, readTikTokScenes } from '../backend/modules/tiktok-scenes.js';
import { sceneShortcut, keyCodes, normalizeShortcut } from '../shared/scene-keys.js';

test('navigation shortcuts capture standalone keys and encode Windows key chords', () => {
  for (const [key, vk] of Object.entries({Home:36, End:35, Insert:45, Delete:46, PageUp:33, PageDown:34, ArrowLeft:37, ArrowUp:38, ArrowRight:39, ArrowDown:40})) {
    assert.equal(sceneShortcut({ key }), key);
    const chord = sceneShortcut({ key, ctrlKey:true, shiftKey:true });
    assert.equal(chord, 'Ctrl+Shift+' + key);
    assert.deepEqual(keyCodes(chord), [17,16,vk]);
  }
  assert.deepEqual(keyCodes(sceneShortcut({key:' ', altKey:true})), [18,32]);
  assert.equal(sceneShortcut({key:'Tab'}), undefined);
  const pageDown = sceneShortcut({key:'Unidentified', code:'PageDown'}, ['Shift']);
  assert.equal(pageDown, 'Shift+PageDown');
  assert.deepEqual(keyCodes(pageDown), [16,34]);
  assert.equal(sceneShortcut({keyCode:34, shiftKey:true}), pageDown);
  assert.equal(sceneShortcut({key:'Dead', code:'Backquote'}), '`');
  assert.deepEqual(keyCodes('`'), [192]);
  assert.deepEqual(keyCodes('shift + pagedown'), [16,34]);
  assert.deepEqual(keyCodes('delete'), [46]);
  assert.deepEqual(keyCodes('shift + ctrl + home'), [17,16,36]);
  assert.equal(normalizeShortcut('shift + ctrl + home'), 'Ctrl+Shift+Home');
  assert.deepEqual(keyCodes('Ctrl+Ctrl+Home'), [17,36]);
  assert.throws(() => keyCodes('Ctrl+Tab'), /válida/);
  assert.throws(() => keyCodes(''), /Selecciona/);
});

test('tiktok scene detection maps hotkeys inside each orientation', () => {
  const parsed = parseTikTokScenes({
    SourceService: {
      state: {
        currentScene: 'a',
        scenes: [
          { id: 'a', name: 'League of Legends', orientation: 'vertical' },
          { id: 'b', name: 'Anuncios', orientation: 'vertical' },
          { id: 'c', name: 'Screen + Camera', orientation: 'horizontal' },
        ],
      },
    },
    StreamSetting: {
      state: {
        hotkeys: [
          { key: 'Switch to Scene:0', keycode: ['Ctrl', '`'] },
          { key: 'Switch to Scene:1', keycode: ['Shift', 'PageDown'] },
          { key: 'Highlight your moment', keycode: ['Ctrl', 'H'] },
        ],
      },
    },
  });
  assert.equal(parsed.currentId, 'a');
  assert.deepEqual(parsed.scenes, [
    { id: 'a', name: 'League of Legends', orientation: 'vertical', hotkey: 'Ctrl+`' },
    { id: 'b', name: 'Anuncios', orientation: 'vertical', hotkey: 'Shift+PageDown' },
    { id: 'c', name: 'Screen + Camera', orientation: 'horizontal', hotkey: 'Ctrl+`' },
  ]);
});

test('scene shortcuts save without a video or timer and survive a reopened profile', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-bindings-'));
  t.after(() => fs.rmSync(dataDir, {recursive:true, force:true}));
  const context = {dataDir, changed() {}};
  const ads = createAdsModule(context);
  for (const [input, expected] of [['delete', 'Delete'], ['`', '`']]) {
    ads.saveBindings({homeKey:'shift + pagedown', adsKey:input});
    const saved = createAdsModule(context).state();
    assert.equal(saved.config.homeKey, 'Shift+PageDown');
    assert.equal(saved.config.adsKey, expected);
    assert.equal(saved.enabled, false);
  }
  assert.throws(() => ads.saveBindings({homeKey:'Supr', adsKey:'delete'}), /distinto/);
  ads.saveBindings({homeKey:'Home', adsKey:'Delete', outputWidth:1080, outputHeight:1350});
  const sized = createAdsModule(context).state();
  assert.equal(sized.config.outputWidth, 1080);
  assert.equal(sized.config.outputHeight, 1350);
  assert.throws(() => ads.saveBindings({homeKey:'Home', adsKey:'Delete', outputWidth:100, outputHeight:1350}), /240 y 7680/);
});

test('bulk removal drops every selected video from the queue and disk', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-bulk-'));
  const ads = createAdsModule({ dataDir, changed() {} });
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  for (const name of ['A', 'B', 'C']) await ads.upload(Readable.from([Buffer.from(name)]), name, 3, 'video/mp4');
  const [a, b, c] = ads.state().videos;
  assert.throws(() => ads.edit({ operation: 'remove-many', ids: [] }), /al menos/);
  assert.throws(() => ads.edit({ operation: 'remove-many', ids: ['missing'] }), /ya no están/);
  ads.edit({ operation: 'remove-many', ids: [b.id, c.id] });
  assert.deepEqual(ads.state().videos.map(video => video.name), ['A']);
  assert.equal(ads.asset(b.id), undefined);
  assert.equal(ads.asset(a.id).mime, 'video/mp4');
});

test('forcing a scene refresh picks up new TikTok scenes', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-scenes-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const file = path.join(dataDir, 'services.json');
  const write = scenes => fs.writeFileSync(file, JSON.stringify({
    SourceService: { state: { currentScene: scenes[0]?.id, scenes } },
    StreamSetting: { state: { hotkeys: scenes.map((scene, index) => ({ key: 'Switch to Scene:' + index, keycode: scene.keycode })) } },
  }));
  write([{ id: 'a', name: 'Uno', orientation: 'vertical', keycode: ['Ctrl', '`'] }]);
  assert.deepEqual(readTikTokScenes(file).scenes.map(scene => scene.name), ['Uno']);
  write([
    { id: 'a', name: 'Uno', orientation: 'vertical', keycode: ['Ctrl', '`'] },
    { id: 'b', name: 'Dos', orientation: 'vertical', keycode: ['Shift', 'PageDown'] },
  ]);
  assert.deepEqual(readTikTokScenes(file, true).scenes.map(scene => [scene.name, scene.hotkey]), [['Uno', 'Ctrl+`'], ['Dos', 'Shift+PageDown']]);
});

test('refreshing the scene list reports detected scenes and hotkeys', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-refresh-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  let forced = 0;
  const scenes = [
    { id: 'a', name: 'Anuncios', orientation: 'vertical', hotkey: 'Shift+PageDown' },
    { id: 'b', name: 'Otra', orientation: 'vertical', hotkey: null },
  ];
  const ads = createAdsModule({ dataDir, changed() {}, sceneReader(file, force) {
    assert.equal(file, undefined);
    if (force) forced++;
    return { scenes };
  } });
  assert.deepEqual(ads.refreshScenes(), { scenes: 2, hotkeys: 1 });
  assert.equal(forced, 1);
});

test('pressing a draft binding normalizes it and reports invalid shortcuts', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-press-'));
  const keys = [];
  const ads = createAdsModule({ dataDir, changed() {}, press: async key => keys.push(key) });
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  await ads.pressBinding('shift + pagedown');
  assert.deepEqual(keys, ['Shift+PageDown']);
  await assert.rejects(ads.pressBinding('Ctrl+Tab'), /válida/);
  await assert.rejects(ads.pressBinding(''), /Selecciona/);
  assert.deepEqual(keys, ['Shift+PageDown']);
});

test('local ad queue persists edits and returns to the home scene once per break', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stream-buddy-ads-'));
  const keys = [];
  const context = { dataDir, changed() {}, press: async key => keys.push(key) };
  const ads = createAdsModule(context);
  t.after(async () => { await ads.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  for (const name of ['A', 'B', 'C']) await ads.upload(Readable.from([Buffer.from(name)]), name, 4.25, 'video/mp4');
  const [a,b,c] = ads.state().videos;
  ads.edit({ id: b.id, operation: 'up' });
  ads.edit({ id: c.id, operation: 'remove' });
  assert.equal(ads.asset(c.id), undefined);
  assert.deepEqual(createAdsModule(context).state().videos, [b,a]);
  const settings = { minutes: 0.001, adsKey: 'Ctrl+F8', homeKey: 'Ctrl+F9', shuffle: false, outputWidth: 1080, outputHeight: 1920 };
  await ads.arm(settings);
  assert.deepEqual([ads.output().width, ads.output().height], [1080, 1920]);
  assert.throws(() => ads.edit({id:a.id, operation:'remove'}));
  const waitForClip = async () => {
    for (let i = 0; i < 100 && !ads.output().current; i++) await delay(10);
    assert.ok(ads.output().current);
    return ads.output().current;
  };
  const first = await waitForClip();
  assert.equal(first.name, 'B');
  await ads.report(first.ticket, 'ended');
  await ads.report(first.ticket, 'ended');
  const last = ads.output().current;
  assert.equal(last.name, 'A');
  await ads.report(last.ticket, 'ended');
  assert.deepEqual(keys, ['Ctrl+F8', 'Ctrl+F9']);
  assert.ok(ads.state().nextAt);
  await waitForClip();
  await ads.stop();
  assert.deepEqual(keys, ['Ctrl+F8', 'Ctrl+F9', 'Ctrl+F8', 'Ctrl+F9']);
  assert.equal(ads.output().current, null);
  assert.equal(ads.state().nextAt, 0);
  assert.deepEqual(createAdsModule(context).state().config, settings);
});

test('duplicate videos are skipped by content while same name with new content is accepted', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-duplicates-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const ads = createAdsModule({ dataDir, changed() {} });
  assert.equal(await ads.upload(Readable.from([Buffer.from('mismo contenido')]), 'primero.mp4', 4, 'video/mp4'), true);
  assert.equal(await ads.upload(Readable.from([Buffer.from('mismo contenido')]), 'copia.mp4', 4, 'video/mp4'), false);
  assert.deepEqual(ads.state().videos.map(video => video.name), ['primero.mp4']);
  assert.equal(await ads.upload(Readable.from([Buffer.from('otro contenido')]), 'primero.mp4', 4, 'video/mp4'), true);
  assert.deepEqual(ads.state().videos.map(video => video.name), ['primero.mp4', 'primero.mp4']);
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'ad-queue.json'), 'utf8'));
  assert.equal(saved.videos.length, 2);
  assert.ok(saved.videos.every(video => /^[a-f0-9]{64}$/.test(video.hash)));
});

test('a duplicate upload is recognized against an entry saved without a hash', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-duplicates-legacy-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const id = randomUUID();
  const directory = path.join(dataDir, 'ad-videos');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, id), 'legacy content');
  fs.writeFileSync(path.join(dataDir, 'ad-queue.json'), JSON.stringify({
    config: { minutes: 15, shuffle: false, homeKey: '', adsKey: '', outputWidth: 1080, outputHeight: 1920 },
    videos: [{ id, name: 'antiguo.mp4', duration: 3, mime: 'video/mp4' }],
  }));
  const ads = createAdsModule({ dataDir, changed() {} });
  assert.equal(await ads.upload(Readable.from([Buffer.from('legacy content')]), 'nuevo.mp4', 3, 'video/mp4'), false);
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'ad-queue.json'), 'utf8'));
  assert.equal(saved.videos.length, 1);
  assert.match(saved.videos[0].hash, /^[a-f0-9]{64}$/);
});

test('ad uploads use authenticated streaming and support media range requests', async t => {
  const { Center } = await import('../backend/center.js');
  const { createDashboardServer } = await import('../backend/http.js');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stream-buddy-ads-http-'));
  const center = new Center({ root: process.cwd(), dataDir, legacyFile: null });
  const dashboard = createDashboardServer(center);
  await new Promise(resolve => dashboard.server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await dashboard.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = 'http://127.0.0.1:' + dashboard.server.address().port;
  const { token } = await (await fetch(base + '/api/state')).json();
  const url = base + '/api/ads/upload?name=demo.mp4&duration=3.4';
  const upload = { method: 'POST', body: Buffer.from('123456'), headers: { 'Content-Type': 'video/mp4' } };
  assert.equal((await fetch(url, upload)).status, 403);
  upload.headers['X-Studio'] = token;
  assert.equal((await fetch(url, upload)).status, 200);
  const media = base + '/ad-videos/' + center.tools.ads.state().videos[0].id;
  const response = await fetch(media, { headers: { Range: 'bytes=2-4' } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('Content-Range'), 'bytes 2-4/6');
  assert.equal(await response.text(), '345');
  assert.equal((await fetch(media, {headers:{Range:'bytes=10-'}})).status, 416);
});

test('output test plays the whole queue without scene keys and preserves a pending schedule', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stream-buddy-ads-test-'));
  const keys = [];
  const ads = createAdsModule({ dataDir, changed() {}, press: async key => keys.push(key) });
  t.after(async () => { await ads.stop(); fs.rmSync(dataDir, {recursive:true, force:true}); });
  await assert.rejects(ads.test(), /Añade/);
  for (const name of ['primero', 'segundo']) await ads.upload(Readable.from([Buffer.from(name)]), name, 20, 'video/mp4');
  await ads.test();
  const clip = ads.output().current;
  assert.equal(clip.name, 'primero');
  await assert.rejects(ads.test(), /Ya hay/);
  await ads.report(clip.ticket, 'blocked');
  assert.equal(ads.state().playback, 'blocked');
  await ads.report(clip.ticket, 'playing');
  await ads.report(clip.ticket, 'blocked');
  assert.equal(ads.state().playback, 'playing');
  await ads.report(clip.ticket, 'ended');
  const next = ads.output().current;
  assert.equal(next.name, 'segundo');
  assert.equal(ads.state().testing, true);
  await ads.report(next.ticket, 'ended');
  assert.equal(ads.output().current, null);
  assert.equal(ads.state().testing, false);
  assert.equal(ads.state().enabled, false);
  await ads.arm({minutes:2, homeKey:'Home', adsKey:'Delete', shuffle:false});
  const deadline = ads.state().nextAt;
  await ads.test();
  await ads.cancelTest();
  assert.equal(ads.state().nextAt, deadline);
  await ads.test();
  await ads.report(ads.output().current.ticket, 'error', 'decode');
  assert.match(ads.state().error, /decodificar/);
  assert.equal(ads.state().testing, false);
  assert.equal(ads.state().enabled, true);
  assert.equal(ads.state().nextAt, deadline);
  assert.deepEqual(keys, []);
});

test('shuffle plays each video once and a playback error restores the starting scene', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stream-buddy-shuffle-'));
  const keys = [];
  const ads = createAdsModule({ dataDir, changed() {}, press: async key => keys.push(key) });
  t.after(async () => { await ads.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  for (const name of ['A','B','C']) await ads.upload(Readable.from([Buffer.from(name)]), name, 2, 'video/webm');
  await ads.arm({ minutes: 0.0005, shuffle: true, homeKey: 'F10', adsKey: 'F11' });
  await delay(60);
  const played = [];
  for (let i = 0; i < 3; i++) {
    const clip = ads.output().current;
    played.push(clip.name);
    await ads.report(clip.ticket, i < 2 ? 'ended' : 'error');
  }
  assert.deepEqual(played.sort(), ['A','B','C']);
  assert.equal(ads.state().enabled, false);
  assert.match(ads.state().error, /reproducir/);
  assert.deepEqual(keys, ['F11','F10']);
});

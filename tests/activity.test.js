import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createActivityModule } from '../modules/activity/index.js';
import {
  activityOutputPath,
  activitySourcePath,
  cleanActivityEvent,
  defaultActivity,
  migrateActivity,
  validateActivity,
} from '../modules/activity/config.js';

function scratch(t) {
  const dataDir = fs.mkdtempSync(path.resolve('tests/scratch-activity-'));
  t.after(() => {
    for (const name of fs.readdirSync(dataDir)) fs.rmSync(path.join(dataDir, name), { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  return dataDir;
}

test('activity configuration validates event types, numbers, colors and window options', () => {
  assert.deepEqual(validateActivity(structuredClone(defaultActivity)), defaultActivity);
  assert.deepEqual(migrateActivity({ ...defaultActivity, schemaVersion: 0 }), defaultActivity);
  assert.equal(defaultActivity.nameColorTiktok, '#fe2c55', 'TikTok usa su rojo por defecto');
  assert.equal(defaultActivity.nameColorTwitch, '#9146ff', 'Twitch usa su morado por defecto');
  const legacyUser = migrateActivity({ ...defaultActivity, nameColorTiktok: undefined, nameColorTwitch: undefined, userColor: '#123456' });
  assert.equal(legacyUser.nameColorTiktok, '#123456');
  assert.equal(legacyUser.nameColorTwitch, '#123456', 'Las configuraciones anteriores conservan su color de nombre en ambas plataformas');
  const legacyName = migrateActivity({ ...defaultActivity, nameColorTiktok: undefined, nameColorTwitch: undefined, nameColor: '#654321' });
  assert.equal(legacyName.nameColorTiktok, '#654321');
  assert.equal(legacyName.nameColorTwitch, '#654321');
  assert.throws(() => validateActivity({ ...defaultActivity, nameColorTiktok: 'rosa' }));
  assert.throws(() => validateActivity({ ...defaultActivity, nameColorTwitch: 'morado' }));
  assert.equal(validateActivity({ ...defaultActivity, platformTypes: { ...defaultActivity.platformTypes, tiktok: { ...defaultActivity.platformTypes.tiktok, join: false } } }).platformTypes.tiktok.join, false);
  const legacy = migrateActivity({ ...defaultActivity, platformTypes: undefined, types: { ...defaultActivity.platformTypes.tiktok, gift: false }, schemaVersion: 0 });
  assert.equal(legacy.platformTypes.tiktok.gift, false);
  assert.equal(legacy.platformTypes.twitch.gift, false, 'La configuración antigua se copia a ambas plataformas');
  assert.equal(validateActivity({ ...defaultActivity, fontFamily: 'google:' + 'a'.repeat(24), timeFormat: '12' }).timeFormat, '12');
  assert.throws(() => validateActivity({ ...defaultActivity, fontFamily: 'comic-sans' }));
  assert.throws(() => validateActivity({ ...defaultActivity, timeFormat: '13' }));
  assert.equal(migrateActivity({ ...defaultActivity, fontFamily: 'rounded' }).fontFamily, 'sans');
  assert.throws(() => validateActivity({ ...defaultActivity, maxEvents: 0 }));
  assert.throws(() => validateActivity({ ...defaultActivity, width: 100 }));
  assert.throws(() => validateActivity({ ...defaultActivity, position: 'center' }));
  assert.throws(() => validateActivity({ ...defaultActivity, animation: 'spin' }));
  assert.throws(() => validateActivity({ ...defaultActivity, background: 'red' }));
  assert.equal(validateActivity({ ...defaultActivity, contentOpacity: 55 }).contentOpacity, 55);
  assert.throws(() => validateActivity({ ...defaultActivity, contentOpacity: 101 }));
  assert.equal(validateActivity(structuredClone(defaultActivity)).showPlatform, true);
  assert.throws(() => validateActivity({ ...defaultActivity, showPlatform: 'sí' }));
  assert.throws(() => validateActivity({ ...defaultActivity, window: { ...defaultActivity.window, opacity: 5 } }));
  assert.throws(() => validateActivity({ ...defaultActivity, customCss: '.x { color: red;' }));
  assert.equal(activityOutputPath, '/?activity-output=1#tiktok.studio');
  assert.equal(activitySourcePath, '/?activity-output=1&source=1#tiktok.studio');
});

test('activity cleans untrusted events and rejects unsupported kinds', () => {
  const event = cleanActivityEvent({
    kind: 'comment',
    user: '  Ana  ',
    userId: 7,
    text: '  hola\n\nmundo  ',
    avatar: 'javascript:alert(1)',
    createdAt: 123,
  });
  assert.equal(event.type, 'comment');
  assert.equal(event.user, 'Ana');
  assert.equal(event.userId, '7');
  assert.equal(event.text, 'hola mundo');
  assert.equal(event.avatar, '');
  assert.equal(event.createdAt, 123);
  assert.equal(event.platform, 'tiktok');
  assert.equal(cleanActivityEvent({ kind: 'comment', platform: 'twitch', user: 'Ana', text: 'GG' }).platform, 'twitch');
  assert.equal(cleanActivityEvent({ kind: 'like', user: 'Ana' }), null);
  assert.equal(cleanActivityEvent({ kind: 'comment', user: 'Ana', text: '   ' }), null);
  const gift = cleanActivityEvent({ kind: 'gift', user: 'Luis', gift: 'Rosa', count: 4, diamonds: 100 });
  assert.equal(gift.type, 'gift');
  assert.equal(gift.count, 4);
  assert.equal(gift.diamonds, 100);
  const superfan = cleanActivityEvent({ kind: 'superfan', user: 'Sofía' });
  assert.equal(superfan.type, 'sub');
  assert.equal(superfan.subKind, 'superfan');
  const giftSub = cleanActivityEvent({ kind: 'sub', platform: 'twitch', user: 'Sofía', subKind: 'gift', count: 5 });
  assert.equal(giftSub.subKind, 'gift');
  assert.equal(giftSub.count, 5);
  const resub = cleanActivityEvent({ kind: 'sub', platform: 'twitch', user: 'Sofía', subKind: 'resub', months: 8 });
  assert.equal(resub.subKind, 'resub');
  assert.equal(resub.months, 8);
});

test('activity records a rolling feed, counters, joins, subscriptions and stream resets', t => {
  const dataDir = scratch(t);
  let changes = 0;
  let live = false;
  const module = createActivityModule({ dataDir, changed: () => { changes += 1; }, log() {}, isLive: () => live });
  t.after(() => module.close());
  const push = (kind, extra = {}) => module.receive({ kind, userId: extra.userId || 'u-' + kind, user: extra.user || 'Ana', messageId: extra.messageId || kind + '-' + Math.random(), ...extra });

  assert.equal(push('comment', { text: 'Hola' }), true);
  assert.equal(module.state().counters.comment, 1);
  assert.equal(push('follow'), true);
  assert.equal(push('share'), true);
  assert.equal(push('gift', { gift: 'Rosa', count: 3, diamonds: 30 }), true);
  assert.equal(push('superfan', { userId: 'sub-1', user: 'Sofía' }), true);
  assert.equal(push('sub', { userId: 'sub-1', user: 'Sofía' }), false); // same user seconds apart is one subscription
  assert.equal(push('chest', { coins: 50 }), true);
  assert.equal(push('join', { userId: 'join-1' }), true);
  assert.equal(push('join', { userId: 'join-1' }), false);
  live = true;
  assert.equal(module.state().live, true);
  assert.equal(module.state().total, 7);
  assert.equal(module.state().events.length, 7);
  assert.ok(changes >= 7);

  const output = module.output();
  assert.equal(output.config.enabled, true);
  assert.equal(output.events.length, 7);
  assert.equal(output.events.find(event => event.type === 'gift').gift, 'Rosa');
  assert.equal(output.url, activityOutputPath);
  assert.equal(output.sourceUrl, activitySourcePath);
  assert.equal(module.state().sourceUrl, activitySourcePath);

  module.save({ ...defaultActivity, maxEvents: 2, platformTypes: { ...defaultActivity.platformTypes, tiktok: { ...defaultActivity.platformTypes.tiktok, join: false } }, hideCommands: true });
  assert.equal(module.state().config.maxEvents, 2);
  assert.equal(module.output().events.length, 2);
  assert.equal(module.output().events.some(event => event.type === 'join'), false);
  module.receive({ kind: 'comment', userId: 'c2', user: 'Luis', text: '!comando', messageId: 'cmd' });
  assert.equal(module.output().events.some(event => event.text === '!comando'), false);

  const before = module.state().events.length;
  module.clear();
  assert.equal(module.state().events.length, 0);
  assert.equal(module.state().counters.gift, 1);
  module.reset();
  assert.equal(module.state().events.length, 0);
  assert.equal(module.state().total, 0);
  assert.equal(before > 0, true);

  module.test('gift');
  assert.equal(module.state().counters.gift, 1);
  assert.equal(module.beginStream('1234'), true);
  assert.equal(module.state().total, 0);
  assert.equal(module.beginStream('1234'), false);

  assert.equal(module.viewers({ viewers: 50 }), true);
  assert.equal(module.state().viewers, 50);
  assert.equal(module.state().peakViewers, 50);
  assert.equal(module.viewers(20), true);
  assert.equal(module.state().viewers, 20);
  assert.equal(module.state().peakViewers, 50);
  assert.equal(module.viewers(0), false);
  assert.equal(module.viewers('nope'), false);
  assert.equal(module.state().viewers, 20);
  assert.equal(module.beginStream('5678'), true);
  assert.equal(module.state().viewers, 0);
  assert.equal(module.state().peakViewers, 0);
});

test('activity tracks viewers per platform and totals them', t => {
  const dataDir = scratch(t);
  const module = createActivityModule({ dataDir, changed() {}, log() {}, platforms: () => ['tiktok', 'twitch'] });
  t.after(() => module.close());
  assert.deepEqual(module.state().platforms, ['tiktok', 'twitch']);
  assert.deepEqual(module.state().viewersByPlatform, { tiktok: 0, twitch: 0 });
  assert.equal(module.viewers({ platform: 'tiktok', viewers: 120 }), true);
  assert.equal(module.viewers({ platform: 'twitch', viewers: 30 }), true);
  assert.equal(module.state().viewers, 150);
  assert.deepEqual(module.state().viewersByPlatform, { tiktok: 120, twitch: 30 });
  assert.deepEqual(module.state().peakViewersByPlatform, { tiktok: 120, twitch: 30 });
  assert.equal(module.state().peakViewers, 150);
  // Un nuevo directo de Twitch solo reinicia los espectadores de Twitch.
  assert.equal(module.beginStream('canal-twitch', 'twitch'), true);
  assert.deepEqual(module.state().viewersByPlatform, { tiktok: 120, twitch: 0 });
  assert.equal(module.state().viewers, 120);
  assert.equal(module.state().peakViewers, 120);
});

test('activity uses the room total from joins while viewer stats are stale', t => {
  const dataDir = scratch(t);
  const module = createActivityModule({ dataDir, changed() {}, log() {} });
  t.after(() => module.close());
  assert.equal(module.state().viewers, 0);
  module.receive({ kind: 'join', userId: 'u1', user: 'Ana', messageId: 'j1', memberCount: 42 });
  assert.equal(module.state().viewers, 42);
  assert.equal(module.state().peakViewers, 42);
  module.viewers(60);
  assert.equal(module.state().viewers, 60);
  // Una entrada inmediata no pisa el dato periódico recién recibido.
  module.receive({ kind: 'join', userId: 'u2', user: 'Luis', messageId: 'j2', memberCount: 5 });
  assert.equal(module.state().viewers, 60);
  assert.equal(module.state().peakViewers, 60);
});

test('activity separates TikTok and Twitch streams and counters', t => {
  const dataDir = scratch(t);
  const module = createActivityModule({ dataDir, changed() {}, log() {} });
  t.after(() => module.close());
  module.receive({ kind: 'comment', platform: 'tiktok', user: 'Ana', text: 'Hola', messageId: 'tt-comment' });
  module.receive({ kind: 'follow', platform: 'twitch', user: 'Luis', userId: 'tw-follow', messageId: 'tw-follow' });
  assert.equal(module.state().counters.comment, 1);
  assert.equal(module.state().counters.follow, 1);
  assert.equal(module.state().total, 2);

  assert.equal(module.beginStream('500', 'twitch'), true);
  assert.deepEqual(module.state().events.map(event => event.platform), ['tiktok']);
  assert.equal(module.state().counters.comment, 1);
  assert.equal(module.state().counters.follow, 0);
  assert.equal(module.state().total, 1);
  assert.equal(module.beginStream('500', 'twitch'), false);

  module.receive({ kind: 'follow', platform: 'twitch', user: 'María', userId: 'tw-follow-2', messageId: 'tw-follow-2' });
  assert.equal(module.beginStream('900'), true);
  assert.equal(module.state().events.some(event => event.platform === 'tiktok'), false);
  assert.equal(module.state().events.filter(event => event.platform === 'twitch').length, 1);
  assert.equal(module.state().counters.follow, 1);
  assert.equal(module.state().total, 1);
});

test('activity persists its configuration and recovers it on restart', t => {
  const dataDir = scratch(t);
  const context = { dataDir, changed() {}, log() {} };
  const first = createActivityModule(context);
  first.save({ ...defaultActivity, title: 'Mi actividad', opacity: 60, platformTypes: { ...defaultActivity.platformTypes, tiktok: { ...defaultActivity.platformTypes.tiktok, chest: false } } });
  const second = createActivityModule(context);
  t.after(() => { first.close(); second.close(); });
  assert.equal(second.state().config.title, 'Mi actividad');
  assert.equal(second.state().config.opacity, 60);
  assert.equal(second.state().config.platformTypes.tiktok.chest, false);
  assert.equal(second.state().config.platformTypes.twitch.chest, true);
  assert.ok(fs.existsSync(path.join(dataDir, 'activity.json.bak')));
});

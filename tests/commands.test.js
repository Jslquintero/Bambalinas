import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createCommandsModule } from '../modules/commands/index.js';
import { validateCommands } from '../modules/commands/config.js';
import { Center } from '../backend/center.js';

const row = (id, extra = {}) => ({ id, command: '!' + id, enabled: true, image: '', audio: '', text: id, duration: 1, volume: 80, ...extra });
test('list accepts existing page numbers with the configured keyword', t => {
  const { module } = fixture(t);
  module.save({ enabled: true, listCommand: '!ayuda', listCooldown: 0, commands: Array.from({ length: 13 }, (_, i) => row('c' + i)) });
  assert.equal(module.receive({ kind: 'comment', text: ' !AYUDA  2 ' }), true);
  assert.equal(module.state().list.page, 2);
  assert.equal(module.state().list.expiresAt - module.state().list.startedAt, 12000);
  module.receive({ kind: 'comment', text: '!ayuda 3' });
  assert.equal(module.state().list.page, 3);
  const previous = module.state().list;
  for (const text of ['!ayuda 0', '!ayuda 4', '!ayuda 99999999999999999999', '!ayuda 2 extra', '!ayuda 1.5']) {
    module.receive({ kind: 'comment', text });
    assert.equal(module.state().list, previous);
  }
  module.receive({ kind: 'comment', text: '!ayuda' });
  assert.equal(module.state().list.page, null);
});
test('Twitch chat receives the command list while TikTok keeps it on the overlay', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-commands-twitch-list-'));
  const replies = [];
  const module = createCommandsModule({
    dataDir, changed() {},
    reply(event, message) { replies.push({ platform: event.platform, message }); },
  });
  t.after(() => { module.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  module.save({ enabled: true, listCooldown: 0, commands: [row('a', { cost: 50 }), row('b', { enabled: false })] });
  assert.equal(module.receive({ kind: 'comment', platform: 'tiktok', text: '!comandos', userId: '1', user: 'Ana' }), true);
  assert.equal(replies.length, 0, 'TikTok keeps the list in the overlay');
  assert.equal(module.receive({ kind: 'comment', platform: 'twitch', text: '!comandos', userId: '9', user: 'Luis' }), true);
  assert.equal(replies.length, 1);
  assert.match(replies[0].message, /^Comandos: /);
  assert.match(replies[0].message, /!a \(50 pts\)/);
  assert.doesNotMatch(replies[0].message, /!b/);
  module.receive({ kind: 'comment', platform: 'twitch', text: '!comandos 99', userId: '9', user: 'Luis' });
  assert.match(replies.at(-1).message, /página entre 1 y 1/);
});
test('Twitch commands charge and respect cooldowns independently from TikTok', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-commands-twitch-cooldown-'));
  const charges = [];
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  const module = createCommandsModule({
    dataDir, changed() {},
    charge(event, cost, label) { charges.push({ platform: event.platform, user: event.user, cost, label }); return { ok: true }; },
  });
  t.after(() => { module.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  module.save({ enabled: true, commands: [row('paid', { cost: 20, cooldown: 60 })] });
  assert.equal(module.matches({ kind: 'comment', platform: 'twitch', text: '!paid' }), true);
  assert.equal(module.receive({ kind: 'comment', platform: 'twitch', userId: '1', user: 'Ana', text: '!paid' }), true);
  assert.equal(module.receive({ kind: 'comment', platform: 'twitch', userId: '1', user: 'Ana', text: '!paid' }), true);
  assert.equal(charges.length, 1, 'The same Twitch user is on cooldown');
  now += 1000;
  assert.equal(module.receive({ kind: 'comment', platform: 'tiktok', userId: '1', user: 'Ana', text: '!paid' }), true);
  assert.equal(charges.length, 2, 'A TikTok viewer with the same id is not blocked by the Twitch cooldown');
  assert.deepEqual(charges.at(-1), { platform: 'tiktok', user: 'Ana', cost: 20, label: '!paid' });
});
test('help displays enabled command costs and preserves audio without sending chat messages', async t => {
  const { module, replies } = fixture(t);
  module.save({ enabled: true, commands: [row('a', { cost: 50, audio: 'https://example.com/a.mp3' }), row('b', { enabled: false })] });
  module.receive({ kind: 'comment', text: '!a' }); const audio = module.state().audio, visual = module.state().visual;
  assert.equal(module.receive({ kind: 'comment', text: ' !COMANDOS ' }), true);
  assert.deepEqual(module.state().list.help, [{command:'!a',cost:50},{command:'!escribir',cost:20}]);
  assert.equal(module.state().visual, visual); assert.equal(replies.length,0);
  assert.equal(module.state().audio, audio);
  const list = module.state().list;
  module.receive({ kind: 'comment', text: '!a' }); assert.equal(module.state().list, list);
  module.clear(); assert.equal(module.state().list, null);
  module.save({ enabled: true, commands: [] }); await module.test('!comandos'); assert.deepEqual(module.state().list.help, [{command:'!escribir',cost:20}]);
  module.save({ enabled: false, commands: [] }); assert.equal(module.receive({ kind: 'comment', text: '!comandos' }), false);
});
test('help cooldown is per user, lasts twenty seconds and does not extend on rejected attempts', t => {
  const { module } = fixture(t);
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  module.save({ enabled: true, commands: [row('a')] });
  const send = (userId, user = 'Same display name') => module.receive({ kind: 'comment', text: ' !COMANDOS ', userId, user });
  assert.equal(send('1'), true);
  const first = module.state().list;
  now += 19999;
  assert.equal(send('1', 'Changed name'), true);
  assert.equal(module.state().list, first);
  assert.equal(send('2'), true);
  assert.notEqual(module.state().list, first);
  const second = module.state().list;
  now += 1;
  assert.equal(send('1'), true);
  assert.notEqual(module.state().list, second);
  module.clear();
  assert.equal(send('1'), true);
  assert.equal(module.state().list, null);
  module.test('!comandos');
  assert.ok(module.state().list);
  module.receive({ kind: 'comment', userId: '1', text: '!a' });
  assert.equal(module.state().visual.text, 'a');
});
test('custom list keyword and per-command cooldowns persist and remain independent', t => {
  const { module, options } = fixture(t);
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  module.save({ enabled: true, listCommand: '!ayuda', listCooldown: 3, commands: [row('Faker', { cooldown: 10 }), row('b', { cooldown: 0 }), row('comandos')] });
  const restored = createCommandsModule(options); t.after(() => restored.close());
  assert.deepEqual(restored.state().config, module.state().config);
  const send = (text, user = 'Ana') => module.receive({ kind: 'comment', text, user });
  send('!AYUDA'); const list = module.state().list;
  send('!ayuda'); assert.equal(module.state().list, list);
  send('!Faker'); const first = module.state().visual;
  send('!Faker'); assert.equal(module.state().visual, first, 'The same user is on cooldown');
  send('!Faker', 'Luis'); assert.equal(module.state().visual, first, 'A different user waits in the queue');
  assert.equal(module.state().queued, 1);
  now += 3000; send('!ayuda'); assert.notEqual(module.state().list, list);
  assert.notEqual(module.state().visual, first, 'The queued command starts when the previous one ends');
  const before = module.state().visual;
  send('!Faker'); assert.equal(module.state().visual, before, 'Ana is still on cooldown');
  now += 7000; send('!Faker'); assert.equal(module.state().visual.text, 'Faker');
  now += 1000; send('!comandos'); assert.equal(module.state().visual.text, 'comandos');
  for (const settings of [{ listCommand: '!b' }, { listCommand: '' }, { listCooldown: -1 }, { listCooldown: '20' }, { commands: [row('a', { cooldown: 3601 })] }]) {
    assert.throws(() => validateCommands({ ...module.state().config, ...settings }));
  }
});
test('video-only commands persist, replace visual and audio, and enforce short clips', t => {
  const { module, options } = fixture(t);
  const video = '/notification-assets/' + 'a'.repeat(64) + '.mp4';
  module.save({ enabled: true, commands: [row('clip', { text: '', video, duration: 30 }), row('sound', { audio: 'https://example.com/a.mp3' })] });
  module.test('sound'); const previous = module.state().audio;
  module.test('clip');
  assert.equal(module.state().visual.video, video);
  assert.notEqual(module.state().audio.id, previous.id);
  assert.equal(module.state().audio.src, '');
  assert.equal(module.state().audio.id, module.state().visual.id);
  const restored = createCommandsModule(options); t.after(() => restored.close());
  assert.equal(restored.state().config.commands[0].video, video);
  for (const extra of [{ duration: 31 }, { video: 'javascript:alert(1)' }]) {
    assert.throws(() => validateCommands({ enabled: true, commands: [row('clip', { video, ...extra })] }));
  }
});
test('costs default to zero, legacy descriptions are ignored and the built-in command stays reserved', () => {
  const migrated = validateCommands({ enabled: true, commands: [row('a', { description: 'Descripción antigua' })] });
  assert.equal(migrated.commands[0].cost, 0);
  assert.equal(migrated.commands[0].description, undefined);
  for (const extra of [{ command: '!Comandos' }, { cost: -1 }, { cost: 1.5 }, { cost: '50' }, { cost: 1000001 }]) assert.throws(() => validateCommands({ enabled: true, commands: [row('a', extra)] }));
});
test('commands charge their point cost, expose matches and show dynamic screen text', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-commands-cost-'));
  const calls = [];
  let allow = true, now = 100000;
  t.mock.method(Date, 'now', () => now);
  const module = createCommandsModule({
    dataDir, changed() {},
    charge(event, cost, label) { calls.push({ cost, label, user: event.user }); return allow ? { ok: true } : { ok: false, message: 'Sin puntos' }; },
  });
  t.after(() => { module.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  module.save({ enabled: true, commands: [row('free'), row('paid', { cost: 50, text: 'paid' }), row('expensive', { cost: 500, text: 'expensive' })] });
  const send = text => module.receive({ kind: 'comment', text, userId: '1', user: 'Ana' });
  assert.equal(module.matches({ kind: 'comment', text: '!paid' }), true);
  assert.equal(module.matches({ kind: 'comment', text: '!comandos' }), true);
  assert.equal(module.matches({ kind: 'comment', text: 'hola' }), false);
  assert.equal(send('!free'), true);
  assert.equal(calls.length, 0, 'Free commands are not charged');
  now += 1000;
  assert.equal(send('!paid'), true);
  assert.deepEqual(calls[0], { cost: 50, label: '!paid', user: 'Ana' });
  assert.equal(module.state().visual.text, 'paid');
  allow = false;
  assert.equal(send('!expensive'), true);
  assert.equal(module.state().visual.text, 'paid', 'A denied command does not run');
  assert.equal(send('!paid'), true);
  assert.equal(module.state().visual.text, 'paid', 'A denied command does not replace the previous visual');
  allow = true;
  calls.length = 0;
  assert.equal(module.matches({ kind: 'comment', text: '!escribir Hola mundo' }), true);
  now += 1000;
  assert.equal(send('!escribir Hola mundo'), true);
  assert.equal(module.state().visual.text, 'Hola mundo');
  assert.equal(calls.at(-1).cost, 20, 'The built-in screen text charges its configured cost');
  now += 10000;
  assert.equal(module.showText({ text: 'Hola pantalla', user: 'Ana', duration: 99, effect: { textEffect: 'neon', textEffectColor: '#00ffff' } }), true);
  assert.equal(module.state().visual.text, 'Hola pantalla');
  assert.equal(module.state().visual.textEffect, 'neon');
  assert.equal(module.state().visual.textEffectColor, '#00ffff');
  assert.ok(module.state().visual.expiresAt - module.state().visual.startedAt <= 30000);
  assert.throws(() => module.showText({ text: '   ', user: 'Ana' }));
});

test('screen text reuses the voice chat blocked words without spending points', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-commands-blocked-'));
  const calls = [], denials = [];
  let blockedWords = ['malísima', 'tonto'], now = 100000;
  t.mock.method(Date, 'now', () => now);
  const settings = { read: () => ({ Blocked: blockedWords }) };
  const module = createCommandsModule({
    dataDir, changed() {}, settings,
    charge(event, cost, label) { calls.push({ cost, label }); return { ok: true }; },
    deny(event, message) { denials.push(message); },
  });
  t.after(() => { module.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  module.save({ enabled: true, commands: [] });
  assert.deepEqual(module.state().blocked, ['malísima', 'tonto']);
  const send = text => module.receive({ kind: 'comment', text, userId: '1', user: 'Ana' });
  assert.equal(send('!escribir Hola MALISIMA'), true);
  assert.equal(module.state().visual, null);
  assert.equal(calls.length, 0, 'A blocked message does not charge points');
  assert.equal(denials.at(-1), 'El texto contiene una palabra no permitida');
  assert.equal(send('!escribir malisimas cosas'), true);
  assert.equal(module.state().visual.text, 'malisimas cosas', 'Blocked words only match whole words');
  assert.equal(calls.length, 1);
  assert.equal(send('!escribir hola tonto!'), true);
  assert.equal(module.state().visual.text, 'malisimas cosas', 'A blocked message keeps the previous visual');
  assert.equal(calls.length, 1);
  blockedWords = [];
  now += 10000;
  assert.equal(send('!escribir otra vez'), true);
  assert.equal(module.state().visual.text, 'otra vez', 'The shared list is read live');
});

test('the screen text command is always present, editable, disableable and unique', () => {
  const builtin = validateCommands({ enabled: true, commands: [] }).commands.find(row => row.builtin === 'texto-pantalla');
  assert.ok(builtin);
  assert.equal(builtin.command, '!escribir');
  assert.equal(builtin.cost, 20);
  assert.equal(builtin.duration, 10);
  assert.equal(builtin.textEffect, 'solid');
  assert.throws(() => validateCommands({ enabled: true, commands: [{ ...builtin }, { ...builtin }] }));
  const disabled = validateCommands({ enabled: true, commands: [{ ...builtin, enabled: false, command: '!texto', cost: 5, text: '{usuario}: {texto}', textEffect: 'pop', textEffectColor: '#ff00ff' }] }).commands.find(row => row.builtin === 'texto-pantalla');
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.command, '!texto');
  assert.equal(disabled.cost, 5);
  assert.equal(disabled.text, '{usuario}: {texto}');
  assert.equal(disabled.textEffect, 'pop');
  assert.equal(disabled.textEffectColor, '#ff00ff');
  const migrated = validateCommands({ enabled: true, commands: [row('escribir')] }).commands;
  assert.deepEqual(migrated.map(row => row.command), ['!escribir', '!escribir2']);
  assert.equal(migrated[1].builtin, 'texto-pantalla');
  assert.throws(() => validateCommands({ enabled: true, commands: [{ ...builtin, textEffect: 'unknown' }] }));
});

test('global cooldown blocks every viewer and keeps per-user cooldowns independent', t => {
  const { module } = fixture(t);
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  module.save({ enabled: true, listGlobalCooldown: 4, commands: [row('a', { cooldown: 2, globalCooldown: 5, duration: 120 })] });
  const send = (user, text = '!a') => module.receive({ kind: 'comment', user, text });
  assert.equal(send('Ana'), true);
  const first = module.state().visual;
  assert.equal(send('Luis'), true);
  assert.equal(module.state().visual, first);
  assert.equal(module.state().queued, 0, 'The global cooldown blocks the viewer');
  now += 4000;
  assert.equal(send('Luis'), true);
  assert.equal(module.state().visual, first);
  assert.equal(module.state().queued, 0);
  now += 1000;
  assert.equal(send('Luis'), true);
  assert.equal(module.state().visual, first, 'The running command keeps playing');
  assert.equal(module.state().queued, 1, 'The allowed command waits in the queue');
  assert.equal(send('Ana'), true);
  assert.equal(module.state().visual, first, 'The global cooldown also blocks Ana');
  assert.equal(module.state().queued, 1);
  now += 5000;
  assert.equal(send('Ana'), true);
  assert.equal(module.state().queued, 2, 'Ana can queue again when her cooldown ends');
  assert.equal(send('Ana', '!comandos'), true);
  const list = module.state().list;
  assert.equal(send('Luis', '!comandos'), true);
  assert.equal(module.state().list, list);
  now += 4000;
  assert.equal(send('Luis', '!comandos'), true);
  assert.notEqual(module.state().list, list);
  for (const settings of [{ listGlobalCooldown: -1 }, { commands: [row('a', { globalCooldown: 3601 })] }]) {
    assert.throws(() => validateCommands({ ...module.state().config, ...settings }));
  }
});
test('audio and video fragments persist and reach the live output state', t => {
  const { module, options } = fixture(t);
  const audio = 'https://example.com/a.mp3', video = '/notification-assets/' + 'b'.repeat(64) + '.mp4';
  module.save({ enabled: true, commands: [
    row('sound', { text: '', audio, audioStart: 1.5, audioEnd: 4.5, audioDuration: 12 }),
    row('clip', { text: '', video, duration: 30, videoStart: 2, videoEnd: 7, videoDuration: 20 }),
  ] });
  module.test('sound');
  assert.equal(module.state().audio.start, 1.5);
  assert.equal(module.state().audio.end, 4.5);
  assert.ok(module.state().audio.expiresAt <= Date.now() + 4001);
  module.test('clip');
  assert.equal(module.state().visual.videoStart, 2);
  assert.equal(module.state().visual.videoEnd, 7);
  assert.equal(module.state().visual.videoDuration, 20);
  const restored = createCommandsModule(options); t.after(() => restored.close());
  assert.deepEqual(restored.state().config, module.state().config);
  for (const extra of [
    { audioDuration: 5, audioStart: 6 },
    { audioDuration: 5, audioEnd: 6 },
    { audioEnd: 121, audioStart: 0 },
    { videoDuration: 10, videoEnd: 11 },
    { videoEnd: 31, videoStart: 0 },
  ]) {
    const kind = extra.audioEnd !== undefined || extra.audioStart !== undefined || extra.audioDuration !== undefined ? { audio: 'https://example.com/a.mp3' } : { video };
    assert.throws(() => validateCommands({ enabled: true, commands: [row('bad', { ...kind, ...extra })] }));
  }
});
function fixture(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-commands-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const replies = [];
  const options = { dataDir, changed() {}, reply: async messages => { replies.push(messages); } };
  const module = createCommandsModule(options); t.after(() => module.close());
  return { module, options, replies };
}
test('commands validate duplicate names, unsafe resources and incomplete enabled rows', () => {
  for (const commands of [[row('a'), row('b', { command: '!A' })], [row('a', { audio: 'javascript:alert(1)' })], [row('a', { text: '' })], [row('a', { duration: 0 })]]) {
    assert.throws(() => validateCommands({ enabled: true, commands }));
  }
});
test('commands wait in a FIFO queue instead of replacing the running one', t => {
  const { module } = fixture(t);
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  module.save({ enabled: true, commands: [row('Aatrox'), row('Sion', { text: '', audio: 'https://example.com/sion.mp3' }), row('other', { audio: 'https://example.com/other.mp3' })] });
  const send = text => module.receive({ kind: 'comment', user: 'Ana', text });
  assert.equal(send('!aatrox extra'), false); assert.equal(send('!aatroxx'), false);
  assert.equal(send(' !AATROX '), true); const first = module.state().visual.id;
  assert.equal(send('!aatrox'), true);
  assert.equal(module.state().visual.id, first, 'A new command does not replace the running one');
  assert.equal(module.state().queued, 1);
  assert.equal(send('!sion'), true);
  assert.equal(module.state().queued, 2, 'Audio-only commands also wait');
  assert.equal(module.state().visual.id, first);
  now += 1000;
  const second = module.state().visual;
  assert.notEqual(second.id, first, 'The next command starts when the previous one ends');
  assert.equal(module.state().queued, 1);
  now += 1000;
  assert.equal(module.state().visual, null, 'The audio-only command has no visual');
  assert.equal(module.state().audio.src, 'https://example.com/sion.mp3');
  assert.equal(send('!other'), true);
  assert.equal(module.state().audio.src, 'https://example.com/sion.mp3', 'The running audio is not replaced');
  assert.equal(module.state().queued, 1);
  module.clear();
  assert.equal(module.state().visual, null);
  assert.equal(module.state().audio, null);
  assert.equal(module.state().queued, 0);
});
test('commands are not charged when the queue is full', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-commands-queue-cap-'));
  let charges = 0;
  const module = createCommandsModule({
    dataDir, changed() {},
    charge() { charges++; return { ok: true }; },
  });
  t.after(() => { module.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  module.save({ enabled: true, commands: [row('a', { duration: 120 }), row('paid', { duration: 120, cost: 10 })] });
  module.receive({ kind: 'comment', text: '!a', userId: '1' });
  for (let i = 0; i < 10; i++) module.receive({ kind: 'comment', text: '!paid', userId: 'user-' + i });
  assert.equal(module.state().queued, 10);
  assert.equal(charges, 10);
  module.receive({ kind: 'comment', text: '!paid', userId: 'user-full' });
  assert.equal(module.state().queued, 10, 'The queue stops growing at its limit');
  assert.equal(charges, 10, 'A command rejected by a full queue is not charged');
});
test('configuration persists, runtime does not, and disabled commands do not execute', t => {
  const { module, options } = fixture(t);
  module.save({ enabled: true, commands: [row('a'), row('b', { enabled: false })] });
  module.receive({ kind: 'comment', text: '!a' });
  const restored = createCommandsModule(options); t.after(() => restored.close());
  assert.deepEqual(restored.state().config, module.state().config); assert.equal(restored.state().visual, null);
  assert.equal(restored.receive({ kind: 'comment', text: '!b' }), false);
  restored.save({ ...restored.state().config, enabled: false });
  assert.equal(restored.receive({ kind: 'comment', text: '!a' }), false);
});
test('queued commands start after the current one finishes and expire on their own', async t => {
  const { module } = fixture(t);
  module.save({ enabled: true, commands: [row('a'), row('b', { duration: 2 })] });
  module.receive({ kind: 'comment', text: '!a' });
  module.receive({ kind: 'comment', text: '!b' });
  assert.equal(module.state().visual.text, 'a');
  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal(module.state().visual.text, 'b');
  await new Promise(resolve => setTimeout(resolve, 1000));
  assert.equal(module.state().visual.text, 'b', 'The queued command is still playing');
  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal(module.state().visual, null);
});
test('shared connector executes commands with TTS disabled and preserves ordinary chat', async t => {
  const { options } = fixture(t); let onLine;
  const processes = { start(cmd, args, callback) { onLine = callback; return new EventEmitter(); }, async stop() {}, async close() {} };
  const center = new Center({ root: process.cwd(), dataDir: options.dataDir, processes, tools: {} });
  t.after(() => center.close());
  center.commands.save({ enabled: true, commands: [row('a')] });
  center.settings.save({ ...center.settings.read(), Username: 'test', TikTokVerification: { uniqueId: 'test', verifiedAt: new Date().toISOString(), method: 'chat-code' }, Enabled: false });
  center.tts.connectorPython = () => 'fake'; center.tts.connect();
  onLine(JSON.stringify({ kind: 'comment', text: '!a', user: 'Ana' }));
  assert.equal(center.commands.state().visual.text, 'a'); assert.equal(center.tts.queue.length, 0);
  center.settings.save({ ...center.settings.read(), Enabled: true, ReadAll: true, Cooldown: 0 }); center.tts.paused = true;
  onLine(JSON.stringify({ kind: 'comment', text: 'hola', user: 'Ana' }));
  assert.equal(center.tts.queue.length, 1);
  onLine(JSON.stringify({ kind: 'comment', text: '!a', user: 'Ana' }));
  assert.equal(center.tts.queue.length, 1);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { defaults, SettingsStore, validateSettings } from '../backend/settings.js';
import { TTSModule, filterText, speechText } from '../backend/modules/tts.js';
import { defaultBlocked } from '../shared/blocked-words.js';
import { TTSResources } from '../backend/modules/tts-resources.js';
import { groupVoicesByGender, pocketVoices, voiceGender } from '../shared/pocket-voices.js';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
function fixture(t, extra = {}) {
  const root = path.join(testsDir, 'scratch-' + randomUUID());
  fs.mkdirSync(path.join(root, 'modules', 'tts'), { recursive: true });
  t.after(() => {
    const target = path.resolve(root);
    assert.ok(target.startsWith(path.resolve(testsDir) + path.sep) && path.basename(target).startsWith('scratch-'));
    fs.rmSync(target, { recursive: true, force: true });
  });
  const settings = new SettingsStore(path.join(root, 'data'));
  const calls = [], processes = {
    run: async (_command, _args, line) => { if (line) line(JSON.stringify({ voices: [{ id: 'voice-id', name: 'Voz de prueba' }], devices: [{ id: 'audio-id', name: 'Audio de prueba' }] })); },
    start: (command, args) => { const child = new EventEmitter(); calls.push({ command, args, child }); return child; },
    stop: async child => { child?.emit('close', 0); }
  };
  const context = { root, dataDir: path.join(root, 'data'), settings, processes, log() {}, changed() {} };
  return { ...context, calls, resources: new TTSResources(context), module: new TTSModule({ ...context, ...extra }) };
}

test('legacy settings gain new TTS defaults without changing existing values', () => {
  const legacy = Object.fromEntries(Object.entries(defaults).filter(([key]) => !['Enabled', 'AudioDevice', 'MaxQueue', 'BlockLinks', 'BlockedUsers', 'PocketVoice', 'TimeoutOnBlocked', 'TimeoutMinutes'].includes(key)));
  const value = validateSettings({ ...legacy, Speed: .9 });
  assert.equal(value.MaxQueue, 50); assert.equal(value.Enabled, true); assert.equal(value.Speed, .9);
  assert.equal(value.TimeoutOnBlocked, true); assert.equal(value.TimeoutMinutes, 10);
  assert.throws(() => validateSettings({ ...defaults, MaxQueue: 0 }));
  assert.throws(() => validateSettings({ ...defaults, BlockedUsers: [1] }));
  assert.throws(() => validateSettings({ ...defaults, TimeoutMinutes: 0 }));
  assert.throws(() => validateSettings({ ...defaults, TimeoutMinutes: 1.5 }));
  assert.throws(() => validateSettings({ ...defaults, TimeoutOnBlocked: 'true' }));
});
test('TTS charges points only when the paid command is used', t => {
  const charged = [];
  let result = { ok: true };
  const { module, settings } = fixture(t, { charge: (event, cost) => { charged.push({ event, cost }); return result; } });
  module.paused = true;
  settings.save({ ...defaults, Command: '!tts', ReadAll: false, ReadByPoints: true, PointsCost: 25, Cooldown: 0, MaxQueue: 50 });
  const context = { kind: 'comment', userId: '1', user: 'Ana' };
  assert.match(module.enqueue('Ana', '!tts hola', context), /añadido/);
  assert.equal(charged.length, 1);
  assert.equal(charged[0].cost, 25);
  result = { ok: false, message: 'Te faltan 25 puntos' };
  assert.equal(module.enqueue('Ana', '!tts otra', context), 'Te faltan 25 puntos');
  assert.equal(module.queue.length, 1, 'A denied TTS is not queued');
  settings.save({ ...settings.read(), ReadAll: true });
  charged.length = 0;
  assert.match(module.enqueue('Ana', 'comentario normal', context), /añadido/);
  assert.equal(charged.length, 0, 'ReadAll comments are free');
  assert.equal(module.queue.length, 2);
  settings.save({ ...settings.read(), ReadAll: false, ReadByPoints: false });
  charged.length = 0;
  assert.match(module.enqueue('Ana', '!tts gratis', context), /añadido/);
  assert.equal(charged.length, 0, 'Disabling point reading makes the command free');
  assert.equal(module.queue.length, 3);
  assert.throws(() => validateSettings({ ...defaults, ReadByPoints: 'true' }));
  assert.throws(() => validateSettings({ ...defaults, PointsCost: 0 }));
  assert.throws(() => validateSettings({ ...defaults, PointsCost: 1.5 }));
});

test('blocked words trigger a configurable per-user timeout', t => {
  const { module, settings } = fixture(t); module.paused = true;
  settings.save({ ...defaults, Cooldown: 0, TimeoutOnBlocked: true, TimeoutMinutes: 10 });
  assert.match(module.enqueue('Ana', '!imbécil'), /Ignorado/);
  assert.equal(module.state().timeouts, 1);
  const [timeout] = module.state().timeoutUsers;
  assert.equal(timeout.user, 'Ana');
  assert.ok(timeout.remainingSeconds > 590 && timeout.remainingSeconds <= 600);
  assert.match(module.enqueue('Ana', '!hola'), /Tiempo fuera activo \(10 min\)/);
  assert.equal(module.removeTimeout('Ana'), true);
  assert.equal(module.removeTimeout('Ana'), false);
  assert.equal(module.state().timeouts, 0);
  assert.deepEqual(module.state().timeoutUsers, []);
  assert.match(module.enqueue('Ana', '!hola'), /añadido/);
  assert.match(module.enqueue('Luis', '!hola'), /añadido/);
  settings.save({ ...defaults, Cooldown: 0, TimeoutOnBlocked: false, TimeoutMinutes: 10 });
  assert.match(module.enqueue('Eva', '!imbécil'), /Ignorado/);
  assert.match(module.enqueue('Eva', '!hola'), /añadido/);
});
test('default blocked words discard insults without matching ordinary words', () => {
  const s = { ...defaults, Command: '!', ReadAll: true };
  assert.ok(defaultBlocked.length > 0);
  assert.deepEqual(defaults.Blocked, defaultBlocked);
  for (const text of ['!eres un imbécil', '!imbecil', '!hijo de puta', '!fuck you', '!qué coño dices']) {
    assert.equal(filterText(text, s), null);
  }
  for (const text of ['computadora', 'la disputa', 'el vehículo', 'el año', 'penetrar']) {
    assert.equal(filterText('!' + text, s), text);
  }
  assert.equal(filterText('!imbécil', { ...s, Blocked: [] }), 'imbécil');
});
test('only new installs receive the default blocked list', t => {
  const { root, settings } = fixture(t);
  settings.save({ ...defaults, Blocked: [] });
  assert.deepEqual(new SettingsStore(path.dirname(settings.file)).read().Blocked, []);
  assert.deepEqual(new SettingsStore(path.join(root, 'fresh-data')).read().Blocked, defaultBlocked);
});
test('new reading controls disable chat, block users and allow configurable links', async t => {
  const { module, settings } = fixture(t); module.paused = true;
  settings.save({ ...defaults, Enabled: false }); assert.match(module.enqueue('u', '!hola'), /desactivado/);
  settings.save({ ...defaults, BlockedUsers: ['@BLOCKED'] }); assert.match(module.enqueue('blocked', '!hola'), /Ignorado/);
  assert.equal(filterText('!https://example.com', { ...defaults, BlockLinks: false }), 'https://example.com');
  assert.equal(module.queue.length, 0);
});
test('preview bypasses chat filters and cooldowns, uses unsaved settings, and stays removable', t => {
  const { module, settings } = fixture(t); module.paused = true;
  const s = { ...defaults, Enabled: false, Blocked: ['hola'], Volume: 24 };
  module.preview('hola sin comando', s);
  assert.equal(module.queue[0].Volume, 24); assert.equal(module.queue[0].preview, true);
  assert.equal(settings.read().Volume, 80);
  const id = module.state().items[0].id;
  module.remove(id); assert.equal(module.queue.length, 0);
  assert.throws(() => module.remove(id), /ya no/);
});
test('queue cap can be configured independently of character cap', t => {
  const { module, settings } = fixture(t); module.paused = true;
  settings.save({ ...defaults, MaxQueue: 1, Cooldown: 0 });
  module.enqueue('a', '!hola'); assert.match(module.enqueue('b', '!hola'), /llena \(1/);
});
test('legacy Piper settings migrate without requiring an old executable or model', () => {
  const migrated = validateSettings({ Engine: 'Piper', Model: 'missing', PiperExe: 'missing', Speaker: 3, Volume: 42, AudioDevice: 'device' });
  assert.equal(migrated.Engine, 'PocketTTS');
  assert.equal(migrated.PocketVoice, 'lola');
  assert.equal(migrated.Volume, 42);
  assert.equal(migrated.AudioDevice, 'device');
  assert.ok(!Object.hasOwn(migrated, 'PiperExe'));
});

test('voices carry gender metadata and are grouped for the picker', () => {
  assert.ok(pocketVoices.every(voice => voice.gender === 'female' || voice.gender === 'male'));
  const groups = groupVoicesByGender(pocketVoices);
  assert.deepEqual(groups.map(group => group.label), ['Femeninas', 'Masculinas', 'Otras voces']);
  assert.deepEqual(groups[0].voices.map(voice => voice.id), ['lola', 'caro_davy', 'estelle']);
  assert.deepEqual(groups[1].voices.map(voice => voice.id), ['bill_boerst', 'giovanni', 'javert', 'marius', 'peter_yearsley', 'stuart_bell']);
  assert.deepEqual(groups[2].voices, []);
  assert.equal(voiceGender({ gender: 'Female' }), 'female');
  assert.equal(voiceGender({ gender: 'neutral' }), 'other');
  assert.equal(voiceGender({}), 'other');
});
test('voices removed from the catalog fall back to the default on load', t => {
  const { root, settings } = fixture(t);
  fs.writeFileSync(settings.file, JSON.stringify({ ...defaults, PocketVoice: 'alba' }), 'utf8');
  const reloaded = new SettingsStore(path.join(root, 'data'));
  assert.equal(reloaded.read().PocketVoice, 'lola');
  assert.equal(JSON.parse(fs.readFileSync(settings.file, 'utf8')).PocketVoice, 'lola');
  assert.throws(() => validateSettings({ ...defaults, PocketVoice: 'alba' }), /voz válida/);
});

test('speech text drops reply mentions, unpronounceable scripts and normalizes laughter', () => {
  assert.equal(speechText('@悪 Mori hola'), 'Mori hola');
  assert.equal(speechText('@Ana, mira esto'), 'mira esto');
  assert.equal(speechText('gracias @Ana por todo'), 'gracias Ana por todo');
  assert.equal(speechText('HAHAHAHA'), 'jajaja');
  assert.equal(speechText('hahahahahahaha'), 'jajaja');
  assert.equal(speechText('jejeje'), 'jejeje');
  assert.equal(speechText('Holaaaa 😀'), 'Holaa');
  assert.equal(speechText('悪'), '');
  assert.equal(speechText('😀😀'), '');
});

test('speech text spells numbers so the voice pronounces them in Spanish', () => {
  assert.equal(speechText('5'), 'cinco');
  assert.equal(speechText('Tengo 5 puntos'), 'Tengo cinco puntos');
  assert.equal(speechText('0'), 'cero');
  assert.equal(speechText('16'), 'dieciséis');
  assert.equal(speechText('21'), 'veintiuno');
  assert.equal(speechText('30'), 'treinta');
  assert.equal(speechText('100'), 'cien');
  assert.equal(speechText('101'), 'ciento uno');
  assert.equal(speechText('1000'), 'mil');
  assert.equal(speechText('1500'), 'mil quinientos');
  assert.equal(speechText('1.500'), 'mil quinientos');
  assert.equal(speechText('21000'), 'veintiún mil');
  assert.equal(speechText('31000'), 'treinta y un mil');
  assert.equal(speechText('1000000'), 'un millón');
  assert.equal(speechText('1.500.000'), 'un millón quinientos mil');
  assert.equal(speechText('1000000000'), 'mil millones');
  assert.equal(speechText('3,5'), 'tres coma cinco');
  assert.equal(speechText('3.5'), 'tres coma cinco');
  assert.equal(speechText('50%'), 'cincuenta por ciento');
  assert.equal(speechText('007'), 'cero cero siete');
  assert.equal(speechText('7351234567890123456'), 'siete tres cinco uno dos tres cuatro cinco seis siete ocho nueve cero uno dos tres cuatro cinco seis');
  assert.equal(speechText('Ana recibió 10 puntos. Tiene 1500.'), 'Ana recibió diez puntos. Tiene mil quinientos.');
  assert.equal(speechText('user5'), 'user5');
});

test('enqueue and preview synthesize the cleaned text only', t => {
  const { module, settings } = fixture(t); module.paused = true;
  settings.save({ ...defaults, Cooldown: 0, ReadAll: true });
  assert.match(module.enqueue('Ana', '@悪 Mori HAHAHAHA 😀'), /añadido/);
  assert.equal(module.queue[0].Text, 'Mori jajaja');
  assert.match(module.enqueue('Luis', '@悪'), /Ignorado/);
  assert.equal(module.queue.length, 1);
  module.preview('@悪 Mori HAHAHAHA', defaults);
  assert.equal(module.queue[1].Text, 'Mori jajaja');
  assert.throws(() => module.preview('😀😀', defaults), /pronunciar/);
});

test('speech jobs send the selected Pocket voice and managed executable', t => {
  const { root, module, resources, calls } = fixture(t);
  const executable = path.join(resources.pocketDirectory, 'pocket-tts.exe');
  fs.mkdirSync(resources.pocketDirectory, { recursive: true });
  fs.writeFileSync(executable, 'fixture');
  module.preview('Hola', { ...defaults, Engine: 'PocketTTS', PocketVoice: 'estelle' });
  assert.equal(calls.length, 1);
  const job = JSON.parse(fs.readFileSync(path.join(root, 'data', 'speech.json'), 'utf8'));
  assert.equal(job.PocketVoice, 'estelle');
  assert.equal(job.PocketExe, executable);
});

test('resource detection returns Windows voice and audio identifiers', async t => {
  const { resources } = fixture(t);
  await resources.refresh();
  assert.equal(resources.voices[0].id, 'voice-id');
  assert.equal(resources.devices[0].id, 'audio-id');
  assert.equal(resources.task.running, false);
});

test('resource task failure is reported and releases busy state for retry', async t => {
  const { resources } = fixture(t);
  resources.jsonScript = async () => { throw new Error('SAPI no disponible'); };
  await resources.refresh();
  assert.equal(resources.task.running, false);
  assert.match(resources.error, /SAPI/);
  resources.jsonScript = async () => ({ voices: [], devices: [], warnings: ['Sin dispositivo activo'] });
  await resources.refresh();
  assert.equal(resources.task.running, false);
  assert.match(resources.error, /Sin dispositivo/);
});

test('Pocket preparation activates the engine after verifying the selected voice', async t => {
  const { resources, settings, processes } = fixture(t);
  settings.save({ ...settings.read(), PocketVoice: 'estelle', Volume: 63 });
  let runs = 0;
  processes.run = async (_command, args, line) => {
    assert.equal(path.basename(args[args.indexOf('-File') + 1]), 'install-pocket.ps1');
    assert.equal(args[args.indexOf('-Voice') + 1], 'estelle');
    const staging = args[args.indexOf('-Staging') + 1];
    if (++runs === 1) {
      line('download');
      fs.writeFileSync(path.join(staging, 'pocket-tts.exe'), 'test');
      fs.writeFileSync(path.join(staging, 'LICENSE'), 'license');
    }
    line('model');
  };
  await resources.installPocket();
  assert.equal(resources.error, null);
  assert.equal(resources.state().pocketInstalled, true);
  assert.equal(settings.read().Engine, 'PocketTTS');
  assert.equal(settings.read().PocketVoice, 'estelle');
  assert.equal(settings.read().Volume, 63);
  assert.equal(resources.configured.Engine, 'PocketTTS');
  await resources.installPocket();
  assert.equal(resources.error, null);
  assert.equal(runs, 2);
  assert.deepEqual(fs.readdirSync(path.dirname(resources.pocketDirectory)), ['pocket-tts']);
});

test('a failed Pocket preparation reports the error and cleans unpublished files', async t => {
  const { resources, settings, processes } = fixture(t);
  processes.run = async (_command, args, line) => {
    const staging = args[args.indexOf('-Staging') + 1];
    fs.writeFileSync(path.join(staging, 'pocket-tts.exe'), 'test');
    line('error:Descarga interrumpida');
    throw new Error('Exit code 1');
  };
  await resources.installPocket();
  assert.equal(resources.task.running, false);
  assert.match(resources.error, /interrumpida/);
  assert.equal(resources.state().pocketInstalled, false);
  assert.equal(settings.read().Engine, 'Windows');
  assert.deepEqual(fs.readdirSync(path.dirname(resources.pocketDirectory)), []);
});

// El chat de un LIVE solo se lee cuando el dueño de la sala demuestra que la
// cuenta es suya publicando el código en su propio chat.
function verifyFixture(t) {
  const { module, settings } = fixture(t);
  module.paused = true;
  settings.save({ ...defaults, Username: 'ana', Cooldown: 0, ReadAll: true, TikTokVerification: null });
  let onLine = null;
  const child = new EventEmitter();
  module.processes = { start: (_command, _args, line) => { onLine = line; return child; }, stop: async () => { child.emit('close', 0); }, run: async () => {} };
  module.connectorPython = () => 'fake-python';
  return { module, settings, line: value => onLine(JSON.stringify(value)) };
}

test('un LIVE sin verificar no entrega comentarios hasta que el dueño escribe el código', async t => {
  const { module, settings, line } = verifyFixture(t);
  const opened = module.connect();
  assert.equal(opened.verification.state, 'pending');
  assert.match(opened.verification.code, /^SB-[A-Z0-9]{6}$/);
  assert.equal(module.state().verified, false);

  line({ kind: 'status', text: 'Conectado al directo @ana (sala 7)', owner: 'ana', room: '7' });
  assert.equal(module.connected, false, 'Sin verificar no se da por conectado');
  line({ kind: 'comment', uniqueId: 'ana', user: 'ana', text: 'hola a todos' });
  line({ kind: 'comment', uniqueId: 'viewer', user: 'viewer', text: opened.verification.code });
  assert.equal(module.state().verified, false, 'El código de un espectador no verifica');
  assert.equal(module.queue.length, 0, 'Sin verificar no se lee el chat');

  line({ kind: 'comment', uniqueId: 'ana', user: 'ana', text: 'mi código es ' + opened.verification.code });
  assert.equal(module.state().verified, true);
  assert.equal(settings.read().TikTokVerification.uniqueId, 'ana');
  assert.equal(settings.read().TikTokVerification.method, 'chat-code');
  assert.equal(module.queue.length, 0, 'El comentario de verificación no se lee en voz alta');
  assert.equal(module.connected, true);

  line({ kind: 'comment', uniqueId: 'viewer', user: 'viewer', text: 'hola' });
  assert.equal(module.queue.length, 1);
  await module.disconnect();
});

test('una sala que no pertenece a la cuenta verificada se rechaza', async t => {
  const { module, line } = verifyFixture(t);
  module.connect();
  line({ kind: 'status', text: 'Conectado al directo @ana (sala 7)', owner: 'ana', room: '7' });
  line({ kind: 'comment', uniqueId: 'ana', user: 'ana', text: module.verification.code });
  assert.equal(module.state().verified, true);
  line({ kind: 'status', text: 'Conectado al directo @otra (sala 9)', owner: 'otra', room: '9' });
  assert.match(module.lastError, /no pertenece a la cuenta verificada/);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(module.bridge, null, 'Se cierra la conexión con la sala ajena');
});

test('el conector antiguo sin dueño de sala no permite verificar', async t => {
  const { module, line } = verifyFixture(t);
  module.connect();
  line({ kind: 'status', text: 'Conectado al directo @ana (sala 7)' });
  assert.equal(module.verification.state, 'error');
  assert.match(module.verification.message, /Actualiza el conector/);
  assert.equal(module.connected, false);
  await module.disconnect();
});

test('si el conector se cierra durante la verificación el aviso no desaparece', async t => {
  const { module, settings } = fixture(t);
  module.paused = true;
  settings.save({ ...defaults, Username: 'ana', TikTokVerification: null });
  const child = new EventEmitter();
  module.processes = { start: () => child, stop: async () => { child.emit('close', 0); }, run: async () => {} };
  module.connectorPython = () => 'fake-python';
  module.connect();
  assert.equal(module.verification.state, 'pending');
  child.emit('close', 1);
  assert.equal(module.verification.state, 'error', 'el aviso sigue visible con el motivo');
  assert.ok(module.verification.message.length > 0);
  assert.equal(module.state().verified, false);
  await module.cancelVerification();
  assert.equal(module.verification, null);
});


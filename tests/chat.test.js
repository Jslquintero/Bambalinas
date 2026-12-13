import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createChatModule } from '../modules/chat/index.js';
import {
  chatColorForUser,
  chatLaneWait,
  chatOutputPath,
  chatPalette,
  cleanChatEvent,
  defaultChat,
  migrateChat,
  normalizeHiddenUsers,
  validateChat,
} from '../modules/chat/config.js';

function scratch(t) {
  const dataDir = fs.mkdtempSync(path.resolve('tests/scratch-chat-'));
  t.after(() => {
    for (const name of fs.readdirSync(dataDir)) fs.rmSync(path.join(dataDir, name), { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  return dataDir;
}

test('chat configuration validates platform, direction, colors and screen area', () => {
  assert.deepEqual(validateChat(structuredClone(defaultChat)), defaultChat);
  assert.deepEqual(migrateChat({ ...defaultChat, schemaVersion: 0 }), defaultChat);
  assert.equal(validateChat({ ...defaultChat, platform: 'twitch' }).platform, 'twitch');
  assert.throws(() => validateChat({ ...defaultChat, platform: 'youtube' }));
  assert.throws(() => validateChat({ ...defaultChat, direction: 'up' }));
  assert.throws(() => validateChat({ ...defaultChat, fontFamily: 'comic-sans' }));
  assert.equal(validateChat({ ...defaultChat, fontFamily: 'google:' + 'a'.repeat(24) }).fontFamily, 'google:' + 'a'.repeat(24));
  assert.throws(() => validateChat({ ...defaultChat, charLimit: 0 }));
  assert.throws(() => validateChat({ ...defaultChat, speed: 2 }));
  assert.throws(() => validateChat({ ...defaultChat, fontSize: 5 }));
  assert.throws(() => validateChat({ ...defaultChat, outlineWidth: 9 }));
  assert.equal(validateChat({ ...defaultChat, lanes: 1 }).lanes, 1);
  assert.throws(() => validateChat({ ...defaultChat, lanes: 21 }));
  assert.throws(() => validateChat({ ...defaultChat, areaTop: 60, areaHeight: 50 }));
  assert.throws(() => validateChat({ ...defaultChat, color: 'white' }));
  assert.throws(() => validateChat({ ...defaultChat, outline: '#fff' }));
  assert.equal(chatOutputPath, '/?chat-output=1#tiktok.studio');
});

test('chat spacing leaves room for the widest message in the same row', () => {
  const duration = 9000;
  const viewport = 1280;
  const narrow = chatLaneWait(200, 0, duration, viewport);
  assert.equal(chatLaneWait(200, 200, duration, viewport), narrow);
  assert.ok(chatLaneWait(800, 200, duration, viewport) > narrow, 'un mensaje ancho necesita más espera aunque el anterior sea estrecho');
  assert.equal(chatLaneWait(0, 0, duration, viewport), 750);
});

test('chat single-row schedule never overlaps consecutive messages', () => {
  const duration = 9000;
  const viewport = 1280;
  const widths = [320, 900, 140, 700, 1100, 220];
  let previous = null;
  let now = 0;
  for (const width of widths) {
    if (previous) now += chatLaneWait(width, previous.width, duration, viewport);
    const current = { width, speed: (viewport + width) / duration, start: now };
    if (previous) {
      for (let t = current.start; t <= previous.start + duration; t += 10) {
        const previousRight = viewport - previous.speed * (t - previous.start) + previous.width;
        const currentLeft = viewport - current.speed * (t - current.start);
        assert.ok(currentLeft >= previousRight - 0.01, 'los mensajes se solapan a los ' + t + ' ms');
      }
    }
    previous = current;
  }
});

test('hidden users are normalized and deduplicated', () => {
  assert.deepEqual(normalizeHiddenUsers(['@Nightbot', ' moobot ', 'NIGHTBOT', '']), ['nightbot', 'moobot']);
  assert.deepEqual(normalizeHiddenUsers('Nightbot, Moobot\nStreamElements'), ['nightbot', 'moobot', 'streamelements']);
  assert.deepEqual(validateChat({ ...defaultChat, hiddenUsers: '@Bot' }).hiddenUsers, ['bot']);
});

test('chat cleans untrusted comments and filters by platform, length, commands and users', () => {
  const base = { kind: 'comment', user: '  Ana  ', text: '  hola\n\nmundo  ', messageId: 'm1' };
  const cleaned = cleanChatEvent(base, defaultChat);
  assert.equal(cleaned.user, 'Ana');
  assert.equal(cleaned.text, 'hola mundo');
  assert.equal(cleaned.platform, 'tiktok');
  assert.ok(cleaned.createdAt > 0);
  assert.equal(cleanChatEvent({ ...base, platform: 'twitch' }, defaultChat), null);
  assert.equal(cleanChatEvent({ ...base, platform: 'twitch' }, { ...defaultChat, platform: 'twitch' }).platform, 'twitch');
  assert.equal(cleanChatEvent({ kind: 'gift', user: 'Ana', text: 'x' }, defaultChat), null);
  assert.equal(cleanChatEvent({ ...base, text: '   ' }, defaultChat), null);
  assert.equal(cleanChatEvent({ ...base, text: 'x'.repeat(defaultChat.charLimit + 1) }, defaultChat), null);
  assert.equal(cleanChatEvent({ ...base, text: '!comando' }, defaultChat), null);
  assert.equal(cleanChatEvent({ ...base, text: '!comando' }, { ...defaultChat, hideCommands: false }).text, '!comando');
  assert.equal(cleanChatEvent({ ...base, user: 'Nightbot' }, { ...defaultChat, hiddenUsers: ['@nightbot'] }), null);
  assert.equal(cleanChatEvent({ ...base, text: 'hola' }, { ...defaultChat, charLimit: 3 }), null);
  assert.equal(cleanChatEvent({ ...base, text: 'hola' }, { ...defaultChat, charLimit: 4 }).text, 'hola');
});

test('chat colors are stable and always come from the palette', () => {
  const first = chatColorForUser('Ana');
  assert.equal(chatColorForUser('Ana'), first);
  assert.ok(chatPalette.includes(first));
  assert.ok(chatPalette.includes(chatColorForUser('Mika')));
  assert.ok(chatPalette.includes(chatColorForUser('')));
});

test('chat module deduplicates, caps the buffer, clears and persists configuration', t => {
  const dataDir = scratch(t);
  let changes = 0;
  const module = createChatModule({ dataDir, changed: () => { changes += 1; }, log() {} });
  t.after(() => module.close());

  let id = 0;
  const send = (extra = {}) => module.receive({
    kind: 'comment',
    user: 'Ana',
    text: 'Hola',
    messageId: 'm-' + (++id),
    ...extra,
  });

  assert.equal(send(), true);
  assert.equal(module.state().comments.length, 1);
  assert.equal(send({ messageId: 'm-' + id }), false);
  assert.equal(module.receive({ kind: 'comment', user: 'Ana', text: 'Hola', messageId: 'otra', platform: 'twitch' }), false);

  for (let index = 0; index < 150; index++) send();
  assert.ok(module.state().comments.length <= 60);
  assert.ok(module.output().comments.length <= 60);

  assert.equal(module.test(), true);
  assert.ok(module.state().comments.at(-1).id.startsWith('test-'));

  module.clear();
  assert.equal(module.state().comments.length, 0);

  const next = { ...defaultChat, platform: 'twitch', charLimit: 40, hiddenUsers: ['@bot'] };
  module.save(next);
  assert.equal(module.state().config.platform, 'twitch');
  assert.equal(module.state().comments.length, 0);
  assert.equal(module.receive({ kind: 'comment', platform: 'tiktok', user: 'Ana', text: 'Hola', messageId: 'tt-1' }), false);
  assert.equal(module.receive({ kind: 'comment', platform: 'twitch', user: 'Ana', text: 'Hola', messageId: 'tw-1' }), true);
  assert.ok(changes > 0);

  const restored = createChatModule({ dataDir, changed: () => {}, log() {} });
  assert.equal(restored.state().config.platform, 'twitch');
  assert.equal(restored.state().config.charLimit, 40);
  assert.deepEqual(restored.state().config.hiddenUsers, ['bot']);
  restored.close();
});

test('chat module ignores comments while disabled but still allows test samples', t => {
  const dataDir = scratch(t);
  const module = createChatModule({ dataDir, changed: () => {}, log() {} });
  t.after(() => module.close());

  module.save({ ...defaultChat, enabled: false });
  assert.equal(module.receive({ kind: 'comment', user: 'Ana', text: 'Hola', messageId: 'a' }), false);
  assert.equal(module.test(), true);
  assert.equal(module.state().comments.length, 1);
});

test('chat filters comments with the shared blocked words list', t => {
  const dataDir = scratch(t);
  let blocked = ['tonto'];
  const module = createChatModule({
    dataDir,
    settings: { read: () => ({ Blocked: blocked }) },
    changed: () => {},
    log() {},
  });
  t.after(() => module.close());
  const send = (text, messageId) => module.receive({ kind: 'comment', user: 'Ana', text, messageId });

  assert.deepEqual(module.state().blocked, ['tonto']);
  assert.equal(send('eres tonto', 'b1'), false);
  assert.equal(send('tontos', 'b2'), true, 'solo coinciden palabras completas');
  assert.equal(send('TONTÓ', 'b3'), false, 'ignora mayúsculas y tildes');
  blocked = [];
  assert.equal(send('eres tonto', 'b4'), true, 'lee la lista compartida en cada comentario');
  assert.deepEqual(module.state().blocked, []);
});

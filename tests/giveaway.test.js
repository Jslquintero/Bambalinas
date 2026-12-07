import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createGiveawayModule } from '../modules/giveaway/index.js';
import { defaultGiveaway, validateGiveaway } from '../modules/giveaway/config.js';

function scratch(t) {
  const dataDir = fs.mkdtempSync(path.resolve('tests/scratch-giveaway-'));
  t.after(() => {
    for (const name of fs.readdirSync(dataDir)) {
      const target = path.join(dataDir, name);
      if (fs.statSync(target).isDirectory()) fs.rmSync(target, { recursive: true });
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  return dataDir;
}

function fixture(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  const dataDir = scratch(t);
  const module = createGiveawayModule({
    dataDir,
    changed() {},
    log() {},
    random: () => 0,
    ...options,
  });
  t.after(() => module.close());
  return { module, dataDir };
}

test('giveaway configuration validates winners, substitutes, participants and prizes', () => {
  assert.deepEqual(validateGiveaway(defaultGiveaway), defaultGiveaway);
  const custom = {
    ...defaultGiveaway,
    title: 'SORTEO DE LA COMUNIDAD',
    winnerCount: 2,
    substituteCount: 3,
    participants: ['Ana', ' Luis ', 'ana', 'Marta'],
    prizes: ['Teclado', 'Sorpresa'],
  };
  const validated = validateGiveaway(custom);
  assert.deepEqual(validated.participants.map(person => person.name), ['Ana', 'Luis', 'Marta']);
  assert.deepEqual(validated.participants.map(person => person.id), ['manual:ana', 'manual:luis', 'manual:marta']);
  assert.ok(validated.participants.every(person => person.platform === 'manual' && person.avatar === ''));
  assert.deepEqual(validated.prizes, ['Teclado', 'Sorpresa']);
  assert.equal(validated.winnerCount, 2);
  assert.equal(validated.substituteCount, 3);
  assert.throws(() => validateGiveaway({ ...custom, winnerCount: 0 }));
  assert.throws(() => validateGiveaway({ ...custom, winnerCount: 21 }));
  assert.throws(() => validateGiveaway({ ...custom, substituteCount: -1 }));
  assert.throws(() => validateGiveaway({ ...custom, substituteCount: 21 }));
  assert.throws(() => validateGiveaway({ ...custom, duration: 1 }));
  assert.throws(() => validateGiveaway({ ...custom, resultDuration: 121 }));
  assert.throws(() => validateGiveaway({ ...custom, title: '   ' }));
  assert.throws(() => validateGiveaway({ ...custom, position: 'middle' }));
  assert.throws(() => validateGiveaway({ ...custom, accent: 'orange' }));
  assert.throws(() => validateGiveaway({ ...custom, previewInOutput: 'sí' }));
  assert.throws(() => validateGiveaway({ ...custom, participants: 'Ana' }));
  assert.throws(() => validateGiveaway({ ...custom, participants: ['x'.repeat(61)] }));
  assert.throws(() => validateGiveaway({ ...custom, prizes: 'Teclado' }));
  assert.throws(() => validateGiveaway({ ...custom, prizes: ['x'.repeat(81)] }));
  assert.throws(() => validateGiveaway({ ...custom, textEffect: 'hologram' }));
  assert.deepEqual(validateGiveaway({ ...custom, participants: ['', '  '] }).participants, []);
});

test('giveaway draws unique winners and substitutes and never repeats a participant', (t) => {
  const { module } = fixture(t);
  module.save({ ...defaultGiveaway, winnerCount: 2, substituteCount: 1, duration: 4, resultDuration: 0, participants: ['Ana', 'Luis', 'Marta'], prizes: ['Principal', 'Sorpresa'] });
  assert.equal(module.state().eligible, 3);
  module.draw();
  const spinning = module.state();
  assert.equal(spinning.phase, 'spinning');
  assert.deepEqual(spinning.winners.map(person => person.name), ['Luis', 'Marta']);
  assert.deepEqual(spinning.winners.map(person => person.prize), ['Principal', 'Sorpresa']);
  assert.deepEqual(spinning.substitutes.map(person => person.name), ['Ana']);
  assert.equal(spinning.eligible, 0);
  t.mock.timers.tick(4000);
  const result = module.state();
  assert.equal(result.phase, 'result');
  assert.deepEqual(result.winners.map(person => person.name), ['Luis', 'Marta']);
  assert.equal(result.result.winners[0].name, 'Luis');
  assert.throws(() => module.draw(), /suficientes participantes/i);
});

test('giveaway auto-selects active viewers with their photo and name', async (t) => {
  let viewers = [
    { id: 'tiktok:1', name: 'Ana', avatar: 'https://cdn.example/ana.jpg', platform: 'tiktok', lastSeen: 9000 },
    { id: 'tiktok:4', name: 'Ana', avatar: 'https://cdn.example/ana-2.jpg', platform: 'tiktok', lastSeen: 9000 },
    { id: 'twitch:9', name: 'ANA', avatar: 'https://cdn.example/ana-twitch.jpg', platform: 'twitch', lastSeen: 9000 },
    { id: 'twitch:2', name: 'Luis', avatar: 'https://cdn.example/luis.jpg', platform: 'twitch', lastSeen: 8000 },
    { id: 'tiktok:3', name: 'Marta', avatar: '', platform: 'tiktok', lastSeen: 7000 },
  ];
  const { module } = fixture(t, { activeViewers: () => viewers });
  module.save({ ...defaultGiveaway, winnerCount: 2, substituteCount: 1, duration: 4, resultDuration: 0, prizes: ['Principal', 'Sorpresa'] });
  const selected = await module.autoParticipants();
  assert.equal(selected.count, 3, 'The duplicate TikTok name is removed');
  assert.deepEqual(selected.participants.map(person => person.name), ['Ana', 'Luis', 'Marta']);
  assert.equal(selected.participants[0].avatar, 'https://cdn.example/ana.jpg');
  assert.equal(selected.participants[1].platform, 'twitch');
  module.draw();
  const state = module.state();
  assert.deepEqual(state.winners.map(person => person.name), ['Luis', 'Marta']);
  assert.equal(state.winners[0].avatar, 'https://cdn.example/luis.jpg');
  assert.equal(state.winners[0].platform, 'twitch');
  assert.equal(state.substitutes[0].name, 'Ana');
  assert.equal(state.substitutes[0].avatar, 'https://cdn.example/ana.jpg');
  viewers = [];
  await assert.rejects(() => module.autoParticipants(), /No hay viewers activos/i);
});

test('giveaway replaces a disqualified winner with the next substitute without drawing again', (t) => {
  const { module } = fixture(t);
  module.save({ ...defaultGiveaway, winnerCount: 1, substituteCount: 2, duration: 4, resultDuration: 0, participants: ['Ana', 'Luis', 'Marta', 'Diego'], prizes: ['Principal'] });
  module.draw();
  assert.throws(() => module.promote(0), /Espera a que termine el sorteo/i);
  t.mock.timers.tick(4000);
  const before = module.state();
  assert.equal(before.winners[0].name, 'Luis');
  assert.deepEqual(before.substitutes.map(person => person.name), ['Marta', 'Diego']);
  module.promote(0);
  const after = module.state();
  assert.equal(after.winners[0].name, 'Marta');
  assert.equal(after.winners[0].prize, 'Principal');
  assert.deepEqual(after.substitutes.map(person => person.name), ['Diego']);
  assert.throws(() => module.promote(5), /ganador válido/i);
  assert.throws(() => module.promote(1), /ganador válido/i);
});

test('giveaway reset makes every participant eligible again', (t) => {
  const { module } = fixture(t);
  module.save({ ...defaultGiveaway, winnerCount: 2, substituteCount: 0, duration: 4, resultDuration: 0, participants: ['Ana', 'Luis', 'Marta'], prizes: ['Principal'] });
  module.draw();
  assert.equal(module.state().eligible, 1);
  module.reset();
  const state = module.state();
  assert.equal(state.phase, 'idle');
  assert.deepEqual(state.winners, []);
  assert.deepEqual(state.substitutes, []);
  assert.equal(state.eligible, 3);
});

test('giveaway rejects draws without enough participants or when disabled', (t) => {
  const { module } = fixture(t);
  module.save({ ...defaultGiveaway, winnerCount: 2, substituteCount: 0, participants: ['Ana'], prizes: ['Principal'] });
  assert.throws(() => module.draw(), /suficientes participantes/i);
  module.save({ ...defaultGiveaway, enabled: false, participants: ['Ana', 'Luis'], prizes: ['Principal'] });
  assert.throws(() => module.draw(), /Activa el sorteo/i);
});

test('giveaway persists the result and can be cleared', (t) => {
  const { module, dataDir } = fixture(t);
  module.save({ ...defaultGiveaway, winnerCount: 1, substituteCount: 0, duration: 4, resultDuration: 0, participants: ['Ana', 'Luis'], prizes: ['Principal'] });
  module.draw();
  t.mock.timers.tick(4000);
  assert.equal(module.state().phase, 'result');
  module.close();
  const reopened = createGiveawayModule({ dataDir, changed() {}, log() {}, random: () => 0 });
  t.after(() => reopened.close());
  assert.equal(reopened.state().phase, 'result');
  assert.equal(reopened.state().winners[0].name, 'Luis');
  reopened.clearResult();
  assert.equal(reopened.state().phase, 'idle');
  assert.equal(reopened.state().lastResult.winners[0].name, 'Luis');
});

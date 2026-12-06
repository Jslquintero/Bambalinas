import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createWheelModule } from '../modules/wheel/index.js';
import { defaultWheel, validateWheel, wheelSampleItems } from '../modules/wheel/config.js';

function scratch(t) {
  const dataDir = fs.mkdtempSync(path.resolve('tests/scratch-wheel-'));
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
  let balance = options.balance ?? 100;
  const charges = [], denied = [];
  const module = createWheelModule({
    dataDir,
    changed() {},
    log() {},
    random: () => 1,
    charge: (event, cost, label) => {
      charges.push({ userId: event.userId, cost, label });
      if (balance < cost) return { ok: false, balance, missing: cost - balance, message: 'Sin saldo' };
      balance -= cost;
      return { ok: true, balance };
    },
    deny: (event, message) => denied.push(message),
    ...options,
  });
  t.after(() => module.close());
  return { module, dataDir, charges, denied, balance: () => balance };
}

test('wheel configuration validates commands, challenges, timings and sound', () => {
  assert.deepEqual(validateWheel(defaultWheel), defaultWheel);
  const custom = {
    ...defaultWheel,
    command: '!reto',
    cost: 0,
    duration: 8,
    resultDuration: 0,
    soundEnabled: false,
    soundVolume: 35,
    position: 'bottom-left',
    items: [...wheelSampleItems.slice(0, 2)],
  };
  assert.deepEqual(validateWheel(custom), custom);
  assert.throws(() => validateWheel({ ...custom, command: 'rueda' }));
  assert.throws(() => validateWheel({ ...custom, command: '!rueda ahora' }));
  assert.throws(() => validateWheel({ ...custom, cost: -1 }));
  assert.throws(() => validateWheel({ ...custom, duration: 1 }));
  assert.throws(() => validateWheel({ ...custom, resultDuration: 121 }));
  assert.throws(() => validateWheel({ ...custom, soundVolume: 101 }));
  assert.throws(() => validateWheel({ ...custom, width: 100 }));
  assert.throws(() => validateWheel({ ...custom, position: 'middle' }));
  assert.throws(() => validateWheel({ ...custom, accent: 'violet' }));
  assert.throws(() => validateWheel({ ...custom, customCss: '.wheel-board {' }));
  assert.throws(() => validateWheel({ ...custom, textEffect: 'hologram' }));
  assert.throws(() => validateWheel({ ...custom, enabled: true, items: [wheelSampleItems[0]] }));
  assert.throws(() => validateWheel({ ...custom, items: [wheelSampleItems[0], { ...wheelSampleItems[0] }] }));
  assert.throws(() => validateWheel({ ...custom, items: [{ id: 'a', text: '   ' }, { id: 'b', text: 'Válido' }] }));
  assert.deepEqual(validateWheel({ ...custom, enabled: false, items: [] }).items, []);
  assert.deepEqual(validateWheel({ ...custom, twitch: { enabled: false, reward: '' } }).twitch, { enabled: false, reward: '' });
  assert.deepEqual(validateWheel({ ...custom, twitch: { enabled: true, reward: 'Girar la rueda' } }).twitch, { enabled: true, reward: 'Girar la rueda' });
  assert.deepEqual(validateWheel({ ...custom, twitch: { enabled: true, reward: '   ' } }).twitch, { enabled: true, reward: '' });
  assert.throws(() => validateWheel({ ...custom, twitch: { enabled: true, reward: 'x'.repeat(101) } }));
  assert.throws(() => validateWheel({ ...custom, twitch: { enabled: 'sí' } }));
});

test('wheel charges points, spins once and reveals the selected challenge before hiding', (t) => {
  const { module, charges, denied, balance } = fixture(t);
  module.save({ ...defaultWheel, cost: 20, duration: 4, resultDuration: 6, command: '!rueda' });
  assert.equal(module.matchesCommand({ kind: 'comment', text: '!OTRA' }), false);
  assert.equal(module.matchesCommand({ kind: 'comment', text: '!rueda' }), true);
  const event = { kind: 'comment', userId: '1', user: 'Ana', text: '!rueda', messageId: 'm1' };
  assert.equal(module.receive(event, 'canal'), true);
  assert.equal(charges.length, 1);
  assert.deepEqual(charges[0], { userId: '1', cost: 20, label: 'La rueda' });
  assert.equal(balance(), 80);
  assert.equal(module.state().phase, 'spinning');
  assert.equal(module.state().chosenText, wheelSampleItems[1].text);
  assert.equal(module.receive(event, 'canal'), true);
  assert.equal(charges.length, 1, 'The same chat message never charges twice');
  t.mock.timers.tick(4000);
  assert.equal(module.state().phase, 'result');
  assert.equal(module.output().chosenText, wheelSampleItems[1].text);
  t.mock.timers.tick(6000);
  assert.equal(module.state().phase, 'idle');
  assert.equal(module.state().lastResult.text, wheelSampleItems[1].text);
  assert.equal(denied.length, 0);
});

test('wheel rejects a second spin while busy', (t) => {
  const { module, charges, denied } = fixture(t, { balance: 100 });
  module.save({ ...defaultWheel, cost: 30, duration: 4, resultDuration: 0 });
  module.receive({ kind: 'comment', userId: '1', user: 'Ana', text: '!rueda', messageId: 'a' }, 'canal');
  assert.equal(module.receive({ kind: 'comment', userId: '2', user: 'Luis', text: '!rueda', messageId: 'b' }, 'canal'), true);
  assert.equal(module.state().phase, 'spinning');
  assert.equal(charges.length, 1);
  assert.match(denied.at(-1), /ya está girando/i);
  t.mock.timers.tick(4000);
  assert.equal(module.state().phase, 'result');
  module.clearResult();
  assert.equal(module.state().phase, 'idle');
});

test('wheel spins from a Twitch channel points redemption without charging internal points', (t) => {
  const { module, charges, denied } = fixture(t);
  module.save({ ...defaultWheel, cost: 30, duration: 4, resultDuration: 0, twitch: { enabled: true, reward: 'Girar la rueda' } });
  assert.equal(module.matchesRedemption({ kind: 'comment' }), false);
  assert.equal(module.matchesRedemption({ kind: 'redeem', rewardTitle: 'Otra recompensa' }), false);
  const event = { platform: 'twitch', kind: 'redeem', redemptionId: 'red-1', rewardId: 'rw-1', rewardTitle: 'girar la RUEDA', user: 'Ana', userId: '7' };
  assert.equal(module.matchesRedemption(event), true);
  assert.equal(module.receiveTwitch(event, '@canal'), 'fulfilled');
  assert.equal(charges.length, 0, 'Twitch already charged its channel points');
  assert.equal(module.state().phase, 'spinning');
  assert.equal(module.state().user, 'Ana');
  assert.equal(module.receiveTwitch(event, 'canal'), 'duplicate', 'A repeated EventSub delivery never spins twice');
  assert.equal(module.receiveTwitch({ ...event, redemptionId: 'red-2' }, 'canal'), 'canceled');
  assert.match(denied.at(-1), /reembolsado/i);
  assert.equal(module.state().phase, 'spinning');
  assert.equal(module.output().chosenText, wheelSampleItems[1].text);
  assert.equal(module.receiveTwitch({ ...event, redemptionId: 'red-3', rewardTitle: 'Otra' }, 'canal'), false);
  module.clearResult();
  module.save({ ...defaultWheel, twitch: { enabled: false, reward: 'Girar la rueda' } });
  assert.equal(module.receiveTwitch(event, 'canal'), false, 'The Twitch source is disabled');
});

test('wheel does not spin without enough points', (t) => {
  const { module, denied } = fixture(t, { balance: 10 });
  module.save({ ...defaultWheel, cost: 30, duration: 4, resultDuration: 0 });
  assert.equal(module.receive({ kind: 'comment', userId: '3', user: 'Eva', text: '!rueda', messageId: 'c' }, 'canal'), true);
  assert.equal(module.state().phase, 'idle', 'A denied charge never starts the spin');
  assert.equal(denied.length, 0, 'The points module is responsible for the denial banner');
});

test('wheel manual spin ignores the point charge, persists and can be cleared', (t) => {
  const { module, dataDir, charges } = fixture(t);
  module.save({ ...defaultWheel, cost: 99, duration: 4, resultDuration: 0 });
  module.spinManual({ user: 'Streamer' });
  assert.equal(charges.length, 0);
  assert.equal(module.state().phase, 'spinning');
  assert.equal(module.state().user, 'Streamer');
  t.mock.timers.tick(4000);
  assert.equal(module.state().phase, 'result');
  module.close();
  const reopened = createWheelModule({ dataDir, changed() {}, log() {} });
  t.after(() => reopened.close());
  assert.equal(reopened.state().phase, 'result');
  assert.equal(reopened.state().chosenText, wheelSampleItems[1].text);
  reopened.clearResult();
  assert.equal(reopened.state().phase, 'idle');
  assert.equal(reopened.state().lastResult.text, wheelSampleItems[1].text);
});

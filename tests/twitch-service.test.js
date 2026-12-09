import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TwitchService, mapTwitchEvent } from '../backend/twitch-service.js';

function service({ clientId = 'a'.repeat(30), session = null, ...options } = {}) {
  const settings = { read: () => ({ Platforms: ['tiktok', 'twitch'], TwitchChannel: 'micanal' }) };
  const secrets = {
    state: () => ({ clientId, configured: Boolean(clientId), error: '' }),
    sessionState: () => session,
    saveSession() {},
    clearSession() {},
  };
  return new TwitchService({ settings, secrets, ...options });
}

test('Twitch service exposes configuration and connection state to modules', () => {
  const twitch = service();
  assert.deepEqual(twitch.state(), {
    clientId: 'a'.repeat(30),
    configured: true,
    error: '',
    channel: 'micanal',
    platforms: ['tiktok', 'twitch'],
    connected: false,
    connecting: false,
    live: false,
    liveStartedAt: 0,
    user: '',
    login: '',
    expiresAt: 0,
    eventTypes: [],
    chat: { subscribed: false, count: 0, last: null },
  });
  assert.equal(twitch.channel(), 'micanal');
  assert.deepEqual(twitch.platforms(), ['tiktok', 'twitch']);
  assert.equal(twitch.isConnected(), false);
  assert.equal(twitch.disconnect(), false);
  assert.equal(typeof twitch.onEvent(() => {}), 'function');
});

test('Twitch events map to the shared alert vocabulary', () => {
  assert.deepEqual(mapTwitchEvent('channel.follow', { user_id: '1', user_name: 'Ana', user_login: 'ana' }), {
    platform: 'twitch', kind: 'follow', userId: '1', user: 'Ana',
  });
  assert.deepEqual(mapTwitchEvent('channel.subscribe', { user_id: '2', user_name: 'Luis', tier: '2000', is_gift: false }), {
    platform: 'twitch', kind: 'sub', subKind: 'subscribe', isGift: false, tier: '2000', userId: '2', user: 'Luis',
  });
  assert.deepEqual(mapTwitchEvent('channel.subscription.gift', { user_id: '3', user_name: 'Sofía', tier: '1000', total: 5 }), {
    platform: 'twitch', kind: 'sub', subKind: 'gift', bulk: true, count: 5, tier: '1000', userId: '3', user: 'Sofía',
  });
  assert.deepEqual(mapTwitchEvent('channel.subscription.message', { user_id: '4', user_name: 'José', tier: '1000', cumulative_months: 9 }), {
    platform: 'twitch', kind: 'sub', subKind: 'resub', months: 9, tier: '1000', userId: '4', user: 'José',
  });
  assert.deepEqual(mapTwitchEvent('channel.cheer', { user_id: '5', user_name: 'María', bits: 250 }), {
    platform: 'twitch', kind: 'gift', gift: 'Bits', count: 250, bits: 250, userId: '5', user: 'María',
  });
  assert.deepEqual(mapTwitchEvent('channel.cheer', { is_anonymous: true, bits: 50 }), {
    platform: 'twitch', kind: 'gift', gift: 'Bits', count: 50, bits: 50, userId: 'anonymous', user: 'Anónimo',
  });
  assert.deepEqual(mapTwitchEvent('channel.channel_points_custom_reward_redemption.add', {
    id: 'red-1', user_id: '6', user_name: 'Pedro', user_input: 'hola',
    reward: { id: 'rw-1', title: 'Girar la rueda', cost: 500 },
  }), {
    platform: 'twitch', kind: 'redeem', redemptionId: 'red-1', rewardId: 'rw-1', rewardTitle: 'Girar la rueda', cost: 500, input: 'hola', userId: '6', user: 'Pedro',
  });
  assert.deepEqual(mapTwitchEvent('channel.chat.message', {
    message_id: 'msg-1', chatter_user_id: '7', chatter_user_name: 'Lucía',
    message: { text: '!puntos' },
  }), {
    platform: 'twitch', kind: 'comment', messageId: 'msg-1', userId: '7', user: 'Lucía', text: '!puntos',
  });
  assert.deepEqual(mapTwitchEvent('stream.online', { id: 'stream-9', broadcaster_user_id: '9', broadcaster_user_login: 'micanal' }), {
    platform: 'twitch', kind: 'stream', live: true, streamId: 'stream-9', userId: '9', user: 'micanal',
  });
  assert.deepEqual(mapTwitchEvent('stream.offline', { broadcaster_user_id: '9', broadcaster_user_login: 'micanal' }), {
    platform: 'twitch', kind: 'stream', live: false, userId: '9', user: 'micanal',
  });
  assert.equal(mapTwitchEvent('channel.raid', { user_name: 'Alguien' }), null);
});

test('connecting requires a saved Client ID, a local origin and starts the PKCE flow', async () => {
  const missing = service({ clientId: '' });
  await assert.rejects(missing.connect('http://127.0.0.1:17900'), /Guarda primero el Client ID/);
  const twitch = service();
  await assert.rejects(twitch.connect('http://192.168.1.10:17900'), /127\.0\.0\.1/);
  const result = await twitch.connect('http://127.0.0.1:17900');
  assert.match(result.authorizationUrl, /^https:\/\/id\.twitch\.tv\/oauth2\/authorize\?/);
  assert.match(result.authorizationUrl, /code_challenge_method=S256/);
  assert.match(result.authorizationUrl, /redirect_uri=http%3A%2F%2Flocalhost%3A17900%2Fapi%2Ftwitch%2Fcallback/);
  assert.match(result.authorizationUrl, /scope=[^&]*moderator%3Aread%3Afollowers/);
  assert.match(result.authorizationUrl, /channel%3Aread%3Aredemptions/);
  assert.match(result.authorizationUrl, /channel%3Amanage%3Aredemptions/);
  assert.match(result.authorizationUrl, /user%3Aread%3Achat/);
  assert.match(result.authorizationUrl, /user%3Awrite%3Achat/);
  const local = await service().connect('http://localhost:17900');
  assert.match(local.authorizationUrl, /redirect_uri=http%3A%2F%2Flocalhost%3A17900%2Fapi%2Ftwitch%2Fcallback/);
});

test('chat subscriptions use the broadcaster as the reading user', async () => {
  const calls = [];
  const twitch = service({
    session: { accessToken: 'token', refreshToken: 'refresh', expiresAt: Date.now() + 600000, user: { id: '9', login: 'micanal' } },
    fetch: async (url, options) => {
      calls.push({ url: String(url), body: options?.body ? JSON.parse(options.body) : null });
      return { ok: true, status: 202, json: async () => ({}) };
    },
  });
  twitch.sessionId = 'session-1';
  await twitch.subscribeAll();
  const chat = calls.find(call => call.body?.type === 'channel.chat.message');
  assert.deepEqual(chat.body.condition, { broadcaster_user_id: '9', user_id: '9' });
  const follow = calls.find(call => call.body?.type === 'channel.follow');
  assert.deepEqual(follow.body.condition, { broadcaster_user_id: '9', moderator_id: '9' });
  assert.ok(calls.some(call => call.body?.type === 'channel.channel_points_custom_reward_redemption.add'));
});

test('Twitch chat replies use the broadcaster token', async () => {
  const calls = [];
  const twitch = service({
    session: { accessToken: 'token', refreshToken: 'refresh', expiresAt: Date.now() + 600000, user: { id: '9', login: 'micanal' } },
    fetch: async (url, options) => {
      calls.push({ url: String(url), body: JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => ({}) };
    },
  });
  assert.equal(await twitch.sendChat('  Hola chat  '), true);
  assert.match(calls[0].url, /\/chat\/messages$/);
  assert.deepEqual(calls[0].body, { broadcaster_id: '9', sender_id: '9', message: 'Hola chat' });
  assert.equal(await twitch.sendChat(''), false);
});

test('Twitch redemptions can be fulfilled or refunded with the broadcaster token', async () => {
  const calls = [];
  const twitch = service({
    session: { accessToken: 'token', refreshToken: 'refresh', expiresAt: Date.now() + 600000, user: { id: '9', login: 'micanal' } },
    fetch: async (url, options) => {
      calls.push({ url: String(url), options });
      return { ok: true, status: 204, json: async () => ({}) };
    },
  });
  assert.equal(await twitch.fulfillRedemption({ rewardId: 'rw-1', redemptionId: 'red-1' }), true);
  assert.equal(await twitch.cancelRedemption({ rewardId: 'rw-1', redemptionId: 'red-2' }), true);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /\/channel_points\/custom_rewards\/redemptions\?/);
  assert.match(calls[0].url, /broadcaster_id=9/);
  assert.match(calls[0].url, /reward_id=rw-1/);
  assert.equal(calls[0].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(calls[0].options.body), { status: 'FULFILLED' });
  assert.deepEqual(JSON.parse(calls[1].options.body), { status: 'CANCELED' });
  assert.equal(await twitch.cancelRedemption({}), false, 'A redemption without identifiers is ignored');
});

test('the Twitch callback rejects a forged or expired state', async () => {
  const twitch = service();
  await twitch.connect('http://127.0.0.1:17900');
  await assert.rejects(twitch.callback(new URLSearchParams({ state: 'forged', code: 'x' })), /inválida o vencida/);
});

test('a valid saved session reconnects without opening the authorization page', async () => {
  let opened = 0;
  const twitch = service({
    session: { accessToken: 'token', refreshToken: 'refresh', expiresAt: Date.now() + 600000, user: { id: '9', login: 'micanal', display_name: 'Mi Canal' } },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ data: [{ id: '9' }] }) }),
    WebSocket: class {
      constructor() { opened++; }
      addEventListener(type, listener) {
        if (type === 'message') setTimeout(() => listener({ data: JSON.stringify({ metadata: { message_type: 'session_welcome' }, payload: { session: { id: 'session-1' } } }) }), 0);
      }
      close() {}
    },
  });
  const result = await twitch.connect('http://127.0.0.1:17900');
  assert.equal(result.connected, true);
  assert.equal(opened, 1);
  assert.equal(twitch.state().user, 'Mi Canal');
  assert.equal(twitch.state().connected, true);
});

test('the live indicator follows stream events and the Helix stream query', async () => {
  let socket;
  const twitch = service({
    session: { accessToken: 'token', refreshToken: 'refresh', expiresAt: Date.now() + 600000, user: { id: '9', login: 'micanal', display_name: 'Mi Canal' } },
    fetch: async url => String(url).includes('/streams')
      ? { ok: true, status: 200, json: async () => ({ data: [{ id: 'stream-2', type: 'live', started_at: '2026-01-02T03:04:05Z' }] }) }
      : { ok: true, status: 200, json: async () => ({ data: [{ id: '9' }] }) },
    WebSocket: class {
      constructor() { this.listeners = {}; socket = this; }
      addEventListener(type, listener) { (this.listeners[type] ||= []).push(listener); }
      close() {}
    },
  });
  assert.equal(await twitch.checkLive(), true);
  assert.equal(twitch.state().live, true);
  assert.equal(twitch.state().liveStartedAt, Date.parse('2026-01-02T03:04:05Z'));

  const connecting = twitch.connect('http://127.0.0.1:17900');
  await new Promise(resolve => setTimeout(resolve, 0));
  const send = (type, payload) => {
    for (const listener of socket.listeners.message || []) listener({ data: JSON.stringify({ metadata: { message_type: type, message_id: 'msg-1' }, payload }) });
  };
  send('session_welcome', { session: { id: 's1' } });
  await connecting;
  await new Promise(resolve => setTimeout(resolve, 5));

  send('notification', { subscription: { type: 'stream.online' }, event: { id: 'stream-1', broadcaster_user_id: '9', broadcaster_user_login: 'micanal' } });
  assert.equal(twitch.state().live, true);
  assert.ok(twitch.state().liveStartedAt > 0);

  send('notification', { subscription: { type: 'stream.offline' }, event: { broadcaster_user_id: '9', broadcaster_user_login: 'micanal' } });
  assert.equal(twitch.state().live, false);
  assert.equal(twitch.state().liveStartedAt, 0);
});

test('Twitch viewer counts are polled while live and sent to Actividad', async () => {
  const emitted = [];
  const twitch = service({
    session: { accessToken: 'token', refreshToken: 'refresh', expiresAt: Date.now() + 600000, user: { id: '9', login: 'micanal' } },
    fetch: async url => String(url).includes('/streams')
      ? { ok: true, status: 200, json: async () => ({ data: [{ id: 'stream-1', type: 'live', viewer_count: 321 }] }) }
      : { ok: true, status: 200, json: async () => ({ data: [{ id: '9' }] }) },
  });
  twitch.onEvent(event => emitted.push(event));
  twitch.setLive(true, 'stream-1');
  try {
    assert.equal(await twitch.pollViewers(), true);
    assert.deepEqual(emitted.at(-1), { platform: 'twitch', kind: 'viewers', viewers: 321 });
    twitch.setLive(false);
  } finally {
    twitch.stopViewerPoll();
  }
  assert.equal(await twitch.pollViewers(), false, 'Sin directo no se consultan espectadores');
});

test('the streamer’s own chat messages reach the studio marked as self', async () => {
  let socket;
  const emitted = [];
  const twitch = service({
    session: { accessToken: 'token', refreshToken: 'refresh', expiresAt: Date.now() + 600000, user: { id: '9', login: 'micanal' } },
    fetch: async url => String(url).includes('/streams')
      ? { ok: true, status: 200, json: async () => ({ data: [] }) }
      : { ok: true, status: 200, json: async () => ({ data: [{ id: '9' }] }) },
    WebSocket: class {
      constructor() { this.listeners = {}; socket = this; }
      addEventListener(type, listener) { (this.listeners[type] ||= []).push(listener); }
      close() {}
    },
  });
  twitch.onEvent(event => emitted.push(event));
  const connecting = twitch.connect('http://127.0.0.1:17900');
  await new Promise(resolve => setTimeout(resolve, 0));
  const send = payload => {
    for (const listener of socket.listeners.message || []) listener({ data: JSON.stringify({ metadata: { message_type: 'notification', message_id: 'msg-1' }, payload }) });
  };
  for (const listener of socket.listeners.message || []) listener({ data: JSON.stringify({ metadata: { message_type: 'session_welcome' }, payload: { session: { id: 's1' } } }) });
  await connecting;
  await new Promise(resolve => setTimeout(resolve, 5));
  send({ subscription: { type: 'channel.chat.message' }, event: { message_id: 'c1', chatter_user_id: '9', chatter_user_name: 'Yo', message: { text: '!comandos' } } });
  send({ subscription: { type: 'channel.chat.message' }, event: { message_id: 'c2', chatter_user_id: '7', chatter_user_name: 'Luis', message: { text: 'hola' } } });
  assert.equal(emitted[0].self, true);
  assert.equal(emitted[0].text, '!comandos');
  assert.equal(emitted[1].self, undefined);
  assert.equal(emitted[1].text, 'hola');
  assert.equal(twitch.state().chat.subscribed, true);
  assert.equal(twitch.state().chat.count, 2);
  assert.equal(twitch.state().chat.last.user, 'Luis');
  assert.equal(twitch.state().chat.last.text, 'hola');
});

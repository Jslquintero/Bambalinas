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
    user: '',
    login: '',
    expiresAt: 0,
    eventTypes: [],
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
    platform: 'twitch', kind: 'sub', subKind: 'subscribe', tier: '2000', userId: '2', user: 'Luis',
  });
  assert.deepEqual(mapTwitchEvent('channel.subscription.gift', { user_id: '3', user_name: 'Sofía', tier: '1000', total: 5 }), {
    platform: 'twitch', kind: 'sub', subKind: 'gift', count: 5, tier: '1000', userId: '3', user: 'Sofía',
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
  assert.deepEqual(mapTwitchEvent('stream.online', { id: 'stream-9', broadcaster_user_id: '9', broadcaster_user_login: 'micanal' }), {
    platform: 'twitch', kind: 'stream', live: true, streamId: 'stream-9', userId: '9', user: 'micanal',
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
  assert.match(result.authorizationUrl, /redirect_uri=http%3A%2F%2F127\.0\.0\.1%3A17900%2Fapi%2Ftwitch%2Fcallback/);
  assert.match(result.authorizationUrl, /scope=[^&]*moderator%3Aread%3Afollowers/);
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

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TwitchService } from '../backend/twitch-service.js';

test('Twitch service exposes configuration and connection state to modules', () => {
  const settings = { read: () => ({ Platforms: ['tiktok', 'twitch'], TwitchChannel: 'micanal' }) };
  const secrets = { state: () => ({ clientId: 'a'.repeat(30), configured: true, error: '' }) };
  const twitch = new TwitchService({ settings, secrets });
  assert.deepEqual(twitch.state(), {
    clientId: 'a'.repeat(30),
    configured: true,
    error: '',
    channel: 'micanal',
    platforms: ['tiktok', 'twitch'],
    connected: false,
    connecting: false,
  });
  assert.equal(twitch.channel(), 'micanal');
  assert.deepEqual(twitch.platforms(), ['tiktok', 'twitch']);
  assert.equal(twitch.isConnected(), false);
  assert.throws(() => twitch.connect(), /todavía no está disponible/);
  assert.equal(twitch.disconnect(), false);
  assert.equal(typeof twitch.onEvent(() => {}), 'function');
});

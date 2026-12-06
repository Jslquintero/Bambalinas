import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TwitchSecrets } from '../backend/twitch-secrets.js';

const protection = {
  protect: value => Buffer.from(JSON.stringify(value)).toString('hex'),
  open: bytes => JSON.parse(Buffer.from(bytes.toString('utf8'), 'hex').toString('utf8')),
};

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stream-buddy-twitch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('Twitch Client ID is stored protected, reloaded and removed', t => {
  const dir = scratch(t);
  const file = path.join(dir, 'twitch-client.dpapi');
  const secrets = new TwitchSecrets({ dataDir: dir, protection });
  assert.deepEqual(secrets.state(), { clientId: '', configured: false, error: '' });
  secrets.save('a'.repeat(30));
  assert.equal(secrets.state().clientId, 'a'.repeat(30));
  assert.equal(secrets.state().configured, true);
  assert.equal(fs.existsSync(file), true);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /a{30}/);
  const loaded = new TwitchSecrets({ dataDir: dir, protection });
  assert.equal(loaded.state().clientId, 'a'.repeat(30));
  loaded.save('');
  assert.equal(fs.existsSync(file), false);
  assert.equal(loaded.state().configured, false);
});

test('Twitch Client ID rejects invalid values and reports unreadable files', t => {
  const dir = scratch(t);
  const secrets = new TwitchSecrets({ dataDir: dir, protection });
  assert.throws(() => secrets.save('bad'));
  fs.writeFileSync(path.join(dir, 'twitch-client.dpapi'), 'not-hex');
  const broken = new TwitchSecrets({ dataDir: dir, protection });
  assert.equal(broken.state().clientId, '');
  assert.match(broken.state().error, /No se pudo abrir el Client ID de Twitch/);
});

test('legacy plaintext Twitch Client ID migrates to the protected file', t => {
  const dir = scratch(t);
  const file = path.join(dir, 'tts.json');
  fs.writeFileSync(file, JSON.stringify({ Platform: 'twitch', TwitchClientId: 'b'.repeat(30) }));
  const secrets = new TwitchSecrets({ dataDir: dir, protection });
  assert.equal(secrets.migrateFromSettings(file), true);
  assert.equal(secrets.state().clientId, 'b'.repeat(30));
  assert.equal(fs.existsSync(path.join(dir, 'twitch-client.dpapi')), true);
});

test('Twitch session tokens are stored protected and cleared with the Client ID', t => {
  const dir = scratch(t);
  const secrets = new TwitchSecrets({ dataDir: dir, protection });
  secrets.save('c'.repeat(30));
  secrets.saveSession({ accessToken: 'secret-token', refreshToken: 'refresh-token', expiresAt: 123456, user: { id: '1', login: 'micanal' } });
  assert.equal(secrets.sessionState().accessToken, 'secret-token');
  const file = path.join(dir, 'twitch-session.dpapi');
  assert.equal(fs.existsSync(file), true);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /secret-token/);
  const loaded = new TwitchSecrets({ dataDir: dir, protection });
  assert.equal(loaded.sessionState().refreshToken, 'refresh-token');
  loaded.clearSession();
  assert.equal(loaded.sessionState(), null);
  loaded.saveSession({ accessToken: 'again' });
  loaded.save('');
  assert.equal(loaded.sessionState(), null);
  assert.equal(fs.existsSync(file), false);
});

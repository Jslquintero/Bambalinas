import fs from 'node:fs';
import path from 'node:path';
import { openJson, protectJson } from './dpapi.js';

const dpapiError = 'Windows no pudo proteger o abrir el Client ID de Twitch.';
const clientIdPattern = /^[a-z0-9]{20,64}$/i;

export function isValidTwitchClientId(value) {
  return !value || clientIdPattern.test(value);
}

function windowsProtection() {
  return {
    protect: value => protectJson(value, dpapiError),
    open: bytes => openJson(bytes, dpapiError),
  };
}

// Guarda el Client ID de Twitch cifrado con DPAPI (CurrentUser), así que solo
// el usuario de Windows que lo guardó en este equipo puede abrirlo.
export class TwitchSecrets {
  constructor({ dataDir, protection = process.platform === 'win32' ? windowsProtection() : null }) {
    this.dataDir = dataDir;
    this.file = path.join(dataDir, 'twitch-client.dpapi');
    this.sessionFile = path.join(dataDir, 'twitch-session.dpapi');
    this.protection = protection;
    this.clientId = '';
    this.session = null;
    this.error = '';
    if (!this.protection) return;
    try {
      const saved = this.protection.open(fs.readFileSync(this.file));
      if (saved && typeof saved.clientId === 'string') this.clientId = saved.clientId;
    } catch (error) {
      if (error.code !== 'ENOENT') this.error = 'No se pudo abrir el Client ID de Twitch con este usuario de Windows. Vuelve a guardarlo.';
    }
    try {
      const session = this.protection.open(fs.readFileSync(this.sessionFile));
      if (session && typeof session === 'object' && typeof session.accessToken === 'string') this.session = session;
    } catch (error) {
      if (error.code !== 'ENOENT') this.session = null;
    }
  }

  state() {
    return { clientId: this.clientId, configured: Boolean(this.clientId), error: this.error };
  }

  save(value) {
    if (!this.protection) throw new Error('El almacenamiento seguro de Twitch solo está disponible en Windows.');
    const clientId = String(value ?? '').trim();
    if (!isValidTwitchClientId(clientId)) throw new Error('El Client ID de Twitch no es válido');
    if (!clientId) {
      fs.rmSync(this.file, { force: true });
      fs.rmSync(this.file + '.tmp', { force: true });
      this.clearSession();
      this.clientId = '';
      this.error = '';
      return;
    }
    const bytes = this.protection.protect({ clientId });
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.file + '.tmp', bytes, { mode: 0o600 });
    fs.renameSync(this.file + '.tmp', this.file);
    this.clientId = clientId;
    this.error = '';
  }

  // La sesión de Twitch (token de usuario) se guarda cifrada aparte del Client
  // ID. Nunca se expone en state(), solo la consume el servicio de Twitch.
  sessionState() {
    return this.session ? { ...this.session } : null;
  }

  saveSession(value) {
    if (!this.protection) return;
    const session = value && typeof value === 'object' ? { ...value } : null;
    if (!session || typeof session.accessToken !== 'string' || !session.accessToken) return this.clearSession();
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.sessionFile + '.tmp', this.protection.protect(session), { mode: 0o600 });
    fs.renameSync(this.sessionFile + '.tmp', this.sessionFile);
    this.session = session;
  }

  clearSession() {
    fs.rmSync(this.sessionFile, { force: true });
    fs.rmSync(this.sessionFile + '.tmp', { force: true });
    this.session = null;
  }

  // Devuelve true si el archivo de ajustes todavía contiene un Client ID en claro.
  migrateFromSettings(settingsFile) {
    let saved;
    try { saved = JSON.parse(fs.readFileSync(settingsFile, 'utf8').replace(/^\uFEFF/, '')); } catch { return false; }
    if (!saved || typeof saved !== 'object' || !Object.hasOwn(saved, 'TwitchClientId')) return false;
    const legacy = typeof saved.TwitchClientId === 'string' ? saved.TwitchClientId.trim() : '';
    if (legacy && !this.clientId && clientIdPattern.test(legacy)) this.save(legacy);
    return true;
  }
}

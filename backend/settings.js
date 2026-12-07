import fs from 'node:fs';
import path from 'node:path';
import { defaultPocketVoice, migratePocketVoice, migrateVoiceEngine, pocketVoices } from '../shared/pocket-voices.js';
import { defaultBlocked } from '../shared/blocked-words.js';

export const defaults = { Username: '', TikTokVerification: null, Platforms: ['tiktok'], TwitchChannel: '', Command: '!', ReadAll: false, ReadByPoints: false, PointsCost: 10, Engine: 'Windows', Voice: '', PocketVoice: defaultPocketVoice, Speed: 1, Volume: 80, Cooldown: 8, MaxLength: 200, Blocked: [...defaultBlocked], TimeoutOnBlocked: true, TimeoutMinutes: 10, Enabled: true, AudioDevice: '', MaxQueue: 50, BlockLinks: true, BlockedUsers: [] };
// Sello de la cuenta cuyo LIVE se puede leer: solo se escribe cuando el dueño
// de la sala publica el código de verificación en su propio chat.
function validateVerification(input) {
  if (input === null || input === undefined || input === '') return null;
  if (typeof input !== 'object' || Array.isArray(input)) throw new Error('La verificación de TikTok no es válida');
  const uniqueId = typeof input.uniqueId === 'string' ? input.uniqueId.trim().replace(/^@/, '').toLowerCase() : '';
  if (!/^[a-z0-9_.]{1,64}$/.test(uniqueId)) throw new Error('La verificación de TikTok no es válida');
  if (input.method !== 'chat-code') throw new Error('La verificación de TikTok no es válida');
  const verifiedAt = typeof input.verifiedAt === 'string' ? Date.parse(input.verifiedAt) : NaN;
  if (!Number.isInteger(verifiedAt)) throw new Error('La verificación de TikTok no es válida');
  return { uniqueId, verifiedAt: new Date(verifiedAt).toISOString(), method: 'chat-code' };
}
export function validateSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración inválida');
  const s = { ...defaults, ...Object.fromEntries(Object.keys(defaults).filter(key => Object.hasOwn(input, key)).map(key => [key, input[key]])) };
  s.Engine = migrateVoiceEngine(s.Engine);
  for (const [key, min, max] of [['Speed', .5, 2], ['Volume', 0, 100], ['Cooldown', 0, 3600], ['MaxLength', 1, 500], ['MaxQueue', 1, 200], ['TimeoutMinutes', 1, 1440], ['PointsCost', 1, 1000000]]) {
    const n = s[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max || (key !== 'Speed' && !Number.isInteger(n))) throw new Error(`Valor inválido: ${key}`);
  }
  for (const key of ['Username', 'TwitchChannel', 'Command', 'Voice', 'AudioDevice']) {
    if (typeof s[key] !== 'string' || s[key].length > 4096) throw new Error(`${key} debe ser texto válido`);
  }
  if (!['Windows', 'PocketTTS'].includes(s.Engine) || typeof s.ReadAll !== 'boolean') throw new Error('Motor o modo inválido');
  if (!pocketVoices.some(voice => voice.id === s.PocketVoice)) throw new Error('Selecciona una voz válida de Pocket TTS');
  if (typeof s.Enabled !== 'boolean' || typeof s.BlockLinks !== 'boolean' || typeof s.TimeoutOnBlocked !== 'boolean' || typeof s.ReadByPoints !== 'boolean') throw new Error('Los interruptores deben ser booleanos');
  // Los unique_id de TikTok se resuelven en minúsculas: la API devuelve
  // user_not_found si se consulta "Zunseeks" en vez de "zunseeks".
  s.Username = s.Username.trim().replace(/^@/, '').toLowerCase();
  s.TikTokVerification = validateVerification(s.TikTokVerification);
  // Cambiar de usuario invalida el sello: hay que volver a demostrar el control.
  if (s.TikTokVerification && s.TikTokVerification.uniqueId !== s.Username) s.TikTokVerification = null;
  if (!Object.hasOwn(input, 'Platforms') && Object.hasOwn(input, 'Platform')) {
    s.Platforms = input.Platform === 'twitch' ? ['twitch'] : ['tiktok'];
  }
  if (Array.isArray(s.Platforms)) s.Platforms = s.Platforms.map(platform => typeof platform === 'string' ? platform.trim().toLowerCase() : platform);
  if (!Array.isArray(s.Platforms) || !s.Platforms.length || s.Platforms.length > 2 || s.Platforms.some(platform => !['tiktok', 'twitch'].includes(platform))) throw new Error('La plataforma del directo no es válida');
  s.Platforms = ['tiktok', 'twitch'].filter(platform => s.Platforms.includes(platform));
  s.TwitchChannel = s.TwitchChannel.trim().replace(/^@/, '').toLowerCase();
  if (s.TwitchChannel && !/^[a-z0-9_]{1,64}$/.test(s.TwitchChannel)) throw new Error('El canal de Twitch no es válido');
  s.Command = s.Command.trim();
  if (!s.ReadAll && (!s.Command || s.Command.length > 30 || /\s/u.test(s.Command))) throw new Error('El comando debe tener de 1 a 30 caracteres sin espacios');
  if (!Array.isArray(s.Blocked) || s.Blocked.length > 1000 || s.Blocked.some(w => typeof w !== 'string')) throw new Error('Palabras bloqueadas inválidas');
  s.Blocked = [...new Set(s.Blocked.map(w => w.trim()).filter(Boolean))];
  if (!Array.isArray(s.BlockedUsers) || s.BlockedUsers.length > 1000 || s.BlockedUsers.some(w => typeof w !== 'string')) throw new Error('Usuarios bloqueados inválidos');
  s.BlockedUsers = [...new Set(s.BlockedUsers.map(w => w.trim().replace(/^@/, '').toLowerCase()).filter(Boolean))];
  return s;
}

export class SettingsStore {
  constructor(dataDir, legacyFile, engine = defaults.Engine) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.file = path.join(dataDir, 'tts.json');
    if (!fs.existsSync(this.file)) {
      if (legacyFile && fs.existsSync(legacyFile)) fs.copyFileSync(legacyFile, this.file);
      else this.save({ ...defaults, Engine: engine });
    }
    const saved = JSON.parse(fs.readFileSync(this.file, 'utf8').replace(/^\uFEFF/, ''));
    const migrated = saved && typeof saved === 'object' && !Array.isArray(saved)
      ? { ...saved, PocketVoice: migratePocketVoice(saved.PocketVoice) }
      : saved;
    this.current = validateSettings(migrated);
    if (migrated?.PocketVoice !== saved?.PocketVoice || (saved && typeof saved === 'object' && Object.hasOwn(saved, 'Platform'))) this.save(this.current);
  }
  read() { return structuredClone(this.current); }
  save(input) {
    const value = validateSettings(input);
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(this.file + '.tmp', this.file);
    this.current = value;
  }
}

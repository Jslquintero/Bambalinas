import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { validateSettings } from '../settings.js';
import { TTSResources } from './tts-resources.js';
import { numbersToSpanishWords } from '../../shared/spanish-numbers.js';
import { VERIFY_TTL, isVerificationComment, sameOwner, verificationCode } from '../../modules/tiktok/verify.js';

const blockedKey = value => String(value).toLowerCase().replace(/ñ/g, '\u0000').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Texto que el motor de voz puede pronunciar en español: fuera menciones, emojis y alfabetos sin fonemas.
const leadingMentions = /^(?:\s*@[\p{L}\p{N}_.-]+)+\s*/u;
const mentionSign = /@(?=[\p{L}\p{N}_.-])/gu;
const unpronounceable = /[^\p{Script=Latin}\p{M}0-9\s.,;:!?¡¿"'()\-–—…«»%°]/gu;
const laughter = /\b([hj])([aeiou])(?:\1\2){1,}\b/gi;
const stretched = /(\p{L})\1{2,}/gu;

export function speechText(value) {
  let text = String(value ?? '').trim();
  text = text.replace(leadingMentions, '');
  text = text.replace(mentionSign, '');
  text = text.replace(unpronounceable, ' ');
  text = numbersToSpanishWords(text).replace(/\s*%/g, ' por ciento');
  text = text.replace(laughter, (_match, _h, vowel) => (`j${vowel}`).repeat(3).toLowerCase());
  text = text.replace(stretched, '$1$1');
  return text.replace(/\s+/g, ' ').replace(/^[,;:]+/, '').replace(/\s+([,.;:!?])/g, '$1').trim();
}

export function blockedPattern(blocked) {
  const words = [...new Set((blocked || []).map(word => blockedKey(String(word).trim())).filter(Boolean))];
  if (!words.length) return null;
  const body = words.map(word => escapeRegExp(word).replace(/\s+/g, '\\s+')).join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}\\u0000])(?:${body})(?![\\p{L}\\p{N}\\u0000])`, 'iu');
}

export function reviewMessage(text, s) {
  text = text.trim();
  const command = s.Command;
  const match = command && text.toLowerCase().startsWith(command.toLowerCase()) &&
    (!/[\p{L}\p{N}]/u.test(command) || text.length === command.length || /\s/u.test(text[command.length]));
  if (!s.ReadAll && !match) return { text: null, reason: 'command', command: Boolean(match) };
  if (match) text = text.slice(command.length).trim();
  if (!text) return { text: null, reason: 'empty', command: Boolean(match) };
  const blocked = blockedPattern(s.Blocked);
  if (blocked && blocked.test(blockedKey(text))) return { text: null, reason: 'blocked', command: Boolean(match) };
  if ([...text].length > s.MaxLength) return { text: null, reason: 'length', command: Boolean(match) };
  if (s.BlockLinks !== false && /https?:\/\/|www\./i.test(text)) return { text: null, reason: 'link', command: Boolean(match) };
  return { text, reason: null, command: Boolean(match) };
}

export function filterText(text, s) {
  return reviewMessage(text, s).text;
}

export class TTSModule {
  constructor({ root, dataDir, desktop, settings, processes, log, changed, onLiveEvent = () => {}, onStreamStart = () => {}, onComment = () => false, charge = null }) {
    this.onLiveEvent = onLiveEvent;
    this.onStreamStart = onStreamStart;
    this.onComment = onComment;
    this.charge = charge;
    Object.assign(this, { root, dataDir, desktop, settings, processes, log, changed });
    this.queue = []; this.cooldowns = new Map(); this.timeouts = new Map(); this.paused = false;
    this.speaker = null; this.bridge = null; this.installing = false; this.connected = false; this.closing = false; this.stopping = false;
    // La cuenta solo se lee cuando el dueño de la sala publica el código en su
    // propio chat; hasta entonces no entra ningún evento en la aplicación.
    this.verification = null; this.verifyTimer = null; this.owner = ''; this.ownerId = ''; this.room = ''; this.roomStarted = false;
    this.moduleDir = path.join(root, 'modules', 'tts');
    this.resources = new TTSResources({ root, desktop, settings, processes, log, changed: () => { changed(); if (!this.resources?.task?.running) queueMicrotask(() => this.pump()); } });
    this.current = null; this.lastError = null; this.metrics = { accepted: 0, filtered: 0, completed: 0 };
  }
  connectorPython() {
    return [path.join(this.moduleDir, '.venv', 'Scripts', 'python.exe'), path.join(this.root, '..', 'tts', '.venv', 'Scripts', 'python.exe')].find(file => fs.existsSync(file)) || null;
  }
  state() {
    const now = Date.now();
    const timeoutUsers = [];
    for (const [user, until] of this.timeouts) {
      if (until <= now) this.timeouts.delete(user);
      else timeoutUsers.push({ user, remainingSeconds: Math.ceil((until - now) / 1000) });
    }
    timeoutUsers.sort((a, b) => a.remainingSeconds - b.remainingSeconds);
    const verification = this.verification ? {
      state: this.verification.state,
      uniqueId: this.verification.uniqueId,
      code: this.verification.state === 'pending' ? this.verification.code : '',
      deadline: this.verification.deadline || null,
      secondsLeft: this.verification.state === 'pending' ? Math.max(0, Math.ceil((this.verification.deadline - now) / 1000)) : 0,
      message: this.verification.message || '',
      lastAuthor: this.verification.lastAuthor || '',
      warning: this.verification.warning || '',
    } : null;
    return { connectorMode: 'euler', verified: this.verification?.state === 'verified', verification, queued: this.queue.length, paused: this.paused, speaking: !!this.speaker, connected: this.connected, connecting: !!this.bridge && !this.connected, connector: !!(this.desktop?.connector || this.connectorPython()), installing: this.installing, timeouts: this.timeouts.size, timeoutUsers, items: this.queue.map(job => ({ id: job.id, user: job.user, text: job.Text, preview: !!job.preview })), current: this.current, lastError: this.lastError, metrics: { ...this.metrics }, resources: this.resources.state() };
  }
  isCommandText(raw) {
    return Boolean(reviewMessage(String(raw ?? ''), this.settings.read()).command);
  }
  enqueue(user, raw, context = null) {
    const s = this.settings.read();
    if (!s.Enabled) return 'TTS desactivado';
    const name = user.replace(/^@/, '');
    const now = Date.now();
    for (const [key, until] of this.timeouts) if (until <= now) this.timeouts.delete(key);
    const timeout = this.timeouts.get(name);
    if (timeout > now) { this.metrics.filtered++; this.changed(); return `Tiempo fuera activo (${Math.ceil((timeout - now) / 60000)} min)`; }
    if (s.BlockedUsers.includes(name.toLowerCase())) { this.metrics.filtered++; this.changed(); return 'Ignorado por comando o filtros'; }
    const reviewed = reviewMessage(raw, s);
    if (!reviewed.text) {
      if (reviewed.reason === 'blocked' && s.TimeoutOnBlocked && s.TimeoutMinutes > 0) {
        this.timeouts.set(name, now + s.TimeoutMinutes * 60000);
        this.log(`Tiempo fuera para ${user} durante ${s.TimeoutMinutes} min (palabra bloqueada)`);
      }
      this.metrics.filtered++; this.changed(); return 'Ignorado por comando o filtros';
    }
    const text = speechText(reviewed.text);
    if (!text) { this.metrics.filtered++; this.changed(); return 'Ignorado por comando o filtros'; }
    for (const [key, time] of this.cooldowns) if (now - time >= 3600000) this.cooldowns.delete(key);
    if (now - (this.cooldowns.get(user) ?? -Infinity) < s.Cooldown * 1000) return 'Espera por usuario activa';
    if (this.queue.length >= s.MaxQueue) return `Cola llena (${s.MaxQueue} mensajes)`;
    if (context && context.kind === 'comment' && reviewed.command && s.ReadByPoints && typeof this.charge === 'function') {
      let result;
      try { result = this.charge(context, s.PointsCost); } catch (error) { result = { ok: false, message: error.message }; }
      if (result?.ok === false) { this.metrics.filtered++; this.changed(); return result.message || 'No se pudo cobrar los puntos'; }
    }
    this.queue.push({ ...s, Text: text, id: randomUUID(), user }); this.metrics.accepted++; this.cooldowns.set(user, now); this.changed();
    queueMicrotask(() => this.pump());
    return 'Mensaje añadido a la cola';
  }
  preview(text, input) {
    if (typeof text !== 'string' || !text.trim() || text.length > 500) throw new Error('Escribe de 1 a 500 caracteres para probar');
    const spoken = speechText(text);
    if (!spoken) throw new Error('Escribe algo que el motor de voz pueda pronunciar');
    const s = validateSettings(input);
    if (this.queue.length >= s.MaxQueue) throw new Error('La cola está llena');
    this.queue.push({ ...s, Text: spoken, id: randomUUID(), user: 'Prueba de voz', preview: true });
    this.changed(); this.pump();
  }
  remove(id) {
    const index = this.queue.findIndex(job => job.id === id);
    if (index < 0) throw new Error('El mensaje ya no está en la cola');
    this.queue.splice(index, 1); this.changed();
  }
  removeTimeout(user) {
    const name = typeof user === 'string' ? user.replace(/^@/, '') : '';
    if (!name) throw new Error('Usuario no válido');
    const now = Date.now();
    for (const [key, until] of this.timeouts) if (until <= now) this.timeouts.delete(key);
    if (!this.timeouts.has(name)) return false;
    this.timeouts.delete(name);
    this.log(`Tiempo fuera retirado para ${name}`);
    this.changed();
    return true;
  }
  pump() {
    if (this.closing || this.stopping || this.paused || this.resources.task?.running || this.speaker || !this.queue.length) return;
    const job = this.queue.shift();
    this.current = { id: job.id, user: job.user, text: job.Text, preview: !!job.preview }; this.lastError = null;
    const file = path.join(this.dataDir, 'speech.json');
    try {
      if (job.Engine === 'PocketTTS') {
        job.PocketExe = this.resources.pocketPath();
        if (!job.PocketExe) throw new Error(this.desktop ? 'Falta Pocket TTS. Vuelve a instalar Bambalinas.' : 'Pulsa Reparar voces para instalar el motor de voz.');
      }
      fs.writeFileSync(file, JSON.stringify(job), 'utf8');
      fs.rmSync(file + '.error', { force: true });
      const child = this.processes.start('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(this.moduleDir, 'speech.ps1'), '-JobFile', file]);
      this.speaker = child; this.changed();
      let finished = false;
      const finish = code => {
        if (finished) return; finished = true;
        if (fs.existsSync(file + '.error')) { this.lastError = fs.readFileSync(file + '.error', 'utf8').replace(/^\uFEFF/, ''); this.log(this.lastError); }
        else if (!this.stopping && !this.closing) {
          if (code === 0) this.metrics.completed++;
          else { this.lastError = code instanceof Error ? code.message : `El motor de voz terminó con código ${code}`; this.log(this.lastError); }
        }
        if (this.speaker === child) this.speaker = null;
        this.current = null;
        this.changed(); setImmediate(() => this.pump());
      };
      child.once('error', finish); child.once('close', finish);
    } catch (error) { this.current = null; this.lastError = error.message; this.log(error.message); this.changed(); setImmediate(() => this.pump()); }
  }
  pause() { this.paused = !this.paused; this.changed(); this.pump(); }
  async stop(clear = true) {
    if (clear) this.queue.length = 0;
    if (this.stopPromise) return this.stopPromise;
    this.stopPromise = this.interrupt().finally(() => { this.stopPromise = null; });
    return this.stopPromise;
  }
  async interrupt() {
    this.stopping = true;
    try { await this.processes.stop(this.speaker); }
    finally { this.stopping = false; this.changed(); this.pump(); }
  }
  connect() {
    if (this.installing) throw new Error('Espera a que termine la instalación del conector');
    if (this.bridge) throw new Error('Ya hay una conexión activa');
    const executable = this.desktop?.connector || this.connectorPython();
    if (!executable) throw new Error('Instala el conector primero');
    const settings = this.settings.read();
    const username = settings.Username.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-zA-Z0-9_.]{1,64}$/.test(username)) throw new Error('Guarda un usuario de TikTok válido');
    const saved = settings.TikTokVerification && sameOwner(settings.TikTokVerification, username) ? settings.TikTokVerification : null;
    this.owner = ''; this.room = ''; this.roomStarted = false;
    if (saved) this.verification = { state: 'verified', uniqueId: saved.uniqueId, verifiedAt: saved.verifiedAt, code: '', startedAt: 0, deadline: 0, message: '' };
    else this.beginVerification(username);
    let diagnostic = '';
    const args = this.desktop ? [username] : [path.join(this.moduleDir, 'bridge.py'), username];
    const options = this.desktop ? { env: { ...process.env, STUDIO_BRIDGE_LOG: path.join(this.dataDir, 'bridge-events.jsonl') } } : undefined;
    const child = this.processes.start(executable, args, line => {
      if (this.bridge !== child) return;
      try {
        const event = JSON.parse(line);
        if (event.kind === 'status') {
          this.noteStatus(event);
          if (this.bridge !== child) return;
        } else if (!this.acceptEvent(event)) {
          // La cuenta todavía no está verificada: no se lee nada del chat.
        } else if (event.kind === 'comment' && !this.onComment(event)) {
          this.enqueue(String(event.user || 'usuario'), String(event.text || ''), event);
        } else if (['follow', 'gift', 'share', 'superfan', 'sub', 'chest', 'join', 'like'].includes(event.kind)) {
          this.onLiveEvent(event);
        } else {
          if (event.kind === 'error') this.lastError = String(event.text || 'Error del conector');
          this.log((event.text || '') + (event.detail ? ` — ${event.detail}` : ''));
        }
      } catch { if (line.trim()) { diagnostic = line.trim().slice(0,700); this.log(line); } }
      this.changed();
    }, options);
    this.bridge = child; this.lastError = null;
    const finish = code => {
      if (this.bridge !== child) return;
      if (!this.closing && !this.disconnecting && !this.lastError && code !== 0) {
        this.lastError = /did not find executable|No module named|ENOENT/i.test(diagnostic + String(code))
          ? 'El entorno Python del conector está incompleto o cambió de ruta. Pulsa Preparar para repararlo.'
          : 'El conector TikTok terminó inesperadamente: ' + (diagnostic || (code instanceof Error ? code.message : `código ${code}`));
        this.log(this.lastError);
      }
      this.bridge = null; this.connected = false; this.roomStarted = false;
      // El aviso de verificación no debe desaparecer sin explicación: si el
      // conector se cierra, se muestra el motivo en el propio aviso.
      if (this.verification?.state === 'pending' && !this.disconnecting && !this.closing) {
        this.failVerification(this.lastError || 'El conector se cerró antes de verificar la cuenta. Vuelve a intentarlo.');
      }
      this.changed();
    };
    child.once('close', finish); child.once('error', finish); this.changed();
    return { verification: this.state().verification };
  }
  verified() { return this.verification?.state === 'verified'; }
  beginVerification(uniqueId) {
    const startedAt = Date.now();
    this.verification = { state: 'pending', uniqueId, verifiedAt: '', code: verificationCode(), startedAt, deadline: startedAt + VERIFY_TTL, message: '', lastAuthor: '' };
    this.lastError = null;
    this.startVerifyTimer();
  }
  startVerifyTimer() {
    this.clearVerifyTimer();
    if (this.verification?.state !== 'pending') return;
    const wait = Math.max(1000, this.verification.deadline - Date.now());
    this.verifyTimer = setTimeout(() => {
      this.verifyTimer = null;
      if (this.verification?.state !== 'pending') return;
      this.failVerification('El código de verificación caducó. Vuelve a conectar para generar otro.');
      void this.disconnect();
    }, wait);
    this.verifyTimer.unref?.();
  }
  clearVerifyTimer() { if (this.verifyTimer) { clearTimeout(this.verifyTimer); this.verifyTimer = null; } }
  failVerification(message) {
    const uniqueId = this.verification?.uniqueId || '';
    this.verification = { state: 'error', uniqueId, verifiedAt: '', code: '', startedAt: 0, deadline: 0, message };
    this.clearVerifyTimer();
    this.lastError = message;
    this.log(message);
    this.changed();
  }
  // El conector informa del dueño real de la sala. Sin verificación previa solo
  // se aceptan comentarios del dueño con el código; el resto se descarta.
  noteStatus(event) {
    const text = String(event.text || '');
    if (!text.startsWith('Conectado al directo')) {
      if (text.startsWith('Desconectado')) { this.connected = false; this.roomStarted = false; }
      return;
    }
    const owner = String(event.owner || '').trim().replace(/^@/, '').toLowerCase();
    if (owner) this.owner = owner;
    const ownerId = String(event.ownerId || '').trim();
    if (ownerId) this.ownerId = ownerId;
    const room = event.room != null ? String(event.room) : /\(sala (\d+)\)/.exec(text)?.[1] || '';
    if (room) this.room = room;
    if (this.verification?.state === 'verified') {
      if (this.owner && !sameOwner(this.verification, this.owner)) {
        this.lastError = 'El LIVE de @' + this.owner + ' no pertenece a la cuenta verificada @' + this.verification.uniqueId + '. Desconecta y verifica la cuenta correcta.';
        this.log(this.lastError);
        void this.disconnect();
        return;
      }
      this.beginRoom();
      return;
    }
    if (this.verification?.state === 'pending') {
      if (!this.owner && !this.ownerId) { this.failVerification('Actualiza el conector desde Preparar para verificar que la cuenta es tuya.'); void this.disconnect(); return; }
      if (this.owner && !sameOwner(this.verification, this.owner)) { this.failVerification('El LIVE abierto es de @' + this.owner + ', no de @' + this.verification.uniqueId + '.'); void this.disconnect(); return; }
      return;
    }
    this.lastError = 'Verifica tu cuenta de TikTok antes de leer el LIVE.';
    this.log(this.lastError);
    void this.disconnect();
  }
  beginRoom() {
    if (this.roomStarted) return;
    this.roomStarted = true;
    this.connected = true;
    try { this.onStreamStart(this.room); }
    catch (error) { this.log(error.message); }
  }
  acceptEvent(event) {
    if (this.verified()) return true;
    if (event.kind === 'comment') {
      this.checkVerification(event);
      // Durante la verificación se muestra quién escribió por última vez, para
      // saber si el mensaje del host llega al conector o hay que usar la web.
      if (this.verification?.state === 'pending') {
        const author = String(event.uniqueId || event.user || '').trim().slice(0, 40);
        if (author && author !== this.verification.lastAuthor) { this.verification.lastAuthor = author; this.changed(); }
      }
      return false;
    }
    if (event.kind === 'status') return true;
    if (event.kind === 'error' || event.kind === 'diagnostic') {
      // Se muestra en el aviso para saber qué está enviando TikTok mientras se
      // verifica (p. ej. mensajes del anfitrión que no se pueden leer).
      if (this.verification?.state === 'pending') {
        const warning = String(event.text || '').trim().slice(0, 160);
        if (warning && warning !== this.verification.warning) { this.verification.warning = warning; this.changed(); }
      }
      return true;
    }
    return false;
  }
  checkVerification(event) {
    const value = this.verification;
    if (value?.state !== 'pending' || (!this.owner && !this.ownerId)) return false;
    if (!isVerificationComment(event, this.owner, value.code, value.startedAt, this.ownerId)) return false;
    const verification = { uniqueId: this.owner || value.uniqueId, verifiedAt: new Date().toISOString(), method: 'chat-code' };
    this.verification = { state: 'verified', uniqueId: verification.uniqueId, verifiedAt: verification.verifiedAt, code: '', startedAt: 0, deadline: 0, message: '' };
    this.clearVerifyTimer();
    this.lastError = null;
    this.settings.save({ ...this.settings.read(), TikTokVerification: verification });
    this.log('Cuenta @' + verification.uniqueId + ' verificada. Ya se puede leer tu chat.');
    this.beginRoom();
    this.changed();
    return true;
  }
  async restartVerification() {
    const username = this.settings.read().Username.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_.]{1,64}$/.test(username)) throw new Error('Guarda un usuario de TikTok válido');
    if (this.bridge) await this.disconnect();
    this.verification = null;
    const { verification } = this.connect();
    return { verification };
  }
  async cancelVerification() {
    await this.disconnect();
    if (this.verification?.state !== 'verified') this.verification = null;
    this.clearVerifyTimer();
    this.changed();
  }
  unverify() {
    if (this.bridge) throw new Error('Desconecta el LIVE antes de cambiar de cuenta');
    this.settings.save({ ...this.settings.read(), TikTokVerification: null });
    this.verification = null;
    this.lastError = null;
    this.clearVerifyTimer();
    this.changed();
  }
  async disconnect() {
    this.disconnecting = true;
    this.clearVerifyTimer();
    try { await this.processes.stop(this.bridge); }
    finally {
      this.disconnecting = false; this.connected = false; this.roomStarted = false;
      if (this.verification?.state === 'pending') this.verification = null;
      this.changed();
    }
  }
  async install() {
    if (this.desktop) return;
    if (this.installing) return;
    if (this.bridge) throw new Error('Desconecta el LIVE antes de instalar el conector');
    this.installing = true; this.lastError = null; this.changed();
    try {
      const target = path.join(this.moduleDir, '.venv');
      const ownPython = path.join(target, 'Scripts', 'python.exe');
      this.log('Preparando entorno del conector TikTok…');
      // Recreate launchers using the registered Python, never a potentially broken sibling venv.
      await this.processes.run('py.exe', ['-3', '-m', 'venv', target]);
      await this.processes.run(ownPython, ['-m', 'pip', 'install', 'TikTokLive>=6.6.6,<7']);
      await this.processes.run(ownPython, ['-c', 'from TikTokLive import TikTokLiveClient; from TikTokLive.events import SuperFanEvent']);
      this.log('Conector instalado. Ya puedes conectar tu LIVE.');
    } catch (error) { this.lastError = `No se pudo instalar el conector: ${error.message}`; this.log(this.lastError); }
    finally { this.installing = false; this.changed(); }
  }
  async sendChat() { throw new Error('El conector restaurado solo lee el chat; el envio automatico no esta disponible.'); }
  async applySession() { throw new Error('La lectura con Euler no necesita importar cookies.'); }
  async close() { this.closing = true; this.resources.close(); this.queue.length = 0; await Promise.all([this.disconnect(), this.stop()]); }
}

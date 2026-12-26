import path from 'node:path';
import { EventEmitter } from 'node:events';
import { SettingsStore } from './settings.js';
import { TwitchSecrets, isValidTwitchClientId } from './twitch-secrets.js';
import { TwitchService } from './twitch-service.js';
import { ProcessManager } from './processes.js';
import { TTSModule } from './modules/tts.js';
import { createLayoutModule } from './modules/layout.js';
import { createIntroOutroModule } from './modules/intro-outro.js';
import { createCensorModule } from '../modules/censor/index.js';
import { createAdsModule } from './modules/ads.js';
import { createNotificationsModule } from '../modules/notifications/index.js';
import { createActivityModule } from '../modules/activity/index.js';
import { createChatModule } from '../modules/chat/index.js';
import { createLikesModule } from '../modules/likes/index.js';
import { createGiftersModule } from '../modules/gifters/index.js';
import { createAuctionModule } from '../modules/auction/index.js';
import { createCommandsModule } from '../modules/commands/index.js';
import { resolveCommandImages } from '../modules/commands/tenor.js';
import { validateCommands } from '../modules/commands/config.js';
import { createSpotifyModule } from './modules/spotify.js';
import { createSocialModule } from '../modules/social/index.js';
import { createBannersModule } from '../modules/banners/index.js';
import { createPointsModule } from '../modules/points/index.js';
import { createWheelModule } from '../modules/wheel/index.js';
import { createGiveawayModule } from '../modules/giveaway/index.js';
import { createQuizModule } from '../modules/quiz/index.js';
import { createViewerCounterModule } from '../modules/viewer-counter/index.js';

import { createRiotModule } from '../modules/riot/index.js';

export class Center extends EventEmitter {
  constructor({ root, dataDir = path.join(root, 'data'), processes, tools, legacyFile = path.resolve(root, '..', 'tts', 'settings.json'), desktop, hotkeys = false } = {}) {
    super(); this.root = root; this.events = []; this.closing = false;
    // TikTok puede anunciar la misma suscripción como `sub` y `superfan`; se
    // evita mostrar dos alertas idénticas para el mismo usuario.
    this.membershipAlerts = new Map();
    // Textos enviados por el bot al chat de Twitch. Twitch devuelve esos
    // mensajes como si fueran del canal, así que se recuerdan para no
    // procesarlos como comandos (un error como «!escribir cuesta…» volvería
    // a disparar el propio comando en bucle).
    this.sentChat = new Map();
    this.twitchSecrets = new TwitchSecrets({ dataDir });
    let legacyTwitch = false;
    try { legacyTwitch = this.twitchSecrets.migrateFromSettings(path.join(dataDir, 'tts.json')); }
    catch (error) { this.log(error.message); }
    this.settings = new SettingsStore(dataDir, legacyFile, desktop ? 'PocketTTS' : 'Windows');
    if (legacyTwitch) this.settings.save(this.settings.read());
    this.twitch = new TwitchService({ settings: this.settings, secrets: this.twitchSecrets, log: text => this.log(text), changed: () => this.changed() });
    this.processes = processes || new ProcessManager(text => this.log(text));
    const context = { root, dataDir, desktop, settings: this.settings, twitch: this.twitch, processes: this.processes, log: text => this.log(text), changed: () => this.changed() };
    this.notifications = createNotificationsModule(context);
    this.activity = createActivityModule({ ...context, isLive: () => Boolean(this.tts?.connected || this.twitch?.live), platforms: () => this.settings.read().Platforms });
    // El contador de espectadores pinta la instantánea de Chat y eventos; la
    // actividad ya emite su `state` cuando cambian los espectadores.
    this.viewerCounter = createViewerCounterModule({
      ...context,
      source: () => this.activity.state(),
      platforms: () => this.settings.read().Platforms,
      isLive: () => Boolean(this.tts?.connected || this.twitch?.live),
    });
    this.chat = createChatModule(context);
    this.spotify = createSpotifyModule(context);
    this.likes = createLikesModule(context);
    this.gifters = createGiftersModule({ ...context, platforms: () => this.settings.read().Platforms });
    this.auction = createAuctionModule({ ...context, platforms: () => this.settings.read().Platforms });
    this.social = createSocialModule(context);
    this.banners = createBannersModule(context);
    this.points = createPointsModule({ ...context, platforms: () => this.settings.read().Platforms, speak: (user, text) => this.tts.enqueue(user, text), reply: (target, message) => this.replyToChat(target, message) });
    this.wheel = createWheelModule({ ...context, charge: (event, cost, label) => this.points.chargeCommand(event, cost, label), deny: (event, message) => this.points.deny(event, message) });
    this.giveaway = createGiveawayModule({ ...context, activeViewers: () => this.activeViewers() });
    this.quiz = createQuizModule({
      ...context,
      award: ({ id, points, reason }) => {
        if (!this.points.state().config.enabled) return false;
        try {
          const result = this.points.adjust({ userId: id, delta: points, reason });
          return result ? { ok: true, points: result.delta } : false;
        } catch (error) {
          this.log('No se pudieron sumar los puntos del quiz: ' + error.message);
          return false;
        }
      },
    });
    this.commands = createCommandsModule({ ...context, reply: (target, message) => this.replyToChat(target, message), charge: (event, cost, label) => this.points.chargeCommand(event, cost, label), deny: (event, message) => this.points.deny(event, message) });
    this.tts = new TTSModule({ ...context, charge: (event, cost) => this.points.chargeTts(event, cost), onComment: event => {
      return this.handleComment(event, this.settings.read().Username);
    }, onStreamStart: room => {
      this.likes.beginStream(room);
      this.gifters.beginStream(room);
      this.points.beginStream(room);
      this.activity.beginStream(room);
    }, onLiveEvent: event => this.onLiveEvent(event) });
    this.twitch.onEvent(event => this.onLiveEvent(event));
    this.riot = createRiotModule(context);
    this.introOutro = createIntroOutroModule(context);
    this.censor = createCensorModule(context);
    this.hotkeys = Boolean(hotkeys);
    this.tools = { riot: this.riot, ...(tools || { layout: createLayoutModule(context), ads: createAdsModule(context) }), introOutro: this.introOutro, censor: this.censor, notifications: this.notifications, activity: this.activity, chat: this.chat, likes:this.likes, gifters:this.gifters, auction:this.auction, points:this.points, wheel:this.wheel, giveaway:this.giveaway, quiz:this.quiz, commands:this.commands, spotify: this.spotify, social: this.social, banners: this.banners, viewerCounter: this.viewerCounter };
  }
  log(text) {
    this.events.push({ time: new Date().toLocaleTimeString('es-PA', { hour12: false }), text: String(text).slice(0, 1500) });
    if (this.events.length > 80) this.events.shift();
    this.changed();
  }
  // Los mensajes de chat de Twitch se responden con el token del canal. Los de
  // TikTok siguen usando el overlay y la voz, como hasta ahora.
  rememberSentChat(text) {
    const value = String(text ?? '').trim().slice(0, 500);
    if (!value) return '';
    const now = Date.now();
    for (const [sent, at] of this.sentChat) if (now - at > 60000) this.sentChat.delete(sent);
    this.sentChat.set(value, now);
    if (this.sentChat.size > 50) this.sentChat.delete(this.sentChat.keys().next().value);
    return value;
  }
  isSentChat(text) {
    const value = String(text ?? '').trim().slice(0, 500);
    if (!value) return false;
    const at = this.sentChat.get(value);
    if (!at) return false;
    if (Date.now() - at > 60000) { this.sentChat.delete(value); return false; }
    return true;
  }
  replyToChat(target, message) {
    if (!target || target.platform !== 'twitch') return false;
    const text = this.rememberSentChat(message);
    if (!text) return false;
    this.twitch.sendChat(text).catch(error => this.log('Twitch: ' + error.message));
    return true;
  }
  // Un comentario puede ser un comando de la rueda, de puntos o de comandos.
  // Devuelve true cuando algún módulo lo consumió y no debe leerse en voz alta.
  handleComment(event, owner) {
    // El eco del propio bot puede empezar por un comando («!escribir cuesta…»).
    // Se ignora para que la respuesta de error no se responda a sí misma.
    if (event.platform === 'twitch' && this.isSentChat(event.text)) return true;
    this.chat.receive(event);
    this.activity.receive(event);
    if (this.wheel.matchesCommand(event)) return this.wheel.receive(event, owner);
    if (this.points.matchesCommand(event)) return this.points.receive(event, owner);
    if (this.commands.matches(event)) return this.commands.receive(event, owner);
    if (this.tts.isCommandText(event.text)) return false;
    const pointsResult = this.points.receive(event, owner);
    const quizResult = this.quiz.receive(event, owner);
    return quizResult || pointsResult;
  }
  // Viewers con actividad reciente de TikTok o Twitch para el sorteo automático.
  // Puntos aporta su última actividad y avatar; la actividad del directo cubre
  // también a quien solo aparece en el chat sin sumar puntos.
  async activeViewers(withinMs = 30 * 60 * 1000) {
    const cutoff = Date.now() - Math.max(60000, Number(withinMs) || 0);
    const viewers = new Map();
    const add = (platform, id, name, avatar, lastSeen) => {
      const target = platform === 'twitch' ? 'twitch' : 'tiktok';
      const cleanName = String(name ?? '').trim().slice(0, 80);
      if (!cleanName) return;
      const cleanId = String(id ?? '').startsWith(target + ':')
        ? String(id).slice(0, 160)
        : target + ':name:' + cleanName.toLocaleLowerCase('es').slice(0, 100);
      const cleanAvatar = typeof avatar === 'string' && avatar.length <= 4096 ? avatar : '';
      const current = viewers.get(cleanId);
      if (!current) {
        viewers.set(cleanId, { id: cleanId, platform: target, name: cleanName, avatar: cleanAvatar, lastSeen });
        return;
      }
      if (lastSeen > current.lastSeen) {
        current.lastSeen = lastSeen;
        current.name = cleanName;
        current.platform = target;
      }
      if (!current.avatar && cleanAvatar) current.avatar = cleanAvatar;
    };
    for (const person of this.points.activeViewers?.({ withinMs }) ?? []) {
      add(person.platform, person.id, person.name, person.avatar, person.lastSeen);
    }
    for (const event of this.activity.state().events || []) {
      const lastSeen = Number(event?.createdAt) || 0;
      if (!event?.user || lastSeen < cutoff) continue;
      const platform = event.platform === 'twitch' ? 'twitch' : 'tiktok';
      add(platform, event.userId ? platform + ':' + event.userId : '', event.user, event.avatar, lastSeen);
    }
    const twitchIds = [...viewers.values()]
      .filter(person => person.platform === 'twitch' && !person.avatar)
      .map(person => person.id.startsWith('twitch:') ? person.id.slice('twitch:'.length) : '')
      .filter(id => /^\d{1,32}$/.test(id));
    if (twitchIds.length && typeof this.twitch.profileImages === 'function') {
      try {
        const images = await this.twitch.profileImages(twitchIds);
        for (const person of viewers.values()) {
          if (person.platform !== 'twitch' || person.avatar || !person.id.startsWith('twitch:')) continue;
          const image = images[person.id.slice('twitch:'.length)];
          if (image) person.avatar = image;
        }
      } catch (error) {
        this.log('No se pudieron cargar las fotos de Twitch: ' + error.message);
      }
    }
    return [...viewers.values()]
      .sort((a, b) => b.lastSeen - a.lastSeen || a.name.localeCompare(b.name))
      .slice(0, 500)
      .map(({ lastSeen, ...person }) => person);
  }
  // Los eventos de Twitch llegan ya normalizados (comment, follow, sub, gift).
  // Puntos y la rueda consumen los mismos eventos que en TikTok, cada uno con
  // su propia identidad de plataforma.
  onLiveEvent(event) {
    if (!event || typeof event !== 'object') return;
    const platform = event.platform === 'twitch' ? 'twitch' : 'tiktok';
    const normalized = { ...event, platform };
    const alertType = event.kind === 'superfan' ? 'sub' : event.kind;
    if (event.kind === 'viewers') { this.activity.viewers(normalized); return; }
    if (platform === 'twitch') {
      if (event.kind === 'stream') {
        if (event.live && event.streamId) {
          this.gifters.beginStream(event.streamId, 'twitch');
          this.points.beginStream(event.streamId, 'twitch');
          this.activity.beginStream(event.streamId, 'twitch');
        }
        return;
      }
      const owner = this.settings.read().TwitchChannel || this.twitch.state().login || '';
      if (event.kind === 'comment') {
        // Los mensajes del propio canal (incluido el eco del bot) se ignoran
        // por completo: procesarlos como comandos podía responder en bucle.
        if (event.self) return;
        if (!this.handleComment(normalized, owner)) this.tts.enqueue(normalized.user, normalized.text, normalized);
        return;
      }
      if (event.kind === 'redeem') {
        const outcome = this.wheel.receiveTwitch(normalized, owner);
        if (outcome === 'fulfilled') this.twitch.fulfillRedemption(normalized).catch(error => this.log('Twitch: ' + error.message));
        else if (outcome === 'canceled') this.twitch.cancelRedemption(normalized).catch(error => this.log('Twitch: ' + error.message));
        return;
      }
      if (event.kind === 'gift') { this.gifters.receive(normalized, owner); this.auction.receive(normalized, owner); }
      if (['follow', 'sub', 'gift'].includes(event.kind)) {
        // Un regalo masivo llega como un solo evento bulk y, además, como una
        // suscripción regalada por cada destinatario. En Actividad se muestra
        // el resumen del regalo para no inundar la lista.
        if (!(event.kind === 'sub' && event.isGift && !event.bulk)) this.activity.receive(normalized);
        this.points.receive(normalized, owner);
        this.notifications.enqueue(alertType, normalized);
      }
      return;
    }
    const owner = this.settings.read().Username;
    this.activity.receive(event);
    this.points.receive(event, owner);
    if (event.kind === 'like') this.likes.receive(event, owner);
    else if (event.kind === 'gift') { this.gifters.receive(event, owner); this.auction.receive(event, owner); this.notifications.enqueue(event.kind, normalized); }
    else if (['follow', 'share', 'superfan', 'join', 'sub', 'chest'].includes(event.kind)) {
      if (alertType === 'sub') {
        const key = String(event.userId || event.user || '');
        const now = Date.now(), last = this.membershipAlerts.get(key) || 0;
        if (key && now - last < 10000) return;
        if (key) this.membershipAlerts.set(key, now);
        if (this.membershipAlerts.size > 2000) for (const [id, time] of this.membershipAlerts) if (now - time > 60000) this.membershipAlerts.delete(id);
      }
      this.notifications.enqueue(alertType, normalized);
    }
  }
  changed() {
    if (this.closing) return;
    this.emit('state');
  }
  // Se activa cuando el centro ya es el perfil activo: cambiar de perfil cierra
  // el centro anterior antes de registrar el atajo global del nuevo.
  enableHotkeys() { if (this.hotkeys) { this.introOutro.enableHotkey(); this.censor.enableHotkey(); } }
  snapshot() {
    return { backend: 'node', settings: this.settings.read(), twitch: this.twitch.state(), tools: Object.fromEntries(Object.entries(this.tools).map(([key, value]) => [key, value.state()])), tts: this.tts.state(), events: [...this.events] };
  }
  async poll() {
    if (this.polling || this.closing) return;
    this.polling = true;
    try { await Promise.all(Object.values(this.tools).map(tool => tool.health())); this.changed(); }
    finally { this.polling = false; }
  }
  async command(action, body, { origin } = {}) {
    if (this.closing) throw new Error('El centro se está cerrando');
    if (['tts/refresh', 'tts/install-pocket'].includes(action) && this.tts.resources.task?.running) throw new Error('Espera a que termine la tarea actual');
    switch (action) {
      case 'ads/edit': this.tools.ads.edit(body); break;
      case 'ads/arm': await this.tools.ads.arm(body); break;
      case 'ads/bindings': this.tools.ads.saveBindings(body); break;
      case 'ads/press': await this.tools.ads.pressBinding(body.value); break;
      case 'ads/refresh-scenes': return this.tools.ads.refreshScenes();
      case 'ads/open-output': await this.tools.ads.openOutput(origin); break;
      case 'ads/test': await this.tools.ads.test(); break;
      case 'ads/cancel-test': await this.tools.ads.cancelTest(); break;
      case 'ads/stop': await this.tools.ads.stop(); break;
      case 'riot/save': this.riot.save(body); break;
      case 'riot/output': this.riot.saveOutput(body); break;
      case 'riot/refresh': await this.riot.refreshOne(body.id,true); break;
      case 'riot/delete': this.riot.remove(body.id); break;
      case 'spotify/save': this.spotify.save(body); break;
      case 'spotify/connect': return this.spotify.connect(origin);
      case 'spotify/disconnect': this.spotify.disconnect(); break;
      case 'tiktok/session': await this.tts.applySession(body); break;
      case 'commands/save': this.commands.save(await resolveCommandImages(validateCommands(body))); break;
      case 'commands/blocked': this.settings.save({ ...this.settings.read(), Blocked: body.blocked }); this.changed(); break;
      case 'commands/test': await this.commands.test(body.id); break;
      case 'commands/clear': this.commands.clear(); break;
      case 'viewer-counter/save': this.viewerCounter.save(body);return {notificationRevision:this.viewerCounter.state().revision};
      case 'likes/save': this.likes.save(body);return {notificationRevision:this.likes.state().revision};
      case 'likes/export': return this.likes.scoreboard();
      case 'likes/reset': this.likes.reset();break;
      case 'gifters/save': this.gifters.save(body);return {notificationRevision:this.gifters.state().revision};
      case 'gifters/export': return this.gifters.scoreboard();
      case 'gifters/reset': this.gifters.reset();break;
      case 'auction/save': this.auction.save(body);return {notificationRevision:this.auction.state().revision};
      case 'auction/start': this.auction.begin();break;
      case 'auction/end': this.auction.end();break;
      case 'auction/next': this.auction.next();break;
      case 'auction/reset': this.auction.reset();break;
      case 'auction/export': return this.auction.results();
      case 'points/save': this.points.save(body);return {notificationRevision:this.points.state().revision};
      case 'points/export': return this.points.export();
      case 'points/reset': this.points.reset();break;
      case 'points/reset-user': this.points.resetUser(body.userId);break;
      case 'points/adjust': return this.points.adjust(body);
      case 'wheel/save': this.wheel.save(body);return {notificationRevision:this.wheel.state().revision};
      case 'wheel/spin': this.wheel.spinManual(body);break;
      case 'wheel/clear': this.wheel.clearResult();break;
      case 'giveaway/save': this.giveaway.save(body);return {notificationRevision:this.giveaway.state().revision};
      case 'giveaway/draw': this.giveaway.draw();break;
      case 'giveaway/promote': this.giveaway.promote(body.index);break;
      case 'giveaway/auto': return this.giveaway.autoParticipants();
      case 'giveaway/clear': this.giveaway.clearResult();break;
      case 'giveaway/reset': this.giveaway.reset();break;
      case 'quiz/save': this.quiz.save(body);return {notificationRevision:this.quiz.state().revision};
      case 'quiz/upload': return this.quiz.assets.upload(body);
      case 'quiz/start': this.quiz.startRound();break;
      case 'quiz/next': this.quiz.nextQuestion();break;
      case 'quiz/skip': this.quiz.skipQuestion();break;
      case 'quiz/stop': this.quiz.endRound();break;
      case 'quiz/clear': this.quiz.clear();break;
      case 'quiz/reset': this.quiz.reset();break;
      case 'social/save': this.social.save(body);return {notificationRevision:this.social.state().revision};
      case 'social/upload': return this.social.assets.upload(body);
      case 'banners/save': this.banners.save(body);return {notificationRevision:this.banners.state().revision};
      case 'banners/upload': return this.banners.assets.upload(body);
      case 'notifications/fonts/search': return await this.notifications.fonts.search(body.query);
      case 'notifications/fonts/install': return await this.notifications.fonts.install(body.name);
      case 'notifications/upload': return this.notifications.assets.upload(body);
      case 'notifications/save': this.notifications.save(body); break;
      case 'activity/save': this.activity.save(body); return { notificationRevision: this.activity.state().revision };
      case 'activity/test':
        if (!this.activity.test(body.type)) throw new Error('No se pudo añadir el evento de prueba');
        break;
      case 'activity/clear': this.activity.clear(); break;
      case 'activity/reset': this.activity.reset(); break;
      case 'chat/save': this.chat.save(body); return { notificationRevision: this.chat.state().revision };
      case 'chat/test':
        if (!this.chat.test()) throw new Error('No se pudo enviar el comentario de prueba');
        break;
      case 'chat/clear': this.chat.clear(); break;
      case 'notifications/test':
        if (!this.notifications.enqueue(body.type, { user: 'Usuario de prueba', gift: 'Rosa', count: 3, bits: 100, tier: 1, platform: body.platform }, body.config)) throw new Error('Activa esta notificación o libera espacio en la cola');
        break;
      case 'notifications/clear': this.notifications.clear(); break;
      case 'notifications/skip': this.notifications.skip(); break;
      case 'layout/save': this.tools.layout.save(body); break;
      case 'layout/create': return this.tools.layout.create(body);
      case 'layout/save-composition': return this.tools.layout.saveComposition(body);
      case 'layout/rename': return this.tools.layout.rename(body);
      case 'layout/delete': this.tools.layout.deleteComposition(body); break;
      case 'introOutro/save': return this.introOutro.saveDocument(body);
      case 'introOutro/create': return this.introOutro.create(body);
      case 'introOutro/save-composition': return this.introOutro.saveComposition(body);
      case 'introOutro/rename': return this.introOutro.rename(body);
      case 'introOutro/delete': this.introOutro.deleteComposition(body); break;
      case 'introOutro/activate': return this.introOutro.activate(body);
      case 'introOutro/save-settings': return this.introOutro.saveSettings(body);
      case 'introOutro/countdown': return this.introOutro.countdown(body);
      case 'introOutro/mode': return this.introOutro.setMode(body);
      case 'introOutro/brb': return this.introOutro.setBrbVisible(body);
      case 'censor/save': return this.censor.save(body);
      case 'censor/upload': return this.censor.assets.upload(body);
      case 'censor/active': return this.censor.setActive(body);
      case 'settings': this.settings.save(body); this.log('Configuración de voz guardada'); break;
      case 'stream/save': {
        const current = this.settings.read();
        const next = { ...current };
        if (body && Object.hasOwn(body, 'Platforms')) next.Platforms = body.Platforms;
        else if (body && Object.hasOwn(body, 'Platform')) next.Platforms = body.Platform === 'twitch' ? ['twitch'] : ['tiktok'];
        if (body && Object.hasOwn(body, 'TwitchChannel')) next.TwitchChannel = body.TwitchChannel;
        const clientId = body && Object.hasOwn(body, 'TwitchClientId') ? String(body.TwitchClientId).trim() : null;
        if (clientId && !isValidTwitchClientId(clientId)) throw new Error('El Client ID de Twitch no es válido');
        this.settings.save(next);
        if (clientId !== null) {
          const changed = clientId !== this.twitchSecrets.state().clientId;
          this.twitchSecrets.save(clientId);
          if (changed) this.twitch.disconnect();
        }
        this.log('Plataforma del directo guardada');
        break;
      }
      case 'twitch/connect': return this.twitch.connect(origin);
      case 'twitch/disconnect': this.twitch.disconnect(); break;
      case 'tts/preview': this.tts.preview(body.text, body.settings); break;
      case 'tts/remove': this.tts.remove(body.id); break;
      case 'tts/timeout-remove': this.tts.removeTimeout(body.user); break;
      case 'tts/clear': this.tts.queue.length = 0; break;
      case 'tts/windows-voices': this.processes.start('explorer.exe', ['ms-settings:speech']); break;
      case 'tts/refresh': void this.tts.resources.refresh(); break;
      case 'tts/install-pocket':
        if (this.tts.speaker) throw new Error('Espera a que termine la lectura antes de preparar Pocket TTS');
        void this.tts.resources.installPocket(); break;
      case 'test':
        if (typeof body.text !== 'string') throw new Error('El comentario debe ser texto');
        this.log(this.tts.enqueue('prueba', body.text)); break;
      case 'pause': this.tts.pause(); break;
      case 'skip': await this.tts.stop(false); break;
      case 'stop': await this.tts.stop(true); break;
      case 'connect': return this.tts.connect();
      case 'verify/restart': return this.tts.restartVerification();
      case 'verify/cancel': await this.tts.cancelVerification(); break;
      case 'tiktok/unverify': this.tts.unverify(); break;
      case 'disconnect': await this.tts.disconnect(); break;
      case 'install':
        if (this.tts.bridge) throw new Error('Desconecta el LIVE antes de instalar');
        void this.tts.install(); break;
      case 'start': {
        if (!Object.hasOwn(this.tools, body.tool)) throw new Error('Herramienta desconocida');
        // The request acknowledges launch; readiness is reported in the event stream.
        void this.tools[body.tool].start().catch(error => this.log(error.message)); break;
      }
      default: return false;
    }
    this.changed(); return true;
  }
  async close() {
    this.closing = true;
    this.twitch.close();
    await this.tools.ads?.stop?.().catch(error => this.log(error.message));
    this.riot.close();
    this.spotify.close();
    this.notifications.close();
    this.activity.close();
    this.chat.close();
    this.introOutro.close();
    this.censor.close();
    this.likes.close();
    this.viewerCounter.close();
    this.gifters.close();
    this.auction.close();
    this.points.close();
    this.wheel.close();
    this.giveaway.close();
    this.quiz.close();
    this.social.close();
    this.banners.close();
    this.commands.close();
    await this.tts.close();
    await this.processes.close();
    this.removeAllListeners();
  }
}

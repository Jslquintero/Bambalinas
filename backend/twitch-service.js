import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const tokenUrl = 'https://id.twitch.tv/oauth2/token';
const authorizeUrl = 'https://id.twitch.tv/oauth2/authorize';
const helixUrl = 'https://api.twitch.tv/helix';
const eventSubUrl = 'wss://eventsub.wss.twitch.tv/ws';
const scopes = ['moderator:read:followers', 'channel:read:subscriptions', 'bits:read', 'channel:read:redemptions', 'channel:manage:redemptions', 'user:read:chat', 'user:write:chat'];
const subscriptions = [
  ['channel.follow', 2],
  ['channel.subscribe', 1],
  ['channel.subscription.gift', 1],
  ['channel.subscription.message', 1],
  ['channel.cheer', 1],
  ['channel.channel_points_custom_reward_redemption.add', 1],
  ['channel.chat.message', 1],
  ['stream.online', 1],
  ['stream.offline', 1],
];

// Traduce los eventos de Twitch EventSub al vocabulario común de alertas.
// Los equivalentes son: seguir → follow, suscripción → sub y bits → gift.
export function mapTwitchEvent(type, event = {}) {
  const common = { platform: 'twitch' };
  switch (type) {
    case 'channel.follow':
      return { ...common, kind: 'follow', userId: event.user_id || event.user_login, user: event.user_name || event.user_login };
    case 'channel.subscribe':
      return { ...common, kind: 'sub', subKind: event.is_gift ? 'gift' : 'subscribe', isGift: Boolean(event.is_gift), tier: event.tier, userId: event.user_id, user: event.user_name };
    case 'channel.subscription.gift':
      return { ...common, kind: 'sub', subKind: 'gift', bulk: true, count: Number(event.total) || 1, tier: event.tier, userId: event.user_id, user: event.is_anonymous ? 'Anónimo' : event.user_name };
    case 'channel.subscription.message':
      return { ...common, kind: 'sub', subKind: 'resub', months: Number(event.cumulative_months) || 0, tier: event.tier, userId: event.user_id, user: event.user_name };
    case 'channel.cheer': {
      const bits = Number(event.bits) || 0;
      return { ...common, kind: 'gift', gift: 'Bits', count: bits, bits, userId: event.user_id || (event.is_anonymous ? 'anonymous' : event.user_login), user: event.is_anonymous ? 'Anónimo' : event.user_name };
    }
    case 'channel.channel_points_custom_reward_redemption.add':
      return {
        ...common,
        kind: 'redeem',
        redemptionId: String(event.id || '').slice(0, 128),
        rewardId: String(event.reward?.id || '').slice(0, 128),
        rewardTitle: String(event.reward?.title || '').slice(0, 100),
        cost: Number(event.reward?.cost) || 0,
        input: String(event.user_input || '').slice(0, 200),
        userId: event.user_id || event.user_login,
        user: event.user_name || event.user_login,
      };
    case 'channel.chat.message': {
      const message = event.message || {};
      return {
        ...common,
        kind: 'comment',
        messageId: String(event.message_id || ''),
        userId: event.chatter_user_id || event.chatter_user_login,
        user: event.chatter_user_name || event.chatter_user_login,
        text: String(message.text || ''),
      };
    }
    case 'stream.online':
      return { ...common, kind: 'stream', live: true, streamId: String(event.id || ''), userId: event.broadcaster_user_id || event.broadcaster_user_login, user: event.broadcaster_user_login };
    case 'stream.offline':
      return { ...common, kind: 'stream', live: false, userId: event.broadcaster_user_id || event.broadcaster_user_login, user: event.broadcaster_user_login };
    default:
      return null;
  }
}

function stateOfSocket(socket) {
  return typeof socket?.readyState === 'number' ? socket.readyState : 1;
}

// Servicio común para que los módulos consulten la configuración, la conexión
// y los eventos de Twitch sin acoplarse al almacén seguro ni a los ajustes.
export class TwitchService {
  constructor({ settings, secrets, fetch: fetchImpl, WebSocket: WebSocketImpl, now = () => Date.now(), log = () => {}, changed = () => {} } = {}) {
    this.settings = settings;
    this.secrets = secrets;
    this.fetch = fetchImpl || globalThis.fetch;
    this.WebSocket = WebSocketImpl || globalThis.WebSocket;
    this.now = now;
    this.log = log;
    this.changed = changed;
    this.connected = false;
    this.connecting = false;
    this.user = null;
    this.error = '';
    this.listeners = new Set();
    this.pending = null;
    this.socket = null;
    this.sessionId = '';
    this.subscribed = new Set();
    this.live = false;
    this.liveStartedAt = 0;
    this.liveRevision = 0;
    this.streamId = '';
    this.lastChat = null;
    this.chatCount = 0;
    this.viewerTimer = null;
    this.closed = false;
    this.session = typeof secrets?.sessionState === 'function' ? secrets.sessionState() : null;
    this.user = this.session?.user || null;
  }

  state() {
    const secrets = this.secrets.state();
    const settings = this.settings.read();
    return {
      clientId: secrets.clientId,
      configured: secrets.configured,
      error: this.error || secrets.error,
      channel: settings.TwitchChannel,
      platforms: settings.Platforms,
      connected: this.connected,
      connecting: this.connecting,
      live: this.live,
      liveStartedAt: this.liveStartedAt,
      user: this.user?.display_name || this.session?.user?.display_name || '',
      login: this.user?.login || this.session?.user?.login || '',
      expiresAt: Number(this.session?.expiresAt) || 0,
      eventTypes: [...this.subscribed],
      chat: {
        subscribed: this.connected && this.subscribed.has('channel.chat.message'),
        count: this.chatCount,
        last: this.lastChat,
      },
    };
  }

  channel() {
    return this.settings.read().TwitchChannel;
  }

  platforms() {
    return this.settings.read().Platforms;
  }

  isConnected() {
    return this.connected;
  }

  onEvent(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event) {
    for (const listener of this.listeners) {
      try { listener(event); }
      catch (error) { this.log('Twitch: ' + error.message); }
    }
  }

  clientId() {
    return this.secrets.state().clientId;
  }

  headers() {
    return { 'Client-Id': this.clientId(), Authorization: 'Bearer ' + this.session.accessToken };
  }

  async request(url, options = {}) {
    if (!this.fetch) throw new Error('La conexión con Twitch no está disponible en este equipo.');
    const response = await this.fetch(url, options);
    const body = await response.json().catch(() => ({}));
    return { response, body };
  }

  async token(fields) {
    const { response, body } = await this.request(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...fields, client_id: this.clientId() }).toString(),
    });
    if (!response.ok || !body.access_token) throw new Error('Twitch no pudo completar la autorización. Inténtalo de nuevo.');
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token || '',
      expiresAt: this.now() + (Number(body.expires_in) || 0) * 1000,
    };
  }

  async loadUser() {
    const { response, body } = await this.request(helixUrl + '/users', { headers: this.headers() });
    const user = body?.data?.[0];
    if (!response.ok || !user) throw new Error('No se pudo leer el canal de Twitch.');
    return user;
  }

  // Fotos de perfil para los viewers del sorteo. Helix admite hasta 100 IDs
  // por consulta, así que se piden por lotes y se ignora cualquier fallo.
  async profileImages(ids = []) {
    const wanted = [...new Set((Array.isArray(ids) ? ids : [])
      .map(value => String(value ?? '').trim())
      .filter(value => /^\d{1,32}$/.test(value)))];
    if (!wanted.length || !this.session?.accessToken) return {};
    const images = {};
    for (let index = 0; index < wanted.length; index += 100) {
      const query = new URLSearchParams();
      for (const id of wanted.slice(index, index + 100)) query.append('id', id);
      try {
        const { response, body } = await this.request(helixUrl + '/users?' + query, { headers: this.headers() });
        if (!response.ok) continue;
        for (const user of body?.data || []) {
          if (user?.id && user?.profile_image_url) images[String(user.id)] = user.profile_image_url;
        }
      } catch (error) {
        this.log('Twitch: ' + error.message);
      }
    }
    return images;
  }

  setLive(live, streamId = '', startedAt = 0) {
    const next = Boolean(live);
    const wasLive = this.live;
    this.live = next;
    this.liveStartedAt = next ? (startedAt || this.liveStartedAt || this.now()) : 0;
    this.streamId = next ? (streamId || this.streamId) : '';
    this.liveRevision++;
    if (next && !wasLive) this.startViewerPoll();
    else if (!next) this.stopViewerPoll();
    this.changed();
  }

  // EventSub no envía el número de espectadores: se consulta Helix cada minuto
  // mientras el canal está en directo para que Actividad pueda mostrarlo.
  startViewerPoll() {
    if (this.viewerTimer || this.closed) return;
    this.viewerTimer = setInterval(() => { void this.pollViewers(); }, 60000);
    this.viewerTimer.unref?.();
  }

  stopViewerPoll() {
    if (!this.viewerTimer) return;
    clearInterval(this.viewerTimer);
    this.viewerTimer = null;
  }

  async pollViewers() {
    const login = this.user?.login || this.channel();
    if (!this.live || !login || !this.session?.accessToken) return false;
    const query = new URLSearchParams({ user_login: login });
    try {
      const { response, body } = await this.request(helixUrl + '/streams?' + query, { headers: this.headers() });
      if (!response.ok) return false;
      const stream = body?.data?.[0];
      const count = Math.floor(Number(stream?.viewer_count));
      if (!Number.isFinite(count) || count < 0) return false;
      this.emit({ platform: 'twitch', kind: 'viewers', viewers: count });
      return true;
    } catch (error) {
      this.log('Twitch: ' + error.message);
      return false;
    }
  }

  // EventSub solo avisa de los cambios, así que al conectar se consulta si el
  // canal ya estaba emitiendo en ese momento.
  async checkLive() {
    const login = this.user?.login || this.channel();
    if (!login || !this.session?.accessToken) return false;
    const revision = this.liveRevision;
    const query = new URLSearchParams({ user_login: login });
    try {
      const { response, body } = await this.request(helixUrl + '/streams?' + query, { headers: this.headers() });
      if (!response.ok) return false;
      // Un evento en vivo recibido mientras se consultaba Helix tiene prioridad.
      if (this.liveRevision !== revision) return this.live;
      const stream = body?.data?.[0];
      const live = stream?.type === 'live';
      if (live) {
        this.setLive(true, String(stream.id || ''), Date.parse(stream.started_at || '') || 0);
        const count = Math.floor(Number(stream.viewer_count));
        if (Number.isFinite(count) && count >= 0) this.emit({ platform: 'twitch', kind: 'viewers', viewers: count });
      } else if (this.live) this.setLive(false);
      return live;
    } catch (error) {
      this.log('Twitch: ' + error.message);
      return false;
    }
  }

  async connect(origin) {
    if (this.connected || this.connecting) throw new Error('Twitch ya está conectado.');
    const clientId = this.clientId();
    if (!clientId) throw new Error('Guarda primero el Client ID de Twitch.');
    if (!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(origin || '')) throw new Error('Abre el panel desde 127.0.0.1 o localhost.');
    this.error = '';
    this.changed();
    if (this.session?.accessToken && Number(this.session.expiresAt) > this.now() + 60000) {
      this.connecting = true;
      try {
        this.user = this.session.user || await this.loadUser();
        await this.openSocket();
        return { connected: true };
      } catch (error) {
        this.connecting = false;
        this.error = error.message;
        this.changed();
        throw error;
      }
    }
    if (this.session?.refreshToken) {
      this.connecting = true;
      try {
        const token = await this.token({ grant_type: 'refresh_token', refresh_token: this.session.refreshToken });
        this.session = { ...this.session, ...token };
        this.user = this.session.user || await this.loadUser();
        this.secrets.saveSession?.({ ...this.session, user: this.user });
        await this.openSocket();
        return { connected: true };
      } catch {
        this.session = null;
        this.user = null;
        this.secrets.clearSession?.();
      } finally {
        this.connecting = false;
      }
    }
    const verifier = randomBytes(48).toString('base64url');
    const state = randomBytes(32).toString('hex');
    // Twitch solo permite HTTP para localhost (no para 127.0.0.1), así que el
    // callback se registra siempre en localhost; ambos apuntan al mismo servidor.
    const redirectUri = `http://localhost:${new URL(origin).port}/api/twitch/callback`;
    this.pending = { verifier, state, redirectUri, expiresAt: this.now() + 600000 };
    const url = new URL(authorizeUrl);
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: this.pending.redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      force_verify: 'true',
    }).toString();
    this.changed();
    return { authorizationUrl: url.href };
  }

  async callback(params) {
    const state = params.get('state') || '';
    if (!this.pending || this.pending.expiresAt < this.now() || Buffer.byteLength(state) !== Buffer.byteLength(this.pending.state) || !timingSafeEqual(Buffer.from(state), Buffer.from(this.pending.state))) throw new Error('Conexión de Twitch inválida o vencida. Vuelve al panel e inténtalo de nuevo.');
    const pending = this.pending;
    this.pending = null;
    this.error = '';
    if (params.has('error')) {
      this.error = 'No se autorizó la conexión con Twitch.';
      this.changed();
      return;
    }
    const code = params.get('code');
    if (!code || code.length > 4096) throw new Error('Twitch no entregó un código válido.');
    this.connecting = true;
    try {
      const token = await this.token({ grant_type: 'authorization_code', code, redirect_uri: pending.redirectUri, code_verifier: pending.verifier });
      this.session = token;
      this.user = await this.loadUser();
      this.secrets.saveSession?.({ ...this.session, user: this.user });
      await this.openSocket();
    } catch (error) {
      this.error = error.message;
      this.connected = false;
      this.log('Twitch: ' + error.message);
    } finally {
      this.connecting = false;
      this.changed();
    }
  }

  async openSocket(url = eventSubUrl, resubscribe = true) {
    if (!this.WebSocket) throw new Error('La conexión con Twitch no está disponible en este equipo.');
    return new Promise((resolve, reject) => {
      let settled = false;
      const socket = new this.WebSocket(url);
      this.socket = socket;
      if (resubscribe) this.subscribed.clear();
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { socket.close(); } catch {}
        reject(new Error('Twitch no respondió a tiempo.'));
      }, 15000);
      timer.unref?.();
      const fail = message => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        reject(new Error(message));
      };
      socket.addEventListener('message', event => {
        let message;
        try { message = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8')); }
        catch { return; }
        const type = message?.metadata?.message_type;
        if (type === 'session_welcome') {
          this.sessionId = message.payload?.session?.id || '';
          this.connected = true;
          this.connecting = false;
          this.error = '';
          this.changed();
          if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          if (resubscribe) this.subscribeAll().catch(error => this.log('Twitch: ' + error.message));
          this.checkLive().catch(error => this.log('Twitch: ' + error.message));
        } else if (type === 'session_reconnect') {
          const next = message.payload?.session?.reconnect_url;
          if (next) this.reconnect(next);
        } else if (type === 'notification') {
          const payload = message.payload?.event || {};
          const mapped = mapTwitchEvent(message.payload?.subscription?.type, payload);
          if (mapped) {
            if (mapped.kind === 'stream') this.setLive(mapped.live, mapped.streamId);
            if (!mapped.messageId && message.metadata?.message_id) mapped.messageId = String(message.metadata.message_id);
            // Los mensajes del propio canal se marcan para que el centro los
            // ignore: el bot responde con la cuenta del canal y no debe
            // procesarse a sí mismo.
            if (mapped.kind === 'comment' && this.user?.id && payload.chatter_user_id === this.user.id) mapped.self = true;
            mapped.receivedAt = this.now();
            if (mapped.kind === 'comment') {
              this.chatCount++;
              this.lastChat = {
                at: mapped.receivedAt,
                user: String(mapped.user || '').slice(0, 80),
                text: String(mapped.text || '').slice(0, 140),
                self: Boolean(mapped.self),
              };
              this.changed();
            }
            this.emit(mapped);
          }
        } else if (type === 'revocation') {
          const revoked = message.payload?.subscription?.type;
          if (revoked) this.subscribed.delete(revoked);
          this.changed();
        }
      });
      socket.addEventListener('close', () => {
        if (this.socket !== socket) return;
        this.socket = null;
        this.connected = false;
        this.sessionId = '';
        this.live = false;
        this.liveStartedAt = 0;
        this.stopViewerPoll();
        this.liveRevision++;
        this.streamId = '';
        if (!settled) fail('No se pudo conectar con Twitch.');
        else if (!this.closed) {
          this.error = 'La conexión con Twitch se cerró. Vuelve a conectar.';
          this.changed();
        }
      });
      socket.addEventListener('error', () => {
        fail('No se pudo conectar con Twitch.');
      });
    });
  }

  reconnect(url) {
    const previous = this.socket;
    this.openSocket(url, false)
      .then(() => { try { previous?.close(); } catch {} })
      .catch(error => { this.error = error.message; this.changed(); });
  }

  async subscribeAll() {
    const broadcaster = this.user?.id;
    if (!broadcaster) return;
    for (const [type, version] of subscriptions) {
      const condition = type === 'channel.follow'
        ? { broadcaster_user_id: broadcaster, moderator_id: broadcaster }
        : type === 'channel.chat.message'
          ? { broadcaster_user_id: broadcaster, user_id: broadcaster }
          : { broadcaster_user_id: broadcaster };
      // Un fallo puntual en una suscripción no debe impedir las demás.
      try { await this.subscribe(type, version, condition); }
      catch (error) { this.log(`Twitch no activó ${type}: ${error.message}`); }
    }
  }

  async subscribe(type, version, condition) {
    const { response, body } = await this.request(helixUrl + '/eventsub/subscriptions', {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, version, condition, transport: { method: 'websocket', session_id: this.sessionId } }),
    });
    if (!response.ok && response.status !== 409) {
      if (response.status === 401) this.error = 'La sesión de Twitch venció. Vuelve a conectar.';
      else if (response.status === 403) this.error = 'Twitch necesita permisos nuevos. Desconecta y vuelve a conectar.';
      this.log(`Twitch no activó ${type}: ${body?.message || response.status}`);
      this.changed();
      return false;
    }
    this.subscribed.add(type);
    this.changed();
    return true;
  }

  async updateRedemption(status, { rewardId, redemptionId } = {}) {
    const broadcaster = this.user?.id;
    if (!this.session?.accessToken || !broadcaster || !rewardId || !redemptionId) return false;
    if (!['FULFILLED', 'CANCELED'].includes(status)) return false;
    const query = new URLSearchParams({ broadcaster_id: broadcaster, reward_id: String(rewardId), id: String(redemptionId) });
    const { response, body } = await this.request(helixUrl + '/channel_points/custom_rewards/redemptions?' + query, {
      method: 'PATCH',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      this.log(`Twitch no pudo ${status === 'CANCELED' ? 'reembolsar' : 'marcar'} el canje: ${body?.message || response.status}`);
      return false;
    }
    return true;
  }

  fulfillRedemption(redemption) {
    return this.updateRedemption('FULFILLED', redemption);
  }

  cancelRedemption(redemption) {
    return this.updateRedemption('CANCELED', redemption);
  }

  async sendChat(text) {
    const broadcaster = this.user?.id;
    const message = String(text ?? '').trim().slice(0, 500);
    if (!this.session?.accessToken || !broadcaster || !message) return false;
    const { response, body } = await this.request(helixUrl + '/chat/messages', {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ broadcaster_id: broadcaster, sender_id: broadcaster, message }),
    });
    if (!response.ok) {
      this.log(`Twitch no pudo enviar el mensaje al chat: ${body?.message || response.status}`);
      return false;
    }
    return true;
  }

  disconnect() {
    this.connected = false;
    this.connecting = false;
    this.sessionId = '';
    this.subscribed.clear();
    this.live = false;
    this.liveStartedAt = 0;
    this.stopViewerPoll();
    this.liveRevision++;
    this.streamId = '';
    this.lastChat = null;
    this.chatCount = 0;
    this.error = '';
    this.user = null;
    this.session = null;
    this.pending = null;
    const socket = this.socket;
    this.socket = null;
    try { if (socket && stateOfSocket(socket) < 2) socket.close(); } catch {}
    this.secrets.clearSession?.();
    this.changed();
    return false;
  }

  close() {
    this.closed = true;
    this.stopViewerPoll();
    const socket = this.socket;
    this.socket = null;
    this.connected = false;
    this.connecting = false;
    this.live = false;
    this.liveStartedAt = 0;
    this.liveRevision++;
    this.streamId = '';
    this.lastChat = null;
    this.chatCount = 0;
    try { if (socket && stateOfSocket(socket) < 2) socket.close(); } catch {}
    this.listeners.clear();
  }
}

// Servicio común para que los módulos consulten la configuración y el estado
// de Twitch sin acoplarse al almacén seguro ni a los ajustes internos.
export class TwitchService {
  constructor({ settings, secrets }) {
    this.settings = settings;
    this.secrets = secrets;
    this.connected = false;
    this.connecting = false;
  }

  state() {
    const secrets = this.secrets.state();
    const settings = this.settings.read();
    return {
      clientId: secrets.clientId,
      configured: secrets.configured,
      error: secrets.error,
      channel: settings.TwitchChannel,
      platforms: settings.Platforms,
      connected: this.connected,
      connecting: this.connecting,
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

  connect() {
    throw new Error('La conexión con Twitch todavía no está disponible.');
  }

  disconnect() {
    this.connected = false;
    this.connecting = false;
    return false;
  }

  onEvent() {
    // Reservado para el conector de EventSub/chat. Devuelve una desuscripción.
    return () => {};
  }
}

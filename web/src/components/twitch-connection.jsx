import { useEffect, useState } from 'react';
import { AlertTriangle, CircleHelp, Eye, EyeOff } from 'lucide-react';
import { Button, Input } from './ui';
import { Field } from './fields';

const clientIdPattern = /^[a-z0-9]{20,64}$/i;
const channelPattern = /^[a-z0-9_]{1,64}$/;

export function TwitchConnectionPanel({ state, online, api, onHelp, notice }) {
  const savedClientId = state?.twitch?.clientId || '';
  const savedChannel = state?.twitch?.channel ?? state?.settings?.TwitchChannel ?? '';
  const [clientId, setClientId] = useState(savedClientId);
  const [channel, setChannel] = useState(savedChannel);
  const [showClientId, setShowClientId] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setClientId(savedClientId); }, [savedClientId]);
  useEffect(() => { setChannel(savedChannel); }, [savedChannel]);
  const client = clientId.trim();
  const normalizedChannel = channel.trim().replace(/^@/, '').toLowerCase();
  const clientValid = !client || clientIdPattern.test(client);
  const channelValid = !normalizedChannel || channelPattern.test(normalizedChannel);
  const dirty = client !== savedClientId || normalizedChannel !== savedChannel;
  const canSave = online && !busy && dirty && clientValid && channelValid;
  async function save() {
    if (!canSave) return;
    setBusy(true);
    try {
      const currentPlatforms = Array.isArray(state?.twitch?.platforms)
        ? state.twitch.platforms.filter(id => id === 'tiktok' || id === 'twitch')
        : Array.isArray(state?.settings?.Platforms)
          ? state.settings.Platforms.filter(id => id === 'tiktok' || id === 'twitch')
          : [];
      const nextPlatforms = currentPlatforms.includes('twitch') ? currentPlatforms : [...currentPlatforms, 'twitch'];
      if (await api('stream/save', { Platforms: nextPlatforms, TwitchClientId: client, TwitchChannel: normalizedChannel })) {
        setShowClientId(false);
        notice?.('Configuración de Twitch guardada.');
      }
    } finally {
      setBusy(false);
    }
  }
  return <div className="stream-panel-content twitch-connection-panel">
    <div className="stream-warning" role="note">
      <AlertTriangle size={17} aria-hidden="true"/>
      <div>
        <strong>El Client ID es público y único.</strong>
        <p>Identifica a tu aplicación de Twitch. No es una contraseña, pero lo ocultamos en pantalla y lo guardamos cifrado en este equipo con tu usuario de Windows. Nunca escribas el Client Secret en este campo.</p>
      </div>
    </div>
    {state?.twitch?.error && <p className="error" role="alert">{state.twitch.error}</p>}
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <Field label="Client ID de Twitch" hint="Está en la consola de desarrolladores de Twitch, dentro de tu aplicación.">
        {id => <div className="twitch-secret">
          <Input id={id} type={showClientId ? 'text' : 'password'} value={clientId} onChange={event => setClientId(event.target.value)} placeholder="Client ID de tu aplicación" autoComplete="off" spellCheck={false} maxLength={64} disabled={busy || !online}/>
          <button type="button" className="twitch-secret-toggle" disabled={busy || !online} aria-label={showClientId ? 'Ocultar Client ID' : 'Mostrar Client ID'} aria-pressed={showClientId} title={showClientId ? 'Ocultar Client ID' : 'Mostrar Client ID'} onClick={() => setShowClientId(value => !value)}>
            {showClientId ? <EyeOff size={15}/> : <Eye size={15}/>}
          </button>
        </div>}
      </Field>
      <Field label="Canal de Twitch" hint="Nombre del canal donde se hará el directo, sin @.">
        {id => <Input id={id} value={channel} onChange={event => setChannel(event.target.value)} placeholder="tucanal" autoComplete="off" spellCheck={false} maxLength={64} disabled={busy || !online}/>}
      </Field>
      <p className="inline-note" role="status"><span className={savedClientId ? 'online-dot' : 'offline-dot'}/>{savedClientId ? 'Client ID guardado de forma segura' : 'Falta guardar el Client ID'}</p>
      <div className="actions">
        <Button type="submit" disabled={!canSave}>{busy ? 'Guardando…' : 'Guardar'}</Button>
        <Button variant="outline" onClick={onHelp}><CircleHelp size={15}/>¿Cómo consigo el Client ID?</Button>
      </div>
      {!clientValid && <p className="error" role="alert">El Client ID debe tener entre 20 y 64 letras o números.</p>}
      {!channelValid && <p className="error" role="alert">El canal solo puede tener letras, números y guiones bajos.</p>}
    </form>
    <p className="help">La conexión de eventos de Twitch se activará en una próxima actualización; estos datos quedarán guardados.</p>
  </div>;
}

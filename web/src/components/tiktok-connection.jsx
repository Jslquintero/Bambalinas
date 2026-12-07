import { useEffect, useRef, useState } from 'react';
import { Button, Input } from './ui';
import { Field } from './fields';

export function TikTokConnectionPanel({ state, online, api, notice }) {
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const t = state?.tts;
  const saved = state?.settings?.Username || '';
  useEffect(() => { setUsername(saved); }, [saved]);
  useEffect(() => { input.current?.focus(); }, []);
  const live = online && t?.connected;
  const verification = t?.verification;
  const verified = Boolean(t?.verified);
  const status = !online ? 'Sin conexión con el servidor' : t?.connected ? 'Conectado' : verification?.state === 'pending' ? 'Verificando…' : t?.connecting ? 'Conectando…' : t?.installing ? 'Instalando…' : 'Sin conectar';
  const normalized = username.trim().replace(/^@/, '').toLowerCase();
  const dirty = normalized !== saved;
  const locked = !online || busy || t?.installing;
  const needsPreparation = t && (!t.connector || t.lastError?.startsWith('El entorno Python del conector'));
  const canSave = Boolean(normalized) && dirty && !locked;

  async function save() {
    if (!canSave) return;
    setBusy(true);
    try {
      if (await api('settings', { ...state.settings, Username: normalized })) notice?.('Usuario de TikTok guardado.');
    } finally {
      setBusy(false);
    }
  }

  async function prepare() {
    if (locked) return;
    setBusy(true);
    try { await api('install'); } finally { setBusy(false); }
  }

  return <div className="stream-panel-content tiktok-connection-panel">
    <p className="muted">Guarda el usuario de TikTok. Al pulsar conectar en el menú superior, Stream Buddy te pedirá un código para confirmar que la cuenta es tuya.</p>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <Field label="Usuario de TikTok">{id => <Input ref={input} id={id} value={username} onChange={event => setUsername(event.target.value)} placeholder="Usuario sin @" autoComplete="off" required disabled={busy || !online}/>}</Field>
      <p className="inline-note" role="status"><span className={live ? 'online-dot' : 'offline-dot'}/>{online ? status : 'Esperando al servidor…'}</p>
      <div className="actions">
        <Button type="submit" disabled={!canSave}>{busy ? 'Guardando…' : 'Guardar'}</Button>
        {needsPreparation && <Button variant="outline" disabled={locked} onClick={() => void prepare()}>{t.installing ? 'Preparando…' : 'Preparar TikTok'}</Button>}
      </div>
      {dirty && <p className="help">Pulsa Guardar para usar este usuario la próxima vez que conectes TikTok. Cambiar de usuario exige verificar la cuenta otra vez.</p>}
      {needsPreparation && <p className="help">La preparación inicial requiere Python e Internet.</p>}
    </form>
    <div className="tiktok-verify-state">
      <p className="inline-note" role="status">
        <span className={verified ? 'online-dot' : 'offline-dot'}/>
        {verified ? 'Cuenta verificada @' + saved + '. Solo se leerá el chat de ese LIVE.'
          : verification?.state === 'pending' ? 'Verificando @' + verification.uniqueId + ': escribe el código en el chat de tu LIVE.'
            : 'Cuenta sin verificar. Pulsa Conectar y escribe el código en el chat de tu propio LIVE.'}
      </p>
      {verified && <Button variant="outline" size="sm" disabled={!online || Boolean(t?.connected || t?.connecting)} onClick={() => void api('tiktok/unverify')}>Cambiar de cuenta</Button>}
    </div>
    {t?.lastError && <p className="error" role="alert">{t.lastError}</p>}
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import { Button, Input } from './ui';
import { Field } from './fields';

export function TikTokConnectionPanel({ state, online, api }) {
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const t = state?.tts;
  useEffect(() => { setUsername(state?.settings?.Username || ''); }, [state?.settings?.Username]);
  useEffect(() => { input.current?.focus(); }, []);
  const live = online && t?.connected;
  const status = !online ? 'Sin conexión con el servidor' : t?.connected ? 'Conectado' : t?.connecting ? 'Conectando…' : t?.installing ? 'Instalando…' : 'Sin conectar';
  const run = async action => { setBusy(true); try { await action(); } finally { setBusy(false); } };
  const locked = !online || busy || t?.installing;
  const needsPreparation = t && (!t.connector || t.lastError?.startsWith('El entorno Python del conector'));
  return <div className="stream-panel-content tiktok-connection-panel">
    <p className="muted">Conecta tu comunidad a todo el estudio. Tu LIVE debe estar activo y público; no necesitas contraseña.</p>
    <form onSubmit={e => { e.preventDefault(); if (locked || needsPreparation || !t?.connector || t.connected || t.connecting || !username.trim()) return; void run(async () => { if (await api('settings', { ...state.settings, Username: username.trim().replace(/^@/, '') })) await api('connect'); }); }}>
      <Field label="Usuario de TikTok">{id => <Input ref={input} id={id} value={username} onChange={e => setUsername(e.target.value)} placeholder="Usuario sin @" autoComplete="off" required disabled={locked || t?.connected || t?.connecting}/>}</Field>
      <p className="inline-note" role="status"><span className={live ? 'online-dot' : 'offline-dot'}/>{online ? status : 'Esperando al servidor…'}</p>
      <div className="actions">
        {needsPreparation
          ? <Button disabled={locked || t.connected || t.connecting} onClick={() => run(() => api('install'))}>{busy || t.installing ? 'Preparando…' : 'Preparar TikTok'}</Button>
          : <Button type="submit" disabled={locked || !t?.connector || t?.connected || t?.connecting || !username.trim()}>{busy ? 'Procesando…' : 'Conectar'}</Button>}
        <Button variant="outline" disabled={locked || (!t?.connected && !t?.connecting)} onClick={() => run(() => api('disconnect'))}>Desconectar</Button>
      </div>
      {needsPreparation && <p className="help">La preparación inicial requiere Python e Internet.</p>}
    </form>
    {t?.lastError && <p className="error" role="alert">{t.lastError}</p>}
  </div>;
}

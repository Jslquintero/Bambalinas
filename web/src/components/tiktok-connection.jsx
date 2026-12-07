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
  const status = !online ? 'Sin conexión con el servidor' : t?.connected ? 'Conectado' : t?.connecting ? 'Conectando…' : t?.installing ? 'Instalando…' : 'Sin conectar';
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
    <p className="muted">Guarda el usuario de TikTok. Stream Buddy lo usará cuando pulses conectar en el menú superior con el LIVE activo.</p>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <Field label="Usuario de TikTok">{id => <Input ref={input} id={id} value={username} onChange={event => setUsername(event.target.value)} placeholder="Usuario sin @" autoComplete="off" required disabled={busy || !online}/>}</Field>
      <p className="inline-note" role="status"><span className={live ? 'online-dot' : 'offline-dot'}/>{online ? status : 'Esperando al servidor…'}</p>
      <div className="actions">
        <Button type="submit" disabled={!canSave}>{busy ? 'Guardando…' : 'Guardar'}</Button>
        {needsPreparation && <Button variant="outline" disabled={locked} onClick={() => void prepare()}>{t.installing ? 'Preparando…' : 'Preparar TikTok'}</Button>}
      </div>
      {dirty && <p className="help">Pulsa Guardar para usar este usuario la próxima vez que conectes TikTok.</p>}
      {needsPreparation && <p className="help">La preparación inicial requiere Python e Internet.</p>}
    </form>
    {t?.lastError && <p className="error" role="alert">{t.lastError}</p>}
  </div>;
}

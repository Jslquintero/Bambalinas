import { useEffect, useRef, useState } from 'react';
import { Check, ClipboardCopy, ExternalLink, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { Button } from './ui';
import './tiktok-verify.css';

const clock = seconds => {
  const value = Math.max(0, Math.floor(seconds));
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
};

// Aviso no bloqueante: el usuario tiene que cambiar a TikTok para escribir el
// código en su propio LIVE, así que no se le puede congelar la aplicación.
export function TikTokVerifyDialog({ state, online, api, notice }) {
  const verification = state?.tts?.verification;
  const status = verification?.state;
  const code = verification?.code || '';
  const uniqueId = verification?.uniqueId || '';
  const deadline = verification?.deadline || 0;
  const [copied, setCopied] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const [celebrate, setCelebrate] = useState(false);
  const previous = useRef(null);
  const visible = Boolean(online && !hidden && (status === 'pending' || status === 'error')) || Boolean(online && celebrate);

  useEffect(() => {
    const was = previous.current;
    previous.current = status || null;
    if (was === 'pending' && status === 'verified') {
      setCelebrate(true);
      const timer = window.setTimeout(() => setCelebrate(false), 2400);
      return () => window.clearTimeout(timer);
    }
  }, [status]);

  useEffect(() => {
    if (status === 'pending') { setHidden(false); setCopied(false); }
  }, [status, code]);

  // Si el usuario oculta el aviso, puede recuperarlo desde el menú de conexión.
  useEffect(() => {
    const show = () => setHidden(false);
    window.addEventListener('live-studio:verify', show);
    return () => window.removeEventListener('live-studio:verify', show);
  }, []);

  useEffect(() => {
    if (!visible) return;
    document.body.classList.add('has-tiktok-verify');
    return () => document.body.classList.remove('has-tiktok-verify');
  }, [visible]);

  useEffect(() => {
    if (status !== 'pending' || !deadline) { setLeft(0); return; }
    const tick = () => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [status, deadline]);

  if (!visible) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      notice?.('Código copiado. Pégalo en el chat de tu LIVE.');
    } catch {
      notice?.('No se pudo copiar el código. Escríbelo a mano.', { type: 'error' });
    }
  }

  async function restart() {
    if (busy) return;
    setBusy(true);
    try { await api('verify/restart'); } finally { setBusy(false); }
  }

  async function cancel() {
    if (busy) return;
    setBusy(true);
    try { await api('verify/cancel'); } finally { setBusy(false); setHidden(true); }
  }

  if (celebrate) return <section className="tiktok-verify is-verified" role="status" aria-live="polite">
    <div className="tiktok-verify-head">
      <span className="tiktok-verify-icon"><Check size={18} aria-hidden="true"/></span>
      <div><h2 id="tiktok-verify-title">Cuenta verificada</h2><p>Solo se leerá el chat de @{uniqueId}.</p></div>
    </div>
  </section>;

  return <section className="tiktok-verify" role="dialog" aria-labelledby="tiktok-verify-title" aria-live="polite">
    <div className="tiktok-verify-head">
      <span className="tiktok-verify-icon"><ShieldCheck size={18} aria-hidden="true"/></span>
      <div>
        <h2 id="tiktok-verify-title">{status === 'error' ? 'No se pudo verificar la cuenta' : 'Verifica que la cuenta es tuya'}</h2>
        <p>{status === 'error'
          ? verification?.message || 'Vuelve a intentarlo con un código nuevo.'
          : <>Abre tu LIVE y escribe el código en el chat como <strong>dueño de la sala</strong>. Si escribes desde TikTok LIVE Studio y no se detecta, hazlo desde tiktok.com o la app móvil.</>}</p>
      </div>
      <Button variant="ghost" size="icon" aria-label="Ocultar verificación" onClick={() => setHidden(true)}><X size={16}/></Button>
    </div>
    {status === 'pending' && <>
      <div className="tiktok-verify-code-row">
        <output className="tiktok-verify-code" aria-label="Código de verificación">{code}</output>
        <Button variant="outline" onClick={() => void copy()}>{copied ? <><Check size={15} aria-hidden="true"/>Copiado</> : <><ClipboardCopy size={15} aria-hidden="true"/>Copiar</>}</Button>
      </div>
      <p className="tiktok-verify-timer">Caduca en {clock(left)}. Nunca compartas este código con nadie.</p>
      <p className="tiktok-verify-hint" role="status">{verification?.lastAuthor
        ? 'Último mensaje detectado en el chat: @' + verification.lastAuthor + '. El código debe venir del propio @' + uniqueId + '.'
        : 'Aún no se detecta ningún mensaje en el chat de este LIVE.'}</p>
      {verification?.warning && <p className="tiktok-verify-warning">Conector: {verification.warning}</p>}
    </>}
    <div className="tiktok-verify-actions">
      {status === 'pending' && uniqueId && <a className="button button-outline" href={'https://www.tiktok.com/@' + uniqueId + '/live'} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={15} aria-hidden="true"/>Abrir mi LIVE en el navegador
      </a>}
      {status === 'error' && <Button variant="outline" disabled={busy} onClick={() => void restart()}><RefreshCw size={15} aria-hidden="true"/>Generar otro código</Button>}
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => void cancel()}>Cancelar</Button>
    </div>
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Copy, ExternalLink, X } from 'lucide-react';
import { Badge, Button, Dialog } from './ui';
import { SocialPlatformIcon } from './social-icons';
import { CopyLinkButton } from './output-controls';
import { TikTokConnectionPanel } from './tiktok-connection';
import { TwitchConnectionPanel } from './twitch-connection';
import './stream-platform.css';

const twitchRedirect = `http://localhost:${typeof window !== 'undefined' && window.location.port ? window.location.port : '17900'}/api/twitch/callback`;

const platformIds = ['tiktok', 'twitch'];
const platforms = [
  { id: 'tiktok', name: 'TikTok', description: 'TikTok LIVE Studio' },
  { id: 'twitch', name: 'Twitch', description: 'Chat y eventos del directo' },
];

function normalizePlatforms(value) {
  const list = Array.isArray(value) ? value.filter(id => platformIds.includes(id)) : [];
  return platformIds.filter(id => list.includes(id));
}

export function StreamPlatform({ state, online, api, notice }) {
  const [open, setOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const root = useRef(null), trigger = useRef(null), accept = useRef(null);
  const selected = normalizePlatforms(state?.settings?.Platforms);
  const platformsSelected = selected.length ? selected : ['tiktok'];
  const hasTikTok = platformsSelected.includes('tiktok');
  const hasTwitch = platformsSelected.includes('twitch');
  const both = hasTikTok && hasTwitch;
  const twitchConfigured = Boolean(state?.twitch?.configured || state?.twitch?.clientId);
  const twitchConnected = Boolean(state?.twitch?.connected);
  const twitchLive = Boolean(state?.twitch?.live);
  const t = state?.tts;
  const tiktokLive = online && hasTikTok && t?.connected;
  const tiktokStatus = !online ? 'Sin conexión con el servidor'
    : t?.connected ? 'Conectado' : t?.connecting ? 'Conectando…' : t?.installing ? 'Instalando…' : 'Sin conectar';
  const twitchStatus = !online ? 'Sin conexión con el servidor' : twitchConnected ? (twitchLive ? 'En directo' : 'Conectado') : twitchConfigured ? 'Client ID guardado' : 'Falta Client ID';
  const status = !online ? 'Sin conexión con el servidor' : both ? (twitchConfigured ? '2 plataformas' : 'Falta Client ID') : hasTikTok ? tiktokStatus : twitchStatus;
  const badgeClass = !online ? '' : both ? (tiktokLive && twitchConnected ? 'success' : '') : hasTikTok ? (t?.connected ? 'success' : '') : (twitchConnected ? 'success' : '');

  async function selectPlatforms(next) {
    const unique = normalizePlatforms(next);
    if (!unique.length || saving) return;
    if (unique.length === platformsSelected.length && unique.every(id => platformsSelected.includes(id))) return;
    setSaving(true);
    try {
      const saved = await api('stream/save', {
        Platforms: unique,
        TwitchChannel: state?.twitch?.channel ?? state?.settings?.TwitchChannel ?? '',
      });
      if (saved && unique.includes('twitch') && !platformsSelected.includes('twitch') && !twitchConfigured) setAlertOpen(true);
    } finally {
      setSaving(false);
    }
  }

  function togglePlatform(id) {
    if (saving) return;
    if (platformsSelected.includes(id)) {
      if (platformsSelected.length === 1) {
        notice?.('Debe haber al menos una plataforma activa.', { type: 'warning' });
        return;
      }
      void selectPlatforms(platformsSelected.filter(platform => platform !== id));
    } else {
      void selectPlatforms([...platformsSelected, id]);
    }
  }

  const selectedRef = useRef(platformsSelected), selectRef = useRef(selectPlatforms);
  selectedRef.current = platformsSelected;
  selectRef.current = selectPlatforms;
  useEffect(() => {
    const openPanel = () => {
      setOpen(true);
      if (!selectedRef.current.includes('tiktok')) void selectRef.current([...selectedRef.current, 'tiktok']);
    };
    window.addEventListener('live-studio:connect', openPanel);
    return () => window.removeEventListener('live-studio:connect', openPanel);
  }, []);

  useEffect(() => {
    if (!open || alertOpen) return;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open, alertOpen]);

  useEffect(() => {
    if (!alertOpen) return;
    const timer = window.setTimeout(() => accept.current?.focus(), 0);
    const escape = event => { if (event.key === 'Escape') setAlertOpen(false); };
    document.addEventListener('keydown', escape);
    return () => { window.clearTimeout(timer); document.removeEventListener('keydown', escape); };
  }, [alertOpen]);

  function closePanel() {
    setOpen(false);
    trigger.current?.focus();
  }

  return <div className="stream-platform" ref={root}>
    <Button ref={trigger} variant="outline" className="stream-trigger" aria-expanded={open} aria-controls="stream-panel" title={both ? `TikTok: ${tiktokStatus}. Twitch: ${twitchStatus}.` : undefined} onClick={() => setOpen(!open)}>
      <span className="stream-platform-marks" aria-hidden="true">
        {platformsSelected.map(platform => <span key={platform} className={`stream-platform-mark ${platform}${platform === 'tiktok' && tiktokLive ? ' is-live' : ''}`}><SocialPlatformIcon platform={platform} size={17}/></span>)}
      </span>
      <span className="stream-trigger-label">{both ? 'TikTok + Twitch' : hasTikTok ? 'TikTok' : 'Twitch'}</span>
      <Badge className={badgeClass}>{status}</Badge>
      <ChevronDown size={14} aria-hidden="true"/>
    </Button>
    {open && <section id="stream-panel" className="stream-panel" aria-label="Plataformas del directo">
      <div className="section-heading">
        <h2>Plataformas del directo</h2>
        <Button variant="ghost" size="icon" aria-label="Cerrar plataformas" onClick={closePanel}><X size={18}/></Button>
      </div>
      <p className="muted">Activa una o ambas plataformas. Cada una conserva su propia configuración.</p>
      <div className="stream-platform-options" role="group" aria-label="Plataformas del directo">
        {platforms.map(item => {
          const active = platformsSelected.includes(item.id);
          return <button key={item.id} type="button" aria-pressed={active}
            aria-disabled={active && platformsSelected.length === 1}
            title={active && platformsSelected.length === 1 ? 'Debe quedar al menos una plataforma activa' : undefined}
            className={active ? 'stream-platform-option is-active' : 'stream-platform-option'}
            disabled={saving} onClick={() => togglePlatform(item.id)}>
            <span className={`stream-platform-option-icon ${item.id}`}><SocialPlatformIcon platform={item.id} size={21}/></span>
            <span className="stream-platform-option-copy"><strong>{item.name}</strong><small>{item.description}</small></span>
            {active && <Check size={16} className="stream-platform-check" aria-hidden="true"/>}
          </button>;
        })}
      </div>
      <p className="help stream-platform-hint">Puedes activar TikTok, Twitch o ambas. Debe quedar al menos una.</p>
      <div className="stream-platform-sections">
        {hasTikTok && <section className="stream-platform-section" aria-label="TikTok">
          <div className="stream-platform-section-heading"><h3>TikTok</h3><Badge className={t?.connected ? 'success' : ''}>{tiktokStatus}</Badge></div>
          <TikTokConnectionPanel state={state} online={online} api={api}/>
        </section>}
        {hasTwitch && <section className="stream-platform-section" aria-label="Twitch">
          <div className="stream-platform-section-heading"><h3>Twitch</h3><Badge className={twitchConnected ? 'success' : ''}>{twitchStatus}</Badge></div>
          <TwitchConnectionPanel state={state} online={online} api={api} notice={notice} onHelp={() => setAlertOpen(true)}/>
        </section>}
      </div>
    </section>}
    <Dialog open={alertOpen} onClose={() => setAlertOpen(false)} className="stream-alert-dialog" backdropClassName="stream-alert-backdrop" aria-labelledby="stream-alert-title">
      <header className="stream-alert-header">
        <span className="stream-alert-icon"><AlertTriangle size={20} aria-hidden="true"/></span>
        <div><h2 id="stream-alert-title">Cómo conseguir tu Client ID de Twitch</h2><p className="muted">Twitch te pedirá estos datos al registrar la aplicación.</p></div>
        <Button variant="ghost" size="icon" aria-label="Cerrar aviso" onClick={() => setAlertOpen(false)}><X size={18}/></Button>
      </header>
      <div className="stream-alert-body">
        <p>La <strong>URL de redireccionamiento de OAuth</strong> no es tu enlace de directo ni una contraseña: es la dirección a la que Twitch devuelve al usuario después de autorizar la aplicación.</p>
        <ol>
          <li>Entra en la consola de desarrolladores de Twitch y pulsa <strong>Registrar tu aplicación</strong>.</li>
          <li>En <strong>Nombre</strong> escribe <strong>Stream Buddy</strong>. Debe ser único y se muestra a los usuarios cuando autorizan la app.</li>
          <li>
            <span>En <strong>URL de redireccionamiento de OAuth</strong> escribe esta dirección, pulsa <strong>Añadir</strong> y no le pongas barra final:</span>
            <div className="stream-alert-code-row">
              <code className="stream-alert-code">{twitchRedirect}</code>
              <CopyLinkButton url={twitchRedirect} notice={notice} message="URL de redirección copiada." fallback="URL de redirección" size="sm" variant="outline"><Copy size={13} aria-hidden="true"/>Copiar URL</CopyLinkButton>
            </div>
          </li>
          <li>En <strong>Categoría</strong> elige <strong>Application Integration</strong>.</li>
          <li>En <strong>Tipo de cliente</strong> elige <strong>Público</strong>. Stream Buddy es una aplicación de escritorio y no puede guardar un Client Secret de forma segura.</li>
          <li>Pulsa <strong>Crear</strong>, abre la aplicación con <strong>Administrar</strong> y copia el <strong>Client ID</strong>. No copies el Client Secret.</li>
        </ol>
        <p className="stream-alert-note"><strong>El Client ID es público y único.</strong> Identifica a tu aplicación, no es una contraseña, y debes guardarlo aquí para no volver a buscarlo. Stream Buddy lo oculta en pantalla y lo guarda cifrado en este equipo con tu usuario de Windows. No lo confundas con el Client Secret.</p>
      </div>
      <footer className="stream-alert-footer">
        <a className="button button-outline" href="https://dev.twitch.tv/console/apps" target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true"/>Abrir consola de Twitch</a>
        <Button ref={accept} onClick={() => setAlertOpen(false)}>Entendido</Button>
      </footer>
    </Dialog>
  </div>;
}

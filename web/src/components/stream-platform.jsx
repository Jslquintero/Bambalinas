import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Plug, Settings2, Wifi } from 'lucide-react';
import { Button } from './ui';
import { NetworkAccess } from './network-access';
import { ProfilePicker } from './profile-picker';
import { SocialPlatformIcon } from './social-icons';
import './stream-platform.css';

const platformIds = ['tiktok', 'twitch'];
const platformNames = { tiktok: 'TikTok', twitch: 'Twitch' };

function normalizePlatforms(value) {
  const list = Array.isArray(value) ? value.filter(id => platformIds.includes(id)) : [];
  return platformIds.filter(id => list.includes(id));
}

function MenuFlyout({ icon: Icon, label, detail, className = '', flyoutClassName = '', children }) {
  const [open, setOpen] = useState(false);
  return <div className={('studio-menu-row-wrap ' + className).trim()}
    onMouseEnter={() => setOpen(true)}
    onMouseLeave={() => setOpen(false)}>
    <button type="button" className="studio-menu-row" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <Icon size={16} className="studio-menu-row-icon" aria-hidden="true"/>
      <span className="studio-menu-row-copy"><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
      <ChevronDown size={13} className="studio-menu-row-chevron" aria-hidden="true"/>
    </button>
    {open && <div className={('studio-menu-flyout ' + flyoutClassName).trim()}>{children}</div>}
  </div>;
}

export function StreamPlatform({ state, online, api, notice, navigate, profiles }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingTwitch, setPendingTwitch] = useState(false);
  const sawPending = useRef(false);
  const root = useRef(null), trigger = useRef(null);
  const selected = normalizePlatforms(state?.settings?.Platforms);
  const platformsSelected = selected.length ? selected : ['tiktok'];
  const hasTikTok = platformsSelected.includes('tiktok');
  const hasTwitch = platformsSelected.includes('twitch');
  const t = state?.tts;
  const verification = t?.verification;
  const tiktokPending = verification?.state === 'pending';
  const tiktokFailed = verification?.state === 'error';
  const tiktokVerified = Boolean(t?.verified);
  const tiktokConnected = Boolean(online && t?.connected);
  const tiktokConfigured = Boolean(state?.settings?.Username);
  const tiktokNeedsPreparation = Boolean(t && (!t.connector || t.lastError?.startsWith('El entorno Python del conector')));
  const tiktokReady = tiktokConfigured && !tiktokNeedsPreparation;
  const twitchConnected = Boolean(state?.twitch?.connected);
  const twitchConnecting = Boolean(state?.twitch?.connecting);
  const twitchConfigured = Boolean(state?.twitch?.clientId || state?.twitch?.configured);
  const connectedCount = (tiktokConnected ? 1 : 0) + (twitchConnected ? 1 : 0);
  const activeCount = platformsSelected.length;
  const activeProfile = profiles?.items?.find(profile => profile.id === profiles.activeId);
  const profileName = activeProfile?.name ?? 'Mi estudio';
  const profileInitials = (activeProfile?.name || 'SB').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const profileConnected = Boolean(t?.connected || t?.connecting);
  const platformsRef = useRef(platformsSelected), navigateRef = useRef(navigate);
  platformsRef.current = platformsSelected;
  navigateRef.current = navigate;

  const isConnected = id => id === 'tiktok' ? tiktokConnected : twitchConnected;
  const isReady = id => id === 'tiktok' ? tiktokReady : twitchConfigured;
  const allConnected = platformsSelected.every(isConnected);
  const needsConfig = platformsSelected.some(id => !isReady(id));
  const missing = platformsSelected.filter(id => !isConnected(id));

  const tiktokStatus = !online ? 'Sin conexión'
    : t?.connected ? 'Conectado' : tiktokPending ? 'Verificando…' : t?.connecting ? 'Conectando…' : t?.installing ? 'Preparando…' : 'Sin conectar';
  const twitchStatus = !online ? 'Sin conexión'
    : twitchConnected ? (state?.twitch?.live ? 'En directo' : 'Conectado') : twitchConnecting ? 'Conectando…' : twitchConfigured ? 'Listo para conectar' : 'Falta Client ID';
  const status = !online ? 'Sin conexión'
    : activeCount === 1 ? (hasTikTok ? tiktokStatus : twitchStatus)
      : connectedCount === activeCount ? 'Todo conectado'
        : connectedCount ? `${connectedCount} de ${activeCount} conectadas` : 'Sin conectar';
  const platformLabel = hasTikTok && hasTwitch ? 'TikTok + Twitch' : hasTikTok ? 'TikTok' : 'Twitch';
  const networkActive = Boolean(state?.network?.address || state?.network?.addresses?.length);

  const statusLine = !online ? 'Sin conexión con el servidor.'
    : needsConfig
      ? platformsSelected.filter(id => !isReady(id)).map(id => id === 'tiktok'
        ? (tiktokNeedsPreparation ? 'Prepara el conector de TikTok' : 'Falta el usuario de TikTok')
        : 'Falta el Client ID de Twitch').join(' · ')
      : hasTikTok && !tiktokVerified
        ? tiktokPending ? 'Escribe el código en el chat de tu propio LIVE para verificar la cuenta.'
          : tiktokFailed ? 'No se pudo verificar la cuenta. Pulsa Conectar para generar otro código.'
            : 'Pulsa Conectar y verifica que la cuenta es tuya con un código en tu LIVE.'
        : allConnected ? 'Las plataformas seleccionadas están conectadas.'
          : `Listo para conectar ${missing.map(id => platformNames[id]).join(' y ')}.`;

  const primaryLabel = busy
    ? (allConnected ? 'Desconectando…' : 'Conectando…')
    : tiktokPending ? 'Esperando código…'
      : needsConfig ? 'Configurar cuentas'
        : allConnected ? (activeCount === 2 ? 'Desconectar ambas' : 'Desconectar')
          : activeCount === 2 ? 'Conectar ambas' : `Conectar ${hasTikTok ? 'TikTok' : 'Twitch'}`;
  const primaryAria = busy ? primaryLabel
    : tiktokPending ? 'Esperando el código de verificación de TikTok'
      : needsConfig ? 'Configurar cuentas'
      : allConnected ? 'Desconectar plataformas'
        : `Conectar ${missing.map(id => platformNames[id]).join(' y ')}`;

  function configure() {
    setOpen(false);
    if (navigate) navigate('platforms');
    else window.location.assign('/platforms');
  }

  async function selectPlatforms(next) {
    const unique = normalizePlatforms(next);
    if (!unique.length || saving) return;
    if (unique.length === platformsSelected.length && unique.every(id => platformsSelected.includes(id))) return;
    setSaving(true);
    try {
      await api('stream/save', {
        Platforms: unique,
        TwitchChannel: state?.twitch?.channel ?? state?.settings?.TwitchChannel ?? '',
      });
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

  async function connectAll() {
    if (busy || !online || tiktokPending) return;
    if (needsConfig) { configure(); return; }
    if (allConnected) {
      setBusy(true);
      try {
        if (hasTikTok && tiktokConnected) await api('disconnect');
        if (hasTwitch && twitchConnected) await api('twitch/disconnect');
      } finally { setBusy(false); }
      return;
    }
    setBusy(true);
    try {
      if (hasTikTok && !tiktokConnected) {
        const result = await api('connect');
        if (result === false) return;
        // Twitch espera: su OAuth recarga la página y perdería el código.
        if (result?.verification?.state === 'pending') {
          sawPending.current = false;
          if (hasTwitch && !twitchConnected) setPendingTwitch(true);
          return;
        }
      }
      if (hasTwitch && !twitchConnected) {
        const result = await api('twitch/connect', {}, { throwOnError: true });
        if (result?.authorizationUrl) window.location.assign(result.authorizationUrl);
      }
    } finally { setBusy(false); }
  }

  // Twitch se conecta en cuanto la cuenta de TikTok queda verificada.
  useEffect(() => {
    if (!pendingTwitch) return;
    if (verification?.state === 'pending') { sawPending.current = true; return; }
    if (!sawPending.current) return;
    if (verification?.state === 'verified') {
      sawPending.current = false;
      setPendingTwitch(false);
      void (async () => {
        try {
          const result = await api('twitch/connect', {}, { throwOnError: true });
          if (result?.authorizationUrl) window.location.assign(result.authorizationUrl);
        } catch { /* el aviso ya se mostró */ }
      })();
      return;
    }
    if (!verification || verification.state === 'error') {
      sawPending.current = false;
      setPendingTwitch(false);
      notice?.('Twitch no se conectó porque cancelaste la verificación de TikTok.', { type: 'warning' });
    }
  }, [pendingTwitch, verification, api, notice]);

  useEffect(() => {
    const openPanel = () => {
      if (!platformsRef.current.includes('tiktok')) {
        if (navigateRef.current) navigateRef.current('platforms');
        else window.location.assign('/platforms');
        return;
      }
      setOpen(true);
    };
    window.addEventListener('live-studio:connect', openPanel);
    return () => window.removeEventListener('live-studio:connect', openPanel);
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = event => {
      if (event.defaultPrevented || event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  return <div className="stream-platform" ref={root}>
    <Button ref={trigger} variant="outline" className="stream-trigger studio-menu-trigger" data-guide="platforms-selector" aria-expanded={open} aria-controls="stream-panel" title={`${profileName}. ${platformLabel}: ${status}.`} onClick={() => setOpen(!open)}>
      <span className="studio-menu-avatar" aria-hidden="true">{profileInitials}</span>
      <span className="studio-menu-trigger-copy">
        <strong>{profileName}</strong>
        <small>{platformLabel} · {status}</small>
      </span>
      <span className="stream-platform-marks" aria-hidden="true">
        {platformsSelected.map(platform => <span key={platform} className={`stream-platform-mark ${platform}${platform === 'tiktok' && tiktokConnected ? ' is-live' : ''}`}><SocialPlatformIcon platform={platform} size={15}/></span>)}
      </span>
      <ChevronDown size={14} aria-hidden="true"/>
    </Button>
    {open && <section id="stream-panel" className="stream-panel studio-menu-panel" aria-label="Menú de conexión y perfil">
      {profiles && <ProfilePicker profiles={profiles} online={online} connected={profileConnected} api={api} notice={notice}
        dialogRoot={root} detail={`${platformLabel} · ${status}`}/>}
      <div className="studio-menu-separator" role="separator"/>
      <MenuFlyout icon={Plug} label="Plataformas" detail={`${platformLabel} · ${status}`} flyoutClassName="studio-menu-flyout-wide">
        <p className="muted">Elige dónde quieres emitir y conéctalas a la vez.</p>
        <div className="stream-platform-picker" role="group" aria-label="Plataformas para el directo">
          {platformIds.map(id => {
            const active = platformsSelected.includes(id);
            return <button key={id} type="button" aria-pressed={active}
              aria-disabled={active && platformsSelected.length === 1}
              title={active && platformsSelected.length === 1 ? 'Debe quedar al menos una plataforma activa' : undefined}
              className={active ? 'stream-platform-pick is-active' : 'stream-platform-pick'}
              disabled={saving} onClick={() => togglePlatform(id)}>
              <span className={`stream-platform-pick-icon ${id}`} aria-hidden="true"><SocialPlatformIcon platform={id} size={18}/></span>
              <span className="stream-platform-pick-name">{platformNames[id]}</span>
              {active && <Check size={14} className="stream-platform-pick-check" aria-hidden="true"/>}
            </button>;
          })}
        </div>
        <p className="stream-panel-status" role="status">{statusLine}</p>
        <Button className="stream-primary-action" disabled={!online || busy || saving || tiktokPending} aria-label={primaryAria} onClick={() => void connectAll()}>{primaryLabel}</Button>
        {tiktokPending && <Button variant="ghost" size="sm" className="stream-configure-link" onClick={() => window.dispatchEvent(new Event('live-studio:verify'))}>Ver código de verificación</Button>}
      </MenuFlyout>
      <MenuFlyout icon={Wifi} label="Acceso desde otros equipos" detail={networkActive ? 'Activo' : 'Inactivo'}>
        <NetworkAccess state={state} online={online} api={api} notice={notice} inline/>
      </MenuFlyout>
      <div className="studio-menu-separator" role="separator"/>
      <button type="button" className="studio-menu-row studio-menu-row-action" onClick={configure}>
        <Settings2 size={16} className="studio-menu-row-icon" aria-hidden="true"/>
        <span className="studio-menu-row-copy"><strong>Configurar cuentas</strong><small>Abrir Plataformas</small></span>
        <ChevronRight size={14} aria-hidden="true"/>
      </button>
    </section>}
  </div>;
}

import { useOutputOrigin } from '../hooks/use-output-origin';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Code2,
  Crown,
  Eye,
  Gem,
  Gift,
  Lock,
  LockOpen,
  LogIn,
  MessageCircle,
  MessageSquare,
  Monitor,
  PackageOpen,
  Palette,
  Pin,
  Play,
  Radio,
  RotateCcw,
  Settings2,
  Share2,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Badge, Button, Card, Input, Select } from './ui';
import { SocialPlatformIcon } from './social-icons';
import { ColorField, Field, ModuleIntro, RangeField, SettingsSection, SwitchList, Toggle, ToggleRow, WidthSetting } from './fields';
import { EditorTabs } from './editor-tabs';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { OutputLinks } from './output-controls';
import { WidgetCssEditor } from './css-reference';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { useStudio } from '../hooks/use-studio';
import { NotificationFontResource, NotificationFonts, googleFontOptions, notificationFontStack } from './notification-fonts';
import { canControlWindow, closeCurrentOutputWindow, closeOverlayWindow, isDesktopApp, openOverlayWindow, startOutputDrag, syncOutputClickThrough, updateOverlayWindow } from '../lib/desktop';
import { applyActivityWidgetTheme, widgetThemeAppearance } from '../../../shared/widget-themes';
import {
  activityAnimations,
  activityFonts,
  activityOutputPath,
  activityPlatforms,
  activityPlatformTypeIds,
  activityPlatformTypeMeta,
  activitySourcePath,
  activitySamples,
  activityTypeMeta,
  activityTypes,
  defaultActivity,
  migrateActivity,
  safeAvatar,
  validateActivity,
} from '../../../modules/activity/config';
import './editor-workspace.css';
import './activity.css';
import boardCSS from './activity.css?raw';

const storage = { key: 'live-studio.activity.pending.v1', validate: validateActivity, migrate: migrateActivity, action: 'activity/save' };
const windowStorage = { key: 'live-studio.activity.window.v1', validate: validateActivity, migrate: migrateActivity, action: 'activity/save', restore: false };
const typeIcons = { comment: MessageCircle, follow: UserPlus, share: Share2, gift: Gift, sub: Star, chest: PackageOpen, join: LogIn };
// Twitch usa iconos distintos para que su actividad se reconozca de un vistazo:
// chat cuadrado, follow con check, bits como gema y suscripción con corona.
const twitchTypeIcons = { comment: MessageSquare, follow: UserCheck, gift: Gem, sub: Crown };

function activityIcon(type, platform) {
  return (platform === 'twitch' ? twitchTypeIcons[type] : typeIcons[type]) || MessageCircle;
}
const positionLabels = {
  'top-left': 'Arriba · izquierda',
  'top-center': 'Arriba · centro',
  'top-right': 'Arriba · derecha',
  'bottom-left': 'Abajo · izquierda',
  'bottom-center': 'Abajo · centro',
  'bottom-right': 'Abajo · derecha',
};

function alpha(hex, value) {
  const color = /^#[a-f0-9]{6}$/i.test(hex) ? hex : '#000000';
  return color + Math.round(Math.max(0, Math.min(100, Number(value) || 0)) * 2.55).toString(16).padStart(2, '0');
}

function resolveWidth(config, referenceWidth = 1920) {
  if (config.widthMode === 'percent') return Math.max(180, Math.round(referenceWidth * Math.max(10, Math.min(100, Number(config.widthPercent) || 28)) / 100));
  return Math.max(180, Number(config.width) || 380);
}

function activityCssProperties(config, width) {
  const backgroundOpacity = Math.max(0, Math.min(100, Number(config.opacity) || 0));
  const borderOpacity = Math.max(0, Math.min(100, Number(config.borderOpacity) || 0));
  return {
    '--activity-width': width + 'px',
    '--activity-font': notificationFontStack(config.fontFamily),
    '--activity-font-size': config.fontSize + 'px',
    '--activity-background': alpha(config.background, backgroundOpacity),
    '--activity-content-opacity': Math.max(0, Math.min(100, Number(config.contentOpacity ?? 100))) / 100,
    '--activity-color': config.color,
    '--activity-user-color': config.nameColorTiktok,
    '--activity-name-color-tiktok': config.nameColorTiktok,
    '--activity-name-color-twitch': config.nameColorTwitch,
    '--activity-accent': config.accent,
    // El borde y la sombra se desvanecen junto con el fondo: a opacidad 0 el panel queda realmente invisible.
    '--activity-border': alpha(config.accent, borderOpacity * backgroundOpacity / 100),
    '--activity-shadow': '0 16px 40px ' + alpha('#000000', backgroundOpacity * 0.4),
    '--activity-radius': config.radius + 'px',
    '--activity-border-width': config.borderWidth + 'px',
    '--activity-padding': config.padding + 'px',
    '--activity-gap': config.gap + 'px',
  };
}

function timeLabel(timestamp, format = '24') {
  try {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '';
    const minutes = String(date.getMinutes()).padStart(2, '0');
    if (format === '12') {
      const hours = date.getHours() % 12 || 12;
      return hours + ':' + minutes + ' ' + (date.getHours() >= 12 ? 'PM' : 'AM');
    }
    return String(date.getHours()).padStart(2, '0') + ':' + minutes;
  } catch {
    return '';
  }
}

function sampleEvents(platforms) {
  const both = platforms.length > 1;
  const make = (type, platform) => {
    const sample = { ...activitySamples[type], platform };
    // Cada plataforma enseña su vocabulario propio en la vista previa.
    if (type === 'gift' && platform === 'twitch') Object.assign(sample, { gift: 'Bits', count: 250 });
    if (type === 'sub' && platform === 'tiktok') sample.subKind = 'superfan';
    return { type, ...sample };
  };
  const entries = both
    ? [
        make('comment', 'tiktok'), make('comment', 'twitch'),
        make('gift', 'tiktok'), make('gift', 'twitch'),
        make('follow', 'tiktok'), make('follow', 'twitch'),
        make('sub', 'tiktok'), make('sub', 'twitch'),
        make('share', 'tiktok'), make('chest', 'tiktok'), make('join', 'tiktok'),
      ]
    : (activityPlatformTypeIds[platforms[0]] || []).map(type => make(type, platforms[0]));
  return entries.map((sample, index) => ({
    ...sample,
    id: 'sample-' + sample.type + '-' + sample.platform + '-' + index,
    userId: 'sample-' + sample.type + '-' + sample.platform,
    avatar: '',
    createdAt: Date.now() - (entries.length - index) * 6000,
  }));
}

function ActivityCssSurface({ css, children }) {
  const host = useRef(null);
  const [root, setRoot] = useState(null);
  useLayoutEffect(() => {
    const node = host.current;
    if (!node) return;
    setRoot(node.shadowRoot || node.attachShadow({ mode: 'open' }));
  }, []);
  return <div className="activity-css-surface" ref={host}>{root && createPortal(<>
    <style>{boardCSS}</style>
    <style>{css}</style>
    {children}
  </>, root)}</div>;
}

function ActivityAvatar({ event, showAvatars }) {
  const [failed, setFailed] = useState('');
  const src = showAvatars ? safeAvatar(event.avatar) : '';
  if (src && failed !== src) {
    return <span className="activity-avatar"><img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(src)}/></span>;
  }
  const Icon = activityIcon(event.type, event.platform);
  return <span className="activity-avatar is-icon" style={{ '--activity-type-color': activityTypeMeta[event.type]?.color }}><Icon size={14} aria-hidden="true"/></span>;
}

function subText(event) {
  if (event.subKind === 'superfan') return <>{' '}se hizo <em>Super Fan</em></>;
  if (event.subKind === 'gift') {
    const count = Number(event.count) || 1;
    return <>{' '}regaló <em>{count > 1 ? count + ' suscripciones' : 'una suscripción'}</em></>;
  }
  if (event.subKind === 'resub') {
    const months = Number(event.months) || 0;
    return <>{' '}renovó su suscripción{months > 1 && <em>{months} meses</em>}</>;
  }
  return <>{' '}se suscribió</>;
}

function ActivityRow({ event, config }) {
  const meta = activityTypeMeta[event.type] || activityTypeMeta.comment;
  const platform = event.platform === 'twitch' ? 'twitch' : 'tiktok';
  const Icon = activityIcon(event.type, platform);
  const showAvatar = config.showAvatars && safeAvatar(event.avatar);
  const platformName = platform === 'twitch' ? 'Twitch' : 'TikTok';
  const nameColor = platform === 'twitch' ? config.nameColorTwitch : config.nameColorTiktok;
  return <li className={'activity-row activity-row-' + event.type} data-type={event.type} style={{ '--activity-type-color': meta.color, '--activity-user-color': nameColor }}>
    {config.showIcons && !showAvatar && <span className="activity-icon" style={{ '--activity-type-color': meta.color }}><Icon size={14} aria-hidden="true"/></span>}
    {showAvatar && <ActivityAvatar event={event} showAvatars/>}
    <div className="activity-copy">
      {config.showPlatform !== false && <span className="activity-platform" data-platform={platform} role="img" aria-label={platformName} title={platformName}>
        <SocialPlatformIcon platform={platform} size={12}/>
      </span>}
      <span className="activity-name">{event.user}</span>
      {event.type === 'comment'
        ? <span className="activity-text">: {event.text}</span>
        : <span className="activity-text">
            {event.type === 'gift' && (platform === 'twitch' && event.gift === 'Bits'
              ? <> envió <em>{Number(event.count || 1).toLocaleString('es')} bits</em></>
              : <> envió <em>{event.gift}{event.count > 1 ? ' ×' + event.count : ''}</em></>)}
            {event.type === 'sub' && subText(event)}
            {event.type === 'chest' && <> abrió un cofre{event.coins > 0 && <em>+{event.coins}</em>}</>}
            {!['gift', 'sub', 'chest'].includes(event.type) && <> {meta.label}</>}
          </span>}
      {config.showTime && <time dateTime={new Date(event.createdAt).toISOString()}>{timeLabel(event.createdAt, config.timeFormat)}</time>}
    </div>
  </li>;
}

export function ActivityBoard({ config: source, events = [], counters = {}, viewers = 0, peakViewers = 0, viewersByPlatform, peakViewersByPlatform, platforms, live = true, preview = false, previewWidth, onChange, onWindowChange, lockRef, onClose, windowMode = false, sourceMode = false }) {
  const config = { ...defaultActivity, ...source };
  const windowConfig = { ...defaultActivity.window, ...(config.window || {}) };
  const [settingsOpen, setSettingsOpen] = useState(false);
  const selectedPlatforms = Array.isArray(platforms)
    ? platforms.filter(id => id === 'tiktok' || id === 'twitch')
    : [];
  const perPlatformViewers = viewersByPlatform && typeof viewersByPlatform === 'object' ? viewersByPlatform : null;
  const perPlatformPeaks = peakViewersByPlatform && typeof peakViewersByPlatform === 'object' ? peakViewersByPlatform : null;
  const platformViewerCount = id => {
    const value = perPlatformViewers ? Number(perPlatformViewers[id]) : 0;
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  };
  const platformViewerPeak = id => {
    const value = perPlatformPeaks ? Number(perPlatformPeaks[id]) : 0;
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  };
  // Con dos plataformas activas se muestra el desglose con su nombre; con una
  // sola se conserva el contador compacto de siempre.
  const splitViewers = selectedPlatforms.length > 1;
  const viewerCount = selectedPlatforms.length === 1 && perPlatformViewers
    ? platformViewerCount(selectedPlatforms[0])
    : (Number.isFinite(Number(viewers)) ? Math.max(0, Math.floor(Number(viewers))) : 0);
  const viewerPeak = Number.isFinite(Number(peakViewers)) ? Math.max(0, Math.floor(Number(peakViewers))) : 0;
  const viewerEntries = splitViewers
    ? selectedPlatforms.map(id => ({ id, name: id === 'twitch' ? 'Twitch' : 'TikTok', count: platformViewerCount(id), peak: platformViewerPeak(id) }))
    : [];
  const hasViewers = splitViewers ? viewerEntries.some(entry => entry.count > 0) : viewerCount > 0;
  const width = resolveWidth(config, previewWidth);
  const canConfigure = typeof onChange === 'function';
  const canToggleWindow = windowMode && typeof onWindowChange === 'function';
  const hasActions = canConfigure || onClose || canToggleWindow;
  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = event => { if (event.key === 'Escape') setSettingsOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen]);
  useEffect(() => {
    if (windowConfig.clickThrough) setSettingsOpen(false);
  }, [windowConfig.clickThrough]);
  // Mantiene el último evento a la vista, salvo que el usuario haya subido a leer.
  const feed = useRef(null);
  const pinned = useRef(true);
  useLayoutEffect(() => {
    const node = feed.current;
    if (!node) return;
    // En una fuente siempre se sigue el último evento: no hay quien pueda desplazar la lista.
    if (sourceMode) pinned.current = true;
    if (!pinned.current) return;
    node.scrollTop = config.order === 'top' ? 0 : node.scrollHeight;
  }, [events, config.order, sourceMode]);
  const trackScroll = event => {
    const node = event.currentTarget;
    pinned.current = config.order === 'top'
      ? node.scrollTop < 48
      : node.scrollHeight - node.scrollTop - node.clientHeight < 48;
  };
  if (!config.enabled && !preview) return null;
  const recent = events.slice(-config.maxEvents);
  const rows = config.order === 'top' ? [...recent].reverse() : recent;
  const enabledTypes = activityTypes.filter(([id]) => activityPlatforms.some(([platform]) => config.platformTypes?.[platform]?.[id]));
  const vars = activityCssProperties(config, width);
  // La ventana flotante se arrastra desde cualquier zona del panel, sin depender del marco de Windows.
  const dragWindow = event => {
    if (!windowMode || event.button !== 0) return;
    if (event.target?.closest?.('button, input, select, textarea, a, [data-no-drag]')) return;
    event.preventDefault();
    void startOutputDrag().catch(() => {});
  };
  const windowActions = canToggleWindow && <>
    <button type="button" className={'activity-action' + (windowConfig.alwaysOnTop ? ' is-active' : '')} aria-label="Mantener siempre encima" aria-pressed={windowConfig.alwaysOnTop} title={windowConfig.alwaysOnTop ? 'Dejar de mantener siempre encima' : 'Mantener siempre encima'} onClick={() => onWindowChange('alwaysOnTop', !windowConfig.alwaysOnTop)}>
      <Pin size={15} style={windowConfig.alwaysOnTop ? { fill: 'currentColor' } : undefined}/>
    </button>
    <button type="button" ref={lockRef} className={'activity-action' + (windowConfig.clickThrough ? ' is-active' : '')} data-activity-lock aria-label={windowConfig.clickThrough ? 'Desactivar clics a través' : 'Permitir clics a través'} aria-pressed={windowConfig.clickThrough} title={windowConfig.clickThrough ? 'Los clics atraviesan la ventana · Ctrl+Mayús+L para desbloquear' : 'Permitir que los clics atraviesen la ventana · Ctrl+Mayús+L para desbloquear'} onClick={() => onWindowChange('clickThrough', !windowConfig.clickThrough)}>
      {windowConfig.clickThrough ? <Lock size={15}/> : <LockOpen size={15}/>}
    </button>
  </>;
  const board = <section className={'activity-board activity-position-' + config.position + ' activity-animation-' + config.animation + (preview ? ' activity-preview-board' : '') + (windowMode ? ' activity-window-board' : '') + (sourceMode ? ' activity-source-board' : '') + (windowMode && windowConfig.clickThrough ? ' is-click-through' : '') + (settingsOpen ? ' is-settings-open' : '')} style={vars} aria-label="Chat y eventos" onMouseDown={windowMode ? dragWindow : undefined}>
    <NotificationFontResource family={config.fontFamily}/>
    <div className="activity-content">
      {config.showHeader && <header className="activity-header">
        <div className="activity-heading">
          <div className="activity-heading-main">
            {config.showStatus && <span className={live ? 'activity-status is-live' : 'activity-status'}><i/>{live ? 'En directo' : 'Sin conexión'}</span>}
            {config.showViewers && live && hasViewers && (splitViewers
              ? <span className="activity-viewers-group">
                  {viewerEntries.map((entry, index) => {
                    const title = 'Espectadores en ' + entry.name + ': ' + entry.count.toLocaleString('es') + (entry.peak > 0 ? ' · pico ' + entry.peak.toLocaleString('es') : '');
                    return <span className="activity-viewers-item" key={entry.id}>
                      {index > 0 && <span className="activity-viewers-separator" aria-hidden="true">/</span>}
                      <span className="activity-viewers" data-platform={entry.id} title={title} aria-label={title}>
                        <Eye size={13} aria-hidden="true"/>
                        <span className="activity-viewers-label">{entry.name}</span>
                        <b>{entry.count.toLocaleString('es')}</b>
                      </span>
                    </span>;
                  })}
                </span>
              : <span className="activity-viewers" title={'Espectadores ahora' + (viewerPeak > 0 ? ' · pico ' + viewerPeak.toLocaleString('es') : '')}><Eye size={13} aria-hidden="true"/><b>{viewerCount.toLocaleString('es')}</b></span>)}
            {(config.title !== defaultActivity.title || !config.showStatus) && <strong>{config.title}</strong>}
          </div>
          {hasActions && <div className="activity-actions">
            {windowActions}
            {canConfigure && <button type="button" className="activity-action" data-settings-toggle aria-label="Ajustes de apariencia" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><Settings2 size={15}/></button>}
            {onClose && <button type="button" className="activity-action" aria-label="Cerrar ventana" onClick={() => void onClose()}><X size={16}/></button>}
          </div>}
        </div>
        {config.showCounters && <div className="activity-counters">
          {enabledTypes.map(([id]) => {
            const Icon = typeIcons[id] || MessageCircle;
            return <span key={id} title={activityTypeMeta[id]?.label} style={{ '--activity-type-color': activityTypeMeta[id]?.color }}><Icon size={13} aria-hidden="true"/><b>{Number(counters[id]) || 0}</b></span>;
          })}
        </div>}
      </header>}
      <div className="activity-feed" ref={feed} onScroll={sourceMode ? undefined : trackScroll}>
        {rows.length
          ? <ul>{rows.map(event => <ActivityRow key={event.id || event.messageId || event.createdAt + event.type} event={event} config={config}/>)}</ul>
          : <div className="activity-empty"><Gift size={52} aria-hidden="true"/><p>{config.placeholder || defaultActivity.placeholder}</p></div>}
      </div>
    </div>
    {windowMode && !config.showHeader && hasActions && <div className="activity-floating-actions">
      {windowActions}
      {canConfigure && <button type="button" className="activity-action" data-settings-toggle aria-label="Ajustes de apariencia" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><Settings2 size={15}/></button>}
      {onClose && <button type="button" className="activity-action" aria-label="Cerrar ventana" onClick={() => void onClose()}><X size={16}/></button>}
    </div>}
    {settingsOpen && canConfigure && <div className="activity-settings-panel" data-no-drag role="dialog" aria-label="Ajustes de apariencia">
      <div className="activity-settings-head">
        <h3>Apariencia</h3>
        <button type="button" className="activity-action" aria-label="Cerrar ajustes" onClick={() => setSettingsOpen(false)}><X size={16}/></button>
      </div>
      <label className="activity-setting">
        <span>Opacidad del fondo <b>{config.opacity}%</b></span>
        <input type="range" min="0" max="100" value={config.opacity} style={{ '--activity-range': config.opacity + '%' }} onChange={event => onChange('opacity', Number(event.target.value))}/>
      </label>
      <label className="activity-setting">
        <span>Opacidad del contenido <b>{config.contentOpacity ?? 100}%</b></span>
        <input type="range" min="0" max="100" value={config.contentOpacity ?? 100} style={{ '--activity-range': (config.contentOpacity ?? 100) + '%' }} onChange={event => onChange('contentOpacity', Number(event.target.value))}/>
      </label>
      <label className="activity-setting">
        <span>Tamaño del contenido <b>{config.fontSize} px</b></span>
        <input type="range" min="10" max="40" value={config.fontSize} style={{ '--activity-range': Math.round((config.fontSize - 10) / 30 * 100) + '%' }} onChange={event => onChange('fontSize', Number(event.target.value))}/>
        <span className="activity-setting-marks" aria-hidden="true"><i/><i/><i/><i/></span>
      </label>
      {canToggleWindow && <ToggleRow label="Mostrar en la barra de tareas" description="Si lo desactivas, el panel deja de aparecer en la barra de tareas de Windows." checked={!windowConfig.skipTaskbar} onCheckedChange={value => onWindowChange('skipTaskbar', !value)}/>}
      <p className="activity-settings-note">Se guarda automáticamente para este panel.</p>
    </div>}
  </section>;
  if (config.cssEnabled && config.customCss) {
    return <ActivityCssSurface css={config.customCss}>{board}</ActivityCssSurface>;
  }
  return board;
}

function ActivityFloatingBoard({ tool, online, token }) {
  const lockRef = useRef(null);
  const save = useCallback(async (action, body = {}, options = {}) => {
    try {
      if (!token) throw new Error('No se pudo autorizar el guardado.');
      const response = await fetch('/api/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Studio': token },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo completar la acción.');
      return result;
    } catch (error) {
      if (options.throwOnError) throw error;
      return false;
    }
  }, [token]);
  const { config, setConfig } = useNotificationSettings(tool.config, tool.revision, save, online, windowStorage);
  const update = token ? (key, value) => setConfig(current => ({ ...current, [key]: value })) : undefined;
  // Aplica los cambios de ventana al momento, sin esperar al guardado del panel.
  const updateWindow = token ? (key, value) => {
    const nextWindow = { ...defaultActivity.window, ...(config.window || {}), [key]: value };
    setConfig(current => ({ ...current, window: { ...defaultActivity.window, ...(current.window || {}), [key]: value } }));
    if (canControlWindow()) {
      void updateOverlayWindow(window.location.href, { ...nextWindow, decorated: false }).catch(() => {});
    }
  } : undefined;
  // Escape hatch mientras la ventana ignora los clics y no se puede volver a pulsar el candado.
  useEffect(() => {
    if (!token || !config.window?.clickThrough) return;
    const onKey = event => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        updateWindow('clickThrough', false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [token, config.window?.clickThrough]);
  // Deja interactivo únicamente el botón del candado mientras los clics atraviesan la ventana.
  useEffect(() => {
    if (!token || !config.window?.clickThrough || !canControlWindow()) return;
    const sync = () => {
      const lock = lockRef.current;
      if (!lock) return;
      const box = lock.getBoundingClientRect();
      void syncOutputClickThrough(window.location.href, [box.left, box.top, box.width, box.height]).catch(() => {});
    };
    sync();
    const timer = window.setInterval(sync, 50);
    return () => window.clearInterval(timer);
  }, [token, config.window?.clickThrough]);
  const close = () => { void closeCurrentOutputWindow().catch(() => {}); };
  return <ActivityBoard config={config} events={tool.events} counters={tool.counters} viewers={tool.viewers} peakViewers={tool.peakViewers} viewersByPlatform={tool.viewersByPlatform} peakViewersByPlatform={tool.peakViewersByPlatform} platforms={tool.platforms} live={tool.live} onChange={update} onWindowChange={updateWindow} lockRef={lockRef} onClose={close} windowMode/>;
}

export function ActivityOutput() {
  const { state, online } = useStudio('activity');
  const tool = state?.tools.activity;
  // source=1 fuerza la salida limpia aunque se abra desde la app de escritorio.
  const sourceMode = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('source') === '1';
    } catch {
      return false;
    }
  }, []);
  const floating = !sourceMode && canControlWindow();
  const token = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('studio') || '';
    } catch {
      return '';
    }
  }, []);
  useEffect(() => {
    document.documentElement.classList.add('activity-output');
    document.documentElement.style.colorScheme = 'normal';
    if (floating) document.documentElement.classList.add('activity-window-output');
    return () => {
      document.documentElement.classList.remove('activity-output', 'activity-window-output');
      document.documentElement.style.removeProperty('color-scheme');
    };
  }, [floating]);
  return <div className={'activity-stage' + (floating ? ' activity-window-stage' : '')}>{online && tool && (floating
    ? <ActivityFloatingBoard tool={tool} online={online} token={token}/>
    : <ActivityBoard config={tool.config} events={tool.events} counters={tool.counters} viewers={tool.viewers} peakViewers={tool.peakViewers} viewersByPlatform={tool.viewersByPlatform} peakViewersByPlatform={tool.peakViewersByPlatform} platforms={tool.platforms} live={tool.live} sourceMode/>)}</div>;
}

function SampleSwitch({ showSample, setShowSample, hasEvents }) {
  return <div className="activity-preview-switch">
    <Badge className={showSample || !hasEvents ? 'success' : ''}>{showSample || !hasEvents ? 'Vista de ejemplo' : 'Salida real'}</Badge>
    {hasEvents && <Button size="sm" variant="ghost" onClick={() => setShowSample(value => !value)}>{showSample ? 'Ver lo que hay en pantalla' : 'Ver ejemplo'}</Button>}
  </div>;
}

export function ActivityStudio({ tool, fonts, api, notice, online, connected, twitchConnected = false, platforms = ['tiktok'], token }) {
  const outputOrigin = useOutputOrigin();
  const activePlatforms = Array.isArray(platforms) && platforms.length ? platforms : ['tiktok'];
  const connections = activePlatforms.map(id => ({
    id,
    name: id === 'twitch' ? 'Twitch' : 'TikTok',
    connected: id === 'twitch' ? Boolean(twitchConnected) : Boolean(connected),
  }));
  const liveConnected = connections.some(item => item.connected);
  const connectedNames = connections.filter(item => item.connected).map(item => item.name);
  const visiblePlatforms = activityPlatforms.filter(([id]) => activePlatforms.includes(id));
  const platformsKey = activePlatforms.join(',');
  const { config, setConfig, dirty, saving, error } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [tab, setTab] = useState('view');
  const [testType, setTestType] = useState('comment');
  const [showSample, setShowSample] = useState(false);
  const [previewTick, setPreviewTick] = useState(2);
  const [working, setWorking] = useState('');
  const url = new URL(tool.url ?? activityOutputPath, outputOrigin).href;
  const sourceUrl = new URL(tool.sourceUrl ?? activitySourcePath, outputOrigin).href;
  const overlayUrl = useMemo(() => {
    const target = new URL(url);
    if (token) target.searchParams.set('studio', token);
    return target.href;
  }, [url, token]);
  const desktop = isDesktopApp();
  const samples = useMemo(() => sampleEvents(activePlatforms), [platformsKey]);
  const hasEvents = Boolean(tool.events?.length);
  const previewMode = showSample || !hasEvents;
  // La vista de ejemplo va añadiendo eventos para explicar cómo se mueve la lista.
  useEffect(() => {
    if (!previewMode) return;
    setPreviewTick(2);
    const timer = window.setInterval(() => setPreviewTick(value => value + 1), 2400);
    return () => window.clearInterval(timer);
  }, [previewMode, platformsKey]);
  const previewEvents = useMemo(() => {
    if (!samples.length) return [];
    const size = Math.min(Math.max(1, Number(config.maxEvents) || defaultActivity.maxEvents), samples.length);
    const head = Math.max(0, previewTick);
    const now = Date.now();
    const list = [];
    for (let index = Math.max(0, head - size + 1); index <= head; index++) {
      list.push({ ...samples[index % samples.length], id: 'sample-' + index, createdAt: now - (head - index) * 6000 });
    }
    return list;
  }, [samples, previewTick, config.maxEvents]);
  const rows = previewMode ? previewEvents : tool.events;
  const counters = previewMode
    ? Object.fromEntries(activityTypes.map(([id]) => [id, rows.filter(row => row.type === id).length]))
    : tool.counters;
  const viewers = previewMode ? 128 : Math.max(0, Number(tool.viewers) || 0);
  const peakViewers = previewMode ? 342 : Math.max(0, Number(tool.peakViewers) || 0);
  const viewersByPlatform = previewMode
    ? (activePlatforms.length > 1 ? { tiktok: 812, twitch: 96 } : { tiktok: 128, twitch: 128 })
    : tool.viewersByPlatform;
  const peakViewersByPlatform = previewMode
    ? (activePlatforms.length > 1 ? { tiktok: 1240, twitch: 210 } : { tiktok: 342, twitch: 342 })
    : tool.peakViewersByPlatform;
  const previewPlatforms = previewMode ? activePlatforms : tool.platforms;
  const windowOptions = { ...config.window, decorated: false };

  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const updateType = (platform, id, value) => setConfig(current => ({
    ...current,
    platformTypes: {
      ...current.platformTypes,
      [platform]: { ...current.platformTypes?.[platform], [id]: value },
    },
  }));

  async function openWindow() {
    if (!desktop) {
      notice('La ventana con opacidad y click-through solo está disponible en la aplicación de Windows.', { type: 'info' });
      return;
    }
    setWorking('open');
    try {
      await openOverlayWindow(overlayUrl, windowOptions);
      notice('Ventana de actividad abierta.');
    } catch (e) {
      notice(e?.message || 'No se pudo abrir la ventana.', { type: 'error' });
    } finally {
      setWorking('');
    }
  }

  async function closeWindow() {
    if (!desktop) return;
    setWorking('close');
    try {
      await closeOverlayWindow(overlayUrl);
      notice('Ventana de actividad cerrada.');
    } catch (e) {
      notice(e?.message || 'No se pudo cerrar la ventana.', { type: 'error' });
    } finally {
      setWorking('');
    }
  }

  async function sendTest() {
    if (!(await api('activity/test', { type: testType }))) return;
    setShowSample(false);
    notice('Evento de prueba enviado a la salida.');
  }

  async function clearFeed() {
    if (await api('activity/clear')) notice('Lista de actividad vaciada.');
  }

  async function resetCounters() {
    if (await api('activity/reset')) notice('Contadores de actividad reiniciados.');
  }

  const preview = <ActivityBoard config={config} events={rows} counters={counters} viewers={viewers} peakViewers={peakViewers} viewersByPlatform={viewersByPlatform} peakViewersByPlatform={peakViewersByPlatform} platforms={previewPlatforms} live={liveConnected} preview previewWidth={720}/>;
  const widthMode = config.widthMode === 'percent' ? 'percent' : 'px';

  return <div className="activity-editor editor-workspace">
    <ModuleHeader module="activity" guide="activity-header" connections={connections} compatibility={false}
      subtitle="Chat y eventos de TikTok y Twitch en una sola lista, con salida para OBS."
      actions={<>
        <Badge className={dirty ? 'warn' : 'success'}>{saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado'}</Badge>
        <ModulePlatformCompatibility module="activity"/>
        <ModuleTourButton module="activity"/>
        <OutputLinks url={sourceUrl} notice={notice} message="Salida de Chat y eventos copiada." fallback="Salida de Chat y eventos" copyLabel="Copiar salida" openLabel="Abrir salida" iconSize={15} size="sm" title={'URL para OBS: ' + sourceUrl} ariaLabel={'Copiar salida de Chat y eventos: ' + sourceUrl}/>
      </>}/>
    <div className="editor-workspace-grid activity-editor-grid">
      <Card className="activity-settings">
        <ModuleIntro title="Chat y eventos" description="Elige qué actividad aparece y cómo se ve en tu directo." data-guide="activity-activation">
          <Toggle name="enabled" label="Mostrar en el directo" settings={config} update={update}/>
        </ModuleIntro>
        <EditorTabs value={tab} onChange={setTab} label="Ajustes de Chat y eventos" tabs={[
          { id: 'view', label: 'Vista', icon: Eye, content: <div className="activity-tab-panel">
            <h2>Vista del directo</h2>
            <SettingsSection title="Cabecera">
              <SwitchList>
                <Toggle name="showHeader" label="Mostrar cabecera" description="Añade el título, el estado, los espectadores y los contadores." settings={config} update={update}/>
              </SwitchList>
              {config.showHeader && <>
                <Field label="Título" hint="Máximo 40 caracteres.">{id => <Input id={id} value={config.title} maxLength={40} onChange={event => update('title', event.target.value)}/>}</Field>
                <SwitchList>
                  <Toggle name="showStatus" label="Mostrar estado En directo" description="Indica si el directo está en curso." settings={config} update={update}/>
                  <Toggle name="showViewers" label="Mostrar espectadores" description="Añade el número de espectadores conectados." settings={config} update={update}/>
                  <Toggle name="showCounters" label="Mostrar contadores" description="Resume la actividad recibida de cada tipo." settings={config} update={update}/>
                </SwitchList>
              </>}
            </SettingsSection>
            <SettingsSection title="Disposición">
              <div className="activity-fields">
                <Field label="Posición">{id => <Select id={id} value={config.position} onChange={event => update('position', event.target.value)}>{Object.entries(positionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
                <Field label="Orden">{id => <Select id={id} value={config.order} onChange={event => update('order', event.target.value)}><option value="bottom">Lo nuevo abajo</option><option value="top">Lo nuevo arriba</option></Select>}</Field>
                <RangeField label="Eventos visibles" hint="Cuántos eventos se mantienen en pantalla." min={1} max={50} value={Number(config.maxEvents) || defaultActivity.maxEvents} onChange={value => update('maxEvents', value)}/>
              </div>
            </SettingsSection>
            <SettingsSection title="Contenido de cada evento">
              <SwitchList>
                <ToggleRow label="Mostrar comandos (!)" description="Mensajes que empiezan por !, como !precio o !redes." checked={!config.hideCommands} onCheckedChange={checked => update('hideCommands', !checked)}/>
                <Toggle name="showIcons" label="Mostrar iconos" description="Añade un icono con el tipo de evento." settings={config} update={update}/>
                <Toggle name="showAvatars" label="Fotos de usuario" description="Usa la foto de perfil en lugar del icono cuando esté disponible." settings={config} update={update}/>
                <Toggle name="showPlatform" label="Mostrar plataforma" description="Indica si el evento viene de TikTok o Twitch." settings={config} update={update}/>
                <Toggle name="showTime" label="Mostrar hora" description="Añade la hora de cada evento." settings={config} update={update}/>
              </SwitchList>
              {config.showTime && <Field label="Formato de hora" hint="Elige cómo se muestra la hora en cada evento.">{id => <Select id={id} value={config.timeFormat} onChange={event => update('timeFormat', event.target.value)}><option value="24">24 horas · 21:05</option><option value="12">12 horas · 9:05 PM</option></Select>}</Field>}
            </SettingsSection>
          </div> },
          { id: 'events', label: 'Eventos', icon: Users, content: <div className="activity-tab-panel">
            <h2>Qué aparece en la lista</h2>
            <SettingsSection title="Tipos por plataforma" data-guide="activity-types">
              <p className="help">Desactiva el tipo que no quieras mostrar en cada plataforma. Los contadores siguen contando la actividad recibida.</p>
              <div className="activity-type-groups">
                {visiblePlatforms.map(([platform, platformLabel]) => {
                  const ids = activityPlatformTypeIds[platform] || [];
                  return <section className="activity-type-group" data-platform={platform} key={platform}>
                    <div className="activity-type-group-head">
                      <SocialPlatformIcon platform={platform} size={14}/>
                      <strong>{platformLabel}</strong>
                    </div>
                    <SwitchList className="activity-type-list">
                      {activityTypes.filter(([id]) => ids.includes(id)).map(([id, label, description]) => {
                        const Icon = activityIcon(id, platform);
                        const platformType = activityPlatformTypeMeta[platform]?.[id];
                        return <div className="activity-type-row" key={id}>
                          <span className="activity-type-icon" style={{ '--activity-type-color': activityTypeMeta[id]?.color }}><Icon size={16}/></span>
                          <ToggleRow label={platformType?.label || label} description={platformType?.description || description} checked={config.platformTypes?.[platform]?.[id] !== false} onCheckedChange={value => updateType(platform, id, value)}/>
                        </div>;
                      })}
                    </SwitchList>
                  </section>;
                })}
              </div>
            </SettingsSection>
          </div> },
          { id: 'design', label: 'Diseño', icon: Palette, content: <div className="activity-tab-panel activity-design-panel" data-guide="activity-design">
            <h2>Apariencia</h2>
            <SettingsSection title="Tamaño del panel">
              <div className="activity-fields">
                <WidthSetting settings={config} update={update} min={240} max={1600} labels={{
                  mode: 'Medida del ancho',
                  px: 'Ancho',
                  percent: 'Ancho',
                  hint: widthMode === 'percent' ? 'Porcentaje del ancho de la salida.' : 'Píxeles de ancho del panel.',
                }}/>
              </div>
            </SettingsSection>
            <SettingsSection title="Tipografía y movimiento">
              <div className="activity-fields">
                <Field label="Tipografía">{id => <Select id={id} value={config.fontFamily} onChange={event => update('fontFamily', event.target.value)}>
                  {activityFonts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  {googleFontOptions(fonts, config.fontFamily).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </Select>}</Field>
                <Field label="Animación">{id => <Select id={id} value={config.animation} onChange={event => update('animation', event.target.value)}>{activityAnimations.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
              </div>
              <NotificationFonts fonts={fonts} api={api} online={online} select={value => update('fontFamily', value)}/>
            </SettingsSection>
            <SettingsSection title="Color">
              <div className="color-field-grid">
                <ColorField label="Fondo" value={config.background} onChange={value => update('background', value)}/>
                <ColorField label="Texto" value={config.color} onChange={value => update('color', value)}/>
                <ColorField label="Acento" value={config.accent} onChange={value => update('accent', value)}/>
                {visiblePlatforms.map(([platform, label]) =>
                  <ColorField key={platform} label={'Nombre en ' + label} value={platform === 'twitch' ? config.nameColorTwitch : config.nameColorTiktok} onChange={value => update(platform === 'twitch' ? 'nameColorTwitch' : 'nameColorTiktok', value)}/>
                )}
              </div>
            </SettingsSection>
            <SettingsSection title="Tamaño y espaciado">
              <div className="activity-fields">
                <RangeField label="Tamaño del texto" min={10} max={40} value={Number(config.fontSize) || defaultActivity.fontSize} display={value => value + ' px'} onChange={value => update('fontSize', value)}/>
                <RangeField label="Separación" hint="Espacio vertical entre eventos." min={0} max={24} value={Number(config.gap) || 0} display={value => value + ' px'} onChange={value => update('gap', value)}/>
                <RangeField label="Relleno" hint="Margen interior del panel." min={0} max={40} value={Number(config.padding) || 0} display={value => value + ' px'} onChange={value => update('padding', value)}/>
                <RangeField label="Radio" hint="Redondeo de las esquinas." min={0} max={60} value={Number(config.radius) || 0} display={value => value + ' px'} onChange={value => update('radius', value)}/>
                <RangeField label="Borde" hint="Grosor del borde. 0 lo oculta." min={0} max={6} value={Number(config.borderWidth) || 0} display={value => value + ' px'} onChange={value => update('borderWidth', value)}/>
              </div>
            </SettingsSection>
            <SettingsSection title="Opacidad">
              <div className="activity-fields">
                <RangeField label="Opacidad del fondo" hint="0 = transparente; 100 = fondo sólido." min={0} max={100} value={Number(config.opacity) || 0} display={value => value + ' %'} onChange={value => update('opacity', value)}/>
                <RangeField label="Opacidad del contenido" hint="Afecta a los eventos y a la cabecera." min={0} max={100} value={Number(config.contentOpacity ?? 100)} display={value => value + ' %'} onChange={value => update('contentOpacity', value)}/>
                <RangeField label="Opacidad del borde" hint="Se desvanece junto con el fondo." min={0} max={100} value={Number(config.borderOpacity) || 0} display={value => value + ' %'} onChange={value => update('borderOpacity', value)}/>
              </div>
            </SettingsSection>
          </div> },
          { id: 'css', label: 'CSS', icon: Code2, content: <div className="activity-tab-panel activity-css" data-guide="activity-css">
            <h2>CSS personalizado</h2>
            <p className="help">Se aplica únicamente al panel de actividad, tanto en la vista previa como en la salida.</p>
            <WidgetCssEditor css={config.customCss} change={value => update('customCss', value)}
              enabled={config.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
              selector=".activity-board" properties={activityCssProperties(config, resolveWidth(config, 720))}
              selectors={['.activity-header', '.activity-heading', '.activity-status', '.activity-viewers', '.activity-viewers-group', '.activity-viewers-label', '.activity-counters', '.activity-feed', '.activity-row', '.activity-icon', '.activity-avatar', '.activity-copy', '.activity-platform', '.activity-name', '.activity-text', '.activity-empty']}
              extraVariables={['--activity-type-color']}
              widget="activity" style="default" appearance={widgetThemeAppearance('activity', config)} notice={notice}
              onImportTheme={theme => setConfig(current => applyActivityWidgetTheme(current, theme))}/>
          </div> },
        ]}/>
        {error && <p className="help is-error" role="alert">{error}</p>}
      </Card>
      <Card className="activity-monitor">
        <div className="activity-preview-head">
          <div><h2>Vista previa</h2><p className="help">{connectedNames.length ? connectedNames.join(' y ') + (connectedNames.length === 1 ? ' conectado. Los eventos reales llegan a la salida.' : ' conectados. Los eventos reales llegan a la salida.') : 'Sin conectar: la vista usa eventos de ejemplo.'}</p></div>
          <SampleSwitch showSample={showSample} setShowSample={setShowSample} hasEvents={hasEvents}/>
        </div>
        <div className="activity-preview-stage" data-guide="activity-preview">{preview}</div>
        <div className="activity-preview-actions" data-guide="activity-test">
          <Field label="Probar un evento">{id => <Select id={id} value={testType} onChange={event => setTestType(event.target.value)}>{activityTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
          <div className="activity-preview-buttons">
            <Button onClick={sendTest}><Play size={15}/>Probar evento</Button>
            <Button variant="outline" onClick={clearFeed}><Trash2 size={15}/>Vaciar lista</Button>
            <Button variant="outline" onClick={resetCounters}><RotateCcw size={15}/>Reiniciar contadores</Button>
          </div>
        </div>
        <div className="activity-toolbar" data-guide="activity-toolbar">
          <Button variant="outline" onClick={openWindow} disabled={!desktop || working === 'open'}><Monitor size={15}/>{working === 'open' ? 'Abriendo…' : 'Ventana flotante'}</Button>
          <Button variant="outline" onClick={closeWindow} disabled={!desktop || working === 'close'}>{working === 'close' ? 'Cerrando…' : 'Cerrar ventana flotante'}</Button>
        </div>
        <div className="activity-preview-meta">
          <span><Radio size={13}/>{liveConnected ? 'En directo' : 'Sin conexión'}</span>
          {peakViewers > 0 && <span>Pico: {peakViewers.toLocaleString('es')}</span>}
          <span>{tool.events?.length || 0} eventos guardados</span>
          <span>{config.enabled ? 'Visible' : 'Oculto en la salida'}</span>
        </div>
      </Card>
    </div>
  </div>;
}

import { useOutputOrigin } from '../hooks/use-output-origin';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUp,
  Code2,
  Eye,
  Gift,
  Lock,
  LogIn,
  MessageCircle,
  Monitor,
  MousePointer2,
  PackageOpen,
  Palette,
  Play,
  Radio,
  RotateCcw,
  Settings2,
  Share2,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Badge, Button, Card, Input, Select } from './ui';
import { Field, NumberSettings, Toggle, ToggleRow, WidthSetting } from './fields';
import { EditorTabs } from './editor-tabs';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { WidgetCssEditor } from './css-reference';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { useStudio } from '../hooks/use-studio';
import { NotificationFontResource, NotificationFonts, googleFontOptions, notificationFontStack } from './notification-fonts';
import { canControlWindow, closeCurrentOutputWindow, closeOverlayWindow, isDesktopApp, openOverlayWindow, startOutputDrag, updateOverlayWindow } from '../lib/desktop';
import { applyActivityWidgetTheme, widgetThemeAppearance } from '../../../shared/widget-themes';
import {
  activityAnimations,
  activityFonts,
  activityOutputPath,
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
  return {
    '--activity-width': width + 'px',
    '--activity-font': notificationFontStack(config.fontFamily),
    '--activity-font-size': config.fontSize + 'px',
    '--activity-background': alpha(config.background, config.opacity),
    '--activity-content-opacity': Math.max(0, Math.min(100, Number(config.contentOpacity ?? 100))) / 100,
    '--activity-color': config.color,
    '--activity-user-color': config.userColor,
    '--activity-accent': config.accent,
    '--activity-border': alpha(config.accent, config.borderOpacity),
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

function sampleEvents() {
  const now = Date.now();
  return Object.entries(activitySamples).map(([type, sample], index) => ({
    id: 'sample-' + type,
    type,
    ...sample,
    userId: 'sample-' + type,
    avatar: '',
    createdAt: now - (Object.keys(activitySamples).length - index) * 6000,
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
  const Icon = typeIcons[event.type] || MessageCircle;
  return <span className="activity-avatar is-icon" style={{ '--activity-type-color': activityTypeMeta[event.type]?.color }}><Icon size={14} aria-hidden="true"/></span>;
}

function ActivityRow({ event, config }) {
  const meta = activityTypeMeta[event.type] || activityTypeMeta.comment;
  const Icon = typeIcons[event.type] || MessageCircle;
  const showAvatar = config.showAvatars && safeAvatar(event.avatar);
  return <li className={'activity-row activity-row-' + event.type} data-type={event.type} style={{ '--activity-type-color': meta.color }}>
    {config.showIcons && !showAvatar && <span className="activity-icon" style={{ '--activity-type-color': meta.color }}><Icon size={14} aria-hidden="true"/></span>}
    {showAvatar && <ActivityAvatar event={event} showAvatars/>}
    <div className="activity-copy">
      <span className="activity-name">{event.user}</span>
      {event.type === 'comment'
        ? <span className="activity-text">: {event.text}</span>
        : <span className="activity-text">
            {' '}{event.type === 'gift' ? 'envió' : event.type === 'chest' ? 'abrió un cofre' : event.type === 'sub' ? (event.subKind === 'superfan' ? 'se hizo' : 'se suscribió') : meta.label}
            {event.type === 'gift' && <em>{event.gift}{event.count > 1 ? ' ×' + event.count : ''}</em>}
            {event.type === 'chest' && event.coins > 0 && <em>+{event.coins}</em>}
            {event.type === 'sub' && event.subKind === 'superfan' && <em>Super Fan</em>}
          </span>}
      {config.showTime && <time dateTime={new Date(event.createdAt).toISOString()}>{timeLabel(event.createdAt, config.timeFormat)}</time>}
    </div>
  </li>;
}

export function ActivityBoard({ config: source, events = [], counters = {}, live = true, preview = false, previewWidth, onChange, onClose, windowMode = false }) {
  const config = { ...defaultActivity, ...source };
  const [settingsOpen, setSettingsOpen] = useState(false);
  const feed = useRef(null);
  const width = resolveWidth(config, previewWidth);
  const canConfigure = typeof onChange === 'function';
  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = event => { if (event.key === 'Escape') setSettingsOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen]);
  if (!config.enabled && !preview) return null;
  const recent = events.slice(-config.maxEvents);
  const rows = config.order === 'top' ? [...recent].reverse() : recent;
  const enabledTypes = activityTypes.filter(([id]) => config.types?.[id]);
  const vars = activityCssProperties(config, width);
  // La ventana flotante se arrastra desde cualquier zona del panel, sin depender del marco de Windows.
  const dragWindow = event => {
    if (!windowMode || event.button !== 0) return;
    if (event.target?.closest?.('button, input, select, textarea, a, [data-no-drag]')) return;
    event.preventDefault();
    void startOutputDrag().catch(() => {});
  };
  const scrollLatest = () => {
    const node = feed.current;
    if (node) node.scrollTop = node.scrollHeight;
  };
  const board = <section className={'activity-board activity-position-' + config.position + ' activity-animation-' + config.animation + (preview ? ' activity-preview-board' : '') + (windowMode ? ' activity-window-board' : '') + (settingsOpen ? ' is-settings-open' : '')} style={vars} aria-label="Actividad del directo" onMouseDown={windowMode ? dragWindow : undefined}>
    <NotificationFontResource family={config.fontFamily}/>
    <div className="activity-content">
      {config.showHeader && <header className="activity-header">
        <div className="activity-heading">
          <div className="activity-heading-main">
            {config.showStatus && <span className={live ? 'activity-status is-live' : 'activity-status'}><i/>{live ? 'En directo' : 'Sin conexión'}</span>}
            {(config.title !== defaultActivity.title || !config.showStatus) && <strong>{config.title}</strong>}
          </div>
          {(canConfigure || onClose) && <div className="activity-actions">
            {canConfigure && <button type="button" className="activity-action" aria-label="Ajustes de apariencia" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><Settings2 size={15}/></button>}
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
      <div className="activity-feed" ref={feed}>
        {rows.length
          ? <ul>{rows.map(event => <ActivityRow key={event.id || event.messageId || event.createdAt + event.type} event={event} config={config}/>)}</ul>
          : <div className="activity-empty"><Gift size={52} aria-hidden="true"/><p>{config.placeholder || defaultActivity.placeholder}</p></div>}
      </div>
      {windowMode && <div className="activity-composer">
        <span className="activity-composer-text"><Lock size={12} aria-hidden="true"/>{live ? 'Chat del directo · solo lectura' : 'Sin conexión'}</span>
        <span className="activity-composer-actions">
          <b>{rows.length}</b>
          <button type="button" className="activity-action" aria-label="Ir al último evento" onClick={scrollLatest}><ArrowUp size={14}/></button>
        </span>
      </div>}
    </div>
    {windowMode && !config.showHeader && (canConfigure || onClose) && <div className="activity-floating-actions">
      {canConfigure && <button type="button" className="activity-action" aria-label="Ajustes de apariencia" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><Settings2 size={15}/></button>}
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
      <p className="activity-settings-note">Se guarda automáticamente para este panel.</p>
    </div>}
  </section>;
  if (config.cssEnabled && config.customCss) {
    return <ActivityCssSurface css={config.customCss}>{board}</ActivityCssSurface>;
  }
  return board;
}

function ActivityFloatingBoard({ tool, online, token }) {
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
  const close = () => { void closeCurrentOutputWindow().catch(() => {}); };
  return <ActivityBoard config={config} events={tool.events} counters={tool.counters} live={tool.live} onChange={update} onClose={close} windowMode/>;
}

export function ActivityOutput() {
  const { state, online } = useStudio('activity');
  const tool = state?.tools.activity;
  const floating = canControlWindow();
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
    : <ActivityBoard config={tool.config} events={tool.events} counters={tool.counters} live={tool.live}/>)}</div>;
}

function SampleSwitch({ showSample, setShowSample, hasEvents }) {
  return <div className="activity-preview-switch">
    <Badge className={showSample || !hasEvents ? 'success' : ''}>{showSample || !hasEvents ? 'Vista de ejemplo' : 'Salida real'}</Badge>
    {hasEvents && <Button size="sm" variant="ghost" onClick={() => setShowSample(value => !value)}>{showSample ? 'Ver lo que hay en pantalla' : 'Ver ejemplo'}</Button>}
  </div>;
}

export function ActivityStudio({ tool, fonts, api, notice, online, connected, token }) {
  const outputOrigin = useOutputOrigin();
  const { config, setConfig, dirty, saving, error } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [tab, setTab] = useState('view');
  const [testType, setTestType] = useState('comment');
  const [showSample, setShowSample] = useState(false);
  const [windowOpen, setWindowOpen] = useState(false);
  const [windowUrl, setWindowUrl] = useState('');
  const [working, setWorking] = useState('');
  const url = new URL(activityOutputPath, outputOrigin).href;
  const overlayUrl = useMemo(() => {
    const target = new URL(url);
    if (token) target.searchParams.set('studio', token);
    return target.href;
  }, [url, token]);
  const desktop = isDesktopApp();
  const samples = useMemo(() => sampleEvents(), []);
  const hasEvents = Boolean(tool.events?.length);
  const rows = showSample || !hasEvents ? samples : tool.events;
  const counters = showSample || !hasEvents
    ? Object.fromEntries(activityTypes.map(([id]) => [id, rows.filter(row => row.type === id).length]))
    : tool.counters;
  const windowOptions = { ...config.window, decorated: false };
  const windowSignature = JSON.stringify(windowOptions);

  useEffect(() => {
    if (!desktop || !windowOpen || !windowUrl) return;
    const timer = setTimeout(() => {
      void updateOverlayWindow(windowUrl, windowOptions).catch(() => {});
    }, 160);
    return () => clearTimeout(timer);
  }, [desktop, windowOpen, windowUrl, windowSignature]);

  const updateWindow = (key, value) => setConfig(current => ({ ...current, window: { ...current.window, [key]: value } }));
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const updateType = (id, value) => setConfig(current => ({ ...current, types: { ...current.types, [id]: value } }));

  async function openWindow() {
    if (!desktop) {
      notice('La ventana con opacidad y click-through solo está disponible en la aplicación de Windows.', { type: 'info' });
      return;
    }
    setWorking('open');
    try {
      await openOverlayWindow(overlayUrl, windowOptions);
      setWindowUrl(overlayUrl);
      setWindowOpen(true);
      notice('Ventana de actividad abierta.');
    } catch (e) {
      notice(e?.message || 'No se pudo abrir la ventana.', { type: 'error' });
    } finally {
      setWorking('');
    }
  }

  async function closeWindow() {
    setWorking('close');
    try {
      await closeOverlayWindow(windowUrl || overlayUrl);
      setWindowOpen(false);
      setWindowUrl('');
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

  const preview = <ActivityBoard config={config} events={rows} counters={counters} live={connected} preview previewWidth={720}/>;

  return <div className="activity-editor editor-workspace">
    <ModuleHeader module="activity" guide="activity-header" connected={connected}
      subtitle="Chat y eventos del directo en una sola lista, con salida para OBS."
      actions={<>
        <Badge className={dirty ? 'warn' : 'success'}>{saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado'}</Badge>
        <ModuleTourButton module="activity"/>
      </>}/>
    <div className="activity-toolbar" data-guide="activity-toolbar">
      <Button variant="outline" onClick={openWindow} disabled={!desktop || working === 'open'}><Monitor size={15}/>Ventana flotante</Button>
    </div>
    <div className="editor-workspace-grid activity-editor-grid">
      <Card className="activity-settings">
        <EditorTabs value={tab} onChange={setTab} label="Ajustes de actividad" tabs={[
          { id: 'view', label: 'Vista', icon: Eye, content: <div className="activity-tab-panel">
            <h2>Vista del directo</h2>
            <Toggle name="enabled" label="Mostrar actividad en el directo" settings={config} update={update}/>
            <div className="form-row">
              <Field label="Título">{id => <Input id={id} value={config.title} maxLength={40} onChange={event => update('title', event.target.value)}/>}</Field>
              <Field label="Posición">{id => <Select id={id} value={config.position} onChange={event => update('position', event.target.value)}>{Object.entries(positionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
            </div>
            <div className="form-row">
              <Field label="Eventos visibles">{id => <Input id={id} type="number" min="1" max="50" value={config.maxEvents} onChange={event => update('maxEvents', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
              <Field label="Orden">{id => <Select id={id} value={config.order} onChange={event => update('order', event.target.value)}><option value="bottom">Lo nuevo abajo</option><option value="top">Lo nuevo arriba</option></Select>}</Field>
            </div>
            <div className="activity-toggles">
              <Toggle name="showHeader" label="Mostrar cabecera" settings={config} update={update}/>
              <Toggle name="showStatus" label="Mostrar estado En directo" settings={config} update={update}/>
              <Toggle name="showCounters" label="Mostrar contadores" settings={config} update={update}/>
              <Toggle name="showIcons" label="Mostrar iconos" settings={config} update={update}/>
              <Toggle name="showAvatars" label="Fotos de usuario" settings={config} update={update}/>
              <Toggle name="showTime" label="Mostrar hora" settings={config} update={update}/>
              <Toggle name="hideCommands" label="Ocultar comandos (!)" settings={config} update={update}/>
            </div>
            {config.showTime && <Field label="Formato de hora" hint="Elige cómo se muestra la hora en cada evento.">{id => <Select id={id} value={config.timeFormat} onChange={event => update('timeFormat', event.target.value)}><option value="24">24 horas · 21:05</option><option value="12">12 horas · 9:05 PM</option></Select>}</Field>}
          </div> },
          { id: 'events', label: 'Eventos', icon: Users, content: <div className="activity-tab-panel">
            <h2>Qué aparece en la lista</h2>
            <p className="help">Desactiva el tipo que no quieras mostrar. Los contadores siguen contando la actividad recibida.</p>
            <div className="activity-type-list" data-guide="activity-types">
              {activityTypes.map(([id, label, description]) => {
                const Icon = typeIcons[id] || MessageCircle;
                return <div className="activity-type-row" key={id}>
                  <span className="activity-type-icon" style={{ '--activity-type-color': activityTypeMeta[id]?.color }}><Icon size={16}/></span>
                  <ToggleRow label={label} description={description} checked={config.types?.[id] !== false} onCheckedChange={value => updateType(id, value)}/>
                </div>;
              })}
            </div>
            <div className="activity-test-row">
              <Field label="Probar un evento">{id => <Select id={id} value={testType} onChange={event => setTestType(event.target.value)}>{activityTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
              <Button onClick={sendTest}><Play size={15}/>Enviar prueba</Button>
            </div>
            <div className="activity-test-row">
              <Button variant="outline" onClick={clearFeed}><Trash2 size={15}/>Vaciar lista</Button>
              <Button variant="outline" onClick={resetCounters}><RotateCcw size={15}/>Reiniciar contadores</Button>
            </div>
          </div> },
          { id: 'design', label: 'Diseño', icon: Palette, content: <div className="activity-tab-panel" data-guide="activity-design">
            <h2>Apariencia</h2>
            <WidthSetting settings={config} update={update} min={240} max={1600}/>
            <div className="form-row">
              <Field label="Tipografía">{id => <Select id={id} value={config.fontFamily} onChange={event => update('fontFamily', event.target.value)}>
                {activityFonts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                {googleFontOptions(fonts, config.fontFamily).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>}</Field>
              <Field label="Animación">{id => <Select id={id} value={config.animation} onChange={event => update('animation', event.target.value)}>{activityAnimations.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
            </div>
            <NotificationFonts fonts={fonts} api={api} online={online} select={value => update('fontFamily', value)}/>
            <div className="form-row activity-colors">
              {[['background', 'Fondo'], ['color', 'Texto'], ['accent', 'Acento'], ['userColor', 'Nombre']].map(([key, label]) =>
                <Field key={key} label={label}>{id => <Input id={id} type="color" value={config[key]} onChange={event => update(key, event.target.value)}/>}</Field>
              )}
            </div>
            <NumberSettings settings={config} update={update} fields={[
              ['fontSize', 'Tamaño · px', 10, 40],
              ['gap', 'Separación · px', 0, 24],
              ['padding', 'Relleno · px', 0, 40],
              ['radius', 'Radio · px', 0, 60],
              ['borderWidth', 'Borde · px', 0, 6],
              ['opacity', 'Fondo · %', 0, 100],
              ['contentOpacity', 'Contenido · %', 0, 100],
              ['borderOpacity', 'Borde · %', 0, 100],
            ]}/>
          </div> },
          { id: 'css', label: 'CSS', icon: Code2, content: <div className="activity-tab-panel activity-css" data-guide="activity-css">
            <h2>CSS personalizado</h2>
            <p className="help">Se aplica únicamente al panel de actividad, tanto en la vista previa como en la salida.</p>
            <WidgetCssEditor css={config.customCss} change={value => update('customCss', value)}
              enabled={config.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
              selector=".activity-board" properties={activityCssProperties(config, resolveWidth(config, 720))}
              selectors={['.activity-header', '.activity-heading', '.activity-status', '.activity-counters', '.activity-feed', '.activity-row', '.activity-icon', '.activity-avatar', '.activity-copy', '.activity-name', '.activity-text', '.activity-empty']}
              extraVariables={['--activity-type-color']}
              widget="activity" style="default" appearance={widgetThemeAppearance('activity', config)} notice={notice}
              onImportTheme={theme => setConfig(current => applyActivityWidgetTheme(current, theme))}/>
          </div> },
          { id: 'window', label: 'Ventana', icon: Settings2, content: <div className="activity-tab-panel">
            <h2>Ventana para OBS</h2>
            {!desktop && <p className="help">Abre Stream Buddy desde la aplicación de Windows para usar la ventana con opacidad y click-through. El enlace de salida sigue funcionando en OBS como fuente de navegador.</p>}
            {desktop && <>
              <div className="activity-window-actions" data-guide="activity-window">
                <Button onClick={openWindow} disabled={working === 'open'}><Monitor size={15}/>{working === 'open' ? 'Abriendo…' : 'Abrir ventana'}</Button>
                <Button variant="outline" onClick={closeWindow} disabled={!windowOpen || working === 'close'}>{working === 'close' ? 'Cerrando…' : 'Cerrar ventana'}</Button>
              </div>
              <Field label={'Opacidad de la ventana: ' + config.window.opacity + '%'} hint="Solo afecta a la ventana de Windows, no a la fuente de OBS.">{id => <input id={id} type="range" min="20" max="100" step="1" value={config.window.opacity} onChange={event => updateWindow('opacity', Number(event.target.value))}/>}</Field>
              <div className="activity-toggles">
                <ToggleRow label="Click-through" description="Los clics atraviesan la ventana. Desactívalo desde este panel cuando quieras moverla." checked={config.window.clickThrough} onCheckedChange={value => updateWindow('clickThrough', value)}/>
                <ToggleRow label="Siempre encima" description="Mantiene la ventana por delante del juego y de OBS." checked={config.window.alwaysOnTop} onCheckedChange={value => updateWindow('alwaysOnTop', value)}/>
                <ToggleRow label="Ocultar de la barra de tareas" description="Puede dificultar encontrarla en OBS. Déjalo desactivado si usas captura de ventana." checked={config.window.skipTaskbar} onCheckedChange={value => updateWindow('skipTaskbar', value)}/>
              </div>
              <p className="help"><MousePointer2 size={13}/> La ventana se abre siempre sin bordes de Windows. Arrastra cualquier zona del panel para moverla. Usa el engranaje del panel para ajustar la opacidad del fondo y del contenido sin volver al editor. La captura de ventana de OBS puede variar con fondos transparentes. Si necesitas alfa real, usa <strong>Copiar salida</strong> como fuente de navegador.</p>
            </>}
          </div> },
        ]}/>
        {error && <p className="help is-error">{error}</p>}
      </Card>
      <Card className="activity-monitor">
        <div className="activity-preview-head">
          <div><h2>Vista previa</h2><p className="help">{connected ? 'TikTok conectado. Los eventos reales llegan a la salida.' : 'Sin conectar: la vista usa eventos de ejemplo.'}</p></div>
          <SampleSwitch showSample={showSample} setShowSample={setShowSample} hasEvents={hasEvents}/>
        </div>
        <div className="activity-preview-stage" data-guide="activity-preview">{preview}</div>
        <div className="activity-preview-meta">
          <span><Radio size={13}/>{connected ? 'En directo' : 'Sin conexión'}</span>
          <span>{tool.events?.length || 0} eventos guardados</span>
        </div>
      </Card>
    </div>
  </div>;
}

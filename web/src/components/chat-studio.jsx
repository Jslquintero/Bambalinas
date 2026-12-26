import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Eye, Filter, MessageSquare, Palette, Play, Radio, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Select, Textarea } from './ui';
import { Field, Toggle, ToggleRow } from './fields';
import { EditorTabs } from './editor-tabs';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { OutputLinks } from './output-controls';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { useStudio } from '../hooks/use-studio';
import { NotificationFontResource, NotificationFonts, googleFontOptions, notificationFontStack } from './notification-fonts';
import { platformNames } from '../lib/platform-scope';
import { defaultBlocked } from '../../../shared/blocked-words';
import {
  chatColorForUser,
  chatFonts,
  chatLaneWait,
  chatOutputPath,
  chatSamples,
  chatWeights,
  defaultChat,
  migrateChat,
  validateChat,
} from '../../../modules/chat/config';
import './editor-workspace.css';
import './chat.css';

const storage = { key: 'live-studio.chat.pending.v1', validate: validateChat, migrate: migrateChat, action: 'chat/save' };

function ChatRange({ label, hint, value, min, max, step = 1, display, onChange }) {
  return <Field label={label} hint={hint}>{id => <div className="chat-range">
    <input id={id} type="range" min={min} max={max} step={step} value={value}
      onChange={event => onChange(Number(event.target.value))}/>
    <output htmlFor={id}>{display ? display(value) : value}</output>
  </div>}</Field>;
}

function ChatColor({ label, value, onChange }) {
  return <label className="chat-color">
    <input type="color" value={value} onChange={event => onChange(event.target.value)}/>
    <span className="chat-color-swatch" style={{ background: value }} aria-hidden="true"/>
    <span className="chat-color-text">
      <span className="chat-color-label">{label}</span>
      <span className="chat-color-value">{String(value).toUpperCase()}</span>
    </span>
  </label>;
}

function estimateWidth(item, config) {
  const content = (config.showName ? item.user + ': ' : '') + item.text;
  let units = 0;
  for (const character of content) {
    const code = character.codePointAt(0);
    const wide = code >= 0x1f000 || /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/u.test(character);
    units += wide ? 1 : 0.56;
  }
  return Math.ceil(units * config.fontSize + config.fontSize * 1.2);
}

// El ancho real depende de la tipografía elegida, así que se mide el texto con
// los mismos estilos del escenario. Si no se puede medir (por ejemplo en un DOM
// sin maquetación) se usa la estimación por caracteres.
function measureWidth(stage, item, config) {
  if (!stage) return estimateWidth(item, config);
  const doc = stage.ownerDocument || document;
  const node = doc.createElement('span');
  node.className = 'chat-danmaku';
  node.setAttribute('aria-hidden', 'true');
  node.style.visibility = 'hidden';
  node.style.animation = 'none';
  node.style.left = '0';
  node.style.right = 'auto';
  node.style.top = '0';
  if (config.showName) {
    const name = doc.createElement('b');
    name.textContent = item.user;
    node.append(name, doc.createTextNode(': '));
  }
  node.append(doc.createTextNode(item.text));
  stage.appendChild(node);
  const width = node.getBoundingClientRect().width;
  node.remove();
  const outline = Math.max(0, Number(config.outlineWidth) || 0);
  return width > 0 ? width + outline * 2 + 4 : estimateWidth(item, config);
}

function outlineShadow(width, color) {
  const size = Math.max(0, Number(width) || 0);
  if (!size) return 'none';
  return [
    `-${size}px 0 0 ${color}`,
    `${size}px 0 0 ${color}`,
    `0 -${size}px 0 ${color}`,
    `0 ${size}px 0 ${color}`,
    `-${size}px -${size}px 0 ${color}`,
    `${size}px -${size}px 0 ${color}`,
    `-${size}px ${size}px 0 ${color}`,
    `${size}px ${size}px 0 ${color}`,
  ].join(', ');
}

function usePreviewComments(enabled) {
  const [comments, setComments] = useState([]);
  useEffect(() => {
    if (!enabled) return;
    let index = 0;
    const emit = () => {
      const sample = chatSamples[index++ % chatSamples.length];
      setComments(list => [...list.slice(-40), {
        id: 'sample-' + Date.now() + '-' + index,
        user: sample.user,
        text: sample.text,
        platform: 'preview',
        createdAt: Date.now(),
      }]);
    };
    emit();
    const timer = window.setInterval(emit, 1200);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return comments;
}

export function DanmakuStage({ config: source, comments = [], preview = false }) {
  const config = { ...defaultChat, ...source };
  const stageRef = useRef(null);
  const [active, setActive] = useState([]);
  const lanesRef = useRef([]);
  const queueRef = useRef([]);
  const seenRef = useRef(new Set());
  const initializedRef = useRef(false);
  const nextLaneRef = useRef(0);
  const timersRef = useRef(new Set());
  const activeCountRef = useRef(0);
  const spawnCountRef = useRef(0);
  const stageSizeRef = useRef({ width: 1280, height: 720 });
  const configRef = useRef(config);
  configRef.current = config;
  const previewRef = useRef(preview);
  previewRef.current = preview;

  const layoutKey = [
    config.fontSize,
    config.fontWeight,
    config.fontFamily,
    config.showName,
    config.lanes,
    config.areaTop,
    config.areaHeight,
    config.laneGap,
    config.direction,
    config.maxOnScreen,
  ].join('|');

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const measure = () => {
      const width = node.clientWidth || window.innerWidth || 1280;
      const height = node.clientHeight || window.innerHeight || 720;
      stageSizeRef.current = { width, height };
      node.style.setProperty('--chat-stage-width', width + 'px');
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [config.enabled]);

  useEffect(() => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current.clear();
    lanesRef.current = [];
    queueRef.current = [];
    nextLaneRef.current = 0;
    activeCountRef.current = 0;
    setActive([]);
  }, [layoutKey]);

  useEffect(() => {
    const fresh = [];
    if (preview) {
      for (const comment of comments) {
        if (!comment || !comment.id || seenRef.current.has(comment.id)) continue;
        seenRef.current.add(comment.id);
        fresh.push(comment);
      }
    } else {
      // La primera lectura de la salida es el historial: se marca como visto
      // para no repetirlo, incluso cuando todavía no hay ningún comentario.
      const first = !initializedRef.current;
      initializedRef.current = true;
      for (const comment of comments) {
        if (!comment || !comment.id || seenRef.current.has(comment.id)) continue;
        seenRef.current.add(comment.id);
        if (!first) fresh.push(comment);
      }
    }
    if (seenRef.current.size > 4000) seenRef.current = new Set([...seenRef.current].slice(-2000));
    if (!fresh.length) return;
    queueRef.current.push(...fresh);
    if (queueRef.current.length > 120) queueRef.current.splice(0, queueRef.current.length - 120);
  }, [comments, preview]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const config = configRef.current;
      if (!config.enabled && !previewRef.current) return;
      if (!queueRef.current.length) return;
      if (activeCountRef.current >= config.maxOnScreen) return;
      const size = stageSizeRef.current;
      const laneHeight = Math.max(config.fontSize + config.laneGap, config.fontSize * 1.35);
      const area = Math.max(laneHeight, size.height * config.areaHeight / 100);
      const maxLanes = Math.max(1, Math.floor(area / laneHeight));
      const laneCount = config.lanes > 0 ? Math.min(config.lanes, maxLanes) : maxLanes;
      if (lanesRef.current.length !== laneCount) {
        lanesRef.current = Array.from({ length: laneCount }, (_, index) => lanesRef.current[index] || { at: 0, width: 0 });
      }
      const item = queueRef.current[0];
      if (!item) return;
      const duration = config.speed * 1000;
      const viewport = size.width || 1280;
      const width = measureWidth(stageRef.current, item, config);
      const now = Date.now();
      // Cada mensaje tarda lo mismo en cruzar, así que cuanto más ancho es más
      // rápido se mueve. Se espera lo necesario para el más ancho de los dos
      // (el anterior y el nuevo) y así el nuevo nunca lo alcanza ni lo pisa.
      const freeAt = state => {
        if (!state?.at) return 0;
        return state.at + chatLaneWait(width, state.width, duration, viewport);
      };
      let lane = -1;
      for (let offset = 0; offset < laneCount; offset++) {
        const index = (nextLaneRef.current + offset) % laneCount;
        if (freeAt(lanesRef.current[index]) <= now) {
          lane = index;
          break;
        }
      }
      if (lane < 0) return;
      nextLaneRef.current = (lane + 1) % laneCount;
      queueRef.current.shift();
      lanesRef.current[lane] = { at: now, width };
      const entry = {
        ...item,
        key: item.id + '-' + (++spawnCountRef.current),
        top: size.height * config.areaTop / 100 + lane * laneHeight,
        duration,
        color: config.colorize ? chatColorForUser(item.user) : config.color,
      };
      activeCountRef.current += 1;
      setActive(list => [...list, entry]);
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(timerId);
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);
        setActive(list => list.filter(row => row.key !== entry.key));
      }, duration + 300);
      timersRef.current.add(timerId);
    }, 120);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => () => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current.clear();
  }, []);

  const stageStyle = {
    '--chat-font': notificationFontStack(config.fontFamily),
    '--chat-font-size': config.fontSize + 'px',
    '--chat-weight': config.fontWeight,
    '--chat-outline-width': config.outlineWidth + 'px',
    '--chat-outline': config.outline,
    '--chat-outline-shadow': outlineShadow(config.outlineWidth, config.outline),
    '--chat-opacity': Math.max(0, Math.min(100, config.opacity)) / 100,
  };

  if (!config.enabled && !preview) return null;
  return <div ref={stageRef}
    className={'chat-stage' + (preview ? ' is-preview' : '') + (config.direction === 'ltr' ? ' is-ltr' : '')}
    style={stageStyle} aria-label="Chat flotante">
    <NotificationFontResource family={config.fontFamily}/>
    {active.map(item => <span key={item.key} className="chat-danmaku"
      style={{ top: item.top + 'px', color: item.color, '--chat-duration': item.duration + 'ms' }}>
      {config.showName && <b>{item.user}</b>}{config.showName && ': '}{item.text}
    </span>)}
  </div>;
}

export function ChatOutput() {
  const { state, online } = useStudio('chat');
  const tool = state?.tools.chat;
  useEffect(() => {
    document.documentElement.classList.add('chat-output');
    document.documentElement.style.colorScheme = 'normal';
    return () => {
      document.documentElement.classList.remove('chat-output');
      document.documentElement.style.removeProperty('color-scheme');
    };
  }, []);
  if (!online || !tool) return null;
  return <DanmakuStage config={tool.config} comments={tool.comments}/>;
}

export function ChatStudio({ tool, fonts, api, notice, online, tiktokConnected, twitchConnected, platforms, active = true }) {
  const outputOrigin = useOutputOrigin();
  const { config, setConfig, dirty, saving, error } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [tab, setTab] = useState('chat');
  const [blocked, setBlocked] = useState(() => (Array.isArray(tool.blocked) ? tool.blocked : []));
  const [savedBlocked, setSavedBlocked] = useState(() => (Array.isArray(tool.blocked) ? tool.blocked : []));
  const [savingBlocked, setSavingBlocked] = useState(false);
  const blockedDirty = blocked.join('\n') !== savedBlocked.join('\n');
  const remoteBlockedKey = (Array.isArray(tool.blocked) ? tool.blocked : []).join('\n');
  const lastRemoteBlockedKey = useRef(remoteBlockedKey);
  const activePlatforms = useMemo(() => (platforms?.length ? platforms : ['tiktok']), [platforms]);
  const platform = activePlatforms.includes(config.platform) ? config.platform : activePlatforms[0];
  const platformConnected = platform === 'twitch' ? twitchConnected : tiktokConnected;
  const connections = activePlatforms.map(id => ({ id, name: platformNames[id] || id, connected: id === 'twitch' ? twitchConnected : tiktokConnected }));
  const previewComments = usePreviewComments(active);
  const url = new URL(tool.url ?? chatOutputPath, outputOrigin).href;

  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));

  useEffect(() => {
    if (config.platform === platform) return;
    setConfig(current => current.platform === platform ? current : { ...current, platform });
  }, [platform, config.platform, setConfig]);

  useEffect(() => {
    if (remoteBlockedKey === lastRemoteBlockedKey.current) return;
    lastRemoteBlockedKey.current = remoteBlockedKey;
    if (blockedDirty) return;
    const next = Array.isArray(tool.blocked) ? tool.blocked : [];
    setBlocked(next);
    setSavedBlocked(next);
  }, [remoteBlockedKey, blockedDirty, tool.blocked]);

  function addRecommendedBlocked() {
    setBlocked(current => [...new Set([...current.map(word => String(word).trim()).filter(Boolean), ...defaultBlocked])]);
  }

  async function saveBlocked() {
    if (savingBlocked) return;
    const next = [...new Set(blocked.map(word => String(word).trim()).filter(Boolean))];
    setSavingBlocked(true);
    try {
      if (!(await api('commands/blocked', { blocked: next }))) return;
      setBlocked(next);
      setSavedBlocked(next);
      notice('Palabras prohibidas guardadas.');
    } finally {
      setSavingBlocked(false);
    }
  }

  async function sendTest() {
    if (!(await api('chat/test'))) return;
    notice('Comentario de prueba enviado a la salida.');
  }

  async function clearChat() {
    if (await api('chat/clear')) notice('Chat en pantalla vaciado.');
  }

  return <div className="chat-editor editor-workspace">
    <ModuleHeader module="chat" guide="chat-header" connections={connections} compatibility={false}
      subtitle="Comentarios deslizándose por la pantalla al estilo NicoNico Douga."
      actions={<>
        <Badge className={dirty ? 'warn' : 'success'}>{saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado'}</Badge>
        <ModulePlatformCompatibility module="chat"/>
        <ModuleTourButton module="chat"/>
        <OutputLinks url={url} notice={notice} message="Salida del Chat flotante copiada." fallback="Salida del Chat flotante" copyLabel="Copiar salida" openLabel="Abrir salida" iconSize={15} size="sm"/>
      </>}/>
    <div className="editor-workspace-grid chat-editor-grid">
      <Card className="chat-settings" data-guide="chat-settings">
        <div className="chat-intro" data-guide="chat-activation">
          <div className="chat-intro-heading">
            <div>
              <h2>Chat flotante</h2>
              <p className="help">Elige qué comentarios aparecen y cómo se ven en tu directo.</p>
            </div>
            <Toggle name="enabled" label="Mostrar en el directo" settings={config} update={update}/>
          </div>
        </div>
        <EditorTabs value={tab} onChange={setTab} label="Ajustes del Chat flotante" tabs={[
          { id: 'chat', label: 'Chat', icon: MessageSquare, content: <div className="chat-tab-panel">
            <h2>Qué comentarios aparecen</h2>
            <div className="chat-switch-list">
              <ToggleRow label="Mostrar comandos (!)" description="Mensajes que empiezan por !, como !precio o !redes." checked={!config.hideCommands} onCheckedChange={checked => update('hideCommands', !checked)}/>
              <Toggle name="showName" label="Mostrar nombre" description="Añade el usuario delante de cada comentario." settings={config} update={update}/>
            </div>
            <section className="chat-group">
              <h3>Origen y filtro</h3>
              <Field label="Plataforma" hint="El overlay muestra un solo chat a la vez.">{id => <Select id={id} value={platform} onChange={event => update('platform', event.target.value)}>
                {activePlatforms.map(value => <option key={value} value={value}>{platformNames[value] || value}</option>)}
              </Select>}</Field>
              <ChatRange label="Límite de caracteres" hint="Los mensajes más largos no se muestran." min={1} max={500} value={config.charLimit} onChange={value => update('charLimit', value)}/>
            </section>
            <section className="chat-group">
              <h3>Disposición en pantalla</h3>
              <div className="chat-fields">
                <ChatRange label="Máximo en pantalla" min={1} max={60} value={config.maxOnScreen} onChange={value => update('maxOnScreen', value)}/>
                <ChatRange label="Filas" hint="0 = automático (1 a 20)." min={0} max={20} value={config.lanes} display={value => value === 0 ? 'Automático' : value} onChange={value => update('lanes', value)}/>
              </div>
              <Field label="Dirección">{id => <Select id={id} value={config.direction} onChange={event => update('direction', event.target.value)}>
                <option value="rtl">Derecha a izquierda</option>
                <option value="ltr">Izquierda a derecha</option>
              </Select>}</Field>
            </section>
          </div> },
          { id: 'filters', label: 'Filtros', icon: Filter, content: <div className="chat-tab-panel">
            <h2>Filtros del chat</h2>
            <p className="help">Se aplican antes de mostrar el comentario en pantalla.</p>
            <Field label="Usuarios ocultos" hint="Uno por línea. Útil para bots como Nightbot o Moobot.">{id =>
              <Textarea id={id} rows={3} value={(config.hiddenUsers || []).join('\n')} onChange={event => update('hiddenUsers', event.target.value.split(/[\n,]/))}/>
            }</Field>
            <Field label="Palabras prohibidas" hint="Se comparten con Texto a voz y Comandos de chat. Una por línea; si el comentario las contiene, no se muestra.">{id =>
              <Textarea id={id} rows={4} value={(blocked ?? []).join('\n')} onChange={event => setBlocked(event.target.value.split('\n'))}/>
            }</Field>
            <div className="chat-filter-actions">
              <Button variant="outline" size="sm" onClick={addRecommendedBlocked}>Añadir lista recomendada</Button>
              <Button size="sm" disabled={!blockedDirty || !online || savingBlocked} onClick={saveBlocked}>{savingBlocked ? 'Guardando…' : blockedDirty ? 'Guardar palabras' : 'Palabras guardadas'}</Button>
            </div>
          </div> },
          { id: 'style', label: 'Estilo', icon: Palette, content: <div className="chat-tab-panel">
            <h2>Tipografía y movimiento</h2>
            <div className="chat-fields">
              <Field label="Tipografía">{id => <Select id={id} value={config.fontFamily} onChange={event => update('fontFamily', event.target.value)}>
                {chatFonts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                {googleFontOptions(fonts, config.fontFamily).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>}</Field>
              <Field label="Grosor">{id => <Select id={id} value={config.fontWeight} onChange={event => update('fontWeight', Number(event.target.value))}>
                {chatWeights.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>}</Field>
            </div>
            <NotificationFonts fonts={fonts} api={api} online={online} select={value => update('fontFamily', value)}/>
            <div className="chat-style-row">
              <ChatRange label="Tamaño" min={10} max={80} value={config.fontSize} onChange={value => update('fontSize', value)}/>
              <ChatRange label="Contorno" min={0} max={8} value={config.outlineWidth} onChange={value => update('outlineWidth', value)}/>
              <ChatRange label="Opacidad" min={0} max={100} value={config.opacity} onChange={value => update('opacity', value)}/>
            </div>
            <div className="chat-color-section">
              <h3>Color</h3>
              <div className="chat-color-grid">
                <ChatColor label="Texto" value={config.color} onChange={value => update('color', value)}/>
                <ChatColor label="Borde" value={config.outline} onChange={value => update('outline', value)}/>
              </div>
            </div>
            <Toggle name="colorize" label="Color por usuario" description="Cada nombre recibe un color de la paleta, como en NicoNico Douga." settings={config} update={update}/>
            <div className="chat-fields chat-range-fields">
              <ChatRange label="Cruce" min={3} max={30} value={config.speed} onChange={value => update('speed', value)}/>
              <ChatRange label="Separación" min={0} max={30} value={config.laneGap} onChange={value => update('laneGap', value)}/>
              <ChatRange label="Inicio" min={0} max={100} value={config.areaTop} onChange={value => update('areaTop', value)}/>
              <ChatRange label="Alto" min={10} max={100} value={config.areaHeight} onChange={value => update('areaHeight', value)}/>
            </div>
            <p className="help">Más segundos significa un recorrido más lento. La separación es el espacio vertical entre filas; la cantidad de filas se elige en la pestaña Chat.</p>
          </div> },
        ]}/>
        {error && <p className="help is-error">{error}</p>}
      </Card>
      <Card className="chat-monitor">
        <div className="chat-preview-head">
          <div><h2>Vista previa</h2><p className="help">{platformConnected ? platformNames[platform] + ' conectado. Los comentarios reales llegan a la salida.' : platformNames[platform] + ' sin conectar. La vista usa comentarios de ejemplo.'}</p></div>
          <Badge className={platformConnected ? 'success' : ''}>{platformConnected ? 'En directo' : 'Ejemplo'}</Badge>
        </div>
        <div className="chat-preview-stage" data-guide="chat-preview"><DanmakuStage config={config} comments={previewComments} preview/></div>
        <div className="chat-preview-meta">
          <span><Radio size={13}/>{platformConnected ? 'Recibiendo ' + platformNames[platform] : 'Sin conexión'}</span>
          <span><Eye size={13}/>{tool.comments?.length || 0} comentarios recientes</span>
          <span>{config.enabled ? 'Visible' : 'Oculto en la salida'}</span>
        </div>
        <div className="chat-toolbar" data-guide="chat-test">
          <Button onClick={sendTest}><Play size={15}/>Probar comentario</Button>
          <Button variant="outline" onClick={clearChat}><Trash2 size={15}/>Vaciar pantalla</Button>
        </div>
      </Card>
    </div>
  </div>;
}

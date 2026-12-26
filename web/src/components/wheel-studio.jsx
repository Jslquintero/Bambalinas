import spinSound from '../assets/wheel-spin.wav';
import winSound from '../assets/wheel-win.wav';
import boardCSS from './wheel.css?raw';
import effectsCSS from './text-effects.css?raw';
import { boardStyle } from '../lib/widget-css';
import { validateThemeCSS } from '../../../shared/custom-themes';
import { defaultWheel, validateWheel, wheelOutputPath, wheelPositions, safeAvatar } from '../../../modules/wheel/config';
import { Dices, Code2, Play, Plus, RotateCcw, Settings2, Sparkles, Trash2, ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStudio } from '../hooks/use-studio';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { EditorTabs } from './editor-tabs';
import { EditorViewSwitch } from './editor-view-switch';
import { OutputLinks } from './output-controls';
import { AutoFitPreview } from './auto-fit-preview';
import { WidgetCssEditor } from './css-reference';
import { TextEffectSettings } from './text-effects';
import { Field, ModuleIntro, OverlayColors, RangeField, SettingsSection, SwitchList, Toggle, ToggleRow } from './fields';
import { Badge, Button, Card, Input, Select } from './ui';
import './wheel.css';
import './editor-workspace.css';
import './wheel-studio.css';

const storage = { key: 'live-studio.wheel.pending.v1', validate: validateWheel, migrate: validateWheel, action: 'wheel/save' };
const phaseLabels = { idle: 'Lista', spinning: 'Girando', result: 'Mostrando desafío' };
const maxItems = 24;

function newItem() {
  return { id: 'desafio-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), text: 'Nuevo desafío' };
}

function shorten(text, limit) {
  const value = String(text || '');
  return value.length > limit ? value.slice(0, limit - 1).trimEnd() + '…' : value;
}

function mixHex(from, to, ratio) {
  const parse = value => {
    const match = /^#([a-f0-9]{6})$/i.exec(String(value || ''));
    return match ? [0, 2, 4].map(index => parseInt(match[1].slice(index, index + 2), 16)) : [23, 27, 36];
  };
  const a = parse(from), b = parse(to);
  return '#' + a.map((value, index) => Math.round(value + (b[index] - value) * ratio).toString(16).padStart(2, '0')).join('');
}

function polar(cx, cy, radius, angle) {
  const radians = (angle - 90) * Math.PI / 180;
  return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)];
}

function sectorPath(index, count, radius = 48) {
  const start = index * 360 / count;
  const end = (index + 1) * 360 / count;
  const [x1, y1] = polar(50, 50, radius, start);
  const [x2, y2] = polar(50, 50, radius, end);
  const large = end - start > 180 ? 1 : 0;
  return 'M50 50 L' + x1.toFixed(3) + ' ' + y1.toFixed(3) + ' A' + radius + ' ' + radius + ' 0 ' + large + ' 1 ' + x2.toFixed(3) + ' ' + y2.toFixed(3) + ' Z';
}

function WheelCSSSurface({ css, children }) {
  const host = useRef(null), [root, setRoot] = useState(null);
  useLayoutEffect(() => setRoot(host.current.shadowRoot || host.current.attachShadow({ mode: 'open' })), []);
  return <div className="wheel-css-surface" ref={host}>{root && createPortal(<><style>{boardCSS}</style><style>{effectsCSS}</style><style>{css}</style>{children}</>, root)}</div>;
}

function WheelAvatar({ user }) {
  const [failed, setFailed] = useState('');
  const src = safeAvatar(user?.avatar);
  return <span className="wheel-avatar">{src && failed !== src
    ? <img src={src} alt={'Foto de ' + (user?.name || 'espectador')} referrerPolicy="no-referrer" onError={() => setFailed(src)}/>
    : <span aria-hidden="true">{Array.from(user?.name || '?')[0].toUpperCase()}</span>}</span>;
}

function WheelSound({ config, spinning, spinId, startedAt, endsAt }) {
  const player = useRef(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const audio = player.current;
    if (!audio || !config.soundEnabled) return;
    audio.volume = Math.max(0, Math.min(1, Number(config.soundVolume) / 100));
    audio.loop = true;
    audio.preservesPitch = false;
    audio.mozPreservesPitch = false;
    audio.webkitPreservesPitch = false;
    if (!spinning) {
      audio.pause();
      try { audio.currentTime = 0; } catch {}
      return;
    }
    let active = true, rateFrame = 0;
    const sync = () => {
      try {
        const elapsed = Math.max(0, (Date.now() - Number(startedAt || Date.now())) / 1000);
        audio.currentTime = Number.isFinite(audio.duration) && audio.duration > 0 ? elapsed % audio.duration : 0;
      } catch {}
    };
    const updateRate = () => {
      if (!active) return;
      const total = Math.max(1, Number(endsAt) - Number(startedAt));
      const progress = Math.max(0, Math.min(1, (Date.now() - Number(startedAt)) / total));
      const landingStart = .8;
      const speed = progress <= landingStart
        ? Math.pow(1 - progress / landingStart, 2)
        : Math.sin(Math.PI * ((progress - landingStart) / (1 - landingStart))) * .08;
      audio.playbackRate = .42 + .78 * speed;
      if (progress < 1 && typeof requestAnimationFrame === 'function') rateFrame = requestAnimationFrame(updateRate);
      else audio.pause();
    };
    const start = () => {
      if (!active) return;
      sync();
      updateRate();
      audio.play()?.then(() => { if (active) setBlocked(false); }).catch(error => { if (active && error?.name === 'NotAllowedError') setBlocked(true); });
    };
    const loaded = () => { audio.removeEventListener('loadedmetadata', loaded); sync(); };
    if (audio.readyState < 1) audio.addEventListener('loadedmetadata', loaded);
    start();
    return () => {
      active = false;
      if (rateFrame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rateFrame);
      audio.removeEventListener('loadedmetadata', loaded);
      audio.pause();
    };
  }, [config.soundEnabled, config.soundVolume, spinning, spinId, startedAt, endsAt]);
  if (!config.soundEnabled) return null;
  const enable = () => {
    const audio = player.current;
    if (!audio) return;
    if (spinning) {
      audio.play()?.then(() => setBlocked(false)).catch(() => {});
      return;
    }
    const muted = audio.muted, volume = audio.volume;
    audio.muted = true;
    audio.volume = 0;
    audio.play()?.then(() => {
      audio.pause();
      try { audio.currentTime = 0; } catch {}
      audio.muted = muted;
      audio.volume = volume;
      setBlocked(false);
    }).catch(() => {
      audio.muted = muted;
      audio.volume = volume;
    });
  };
  return <>
    <audio ref={player} src={spinSound} preload="auto" loop hidden/>
    {blocked && <button type="button" className="wheel-enable-sound" onClick={enable}>Activar sonido</button>}
  </>;
}

function WheelWinSound({ config, phase, spinId, endsAt }) {
  const player = useRef(null);
  const played = useRef('');
  useEffect(() => {
    const audio = player.current;
    if (!audio || !config.soundEnabled) return;
    audio.volume = Math.max(0, Math.min(1, Number(config.soundVolume) / 100));
    audio.loop = false;
    let active = true, timer = null;
    const play = () => {
      if (!active || !spinId || played.current === spinId) return;
      played.current = spinId;
      try { audio.currentTime = 0; } catch {}
      audio.play()?.catch(() => {});
    };
    if (phase === 'result') {
      if (Date.now() - Number(endsAt || 0) <= 3000) play();
    } else if (phase !== 'spinning') {
      audio.pause();
      try { audio.currentTime = 0; } catch {}
    } else {
      if (played.current !== spinId) {
        audio.pause();
        try { audio.currentTime = 0; } catch {}
      }
      const delay = Number(endsAt) - Date.now();
      if (delay <= 0) {
        if (Date.now() - Number(endsAt || 0) <= 3000) play();
      } else {
        timer = setTimeout(play, delay);
      }
    }
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [config.soundEnabled, config.soundVolume, phase, spinId, endsAt]);
  if (!config.soundEnabled) return null;
  return <audio ref={player} src={winSound} preload="auto" hidden/>;
}

function WheelBoard({ config, items = [], chosenIndex = 0, user = '', phase = 'idle', startedAt = 0, endsAt = 0, spinId = '' }) {
  const disc = useRef(null);
  const pointer = useRef(null);
  const count = items.length;
  const labels = items.map(item => shorten(item.text, count > 12 ? 11 : count > 8 ? 14 : 18));
  const longest = Math.max(1, ...labels.map(label => label.length));
  const labelSize = Math.max(2.1, Math.min(4.4, 34 / Math.max(1, count), 58 / longest));
  useEffect(() => {
    const element = disc.current;
    if (!element) return;
    const mark = pointer.current;
    const resetPointer = () => {
      if (mark) mark.style.transform = '';
    };
    if (phase !== 'spinning' || !count) {
      element.style.transform = 'rotate(0deg)';
      resetPointer();
      return;
    }
    const segment = 360 / count;
    const target = 6 * 360 - (chosenIndex + .5) * segment;
    // Solo a veces la rueda amaga con parar en otro desafío, y el lado es aleatorio.
    const decoyOffset = Math.random() < .5 ? Math.min(segment, 45) * (Math.random() < .5 ? -1 : 1) : 0;
    const decoyTarget = target - decoyOffset;
    const leanDirection = Math.random() < .5 ? -1 : 1;
    const landingStart = .8;
    const total = Math.max(1, endsAt - startedAt);
    let frame = 0;
    let previousAngle = 0;
    let previousTime = Date.now();
    const tick = () => {
      const now = Date.now();
      const progress = Math.max(0, Math.min(1, (now - startedAt) / total));
      let angle;
      if (progress <= landingStart) {
        const phaseProgress = progress / landingStart;
        angle = decoyTarget * (1 - Math.pow(1 - phaseProgress, 3));
      } else {
        const phaseProgress = (progress - landingStart) / (1 - landingStart);
        angle = decoyTarget + decoyOffset * (phaseProgress * phaseProgress * (3 - 2 * phaseProgress));
      }
      element.style.transform = 'rotate(' + angle.toFixed(3) + 'deg)';
      if (mark) {
        const elapsed = Math.max(1, now - previousTime);
        const speed = Math.abs(angle - previousAngle) / elapsed;
        const segmentPhase = ((angle / segment) % 1 + 1) % 1;
        const pulse = Math.pow(Math.abs(Math.cos(Math.PI * segmentPhase)), 2);
        const amplitude = 3 + 11 * (1 - Math.min(1, speed / .9));
        const landingProgress = progress > landingStart ? (progress - landingStart) / (1 - landingStart) : 0;
        const landing = landingProgress ? Math.sin(landingProgress * Math.PI * 4) * 12 * (1 - landingProgress) : 0;
        const pointerAngle = Math.max(-18, Math.min(18, leanDirection * pulse * amplitude + landing));
        mark.style.transform = 'translateX(-50%) rotate(' + pointerAngle.toFixed(2) + 'deg)';
      }
      previousAngle = angle;
      previousTime = now;
      if (progress < 1 && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      resetPointer();
    };
  }, [phase, spinId, chosenIndex, count, startedAt, endsAt]);

  return <section className={'wheel-board wheel-style-' + (config.position === 'center' ? 'center' : 'corner') + (count ? '' : ' wheel-board-empty')}
    data-text-effect={config.textEffect || 'solid'} aria-label="Rueda de desafíos" style={boardStyle('wheel', config)}>
    {config.showTitle && <header className="wheel-head"><Dices aria-hidden="true"/><strong className="wheel-title sb-text-fx">{config.title}</strong></header>}
    {count ? <div className="wheel-area">
      <span className="wheel-pointer" ref={pointer} aria-hidden="true"/>
      <div className="wheel-disc" ref={disc}>
        <svg className="wheel-svg" viewBox="0 0 100 100" role="img" aria-label={items.map(item => item.text).join('. ')}>
          <circle cx="50" cy="50" r="49" className="wheel-rim"/>
          {items.map((item, index) => <path key={item.id} d={sectorPath(index, count)} className={index % 2 === 0 ? 'wheel-segment is-even' : 'wheel-segment is-odd'} fill={mixHex(config.background, config.accent, index % 2 === 0 ? .12 : .32)}/>)}
          {items.map((item, index) => {
            const angle = (index + .5) * 360 / count;
            return <text key={item.id} className="wheel-segment-text" x="50" y="50" textAnchor="middle" dominantBaseline="middle"
              fontSize={labelSize} transform={'rotate(' + angle + ' 50 50) translate(0 -30) rotate(-90 50 50)'}>
              {labels[index]}
            </text>;
          })}
          <circle cx="50" cy="50" r="12" className="wheel-hub-ring"/>
        </svg>
      </div>
      <span className="wheel-hub" aria-hidden="true"><Sparkles size={18}/></span>
    </div> : <div className="wheel-empty"><Dices aria-hidden="true"/><p>Añade desafíos para ver la rueda.</p></div>}
    <p className="wheel-status">{phase === 'spinning'
      ? (user ? user + ' está girando…' : 'Girando…')
      : count ? count + ' desafíos · ' + (Number(config.cost) > 0 ? Number(config.cost).toLocaleString('es') + ' puntos por giro' : 'Gratis') : 'Sin desafíos'}</p>
  </section>;
}

function WheelResult({ config, text, user }) {
  return <section className="wheel-result" role="status" data-text-effect={config.textEffect || 'solid'} style={boardStyle('wheel', config)} aria-label="Resultado de la rueda">
    <header className="wheel-result-head">
      <WheelAvatar user={user}/>
      <div><span>Desafío para</span><strong>{user?.name || 'el chat'}</strong></div>
      <Sparkles className="wheel-result-icon" aria-hidden="true"/>
    </header>
    <p className="wheel-result-text sb-text-fx">{text}</p>
    {config.showTitle && <footer>{config.title}</footer>}
  </section>;
}

function WheelVisual({ config, items, phase, chosenIndex, chosenText, user, avatar, startedAt, endsAt, spinId }) {
  const viewer = user ? { name: user, avatar } : null;
  const content = phase === 'result' && chosenText
    ? <WheelResult config={config} text={chosenText} user={viewer}/>
    : <WheelBoard config={config} items={items} chosenIndex={chosenIndex} user={user} phase={phase} startedAt={startedAt} endsAt={endsAt} spinId={spinId}/>;
  let css = '';
  try { if (config.cssEnabled) css = validateThemeCSS(config.customCss); } catch {}
  return <>
    {css ? <WheelCSSSurface css={css}>{content}</WheelCSSSurface> : content}
    <WheelSound config={config} spinning={phase === 'spinning'} spinId={spinId} startedAt={startedAt} endsAt={endsAt}/>
    <WheelWinSound config={config} phase={phase} spinId={spinId} endsAt={endsAt}/>
  </>;
}

export function WheelOutput() {
  const { state, online } = useStudio('wheel');
  const tool = state?.tools?.wheel;
  useEffect(() => {
    document.documentElement.classList.add('wheel-output');
    document.documentElement.style.colorScheme = 'normal';
    return () => {
      document.documentElement.classList.remove('wheel-output');
      document.documentElement.style.removeProperty('color-scheme');
    };
  }, []);
  if (!online || !tool) return null;
  const preview = tool.config?.previewInOutput && tool.phase === 'idle';
  const visible = tool.config?.enabled && (tool.phase !== 'idle' || preview);
  return <div className={'wheel-stage ' + (tool.config?.position || 'center')}>
    {visible && <WheelVisual config={tool.config} items={tool.config.items || []} phase={tool.phase} chosenIndex={tool.chosenIndex}
      chosenText={tool.chosenText} user={tool.user} avatar={tool.avatar} startedAt={tool.startedAt} endsAt={tool.endsAt} spinId={tool.spinId}/>}
  </div>;
}

export function WheelStudio({ tool, api, notice, online, connected, twitchConnected = false, platforms = [] }) {
  const outputOrigin = useOutputOrigin();
  const { config, setConfig, dirty, saving, error } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [tab, setTab] = useState('challenges');
  const [mobileView, setMobileView] = useState('editor');
  const [pendingDelete, setPendingDelete] = useState('');
  const url = new URL(wheelOutputPath, outputOrigin).href;
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const phase = tool.phase || 'idle';
  const items = config.items || [];
  const lastResult = tool.lastResult;
  const activePlatforms = (Array.isArray(platforms) && platforms.length ? platforms : ['tiktok']).filter(id => id === 'tiktok' || id === 'twitch');
  const connections = activePlatforms.map(id => ({ id, name: id === 'twitch' ? 'Twitch' : 'TikTok', connected: id === 'twitch' ? Boolean(twitchConnected) : Boolean(connected) }));
  const hasTikTok = activePlatforms.includes('tiktok');
  const hasTwitch = activePlatforms.includes('twitch');
  const twitchEnabled = Boolean(config.twitch?.enabled);
  const tiktokReady = hasTikTok && connected;
  const twitchReady = hasTwitch && twitchConnected;
  const statusText = !online ? 'Sin conexión con el servidor.'
    : tiktokReady && twitchReady ? (twitchEnabled ? 'Recibiendo comandos del chat y canjes de Twitch.' : 'Recibiendo comandos del chat de TikTok y Twitch.')
      : twitchReady ? (twitchEnabled ? 'Recibiendo comandos y canjes de Twitch.' : 'Recibiendo comandos del chat de Twitch.')
        : tiktokReady ? 'Recibiendo comandos del LIVE.'
          : 'Conecta TikTok o Twitch para recibir giros.';
  const saveStatus = saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado';
  const act = async (action, message) => { if (await api(action)) notice(message); };

  function addItem() {
    if (items.length >= maxItems) return;
    setConfig(current => ({ ...current, items: [...(current.items || []), newItem()] }));
  }
  function changeItem(id, text) {
    setConfig(current => ({ ...current, items: (current.items || []).map(item => item.id === id ? { ...item, text } : item) }));
  }
  function removeItem(id) {
    setConfig(current => ({ ...current, items: (current.items || []).filter(item => item.id !== id) }));
  }
  function moveItem(id, direction) {
    setConfig(current => {
      const next = [...(current.items || [])];
      const index = next.findIndex(item => item.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, items: next };
    });
  }

  return <div className="wheel-editor editor-workspace" style={{ '--wheel-accent': config.accent }}>
    <ModuleHeader module="wheel" guide="wheel-header" title="Rueda de desafíos"
      subtitle="Tu comunidad gasta puntos para girar la rueda y descubrir un desafío en directo."
      connections={connections}
      statusText={statusText}
      compatibility={false}
      actions={<>
        <Badge className={dirty || saving ? 'warn' : 'success'}>{saveStatus}</Badge>
        <ModulePlatformCompatibility module="wheel"/>
        <ModuleTourButton module="wheel"/>
        <OutputLinks notice={notice} url={url} message="Enlace de Rueda de desafíos copiado." copyLabel="Copiar enlace" openLabel="Abrir salida" iconSize={15} size="sm"/>
      </>}/>
    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Configuración" monitorLabel="Vista previa y control"/>
    <div className="editor-workspace-grid" data-view={mobileView}>
      <Card className="wheel-settings editor-workspace-settings" data-guide="wheel-settings">
        <ModuleIntro title="Rueda de desafíos" description="Elige cuándo gira la rueda, qué desafíos muestra y cómo se ve en tu directo.">
          <Toggle name="enabled" label="Mostrar en el directo" settings={config} update={update}/>
        </ModuleIntro>
        <EditorTabs label="Ajustes de la rueda" value={tab} onChange={setTab} tabs={[
          {
            id: 'challenges',
            label: 'Desafíos',
            icon: Dices,
            content: <div className="settings-tab" data-guide="wheel-challenges">
              <SettingsSection title="Comando y coste">
                <div className="field-stack">
                  <Field label="Comando" hint="Los mensajes del chat que empiezan por este comando inician un giro.">{id => <Input id={id} value={config.command} maxLength={41} onChange={event => update('command', event.target.value)}/>}</Field>
                  <Field label="Coste en puntos" hint="Puntos internos que se descuentan en cada giro desde el chat. 0 = gratis.">{id => <Input id={id} type="number" min={0} max={1000000} value={config.cost} onChange={event => update('cost', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
                </div>
              </SettingsSection>
              <SettingsSection title="Puntos del canal de Twitch" data-guide="wheel-twitch">
                <SwitchList>
                  <ToggleRow label="Girar con puntos del canal de Twitch" description="Crea una recompensa en Twitch; al canjearla, Twitch descuenta sus puntos y la rueda gira sin tocar el saldo interno." checked={twitchEnabled} onCheckedChange={value => update('twitch', { ...(config.twitch || defaultWheel.twitch), enabled: value })}/>
                </SwitchList>
                {twitchEnabled && <Field label="Recompensa de Twitch" hint="Escribe el nombre exacto de la recompensa (o su ID). Si acabas de activar los canjes, desconecta y vuelve a conectar Twitch para autorizar el permiso.">{id => <Input id={id} value={config.twitch?.reward || ''} maxLength={100} placeholder="Girar la rueda" onChange={event => update('twitch', { ...(config.twitch || defaultWheel.twitch), reward: event.target.value })}/>}</Field>}
              </SettingsSection>
              <SettingsSection title="Tiempos">
                <div className="field-stack">
                  <RangeField label="Duración del giro" hint="Segundos que gira la rueda antes de mostrar el resultado." min={2} max={15} value={Number(config.duration)} display={value => value + ' s'} onChange={value => update('duration', value)}/>
                  <RangeField label="Duración del resultado" hint="Segundos que se muestra el desafío. 0 = permanece hasta el próximo giro o hasta pulsar «Ocultar resultado»." min={0} max={120} value={Number(config.resultDuration)} display={value => value === 0 ? 'Permanente' : value + ' s'} onChange={value => update('resultDuration', value)}/>
                </div>
              </SettingsSection>
              <SettingsSection title="Desafíos" meta={`${items.length} de ${maxItems}`}>
                <p className="help">El orden cambia las secciones de la rueda. Cada desafío admite hasta 80 caracteres.</p>
                <div className="actions">
                  <Button type="button" size="sm" variant="outline" disabled={items.length >= maxItems} onClick={addItem}><Plus size={15}/>Añadir desafío</Button>
                </div>
                <ol className="wheel-items">
                  {items.map((item, index) => <li key={item.id} className="wheel-item-row">
                    <span className="wheel-item-index">{index + 1}</span>
                    <Input value={item.text} maxLength={80} aria-label={'Desafío ' + (index + 1)} onChange={event => changeItem(item.id, event.target.value)}/>
                    <div className="wheel-item-actions">
                      {pendingDelete === item.id
                        ? <>
                          <Button type="button" variant="destructive" size="sm" onClick={() => { removeItem(item.id); setPendingDelete(''); }}>Confirmar</Button>
                          <Button type="button" variant="outline" size="sm" onClick={() => setPendingDelete('')}>Cancelar</Button>
                        </>
                        : <>
                          <Button type="button" variant="ghost" size="icon" aria-label={'Subir desafío ' + (index + 1)} title={'Subir desafío ' + (index + 1)} disabled={index === 0} onClick={() => moveItem(item.id, -1)}><ArrowUp size={15}/></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={'Bajar desafío ' + (index + 1)} title={'Bajar desafío ' + (index + 1)} disabled={index === items.length - 1} onClick={() => moveItem(item.id, 1)}><ArrowDown size={15}/></Button>
                          <Button type="button" variant="destructive" size="icon" aria-label={'Eliminar desafío ' + (index + 1)} title={'Eliminar desafío ' + (index + 1)} onClick={() => setPendingDelete(item.id)}><Trash2 size={15}/></Button>
                        </>}
                    </div>
                  </li>)}
                </ol>
                {!items.length && <p className="wheel-empty-note">Añade al menos 2 desafíos para activar la rueda.</p>}
              </SettingsSection>
            </div>,
          },
          {
            id: 'design',
            label: 'Diseño',
            icon: Settings2,
            content: <div className="settings-tab" data-guide="wheel-design">
              <SettingsSection title="Título">
                <div className="field-stack">
                  <Field label="Título">{id => <Input id={id} value={config.title} maxLength={80} onChange={event => update('title', event.target.value)}/>}</Field>
                </div>
                <SwitchList>
                  <Toggle name="showTitle" label="Mostrar título" description="Muestra el título encima de la rueda y en el resultado." settings={config} update={update}/>
                </SwitchList>
              </SettingsSection>
              <SettingsSection title="Disposición y medidas">
                <div className="field-stack">
                  <Field label="Posición">{id => <Select id={id} value={config.position} onChange={event => update('position', event.target.value)}>{wheelPositions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
                  <RangeField label="Ancho" hint="En píxeles, de 280 a 1000." min={280} max={1000} value={Number(config.width)} onChange={value => update('width', value)}/>
                  <RangeField label="Tamaño del texto" hint="En píxeles, de 14 a 64." min={14} max={64} value={Number(config.fontSize)} onChange={value => update('fontSize', value)}/>
                  <RangeField label="Opacidad del fondo" hint="0 = fondo transparente; 100 = fondo sólido." min={0} max={100} value={Number(config.opacity)} onChange={value => update('opacity', value)}/>
                  <RangeField label="Opacidad del borde" hint="0 = borde invisible." min={0} max={100} value={Number(config.borderOpacity)} onChange={value => update('borderOpacity', value)}/>
                  <RangeField label="Bordes redondeados" hint="En píxeles, de 0 a 80." min={0} max={80} value={Number(config.radius)} onChange={value => update('radius', value)}/>
                </div>
              </SettingsSection>
              <SettingsSection title="Color">
                <OverlayColors settings={config} update={update}/>
              </SettingsSection>
              <SettingsSection title="Sonido">
                <SwitchList>
                  <Toggle name="soundEnabled" label="Sonidos de la rueda" description="Reproduce el sonido del giro y el del resultado." settings={config} update={update}/>
                </SwitchList>
                {config.soundEnabled && <RangeField label="Volumen" hint="0 = silencio; 100 = volumen máximo." min={0} max={100} value={Number(config.soundVolume ?? 80)} onChange={value => update('soundVolume', value)}/>}
              </SettingsSection>
              <SettingsSection title="Efecto de texto">
                <TextEffectSettings settings={config} update={update} hint="Se aplica al título y al texto del resultado; las secciones de la rueda usan un texto sólido para leerse bien."/>
              </SettingsSection>
            </div>,
          },
          {
            id: 'css',
            label: 'CSS',
            icon: Code2,
            content: <div className="settings-tab">
              <SettingsSection title="CSS personalizado">
                <WidgetCssEditor css={config.customCss} change={value => update('customCss', value)} enabled={config.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
                  selector=".wheel-board" properties={boardStyle('wheel', config)}
                  selectors={['head', 'title', 'area', 'disc', 'svg', 'pointer', 'hub', 'hub-ring', 'status', 'segment', 'segment-text', 'result', 'result-head', 'result-text', 'avatar', 'empty'].map(name => '.wheel-' + name).concat(['.wheel-board > header', '.wheel-result > footer'])}
                  extraVariables={['label-size']} maxLength={20000}/>
              </SettingsSection>
            </div>,
          },
        ]}/>
        {error && <p role="alert" className="error wheel-status">{error}</p>}
      </Card>
      <div className="wheel-monitor editor-workspace-monitor">
        <Card data-guide="wheel-preview">
          <div className="wheel-editor-heading">
            <div><h2>Vista previa</h2><p className="help">{phaseLabels[phase] || 'Lista'}</p></div>
            <Toggle name="previewInOutput" label="Ver ejemplo" settings={{ ...defaultWheel, ...config }} update={update}
              description="Muestra la rueda en la salida mientras no hay ningún giro."/>
          </div>
          <AutoFitPreview width={Number(config.width) || 520} className="wheel-preview">
            <div className="wheel-preview-stage">
              <WheelVisual config={{ ...config, enabled: true }} items={items} phase={phase} chosenIndex={tool.chosenIndex}
                chosenText={tool.chosenText} user={tool.user} avatar={tool.avatar} startedAt={tool.startedAt} endsAt={tool.endsAt} spinId={tool.spinId}/>
            </div>
          </AutoFitPreview>
          <p className="help">La rueda aparece en el directo cuando alguien escribe <code>{config.command}</code>{twitchEnabled ? ' o canjea la recompensa de Twitch' : ''}. {config.enabled ? 'Se muestra en la salida.' : 'No se muestra en la salida.'}</p>
        </Card>
        <Card data-guide="wheel-control">
          <div className="wheel-editor-heading"><h2>Control</h2><Badge className={phase === 'spinning' ? 'success' : ''}>{phaseLabels[phase] || 'Lista'}</Badge></div>
          {lastResult ? <div className="wheel-last-result">
            <span>Último resultado{lastResult.user ? ' · ' + lastResult.user : ''}</span>
            <strong>{lastResult.text}</strong>
          </div> : <p className="help">Todavía no ha girado la rueda.</p>}
          {tool.error && <p className="error">{tool.error}</p>}
          <div className="actions wheel-controls">
            <Button disabled={!online || items.length < 1} onClick={() => act('wheel/spin', 'Rueda girando.')}><Play size={15}/>Girar ahora</Button>
            <Button variant="outline" disabled={!online || phase === 'idle'} onClick={() => act('wheel/clear', 'Resultado oculto.')}><RotateCcw size={15}/>Ocultar resultado</Button>
          </div>
          <p className="help">Cada giro desde el chat cuesta <strong>{Number(config.cost) > 0 ? Number(config.cost).toLocaleString('es') + ' puntos' : '0 puntos'}</strong>. {twitchEnabled ? 'Los canjes de Twitch usan los puntos del canal y no descuentan este saldo.' : 'Si el espectador no tiene saldo, la rueda no gira.'}</p>
        </Card>
      </div>
    </div>
  </div>;
}

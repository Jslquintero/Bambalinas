import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PartyPopper, Play, RotateCcw, Settings2, Shuffle, Trophy, Users } from 'lucide-react';
import { defaultGiveaway, giveawayOutputPath, giveawayPositions, giveawaySampleParticipants, manualParticipantId, safeAvatar, validateGiveaway } from '../../../modules/giveaway/config';
import spinSound from '../assets/giveaway-spin.wav';
import winSound from '../assets/giveaway-win.wav';
import { boardStyle } from '../lib/widget-css';
import { useStudio } from '../hooks/use-studio';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { EditorTabs } from './editor-tabs';
import { EditorViewSwitch } from './editor-view-switch';
import { OutputLinks } from './output-controls';
import { AutoFitPreview } from './auto-fit-preview';
import { TextEffectSettings } from './text-effects';
import { Field, NumberSettings, OverlayColors, Toggle } from './fields';
import { Badge, Button, Card, Input, Select, Textarea } from './ui';
import './giveaway.css';
import './editor-workspace.css';
import './giveaway-studio.css';

const storage = { key: 'live-studio.giveaway.pending.v1', validate: validateGiveaway, migrate: validateGiveaway, action: 'giveaway/save' };
const phaseLabels = { idle: 'Listo', spinning: 'Sorteando', result: 'Ganador a la vista' };
const sampleParticipants = giveawaySampleParticipants.map((name, index) => ({ id: 'sample:' + index, name, avatar: '', platform: 'manual' }));
const reelLanding = [0.8, 0.9, 1];

function spinEase(value) {
  const progress = Math.max(0, Math.min(1, value));
  const fastTime = 0.7;
  const fastDistance = 0.9;
  if (progress <= fastTime) return (progress / fastTime) * fastDistance;
  const landing = (progress - fastTime) / (1 - fastTime);
  return fastDistance + (1 - fastDistance) * (1 - Math.pow(1 - landing, 3));
}

function spinEaseSpeed(value) {
  const progress = Math.max(0, Math.min(1, value));
  if (progress >= 1) return 0;
  if (progress <= 0.7) return 0.9 / 0.7;
  const landing = (progress - 0.7) / 0.3;
  return (1 - landing) * (1 - landing);
}

function reelSpeed(progress) {
  return reelLanding.reduce((sum, landing) => sum + spinEaseSpeed(progress / landing) / landing, 0) / reelLanding.length;
}

const startReelSpeed = reelSpeed(0);

function soundRate(progress) {
  const relative = Math.max(0, Math.min(1, reelSpeed(progress) / startReelSpeed));
  return 0.42 + 0.78 * relative;
}

function normalize(value) {
  return String(value ?? '').trim().toLocaleLowerCase('es');
}

function participantsFromText(value, current = []) {
  const existing = new Map((current || []).filter(person => person?.name).map(person => [normalize(person.name), person]));
  const names = new Set();
  const result = [];
  for (const line of String(value ?? '').split('\n')) {
    const name = line.trim();
    if (!name) continue;
    const key = normalize(name);
    if (names.has(key)) continue;
    names.add(key);
    const previous = existing.get(key);
    result.push(previous ? { ...previous, name } : { id: manualParticipantId(name), name, avatar: '', platform: 'manual' });
  }
  return result;
}

function namesFromText(value) {
  return participantsFromText(value).map(person => person.name).join('\n');
}

function prizesFromText(value) {
  return String(value ?? '').split('\n').map(line => line.trim()).filter(Boolean).join('\n');
}

function GiveawayAvatar({ person, eager = false }) {
  const [failed, setFailed] = useState('');
  const src = safeAvatar(person?.avatar);
  const initial = Array.from(String(person?.name || '?'))[0]?.toUpperCase() || '?';
  return <span className="giveaway-avatar" aria-hidden="true">
    {src && failed !== src
      ? <img src={src} alt="" referrerPolicy="no-referrer" loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(src)}/>
      : <span>{initial}</span>}
  </span>;
}

function reelStrip(pool, winner, length) {
  const source = pool.length ? pool : sampleParticipants;
  const target = winner || source[0];
  const bag = [...source];
  for (let index = bag.length - 1; index > 0; index -= 1) {
    const next = Math.floor(Math.random() * (index + 1));
    [bag[index], bag[next]] = [bag[next], bag[index]];
  }
  const seeds = bag.slice(0, Math.min(10, bag.length));
  const candidates = seeds.filter(person => person.id !== target?.id && person.name !== target?.name);
  const choices = candidates.length ? candidates : seeds;
  const cells = [];
  for (let index = 0; index < length - 1; index += 1) {
    cells.push(choices[Math.floor(Math.random() * choices.length)] || target);
  }
  cells.push(target);
  return cells;
}

function GiveawaySlot({ participants, phase, winner, startedAt, endsAt, spinId }) {
  const pool = participants.length ? participants : sampleParticipants;
  const poolKey = pool.map(person => [person?.id, person?.name, person?.avatar].filter(Boolean).join(':')).join('\u0000');
  const winnerKey = winner?.id || winner?.name || '';
  const spinSeconds = Math.max(2, (Number(endsAt) - Number(startedAt)) / 1000);
  const stripLength = Math.max(36, Math.min(120, Math.round(spinSeconds * 14)));
  const windowRefs = useRef([]);
  const stripRefs = useRef([]);
  const strips = useMemo(() => {
    if (phase === 'spinning') {
      return [reelStrip(pool, winner, stripLength), reelStrip(pool, winner, stripLength), reelStrip(pool, winner, stripLength)];
    }
    if (phase === 'result' && winner) {
      return [[winner], [winner], [winner]];
    }
    return [[pool[0] || sampleParticipants[0]], [pool[1] || pool[0] || sampleParticipants[1]], [pool[2] || pool[0] || sampleParticipants[2]]];
  }, [phase, spinId, winnerKey, poolKey, stripLength]);

  useLayoutEffect(() => {
    const windows = windowRefs.current;
    const reels = stripRefs.current;
    for (const strip of reels) {
      if (!strip) continue;
      strip.style.transform = 'translate3d(0, 0, 0)';
      strip.style.filter = '';
      strip.parentElement?.parentElement?.classList.remove('is-landed');
    }
    if (phase !== 'spinning') return;
    let frame = 0;
    const start = Number(startedAt) || Date.now();
    const total = Math.max(1, Number(endsAt) - start);
    const tick = () => {
      const now = Date.now();
      const progress = Math.max(0, Math.min(1, (now - start) / total));
      reels.forEach((strip, index) => {
        const windowEl = windows[index];
        if (!strip || !windowEl) return;
        // La celda es más alta que la ventana (el borde del rodillo no cuenta en
        // clientHeight), así que hay que medir la celda ganadora real. Si no, la
        // tira se detenía una o dos celdas antes y mostraba otro nombre distinto
        // al ganador que luego aparecía en el resultado.
        const cells = strip.children;
        const lastCell = cells[cells.length - 1];
        const target = lastCell && lastCell.offsetTop > 0
          ? lastCell.offsetTop
          : Math.max(0, cells.length - 1) * (lastCell?.offsetHeight || windowEl.clientHeight || 1);
        const local = Math.max(0, Math.min(1, progress / reelLanding[index]));
        strip.style.transform = 'translate3d(0, ' + (-target * spinEase(local)).toFixed(2) + 'px, 0)';
        strip.style.filter = local < 1 ? 'blur(0.55px)' : '';
        windowEl.parentElement?.classList.toggle('is-landed', local >= 1);
      });
      if (progress < 1 && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    };
  }, [phase, spinId, strips, startedAt, endsAt]);

  return <div className="giveaway-machine" data-state={phase}>
    {strips.map((cells, reelIndex) => <span key={reelIndex} className="giveaway-reel">
      <span className="giveaway-reel-window" ref={element => { windowRefs.current[reelIndex] = element; }}>
        <span className="giveaway-reel-strip" ref={element => { stripRefs.current[reelIndex] = element; }}>
          {cells.map((person, cellIndex) => <span key={cellIndex} className="giveaway-reel-cell">
            <GiveawayAvatar person={person} eager/>
            <span className="giveaway-reel-text">{person?.name || '—'}</span>
          </span>)}
        </span>
      </span>
    </span>)}
  </div>;
}

function GiveawaySpinSound({ config, spinning, spinId, startedAt, endsAt }) {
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
      audio.playbackRate = 1;
      try { audio.currentTime = 0; } catch {}
      return;
    }
    let active = true, rateFrame = 0;
    const startAt = Number(startedAt) || Date.now();
    const total = Math.max(1, Number(endsAt) - startAt);
    const sync = () => {
      try {
        const elapsed = Math.max(0, (Date.now() - startAt) / 1000);
        audio.currentTime = Number.isFinite(audio.duration) && audio.duration > 0 ? elapsed % audio.duration : 0;
      } catch {}
    };
    const updateRate = () => {
      if (!active) return;
      const progress = Math.max(0, Math.min(1, (Date.now() - startAt) / total));
      audio.playbackRate = soundRate(progress);
      if (progress < 1 && typeof requestAnimationFrame === 'function') rateFrame = requestAnimationFrame(updateRate);
      else audio.pause();
    };
    const start = () => {
      if (!active) return;
      sync();
      if (Date.now() - startAt >= total) {
        audio.pause();
        return;
      }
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
    {blocked && <button type="button" className="giveaway-enable-sound" onClick={enable}>Activar sonido</button>}
  </>;
}

function GiveawayWinSound({ config, phase, spinId, endsAt }) {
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

function GiveawayBoard({ config, participants, phase, winners = [], substitutes = [], startedAt = 0, endsAt = 0, spinId = '' }) {
  const winner = winners[0] || null;
  const spinning = phase === 'spinning';
  const showing = phase === 'result' && winner;
  const count = participants.length;
  const status = spinning
    ? 'Buscando ganador…'
    : showing
      ? '¡Sorteo completado!'
      : count
        ? count + (count === 1 ? ' participante' : ' participantes') + ' · ' + (Number(config.winnerCount) || 1) + (Number(config.winnerCount) === 1 ? ' ganador' : ' ganadores')
        : 'Añade participantes para sortear';

  return <section className={'giveaway-board giveaway-style-' + (config.position === 'center' ? 'center' : 'corner')}
    aria-label="Sorteo" data-text-effect={config.textEffect || 'solid'} style={boardStyle('giveaway', config)}>
    {config.showTitle && <header className="giveaway-head">
      <PartyPopper aria-hidden="true"/>
      <strong className="giveaway-title sb-text-fx">{config.title}</strong>
    </header>}
    <GiveawaySlot participants={participants} phase={phase} winner={winner} startedAt={startedAt} endsAt={endsAt} spinId={spinId}/>
    <p className="giveaway-status">{status}</p>
    {showing && <div className="giveaway-result" role="status">
      <span className="giveaway-result-label">Ganador</span>
      <strong className="giveaway-result-prize"><Trophy aria-hidden="true"/> <span className="sb-text-fx">{winner.prize || 'Sorteo en directo'}</span></strong>
      {winners.length > 1 && <ol className="giveaway-other-winners">
        {winners.slice(1).map((person, index) => <li key={person.id || index}>
          <span>{index + 2}.</span>
          <GiveawayAvatar person={person}/>
          <strong>{person.name}</strong>
          {person.prize && <small>{person.prize}</small>}
        </li>)}
      </ol>}
      {substitutes.length > 0 && <p className="giveaway-substitutes">Suplentes: {substitutes.map((person, index) => <span key={person.id || index} className="giveaway-substitute"><GiveawayAvatar person={person}/>{person.name}</span>)}</p>}
    </div>}
  </section>;
}

function GiveawayVisual({ config, participants, phase, winners, substitutes, startedAt, endsAt, spinId }) {
  return <>
    <GiveawayBoard config={config} participants={participants} phase={phase} winners={winners}
      substitutes={substitutes} startedAt={startedAt} endsAt={endsAt} spinId={spinId}/>
    <GiveawaySpinSound config={config} spinning={phase === 'spinning'} spinId={spinId} startedAt={startedAt} endsAt={endsAt}/>
    <GiveawayWinSound config={config} phase={phase} spinId={spinId} endsAt={endsAt}/>
  </>;
}

export function GiveawayOutput() {
  const { state, online } = useStudio('giveaway');
  const tool = state?.tools?.giveaway;
  useEffect(() => {
    document.documentElement.classList.add('giveaway-output');
    document.documentElement.style.colorScheme = 'normal';
    return () => {
      document.documentElement.classList.remove('giveaway-output');
      document.documentElement.style.removeProperty('color-scheme');
    };
  }, []);
  if (!online || !tool) return null;
  const preview = tool.config?.previewInOutput && tool.phase === 'idle';
  const visible = tool.config?.enabled && (tool.phase !== 'idle' || preview);
  return <div className={'giveaway-stage ' + (tool.config?.position || 'center')}>
    {visible && <GiveawayVisual config={tool.config} participants={tool.config.participants || []} phase={tool.phase}
      winners={tool.winners || []} substitutes={tool.substitutes || []} startedAt={tool.startedAt} endsAt={tool.endsAt} spinId={tool.spinId}/>}
  </div>;
}

export function GiveawayStudio({ tool, api, notice, online }) {
  const outputOrigin = useOutputOrigin();
  const { config, setConfig, dirty, saving, error, save } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [tab, setTab] = useState('setup');
  const [mobileView, setMobileView] = useState('editor');
  const [autoBusy, setAutoBusy] = useState(false);
  const url = new URL(giveawayOutputPath, outputOrigin).href;
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const phase = tool.phase || 'idle';
  const participants = config.participants || [];
  const prizes = config.prizes || [];
  const participantsText = participants.map(person => person?.name || '').join('\n');
  const prizesText = prizes.map(name => String(name ?? '')).join('\n');
  const [participantsDraft, setParticipantsDraft] = useState(participantsText);
  const [prizesDraft, setPrizesDraft] = useState(prizesText);
  useEffect(() => {
    setParticipantsDraft(current => namesFromText(current) === participantsText ? current : participantsText);
  }, [participantsText]);
  useEffect(() => {
    setPrizesDraft(current => prizesFromText(current) === prizesFromText(prizesText) ? current : prizesText);
  }, [prizesText]);
  const updateParticipantsText = value => {
    setParticipantsDraft(value);
    update('participants', participantsFromText(value, participants));
  };
  const updatePrizesText = value => {
    setPrizesDraft(value);
    update('prizes', value.split('\n'));
  };
  const winners = tool.winners || [];
  const substitutes = tool.substitutes || [];
  const drawn = new Set(tool.drawn || []);
  const isDrawn = person => drawn.has(person.id) || drawn.has('name:' + normalize(person.name).slice(0, 120));
  const eligible = participants.filter(person => !isDrawn(person)).length;
  const winnerCount = Math.max(1, Number(config.winnerCount) || 1);
  const showWinners = phase !== 'spinning' && winners.length > 0;
  const saveStatus = error || (saving ? 'Guardando…' : dirty ? online ? 'Pendiente de autoguardado' : 'Pendiente de conexión' : 'Configuración guardada');
  const act = async (action, message, body = {}) => {
    const ok = await api(action, body);
    if (ok) notice(message);
    return ok;
  };
  const draw = async () => {
    if (dirty && !(await save())) return;
    await act('giveaway/draw', 'Sorteo en marcha.');
  };
  const autoSelect = async () => {
    if (!online || saving || autoBusy) return;
    setAutoBusy(true);
    try {
      if (dirty && !(await save())) return;
      const result = await api('giveaway/auto');
      if (result?.count) notice(result.count + ' viewers activos seleccionados.');
    } finally {
      setAutoBusy(false);
    }
  };

  return <div className="giveaway-editor editor-workspace" style={{ '--giveaway-accent': config.accent }}>
    <ModuleHeader module="giveaway" guide="giveaway-header" title="Sorteo"
      subtitle="Elige ganadores y suplentes sin repetir participantes, con un sorteo visual de tragaperras."
      connections={[]}
      statusText={online ? eligible + (eligible === 1 ? ' participante disponible' : ' participantes disponibles') : 'Sin conexión con el servidor.'}
      actions={<><ModuleTourButton module="giveaway"/><OutputLinks notice={notice} url={url} message="Enlace de Sorteo copiado." iconSize={15} size="sm"/></>}/>
    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Configuración" monitorLabel="Vista previa y control"/>
    <div className="editor-workspace-grid" data-view={mobileView}>
      <Card className="giveaway-settings editor-workspace-settings" data-guide="giveaway-setup">
        <div className="giveaway-editor-heading">
          <div><h2>Configuración del sorteo</h2><p className="help">Los cambios se guardan automáticamente.</p></div>
          <Toggle name="enabled" label="Mostrar sorteo en el directo" settings={config} update={update}/>
        </div>
        <EditorTabs label="Ajustes del sorteo" value={tab} onChange={setTab} tabs={[
          {
            id: 'setup',
            label: 'Sorteo',
            icon: PartyPopper,
            content: <div className="giveaway-tab-body">
              <div className="giveaway-fields">
                <Field label="Título">{id => <Input id={id} value={config.title} maxLength={80} onChange={event => update('title', event.target.value)}/>}</Field>
                <Field label="Ganadores">{id => <Input id={id} type="number" min={1} max={20} value={config.winnerCount} onChange={event => update('winnerCount', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
                <Field label="Suplentes">{id => <Input id={id} type="number" min={0} max={20} value={config.substituteCount} onChange={event => update('substituteCount', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
              </div>
              <NumberSettings fields={[['duration', 'Duración del sorteo · s', 2, 15], ['resultDuration', 'Mostrar ganador · s', 0, 120]]} settings={config} update={update}/>
              <p className="help">Duración del resultado 0 mantiene el ganador en pantalla hasta el próximo sorteo o hasta pulsar «Ocultar resultado».</p>
              <div className="giveaway-list-block" data-guide="giveaway-participants">
                <div className="giveaway-list-head">
                  <div><h3><Users size={15} aria-hidden="true"/> Participantes</h3><p className="help">Escribe uno por línea o rellena la lista con viewers activos de TikTok y Twitch, con su foto y nombre. Se eliminan los duplicados.</p></div>
                  <div className="giveaway-list-actions">
                    <Badge>{participants.length} nombres</Badge>
                    <Button type="button" size="sm" variant="outline" disabled={!online || saving || autoBusy} onClick={autoSelect} title="Reemplaza la lista con los viewers activos de TikTok y Twitch"><Users size={14}/>{autoBusy ? 'Buscando…' : 'Viewers activos'}</Button>
                  </div>
                </div>
                <Textarea rows={7} value={participantsDraft} aria-label="Participantes del sorteo" placeholder={'Ana\nLuis\nMarta'} onChange={event => updateParticipantsText(event.target.value)}/>
                {participants.length > 0 && <ul className="giveaway-participant-list" aria-label="Participantes seleccionados">
                  {participants.slice(0, 100).map(person => <li key={person.id || person.name} className={isDrawn(person) ? 'is-drawn' : ''}>
                    <GiveawayAvatar person={person}/>
                    <div>
                      <strong>{person.name}</strong>
                      <span>{person.platform === 'tiktok' ? 'TikTok' : person.platform === 'twitch' ? 'Twitch' : 'Manual'}{isDrawn(person) ? ' · Ya sorteado' : ''}</span>
                    </div>
                  </li>)}
                </ul>}
                {participants.length > 100 && <p className="help">Mostrando 100 de {participants.length}. El sorteo usa todos los participantes.</p>}
              </div>
              <div className="giveaway-list-block" data-guide="giveaway-prizes">
                <div className="giveaway-list-head">
                  <div><h3><Trophy size={15} aria-hidden="true"/> Premios</h3><p className="help">Un premio por línea: el ganador 1 recibe el primero, el 2 el segundo, etc.</p></div>
                  <Badge>{prizes.filter(name => String(name).trim()).length} premios</Badge>
                </div>
                <Textarea rows={4} value={prizesDraft} aria-label="Premios del sorteo" placeholder={'Premio principal\nPremio sorpresa'} onChange={event => updatePrizesText(event.target.value)}/>
              </div>
            </div>,
          },
          {
            id: 'design',
            label: 'Diseño',
            icon: Settings2,
            content: <div className="giveaway-tab-body" data-guide="giveaway-design">
              <div className="giveaway-fields">
                <Field label="Posición">{id => <Select id={id} value={config.position} onChange={event => update('position', event.target.value)}>{giveawayPositions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
                <Field label="Sonidos del sorteo">{id => <GiveawaySoundToggle id={id} checked={config.soundEnabled} onChange={value => update('soundEnabled', value)}/>}</Field>
                <Field label={'Volumen de los sonidos: ' + (config.soundVolume ?? 80) + '%'}>{id => <input id={id} type="range" min="0" max="100" value={config.soundVolume} disabled={!config.soundEnabled} onChange={event => update('soundVolume', Number(event.target.value))}/>}</Field>
              </div>
              <OverlayColors settings={config} update={update}/>
              <NumberSettings fields={[['width', 'Ancho · px', 280, 1000], ['fontSize', 'Texto · px', 14, 64], ['opacity', 'Fondo · %', 0, 100], ['borderOpacity', 'Borde · %', 0, 100], ['radius', 'Bordes · px', 0, 80]]} settings={config} update={update}/>
              <div className="giveaway-toggles">
                <Toggle name="showTitle" label="Mostrar título" settings={config} update={update}/>
              </div>
              <TextEffectSettings settings={config} update={update} hint="Se aplica al título del sorteo, al premio y a los ganadores."/>
            </div>,
          },
        ]}/>
        <p role="status" className={error ? 'error' : 'help'}>{saveStatus}</p>
      </Card>
      <div className="giveaway-monitor editor-workspace-monitor">
        <Card data-guide="giveaway-preview">
          <div className="giveaway-editor-heading">
            <div><h2>Vista previa</h2><p className="help">{phaseLabels[phase] || 'Listo'}</p></div>
            <Toggle name="previewInOutput" label="Ver ejemplo" settings={{ ...defaultGiveaway, ...config }} update={update}
              description="Muestra el sorteo en la salida mientras no hay ningún sorteo activo."/>
          </div>
          <AutoFitPreview width={Number(config.width) || 520} className="giveaway-preview">
            <div className="giveaway-preview-stage">
              <GiveawayVisual config={{ ...config, enabled: true }} participants={participants} phase={phase} winners={winners}
                substitutes={substitutes} startedAt={tool.startedAt} endsAt={tool.endsAt} spinId={tool.spinId}/>
            </div>
          </AutoFitPreview>
          <p className="help">El sorteo aparece en el directo al pulsar «Sortear ahora». Los ganadores se revelan con tres rodillos iguales.</p>
        </Card>
        <Card data-guide="giveaway-control">
          <div className="giveaway-editor-heading">
            <h2>Control</h2>
            <Badge className={phase === 'spinning' ? 'success' : ''}>{phaseLabels[phase] || 'Listo'}</Badge>
          </div>
          {showWinners ? <div className="giveaway-winners">
            <p className="giveaway-winners-title">Ganadores de este sorteo<span>{substitutes.length} suplentes</span></p>
            <ol className="giveaway-winner-list">
              {winners.map((person, index) => <li key={person.id || index}>
                <span className="giveaway-winner-index">{index + 1}</span>
                <GiveawayAvatar person={person}/>
                <div><strong>{person.name}</strong><span>{person.prize || 'Sin premio definido'}</span></div>
                <Button variant="ghost" size="sm" disabled={!online || !substitutes.length} onClick={() => act('giveaway/promote', 'Suplente promovido.', { index })}><Shuffle size={14}/>Sustituir</Button>
              </li>)}
            </ol>
            {substitutes.length > 0 && <p className="giveaway-substitute-list">Suplentes: {substitutes.map((person, index) => <span key={person.id || index} className="giveaway-substitute"><GiveawayAvatar person={person}/>{person.name}</span>)}</p>}
            <p className="help">Si un ganador no cumple las reglas, «Sustituir» lo reemplaza por el siguiente suplente sin repetir el sorteo.</p>
          </div> : <p className="help">{phase === 'spinning' ? 'Los rodillos están girando…' : 'Todavía no hay ganadores. Pulsa «Sortear ahora» para empezar.'}</p>}
          {tool.error && <p className="error">{tool.error}</p>}
          <p className="giveaway-eligible">{eligible} de {participants.length} participantes siguen disponibles · {winnerCount} {winnerCount === 1 ? 'ganador' : 'ganadores'} · {Math.max(0, Number(config.substituteCount) || 0)} suplentes</p>
          <div className="actions giveaway-controls">
            <Button disabled={!online || saving || !config.enabled || phase === 'spinning' || eligible < winnerCount} onClick={draw}><Play size={15}/>Sortear ahora</Button>
            <Button variant="outline" disabled={!online || phase === 'idle'} onClick={() => act('giveaway/clear', 'Resultado oculto.')}><RotateCcw size={15}/>Ocultar resultado</Button>
            <Button variant="outline" disabled={!online} onClick={() => act('giveaway/reset', 'Sorteo reiniciado. Todos los participantes vuelven a estar disponibles.')}><Shuffle size={15}/>Reiniciar historial</Button>
          </div>
          <p className="help">Cada sorteo descuenta a los ganadores y suplentes de la lista, así que nadie se repite. «Reiniciar historial» los devuelve todos.</p>
        </Card>
      </div>
    </div>
  </div>;
}

function GiveawaySoundToggle({ id, checked, onChange }) {
  return <button type="button" id={id} className={'giveaway-sound-toggle' + (checked ? ' is-on' : '')} aria-pressed={checked} onClick={() => onChange(!checked)}>
    <span aria-hidden="true"/>{checked ? 'Activado' : 'Desactivado'}
  </button>;
}

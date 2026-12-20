import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Clapperboard, Coffee, EyeOff, Keyboard, Music2, Pause, Play, Radio, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { Badge, Button, Select } from './ui';
import { FilePicker } from './ui/file-picker';
import { LayoutCanvas, LayoutStudio } from './layout-studio';
import { useSettingsAutosave } from '../hooks/use-settings-autosave';
import { useStudio } from '../hooks/use-studio';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { readMediaData } from '../lib/layout-image';
import { bookendTemplates, createBookendLayout, formatCountdown, remainingFor, welcomeEnabledFor, welcomeRemainingFor } from '../../../shared/intro-outro';
import { introOutroOutputURL } from '../../../shared/intro-outro-url';
import { sceneKeys } from '../../../shared/scene-keys';
import xpNotificationSound from '../assets/windows-xp-notification.mp3';
import './intro-outro.css';

const welcomeSoundSources = { 'preset:xp-notification': xpNotificationSound };
const welcomeSoundURL = settings => {
  const url = settings?.url ?? '';
  return welcomeSoundSources[url] ?? url;
};

function useNow(interval = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}

function settingsStatus({ dirty, saving, error }) {
  if (error) return { state: 'error', label: 'Error al guardar los ajustes' };
  if (saving) return { state: 'saving', label: 'Guardando ajustes…' };
  if (dirty) return { state: 'dirty', label: 'Cambios pendientes…' };
  return { state: 'saved', label: 'Ajustes sincronizados' };
}

const modifierOrder = ['Ctrl', 'Alt', 'Shift'];
function splitShortcut(value) {
  const parts = String(value || '').split('+').map(part => part.trim()).filter(Boolean);
  return { key: parts.length ? parts[parts.length - 1] : '', mods: parts.slice(0, -1) };
}

function BrbControls({ scene, api, notice, online }) {
  const saveApi = useCallback((action, body, options) => api(action, { kind: 'brb', settings: body }, options), [api]);
  const { settings, update, dirty, saving, error } = useSettingsAutosave(scene.settings, saveApi, online, { action: 'introOutro/save-settings' });
  const saveStatus = settingsStatus({ dirty, saving, error });
  const hotkey = settings.hotkey ?? '';
  const parsed = splitShortcut(hotkey);
  const [mods, setMods] = useState(parsed.mods);
  const [key, setKey] = useState(parsed.key);
  useEffect(() => {
    const next = splitShortcut(hotkey);
    setMods(next.mods);
    setKey(next.key);
  }, [hotkey]);

  const commit = (nextMods, nextKey) => {
    setMods(nextMods);
    setKey(nextKey);
    if (!nextKey || !nextMods.length) return;
    update('hotkey', [...modifierOrder.filter(mod => nextMods.includes(mod)), nextKey].join('+'));
  };

  const status = scene.hotkeyStatus ?? 'disabled';
  const statusLabel = status === 'active' ? 'Atajo global activo'
    : status === 'starting' ? 'Registrando atajo…'
      : status === 'error' ? (scene.hotkeyError || 'No se pudo registrar el atajo global.')
        : status === 'unsupported' ? (scene.hotkeyError || 'Los atajos globales solo están disponibles en Windows.')
          : 'El atajo global está desactivado.';
  const statusTone = status === 'active' ? 'is-active' : status === 'error' || status === 'unsupported' ? 'is-error' : '';
  const valid = Boolean(key && mods.length);

  const toggle = async () => {
    if (await api('introOutro/brb', { visible: !scene.visible })) {
      notice(scene.visible ? 'Pantalla BRB ocultada.' : 'Pantalla BRB visible en la salida.', { type: 'info' });
    }
  };
  const retry = async () => {
    if (await api('introOutro/save-settings', { kind: 'brb', settings })) notice('Atajo de BRB actualizado.', { type: 'info' });
  };

  return <section className="intro-outro-controls" data-guide="intro-outro-brb" aria-label="Pantalla BRB y atajo global">
    <div className="layout-block-head"><h3><Coffee size={14}/>Pantalla BRB</h3><span className="layout-block-meta">{scene.visible ? 'Visible' : 'Oculta'}</span></div>
    <p className={'intro-outro-status is-' + (scene.visible ? 'running' : 'idle')} role="status">
      {scene.visible ? 'La pantalla BRB está visible en la salida.' : 'La pantalla BRB está oculta.'}
    </p>
    <div className="intro-outro-control-actions">
      <Button size="sm" disabled={!online} onClick={toggle}><Coffee size={14}/>{scene.visible ? 'Ocultar BRB ahora' : 'Mostrar BRB ahora'}</Button>
    </div>
    <div className="layout-block-head intro-outro-audio-head"><h3><Keyboard size={14}/>Atajo global</h3><span className="layout-block-meta">{hotkey || 'Sin atajo'}</span></div>
    <div className="intro-outro-key-picker" role="group" aria-label="Combinación de teclas del atajo BRB">
      {modifierOrder.map(mod => <button key={mod} type="button" aria-pressed={mods.includes(mod)}
        disabled={!online}
        onClick={() => commit(mods.includes(mod) ? mods.filter(item => item !== mod) : [...mods, mod], key)}>{mod}</button>)}
      <Select aria-label="Tecla del atajo BRB" value={sceneKeys.includes(key) ? key : ''} disabled={!online}
        onChange={event => commit(mods, event.target.value)}>
        <option value="">Elegir tecla</option>
        {key && !sceneKeys.includes(key) && <option value={key}>{key}</option>}
        {sceneKeys.map(option => <option key={option} value={option}>{option}</option>)}
      </Select>
    </div>
    <p className={'intro-outro-hotkey-status ' + statusTone} role="status">{statusLabel}</p>
    {!valid && <p className="intro-outro-hotkey-warning" role="alert">Elige al menos Ctrl, Alt o Shift y una tecla para que el atajo funcione.</p>}
    {status === 'error' && <Button size="sm" variant="outline" disabled={!online} onClick={retry}>Volver a registrar</Button>}
    <p className="layout-note"><Coffee size={13}/>Pulsa el atajo en cualquier momento para mostrar u ocultar la pantalla. Se captura en todo Windows: evita combinaciones que uses al escribir o jugar. Coloca esta misma fuente de navegador en las escenas donde quieras que aparezca; cuando está oculta es transparente.</p>
    <span className={'layout-status intro-outro-save is-' + saveStatus.state} role="status"><span className="layout-status-dot"/>{saveStatus.label}</span>
  </section>;
}

function IntroOutroControls({ kind, scene, api, notice, online, remaining, mode = 'hidden', phase = 'countdown', onPhaseChange, onWelcomeEnabledChange, welcomeRemaining = 0 }) {
  const saveApi = useCallback((action, body, options) => api(action, { kind, settings: body }, options), [api, kind]);
  const { settings, update, dirty, saving, error, save } = useSettingsAutosave(scene.settings, saveApi, online, { action: 'introOutro/save-settings' });
  const [uploading, setUploading] = useState(false);
  const saveStatus = settingsStatus({ dirty, saving, error });
  const audio = settings.audio ?? { url: '', name: '', volume: 80, loop: true, playAt: 'start' };
  const welcomeAudio = settings.welcomeAudio ?? { url: '', name: '', volume: 80, loop: false };
  const welcomeAudioUrl = welcomeSoundURL(welcomeAudio);
  const durationMs = settings.countdown?.durationMs ?? 10 * 60 * 1000;
  const welcomeMs = settings.countdown?.welcomeMs ?? 0;
  const welcomeEnabled = welcomeEnabledFor({ settings });
  const audioPlayAt = welcomeEnabled ? (audio.playAt || 'start') : 'start';
  const minutes = Math.floor(durationMs / 60000);
  const seconds = Math.floor((durationMs % 60000) / 1000);
  const welcomeSeconds = Math.round(welcomeMs / 1000);
  const runtime = scene.runtime ?? { status: 'idle', endsAt: 0, remainingMs: durationMs };
  const status = runtime.status === 'running' && remaining <= 0 ? 'done' : runtime.status;
  const displayStatus = status === 'done' && welcomeRemaining > 0 ? 'welcome' : status;

  const setDuration = (nextMinutes, nextSeconds) => {
    const total = Math.min(86400, Math.max(1, Math.round(nextMinutes) * 60 + Math.round(nextSeconds))) * 1000;
    update('countdown', { ...settings.countdown, durationMs: total });
  };

  const setWelcomeEnabled = enabled => {
    const next = { ...settings.countdown, welcomeEnabled: enabled };
    if (enabled && !(Number(settings.countdown?.welcomeMs) > 0)) next.welcomeMs = 5000;
    if (!enabled) {
      if ((audio.playAt || 'start') !== 'start') update('audio', { ...audio, playAt: 'start' });
      onPhaseChange?.('countdown');
    }
    onWelcomeEnabledChange?.(enabled);
    update('countdown', next);
  };

  const setWelcomeDuration = value => {
    if (!Number.isFinite(value)) return;
    update('countdown', { ...settings.countdown, welcomeMs: Math.min(120, Math.max(1, Math.round(value))) * 1000 });
  };

  const uploadAudioTrack = async (file, key, label) => {
    if (uploading) return;
    if (file.size > 5 * 1024 * 1024) { notice('El audio supera 5 MB.', { type: 'error' }); return; }
    setUploading(true);
    try {
      const data = await readMediaData(file);
      const result = await api('notifications/upload', { kind: 'audio', data }, { throwOnError: true });
      if (!result?.audio) throw new Error('No se pudo guardar el audio.');
      update(key, { ...(settings[key] ?? {}), url: result.audio, name: file.name.slice(0, 80) });
      notice(label + ' cargado. Se guardará con esta escena.', { type: 'info' });
    } catch (cause) {
      notice(cause?.message || 'No se pudo subir el audio.', { type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const uploadAudio = file => uploadAudioTrack(file, 'audio', 'Audio');
  const uploadWelcomeAudio = file => uploadAudioTrack(file, 'welcomeAudio', 'Sonido de bienvenida');
  const useXpWelcomeSound = () => update('welcomeAudio', { ...welcomeAudio, url: 'preset:xp-notification', name: 'windows-xp-notification.mp3' });

  const control = async action => {
    if (dirty && !(await save())) return;
    if (await api('introOutro/countdown', { action })) {
      notice(action === 'start' ? 'Cuenta regresiva iniciada.' : action === 'pause' ? 'Cuenta regresiva pausada.' : 'Cuenta regresiva reiniciada.', { type: 'info' });
    }
  };

  const showOutro = async () => {
    if (dirty && !(await save())) return;
    if (await api('introOutro/mode', { mode: 'outro' })) notice('Outro activado en la salida.', { type: 'success' });
  };
  const hide = async () => {
    if (await api('introOutro/mode', { mode: 'hidden' })) notice('Salida oculta.', { type: 'info' });
  };

  return <section className="intro-outro-controls" data-guide="intro-outro-controls" aria-label="Cuenta regresiva y audio">
    <div className="layout-block-head"><h3><Timer size={14}/>{kind === 'intro' ? 'Cuenta regresiva' : 'Salida manual'}</h3><span className="layout-block-meta">{kind === 'intro' ? formatCountdown(remaining) : 'Sin contador'}</span></div>
    {kind === 'intro' ? <>
      {onPhaseChange&&welcomeEnabled&&<div className="intro-outro-phase" role="group" aria-label="Fase de vista previa">
        <button type="button" aria-pressed={phase === 'countdown'} onClick={() => onPhaseChange('countdown')}>Cuenta regresiva</button>
        <button type="button" aria-pressed={phase === 'welcome'} onClick={() => onPhaseChange('welcome')}>Bienvenida</button>
      </div>}
      <label>El directo empieza en
        <span className="intro-outro-inline">
          <input type="number" min="0" max="1440" value={minutes} aria-label="Minutos de la cuenta regresiva" onChange={event => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) setDuration(next, seconds);
          }}/>
          <span>min</span>
          <input type="number" min="0" max="59" value={seconds} aria-label="Segundos de la cuenta regresiva" onChange={event => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) setDuration(minutes, next);
          }}/>
          <span>s</span>
        </span>
      </label>
      <label className="layout-check"><input type="checkbox" checked={welcomeEnabled} disabled={!online} onChange={event => setWelcomeEnabled(event.target.checked)}/> Mostrar pantalla de bienvenida al llegar a 00:00</label>
      {welcomeEnabled && <label>La bienvenida dura
        <span className="intro-outro-inline">
          <input type="number" min="1" max="120" value={Math.max(1, welcomeSeconds)} aria-label="Segundos de la pantalla de bienvenida" onChange={event => setWelcomeDuration(Number(event.target.value))}/>
          <span>segundos tras el contador</span>
        </span>
      </label>}
      <p className={'intro-outro-status is-' + displayStatus} role="status">
        {displayStatus === 'running' ? 'Contando · ' + formatCountdown(remaining)
          : displayStatus === 'paused' ? 'En pausa · ' + formatCountdown(remaining)
            : displayStatus === 'welcome' ? 'Bienvenida visible · ' + Math.ceil(welcomeRemaining / 1000) + ' s'
              : displayStatus === 'done' ? 'Finalizado · la salida ya es transparente'
                : 'En espera'}
      </p>
      <div className="intro-outro-control-actions">
        <Button size="sm" disabled={!online || status === 'running'} onClick={() => control('start')}><Play size={14}/>{status === 'paused' ? 'Reanudar' : 'Iniciar cuenta regresiva'}</Button>
        <Button size="sm" variant="outline" disabled={!online || status !== 'running'} onClick={() => control('pause')}><Pause size={14}/>Pausar</Button>
        <Button size="sm" variant="ghost" disabled={!online} onClick={() => control('reset')}><RotateCcw size={14}/>Reiniciar</Button>
      </div>
      <p className="layout-note"><Timer size={13}/>{welcomeEnabled ? 'Al llegar a 00:00, el widget muestra la bienvenida y después se desvanece. La salida queda transparente sin cambiar de escena.' : 'Al llegar a 00:00, el widget se desvanece directamente. La salida queda transparente sin cambiar de escena.'}</p>
    </> : <>
      <p className={'intro-outro-status is-' + (mode === 'outro' ? 'running' : 'idle')} role="status">
        {mode === 'outro' ? 'El Outro está visible en la salida.' : 'El Outro está oculto.'}
      </p>
      <div className="intro-outro-control-actions">
        <Button size="sm" disabled={!online} onClick={showOutro}><Clapperboard size={14}/>Activar Outro</Button>
        <Button size="sm" variant="ghost" disabled={!online} onClick={hide}><EyeOff size={14}/>Ocultar salida</Button>
      </div>
      <p className="layout-note"><Clapperboard size={13}/>Actívalo al terminar el directo: la despedida entra con un fundido al 100%.</p>
    </>}
    <div className="layout-block-head intro-outro-audio-head"><h3><Music2 size={14}/>{kind === 'intro' ? 'Música del Intro' : 'Música del Outro'}</h3><span className="layout-block-meta">{audio.url ? 'Cargado' : 'Sin audio'}</span></div>
    <div className="intro-outro-audio">
      <div className="intro-outro-audio-actions">
        <FilePicker label={uploading ? 'Subiendo…' : audio.url ? 'Cambiar audio' : 'Subir audio'} inputLabel="Seleccionar archivo de audio" icon={Music2} title="MP3, WAV u OGG · hasta 5 MB"
          accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg" disabled={!online || uploading} onFile={uploadAudio}/>
        {audio.url && <Button size="sm" variant="ghost" disabled={!online} onClick={() => update('audio', { ...audio, url: '', name: '' })}><Trash2 size={14}/>Quitar</Button>}
      </div>
      {audio.url
        ? <audio className="intro-outro-audio-player" src={audio.url} controls preload="metadata" aria-label={audio.name || 'Audio de la escena'}/>
        : <p className="help intro-outro-audio-empty">Puedes añadir música de espera para el Intro y una despedida musical para el Outro.</p>}
      {audio.url && <small className="intro-outro-audio-name" title={audio.name}>{audio.name}</small>}
    </div>
    <label>Reproducir audio
      <Select value={audioPlayAt} disabled={!online} onChange={event => update('audio', { ...audio, playAt: event.target.value })}>
        <option value="start">Al iniciar la Intro</option>
        {welcomeEnabled && <option value="countdownEnd">Al llegar a 00:00 (bienvenida)</option>}
      </Select>
    </label>
    <label className="intro-outro-volume">Volumen <span>{audio.volume}%</span>
      <input type="range" min="0" max="100" value={audio.volume} disabled={!online} onChange={event => update('audio', { ...audio, volume: Number(event.target.value) })}/>
    </label>
    <label className="layout-check"><input type="checkbox" checked={audio.loop} disabled={!online} onChange={event => update('audio', { ...audio, loop: event.target.checked })}/> Repetir en bucle</label>
    <p className="layout-note"><Radio size={13}/>El audio suena mientras la escena está visible y se detiene al ocultarla. Si el navegador bloquea el autoplay, la salida muestra «Activar audio».{welcomeEnabled&&welcomeAudioUrl?' Con sonido de bienvenida la música no se solapa: se detiene al llegar a 00:00 o, si empieza a esa hora, el aviso suena al terminar.':''}</p>
    {kind === 'intro' && welcomeEnabled && <>
      <div className="layout-block-head intro-outro-audio-head"><h3><Bell size={14}/>Sonido de bienvenida</h3><span className="layout-block-meta">{welcomeAudioUrl ? 'Listo' : 'Sin sonido'}</span></div>
      <div className="intro-outro-audio">
        <div className="intro-outro-audio-actions">
          <FilePicker label={uploading ? 'Subiendo…' : welcomeAudioUrl ? 'Cambiar sonido' : 'Subir sonido'} inputLabel="Seleccionar sonido de bienvenida" icon={Bell} title="MP3, WAV u OGG · hasta 5 MB"
            accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg" disabled={!online || uploading} onFile={uploadWelcomeAudio}/>
          <Button size="sm" variant={welcomeAudio.url === 'preset:xp-notification' ? 'ghost' : 'outline'} disabled={!online || uploading} onClick={useXpWelcomeSound}><Bell size={14}/>Usar sonido de Windows XP</Button>
          {welcomeAudioUrl && <Button size="sm" variant="ghost" disabled={!online} onClick={() => update('welcomeAudio', { ...welcomeAudio, url: '', name: '' })}><Trash2 size={14}/>Quitar</Button>}
        </div>
        {welcomeAudioUrl
          ? <audio className="intro-outro-audio-player" src={welcomeAudioUrl} controls preload="metadata" aria-label={welcomeAudio.name || 'Sonido de bienvenida'}/>
          : <p className="help intro-outro-audio-empty">Suena una sola vez al llegar a 00:00, después de la música del Intro. Configura al menos 1 segundo de bienvenida para escucharlo.</p>}
        {welcomeAudioUrl && <small className="intro-outro-audio-name" title={welcomeAudio.name}>{welcomeAudio.name || 'Sonido de Windows XP'}</small>}
      </div>
      <label className="intro-outro-volume">Volumen del aviso <span>{welcomeAudio.volume}%</span>
        <input type="range" min="0" max="100" value={welcomeAudio.volume} disabled={!online} onChange={event => update('welcomeAudio', { ...welcomeAudio, volume: Number(event.target.value) })}/>
      </label>
      <label className="layout-check"><input type="checkbox" checked={welcomeAudio.loop} disabled={!online} onChange={event => update('welcomeAudio', { ...welcomeAudio, loop: event.target.checked })}/> Repetir mientras dure la bienvenida</label>
      <p className="layout-note"><Bell size={13}/>El aviso suena en cuanto termina la música del Intro, nunca a la vez.</p>
    </>}
    <span className={'layout-status intro-outro-save is-' + saveStatus.state} role="status"><span className="layout-status-dot"/>{saveStatus.label}</span>
  </section>;
}

export function IntroOutroStudio({ tool, api, notice, online, fonts }) {
  const [kind, setKind] = useState('intro');
  const [selected, setSelected] = useState({ intro: null, outro: null, brb: null });
  const [previewPhase, setPreviewPhase] = useState('countdown');
  const initialized = useRef(false);
  const outputOrigin = useOutputOrigin();
  const scene = tool?.[kind];
  const sceneWelcomeEnabled = kind === 'intro' && welcomeEnabledFor(scene);
  const [welcomeEnabled, setWelcomeEnabled] = useState(sceneWelcomeEnabled);
  const now = useNow(tool?.intro?.runtime?.status === 'running' ? 250 : 1000);
  const introRemaining = remainingFor(tool?.intro, now);
  const welcomeRemaining = welcomeRemainingFor(tool?.intro, now);
  const remaining = kind === 'intro' ? introRemaining : 0;

  useEffect(() => {
    if (initialized.current || !tool?.intro || !tool?.outro) return;
    initialized.current = true;
    setSelected({ intro: tool.intro.activeId ?? null, outro: tool.outro.activeId ?? null, brb: tool.brb?.activeId ?? null });
  }, [tool]);

  useEffect(() => {
    if (!scene) return;
    setSelected(previous => {
      const current = previous[kind];
      if (!current || scene.compositions?.some(item => item.id === current)) return previous;
      return { ...previous, [kind]: null };
    });
  }, [scene, kind]);

  useEffect(() => {
    if (!welcomeEnabled && previewPhase !== 'countdown') setPreviewPhase('countdown');
  }, [welcomeEnabled, previewPhase]);

  useEffect(() => {
    setWelcomeEnabled(sceneWelcomeEnabled);
  }, [kind, sceneWelcomeEnabled]);

  const wrappedApi = useCallback((action, body, options) => {
    if (action === 'layout/save') return api('introOutro/save', { kind, document: body }, options);
    if (action === 'layout/create') return api('introOutro/create', { kind, name: body.name, document: body.document }, options);
    if (action === 'layout/save-composition') return api('introOutro/save-composition', { kind, id: body.id, document: body.document }, options);
    if (action === 'layout/rename') return api('introOutro/rename', { kind, id: body.id, name: body.name }, options);
    if (action === 'layout/delete') return api('introOutro/delete', { kind, id: body.id }, options);
    return api(action, body, options);
  }, [api, kind]);

  const openScene = useCallback(view => {
    setSelected(previous => ({ ...previous, [kind]: view?.startsWith('layout:') ? view.slice(7) : null }));
  }, [kind]);

  const activate = useCallback(async id => {
    if (await api('introOutro/activate', { kind, id })) notice('Escena fijada en la salida.', { type: 'info' });
  }, [api, kind, notice]);

  const controlMode = async mode => {
    if (await api('introOutro/mode', { mode })) notice(mode === 'outro' ? 'Outro activado en la salida.' : 'Salida oculta.', { type: 'info' });
  };
  const brbVisible = Boolean(tool?.brb?.visible);
  const toggleBrb = async () => {
    if (await api('introOutro/brb', { visible: !brbVisible })) notice(brbVisible ? 'Pantalla BRB ocultada.' : 'Pantalla BRB visible en la salida.', { type: 'info' });
  };

  if (!tool?.intro || !tool?.outro || !tool?.brb || !scene) return <div className="intro-outro-loading" role="status">Cargando Intro, Outro y BRB…</div>;

  const compositionId = selected[kind] ?? null;
  const shapedTool = {
    ...tool,
    document: scene.document,
    compositions: scene.compositions,
    revision: scene.revision,
    error: tool.error,
    running: tool.running,
  };
  const countdown = kind === 'intro'
    ? { remainingMs: remaining, durationMs: scene.settings.countdown.durationMs, status: scene.runtime.status }
    : null;
  const output = introOutroOutputURL(outputOrigin);
  const mode = tool.mode ?? 'hidden';
  const modeLabel = brbVisible ? 'BRB en pantalla'
    : mode === 'hidden' ? 'Salida oculta'
      : mode === 'outro' ? 'Outro en pantalla'
        : welcomeRemaining > 0 ? 'Bienvenida en pantalla'
          : introRemaining > 0 ? 'Intro en pantalla' : 'Intro finalizada · transparente';
  const modeTone = brbVisible || mode === 'outro' || (mode === 'intro' && (introRemaining > 0 || welcomeRemaining > 0)) ? 'success' : undefined;
  const phase = kind === 'intro' ? (welcomeEnabled ? previewPhase : 'countdown') : 'both';
  const layerPhase = kind === 'intro' && welcomeEnabled ? previewPhase : 'both';

  return <div className="intro-outro-studio">
    <div className="intro-outro-tabs" data-guide="intro-outro-tabs">
      <div className="intro-outro-tab-list" role="tablist" aria-label="Escena de entrada, salida o pausa">
        <button type="button" role="tab" aria-selected={kind === 'intro'} className={kind === 'intro' ? 'is-active' : ''} onClick={() => setKind('intro')}><Radio size={16}/>Intro</button>
        <button type="button" role="tab" aria-selected={kind === 'outro'} className={kind === 'outro' ? 'is-active' : ''} onClick={() => setKind('outro')}><Clapperboard size={16}/>Outro</button>
        <button type="button" role="tab" aria-selected={kind === 'brb'} className={kind === 'brb' ? 'is-active' : ''} onClick={() => setKind('brb')}><Coffee size={16}/>BRB</button>
      </div>
      <div className="intro-outro-global">
        <Badge className={modeTone}>{modeLabel}</Badge>
        <Button size="sm" variant="outline" disabled={!online} onClick={toggleBrb}><Coffee size={14}/>{brbVisible ? 'Ocultar BRB' : 'Mostrar BRB'}</Button>
        <Button size="sm" variant="outline" disabled={!online} onClick={() => controlMode('outro')}><Clapperboard size={14}/>Activar Outro</Button>
        <Button size="sm" variant="ghost" disabled={!online || (mode === 'hidden' && !brbVisible)} onClick={() => controlMode('hidden')}><EyeOff size={14}/>Ocultar todo</Button>
      </div>
    </div>
    <LayoutStudio
      key={kind}
      tool={shapedTool}
      fonts={fonts}
      api={wrappedApi}
      notice={notice}
      online={online}
      compositionId={compositionId}
      open={openScene}
      module="introOutro"
      eyebrow={kind === 'intro' ? 'ENTRADA DEL DIRECTO' : kind === 'outro' ? 'SALIDA DEL DIRECTO' : 'PAUSA DEL DIRECTO'}
      subtitle={kind === 'intro'
        ? 'Diseña la pantalla de espera. El contador se desvanece al llegar a 00:00.'
        : kind === 'outro'
          ? 'Diseña la despedida. Se activa manualmente al terminar el directo.'
          : 'Diseña la pantalla que aparece al pulsar el atajo BRB y se oculta al volver a pulsarlo.'}
      templates={bookendTemplates[kind]}
      createTemplate={(template, theme) => createBookendLayout(kind, template, theme)}
      templateNote="Las plantillas aplican el tema recomendado y un tamaño vertical. Después puedes cambiar el tema, el fondo o cualquier elemento."
      allowCountdown={kind === 'intro'}
      showSceneElements={false}
      setupExtra={kind === 'brb'
        ? <BrbControls key={kind} scene={scene} api={api} notice={notice} online={online}/>
        : <IntroOutroControls key={kind} kind={kind} scene={scene} api={api} notice={notice} online={online} remaining={remaining} mode={mode} phase={phase} onPhaseChange={kind === 'intro' ? setPreviewPhase : undefined} onWelcomeEnabledChange={kind === 'intro' ? setWelcomeEnabled : undefined} welcomeRemaining={welcomeRemaining}/>}
      setupTitle={kind === 'brb' ? 'Pantalla de pausa' : 'Escena y contador'}
      setupDescription={kind === 'intro'
        ? 'Cuenta regresiva, bienvenida, música, tema y fondo de la entrada.'
        : kind === 'outro'
          ? 'Música, tema y fondo de la despedida.'
          : 'Atajo global, tema y fondo de la pantalla BRB.'}
      countdown={countdown}
      phase={phase}
      layerPhase={layerPhase}
      showPhases={kind === 'intro'}
      outputUrl={output}
      libraryTitle={kind === 'intro' ? 'Mis escenas de Intro' : kind === 'outro' ? 'Mis escenas de Outro' : 'Mis escenas de BRB'}
      libraryDescription={kind === 'intro'
        ? 'Elige la escena de espera que quieres editar. La marcada como «En la salida» es la que se muestra en el widget.'
        : kind === 'outro'
          ? 'Elige la escena de despedida que quieres editar. La marcada como «En la salida» es la que se muestra en el widget.'
          : 'Elige la pantalla de pausa que quieres editar. La marcada como «En la salida» es la que aparece con el atajo BRB.'}
      libraryFootnote="Hasta 20 escenas. La escena marcada como «En la salida» es la que se muestra en el widget. La salida es una sola fuente transparente para TikTok LIVE Studio."
      libraryOutputLinks={false}
      activeSceneId={scene.activeId ?? null}
      onActivateScene={activate}
    />
  </div>;
}

export function IntroOutroOutput() {
  const { state } = useStudio('introOutro');
  const tool = state?.tools.introOutro;
  const now = useNow(250);
  const [blocked, setBlocked] = useState(false);
  const [introAudio, setIntroAudio] = useState(null);
  const [outroAudio, setOutroAudio] = useState(null);
  const [welcomeAudio, setWelcomeAudio] = useState(null);

  useEffect(() => {
    document.documentElement.classList.add('layout-output', 'intro-outro-output');
    return () => document.documentElement.classList.remove('layout-output', 'intro-outro-output');
  }, []);

  const intro = tool?.intro;
  const outro = tool?.outro;
  const brb = tool?.brb;
  const brbVisible = Boolean(brb?.visible);
  const mode = tool?.mode ?? 'hidden';
  const introRuntime = intro?.runtime;
  const introRemaining = remainingFor(intro, now);
  const welcomeRemaining = welcomeRemainingFor(intro, now);
  const introWelcomeEnabled = welcomeEnabledFor(intro);
  // Al terminar la cuenta regresiva la fase se queda en la bienvenida, también
  // durante el fundido final, para que el contador no reaparezca un instante.
  const introPhase = introWelcomeEnabled && introRemaining <= 0 ? 'welcome' : 'countdown';
  const introVisible = mode === 'intro' && (introRemaining > 0 || welcomeRemaining > 0);
  const lastIntroPhase = useRef(null);
  if (introVisible) lastIntroPhase.current = introPhase;
  const renderedIntroPhase = introVisible ? introPhase : (lastIntroPhase.current ?? introPhase);
  const outroVisible = mode === 'outro';
  const introUrl = intro?.settings?.audio?.url ?? '';
  const outroUrl = outro?.settings?.audio?.url ?? '';
  const introDuration = intro?.settings?.countdown?.durationMs ?? 0;
  const introPlayAt = intro?.settings?.audio?.playAt ?? 'start';
  const welcomeSettings = intro?.settings?.welcomeAudio ?? { url: '', name: '', volume: 80, loop: false };
  const welcomeUrl = welcomeSoundURL(welcomeSettings);
  const welcomeConfigured = Boolean(welcomeUrl);
  // Con sonido de bienvenida los audios no se solapan: si la música empieza con
  // la cuenta regresiva se detiene al llegar a 00:00, y si empieza a las 00:00
  // el aviso espera a que termine la música.
  const introMusicAtWelcome = introPlayAt === 'countdownEnd';
  const introShouldPlay = introVisible && (introMusicAtWelcome
    ? introWelcomeEnabled && introPhase === 'welcome'
    : !(welcomeConfigured && introPhase === 'welcome'));
  const welcomeWaitsForIntro = welcomeConfigured && introMusicAtWelcome && Boolean(introUrl);
  const welcomeShouldPlay = introVisible && introPhase === 'welcome' && welcomeConfigured && !welcomeWaitsForIntro;
  const introRunKey = String(introRuntime?.endsAt || '');
  const introAudioRun = useRef('');
  const welcomeAudioRun = useRef('');

  const playVisibleAudio = useCallback(async () => {
    let wasBlocked = false;
    if (introShouldPlay && introAudio) {
      introAudio.volume = (intro.settings.audio.volume ?? 80) / 100;
      introAudio.loop = (intro.settings.audio.loop ?? true) && !(welcomeWaitsForIntro && introPhase === 'welcome');
      try { await introAudio.play(); }
      catch (cause) { if (cause.name === 'NotAllowedError') wasBlocked = true; }
    }
    if (outroVisible && outroAudio) {
      outroAudio.volume = (outro.settings.audio.volume ?? 80) / 100;
      outroAudio.loop = outro.settings.audio.loop ?? true;
      try { await outroAudio.play(); }
      catch (cause) { if (cause.name === 'NotAllowedError') wasBlocked = true; }
    }
    setBlocked(wasBlocked);
  }, [introShouldPlay, outroVisible, introAudio, outroAudio, intro, outro, welcomeWaitsForIntro, introPhase]);

  const unlockAudio = useCallback(async () => {
    await playVisibleAudio();
    if (!welcomeShouldPlay || !welcomeAudio) return;
    welcomeAudio.volume = welcomeSettings.volume / 100;
    welcomeAudio.loop = welcomeSettings.loop;
    welcomeAudio.currentTime = 0;
    try { await welcomeAudio.play(); setBlocked(false); }
    catch (cause) { if (cause.name === 'NotAllowedError') setBlocked(true); }
  }, [playVisibleAudio, welcomeShouldPlay, welcomeAudio, welcomeSettings.volume, welcomeSettings.loop]);

  useEffect(() => {
    if (!introShouldPlay) introAudio?.pause();
    if (!outroVisible) outroAudio?.pause();
    if (introShouldPlay && introAudio && introAudioRun.current !== introRunKey) {
      introAudio.currentTime = 0;
      introAudioRun.current = introRunKey;
    }
    if (introShouldPlay || outroVisible) void playVisibleAudio();
    else setBlocked(false);
  }, [introShouldPlay, outroVisible, introUrl, outroUrl, introRunKey, introAudio, outroAudio, playVisibleAudio]);

  useEffect(() => {
    if (!welcomeAudio) return;
    welcomeAudio.volume = welcomeSettings.volume / 100;
    welcomeAudio.loop = welcomeSettings.loop;
    if (!welcomeShouldPlay) { welcomeAudio.pause(); return; }
    if (welcomeAudioRun.current === introRunKey) return;
    welcomeAudioRun.current = introRunKey;
    welcomeAudio.currentTime = 0;
    welcomeAudio.play().catch(cause => { if (cause.name === 'NotAllowedError') setBlocked(true); });
  }, [welcomeShouldPlay, welcomeUrl, introRunKey, welcomeAudio, welcomeSettings.volume, welcomeSettings.loop]);

  // Si la música del Intro empieza al llegar a 00:00, el aviso de bienvenida
  // espera a que esa música termine para no reproducirse a la vez.
  useEffect(() => {
    if (!welcomeWaitsForIntro || !welcomeAudio || !introAudio || !introVisible || introPhase !== 'welcome') return;
    const playWelcome = () => {
      if (welcomeAudioRun.current === introRunKey) return;
      welcomeAudioRun.current = introRunKey;
      welcomeAudio.volume = welcomeSettings.volume / 100;
      welcomeAudio.loop = welcomeSettings.loop;
      welcomeAudio.currentTime = 0;
      welcomeAudio.play().catch(cause => { if (cause.name === 'NotAllowedError') setBlocked(true); });
    };
    if (introAudio.ended) { playWelcome(); return; }
    introAudio.addEventListener('ended', playWelcome);
    return () => introAudio.removeEventListener('ended', playWelcome);
  }, [welcomeWaitsForIntro, welcomeAudio, introAudio, introVisible, introPhase, introRunKey, welcomeSettings.volume, welcomeSettings.loop]);

  if (!intro?.document && !outro?.document && !brb?.document) return null;

  return <div className="intro-outro-output" data-mode={brbVisible ? 'brb' : mode}>
    <div className={'intro-outro-layer intro' + (introVisible ? ' is-visible' : '')} aria-hidden={!introVisible}>
      {intro?.document && <LayoutCanvas document={intro.document} phase={renderedIntroPhase} countdown={{ remainingMs: introRemaining, durationMs: introDuration, status: intro.runtime?.status }}/>}
      {introUrl && <audio ref={setIntroAudio} src={introUrl} preload="auto" loop={intro.settings.audio.loop} aria-hidden="true"/>}
      {welcomeUrl && <audio ref={setWelcomeAudio} src={welcomeUrl} preload="auto" loop={welcomeSettings.loop} aria-hidden="true"/>}
    </div>
    <div className={'intro-outro-layer outro' + (outroVisible ? ' is-visible' : '')} aria-hidden={!outroVisible}>
      {outro?.document && <LayoutCanvas document={outro.document}/>}
      {outroUrl && <audio ref={setOutroAudio} src={outroUrl} preload="auto" loop={outro.settings.audio.loop} aria-hidden="true"/>}
    </div>
    <div className={'intro-outro-layer brb' + (brbVisible ? ' is-visible' : '')} aria-hidden={!brbVisible}>
      {brb?.document && <LayoutCanvas document={brb.document}/>}
    </div>
    {blocked && !brbVisible && (introVisible || outroVisible) && <button type="button" className="intro-outro-audio-unlock" onClick={() => void unlockAudio()}>Activar audio</button>}
  </div>;
}

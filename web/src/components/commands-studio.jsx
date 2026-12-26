import { useOutputOrigin } from '../hooks/use-output-origin';
import { isDesktopApp, openOutput } from '../lib/desktop';
import { MediaFileField } from './ui/file-picker';
import { AudioTrimmer } from './notification-media';
import { OutputLinks } from './output-controls';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { useEffect, useRef, useState } from 'react';
import { useProfileChangeGuard } from '../hooks/use-studio-profile';
import {
  Copy,
  Film,
  ImagePlus,
  LayoutGrid,
  List,
  ListChecks,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { Button, Card, Dialog, Input, Badge, Switch, Textarea } from './ui';
import { Field, ModuleIntro, RangeField, SettingsSection, SwitchList, Toggle } from './fields';
import { EditorTabs } from './editor-tabs';
import { TextEffectSettings } from './text-effects';
import { textEffectColors } from '../../../shared/text-effects';
import { defaultBlocked } from '../../../shared/blocked-words';
import { useStudio } from '../hooks/use-studio';
import { commandsOutputPath, commandsListOutputPath, validateCommands, screenTextBuiltin } from '../../../modules/commands/config';
import { EditorViewSwitch } from './editor-view-switch';
import './editor-workspace.css';
import './commands.css';
import './commands-editor.css';

const mediaFields = [
  { kind: 'image', label: 'Imagen o GIF' },
  { kind: 'video', label: 'Clip corto' },
  { kind: 'audio', label: 'Sonido' },
];

const filters = [
  { id: 'all', label: 'Todos' },
  { id: 'active', label: 'Activos' },
  { id: 'inactive', label: 'Inactivos' },
];

function mediaChips(row) {
  return [
    row?.image && { key: 'image', label: 'Imagen', icon: ImagePlus },
    row?.video && { key: 'video', label: 'Clip' + timeSuffix(mediaLength(row, 'video')), icon: Film },
    row?.audio && { key: 'audio', label: 'Sonido' + timeSuffix(mediaLength(row, 'audio')), icon: Music2 },
    row?.text && { key: 'text', label: 'Texto', icon: Type },
  ].filter(Boolean);
}

function mediaLength(row, kind) {
  if (!row?.[kind]) return 0;
  const start = Math.max(0, Number(row[kind + 'Start']) || 0);
  const end = Math.max(0, Number(row[kind + 'End']) || 0);
  const duration = Math.max(0, Number(row[kind + 'Duration']) || 0);
  const stop = end > start ? end : duration;
  return stop > start ? stop - start : 0;
}

function timeSuffix(seconds) {
  return seconds > 0 ? ' · ' + (seconds >= 10 ? seconds.toFixed(0) : seconds.toFixed(1)) + ' s' : '';
}

function seconds(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function nextCommandName(commands) {
  const used = new Set(['!comandos', ...commands.map(row => String(row.command ?? '').trim().toLowerCase())]);
  let index = 1;
  while (used.has('!comando' + index)) index += 1;
  return '!comando' + index;
}

function useDialogDismiss(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const key = event => { if (event.key === 'Escape') close.current(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
}

function CommandThumb({ row }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [row.image]);
  const fallback = row.video ? <Film size={17}/> : row.audio ? <Music2 size={17}/> : row.text ? <Type size={17}/> : <ImagePlus size={17}/>;
  return <span className="command-row-thumb" data-kind={row.video ? 'video' : row.image && !failed ? 'image' : row.audio ? 'audio' : row.text ? 'text' : 'empty'}>
    {row.image && !failed ? <img src={row.image} alt="" loading="lazy" onError={() => setFailed(true)}/> : fallback}
  </span>;
}

function CommandPreview({ row }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [row?.image]);
  if (!row) return <div className="command-preview"><div className="command-preview-stage is-empty"><div className="command-preview-empty"><ImagePlus size={22}/><strong>Sin comando seleccionado</strong><span>Selecciona un comando para ver su vista previa.</span></div></div></div>;
  if (row.builtin === screenTextBuiltin) {
    const sample = String(row.text || '{texto}').replace(/\{texto\}/gi, 'Soy el más mejor').replace(/\{usuario\}/gi, 'Ana').replace(/\s+/g, ' ').trim() || 'Soy el más mejor';
    const style = Object.fromEntries(textEffectColors(row).map((color, index) => ['--sb-fx-' + (index + 1), color]));
    return <div className="command-preview">
      <div className="command-preview-stage" data-filled="true"><p className="command-preview-text" data-text-effect={row.textEffect || 'solid'} style={style}><span className="sb-text-fx">{sample}</span></p></div>
      <div className="command-preview-chips"><span className="command-chip"><Type size={11}/>Texto en pantalla</span><span className="command-chip">10 s</span></div>
      <p className="help command-preview-hint">El viewer escribe {row.command} seguido de su texto. Se muestra 10 segundos.</p>
    </div>;
  }
  const chips = mediaChips(row);
  const hasMedia = row.image || row.video || row.audio;
  return <div className="command-preview">
    <div className="command-preview-stage" data-filled={hasMedia ? 'true' : 'false'}>
      {row.video
        ? <CommandVideoPreview key={row.video} row={row}/>
        : row.image
          ? failed
            ? <p className="command-preview-error" role="alert">No se pudo abrir esta imagen. Si es un enlace de Tenor, guarda el comando para resolverla.</p>
            : <img key={row.image} src={row.image} alt={'Vista previa de ' + row.command} onError={() => setFailed(true)}/>
          : row.audio
            ? <div className="command-preview-audio">
              <span className="command-preview-audio-icon"><Music2 size={18}/></span>
              <div className="command-preview-audio-body">
                <CommandAudioPreview key={row.audio} row={row}/>
                <span className="help">{mediaLength(row, 'audio') ? 'Fragmento de ' + (mediaLength(row, 'audio') >= 10 ? mediaLength(row, 'audio').toFixed(0) : mediaLength(row, 'audio').toFixed(1)) + ' s' : 'Sonido'}</span>
              </div>
            </div>
            : <div className="command-preview-empty">
              <Type size={22}/>
              <strong>{row.text ? 'Solo texto' : 'Sin multimedia'}</strong>
              <span>{row.text ? 'El mensaje se mostrará sobre el directo.' : 'Añade una imagen, un clip o un sonido.'}</span>
            </div>}
    </div>
    {row.text && <p className="command-preview-text">{row.text}</p>}
    {chips.length
      ? <div className="command-preview-chips">{chips.map(({ key, label, icon: Icon }) => <span className="command-chip" key={key}><Icon size={11}/>{label}</span>)}</div>
      : <p className="help command-preview-hint">Este comando todavía no tiene ningún recurso.</p>}
  </div>;
}

function CommandAudioPreview({ row }) {
  const start = Math.max(0, seconds(row.audioStart));
  const end = Math.max(0, seconds(row.audioEnd));
  return <audio src={row.audio} controls preload="metadata"
    onLoadedMetadata={event => { if (start > 0) event.currentTarget.currentTime = start; }}
    onPlay={event => { const player = event.currentTarget; if (start > 0 && player.currentTime < start - .05) player.currentTime = start; }}
    onTimeUpdate={event => { if (end > start && event.currentTarget.currentTime >= end) event.currentTarget.pause(); }}/>;
}

function CommandVideoPreview({ row }) {
  const start = Math.max(0, seconds(row.videoStart));
  const end = Math.max(0, seconds(row.videoEnd));
  return <video src={row.video} controls playsInline preload="metadata" className="command-preview-video"
    onLoadedMetadata={event => { if (start > 0) event.currentTarget.currentTime = start; }}
    onPlay={event => { const player = event.currentTarget; if (start > 0 && player.currentTime < start - .05) player.currentTime = start; }}
    onTimeUpdate={event => { if (end > start && event.currentTarget.currentTime >= end) event.currentTarget.pause(); }}/>;
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function CommandVideoTrimmer({ row, onEdit }) {
  const player = useRef(null), track = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const duration = Math.max(0, seconds(row.videoDuration));
  const known = duration >= .1;
  const limit = Math.max(1, Math.min(30, seconds(row.duration, 30)));
  const start = Math.max(0, seconds(row.videoStart));
  const end = Math.max(0, seconds(row.videoEnd));
  const selectedEnd = end > 0 ? end : known ? Math.min(duration, limit) : limit;
  const fragment = Math.max(0, selectedEnd - start);
  const maxStart = known ? Math.max(0, duration - .1) : Math.max(0, start + limit - .1);
  const scale = known ? duration : Math.max(start + limit, .1);
  const startPct = clamp(start / scale * 100, 0, 100);
  const endPct = clamp(selectedEnd / scale * 100, startPct, 100);
  const progressPct = clamp(progress / scale * 100, 0, 100);
  const round = value => Math.round(Number(value) * 100) / 100;
  const update = (key, value) => onEdit(row.id, key, value);
  useEffect(() => {
    if (known && selectedEnd - start > limit + .001) update('videoEnd', round(Math.min(duration, start + limit)));
  }, [known, selectedEnd, start, limit, duration]);
  const load = event => {
    const video = event.currentTarget, length = video.duration;
    if (!Number.isFinite(length) || length < .1) return;
    if (!known || Math.abs(duration - length) > .05) update('videoDuration', round(length));
    const safeStart = start >= length ? 0 : start;
    if (safeStart !== start) update('videoStart', round(safeStart));
    if (!(end > 0) || end > length) update('videoEnd', round(Math.min(length, limit)));
  };
  const stop = () => { player.current?.pause(); setPlaying(false); };
  const changeStart = value => {
    stop();
    const next = clamp(Number(value) || 0, 0, maxStart);
    const keep = Math.max(.1, Math.min(fragment || limit, limit));
    update('videoStart', round(next));
    update('videoEnd', round(known ? Math.min(duration, next + keep) : next + keep));
  };
  const changeEnd = value => {
    stop();
    const maxEnd = known ? Math.min(duration, start + limit) : start + limit;
    update('videoEnd', round(Math.max(start + .1, Math.min(maxEnd, Number(value) || 0))));
  };
  const toggle = () => {
    const video = player.current; if (!video || !known) return;
    if (playing) { video.pause(); return; }
    video.currentTime = start;
    setProgress(start);
    video.play().catch(() => {});
  };
  const reset = () => {
    stop();
    update('videoStart', 0);
    update('videoEnd', round(known ? Math.min(duration, limit) : limit));
  };
  const moveHandle = (which, event) => {
    if (!known || !track.current) return;
    event.preventDefault();
    const rect = track.current.getBoundingClientRect();
    const move = pointer => {
      const value = clamp((pointer.clientX - rect.left) / rect.width, 0, 1) * scale;
      if (which === 'start') changeStart(value); else changeEnd(value);
    };
    move(event);
    const stopDrag = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stopDrag); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stopDrag);
  };
  const keyHandle = (which, event) => {
    const step = event.shiftKey ? 1 : .1;
    const current = which === 'start' ? start : selectedEnd;
    let next = null;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = current - step;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = current + step;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = scale;
    if (next === null) return;
    event.preventDefault();
    if (which === 'start') changeStart(next); else changeEnd(next);
  };
  return <div className="command-clip-trimmer">
    <p className="help">{known ? 'Archivo: ' + duration.toFixed(1) + ' s · Fragmento: ' + fragment.toFixed(1) + ' s · ' : 'Leyendo duración del clip… · '}Máximo: {limit} s.</p>
    <div className="command-clip-preview">
      <video ref={player} src={row.video} preload="metadata"
        onLoadedMetadata={load}
        onTimeUpdate={event => {
          const video = event.currentTarget;
          setProgress(video.currentTime);
          if (selectedEnd > start && video.currentTime >= selectedEnd) { video.pause(); video.currentTime = start; }
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}/>
    </div>
    <div className="command-clip-timeline">
      <button type="button" className="command-clip-play" disabled={!known} onClick={toggle} aria-label={playing ? 'Pausar fragmento' : 'Reproducir fragmento'} title={playing ? 'Pausar fragmento' : 'Reproducir fragmento'}>{playing ? <Pause size={14}/> : <Play size={14}/>}</button>
      <div className="command-clip-track" ref={track}>
        <span className="command-clip-selection" style={{ left: startPct + '%', width: Math.max(0, endPct - startPct) + '%' }} aria-hidden="true"/>
        {playing && <span className="command-clip-playhead" style={{ left: progressPct + '%' }} aria-hidden="true"/>}
        <button type="button" className="command-clip-handle is-start" style={{ left: startPct + '%' }} role="slider" aria-label="Inicio del clip" aria-valuemin="0" aria-valuemax={scale} aria-valuenow={round(start)} aria-valuetext={start.toFixed(1) + ' segundos'} disabled={!known} onPointerDown={event => moveHandle('start', event)} onKeyDown={event => keyHandle('start', event)}><span/></button>
        <button type="button" className="command-clip-handle is-end" style={{ left: endPct + '%' }} role="slider" aria-label="Fin del clip" aria-valuemin="0" aria-valuemax={scale} aria-valuenow={round(selectedEnd)} aria-valuetext={selectedEnd.toFixed(1) + ' segundos'} disabled={!known} onPointerDown={event => moveHandle('end', event)} onKeyDown={event => keyHandle('end', event)}><span/></button>
      </div>
      <span className="command-clip-time">{playing ? progress.toFixed(2) : fragment.toFixed(2)}s</span>
    </div>
    <div className="commands-dialog-fields">
      <Field label="Inicio" hint="Segundos del clip donde empieza el fragmento.">{id => <Input id={id} type="number" min="0" max={maxStart} step="0.1" value={start} disabled={!known} onChange={event => changeStart(event.target.value)}/>}</Field>
      <Field label="Fin" hint="Segundos del clip donde termina el fragmento.">{id => <Input id={id} type="number" min={start + .1} max={known ? Math.min(duration, start + limit) : start + limit} step="0.1" value={selectedEnd} disabled={!known} onChange={event => changeEnd(event.target.value)}/>}</Field>
    </div>
    <div className="actions">
      <Button variant="ghost" size="sm" disabled={!known} onClick={reset}>Usar clip completo</Button>
    </div>
  </div>;
}

function CommandRow({ row, selected, locked, onSelect, onEdit, onToggle, onDuplicate, onDelete }) {
  const chips = mediaChips(row);
  const builtin = row.builtin === screenTextBuiltin;
  return <article className="command-row" data-active={row.enabled ? 'true' : 'false'} data-selected={selected ? 'true' : 'false'}>
    <button type="button" className="command-row-main" onClick={() => onSelect(row.id)} aria-pressed={selected} aria-label={'Seleccionar ' + row.command}>
      <CommandThumb row={row}/>
      <span className="command-row-copy">
        <span className="command-row-title">
          <strong>{row.command}</strong>
          <Badge className={row.enabled ? 'success' : ''}>{row.enabled ? 'Activo' : 'Inactivo'}</Badge>
          {builtin && <Badge>Texto en pantalla</Badge>}
        </span>
        <span className="command-row-description">{row.cost > 0 ? Number(row.cost).toLocaleString('es') + ' puntos' : 'Gratis'}</span>
        {chips.length > 0 && <span className="command-row-chips">{chips.map(({ key, label, icon: Icon }) => <span className="command-chip" key={key}><Icon size={10}/>{label}</span>)}</span>}
      </span>
    </button>
    <div className="command-row-actions">
      <Switch checked={Boolean(row.enabled)} disabled={locked} aria-label={(row.enabled ? 'Desactivar ' : 'Activar ') + row.command} onCheckedChange={value => onToggle(row.id, value)}/>
      <Button variant="ghost" size="sm" onClick={() => onEdit(row.id)} aria-label={'Editar ' + row.command} title={'Editar ' + row.command}><Pencil size={15}/>Editar</Button>
      {!builtin && <Button variant="ghost" size="sm" disabled={locked} onClick={() => onDuplicate(row.id)} aria-label={'Duplicar ' + row.command} title={'Duplicar ' + row.command}><Copy size={15}/>Duplicar</Button>}
      {!builtin && <Button variant="ghost" size="sm" disabled={locked} onClick={() => onDelete(row.id)} aria-label={'Eliminar ' + row.command} title={'Eliminar ' + row.command}><Trash2 size={15}/>Eliminar</Button>}
    </div>
  </article>;
}

function ScreenTextCommandDialog({ open, row, locked, busy, dirty, blocked, onBlockedChange, onClose, onEdit, onTest, onSend, onSave }) {
  useDialogDismiss(open, onClose);
  if (!row) return null;
  return <Dialog open={open} onClose={onClose} className="commands-dialog commands-dialog-editor" backdropClassName="commands-dialog-backdrop" aria-labelledby="commands-text-title">
    <header className="commands-dialog-header">
      <div className="commands-dialog-heading">
        <span className="commands-dialog-icon"><Type size={18}/></span>
        <div>
          <h2 id="commands-text-title">Texto en pantalla</h2>
        </div>
      </div>
      <div className="commands-dialog-header-actions">
        <Badge className={row.enabled ? 'success' : ''}>{row.enabled ? 'Activo' : 'Inactivo'}</Badge>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar editor" title="Cerrar editor"><X size={18}/></Button>
      </div>
    </header>
    <div className="commands-dialog-body">
      <fieldset className="commands-dialog-fieldset" disabled={locked}>
        <div className="commands-dialog-form">
          <ModuleIntro title="Activación" description="Comando fijo del módulo. Puedes editarlo o desactivarlo, pero no borrarlo ni duplicarlo.">
            <Toggle name="enabled" label="Activo" settings={row} update={(_, value) => onEdit(row.id, 'enabled', value)} disabled={locked}/>
          </ModuleIntro>
          <div className="commands-tab-panel">
            <SettingsSection title="Comando">
              <Field label="Palabra del comando" hint="Debe empezar por ! y no tener espacios.">{id => <Input id={id} value={row.command} maxLength={41} onChange={event => onEdit(row.id, 'command', event.target.value)}/>}</Field>
              <Field label="Coste en puntos" hint="0 = gratis. Se descuenta al usar el comando.">{id => <Input id={id} type="number" min="0" max="1000000" value={row.cost ?? 0} onChange={event => onEdit(row.id, 'cost', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
            </SettingsSection>
            <SettingsSection title="Mensaje">
              <Field label="Texto a mostrar" hint="Usa {texto} para lo que escriba el viewer y {usuario} para su nombre.">{id => <Input id={id} value={row.text ?? ''} maxLength={300} onChange={event => onEdit(row.id, 'text', event.target.value)}/>}</Field>
              <Field label="Palabras prohibidas" hint="Se comparten con Texto a voz. Una por línea; si el texto las contiene, no se muestra en pantalla.">{id => <Textarea id={id} rows={4} value={(blocked ?? []).join('\n')} onChange={event => onBlockedChange(event.target.value.split('\n'))}/>}</Field>
              <div className="actions">
                <Button variant="outline" size="sm" disabled={locked} onClick={() => onBlockedChange([...new Set([...(blocked ?? []), ...defaultBlocked])])}>Añadir lista recomendada</Button>
              </div>
              <p className="help">Duración fija: 10 segundos. Se muestra en la salida de Comandos de chat.</p>
            </SettingsSection>
            <SettingsSection title="Efectos del texto">
              <p className="help">Se aplican al texto que aparece en pantalla.</p>
              <TextEffectSettings settings={row} update={(key, value) => onEdit(row.id, key, value)}/>
            </SettingsSection>
          </div>
        </div>
      </fieldset>
      <aside className="commands-dialog-preview">
        <div className="commands-dialog-section-heading"><h3>Vista previa</h3></div>
        <CommandPreview row={row}/>
        <div className="commands-preview-actions">
          <Button size="sm" disabled={locked} onClick={() => onSend(row.id)}><Send size={15}/>Enviar al directo</Button>
          <Button variant="outline" size="sm" disabled={locked} onClick={() => onTest(row.id)}><Play size={15}/>Probar en salida</Button>
        </div>
        <p className="help">«Enviar al directo» muestra el texto 10 segundos en las salidas abiertas, sin abrir ninguna ventana. «Probar en salida» abre la ventana de salida y lo envía.</p>
      </aside>
    </div>
    <footer className="commands-dialog-footer">
      <div className="actions">
        <Button variant="outline" onClick={onClose}>Listo</Button>
        <Button onClick={onSave} disabled={locked || !dirty}>{busy ? 'Guardando…' : 'Guardar comandos'}</Button>
      </div>
    </footer>
  </Dialog>;
}

function CommandEditorDialog({ open, row, locked, busy, dirty, blocked, onBlockedChange, onClose, onEdit, onMedia, onUpload, onDuplicate, onDelete, onTest, onSend, onSave }) {
  useDialogDismiss(open, onClose);
  const first = useRef(null);
  const [tab, setTab] = useState('command');
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (window.matchMedia && window.matchMedia('(min-width: 900px)').matches) first.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [open]);
  useEffect(() => {
    if (open) setTab('command');
  }, [open, row?.id]);
  useEffect(() => {
    if ((tab === 'clip' && !row?.video) || (tab === 'audio' && !row?.audio)) setTab('command');
  }, [tab, row?.video, row?.audio]);
  if (!row) return null;
  if (row.builtin === screenTextBuiltin) return <ScreenTextCommandDialog open={open} row={row} locked={locked} busy={busy} dirty={dirty} blocked={blocked} onBlockedChange={onBlockedChange} onClose={onClose} onEdit={onEdit} onTest={onTest} onSend={onSend} onSave={onSave}/>;
  const tabs = [
    {
      id: 'command',
      label: 'Comando',
      icon: Type,
      content: <fieldset className="commands-dialog-fieldset" disabled={locked}><div className="commands-tab-panel">
        <SettingsSection title="General">
          <Field label="Palabra del comando" hint="Debe empezar por ! y no tener espacios.">{id => <Input ref={first} id={id} value={row.command} maxLength={41} onChange={event => onEdit(row.id, 'command', event.target.value)}/>}</Field>
          <Field label="Coste en puntos" hint="0 = gratis. Se descuenta cuando el viewer usa el comando.">{id => <Input id={id} type="number" min="0" max="1000000" value={row.cost ?? 0} onChange={event => onEdit(row.id, 'cost', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
        </SettingsSection>
      </div></fieldset>,
    },
    {
      id: 'media',
      label: 'Multimedia',
      icon: Film,
      content: <fieldset className="commands-dialog-fieldset" disabled={locked}><div className="commands-tab-panel">
        <SettingsSection title="Recursos">
          <p className="help">Una imagen o un clip, con sonido opcional.</p>
          <div className="commands-dialog-media">
            {mediaFields.map(({ kind, label }) => <MediaFileField key={kind} kind={kind} title={label} src={row[kind]} hint={kind === 'video' ? 'máximo 30 segundos' : undefined} onRemove={() => onMedia(row.id, kind, '')} removeLabel={'Quitar ' + label.toLowerCase()} compact disabled={locked} onFile={file => onUpload(row.id, kind, file)}>
              <details className="command-file-url">
                <summary>Usar enlace</summary>
                <Field label={'Enlace de ' + label.toLowerCase()} hint={kind === 'image' ? 'Enlace directo o de Tenor.' : 'Enlace directo al archivo.'}>{id => <Input id={id} value={row[kind] ?? ''} placeholder="https://..." onChange={event => onMedia(row.id, kind, event.target.value)}/>}</Field>
              </details>
            </MediaFileField>)}
          </div>
        </SettingsSection>
      </div></fieldset>,
    },
    {
      id: 'playback',
      label: 'Reproducción',
      icon: Play,
      content: <fieldset className="commands-dialog-fieldset" disabled={locked}><div className="commands-tab-panel">
        <SettingsSection title="Mensaje">
          <Field label="Texto de notificación (opcional)" hint="Se muestra debajo de la imagen o el clip.">{id => <Input id={id} maxLength={200} value={row.text ?? ''} onChange={event => onEdit(row.id, 'text', event.target.value)}/>}</Field>
        </SettingsSection>
        <SettingsSection title="Duración y volumen">
          <RangeField label="Duración" hint={row.video ? 'Máximo 30 segundos cuando el comando tiene un clip.' : 'Segundos que el comando permanece en pantalla.'} min={1} max={row.video ? 30 : 120} value={seconds(row.duration, 5)} display={value => value + ' s'} onChange={value => onEdit(row.id, 'duration', value)}/>
          <RangeField label="Volumen" min={0} max={100} value={seconds(row.volume, 80)} display={value => value + ' %'} onChange={value => onEdit(row.id, 'volume', value)}/>
        </SettingsSection>
        <SettingsSection title="Esperas">
          <Field label="Espera por usuario" hint="Segundos que espera cada viewer. 0 = sin espera.">{id => <Input id={id} type="number" min="0" max="3600" value={row.cooldown ?? 0} onChange={event => onEdit(row.id, 'cooldown', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
          <Field label="Espera global" hint="Bloquea el comando para todos durante esos segundos. 0 = sin espera.">{id => <Input id={id} type="number" min="0" max="3600" value={row.globalCooldown ?? 0} onChange={event => onEdit(row.id, 'globalCooldown', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
        </SettingsSection>
      </div></fieldset>,
    },
    ...(row.video ? [{
      id: 'clip',
      label: 'Clip',
      icon: Film,
      content: <fieldset className="commands-dialog-fieldset" disabled={locked}><div className="commands-tab-panel">
        <SettingsSection title="Fragmento del clip">
          <p className="help">Elige qué parte del video se reproduce en el directo.</p>
          <CommandVideoTrimmer key={row.video} row={row} onEdit={onEdit}/>
        </SettingsSection>
      </div></fieldset>,
    }] : []),
    ...(row.audio ? [{
      id: 'audio',
      label: 'Sonido',
      icon: Music2,
      content: <fieldset className="commands-dialog-fieldset" disabled={locked}><div className="commands-tab-panel">
        <SettingsSection title="Fragmento de sonido">
          <p className="help">Elige qué parte del audio suena y consulta su duración.</p>
          <AudioTrimmer key={row.audio} src={row.audio} start={row.audioStart ?? 0} end={row.audioEnd ?? 0} duration={row.audioDuration ?? 0} limit={120} accent="#b9f678" active={open} unitLabels={false} onChange={(key, value) => onEdit(row.id, key, value)}/>
        </SettingsSection>
      </div></fieldset>,
    }] : []),
  ];
  return <Dialog open={open} onClose={onClose} className="commands-dialog commands-dialog-editor" backdropClassName="commands-dialog-backdrop" aria-labelledby="commands-editor-title">
    <header className="commands-dialog-header">
      <div className="commands-dialog-heading">
        <span className="commands-dialog-icon"><Sparkles size={18}/></span>
        <div>
          <h2 id="commands-editor-title">{row.command || 'Nuevo comando'}</h2>
        </div>
      </div>
      <div className="commands-dialog-header-actions">
        <Badge className={row.enabled ? 'success' : ''}>{row.enabled ? 'Activo' : 'Inactivo'}</Badge>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar editor" title="Cerrar editor"><X size={18}/></Button>
      </div>
    </header>
    <div className="commands-dialog-body">
      <div className="commands-dialog-form">
        <ModuleIntro title="Activación" description="Configura qué ocurre cuando alguien escribe la palabra en el chat.">
          <Toggle name="enabled" label="Activo" settings={row} update={(_, value) => onEdit(row.id, 'enabled', value)} disabled={locked}/>
        </ModuleIntro>
        <EditorTabs value={tab} onChange={setTab} label="Ajustes del comando" tabs={tabs}/>
      </div>
      <aside className="commands-dialog-preview">
        <div className="commands-dialog-section-heading"><h3>Vista previa</h3></div>
        <CommandPreview row={row}/>
        <div className="commands-preview-actions">
          <Button size="sm" disabled={locked} onClick={() => onSend(row.id)}><Send size={15}/>Enviar al directo</Button>
          <Button variant="outline" size="sm" disabled={locked} onClick={() => onTest(row.id)}><Play size={15}/>Probar en salida</Button>
        </div>
        <p className="help">«Enviar al directo» envía el comando a las salidas abiertas sin abrir ninguna ventana. «Probar en salida» abre la ventana de salida y lo envía.</p>
      </aside>
    </div>
    <footer className="commands-dialog-footer">
      <Button variant="ghost" onClick={() => onDelete(row.id)} disabled={locked}><Trash2 size={15}/>Eliminar</Button>
      <div className="actions">
        <Button variant="ghost" onClick={() => onDuplicate(row.id)} disabled={locked}><Copy size={15}/>Duplicar</Button>
        <Button variant="outline" onClick={onClose}>Listo</Button>
        <Button onClick={onSave} disabled={locked || !dirty}>{busy ? 'Guardando…' : 'Guardar comandos'}</Button>
      </div>
    </footer>
  </Dialog>;
}

function DeleteCommandDialog({ row, locked, onCancel, onConfirm }) {
  useDialogDismiss(Boolean(row), onCancel);
  return <Dialog open={Boolean(row)} onClose={onCancel} className="commands-dialog commands-dialog-confirm" backdropClassName="commands-dialog-backdrop" aria-labelledby="commands-delete-title">
    <span className="commands-confirm-icon"><Trash2 size={20}/></span>
    <h2 id="commands-delete-title">{row ? 'Eliminar ' + row.command : 'Eliminar comando'}</h2>
    <p>{row ? 'El comando se quitará de la lista. Guarda los cambios para aplicarlo; aún puedes descartarlos antes de guardar.' : ''}</p>
    <div className="commands-confirm-actions">
      <Button variant="outline" onClick={onCancel}>Cancelar</Button>
      <Button variant="destructive" onClick={onConfirm} disabled={locked}>Eliminar comando</Button>
    </div>
  </Dialog>;
}

function modelCooldown(value, fallback = 20) {
  if (value === '' || value === null || value === undefined) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function CommandsStudio({ tool, api, notice, online, connected, twitchConnected = false, platforms = [] }) {
  const outputOrigin = useOutputOrigin();
  const activePlatforms = (Array.isArray(platforms) && platforms.length ? platforms : ['tiktok']).filter(id => id === 'tiktok' || id === 'twitch');
  const platformList = activePlatforms.length ? activePlatforms : ['tiktok'];
  const source = platformList.includes('tiktok') && platformList.includes('twitch') ? 'both' : platformList.includes('twitch') ? 'twitch' : 'tiktok';
  const connections = platformList.map(id => ({ id, name: id === 'twitch' ? 'Twitch' : 'TikTok', connected: id === 'twitch' ? Boolean(twitchConnected) : Boolean(connected) }));
  const live = source === 'both' ? Boolean(connected || twitchConnected) : source === 'twitch' ? Boolean(twitchConnected) : Boolean(connected);
  const statusText = live
    ? source === 'both' ? 'Recibiendo mensajes de TikTok y Twitch.' : `Recibiendo mensajes de ${source === 'twitch' ? 'Twitch' : 'TikTok'}.`
    : source === 'both' ? 'Conecta TikTok o Twitch para recibir comandos.' : source === 'twitch' ? 'Conecta Twitch para recibir comandos.' : 'Conecta TikTok para recibir comandos.';
  const subtitle = source === 'both'
    ? 'GIF, clips, sonidos y texto que tu comunidad activa desde TikTok o Twitch.'
    : source === 'twitch'
      ? 'GIF, clips, sonidos y texto que tu comunidad activa desde el chat de Twitch.'
      : 'GIF, clips y sonidos que tu comunidad activa con una palabra.';
  const [config, setConfig] = useState(tool.config);
  const [saved, setSaved] = useState(tool.config);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [blocked, setBlocked] = useState(() => tool.blocked ?? []);
  const [savedBlocked, setSavedBlocked] = useState(() => tool.blocked ?? []);
  const blockedDirty = blocked.join('\n') !== savedBlocked.join('\n');
  const isDirty = dirty || blockedDirty;
  useProfileChangeGuard(isDirty || busy);
  const [selectedId, setSelectedId] = useState(tool.config.commands[0]?.id ?? null);
  const [editorId, setEditorId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [tab, setTab] = useState('commands');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [mobileView, setMobileView] = useState('editor');
  const [view, setView] = useState(() => { try { return localStorage.getItem('studio.commands.view') === 'grid' ? 'grid' : 'list'; } catch { return 'list'; } });
  const changeView = value => { setView(value); try { localStorage.setItem('studio.commands.view', value); } catch {} };
  const update = fn => { setConfig(fn); setDirty(true); };
  const edit = (id, key, value) => update(old => ({ ...old, commands: old.commands.map(row => row.id === id ? { ...row, [key]: value } : row) }));
  const editMedia = (id, kind, value) => update(old => ({ ...old, commands: old.commands.map(row => {
    if (row.id !== id) return row;
    const next = { ...row, [kind]: value };
    if (value && kind === 'image') next.video = '';
    if (value && kind === 'video') { next.image = ''; next.duration = Math.min(row.duration, 30); next.videoStart = 0; next.videoEnd = 0; next.videoDuration = 0; }
    if (kind === 'audio') { next.audioStart = 0; next.audioEnd = 0; next.audioDuration = 0; }
    return next;
  }) }));
  const commands = config.commands ?? [];
  const selected = commands.find(row => row.id === selectedId) ?? commands[0] ?? null;
  const editorRow = commands.find(row => row.id === editorId) ?? null;
  const deleteRow = commands.find(row => row.id === deleteId) ?? null;
  const listCommand = config.listCommand ?? '!comandos';
  const activeCount = commands.filter(row => row.enabled).length;
  const listCooldown = modelCooldown(config.listCooldown);
  const listGlobalCooldown = modelCooldown(config.listGlobalCooldown, 0);
  const locked = busy || !online;
  const url = new URL(commandsOutputPath, outputOrigin).href;
  const listUrl = new URL(commandsListOutputPath, outputOrigin).href;
  const normalizedQuery = query.trim().toLowerCase();
  const visible = commands.filter(row => {
    if (filter === 'active' && !row.enabled) return false;
    if (filter === 'inactive' && row.enabled) return false;
    if (!normalizedQuery) return true;
    return [row.command, row.cost, row.text].some(value => String(value ?? '').toLowerCase().includes(normalizedQuery));
  });
  const filterCount = id => id === 'active' ? activeCount : id === 'inactive' ? commands.length - activeCount : commands.length;

  function openEditor(id) { setSelectedId(id); setEditorId(id); setMobileView('editor'); }
  function addCommand() {
    if (commands.length >= 100) { notice('Puedes guardar hasta 100 comandos.', { type: 'warning' }); return; }
    const id = crypto.randomUUID();
    const next = { id, command: nextCommandName(commands), cost: 0, enabled: false, image: '', audio: '', audioStart: 0, audioEnd: 0, audioDuration: 0, video: '', videoStart: 0, videoEnd: 0, videoDuration: 0, text: '', duration: 5, volume: 80, cooldown: 0, globalCooldown: 0 };
    update(old => ({ ...old, commands: [...old.commands, next] }));
    openEditor(id);
  }
  function duplicateCommand(id) {
    const source = commands.find(row => row.id === id);
    if (!source || source.builtin === screenTextBuiltin) return;
    if (commands.length >= 100) { notice('Puedes guardar hasta 100 comandos.', { type: 'warning' }); return; }
    const copy = { ...source, id: crypto.randomUUID(), command: nextCommandName(commands), enabled: false };
    update(old => ({ ...old, commands: [...old.commands, copy] }));
    openEditor(copy.id);
    notice('Comando duplicado. Ajusta la palabra y actívalo cuando esté listo.', { type: 'info' });
  }
  function confirmDelete() {
    if (!deleteId) return;
    if (commands.find(row => row.id === deleteId)?.builtin === screenTextBuiltin) { setDeleteId(null); return; }
    update(old => ({ ...old, commands: old.commands.filter(row => row.id !== deleteId) }));
    setEditorId(null);
    setDeleteId(null);
  }
  function discardChanges() {
    setConfig(saved);
    setBlocked(savedBlocked);
    setDirty(false);
    setError('');
    setEditorId(null);
    setSelectedId(saved.commands[0]?.id ?? null);
    notice('Cambios descartados.', { type: 'info' });
  }
  async function sendToLive(id) {
    if (isDirty && !await save()) return;
    if (await api('commands/test', { id })) notice('Comando enviado a las salidas abiertas.');
  }
  async function testOutput(id) {
    const target = id === '!comandos' ? listUrl : url;
    if (isDesktopApp()) {
      try {
        await openOutput(target);
      } catch (error) {
        notice(error?.message || 'No se pudo abrir la salida de comandos.', { type: 'error' });
        return;
      }
    } else {
      const output = window.open(target, id === '!comandos' ? 'live-studio-commands-list' : 'live-studio-commands-output');
      if (!output) { notice('Permite las ventanas emergentes para abrir la salida de comandos.', { type: 'warning' }); return; }
      output.focus();
    }
    if (!isDirty || await save()) {
      if (await api('commands/test', { id })) notice('Prueba enviada a la ventana de salida.');
    }
  }
  async function save() {
    setBusy(true);
    setError('');
    try {
      const next = validateCommands(config);
      if (!await api('commands/save', next)) return false;
      const nextBlocked = [...new Set(blocked.map(word => String(word).trim()).filter(Boolean))];
      if (blockedDirty && !await api('commands/blocked', { blocked: nextBlocked })) return false;
      setConfig(next); setSaved(next); setDirty(false);
      setBlocked(nextBlocked); setSavedBlocked(nextBlocked);
      notice('Comandos guardados.'); return true;
    } catch (e) { setError(e.message); notice(e.message, { type: 'error' }); return false; }
    finally { setBusy(false); }
  }
  async function upload(id, kind, file) {
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > (kind === 'video' ? 30 : kind === 'image' ? 20 : 5) * 1024 * 1024) throw new Error(kind === 'video' ? 'El video supera 30 MB' : kind === 'image' ? 'La imagen supera 20 MB' : 'El audio supera 5 MB');
      const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('No se pudo leer el archivo')); reader.readAsDataURL(file); });
      const result = await api('notifications/upload', { kind, data });
      if (result?.[kind]) editMedia(id, kind, result[kind]);
    } catch (e) { notice(e.message, { type: 'error' }); }
    finally { setBusy(false); }
  }

  return <div className="commands-editor editor-workspace">
    <ModuleHeader module="commands" guide="commands-header" title="Comandos de chat"
      subtitle={subtitle}
      connections={connections}
      statusText={statusText}
      compatibility={false}
      actions={<>
        <Badge className={busy || isDirty ? 'warn' : 'success'}>{busy ? 'Guardando…' : isDirty ? 'Cambios pendientes' : 'Guardado'}</Badge>
        <ModulePlatformCompatibility module="commands"/>
        <ModuleTourButton module="commands"/>
        <OutputLinks notice={notice} url={url} message="Salida de comandos copiada." fallback="Salida" size="sm" iconSize={15}/>
      </>}/>
    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Comandos" monitorLabel="Vista previa y lista"/>
    <div className="editor-workspace-grid" data-view={mobileView}>
      <Card className="commands-settings editor-workspace-settings">
        <ModuleIntro title="Comandos de chat" description={activeCount + (activeCount === 1 ? ' activo' : ' activos') + ' de ' + commands.length + ' en total. Pulsa un comando para seleccionarlo y verlo en la vista previa; usa el lápiz para editarlo o su interruptor para activarlo.'} data-guide="commands-summary">
          <Toggle name="enabled" label="Mostrar en el directo" settings={config} update={(_, enabled) => update(old => ({ ...old, enabled }))} disabled={locked}/>
        </ModuleIntro>

        <EditorTabs value={tab} onChange={setTab} label="Ajustes de Comandos de chat" tabs={[
          { id: 'commands', label: 'Comandos', icon: ListChecks, content: <div className="commands-tab-panel">
            <div className="commands-toolbar" data-guide="commands-toolbar">
              <div className="commands-search">
                <Search size={15} aria-hidden="true"/>
                <Input type="search" value={query} placeholder="Buscar comando o descripción…" aria-label="Buscar comandos" onChange={event => setQuery(event.target.value)}/>
                {query && <button type="button" className="commands-search-clear" onClick={() => setQuery('')} aria-label="Limpiar búsqueda" title="Limpiar búsqueda"><X size={14}/></button>}
              </div>
              <div className="commands-filters" role="group" aria-label="Filtrar comandos">
                {filters.map(item => <button type="button" key={item.id} className="commands-filter" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
                  {item.label}<span>{filterCount(item.id)}</span>
                </button>)}
              </div>
              <div className="commands-toolbar-actions">
                <div className="commands-view-toggle" role="group" aria-label="Vista de comandos">
                  <Button variant="ghost" size="sm" aria-pressed={view === 'grid'} aria-label="Vista de cuadrícula" title="Ver en cuadrícula" onClick={() => changeView('grid')}><LayoutGrid size={15}/>Cuadrícula</Button>
                  <Button variant="ghost" size="sm" aria-pressed={view === 'list'} aria-label="Vista de lista" title="Ver en lista" onClick={() => changeView('list')}><List size={15}/>Lista</Button>
                </div>
                <Button onClick={addCommand} disabled={locked || commands.length >= 100}><Plus size={15}/>Nuevo comando</Button>
              </div>
            </div>

            {commands.length === 0
              ? <div className="commands-empty">
                <Sparkles size={24}/>
                <strong>Tu primer comando</strong>
                <p>Crea un comando con una imagen, un clip o un sonido. Tu comunidad lo activará escribiéndolo en el chat.</p>
                <Button size="sm" onClick={addCommand} disabled={locked}><Plus size={14}/>Crear comando</Button>
              </div>
              : visible.length === 0
                ? <div className="commands-empty">
                  <Search size={24}/>
                  <strong>Sin resultados</strong>
                  <p>No hay comandos que coincidan con “{query || (filter === 'active' ? 'activos' : 'inactivos')}”.</p>
                  <Button size="sm" variant="outline" onClick={() => { setQuery(''); setFilter('all'); }}>Limpiar filtros</Button>
                </div>
                : <div className={'commands-list commands-view-' + view}>
                  {visible.map(row => <CommandRow key={row.id} row={row} selected={selected?.id === row.id} locked={locked}
                    onSelect={setSelectedId}
                    onEdit={openEditor}
                    onToggle={(id, value) => edit(id, 'enabled', value)}
                    onDuplicate={duplicateCommand}
                    onDelete={id => { setSelectedId(id); setDeleteId(id); }}/>)}
                </div>}
          </div> },
          { id: 'list', label: 'Lista en el directo', icon: List, content: <div className="commands-tab-panel">
            <SettingsSection title="Visibilidad">
              <SwitchList>
                <Toggle name="listAlwaysVisible" label="Mantener la lista visible siempre" description="Si lo desactivas, se oculta a los 12 segundos." settings={config} update={(_, value) => update(old => ({ ...old, listAlwaysVisible: value }))} disabled={locked}/>
              </SwitchList>
            </SettingsSection>
            <SettingsSection title="Activación">
              <Field label="Palabra para mostrar la lista" hint="Debe empezar por ! y no tener espacios. Ej.: !comandos.">{id => <Input id={id} maxLength={41} value={config.listCommand ?? '!comandos'} disabled={locked} onChange={event => update(old => ({ ...old, listCommand: event.target.value }))}/>}</Field>
            </SettingsSection>
            <SettingsSection title="Esperas">
              <Field label="Espera por usuario" hint="Segundos que espera cada viewer entre usos. 0 = sin espera.">{id => <Input id={id} type="number" min="0" max="3600" value={config.listCooldown ?? 20} disabled={locked} onChange={event => update(old => ({ ...old, listCooldown: event.target.value === '' ? '' : Number(event.target.value) }))}/>}</Field>
              <Field label="Espera global" hint="Bloquea la lista para todos durante esos segundos. 0 = sin espera.">{id => <Input id={id} type="number" min="0" max="3600" value={config.listGlobalCooldown ?? 0} disabled={locked} onChange={event => update(old => ({ ...old, listGlobalCooldown: event.target.value === '' ? '' : Number(event.target.value) }))}/>}</Field>
            </SettingsSection>
            <div className="commands-dialog-note">
              <span className="commands-live-keyword-code">{listCommand}</span>
              <span className="help">{activeCount === 1 ? '1 comando activo' : activeCount + ' comandos activos'} · hasta 6 por página. Añade un número al final para abrir otra página.</span>
            </div>
            <p className="help">Espera actual: {listCooldown === 0 ? 'sin espera' : listCooldown + ' segundos por usuario'} · {listGlobalCooldown === 0 ? 'sin espera global' : listGlobalCooldown + ' segundos para todos'}.</p>
          </div> },
        ]}/>

        {(error || tool.error) && <p className="help is-error" role="alert">{error || tool.error}</p>}

        <div className="commands-savebar" data-guide="commands-save">
          <span className={busy ? 'help' : isDirty ? 'unsaved' : 'help'} role="status">{busy ? 'Procesando…' : isDirty ? 'Cambios sin guardar' : 'Guardado en este equipo'}</span>
          <div className="commands-savebar-actions">
            {isDirty && <Button variant="ghost" size="sm" disabled={busy} onClick={discardChanges}>Descartar</Button>}
            <Button size="sm" disabled={locked || !isDirty} onClick={save}>{busy ? 'Guardando…' : 'Guardar comandos'}</Button>
          </div>
        </div>
      </Card>

      <div className="commands-monitor editor-workspace-monitor">
        <Card className="commands-preview-card" data-guide="commands-preview">
          <div className="commands-panel-heading">
            <div>
              <h2>Vista previa</h2>
              <p className="help">{selected ? 'Así se verá en la salida del directo.' : 'Selecciona un comando para previsualizarlo.'}</p>
            </div>
            {selected && <Badge className={selected.enabled ? 'success' : ''}>{selected.enabled ? 'Activo' : 'Inactivo'}</Badge>}
          </div>
          {selected
            ? <>
              <div className="commands-preview-command">
                <strong>{selected.command}</strong>
                <span>{selected.cost > 0 ? Number(selected.cost).toLocaleString('es') + ' puntos' : 'Gratis'}</span>
              </div>
              <CommandPreview row={selected}/>
            </>
            : <div className="commands-empty is-compact">
              <Sparkles size={22}/>
              <strong>Aún no hay comandos</strong>
              <p>Crea tu primer comando para probarlo aquí.</p>
              <Button size="sm" onClick={addCommand} disabled={locked}><Plus size={14}/>Crear comando</Button>
            </div>}
          <div className="commands-preview-meta">
            <span><Radio size={13}/>{live ? (source === 'both' ? 'TikTok y Twitch conectados' : source === 'twitch' ? 'Twitch conectado' : 'TikTok conectado') : 'Sin conexión'}</span>
            <span><Sparkles size={13}/>{activeCount} activos de {commands.length}</span>
            <span>{config.enabled ? 'Visible en la salida' : 'Oculto en la salida'}</span>
          </div>
          <div className="commands-preview-actions">
            {selected && <>
              <Button size="sm" disabled={locked} onClick={() => sendToLive(selected.id)}><Send size={14}/>Enviar al directo</Button>
              <Button size="sm" variant="outline" disabled={locked} onClick={() => testOutput(selected.id)}><Play size={14}/>Probar en salida</Button>
              <Button size="sm" variant="ghost" onClick={() => openEditor(selected.id)}><Pencil size={14}/>Editar</Button>
            </>}
            <Button size="sm" variant="ghost" disabled={!online} onClick={async () => { if (await api('commands/clear')) notice('Salida de comandos detenida.', { type: 'info' }); }}><Trash2 size={14}/>Detener salida</Button>
          </div>
        </Card>

        <Card className="commands-live-card" data-guide="commands-list">
          <div className="commands-panel-heading">
            <div>
              <h2>Lista en el directo</h2>
              <p className="help">Escribe la palabra para mostrar los comandos activos.{platformList.includes('twitch') ? ' También puedes probarla escribiendo en tu propio chat de Twitch.' : ''}</p>
            </div>
            <Badge className={config.listAlwaysVisible ? 'success' : ''}>{config.listAlwaysVisible ? 'Siempre visible' : 'Bajo demanda'}</Badge>
          </div>
          <div className="commands-live-keyword">
            <div>
              <span>Palabra clave</span>
              <code>{listCommand}</code>
            </div>
            <Button variant="outline" size="sm" onClick={() => { setTab('list'); setMobileView('editor'); }}><Settings2 size={14}/>Ajustes</Button>
          </div>
          <dl className="commands-live-meta">
            <div><dt>Espera</dt><dd>{listCooldown === 0 ? 'Sin espera' : listCooldown + ' s'}</dd></div>
            <div><dt>Espera global</dt><dd>{listGlobalCooldown === 0 ? 'Sin espera' : listGlobalCooldown + ' s'}</dd></div>
            <div><dt>Comandos activos</dt><dd>{activeCount}</dd></div>
          </dl>
          <p className="inline-note" role="status">
            <span className={tool.list ? 'online-dot' : 'offline-dot'}/>
            {tool.list
              ? 'Mostrando la lista ahora: ' + tool.list.help.length + (tool.list.help.length === 1 ? ' comando' : ' comandos') + (tool.list.expiresAt ? '.' : ' (siempre visible).')
              : 'La lista aún no se ha mostrado en el directo.'}
          </p>
          <p className="help">La lista muestra 6 comandos por página. Añade un número al final para abrir otra página.</p>
          <div className="actions commands-live-actions">
            <OutputLinks notice={notice} url={listUrl} message="Salida de la lista copiada." fallback="Salida de la lista" copyLabel="Copiar lista" openLabel="Abrir lista" size="sm"/>
            <Button variant="outline" size="sm" disabled={locked} onClick={() => testOutput('!comandos')}>Probar {listCommand}</Button>
          </div>
        </Card>
      </div>
    </div>

    <CommandEditorDialog open={Boolean(editorRow)} row={editorRow} locked={locked} busy={busy} dirty={isDirty}
      blocked={blocked} onBlockedChange={setBlocked}
      onClose={() => setEditorId(null)} onEdit={edit} onMedia={editMedia} onUpload={upload}
      onDuplicate={duplicateCommand}
      onDelete={id => { setEditorId(null); setDeleteId(id); }}
      onTest={testOutput} onSend={sendToLive} onSave={save}/>
    <DeleteCommandDialog row={deleteRow} locked={busy} onCancel={() => setDeleteId(null)} onConfirm={confirmDelete}/>
  </div>;
}

export function CommandAudio({ event, onError }) {
  const ref = useRef(null);
  useEffect(() => {
    const audio = ref.current;
    const start = Math.max(0, Number(event.start) || 0), end = Math.max(0, Number(event.end) || 0);
    audio.src = event.src;
    audio.volume = event.volume / 100;
    let active = true, started = false, timer;
    const fail = () => { if (active) onError('No se pudo reproducir el audio. Comprueba el archivo y permite reproducción automática en esta fuente.'); };
    const play = () => {
      if (started) return;
      started = true;
      if (Number.isFinite(audio.duration) && start >= audio.duration) return;
      if (end > start && start >= end) return;
      audio.currentTime = start;
      audio.play()?.catch(fail);
      if (end > start) timer = setTimeout(() => audio.pause(), Math.max(0, end - start) * 1000);
    };
    const stopAtEnd = () => { if (end > start && audio.currentTime >= end) audio.pause(); };
    audio.addEventListener('error', fail);
    audio.addEventListener('loadedmetadata', play);
    audio.addEventListener('timeupdate', stopAtEnd);
    if ((start === 0 && end === 0) || audio.readyState >= 1) play();
    return () => { active = false; clearTimeout(timer); audio.removeEventListener('error', fail); audio.removeEventListener('loadedmetadata', play); audio.removeEventListener('timeupdate', stopAtEnd); audio.pause(); audio.removeAttribute('src'); audio.load(); };
  }, [event.id]);
  return <audio ref={ref} src={event.src}/>;
}

export function CommandsOutput({ listOnly = false }) {
  const { state, online } = useStudio('commands'), [error, setError] = useState(''), [now, setNow] = useState(Date.now());
  const tool = state?.tools.commands;
  useEffect(() => {
    document.documentElement.classList.add('commands-output');
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => { clearInterval(timer); document.documentElement.classList.remove('commands-output'); };
  }, []);
  useEffect(() => setError(''), [tool?.visual?.id, tool?.audio?.id]);
  const current = listOnly ? tool?.list : tool?.visual;
  const visual = online && current && (current.expiresAt == null || current.expiresAt > now) ? current : null;
  const audio = !listOnly && online && tool?.audio?.expiresAt > now ? tool.audio : null;
  const pages = Math.max(1, Math.ceil((visual?.help?.length || 0) / 6));
  const page = visual?.page != null
    ? Math.min(pages - 1, Math.max(0, visual.page - 1))
    : Math.floor(Math.max(0, now - (visual?.startedAt || now)) / 8000) % pages;
  return <div className="commands-stage">
    {visual?.help && <section className="commands-help" lang="en">
      <h2>Commands:</h2>
      {visual.help.length ? <ul role="list">
        {visual.help.slice(page * 6, page * 6 + 6).map(({ command, cost }) => <li key={command}>{command}{cost > 0 ? ' · ' + Number(cost).toLocaleString('es') + ' pts' : ''}</li>)}
      </ul> : <p lang="es">No hay comandos activos.</p>}
    </section>}
    {visual && !visual.help && <div className="command-visual" key={'visual-' + visual.id}>
      {visual.video && <CommandVideo key={visual.id} event={visual} muted={!!tool?.audio?.src || tool?.audio?.id !== visual.id} onError={setError}/>}
      {!visual.video && visual.image && <img src={visual.image} alt="" onError={() => setError('No se pudo cargar la imagen del comando.')}/>}
      {visual.text && (visual.textEffect
        ? <p data-text-effect={visual.textEffect} style={Object.fromEntries(textEffectColors(visual).map((color, index) => ['--sb-fx-' + (index + 1), color]))}><span className="sb-text-fx">{visual.text}</span></p>
        : <p>{visual.text}</p>)}
    </div>}
    {audio?.src && <CommandAudio key={'audio-' + audio.id} event={audio} onError={setError}/>}
    {error && <button className="command-output-error" onClick={() => location.reload()}>{error} Pulsa para reintentar.</button>}
  </div>;
}

function CommandVideo({ event, muted, onError }) {
  const ref = useRef(null);
  const start = Math.max(0, Number(event.videoStart) || 0), end = Math.max(0, Number(event.videoEnd) || 0);
  useEffect(() => {
    const video = ref.current;
    let started = false, timer;
    video.volume = event.volume / 100;
    const play = () => {
      if (started) return;
      started = true;
      video.currentTime = start;
      video.play()?.catch(() => onError('No se pudo reproducir el clip. Permite la reproduccion automatica.'));
      if (end > start) timer = setTimeout(() => { video.pause(); video.style.visibility = 'hidden'; }, Math.max(0, end - start) * 1000);
    };
    video.addEventListener('loadedmetadata', play);
    if ((start === 0 && end === 0) || video.readyState >= 1) play();
    return () => { clearTimeout(timer); video.removeEventListener('loadedmetadata', play); video.pause(); video.removeAttribute('src'); video.load(); };
  }, [event.id]);
  return <video ref={ref} src={event.video} muted={muted} playsInline
    onTimeUpdate={e => { if (end > start && e.currentTarget.currentTime >= end) { e.currentTarget.pause(); e.currentTarget.style.visibility = 'hidden'; } }}
    onEnded={e => { e.currentTarget.style.visibility = 'hidden'; }}
    onError={() => onError('No se pudo cargar el clip. Usa MP4 o WebM.')}/>;
}

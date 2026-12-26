import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Clock, Film, Play, RefreshCw, Square, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Dialog, Input, Select } from './ui';
import { Field, ModuleIntro, SettingsSection, SwitchList, ToggleRow } from './fields';
import { EditorTabs } from './editor-tabs';
import { OutputLinks } from './output-controls';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { isDesktopApp, openOutput as openOutputWindow } from '../lib/desktop';
import { useStudio } from '../hooks/use-studio';
import { sceneKeys } from '../../../shared/scene-keys';
import './editor-workspace.css';
import './ads.css';

function durationOf(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    function finish() {
      const duration = video.duration;
      clearTimeout(timeout);
      video.onloadedmetadata = video.onerror = null;
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
      if (Number.isFinite(duration) && duration > 0) resolve(duration);
      else reject(new Error('No se pudo leer la duración de ' + file.name));
    }
    const timeout = setTimeout(finish, 15000);
    video.preload = 'metadata';
    video.onloadedmetadata = video.onerror = finish;
    video.src = url;
  });
}

const orientationLabels = { vertical: 'Vertical', horizontal: 'Horizontal', dual: 'Dual' };
const orientationOrder = ['vertical', 'horizontal', 'dual'];
const outputRatios = [['9:16', 9, 16], ['16:9', 16, 9], ['1:1', 1, 1], ['4:5', 4, 5], ['3:4', 3, 4], ['4:3', 4, 3], ['21:9', 21, 9]];

function splitShortcut(value) {
  const parts = String(value || '').split('+').map(part => part.trim()).filter(Boolean);
  return { key: parts.length ? parts[parts.length - 1] : '', mods: parts.slice(0, -1) };
}

function ShortcutPicker({ id, value, change }) {
  const { key, mods } = splitShortcut(value);
  const [pendingMods, setPendingMods] = useState(null);
  const active = pendingMods ?? mods;
  useEffect(() => { setPendingMods(null); }, [value]);
  function select(nextMods, nextKey) {
    if (!nextKey) return setPendingMods(nextMods);
    setPendingMods(null);
    change([...['Ctrl', 'Alt', 'Shift'].filter(mod => nextMods.includes(mod)), nextKey].join('+'));
  }
  return <div className="ads-key-picker" role="group" aria-label="Combinación de teclas">
    {['Ctrl', 'Alt', 'Shift'].map(mod => <Button key={mod} variant="outline" size="sm" aria-pressed={active.includes(mod)}
      onClick={() => select(active.includes(mod) ? active.filter(item => item !== mod) : [...active, mod], key)}>{mod}</Button>)}
    <Select id={id} aria-label="Tecla" value={sceneKeys.includes(key) ? key : ''} onChange={event => select(active, event.target.value)}>
      <option value="">Elegir tecla</option>
      {key && !sceneKeys.includes(key) && <option value={key}>{key}</option>}
      {sceneKeys.map(option => <option key={option} value={option}>{option}</option>)}
    </Select>
  </div>;
}

function BindingField({ label, help, value, change, scenes = [], disabled, onTest }) {
  const [manual, setManual] = useState(false);
  const detected = scenes.filter(scene => scene.hotkey);
  const matching = detected.find(scene => scene.hotkey === value);
  const picker = manual || !detected.length;
  const selected = matching ? value : (value ? 'stored' : '');
  return <div className="ads-binding">
    <Field label={label}>{id => !picker ? <Select id={id} value={selected} onChange={event => {
      if (event.target.value === 'manual') setManual(true);
      else if (event.target.value !== 'stored' && event.target.value) change(event.target.value);
    }}>
      <option value="">Elegir escena…</option>
      {value && !matching && <option value="stored">{value} · sin escena detectada</option>}
      {orientationOrder.map(orientation => {
        const group = detected.filter(scene => scene.orientation === orientation);
        if (!group.length) return null;
        return <optgroup key={orientation} label={orientationLabels[orientation]}>
          {group.map(scene => <option key={scene.id || scene.name + scene.hotkey} value={scene.hotkey}>{scene.name} · {scene.hotkey}</option>)}
        </optgroup>;
      })}
      <option value="manual">Otra combinación…</option>
    </Select> : <>
      <ShortcutPicker id={id} value={value} change={change}/>
      {detected.length > 0 && <Button type="button" variant="ghost" size="sm" className="ads-binding-mode" onClick={() => setManual(false)}>Elegir una escena detectada</Button>}
    </>}</Field>
    {matching
      ? <p className="ads-binding-status">Escena de TikTok: <strong>{matching.name}</strong>.</p>
      : value
        ? <p className="ads-binding-status is-warning" role="alert">Este atajo no coincide con ninguna escena detectada en TikTok LIVE Studio.</p>
        : detected.length
          ? <p className="ads-binding-status">Elige la escena a la que debe cambiar TikTok.</p>
          : scenes.length
            ? <p className="ads-binding-status is-warning" role="alert">TikTok LIVE Studio no tiene atajos de escena configurados. Asígnalos en Ajustes › Atajos.</p>
            : <p className="ads-binding-status">No se detectó TikTok LIVE Studio en este equipo. Configura la combinación manualmente.</p>}
    {help && <p className="help">{help}</p>}
    <Button type="button" variant="outline" size="sm" disabled={disabled || !value} onClick={onTest}>Probar atajo</Button>
  </div>;
}

export function AdsStudio({ tool, token, api, notice, outputConnected }) {
  const base = useOutputOrigin();
  const [draft, setDraft] = useState(tool.config);
  const [tab, setTab] = useState('videos');
  const [uploading, setUploading] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [removing, setRemoving] = useState(null);
  const fileInput = useRef(null);
  useEffect(() => {
    setSelected(old => {
      if (!old.size) return old;
      const ids = new Set(tool.videos.map(video => video.id));
      const next = new Set([...old].filter(id => ids.has(id)));
      return next.size === old.size ? old : next;
    });
  }, [tool.videos]);
  const allSelected = tool.videos.length > 0 && selected.size === tool.videos.length;
  const outputWidth = Number(draft.outputWidth) || 1080;
  const outputHeight = Number(draft.outputHeight) || 1920;
  const outputRatio = outputRatios.find(([, width, height]) => Math.abs(outputWidth / outputHeight - width / height) < 0.002)?.[0] || 'custom';
  function applyRatio(name) {
    const preset = outputRatios.find(([candidate]) => candidate === name);
    if (!preset) return;
    const [, width, height] = preset;
    let nextWidth = Math.max(240, Math.min(7680, Math.round(outputWidth / 2) * 2));
    let nextHeight = Math.round(nextWidth * height / width / 2) * 2;
    if (nextHeight > 7680) {
      nextHeight = 7680;
      nextWidth = Math.max(240, Math.round(nextHeight * width / height / 2) * 2);
    }
    nextHeight = Math.max(240, nextHeight);
    setDraft(old => ({ ...old, outputWidth: nextWidth, outputHeight: nextHeight }));
  }
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(tool.videos.map(video => video.id)));
  }
  function toggleSelected(id) {
    setSelected(old => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function confirmRemove() {
    if (!removing) return;
    const count = removing.ids.length;
    if (await api('ads/edit', { operation: 'remove-many', ids: removing.ids })) {
      setSelected(new Set());
      setRemoving(null);
      notice(count === 1 ? 'Video eliminado.' : count + ' videos eliminados.');
    }
  }
  async function openOutput() {
    if (isDesktopApp()) {
      try {
        await openOutputWindow(new URL(tool.url, base).href);
        return true;
      } catch (error) {
        notice(error?.message || 'No se pudo abrir la salida.', { type: 'error' });
        return false;
      }
    }
    return api('ads/open-output');
  }
  async function testOutput() {
    if (tool.testing) return api('ads/cancel-test');
    if (!outputConnected && !await openOutput()) return;
    return api('ads/test');
  }
  const update = (key, value) => setDraft(old => ({ ...old, [key]: value }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(tool.config ?? {});
  async function saveSettings() {
    if (await api('ads/bindings', {
      homeKey: draft.homeKey,
      adsKey: draft.adsKey,
      outputWidth: Number(draft.outputWidth ?? 1080),
      outputHeight: Number(draft.outputHeight ?? 1920),
    })) notice('Ajustes de salida y atajos guardados.');
  }
  async function toggleSchedule() {
    if (tool.enabled) return api('ads/stop');
    return api('ads/arm', { ...draft, minutes: Number(draft.minutes) });
  }
  async function testBinding(value) {
    if (!value) return notice('Elige un atajo antes de probarlo.', { type: 'warning' });
    if (await api('ads/press', { value })) notice('Atajo enviado: ' + value + '. Comprueba que TikTok LIVE Studio cambió de escena.');
  }
  async function refreshScenes() {
    const result = await api('ads/refresh-scenes');
    if (!result) return;
    if (!result.scenes) return notice('No se detectó TikTok LIVE Studio. Abre la app y vuelve a intentarlo.', { type: 'warning' });
    notice('Escenas actualizadas: ' + result.scenes + ' en total, ' + result.hotkeys + ' con atajo.');
  }
  async function upload(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    try {
      for (const file of files) {
        setUploading(file.name);
        const duration = await durationOf(file);
        const query = new URLSearchParams({ name: file.name, duration });
        const response = await fetch('/api/ads/upload?' + query, {
          method: 'POST', body: file, headers: { 'X-Studio': token, 'Content-Type': file.type || ({ mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg' }[file.name.split('.').pop().toLowerCase()] || 'application/octet-stream') },
        });
        if (!response.ok) throw new Error((await response.json()).error);
      }
    } catch (e) { notice(e.message, { type: 'error' }); }
    finally { setUploading(''); }
  }
  const locked = tool.enabled || tool.testing || Boolean(uploading);
  const status = tool.current && (tool.playback === 'blocked'
    ? 'La fuente requiere permiso para reproducir audio automáticamente.'
    : (tool.playback === 'playing' ? 'Reproduciendo · ' : 'Esperando al reproductor · ') + tool.current.name);
  return <section className="ads-editor editor-workspace">
    <ModuleHeader module="ads" guide="ads-header" title="Cola de anuncios" subtitle="Reproduce una cola de videos en una escena aparte y vuelve a tu escena habitual."
      compatibility={false}
      actions={<>
        <Badge className={dirty ? 'warn' : 'success'}>{dirty ? 'Cambios pendientes' : 'Guardado'}</Badge>
        <ModulePlatformCompatibility module="ads"/>
        <ModuleTourButton module="ads"/>
        <OutputLinks url={new URL(tool.url, base).href} notice={notice} message="Enlace de la cola de anuncios copiado." fallback="Enlace de la cola de anuncios" copyLabel="Copiar salida" openLabel="Abrir salida" iconSize={15} size="sm"/>
      </>}/>
    <div className="editor-workspace-grid ads-columns">
      <Card className="ads-panel ads-settings editor-workspace-settings">
        <ModuleIntro title="Cola de anuncios" description="Prepara los videos, el ritmo de las tandas y las escenas que cambian al empezar y terminar." data-guide="ads-activation">
          <Button size="sm" disabled={Boolean(uploading) || !tool.videos.length || (tool.testing && !tool.enabled)} onClick={toggleSchedule}>
            {tool.enabled ? 'Detener programación' : 'Iniciar programación'}
          </Button>
        </ModuleIntro>
        {tool.enabled && tool.nextAt > 0 && <p className="ads-next-run" role="status">Próxima tanda · {new Date(tool.nextAt).toLocaleTimeString()}</p>}
        <EditorTabs label="Ajustes de la cola de anuncios" value={tab} onChange={setTab} tabs={[
          {
            id: 'videos',
            label: 'Videos',
            icon: Film,
            panelProps: { 'data-guide': 'ads-videos' },
            content: <div className="settings-tab">
              <SettingsSection title="Videos en cola" meta={tool.videos.length ? `${tool.videos.length} ${tool.videos.length === 1 ? 'video' : 'videos'}` : undefined}>
                <div className="ads-heading">
                  <p className="help">Añade videos MP4, WebM u Ogg, ordénalos y elimina los que ya no quieras. La cola los reproduce en orden o en aleatorio.</p>
                  <Button disabled={locked} onClick={() => fileInput.current.click()}>Añadir videos</Button>
                  <input ref={fileInput} hidden type="file" accept="video/mp4,video/webm,video/ogg" multiple onChange={upload}/>
                </div>
                {uploading && <p role="status">Importando {uploading}…</p>}
                {tool.videos.length ? <>
                  <div className="ads-list-tools">
                    <label className="ads-check"><input type="checkbox" aria-label="Seleccionar todos los videos" checked={allSelected} disabled={locked} onChange={toggleAll}/>
                      {selected.size ? selected.size + ' seleccionados' : 'Seleccionar todo'}</label>
                    <Button variant="destructive" size="sm" disabled={locked || !selected.size} onClick={() => setRemoving({ ids: [...selected], count: selected.size })}>
                      <Trash2 size={15}/>Eliminar{selected.size ? ' (' + selected.size + ')' : ''}
                    </Button>
                  </div>
                  <div className="ads-video-list">
                    <ol>{tool.videos.map((v, i) => <li key={v.id} className={selected.has(v.id) ? 'is-selected' : undefined}>
                      <div className="ads-video-pick">
                        <input type="checkbox" aria-label={'Seleccionar ' + v.name} checked={selected.has(v.id)} disabled={locked} onChange={() => toggleSelected(v.id)}/>
                        <div className="ads-file"><strong>{v.name}</strong><small>{v.duration.toLocaleString('es', { maximumFractionDigits: 2 })} s</small></div>
                      </div>
                      <div className="actions">{[['up', 'Subir', ArrowUp, !i], ['down', 'Bajar', ArrowDown, i === tool.videos.length - 1]].map(([operation, label, Icon, limit]) =>
                        <Button key={operation} variant="ghost" size="icon" disabled={locked || limit} aria-label={label + ' ' + v.name} title={label + ' ' + v.name} onClick={() => api('ads/edit', { id: v.id, operation })}><Icon size={14}/></Button>)}
                        <Button variant="ghost" size="icon" disabled={locked} aria-label={'Eliminar ' + v.name} title={'Eliminar ' + v.name} onClick={() => setRemoving({ ids: [v.id], count: 1, name: v.name })}><Trash2 size={14}/></Button></div>
                    </li>)}</ol>
                  </div>
                </> : <p className="help">Selecciona videos MP4, WebM u Ogg de tu equipo.</p>}
              </SettingsSection>
            </div>,
          },
          {
            id: 'schedule',
            label: 'Programación',
            icon: Clock,
            triggerProps: { 'data-guide': 'ads-schedule' },
            content: <div className="settings-tab">
              <fieldset disabled={locked}>
                <SettingsSection title="Tiempo y tamaño de la salida">
                  <div className="field-stack">
                    <Field label="Intervalo" hint="Minutos entre cada tanda; mínimo 0,01.">{id => <Input id={id} type="number" min="0.01" step="any" value={draft.minutes} onChange={e => update('minutes', e.target.value)}/>}</Field>
                    <Field label="Relación de aspecto">{id => <Select id={id} value={outputRatio} onChange={e => applyRatio(e.target.value)}>
                      {outputRatios.map(([name]) => <option key={name} value={name}>{name}</option>)}
                      <option value="custom">Personalizado</option>
                    </Select>}</Field>
                    <Field label="Tamaño de salida" hint="Ancho y alto en píxeles, de 240 a 7680. Configura la fuente de navegador de TikTok LIVE Studio con este mismo tamaño.">{id =>
                      <div className="ads-output-size">
                        <Input id={id} type="number" min="240" max="7680" step="2" aria-label="Ancho de salida" value={draft.outputWidth ?? 1080} onChange={e => update('outputWidth', e.target.value)}/>
                        <span>×</span>
                        <Input type="number" min="240" max="7680" step="2" aria-label="Alto de salida" value={draft.outputHeight ?? 1920} onChange={e => update('outputHeight', e.target.value)}/>
                      </div>}</Field>
                  </div>
                </SettingsSection>
                <SettingsSection title="Escenas de TikTok LIVE Studio">
                  <div className="actions">
                    <Button variant="outline" size="sm" onClick={refreshScenes}><RefreshCw size={15}/>Actualizar escenas</Button>
                  </div>
                  <div className="field-stack">
                    <BindingField label="Al empezar los anuncios, cambiar a" help="Es la escena donde colocaste la salida de anuncios en TikTok LIVE Studio."
                      value={draft.adsKey} change={v => update('adsKey', v)} scenes={tool.scenes} disabled={locked}
                      onTest={() => testBinding(draft.adsKey)}/>
                    <BindingField label="Al terminar, volver a" help="La escena que quieres recuperar cuando acabe la tanda de anuncios."
                      value={draft.homeKey} change={v => update('homeKey', v)} scenes={tool.scenes} disabled={locked}
                      onTest={() => testBinding(draft.homeKey)}/>
                  </div>
                  <p className="help">Los atajos se envían al sistema y deben coincidir con los que configuraste en TikTok LIVE Studio (Ajustes › Atajos). Usa «Probar atajo» para comprobarlo.</p>
                </SettingsSection>
                <SettingsSection title="Orden de reproducción">
                  <SwitchList>
                    <ToggleRow label="Orden aleatorio" description="Reproduce los videos en un orden distinto en cada tanda." checked={Boolean(draft.shuffle)} onCheckedChange={value => update('shuffle', value)}/>
                  </SwitchList>
                </SettingsSection>
                <div className="ads-save-row">
                  <Button variant="outline" size="sm" onClick={saveSettings}>Guardar ajustes</Button>
                </div>
              </fieldset>
            </div>,
          },
        ]}/>
      </Card>
      <div className="ads-monitor editor-workspace-monitor">
        <Card className="ads-output-card" data-guide="ads-output">
          <div className="ads-output-links">
            <div><h2>Salida del directo</h2><p className="help">Añade el enlace como fuente de navegador en la escena de anuncios y habilita su audio.</p></div>
            <Badge className={outputConnected ? 'success' : ''}>{outputConnected ? 'Fuente conectada' : 'Sin fuente conectada'}</Badge>
          </div>
          <div className="ads-output-test">
            <p className="help">Reproduce toda la cola una vez con audio, sin cambiar de escena. Si no hay una fuente conectada, se abrirá la salida en tu navegador predeterminado.</p>
            <Button size="sm" disabled={!tool.testing && (!tool.videos.length || Boolean(uploading) || Boolean(tool.current))}
              onClick={testOutput}>
              {tool.testing ? <Square size={14}/> : <Play size={14}/>}
              {tool.testing ? 'Detener prueba' : 'Probar salida'}
            </Button>
          </div>
          {status && <p className="ads-output-status" role="status">{status}</p>}
          {tool.error && <p className="ads-output-status" role="alert">{tool.error}</p>}
          <dl className="ads-output-facts">
            <div><dt>Videos en cola</dt><dd>{tool.videos.length}</dd></div>
            <div><dt>Programación</dt><dd>{tool.enabled ? 'Activa' : 'Detenida'}</dd></div>
            <div><dt>Intervalo</dt><dd>{draft.minutes} min</dd></div>
            <div><dt>Tamaño</dt><dd>{draft.outputWidth ?? 1080} × {draft.outputHeight ?? 1920}</dd></div>
          </dl>
        </Card>
      </div>
    </div>
    <Dialog open={Boolean(removing)} onClose={() => setRemoving(null)} className="ads-confirm" backdropClassName="ads-confirm-backdrop" aria-labelledby="ads-confirm-title">
      <h2 id="ads-confirm-title">{removing?.count === 1 ? 'Eliminar video' : 'Eliminar videos'}</h2>
      <p>{removing?.count === 1
        ? 'El video «' + (removing?.name || 'seleccionado') + '» se borrará de la cola y del equipo. Esta acción no se puede deshacer.'
        : 'Se borrarán ' + (removing?.count || 0) + ' videos de la cola y del equipo. Esta acción no se puede deshacer.'}</p>
      <div className="actions">
        <Button variant="outline" onClick={() => setRemoving(null)}>Cancelar</Button>
        <Button variant="destructive" disabled={locked} onClick={confirmRemove}>Eliminar {removing?.count === 1 ? 'video' : 'videos'}</Button>
      </div>
    </Dialog>
  </section>;
}

function AdVideo({ clip }) {
  const ref = useRef(null);
  const [blocked, setBlocked] = useState(false);
  const report = (event, reason) => fetch('/api/ads/playback?event=' + event + (reason ? '&reason=' + reason : ''), { method: 'POST', headers: { 'X-Ad-Ticket': clip.ticket } }).catch(() => {});
  function mediaError(video, fallback) {
    const code = video.error?.code;
    if (code !== 1) report('error', ({ 2: 'network', 3: 'decode', 4: 'format' })[code] || fallback);
  }
  function play() {
    const video = ref.current;
    video.play().catch(e => {
      if (ref.current !== video || e.name === 'AbortError') return;
      if (e.name === 'NotAllowedError') {
        setBlocked(true);
        report('blocked');
      } else {
        mediaError(video, e.name === 'NotSupportedError' ? 'format' : undefined);
      }
    });
  }
  useEffect(() => {
    setBlocked(false);
    ref.current?.load();
    play();
  }, [clip.ticket]);
  return <><video ref={ref} playsInline src={'/ad-videos/' + clip.id}
    onPlaying={() => { setBlocked(false); report('playing'); }}
    onEnded={() => report('ended')} onError={e => mediaError(e.currentTarget)}/>
    {blocked && <button className="ads-enable-audio" onClick={play}>Reproducir con audio</button>}</>;
}

export function AdsOutput() {
  const { state } = useStudio('ads');
  const ads = state?.tools.ads;
  const clip = ads?.current;
  const width = Number(ads?.width) || 1080;
  const height = Number(ads?.height) || 1920;
  useEffect(() => {
    document.documentElement.classList.add('ads-output');
    return () => document.documentElement.classList.remove('ads-output');
  }, []);
  return clip ? <div className="ads-output-stage" style={{
    width: `min(100vw, ${(width / height * 100).toFixed(4)}vh)`,
    aspectRatio: `${width} / ${height}`,
  }}>
    <AdVideo clip={clip}/>
  </div> : null;
}

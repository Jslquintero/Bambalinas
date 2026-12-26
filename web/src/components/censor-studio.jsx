import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Image as ImageIcon, Keyboard, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Select } from './ui';
import { FilePicker } from './ui/file-picker';
import { ColorField, Field, ModuleIntro, RangeField, SettingsSection, ToggleRow } from './fields';
import { EditorTabs } from './editor-tabs';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { OutputLinks } from './output-controls';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { useSettingsAutosave } from '../hooks/use-settings-autosave';
import { useStudio } from '../hooks/use-studio';
import { censorImageFits, censorModes, censorOutputPath, defaultCensor } from '../../../modules/censor/config';
import { sceneKeys } from '../../../shared/scene-keys';
import './censor.css';

const modifierOrder = ['Ctrl', 'Alt', 'Shift'];
const acceptedTypes = /^image\/(png|jpeg|webp|gif|svg\+xml)$/i;
const maxImageBytes = 10 * 1024 * 1024;

function splitShortcut(value) {
  const parts = String(value || '').split('+').map(part => part.trim()).filter(Boolean);
  return { key: parts.length ? parts[parts.length - 1] : '', mods: parts.slice(0, -1) };
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer ' + file.name));
    reader.readAsDataURL(file);
  });
}

function safeColor(value) {
  return typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value) ? value : defaultCensor.color;
}

function rgb(hex) {
  const color = safeColor(hex).slice(1);
  return [0, 2, 4].map(index => parseInt(color.slice(index, index + 2), 16));
}

function rgba(hex, alpha) {
  const [red, green, blue] = rgb(hex);
  return `rgba(${red}, ${green}, ${blue}, ${Math.max(0, Math.min(1, alpha))})`;
}

function shade(hex, amount) {
  const [red, green, blue] = rgb(hex).map(value =>
    Math.round(amount >= 0 ? value + (255 - value) * amount : value * (1 + amount)));
  return `rgb(${red}, ${green}, ${blue})`;
}

function mosaicPattern(color) {
  const grid = 14;
  let rects = '';
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const noise = Math.sin((x + 1) * 12.9898 + (y + 3) * 78.233) * 43758.5453;
      const random = noise - Math.floor(noise);
      const amount = (random - 0.5) * 0.62;
      const [red, green, blue] = rgb(color).map(value =>
        Math.round(amount >= 0 ? value + (255 - value) * amount : value * (1 + amount)));
      rects += `<rect x="${x}" y="${y}" width="1.03" height="1.03" fill="rgb(${red},${green},${blue})"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid} ${grid}" preserveAspectRatio="none">${rects}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function coverStyle(config, mode) {
  const value = { ...defaultCensor, ...config };
  const color = safeColor(value.color);
  const opacity = Math.max(50, Math.min(100, Number(value.opacity) || defaultCensor.opacity)) / 100;
  const intensity = Math.max(4, Math.min(80, Number(value.intensity) || defaultCensor.intensity));
  // El mosaico y el desenfoque siempre dejan ver algo del juego de fondo.
  const translucent = mode === 'blur' || mode === 'mosaic';
  const effectiveOpacity = translucent ? Math.min(0.72, opacity * 0.75) : opacity;
  const style = {
    '--censor-color': color,
    '--censor-bg': rgba(color, 1),
    '--censor-opacity': String(effectiveOpacity),
    '--censor-intensity': intensity + 'px',
    '--censor-blob-light': shade(color, 0.34),
    '--censor-blob-dark': shade(color, -0.32),
    '--censor-fit': value.imageFit === 'contain' ? 'contain' : 'cover',
  };
  if (mode === 'mosaic') style['--censor-pattern'] = mosaicPattern(color);
  return style;
}

function modeOf(config) {
  return censorModes.some(([id]) => id === config?.mode) ? config.mode : defaultCensor.mode;
}

export function CensorCover({ config, className = '' }) {
  const value = { ...defaultCensor, ...config };
  const mode = modeOf(value);
  return <div className={`censor-cover mode-${mode} ${className}`.trim()} style={coverStyle(value, mode)} data-mode={mode}>
    {mode === 'image' && value.image
      ? <img className="censor-cover-image" src={value.image} alt="" draggable={false}/>
      : mode === 'image' ? null : <span className="censor-cover-texture" aria-hidden="true"/>}
  </div>;
}

function CensorPreview({ config }) {
  return <div className="censor-preview-stage" aria-label="Vista previa de la censura">
    <div className="censor-preview-game" aria-hidden="true">
      <span className="censor-preview-hud">PARTIDA EN DIRECTO</span>
      <span className="censor-preview-shape one"/>
      <span className="censor-preview-shape two"/>
      <span className="censor-preview-shape three"/>
      <span className="censor-preview-caption">Juego en directo</span>
    </div>
    <CensorCover config={config}/>
    <span className="censor-preview-tag">Así se verá al censurar</span>
  </div>;
}

function settingsStatus({ dirty, saving, error }) {
  if (error) return { state: 'error', label: 'Error al guardar', tone: 'warn' };
  if (saving) return { state: 'saving', label: 'Guardando…', tone: 'warn' };
  if (dirty) return { state: 'dirty', label: 'Cambios pendientes', tone: 'warn' };
  return { state: 'saved', label: 'Guardado', tone: 'success' };
}

export function CensorStudio({ tool, api, notice, online }) {
  const outputOrigin = useOutputOrigin();
  const saveApi = useCallback((action, body, options) => api(action, body, options), [api]);
  const { settings, update, dirty, saving, error } = useSettingsAutosave(tool.config ?? defaultCensor, saveApi, online, { action: 'censor/save' });
  const hotkey = settings.hotkey ?? '';
  const parsed = splitShortcut(hotkey);
  const [mods, setMods] = useState(parsed.mods);
  const [key, setKey] = useState(parsed.key);
  const [uploading, setUploading] = useState(false);
  const [tab, setTab] = useState('cover');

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

  const status = tool.hotkeyStatus ?? 'disabled';
  const statusLabel = status === 'active' ? 'Atajo global activo'
    : status === 'starting' ? 'Registrando atajo…'
      : status === 'error' ? (tool.hotkeyError || 'No se pudo registrar el atajo global.')
        : status === 'unsupported' ? (tool.hotkeyError || 'Los atajos globales solo están disponibles en Windows.')
          : 'El atajo global está desactivado.';
  const statusTone = status === 'active' ? 'is-active' : status === 'error' || status === 'unsupported' ? 'is-error' : '';
  const valid = Boolean(key && mods.length);
  const active = Boolean(tool.active);
  const mode = modeOf(settings);
  const modeLabel = censorModes.find(([id]) => id === mode)?.[1] ?? 'Censura';
  const url = new URL(censorOutputPath, outputOrigin).href;
  const saveStatus = settingsStatus({ dirty, saving, error });

  const toggle = async () => {
    if (!online) return;
    const next = !active;
    const result = await api('censor/active', { active: next });
    if (result) notice(next ? 'Censura activada en la salida.' : 'Censura retirada de la salida.', { type: 'info' });
  };

  const retry = async () => {
    if (await api('censor/save', settings)) notice('Atajo de censura actualizado.', { type: 'info' });
  };

  const uploadImage = async file => {
    if (!file || !online) return;
    if (!acceptedTypes.test(file.type) || file.size > maxImageBytes) {
      notice('Elige una imagen PNG, JPG, WebP, GIF o SVG de hasta 10 MB.', { type: 'warning' });
      return;
    }
    setUploading(true);
    try {
      const data = await readAsDataUrl(file);
      const result = await api('censor/upload', { data }, { throwOnError: true });
      if (!result?.image) throw new Error('No se pudo guardar la imagen.');
      update('image', result.image);
      update('mode', 'image');
      notice('Imagen de censura cargada.');
    } catch (cause) {
      notice(cause?.message || 'No se pudo subir la imagen.', { type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const removeImage = () => {
    update('image', '');
    notice('Imagen de censura quitada.', { type: 'info' });
  };

  const intensityLabel = mode === 'mosaic' ? 'Tamaño de bloques' : mode === 'blur' ? 'Radio de desenfoque' : 'Escala del vidrio';
  const intensityHint = mode === 'mosaic'
    ? 'Tamaño de cada bloque de píxeles.'
    : mode === 'blur'
      ? 'Intensidad del desenfoque.'
      : 'Tamaño del patrón del vidrio esmerilado.';

  return <div className="censor-studio editor-workspace">
    <ModuleHeader module="censor" guide="censor-header" title="Censura rápida"
      subtitle="Cubre el directo al instante con un atajo global. Coloca la salida por encima del juego en OBS o TikTok LIVE Studio."
      actions={<>
        <Badge className={saveStatus.tone} role="status">{saveStatus.label}</Badge>
        <ModuleTourButton module="censor"/>
        <OutputLinks notice={notice} url={url} message="Enlace de Censura rápida copiado." iconSize={15} size="sm"/>
      </>}/>
    <div className="censor-grid">
      <Card className="censor-panel censor-settings">
        <ModuleIntro title="Censura rápida" description="Elige cómo cubrir el directo y con qué atajo activarlo." data-guide="censor-activation">
          <ToggleRow label="Censura activa" description={active ? 'La salida está cubierta ahora mismo.' : 'Cubre la salida al instante sin usar el teclado.'}
            checked={active} disabled={!online} onCheckedChange={checked => { if (checked !== active) void toggle(); }}/>
        </ModuleIntro>
        <EditorTabs value={tab} onChange={setTab} label="Ajustes de Censura rápida" tabs={[
          {
            id: 'cover',
            label: 'Cubierta',
            icon: EyeOff,
            content: <div className="settings-tab" data-guide="censor-mode">
              <SettingsSection title="Tipo de censura">
                <div className="censor-mode-grid" role="group" aria-label="Tipo de censura">
                  {censorModes.map(([id, label]) => <button key={id} type="button" className={settings.mode === id ? 'is-active' : ''}
                    aria-pressed={settings.mode === id} disabled={!online} onClick={() => update('mode', id)}>{label}</button>)}
                </div>
                {(mode === 'frosted' || mode === 'blur' || mode === 'mosaic') &&
                  <RangeField label={intensityLabel} hint={intensityHint} min={4} max={80}
                    value={Number(settings.intensity) || defaultCensor.intensity}
                    display={value => value + ' px'} disabled={!online}
                    onChange={value => update('intensity', value)}/>}
                {(mode === 'blur' || mode === 'mosaic') && <p className="censor-note"><EyeOff size={13}/>{mode === 'mosaic'
                  ? 'Los bloques de píxeles son translúcidos para que se siga intuyendo el juego en movimiento. Ajusta la opacidad para dejar ver más o menos.'
                  : 'El desenfoque gaussiano es translúcido para que se siga intuyendo el juego en movimiento. Ajusta la opacidad para dejar ver más o menos.'}</p>}
              </SettingsSection>
              <SettingsSection title="Color" className="censor-color-section">
                <div className="color-field-grid">
                  <ColorField label="Cubierta" value={safeColor(settings.color)} disabled={!online}
                    onChange={value => update('color', value)}/>
                </div>
              </SettingsSection>
              <SettingsSection title="Ajustes de la cubierta">
                <RangeField label="Opacidad" hint="50 deja ver más el juego; 100 cubre por completo." min={50} max={100}
                  value={Number(settings.opacity) || defaultCensor.opacity}
                  display={value => value + ' %'} disabled={!online}
                  onChange={value => update('opacity', value)}/>
              </SettingsSection>
              {mode === 'image' && <SettingsSection title="Imagen de censura" className="censor-image-box" meta="PNG, JPG, WebP, GIF o SVG · hasta 10 MB">
                <div className="censor-image-preview">
                  {settings.image ? <img src={settings.image} alt="Imagen de censura"/> : <span>Sin imagen seleccionada</span>}
                </div>
                <div className="censor-image-actions">
                  <FilePicker label={uploading ? 'Subiendo…' : settings.image ? 'Cambiar imagen' : 'Subir imagen'} inputLabel="Seleccionar imagen de censura"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg"
                    disabled={!online || uploading} onFile={uploadImage}/>
                  {settings.image && <Button variant="ghost" size="sm" disabled={!online || uploading} onClick={removeImage}><Trash2 size={14}/>Quitar imagen</Button>}
                </div>
                <Field label="Ajuste de la imagen" hint="Cómo se adapta la imagen al tamaño de la salida.">{id =>
                  <Select id={id} value={settings.imageFit === 'contain' ? 'contain' : 'cover'} disabled={!online}
                    onChange={event => update('imageFit', event.target.value)}>
                    {censorImageFits.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </Select>}</Field>
                {!settings.image && <p className="censor-hotkey-warning" role="status">Sube una imagen o la salida usará el color de fondo.</p>}
              </SettingsSection>}
            </div>
          },
          {
            id: 'hotkey',
            label: 'Atajo',
            icon: Keyboard,
            content: <div className="settings-tab" data-guide="censor-hotkey">
              <SettingsSection title="Atajo global" meta={hotkey || 'Sin atajo'}>
                <Field label="Combinación de teclas" hint="Elige al menos Ctrl, Alt o Shift y una tecla para que el atajo funcione.">{id =>
                  <div className="censor-key-picker" role="group" aria-label="Combinación de teclas del atajo de censura">
                    {modifierOrder.map(mod => <button key={mod} type="button" aria-pressed={mods.includes(mod)}
                      disabled={!online}
                      onClick={() => commit(mods.includes(mod) ? mods.filter(item => item !== mod) : [...mods, mod], key)}>{mod}</button>)}
                    <Select id={id} aria-label="Tecla del atajo de censura" value={sceneKeys.includes(key) ? key : ''} disabled={!online}
                      onChange={event => commit(mods, event.target.value)}>
                      <option value="">Elegir tecla</option>
                      {key && !sceneKeys.includes(key) && <option value={key}>{key}</option>}
                      {sceneKeys.map(option => <option key={option} value={option}>{option}</option>)}
                    </Select>
                  </div>}</Field>
                <p className={'censor-hotkey-status ' + statusTone} role="status">{statusLabel}</p>
                {!valid && <p className="censor-hotkey-warning" role="alert">Elige al menos Ctrl, Alt o Shift y una tecla para que el atajo funcione.</p>}
                {status === 'error' && <Button size="sm" variant="outline" disabled={!online} onClick={retry}>Volver a registrar</Button>}
                <p className="censor-note"><Keyboard size={13}/>El atajo se captura en todo Windows: evita combinaciones que uses al escribir o jugar. Coloca esta misma fuente de navegador en OBS o TikTok LIVE Studio, por encima del juego; cuando la censura está oculta es transparente.</p>
              </SettingsSection>
            </div>
          },
        ]}/>
        {error && <p className="help is-error" role="alert">{error}</p>}
      </Card>
      <Card className="censor-panel censor-preview-card" data-guide="censor-preview">
        <div className="censor-section-head">
          <div>
            <h2>Vista previa</h2>
            <p className="help">Así se verá la salida sobre el juego al activar la censura.</p>
          </div>
          <Badge>{modeLabel}</Badge>
        </div>
        <CensorPreview config={settings}/>
        <div className="censor-preview-meta">
          <span><ImageIcon size={13}/>{modeLabel}</span>
          <span><Eye size={13}/>{active ? 'Censura visible en la salida' : 'Censura oculta en la salida'}</span>
          <span><Keyboard size={13}/>{hotkey || 'Sin atajo'}</span>
        </div>
        <div className="censor-preview-actions">
          <Button disabled={!online} variant={active ? 'outline' : 'default'} onClick={toggle}>
            {active ? <Eye size={15}/> : <EyeOff size={15}/>}{active ? 'Quitar censura' : 'Censurar ahora'}
          </Button>
        </div>
        <p className="censor-note">La salida ocupa toda la pantalla y no bloquea clics. Cuando la censura está oculta no dibuja nada.</p>
      </Card>
    </div>
  </div>;
}

export function CensorOutput() {
  const { state } = useStudio('censor');
  useEffect(() => {
    document.documentElement.classList.add('layout-output', 'censor-output-page');
    return () => document.documentElement.classList.remove('layout-output', 'censor-output-page');
  }, []);
  const tool = state?.tools?.censor;
  if (!tool?.active) return null;
  return <div className="censor-output-layer" data-active="true">
    <CensorCover config={tool.config}/>
  </div>;
}

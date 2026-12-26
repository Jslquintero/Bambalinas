import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Code2, Palette, Ruler, Type } from 'lucide-react';
import { boardStyle } from '../lib/widget-css';
import { useStudio } from '../hooks/use-studio';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { useActivePlatforms } from '../hooks/use-active-platforms';
import { validateThemeCSS } from '../../../shared/custom-themes';
import {
  defaultViewerCounter,
  validateViewerCounter,
  viewerCounterAnimations,
  viewerCounterDirections,
  viewerCounterOutputPath,
  viewerCounterPlatformColors,
  viewerCounterPlatformNames,
  viewerCounterPlatforms,
  viewerCounterPositions,
} from '../../../modules/viewer-counter/config';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { OutputLinks } from './output-controls';
import { EditorViewSwitch } from './editor-view-switch';
import { EditorTabs } from './editor-tabs';
import { AutoFitPreview } from './auto-fit-preview';
import { WidgetCssEditor } from './css-reference';
import { Field, NumberSettings, OverlayColors, Toggle } from './fields';
import { TextEffectSettings } from './text-effects';
import { SocialPlatformIcon } from './social-icons';
import { NotificationFontResource, NotificationFonts, googleFontOptions, notificationFontStack, systemFonts } from './notification-fonts';
import { useViewerDemo, viewerCounterSample, ViewerCount } from './viewer-counter-motion';
import { Card, Select } from './ui';
import boardCSS from './viewer-counter.css?raw';
import effectsCSS from './text-effects.css?raw';
import './editor-workspace.css';
import './viewer-counter.css';

const storage = {
  key: 'live-studio.viewer-counter.pending.v1',
  validate: validateViewerCounter,
  migrate: validateViewerCounter,
  action: 'viewer-counter/save',
};

const platformNames = viewerCounterPlatformNames;
const positionIcons = { top: '↑', bottom: '↓', left: '←', right: '→' };
const animationIcons = { none: '—', count: '123', pop: '↑', odometer: '⟳', flip: '⇅', slide: '↘' };

function resolveViewerCounts(viewersByPlatform, platforms, { preview = false } = {}) {
  return (platforms || ['tiktok']).map(id => {
    const real = Number(viewersByPlatform?.[id]) || 0;
    return { id, count: real > 0 ? real : (preview ? viewerCounterSample([id])[0]?.count || 0 : 0) };
  });
}

function counterStyle(config) {
  const merge = { ...defaultViewerCounter, ...config };
  const base = boardStyle('viewer-counter', merge);
  return {
    ...base,
    '--viewer-counter-icon-size': merge.iconSize + 'px',
    '--viewer-counter-weight': String(merge.fontWeight || '700'),
    '--viewer-counter-font': notificationFontStack(merge.fontFamily),
    '--viewer-counter-gap': merge.gap + 'px',
    '--viewer-counter-font-size': merge.fontSize + 'px',
    '--viewer-counter-item-gap': merge.itemGap + 'px',
    '--viewer-counter-padding': merge.padding + 'px',
  };
}

function ViewerCounterCSSSurface({ css, children }) {
  const host = useRef(null);
  const [root, setRoot] = useState(null);
  useLayoutEffect(() => setRoot(host.current.shadowRoot || host.current.attachShadow({ mode: 'open' })), []);
  return <div className="viewer-counter-css-surface" ref={host}>
    {root && createPortal(<>
      <style>{boardCSS}</style>
      <style>{effectsCSS}</style>
      <style>{css}</style>
      {children}
    </>, root)}
  </div>;
}

export function ViewerCounterBoard(props) {
  const config = { ...defaultViewerCounter, ...props.config };
  let css = '';
  try { if (config.cssEnabled) css = validateThemeCSS(config.customCss); } catch {}
  const board = <ViewerCounterBoardContent {...props} config={config}/>;
  return css ? <ViewerCounterCSSSurface css={css}>{board}</ViewerCounterCSSSurface> : board;
}

function ViewerCounterBoardContent({ config, platforms = ['tiktok'], viewersByPlatform = {}, preview = false }) {
  const effectivePlatforms = Array.isArray(platforms) && platforms.length
    ? platforms.filter(id => viewerCounterPlatforms.includes(id))
    : ['tiktok'];
  const entries = resolveViewerCounts(viewersByPlatform, effectivePlatforms.length ? effectivePlatforms : ['tiktok'], { preview });
  const visible = config.enabled || preview;
  if (!visible) return null;
  return <section
    className={'viewer-counter-board viewer-counter-label-' + config.labelPosition + ' viewer-counter-dir-' + (config.direction || 'row') + (config.textShadow ? ' viewer-counter-shadow' : '') + (Number(config.opacity) <= 0 ? ' viewer-counter-flat' : '')}
    data-text-effect={config.textEffect || 'solid'}
    aria-label="Contador de espectadores"
    style={counterStyle(config)}>
    <NotificationFontResource family={config.fontFamily}/>
    {entries.map(entry => {
      // El icono lleva siempre el color real de su plataforma; el número usa
      // el color y el efecto configurados en Tipografía.
      const brand = viewerCounterPlatformColors[entry.id];
      return <div className="viewer-counter-item" key={entry.id} data-platform={entry.id}>
        <span className="viewer-counter-icon"
          style={brand ? { color: brand } : undefined}
          role="img" aria-label={platformNames[entry.id] || entry.id} title={platformNames[entry.id] || entry.id}
          data-platform={entry.id}>
          <SocialPlatformIcon platform={entry.id} size={config.iconSize}/>
        </span>
        <ViewerCount
          value={entry.count}
          animation={config.numberAnimation || 'pop'}
          className="viewer-counter-value sb-text-fx"
          title={'Espectadores en ' + (platformNames[entry.id] || entry.id)}/>
      </div>;
    })}
  </section>;
}

export function ViewerCounterOutput() {
  const { state, online } = useStudio('viewerCounter');
  const tool = state?.tools.viewerCounter;
  useEffect(() => {
    document.documentElement.classList.add('viewer-counter-output');
    document.documentElement.style.colorScheme = 'normal';
    return () => {
      document.documentElement.classList.remove('viewer-counter-output');
      document.documentElement.style.removeProperty('color-scheme');
    };
  }, []);
  const config = tool?.config ? { ...defaultViewerCounter, ...tool.config } : null;
  // Al abrir la salida se muestra el ejemplo animado (como Top likes cuando no
  // hay datos reales); si llegan espectadores reales, se muestran esos.
  const realByPlatform = tool?.viewersByPlatform || {};
  const hasReal = viewerCounterPlatforms.some(id => Number(realByPlatform[id]) > 0);
  const preview = !hasReal;
  const outputRows = useViewerDemo(preview, viewerCounterSample(tool?.platforms, config));
  const viewersByPlatform = preview
    ? Object.fromEntries(outputRows.map(row => [row.id, row.count]))
    : realByPlatform;
  if (!online || !tool || !config) return null;
  // La salida se coloca siempre en la esquina superior izquierda; la posición
  // guardada en configuraciones antiguas ya no se usa porque el editor no
  // ofrece ese control.
  return <div className="viewer-counter-stage top-left">
    <ViewerCounterBoard
      config={config}
      platforms={tool.platforms || ['tiktok']}
      viewersByPlatform={viewersByPlatform}
      preview={preview}/>
  </div>;
}

export function ViewerCounterStudio({ tool, fonts, api, notice, online, connected, twitchConnected = false, platforms: studioPlatforms }) {
  const activeContext = useActivePlatforms();
  const rawPlatforms = Array.isArray(studioPlatforms) && studioPlatforms.length ? studioPlatforms : activeContext;
  const platformKey = (Array.isArray(rawPlatforms) ? rawPlatforms : []).filter(id => id === 'tiktok' || id === 'twitch').join(',') || 'tiktok';
  const activePlatforms = useMemo(() => platformKey.split(','), [platformKey]);
  const outputOrigin = useOutputOrigin();
  const { config, setConfig, dirty, saving, error } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [mobileView, setMobileView] = useState('editor');
  const [tab, setTab] = useState('icon');
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const merged = { ...defaultViewerCounter, ...config };
  const selectedPlatforms = viewerCounterPlatforms.filter(id => merged.platforms?.includes?.(id));
  const visiblePlatforms = selectedPlatforms.length ? selectedPlatforms : ['tiktok'];
  const togglePlatform = id => setConfig(current => {
    const currentSelected = viewerCounterPlatforms.filter(entry => current.platforms?.includes?.(entry));
    const next = currentSelected.includes(id)
      ? currentSelected.filter(entry => entry !== id)
      : [...currentSelected, id];
    return { ...current, platforms: viewerCounterPlatforms.filter(entry => (next.length ? next : [id]).includes(entry)) };
  });
  const connections = activePlatforms
    .filter(id => id === 'tiktok' || id === 'twitch')
    .map(id => ({ id, name: platformNames[id], connected: id === 'twitch' ? Boolean(twitchConnected) : Boolean(connected) }));
  const anyConnected = connections.some(item => item.connected);
  const url = new URL(viewerCounterOutputPath, outputOrigin).href;
  const demo = Boolean(merged.previewInOutput);
  const realByPlatform = tool.viewersByPlatform || {};
  // Igual que Top likes: con «Ver ejemplo» la vista previa y las estadísticas
  // usan números de ejemplo animados; sin él, los datos reales del directo.
  const demoRows = useViewerDemo(demo, viewerCounterSample(visiblePlatforms, merged));
  const previewByPlatform = useMemo(
    () => Object.fromEntries(demoRows.map(row => [row.id, row.count])),
    [demoRows],
  );
  const vertical = merged.labelPosition === 'top' || merged.labelPosition === 'bottom';
  const perItem = vertical
    ? Math.max(merged.iconSize, merged.fontSize * 4)
    : merged.iconSize + merged.gap + merged.fontSize * 4;
  const column = merged.direction === 'column';
  const previewWidth = Math.max(240, (column ? perItem : perItem * visiblePlatforms.length + merged.itemGap * Math.max(0, visiblePlatforms.length - 1)) + merged.padding * 2);

  return <div className="viewer-counter-editor editor-workspace">
    <ModuleHeader module="viewerCounter" guide="viewerCounter-header"
      title="Contador de espectadores"
      subtitle="Muestra los iconos de tus plataformas con los espectadores del directo en tiempo real."
      connections={connections}
      statusText={anyConnected ? (tool.live ? 'En directo.' : 'Conectado; esperando datos del directo.') : 'Conecta TikTok o Twitch para recibir espectadores.'}
      actions={<>
        <ModuleTourButton module="viewerCounter"/>
        <OutputLinks notice={notice} url={url} message="Enlace del Contador de espectadores copiado." iconSize={15} size="sm"/>
      </>}/>

    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Diseño" monitorLabel="Vista previa y espectadores"/>

    <div className="editor-workspace-grid" data-view={mobileView}>
      <Card className="viewer-counter-settings editor-workspace-settings">
        <div className="viewer-counter-section" data-guide="viewerCounter-activation">
          <div className="viewer-counter-section-heading">
            <div>
              <h2>Contador</h2>
              <p className="help">Activa o desactiva el contador en el directo.</p>
            </div>
            <Toggle name="enabled" label="Mostrar en el directo" settings={merged} update={update}/>
          </div>
          <p className="help">Elige las plataformas que quieres ver en la fila del contador; cada una aparece con su icono y su número.</p>
        </div>

        <div className="viewer-counter-section" data-guide="viewerCounter-platforms">
          <div className="viewer-counter-section-heading">
            <div>
              <h3>Plataformas</h3>
              <p className="help">Elige qué plataformas integradas aparecen en la fila (TikTok y Twitch).</p>
            </div>
          </div>
          <div className="viewer-counter-platforms-grid" role="group" aria-label="Plataformas del contador">
            {viewerCounterPlatforms.map(id => {
              const active = visiblePlatforms.includes(id);
              return <button type="button" key={id}
                className={'viewer-counter-platform-option' + (active ? ' is-active' : '') + ' viewer-counter-platform-' + id}
                aria-pressed={active} title={active ? 'Quitar ' + platformNames[id] : 'Mostrar ' + platformNames[id]}
                onClick={() => togglePlatform(id)}>
                <span className="viewer-counter-platform-icon" aria-hidden="true"><SocialPlatformIcon platform={id} size={20}/></span>
                <span>{platformNames[id]}</span>
              </button>;
            })}
          </div>
        </div>

        <EditorTabs
          label="Ajustes del Contador de espectadores"
          value={tab}
          onChange={setTab}
          tabs={[
            {
              id: 'icon',
              label: 'Icono y número',
              icon: Ruler,
              content: <div className="viewer-counter-details-body" data-guide="viewerCounter-icon">
                <NumberSettings fields={[
                  ['iconSize', 'Tamaño del icono · px', 24, 400],
                  ['fontSize', 'Tamaño del número · px', 16, 200],
                ]} settings={merged} update={update} required/>
                <Field label="Disposición de los contadores">{id =>
                  <div id={id} className="viewer-counter-direction-grid" role="group" aria-label="Disposición de los contadores">
                    {viewerCounterDirections.map(([value, label]) => <button type="button" key={value}
                      className={'viewer-counter-position-option viewer-counter-direction-option viewer-counter-direction-' + value}
                      aria-pressed={(merged.direction || 'row') === value} onClick={() => update('direction', value)}>
                      <span className="viewer-counter-position-mini viewer-counter-direction-mini" aria-hidden="true">
                        {value === 'column' ? '↕' : '↔'}
                      </span>
                      <span>{label}</span>
                    </button>)}
                  </div>
                }</Field>
                <Field label="Posición del número respecto al icono">{id =>
                  <div id={id} className="viewer-counter-position-grid" role="group" aria-label="Posición del número respecto al icono">
                    {viewerCounterPositions.map(([value, label]) => <button type="button" key={value}
                      className={'viewer-counter-position-option viewer-counter-position-' + value}
                      aria-pressed={merged.labelPosition === value} onClick={() => update('labelPosition', value)}>
                      <span className="viewer-counter-position-mini" aria-hidden="true"><i/>{positionIcons[value]}</span>
                      <span>{label}</span>
                    </button>)}
                  </div>
                }</Field>
                <p className="help">El número en arriba/abajo se centra sobre o bajo el icono; a la izquierda/derecha queda a su lado.</p>
                <Field label="Animación al cambiar el número" hint="Se aplica cuando llega un número nuevo de espectadores.">{id =>
                  <div id={id} className="viewer-counter-animation-grid" role="group" aria-label="Animación al cambiar el número">
                    {viewerCounterAnimations.map(([value, label]) => <button type="button" key={value}
                      className={'viewer-counter-position-option viewer-counter-animation-option viewer-counter-animation-' + value}
                      aria-pressed={(merged.numberAnimation || 'pop') === value} onClick={() => update('numberAnimation', value)}>
                      <span className="viewer-counter-animation-mini" aria-hidden="true">{animationIcons[value]}</span>
                      <span>{label}</span>
                    </button>)}
                  </div>
                }</Field>
              </div>,
            },
            {
              id: 'text',
              label: 'Tipografía',
              icon: Type,
              content: <div className="viewer-counter-details-body" data-guide="viewerCounter-text">
                <div className="viewer-counter-grid">
                  <Field label="Tipografía">{id =>
                    <Select id={id} value={merged.fontFamily} onChange={event => update('fontFamily', event.target.value)}>
                      {[...systemFonts, ...googleFontOptions(fonts, merged.fontFamily)].map(([value, label]) =>
                        <option key={value} value={value}>{label}</option>)}
                    </Select>
                  }</Field>
                  <Field label="Grosor del número">{id =>
                    <Select id={id} value={merged.fontWeight} onChange={event => update('fontWeight', event.target.value)}>
                      <option value="400">Normal</option>
                      <option value="600">Seminegrita</option>
                      <option value="700">Negrita</option>
                      <option value="900">Muy gruesa</option>
                    </Select>
                  }</Field>
                  <Field label="Color del número">{id =>
                    <input id={id} type="color" value={merged.color} onChange={event => update('color', event.target.value)}/>
                  }</Field>
                </div>
                <div className="viewer-counter-toggles">
                  <Toggle name="textShadow" label="Sombra del número" settings={merged} update={update}/>
                </div>
                <NotificationFonts fonts={fonts} api={api} online={online} select={value => update('fontFamily', value)}/>
                <TextEffectSettings settings={merged} update={update} hint="Se aplica al número de espectadores."/>
              </div>,
            },
            {
              id: 'appearance',
              label: 'Apariencia',
              icon: Palette,
              content: <div className="viewer-counter-details-body viewer-counter-appearance" data-guide="viewerCounter-appearance">
                <div className="viewer-counter-colors-row">
                  <OverlayColors settings={merged} update={update}/>
                </div>
                <NumberSettings className="viewer-counter-style-row" fields={[
                  ['opacity', 'Opacidad fondo · %', 0, 100],
                  ['borderOpacity', 'Opacidad borde · %', 0, 100],
                  ['borderWidth', 'Grosor borde · px', 0, 12],
                  ['radius', 'Radio · px', 0, 120],
                  ['padding', 'Espaciado · px', 0, 80],
                  ['gap', 'Número-icono · px', 0, 200],
                  ['itemGap', 'Entre iconos · px', 0, 400],
                ]} settings={merged} update={update} required/>
              </div>,
            },
            {
              id: 'css',
              label: 'CSS',
              icon: Code2,
              content: <div className="viewer-counter-details-body" data-guide="viewerCounter-css">
                <p className="help">Se aplica en la vista previa y en la salida del directo.</p>
                <div className="viewer-counter-css-editor">
                  <WidgetCssEditor css={merged.customCss} change={value => update('customCss', value)}
                    enabled={merged.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
                    selector=".viewer-counter-board" properties={counterStyle(merged)}
                    selectors={['.viewer-counter-item', '.viewer-counter-icon', '.viewer-counter-value']}
                    widget="viewerCounter"
                    notice={notice}/>
                </div>
              </div>,
            },
          ]}/>

        <p role="status" className={'viewer-counter-status ' + (error ? 'error' : 'help')}>{error || (saving ? 'Guardando…' : dirty ? online ? 'Pendiente de autoguardado' : 'Pendiente de conexión' : 'Configuración guardada')}</p>
      </Card>

      <div className="viewer-counter-monitor editor-workspace-monitor">
        <Card className="viewer-counter-preview-card" data-guide="viewerCounter-preview">
          <div className="viewer-counter-panel-heading">
            <div>
              <h2>Vista previa</h2>
              <p className="help">Así se verá en el directo.</p>
            </div>
            <Toggle name="previewInOutput" label="Ver ejemplo" settings={merged} update={update}
              description="También se muestra en la salida hasta que llegue el primer dato real. Útil para colocar la fuente en tu programa de transmisión."/>
          </div>
          <AutoFitPreview width={Math.min(previewWidth, 900)} className="viewer-counter-preview">
            <ViewerCounterBoard
              key={demo ? 'demo' : 'live'}
              config={merged}
              platforms={visiblePlatforms}
              viewersByPlatform={demo ? previewByPlatform : realByPlatform}
              preview/>
          </AutoFitPreview>
          <div className="viewer-counter-preview-meta">
            <span className="help">{Number(merged.opacity) === 0 ? 'Fondo transparente: se verá el video detrás.' : 'La vista previa se ajusta al panel.'}</span>
          </div>
        </Card>

      </div>
    </div>
  </div>;
}

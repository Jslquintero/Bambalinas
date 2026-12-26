import { useOutputOrigin } from '../hooks/use-output-origin';
import { useState } from 'react';
import { boardStyle, resolveWidth } from '../lib/widget-css';
import { WidgetCssEditor } from './css-reference';
import { EditorTabs } from './editor-tabs';
import { AutoFitPreview } from './auto-fit-preview';
import { applySimpleWidgetTheme, widgetThemeAppearance } from '../../../shared/widget-themes';
import { Code2, Gift, Heart, Palette, RotateCcw, Sparkles, Type } from 'lucide-react';
import { downloadFile } from '../lib/download-file';
import { DownloadButton } from './ui/download-button';
import { OutputLinks } from './output-controls';
import { EditorViewSwitch } from './editor-view-switch';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { Badge, Button, Card, Input, Select } from './ui';
import { Field, ModuleIntro, OverlayColors, RangeField, SettingsSection, SwitchList, Toggle, WidthSetting } from './fields';
import { TextEffectSettings } from './text-effects';
import {
  defaultLikes,
  likesOutputPath,
  likesPresets,
  likesStyles,
} from '../../../modules/likes/config';
import {
  defaultGifters,
  giftersMetrics,
  giftersOutputPath,
  giftersPresets,
  giftersStyles,
} from '../../../modules/gifters/config';
import './editor-workspace.css';
import './ranking-editor.css';

const variants = {
  likes: {
    title: 'Top likes',
    subtitle: 'Muestra en el directo a quienes más likes han dado.',
    icon: Heart,
    outputPath: likesOutputPath,
    styles: likesStyles,
    presets: likesPresets,
    defaults: defaultLikes,
    metrics: null,
    effects: [
      ['animateNames', 'Movimiento suave en los nombres', 'Los nombres se mueven ligeramente dentro de su fila.'],
      ['pulseHearts', 'Corazones con latido', 'El corazón de cada fila late suavemente.'],
    ],
    connectedText: 'Recibiendo likes del LIVE.',
    offlineText: 'Conecta TikTok para recibir likes.',
    copyMessage: 'Enlace de Top likes copiado.',
    exportAction: 'likes/export',
    exportFile: 'scoreboard-likes.json',
    resetAction: 'likes/reset',
    resetNotice: 'Conteo de likes reiniciado.',
    eventLabel: 'like',
    eventPlural: 'likes',
    totalLabel: 'Añade la suma de likes recibidos al pie.',
  },
  gifters: {
    title: 'Top gifters',
    subtitle: 'Reconoce a quienes más regalan durante el directo.',
    icon: Gift,
    outputPath: giftersOutputPath,
    styles: giftersStyles,
    presets: giftersPresets,
    defaults: defaultGifters,
    metrics: giftersMetrics,
    effects: [
      ['animateNames', 'Movimiento suave en los nombres', 'Los nombres se mueven ligeramente dentro de su fila.'],
      ['pulseGifts', 'Regalos con movimiento', 'El icono de regalo de cada fila se mueve suavemente.'],
    ],
    connectedText: 'Recibiendo regalos del LIVE.',
    offlineText: 'Conecta TikTok para recibir regalos.',
    copyMessage: 'Enlace de Top gifters copiado.',
    exportAction: 'gifters/export',
    exportFile: 'scoreboard-gifters.json',
    resetAction: 'gifters/reset',
    resetNotice: 'Conteo de regalos reiniciado.',
    eventLabel: 'regalo',
    eventPlural: 'regalos',
    totalLabel: 'Añade el total de regalos o bits al pie.',
  },
};

const number = value => Number(value || 0).toLocaleString('es');

export function RankingEditor({
  variant,
  tool,
  api,
  notice,
  online,
  connected,
  connections,
  source,
  texts,
  config,
  setConfig,
  dirty,
  saving,
  error,
  stats,
  preview,
  previewWidth,
}) {
  const outputOrigin = useOutputOrigin();
  const meta = { ...variants[variant], ...texts };
  const [mobileView, setMobileView] = useState('editor');
  const [reset, setReset] = useState(false);
  const [tab, setTab] = useState('content');
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const url = new URL(meta.outputPath, outputOrigin).href;
  const defaults = { ...meta.defaults, ...config };
  const statusLabel = saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado';

  return <div className={`${variant}-editor editor-workspace ranking-editor`} style={{ '--ranking-accent': config.accent }}>
    <ModuleHeader module={variant} guide="ranking-header" title={meta.title} subtitle={meta.subtitle}
      connected={connected}
      connections={connections}
      statusText={connected ? meta.connectedText : meta.offlineText}
      compatibility={false}
      actions={<>
        <Badge className={dirty || saving ? 'warn' : 'success'}>{statusLabel}</Badge>
        <ModulePlatformCompatibility module={variant}/>
        <ModuleTourButton module={variant}/>
        <OutputLinks notice={notice} url={url} message={meta.copyMessage} iconSize={15} size="sm"/>
      </>}/>

    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Diseño" monitorLabel="Vista previa y conteo"/>

    <div className="editor-workspace-grid" data-view={mobileView}>
      <Card className={`${variant}-settings editor-workspace-settings ranking-settings`}>
        <ModuleIntro title="Clasificación" description="Elige cómo se ve el ranking en tu directo." data-guide="ranking-activation">
          <Toggle name="enabled" label="Mostrar en el directo" settings={defaults} update={update}/>
        </ModuleIntro>

        <EditorTabs
          label={`Ajustes de ${meta.title}`}
          value={tab}
          onChange={setTab}
          className="ranking-tabs"
          tabs={[
            {
              id: 'content',
              label: 'Contenido',
              icon: Type,
              content: <div className="settings-tab" data-guide="ranking-content">
                <SettingsSection title="Estilo visual" data-guide="ranking-style">
                  <div className="ranking-style-grid" role="group" aria-label="Estilo visual">
                    {meta.styles.map(([value, label]) => <button type="button" key={value} className="ranking-style-option"
                      aria-pressed={config.style === value} onClick={() => setConfig(current => {
                        const { width, fontSize, color, widthMode, widthPercent, ...preset } = meta.presets[value];
                        return { ...current, ...preset, style: value };
                      })}>
                      <span className={`ranking-style-mini ranking-style-mini-${value}`} aria-hidden="true"><i/><i/><i/></span>
                      <span>{label}</span>
                    </button>)}
                  </div>
                  <p className="help">Aplica un acabado distinto; después puedes ajustar colores y medidas.</p>
                </SettingsSection>

                <SettingsSection title="Textos y datos">
                  <div className="field-stack">
                    <Field label="Título">{id => <Input id={id} value={config.title} maxLength={80} onChange={event => update('title', event.target.value)}/>}</Field>
                    {meta.metrics && source !== 'twitch' && source !== 'both' && <Field label="Métrica">{id => <Select id={id} value={config.metric} onChange={event => update('metric', event.target.value)}>
                      {meta.metrics.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </Select>}</Field>}
                    {source === 'twitch' && <Field label="Métrica">{id => <Select id={id} value="bits" disabled>
                      <option value="bits">Bits enviados</option>
                    </Select>}</Field>}
                    {source === 'both' && <>
                      <Field label="Métrica">{id => <Select id={id} value="diamonds" disabled>
                        <option value="diamonds">Diamantes + bits</option>
                      </Select>}</Field>
                      <Field label="Valor de 1 bit" hint="En diamantes. Se usa para ordenar la tabla combinada.">{id => <Input id={id} type="number" min="0.1" max="100" step="0.1" value={config.bitsValue} onChange={event => update('bitsValue', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
                    </>}
                    <RangeField label="Usuarios visibles" min={1} max={20} value={Number(config.limit) || meta.defaults.limit} onChange={value => update('limit', value)}/>
                    {source && source !== 'both' && <p className="help">La plataforma se toma del selector superior de tu estudio.</p>}
                    {source === 'both' && <p className="help">El selector superior tiene TikTok y Twitch activos. El top ordena por ◆ diamantes + ✦ bits × valor de 1 bit; cada fila conserva la unidad original de su plataforma.</p>}
                  </div>
                </SettingsSection>

                <SettingsSection title="Elementos visibles">
                  <SwitchList>
                    <Toggle name="showTitle" label="Mostrar título" description="Muestra el título en la cabecera del ranking." settings={defaults} update={update}/>
                    <Toggle name="showTotal" label="Mostrar total recibido" description={meta.totalLabel} settings={config} update={update}/>
                    <Toggle name="flipHorizontal" label="Voltear horizontalmente" description="Invierte la disposición del widget sin reflejar el texto." settings={defaults} update={update}/>
                  </SwitchList>
                </SettingsSection>

                <SettingsSection title="Conteo">
                  <SwitchList>
                    <Toggle name="resetOnNewStream" label="Reiniciar en cada directo" settings={defaults} update={update}
                      description="El conteo empieza de cero al conectar un directo nuevo. El resultado anterior se conserva hasta entonces."/>
                  </SwitchList>
                </SettingsSection>
              </div>,
            },
            {
              id: 'style',
              label: 'Estilo',
              icon: Palette,
              content: <div className="settings-tab">
                <SettingsSection title="Color" data-guide="ranking-appearance">
                  <OverlayColors settings={config} update={update}/>
                </SettingsSection>

                <SettingsSection title="Medidas">
                  <div className="field-stack">
                    <WidthSetting settings={config} update={update}/>
                    <RangeField label="Tamaño del texto" hint="En píxeles." min={16} max={96} value={Number(config.fontSize) || meta.defaults.fontSize} onChange={value => update('fontSize', value)}/>
                    <RangeField label="Opacidad del fondo" hint="0 = fondo transparente; 100 = fondo sólido." min={0} max={100} value={Number(config.opacity) || 0} onChange={value => update('opacity', value)}/>
                    <RangeField label="Opacidad del borde" hint="0 = borde invisible." min={0} max={100} value={Number(config.borderOpacity) || 0} onChange={value => update('borderOpacity', value)}/>
                    <RangeField label="Bordes redondeados" hint="En píxeles." min={0} max={80} value={Number(config.radius) || 0} onChange={value => update('radius', value)}/>
                    <p className="help">Si no caben todas las filas, el texto se reduce automáticamente; el ancho se mantiene.</p>
                    <Button variant="outline" size="sm" onClick={() => setConfig(current => ({
                      ...current,
                      widthMode: 'px',
                      fontSize: Math.max(30, Number(current.fontSize) || 30),
                      width: Math.max(400, Number(current.width) || 400),
                      color: '#ffffff',
                    }))}>Mejorar lectura en móvil</Button>
                  </div>
                </SettingsSection>
              </div>,
            },
            {
              id: 'effects',
              label: 'Efectos',
              icon: Sparkles,
              content: <div className="settings-tab" data-guide="ranking-effects">
                <SettingsSection title="Efecto de texto">
                  <TextEffectSettings settings={defaults} update={update} hint="Se aplica a los nombres de la clasificación."/>
                </SettingsSection>
                <SettingsSection title="Movimiento">
                  <SwitchList>
                    {meta.effects.map(([name, label, description]) => <Toggle key={name} name={name} label={label} description={description} settings={defaults} update={update}/>)}
                  </SwitchList>
                </SettingsSection>
              </div>,
            },
            {
              id: 'css',
              label: 'CSS',
              icon: Code2,
              content: <div className={`settings-tab ranking-css-editor ${variant}-css-editor`}>
                <SettingsSection title="CSS personalizado">
                  <WidgetCssEditor css={config.customCss} change={value => update('customCss', value)}
                    enabled={config.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
                    selector={`.${variant}-board`} properties={boardStyle(variant, { ...config, width: resolveWidth(config) })}
                    selectors={['rank', 'portrait', 'avatar', 'crown', 'name', 'score', variant === 'likes' ? 'heart' : 'gift'].map(name => `.${variant}-${name}`).concat([`.${variant}-board > header`, `.${variant}-board > ol > li`, `.${variant}-board > footer`])}
                    extraVariables={['share', 'name-motion'].map(name => `--${variant}-${name}`)}
                    widget={variant} style={config.style} appearance={widgetThemeAppearance(variant, config)} notice={notice}
                    onImportTheme={theme => setConfig(current => applySimpleWidgetTheme(variant, current, theme))}/>
                </SettingsSection>
              </div>,
            },
          ]}
        />

        {error && <p role="alert" className="error ranking-status">{error}</p>}
      </Card>

      <div className={`${variant}-monitor editor-workspace-monitor ranking-monitor`}>
        <Card className="ranking-preview-card" data-guide="ranking-preview">
          <div className="ranking-panel-heading">
            <div>
              <h2>Vista previa</h2>
              <p className="help">Así se verá en el directo.</p>
            </div>
            <Toggle name="previewInOutput" label="Ver ejemplo" settings={config} update={update}
              description="También se muestra en la salida hasta que llegue el primer dato real. Útil para colocar la fuente en tu programa de transmisión."/>
          </div>
          <AutoFitPreview width={Number(previewWidth) || Number(config.width) || 420}
            className={`${variant}-preview ranking-preview`}>
            {preview}
          </AutoFitPreview>
          <div className="ranking-preview-meta">
            <span className="help">{connected ? 'En directo' : 'Sin conexión'}</span>
            <span className="help">{config.enabled ? 'Visible en la salida' : 'Oculto en la salida'}</span>
            <span className="help">{Number(config.opacity) === 0 ? 'Fondo transparente: se verá el video detrás.' : 'La vista previa se ajusta al panel.'}</span>
          </div>
        </Card>

        <Card className="ranking-live-card" data-guide="ranking-count">
          <div className="ranking-panel-heading">
            <div>
              <h2>Conteo local</h2>
              <p className="help">Datos guardados de tu directo.</p>
            </div>
            <Badge className={connected ? 'success' : ''}>{connected ? 'En vivo' : 'Conteo guardado'}</Badge>
          </div>
          <div className="ranking-stats">
            {stats.map(stat => {
              const StatIcon = stat.icon;
              return <div className="ranking-stat" key={stat.label}>
                <span className="ranking-stat-label">{StatIcon && <StatIcon size={12} aria-hidden="true"/>}{stat.label}</span>
                <strong>{number(stat.value)}</strong>
              </div>;
            })}
          </div>
          <p className="ranking-live-line">{tool.channelLabel ? tool.channelLabel + ' · ' : tool.channel ? '@' + tool.channel + ' · ' : ''}{tool.updatedAt ? 'Último ' + meta.eventLabel + ' a las ' + new Date(tool.updatedAt).toLocaleTimeString('es') : 'Esperando ' + meta.eventPlural}</p>
          {tool.error && <p className="error">{tool.error}</p>}
          <div className="actions ranking-actions">
            <DownloadButton disabled={!online} onClick={async () => {
              try {
                const data = await api(meta.exportAction);
                if (!data) return;
                const result = await downloadFile(meta.exportFile, JSON.stringify(data, null, 2), 'application/json');
                if (result.saved) notice('Scoreboard guardado.');
              } catch (error) {
                notice(error?.message || 'No se pudo guardar el scoreboard.', { type: 'error' });
              }
            }}>Descargar scoreboard</DownloadButton>
            {reset
              ? <div className="ranking-confirm" role="alert">
                <p>¿Borrar el conteo actual? El diseño se conservará.</p>
                <div className="actions">
                  <Button disabled={!online} onClick={async () => { if (await api(meta.resetAction)) { setReset(false); notice(meta.resetNotice); } }}>Confirmar reinicio</Button>
                  <Button variant="outline" onClick={() => setReset(false)}>Cancelar</Button>
                </div>
              </div>
              : <Button variant="outline" size="sm" disabled={!online} onClick={() => setReset(true)}><RotateCcw size={16}/>Reiniciar conteo</Button>}
          </div>
        </Card>
      </div>
    </div>
  </div>;
}

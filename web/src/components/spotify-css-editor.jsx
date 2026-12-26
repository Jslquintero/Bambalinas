import { Field, SettingsSection, SwitchList, ToggleRow } from './fields';
import { Button, Input, Textarea } from './ui';
import { spotifyLabels } from './spotify-labels';
import { CssReference } from './css-reference';
import { spotifyCurrentCss } from './spotify-style';
import { widgetThemeAppearance } from '../../../shared/widget-themes';
import { WidgetThemeTools } from './widget-theme-tools';

export function SpotifyCssEditor({ config, update, onThemeImport, notice }) {
  const style = config.playerStyle || 'compact';
  const css = config.customCss?.[style] || '';
  const change = value => update('customCss', { ...config.customCss, [style]: value });
  return <div className="settings-tab">
    <SettingsSection title="Tamaño del lienzo">
      <div className="field-stack">
        {[['outputWidth', 'Ancho'], ['outputHeight', 'Alto']].map(([key, label]) =>
          <Field key={key} label={label} hint="En píxeles, de 80 a 2560. Usa 0 para el tamaño automático del formato.">{id =>
            <Input id={id} type="number" min="0" max="2560" step="1" value={config[key]} onChange={event => update(key, Number(event.target.value))}/>
          }</Field>)}
      </div>
      <p className="help">El tamaño personalizado se aplica a todos los formatos.</p>
    </SettingsSection>
    <SettingsSection title="CSS personalizado">
      <SwitchList>
        <ToggleRow label="Aplicar CSS personalizado" description="Controla el CSS en la vista previa y en la salida." checked={config.cssEnabled} onCheckedChange={value => update('cssEnabled', value)}/>
      </SwitchList>
      <Field label={'Estilos de ' + spotifyLabels[style]}>{id =>
        <Textarea id={id} className="spotify-code-input" aria-label="CSS personalizado" rows={8} value={css} maxLength={12000} spellCheck={false} autoCapitalize="off"
          autoComplete="off" onChange={event => change(event.target.value)}/>
      }</Field>
      <div className="spotify-editor-actions">
        <Button variant="outline" size="sm" disabled={!!css} onClick={() => change(spotifyCurrentCss(config))}>Insertar CSS actual</Button>
        <Button variant="outline" size="sm" disabled={!css} onClick={() => change('')}>Restaurar CSS de este diseño</Button>
        <span>{css.length.toLocaleString()} / 12 000 caracteres</span>
      </div>
      {onThemeImport && <WidgetThemeTools widget="spotify" style={style} css={css} appearance={widgetThemeAppearance('spotify', config)}
        onImport={onThemeImport} notice={notice}/>}
      <CssReference selectors={['.music-widget', '.music-now', '.music-art', '.music-cover', '.music-track', '.music-info', '.music-title', '.music-title-marquee', '.music-title-track', '.music-artist', '.music-brand', '.music-progress', '.music-progress > span', '.music-time', '.music-equalizer', '.music-waveform', '.music-terminal-header', '.music-terminal-body', '.player-caption']}
        variables={['--card-background', '--card-text', '--card-muted', '--card-border', '--card-radius', '--music-accent', '--cd-bevel', '--cd-caption', '--cd-caption-text', '--cd-display', '--cd-raised', '--motion']}>
        <p className="help">Los selectores de carátula y ventana dependen del diseño. Usa <code>!important</code> para personalizar el acento.</p>
      </CssReference>
    </SettingsSection>
  </div>;
}

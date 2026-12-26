import { Field, SettingsSection, SwitchList, Toggle } from './fields';
import { Select } from './ui';
import { animationStyles } from '../../../shared/spotify';
import { spotifyLabels } from './spotify-labels';

const durations = [1, 3, 5, 10, 15, 30, 60];

function DurationField({ label, hint, value, allowZero = false, disabled, onChange }) {
  const options = allowZero ? [0, ...durations] : durations;
  const values = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
  return <Field label={label} hint={hint}>{id => <Select id={id} value={value} disabled={disabled} onChange={event => onChange(Number(event.target.value))}>
    {values.map(seconds => <option key={seconds} value={seconds}>{seconds === 0 ? 'Inmediatamente' : seconds === 1 ? '1 segundo' : seconds + ' segundos'}</option>)}
  </Select>}</Field>;
}

export function SpotifyVisibilitySettings({ config, update }) {
  return <div className="settings-tab">
    <SettingsSection title="Cuándo mostrar">
      <SwitchList>
        <Toggle name="hideWhenPaused" label="Ocultar al pausar" description="El widget desaparece cuando la canción se pausa." settings={config} update={update}/>
      </SwitchList>
      {config.hideWhenPaused && <DurationField label="Retraso al ocultar" hint="Tiempo que espera antes de ocultarse al pausar." allowZero value={config.hideDelay}
        onChange={value => update('hideDelay', value)}/>}
      <SwitchList>
        <Toggle name="songChangeOnly" label="Mostrar solo al cambiar de canción" description="Pausar y reanudar la misma canción mantiene el tiempo restante." settings={config} update={update}/>
      </SwitchList>
      {config.songChangeOnly && <DurationField label="Duración visible" hint="Tiempo que se muestra el widget desde que cambia la canción." value={config.visibleDuration}
        onChange={value => update('visibleDuration', value)}/>}
      <SwitchList>
        <Toggle name="hideVisualizer" label="Ocultar visualizador" description="Oculta las barras animadas de la tarjeta." settings={config} update={update}/>
      </SwitchList>
    </SettingsSection>
    <SettingsSection title="Animaciones">
      <div className="field-stack">
        {[['revealAnimation', 'Animación de entrada', 'Cómo aparece el widget cuando empieza a sonar una canción.'], ['exitAnimation', 'Animación de salida', 'Cómo desaparece el widget cuando deja de mostrarse.']].map(([key, label, hint]) =>
          <Field key={key} label={label} hint={hint}>{id =>
            <Select id={id} value={config[key]} onChange={event => update(key, event.target.value)}>
              {animationStyles.map(value => <option key={value} value={value}>{spotifyLabels[value]}</option>)}
            </Select>}</Field>)}
      </div>
    </SettingsSection>
  </div>;
}

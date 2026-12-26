import { ColorField, Field, SettingsSection, SwitchList, Toggle } from './fields';
import { FilePicker } from './ui/file-picker';
import { Select, Input, Button } from './ui';
import { playerStyles, coverFinishes, coverStyles } from '../../../shared/spotify';
import { spotifyLabels } from './spotify-labels';

const themeGroups = {
  Básicos: { dark: 'Oscuro', light: 'Claro', tinted: 'Color sólido', gradient: 'Degradado de color', transparent: 'Transparente' },
  Naturaleza: { lagoon: 'Laguna', plum: 'Ciruela' },
  Retro: { orbital: 'Orbital', 'cd-retro': spotifyLabels['cd-retro'], ...coverFinishes },
};
const swatches = ['#267493', '#21857e', '#777b25', '#a4832b', '#b56829', '#aa4830', '#a93645', '#a25476', '#7944a1'];

function StyleChoices({ title, field, values, config, update }) {
  return <fieldset className="spotify-choices" aria-label={title}>
    <div>{values.map(value => <button type="button" key={value} aria-pressed={config[field] === value} onClick={() => update(field, value)}>
      {field === 'coverStyle' && coverFinishes[value]
        ? <span className={'cover-sample cover-' + value} aria-hidden="true"><span className="music-art"><i className="music-cover"/></span></span>
        : <span className={'spotify-mini mini-' + value} aria-hidden="true"><i/><b/><em/></span>}
      <span>{spotifyLabels[value]}</span>
    </button>)}</div>
  </fieldset>;
}

export function SpotifyDesignSettings({ config, update }) {
  return <div className="settings-tab">
    <SettingsSection title="Formato del reproductor">
      <StyleChoices title="Formato del reproductor" field="playerStyle" values={playerStyles} config={config} update={update}/>
    </SettingsSection>
    <SettingsSection title="Tarjeta">
      <SwitchList>
        <Toggle name="cardShadow" label="Sombra de la tarjeta" description="Añade profundidad al reproductor. Desactívala si quieres integrarlo con el fondo." settings={config} update={update}/>
      </SwitchList>
    </SettingsSection>
    <SettingsSection title="Nombre de la canción">
      <Field label="Movimiento del título" hint="Cuando el nombre no cabe completo, se desplaza en bucle en el sentido elegido. Si cabe, se queda quieto.">{id =>
        <Select id={id} value={config.titleMotion || 'none'} onChange={event => update('titleMotion', event.target.value)}>
          <option value="none">Sin movimiento</option>
          <option value="right-to-left">Marquesina de derecha a izquierda</option>
          <option value="left-to-right">Marquesina de izquierda a derecha</option>
        </Select>}</Field>
    </SettingsSection>
    <SettingsSection title="Color">
      <div className="field-stack">
        <Field label="Tema">{id =>
          <Select id={id} value={config.theme || 'dark'} onChange={event => update('theme', event.target.value)}>
            {Object.entries(themeGroups).map(([group, themes]) => <optgroup key={group} label={group}>
              {Object.entries(themes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </optgroup>)}
          </Select>}</Field>
        <SwitchList>
          <Toggle name="magicColors" label="Colores de la carátula" description="Adapta el color de acento a cada canción." settings={config} update={update}/>
        </SwitchList>
        <div className="color-field-grid">
          <ColorField label="Color de acento" value={config.tintColor} onChange={value => update('tintColor', value)}/>
        </div>
        <div className="spotify-swatches" role="group" aria-label="Colores predefinidos">
          {swatches.map(color => <button type="button" key={color} aria-label={'Color ' + color} title={'Usar color ' + color} aria-pressed={config.tintColor === color}
            style={{ background: color }} onClick={() => update('tintColor', color)}/>)}
        </div>
        <p className="help">Los temas Color sólido y Degradado de color también usan este color en el fondo.</p>
      </div>
    </SettingsSection>
  </div>;
}

export function SpotifyCoverSettings({ config, update, notice }) {
  async function upload(file) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 500000) {
      notice('Elige un PNG, JPG o WebP de hasta 500 KB.', { type: 'warning' });
      return;
    }
    try {
      const image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      update('idleCover', image);
    } catch {
      notice('No se pudo leer la imagen.', { type: 'error' });
    }
  }

  return <div className="settings-tab">
    <SettingsSection title="Estilo de carátula">
      <StyleChoices title="Estilo de carátula" field="coverStyle" values={coverStyles} config={config} update={update}/>
      {config.coverStyle === 'canvas' && <Field label="URL del video" hint="Usa un MP4 o WebM en bucle. Si el video falla, se muestra la carátula.">{id =>
        <Input id={id} type="url" placeholder="https://…" value={config.canvasUrl} onChange={event => update('canvasUrl', event.target.value)}/>
      }</Field>}
    </SettingsSection>
    <SettingsSection title="Efectos de carátula">
      <SwitchList>
        <Toggle name="coverGlow" label="Brillo alrededor de la carátula" description="Añade un halo de luz alrededor de la portada." settings={config} update={update}/>
        <Toggle name="coverBlur" label="Carátula desenfocada como fondo" description="Usa una copia desenfocada de la portada como fondo." settings={config} update={update}/>
      </SwitchList>
    </SettingsSection>
    <SettingsSection title="Imagen en reposo">
      <FilePicker label="Imagen cuando no hay música" accept="image/png,image/jpeg,image/webp" onFile={upload}/>
      <p className="help">PNG, JPG o WebP de hasta 500 KB. Se muestra con la fuente conectada y sin una canción activa.</p>
      {config.idleCover && <div className="spotify-idle-upload">
        <img src={config.idleCover} alt="Carátula en reposo"/>
        <Button variant="ghost" size="sm" onClick={() => update('idleCover', '')}>Quitar imagen</Button>
      </div>}
    </SettingsSection>
  </div>;
}

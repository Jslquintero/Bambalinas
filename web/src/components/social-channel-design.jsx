import { useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Button, Input, Select } from './ui';
import { FilePicker } from './ui/file-picker';
import { Field, NumberSettings, OverlayColors, RangeField, SettingsSection, SwitchList, Toggle } from './fields';
import { TextEffectSettings } from './text-effects';
import { TypographyPicker } from './typography';
import {
  socialAnimations, socialTextAnimations, socialFontWeights, socialLayouts, socialStyles,
  socialBorderStyles, socialCornerStyles, socialBorderEffects, socialImageFits, socialImageCorners, socialQrPalettes, socialQrShapes,
  socialIconShapes, socialIconBackdropStyles,
} from '../../../modules/social/config';

const socialImageAccept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg';
export const socialPhotoCovers = ['photo-cover', 'photo-caption'];
export const socialPhotoLayouts = ['photo-left', 'photo-right', 'photo-top', 'custom', ...socialPhotoCovers];

const qrPaletteOptions = socialQrPalettes.map(({ id, name }) => [id, name]);

function DesignSelect({ name, label, options, design, update }) {
  return <Field label={label}>{id => <Select id={id} value={design[name]} onChange={event => update(name, event.target.value)}>
    {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
  </Select>}</Field>;
}

const corners = [
  ['TL', 'Superior izquierda'],
  ['TR', 'Superior derecha'],
  ['BR', 'Inferior derecha'],
  ['BL', 'Inferior izquierda'],
];

function CornerSettings({ prefix, max, design, update }) {
  return <NumberSettings fields={corners.map(([corner, label]) => [prefix + corner, label, 0, max])}
    settings={design} update={update}/>;
}

export function SocialFormatSettings({ design, update, openImage }) {
  return <>
    <SettingsSection title="Formato de la tarjeta">
      <fieldset className="social-choices" aria-label="Formato de la tarjeta">
        <div>
          {socialLayouts.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={design.layout === value} onClick={() => update('layout', value)}>
              <span className={'social-mini social-mini-' + value} aria-hidden="true"><i/><b/><em/></span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {socialPhotoLayouts.includes(design.layout) && <div className="social-format-actions">
        <Button type="button" variant="outline" size="sm" onClick={openImage}>
          <ImagePlus size={15}/>Configurar imagen
        </Button>
      </div>}
      <div className="field-stack">
        <DesignSelect name="animation" label="Animación de entrada de la tarjeta" options={socialAnimations} design={design} update={update}/>
      </div>
    </SettingsSection>
    <SettingsSection title="Elementos visibles">
      <SwitchList>
        <Toggle name="showIcon" label="Mostrar icono" description="Muestra el icono de la red en la tarjeta." settings={design} update={update}/>
      </SwitchList>
      {design.showIcon && <RangeField label="Tamaño del icono" hint="En píxeles, de 24 a 96." min={24} max={96} value={Number(design.iconSize)}
        onChange={value => update('iconSize', value)}/>}
      <SwitchList>
        <Toggle name="showLabel" label="Mostrar nombre" description="Muestra el nombre visible de la red." settings={design} update={update}/>
        <Toggle name="showHandle" label="Mostrar usuario" description="Muestra el usuario o identificador de la red." settings={design} update={update}/>
        <Toggle name="showUrl" label="Mostrar enlace" description="Muestra la dirección completa debajo del texto." settings={design} update={update}/>
      </SwitchList>
    </SettingsSection>
  </>;
}

export function SocialQrSettings({ design, update }) {
  return <SettingsSection title="Estilo del código QR">
    <div className="field-stack">
      <DesignSelect name="qrPalette" label="Colores del QR" options={qrPaletteOptions} design={design} update={update}/>
      <DesignSelect name="qrShape" label="Forma de los módulos" options={socialQrShapes} design={design} update={update}/>
      <RangeField label="Tamaño del QR" hint="En píxeles, de 120 a 360. Se ajusta al espacio de la tarjeta y a la longitud del enlace." min={120} max={360}
        value={Number(design.qrSize)} display={value => value + ' px'} onChange={value => update('qrSize', value)}/>
    </div>
  </SettingsSection>;
}

export function SocialIconSettings({ channel, uploading, onUpload, onRemove }) {
  const isUploading = uploading?.field === 'icon' && uploading.id === channel.id;
  return <SettingsSection title="Icono de la red" className="social-channel-media-actions">
    <FilePicker label={isUploading ? 'Subiendo…' : channel.icon ? 'Cambiar icono' : 'Subir icono'} inputLabel="Seleccionar imagen para el icono"
      accept={socialImageAccept} disabled={Boolean(uploading)} onFile={file => onUpload(file, channel.id, 'icon')}/>
    {channel.icon && <div className="actions">
      <Button type="button" variant="ghost" size="sm" disabled={isUploading} onClick={onRemove}>
        <Trash2 size={14}/>Quitar icono
      </Button>
    </div>}
    <p className="help">PNG, JPG, WebP, GIF o SVG · hasta 10 MB (SVG 3 MB).</p>
  </SettingsSection>;
}

export function SocialImageSettings({ design, channel, label, update, editChannel, updateShared, uploading, onUpload, online, chooseFormat }) {
  const [source, setSource] = useState('channel');
  const shared = source === 'shared';
  const image = shared ? design.image : channel.image;
  const isUploading = uploading?.field === 'image' && uploading.id === (shared ? null : channel.id);
  const photoLayout = socialPhotoLayouts.includes(design.layout);
  const cover = socialPhotoCovers.includes(design.layout);
  const custom = design.layout === 'custom';
  return <>
    <SettingsSection title="Imagen de la tarjeta">
      <div className="field-stack">
        <Field label="Archivo de imagen para" hint={shared ? 'Se usa como respaldo en las redes sin imagen propia.' : undefined}>{id => (
          <Select id={id} value={source} onChange={event => setSource(event.target.value)}>
            <option value="channel">Esta red</option>
            <option value="shared">Todas las redes · imagen de respaldo</option>
          </Select>
        )}</Field>
        <div className="social-channel-media">
          <span className={'social-channel-media-preview' + (image ? ' has-image' : '')}>
            {image ? <img src={image} alt={shared ? 'Imagen de respaldo' : 'Imagen de ' + label}/> : <ImagePlus size={22} aria-hidden="true"/>}
          </span>
          <div className="social-channel-media-actions">
            <FilePicker label={isUploading ? 'Subiendo…' : image ? 'Cambiar imagen' : 'Subir imagen o SVG'}
              inputLabel={shared ? 'Seleccionar imagen compartida o SVG' : 'Seleccionar foto o SVG de ' + label}
              accept={socialImageAccept} disabled={!online || Boolean(uploading)} onFile={file => onUpload(file, shared ? null : channel.id)}/>
            {image && <div className="actions">
              <Button type="button" variant="ghost" size="sm" disabled={isUploading}
                onClick={() => shared ? updateShared('image', '') : editChannel(channel.id, { image: '' })}>
                <Trash2 size={14}/>Quitar imagen
              </Button>
            </div>}
            <p className="help">PNG, JPG, WebP, GIF o SVG · hasta 10 MB (SVG 3 MB).</p>
            {!shared && !image && design.image && <p className="help">Esta red usa la imagen de respaldo.</p>}
          </div>
        </div>
      </div>
    </SettingsSection>
    {photoLayout ? <SettingsSection title="Encuadre y esquinas">
      <div className="field-stack">
        {custom && <>
          <RangeField label="Alto de la tarjeta" hint="En píxeles, de 80 a 900." min={80} max={900} value={Number(design.customHeight)}
            onChange={value => update('customHeight', value)}/>
          <RangeField label="Posición horizontal en la tarjeta" hint="Porcentaje de 0 a 100." min={0} max={100} value={Number(design.imagePositionX)}
            display={value => value + ' %'} onChange={value => update('imagePositionX', value)} className="social-range"/>
          <RangeField label="Posición vertical en la tarjeta" hint="Porcentaje de 0 a 100." min={0} max={100} value={Number(design.imagePositionY)}
            display={value => value + ' %'} onChange={value => update('imagePositionY', value)} className="social-range"/>
        </>}
        {!cover && <RangeField label="Ancho de la foto" hint="En píxeles, de 80 a 900." min={80} max={900} value={Number(design.imageWidth)}
          onChange={value => update('imageWidth', value)}/>}
        <RangeField label={cover ? 'Alto de la tarjeta' : 'Alto de la foto'} hint="En píxeles, de 80 a 900." min={80} max={900} value={Number(design.imageHeight)}
          onChange={value => update('imageHeight', value)}/>
        {!cover && !custom && <RangeField label="Separación foto-texto" hint="En píxeles, de 0 a 64." min={0} max={64} value={Number(design.imageGap)}
          onChange={value => update('imageGap', value)}/>}
        <RangeField label="Encuadre horizontal" hint="Porcentaje de -50 a 50." min={-50} max={50} value={Number(design.imageOffsetX)}
          display={value => value + ' %'} onChange={value => update('imageOffsetX', value)}/>
        <RangeField label="Encuadre vertical" hint="Porcentaje de -50 a 50." min={-50} max={50} value={Number(design.imageOffsetY)}
          display={value => value + ' %'} onChange={value => update('imageOffsetY', value)}/>
        <RangeField label="Zoom de la foto" hint="Porcentaje de 100 a 200." min={100} max={200} value={Number(design.imageZoom)}
          display={value => value + ' %'} onChange={value => update('imageZoom', value)}/>
        <DesignSelect name="imageFit" label="Encuadre de la foto" options={socialImageFits} design={design} update={update}/>
        <DesignSelect name="imageCorners" label="Esquinas de la foto" options={socialImageCorners} design={design} update={update}/>
        {design.imageCorners === 'custom'
          ? <>
            <p className="help">Radio de cada esquina en píxeles, de 0 a 120.</p>
            <CornerSettings prefix="imageRadius" max={120} design={design} update={update}/>
          </>
          : design.imageCorners !== 'none' && <RangeField label="Radio de la foto" hint="En píxeles, de 0 a 120." min={0} max={120} value={Number(design.imageRadius)}
            onChange={value => update('imageRadius', value)}/>}
        <SwitchList>
          <Toggle name="imageShadow" label="Sombra de la foto" description="Añade profundidad a la foto dentro de la tarjeta." settings={design} update={update}/>
        </SwitchList>
      </div>
    </SettingsSection> : <SettingsSection title="Imagen en la tarjeta">
      <div className="social-image-format-hint">
        <p className="help">Elige un lower third con foto o la tarjeta personalizada para mostrar la imagen.</p>
        <Button type="button" variant="outline" size="sm" onClick={chooseFormat}>Elegir formato</Button>
      </div>
    </SettingsSection>}
  </>;
}

export function SocialTextSettings({ design, update, fonts, api, online }) {
  return <>
    <SettingsSection title="Texto">
      <div className="field-stack">
        <Field label="Texto superior" hint="Déjalo vacío para ocultarlo.">{id => <Input id={id} value={design.heading} maxLength={40}
          onChange={event => update('heading', event.target.value)}/>}</Field>
        <DesignSelect name="textAnimation" label="Animación de entrada del texto" options={socialTextAnimations} design={design} update={update}/>
        {design.textAnimation !== 'none' && <RangeField label="Duración de la animación del texto" hint="Milisegundos, de 100 a 2000." min={100} max={2000} step={50}
          value={Number(design.textAnimationDuration)} display={value => value + ' ms'} onChange={value => update('textAnimationDuration', value)}/>}
      </div>
    </SettingsSection>
    <SettingsSection title="Tipografía">
      <TypographyPicker
        family={design.fontFamily}
        onFamilyChange={value => update('fontFamily', value)}
        familyOptions={[]}
        leadingOptions={[['theme', 'Fuente del tema']]}
        weight={design.fontWeight}
        onWeightChange={value => update('fontWeight', value)}
        weightOptions={socialFontWeights}
        fonts={fonts} api={api} online={online}/>
      <RangeField label="Tamaño del texto" hint="En píxeles, de 10 a 64." min={10} max={64}
        value={Number(design.fontSize) || 16} display={value => value + ' px'} onChange={value => update('fontSize', value)}/>
    </SettingsSection>
    <SettingsSection title="Efecto de texto">
      <TextEffectSettings settings={design} update={update} hint="Se aplica al encabezado, la etiqueta y el usuario."/>
    </SettingsSection>
  </>;
}

export function SocialStyleSettings({ design, update }) {
  return <>
    <SettingsSection title="Tema visual">
      <fieldset className="social-choices social-style-choices" aria-label="Tema visual">
        <div>
          {socialStyles.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={design.style === value} onClick={() => update('style', value)}>
              <span className={'social-swatch social-swatch-' + value} aria-hidden="true"><i/><b/></span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </fieldset>
    </SettingsSection>
    <SettingsSection title="Estilo del icono">
      <RangeField label="Relleno del icono" hint="En píxeles, de 0 a 24. Con 0 se muestra solo el icono de la marca, sin fondo ni borde." min={0} max={24}
        value={Number(design.iconPadding) || 0} display={value => value + ' px'} onChange={value => update('iconPadding', value)}/>
      {Number(design.iconPadding) > 0 && <>
        <div className="field-stack">
          <DesignSelect name="iconShape" label="Forma del fondo del icono" options={socialIconShapes} design={design} update={update}/>
          <DesignSelect name="iconBackdropStyle" label="Color del fondo del icono" options={socialIconBackdropStyles} design={design} update={update}/>
        </div>
        <SwitchList>
          <Toggle name="iconGlow" label="Efecto neón del icono" description="Añade un brillo de color alrededor del icono." settings={design} update={update}/>
        </SwitchList>
      </>}
    </SettingsSection>
    <SettingsSection title="Color">
      <OverlayColors settings={design} update={update} extra={[['shadowColor', 'Sombra']]}/>
    </SettingsSection>
    <SettingsSection title="Esquinas de la tarjeta">
      <fieldset className="social-choices social-corner-choices" aria-label="Esquinas de la tarjeta">
        <div>
          {socialCornerStyles.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={design.cornerStyle === value} onClick={() => update('cornerStyle', value)}>
              <span className={'social-corner-preview social-corner-preview-' + value} aria-hidden="true"/>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {design.cornerStyle === 'custom'
        ? <>
          <p className="help">Radio de cada esquina en píxeles, de 0 a 80.</p>
          <CornerSettings prefix="radius" max={80} design={design} update={update}/>
        </>
        : <RangeField label="Radio de las esquinas" hint="En píxeles, de 0 a 80." min={0} max={80} value={Number(design.radius)}
          onChange={value => update('radius', value)}/>}
    </SettingsSection>
    <SettingsSection title="Borde y tamaño">
      <div className="field-stack">
        <DesignSelect name="borderStyle" label="Tipo de borde" options={socialBorderStyles} design={design} update={update}/>
        <DesignSelect name="borderEffect" label="Efecto del borde" options={socialBorderEffects} design={design} update={update}/>
        <RangeField label="Grosor del borde" hint="En píxeles, de 0 a 8." min={0} max={8} value={Number(design.borderWidth)}
          onChange={value => update('borderWidth', value)}/>
        <RangeField label="Opacidad del borde" hint="0 = borde invisible; 100 = borde sólido." min={0} max={100} value={Number(design.borderOpacity)}
          onChange={value => update('borderOpacity', value)}/>
        <RangeField label="Opacidad del fondo" hint="0 = fondo transparente; 100 = fondo sólido." min={0} max={100} value={Number(design.opacity)}
          onChange={value => update('opacity', value)}/>
        <RangeField label="Ancho" hint="En píxeles, de 240 a 900." min={240} max={900} value={Number(design.width)}
          onChange={value => update('width', value)}/>
      </div>
    </SettingsSection>
    <SettingsSection title="Sombras">
      <SwitchList>
        <Toggle name="cardShadow" label="Sombra de la tarjeta" description="Añade profundidad a la tarjeta. Desactívala si quieres integrarla con el fondo." settings={design} update={update}/>
        <Toggle name="textShadow" label="Sombra de texto" description="Añade sombra al encabezado, la etiqueta y el usuario." settings={design} update={update}/>
      </SwitchList>
    </SettingsSection>
  </>;
}

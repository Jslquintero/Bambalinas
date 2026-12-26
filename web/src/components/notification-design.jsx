import { useState } from 'react';
import { Code2, LayoutTemplate, Palette, Ruler, Type } from 'lucide-react';
import { Field, OverlayColors, RangeField, SettingsSection, SwitchList, Toggle } from './fields';
import { Button, Select } from './ui';
import { EditorTabs } from './editor-tabs';
import { resizeNotification } from '../../../modules/notifications/size';
import { notificationAnimations, designExtras, platformNames } from '../../../modules/notifications/config';
import { TextEffectSettings } from './text-effects';
import { TypographyPicker } from './typography';
import { WidgetCssEditor } from './css-reference';
import { SocialPlatformIcon } from './social-icons';

const notificationCssProperties = design => ({
  '--alert-accent': design.accent,
  '--alert-name-color': design.nameColorTiktok || designExtras.nameColorTiktok,
  '--alert-name-color-tiktok': design.nameColorTiktok || designExtras.nameColorTiktok,
  '--alert-name-color-twitch': design.nameColorTwitch || designExtras.nameColorTwitch,
  '--sb-fx-1': design.textEffectColor || design.color,
  '--sb-fx-2': design.textEffectColor2 || design.accent,
  '--sb-fx-3': design.textEffectColor3 || '#7eeaff',
  '--sb-fx-4': design.textEffectColor4 || '#b7a3ff',
  '--sb-fx-5': design.textEffectColor5 || '#ffd166',
});

export function NotificationDesign({ design, update, resize, fonts, api, online, custom = false, platforms = ['tiktok'], previewPlatform, onPreviewPlatform }) {
  const [tab, setTab] = useState('structure');
  const select = (key,label,options) => <Field key={key} label={label}>{id => <Select id={id} value={design[key]} onChange={e => update(key,e.target.value)}>{options.map(([value,text]) => <option key={value} value={value}>{text}</option>)}</Select>}</Field>;
  const nameColors = platforms.map(platform => [platform === 'twitch' ? 'nameColorTwitch' : 'nameColorTiktok', 'Color de nombre · ' + (platformNames[platform] || platform)]);
  return <EditorTabs
    label="Diseño de la alerta"
    value={tab}
    onChange={setTab}
    className="notification-design-tabs"
    tabs={[
      {
        id: 'structure',
        label: 'Estructura',
        icon: LayoutTemplate,
        content: <div className="settings-tab">
          <SettingsSection title="Disposición y animación">
            <div className="field-stack">
              {select('layout','Distribución',[['left','Imagen a la izquierda'],['right','Imagen a la derecha'],['top','Imagen arriba'],['bottom','Imagen abajo'],['image-only','Solo imagen o GIF']])}
              {select('position','Posición',[['top-left','Arriba · izquierda'],['top-center','Arriba · centro'],['top-right','Arriba · derecha'],['bottom-left','Abajo · izquierda'],['bottom-center','Abajo · centro'],['bottom-right','Abajo · derecha']])}
              {select('animation','Animación de entrada',Object.entries(notificationAnimations))}
              <RangeField label="Duración" hint="Segundos que la alerta permanece en pantalla (2 a 30)." min={2} max={30} value={Number(design.duration)} display={value => value + ' s'} onChange={value => update('duration', value)}/>
              <RangeField label="Duración de la animación" hint="Milisegundos que dura la animación de entrada (100 a 2000)." min={100} max={2000} step={50} value={Number(design.animationSpeed ?? 500)} display={value => value + ' ms'} onChange={value => update('animationSpeed', value)}/>
            </div>
          </SettingsSection>
        </div>,
      },
      {
        id: 'colors',
        label: 'Colores',
        icon: Palette,
        content: <div className="settings-tab">
          {platforms.length > 1 && onPreviewPlatform && <div className="notification-platform-switch" role="group" aria-label="Plataforma de la vista previa">
            {platforms.map(platform => <Button key={platform} variant="outline" size="sm" className="notification-platform-option" aria-pressed={previewPlatform === platform} onClick={() => onPreviewPlatform(platform)}><SocialPlatformIcon platform={platform} size={14}/>{platformNames[platform]}</Button>)}
          </div>}
          <SettingsSection title="Color">
            <p className="help">Fondo, texto, acento y color del nombre del viewer según la plataforma activa.</p>
            <OverlayColors settings={design} update={update} extra={nameColors}/>
          </SettingsSection>
        </div>,
      },
      {
        id: 'size',
        label: 'Medidas',
        icon: Ruler,
        content: <div className="settings-tab">
          <SettingsSection title="Tamaño general">
            <div className="notification-size-actions">
              <div><strong>Tamaño general de la alerta</strong><p className="help">Ajusta el conjunto sin cambiar cada valor.</p></div>
              <div className="actions"><Button variant="outline" size="sm" onClick={()=>resize(resizeNotification(design,.8))}>Reducir 20%</Button><Button variant="outline" size="sm" onClick={()=>resize(resizeNotification(design,1.25))}>Ampliar 25%</Button></div>
            </div>
          </SettingsSection>
          <SettingsSection title="Medidas">
            <div className="field-stack">
              <RangeField label="Ancho de la alerta" hint="En píxeles (200 a 1200)." min={200} max={1200} value={Number(design.width)} onChange={value => update('width', value)}/>
              <RangeField label="Espaciado interior" hint="En píxeles (0 a 80)." min={0} max={80} value={Number(design.padding)} onChange={value => update('padding', value)}/>
              <RangeField label="Tamaño de imagen" hint="En píxeles (32 a 400)." min={32} max={400} value={Number(design.imageSize)} onChange={value => update('imageSize', value)}/>
              <RangeField label="Bordes de la imagen" hint="Redondeo de las esquinas en píxeles (0 a 200)." min={0} max={200} value={Number(design.imageRadius)} onChange={value => update('imageRadius', value)}/>
              <RangeField label="Opacidad del fondo" hint="0 = fondo transparente; 100 = fondo sólido." min={0} max={100} value={Number(design.backgroundOpacity)} onChange={value => update('backgroundOpacity', value)}/>
              <RangeField label="Grosor del borde" hint="En píxeles (0 a 12)." min={0} max={12} value={Number(design.borderWidth)} onChange={value => update('borderWidth', value)}/>
              <RangeField label="Bordes redondeados" hint="En píxeles (0 a 80)." min={0} max={80} value={Number(design.radius)} onChange={value => update('radius', value)}/>
              {select('imageFit','Ajuste de imagen',[['contain','Mostrar completa'],['cover','Rellenar y recortar']])}
            </div>
          </SettingsSection>
          <SettingsSection title="Borde y sombra">
            <SwitchList>
              <Toggle name="transparent" label="Borde transparente" description="Oculta el borde de la alerta." settings={{transparent:Number(design.borderOpacity) === 0}} update={(_,value)=>update('borderOpacity',value ? 0 : (Number(design.borderOpacity) > 0 ? Number(design.borderOpacity) : 100))}/>
              <Toggle name="shadow" label="Sombra de la alerta" description="Añade una sombra alrededor de la alerta." settings={design} update={update}/>
            </SwitchList>
            {Number(design.borderOpacity) > 0 && <RangeField label="Opacidad del borde" hint="0 = borde invisible." min={0} max={100} value={Number(design.borderOpacity)} onChange={value => update('borderOpacity', value)}/>}
          </SettingsSection>
        </div>,
      },
      {
        id: 'text',
        label: 'Tipografía',
        icon: Type,
        content: <div className="settings-tab">
          <SettingsSection title="Tipografía">
            <TypographyPicker
              family={design.fontFamily}
              onFamilyChange={value => update('fontFamily', value)}
              weight={design.fontWeight}
              onWeightChange={value => update('fontWeight', value)}
              weightOptions={[['400','Normal'],['600','Seminegrita'],['700','Negrita'],['900','Muy gruesa']]}
              fonts={fonts} api={api} online={online}/>
            <div className="field-stack">
              <RangeField label="Tamaño del texto" hint="En píxeles (16 a 96)." min={16} max={96} value={Number(design.fontSize)} onChange={value => update('fontSize', value)}/>
              {select('textAlign','Alineación de texto',[['left','Izquierda'],['center','Centro'],['right','Derecha']])}
            </div>
            <SwitchList>
              <Toggle name="textShadow" label="Sombra del texto" description="Añade una sombra oscura para mejorar la lectura." settings={design} update={update}/>
            </SwitchList>
          </SettingsSection>
          <SettingsSection title="Efecto de texto">
            <TextEffectSettings settings={design} update={update} hint="Se aplica al título y al mensaje de la alerta."/>
          </SettingsSection>
        </div>,
      },
      {
        id: 'css',
        label: 'CSS',
        icon: Code2,
        content: <div className="settings-tab">
          <SettingsSection title="CSS personalizado">
            <p className="help">{custom ? 'Se aplica solo a esta alerta, en la vista previa y en la salida.' : 'Se aplica a todas las alertas que usan el diseño compartido, en la vista previa y en la salida.'}</p>
            <WidgetCssEditor css={design.customCss} change={value => update('customCss', value)}
              enabled={design.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
              selector=".notification-banner" properties={notificationCssProperties(design)}
              selectors={['.notification-position', '.notification-image', '.notification-symbol', '.notification-copy', '.notification-name', '.alert-video-wrap']}
              maxLength={20000}/>
          </SettingsSection>
        </div>,
      },
    ]}
  />;
}

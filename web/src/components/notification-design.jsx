import { useState } from 'react';
import { Code2, LayoutTemplate, Palette, Ruler, Type } from 'lucide-react';
import { Field, NumberSettings, OverlayColors, Toggle } from './fields';
import { Input, Button, Select } from './ui';
import { EditorTabs } from './editor-tabs';
import { resizeNotification } from '../../../modules/notifications/size';
import { notificationAnimations, designExtras, platformNames } from '../../../modules/notifications/config';
import { systemFonts, googleFontOptions, NotificationFonts } from './notification-fonts';
import { TextEffectSettings } from './text-effects';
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
        content: <>
          <p className="help notification-tab-hint">Posición, distribución y movimiento de entrada.</p>
          <div className="notification-design-grid">
            {select('layout','Distribución',[['left','Imagen a la izquierda'],['right','Imagen a la derecha'],['top','Imagen arriba'],['bottom','Imagen abajo'],['image-only','Solo imagen o GIF']])}
            {select('position','Posición',[['top-left','Arriba · izquierda'],['top-center','Arriba · centro'],['top-right','Arriba · derecha'],['bottom-left','Abajo · izquierda'],['bottom-center','Abajo · centro'],['bottom-right','Abajo · derecha']])}
            {select('animation','Animación de entrada',Object.entries(notificationAnimations))}
            <Field label="Duración · segundos">{id => <Input id={id} type="number" min="2" max="30" required value={design.duration} onChange={e => update('duration',e.target.value === '' ? '' : Number(e.target.value))}/>}</Field>
            <Field label="Duración de la animación · milisegundos">{id=><Input id={id} type="number" min="100" max="2000" step="50" value={design.animationSpeed??500} onChange={e=>update('animationSpeed',Number(e.target.value))}/>}</Field>
          </div>
        </>,
      },
      {
        id: 'colors',
        label: 'Colores',
        icon: Palette,
        content: <>
          <p className="help notification-tab-hint">Fondo, texto, acento y color del nombre del viewer según la plataforma activa.</p>
          {platforms.length > 1 && onPreviewPlatform && <div className="notification-platform-switch" role="group" aria-label="Plataforma de la vista previa">
            {platforms.map(platform => <button key={platform} type="button" className="notification-platform-option" aria-pressed={previewPlatform === platform} onClick={() => onPreviewPlatform(platform)}><SocialPlatformIcon platform={platform} size={14}/>{platformNames[platform]}</button>)}
          </div>}
          <OverlayColors settings={design} update={update} extra={nameColors}/>
        </>,
      },
      {
        id: 'size',
        label: 'Medidas',
        icon: Ruler,
        content: <>
          <p className="help notification-tab-hint">Ancho, imagen, opacidad y sombra.</p>
          <div className="notification-size-actions">
            <div><strong>Tamaño general de la alerta</strong><p className="help">Ajusta el conjunto sin cambiar cada valor.</p></div>
            <div className="actions"><Button variant="outline" size="sm" onClick={()=>resize(resizeNotification(design,.8))}>Reducir 20%</Button><Button variant="outline" size="sm" onClick={()=>resize(resizeNotification(design,1.25))}>Ampliar 25%</Button></div>
          </div>
          <div className="notification-design-grid">
            <NumberSettings fields={[['width','Ancho de la alerta · px',200,1200],['padding','Espaciado interior · px',0,80],['imageSize','Tamaño de imagen · px',32,400],['imageRadius','Bordes de imagen · px',0,200],['backgroundOpacity','Opacidad del fondo · %',0,100],['borderWidth','Grosor del borde · px',0,12],['radius','Bordes redondeados · px',0,80]]} settings={design} update={update} required/>
            {select('imageFit','Ajuste de imagen',[['contain','Mostrar completa'],['cover','Rellenar y recortar']])}
            <Toggle name="transparent" label="Borde transparente" settings={{transparent:design.borderOpacity===0}} update={(_,value)=>update('borderOpacity',value?0:100)}/>
            <Field label="Opacidad del borde · %">{id=><Input id={id} type="number" min="0" max="100" value={design.borderOpacity??100} onChange={e=>update('borderOpacity',Number(e.target.value))}/>}</Field>
            <Toggle name="shadow" label="Sombra de la alerta" settings={design} update={update}/>
          </div>
        </>,
      },
      {
        id: 'text',
        label: 'Tipografía',
        icon: Type,
        content: <>
          <p className="help notification-tab-hint">Fuente, tamaño y alineación.</p>
          <div className="notification-design-grid">
            {select('fontFamily','Tipografía',[...systemFonts,...googleFontOptions(fonts, design.fontFamily)])}
            {select('fontWeight','Grosor del título',[['400','Normal'],['600','Seminegrita'],['700','Negrita'],['900','Muy gruesa']])}
            <Field label="Tamaño de texto · px">{id => <Input id={id} type="number" min="16" max="96" required value={design.fontSize} onChange={e => update('fontSize',e.target.value === '' ? '' : Number(e.target.value))}/>}</Field>
            {select('textAlign','Alineación de texto',[['left','Izquierda'],['center','Centro'],['right','Derecha']])}
            <Toggle name="textShadow" label="Sombra del texto" settings={design} update={update}/>
            <NotificationFonts fonts={fonts} api={api} online={online} select={value=>update('fontFamily',value)}/>
          </div>
          <TextEffectSettings settings={design} update={update} hint="Se aplica al título y al mensaje de la alerta."/>
        </>,
      },
      {
        id: 'css',
        label: 'CSS',
        icon: Code2,
        content: <>
          <p className="help notification-tab-hint">{custom ? 'Se aplica solo a esta alerta, en la vista previa y en la salida.' : 'Se aplica a todas las alertas que usan el diseño compartido, en la vista previa y en la salida.'}</p>
          <WidgetCssEditor css={design.customCss} change={value => update('customCss', value)}
            enabled={design.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
            selector=".notification-banner" properties={notificationCssProperties(design)}
            selectors={['.notification-position', '.notification-image', '.notification-symbol', '.notification-copy', '.notification-name', '.alert-video-wrap']}
            maxLength={20000}/>
        </>,
      },
    ]}
  />;
}

import { validateCustomThemes } from './custom-themes.js';
import { googleFontId, googleFontStack } from './google-fonts.js';
import { textEffectColorKeys, validateTextEffect } from './text-effects.js';
import { defaultClockFormat, defaultDateFormat, maxClockFormatLength, maxDateFormatLength } from './layout-clock.js';
import { maxLineAngle } from './layout-geometry.js';
export const themes = {
  xp: 'Windows XP',
  dark: 'Estudio oscuro',
  neon: 'Neón',
  minimal: 'Minimalista',
  midnight: 'Medianoche',
  sunset: 'Atardecer',
  ocean: 'Océano',
  forest: 'Bosque',
  candy: 'Candy',
  retro: 'Retro',
  aurora: 'Aurora animada',
  synthwave: 'Synthwave',
  pulse: 'Pulso neón',
  lava: 'Lava animada',
};
export const themePalettes = {
  xp: { accent:'#0751e5', surface:'#245edb', title:'#0865f5', text:'#ffffff' },
  dark: { accent:'#526079', surface:'#161e2d', title:'#303f59', text:'#f5f7ff' },
  neon: { accent:'#cf68ff', surface:'#170d26', title:'#522672', text:'#f7e5ff' },
  minimal: { accent:'#c7cbd2', surface:'#ffffff', title:'#f0f1f4', text:'#212630' },
  midnight: { accent:'#4f8cff', surface:'#0b1220', title:'#16233b', text:'#e8efff' },
  sunset: { accent:'#ff7a59', surface:'#2a1220', title:'#5b1f36', text:'#ffe9e3' },
  ocean: { accent:'#22b8cf', surface:'#082a33', title:'#0d4655', text:'#e0fbff' },
  forest: { accent:'#4ade80', surface:'#0f2318', title:'#1d4d33', text:'#e6ffef' },
  candy: { accent:'#f472b6', surface:'#fff0f7', title:'#ffd6e8', text:'#4a1733' },
  retro: { accent:'#c98a3c', surface:'#f3e7cf', title:'#dcc199', text:'#3b2b17' },
  aurora: { accent:'#5eead4', surface:'#0b1324', title:'#123a4a', text:'#eafffb' },
  synthwave: { accent:'#ff4fd8', surface:'#140a2b', title:'#3b115e', text:'#fce7ff' },
  pulse: { accent:'#39ff88', surface:'#06120b', title:'#0d3b22', text:'#e8fff1' },
  lava: { accent:'#ff8a3d', surface:'#1e0a06', title:'#4d1608', text:'#ffece2' },
};
export const themeColorRoles = [
  { key:'accent', label:'Acento y bordes' },
  { key:'surface', label:'Fondo de ventanas', xpLabel:'Barra inferior' },
  { key:'title', label:'Barra de título' },
  { key:'text', label:'Texto' },
];
export function themePalette(layout) {
  const base=themePalettes[layout?.theme];
  if(!base)return null;
  return {...base,...layout?.themeColors?.[layout.theme]};
}
export const messengerCameraKind = 'messenger-camera';
export const maxLayoutFontSize = 7680;
export const layoutFonts = [
  ['sans', 'Sans serif'],
  ['serif', 'Serif'],
  ['mono', 'Monoespaciada'],
  ['arial', 'Arial'],
  ['georgia', 'Georgia'],
  ['verdana', 'Verdana'],
  ['trebuchet', 'Trebuchet MS'],
  ['impact', 'Impact'],
  ['courier', 'Courier New'],
];
const layoutFontStacks = {
  sans: 'Arial, sans-serif',
  serif: 'Georgia, serif',
  mono: 'Consolas, monospace',
  arial: 'Arial, sans-serif',
  georgia: 'Georgia, serif',
  verdana: 'Verdana, sans-serif',
  trebuchet: '"Trebuchet MS", sans-serif',
  impact: 'Impact, sans-serif',
  courier: '"Courier New", monospace',
};
export function layoutFontStack(value) {
  return googleFontStack(value) || layoutFontStacks[value] || layoutFontStacks.sans;
}
function validLayoutFont(value) {
  return layoutFonts.some(([id]) => id === value) || Boolean(googleFontId(value));
}
export const layoutFontWeights = [400, 500, 600, 700, 800, 900];

export function isCameraWindow(element) {
  return element.kind === messengerCameraKind || (element.kind === 'frame' && (element.id === 'camera' || element.id.startsWith('camera-') || /^(c[aá]mara|camera|webcam)(?:\.exe)?$/i.test(element.title.trim())));
}
export const legacyLayout = {
  theme: 'xp', format: 'landscape', background: '#14223d', transparent: true,
  elements: [
    { id: 'welcome', title: 'Mi directo', text: '¡Bienvenidos al stream!', x: 5, y: 5, w: 60, h: 15, fontSize: 26, hidden: false, kind: 'text' },
    { id: 'camera', title: 'Cámara', text: '', x: 68, y: 52, w: 28, h: 40, fontSize: 22, hidden: false, kind: 'frame' },
    { id: 'social', title: 'Sígueme', text: '@tu_usuario · Gracias por estar aquí', x: 5, y: 82, w: 58, h: 12, fontSize: 20, hidden: false, kind: 'text' },
  ],
};
const element = (id, title, text, kind, x, y, w, h, fontSize=30) => ({id,title,text,kind,x,y,w,h,fontSize,hidden:false});
export const layoutTemplates = {
  gaming: { name:'Gaming vertical', description:'Cámara arriba, juego protagonista y cierre con tus redes.', elements:[
    element('welcome','En directo.exe','@tu_usuario  •  GAMING LIVE','text',5,5,90,7,34),
    element('camera','Cámara.exe','','frame',5,14,90,23),
    element('game','Juego.exe','','frame',5,41,90,45),
    element('social','Comunidad.txt','¡Sígueme y juega con nosotros!','text',5,89,90,6,28),
    element('bar','start','','taskbar',0,97.9166666667,100,2.0833333333),
  ]},
  chatting: { name:'Charlando', description:'Tu cámara en grande y una tarjeta para el tema del directo.', elements:[
    element('welcome','En directo.exe','@tu_usuario  •  HABLEMOS','text',5,5,90,7,34),
    element('camera','Cámara.exe','','frame',5,14,90,50),
    element('topic','Tema de hoy.txt','Escribe aquí el tema del directo','text',5,67,90,14,32),
    element('social','Comunidad.txt','Tu comentario forma parte del directo','text',5,87,90,8,28),
    element('bar','start','','taskbar',0,97.9166666667,100,2.0833333333),
  ]},
  gameplay: { name:'Juego en grande', description:'Más altura para el juego, con cámara compacta y tu nombre.', elements:[
    element('camera','Cámara.exe','','frame',5,5,43,17),
    element('welcome','En directo.exe','@tu_usuario\nGAMING LIVE','text',52,5,43,17,32),
    element('game','Juego.exe','','frame',5,25,90,57),
    element('social','Comunidad.txt','¡Bienvenidos al stream!','text',5,87,90,8,28),
    element('bar','start','','taskbar',0,97.9166666667,100,2.0833333333),
  ]},
};
export function createVerticalLayout(template='gaming', theme='xp') {
  if (!Object.hasOwn(layoutTemplates,template) || !Object.hasOwn(themes,theme)) throw new Error('Plantilla inválida');
  return {theme,format:'portrait',background:'#245edb',transparent:true,elements:layoutTemplates[template].elements.map(e=>({...e}))};
}
export const defaultLayout = createVerticalLayout();
export function canvasSize(layout) {
  return {width:layout.canvasWidth ?? (layout.format==='portrait'?1080:1920),height:layout.canvasHeight ?? (layout.format==='portrait'?1920:1080)};
}
export function messengerCameraDimensions(side, width, height) {
  return {w: side / width * 100, h: side / height * 100};
}
export const maxBackgroundImageLength = 2000000;
export const maxIconImageLength = 120000;
export const maxLayoutImageLength = 6000000;
export const recommendedMaxElements = 30;
export const maxLayoutElements = 200;
export const layoutAssetImagePattern = /^\/notification-assets\/[a-f0-9]{64}\.(png|gif|jpg|webp)$/;
export const iconStyles = {
  theme:'Usar tema del layout',
  xp:'Acceso directo Windows',
  dark:'Oscuro',
  neon:'Neón',
  minimal:'Minimalista',
  midnight:'Medianoche',
  sunset:'Atardecer',
  ocean:'Océano',
  forest:'Bosque',
  candy:'Candy',
  retro:'Retro',
  aurora:'Aurora animada',
  synthwave:'Synthwave',
  pulse:'Pulso neón',
  lava:'Lava animada',
};
export function createIcon(id, index=1) { return {id,name:'Acceso '+index,image:'',size:64,labelPosition:'bottom',style:'theme'}; }
export function createIconRow(id) {
  return {id,title:'Fila de iconos',text:'',kind:'icons',x:5,y:86,w:84,h:10,fontSize:20,hidden:false,gap:20,align:'center',icons:Array.from({length:6},(_,i)=>createIcon(id+'-'+i,i+1))};
}
export const layoutShapes = { rect:'Rectángulo', ellipse:'Elipse', triangle:'Triángulo', line:'Línea' };
export const maxShapeStroke = 40;
export const maxShapeRadius = 400;
export const defaultShapeColor = '#7dd3fc';
export function createShapeElement(id, phaseFields = {}) {
  return {id,kind:'fill',title:'',text:'',shape:'rect',color:defaultShapeColor,stroke:'#0f172a',strokeWidth:0,radius:16,opacity:1,asBackground:false,x:10,y:25,w:40,h:25,fontSize:26,hidden:false,...phaseFields};
}
export const defaultClockColor = '#ffffff';
export const defaultDateColor = '#ffffff';
export function createClockElement(id, phaseFields = {}) {
  return {id,kind:'clock',title:'',text:'',timeFormat:defaultClockFormat,fontFamily:'mono',fontWeight:700,textAlign:'center',color:defaultClockColor,x:8,y:8,w:38,h:14,fontSize:64,hidden:false,...phaseFields};
}
export function createDateElement(id, phaseFields = {}) {
  return {id,kind:'date',title:'',text:'',dateFormat:defaultDateFormat,fontFamily:'mono',fontWeight:600,textAlign:'center',color:defaultDateColor,x:8,y:24,w:38,h:7,fontSize:34,hidden:false,...phaseFields};
}
function validRaster(image, maxLength) { return typeof image==='string' && image.length<=maxLength && (!image || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)); }
export function backgroundMode(layout) { return layout.transparent ? 'transparent' : (layout.backgroundMode || (layout.backgroundImage ? 'image' : 'color')); }
export function phaseBackgroundMode(layout, phase = 'both') {
  if (phase === 'welcome') {
    if (layout?.welcomeBackgroundMode !== undefined) return layout.welcomeBackgroundMode;
    if (layout?.welcomeBackground !== undefined) return 'color';
  }
  return backgroundMode(layout);
}
export function phaseBackground(layout, phase = 'both') {
  return phase === 'welcome' && layout?.welcomeBackground !== undefined ? layout.welcomeBackground : layout?.background;
}
export const backgroundFields = [
  {key:'x', label:'Posición X del fondo (px)', min:-32768, max:32768},
  {key:'y', label:'Posición Y del fondo (px)', min:-32768, max:32768},
  {key:'width', label:'Ancho del fondo (px)', min:1, max:32768},
  {key:'height', label:'Alto del fondo (px)', min:1, max:32768},
];

export function backgroundBounds(layout) {
  return {x:0, y:0, ...canvasSize(layout), ...layout.backgroundBounds};
}
export function validateLayout(input) {
  const customThemes=input?.customThemes===undefined?[]:validateCustomThemes(input.customThemes);
  if (!input || (!Object.hasOwn(themes, input.theme)&&!customThemes.some(theme=>theme.id===input.theme)) || !['landscape', 'portrait'].includes(input.format) || !/^#[0-9a-f]{6}$/i.test(input.background) || typeof input.transparent !== 'boolean' || !Array.isArray(input.elements) || input.elements.length > maxLayoutElements) throw new Error(input?.elements?.length > maxLayoutElements ? `Máximo ${maxLayoutElements} elementos por escena` : 'Layout inválido');
  const extras = {};
  if(input.canvasWidth!==undefined||input.canvasHeight!==undefined){
    for(const key of ['canvasWidth','canvasHeight']){
      if(!Number.isInteger(input[key])||input[key]<240||input[key]>7680)throw new Error('El lienzo debe medir entre 240 y 7680 píxeles por lado');
      extras[key]=input[key];
    }
  }
  const {width,height}=canvasSize(input);
  const ids = new Set();
  let imageLength=0;
  const elements = input.elements.map(e => {
    if (!e || typeof e.id !== 'string' || e.id.length > 80 || !e.id || ids.has(e.id) || typeof e.title !== 'string' || e.title.length > 80 || typeof e.text !== 'string' || e.text.length > 300 || !['text', 'frame', 'taskbar', 'icons', 'image', 'countdown', 'clock', 'date', 'fill', messengerCameraKind].includes(e.kind) || typeof e.hidden !== 'boolean') throw new Error('Elemento inválido');
    ids.add(e.id);
    const messenger=e.kind===messengerCameraKind;
    for (const [key, min, max] of [['x',0,99],['y',0,99],['w',e.kind==='fill'?1:5,100],['h',(e.kind==='taskbar'||e.kind==='fill')?1:5,100],['fontSize',10,maxLayoutFontSize]]) if (!Number.isFinite(e[key]) || e[key] < min || e[key] > max) throw new Error('Dimensiones inválidas');
    if (e.x + e.w > 100.001 || e.y + e.h > 100.001) throw new Error('El elemento debe estar dentro del lienzo');
    const result=Object.fromEntries(['id','title','text','kind','hidden','x','y','w','h','fontSize'].map(k => [k,e[k]]));
    if(e.cssClass!==undefined){
      if(typeof e.cssClass!=='string'||e.cssClass.length>60||(e.cssClass&&!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(e.cssClass)))throw new Error('Clase CSS inválida');
      if(e.cssClass)result.cssClass=e.cssClass;
    }
    if(e.kind==='text'){
      if(e.fontFamily!==undefined){
        if(!validLayoutFont(e.fontFamily)) throw new Error('Fuente de texto inválida');
        result.fontFamily=e.fontFamily;
      }
      if(e.fontWeight!==undefined){
        if(!layoutFontWeights.includes(e.fontWeight)) throw new Error('Grosor de texto inválido');
        result.fontWeight=e.fontWeight;
      }
      if(e.textAlign!==undefined){
        if(!['left','center','right'].includes(e.textAlign)) throw new Error('Alineación de texto inválida');
        result.textAlign=e.textAlign;
      }
      if(e.lineHeight!==undefined){
        if(!Number.isFinite(e.lineHeight)||e.lineHeight<0.8||e.lineHeight>2.5) throw new Error('Interlineado inválido');
        result.lineHeight=e.lineHeight;
      }
      if(e.letterSpacing!==undefined){
        if(!Number.isFinite(e.letterSpacing)||e.letterSpacing<-2||e.letterSpacing>20) throw new Error('Espaciado de texto inválido');
        result.letterSpacing=e.letterSpacing;
      }
      if(e.textTransform!==undefined){
        if(!['none','uppercase'].includes(e.textTransform)) throw new Error('Transformación de texto inválida');
        result.textTransform=e.textTransform;
      }
      if(e.fontStyle!==undefined){
        if(!['normal','italic'].includes(e.fontStyle)) throw new Error('Estilo de texto inválido');
        result.fontStyle=e.fontStyle;
      }
      if(e.textEffect!==undefined||textEffectColorKeys.some(key=>e[key]!==undefined)) Object.assign(result,validateTextEffect(e));
    }
    if(messenger&&e.frameColor!==undefined){
      if(typeof e.frameColor!=='string'||!/^#[0-9a-f]{6}$/i.test(e.frameColor))throw new Error('Color del marco de cámara inválido');
      result.frameColor=e.frameColor.toLowerCase();
    }
    if(messenger&&e.frameAnimated!==undefined){
      if(typeof e.frameAnimated!=='boolean')throw new Error('Animación del marco de cámara inválida');
      result.frameAnimated=e.frameAnimated;
    }
    if(e.xpControls!==undefined){
      if(!e.xpControls||!['text','frame'].includes(e.kind)||!['x','y'].every(key=>Number.isFinite(e.xpControls[key])&&e.xpControls[key]>=0&&e.xpControls[key]<=1))throw new Error('Posición de controles XP inválida');
      result.xpControls={x:e.xpControls.x,y:e.xpControls.y};
      if(e.xpControls.scale!==undefined){
        if(!Number.isFinite(e.xpControls.scale)||e.xpControls.scale<0.5||e.xpControls.scale>4)throw new Error('Tamaño de controles XP inválido');
        result.xpControls.scale=e.xpControls.scale;
      }
    }
    if(e.kind==='icons'){
      if(!Array.isArray(e.icons)||e.icons.length<1||e.icons.length>12||!Number.isFinite(e.gap)||e.gap<0||e.gap>120||!['start','center','end'].includes(e.align))throw new Error('Fila de iconos inválida');
      const iconIds=new Set();
      result.icons=e.icons.map(icon=>{
        if(!icon||typeof icon.id!=='string'||!icon.id||icon.id.length>100||iconIds.has(icon.id)||typeof icon.name!=='string'||icon.name.length>60||!validRaster(icon.image,maxIconImageLength)||!Number.isFinite(icon.size)||icon.size<16||icon.size>256||!['top','bottom'].includes(icon.labelPosition)||!Object.hasOwn(iconStyles,icon.style))throw new Error('Icono inválido');
        iconIds.add(icon.id);imageLength+=icon.image.length;
        return Object.fromEntries(['id','name','image','size','labelPosition','style'].map(k=>[k,icon[k]]));
      });
      result.gap=e.gap;result.align=e.align;
    }
    if(e.kind==='image'){
      if(typeof e.image!=='string'||!layoutAssetImagePattern.test(e.image))throw new Error('Imagen del elemento inválida');
      result.image=e.image;
      if(e.fit!==undefined){
        if(!['contain','cover','stretch'].includes(e.fit))throw new Error('Ajuste de imagen inválido');
        result.fit=e.fit;
      }
      if(e.asBackground!==undefined){
        if(typeof e.asBackground!=='boolean')throw new Error('Uso como fondo inválido');
        result.asBackground=e.asBackground;
      }
    }
    if(e.kind==='countdown'&&e.variant!==undefined){
      if(!['text','bar'].includes(e.variant))throw new Error('Estilo de cuenta regresiva inválido');
      result.variant=e.variant;
    }
    if(e.kind==='clock'){
      if(e.timeFormat!==undefined){
        if(typeof e.timeFormat!=='string'||e.timeFormat.length>maxClockFormatLength)throw new Error('Formato de reloj inválido');
        result.timeFormat=e.timeFormat;
      }
      if(e.fontFamily!==undefined){
        if(!validLayoutFont(e.fontFamily))throw new Error('Fuente de texto inválida');
        result.fontFamily=e.fontFamily;
      }
      if(e.fontWeight!==undefined){
        if(!layoutFontWeights.includes(e.fontWeight))throw new Error('Grosor de texto inválido');
        result.fontWeight=e.fontWeight;
      }
      if(e.textAlign!==undefined){
        if(!['left','center','right'].includes(e.textAlign))throw new Error('Alineación de texto inválida');
        result.textAlign=e.textAlign;
      }
      if(e.color!==undefined){
        if(typeof e.color!=='string'||!/^#[0-9a-f]{6}$/i.test(e.color))throw new Error('Color del reloj inválido');
        result.color=e.color.toLowerCase();
      }
    }
    if(e.kind==='date'){
      if(e.dateFormat!==undefined){
        if(typeof e.dateFormat!=='string'||e.dateFormat.length>maxDateFormatLength)throw new Error('Formato de fecha inválido');
        result.dateFormat=e.dateFormat;
      }
      if(e.fontFamily!==undefined){
        if(!validLayoutFont(e.fontFamily))throw new Error('Fuente de texto inválida');
        result.fontFamily=e.fontFamily;
      }
      if(e.fontWeight!==undefined){
        if(!layoutFontWeights.includes(e.fontWeight))throw new Error('Grosor de texto inválido');
        result.fontWeight=e.fontWeight;
      }
      if(e.textAlign!==undefined){
        if(!['left','center','right'].includes(e.textAlign))throw new Error('Alineación de texto inválida');
        result.textAlign=e.textAlign;
      }
      if(e.color!==undefined){
        if(typeof e.color!=='string'||!/^#[0-9a-f]{6}$/i.test(e.color))throw new Error('Color de la fecha inválido');
        result.color=e.color.toLowerCase();
      }
    }
    if(e.kind==='fill'){
      if(e.lineAngle!==undefined){
        if(!Number.isFinite(e.lineAngle)||e.lineAngle<0||e.lineAngle>maxLineAngle)throw new Error('Ángulo de la línea inválido');
        result.lineAngle=e.lineAngle;
      }
      if(e.preset!==undefined){
        if(typeof e.preset!=='string'||!/^[a-z0-9-]{1,40}$/.test(e.preset))throw new Error('Estilo de fondo inválido');
        result.preset=e.preset;
      }
      if(e.shape!==undefined){
        if(typeof e.shape!=='string'||!Object.hasOwn(layoutShapes,e.shape))throw new Error('Tipo de forma inválido');
        result.shape=e.shape;
      }
      if(e.color!==undefined){
        if(typeof e.color!=='string'||!/^#[0-9a-f]{6}$/i.test(e.color))throw new Error('Color de fondo inválido');
        result.color=e.color.toLowerCase();
      }
      if(e.stroke!==undefined){
        if(typeof e.stroke!=='string'||!/^#[0-9a-f]{6}$/i.test(e.stroke))throw new Error('Color del borde inválido');
        result.stroke=e.stroke.toLowerCase();
      }
      if(e.strokeWidth!==undefined){
        if(!Number.isFinite(e.strokeWidth)||e.strokeWidth<0||e.strokeWidth>maxShapeStroke)throw new Error('Grosor del borde inválido');
        result.strokeWidth=e.strokeWidth;
      }
      if(e.radius!==undefined){
        if(!Number.isFinite(e.radius)||e.radius<0||e.radius>maxShapeRadius)throw new Error('Radio de la forma inválido');
        result.radius=e.radius;
      }
      if(e.opacity!==undefined){
        if(!Number.isFinite(e.opacity)||e.opacity<0||e.opacity>1)throw new Error('Opacidad de la forma inválida');
        result.opacity=e.opacity;
      }
      if(e.asBackground!==undefined){
        if(typeof e.asBackground!=='boolean')throw new Error('Uso como fondo inválido');
        result.asBackground=e.asBackground;
      }
    }
    if(e.phase!==undefined){
      if(!['both','countdown','welcome'].includes(e.phase))throw new Error('Fase del elemento inválida');
      result.phase=e.phase;
    }
    return result;
  });
  if(input.customThemes!==undefined)extras.customThemes=customThemes;
  if (input.backgroundMode !== undefined) {
    if (!['transparent','color','image','video'].includes(input.backgroundMode)) throw new Error('Tipo de fondo inválido');
    extras.backgroundMode = input.backgroundMode;
  }
  if (input.backgroundFit !== undefined) {
    if (!['cover','contain','stretch'].includes(input.backgroundFit)) throw new Error('Ajuste de imagen inválido');
    extras.backgroundFit = input.backgroundFit;
  }
  if (input.backgroundBounds !== undefined) {
    const bounds = input.backgroundBounds;
    if (!bounds || typeof bounds !== 'object' || Array.isArray(bounds)) throw new Error('Geometría de fondo inválida');
    extras.backgroundBounds = {};
    for (const {key, min, max} of backgroundFields) {
      if (!Object.hasOwn(bounds, key)) continue;
      const value = bounds[key];
      if (!Number.isFinite(value) || value < min || value > max) throw new Error('Geometría de fondo inválida');
      extras.backgroundBounds[key] = value;
    }
  }
  if (input.backgroundImage !== undefined) {
    const image=input.backgroundImage;
    if (!validRaster(image,maxBackgroundImageLength) && !(typeof image==='string' && /^\/notification-assets\/[a-f0-9]{64}\.gif$/.test(image))) throw new Error('Imagen de fondo inválida o demasiado grande');
    extras.backgroundImage=image;
    imageLength+=image.length;
  }
  if (input.backgroundVideo !== undefined || input.backgroundMode === 'video') {
    const video = input.backgroundVideo;
    if (!(video === '' && input.backgroundMode !== 'video') && !(typeof video==='string' && /^\/notification-assets\/[a-f0-9]{64}\.(mp4|webm)$/.test(video))) throw new Error('Video de fondo inválido');
    extras.backgroundVideo = video;
  }
  if (input.welcomeBackgroundMode !== undefined) {
    if (!['transparent','color'].includes(input.welcomeBackgroundMode)) throw new Error('Tipo de fondo de bienvenida inválido');
    extras.welcomeBackgroundMode = input.welcomeBackgroundMode;
  }
  if (input.welcomeBackground !== undefined) {
    if (typeof input.welcomeBackground !== 'string' || !/^#[0-9a-f]{6}$/i.test(input.welcomeBackground)) throw new Error('Color de fondo de bienvenida inválido');
    extras.welcomeBackground = input.welcomeBackground;
  }
  if (input.themeColors !== undefined) {
    if (!input.themeColors || typeof input.themeColors !== 'object' || Array.isArray(input.themeColors)) throw new Error('Colores del tema inválidos');
    extras.themeColors = {};
    for (const [themeId, palette] of Object.entries(input.themeColors)) {
      if (!Object.hasOwn(themePalettes, themeId) || !palette || typeof palette !== 'object' || Array.isArray(palette)) throw new Error('Colores del tema inválidos');
      const clean = {};
      for (const { key } of themeColorRoles) {
        const color = palette[key];
        if (color === undefined) continue;
        if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Color del tema inválido');
        if (color.toLowerCase() !== themePalettes[themeId][key]) clean[key] = color.toLowerCase();
      }
      if (Object.keys(clean).length) extras.themeColors[themeId] = clean;
    }
    if (!Object.keys(extras.themeColors).length) delete extras.themeColors;
  }
  if(imageLength>maxLayoutImageLength)throw new Error('El conjunto de imágenes es demasiado grande. Quita algunas imágenes.');
  return { theme: input.theme, format: input.format, background: input.background, transparent: input.transparent, elements, ...extras };
}

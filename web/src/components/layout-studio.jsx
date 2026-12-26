import { useOutputOrigin } from '../hooks/use-output-origin';
import { FilePicker } from './ui/file-picker';
import { OutputLinks } from './output-controls';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useId } from 'react';
import { LayoutLibrary } from './layout-library';
import { Button, Card, Dialog, Select, Input, Textarea, Badge } from './ui';
import { ColorField, Field, RangeField, SettingsSection, SwitchList, ToggleRow } from './fields';
import { maxLayoutFontSize, maxLayoutElements, recommendedMaxElements, themes, themePalettes, themeColorRoles, themePalette, layoutTemplates, createVerticalLayout, isCameraWindow, phaseBackgroundMode, phaseBackground, backgroundBounds, createIconRow, canvasSize, messengerCameraKind, messengerCameraDimensions, layoutFonts, layoutFontStack, layoutFontWeights, layoutShapes, createShapeElement, maxShapeStroke, maxShapeRadius, defaultShapeColor, createClockElement, defaultClockColor, createDateElement, defaultDateColor } from '../../../shared/layout';
import { clockFormatPresets, dateFormatPresets, defaultClockFormat, defaultDateFormat, formatClock, formatClockDate, maxClockFormatLength, maxDateFormatLength } from '../../../shared/layout-clock';
import { lineChord, maxLineAngle, normalizeLineAngle } from '../../../shared/layout-geometry';
import { formatCountdown } from '../../../shared/intro-outro';
import { MessengerCameraFrame, MessengerCameraOpening, messengerCameraDefaultColor } from './messenger-camera-frame';
import { IconRow, IconRowEditor } from './icon-row';
import { CustomThemeEditor, ThemeSurface } from './custom-theme';
import { useLayoutAutosave } from '../hooks/use-layout-autosave';
import { useLayoutHistory } from '../hooks/use-layout-history';
import { LayoutNumberField } from './layout-number-field';
import { copiedSceneName, sceneNameTaken } from '../lib/layout-scenes';
import { gridTransform } from '../lib/layout-grid';
import { transformBackground } from '../lib/background-transform';
import { XpControls } from './xp-controls';
import { xpControlsBounds } from '../../../shared/xp-controls';
import { prepareImageElement } from '../lib/layout-image';
import { useStudio } from '../hooks/use-studio';
import { layoutOutputURL } from '../../../shared/layout-url';
import { AlertTriangle, AlignCenter, AlignLeft, AlignRight, AppWindow, Camera, ChevronDown, ChevronLeft, ChevronUp, CalendarDays, Clock, Copy, Eye, EyeOff, FolderOpen, Frame, Gamepad2, GripVertical, Image as ImageIcon, Layers, LayoutTemplate, Monitor, MousePointer2, Palette, PanelBottom, Pencil, Plus, Redo2, RotateCw, Save, SlidersHorizontal, Square, Timer, Trash2, Type, Undo2, Wand2, X } from 'lucide-react';
import './layout.css';
import { TextEffectSettings } from './text-effects';
import { textEffectColors } from '../../../shared/text-effects';
import { googleFontId } from '../../../shared/google-fonts';
import { NotificationFontResource, NotificationFonts, googleFontOptions } from './notification-fonts';

function useNow(active) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    let timer;
    const schedule = () => { timer = setTimeout(() => { setNow(new Date()); schedule(); }, 1020 - Date.now() % 1000); };
    const refresh = () => { clearTimeout(timer); setNow(new Date()); if (!document.hidden) schedule(); };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, [active]);
  return now;
}

function ReadoutContent({ kind, value, element, canvasWidth, fallbackColor }) {
  const align = element.textAlign || 'center';
  const scale = canvasWidth / 100;
  return <div className={'layout-'+kind} style={{fontFamily:layoutFontStack(element.fontFamily),color:element.color||fallbackColor,textAlign:align,alignItems:align==='left'?'flex-start':align==='right'?'flex-end':'center'}}>
    <span className={'layout-'+kind+'-value'} style={{fontSize:`${element.fontSize/scale}cqw`,fontWeight:element.fontWeight||700}}>{value}</span>
  </div>;
}

function ClockContent({ element, now, canvasWidth }) {
  return <ReadoutContent kind="clock" value={formatClock(now, element.timeFormat)} element={element} canvasWidth={canvasWidth} fallbackColor={defaultClockColor}/>;
}

function DateContent({ element, now, canvasWidth }) {
  return <ReadoutContent kind="date" value={formatClockDate(now, element.dateFormat)} element={element} canvasWidth={canvasWidth} fallbackColor={defaultDateColor}/>;
}

function ThemedTaskbar({element}) {
  return <div className="layout-title taskbar-strip" style={{display:'flex',alignItems:'center',justifyContent:'space-between',flex:'1 1 0',minHeight:0,paddingBlock:0,lineHeight:1,fontSize:`min(${element.fontSize}px, 78cqh)`}}>
    <span>{element.title}</span>
    {element.text&&<span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{element.text}</span>}
  </div>;
}

function shapeVars(element) {
  return {
    '--shape-fill': element.color || 'transparent',
    '--shape-stroke': element.stroke || 'transparent',
    '--shape-stroke-width': `${element.strokeWidth || 0}px`,
    '--shape-radius': `${element.radius || 0}px`,
    '--shape-opacity': element.opacity ?? 1,
  };
}

function ShapeVector({ shape, line }) {
  const common = { className: 'shape-fill shape-stroke', vectorEffect: 'non-scaling-stroke' };
  if (shape === 'ellipse') return <ellipse cx="50" cy="50" rx="49" ry="49" {...common}/>;
  if (shape === 'triangle') return <polygon points="50,3 97,97 3,97" {...common}/>;
  return <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} className="shape-stroke" vectorEffect="non-scaling-stroke" strokeLinecap="round"/>;
}

function ShapeContent({ element, canvasWidth, canvasHeight }) {
  if (element.preset) return <div className={'layout-fill'+(element.preset?' preset-'+element.preset:'')} style={{backgroundColor:element.color||undefined}}/>;
  const shape = element.shape || 'rect';
  if (shape === 'rect') return <div className="layout-fill"><div className="layout-shape layout-shape-rect"/></div>;
  let line;
  if (shape === 'line') {
    const boxWidth = element.w * canvasWidth / 100, boxHeight = element.h * canvasHeight / 100;
    const { dx, dy } = lineChord(element.lineAngle ?? 0, boxWidth, boxHeight);
    const dxPercent = dx / boxWidth * 100, dyPercent = dy / boxHeight * 100;
    line = { x1: 50 - dxPercent, y1: 50 - dyPercent, x2: 50 + dxPercent, y2: 50 + dyPercent };
  }
  return <div className="layout-fill"><svg className={'layout-shape-vector shape-'+shape} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><ShapeVector shape={shape} line={line}/></svg></div>;
}

function BackgroundShape({ element, width, height }) {
  const shape = element.shape || 'rect';
  const x = element.x * width / 100, y = element.y * height / 100, w = element.w * width / 100, h = element.h * height / 100;
  const common = { className: 'layout-shape-bg'+(shape==='line'?' is-line':''), vectorEffect: 'non-scaling-stroke' };
  let vector;
  if (shape === 'ellipse') vector = <ellipse cx={x+w/2} cy={y+h/2} rx={w/2} ry={h/2} {...common}/>;
  else if (shape === 'triangle') vector = <polygon points={`${x+w/2},${y} ${x+w},${y+h} ${x},${y+h}`} {...common}/>;
  else if (shape === 'line') {
    const { dx, dy } = lineChord(element.lineAngle ?? 0, w, h);
    vector = <line x1={x+w/2-dx} y1={y+h/2-dy} x2={x+w/2+dx} y2={y+h/2+dy} {...common} strokeLinecap="round"/>;
  }
  else vector = <rect x={x} y={y} width={w} height={h} rx={element.radius || 0} {...common}/>;
  return <g data-element-id={element.id} data-shape={shape} className={element.cssClass||undefined} style={shapeVars(element)}>{vector}</g>;
}

function xpTitleHeight(element) {
  return element.kind==='frame' ? Math.max(29,Math.ceil(element.fontSize*1.2)+4) : 29;
}

function XpElement({ element, document, remove, update, select }) {
  if (element.kind === 'taskbar') {
    const {width,height} = canvasSize(document);
    const scale = element.h * height / 100 / 30;
    return <div className="xp-taskbar-surface" style={{width:element.w*width/100/scale,height:30,transform:`scale(${scale})`,transformOrigin:'top left'}}>
      <span className={'start '+(element.title==='start'?'reference-start':'custom-start')} aria-label={element.title}>{element.title!=='start'&&<><span className="xp-start-flag"/><span className="xp-start-label">{element.title}</span></>}</span>
      <div className="task-apps">{document.elements.filter(e=>e.kind!=='taskbar'&&e.kind!=='icons'&&e.kind!=='image'&&e.kind!=='text'&&e.kind!=='fill'&&e.kind!==messengerCameraKind&&!e.hidden).map((e,i)=><span className="task-tab" key={e.id}><span className={'xp-task-icon '+(i===1?'xp-task-recycle':'xp-task-folder')}/><span className="task-caption">{e.title}</span></span>)}</div>
      {element.text&&<span className="clock">{element.text}</span>}
    </div>;
  }
  const titleHeight=xpTitleHeight(element);
  return <><div className="xp-title" style={{height:titleHeight,fontSize:element.kind==='frame'?element.fontSize:undefined}}><span className="window-app-icon" aria-hidden="true"/><span className="title-text">{element.title}</span></div><div className="xp-content clear" style={{height:`calc(100% - ${titleHeight}px)`,fontSize:element.fontSize,backgroundColor:'transparent'}}>{element.text}</div><XpControls element={element} document={document} remove={remove} update={update} select={select}/></>;
}

const backgroundSelection = Symbol('fondo');
const backgroundHandles = [
  ['nw',0,0,'superior izquierda'], ['n',50,0,'superior'], ['ne',100,0,'superior derecha'],
  ['w',0,50,'izquierda'], ['e',100,50,'derecha'],
  ['sw',0,100,'inferior izquierda'], ['s',50,100,'inferior'], ['se',100,100,'inferior derecha'],
];
const elementHandles = [
  ['nw','superior izquierda',{left:0,top:0,cursor:'nwse-resize'}],
  ['n','superior',{left:'50%',top:0,transform:'translateX(-50%)',cursor:'ns-resize'}],
  ['ne','superior derecha',{right:0,top:0,cursor:'nesw-resize'}],
  ['w','izquierda',{left:0,top:'50%',transform:'translateY(-50%)',cursor:'ew-resize'}],
  ['e','derecha',{right:0,top:'50%',transform:'translateY(-50%)',cursor:'ew-resize'}],
  ['sw','inferior izquierda',{left:0,bottom:0,cursor:'nesw-resize'}],
  ['s','inferior',{left:'50%',bottom:0,transform:'translateX(-50%)',cursor:'ns-resize'}],
  ['se','inferior derecha',{right:0,bottom:0,cursor:'nwse-resize'}],
];

export function LayoutCanvas({ document, selected, select, update, updateBackground, remove, selectedIcon, selectIcon, grid=false, gridSize=8, countdown=null, phase='both' }) {
  const customTheme=document.customThemes?.find(theme=>theme.id===document.theme);
  const palette=themePalette(document);
  const themeVars=palette?{'--layout-accent':palette.accent,'--layout-surface':palette.surface,'--layout-title':palette.title,'--layout-text':palette.text}:undefined;
  const canvasId=useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const visibleElements=document.elements.filter(e=>!e.hidden&&(!e.phase||e.phase==='both'||phase==='both'||e.phase===phase));
  const googleFonts=[...new Set((document.elements ?? []).map(e=>e.fontFamily).filter(family=>googleFontId(family)))];
  const openings=visibleElements.filter(e=>e.kind!=='taskbar'&&e.kind!=='icons'&&e.kind!=='image'&&e.kind!=='countdown'&&e.kind!=='clock'&&e.kind!=='date'&&e.kind!=='fill'&&e.kind!=='text');
  const backgroundLayers=visibleElements.filter(e=>e.asBackground&&(e.kind==='image'||e.kind==='fill'));
  const preserveAspect=fit=>fit==='stretch'?'none':fit==='contain'?'xMidYMid meet':'xMidYMid slice';
  // Rebind the SVG resource when a cutout is removed so composited media repaints too.
  const maskId=canvasId+'-mask-'+openings.length;
  const canvas = useRef(null), plane = useRef(null), drag = useRef(null);
  const [scale,setScale] = useState(1);
  const [apertures,setApertures]=useState(null);
  const {width,height} = canvasSize(document);
  const now = useNow(visibleElements.some(e=>e.kind==='clock'||e.kind==='date'));
  const countdownDuration = Number(countdown?.durationMs) || 0;
  const countdownRemaining = Number(countdown?.remainingMs) || 0;
  const countdownProgress = countdownDuration > 0 ? Math.min(1, Math.max(0, 1 - countdownRemaining / countdownDuration)) : 0;
  const [previewBounds,setPreviewBounds] = useState(null);
  const bounds = {...backgroundBounds(document), ...previewBounds};
  const backgroundForPhase = phaseBackgroundMode(document, phase);
  const backgroundFill = phaseBackground(document, phase);
  const editingBackground = updateBackground && backgroundForPhase!=='transparent';
  useLayoutEffect(()=>{
    const resize=()=>{if(canvas.current?.clientWidth&&canvas.current.clientHeight){setScale(Math.min(canvas.current.clientWidth/width,canvas.current.clientHeight/height));}};
    resize(); const observer=new ResizeObserver(resize);observer.observe(canvas.current);return ()=>observer.disconnect();
  },[width,height]);
  useLayoutEffect(()=>{
    if(!customTheme){setApertures(null);return;}
    let observer;
    const timer=setTimeout(()=>{
      const root=plane.current?.querySelector('.custom-theme-host')?.shadowRoot;
      if(!root)return;
      const contents=[...root.querySelectorAll('.layout-item:not(.taskbar) .layout-content')];
      const measure=()=>{
        const bounds=plane.current.getBoundingClientRect();
        if(!bounds.width||!bounds.height)return;
        const next=contents.map(content=>{const rect=content.getBoundingClientRect();return {id:content.parentElement.dataset.elementId,x:(rect.left-bounds.left)*width/bounds.width,y:(rect.top-bounds.top)*height/bounds.height,w:rect.width*width/bounds.width,h:rect.height*height/bounds.height};});
        setApertures(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next);
      };
      measure();observer=new ResizeObserver(measure);contents.forEach(content=>observer.observe(content));
    },0);
    return ()=>{clearTimeout(timer);observer?.disconnect();};
  },[document,customTheme,width,height,scale]);
  const begin = (event, element, resize = false) => {
    if (!update || event.button !== 0 || drag.current) return;
    event.stopPropagation(); select(element.id);
    if(element.kind==='icons'&&event.currentTarget.dataset?.elementId)selectIcon?.(element.id,event.target.closest('[data-icon-id]')?.dataset.iconId||element.icons[0].id);
    canvas.current.focus({ preventScroll: true });
    const rect = plane.current.getBoundingClientRect();
    drag.current = { element, resize, x: event.clientX, y: event.clientY, rect };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const beginRotate = (event, element) => {
    if (!update || event.button !== 0 || drag.current) return;
    event.preventDefault(); event.stopPropagation(); select(element.id);
    canvas.current.focus({ preventScroll: true });
    const rect = plane.current.getBoundingClientRect();
    const cx = rect.left + (element.x + element.w / 2) / 100 * rect.width;
    const cy = rect.top + (element.y + element.h / 2) / 100 * rect.height;
    drag.current = { element, rotate: true, rect, cx, cy, startPointer: Math.atan2(event.clientY - cy, event.clientX - cx) * 180 / Math.PI, startAngle: element.lineAngle ?? 0, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const beginBackground = (event,handle='move') => {
    if (!editingBackground || event.button !== 0 || drag.current) return;
    const rect = plane.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    event.preventDefault();
    event.stopPropagation();
    select(backgroundSelection);
    canvas.current.focus({preventScroll:true});
    canvas.current.setPointerCapture(event.pointerId);
    drag.current = {handle,bounds,rect,x:event.clientX,y:event.clientY,pointerId:event.pointerId};
  };
  const end = (event,save) => {
    const d = drag.current;
    if (d?.handle) {
      if (d.pointerId !== event.pointerId) return;
      if (save && d.patch && Object.keys(d.patch).some(key=>d.patch[key]!==d.bounds[key])) updateBackground(d.patch);
      setPreviewBounds(null);
    }
    drag.current=null;
  };
  const move = event => {
    const d = drag.current; if (!d || (d.handle && event.pointerId!==d.pointerId)) return;
    if(!d.moving&&Math.hypot(event.clientX-d.x,event.clientY-d.y)<3)return;
    d.moving=true;
    if (d.rotate) {
      const pointer = Math.atan2(event.clientY - d.cy, event.clientX - d.cx) * 180 / Math.PI;
      let angle = normalizeLineAngle(d.startAngle + pointer - d.startPointer);
      if (event.shiftKey) angle = normalizeLineAngle(Math.round(angle / 15) * 15);
      update(d.element.id, { lineAngle: angle });
      return;
    }
    const dx=(event.clientX-d.x)/d.rect.width*width,dy=(event.clientY-d.y)/d.rect.height*height;
    if (d.handle) {
      const lock = d.handle==='move' && event.shiftKey;
      d.patch = transformBackground(d.bounds,d.handle,lock&&Math.abs(dx)<Math.abs(dy)?0:dx,lock&&Math.abs(dx)>=Math.abs(dy)?0:dy,grid&&!event.altKey?gridSize:1);
      setPreviewBounds(d.patch);
      return;
    }
    update(d.element.id,gridTransform(d.element,dx,dy,width,height,{resize:d.resize,step:gridSize,snap:grid&&!event.altKey,lockAxis:event.shiftKey}));
  };
  const clearSelection = event => {
    if (!update || event.button !== 0 || drag.current) return;
    if (event.target.closest?.('.layout-item, .background-selection')) return;
    select?.(null);
  };
  return <div ref={canvas} tabIndex={update?0:undefined} aria-label={update?'Pantalla editable. Selecciona un elemento y pulsa Supr para eliminarlo.':undefined} onPointerDown={clearSelection} className={`layout-canvas theme-${customTheme?'custom':document.theme} ${update?'editable':''}`} style={{aspectRatio:`${width} / ${height}`,...themeVars}} onPointerMove={move} onPointerUp={event=>end(event,true)} onPointerCancel={event=>end(event,false)} onLostPointerCapture={event=>{if(event.target===canvas.current)end(event,false);}}>
    {googleFonts.map(family => <NotificationFontResource key={family} family={family}/>)}
    <div ref={plane} className="layout-plane" data-width={width} data-height={height} style={{width,height,transform:`translate(-50%, -50%) scale(${scale})`}}><ThemeSurface theme={customTheme}>
    {(backgroundForPhase!=='transparent'||backgroundLayers.length>0)&&<svg className="layout-background" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><defs><mask key={maskId} id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}><rect width={width} height={height} fill="white"/>{openings.map(e=>{
      if(e.kind===messengerCameraKind)return <MessengerCameraOpening key={e.id} element={e} width={width} height={height}/>;
      // Luna's transparent opening starts below the title, inside the 3px frame.
      // Cutting the entire outer rectangle also removes the background at rounded corners.
      const opening=customTheme&&apertures?.find(a=>a.id===e.id);if(opening)return <rect key={e.id} x={opening.x} y={opening.y} width={opening.w} height={opening.h} fill="black"/>;
      const xp=document.theme==='xp';
      return <rect key={e.id} x={e.x*width/100+(xp?3:0)} y={e.y*height/100+(xp?xpTitleHeight(e):0)} width={Math.max(0,e.w*width/100-(xp?6:0))} height={Math.max(0,e.h*height/100-(xp?xpTitleHeight(e)+3:0))} rx={xp?0:7} fill="black"/>;
    })}</mask></defs><g mask={openings.length?`url(#${maskId})`:undefined}>
      {backgroundForPhase!=='transparent'&&<rect {...bounds} fill={backgroundFill}/>}
      {backgroundForPhase==='image'&&document.backgroundImage&&<image href={document.backgroundImage} {...bounds} preserveAspectRatio={preserveAspect(document.backgroundFit)}/>}
      {backgroundForPhase==='video'&&<foreignObject {...bounds}>
        <video src={document.backgroundVideo} muted autoPlay loop playsInline style={{display:'block',width:'100%',height:'100%',objectFit:document.backgroundFit==='stretch'?'fill':document.backgroundFit||'cover'}}/>
      </foreignObject>}
      {backgroundLayers.map(e=>e.kind==='image'
        ? <image key={e.id} href={e.image} x={e.x*width/100} y={e.y*height/100} width={e.w*width/100} height={e.h*height/100} preserveAspectRatio={preserveAspect(e.fit)}/>
        : <BackgroundShape key={e.id} element={e} width={width} height={height}/>)}
    </g>{editingBackground&&<rect {...bounds} fill="transparent" style={{pointerEvents:'all',cursor:'move',touchAction:'none'}} onPointerDown={event=>beginBackground(event)}/>}</svg>}
    {visibleElements.map(e=>{
      const text=e.kind==='text';
      const effectColors=text?textEffectColors(e):null;
      const textStyle=text?{
        fontFamily:layoutFontStack(e.fontFamily),
        fontStyle:e.fontStyle||'normal',
        textAlign:e.textAlign||'left',
        lineHeight:e.lineHeight??1.2,
        letterSpacing:e.letterSpacing?`${e.letterSpacing/(width/100)}cqw`:undefined,
        textTransform:e.textTransform||'none',
        color:effectColors[0],
        ...Object.fromEntries(effectColors.map((color,index)=>['--sb-fx-'+(index+1),color])),
      }:null;
      const className=`${e.kind===messengerCameraKind?'':text?'layout-text-item layout-text-box':e.kind==='icons'?'layout-icon-row':e.kind==='image'?'layout-image-item'+(e.asBackground?' is-background':''):e.kind==='countdown'?'layout-countdown-item':e.kind==='clock'?'layout-clock-item':e.kind==='date'?'layout-date-item':e.kind==='fill'?'layout-fill-item'+(e.asBackground?' is-background':''):document.theme==='xp'?(e.kind==='taskbar'?'editable-taskbar':'xp-window'):'layout-element'} layout-item ${e.kind} ${selected===e.id?'selected':''}${e.cssClass?' '+e.cssClass:''}`;
      return <div key={e.id} data-element-id={e.id} data-shape={e.kind==='fill'?(e.shape||'rect'):undefined} data-text-effect={text?(e.textEffect||'solid'):undefined} className={className} style={{containerType:e.kind==='taskbar'&&document.theme!=='xp'?'size':undefined,left:e.x+'%',top:e.y+'%',width:e.w+'%',height:e.h+'%',zIndex:e.asBackground?0:document.elements.indexOf(e),backgroundColor:customTheme?undefined:'transparent',...(e.kind==='fill'?shapeVars(e):null),...(textStyle||{})}} onPointerDown={event=>begin(event,e)}>
      {text?<>
        {e.title&&<div className="layout-title layout-text-title" style={{fontSize:`${Math.max(10,Math.round(e.fontSize*.72))/(width/100)}cqw`,fontWeight:800}}><span className="title-text sb-text-fx">{e.title}</span></div>}
        <div className="layout-content layout-text-body" style={{fontSize:`${e.fontSize/(width/100)}cqw`,fontWeight:e.fontWeight||600,backgroundColor:customTheme?undefined:'transparent'}}><span className="sb-text-fx">{e.text}</span></div>
      </>:e.kind==='fill'?(e.asBackground?null:<ShapeContent element={e} canvasWidth={width} canvasHeight={height}/>):e.kind==='countdown'?(e.variant==='bar'?<div className="layout-countdown-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(countdownProgress*100)}><span className="layout-countdown-bar-fill" style={{width:`${countdownProgress*100}%`}}/></div>:<div className="layout-countdown" style={{fontSize:`${e.fontSize / (width/100)}cqw`}}>{e.title&&<span className="layout-countdown-label">{e.title}</span>}<strong className="layout-countdown-value">{formatCountdown(countdown?.remainingMs ?? countdown?.durationMs ?? 0)}</strong>{e.text&&<span className="layout-countdown-note">{e.text}</span>}</div>):e.kind==='clock'?<ClockContent element={e} now={now} canvasWidth={width}/>:e.kind==='date'?<DateContent element={e} now={now} canvasWidth={width}/>:e.kind==='image'?(e.asBackground?null:<img className="layout-image" src={e.image} alt="" draggable={false} style={{objectFit:e.fit||'cover'}}/>):e.kind===messengerCameraKind?<MessengerCameraFrame theme={document.theme} color={e.frameColor} animated={e.frameAnimated}/>:e.kind==='icons'?<IconRow row={e} theme={document.theme} selectedIcon={selected===e.id?selectedIcon:null} onSelect={update?iconId=>selectIcon?.(e.id,iconId):undefined}/>:document.theme==='xp'?<XpElement element={e} document={document} remove={remove} update={update} select={select}/>:e.kind==='taskbar'?<ThemedTaskbar element={e}/>: <><div className="layout-title" style={e.kind==='frame'?{fontSize:e.fontSize,lineHeight:1.2,minHeight:'1.2em'}:undefined}><span>{e.title}</span></div>
      <div className="layout-content" style={{fontSize:`${e.fontSize / (width/100)}cqw`,backgroundColor:customTheme?undefined:'transparent',color:customTheme?undefined:'#fff'}}>{e.text}</div></>}
      {update&&selected===e.id&&elementHandles.map(([handle,label,style])=><button key={handle} className="layout-resize" data-handle={handle} style={style} aria-label={`Redimensionar desde ${label}`} onPointerDown={event=>begin(event,e,handle)}/>)}
      {update&&selected===e.id&&<button className="layout-move-handle" aria-label="Mover elemento" onPointerDown={event=>begin(event,e)}><MousePointer2 size="65%"/></button>}
      {update&&selected===e.id&&e.kind==='fill'&&e.shape==='line'&&<button className="layout-rotate-handle" aria-label="Rotar línea" title="Rotar línea · Mayús para pasos de 15°" onPointerDown={event=>beginRotate(event,e)}><RotateCw size="70%"/></button>}
      {update&&(e.kind===messengerCameraKind||(e.kind==='frame'&&!e.text))&&<div className={'layout-source-placeholder '+(isCameraWindow(e)?'camera':'game')} style={e.kind===messengerCameraKind?{inset:'8%',padding:0}:document.theme==='xp'?{top:xpTitleHeight(e),fontSize:e.fontSize}:undefined}>{isCameraWindow(e)?<Camera/>:<Gamepad2/>}<strong>{e.title}</strong>{e.kind!==messengerCameraKind&&<span>Interior transparente · fuente debajo del overlay</span>}</div>}
    </div>})}</ThemeSurface>
    {editingBackground&&selected===backgroundSelection&&<div className="background-selection"
      style={{left:bounds.x,top:bounds.y,width:bounds.width,height:bounds.height,'--preview-pixel':1/scale+'px'}}>
      {backgroundHandles.map(([direction,x,y,label])=><span key={direction} data-handle={direction} title={'Redimensionar desde la parte '+label}
        className="background-handle" style={{left:x+'%',top:y+'%',cursor:direction+'-resize'}} onPointerDown={event=>beginBackground(event,direction)}/>)}
      <span className="background-move" title="Mover fondo" onPointerDown={event=>beginBackground(event)}><MousePointer2 size="65%"/></span>
    </div>}
    {update&&grid&&<svg className="layout-grid-overlay" width={width} height={height} aria-hidden="true"><defs><pattern id={'grid-'+maskId} width={gridSize} height={gridSize} patternUnits="userSpaceOnUse"><path d={`M ${gridSize} 0 H 0 V ${gridSize}`} fill="none" stroke="#a7c5e9" strokeOpacity=".22" strokeWidth={Math.min(2,1/scale)}/></pattern></defs><rect width="100%" height="100%" fill={`url(#grid-${maskId})`}/></svg>}</div>
  </div>;
}

export function LayoutOutput({ compositionId }) {
  const { state } = useStudio('layout');
  useEffect(()=>{ document.documentElement.classList.add('layout-output'); return ()=>document.documentElement.classList.remove('layout-output'); },[]);
  const layout = state?.tools.layout;
  const outputDocument = compositionId === null
    ? layout?.document
    : layout?.compositions?.find(item => item.id === compositionId)?.document;
  return outputDocument ? <LayoutCanvas document={outputDocument}/> : null;
}

const elementKinds = {
  text: { label: 'Texto', Icon: Type },
  frame: { label: 'Ventana', Icon: Frame },
  taskbar: { label: 'Barra inferior', Icon: PanelBottom },
  icons: { label: 'Fila de iconos', Icon: AppWindow },
  image: { label: 'GIF o imagen', Icon: ImageIcon },
  countdown: { label: 'Cuenta regresiva', Icon: Timer },
  clock: { label: 'Reloj', Icon: Clock },
  date: { label: 'Fecha', Icon: CalendarDays },
  fill: { label: 'Forma', Icon: Square },
  [messengerCameraKind]: { label: 'Cámara flotante', Icon: Camera },
};
const elementKind = kind => elementKinds[kind] ?? { label: 'Elemento', Icon: Square };
const elementDisplayName = element => {
  if(element.kind==='taskbar'&&element.title==='start')return elementKind('taskbar').label;
  if(element.kind==='countdown'&&element.variant==='bar')return element.title||'Barra de carga';
  if(element.kind==='clock')return element.title||'Reloj';
  if(element.kind==='date')return element.title||'Fecha';
  if(element.kind==='text'&&!element.title)return (element.text||'').trim().split('\n')[0].slice(0,40)||elementKind('text').label;
  if(element.kind==='fill'&&!element.title)return layoutShapes[element.shape||'rect']||elementKind('fill').label;
  return element.title || elementKind(element.kind).label;
};
const backgroundLabels = { transparent: 'Sin fondo', color: 'Color', image: 'Imagen', video: 'Video' };
const inPhase = (element, phase) => !element?.phase || element.phase === 'both' || phase === 'both' || element.phase === phase;

const alignOptions = [['left', 'Izquierda', AlignLeft], ['center', 'Centro', AlignCenter], ['right', 'Derecha', AlignRight]];
const weightLabels = { 400: 'Normal', 500: 'Medio', 600: 'Seminegrita', 700: 'Negrita', 800: 'Extra', 900: 'Negra' };

function AlignButtons({ value, onChange, label }) {
  return <div className="layout-text-align" role="group" aria-label={label}>
    {alignOptions.map(([align, name, Icon]) => <Button key={align} size="sm" variant={value === align ? 'default' : 'outline'}
      aria-pressed={value === align} aria-label={`Alinear a la ${name.toLowerCase()}`} title={`Alinear a la ${name.toLowerCase()}`}
      onClick={() => onChange(align)}><Icon size={14}/>{name}</Button>)}
  </div>;
}

function ShapeControls({ element, change, setBackground }) {
  const shape = element.shape || 'rect';
  const strokeWidth = element.strokeWidth ?? 0;
  const lineAngle = element.lineAngle ?? 0;
  const setShape = next => change(next === 'line' && strokeWidth === 0 ? { shape: next, strokeWidth: 6, stroke: element.stroke || element.color || '#0f172a' } : { shape: next });
  const strokeLabel = shape === 'line' ? 'Color de la línea' : 'Color del borde';
  return <SettingsSection title="Forma" className="layout-prop-group">
    {element.preset
      ? <p className="layout-note">Esta forma usa un estilo predefinido del tema. Puedes ajustar sus colores desde el CSS del tema.</p>
      : <div className="field-stack">
        <Field label="Tipo">{id => <Select id={id} value={shape} onChange={e=>setShape(e.target.value)}>{Object.entries(layoutShapes).map(([id,name])=><option key={id} value={id}>{name}</option>)}</Select>}</Field>
        <div className="color-field-grid">
          {shape !== 'line' && <ColorField label="Relleno" value={element.color||defaultShapeColor} onChange={value=>change({color:value})}/>}
          <ColorField label={strokeLabel} value={element.stroke||'#0f172a'} onChange={value=>change({stroke:value})}/>
        </div>
        <LayoutNumberField label={shape==='line'?'Grosor de la línea':'Grosor del borde'} ariaLabel={shape==='line'?'Grosor de la línea (px)':'Grosor del borde (px)'} hint="En píxeles." value={strokeWidth} min={0} max={maxShapeStroke} onChange={value=>change({strokeWidth:value})}/>
        {shape === 'line' && <>
          <RangeField label="Ángulo" hint="0° es horizontal y 90° vertical. También puedes arrastrar el tirador giratorio de la línea; mantén Mayús para pasos de 15°." min={0} max={maxLineAngle} step={1} value={Math.round(lineAngle)} display={value=>value+'°'} onChange={value=>change({lineAngle:value})}/>
          <div className="layout-inline-actions"><Button variant="outline" size="sm" onClick={()=>change({lineAngle:0})}>Restablecer 0°</Button></div>
        </>}
        {shape === 'rect' && <LayoutNumberField label="Radio de esquinas" ariaLabel="Radio de esquinas (px)" hint="En píxeles." value={element.radius??0} min={0} max={maxShapeRadius} onChange={value=>change({radius:value})}/>}
      </div>}
    <RangeField label="Opacidad" hint="0 = transparente; 100 = opaco." min={0} max={100} value={Math.round((element.opacity??1)*100)} display={value=>value+' %'} onChange={value=>change({opacity:value/100})}/>
    <SwitchList>
      <ToggleRow label="Usar como fondo" description="Se recorta en los interiores de las ventanas y no tapa la cámara." checked={element.asBackground??false} onCheckedChange={setBackground}/>
    </SwitchList>
  </SettingsSection>;
}

function ReadoutStyleControls({ element, change, title, sizeLabel, alignLabel, fonts, api, online }) {
  const align = element.textAlign || 'center';
  return <>
    <SettingsSection title={title} className="layout-prop-group">
      <div className="field-stack">
        <Field label="Fuente">{id => <Select id={id} value={element.fontFamily||'mono'} onChange={e=>change({fontFamily:e.target.value})}>{[...layoutFonts,...googleFontOptions(fonts,element.fontFamily)].map(([id,name])=><option key={id} value={id}>{name}</option>)}</Select>}</Field>
        <NotificationFonts fonts={fonts} api={api} online={online} select={value=>change({fontFamily:value})}/>
        <LayoutNumberField key={element.id+'-font-size'} label={sizeLabel} ariaLabel={`${sizeLabel} (px)`} hint="En píxeles." value={element.fontSize} min={10} max={maxLayoutFontSize} onChange={value=>change({fontSize:value})}/>
        <Field label="Grosor">{id => <Select id={id} value={element.fontWeight||700} onChange={e=>change({fontWeight:Number(e.target.value)})}>{layoutFontWeights.map(value=><option key={value} value={value}>{weightLabels[value]}</option>)}</Select>}</Field>
        <AlignButtons value={align} label={alignLabel} onChange={value=>change({textAlign:value})}/>
      </div>
    </SettingsSection>
    <SettingsSection title="Color" className="layout-prop-group">
      <div className="color-field-grid">
        <ColorField label="Texto" value={element.color||defaultClockColor} onChange={value=>change({color:value})}/>
      </div>
    </SettingsSection>
  </>;
}

function PhaseControl({ element, change, showPhases }) {
  return showPhases ? <Field label="Mostrar en">{id => <Select id={id} value={element.phase||'both'} onChange={e=>change({phase:e.target.value==='both'?undefined:e.target.value})}><option value="both">Cuenta regresiva y bienvenida</option><option value="countdown">Solo cuenta regresiva</option><option value="welcome">Solo bienvenida</option></Select>}</Field> : null;
}

function ClockControls({ element, change, showPhases, fonts, api, online }) {
  const format = element.timeFormat ?? defaultClockFormat;
  const [customFormat, setCustomFormat] = useState(() => !clockFormatPresets.some(item => item.format === format));
  const preset = customFormat ? 'custom' : (clockFormatPresets.find(item => item.format === format)?.id || 'custom');
  const formatHint = 'Usa HH (24 h), hh (12 h), mm, ss y A (AM/PM). Escribe entre corchetes el texto literal: [Hora] HH:mm.';
  return <>
    <SettingsSection title="Reloj" className="layout-prop-group">
      <div className="field-stack">
        <Field label="Formato de hora">{id => <Select id={id} value={preset} onChange={e=>{
          if(e.target.value==='custom'){setCustomFormat(true);return;}
          setCustomFormat(false);
          change({timeFormat:clockFormatPresets.find(item=>item.id===e.target.value).format});
        }}>
          {clockFormatPresets.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
          <option value="custom">Personalizado</option>
        </Select>}</Field>
        {preset==='custom' && <Field label="Formato personalizado" hint={formatHint}>{id => <Input id={id} maxLength={maxClockFormatLength} value={format} placeholder="HH:mm:ss" onChange={e=>change({timeFormat:e.target.value})}/>}</Field>}
        <PhaseControl element={element} change={change} showPhases={showPhases}/>
      </div>
    </SettingsSection>
    <ReadoutStyleControls element={element} change={change} title="Tipografía del reloj" sizeLabel="Tamaño de la hora" alignLabel="Alineación del reloj" fonts={fonts} api={api} online={online}/>
  </>;
}

function DateControls({ element, change, showPhases, fonts, api, online }) {
  const format = element.dateFormat ?? defaultDateFormat;
  const [customFormat, setCustomFormat] = useState(() => !dateFormatPresets.some(item => item.format === format));
  const preset = customFormat ? 'custom' : (dateFormatPresets.find(item => item.format === format)?.id || 'custom');
  const formatHint = 'Usa dd o d para el día, mm o m para el mes, yyyy o yy para el año, mmmm o mmm para el mes en letras. Escribe entre corchetes el texto literal: [Año] yyyy.';
  return <>
    <SettingsSection title="Fecha" className="layout-prop-group">
      <div className="field-stack">
        <Field label="Formato de fecha">{id => <Select id={id} value={preset} onChange={e=>{
          if(e.target.value==='custom'){setCustomFormat(true);return;}
          setCustomFormat(false);
          change({dateFormat:dateFormatPresets.find(item=>item.id===e.target.value).format});
        }}>
          {dateFormatPresets.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
          <option value="custom">Personalizado</option>
        </Select>}</Field>
        {preset==='custom' && <Field label="Formato personalizado" hint={formatHint}>{id => <Input id={id} maxLength={maxDateFormatLength} value={format} placeholder="dd.mm.yyyy" onChange={e=>change({dateFormat:e.target.value})}/>}</Field>}
        <PhaseControl element={element} change={change} showPhases={showPhases}/>
      </div>
    </SettingsSection>
    <ReadoutStyleControls element={element} change={change} title="Tipografía de la fecha" sizeLabel="Tamaño de la fecha" alignLabel="Alineación de la fecha" fonts={fonts} api={api} online={online}/>
  </>;
}

function TextStyleControls({ element, change, fonts, api, online }) {
  const align = element.textAlign || 'left';
  const set = patch => change(patch);
  return <>
    <SettingsSection title="Tipografía" className="layout-prop-group">
      <div className="field-stack">
        <Field label="Fuente">{id => <Select id={id} value={element.fontFamily || 'sans'} onChange={e=>set({fontFamily:e.target.value})}>{[...layoutFonts,...googleFontOptions(fonts,element.fontFamily)].map(([id,name])=><option key={id} value={id}>{name}</option>)}</Select>}</Field>
        <NotificationFonts fonts={fonts} api={api} online={online} select={value=>set({fontFamily:value})}/>
        <LayoutNumberField label="Tamaño del texto" ariaLabel="Tamaño de texto (px)" hint="En píxeles." value={element.fontSize} min={10} max={maxLayoutFontSize} onChange={value=>set({fontSize:value})}/>
        <Field label="Grosor">{id => <Select id={id} value={element.fontWeight || 600} onChange={e=>set({fontWeight:Number(e.target.value)})}>{layoutFontWeights.map(value=><option key={value} value={value}>{weightLabels[value]}</option>)}</Select>}</Field>
        <Field label="Interlineado" hint="De 0.8 a 2.5.">{id => <Input id={id} type="number" min="0.8" max="2.5" step="0.1" value={element.lineHeight ?? 1.2} onChange={e=>set({lineHeight:e.target.value===''?undefined:Number(e.target.value)})}/>}</Field>
        <Field label="Espaciado entre letras" hint="De -2 a 20.">{id => <Input id={id} type="number" min="-2" max="20" step="0.5" value={element.letterSpacing ?? 0} onChange={e=>set({letterSpacing:e.target.value===''?undefined:Number(e.target.value)})}/>}</Field>
        <AlignButtons value={align} label="Alineación del texto" onChange={value=>set({textAlign:value})}/>
        <SwitchList>
          <ToggleRow label="Mayúsculas" description="Muestra el texto en mayúsculas." checked={(element.textTransform || 'none')==='uppercase'} onCheckedChange={checked=>set({textTransform:checked?'uppercase':'none'})}/>
          <ToggleRow label="Cursiva" description="Aplica inclinación al texto." checked={(element.fontStyle || 'normal')==='italic'} onCheckedChange={checked=>set({fontStyle:checked?'italic':'normal'})}/>
        </SwitchList>
      </div>
    </SettingsSection>
    <SettingsSection title="Color" className="layout-prop-group">
      <div className="color-field-grid">
        <ColorField label="Texto" value={element.color||defaultClockColor} onChange={value=>set({color:value})}/>
      </div>
    </SettingsSection>
    <SettingsSection title="Estilo del texto" className="layout-prop-group">
      <TextEffectSettings settings={element} update={(key,value)=>set({[key]:value})} preview={false}/>
    </SettingsSection>
  </>;
}

export function LayoutStudio({
  tool, api, notice, compositionId, open, fonts, online,
  module = 'layout',
  eyebrow = 'ESCENAS DEL DIRECTO',
  subtitle,
  templates = layoutTemplates,
  createTemplate = createVerticalLayout,
  templateNote,
  allowCountdown = false,
  showSceneElements = true,
  phase = 'both',
  layerPhase = null,
  showPhases = false,
  setupExtra = null,
  setupTitle = 'Diseño de la escena',
  setupDescription = 'Tema, fondo y tamaño de esta escena.',
  countdown = null,
  outputUrl,
  libraryTitle = 'Mis escenas',
  libraryDescription,
  libraryFootnote,
  libraryOutputLinks = true,
  activeSceneId = null,
  onActivateScene = null,
}) {
  const outputOrigin = useOutputOrigin();
  const [selected,setSelected]=useState('welcome');
  const [templateUndo,setTemplateUndo]=useState('');
  const [customResolution,setCustomResolution]=useState(false);
  const [grid,setGrid]=useState(true),[gridSize,setGridSize]=useState(8);
  const [selectedIcon,setSelectedIcon]=useState(null),[iconImageTasks,setIconImageTasks]=useState(0),[imageTasks,setImageTasks]=useState(0);
  const [libraryOpen,setLibraryOpen]=useState(false);
  const [createRequest,setCreateRequest]=useState(0);
  const [templatesOpen,setTemplatesOpen]=useState(false);
  const [themeOpen,setThemeOpen]=useState(false);
  const [sceneMenuOpen,setSceneMenuOpen]=useState(false);
  const [renameOpen,setRenameOpen]=useState(false),[renameName,setRenameName]=useState(''),[renameError,setRenameError]=useState('');
  const [deleteOpen,setDeleteOpen]=useState(false);
  const [sceneWorking,setSceneWorking]=useState(false),[pendingOpen,setPendingOpen]=useState('');
  const sceneMenuRef=useRef(null), addMenuRef=useRef(null);
  const [addOpen,setAddOpen]=useState(false);
  const [draggedLayer,setDraggedLayer]=useState(null),[dropLayer,setDropLayer]=useState(null);
  const [mobileView,setMobileView]=useState('monitor');
  const listPhase = showPhases ? (layerPhase ?? phase) : 'both';
  const scopedPhase = listPhase === 'countdown' || listPhase === 'welcome';
  const output=outputUrl ?? layoutOutputURL(outputOrigin,compositionId);
  const composition=tool?.compositions?.find(item=>item.id===compositionId);
  const editorApi=useCallback((action,body)=>compositionId&&action==='layout/save'?api('layout/save-composition',{id:compositionId,document:body}):api(action,body),[api,compositionId]);
  const source=compositionId?composition:tool;
  const {draft,setDraft,dirty,saving,save,error:saveError}=useLayoutAutosave(source?.document,source?.revision,editorApi,iconImageTasks>0||imageTasks>0);
  const {commit,undo,redo,canUndo,canRedo}=useLayoutHistory(draft,setDraft);
  const draftRef=useRef(null);
  draftRef.current=draft;
  useEffect(()=>{
    if(!scopedPhase)return;
    const elements=draftRef.current?.elements;
    if(!elements)return;
    setSelected(current=>{
      if(typeof current!=='string')return current;
      const element=elements.find(item=>item.id===current);
      return element&&inPhase(element,listPhase)?current:null;
    });
  },[scopedPhase,listPhase]);
  useEffect(()=>{
    if(!libraryOpen&&!templatesOpen&&!themeOpen)return;
    const close=event=>{if(event.key==='Escape'){setLibraryOpen(false);setTemplatesOpen(false);setThemeOpen(false);}};
    document.addEventListener('keydown',close);
    return ()=>document.removeEventListener('keydown',close);
  },[libraryOpen,templatesOpen,themeOpen]);
  useEffect(()=>{
    if(!sceneMenuOpen)return;
    const close=event=>{if(event.type==='keydown'?event.key==='Escape':!sceneMenuRef.current?.contains(event.target))setSceneMenuOpen(false);};
    document.addEventListener('pointerdown',close);
    document.addEventListener('keydown',close);
    return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);};
  },[sceneMenuOpen]);
  useEffect(()=>{
    if(!addOpen)return;
    const close=event=>{if(event.type==='keydown'?event.key==='Escape':!addMenuRef.current?.contains(event.target))setAddOpen(false);};
    document.addEventListener('pointerdown',close);
    document.addEventListener('keydown',close);
    return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);};
  },[addOpen]);
  useEffect(()=>{setSceneMenuOpen(false);setRenameOpen(false);setRenameError('');setDeleteOpen(false);},[compositionId]);
  useEffect(()=>{
    if(!renameOpen&&!deleteOpen)return;
    const close=event=>{if(event.key==='Escape'&&!sceneWorking){setRenameOpen(false);setDeleteOpen(false);}};
    document.addEventListener('keydown',close);
    return ()=>document.removeEventListener('keydown',close);
  },[renameOpen,deleteOpen,sceneWorking]);
  useEffect(()=>{
    if(!pendingOpen)return;
    if(!tool.compositions?.some(item=>item.id===pendingOpen))return;
    setPendingOpen('');
    open?.(`layout:${pendingOpen}`);
  },[pendingOpen,tool.compositions,open]);
  if(!draft)return <Card className="loading">Cargando editor…</Card>;
  const commitEdit = (updater,key='') => {
    if(templateUndo)setTemplateUndo('');
    commit(updater,key);
  };
  const undoChange = () => {setTemplateUndo('');undo();};
  const redoChange = () => {setTemplateUndo('');redo();};
  const change = patch => {
    const key = typeof patch==='function' ? '' : 'change:'+Object.keys(patch).sort().join(',');
    commitEdit(d=>({...d,...(typeof patch==='function'?patch(d):patch)}),key);
  };
  const update = (id,patch) => {commitEdit(d=>({...d,elements:d.elements.map(e=>e.id===id?{...e,...patch}:e)}),'element:'+id+':'+Object.keys(patch).sort().join(','));};
  const updateIcon = (rowId,iconId,patch) => {commitEdit(d=>({...d,elements:d.elements.map(e=>e.id===rowId&&e.kind==='icons'?{...e,icons:e.icons.map(i=>i.id===iconId?{...i,...patch}:i)}:e)}),'icon:'+rowId+':'+iconId+':'+Object.keys(patch).sort().join(','));};
  const chooseIcon = (rowId,iconId) => {setSelected(rowId);setSelectedIcon(iconId);};
  const remove = id => {
    if (!draft.elements.some(e=>e.id===id)) return;
    commitEdit(d=>({...d,elements:d.elements.filter(e=>e.id!==id)}));
    setSelected(current=>current===id?null:current);
  };
  const moveLayer = (id,direction) => commitEdit(d=>{
    const elements=[...d.elements],index=elements.findIndex(e=>e.id===id);
    if(index<0)return d;
    let target=index+direction;
    while(target>=0&&target<elements.length&&scopedPhase&&!inPhase(elements[target],listPhase))target+=direction;
    if(target<0||target>=elements.length)return d;
    [elements[index],elements[target]]=[elements[target],elements[index]];
    return {...d,elements};
  });
  const reorderLayer = (fromId,toId) => commitEdit(d=>{
    const display=[...d.elements].reverse(),from=display.findIndex(e=>e.id===fromId),target=display.findIndex(e=>e.id===toId);
    if(from<0||target<0||from===target)return d;
    const [moved]=display.splice(from,1);
    display.splice(target,0,moved);
    return {...d,elements:display.reverse()};
  },'layer-order:'+fromId+':'+toId);
  const beginLayerDrag = (event,id) => {
    setDraggedLayer(id);setDropLayer(null);
    if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);}
  };
  const deleteKey = event => {
    if (event.target.closest('.layout-library, .dialog')) return;
    const typing=event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
    if((event.ctrlKey||event.metaKey)&&!event.altKey&&!typing&&!event.isComposing){
      const key=event.key.toLowerCase();
      if(key==='z'){event.preventDefault();if(event.shiftKey)redoChange();else undoChange();return;}
      if(key==='y'){event.preventDefault();redoChange();return;}
    }
    if(typing)return;
    if(module==='layout'&&event.key==='Escape'&&!event.target.closest?.('[role="dialog"]')){
      event.preventDefault();setSelected(null);setAddOpen(false);return;
    }
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&!event.isComposing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.target.closest('button,a')){
      const element=draft.elements.find(e=>e.id===selected);
      if(selected===backgroundSelection && phaseBackgroundMode(draft, phase)!=='transparent'){
        event.preventDefault();
        const step=event.shiftKey?10:1;
        const patch=transformBackground(backgroundBounds(draft),'move',event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0);
        change({backgroundBounds:{...draft.backgroundBounds,...patch}});
      }
      if(element){event.preventDefault();const size=canvasSize(draft),step=event.shiftKey?10:1;update(element.id,gridTransform(element,event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0,size.width,size.height,{snap:false}));}
      return;
    }
    if (!['Delete','Backspace'].includes(event.key) || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (draft.elements.some(e=>e.id===selected)) {event.preventDefault();remove(selected);}
  };
  const {width,height}=canvasSize(draft);
  const setCanvasSize=(w,h)=>commitEdit(d=>{
    const previous=canvasSize(d);
    const scale=Math.min(w,h)/Math.min(previous.width,previous.height);
    const elements=d.elements.map(e=>{
      if(e.kind!==messengerCameraKind)return e;
      // Keep the camera's pixel size and free aspect when the canvas changes.
      const dimensions={
        w:Math.min(100,Math.max(5,e.w*previous.width*scale/w)),
        h:Math.min(100,Math.max(5,e.h*previous.height*scale/h)),
      };
      return {...e,...dimensions,x:Math.min(e.x,100-dimensions.w),y:Math.min(e.y,100-dimensions.h)};
    });
    return {...d,canvasWidth:w,canvasHeight:h,format:h>w?'portrait':'landscape',elements};
  },'canvas-size');
  const resizeCanvas=(key,value)=>setCanvasSize(key==='width'?Math.round(value):width,key==='height'?Math.round(value):height);
  const current = draft.elements.find(e=>e.id===selected);
  const messengerSelected=current?.kind===messengerCameraKind;
  const countdownBar=current?.kind==='countdown'&&current.variant==='bar';
  const setElementBackground = checked => {
    if(!current||(current.kind!=='image'&&current.kind!=='fill'))return;
    if(!checked){update(current.id,{asBackground:false});return;}
    const element={...current,asBackground:true};
    change({elements:[element,...draft.elements.filter(e=>e.id!==current.id)]});
    setSelected(current.id);
  };
  const KindIcon = current ? elementKind(current.kind).Icon : null;
  const defaultCameraColor=messengerCameraDefaultColor(draft.theme);
  const controlsBounds = current && xpControlsBounds(current,width,height);
  const controlPosition = axis => {
    const range=axis==='x'?controlsBounds.rangeX:controlsBounds.rangeY;
    const position=axis==='x'?controlsBounds.left:controlsBounds.top;
    return <LayoutNumberField label={`Controles ${axis.toUpperCase()}`} ariaLabel={`Controles ${axis.toUpperCase()} (px)`} hint="Posición en píxeles." value={position} min={controlsBounds.padding} max={controlsBounds.padding+range} onChange={value=>update(current.id,{xpControls:{...current.xpControls,x:current.xpControls?.x??1,y:current.xpControls?.y??0,[axis]:range?Math.min(1,Math.max(0,(value-controlsBounds.padding)/range)):axis==='x'?1:0}})}/>;
  };
  const applyTemplate = template => {
    const next=templates[template];
    if(!next)return;
    const templateCustomThemes=next.customThemes??[];
    const templateTheme=next.theme&&(Object.hasOwn(themes,next.theme)||draft.customThemes?.some(theme=>theme.id===next.theme)||templateCustomThemes.some(theme=>theme.id===next.theme))?next.theme:draft.theme;
    const createTheme=Object.hasOwn(themes,templateTheme)?templateTheme:'dark';
    const created=createTemplate(template,createTheme);
    const customThemes=[...(draft.customThemes??[]),...templateCustomThemes.filter(theme=>!(draft.customThemes??[]).some(item=>item.id===theme.id))];
    commit({...created,theme:templateTheme,...(customThemes.length?{customThemes}:{}),...(draft.themeColors?{themeColors:draft.themeColors}:{})});
    setTemplateUndo(next.name);
    setSelected(next.elements?.[0]?.id ?? null);setTemplatesOpen(false);
    notice?.(`Plantilla «${next.name}» aplicada. Puedes deshacerla.`,{type:'info'});
  };
  const undoTemplate = () => {
    if(!templateUndo)return;
    setTemplateUndo('');
    if(undo()){setSelected(null);notice?.('Plantilla deshecha.',{type:'info'});}
  };
  const openComposition = view => {setLibraryOpen(false);open?.(view);};
  const sceneLimitReached = (tool.compositions?.length ?? 0) >= 20;
  const activeSceneName = composition?.name ?? 'Escena principal';
  const openCreateScene = () => { setSceneMenuOpen(false); setLibraryOpen(true); setCreateRequest(count => count + 1); };
  const openCreatedScene = id => { if (id) { setLibraryOpen(false); setPendingOpen(id); } };
  const duplicateScene = async () => {
    if (sceneWorking) return;
    if (sceneLimitReached) { notice?.('Puedes guardar hasta 20 escenas. Elimina una para duplicar.', { type: 'warning' }); return; }
    const name = copiedSceneName(activeSceneName, tool.compositions ?? []);
    setSceneWorking(true);
    try {
      const result = await api('layout/create', { name, document: draft });
      if (result?.compositionId) {
        setSceneMenuOpen(false);
        notice?.(`Escena «${name}» creada.`);
        openCreatedScene(result.compositionId);
      }
    } finally { setSceneWorking(false); }
  };
  const startRename = () => {
    if (!composition) { notice?.('La escena principal no se puede renombrar.', { type: 'warning' }); return; }
    setSceneMenuOpen(false); setRenameName(composition.name); setRenameError(''); setRenameOpen(true);
  };
  const renameScene = async event => {
    event.preventDefault();
    if (!composition || sceneWorking) return;
    const name = renameName.trim();
    if (!name) { setRenameError('Escribe un nombre para la escena.'); return; }
    if (sceneNameTaken(tool.compositions ?? [], name, composition.id)) { setRenameError('Ya existe una escena con ese nombre.'); return; }
    setSceneWorking(true); setRenameError('');
    try {
      const result = await api('layout/rename', { id: composition.id, name });
      if (result) { setRenameOpen(false); notice?.('Nombre de la escena actualizado.'); }
    } finally { setSceneWorking(false); }
  };
  const startDelete = () => {
    if (!composition) { notice?.('La escena principal no se puede eliminar.', { type: 'warning' }); return; }
    setSceneMenuOpen(false); setDeleteOpen(true);
  };
  const deleteScene = async event => {
    event.preventDefault();
    if (!composition || sceneWorking) return;
    setSceneWorking(true);
    try {
      const result = await api('layout/delete', { id: composition.id });
      if (result) {
        setDeleteOpen(false);
        notice?.('Escena eliminada.');
        open?.('layout');
      }
    } finally { setSceneWorking(false); }
  };
  const addMessengerCamera = () => {
    const id=crypto.randomUUID();
    const dimensions=messengerCameraDimensions(Math.min(width,height)*.4,width,height);
    commitEdit(d=>({...d,elements:[...d.elements,{id,kind:messengerCameraKind,title:'Cámara flotante',text:'',x:10,y:25,...dimensions,fontSize:26,hidden:false,...phaseFields}]}));
    setSelected(id);
  };
  const phaseFields = showPhases && (phase === 'countdown' || phase === 'welcome') ? { phase } : {};
  const add = kind => {
    if(kind==='clock'){
      const element=createClockElement('clock-'+crypto.randomUUID(),phaseFields);
      commitEdit(d=>d.elements.length>=maxLayoutElements?d:{...d,elements:[...d.elements,element]});
      setSelected(element.id);
      return;
    }
    if(kind==='date'){
      const element=createDateElement('date-'+crypto.randomUUID(),phaseFields);
      commitEdit(d=>d.elements.length>=maxLayoutElements?d:{...d,elements:[...d.elements,element]});
      setSelected(element.id);
      return;
    }
    if(kind==='countdown'){
      const id='countdown-'+crypto.randomUUID();
      const element={id,kind:'countdown',title:'El directo comienza en',text:'',x:8,y:40,w:84,h:22,fontSize:96,hidden:false,...phaseFields};
      commitEdit(d=>d.elements.length>=maxLayoutElements?d:{...d,elements:[...d.elements,element]});
      setSelected(id);
      return;
    }
    if(kind==='icons'){
      const row=createIconRow(crypto.randomUUID());
      if(draft.format==='landscape'){row.y=84;row.h=12;}
      Object.assign(row,phaseFields);
      commitEdit(d=>({...d,elements:[...d.elements,row]}));
      chooseIcon(row.id,row.icons[0].id);
      return;
    }
    if(kind==='fill'){
      const element={...createShapeElement(crypto.randomUUID(),phaseFields),color:themePalette(draft)?.accent||defaultShapeColor};
      commitEdit(d=>d.elements.length>=maxLayoutElements?d:{...d,elements:[...d.elements,element]});
      setSelected(element.id);
      return;
    }
    const id=(kind==='frame'?'camera-':'')+crypto.randomUUID(),barHeight=Math.max(1,40/height*100);
    const element={id,kind,title:kind==='text'?'':kind==='taskbar'?'start':kind==='frame'?'Cámara.exe':'Ventana.exe',text:kind==='text'?'Escribe aquí':'',x:kind==='taskbar'?0:10,y:kind==='taskbar'?100-barHeight:25,w:kind==='taskbar'?100:40,h:kind==='taskbar'?barHeight:25,fontSize:26,hidden:false,...phaseFields};
    commitEdit(d=>({...d,elements:[...d.elements,element]}));
    setSelected(id);
  };
  const addImage = async file => {
    if(draft.elements.length>=maxLayoutElements||imageTasks>0)return;
    setImageTasks(count=>count+1);
    try{
      const prepared=await prepareImageElement(file,api);
      const ratio=prepared.width/prepared.height;
      let w=40,h=w*width/(height*ratio);
      if(h>90){h=90;w=h*height*ratio/width;}
      w=Math.min(90,Math.max(5,w));h=Math.min(90,Math.max(5,h));
      const id=crypto.randomUUID();
      const title=(file.name.replace(/\.[^.]+$/,'').trim()||'GIF o imagen').slice(0,80);
      const element={id,kind:'image',title,text:'',image:prepared.image,fit:'cover',x:(100-w)/2,y:(100-h)/2,w,h,fontSize:26,hidden:false,...phaseFields};
      commitEdit(d=>d.elements.length>=maxLayoutElements?d:{...d,elements:[...d.elements,element]});
      setSelected(id);
    }catch(error){notice?.(error.message,{type:'error'});}
    finally{setImageTasks(count=>Math.max(0,count-1));}
  };
  const replaceImage = async (id,file) => {
    if(imageTasks>0)return;
    setImageTasks(count=>count+1);
    try{const prepared=await prepareImageElement(file,api);update(id,{image:prepared.image});}
    catch(error){notice?.(error.message,{type:'error'});}
    finally{setImageTasks(count=>Math.max(0,count-1));}
  };
  const duplicateElement = id => {
    const source=draft.elements.find(e=>e.id===id);
    if(!source||draft.elements.length>=maxLayoutElements)return;
    const copy={...source,id:(source.kind==='frame'?'camera-':'')+crypto.randomUUID(),title:(source.kind==='clock'||source.kind==='date')?source.title:(source.title+' copia').slice(0,80),x:Math.max(0,Math.min(99-source.w,source.x+2)),y:Math.max(0,Math.min(99-source.h,source.y+2))};
    if(source.kind==='icons')copy.icons=source.icons.map(icon=>({...icon,id:crypto.randomUUID()}));
    commitEdit(d=>d.elements.length>=maxLayoutElements?d:{...d,elements:[...d.elements,copy]});
    setSelected(copy.id);
    if(copy.kind==='icons')chooseIcon(copy.id,copy.icons[0].id);
  };

  const number = (key,label,min,max,hint) => {
    const factor=['x','w'].includes(key)?width/100:['y','h'].includes(key)?height/100:1;
    const visibleLabel = label.replace(/\s*\((px|%)\)$/, '');
    if (key==='h' && current.kind==='taskbar' && draft.theme!=='xp') {
      return <LayoutNumberField key={current.id+'-height'} label={visibleLabel} ariaLabel={label} hint={hint} value={current.h*factor} min={factor} max={height} onChange={pixels=>{
        const h=pixels/factor;
        const docked=Math.abs(current.y+current.h-100)<.00001;
        update(current.id,{h,y:docked?100-h:Math.min(current.y,100-h)});
      }}/>;
    }
    return <LayoutNumberField key={current.id+'-'+key+'-'+draft.format} label={visibleLabel} ariaLabel={label} hint={hint} value={current[key]*factor} min={min*factor} max={max*factor} onChange={pixels=>update(current.id,{[key]:pixels/factor})}/>;
  };
  const saveState = saveError ? 'error' : saving ? 'saving' : dirty ? 'dirty' : 'saved';
  const saveLabel = saveError ? 'Error al guardar' : saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado';
  const preset = width===1080&&height===1920 ? 'portrait' : width===1920&&height===1080 ? 'landscape' : 'custom';
  const activeCustomTheme = draft.customThemes?.find(theme=>theme.id===draft.theme);
  const themeLabel = themes[draft.theme] ?? activeCustomTheme?.name ?? 'Tema personalizado';
  const builtinTheme = Object.hasOwn(themes,draft.theme);
  const palette = builtinTheme ? themePalette(draft) : null;
  const setThemeColor = (key,value) => commitEdit(d=>{
    if(!Object.hasOwn(themes,d.theme))return d;
    const themeColors = {...d.themeColors};
    const next = {...themeColors[d.theme]};
    if(value.toLowerCase()===themePalettes[d.theme][key]) delete next[key]; else next[key]=value.toLowerCase();
    if(Object.keys(next).length) themeColors[d.theme]=next; else delete themeColors[d.theme];
    if(Object.keys(themeColors).length) return {...d,themeColors};
    const {themeColors: _themeColors, ...rest} = d;
    return rest;
  },'theme-color:'+draft.theme+':'+key);
  const resetThemeColors = () => commitEdit(d=>{
    if(!d.themeColors?.[d.theme])return d;
    const themeColors = {...d.themeColors};
    delete themeColors[d.theme];
    if(Object.keys(themeColors).length) return {...d,themeColors};
    const {themeColors: _themeColors, ...rest} = d;
    return rest;
  },'theme-colors-reset:'+draft.theme);
  const resetWelcomeBackground = () => commitEdit(d=>{
    if(d.welcomeBackground===undefined&&d.welcomeBackgroundMode===undefined)return d;
    const {welcomeBackground:_welcomeBackground,welcomeBackgroundMode:_welcomeBackgroundMode,...rest}=d;
    return rest;
  },'welcome-background-reset');
  const themePreviewStyle = id => {
    const base = themePalettes[id];
    const custom = draft.themeColors?.[id];
    if(!base || !custom) return undefined;
    const merged = {...base, ...custom};
    return {borderTopColor:merged.title, background:merged.surface};
  };
  const welcomeBackgroundEditing = showPhases && phase === 'welcome';
  const activeBackgroundMode = phaseBackgroundMode(draft, phase);
  const activeBackground = phaseBackground(draft, phase);
  const activeBackgroundLabel = backgroundLabels[activeBackgroundMode] ?? 'Fondo';
  const hasWelcomeBackground = draft.welcomeBackground !== undefined || draft.welcomeBackgroundMode !== undefined;
  const bounds = backgroundBounds(draft);
  const layerElements = scopedPhase ? draft.elements.filter(element=>inPhase(element,listPhase)) : draft.elements;
  const layers = [...layerElements].reverse();
  const phaseLabel = listPhase === 'welcome' ? 'la bienvenida' : 'la cuenta regresiva';
  const canAdd = draft.elements.length < maxLayoutElements;
  const tooManyElements = draft.elements.length > recommendedMaxElements;
  const gridStepChange = event => {const next=Number(event.target.value);if(Number.isFinite(next))setGridSize(Math.min(128,Math.max(1,Math.round(next))));};
  const editingActions = <>
    <Button size="sm" variant="ghost" disabled={!canUndo} onClick={undoChange} title="Deshacer · Ctrl+Z"><Undo2 size={14}/>Deshacer</Button>
    <Button size="sm" variant="ghost" disabled={!canRedo} onClick={redoChange} title="Rehacer · Ctrl+Shift+Z"><Redo2 size={14}/>Rehacer</Button>
    <div className="layout-scene-menu" ref={sceneMenuRef}>
      <Button variant="outline" size="sm" aria-haspopup="menu" aria-expanded={sceneMenuOpen} disabled={sceneWorking} onClick={()=>setSceneMenuOpen(open=>!open)}><Layers size={14}/>Escena<ChevronDown size={13}/></Button>
      {sceneMenuOpen&&<div className="layout-scene-menu-panel" role="menu" aria-label="Acciones de la escena">
        <button type="button" role="menuitem" onClick={openCreateScene}><Plus size={15}/><span>Nueva escena<small>Crear desde cero o copiando esta</small></span></button>
        <button type="button" role="menuitem" disabled={sceneWorking||sceneLimitReached} onClick={duplicateScene}><Copy size={15}/><span>Duplicar escena<small>{sceneLimitReached?'Máximo 20 escenas':'Crear una copia de esta escena'}</small></span></button>
        <button type="button" role="menuitem" disabled={!composition||sceneWorking} onClick={startRename}><Pencil size={15}/><span>Renombrar escena<small>{composition?'Cambiar solo el nombre':'La escena principal no se puede renombrar'}</small></span></button>
        <button type="button" role="menuitem" disabled={!composition||sceneWorking} onClick={startDelete}><Trash2 size={15}/><span>Eliminar escena<small>{composition?'Quitar esta escena y su enlace':'La escena principal no se puede eliminar'}</small></span></button>
      </div>}
    </div>
    <Button size="sm" disabled={saving||iconImageTasks>0} onClick={()=>{if(dirty)void save();else notice?.('Todo está guardado.');}} title={dirty?'Guardar los cambios ahora':'Todo está guardado'}><Save size={14}/>{saving?'Guardando…':saveError?'Reintentar':'Guardar ahora'}</Button>
    <Button variant="outline" size="sm" onClick={()=>setLibraryOpen(true)} title="Ver y gestionar tus escenas"><FolderOpen size={15}/>Mis escenas<span className="layout-scene-count">{1+(tool.compositions?.length||0)}</span></Button>
    <Button variant="outline" size="sm" onClick={()=>setTemplatesOpen(true)}><LayoutTemplate size={15}/>Plantillas</Button>
  </>;

  return <div className="layout-studio layout-editor layout-editor-figma" onKeyDown={deleteKey}>
    <ModuleHeader module={module} guide={module === 'introOutro' ? 'intro-outro-header' : 'layout-header'} className="layout-header" eyebrow={eyebrow} compatibility={false}
      title={<span className="layout-scene-title">{activeSceneName}{composition && <Button className="layout-scene-rename" variant="ghost" size="icon" aria-label="Renombrar escena" title="Renombrar escena" disabled={sceneWorking} onClick={startRename}><Pencil size={13}/></Button>}</span>}
      subtitle={subtitle ?? ((composition ? 'Escena guardada · ' : '') + 'Arrastra el fondo y las ventanas para diseñar lo que verá tu audiencia. Se guarda solo.')}
      actions={<>
        <Badge className={`layout-status is-${saveState}`} role="status" title="Se guarda automáticamente y actualiza la salida del directo"><span className="layout-status-dot"/>{saveLabel}</Badge>
        <ModulePlatformCompatibility module={module}/>
        <ModuleTourButton module={module}/>
        <OutputLinks notice={notice} url={output} message={module === 'introOutro' ? 'Enlace de Intro, Outro y BRB copiado.' : `Enlace de ${activeSceneName} copiado.`} fallback="Salida" size="sm" iconSize={14}/>
      </>}
      secondaryActions={<>
        <span className="module-header-secondary-label">Edición</span>
        {editingActions}
      </>}/>
    {tool.error&&<p className="layout-alert error" role="alert">{tool.error}</p>}
    {templateUndo&&<div className="layout-undo-bar" role="status"><Wand2 size={15}/><span>Plantilla <strong>{templateUndo}</strong> aplicada.</span><Button variant="ghost" size="sm" onClick={undoTemplate}><Undo2 size={14}/>Deshacer plantilla</Button></div>}
    <>
      <div className="editor-mobile-view layout-figma-mobile" role="group" aria-label="Vista del módulo">
        <Button size="sm" variant="outline" aria-pressed={mobileView==='layers'} onClick={()=>setMobileView('layers')}>Elementos</Button>
        <Button size="sm" variant="outline" aria-pressed={mobileView==='monitor'} onClick={()=>setMobileView('monitor')}>Pantalla</Button>
        <Button size="sm" variant="outline" aria-pressed={mobileView==='editor'} onClick={()=>setMobileView('editor')}>Propiedades</Button>
      </div>
      <div className="layout-figma-grid" data-view={mobileView}>
        <aside className="layout-figma-side layout-figma-left" aria-label="Elementos de la escena">
          <button type="button" data-guide="layout-setup" className={'layout-figma-scene'+(current?'':' is-active')} aria-label="Diseño de la escena" onClick={()=>{setSelected(null);setAddOpen(false);setMobileView('editor');}}>
            <Monitor size={15}/>
            <span><strong>{activeSceneName}</strong><small>Diseño de la escena</small></span>
          </button>
          <section className="layout-layers-section">
            <div className="layout-layers-head"><div><h3><Layers size={14}/>Elementos</h3><p className="help">{scopedPhase ? `Solo los de ${phaseLabel} · el primero se ve encima.` : 'El primero se ve encima.'}</p></div><span className="layout-count">{layerElements.length}</span></div>
            {layerElements.length?<div className="layout-layer-list">{layers.map((e,index)=>{
              const Meta=elementKind(e.kind).Icon;
              return <div className={'layout-layer-row'+(selected===e.id?' is-selected':'')+(draggedLayer===e.id?' is-dragging':'')+(dropLayer===e.id&&draggedLayer!==e.id?' is-drop-target':'')} data-element-id={e.id} key={e.id}
                onDragOver={event=>{if(draggedLayer&&draggedLayer!==e.id){event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='move';setDropLayer(e.id);}}}
                onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget))setDropLayer(current=>current===e.id?null:current)}}
                onDrop={event=>{event.preventDefault();const from=draggedLayer||event.dataTransfer?.getData('text/plain');if(from&&from!==e.id)reorderLayer(from,e.id);setDraggedLayer(null);setDropLayer(null);}}>
                <span className="layout-layer-drag" draggable title="Arrastra para cambiar el orden" aria-hidden="true" onDragStart={event=>beginLayerDrag(event,e.id)} onDragEnd={()=>{setDraggedLayer(null);setDropLayer(null);}}><GripVertical size={13}/></span>
                <button type="button" className="layout-layer-select" aria-pressed={selected===e.id} onClick={()=>{setSelected(e.id);setAddOpen(false);setMobileView('editor');}}>
                  <span className="layout-layer-kind"><Meta size={13}/></span>
                  <span className="layout-layer-name">{elementDisplayName(e)}</span>
                  {e.hidden&&<span className="layout-layer-state">Oculto</span>}{(e.kind==='image'||e.kind==='fill')&&e.asBackground&&<span className="layout-layer-state">Fondo</span>}
                  {showPhases&&e.phase==='welcome'&&<span className="layout-layer-state">Bienvenida</span>}
                  {showPhases&&e.phase==='countdown'&&<span className="layout-layer-state">Contador</span>}
                </button>
                <div className="layout-layer-actions">
                  <Button variant="ghost" size="icon" aria-label={(e.hidden?'Mostrar ':'Ocultar ')+elementDisplayName(e)} title={e.hidden?'Mostrar':'Ocultar'} onClick={()=>update(e.id,{hidden:!e.hidden})}>{e.hidden?<EyeOff size={13}/>:<Eye size={13}/>}</Button>
                  <Button variant="ghost" size="icon" aria-label={'Traer adelante '+elementDisplayName(e)} title="Traer adelante" disabled={index===0} onClick={()=>moveLayer(e.id,1)}><ChevronUp size={13}/></Button>
                  <Button variant="ghost" size="icon" aria-label={'Enviar atrás '+elementDisplayName(e)} title="Enviar atrás" disabled={index===layers.length-1} onClick={()=>moveLayer(e.id,-1)}><ChevronDown size={13}/></Button>
                  <Button variant="destructive" size="icon" aria-label={'Eliminar elemento: '+elementDisplayName(e)} title="Eliminar elemento" onClick={()=>remove(e.id)}><Trash2 size={13}/></Button>
                </div>
              </div>;
            })}</div>:<p className="help">{scopedPhase ? `No hay elementos en ${phaseLabel}. Añade uno desde la pantalla.` : 'Aún no hay elementos. Usa «Añadir» en la pantalla.'}</p>}
          </section>
        </aside>

        <section className="layout-preview layout-figma-canvas" aria-label="Pantalla de la escena" data-guide="layout-preview">
          <div className="layout-figma-canvas-bar">
            <div className="layout-preview-title"><span>ESCENA</span><strong>{width} × {height}</strong></div>
            <div className="layout-view-options">
              <SwitchList className="layout-grid-switch">
                <ToggleRow label="Cuadrícula" description="Muestra una rejilla para alinear." checked={grid} onCheckedChange={setGrid}/>
              </SwitchList>
              {grid&&<Field label="Tamaño de la cuadrícula" hint="En píxeles, de 1 a 128.">{id => <Input id={id} type="number" min="1" max="128" value={gridSize} aria-label="Tamaño de la cuadrícula (px)" onChange={gridStepChange}/>}</Field>}
            </div>
          </div>
          <p className="help layout-preview-help">Pantalla de {width} × {height} px · Arrastra para mover y pulsa un elemento para editarlo.</p>
          {tooManyElements&&<p className="layout-performance-warning" role="status"><AlertTriangle size={14}/><span>Tienes más de {recommendedMaxElements} elementos. El editor y la salida pueden ir más lentos.</span></p>}
          {!canAdd&&<p className="layout-performance-warning" role="status"><AlertTriangle size={14}/><span>Has llegado al máximo de {maxLayoutElements} elementos por escena.</span></p>}
          <div className={'layout-stage '+draft.format} onPointerDown={event=>{if(event.target===event.currentTarget)setSelected(null);}}>
            <LayoutCanvas document={draft} selected={selected} select={setSelected} update={update} updateBackground={patch=>commitEdit(scene=>({...scene,backgroundBounds:{...scene.backgroundBounds,...patch}}))} remove={remove} grid={grid} gridSize={gridSize} selectedIcon={selectedIcon} selectIcon={chooseIcon} countdown={countdown} phase={phase}/>
          </div>
          <div className="layout-add-fab" ref={addMenuRef}>
            <Button className="layout-add-fab-button" size="sm" aria-haspopup="menu" aria-expanded={addOpen} onClick={()=>setAddOpen(open=>!open)}><Plus size={16}/>Añadir</Button>
            <div className={'layout-add-menu'+(addOpen?' is-open':'')} hidden={!addOpen} role="menu" aria-label="Añadir elemento">
              <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('text');}}><Type size={15}/>+ Texto</Button>
              <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('clock');}}><Clock size={15}/>+ Reloj</Button>
              <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('date');}}><CalendarDays size={15}/>+ Fecha</Button>
              <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('fill');}}><Square size={15}/>+ Forma</Button>
              {allowCountdown&&!(scopedPhase&&listPhase==='welcome')&&<Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('countdown');}}><Timer size={15}/>+ Cuenta regresiva</Button>}
              {showSceneElements&&<>
                <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('frame');}}><Frame size={15}/>+ Ventana</Button>
                <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);addMessengerCamera();}}><Camera size={15}/>+ Cámara flotante</Button>
                <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('taskbar');}}><PanelBottom size={15}/>+ Barra inferior</Button>
                <Button size="sm" variant="ghost" disabled={!canAdd} onClick={()=>{setAddOpen(false);add('icons');}}><AppWindow size={15}/>+ Fila de iconos</Button>
              </>}
              <FilePicker label={imageTasks>0?'Preparando imagen…':'+ GIF o imagen'} inputLabel="Seleccionar GIF o imagen" icon={ImageIcon} title="GIF, PNG, JPG o WebP hasta 20 MB" accept="image/gif,image/png,image/jpeg,image/webp,.gif,.png,.jpg,.jpeg,.webp" disabled={!canAdd||imageTasks>0} onFile={file=>{setAddOpen(false);addImage(file);}}/>
            </div>
          </div>
          <div className="layout-preview-foot">
            <p className="help">Arrastra para mover. Usa las esquinas para cambiar el tamaño.</p>
            <details className="layout-hints"><summary>Cómo usarlo en TikTok y atajos</summary><ul>
              <li>En TikTok LIVE Studio, añade el enlace de salida como fuente de navegador de {width} × {height} px.</li>
              <li>Las ventanas dejan ver la cámara o el juego que coloques debajo de la salida. Los avisos solo se ven aquí.</li>
              <li>La salida se actualiza al instante y no hace falta recargar.</li>
              <li><kbd>Alt</kbd> mueve sin imán · <kbd>Mayús</kbd> bloquea el eje · Flechas: 1 px · <kbd>Mayús</kbd> + flechas: 10 px.</li>
              <li><kbd>Ctrl</kbd> + <kbd>Z</kbd> deshace · <kbd>Ctrl</kbd> + <kbd>Mayús</kbd> + <kbd>Z</kbd> rehace.</li>
            </ul></details>
          </div>
        </section>

        <aside className="layout-inspector layout-figma-side layout-figma-right" data-guide="layout-inspector" aria-label="Propiedades">
          {saveError && <p className="layout-alert error" role="alert">{saveError} Tus cambios siguen en el editor.</p>}
          {setupExtra}
          {current ? <>
            <div className="layout-figma-inspector-head">
              <Button className="layout-figma-back" variant="ghost" size="icon" aria-label="Volver a la escena" title="Volver a la escena · Esc" onClick={()=>setSelected(null)}><ChevronLeft size={16}/></Button>
              <span className="layout-figma-kind">{KindIcon&&<KindIcon size={15}/>}</span>
              <div><strong>{elementDisplayName(current)}</strong><small>{elementKind(current.kind).label===elementDisplayName(current)?'':elementKind(current.kind).label}</small></div>
            </div>
            <div className="layout-inspector-body">
              {current.kind!=='clock'&&current.kind!=='date'&&(current.kind!=='fill'||showPhases)&&<SettingsSection title={current.kind==='text'?'Texto':'Contenido'} className="layout-prop-group">
                <div className="field-stack">
                  {current.kind==='countdown'&&<Field label="Estilo">{id => <Select id={id} value={current.variant||'text'} onChange={e=>{const bar=e.target.value==='bar';update(current.id,{variant:bar?'bar':undefined,...(bar?{title:''}:{})});}}><option value="text">Texto</option><option value="bar">Barra de carga</option></Select>}</Field>}
                  {current.kind!=='text'&&current.kind!=='fill'&&!countdownBar&&<Field label={current.kind==='taskbar'?'Texto del botón':current.kind==='image'?'Nombre del elemento':current.kind==='countdown'?'Etiqueta del contador':'Título'}>{id => <Input id={id} maxLength={80} value={current.title} onChange={e=>update(current.id,{title:e.target.value})}/>}</Field>}
                  {current.kind==='image'&&<>
                    <img className="layout-image-thumbnail" src={current.image} alt="Vista previa del GIF o imagen"/>
                    <FilePicker label={imageTasks>0?'Preparando imagen…':'Cambiar GIF o imagen'} inputLabel="Seleccionar GIF o imagen" accept="image/gif,image/png,image/jpeg,image/webp,.gif,.png,.jpg,.jpeg,.webp" disabled={imageTasks>0} onFile={file=>replaceImage(current.id,file)}/>
                    <Field label="Ajuste de la imagen" hint="Al cambiar el tamaño del marco, la imagen se ajusta al espacio.">{id => <Select id={id} value={current.fit||'cover'} onChange={e=>update(current.id,{fit:e.target.value})}><option value="cover">Llenar el espacio (recorta)</option><option value="contain">Ver la imagen completa</option><option value="stretch">Estirar</option></Select>}</Field>
                    <SwitchList>
                      <ToggleRow label="Usar como fondo" description="Se mueve al fondo y se recorta en los interiores de las ventanas." checked={current.asBackground??false} onCheckedChange={setElementBackground}/>
                    </SwitchList>
                  </>}
                  {current.kind!=='icons'&&current.kind!=='image'&&current.kind!=='fill'&&!messengerSelected&&!countdownBar&&<Field label={current.kind==='taskbar'?'Reloj (vacío para ocultar)':current.kind==='countdown'?'Texto inferior':'Texto'}>{id => <Textarea id={id} rows={3} maxLength={300} value={current.text} onChange={e=>update(current.id,{text:e.target.value})}/>}</Field>}
                  {current.kind==='text'&&current.title&&<div className="layout-inline-actions"><Button variant="ghost" size="sm" onClick={()=>update(current.id,{title:''})}>Quitar encabezado</Button></div>}
                  {countdownBar&&<p className="help">La barra de carga avanza con la cuenta regresiva.</p>}
                  {current.kind!=='text'&&current.kind!=='fill'&&!messengerSelected&&current.kind!=='image'&&!countdownBar&&number('fontSize',current.kind==='icons'?'Tamaño del texto de los iconos (px)':current.kind==='frame'?'Tamaño de texto de la ventana (px)':current.kind==='countdown'?'Tamaño del contador (px)':'Tamaño de texto (px)',10,maxLayoutFontSize,'En píxeles.')}
                  {showPhases&&<PhaseControl element={current} change={patch=>update(current.id,patch)} showPhases={showPhases}/>}
                </div>
              </SettingsSection>}
              {current.kind==='fill'&&<ShapeControls element={current} change={patch=>update(current.id,patch)} setBackground={setElementBackground}/>}
              {current.kind==='text'&&<TextStyleControls element={current} change={patch=>update(current.id,patch)} fonts={fonts} api={api} online={online}/>}
              {current.kind==='clock'&&<ClockControls key={current.id} element={current} change={patch=>update(current.id,patch)} showPhases={showPhases} fonts={fonts} api={api} online={online}/>}
              {current.kind==='date'&&<DateControls key={current.id} element={current} change={patch=>update(current.id,patch)} showPhases={showPhases} fonts={fonts} api={api} online={online}/>}
              <SettingsSection title="Posición y tamaño" className="layout-prop-group">
                <div className="layout-field-grid">
                  {number('x','X (px)',0,Math.min(99,100-current.w))}
                  {number('y','Y (px)',0,Math.min(99,100-current.h))}
                  {number('w','Ancho (px)',current.kind==='fill'?1:5,100-current.x)}{number('h','Alto (px)',(current.kind==='taskbar'||current.kind==='fill')?1:5,100-current.y)}
                </div>
                <p className="help">Arrastra el elemento en la pantalla o escribe los valores exactos. Se miden en píxeles.</p>
              </SettingsSection>
              <details className="layout-advanced">
                <summary><span>Clase CSS</span><span className="layout-fold-meta">{current.cssClass||'Ninguna'}</span></summary>
                <Field label="Clase CSS" hint="Úsala en el CSS del tema como .mi-panel. Se copia al duplicar el elemento.">{id => <Input id={id} maxLength={60} placeholder="mi-panel" value={current.cssClass||''} onChange={e=>update(current.id,{cssClass:e.target.value.replace(/[^A-Za-z0-9_-]/g,'').replace(/^[^A-Za-z_]+/,'').slice(0,60)})}/>}</Field>
              </details>
              {messengerSelected&&<SettingsSection title="Marco de la cámara" className="layout-prop-group">
                <div className="color-field-grid">
                  <ColorField label="Color del marco" value={current.frameColor??defaultCameraColor} onChange={value=>update(current.id,{frameColor:value===defaultCameraColor?undefined:value})}/>
                </div>
                <div className="layout-inline-actions"><Button variant="outline" size="sm" disabled={!current.frameColor} onClick={()=>update(current.id,{frameColor:undefined})}>Restablecer color</Button></div>
                <SwitchList>
                  <ToggleRow label="Animar colores del marco" description="El marco cambia de color suavemente." checked={current.frameAnimated??false} onCheckedChange={checked=>update(current.id,{frameAnimated:checked})}/>
                </SwitchList>
              </SettingsSection>}
              {draft.theme==='xp'&&current.kind==='frame'&&<SettingsSection title="Ventana XP" className="layout-prop-group">
                <details className="layout-advanced">
                  <summary><span>Controles de ventana XP</span><span className="layout-fold-meta">Avanzado</span></summary>
                  <p className="help">Arrastra los tres controles juntos dentro de la ventana.</p>
                  <div className="layout-inline-actions"><Button variant="outline" size="sm" onClick={()=>update(current.id,{xpControls:{x:1,y:0}})}>Restablecer controles XP</Button></div>
                  <div className="layout-field-grid">{controlPosition('x')}{controlPosition('y')}</div>
                  <LayoutNumberField label="Tamaño de controles" ariaLabel="Tamaño de controles (%)" hint="Escala de los controles, de 50 a 400." value={(current.xpControls?.scale??1)*100} min={50} max={400} onChange={value=>update(current.id,{xpControls:{x:current.xpControls?.x??1,y:current.xpControls?.y??0,scale:value/100}})}/>
                </details>
              </SettingsSection>}
              {current.kind==='icons'&&<SettingsSection title="Iconos" className="layout-prop-group">
                <IconRowEditor key={current.id} row={current} selectedIcon={selectedIcon} selectIcon={setSelectedIcon} updateRow={patch=>update(current.id,patch)} updateIcon={updateIcon} notice={notice} imageTask={delta=>setIconImageTasks(count=>count+delta)} format={draft.format} canvasWidth={width} canvasHeight={height}/>
              </SettingsSection>}
              <SwitchList>
                <ToggleRow label="Visible en la salida" description="Desactívalo para ocultarlo de la salida sin borrarlo." checked={!current.hidden} onCheckedChange={checked=>update(current.id,{hidden:!checked})}/>
              </SwitchList>
              <div className="layout-inspector-actions">
                <Button size="sm" variant="outline" onClick={()=>change({elements:[...draft.elements.filter(e=>e.id!==selected),current]})}><Layers size={14}/>Traer al frente</Button>
                {(current.kind==='image'||current.kind==='fill'||current.kind==='clock'||current.kind==='date')&&<Button size="sm" variant="outline" disabled={!canAdd} onClick={()=>duplicateElement(current.id)}><Copy size={14}/>Duplicar</Button>}
                <Button size="sm" variant="destructive" onClick={()=>remove(selected)}><Trash2 size={14}/>Eliminar</Button>
              </div>
            </div>
          </> : <div className="layout-scene-panel">
            <div className="layout-figma-inspector-head">
              <span className="layout-figma-kind"><Palette size={15}/></span>
              <div><strong>{setupTitle}</strong><small>{setupDescription}</small></div>
            </div>
            <div className="layout-inspector-body">
              <SettingsSection title="Tema" meta={themeLabel} className="layout-prop-group">
                <div className="layout-theme-grid">
                  {Object.entries(themes).map(([id,name])=><button key={id} type="button" data-theme={id} className="layout-theme-card" aria-pressed={draft.theme===id} onClick={()=>change({theme:id})}>
                    <span className="layout-theme-preview" aria-hidden="true" style={themePreviewStyle(id)}/><span className="layout-theme-name">{name}</span>
                  </button>)}
                  <button type="button" className="layout-theme-card is-manage" aria-pressed={Boolean(activeCustomTheme)} onClick={()=>setThemeOpen(true)}>
                    <span className="layout-theme-preview layout-theme-preview-custom" aria-hidden="true"><Palette size={14}/></span>
                    <span className="layout-theme-name">{activeCustomTheme ? activeCustomTheme.name : draft.customThemes?.length ? `${draft.customThemes.length} diseños propios` : 'Diseños propios'}</span>
                    <small>{activeCustomTheme ? 'En uso · gestionar' : 'Crear o importar'}</small>
                  </button>
                </div>
                {palette&&<details className="layout-advanced layout-theme-colors">
                  <summary><span>Colores del tema</span><span className="layout-fold-meta">{themeLabel}</span></summary>
                  <div className="color-field-grid">
                    {themeColorRoles.map(role=>{const label=draft.theme==='xp'?role.xpLabel??role.label:role.label;return <ColorField key={role.key} label={label} ariaLabel={label+' del tema'} value={palette[role.key]} onChange={value=>setThemeColor(role.key,value)}/>;})}
                  </div>
                  {draft.themeColors?.[draft.theme]&&<Button variant="outline" size="sm" onClick={resetThemeColors}>Restablecer colores del tema</Button>}
                </details>}
              </SettingsSection>
              <details className="layout-fold" open>
                <summary><span>{welcomeBackgroundEditing ? 'Fondo de la bienvenida' : 'Fondo'}</span><span className="layout-fold-meta">{activeBackgroundLabel}</span></summary>
                <div className="layout-fold-body">
                  <div className="layout-segmented layout-segmented-2" role="group" aria-label={welcomeBackgroundEditing ? 'Tipo de fondo de la bienvenida' : 'Tipo de fondo'}>
                    <button type="button" aria-pressed={activeBackgroundMode==='transparent'} title="Deja ver lo que hay detrás de la escena" onClick={()=>welcomeBackgroundEditing?change({welcomeBackgroundMode:'transparent'}):change({backgroundMode:'transparent',transparent:true,backgroundImage:'',backgroundVideo:'',backgroundBounds:undefined})}><EyeOff size={15}/>Sin fondo</button>
                    <button type="button" aria-pressed={activeBackgroundMode==='color'} onClick={()=>welcomeBackgroundEditing?change({welcomeBackgroundMode:'color',welcomeBackground:activeBackground}):change({backgroundMode:'color',transparent:false,backgroundImage:'',backgroundVideo:'',backgroundBounds:undefined})}><Palette size={15}/>Color</button>
                  </div>
                  <div className="color-field-grid">
                    <ColorField label="Color de fondo" value={activeBackground} onChange={value=>welcomeBackgroundEditing?change({welcomeBackground:value,welcomeBackgroundMode:'color'}):change({background:value,backgroundMode:'color',transparent:false,backgroundImage:'',backgroundVideo:'',backgroundBounds:undefined})}/>
                  </div>
                  {welcomeBackgroundEditing
                    ? <p className="layout-note">{hasWelcomeBackground?'Este color solo se usa en la bienvenida.':'La bienvenida usa el mismo fondo que la cuenta regresiva hasta que cambies este color.'}</p>
                    : hasWelcomeBackground ? <p className="layout-note">La bienvenida tiene su propio fondo.</p> : null}
                  {welcomeBackgroundEditing&&hasWelcomeBackground&&<div className="layout-inline-actions"><Button variant="outline" size="sm" onClick={resetWelcomeBackground}>Usar el fondo de la cuenta regresiva</Button></div>}
                </div>
              </details>
              <details className="layout-fold">
                <summary><span>Tamaño de la pantalla</span><span className="layout-fold-meta">{width} × {height}</span></summary>
                <div className="layout-fold-body">
                  <Field label="Orientación">{id => <Select id={id} value={customResolution?'custom':preset} onChange={event=>{
                    const format=event.target.value;
                    setCustomResolution(format==='custom');
                    if(format==='custom'){
                      const input=event.currentTarget.closest('.layout-panel-setup, .layout-scene-panel')?.querySelector('[aria-label="Ancho de la pantalla (px)"]');
                      input?.focus();input?.select();
                    }else setCanvasSize(format==='portrait'?1080:1920,format==='portrait'?1920:1080);
                  }}><option value="custom">Personalizado</option><option value="landscape">Horizontal · 16:9 (PC)</option><option value="portrait">Vertical · 9:16 (móvil)</option></Select>}</Field>
                  <div className="layout-field-grid">
                    <LayoutNumberField label="Ancho de la pantalla" ariaLabel="Ancho de la pantalla (px)" hint="En píxeles." value={width} min={240} max={7680} onChange={value=>resizeCanvas('width',value)}/>
                    <LayoutNumberField label="Alto de la pantalla" ariaLabel="Alto de la pantalla (px)" hint="En píxeles." value={height} min={240} max={7680} onChange={value=>resizeCanvas('height',value)}/>
                  </div>
                  <p className="layout-note"><SlidersHorizontal size={13}/>{preset==='custom'?'Tamaño personalizado. Todo se adapta solo.':'Al cambiar la orientación, todo se adapta solo.'}</p>
                </div>
              </details>
            </div>
          </div>}
        </aside>
      </div>
    </>
    <Dialog open={libraryOpen} keepMounted onClose={()=>setLibraryOpen(false)} className="layout-dialog layout-dialog-library" backdropClassName="layout-dialog-backdrop" aria-label={libraryTitle}>
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar biblioteca" onClick={()=>setLibraryOpen(false)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <LayoutLibrary document={draft} tool={tool} api={api} notice={notice} open={openComposition} compositionId={compositionId} busy={iconImageTasks>0} preview={layout=><LayoutCanvas document={layout} countdown={countdown} phase={phase}/>} onClose={()=>setLibraryOpen(false)} onCreated={openCreatedScene} createRequest={createRequest} title={libraryTitle} description={libraryDescription} footnote={libraryFootnote} outputLinks={libraryOutputLinks} activeSceneId={activeSceneId} onActivate={onActivateScene}/>
      </div>
    </Dialog>

    <Dialog open={renameOpen} onClose={()=>!sceneWorking&&setRenameOpen(false)} className="layout-dialog layout-dialog-scene" backdropClassName="layout-dialog-backdrop" aria-labelledby="layout-rename-scene-title">
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar renombrado" onClick={()=>!sceneWorking&&setRenameOpen(false)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <header className="layout-dialog-heading">
          <span className="layout-dialog-icon"><Pencil size={18}/></span>
          <div><p className="eyebrow">RENOMBRAR</p><h2 id="layout-rename-scene-title">Cambiar el nombre</h2><p className="help">Solo cambia el nombre de esta escena. No crea ni duplica nada.</p></div>
        </header>
        <form className="layout-scene-form" onSubmit={renameScene}>
          <Field label="Nombre de la escena">{id => <Input id={id} autoFocus maxLength={80} value={renameName} onChange={event=>{setRenameName(event.target.value);setRenameError('');}}/>}</Field>
          {renameError&&<p className="error" role="alert">{renameError}</p>}
          <div className="layout-scene-form-actions">
            <Button type="submit" disabled={sceneWorking||!renameName.trim()}>{sceneWorking?'Guardando…':'Guardar nombre'}</Button>
            <Button type="button" variant="outline" disabled={sceneWorking} onClick={()=>setRenameOpen(false)}>Cancelar</Button>
          </div>
        </form>
      </div>
    </Dialog>

    <Dialog open={deleteOpen} onClose={()=>!sceneWorking&&setDeleteOpen(false)} className="layout-dialog layout-dialog-scene" backdropClassName="layout-dialog-backdrop" aria-labelledby="layout-delete-scene-title">
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar eliminación" onClick={()=>!sceneWorking&&setDeleteOpen(false)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <header className="layout-dialog-heading">
          <span className="layout-dialog-icon"><Trash2 size={18}/></span>
          <div><p className="eyebrow">ELIMINAR ESCENA</p><h2 id="layout-delete-scene-title">¿Eliminar «{activeSceneName}»?</h2><p className="help">Su enlace de salida dejará de funcionar. Esta acción no se puede deshacer.</p></div>
        </header>
        <form className="layout-scene-form" onSubmit={deleteScene}>
          <div className="layout-scene-form-actions">
            <Button type="submit" variant="destructive" disabled={sceneWorking}>{sceneWorking?'Eliminando…':'Confirmar eliminación'}</Button>
            <Button type="button" variant="outline" disabled={sceneWorking} onClick={()=>setDeleteOpen(false)}>Cancelar</Button>
          </div>
        </form>
      </div>
    </Dialog>

    <Dialog open={templatesOpen} keepMounted onClose={()=>setTemplatesOpen(false)} className="layout-dialog layout-dialog-templates" backdropClassName="layout-dialog-backdrop" aria-labelledby="layout-templates-title">
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar plantillas" onClick={()=>setTemplatesOpen(false)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <header className="layout-dialog-heading">
          <span className="layout-dialog-icon"><LayoutTemplate size={18}/></span>
          <div><p className="eyebrow">PENSADO PARA TIKTOK LIVE</p><h2 id="layout-templates-title">Plantillas de escena</h2><p className="help">Empieza con una escena vertical 9:16 y personaliza cada ventana. Aplicar una plantilla reemplaza el borrador actual.</p></div>
        </header>
        {templateUndo&&<div className="layout-undo-bar"><Wand2 size={15}/><span>Plantilla <strong>{templateUndo}</strong> aplicada.</span><Button variant="ghost" size="sm" onClick={undoTemplate}><Undo2 size={14}/>Deshacer</Button></div>}
        <div className="layout-template-grid">
          {Object.entries(templates).map(([id,template])=><button type="button" className="layout-template-card vertical-preset" key={id} onClick={()=>applyTemplate(id)}>
            <span className="layout-template-preview" aria-hidden="true">
              {template.elements.map(e=><i key={e.id} className={'mini-'+e.kind} style={{left:e.x+'%',top:e.y+'%',width:e.w+'%',height:e.h+'%'}}/>)}
              <span className="layout-template-format">9:16</span>
            </span>
            <span className="layout-template-copy">
              <strong>{template.name}</strong>
              <small>{template.description}</small>
              <span className="layout-template-meta"><span>{template.elements.length} elementos</span><b>Usar plantilla →</b></span>
            </span>
          </button>)}
        </div>
        <p className="help layout-dialog-footnote">{templateNote ?? `Las plantillas usan el tema activo (${themeLabel}) y el tamaño vertical. Después puedes cambiar la orientación, el fondo o cualquier ventana.`}</p>
      </div>
    </Dialog>

    <Dialog open={themeOpen} keepMounted onClose={()=>setThemeOpen(false)} className="layout-dialog layout-dialog-theme" backdropClassName="layout-dialog-backdrop" aria-label="Temas CSS de esta escena">
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar temas CSS" onClick={()=>setThemeOpen(false)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <CustomThemeEditor document={draft} change={change} preview={<LayoutCanvas document={draft} countdown={countdown} phase={phase}/>}/>
      </div>
    </Dialog>
  </div>;
}

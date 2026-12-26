import { useOutputOrigin } from '../hooks/use-output-origin';
import { OutputLinks } from './output-controls';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { notificationFontStack, NotificationFontResource } from './notification-fonts';
import { imageMimeFromBytes, maxImageBytes } from '../../../modules/notifications/image-files';
import { inspectNotificationMedia } from '../lib/notification-media';
import { MediaPicker, AlertAudio, AudioTrimmer, VideoClip } from './notification-media';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bell, Film, Gift, Heart, ImagePlus, LogIn, Music2, PackageOpen, Share2, Star, Play, SkipForward, Trash2, SlidersHorizontal, Type, X } from 'lucide-react';
import { Badge, Button, Card, Dialog, Input, Textarea } from './ui';
import { Field, ModuleIntro, RangeField, SettingsSection, SwitchList, Toggle, ToggleRow } from './fields';
import { EditorTabs } from './editor-tabs';
import { useStudio } from '../hooks/use-studio';
import { eventNames, eventPlatforms, platformNames, migrateNotifications, notificationText, notificationTextParts, notificationCopy, notificationOutputPath, notificationDesign, designExtras, isLocalNotificationAsset, defaultAlertAudio, defaultAlertImages } from '../../../modules/notifications/config';
import { SocialPlatformIcon } from './social-icons';
import { normalizePlatforms } from '../lib/platform-scope';
import { NotificationDesign } from './notification-design';
import { EditorViewSwitch } from './editor-view-switch';
import { validateThemeCSS } from '../../../shared/custom-themes';
import './editor-workspace.css';
import './notification-editor.css';

const icons = { follow: Heart, gift: Gift, share: Share2, sub: Star, join: LogIn, chest: PackageOpen };
const example = { user: 'María', gift: 'Rosa', count: 3, bits: 100, tier: 1 };
const typeInfo = {
  follow: { description: 'Cuando alguien nuevo empieza a seguirte en TikTok o Twitch.', action: 'Nuevo seguidor' },
  gift: { description: 'Un regalo de TikTok o bits de Twitch.', action: 'Regalo recibido' },
  share: { description: 'Cuando alguien comparte tu directo.', action: 'Directo compartido' },
  sub: { description: 'Un Super Fan de TikTok o una suscripción de Twitch.', action: 'Nueva suscripción' },
  join: { description: 'Cuando alguien entra al directo.', action: 'Nueva entrada' },
  chest: { description: 'Cuando alguien comparte un cofre en el directo.', action: 'Cofre en el directo' },
};
const positionLabels = {
  'top-left': 'Arriba · izquierda', 'top-center': 'Arriba · centro', 'top-right': 'Arriba · derecha',
  'bottom-left': 'Abajo · izquierda', 'bottom-center': 'Abajo · centro', 'bottom-right': 'Abajo · derecha',
};
const variables = ['usuario', 'regalo', 'cantidad', 'bits', 'tier', 'plataforma'];

function AlertPreview({ visual, replay }) {
  const stage = useRef(null);
  const banner = useRef(null);
  const [width, setWidth] = useState(0);
  const [bannerHeight, setBannerHeight] = useState(0);
  useLayoutEffect(() => {
    const frame = stage.current;
    const content = banner.current;
    const resize = () => {
      setWidth(frame.clientWidth);
      setBannerHeight(content.offsetHeight);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    observer.observe(content, { box: 'border-box' });
    window.addEventListener('resize', resize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [replay, visual.type]);
  const canvasWidth = Math.max(800, Number(visual.style.width) + 48);
  const canvasHeight = Math.max(canvasWidth * 9/16, bannerHeight + 48);
  return <div className="notification-stage" ref={stage} style={{ aspectRatio: `${canvasWidth} / ${canvasHeight}` }}>
    <div className="notification-preview-canvas" style={{ width:canvasWidth, height:canvasHeight, transform:`scale(${width ? width/canvasWidth : 1})` }}>
      <NotificationVisual key={replay + visual.type} notification={visual} bannerRef={banner}/>
    </div>
  </div>;
}

function VideoTrimmer({event,duration,update}) {
  const length=event.videoDuration, start=event.videoStart??0, end=event.videoEnd??Math.min(length,duration);
  useEffect(()=>{if(end-start>duration)update('videoEnd',start+duration);},[duration,start,end]);
  const changeStart=value=>{const next=Math.max(0,Math.min(length-.1,Number(value)));update('videoStart',next);update('videoEnd',Math.min(length,next+Math.min(duration,end-start)));};
  const changeEnd=value=>update('videoEnd',Math.max(start+.1,Math.min(length,start+duration,Number(value))));
  const muted=event.videoMuted??true;
  return <div className="alert-video-trimmer"><p className="help">Archivo: {length.toFixed(1)} s · Fragmento: {(end-start).toFixed(1)} s · Máximo: {duration} s.</p>
    <div className="field-stack">
      <div className="form-row">
        <Field label="Inicio" hint="Segundos del video donde empieza el fragmento.">{id=><Input id={id} type="number" min="0" max={Math.max(0,length-.1)} step="any" value={start} onChange={e=>changeStart(e.target.value)}/>}</Field>
        <Field label="Fin" hint="Segundos del video donde termina el fragmento.">{id=><Input id={id} type="number" min={start+.1} max={Math.min(length,start+duration)} step="any" value={end} onChange={e=>changeEnd(e.target.value)}/>}</Field>
      </div>
      <RangeField label="Inicio del fragmento" hint="Arrastra para mover el inicio del recorte." min={0} max={Math.max(0,length-.1)} step={0.1} value={Number(start)} display={value=>Number(value).toFixed(1)+' s'} onChange={changeStart}/>
      <SwitchList>
        <ToggleRow label="Sonido del video" description="Reproduce el audio original del video." checked={!muted} onCheckedChange={checked=>update('videoMuted',!checked)}/>
      </SwitchList>
      {!muted&&!event.audio&&<RangeField label="Volumen del video" hint="0 = silencio; 100 = volumen máximo." min={0} max={100} value={event.volume??80} onChange={value=>update('volume',value)}/>}
      {event.audio&&<p className="help">El audio personalizado sustituye al sonido del video.</p>}
    </div>
  </div>;
}

function NotificationText({ parts, text }) {
  const segments = Array.isArray(parts) && parts.length ? parts : [{ text: text || '', name: false }];
  return segments.map((part, index) => part.name ? <span key={index} className="notification-name">{part.text}</span> : part.text);
}

export function NotificationVisual({ notification, live = false, bannerRef }) {
  if (!notification) return null;
  const { type, title, message, titleParts, messageParts, image } = notification;
  const style = { ...designExtras, ...notification.style };
  const Icon = icons[type] || Bell;
  const nameColorTiktok = style.nameColorTiktok || designExtras.nameColorTiktok;
  const nameColorTwitch = style.nameColorTwitch || designExtras.nameColorTwitch;
  const nameColor = notification.platform === 'twitch' ? nameColorTwitch : nameColorTiktok;
  let css = ''; try { if (style.cssEnabled) css = validateThemeCSS(style.customCss); } catch {}
  return <div className={'notification-position ' + style.position}><NotificationFontResource family={style.fontFamily}/><style>{css}</style>
    <div ref={bannerRef} className={'notification-banner layout-' + style.layout + ' animate-' + style.animation} data-text-effect={style.textEffect || 'solid'} style={{ background: style.background + Math.round(style.backgroundOpacity*2.55).toString(16).padStart(2,'0'), color: style.color, '--alert-accent': style.accent, '--alert-name-color': nameColor, '--alert-name-color-tiktok': nameColorTiktok, '--alert-name-color-twitch': nameColorTwitch, '--sb-fx-1': style.textEffectColor || style.color, '--sb-fx-2': style.textEffectColor2 || style.accent, '--sb-fx-3': style.textEffectColor3 || '#7eeaff', '--sb-fx-4': style.textEffectColor4 || '#b7a3ff', '--sb-fx-5': style.textEffectColor5 || '#ffd166', fontSize: style.fontSize + 'px', borderRadius: style.radius + 'px', width:style.width+'px', padding:style.padding+'px', borderWidth:style.borderWidth+'px', boxShadow:style.shadow?undefined:'none', textAlign:style.textAlign, fontFamily:notificationFontStack(style.fontFamily),borderColor:style.accent+Math.round((style.borderOpacity??100)*2.55).toString(16).padStart(2,'0'),animationDuration:(style.animationSpeed??500)+'ms' }}>
      {isLocalNotificationAsset('video',notification.video)?<VideoClip src={notification.video} start={notification.videoStart} end={notification.videoEnd} muted={!live||!!notification.audio||notification.videoMuted} volume={notification.volume} fit={style.imageFit} autoPlay style={{width:style.imageSize+'px',height:style.imageSize+'px',maxWidth:'100%',borderRadius:style.imageRadius+'px',overflow:'hidden'}}/>:isLocalNotificationAsset('image',image)?<img className="notification-image" src={image} alt={style.layout==='image-only'?title:''} style={{width:style.imageSize+'px',height:style.imageSize+'px',objectFit:style.imageFit,borderRadius:style.imageRadius+'px'}}/>:<span className="notification-symbol"><Icon aria-hidden="true"/></span>}
      {style.layout !== 'image-only' && <div className="notification-copy" style={{textShadow: style.textShadow ? '0 1px 2px #000, 0 2px 6px #000c' : undefined}}>
        <strong className="sb-text-fx" style={{fontWeight:style.fontWeight}}><NotificationText parts={titleParts} text={title}/></strong><p className="sb-text-fx"><NotificationText parts={messageParts} text={message}/></p>
      </div>}
    </div>
  </div>;
}

export function NotificationsOutput() {
  const { state, online } = useStudio('notifications');
  const current = state?.tools.notifications?.current;
  const queueEpoch = state?.tools.notifications?.queueEpoch ?? 0;
  const [playing, setPlaying] = useState(null);
  const pending = useRef([]);
  const playingRef = useRef(null);
  const seen = useRef('');
  const epoch = useRef(null);
  const timer = useRef(null);
  useEffect(() => {
    document.documentElement.classList.add('notifications-output');
    document.documentElement.style.colorScheme = 'normal';
    return () => {document.documentElement.classList.remove('notifications-output');document.documentElement.style.removeProperty('color-scheme');};
  }, []);
  const reset = useCallback(() => {
    clearTimeout(timer.current); pending.current = []; playingRef.current = null; seen.current = ''; setPlaying(null);
  }, []);
  // Cada alerta se muestra su duración completa desde que la salida la pinta.
  // Las que ya vencieron en el centro se descartan para no acumular retraso.
  const showNext = useCallback(() => {
    clearTimeout(timer.current);
    const now = Date.now();
    let next = pending.current.shift() || null;
    while (next && Number.isFinite(next.expiresAt) && next.expiresAt <= now) next = pending.current.shift() || null;
    playingRef.current = next;
    setPlaying(next);
    if (next) timer.current = setTimeout(() => { playingRef.current = null; showNext(); }, Math.max(0, (Number(next.style?.duration) || 0) * 1000));
  }, []);
  useEffect(() => {
    if (!online) { reset(); epoch.current = null; seen.current = ''; return; }
    if (epoch.current !== queueEpoch) { reset(); epoch.current = queueEpoch; }
    if (!current || current.id === seen.current) return;
    seen.current = current.id;
    if (Number.isFinite(current.expiresAt) && current.expiresAt <= Date.now()) return;
    pending.current.push(current);
    if (!playingRef.current) showNext();
  }, [current?.id, current?.expiresAt, queueEpoch, online, reset, showNext]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return <div className="notification-stage output-stage">{playing && <div key={playing.id}><NotificationVisual notification={playing} live/>{isLocalNotificationAsset('audio',playing.audio) && <AlertAudio notification={playing}/>}</div>}</div>;
}

export function NotificationsStudio({ tool, api, notice, connected, online, platforms, twitchConnected }) {
  const outputOrigin = useOutputOrigin();
  const activePlatforms = normalizePlatforms(platforms);
  const availableTypes = Object.keys(eventNames).filter(id => eventPlatforms[id].some(platform => activePlatforms.includes(platform)));
  // A running server from a previous version may not know the newest alert types yet.
  const remoteConfig = useMemo(() => {
    try { return tool.config ? migrateNotifications(tool.config) : tool.config; }
    catch { return tool.config; }
  }, [tool.config]);
  const {config,setConfig,dirty,saving,error:saveError}=useNotificationSettings(remoteConfig,tool.revision,api,online);
  const [uploading,setUploading] = useState('');
  const [type,setType]=useState('follow'),[preview,setPreview]=useState(0);
  const [panel, setPanel] = useState('content');
  const [mobileView, setMobileView] = useState('editor');
  const [mediaOpen, setMediaOpen] = useState(false);
  const [previewPlatform, setPreviewPlatform] = useState(activePlatforms[0]);
  const update=(key,value)=>setConfig(s=>({...s,[key]:value}));
  const updateEvent=(key,value)=>setConfig(s=>({...s,events:{...s.events,[type]:{...s.events[type],[key]:value}}}));
  const output = new URL(notificationOutputPath, outputOrigin).href;
  const event = config.events[type] || config.events.follow;
  const sources = event.sources || [];
  const design = notificationDesign(config,type);
  const TypeIcon = icons[type] || Bell;
  const typeLabel = id => {
    if (id === 'gift' && activePlatforms.length === 1 && activePlatforms[0] === 'twitch') return 'Bits';
    if (id === 'sub' && activePlatforms.length === 1 && activePlatforms[0] === 'tiktok') return 'Super Fan';
    return eventNames[id] || id;
  };
  const connections = activePlatforms.map(id => ({ id, name: platformNames[id], connected: id === 'tiktok' ? Boolean(connected) : Boolean(twitchConnected) }));
  const editPlatform = sources.includes(previewPlatform) ? previewPlatform : sources[0] || activePlatforms[0];
  const copyEnabled = Boolean(event.copy);
  const text = notificationCopy(event, editPlatform);
  const updateText = (key,value) => copyEnabled
    ? setConfig(s => {
        const current = s.events[type];
        const entry = current.copy?.[editPlatform] || { title: current.title, message: current.message };
        return { ...s, events: { ...s.events, [type]: { ...current, copy: { ...current.copy, [editPlatform]: { ...entry, [key]: value } } } } };
      })
    : updateEvent(key,value);
  const toggleCopy = on => setConfig(s => {
    const current = s.events[type];
    if (!on) return { ...s, events: { ...s.events, [type]: { ...current, copy: null } } };
    const copy = { ...(current.copy || {}) };
    for (const platform of current.sources || []) copy[platform] = copy[platform] || { title: current.title, message: current.message };
    return { ...s, events: { ...s.events, [type]: { ...current, copy } } };
  });
  const toggleSource = (platform,on) => {
    const list = event.sources || [];
    if (!on && list.length === 1) return;
    const next = on ? [...list, platform] : list.filter(item => item !== platform);
    updateEvent('sources', next);
    if (!next.includes(previewPlatform)) setPreviewPlatform(next[0]);
  };
  const updateDesign = (key,value) => event.appearance
    ? setConfig(state => ({...state,events:{...state.events,[type]:{...state.events[type],appearance:{...design,...state.events[type].appearance,[key]:value}}}}))
    : update(key,value);
  const previewData = { ...example, platform: editPlatform };
  const visual = { type, platform: editPlatform, video:event.video, videoStart:event.videoStart, videoEnd:event.videoEnd, videoMuted:true, image:event.image, style: design, title: notificationText(text.title, previewData), message: notificationText(text.message, previewData), titleParts: notificationTextParts(text.title, previewData), messageParts: notificationTextParts(text.message, previewData) };
  const activeEventPlatforms = eventPlatforms[type].filter(platform => activePlatforms.includes(platform));
  const sourceNameColorPlatforms = activeEventPlatforms.filter(platform => (event.sources || []).includes(platform));
  const nameColorPlatforms = sourceNameColorPlatforms.length ? sourceNameColorPlatforms : activeEventPlatforms;
  const setMedia = (target, kind, src, name, metadata = {}) => {
    const patch = { [kind]:src, [kind + 'Name']:name, ...metadata };
    if (src && kind === 'image') Object.assign(patch, { video:'', videoName:'' });
    if (src && kind === 'video') Object.assign(patch, { image:'', imageName:'' });
    if (kind === 'audio') Object.assign(patch, { audioStart:0, audioEnd:0, audioDuration:0 });
    setConfig(s => ({...s, events:{...s.events, [target]:{...s.events[target], ...patch}}}));
  };
  // Vuelve a colocar el archivo predeterminado del módulo para esta alerta.
  const resetMedia = kind => setConfig(s => {
    const defaults = kind === 'image' ? defaultAlertImages[type] : defaultAlertAudio[type];
    if (!defaults) return s;
    const patch = { ...defaults, ...(kind === 'image' ? { video:'', videoName:'' } : { audioStart:0, audioEnd:0 }) };
    return { ...s, events: { ...s.events, [type]: { ...s.events[type], ...patch } } };
  });
  const addVariable = name => updateText('message', (text.message || '') + (text.message && !/\s$/.test(text.message) ? ' ' : '') + '{' + name + '}');
  const visualName = event.video ? event.videoName : event.imageName;
  const hasMedia = Boolean(event.image || event.video || event.audio);
  const availableKey = availableTypes.join(',');
  const sourcesKey = (event.sources || []).join(',');
  useEffect(() => {
    if (!availableTypes.includes(type)) setType(availableTypes[0] || 'follow');
    if (!event.sources?.includes(previewPlatform)) setPreviewPlatform(event.sources?.[0] || activePlatforms[0]);
  }, [availableKey, type, sourcesKey, previewPlatform]);
  useEffect(() => {
    if (!mediaOpen) return;
    const onKey = keyEvent => { if (keyEvent.key === 'Escape') { keyEvent.preventDefault(); setMediaOpen(false); } };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = setTimeout(() => document.getElementById('notification-media-dialog')?.focus(), 20);
    return () => { clearTimeout(focusTimer); document.removeEventListener('keydown', onKey); document.body.style.overflow = previousOverflow; };
  }, [mediaOpen]);
  const upload = async (file,kind='image') => {
    const target=type; if(!file)return;
    const formats={image:['image/png','image/jpeg','image/webp','image/gif'],audio:['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/ogg'],video:['video/mp4','video/webm']};
    const limit=kind==='image'?maxImageBytes:(kind==='video'?30:5)*1024*1024;
    if(file.size>limit)throw new Error('El archivo pesa '+(file.size/1024/1024).toFixed(1)+' MB; el máximo es '+(limit/1024/1024)+' MB.');
    if(kind!=='image'&&!formats[kind].includes(file.type))throw new Error(kind==='audio'?'Elige MP3, WAV u OGG.':'Elige MP4 o WebM.');
    setUploading(kind);
    try {
      let data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('No se pudo leer la imagen'));reader.readAsDataURL(file);});
      if(kind==='image'){
        const encoded=data.slice(data.indexOf(',')+1),signature=Uint8Array.from(atob(encoded.slice(0,24)),c=>c.charCodeAt(0));
        const mime=imageMimeFromBytes(signature);
        if(!mime)throw new Error('El contenido no es una imagen PNG, JPG, WebP o GIF válida.');
        data='data:'+mime+';base64,'+encoded;
      }
      const metadata=kind==='audio'?{}:await inspectNotificationMedia(data,kind,design.duration);
      const result=await api('notifications/upload',{data,kind},{throwOnError:true});
      if(result?.[kind]) setMedia(target,kind,result[kind],file.name.slice(0,180),metadata);
    } catch(error){notice(error.message,{type:'error'});throw error;} finally{setUploading('');}
  };
  const saveStatus = saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado';
  return <div className="notifications-studio editor-workspace">
    <ModuleHeader module="notifications" guide="notifications-header" eyebrow="Alertas del directo" title="Notificaciones"
      subtitle="Diseña cómo reacciona tu directo a cada muestra de apoyo de la comunidad."
      connections={connections}
      statusText={connections.some(item => item.connected) ? 'Recibiendo eventos de las plataformas conectadas.' : 'Conecta TikTok o Twitch para recibir eventos.'}
      compatibility={false}
      actions={<>
        <Badge className={dirty || saving ? 'warn' : 'success'}>{saveStatus}</Badge>
        <ModulePlatformCompatibility module="notifications"/>
        <ModuleTourButton module="notifications"/>
        <OutputLinks notice={notice} url={output} message="Enlace de notificaciones copiado." fallback="Enlace de notificaciones" copyLabel="Copiar enlace" openLabel="Abrir salida" iconSize={15} size="sm"/>
      </>}/>
    {tool.error && <p className="error" role="alert">{tool.error}</p>}
    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Editar alerta" monitorLabel="Vista previa y cola"/>
    <div className="notifications-grid editor-workspace-grid" data-view={mobileView}>
      <Card className="notifications-settings editor-workspace-settings">
        <ModuleIntro title="Notificaciones" description="Elige qué eventos muestran una alerta y cómo se ven en tu directo." data-guide="notifications-activation">
          <Toggle name="enabled" label="Mostrar en el directo" settings={config} update={update}/>
        </ModuleIntro>
        <SettingsSection title="Tipo de alerta" meta={`${availableTypes.length} tipos según tus plataformas`} data-guide="notifications-types" className="notification-type-section">
          <div className="notification-types" role="group" aria-label="Tipo de alerta">{availableTypes.map(id => { const Icon = icons[id]; return <Button key={id} variant="outline" data-type={id} data-enabled={config.events[id].enabled} title={typeInfo[id].description} aria-pressed={type === id} onClick={() => setType(id)}><Icon size={17}/><span>{typeLabel(id)}</span><span className="notification-type-platforms" aria-hidden="true">{eventPlatforms[id].filter(platform => activePlatforms.includes(platform)).map(platform => <SocialPlatformIcon key={platform} platform={platform} size={11}/>)}</span></Button>; })}</div>
        </SettingsSection>
        <div className="notification-alert-heading">
          <div className="notification-alert-identity">
            <span className="notification-alert-icon" data-type={type} aria-hidden="true"><TypeIcon size={17}/></span>
            <div><h3>{typeLabel(type)}</h3><p className="help">{typeInfo[type].description}</p></div>
          </div>
          <Toggle name="enabled" label={'Mostrar alerta de ' + typeLabel(type)} description={event.enabled ? 'Aparece en el directo cuando ocurre este evento.' : 'No se muestra en el directo.'} settings={event} update={updateEvent}/>
        </div>
        {eventPlatforms[type].filter(platform => activePlatforms.includes(platform)).length > 1 && <SettingsSection title="Plataformas" className="notification-sources-section">
          <p className="help">Elige desde dónde puede llegar esta alerta.</p>
          <SwitchList className="notification-source-toggles">{eventPlatforms[type].filter(platform => activePlatforms.includes(platform)).map(platform => <Toggle key={platform} name="on" label={'Avisar en ' + platformNames[platform]} settings={{ on: (event.sources || []).includes(platform) }} update={(_,on) => toggleSource(platform,on)}/>)}</SwitchList>
        </SettingsSection>}
        <EditorTabs label="Ajustes de la alerta" value={panel} onChange={setPanel}
          className="notification-editor-tabs" listProps={{ 'data-guide': 'notifications-editor' }}
          tabs={[
            { id: 'content', label: 'Contenido', icon: Type, panelProps: { 'data-panel': 'content' }, content: <div className="settings-tab">
            <SettingsSection title="Texto de la alerta">
              <p className="help">Aparece en la vista previa y en el directo.</p>
              {sources.length > 1 && <SwitchList>
                <Toggle name="copy" label="Texto distinto por plataforma" description={copyEnabled ? 'Cada plataforma tiene su propio título y mensaje.' : 'Se usa el mismo texto en todas las plataformas.'} settings={{ copy: copyEnabled }} update={(_,on) => toggleCopy(on)}/>
              </SwitchList>}
              {copyEnabled && sources.length > 1 && <div className="notification-platform-switch" role="group" aria-label="Plataforma del texto">{sources.map(platform => <Button key={platform} variant="outline" size="sm" className="notification-platform-option" aria-pressed={editPlatform === platform} onClick={() => setPreviewPlatform(platform)}><SocialPlatformIcon platform={platform} size={14}/>{platformNames[platform]}</Button>)}</div>}
              {copyEnabled && sources.length > 1 && <p className="help">Editando el texto de {platformNames[editPlatform]}.</p>}
              <div className="field-stack">
                <Field label="Título de la alerta">{id => <Input id={id} value={text.title} required maxLength={100} onChange={e => updateText('title', e.target.value)}/>}</Field>
                <Field label="Mensaje">{id => <Textarea id={id} rows={2} value={text.message} maxLength={300} onChange={e => updateText('message', e.target.value)}/>}</Field>
                {type === 'gift' && sources.includes('twitch') && <Field label="Ignorar bits menores de" hint={editPlatform === 'twitch' ? 'Los bits por debajo de este número no muestran alerta.' : 'Se aplica a los bits de Twitch.'}>{id => <Input id={id} type="number" min="0" max="1000000" step="1" value={event.minBits ?? 0} onChange={e => updateEvent('minBits', Number(e.target.value))}/>}</Field>}
                <div className="notification-variables" aria-label="Insertar variables en el mensaje">
                  <span className="help">Insertar variable</span>
                  {variables.map(name => <Button key={name} type="button" variant="outline" size="sm" className="notification-variable" aria-label={'Insertar variable ' + name} title={'Insertar variable ' + name} onClick={() => addVariable(name)}>{'{' + name + '}'}</Button>)}
                </div>
              </div>
            </SettingsSection>
            <SettingsSection title="Multimedia">
              <p className="help">Una imagen o un video, con sonido opcional.</p>
              <div className="notification-media-summary">
                <div className="notification-media-summary-slots">
                  <div className={'notification-media-summary-item' + (event.image || event.video ? ' is-filled' : '')}>
                    <span className="notification-media-summary-thumb">
                      {event.image ? <img src={event.image} alt="Miniatura de la imagen de la alerta"/> : event.video ? <Film size={17}/> : <ImagePlus size={17}/>}
                    </span>
                    <div className="notification-media-summary-copy">
                      <strong>{event.video ? 'Video' : event.image ? 'Imagen o GIF' : 'Contenido visual'}</strong>
                      <span className={visualName ? '' : 'is-empty'} title={visualName || undefined}>{visualName || 'Sin archivo'}</span>
                    </div>
                  </div>
                  <div className={'notification-media-summary-item' + (event.audio ? ' is-filled' : '')}>
                    <span className="notification-media-summary-thumb is-audio"><Music2 size={17}/></span>
                    <div className="notification-media-summary-copy">
                      <strong>Sonido</strong>
                      <span className={event.audio ? '' : 'is-empty'} title={event.audioName || undefined}>{event.audio ? event.audioName : 'Sin sonido'}</span>
                      {event.audio && event.audioEnd > 0 && <span className="notification-media-summary-extra">Fragmento {Number(event.audioStart || 0).toFixed(1)}–{Number(event.audioEnd).toFixed(1)} s</span>}
                    </div>
                  </div>
                </div>
                <Button variant="outline" onClick={() => setMediaOpen(true)}><SlidersHorizontal size={15}/>{hasMedia ? 'Gestionar multimedia' : 'Añadir multimedia'}</Button>
              </div>
              <Dialog open={mediaOpen} onClose={() => setMediaOpen(false)} keepMounted backdropClassName="notification-media-backdrop" className="notification-media-dialog" id="notification-media-dialog" tabIndex={-1} aria-label={'Multimedia de ' + typeLabel(type)}>
                <div className="notification-media-dialog-header">
                  <div><h2>Multimedia de {typeLabel(type)}</h2><p className="help">Elige una imagen o un video y, si quieres, añade un sonido. También puedes recortar el video, elegir un fragmento del audio y ajustar el volumen.</p></div>
                  <Button variant="ghost" size="icon" onClick={() => setMediaOpen(false)} aria-label="Cerrar multimedia" title="Cerrar multimedia"><X size={18}/></Button>
                </div>
                <div className="notification-media-dialog-body">
                  <div className="notification-attachments">
                    <div className="notification-media-visual">
                      <MediaPicker kind="image" src={event.image} name={event.imageName} busy={uploading==='image'} disabled={!!uploading||!online} onFile={file=>upload(file,'image')} onRemove={()=>setMedia(type,'image','','')} onReset={defaultAlertImages[type] ? ()=>resetMedia('image') : undefined}/>
                      <span className="notification-media-divider" aria-hidden="true">o</span>
                      <MediaPicker kind="video" src={event.video} name={event.videoName} busy={uploading==='video'} disabled={!!uploading||!online} onFile={file=>upload(file,'video')} onRemove={()=>setMedia(type,'video','','')}/>
                    </div>
                    <MediaPicker kind="audio" src={event.audio} name={event.audioName} busy={uploading==='audio'} disabled={!!uploading||!online} onFile={file=>upload(file,'audio')} onRemove={()=>setMedia(type,'audio','','')} onReset={defaultAlertAudio[type] ? ()=>resetMedia('audio') : undefined}/>
                  </div>
                  {event.video && <details className="notification-design-section notification-media-options"><summary>Recorte y sonido del video</summary><VideoTrimmer key={type+event.video} event={event} duration={design.duration} update={updateEvent}/></details>}
                  {event.audio && <SettingsSection title="Fragmento de audio" className="notification-audio-options">
                    <p className="help">Elige la parte que sonará con la alerta.</p>
                    <AudioTrimmer key={type+event.audio} src={event.audio} start={event.audioStart??0} end={event.audioEnd??0} duration={event.audioDuration??0} limit={design.duration} accent={design.accent} active={mediaOpen} onChange={updateEvent}/>
                    <div className="notification-volume"><RangeField label="Volumen" hint="0 = silencio; 100 = volumen máximo." min={0} max={100} value={event.volume??80} onChange={value=>updateEvent('volume',value)}/></div>
                  </SettingsSection>}
                </div>
                <div className="notification-media-dialog-footer">
                  <p className="help">Los cambios se guardan automáticamente.</p>
                  <Button onClick={() => setMediaOpen(false)}>Listo</Button>
                </div>
              </Dialog>
            </SettingsSection>
            </div> },
            { id: 'design', label: 'Diseño', icon: SlidersHorizontal, panelProps: { 'data-panel': 'design' }, content: <div className="settings-tab">
            <div className={'notification-custom-design' + (event.appearance ? ' is-active' : '')}>
              <SwitchList>
                <Toggle name="custom" label="Diseño propio para esta alerta" description={event.appearance?'Solo cambia '+typeLabel(type)+'.':'Estás editando el diseño compartido.'} settings={{custom:!!event.appearance}} update={(_,value)=>updateEvent('appearance',value?notificationDesign(config,type):null)}/>
              </SwitchList>
            </div>
            <NotificationDesign design={design} update={updateDesign} resize={values=>setConfig(s=>s.events[type].appearance?{...s,events:{...s.events,[type]:{...s.events[type],appearance:{...s.events[type].appearance,...values}}}}:{...s,...values})} fonts={tool.fonts} api={api} online={online} custom={Boolean(event.appearance)} platforms={nameColorPlatforms} previewPlatform={editPlatform} onPreviewPlatform={setPreviewPlatform}/>
            </div> },
          ]}
        />
        {saveError&&<p className="error" role="alert">{saveError}</p>}
      </Card>
      <div className="notifications-monitor editor-workspace-monitor">
        <Card className="notification-preview" data-guide="notifications-preview">
          <div className="notification-preview-heading">
            <div><h2>Vista previa</h2><p className="help">Así se verá la alerta en tu directo.</p></div>
            <Badge>DATOS DE EJEMPLO</Badge>
          </div>
          <div className="notification-preview-meta">
            <span className="notification-preview-chip" data-type={type}><TypeIcon size={13}/>{typeLabel(type)}</span>
            <span className="notification-preview-chip">{platformNames[editPlatform]}</span>
            <span className="notification-preview-chip">{design.duration} s</span>
            <span className="notification-preview-chip">{positionLabels[design.position] || design.position}</span>
            <span className={config.enabled && event.enabled ? 'notification-preview-chip' : 'notification-preview-chip is-paused'}>{config.enabled && event.enabled ? 'Visible en la salida' : 'Oculta en la salida'}</span>
          </div>
          <AlertPreview visual={visual} replay={preview}/>
          <div className="actions notification-preview-actions">
            <Button variant="outline" onClick={() => setPreview(n => n + 1)}>Repetir animación</Button>
            <Button disabled={!online || uploading || !config.enabled || !event.enabled} onClick={async () => { if (await api('notifications/test', { type, config, platform: editPlatform })) notice('Prueba enviada a la salida de alertas.'); }}><Play size={15}/>Enviar prueba al directo</Button>
          </div>
        </Card>
        <Card className="notifications-queue" data-guide="notifications-queue">
          <div className="notifications-queue-heading">
            <div><h2>Cola de alertas</h2><p className="muted">{tool.current ? `Mostrando: ${typeLabel(tool.current.type)}` : 'Esperando eventos'} · {tool.queued} pendientes</p></div>
            <Badge className={tool.current ? 'success' : ''}>{tool.current ? 'En pantalla' : 'En espera'}</Badge>
          </div>
          <div className="notification-queue-stats">
            <div className="notification-queue-stat"><strong>{tool.queued}</strong><span>en cola</span></div>
            <div className="notification-queue-stat"><strong>{tool.current ? typeLabel(tool.current.type) : '—'}</strong><span>en pantalla</span></div>
          </div>
          <div className="actions">
            <Button variant="outline" disabled={!online || !tool.current} onClick={() => api('notifications/skip')}><SkipForward size={15}/>Saltar alerta</Button>
            <Button variant="outline" disabled={!online || (!tool.current && !tool.queued)} onClick={() => api('notifications/clear')}><Trash2 size={15}/>Vaciar alertas</Button>
          </div>
        </Card>
        <details className="notifications-help"><summary>Añádelo a tu directo</summary><p className="help">Copia el enlace de alertas y añádelo como fuente de navegador en TikTok LIVE Studio u OBS. Usa el tamaño de tu lienzo, por ejemplo 1920 × 1080 o 1080 × 1920. La salida es transparente hasta recibir un evento. Los regalos en racha se muestran al finalizar.</p></details>
      </div>
    </div>
  </div>;
}

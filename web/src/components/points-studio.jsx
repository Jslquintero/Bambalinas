import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import boardCSS from './points.css?raw';
import effectsCSS from './text-effects.css?raw';
import {boardStyle,resolveWidth} from '../lib/widget-css';
import {validateThemeCSS} from '../../../shared/custom-themes';
import {applyPointsWidgetTheme,widgetThemeAppearance} from '../../../shared/widget-themes';
import {defaultPoints,validatePoints,safeAvatar,pointsOutputPath,pointsStyles,pointsPresets} from '../../../modules/points/config';
import {Coins,Users,TrendingUp,TrendingDown,Plus,Minus,RotateCcw,Crown,Search,Code2,Palette} from 'lucide-react';
import {useStudio} from '../hooks/use-studio';
import {useOutputBoard} from '../hooks/use-output-board';
import {useOutputOrigin} from '../hooks/use-output-origin';
import {useNotificationSettings} from '../hooks/use-notification-settings';
import {cycleSample} from '../lib/sample-rows';
import {formatNumber,relativeTime} from '../lib/widget-status';
import {downloadFile} from '../lib/download-file';
import {ModuleHeader,ModulePlatformCompatibility} from './module-header';
import {ModuleTourButton} from './module-tour';
import {EditorTabs} from './editor-tabs';
import {OutputLinks} from './output-controls';
import {AutoFitPreview} from './auto-fit-preview';
import {WidgetCssEditor} from './css-reference';
import {TextEffectSettings} from './text-effects';
import {Field,ModuleIntro,NumberSettings,OverlayColors,RangeField,SettingsSection,SwitchList,Toggle,ToggleRow,WidthSetting} from './fields';
import {Badge,Button,Card,Input,Select} from './ui';
import {DownloadButton} from './ui/download-button';
import {useGiftersMotion} from './gifters-motion';
import {SocialPlatformIcon} from './social-icons';
import './points.css';
import './points-studio.css';

const storage={key:'live-studio.points.pending.v1',validate:validatePoints,migrate:validatePoints,action:'points/save'};

export const pointsSample=[
  {id:'a',name:'María',balance:420,earned:500,platform:'tiktok'},
  {id:'b',name:'Carlos',balance:310,earned:360,platform:'twitch'},
  {id:'c',name:'Ana',balance:180,earned:220,platform:'tiktok'},
  {id:'d',name:'José',balance:120,earned:120,platform:'twitch'},
  {id:'e',name:'Sofía',balance:60,earned:80,platform:'tiktok'},
];

const demoPlatforms=(rows,source)=>source==='both'?rows:rows.map(row=>({...row,platform:source}));

function PointsAvatar({user}){
  const [failed,setFailed]=useState('');
  const src=safeAvatar(user.avatar);
  return <span className="points-avatar">{src&&failed!==src?<img src={src} alt={'Foto de '+user.name} referrerPolicy="no-referrer" onError={()=>setFailed(src)}/>:<span aria-label={'Sin foto de '+user.name}>{Array.from(user.name||'?')[0].toUpperCase()}</span>}</span>;
}

function PointsCount({value}){
  const [shown,setShown]=useState(value),current=useRef(value),previous=useRef(value),[gain,setGain]=useState(null);
  useEffect(()=>{
    const from=current.current,difference=value-previous.current;previous.current=value;
    setGain(difference>0?difference:null);
    if(typeof window==='undefined'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||value<from){current.current=value;setShown(value);setGain(null);return;}
    let frame,start;
    const tick=time=>{start??=time;const progress=Math.min(1,(time-start)/650);current.current=Math.round(from+(value-from)*(1-(1-progress)**3));setShown(current.current);if(progress<1)frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);const timer=setTimeout(()=>setGain(null),1100);
    return()=>{cancelAnimationFrame(frame);clearTimeout(timer);};
  },[value]);
  return <span className="points-counter"><span>{Number(shown).toLocaleString('es')}</span>{gain&&<small key={value} className="points-gain" aria-hidden="true">+{gain.toLocaleString('es')}</small>}</span>;
}

function PointsCSSSurface({css,children}){
  const host=useRef(null),[root,setRoot]=useState(null);
  useLayoutEffect(()=>setRoot(host.current.shadowRoot||host.current.attachShadow({mode:'open'})),[]);
  return <div className="points-css-surface" ref={host}>{root&&createPortal(<><style>{boardCSS}</style><style>{effectsCSS}</style><style>{css}</style>{children}</>,root)}</div>;
}

function PointsBoard({config,ranking=[],total=0,preview=false,previewWidth,source='tiktok'}){
  const rows=ranking.slice(0,config.limit);
  const visible=(config.enabled||preview)&&rows.length>0;
  const list=useGiftersMotion(JSON.stringify([config.enabled,config.limit,config.width,config.fontSize,config.style,config.flipHorizontal,config.customCss,ranking.map(user=>[user.id,user.balance])]));
  const layout=useOutputBoard(config,{previewWidth,active:visible,signature:JSON.stringify([config.limit,config.flipHorizontal,ranking.map(user=>[user.id,user.name,user.balance])])});
  if(!visible)return null;
  const peak=Math.max(1,...rows.map(user=>Number(user.balance)||0));
  const board=<section ref={layout.ref} className={'points-board points-style-'+config.style+(config.animateNames?' points-animated-names':'')+(config.pulsePoints?' points-pulse-gifts':'')+(config.flipHorizontal?' points-flipped':'')+(Number(config.opacity)<=0?' points-flat':'')} data-text-effect={config.textEffect||'solid'} aria-label="Clasificación de puntos" style={boardStyle('points',{...config,width:layout.width,fontSize:layout.fontSize})}>
    {config.showTitle&&<header><Coins aria-hidden="true"/><strong>{config.title}</strong></header>}
    <ol ref={list}>{rows.map((user,index)=>{
      const value=Number(user.balance)||0;
      const share=Math.max(4,Math.round(value/peak*100));
      const platform=source==='both'?(user.platform==='twitch'||user.platform==='tiktok'?user.platform:''):source;
      return <li key={user.id} data-user-id={user.id} style={{'--points-share':share+'%'}}>
        <span className="points-rank">{config.style==='medals'&&index<3?['🥇','🥈','🥉'][index]:index+1}</span>
        <span className="points-portrait"><PointsAvatar user={user}/>{index===0&&<Crown className="points-crown" role="img" aria-label="Primer puesto"/>}</span>
        <span className="points-name sb-text-fx">{user.name}</span>
        <strong className="points-score">
          {platform&&<span className="points-platform" data-platform={platform} role="img" aria-label={platform==='twitch'?'Twitch':'TikTok'} title={platform==='twitch'?'Twitch':'TikTok'}><SocialPlatformIcon platform={platform} size={14}/></span>}
          <span className="points-gift" role="img" aria-label="puntos">✦</span> <PointsCount value={value}/>
        </strong>
      </li>;
    })}</ol>
    {config.showTotal&&<footer>{formatNumber(total)} puntos en circulación</footer>}
  </section>;
  let css='';try{if(config.cssEnabled)css=validateThemeCSS(config.customCss);}catch{}
  return css?<PointsCSSSurface css={css}>{board}</PointsCSSSurface>:board;
}

function PointsBanner({banner,preview=false}){
  if(!banner)return null;
  return <div className={'points-banner points-banner-'+(banner.kind||'checkin')+(preview?' points-banner-preview':'')} role="status">
    <strong>{banner.user}</strong>
    <span>{banner.text}</span>
    {banner.detail&&<small>{banner.detail}</small>}
  </div>;
}

export function PointsOutput(){
  const {state,online}=useStudio('points');const tool=state?.tools.points;
  useEffect(()=>{document.documentElement.classList.add('points-output');document.documentElement.style.colorScheme='normal';return()=>{document.documentElement.classList.remove('points-output');document.documentElement.style.removeProperty('color-scheme');};},[]);
  const preview=tool?.config?.previewInOutput&&!(tool?.ranking?.length);
  const source=tool?.source||'tiktok';
  const previewRows=preview?demoPlatforms(cycleSample(pointsSample,tool?.config?.limit??5,['balance','earned']),source):null;
  const ranking=previewRows||tool?.ranking;
  const total=previewRows?previewRows.reduce((sum,user)=>sum+Number(user.balance||0),0):tool?.total;
  const banner=preview?{kind:'checkin',user:'María',text:'+10 puntos',detail:'420 en total'}:tool?.banner;
  return <div className={'points-stage '+(tool?.config?.position||'top-right')}>{online&&tool&&<>
    <PointsBoard config={tool.config} ranking={ranking} total={total} preview={preview} source={source}/>
    {tool.config.enabled&&tool.config.showBanner&&banner&&<PointsBanner banner={banner}/>}
  </>}</div>;
}

function Stat({icon:Icon,label,value}){return <div className="points-stat"><span>{Icon&&<Icon size={13} aria-hidden="true"/>}{label}</span><strong>{formatNumber(value)}</strong></div>;}

function Rate({title,label,description,rate,update,children}){
  return <SettingsSection title={title}>
    <SwitchList>
      <ToggleRow label={label} description={description} checked={Boolean(rate.enabled)} onCheckedChange={value=>update('enabled',value)}/>
    </SwitchList>
    {rate.enabled&&<div className="points-rate-body field-stack">{children}</div>}
  </SettingsSection>;
}

export function PointsStudio({tool,api,notice,online,connected,twitchConnected=false,platforms=[]}){
  const {config,setConfig,dirty,saving,error}=useNotificationSettings(tool.config,tool.revision,api,online,storage);
  const [tab,setTab]=useState('earn');
  const [mobileView,setMobileView]=useState('editor');
  const [resetting,setResetting]=useState(false);
  const [adjust,setAdjust]=useState({userId:'',amount:100,action:'add'});
  const [viewerQuery,setViewerQuery]=useState('');
  const outputOrigin=useOutputOrigin();
  const url=new URL(pointsOutputPath,outputOrigin).href;
  const overlay=config.overlay||defaultPoints.overlay;
  const update=(key,value)=>setConfig(current=>({...current,[key]:value}));
  const updateCheckin=(key,value)=>setConfig(current=>({...current,checkin:{...current.checkin,[key]:value}}));
  const updateRate=(name,key,value)=>setConfig(current=>({...current,rates:{...current.rates,[name]:{...current.rates[name],[key]:value}}}));
  const updateAnnounce=(key,value)=>setConfig(current=>({...current,announce:{...current.announce,[key]:value}}));
  const updateOverlay=(key,value)=>setConfig(current=>({...current,overlay:{...current.overlay,[key]:value}}));
  const activePlatforms=(Array.isArray(platforms)&&platforms.length?platforms:['tiktok']).filter(id=>id==='tiktok'||id==='twitch');
  const connections=activePlatforms.map(id=>({id,name:id==='twitch'?'Twitch':'TikTok',connected:id==='twitch'?Boolean(twitchConnected):Boolean(connected)}));
  const hasTikTok=activePlatforms.includes('tiktok'),hasTwitch=activePlatforms.includes('twitch');
  const source=tool.source||(hasTikTok&&hasTwitch?'both':hasTwitch?'twitch':'tiktok');
  const statusText=!online?'Sin conexión con el servidor.'
    :hasTikTok&&hasTwitch?(connected&&twitchConnected?'Recibiendo actividad de TikTok y Twitch.'
      :connected?'Recibiendo actividad de TikTok; conecta Twitch para sumar sus eventos.'
        :twitchConnected?'Recibiendo actividad de Twitch; conecta TikTok para sumar sus eventos.'
          :'Conecta TikTok o Twitch para repartir puntos.')
      :hasTwitch?(twitchConnected?'Recibiendo chat, bits y suscripciones de Twitch.':'Conecta Twitch para repartir puntos.')
        :(connected?'Recibiendo actividad del LIVE.':'Conecta TikTok para repartir puntos.');
  const viewerOptions=useMemo(()=>(tool.viewers||[])
    .filter(user=>user.platform==='tiktok'||user.platform==='twitch')
    .sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es')),[tool.viewers]);
  const filteredViewers=useMemo(()=>{
    const query=viewerQuery.trim().toLocaleLowerCase('es');
    if(!query)return viewerOptions;
    return viewerOptions.filter(user=>String(user.name||'').toLocaleLowerCase('es').includes(query));
  },[viewerOptions,viewerQuery]);
  const selectedViewer=viewerOptions.find(user=>user.id===adjust.userId)||null;
  async function applyAdjust(){
    if(!selectedViewer){notice('Elige un espectador de la lista.',{type:'error'});return;}
    const amount=Number(adjust.amount);
    if(!Number.isInteger(amount)||amount<=0){notice('Indica una cantidad mayor que cero.',{type:'error'});return;}
    const delta=adjust.action==='remove'?-amount:amount;
    const result=await api('points/adjust',{userId:selectedViewer.id,delta});
    if(result){
      notice((result.delta>=0?'Añadidos ':'Quitados ')+formatNumber(Math.abs(result.delta))+' puntos a '+selectedViewer.name+'. Saldo: '+formatNumber(result.balance)+'.');
    }
  }
  async function resetUser(user){
    if(!window.confirm('¿Poner a cero los puntos de '+user.name+'?'))return;
    if(await api('points/reset-user',{userId:user.id}))notice('Puntos reiniciados para '+user.name+'.');
  }
  async function exportPoints(){
    try{const data=await api('points/export');if(!data)return;const result=await downloadFile('puntos-canal.json',JSON.stringify(data,null,2),'application/json');if(result.saved)notice('Puntos guardados.');}
    catch(e){notice(e?.message||'No se pudieron guardar los puntos.',{type:'error'});}
  }
  const previewRows=useMemo(()=>demoPlatforms(cycleSample(pointsSample,overlay.limit,['balance','earned']),source),[overlay.limit,source]);
  const previewTotal=previewRows.reduce((sum,user)=>sum+Number(user.balance||0),0);
  const overlayRanking=overlay.previewInOutput?previewRows:(tool.ranking||[]);
  const overlayTotal=overlay.previewInOutput?previewTotal:(tool.total||0);
  const overlayBanner=overlay.previewInOutput?{kind:'checkin',user:'María',text:'+10 puntos',detail:'420 en total'}:(tool.banner||null);
  const previewWidth=overlay.widthMode==='percent'?1920:Number(overlay.width)||520;
  const statusLabel=saving?'Guardando…':dirty?'Cambios pendientes':'Guardado';

  return <div className="points-editor editor-workspace" style={{'--points-accent':overlay.accent}}>
    <ModuleHeader module="points" guide="points-header" title="Puntos del canal" subtitle="Premia a tu comunidad por participar en el directo y gastar sus puntos en tus comandos." connections={connections}
      statusText={statusText}
      compatibility={false}
      actions={<>
        <Badge className={dirty||saving?'warn':'success'}>{statusLabel}</Badge>
        <ModulePlatformCompatibility module="points"/>
        <ModuleTourButton module="points"/>
        <OutputLinks notice={notice} url={url} message="Enlace de Puntos del canal copiado." iconSize={15} size="sm"/>
      </>}/>

    <div className="points-workspace">
      <Card className="points-settings">
        <ModuleIntro title="Puntos del canal" description="Configura cómo se ganan y se muestran los puntos." data-guide="points-activation">
          <Toggle name="enabled" label="Puntos activos" settings={config} update={update}/>
        </ModuleIntro>
        <div className="points-tab-nav" data-guide="points-tabs">
          <EditorTabs label="Secciones de Puntos del canal" value={tab} onChange={setTab} tabs={[
            {id:'earn',label:'Cómo se gana',icon:Coins,content:<div className="points-tab-body settings-tab" data-guide="points-earn">
              <p className="help">Decide cuánto vale cada acción. En TikTok y Twitch el viewer escribe un comando para reclamar puntos de presencia. En Twitch también se gana con bits, suscripciones y follows. Son los puntos internos de Bambalinas, no los Channel Points nativos de Twitch.</p>
              <SettingsSection title="Puntos por presencia">
                <SwitchList>
                  <Toggle name="enabled" label="Puntos por presencia" description="El viewer escribe el comando para reclamar puntos cada cierto tiempo." settings={config.checkin} update={(key,value)=>updateCheckin(key,value)}/>
                </SwitchList>
                {config.checkin.enabled&&<div className="field-stack">
                  <Field label="Comando para reclamar">{id=><Input id={id} value={config.checkin.command} maxLength={32} onChange={event=>updateCheckin('command',event.target.value)}/>}</Field>
                  <Field label="Comando de saldo">{id=><Input id={id} value={config.checkin.balanceCommand} maxLength={32} onChange={event=>updateCheckin('balanceCommand',event.target.value)}/>}</Field>
                  <Field label="Frecuencia de reclamo" hint="Minutos entre reclamos del mismo viewer.">{id=><Input id={id} type="number" min={1} max={1440} value={config.checkin.minutes} onChange={event=>updateCheckin('minutes',event.target.value===''?'':Number(event.target.value))}/>}</Field>
                  <Field label="Puntos por reclamo">{id=><Input id={id} type="number" min={1} max={10000} value={config.checkin.points} onChange={event=>updateCheckin('points',event.target.value===''?'':Number(event.target.value))}/>}</Field>
                </div>}
              </SettingsSection>
              <div className="points-platform-heading"><h3>TikTok</h3><p className="help">Comentarios, likes, regalos, compartidos y Super Fans.</p></div>
              <Rate title="Comentarios" label="Dar puntos por comentarios" description="Suma puntos cada cierto tiempo por participar en el chat." rate={config.rates.comment} update={(key,value)=>updateRate('comment',key,value)}>
                <NumberSettings fields={[['points','Puntos',1,10000],['cooldown','Espera entre comentarios',0,86400],['capPerStream','Tope por directo',0,1000000]]} settings={config.rates.comment} update={(key,value)=>updateRate('comment',key,value)}/>
                <p className="help">La espera se mide en segundos. El tope por directo es 0 para no limitar.</p>
              </Rate>
              <Rate title="Me gusta" label="Convertir likes en puntos" description="Suma puntos cada cierta cantidad de likes, con su tope por directo." rate={config.rates.like} update={(key,value)=>updateRate('like',key,value)}>
                <NumberSettings fields={[['every','Likes por punto',1,1000],['points','Puntos',1,10000],['capPerStream','Tope por directo',0,1000000]]} settings={config.rates.like} update={(key,value)=>updateRate('like',key,value)}/>
                <p className="help">Cada bloque de likes suma los puntos indicados. El tope por directo es 0 para no limitar.</p>
              </Rate>
              <Rate title="Nuevos seguidores" label="Bonificar seguidores nuevos" description="Da una bonificación cuando alguien empieza a seguir el canal en TikTok o Twitch." rate={config.rates.follow} update={(key,value)=>updateRate('follow',key,value)}>
                <Field label="Puntos">{id=><Input id={id} type="number" min={1} max={10000} value={config.rates.follow.points} onChange={event=>updateRate('follow','points',event.target.value===''?'':Number(event.target.value))}/>}</Field>
                <SwitchList className="points-toggle-cell">
                  <Toggle name="once" label="Solo una vez por persona" description="Evita que alguien reciba la bonificación varias veces." settings={config.rates.follow} update={(key,value)=>updateRate('follow',key,value)}/>
                </SwitchList>
              </Rate>
              <Rate title="Compartidos" label="Premiar compartidos" description="Suma puntos cada vez que alguien comparte tu directo." rate={config.rates.share} update={(key,value)=>updateRate('share',key,value)}>
                <NumberSettings fields={[['points','Puntos',1,10000],['capPerStream','Tope por directo',0,1000000]]} settings={config.rates.share} update={(key,value)=>updateRate('share',key,value)}/>
                <p className="help">El tope por directo es 0 para no limitar.</p>
              </Rate>
              <Rate title="Regalos" label="Convertir regalos en puntos" description="Suma puntos según los diamantes del regalo o una tarifa plana." rate={config.rates.gift} update={(key,value)=>updateRate('gift',key,value)}>
                <div className="field-stack">
                  <Field label="Conversión">{id=><Select id={id} value={config.rates.gift.mode} onChange={event=>updateRate('gift','mode',event.target.value)}><option value="diamonds">Puntos por diamante</option><option value="flat">Tarifa plana por regalo</option></Select>}</Field>
                  {config.rates.gift.mode==='diamonds'
                    ?<Field label="Puntos por diamante">{id=><Input id={id} type="number" min={1} max={1000} value={config.rates.gift.pointsPerDiamond} onChange={event=>updateRate('gift','pointsPerDiamond',event.target.value===''?'':Number(event.target.value))}/>}</Field>
                    :<Field label="Puntos por regalo">{id=><Input id={id} type="number" min={1} max={1000000} value={config.rates.gift.flatPoints} onChange={event=>updateRate('gift','flatPoints',event.target.value===''?'':Number(event.target.value))}/>}</Field>}
                </div>
              </Rate>
              <Rate title="Super Fan" label="Bonificar Super Fan" description="Da una bonificación cuando alguien se hace Super Fan." rate={config.rates.superfan} update={(key,value)=>updateRate('superfan',key,value)}>
                <NumberSettings fields={[['points','Puntos',1,10000],['capPerStream','Tope por directo',0,1000000]]} settings={config.rates.superfan} update={(key,value)=>updateRate('superfan',key,value)}/>
                <p className="help">El tope por directo es 0 para no limitar.</p>
              </Rate>
              <div className="points-platform-heading"><h3>Twitch</h3><p className="help">Chat, bits y suscripciones. Los follows usan la regla de arriba.</p></div>
              <Rate title="Bits" label="Convertir bits en puntos" description="Suma puntos por los bits enviados en el chat de Twitch." rate={config.rates.bits} update={(key,value)=>updateRate('bits',key,value)}>
                <NumberSettings fields={[['every','Bits por punto',1,10000],['points','Puntos',1,10000],['capPerStream','Tope por directo',0,1000000]]} settings={config.rates.bits} update={(key,value)=>updateRate('bits',key,value)}/>
                <p className="help">El tope por directo es 0 para no limitar.</p>
              </Rate>
              <Rate title="Suscripciones" label="Premiar suscripciones" description="Da puntos según el nivel de la suscripción. Las suscripciones regaladas se pagan a quien las regala." rate={config.rates.sub} update={(key,value)=>updateRate('sub',key,value)}>
                <NumberSettings fields={[['points','Puntos nivel 1',1,10000],['pointsTier2','Puntos nivel 2',1,10000],['pointsTier3','Puntos nivel 3',1,10000],['capPerStream','Tope por directo',0,1000000]]} settings={config.rates.sub} update={(key,value)=>updateRate('sub',key,value)}/>
                <p className="help">El tope por directo es 0 para no limitar.</p>
              </Rate>
              <SettingsSection title="Avisos">
                <SwitchList>
                  <Toggle name="checkin" label="Anunciar reclamos de puntos" description="Muestra un aviso en el overlay cuando alguien reclama puntos." settings={config.announce} update={(key,value)=>updateAnnounce(key,value)}/>
                  <Toggle name="balance" label="Leer el saldo en voz alta" description="Reproduce el saldo con la voz cuando alguien consulta sus puntos." settings={config.announce} update={(key,value)=>updateAnnounce(key,value)}/>
                  <Toggle name="resetOnNewStream" label="Reiniciar saldos en cada directo" description="Los saldos empiezan de cero al conectar un directo nuevo." settings={config} update={update}/>
                </SwitchList>
              </SettingsSection>
              <SettingsSection title="Comandos">
                <ul className="points-command-list">
                  <li><code>{config.checkin.command}</code><span>Reclamar los puntos de presencia desde TikTok o Twitch.</span></li>
                  <li><code>{config.checkin.balanceCommand}</code><span>Ver el saldo en pantalla y, en Twitch, también en el chat.</span></li>
                </ul>
                <p className="help">Los comandos con coste y el texto en pantalla se configuran en <b>Comandos de chat</b>. El coste del TTS se configura en <b>Texto a voz → Lectura y filtros</b>.</p>
              </SettingsSection>
            </div>},
            {id:'viewers',label:'Espectadores',icon:Users,content:<div className="points-tab-body settings-tab" data-guide="points-viewers">
              <p className="help">Elige un espectador de la lista para darle o quitarle puntos. Los ajustes manuales quedan registrados y el reinicio solo borra saldos, no la configuración.</p>
              <SettingsSection title="Saldos">
                <div className="points-panel-head"><p className="help">Elige un viewer y ajusta sus puntos, o reinicia a una persona.</p><DownloadButton disabled={!online} onClick={exportPoints}>Exportar</DownloadButton></div>
                <div className="points-adjust">
                  <div className="points-picker">
                    <div className="points-picker-head"><span>Elige un espectador</span><small>{filteredViewers.length} de {viewerOptions.length}</small></div>
                    <div className="points-picker-search"><Search size={14} aria-hidden="true"/><Input value={viewerQuery} placeholder="Buscar viewer" aria-label="Buscar viewer" onChange={event=>setViewerQuery(event.target.value)}/></div>
                    {filteredViewers.length?<div className="points-picker-list" role="listbox" aria-label="Espectadores con puntos">
                      {filteredViewers.map(user=><button type="button" key={user.id} role="option" aria-selected={user.id===adjust.userId} className="points-picker-item" onClick={()=>setAdjust(current=>({...current,userId:user.id}))}>
                        <PointsAvatar user={user}/>
                        <span className="points-picker-name"><strong>{user.name}</strong><small>{formatNumber(user.balance)} pts</small></span>
                        <span className="points-picker-platform" data-platform={user.platform} role="img" aria-label={user.platform==='twitch'?'Twitch':'TikTok'} title={user.platform==='twitch'?'Twitch':'TikTok'}><SocialPlatformIcon platform={user.platform} size={13}/></span>
                      </button>)}
                    </div>
                      :<p className="points-picker-empty">{viewerOptions.length?'Ningún viewer coincide con «'+viewerQuery+'».':'Aún no hay viewers con registro de puntos.'}</p>}
                  </div>
                  <div className="points-adjust-form">
                    <Field label={selectedViewer?(adjust.action==='add'?'Puntos a dar a ':'Puntos a quitar a ')+selectedViewer.name:(adjust.action==='add'?'Puntos a dar':'Puntos a quitar')}>{id=>
                      <div className="points-adjust-op">
                        <div className="points-adjust-mode" role="group" aria-label="Dar o quitar puntos">
                          <button type="button" className="points-adjust-add" aria-pressed={adjust.action==='add'} onClick={()=>setAdjust(current=>({...current,action:'add'}))}><Plus size={14}/><span>Dar</span></button>
                          <button type="button" className="points-adjust-remove" aria-pressed={adjust.action==='remove'} onClick={()=>setAdjust(current=>({...current,action:'remove'}))}><Minus size={14}/><span>Quitar</span></button>
                        </div>
                        <Input id={id} type="number" min={1} value={adjust.amount} onChange={event=>setAdjust(current=>({...current,amount:event.target.value===''?'':Number(event.target.value)}))}/>
                      </div>
                    }</Field>
                    <Button disabled={!online||!selectedViewer} onClick={applyAdjust}>{adjust.action==='add'?'Añadir puntos':'Quitar puntos'}</Button>
                  </div>
                </div>
                {tool.viewers?.length?<div className="points-table-wrap"><table className="points-table">
                  <thead><tr><th>#</th><th>Espectador</th><th>Saldo</th><th>Ganado</th><th>Gastado</th><th>Visto</th><th>Acciones</th></tr></thead>
                  <tbody>{tool.viewers.map((user,index)=><tr key={user.id}>
                    <td>{index+1}</td>
                    <td><span className="points-viewer"><PointsAvatar user={user}/><span><strong>{user.name}</strong><small>{user.id}</small></span></span></td>
                    <td><strong>{formatNumber(user.balance)}</strong></td>
                    <td>{formatNumber(user.earned)}</td>
                    <td>{formatNumber(user.spent)}</td>
                    <td title={user.lastSeen?new Date(user.lastSeen).toLocaleString('es'):''}>{user.lastSeen?relativeTime(user.lastSeen):'—'}</td>
                    <td><Button variant="ghost" size="sm" aria-label={'Reiniciar a '+user.name} title={'Reiniciar a '+user.name} disabled={!online} onClick={()=>resetUser(user)}><RotateCcw size={14}/>Reiniciar</Button></td>
                  </tr>)}</tbody>
                </table></div>:<p className="points-empty-panel">Aún no hay espectadores con puntos. Pide a tu chat que escriba {config.checkin.command}.</p>}
              </SettingsSection>
            </div>},
            {id:'overlay',label:'Diseño',icon:Palette,content:<div className="points-tab-body settings-tab" data-guide="points-overlay">
              <p className="help">Así se verá el ranking en el directo. Elige estilo, colores y efectos; los avisos de reclamos aparecen encima cuando ocurren.</p>
              <SettingsSection title="Ranking">
                <SwitchList>
                  <Toggle name="enabled" label="Mostrar en el directo" description="El ranking aparece en la salida cuando hay puntos." settings={overlay} update={(key,value)=>updateOverlay(key,value)}/>
                </SwitchList>
                <div className="field-stack">
                  <Field label="Título">{id=><Input id={id} value={overlay.title} maxLength={80} onChange={event=>updateOverlay('title',event.target.value)}/>}</Field>
                  <RangeField label="Usuarios visibles" min={1} max={20} value={Number(overlay.limit)||defaultPoints.overlay.limit} onChange={value=>updateOverlay('limit',value)}/>
                  <WidthSetting settings={overlay} update={updateOverlay}/>
                </div>
              </SettingsSection>
              <SettingsSection title="Estilo visual">
                <div className="points-style-grid" role="group" aria-label="Estilo visual">
                  {pointsStyles.map(([value,label])=><button type="button" key={value} className="points-style-option" aria-pressed={overlay.style===value} onClick={()=>setConfig(current=>{
                    const {width,fontSize,color,widthMode,widthPercent,...preset}=pointsPresets[value];
                    return {...current,overlay:{...current.overlay,...preset,style:value}};
                  })}><span className={'points-style-mini points-style-mini-'+value} aria-hidden="true"><i/><i/><i/></span><span>{label}</span></button>)}
                </div>
              </SettingsSection>
              <SettingsSection title="Elementos visibles">
                <SwitchList>
                  <Toggle name="showTitle" label="Mostrar título" description="Muestra el título en la cabecera del ranking." settings={overlay} update={updateOverlay}/>
                  <Toggle name="showTotal" label="Mostrar total en circulación" description="Añade la suma de puntos al pie." settings={overlay} update={updateOverlay}/>
                  <Toggle name="flipHorizontal" label="Voltear horizontalmente" description="Invierte la disposición del ranking sin reflejar el texto." settings={overlay} update={updateOverlay}/>
                </SwitchList>
              </SettingsSection>
              <SettingsSection title="Color">
                <OverlayColors settings={overlay} update={updateOverlay}/>
              </SettingsSection>
              <SettingsSection title="Medidas">
                <div className="field-stack">
                  <RangeField label="Tamaño del texto" hint="En píxeles." min={16} max={96} value={Number(overlay.fontSize)||defaultPoints.overlay.fontSize} onChange={value=>updateOverlay('fontSize',value)}/>
                  <RangeField label="Opacidad del fondo" hint="0 = fondo transparente; 100 = fondo sólido." min={0} max={100} value={Number(overlay.opacity)||0} onChange={value=>updateOverlay('opacity',value)}/>
                  <RangeField label="Opacidad del borde" hint="0 = borde invisible." min={0} max={100} value={Number(overlay.borderOpacity)||0} onChange={value=>updateOverlay('borderOpacity',value)}/>
                  <RangeField label="Bordes redondeados" hint="En píxeles." min={0} max={80} value={Number(overlay.radius)||0} onChange={value=>updateOverlay('radius',value)}/>
                  <p className="help">Si no caben todas las filas, el texto se reduce automáticamente; el ancho se mantiene.</p>
                </div>
              </SettingsSection>
              <SettingsSection title="Avisos">
                <SwitchList>
                  <Toggle name="showBanner" label="Mostrar avisos de reclamos" description="Muestra un aviso con los puntos ganados o el saldo consultado." settings={overlay} update={updateOverlay}/>
                </SwitchList>
                {overlay.showBanner&&<RangeField label="Duración del aviso" hint="Segundos que permanece visible." min={2} max={30} value={Number(overlay.bannerDuration)||defaultPoints.overlay.bannerDuration} onChange={value=>updateOverlay('bannerDuration',value)}/>}
              </SettingsSection>
              <SettingsSection title="Efectos">
                <TextEffectSettings settings={overlay} update={updateOverlay} hint="Se aplica a los nombres del ranking."/>
                <SwitchList>
                  <Toggle name="animateNames" label="Movimiento suave en los nombres" description="Los nombres se mueven ligeramente dentro de cada fila." settings={overlay} update={updateOverlay}/>
                  <Toggle name="pulsePoints" label="Puntos con brillo" description="El icono de puntos late cuando cambia el saldo." settings={overlay} update={updateOverlay}/>
                </SwitchList>
              </SettingsSection>
            </div>},
            {id:'css',label:'CSS',icon:Code2,content:<div className="points-tab-body settings-tab" data-guide="points-css">
              <SettingsSection title="CSS personalizado">
                <p className="help">Se aplica al ranking en la vista previa y en la salida del directo.</p>
                <WidgetCssEditor css={overlay.customCss} change={value=>updateOverlay('customCss',value)} enabled={overlay.cssEnabled} onEnabledChange={value=>updateOverlay('cssEnabled',value)}
                  selector=".points-board" properties={boardStyle('points',{...overlay,width:resolveWidth(overlay)})}
                  selectors={['rank','portrait','avatar','crown','name','score','gift'].map(name=>'.points-'+name).concat(['.points-board > header','.points-board > ol > li','.points-board > footer'])}
                  extraVariables={['share','name-motion'].map(name=>'--points-'+name)}
                  widget="points" style={overlay.style} appearance={widgetThemeAppearance('points',overlay)} notice={notice}
                  onImportTheme={theme=>setConfig(current=>({...current,overlay:applyPointsWidgetTheme(current.overlay,theme)}))}/>
              </SettingsSection>
            </div>},
          ]}/>
        </div>
        {error&&<p role="alert" className="error points-status">{error}</p>}
      </Card>
      <Card className="points-preview-panel" data-guide="points-preview">
        <div className="points-panel-head">
          <div><h2>Vista previa</h2><p className="help">Así se verá en el directo.</p></div>
          <div className="points-preview-head-actions">
            <Badge>{pointsStyles.find(([id])=>id===overlay.style)?.[1]}</Badge>
            <Toggle name="previewInOutput" label="Ver ejemplo" settings={overlay} update={updateOverlay}
              description="También aparece en la salida hasta que llegue el primer punto real."/>
          </div>
        </div>
        <AutoFitPreview width={previewWidth} className="points-preview">
          <div className="points-preview-stage">
            <PointsBoard config={{...overlay,enabled:true}} previewWidth={previewWidth} ranking={overlayRanking} total={overlayTotal} preview={overlay.previewInOutput} source={source}/>
            {overlay.showBanner&&overlayBanner&&<PointsBanner banner={overlayBanner} preview/>}
          </div>
        </AutoFitPreview>
        <div className="points-preview-meta">
          <span className="help">{activePlatforms.map(id=>`${id==='twitch'?'Twitch':'TikTok'} ${(id==='twitch'?twitchConnected:connected)?'conectado':'sin conectar'}`).join(' · ')}</span>
          <span className="help">{overlay.enabled?'Visible en la salida':'Oculto en la salida'}</span>
          <span className="help">{Number(overlay.opacity)===0?'Fondo transparente: se verá el video detrás.':'La vista previa se ajusta al panel.'}</span>
        </div>
        <div className="points-stats">
          <Stat icon={Users} label="Espectadores" value={tool.participants}/>
          <Stat icon={Coins} label="En circulación" value={tool.totalPoints}/>
          <Stat icon={TrendingUp} label="Ganados" value={tool.totalEarned}/>
          <Stat icon={TrendingDown} label="Gastados" value={tool.totalSpent}/>
        </div>
        <div className="points-reset">
          {resetting?<div className="points-confirm" role="alert"><p>¿Poner a cero los puntos de todos los espectadores? Las recompensas y la configuración se conservan.</p><div className="actions"><Button disabled={!online} onClick={async()=>{if(await api('points/reset')){setResetting(false);notice('Puntos reiniciados.');}}}>Confirmar reinicio</Button><Button variant="outline" onClick={()=>setResetting(false)}>Cancelar</Button></div></div>
            :<Button variant="outline" size="sm" disabled={!online} onClick={()=>setResetting(true)}><RotateCcw size={15}/>Reiniciar todos los puntos</Button>}
        </div>
        <div className="points-output-link">
          <h3>Enlace para el directo</h3>
          <p className="help">Pégalo como fuente en TikTok LIVE Studio.</p>
          <div className="actions"><OutputLinks notice={notice} url={url} message="Enlace de Puntos del canal copiado."/></div>
        </div>
      </Card>
    </div>
  </div>;
}

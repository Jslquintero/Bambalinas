import { boardStyle } from '../lib/widget-css';
import {createPortal} from 'react-dom';
import boardCSS from './gifters.css?raw';
import effectsCSS from './text-effects.css?raw';
import {validateThemeCSS} from '../../../shared/custom-themes';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Coins,Gift,Gem,Crown,Users} from 'lucide-react';
import {useStudio} from '../hooks/use-studio';
import {useOutputBoard} from '../hooks/use-output-board';
import {useNotificationSettings} from '../hooks/use-notification-settings';
import {cycleSample} from '../lib/sample-rows';
import {defaultGifters,validateGifters,safeAvatar} from '../../../modules/gifters/config';
import './gifters.css';
import {GiftersCount,useGiftersMotion,useGiftersDemo,giftersSample} from './gifters-motion';
import {RankingEditor} from './ranking-editor';
import {SocialPlatformIcon} from './social-icons';
const storage={key:'live-studio.gifters.pending.v1',validate:validateGifters,migrate:validateGifters,action:'gifters/save'};
function GiftersAvatar({user}){
  const [failed,setFailed]=useState('');
  const src=safeAvatar(user.avatar);
  return <span className="gifters-avatar">{src&&failed!==src?<img src={src} alt={'Foto de '+user.name} referrerPolicy="no-referrer" onError={()=>setFailed(src)}/>:<span aria-label={'Sin foto de '+user.name}>{Array.from(user.name||'?')[0].toUpperCase()}</span>}</span>;
}
const number=value=>Number(value||0).toLocaleString('es');
const bitsWeight=config=>{const weight=Number(config?.bitsValue);return Number.isFinite(weight)&&weight>0?weight:2;};
const valueOf=(config,user)=>{
  if(config.metric==='combined'){
    return user.platform==='twitch'?Number(user.bits||0)*bitsWeight(config):Number(user.diamonds||0);
  }
  return config.metric==='bits'?Number(user.bits||0):config.metric==='diamonds'?Number(user.diamonds||0):Number(user.gifts||0);
};
const unitOf=config=>config.metric==='bits'?'bits':config.metric==='diamonds'?'diamantes':'regalos';
const demoPlatforms=(rows,source)=>source==='both'?rows.map((row,index)=>({...row,platform:index%2?'twitch':'tiktok'})):rows;
function GiftersCSSSurface({css,children}){
  const host=useRef(null),[root,setRoot]=useState(null);
  useLayoutEffect(()=>setRoot(host.current.shadowRoot||host.current.attachShadow({mode:'open'})),[]);
  return <div className="gifters-css-surface" ref={host}>{root&&createPortal(<><style>{boardCSS}</style><style>{effectsCSS}</style><style>{css}</style>{children}</>,root)}</div>;
}
export function GiftersBoard(props){
  const config={...defaultGifters,...props.config};
  let css='';try{if(config.cssEnabled)css=validateThemeCSS(config.customCss);}catch{}
  const board=<GiftersBoardContent {...props} config={config}/>;
  return css?<GiftersCSSSurface css={css}>{board}</GiftersCSSSurface>:board;
}
function GiftersBoardContent({config,ranking=[],total=0,totalBits=0,totalDiamonds=0,preview=false,previewWidth,source}){
  const rows=ranking.slice(0,config.limit);
  const visible=(config.enabled||preview)&&rows.length>0;
  const platformOf=user=>user.platform||source||'tiktok';
  const metricOf=user=>platformOf(user)==='twitch'?'bits':source==='both'?'diamonds':config.metric;
  const valueOfRow=user=>valueOf({...config,metric:metricOf(user)},user);
  const scoreOfRow=user=>source==='both'?valueOf({...config,metric:'combined'},user):valueOfRow(user);
  const list=useGiftersMotion(JSON.stringify([config.enabled,config.limit,config.width,config.fontSize,config.style,config.metric,config.flipHorizontal,config.customCss,ranking.map(user=>[user.id,user.name])]));
  const layout=useOutputBoard(config,{previewWidth,active:visible,signature:JSON.stringify([config.limit,config.metric,source,config.flipHorizontal,ranking.map(user=>[user.id,user.name,user.gifts,user.diamonds,user.bits,user.platform])])});
  if(!visible)return null;
  const unit=unitOf(config);
  const peak=Math.max(1,...rows.map(scoreOfRow));
  return <section ref={layout.ref} className={"gifters-board gifters-style-"+config.style+(config.animateNames?" gifters-animated-names":"")+(config.pulseGifts?" gifters-pulse-gifts":"")+(config.flipHorizontal?" gifters-flipped":"")+(Number(config.opacity)<=0?" gifters-flat":"")} data-text-effect={config.textEffect||'solid'} aria-label="Clasificación de apoyo" style={boardStyle('gifters', {...config,width:layout.width,fontSize:layout.fontSize})}>
    {config.showTitle&&<header><Gift aria-hidden="true"/><strong>{config.title}</strong></header>}
    <ol ref={list}>{rows.map((user,index)=>{
      const platform=platformOf(user),metric=metricOf(user),value=valueOfRow(user),rowUnit=unitOf({...config,metric});
      const share=Math.max(4,Math.round(scoreOfRow(user)/peak*100));
      return <li key={user.id} data-user-id={user.id} style={{'--gifters-share':share+'%'}}>
        <span className="gifters-rank">{config.style==='medals'&&index<3?['🥇','🥈','🥉'][index]:index+1}</span>
        <span className="gifters-portrait"><GiftersAvatar user={user}/>{index===0&&<Crown className="gifters-crown" role="img" aria-label="Primer puesto"/>}</span>
        <span className="gifters-name sb-text-fx">{user.name}</span>
        <strong className="gifters-score">
          <span className="gifters-platform" data-platform={platform} role="img" aria-label={platform==='twitch'?'Twitch':'TikTok'} title={platform==='twitch'?'Twitch':'TikTok'}><SocialPlatformIcon platform={platform} size={14}/></span>
          <span className="gifters-gift" role="img" aria-label={rowUnit}>{metric==='bits'?'✦':metric==='diamonds'?'◆':'🎁'}</span> <GiftersCount value={value}/>
        </strong>
      </li>;
    })}</ol>
    {config.showTotal&&(source==='both'
      ? <footer>{number(totalBits)} bits · {number(totalDiamonds)} ◆</footer>
      : <footer>{number(total)} {unit} recibidos</footer>)}
  </section>;
}
export function GiftersOutput(){
  const {state,online}=useStudio('gifters');const tool=state?.tools.gifters;
  useEffect(()=>{document.documentElement.classList.add('gifters-output');document.documentElement.style.colorScheme='normal';return()=>{document.documentElement.classList.remove('gifters-output');document.documentElement.style.removeProperty('color-scheme');};},[]);
  const source=tool?.source;
  const config=tool?.config?{...tool.config,metric:tool.metric||tool.config.metric}:tool?.config;
  const preview=config?.previewInOutput&&!(tool?.ranking?.length);
  const previewRows=preview?demoPlatforms(cycleSample(giftersSample,config?.limit??5,['gifts','diamonds','bits']),source):null;
  if(previewRows&&source==='both')previewRows.sort((a,b)=>valueOf(config,b)-valueOf(config,a));
  const ranking=previewRows||tool?.ranking;
  const total=previewRows?previewRows.reduce((sum,user)=>sum+valueOf(config,user),0):tool?.total;
  const totalBits=previewRows?previewRows.reduce((sum,user)=>sum+((user.platform||source)==='twitch'?Number(user.bits)||0:0),0):(tool?.totalBits||0);
  const totalDiamonds=previewRows?previewRows.reduce((sum,user)=>sum+((user.platform||source)!=='twitch'?Number(user.diamonds)||0:0),0):(tool?.totalDiamonds||0);
  return <div className={'gifters-stage '+(config?.position||'top-right')}>{online&&tool&&<GiftersBoard config={config} ranking={ranking} total={total} totalBits={totalBits} totalDiamonds={totalDiamonds} source={source}/>}</div>;
}
export function GiftersStudio({tool,api,notice,online,connected,twitchConnected=false,platforms=[]}){
  const {config,setConfig,dirty,saving,error}=useNotificationSettings(tool.config,tool.revision,api,online,storage);
  const active=Array.isArray(platforms)&&platforms.length?platforms:['tiktok'];
  const source=active.includes('tiktok')&&active.includes('twitch')?'both':active.includes('twitch')?'twitch':'tiktok';
  const viewConfig={...config,metric:source==='twitch'?'bits':source==='both'?'combined':config.metric};
  const connections=active.map(id=>({id,name:id==='twitch'?'Twitch':'TikTok',connected:id==='twitch'?Boolean(twitchConnected):Boolean(connected)}));
  const demo=Boolean(config.previewInOutput);
  const bitsValue=bitsWeight(config);
  const demoSeed=useMemo(()=>{
    const rows=demoPlatforms(cycleSample(giftersSample,config.limit,['gifts','diamonds','bits']),source);
    return source==='both'?rows.sort((a,b)=>valueOf({...config,metric:'combined'},b)-valueOf({...config,metric:'combined'},a)):rows;
  },[config.limit,config.bitsValue,source]);
  const demoRows=useGiftersDemo(demo,demoSeed,viewConfig.metric,bitsValue);
  const demoTotal=demoRows.reduce((sum,row)=>sum+valueOf(viewConfig,row),0);
  const stats=demo?null:tool.bySource?.[source];
  const total=demo?demoTotal:(stats?.total??tool.total);
  const diamonds=demo?demoRows.reduce((sum,row)=>sum+((row.platform||source)!=='twitch'?Number(row.diamonds||0):0),0):(stats?.totalDiamonds??tool.totalDiamonds??0);
  const bits=demo?demoRows.reduce((sum,row)=>sum+((row.platform||source)==='twitch'?Number(row.bits||0):0),0):(stats?.totalBits??tool.totalBits??0);
  const gifts=demo?demoRows.reduce((sum,row)=>sum+Number(row.gifts||0),0):(stats?.totalGifts??tool.totalGifts??0);
  const participants=demo?demoRows.length:(stats?.participants??tool.participants??0);
  const ranking=demo?demoRows:(stats?.ranking??tool.ranking);
  const previewWidth=config.widthMode==='percent'?1920:Number(config.width)||420;
  const combined=source==='both';
  return <RankingEditor
    variant="gifters"
    previewWidth={previewWidth}
    tool={tool}
    api={api}
    notice={notice}
    online={online}
    connected={source==='twitch'?Boolean(twitchConnected):combined?Boolean(connected||twitchConnected):Boolean(connected)}
    connections={connections}
    source={source}
    texts={{
      subtitle:combined?'TikTok y Twitch están activos en el selector superior: el top combina ambos con una conversión de bits a diamantes.':source==='twitch'?'Mide en directo quién más bits ha enviado en Twitch.':'Reconoce a quienes más regalan durante el directo.',
      connectedText:combined?'Recibiendo regalos y bits.':source==='twitch'?'Recibiendo bits de Twitch.':'Recibiendo regalos del LIVE.',
      offlineText:combined?'Conecta TikTok o Twitch para recibir apoyo.':source==='twitch'?'Conecta Twitch para recibir bits.':'Conecta TikTok para recibir regalos.',
      resetNotice:combined?'Conteo combinado reiniciado.':source==='twitch'?'Conteo de bits reiniciado.':'Conteo de regalos reiniciado.',
      eventLabel:combined?'aporte':source==='twitch'?'bits':'regalo',
      eventPlural:combined?'aportes':source==='twitch'?'bits':'regalos',
    }}
    config={config}
    setConfig={setConfig}
    dirty={dirty}
    saving={saving}
    error={error}
    stats={combined?[
      {label:'Bits',value:bits,icon:Coins},
      {label:'Diamantes',value:diamonds,icon:Gem},
      {label:'Usuarios',value:participants,icon:Users},
    ]:source==='twitch'?[
      {label:'Bits',value:bits,icon:Coins},
      {label:'Mensajes',value:gifts,icon:Gift},
      {label:'Usuarios',value:participants,icon:Users},
    ]:[
      {label:'Diamantes',value:diamonds,icon:Gem},
      {label:'Regalos',value:gifts,icon:Gift},
      {label:'Usuarios',value:participants,icon:Users},
    ]}
    preview={<GiftersBoard key={demo?'demo':'live'} config={viewConfig} previewWidth={previewWidth} ranking={ranking} total={total} totalBits={bits} totalDiamonds={diamonds} source={source} preview/>}
  />;
}

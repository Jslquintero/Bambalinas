import { boardStyle } from '../lib/widget-css';
import {createPortal} from 'react-dom';
import boardCSS from './gifters.css?raw';
import effectsCSS from './text-effects.css?raw';
import {validateThemeCSS} from '../../../shared/custom-themes';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Gift,Gem,Crown,Users} from 'lucide-react';
import {useStudio} from '../hooks/use-studio';
import {useOutputBoard} from '../hooks/use-output-board';
import {useNotificationSettings} from '../hooks/use-notification-settings';
import {cycleSample} from '../lib/sample-rows';
import {defaultGifters,validateGifters,safeAvatar} from '../../../modules/gifters/config';
import './gifters.css';
import {GiftersCount,useGiftersMotion,useGiftersDemo,giftersSample} from './gifters-motion';
import {RankingEditor} from './ranking-editor';
const storage={key:'live-studio.gifters.pending.v1',validate:validateGifters,migrate:validateGifters,action:'gifters/save'};
function GiftersAvatar({user}){
  const [failed,setFailed]=useState('');
  const src=safeAvatar(user.avatar);
  return <span className="gifters-avatar">{src&&failed!==src?<img src={src} alt={'Foto de '+user.name} referrerPolicy="no-referrer" onError={()=>setFailed(src)}/>:<span aria-label={'Sin foto de '+user.name}>{Array.from(user.name||'?')[0].toUpperCase()}</span>}</span>;
}
const number=value=>Number(value||0).toLocaleString('es');
const valueOf=(config,user)=>config.metric==='diamonds'?Number(user.diamonds||0):Number(user.gifts||0);
const unitOf=config=>config.metric==='diamonds'?'diamantes':'regalos';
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
function GiftersBoardContent({config,ranking=[],total=0,preview=false,previewWidth}){
  const rows=ranking.slice(0,config.limit);
  const visible=(config.enabled||preview)&&rows.length>0;
  const list=useGiftersMotion(JSON.stringify([config.enabled,config.limit,config.width,config.fontSize,config.style,config.metric,config.customCss,ranking.map(user=>[user.id,user.name])]));
  const layout=useOutputBoard(config,{previewWidth,active:visible,signature:JSON.stringify([config.limit,config.metric,ranking.map(user=>[user.id,user.name,user.gifts,user.diamonds])])});
  if(!visible)return null;
  const unit=unitOf(config);
  const peak=Math.max(1,...rows.map(user=>valueOf(config,user)));
  return <section ref={layout.ref} className={"gifters-board gifters-style-"+config.style+(config.animateNames?" gifters-animated-names":"")+(config.pulseGifts?" gifters-pulse-gifts":"")+(Number(config.opacity)<=0?" gifters-flat":"")} data-text-effect={config.textEffect||'solid'} aria-label="Clasificación de regalos" style={boardStyle('gifters', {...config,width:layout.width,fontSize:layout.fontSize})}>
    {config.showTitle&&<header><Gift aria-hidden="true"/><strong>{config.title}</strong></header>}
    <ol ref={list}>{rows.map((user,index)=>{
      const value=valueOf(config,user);
      const share=Math.max(4,Math.round(value/peak*100));
      return <li key={user.id} data-user-id={user.id} style={{'--gifters-share':share+'%'}}>
        <span className="gifters-rank">{config.style==='medals'&&index<3?['🥇','🥈','🥉'][index]:index+1}</span>
        <span className="gifters-portrait"><GiftersAvatar user={user}/>{index===0&&<Crown className="gifters-crown" role="img" aria-label="Primer puesto"/>}</span>
        <span className="gifters-name sb-text-fx">{user.name}</span>
        <strong className="gifters-score"><span className="gifters-gift" role="img" aria-label={unit}>{config.metric==='diamonds'?'◆':'🎁'}</span> <GiftersCount value={value}/></strong>
      </li>;
    })}</ol>
    {config.showTotal&&<footer>{number(total)} {unit} recibidos</footer>}
  </section>;
}
export function GiftersOutput(){
  const {state,online}=useStudio('gifters');const tool=state?.tools.gifters;
  useEffect(()=>{document.documentElement.classList.add('gifters-output');document.documentElement.style.colorScheme='normal';return()=>{document.documentElement.classList.remove('gifters-output');document.documentElement.style.removeProperty('color-scheme');};},[]);
  const preview=tool?.config?.previewInOutput&&!(tool?.ranking?.length);
  const previewRows=preview?cycleSample(giftersSample,tool?.config?.limit??5,['gifts','diamonds']):null;
  const ranking=previewRows||tool?.ranking;
  const total=previewRows?previewRows.reduce((sum,user)=>sum+(tool?.config?.metric==='gifts'?Number(user.gifts)||0:Number(user.diamonds)||0),0):tool?.total;
  return <div className={'gifters-stage '+(tool?.config?.position||'top-right')}>{online&&tool&&<GiftersBoard config={tool.config} ranking={ranking} total={total}/>}</div>;
}
export function GiftersStudio({tool,api,notice,online,connected}){
  const {config,setConfig,dirty,saving,error}=useNotificationSettings(tool.config,tool.revision,api,online,storage);
  const demo=Boolean(config.previewInOutput);
  const demoSeed=useMemo(()=>cycleSample(giftersSample,config.limit,['gifts','diamonds']),[config.limit]);
  const demoRows=useGiftersDemo(demo,demoSeed);
  const demoTotal=demoRows.reduce((sum,row)=>sum+valueOf(config,row),0);
  const total=demo?demoTotal:tool.total;
  const diamonds=demo?demoRows.reduce((sum,row)=>sum+Number(row.diamonds||0),0):(tool.totalDiamonds||0);
  const gifts=demo?demoRows.reduce((sum,row)=>sum+Number(row.gifts||0),0):(tool.totalGifts||0);
  const participants=demo?demoRows.length:tool.participants||0;
  const previewWidth=config.widthMode==='percent'?1920:Number(config.width)||420;
  return <RankingEditor
    variant="gifters"
    previewWidth={previewWidth}
    tool={tool}
    api={api}
    notice={notice}
    online={online}
    connected={connected}
    config={config}
    setConfig={setConfig}
    dirty={dirty}
    saving={saving}
    error={error}
    stats={[
      {label:'Diamantes',value:diamonds,icon:Gem},
      {label:'Regalos',value:gifts,icon:Gift},
      {label:'Usuarios',value:participants,icon:Users},
    ]}
    preview={<GiftersBoard key={demo?'demo':'live'} config={config} previewWidth={previewWidth} ranking={demo?demoRows:tool.ranking} total={total} preview/>}
  />;
}

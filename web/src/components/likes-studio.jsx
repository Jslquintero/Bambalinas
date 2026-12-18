import { boardStyle } from '../lib/widget-css';
import {createPortal} from 'react-dom';
import boardCSS from './likes.css?raw';
import effectsCSS from './text-effects.css?raw';
import {validateThemeCSS} from '../../../shared/custom-themes';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Heart,Crown,Users} from 'lucide-react';
import {useStudio} from '../hooks/use-studio';
import {useOutputBoard} from '../hooks/use-output-board';
import {useNotificationSettings} from '../hooks/use-notification-settings';
import {cycleSample} from '../lib/sample-rows';
import {defaultLikes,validateLikes,safeAvatar} from '../../../modules/likes/config';
import './likes.css';
import {LikesCount,useLikesMotion,useLikesDemo,likesSample} from './likes-motion';
import {RankingEditor} from './ranking-editor';
const storage={key:'live-studio.likes.pending.v1',validate:validateLikes,migrate:validateLikes,action:'likes/save'};
function LikesAvatar({user}){
  const [failed,setFailed]=useState('');
  const src=safeAvatar(user.avatar);
  return <span className="likes-avatar">{src&&failed!==src?<img src={src} alt={'Foto de '+user.name} referrerPolicy="no-referrer" onError={()=>setFailed(src)}/>:<span aria-label={'Sin foto de '+user.name}>{Array.from(user.name||'?')[0].toUpperCase()}</span>}</span>;
}
const number=value=>Number(value||0).toLocaleString('es');
function LikesCSSSurface({css,children}){
  const host=useRef(null),[root,setRoot]=useState(null);
  useLayoutEffect(()=>setRoot(host.current.shadowRoot||host.current.attachShadow({mode:'open'})),[]);
  return <div className="likes-css-surface" ref={host}>{root&&createPortal(<><style>{boardCSS}</style><style>{effectsCSS}</style><style>{css}</style>{children}</>,root)}</div>;
}
export function LikesBoard(props){
  const config={...defaultLikes,...props.config};
  let css='';try{if(config.cssEnabled)css=validateThemeCSS(config.customCss);}catch{}
  const board=<LikesBoardContent {...props} config={config}/>;
  return css?<LikesCSSSurface css={css}>{board}</LikesCSSSurface>:board;
}
function LikesBoardContent({config,ranking=[],total=0,preview=false,previewWidth}){
  const rows=ranking.slice(0,config.limit);
  const visible=(config.enabled||preview)&&rows.length>0;
  const list=useLikesMotion(JSON.stringify([config.enabled,config.limit,config.width,config.fontSize,config.style,config.flipHorizontal,config.customCss,ranking.map(user=>[user.id,user.name])]));
  const layout=useOutputBoard(config,{previewWidth,active:visible,signature:JSON.stringify([config.limit,config.flipHorizontal,ranking.map(user=>[user.id,user.name,user.likes])])});
  if(!visible)return null;
  const peak=Math.max(1,...rows.map(user=>Number(user.likes)||0));
  return <section ref={layout.ref} className={"likes-board likes-style-"+config.style+(config.animateNames?" likes-animated-names":"")+(config.pulseHearts?" likes-pulse-hearts":"")+(config.flipHorizontal?" likes-flipped":"")+(Number(config.opacity)<=0?" likes-flat":"")} data-text-effect={config.textEffect||'solid'} aria-label="Clasificación de likes" style={boardStyle('likes', {...config,width:layout.width,fontSize:layout.fontSize})}>
    {config.showTitle&&<header><Heart aria-hidden="true"/><strong>{config.title}</strong></header>}
    <ol ref={list}>{rows.map((user,index)=>{
      const likes=Number(user.likes)||0;
      const share=Math.max(4,Math.round(likes/peak*100));
      return <li key={user.id} data-user-id={user.id} style={{'--likes-share':share+'%'}}>
        <span className="likes-rank">{config.style==='medals'&&index<3?['🥇','🥈','🥉'][index]:index+1}</span>
        <span className="likes-portrait"><LikesAvatar user={user}/>{index===0&&<Crown className="likes-crown" role="img" aria-label="Primer puesto"/>}</span>
        <span className="likes-name sb-text-fx">{user.name}</span>
        <strong className="likes-score"><span className="likes-heart" aria-label="likes">♥</span> <LikesCount value={likes}/></strong>
      </li>;
    })}</ol>
    {config.showTotal&&<footer>{number(total)} likes recibidos</footer>}
  </section>;
}
export function LikesOutput(){
  const {state,online}=useStudio('likes');const tool=state?.tools.likes;
  useEffect(()=>{document.documentElement.classList.add('likes-output');document.documentElement.style.colorScheme='normal';return()=>{document.documentElement.classList.remove('likes-output');document.documentElement.style.removeProperty('color-scheme');};},[]);
  const preview=tool?.config?.previewInOutput&&!(tool?.ranking?.length);
  const previewRows=preview?cycleSample(likesSample,tool?.config?.limit??5,['likes']):null;
  const ranking=previewRows||tool?.ranking;
  const total=previewRows?previewRows.reduce((sum,user)=>sum+(Number(user.likes)||0),0):tool?.total;
  return <div className={'likes-stage '+(tool?.config?.position||'top-right')}>{online&&tool&&<LikesBoard config={tool.config} ranking={ranking} total={total}/>}</div>;
}
export function LikesStudio({tool,api,notice,online,connected}){
  const {config,setConfig,dirty,saving,error}=useNotificationSettings(tool.config,tool.revision,api,online,storage);
  const demo=Boolean(config.previewInOutput);
  const demoSeed=useMemo(()=>cycleSample(likesSample,config.limit,['likes']),[config.limit]);
  const demoRows=useLikesDemo(demo,demoSeed);
  const total=demo?demoRows.reduce((sum,row)=>sum+row.likes,0):tool.total;
  const participants=demo?demoRows.length:tool.participants||0;
  const previewWidth=config.widthMode==='percent'?1920:Number(config.width)||420;
  return <RankingEditor
    variant="likes"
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
      {label:'Likes',value:total,icon:Heart},
      {label:'Usuarios',value:participants,icon:Users},
    ]}
    preview={<LikesBoard key={demo?'demo':'live'} config={config} previewWidth={previewWidth} ranking={demo?demoRows:tool.ranking} total={total} preview/>}
  />;
}

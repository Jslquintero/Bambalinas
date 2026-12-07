import fs from 'node:fs';
import path from 'node:path';
import {defaultGifters,validateGifters,giftersOutputPath,safeAvatar} from './config.js';

const platformOf=event=>event?.platform==='twitch'?'twitch':'tiktok';
const channelOf=owner=>String(owner||'').replace(/^@/,'').toLowerCase();
const validRoom=(value,platform)=>platform==='twitch'
  ?typeof value==='string'&&/^[\w.-]{1,64}$/.test(value)
  :typeof value==='string'&&/^\d{1,32}$/.test(value);

export function createGiftersModule({dataDir,changed,log,platforms=()=>['tiktok']}={}){
  const file=path.join(dataDir,'gifters.json');
  let config={...defaultGifters},revision=Date.now();
  let channels={tiktok:'',twitch:''},rooms={tiktok:'',twitch:''};
  let users=new Map(),seen=new Set(),error='',timer=null,savedAt=0;
  const updatedAt={tiktok:0,twitch:0};

  function activePlatforms(){
    try{
      const list=platforms();
      return Array.isArray(list)?list.filter(id=>id==='tiktok'||id==='twitch'):['tiktok'];
    }catch{return ['tiktok'];}
  }
  function read(target){
    const data=JSON.parse(fs.readFileSync(target,'utf8').replace(/^\uFEFF/,''));
    const restored=validateGifters(data.config);
    if(!Array.isArray(data.users))throw new Error('Clasificación inválida');
    const next=new Map();
    for(const user of data.users){
      if(!user||typeof user.id!=='string'||typeof user.name!=='string'||!Number.isSafeInteger(user.gifts)||user.gifts<1||!Number.isSafeInteger(user.diamonds)||user.diamonds<0)throw new Error('Clasificación inválida');
      const platform=user.platform==='twitch'?'twitch':'tiktok';
      const id=user.id.slice(0,128);
      next.set(platform+':'+id,{id,platform,name:String(user.name).slice(0,80),gifts:user.gifts,diamonds:user.diamonds,bits:Number.isSafeInteger(user.bits)&&user.bits>=0?user.bits:0,avatar:safeAvatar(user.avatar),lastGift:String(user.lastGift||'').slice(0,80)});
    }
    // Las clasificaciones antiguas pasan a ordenarse por valor de los regalos.
    config=Number(data.schemaVersion)>=2?restored:{...restored,metric:'diamonds'};
    users=next;
    channels=data.channels&&typeof data.channels==='object'
      ?{tiktok:channelOf(data.channels.tiktok),twitch:channelOf(data.channels.twitch)}
      :{tiktok:channelOf(data.channel),twitch:''};
    rooms=data.rooms&&typeof data.rooms==='object'
      ?{tiktok:validRoom(data.rooms.tiktok,'tiktok')?data.rooms.tiktok:'',twitch:validRoom(data.rooms.twitch,'twitch')?data.rooms.twitch:''}
      :{tiktok:validRoom(data.room,'tiktok')?data.room:'',twitch:''};
    const times=data.updatedAt&&typeof data.updatedAt==='object'?data.updatedAt:{tiktok:data.updatedAt};
    updatedAt.tiktok=Number.isSafeInteger(times.tiktok)&&times.tiktok>=0?times.tiktok:0;
    updatedAt.twitch=Number.isSafeInteger(times.twitch)&&times.twitch>=0?times.twitch:0;
    seen=new Set((data.seen||[]).filter(id=>typeof id==='string').map(id=>id.includes(':')?id:'tiktok:'+id));
    revision=data.revision||Date.now();savedAt=data.savedAt||0;
  }
  try{read(file);}catch(e){if(e.code!=='ENOENT'){try{read(file+'.bak');error='Clasificación recuperada de la copia local.';}catch{error='No se pudo cargar Top gifters: '+e.message;}}}
  function persist(){
    clearTimeout(timer);timer=null;
    try{
      fs.mkdirSync(dataDir,{recursive:true});
      const writtenAt=Date.now();
      fs.writeFileSync(file+'.tmp',JSON.stringify({schemaVersion:3,config,revision,channels,rooms,updatedAt,savedAt:writtenAt,users:[...users.values()],seen:[...seen].slice(-2000)}));
      if(fs.existsSync(file)&&!error)fs.copyFileSync(file,file+'.bak');
      fs.renameSync(file+'.tmp',file);savedAt=writtenAt;error='';
    }catch(e){error='No se pudo guardar Top gifters: '+e.message;log(error);}
  }
  function schedule(){if(!timer){timer=setTimeout(()=>{persist();changed();},1000);timer.unref();}changed();}
  function source(){
    const active=activePlatforms(),tiktok=active.includes('tiktok'),twitch=active.includes('twitch');
    if(tiktok&&twitch)return 'both';
    return twitch?'twitch':'tiktok';
  }
  const metricOf=platform=>platform==='twitch'?'bits':platform==='both'?'combined':config.metric==='gifts'?'gifts':'diamonds';
  const valueOf=(user,metric)=>{
    if(metric==='combined'){
      if(user.platform!=='twitch')return user.diamonds;
      const weight=Number(config.bitsValue);
      return user.bits*(Number.isFinite(weight)&&weight>0?weight:2);
    }
    return metric==='bits'?user.bits:metric==='gifts'?user.gifts:user.diamonds;
  };
  const rowsOf=platform=>platform==='both'?[...users.values()]:[...users.values()].filter(user=>user.platform===platform);
  const ranked=platform=>{
    const metric=metricOf(platform);
    return rowsOf(platform).sort((a,b)=>valueOf(b,metric)-valueOf(a,metric)||b.gifts-a.gifts||b.diamonds-a.diamonds||b.bits-a.bits||a.id.localeCompare(b.id));
  };
  function summary(platform,rows=ranked(platform)){
    const metric=metricOf(platform);
    return {metric,total:rows.reduce((sum,user)=>sum+valueOf(user,metric),0),totalGifts:rows.reduce((sum,user)=>sum+user.gifts,0),totalDiamonds:rows.reduce((sum,user)=>sum+user.diamonds,0),totalBits:rows.reduce((sum,user)=>sum+user.bits,0),participants:rows.length,updatedAt:platform==='both'?Math.max(updatedAt.tiktok,updatedAt.twitch):updatedAt[platform]||0,channel:channels[platform]||'',ranking:rows.slice(0,config.limit)};
  }
  function channelLabel(platform){
    if(platform==='both')return [channels.tiktok,channels.twitch].filter(Boolean).map(name=>'@'+name).join(' + ');
    return channels[platform]?'@'+channels[platform]:'';
  }
  function clear(platform){
    for(const [key,user] of users)if(user.platform===platform)users.delete(key);
    for(const id of seen)if(id.startsWith(platform+':'))seen.delete(id);
    updatedAt[platform]=0;
  }
  function remember(platform,messageId){
    if(!messageId)return;
    seen.add(platform+':'+messageId);
    if(seen.size>2000)seen.delete(seen.values().next().value);
  }
  return {
    state(){
      const current=source(),boards={tiktok:ranked('tiktok'),twitch:ranked('twitch'),both:ranked('both')},info=summary(current,boards[current]);
      return {available:true,running:true,config,revision,source:current,metric:info.metric,channel:info.channel,channelLabel:channelLabel(current),updatedAt:info.updatedAt,savedAt,ranking:boards[current].slice(0,config.limit),total:info.total,totalGifts:info.totalGifts,totalDiamonds:info.totalDiamonds,totalBits:info.totalBits,participants:info.participants,error,url:giftersOutputPath,bySource:{tiktok:summary('tiktok',boards.tiktok),twitch:summary('twitch',boards.twitch),both:summary('both',boards.both)}};
    },
    scoreboard(){const current=source(),rows=ranked(current),info=summary(current,rows);return {channel:info.channel,channelLabel:channelLabel(current),updatedAt:info.updatedAt,source:current,metric:info.metric,users:rows};},
    health:async()=>{},start:async()=>changed(),
    save(value){config=validateGifters(value);revision=Math.max(Date.now(),revision+1);persist();if(error)throw new Error(error);changed();},
    beginStream(value,platform='tiktok'){
      const target=platform==='twitch'?'twitch':'tiktok';
      if(!validRoom(value,target))return false;
      if(value===rooms[target])return true;
      rooms[target]=value;
      if(config.resetOnNewStream){clear(target);log(target==='twitch'?'Top cheerers reiniciado: nuevo directo detectado.':'Top gifters reiniciado: nuevo directo detectado.');}
      persist();if(error)throw new Error(error);changed();return true;
    },
    receive(event,owner){
      const platform=platformOf(event);
      const nextChannel=channelOf(owner);
      if(channels[platform]!==nextChannel){clear(platform);channels[platform]=nextChannel;}
      if(typeof event.userId!=='string'||!event.userId)return false;
      const id=event.userId.slice(0,128),key=platform+':'+id,previous=users.get(key);
      if(!previous&&users.size>=100000)return false;
      const messageId=String(event.messageId||'');
      if(messageId&&seen.has(platform+':'+messageId))return false;
      if(platform==='twitch'){
        const bits=Number.isSafeInteger(event.bits)&&event.bits>0&&event.bits<=1000000000?event.bits:0;
        if(!bits)return false;
        const gifts=(previous?.gifts||0)+1,total=(previous?.bits||0)+bits;
        if(!Number.isSafeInteger(gifts)||!Number.isSafeInteger(total))return false;
        users.set(key,{id,platform,name:String(event.user||id).slice(0,80),gifts,diamonds:previous?.diamonds||0,bits:total,avatar:safeAvatar(event.avatar)||previous?.avatar||'',lastGift:String(event.gift||previous?.lastGift||'Bits').slice(0,80)});
      }else{
        if(!Number.isSafeInteger(event.count)||event.count<1||event.count>1000000)return false;
        const diamonds=Number.isSafeInteger(event.diamonds)&&event.diamonds>=0&&event.diamonds<=1000000000?event.diamonds:0;
        const gifts=(previous?.gifts||0)+event.count,total=(previous?.diamonds||0)+diamonds;
        if(!Number.isSafeInteger(gifts)||!Number.isSafeInteger(total))return false;
        users.set(key,{id,platform,name:String(event.user||id).slice(0,80),gifts,diamonds:total,bits:previous?.bits||0,avatar:safeAvatar(event.avatar)||previous?.avatar||'',lastGift:String(event.gift||previous?.lastGift||'').slice(0,80)});
      }
      updatedAt[platform]=Date.now();remember(platform,messageId);schedule();return true;
    },
    reset(){users.clear();seen.clear();updatedAt.tiktok=0;updatedAt.twitch=0;persist();if(error)throw new Error(error);changed();},
    close(){if(timer)persist();},
  };
}

import fs from 'node:fs';
import path from 'node:path';
import {defaultAuction,validateAuction,auctionOutputPath,safeAvatar} from './config.js';

const statuses=['idle','live','ended'];
const platformsList=['tiktok','twitch'];
const platformOf=event=>event?.platform==='twitch'?'twitch':'tiktok';
const channelOf=owner=>String(owner||'').replace(/^@/,'').toLowerCase();
const emptyWinner=value=>{
  if(!value||typeof value!=='object')return null;
  if(typeof value.id!=='string'||typeof value.name!=='string'||!Number.isSafeInteger(value.diamonds)||value.diamonds<0)return null;
  return {id:value.id.slice(0,128),platform:value.platform==='twitch'?'twitch':'tiktok',name:String(value.name).slice(0,80),avatar:safeAvatar(value.avatar),diamonds:value.diamonds,bits:Number.isSafeInteger(value.bits)&&value.bits>0?value.bits:0,gifts:Number.isSafeInteger(value.gifts)&&value.gifts>0?value.gifts:0,lastGift:String(value.lastGift||'').slice(0,80)};
};

export function createAuctionModule({dataDir,changed,log,platforms=()=>['tiktok']}={}){
  const file=path.join(dataDir,'auction.json');
  let config={...defaultAuction},revision=Date.now(),channels={tiktok:'',twitch:''},status='idle',round=0,itemTitle='',startsAt=0,endsAt=0,endedAt=0,winner=null,bidders=new Map(),seen=new Set(),error='',timer=null,updatedAt=0,savedAt=0;
  const bitsWeight=()=>{const weight=Number(config.bitsValue);return Number.isFinite(weight)&&weight>0?weight:2;};
  const scoreOf=user=>user.diamonds+(user.platform==='twitch'?user.bits:0)*bitsWeight();
  const withScore=user=>user?{...user,score:scoreOf(user)}:null;
  function activePlatforms(){
    try{
      const list=typeof platforms==='function'?platforms():[];
      return platformsList.filter(id=>Array.isArray(list)&&list.includes(id));
    }catch{return ['tiktok'];}
  }
  function currentSource(){const active=activePlatforms();return active.length===2?'both':active[0]||'tiktok';}
  function channelLabel(source){return source==='both'?[channels.tiktok,channels.twitch].filter(Boolean).map(name=>'@'+name).join(' + '):(channels[source]?'@'+channels[source]:'');}
  function read(target){
    const data=JSON.parse(fs.readFileSync(target,'utf8').replace(/^\uFEFF/,''));
    const restored=validateAuction(data.config);
    if(!statuses.includes(data.status))throw new Error('Estado de subasta inválido');
    if(!Number.isSafeInteger(data.round)||data.round<0||data.round>1000000)throw new Error('Ronda inválida');
    if(!Array.isArray(data.bids)||data.bids.some(u=>!u||typeof u.id!=='string'||typeof u.name!=='string'||!Number.isSafeInteger(u.diamonds)||u.diamonds<0||!Number.isSafeInteger(u.gifts)||u.gifts<0))throw new Error('Pujas inválidas');
    config=restored;status=data.status;round=data.round;itemTitle=String(data.itemTitle||'').slice(0,80);
    startsAt=Number.isFinite(data.startsAt)?data.startsAt:0;endsAt=Number.isFinite(data.endsAt)?data.endsAt:0;endedAt=Number.isFinite(data.endedAt)?data.endedAt:0;
    winner=emptyWinner(data.winner);
    channels=data.channels&&typeof data.channels==='object'
      ?{tiktok:channelOf(data.channels.tiktok),twitch:channelOf(data.channels.twitch)}
      :{tiktok:channelOf(data.channel),twitch:''};
    seen=new Set((data.seen||[]).filter(id=>typeof id==='string').map(id=>id.includes(':')?id:'tiktok:'+id));
    const next=new Map();
    for(const user of data.bids){
      const platform=user.platform==='twitch'?'twitch':'tiktok';
      const id=user.id.slice(0,128);
      next.set(platform+':'+id,{id,platform,name:String(user.name).slice(0,80),avatar:safeAvatar(user.avatar),diamonds:user.diamonds,bits:Number.isSafeInteger(user.bits)&&user.bits>0?user.bits:0,gifts:user.gifts,lastGift:String(user.lastGift||'').slice(0,80)});
    }
    bidders=next;
    revision=data.revision||Date.now();updatedAt=data.updatedAt||0;savedAt=data.savedAt||0;
  }
  try{read(file);}catch(e){if(e.code!=='ENOENT'){try{read(file+'.bak');error='Subasta recuperada de la copia local.';}catch{error='No se pudo cargar la subasta: '+e.message;}}}
  function persist(){
    clearTimeout(timer);timer=null;
    try{
      fs.mkdirSync(dataDir,{recursive:true});
      const writtenAt=Date.now();
      fs.writeFileSync(file+'.tmp',JSON.stringify({schemaVersion:2,config,revision,channels,status,round,itemTitle,startsAt,endsAt,endedAt,winner,updatedAt,savedAt:writtenAt,bids:[...bidders.values()],seen:[...seen].slice(-2000)}));
      if(fs.existsSync(file)&&!error)fs.copyFileSync(file,file+'.bak');
      fs.renameSync(file+'.tmp',file);savedAt=writtenAt;error='';
    }catch(e){error='No se pudo guardar la subasta: '+e.message;log(error);}
  }
  function schedule(){if(!timer){timer=setTimeout(()=>{persist();changed();},1000);timer.unref();}changed();}
  function ranked(){return [...bidders.values()].sort((a,b)=>scoreOf(b)-scoreOf(a)||b.gifts-a.gifts||a.id.localeCompare(b.id)).map(withScore);}
  function closeExpired(now=Date.now()){
    if(status!=='live'||!endsAt||now<endsAt)return false;
    status='ended';endedAt=endsAt;updatedAt=now;const rows=ranked();winner=rows[0]?{...rows[0]}:null;return true;
  }
  function clearBids(){bidders.clear();seen.clear();winner=null;}
  function currentTitle(){return itemTitle||config.itemTitle;}
  function totals(rows){
    return {total:rows.reduce((sum,u)=>sum+scoreOf(u),0),totalDiamonds:rows.reduce((sum,u)=>sum+u.diamonds,0),totalBits:rows.reduce((sum,u)=>sum+u.bits,0),totalGifts:rows.reduce((sum,u)=>sum+u.gifts,0)};
  }
  return {
    state(){
      closeExpired();
      const rows=ranked(),now=Date.now(),source=currentSource(),sums=totals(rows);
      return {available:true,running:true,config,revision,source,platforms:activePlatforms(),channel:source==='both'?(channels.tiktok||channels.twitch):channels[source]||'',channelLabel:channelLabel(source),channels,status,round,itemTitle:currentTitle(),startsAt,endsAt,endedAt,
        remainingMs:status==='live'&&endsAt?Math.max(0,endsAt-now):0,
        ranking:rows.slice(0,config.limit),leader:rows[0]||null,
        total:sums.total,totalDiamonds:sums.totalDiamonds,totalBits:sums.totalBits,totalGifts:sums.totalGifts,participants:bidders.size,
        winner:withScore(winner),updatedAt,savedAt,error,url:auctionOutputPath};
    },
    results(){const rows=ranked(),source=currentSource(),sums=totals(rows);return {channel:channelLabel(source),channels,source,status,round,itemTitle:currentTitle(),winner:withScore(winner),updatedAt,total:sums.total,totalDiamonds:sums.totalDiamonds,totalBits:sums.totalBits,users:rows};},
    health:async()=>{if(closeExpired())schedule();},
    start:async()=>changed(),
    save(value){
      config=validateAuction(value);revision=Math.max(Date.now(),revision+1);
      if(status==='live'){endsAt=config.duration?startsAt+config.duration*1000:0;closeExpired();}
      persist();if(error)throw new Error(error);changed();
    },
    begin(){
      closeExpired();
      if(status==='live')throw new Error('La subasta ya está en marcha. Ciérrala o empieza la siguiente ronda.');
      clearBids();round=Math.max(1,round+1);status='live';itemTitle=config.itemTitle;
      startsAt=Date.now();endsAt=config.duration?startsAt+config.duration*1000:0;endedAt=0;updatedAt=startsAt;
      persist();if(error)throw new Error(error);changed();
    },
    end(){
      if(status==='idle')throw new Error('Inicia la subasta antes de cerrarla.');
      if(status==='ended')throw new Error('La subasta ya está cerrada.');
      status='ended';endedAt=Date.now();updatedAt=endedAt;const rows=ranked();winner=rows[0]?{...rows[0]}:null;
      persist();if(error)throw new Error(error);changed();
    },
    next(){
      closeExpired();clearBids();round+=1;status='live';itemTitle=config.itemTitle;
      startsAt=Date.now();endsAt=config.duration?startsAt+config.duration*1000:0;endedAt=0;updatedAt=startsAt;
      persist();if(error)throw new Error(error);changed();
    },
    receive(event,owner){
      const platform=platformOf(event),nextChannel=channelOf(owner);
      let channelChanged=false;
      if(channels[platform]!==nextChannel){channels[platform]=nextChannel;channelChanged=true;}
      if(closeExpired()){schedule();return false;}
      if(channelChanged)schedule();
      if(status!=='live')return false;
      if(typeof event.userId!=='string'||!event.userId)return false;
      const messageId=String(event.messageId||''),seenKey=platform+':'+messageId;
      if(messageId&&seen.has(seenKey))return false;
      const id=event.userId.slice(0,128),key=platform+':'+id,previous=bidders.get(key);
      if(!previous&&bidders.size>=100000)return false;
      let bidder;
      if(platform==='twitch'){
        const bits=Number.isSafeInteger(event.bits)&&event.bits>0&&event.bits<=1000000000?event.bits:0;
        if(!bits)return false;
        const gifts=(previous?.gifts||0)+1,total=(previous?.bits||0)+bits;
        if(!Number.isSafeInteger(gifts)||!Number.isSafeInteger(total))return false;
        bidder={id,platform,name:String(event.user||id).slice(0,80),avatar:safeAvatar(event.avatar)||previous?.avatar||'',diamonds:previous?.diamonds||0,bits:total,gifts,lastGift:String(event.gift||previous?.lastGift||'Bits').slice(0,80)};
      }else{
        if(!Number.isSafeInteger(event.count)||event.count<1||event.count>1000000)return false;
        const diamonds=Number.isSafeInteger(event.diamonds)&&event.diamonds>0&&event.diamonds<=1000000000?event.diamonds:event.count;
        const gifts=(previous?.gifts||0)+event.count,total=(previous?.diamonds||0)+diamonds;
        if(!Number.isSafeInteger(gifts)||!Number.isSafeInteger(total))return false;
        bidder={id,platform,name:String(event.user||id).slice(0,80),avatar:safeAvatar(event.avatar)||previous?.avatar||'',diamonds:total,bits:previous?.bits||0,gifts,lastGift:String(event.gift||previous?.lastGift||'').slice(0,80)};
      }
      bidders.set(key,bidder);
      updatedAt=Date.now();
      if(messageId){seen.add(seenKey);if(seen.size>2000)seen.delete(seen.values().next().value);}
      schedule();return true;
    },
    reset(){status='idle';round=0;itemTitle='';startsAt=endsAt=endedAt=0;clearBids();updatedAt=Date.now();persist();if(error)throw new Error(error);changed();},
    close(){if(timer)persist();},
  };
}

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {defaultPoints,validatePoints,pointsOutputPath,safeAvatar} from './config.js';

const emptyStream=()=>({earned:0,comments:0,commentPoints:0,likes:0,likePoints:0,gifts:0,giftPoints:0,follows:0,shares:0,sharePoints:0,superfans:0,superfanPoints:0,checkinPoints:0,spent:0});
const emptyCounters=()=>({comments:0,likes:0,gifts:0,diamonds:0,follows:0,shares:0,superfans:0,checkins:0});

const total=(rows,key)=>rows.reduce((sum,row)=>sum+(Number(row[key])||0),0);

function identityFor(event){
  const id=typeof event.userId==='string'?event.userId.trim():'';
  if(id)return id.slice(0,128);
  const name=typeof event.user==='string'?event.user.trim().toLowerCase():'';
  return name?'name:'+name.slice(0,110):'';
}

function safeNumber(value,max=Number.MAX_SAFE_INTEGER){
  return Number.isSafeInteger(value)&&value>=0&&value<=max?value:0;
}

function storedNumber(value,max=Number.MAX_SAFE_INTEGER){
  return Number.isFinite(value)&&value>=0&&value<=max?Math.floor(value):0;
}

function storedUser(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Espectador inválido');
  if(typeof value.id!=='string'||!value.id||value.id.length>128)throw new Error('Identificador de espectador inválido');
  if(typeof value.name!=='string')throw new Error('Nombre de espectador inválido');
  if(!Number.isSafeInteger(value.balance)||value.balance<0)throw new Error('Saldo de espectador inválido');
  if(!Number.isSafeInteger(value.earned)||value.earned<0)throw new Error('Puntos ganados inválidos');
  if(!Number.isSafeInteger(value.spent)||value.spent<0)throw new Error('Puntos gastados inválidos');
  const counters={...emptyCounters()};
  for(const key of Object.keys(counters))counters[key]=storedNumber(value.counters?.[key],1000000000);
  const stream={...emptyStream()};
  for(const key of Object.keys(stream))stream[key]=storedNumber(value.stream?.[key],1000000000);
  return {
    id:value.id,
    name:value.name.slice(0,80),
    avatar:safeAvatar(value.avatar),
    balance:value.balance,
    earned:value.earned,
    spent:value.spent,
    lastCheckin:storedNumber(value.lastCheckin),
    lastSeen:storedNumber(value.lastSeen),
    lastComment:storedNumber(value.lastComment),
    likeProgress:storedNumber(value.likeProgress,1000000),
    counters,
    stream,
  };
}

function storedAudit(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  if(!['adjust','reset','reset-user'].includes(value.kind))return null;
  if(!Number.isFinite(value.createdAt)||value.createdAt<0)return null;
  return {
    id:typeof value.id==='string'?value.id.slice(0,64):randomUUID(),
    kind:value.kind,
    userId:typeof value.userId==='string'?value.userId.slice(0,128):'',
    user:typeof value.user==='string'?value.user.slice(0,80):'',
    delta:Number.isSafeInteger(value.delta)?value.delta:0,
    reason:typeof value.reason==='string'?value.reason.slice(0,200):'',
    createdAt:value.createdAt,
  };
}

export function createPointsModule({dataDir,changed,log,speak=()=>{}}){
  const file=path.join(dataDir,'points.json');
  let config=structuredClone(defaultPoints),revision=Date.now(),channel='',room='',streamStartedAt=0;
  let users=new Map(),audit=[],seen=new Set(),error='',timer=null,updatedAt=0,savedAt=0,banner=null;

  function read(target){
    const data=JSON.parse(fs.readFileSync(target,'utf8').replace(/^\uFEFF/,''));
    const restored=validatePoints(data.config);
    if(!Array.isArray(data.users))throw new Error('Espectadores inválidos');
    config=restored;
    users=new Map(data.users.map(item=>{const user=storedUser(item);return [user.id,user];}));
    audit=Array.isArray(data.audit)?data.audit.map(storedAudit).filter(Boolean).slice(-200):[];
    channel=String(data.channel||'').slice(0,80);
    room=typeof data.room==='string'&&/^\d{1,32}$/.test(data.room)?data.room:'';
    streamStartedAt=storedNumber(data.streamStartedAt);
    seen=new Set((Array.isArray(data.seen)?data.seen:[]).filter(id=>typeof id==='string').slice(-4000));
    revision=Number.isFinite(data.revision)?data.revision:Date.now();
    updatedAt=storedNumber(data.updatedAt);
    savedAt=storedNumber(data.savedAt);
    banner=null;
  }
  try{read(file);}catch(e){if(e.code!=='ENOENT'){try{read(file+'.bak');error='Puntos recuperados de la copia local.';}catch{error='No se pudieron cargar los puntos: '+e.message;}}}

  function persist(){
    clearTimeout(timer);timer=null;
    try{
      fs.mkdirSync(dataDir,{recursive:true});
      const writtenAt=Date.now();
      fs.writeFileSync(file+'.tmp',JSON.stringify({
        schemaVersion:1,config,revision,channel,room,streamStartedAt,updatedAt,savedAt:writtenAt,
        users:[...users.values()],audit:audit.slice(-200),seen:[...seen].slice(-4000),
      }));
      if(fs.existsSync(file)&&!error)fs.copyFileSync(file,file+'.bak');
      fs.renameSync(file+'.tmp',file);savedAt=writtenAt;error='';
    }catch(e){error='No se pudieron guardar los puntos: '+e.message;log(error);}
  }
  function schedule(){if(!timer){timer=setTimeout(()=>{persist();changed();},1000);timer.unref();}changed();}
  function say(user,text){
    try{if(typeof speak==='function'&&text)speak(String(user||'Puntos').slice(0,80),String(text).slice(0,400));}
    catch(e){log('No se pudo anunciar los puntos: '+e.message);}
  }
  function ranked(){return [...users.values()].sort((a,b)=>b.balance-a.balance||b.earned-a.earned||a.id.localeCompare(b.id));}
  function visibleBanner(now=Date.now()){
    if(!banner||!config.overlay.showBanner||banner.expiresAt<=now)return null;
    return {...banner,remainingMs:banner.expiresAt-now};
  }
  function showBanner(kind,user,text,detail='',seconds=null){
    if(!config.overlay.showBanner)return;
    const duration=Number.isFinite(seconds)&&seconds>0?seconds:config.overlay.bannerDuration;
    banner={id:randomUUID(),kind,user:String(user||'').slice(0,80),text:String(text||'').slice(0,160),detail:String(detail||'').slice(0,160),createdAt:Date.now(),expiresAt:Date.now()+duration*1000};
  }
  function findUser(query){
    const raw=typeof query==='string'?query.trim():'';
    if(!raw)return null;
    if(users.has(raw))return users.get(raw);
    const lower=raw.toLowerCase();
    const named=[...users.values()].filter(user=>user.name.toLowerCase()===lower);
    return named.length===1?named[0]:null;
  }
  function userFor(event,now){
    const id=identityFor(event);
    if(!id)return null;
    let user=users.get(id);
    if(!user){
      if(users.size>=20000)return null;
      user={id,name:'',avatar:'',balance:0,earned:0,spent:0,lastCheckin:0,lastSeen:0,lastComment:0,likeProgress:0,counters:emptyCounters(),stream:emptyStream()};
      users.set(id,user);
    }
    if(event.user)user.name=String(event.user).slice(0,80);
    if(!user.name)user.name=id.startsWith('name:')?id.slice(5):id;
    const avatar=safeAvatar(event.avatar);
    if(avatar)user.avatar=avatar;
    user.lastSeen=now;
    return user;
  }
  function remember(messageId){
    if(!messageId)return;
    seen.add(messageId);
    if(seen.size>4000)seen.delete(seen.values().next().value);
  }
  function award(user,points,now){
    if(!Number.isSafeInteger(points)||points<=0)return 0;
    if(!Number.isSafeInteger(user.balance+points)||!Number.isSafeInteger(user.earned+points))return 0;
    user.balance+=points;user.earned+=points;user.stream.earned+=points;updatedAt=now;
    return points;
  }
  function canAnnounce(kind){return Boolean(config.announce?.[kind]);}
  function pointCommands(){
    return [config.checkin.command,config.checkin.balanceCommand].map(value=>value.toLowerCase());
  }

  function resolveUser(target,now=Date.now()){
    if(target&&typeof target==='object'){
      if(typeof target.id==='string'&&users.has(target.id))return users.get(target.id);
      return userFor(target,now);
    }
    return findUser(target);
  }

  function spend(target,cost,reason=''){
    if(!config.enabled)return {ok:true,free:true,balance:0};
    const amount=Number(cost);
    if(!Number.isSafeInteger(amount)||amount<0)return {ok:false,message:'Coste de puntos inválido'};
    const now=Date.now();
    const user=resolveUser(target,now);
    if(!user)return amount===0?{ok:true,free:true,balance:0}:{ok:false,balance:0,missing:amount,message:`Te faltan ${amount} puntos`};
    if(amount===0)return {ok:true,balance:user.balance,free:true};
    if(user.balance<amount)return {ok:false,balance:user.balance,missing:amount-user.balance,message:`Te faltan ${amount-user.balance} puntos`};
    user.balance-=amount;user.spent+=amount;user.stream.spent+=amount;updatedAt=now;
    showBanner('spend',user.name,`-${amount} puntos`,String(reason||'').slice(0,120));
    schedule();
    return {ok:true,balance:user.balance};
  }

  function deny(target,message){
    const user=resolveUser(target);
    showBanner('error',user?.name||'',String(message||'No se pudo completar'),'');
    changed();
  }

  function chargeCommand(event,cost,label){
    const result=spend(event,cost,label);
    if(!result.ok)deny(event,`${label} cuesta ${cost} puntos. ${result.message}.`);
    return result;
  }

  function chargeTts(event,cost){
    const amount=Number(cost);
    if(!Number.isSafeInteger(amount)||amount<=0)return {ok:true,free:true};
    const result=spend(event,amount,'TTS');
    if(!result.ok)deny(event,`Para usar el TTS necesitas ${amount} puntos. ${result.message}.`);
    return result;
  }

  function matchesCommand(event){
    if(!config.enabled||!event||event.kind!=='comment'||typeof event.text!=='string')return false;
    const keyword=(event.text.trim().split(/\s+/)[0]||'').toLowerCase();
    if(!keyword)return false;
    return [config.checkin.command,config.checkin.balanceCommand]
      .some(value=>value.toLowerCase()===keyword);
  }

  function claimCheckin(user,now){
    if(!config.checkin.enabled)return false;
    const wait=config.checkin.minutes*60000;
    if(user.lastCheckin&&now-user.lastCheckin<wait)return true;
    user.lastCheckin=now;
    user.counters.checkins+=1;
    const points=award(user,config.checkin.points,now);
    user.stream.checkinPoints+=points;
    showBanner('checkin',user.name,'+'+points+' puntos',user.balance.toLocaleString('es')+' en total');
    if(canAnnounce('checkin'))say(user.name,`${user.name} recibió ${points} puntos. Tiene ${user.balance}.`);
    schedule();return true;
  }

  function showBalance(user){
    showBanner('balance',user.name,user.balance.toLocaleString('es')+' puntos','Tus puntos disponibles');
    if(canAnnounce('balance'))say(user.name,`${user.name} tiene ${user.balance} puntos.`);
    schedule();return true;
  }

  function handleComment(event,now){
    const text=typeof event.text==='string'?event.text.trim():'';
    if(!text)return false;
    const messageId=String(event.messageId||'');
    const tokens=text.split(/\s+/);
    const keyword=(tokens[0]||'').toLowerCase();
    const commands=pointCommands();
    if(messageId&&seen.has(messageId))return commands.includes(keyword);
    const user=userFor(event,now);
    if(!user)return false;
    remember(messageId);
    if(keyword===config.checkin.command.toLowerCase())return config.checkin.enabled?claimCheckin(user,now):true;
    if(keyword===config.checkin.balanceCommand.toLowerCase())return showBalance(user);
    if(!config.rates.comment.enabled)return false;
    if(now-user.lastComment<config.rates.comment.cooldown*1000)return false;
    if(config.rates.comment.capPerStream>0&&user.stream.commentPoints>=config.rates.comment.capPerStream)return false;
    user.lastComment=now;
    user.counters.comments+=1;
    const points=award(user,config.rates.comment.points,now);
    user.stream.comments+=1;
    user.stream.commentPoints+=points;
    updatedAt=now;schedule();return false;
  }

  function handleLike(event,now){
    if(!config.rates.like.enabled)return false;
    const user=userFor(event,now);
    if(!user||!Number.isSafeInteger(event.count)||event.count<1||event.count>1000000)return false;
    const messageId=String(event.messageId||'');
    if(messageId&&seen.has(messageId))return false;
    remember(messageId);
    user.counters.likes+=event.count;
    user.stream.likes+=event.count;
    user.likeProgress+=event.count;
    const every=config.rates.like.every;
    const batches=Math.floor(user.likeProgress/every);
    if(batches<1){updatedAt=now;schedule();return true;}
    user.likeProgress-=batches*every;
    let points=batches*config.rates.like.points;
    if(config.rates.like.capPerStream>0)points=Math.min(points,config.rates.like.capPerStream-user.stream.likePoints);
    if(points<=0){updatedAt=now;schedule();return true;}
    const granted=award(user,points,now);
    user.stream.likePoints+=granted;
    updatedAt=now;schedule();return true;
  }

  function handleGift(event,now){
    if(!config.rates.gift.enabled)return false;
    const user=userFor(event,now);
    if(!user||!Number.isSafeInteger(event.count)||event.count<1||event.count>1000000)return false;
    const messageId=String(event.messageId||'');
    if(messageId&&seen.has(messageId))return false;
    remember(messageId);
    const diamonds=safeNumber(event.diamonds,1000000000);
    let points;
    if(config.rates.gift.mode==='diamonds')points=Math.min(diamonds*config.rates.gift.pointsPerDiamond,100000000);
    else points=config.rates.gift.flatPoints;
    if(!Number.isSafeInteger(points))return false;
    const granted=award(user,points,now);
    user.counters.gifts+=event.count;
    user.counters.diamonds+=diamonds;
    user.stream.gifts+=event.count;
    user.stream.giftPoints+=granted;
    updatedAt=now;schedule();return true;
  }

  function handleBonus(kind,event,now){
    const rate=config.rates[kind];
    if(!rate.enabled)return false;
    const user=userFor(event,now);
    if(!user)return false;
    const messageId=String(event.messageId||'');
    if(messageId&&seen.has(messageId))return false;
    remember(messageId);
    if(kind==='follow'&&rate.once&&user.counters.follows>0)return true;
    const counter=kind==='follow'?'follows':kind==='share'?'shares':'superfans';
    const streamCounter=counter;
    const pointsKey=kind==='share'?'sharePoints':kind==='superfan'?'superfanPoints':null;
    if(rate.capPerStream>0&&user.stream[streamCounter]>=rate.capPerStream)return true;
    user.counters[counter]+=1;
    user.stream[streamCounter]+=1;
    const points=award(user,rate.points,now);
    if(pointsKey)user.stream[pointsKey]+=points;
    updatedAt=now;schedule();return true;
  }

  return {
    state(){
      const rows=ranked();
      return {
        available:true,running:true,config,revision,channel,room,streamStartedAt,updatedAt,savedAt,
        ranking:rows.slice(0,config.overlay.limit),viewers:rows.slice(0,200),
        totalPoints:total(rows,'balance'),totalEarned:total(rows,'earned'),totalSpent:total(rows,'spent'),
        participants:rows.length,audit:audit.slice(-30),
        banner:visibleBanner(),error,url:pointsOutputPath,
      };
    },
    output(){
      const rows=ranked();
      return {
        available:true,config:config.overlay,ranking:rows.slice(0,config.overlay.limit),
        total:total(rows,'balance'),participants:rows.length,updatedAt,banner:visibleBanner(),error,url:pointsOutputPath,
      };
    },
    export(){
      const rows=ranked();
      return {
        channel,exportedAt:new Date().toISOString(),
        settings:{checkin:config.checkin,rates:config.rates,announce:config.announce,overlay:config.overlay},
        totals:{participants:rows.length,balance:total(rows,'balance'),earned:total(rows,'earned'),spent:total(rows,'spent')},
        users:rows,audit,
      };
    },
    health:async()=>{},start:async()=>changed(),
    matchesCommand,spend,deny,chargeCommand,chargeTts,
    save(value){
      config=validatePoints(value);
      revision=Math.max(Date.now(),revision+1);
      persist();if(error)throw new Error(error);changed();
    },
    beginStream(value){
      const next=typeof value==='string'&&/^\d{1,32}$/.test(value)?value:'';
      if(!next)return false;
      if(next===room)return true;
      room=next;streamStartedAt=Date.now();
      for(const user of users.values())user.stream=emptyStream();
      if(config.resetOnNewStream){
        for(const user of users.values()){
          user.balance=0;user.earned=0;user.spent=0;user.lastCheckin=0;user.lastComment=0;user.likeProgress=0;
          user.counters=emptyCounters();
        }
        seen.clear();updatedAt=Date.now();
        log('Puntos reiniciados: nuevo directo detectado.');
      }
      persist();if(error)throw new Error(error);changed();return true;
    },
    receive(event,owner){
      if(!config.enabled||!event||typeof event!=='object')return false;
      const nextChannel=String(owner||'').replace(/^@/,'').toLowerCase().slice(0,80);
      if(channel!==nextChannel){channel=nextChannel;schedule();}
      const now=Date.now();
      if(event.kind==='comment')return handleComment(event,now);
      if(event.kind==='like')return handleLike(event,now);
      if(event.kind==='gift')return handleGift(event,now);
      if(event.kind==='follow'||event.kind==='share'||event.kind==='superfan')return handleBonus(event.kind,event,now);
      return false;
    },
    adjust({userId,delta,reason}={}){
      if(!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>1000000000)throw new Error('Indica una cantidad de puntos válida');
      let user=findUser(userId);
      if(!user){
        const name=String(userId||'').trim();
        if(!name)throw new Error('Indica el espectador');
        const id='manual:'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,80);
        user={id,name:name.slice(0,80),avatar:'',balance:0,earned:0,spent:0,lastCheckin:0,lastSeen:Date.now(),lastComment:0,likeProgress:0,counters:emptyCounters(),stream:emptyStream()};
        users.set(id,user);
      }
      const before=user.balance;
      user.balance=Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,user.balance+delta));
      const actual=user.balance-before;
      if(actual>0)user.earned+=actual;
      else if(actual<0)user.spent+=Math.abs(actual);
      audit.push({id:randomUUID(),kind:'adjust',userId:user.id,user:user.name,delta:actual,reason:String(reason||'').slice(0,200),createdAt:Date.now()});
      if(audit.length>200)audit=audit.slice(-200);
      showBanner('balance',user.name,(actual>0?'+':'')+actual+' puntos',user.balance.toLocaleString('es')+' en total');
      updatedAt=Date.now();persist();changed();
      return {userId:user.id,balance:user.balance,delta:actual};
    },
    resetUser(userId){
      const user=findUser(userId);
      if(!user)throw new Error('Espectador no encontrado');
      user.balance=0;user.earned=0;user.spent=0;user.lastCheckin=0;user.lastComment=0;user.likeProgress=0;
      user.counters=emptyCounters();user.stream=emptyStream();
      audit.push({id:randomUUID(),kind:'reset-user',userId:user.id,user:user.name,delta:0,reason:'',createdAt:Date.now()});
      if(audit.length>200)audit=audit.slice(-200);
      updatedAt=Date.now();persist();changed();return user;
    },
    reset(){
      for(const user of users.values()){
        user.balance=0;user.earned=0;user.spent=0;user.lastCheckin=0;user.lastComment=0;user.likeProgress=0;
        user.counters=emptyCounters();user.stream=emptyStream();
      }
      seen.clear();updatedAt=Date.now();
      audit.push({id:randomUUID(),kind:'reset',userId:'',user:'',delta:0,reason:'',createdAt:updatedAt});
      if(audit.length>200)audit=audit.slice(-200);
      persist();if(error)throw new Error(error);changed();
    },
    close(){if(timer)persist();},
  };
}

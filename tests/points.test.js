import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createPointsModule} from '../modules/points/index.js';
import {defaultPoints,validatePoints,validatePointsOverlay} from '../modules/points/config.js';

function scratch(t){
  const dataDir=fs.mkdtempSync(path.resolve('tests/scratch-points-'));
  t.after(()=>{
    for(const name of fs.readdirSync(dataDir)){
      const target=path.join(dataDir,name);
      if(fs.statSync(target).isDirectory())fs.rmSync(target,{recursive:true});
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  return dataDir;
}

function fixture(t,now=100000,options={}){
  t.mock.timers.enable({apis:['setTimeout','Date'],now});
  const dataDir=scratch(t),spoke=[];
  const module=createPointsModule({dataDir,changed(){},log(){},speak:(user,text)=>spoke.push({user,text}),...options});
  t.after(()=>module.close());
  return {module,dataDir,spoke};
}

test('points configuration validates commands, rates and overlay',()=>{
  assert.deepEqual(validatePoints(defaultPoints),defaultPoints);
  assert.throws(()=>validatePoints({...defaultPoints,checkin:{...defaultPoints.checkin,command:'puntos'}}));
  assert.throws(()=>validatePoints({...defaultPoints,checkin:{...defaultPoints.checkin,balanceCommand:'!puntos'}}));
  assert.throws(()=>validatePoints({...defaultPoints,rates:{...defaultPoints.rates,comment:{...defaultPoints.rates.comment,cooldown:-1}}}));
  assert.throws(()=>validatePoints({...defaultPoints,rates:{...defaultPoints.rates,gift:{...defaultPoints.rates.gift,mode:'coins'}}}));
  assert.throws(()=>validatePoints({...defaultPoints,rates:{...defaultPoints.rates,bits:{...defaultPoints.rates.bits,every:0}}}));
  assert.throws(()=>validatePoints({...defaultPoints,rates:{...defaultPoints.rates,sub:{...defaultPoints.rates.sub,pointsTier3:0}}}));
  assert.throws(()=>validatePoints({...defaultPoints,overlay:{...defaultPoints.overlay,style:'unknown'}}));
  assert.throws(()=>validatePoints({...defaultPoints,overlay:{...defaultPoints.overlay,width:10}}));
  assert.throws(()=>validatePointsOverlay({...defaultPoints.overlay,customCss:'.points-board {'}));
  const custom={...defaultPoints.overlay,style:'cards',position:'bottom-left',showBanner:false,title:'PUNTOS',textEffect:'neon'};
  assert.deepEqual(validatePointsOverlay(custom),custom);
  assert.equal(validatePointsOverlay({...defaultPoints.overlay,flipHorizontal:true}).flipHorizontal,true);
  assert.throws(()=>validatePointsOverlay({...defaultPoints.overlay,flipHorizontal:'true'}));
});

test('points accrue from check-in, comments, likes, gifts, follows, shares and super fans with caps',t=>{
  const {module}=fixture(t);
  const say=(kind,extra={})=>module.receive({kind,userId:'1',user:'Ana',messageId:extra.messageId,...extra},'canal');
  assert.equal(module.state().totalPoints,0);
  assert.equal(say('comment',{text:'!puntos'}),true);
  assert.equal(module.state().ranking[0].balance,10);
  assert.equal(say('comment',{text:'!puntos'}),true,'A second check-in is consumed but gives no points');
  assert.equal(module.state().ranking[0].balance,10);
  assert.equal(say('comment',{text:'hola'}),false,'Regular comments still reach the voice queue');
  assert.equal(module.state().ranking[0].balance,11);
  assert.equal(say('comment',{text:'otra vez'}),false);
  assert.equal(module.state().ranking[0].balance,11,'Comment cooldown');
  t.mock.timers.tick(60000);
  say('comment',{text:'pasó un minuto'});
  assert.equal(module.state().ranking[0].balance,12);
  say('like',{count:9});
  assert.equal(module.state().ranking[0].balance,12);
  say('like',{count:1});
  assert.equal(module.state().ranking[0].balance,13);
  say('gift',{count:1,diamonds:100,gift:'Rosa',messageId:'gift-1'});
  assert.equal(module.state().ranking[0].balance,113);
  assert.equal(say('gift',{count:1,diamonds:100,gift:'Rosa',messageId:'gift-1'}),false,'Duplicate gift');
  assert.equal(module.state().ranking[0].balance,113);
  say('follow');
  say('follow');
  assert.equal(module.state().ranking[0].balance,138,'Follow counts once');
  for(let i=0;i<6;i++)say('share');
  assert.equal(module.state().ranking[0].balance,188,'Share bonus stops at five per stream');
  for(let i=0;i<4;i++)say('superfan');
  assert.equal(module.state().ranking[0].balance,338,'Super Fan bonus stops at three per stream');
  assert.equal(module.state().participants,1);
  assert.equal(module.state().ranking[0].counters.comments,2);
  assert.equal(module.state().ranking[0].counters.likes,10);
});

test('points respect per-stream caps and reset counters on a new live',t=>{
  const {module}=fixture(t);
  module.save({...defaultPoints,rates:{...defaultPoints.rates,comment:{...defaultPoints.rates.comment,capPerStream:2},like:{...defaultPoints.rates.like,capPerStream:2}}});
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'hola'},'canal');
  t.mock.timers.tick(60000);
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'hola'},'canal');
  t.mock.timers.tick(60000);
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'hola'},'canal');
  assert.equal(module.state().ranking[0].balance,2,'Comment cap stops after two points');
  module.receive({kind:'like',userId:'1',user:'Ana',count:30},'canal');
  assert.equal(module.state().ranking[0].balance,4,'Like cap stops after two points');
  assert.equal(module.beginStream('100'),true);
  assert.equal(module.state().ranking[0].balance,4,'Balances survive a new live by default');
  t.mock.timers.tick(60000);
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'nuevo directo'},'canal');
  assert.equal(module.state().ranking[0].balance,5,'Per-stream caps reset');
});

test('points persist balances after a restart',t=>{
  const dataDir=scratch(t),spoke=[];
  t.mock.timers.enable({apis:['setTimeout','Date'],now:50000});
  const module=createPointsModule({dataDir,changed(){},log(){},speak:(user,text)=>spoke.push({user,text})});
  module.receive({kind:'comment',userId:'1',user:'Ana',avatar:'https://example.com/ana.jpg',text:'!puntos'},'canal');
  module.receive({kind:'gift',userId:'1',user:'Ana',count:2,diamonds:100,gift:'Rosa',messageId:'g1'},'canal');
  module.close();
  const reopened=createPointsModule({dataDir,changed(){},log(){},speak:(user,text)=>spoke.push({user,text})});
  t.after(()=>reopened.close());
  const state=reopened.state();
  assert.equal(state.ranking[0].balance,110);
  assert.equal(state.ranking[0].avatar,'https://example.com/ana.jpg');
  assert.equal(reopened.receive({kind:'gift',userId:'1',user:'Ana',count:2,diamonds:100,gift:'Rosa',messageId:'g1'},'canal'),false,'Seen message IDs survive a restart');
  assert.equal(reopened.state().ranking[0].balance,110);
});

test('points manual adjustments, resets and exports keep the configuration intact',t=>{
  const {module}=fixture(t);
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'!puntos'},'canal');
  module.receive({kind:'comment',userId:'2',user:'Luis',text:'!puntos'},'canal');
  assert.equal(module.adjust({userId:'Ana',delta:50,reason:'Premio'}).balance,60);
  assert.equal(module.adjust({userId:'Ana',delta:-20,reason:'Corrección'}).balance,40);
  assert.equal(module.adjust({userId:'Nuevo',delta:30,reason:'Alta manual'}).balance,30);
  assert.equal(module.state().participants,3);
  module.resetUser('Luis');
  assert.equal(module.state().viewers.find(user=>user.name==='Luis').balance,0);
  module.reset();
  assert.equal(module.state().totalPoints,0);
  assert.equal(module.state().config.checkin.points,10);
  const exported=module.export();
  assert.equal(exported.users.length,3);
  assert.equal(exported.totals.balance,0);
  assert.equal(exported.audit.length,5);
});

test('points can be spent by commands and TTS and report insufficient balance',t=>{
  const {module}=fixture(t);
  module.receive({kind:'gift',userId:'1',user:'Ana',count:1,diamonds:200,gift:'Rosa'},'canal');
  const first=module.spend({kind:'comment',userId:'1',user:'Ana'},50,'Comando !Aatrox');
  assert.equal(first.ok,true);assert.equal(first.balance,150);
  assert.equal(module.state().ranking[0].balance,150);
  assert.equal(module.state().ranking[0].spent,50);
  assert.equal(module.state().banner.kind,'spend');
  const denied=module.spend({kind:'comment',userId:'1',user:'Ana'},500,'Comando caro');
  assert.equal(denied.ok,false);assert.match(denied.message,/350/);
  assert.equal(module.state().ranking[0].balance,150);
  for(let i=0;i<5;i++)assert.equal(module.chargeTts({kind:'comment',userId:'1',user:'Ana'},30).ok,true);
  assert.equal(module.state().ranking[0].balance,0);
  const short=module.chargeTts({kind:'comment',userId:'1',user:'Ana'},30);
  assert.equal(short.ok,false);assert.match(short.message,/30/);
  assert.equal(module.chargeTts({kind:'comment',userId:'2',user:'Luis'},30).ok,false,'Unknown viewers cannot use paid TTS');
  assert.equal(module.chargeTts({kind:'comment',userId:'1',user:'Ana'}).free,true,'A zero cost leaves TTS free');
});

test('points reset balances on a new live only when configured and keep the same room',t=>{
  const {module}=fixture(t);
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'!puntos'},'canal');
  module.save({...defaultPoints,resetOnNewStream:true});
  assert.equal(module.beginStream('200'),true);
  assert.equal(module.state().totalPoints,0);
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'!puntos'},'canal');
  assert.equal(module.state().totalPoints,10);
  assert.equal(module.beginStream('200'),true);
  assert.equal(module.state().totalPoints,10,'Same room does not reset');
  assert.equal(module.beginStream('300'),true);
  assert.equal(module.state().totalPoints,0,'New room resets');
  assert.equal(module.beginStream('bad-room'),false);
});

test('points fall back to the viewer name when the connector has no numeric id',t=>{
  const {module}=fixture(t);
  module.receive({kind:'comment',user:'Ana',text:'!puntos'},'canal');
  assert.equal(module.state().ranking[0].id,'tiktok:name:ana');
  assert.equal(module.state().ranking[0].balance,10);
  module.receive({kind:'comment',user:'Ana',text:'!saldo'},'canal');
  assert.equal(module.state().banner.kind,'balance');
});

test('points accrue on Twitch from chat, bits, subs and follows with platform identities',t=>{
  const replies=[];
  const {module}=fixture(t,100000,{platforms:()=>['tiktok','twitch'],reply:(event,text)=>replies.push({platform:event?.platform,text})});
  const say=(kind,extra={})=>module.receive({kind,platform:'twitch',userId:'9',user:'TwitchAna',...extra},'canal-twitch');
  say('comment',{text:'hola',messageId:'chat-1'});
  assert.equal(module.state().ranking[0].id,'twitch:9');
  assert.equal(module.state().ranking[0].balance,1,'Twitch chat awards comment points');
  say('gift',{bits:100,count:100,gift:'Bits',messageId:'bits-1'});
  assert.equal(module.state().ranking[0].balance,11,'100 bits at 10 bits per point');
  say('sub',{tier:'2000',subKind:'subscribe',messageId:'sub-1'});
  assert.equal(module.state().ranking[0].balance,511,'A tier 2 subscription uses its own rate');
  say('follow',{messageId:'follow-1'});
  assert.equal(module.state().ranking[0].balance,536);
  say('sub',{tier:'1000',subKind:'gift',isGift:true,messageId:'sub-recipient'});
  assert.equal(module.state().ranking[0].balance,536,'Gifted recipients are not paid twice');
  say('sub',{tier:'1000',subKind:'gift',bulk:true,count:2,messageId:'sub-gift-2'});
  assert.equal(module.state().ranking[0].balance,1036,'The gifter earns for both gifted subs');
  assert.equal(module.state().ranking[0].counters.bits,100);
  assert.equal(module.state().ranking[0].counters.subs,3);
  say('comment',{text:'!saldo',messageId:'balance-1'});
  assert.equal(replies.at(-1).platform,'twitch');
  assert.match(replies.at(-1).text,/TwitchAna tiene 1036 puntos/);
  module.chargeCommand({kind:'comment',platform:'twitch',userId:'9',user:'TwitchAna'},9999,'Comando');
  assert.match(replies.at(-1).text,/Te faltan 8963 puntos/);
});

test('points keep TikTok and Twitch separate but combine them when both are active',t=>{
  const {module}=fixture(t,100000,{platforms:()=>['tiktok','twitch']});
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'!puntos'},'canal');
  module.receive({kind:'comment',platform:'twitch',userId:'1',user:'Ana',text:'!puntos'},'canal');
  assert.equal(module.state().source,'both');
  assert.equal(module.state().ranking.length,2);
  assert.equal(module.state().bySource.tiktok.participants,1);
  assert.equal(module.state().bySource.twitch.participants,1);
  assert.deepEqual(module.state().ranking.map(user=>user.id).sort(),['tiktok:1','twitch:1']);
  assert.equal(module.state().totalPoints,20);
});

test('points migrate old viewer ids to the TikTok namespace',t=>{
  const {module,dataDir}=fixture(t);
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'!puntos'},'canal');
  module.close();
  const file=path.join(dataDir,'points.json');
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(data.users[0].id,'tiktok:1');
  data.users[0].id='1';
  delete data.users[0].platform;
  fs.writeFileSync(file,JSON.stringify(data));
  const reopened=createPointsModule({dataDir,changed(){},log(){}});
  t.after(()=>reopened.close());
  assert.equal(reopened.state().viewers[0].id,'tiktok:1');
  assert.equal(reopened.state().viewers[0].balance,10);
});

test('a new Twitch stream resets only Twitch per-stream counters',t=>{
  const {module}=fixture(t,100000,{platforms:()=>['tiktok','twitch']});
  module.receive({kind:'comment',userId:'1',user:'Ana',text:'hola',messageId:'tt-1'},'canal');
  module.receive({kind:'comment',platform:'twitch',userId:'1',user:'Ana',text:'hola',messageId:'tw-1'},'canal-twitch');
  assert.equal(module.beginStream('stream-9','twitch'),true);
  const tiktok=module.state().viewers.find(user=>user.id==='tiktok:1');
  const twitch=module.state().viewers.find(user=>user.id==='twitch:1');
  assert.equal(twitch.stream.comments,0,'The Twitch stream counters reset');
  assert.equal(tiktok.stream.comments,1,'TikTok counters survive');
  t.mock.timers.tick(60000);
  module.receive({kind:'comment',platform:'twitch',userId:'1',user:'Ana',text:'otra',messageId:'tw-2'},'canal-twitch');
  assert.equal(twitch.stream.comments,1);
  assert.equal(module.state().totalPoints,3);
});

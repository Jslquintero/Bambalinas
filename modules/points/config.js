import {validateThemeCSS} from '../../shared/custom-themes.js';
import {validateTextEffect} from '../../shared/text-effects.js';

export const pointsOutputPath='/?points-output=1#tiktok.studio';

export const pointsStyles=[['classic','Clásico'],['medals','Columna con medallas'],['compact','Compacto'],['cards','Tarjetas']];
export const pointsPresets={
  classic:{width:520,fontSize:30,color:'#ffffff'},
  medals:{width:460,fontSize:28,color:'#ffffff',accent:'#c4b5fd',background:'#211d2e',opacity:100,borderOpacity:0,radius:0,showTitle:false,showTotal:false},
  compact:{width:400,fontSize:26,color:'#ffffff',showTitle:true,showTotal:false},
  cards:{width:460,fontSize:28,color:'#ffffff',opacity:0,borderOpacity:0,radius:24,showTitle:true,showTotal:true},
};

export const defaultPointsOverlay={
  enabled:true,title:'TOP PUNTOS',limit:5,width:520,widthMode:'px',widthPercent:50,fontSize:30,background:'#171b24',color:'#ffffff',accent:'#a78bfa',
  opacity:90,borderOpacity:50,radius:20,position:'top-right',showTotal:true,style:'classic',showTitle:true,
  customCss:'',cssEnabled:true,textEffect:'solid',textEffectColor:'#ffffff',textEffectColor2:'#a78bfa',
  textEffectColor3:'#7eeaff',textEffectColor4:'#b7a3ff',textEffectColor5:'#ffd166',
  animateNames:false,pulsePoints:true,flipHorizontal:false,showBanner:true,bannerDuration:6,previewInOutput:false,
};

export const defaultPoints={
  enabled:true,
  checkin:{enabled:true,command:'!puntos',balanceCommand:'!saldo',minutes:10,points:10},
  rates:{
    comment:{enabled:true,points:1,cooldown:60,capPerStream:300},
    like:{enabled:true,every:10,points:1,capPerStream:100},
    follow:{enabled:true,points:25,once:true},
    share:{enabled:true,points:10,capPerStream:5},
    gift:{enabled:true,mode:'diamonds',pointsPerDiamond:1,flatPoints:50},
    superfan:{enabled:true,points:50,capPerStream:3},
    bits:{enabled:true,every:10,points:1,capPerStream:1000},
    sub:{enabled:true,points:250,pointsTier2:500,pointsTier3:1250,capPerStream:0},
  },
  resetOnNewStream:false,
  announce:{checkin:true,balance:false},
  overlay:{...defaultPointsOverlay},
};

export function safeAvatar(value){
  if(typeof value!=='string'||value.length>4096)return '';
  try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}
}

const commandPattern=/^!\S{1,31}$/;

function integer(value,min,max,label){
  if(!Number.isInteger(value)||value<min||value>max)throw new Error('Valor inválido: '+label);
  return value;
}

function boolean(value,label){
  if(typeof value!=='boolean')throw new Error('Estado inválido: '+label);
  return value;
}

function command(value,label){
  if(typeof value!=='string'||!commandPattern.test(value))throw new Error(label+' debe empezar por «!» y no llevar espacios');
  return value;
}

function validateCheckin(input){
  const value={...defaultPoints.checkin,...(input&&typeof input==='object'?input:{})};
  const result={
    enabled:boolean(value.enabled,'puntos por presencia'),
    command:command(value.command,'El comando para reclamar puntos'),
    balanceCommand:command(value.balanceCommand,'El comando de saldo'),
    minutes:integer(value.minutes,1,1440,'minutos entre reclamos'),
    points:integer(value.points,1,10000,'puntos por reclamo'),
  };
  if(new Set([result.command.toLowerCase(),result.balanceCommand.toLowerCase()]).size!==2){
    throw new Error('Los comandos de puntos deben ser distintos');
  }
  return result;
}

function validateRates(input){
  const source=input&&typeof input==='object'?input:{};
  const comment={...defaultPoints.rates.comment,...(source.comment||{})};
  const like={...defaultPoints.rates.like,...(source.like||{})};
  const follow={...defaultPoints.rates.follow,...(source.follow||{})};
  const share={...defaultPoints.rates.share,...(source.share||{})};
  const gift={...defaultPoints.rates.gift,...(source.gift||{})};
  const superfan={...defaultPoints.rates.superfan,...(source.superfan||{})};
  const bits={...defaultPoints.rates.bits,...(source.bits||{})};
  const sub={...defaultPoints.rates.sub,...(source.sub||{})};
  if(!['diamonds','flat'].includes(gift.mode))throw new Error('Modo de puntos por regalo inválido');
  return {
    comment:{enabled:boolean(comment.enabled,'comentarios'),points:integer(comment.points,1,10000,'puntos por comentario'),cooldown:integer(comment.cooldown,0,86400,'espera entre comentarios'),capPerStream:integer(comment.capPerStream,0,1000000,'límite de comentarios')},
    like:{enabled:boolean(like.enabled,'likes'),every:integer(like.every,1,1000,'likes por punto'),points:integer(like.points,1,10000,'puntos por likes'),capPerStream:integer(like.capPerStream,0,1000000,'límite de likes')},
    follow:{enabled:boolean(follow.enabled,'seguidores'),points:integer(follow.points,1,10000,'puntos por seguir'),once:boolean(follow.once,'bonificación única')},
    share:{enabled:boolean(share.enabled,'compartidos'),points:integer(share.points,1,10000,'puntos por compartir'),capPerStream:integer(share.capPerStream,0,1000000,'límite de compartidos')},
    gift:{enabled:boolean(gift.enabled,'regalos'),mode:gift.mode,pointsPerDiamond:integer(gift.pointsPerDiamond,1,1000,'puntos por diamante'),flatPoints:integer(gift.flatPoints,1,1000000,'puntos por regalo')},
    superfan:{enabled:boolean(superfan.enabled,'super fans'),points:integer(superfan.points,1,10000,'puntos por super fan'),capPerStream:integer(superfan.capPerStream,0,1000000,'límite de super fans')},
    bits:{enabled:boolean(bits.enabled,'bits'),every:integer(bits.every,1,10000,'bits por punto'),points:integer(bits.points,1,10000,'puntos por bits'),capPerStream:integer(bits.capPerStream,0,1000000,'límite de bits')},
    sub:{enabled:boolean(sub.enabled,'suscripciones'),points:integer(sub.points,1,10000,'puntos por suscripción'),pointsTier2:integer(sub.pointsTier2,1,10000,'puntos por suscripción T2'),pointsTier3:integer(sub.pointsTier3,1,10000,'puntos por suscripción T3'),capPerStream:integer(sub.capPerStream,0,1000000,'límite de suscripciones')},
  };
}

function validateAnnounce(input){
  const value={...defaultPoints.announce,...(input&&typeof input==='object'?input:{})};
  return {checkin:boolean(value.checkin,'aviso de reclamo de puntos'),balance:boolean(value.balance,'aviso de saldo')};
}

export function validatePointsOverlay(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Configuración del overlay inválida');
  const value={...defaultPointsOverlay,...input},result={};
  if(input.rgbNames===true&&input.textEffect===undefined)value.textEffect='prism';
  for(const key of ['enabled','cssEnabled','showTotal','showTitle','animateNames','pulsePoints','showBanner','flipHorizontal','previewInOutput']){
    result[key]=boolean(value[key],key);
  }
  if(!pointsStyles.some(([id])=>id===value.style))throw new Error('Estilo inválido');
  result.style=value.style;
  if(!['px','percent'].includes(value.widthMode))throw new Error('Unidad de ancho inválida');
  result.widthMode=value.widthMode;
  result.customCss=validateThemeCSS(value.customCss);
  if(typeof value.title!=='string'||!value.title.trim()||value.title.length>80)throw new Error('Escribe un título de hasta 80 caracteres');
  result.title=value.title;
  if(value.widthMode==='percent'&&(!Number.isInteger(value.widthPercent)||value.widthPercent<10||value.widthPercent>100))throw new Error('Valor inválido: widthPercent');
  result.widthPercent=Number.isInteger(value.widthPercent)&&value.widthPercent>=10&&value.widthPercent<=100?value.widthPercent:50;
  for(const [key,min,max] of [['limit',1,20],['width',280,1600],['fontSize',16,96],['opacity',0,100],['borderOpacity',0,100],['radius',0,80],['bannerDuration',2,30]]){
    result[key]=integer(value[key],min,max,key);
  }
  for(const key of ['background','color','accent']){
    if(typeof value[key]!=='string'||!/^#[a-f0-9]{6}$/i.test(value[key]))throw new Error('Color inválido');
    result[key]=value[key];
  }
  Object.assign(result,validateTextEffect(value,defaultPointsOverlay));
  if(!['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right'].includes(value.position))throw new Error('Posición inválida');
  result.position=value.position;
  return result;
}

export function validatePoints(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Configuración inválida');
  const value={...defaultPoints,...input};
  const result={
    enabled:boolean(value.enabled,'puntos'),
    checkin:validateCheckin(input.checkin),
    rates:validateRates(input.rates),
    resetOnNewStream:boolean(value.resetOnNewStream,'reinicio por directo'),
    announce:validateAnnounce(input.announce),
    overlay:validatePointsOverlay(input.overlay??defaultPointsOverlay),
  };
  return result;
}

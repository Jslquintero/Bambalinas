import {validateThemeCSS} from '../../shared/custom-themes.js';
import {validateTextEffect} from '../../shared/text-effects.js';
export const defaultAuction = {enabled:true,title:'SUBASTA EN VIVO',itemTitle:'Lote sorpresa',limit:5,duration:120,width:560,widthMode:'px',widthPercent:50,fontSize:30,background:'#16121f',color:'#ffffff',accent:'#ffb020',opacity:90,borderOpacity:55,radius:20,position:'top-right',showTitle:true,showItem:true,showTimer:true,showTotal:true,showRanking:true,style:'classic',customCss:'',cssEnabled:true,textEffect:'solid',textEffectColor:'#ffffff',textEffectColor2:'#ffb020',textEffectColor3:'#7eeaff',textEffectColor4:'#b7a3ff',textEffectColor5:'#ffd166',pulseLeader:true,flipHorizontal:false,previewInOutput:false,bitsValue:2};
export const auctionStyles=[['classic','Clásico'],['spotlight','Foco'],['compact','Compacto']];
export const auctionPresets={classic:{width:560,fontSize:30,color:'#ffffff'},spotlight:{width:520,fontSize:32,color:'#ffffff',accent:'#ffb020',background:'#120f1c',opacity:100,borderOpacity:0,radius:24,showRanking:true},compact:{width:380,fontSize:26,color:'#ffffff',showRanking:false,showTotal:false}};
export const auctionOutputPath='/?auction-output=1#tiktok.studio';
export function safeAvatar(value){
  if(typeof value!=='string'||value.length>4096)return '';
  try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
export function validateAuction(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Configuración inválida');
  const value={...defaultAuction,...input},result={};
  if(input.rgbNames===true&&input.textEffect===undefined)value.textEffect='prism';
  for(const key of ['enabled','cssEnabled','showTitle','showItem','showTimer','showTotal','showRanking','pulseLeader','flipHorizontal','previewInOutput']){if(typeof value[key]!=='boolean')throw new Error('Estado inválido');result[key]=value[key];}
  if(!auctionStyles.some(([id])=>id===value.style))throw new Error('Estilo inválido');result.style=value.style;
  if(!['px','percent'].includes(value.widthMode))throw new Error('Unidad de ancho inválida');result.widthMode=value.widthMode;
  result.customCss=validateThemeCSS(value.customCss);
  for(const [key,label,max] of [['title','título',80],['itemTitle','título del lote',80]]){if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>max)throw new Error(`Escribe un ${label} de hasta ${max} caracteres`);result[key]=value[key];}
  if(value.widthMode==='percent'&&(!Number.isInteger(value.widthPercent)||value.widthPercent<10||value.widthPercent>100))throw new Error('Valor inválido: widthPercent');
  result.widthPercent=Number.isInteger(value.widthPercent)&&value.widthPercent>=10&&value.widthPercent<=100?value.widthPercent:50;
  for(const [key,min,max] of [['limit',1,10],['duration',0,7200],['width',280,1600],['fontSize',16,96],['opacity',0,100],['borderOpacity',0,100],['radius',0,80]]){if(!Number.isInteger(value[key])||value[key]<min||value[key]>max)throw new Error('Valor inválido: '+key);result[key]=value[key];}
  if(typeof value.bitsValue!=='number'||!Number.isFinite(value.bitsValue)||value.bitsValue<0.1||value.bitsValue>100)throw new Error('El valor de 1 bit debe estar entre 0.1 y 100 diamantes');
  result.bitsValue=Math.round(value.bitsValue*100)/100;
  for(const key of ['background','color','accent']){if(!/^#[a-f0-9]{6}$/i.test(value[key]))throw new Error('Color inválido');result[key]=value[key];}
  Object.assign(result,validateTextEffect(value,defaultAuction));
  if(!['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right'].includes(value.position))throw new Error('Posición inválida');result.position=value.position;
  return result;
}

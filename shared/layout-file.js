import { validateLayout } from './layout.js';

export function parseLayoutFile(text) {
  const input=JSON.parse(text.replace(/^\uFEFF/,''));
  if(input?.type==='live-studio-layout'){
    if(input.version!==1)throw new Error('Versión de archivo no compatible');
    const document = validateLayout(input.document);
    const result = {name:typeof input.name==='string'?input.name.trim().slice(0,80):'',document};
    if (input.backgroundData !== undefined) {
      if (!layoutBackgroundAsset(document) || typeof input.backgroundData !== 'string') throw new Error('Archivo de fondo inválido');
      result.backgroundData = input.backgroundData;
    }
    return result;
  }
  return {name:'',document:validateLayout(input)};
}
export function layoutBackgroundAsset(document) {
  return document.backgroundVideo || (document.backgroundImage?.startsWith('/notification-assets/') ? document.backgroundImage : '');
}

export function serializeLayoutFile(name,document,backgroundData) {
  return JSON.stringify({type:'live-studio-layout',version:1,name,document:validateLayout(document),backgroundData},null,2);
}

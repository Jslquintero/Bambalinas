import { validateLayout, layoutAssetImagePattern } from './layout.js';

export const maxLayoutFileBytes = 100 * 1024 * 1024;
const maxLayoutAssetDataLength = Math.ceil(20 * 1024 * 1024 / 3) * 4 + 64;
const imageAssetDataPattern = /^data:image\/(png|gif|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function layoutImageAssets(document) {
  return [...new Set(document.elements.filter(element => element.kind === 'image').map(element => element.image))];
}

function validateImageAssets(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Archivo de imágenes inválido');
  const assets = {};
  for (const [url, data] of Object.entries(value)) {
    if (!layoutAssetImagePattern.test(url) || typeof data !== 'string' || data.length > maxLayoutAssetDataLength || !imageAssetDataPattern.test(data)) throw new Error('Archivo de imágenes inválido');
    assets[url] = data;
  }
  return assets;
}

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
    if (input.imageAssets !== undefined) {
      const assets = validateImageAssets(input.imageAssets);
      const required = layoutImageAssets(document);
      for (const url of required) if (!Object.hasOwn(assets, url)) throw new Error('Falta una imagen del layout en el archivo.');
      if (required.length) result.imageAssets = Object.fromEntries(required.map(url => [url, assets[url]]));
    } else if (layoutImageAssets(document).length) throw new Error('Falta una imagen del layout en el archivo.');
    return result;
  }
  const document=validateLayout(input);
  if(layoutImageAssets(document).length)throw new Error('Falta una imagen del layout en el archivo.');
  return {name:'',document};
}
export function layoutBackgroundAsset(document) {
  return document.backgroundVideo || (document.backgroundImage?.startsWith('/notification-assets/') ? document.backgroundImage : '');
}

export function serializeLayoutFile(name,document,backgroundData,imageAssets) {
  const extras = {};
  if (backgroundData !== undefined) extras.backgroundData = backgroundData;
  if (imageAssets && Object.keys(imageAssets).length) extras.imageAssets = imageAssets;
  return JSON.stringify({type:'live-studio-layout',version:1,name,document:validateLayout(document),...extras},null,2);
}

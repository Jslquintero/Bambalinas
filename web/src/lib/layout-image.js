import { maxBackgroundImageLength, maxIconImageLength } from '../../../shared/layout';

export const maxLayoutAssetBytes = 20 * 1024 * 1024;
const imageElementMimes = ['image/gif','image/png','image/jpeg','image/webp'];

function imageMime(file) {
  if (imageElementMimes.includes(file.type)) return file.type;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  return {gif:'image/gif',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'}[extension] || '';
}

function imageDimensions(file) {
  const url=URL.createObjectURL(file);
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>{URL.revokeObjectURL(url);resolve({width:image.naturalWidth,height:image.naturalHeight});};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('No se pudo abrir esa imagen.'));};
    image.src=url;
  });
}

export async function prepareImageElement(file, api) {
  const mime=imageMime(file);
  if (!mime) throw new Error('Elige un GIF, PNG, JPG o WebP.');
  if (file.size > maxLayoutAssetBytes) throw new Error('La imagen supera 20 MB.');
  const [dimensions,data]=await Promise.all([imageDimensions(file),readMediaData(file.slice(0,file.size,mime))]);
  if (!dimensions.width || !dimensions.height) throw new Error('No se pudo leer el tamaño de la imagen.');
  const result=await api('notifications/upload',{kind:'image',data},{throwOnError:true});
  if (!result?.image) throw new Error('No se pudo guardar la imagen.');
  return {image:result.image,...dimensions};
}

export async function readBackgroundImage(file, {maxSize=2048,maxLength=maxBackgroundImageLength}={}) {
  if (file.size > 10 * 1024 * 1024) throw new Error('La imagen debe pesar menos de 10 MB.');
  const url=URL.createObjectURL(file);
  try {
    const image=new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('No se pudo abrir esa imagen.'));image.src=url;});
    const scale=Math.min(1,maxSize/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const context=canvas.getContext('2d');
    if(!context)throw new Error('No se pudo preparar la imagen.');
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/webp',.85);
    if(data.length>maxLength)throw new Error('La imagen sigue siendo demasiado grande. Prueba una de menor resolución.');
    return data;
  } finally { URL.revokeObjectURL(url); }
}
export const readIconImage = file => readBackgroundImage(file,{maxSize:256,maxLength:maxIconImageLength});

export function readMediaData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export async function prepareBackground(file, api) {
  const video = file.type.startsWith('video/') || /\.(mp4|webm)$/i.test(file.name);
  const gif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
  if (!video && !gif) return {backgroundImage: await readBackgroundImage(file), backgroundVideo:'', backgroundMode:'image'};
  const limit = video ? 30 : 10;
  if (file.size > limit * 1024 * 1024) throw new Error('El archivo supera ' + limit + ' MB.');
  const mime = video ? (file.type || (/\.webm$/i.test(file.name) ? 'video/webm' : 'video/mp4')) : 'image/gif';
  const kind = video ? 'video' : 'image';
  const data = await readMediaData(file.slice(0, file.size, mime));
  const result = await api('notifications/upload', {kind, data}, {throwOnError:true});
  if (!result?.[kind]) throw new Error('No se pudo guardar el fondo.');
  return video
    ? {backgroundVideo:result.video, backgroundImage:'', backgroundMode:'video'}
    : {backgroundImage:result.image, backgroundVideo:'', backgroundMode:'image'};
}

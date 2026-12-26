import { validateTextEffect } from '../../shared/text-effects.js';
import { validateThemeCSS } from '../../shared/custom-themes.js';

export const platformNames = { tiktok: 'TikTok', twitch: 'Twitch' };
// Cada alerta declara de qué plataformas puede recibir eventos. Las alertas
// compartidas usan el mismo diseño y su texto puede variar por plataforma.
export const eventNames = { follow: 'Nuevo seguidor', gift: 'Regalo', share: 'Compartido', sub: 'Suscripción', join: 'Nueva entrada', chest: 'Cofre' };
export const eventPlatforms = {
  follow: ['tiktok', 'twitch'],
  gift: ['tiktok', 'twitch'],
  share: ['tiktok'],
  sub: ['tiktok', 'twitch'],
  join: ['tiktok'],
  chest: ['tiktok'],
};
export const notificationAnimations = { none:'Sin animación', slide:'Deslizar desde abajo', 'slide-down':'Deslizar desde arriba', 'slide-left':'Entrar desde la izquierda', 'slide-right':'Entrar desde la derecha', fade:'Desvanecer', zoom:'Zoom', bounce:'Rebote', flip:'Giro', roll:'Rodar', pop:'Aparecer con impulso' };
const localMedia = {
  image: /^\/notification-assets\/[a-f0-9]{64}\.(png|gif|jpg|webp)$/,
  video: /^\/notification-assets\/[a-f0-9]{64}\.(mp4|webm)$/,
  audio: /^\/notification-assets\/[a-f0-9]{64}\.(mp3|wav|ogg)$/,
};
export function isLocalNotificationAsset(kind, path) {
  return typeof path === 'string' && localMedia[kind].test(path);
}
export const designExtras = { layout: 'left', imageSize: 96, imageRadius: 0, imageFit: 'contain', width: 680, padding: 24, backgroundOpacity: 100, borderOpacity:100, animationSpeed:500, borderWidth: 2, shadow: true, textShadow: false, textEffect: 'solid', textEffectColor: '#ffffff', textEffectColor2: '#b9f678', textEffectColor3: '#7eeaff', textEffectColor4: '#b7a3ff', textEffectColor5: '#ffd166', fontFamily: 'sans', textAlign: 'left', fontWeight: '700', customCss: '', cssEnabled: true, nameColorTiktok: '#fe2c55', nameColorTwitch: '#9146ff' };
export const defaultAlertAudio = {
  follow: { audio: '/notification-assets/f7e9b490992f1bae23ea8b03c22895eae704f7dee6678fa9481a6710187c251f.mp3', audioName: 'alerta_1_seguidor.mp3', audioDuration: 4.8 },
  gift: { audio: '/notification-assets/3857d3f78a157b396a9e0e4cbc405adcca355dbeb1a57293127f0870a0551c94.mp3', audioName: 'alerta_2_regalo.mp3', audioDuration: 3.448 },
  share: { audio: '/notification-assets/af834a0c61249a65400447567dc5606ecbf19b1a4b9f308bc22ac3e755627afb.mp3', audioName: 'alerta_3_compartido.mp3', audioDuration: 3.631 },
  sub: { audio: '/notification-assets/1b8dd7e6c4ba215832ae15ae38944440fccdc463c85a1baabc92f4f633a91ff1.mp3', audioName: 'alerta_4_super_fan.mp3', audioDuration: 3.37 },
  // Sonido histórico de Super Fan: se conserva para migrar configuraciones v2.
  superfan: { audio: '/notification-assets/1b8dd7e6c4ba215832ae15ae38944440fccdc463c85a1baabc92f4f633a91ff1.mp3', audioName: 'alerta_4_super_fan.mp3', audioDuration: 3.37 },
};
export const defaultAlertImages = {
  follow: { image: '/notification-assets/0535d7a26c5a82d3c465e70643280349fb80a71710f6c7e6fdad90e868d51420.webp', imageName: 'alerta_1_seguidor.webp' },
  gift: { image: '/notification-assets/ed22d120a7725079186076941f17ddc325b970fc08373485e2603401318f9579.webp', imageName: 'alerta_2_regalo.webp' },
  share: { image: '/notification-assets/e7b3b56f551ef3d2f43a4e7652f4c80c8920c88107ab83b08ce9f2dd8c72393a.webp', imageName: 'alerta_3_compartido.webp' },
  sub: { image: '/notification-assets/79fba8598f9ad8eaa8b0eba2d3af7ea0cd4dfe908a2fabcfdbe6ae018ffe53dc.webp', imageName: 'alerta_4_super_fan.webp' },
};
export const defaultNotifications = {
  ...designExtras,
  schemaVersion: 3, enabled: true, duration: 6, position: 'top-center', animation: 'slide',
  background: '#191a1e', color: '#ffffff', accent: '#b9f678', fontSize: 28, radius: 18,
  events: {
    follow: { enabled: true, title: '¡Gracias por seguirme!', message: '{usuario} se une a la comunidad.', sources: ['tiktok', 'twitch'], copy: null },
    gift: { enabled: true, title: '¡Gracias por tu regalo!', message: '{usuario} envió {cantidad} × {regalo}.', sources: ['tiktok', 'twitch'], copy: { twitch: { title: '¡Gracias por los bits!', message: '{usuario} envió {bits} bits.' } }, minBits: 0 },
    share: { enabled: true, title: '¡Gracias por compartir!', message: '{usuario} compartió el directo.', sources: ['tiktok'], copy: null },
    sub: { enabled: true, title: '¡Nueva suscripción!', message: '{usuario} se suscribió al canal.', sources: ['tiktok', 'twitch'], copy: { tiktok: { title: '¡Nuevo Super Fan!', message: '¡Gracias, {usuario}, por convertirte en Super Fan!' } } },
    join: { enabled: false, title: '¡Bienvenido al directo!', message: '{usuario} acaba de entrar.', sources: ['tiktok'], copy: null },
    chest: { enabled: false, title: '¡Cofre en el directo!', message: '{usuario} abrió un cofre.', sources: ['tiktok'], copy: null },
  },
};
for (const [type,event] of Object.entries(defaultNotifications.events)) { event.image = ''; event.appearance = null; event.volume = 80; event.imageName = ''; event.audioStart = 0; event.audioEnd = 0; Object.assign(event, defaultAlertImages[type] || {}); Object.assign(event, defaultAlertAudio[type] || { audio: '', audioName: '', audioDuration: 0 }); }
for(const event of Object.values(defaultNotifications.events)){event.video='';event.videoName='';event.videoStart=0;event.videoEnd=6;event.videoDuration=6;event.videoMuted=true;}
export function notificationDesign(config, type) {
  const merged = { ...designExtras, ...config, ...config.events?.[type]?.appearance };
  return Object.fromEntries([...Object.keys(designExtras),'duration','position','animation','background','color','accent','fontSize','radius'].map(key => [key,merged[key]]));
}
// Devuelve el texto que se usa para una plataforma concreta. Si la alerta no
// define un texto propio para esa plataforma, se usa el texto común.
export function notificationCopy(event, platform) {
  const copy = platform && event?.copy?.[platform];
  return { title: copy?.title ?? event?.title ?? '', message: copy?.message ?? event?.message ?? '' };
}
function normalizeSources(type, sources) {
  const allowed = eventPlatforms[type];
  if (sources == null) return [...allowed];
  if (!Array.isArray(sources) || !sources.length || new Set(sources).size !== sources.length || sources.some(platform => !allowed.includes(platform))) throw new Error('Plataformas de ' + eventNames[type] + ' inválidas');
  return allowed.filter(platform => sources.includes(platform));
}
function normalizeCopy(type, value, sources) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Texto por plataforma inválido en ' + eventNames[type]);
  const copy = {};
  for (const [platform, text] of Object.entries(value)) {
    if (!sources.includes(platform)) continue;
    if (!text || typeof text.title !== 'string' || !text.title.trim() || text.title.length > 100 || typeof text.message !== 'string' || text.message.length > 300) throw new Error('Revisa el texto de ' + eventNames[type] + ' en ' + (platformNames[platform] || platform));
    copy[platform] = { title: text.title, message: text.message };
  }
  return Object.keys(copy).length ? copy : null;
}
// Copia el texto del antiguo evento Super Fan como variante de TikTok de la
// alerta unificada de suscripción.
function migrateSuperfan(merged, value) {
  const legacy = value?.events?.superfan;
  if (!legacy) return;
  const event = merged.events.sub;
  const current = event.copy?.tiktok;
  event.copy = {
    ...(event.copy || {}),
    tiktok: {
      title: typeof legacy.title === 'string' && legacy.title.trim() ? legacy.title : current?.title || defaultNotifications.events.sub.copy.tiktok.title,
      message: typeof legacy.message === 'string' ? legacy.message : current?.message || defaultNotifications.events.sub.copy.tiktok.message,
    },
  };
  if (!event.image && legacy.image) { event.image = legacy.image; event.imageName = legacy.imageName || ''; }
  // En v2 la suscripción no tenía sonido propio; el de Super Fan sí podía ser personalizado.
  if (legacy.audio && !value?.events?.sub?.audio) { event.audio = legacy.audio; event.audioName = legacy.audioName || ''; event.audioDuration = legacy.audioDuration || 0; }
  if (!event.video && legacy.video) { event.video = legacy.video; event.videoName = legacy.videoName || ''; }
  if (event.appearance == null && legacy.appearance) event.appearance = { ...legacy.appearance };
}
function migrateNameColor(target) {
  if (target.nameColor == null) return;
  if (target.nameColorTiktok == null) target.nameColorTiktok = target.nameColor;
  if (target.nameColorTwitch == null) target.nameColorTwitch = target.nameColor;
  delete target.nameColor;
}
export function migrateNotifications(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Configuración local inválida');
  const legacy = { ...value };
  // Se migra antes de mezclar los valores por defecto para no ocultar el color antiguo.
  migrateNameColor(legacy);
  const previousVersion=Number(legacy.schemaVersion)||1,merged={...defaultNotifications,...legacy,schemaVersion:3,events:{}};
  for(const type of Object.keys(eventNames)){
    merged.events[type]={...defaultNotifications.events[type],...value?.events?.[type]};
    const event = merged.events[type];
    event.sources = normalizeSources(type, event.sources);
    if(previousVersion<2&&!event.audio)Object.assign(event,defaultAlertAudio[type]);
    for (const kind of ['image', 'video']) {
      if (/^https?:\/\//i.test(event[kind])) {
        event[kind] = '';
        event[kind + 'Name'] = '';
      }
    }
    // Older configurations displayed the video when both visual assets were present.
    if (event.video) {
      event.image = '';
      event.imageName = '';
    }
    if (event.appearance) {
      const appearance = { ...event.appearance };
      migrateNameColor(appearance);
      event.appearance = { ...notificationDesign(merged,type), ...appearance };
    }
  }
  if (previousVersion < 3) {
    migrateSuperfan(merged, value);
    // La antigua alerta Super Fan estaba activa por defecto y la suscripción
    // desactivada; al unificarlas, la alerta sigue activa si cualquiera lo estaba.
    if (value?.events?.superfan) merged.events.sub.enabled = Boolean(value.events.superfan.enabled || value.events.sub?.enabled);
  }
  if (merged.events.sub.copy) merged.events.sub.copy = normalizeCopy('sub', merged.events.sub.copy, merged.events.sub.sources);
  return validateNotifications(merged);
}
export function validateNotifications(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Configuración de notificaciones inválida');
  const result = validateDesign(value);
  if (typeof value.enabled !== 'boolean') throw new Error('Estado de notificaciones inválido');
  result.enabled = value.enabled;
  result.schemaVersion = 3;
  result.events = {};
  for (const type of Object.keys(eventNames)) {
    const event = value.events?.[type];
    if (!event || typeof event.enabled !== 'boolean' || typeof event.title !== 'string' || !event.title.trim() || event.title.length > 100 || typeof event.message !== 'string' || event.message.length > 300) throw new Error('Revisa los textos de ' + eventNames[type]);
    const sources = normalizeSources(type, event.sources);
    const copy = normalizeCopy(type, event.copy, sources);
    const image = event.image ?? '';
    if (typeof image !== 'string' || (image && !isLocalNotificationAsset('image', image))) throw new Error('Imagen de alerta inválida');
    const audio = event.audio ?? '', volume = event.volume ?? 80;
    if (typeof audio !== 'string' || (audio && !isLocalNotificationAsset('audio', audio))) throw new Error('Audio de alerta inválido');
    if (!Number.isFinite(volume) || volume<0 || volume>100) throw new Error('Volumen inválido');
    const audioStart = event.audioStart ?? 0, audioEnd = event.audioEnd ?? 0, audioDuration = event.audioDuration ?? 0;
    if (![audioStart, audioEnd, audioDuration].every(Number.isFinite) || [audioStart, audioEnd, audioDuration].some(value => value < 0 || value > 86400)) throw new Error('Recorte de audio inválido');
    if (audioEnd > 0 && audioEnd <= audioStart) throw new Error('El fin del audio debe ser posterior al inicio');
    if (audioDuration > 0 && audioEnd > audioDuration + .001) throw new Error('El fin del audio supera la duración del archivo');
    if (audioDuration > 0 && audioStart >= audioDuration) throw new Error('El inicio del audio supera la duración del archivo');
    if (audioEnd > 0 && audioEnd - audioStart > 30.001) throw new Error('Elige un fragmento de audio de hasta 30 segundos');
    const imageName = event.imageName ?? '', audioName = event.audioName ?? '';
    if ([imageName,audioName].some(name=>typeof name!=='string'||name.length>180)) throw new Error('Nombre de archivo inválido');
    result.events[type] = { enabled: event.enabled, title: event.title, message: event.message, sources, copy, image, audio, volume, imageName, audioName, audioStart, audioEnd, audioDuration, appearance: event.appearance == null ? null : validateDesign(event.appearance) };
    if (type === 'gift') {
      const minBits = event.minBits ?? 0;
      if (!Number.isInteger(minBits) || minBits < 0 || minBits > 1000000) throw new Error('El mínimo de bits debe estar entre 0 y 1000000');
      result.events[type].minBits = minBits;
    }
    const video=event.video??'',videoName=event.videoName??'',videoStart=event.videoStart??0,videoEnd=event.videoEnd??6,videoDuration=event.videoDuration??6,videoMuted=event.videoMuted??true;
    if(typeof video!=='string'||(video&&!isLocalNotificationAsset('video', video)))throw new Error('Video inválido');
    if (video && image) throw new Error('Elige una imagen o un video para ' + eventNames[type]);
    if(typeof videoName!=='string'||videoName.length>180||typeof videoMuted!=='boolean')throw new Error('Opciones de video inválidas');
    if(![videoStart,videoEnd,videoDuration].every(Number.isFinite)||videoStart<0||videoEnd<=videoStart||videoEnd-videoStart>30.001||videoEnd>videoDuration||videoDuration>86400)throw new Error('Elige un fragmento de video de hasta 30 segundos dentro del archivo');
    Object.assign(result.events[type],{video,videoName,videoStart,videoEnd,videoDuration,videoMuted});
  }
  return result;
}
function validateDesign(input) {
  const value = { ...designExtras, ...input }, result = {};
  for (const [key, min, max] of [['duration',2,30],['fontSize',16,96],['radius',0,80],['imageSize',32,400],['imageRadius',0,200],['width',200,1200],['padding',0,80],['backgroundOpacity',0,100],['borderOpacity',0,100],['animationSpeed',100,2000],['borderWidth',0,12]]) {
    if (!Number.isFinite(value[key]) || value[key] < min || value[key] > max) throw new Error('Valor inválido: ' + key);
    result[key] = value[key];
  }
  for (const key of ['background','color','accent','nameColorTiktok','nameColorTwitch']) {
    if (typeof value[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(value[key])) throw new Error('Color inválido');
    result[key] = value[key];
  }
  for (const [key, options] of [['position',['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right']],['animation',Object.keys(notificationAnimations)],['layout',['left','right','top','bottom','image-only']],['imageFit',['contain','cover']],['textAlign',['left','center','right']],['fontWeight',['400','600','700','900']]]) {
    if (!options.includes(value[key])) throw new Error('Opción inválida: ' + key);
    result[key] = value[key];
  }
  if(!['sans','serif','mono','arial','georgia','verdana','trebuchet','impact','courier'].includes(value.fontFamily)&&!/^google:[a-f0-9]{24}$/.test(value.fontFamily))throw new Error('Fuente inválida');
  result.fontFamily=value.fontFamily;
  if (typeof value.shadow !== 'boolean') throw new Error('Sombra inválida');
  result.shadow = value.shadow;
  if (typeof value.textShadow !== 'boolean') throw new Error('Sombra del texto inválida');
  result.textShadow = value.textShadow;
  if (typeof value.cssEnabled !== 'boolean') throw new Error('Estado del CSS personalizado inválido');
  result.cssEnabled = value.cssEnabled;
  result.customCss = value.customCss ? validateThemeCSS(value.customCss, { maxLength: 20000 }) : '';
  Object.assign(result, validateTextEffect(value, designExtras));
  return result;
}
const notificationTokens = /\{(usuario|regalo|cantidad|bits|tier|plataforma)\}/g;
function notificationValues(data = {}) {
  return {
    usuario: String(data.user || 'Tu comunidad').slice(0,80),
    regalo: String(data.gift || 'Rosa').slice(0,80),
    cantidad: String(data.count || 1).slice(0,8),
    bits: String(data.bits ?? data.count ?? 0).slice(0,12),
    tier: String(data.tier || 1).slice(0,4),
    plataforma: platformNames[data.platform] || platformNames.tiktok,
  };
}
export function notificationText(template, data = {}) {
  const values = notificationValues(data);
  return String(template ?? '').replace(notificationTokens, (_, key) => values[key]);
}
// Trocea el texto para poder colorear solo el nombre del viewer sin insertar HTML.
export function notificationTextParts(template, data = {}) {
  const source = String(template ?? ''), values = notificationValues(data), parts = [];
  let end = 0;
  for (const match of source.matchAll(notificationTokens)) {
    if (match.index > end) parts.push({ text: source.slice(end, match.index), name: false });
    parts.push({ text: values[match[1]], name: match[1] === 'usuario' });
    end = match.index + match[0].length;
  }
  if (end < source.length) parts.push({ text: source.slice(end), name: false });
  return parts;
}
export const notificationOutputPath = '/?notifications-output=1#tiktok.studio';

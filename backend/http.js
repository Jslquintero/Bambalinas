import { networkInterfaces } from 'node:os';
import dgram from 'node:dgram';
import http from 'node:http';
import { routes, rankCardOutputPath, songOutputPath, viewForPath } from '../shared/routes.js';
import { layoutOutputId } from '../shared/layout-url.js';
import { introOutroOutputMatch } from '../shared/intro-outro-url.js';
import { censorOutputMatch } from '../shared/censor-url.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

const mimeTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const outputTools = new Set(['ads', 'riot', 'spotify', 'likes', 'gifters', 'auction', 'points', 'wheel', 'giveaway', 'quiz', 'notifications', 'activity', 'chat', 'commands', 'layout', 'introOutro', 'censor', 'social', 'banners', 'viewerCounter']);
const outputStreamLifetime = 3000;
const widgetNames = { ads: 'Cola de anuncios', riot: 'Tarjeta de rango', layout: 'Escenas', introOutro: 'Intro, Outro y BRB', censor: 'Censura rápida', banners: 'Anuncios rotativos', notifications: 'Notificaciones', activity: 'Chat y eventos', chat: 'Chat flotante', likes: 'Top likes', gifters: 'Top gifters', auction: 'Subasta', points: 'Puntos del canal', wheel: 'Rueda de desafíos', giveaway: 'Sorteo', quiz: 'Quiz del chat', social: 'Redes sociales', commands: 'Comandos de chat', 'commands-list': 'Lista de comandos', spotify: 'Canción actual', viewerCounter: 'Contador de espectadores' };
const directory = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Widgets · Bambalinas</title><style>body{font:1rem/1.5 system-ui;background:#17191c;color:#f4f5f6;max-width:44rem;margin:8vh auto;padding:0 1rem}ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:.6rem;list-style:none;padding:0}a{display:block;padding:.8rem 1rem;background:#282c30;color:#d5efbd;border-radius:.6rem}a:hover,a:focus-visible{background:#384135}</style>
<h1>Widgets de Bambalinas</h1><p>Abre un widget o copia su enlace para usarlo en TikTok LIVE Studio.</p><ul>${Object.entries(widgetNames).map(([id, name]) => {
  const path = id === 'riot' ? rankCardOutputPath : id === 'spotify' ? songOutputPath : id === 'layout' ? '/output/layout' : id === 'introOutro' ? '/output/intro-outro' : id === 'censor' ? '/output/censor' : (id.startsWith('commands') ? '/commands' : '/') + '?' + id + '-output=1';
  return '<li><a href="' + path + '#tiktok.studio">' + name + '</a></li>';
}).join('')}</ul></html>`;

export function createDashboardServer(center, profiles) {
  let token = randomBytes(32).toString('hex');
  const addresses = () => Object.values(networkInterfaces()).flat().filter(item =>
    item?.family === 'IPv4' && !item.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(item.address)
  ).map(item => item.address);
  let sharedAddress = '';
  let listener;
  let sharingBusy = false;
  async function preferredAddress() {
    const candidates = addresses();
    if (!candidates.length) throw new Error('Conecta el equipo a una red Wi-Fi o Ethernet.');
    if (candidates.length === 1) return candidates[0];
    const socket = dgram.createSocket('udp4');
    try {
      // Consult the OS route without sending a packet.
      const routed = await new Promise(resolve => {
        socket.once('error', () => resolve(null));
        socket.connect(9, '192.0.2.1', () => resolve(socket.address().address));
      });
      return candidates.includes(routed) ? routed : candidates[0];
    } finally { socket.close(); }
  }
  async function stopSharing() {
    if (!listener) return;
    sharedAddress = '';
    const closed = new Promise(resolve => listener.close(resolve));
    listener.closeAllConnections();
    await closed;
    listener = null;
  }
  const clients = new Map();
  const outputSeen = new Map();
  const outputState = new Map();
  const outputUsageWindow = outputStreamLifetime + 1000;
  const outputConnected = output => [...clients.values()].includes(output) || Date.now() - (outputSeen.get(output) || 0) < outputUsageWindow;
  const connectedOutputs = () => Object.fromEntries([...outputTools].map(id => [id, outputConnected(id)]));
  const commands = new Set();
  let publishTimer;
  let transition;
  let activeProfileId = profiles?.state().activeId;
  const snapshot = () => ({ ...center.snapshot(), token, adsOutputConnected: outputConnected('ads'), outputsConnected: connectedOutputs(), network: { address: sharedAddress, port: server.address()?.port }, ...(profiles && { profiles: { ...profiles.state(), activeId: activeProfileId } }) });
  const outputPayload = output => ({ tools: { [output]: center.tools[output].output?.() ?? center.tools[output].state() } });
  const eventData = output => `data: ${JSON.stringify(output ? outputPayload(output) : snapshot())}\n\n`;
  const publish = () => {
    if (publishTimer) return;
    publishTimer = setTimeout(() => {
      publishTimer = null;
      if (!clients.size) return;
      const messages = new Map();
      // Slow tabs receive the latest state on the next update, without buffering
      // every download-progress event or dropping large catalog snapshots.
      for (const [client, output] of clients) {
        if (client.writableNeedDrain || client.destroyed || client.writableEnded) continue;
        if (!messages.has(output)) messages.set(output, eventData(output));
        client.write(messages.get(output));
      }
    }, 30);
  };
  const syncOutputs = () => {
    let changed = false;
    for (const output of outputTools) {
      const connected = outputConnected(output);
      if ((outputState.get(output) || false) !== connected) {
        outputState.set(output, connected);
        changed = true;
      }
    }
    if (changed) publish();
  };
  const touchOutput = output => {
    outputSeen.set(output, Date.now());
    syncOutputs();
  };
  center.on('state', publish);
  async function activateProfile(id) {
    if (id === profiles.state().activeId) return;
    await Promise.allSettled(commands);
    const next = profiles.open(id);
    try {
      profiles.activate(id);
    } catch (error) {
      await next.close();
      throw error;
    }
    const previous = center;
    previous.off('state', publish);
    await previous.close().catch(error => next.log(error.message));
    next.enableHotkeys();
    center = next;
    activeProfileId = id;
    token = randomBytes(32).toString('hex');
    center.on('state', publish);
    publish();
  }
  async function deleteProfile(id) {
    if (id === activeProfileId && id !== 'default') await activateProfile('default');
    profiles.remove(id);
    publish();
  }
  function json(res, code, value) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify(value));
  }
  const handleRequest = async (req, res) => {
    const address = req.socket.localAddress;
    const remoteOutput = address !== '127.0.0.1' && address !== '::ffff:127.0.0.1';
    if (remoteOutput && address !== sharedAddress) return json(res, 403, { error: 'Acceso de red desactivado' });
    const port = server.address().port;
    // En local se acepta tanto 127.0.0.1 como localhost: Twitch solo admite
    // HTTP para localhost, así que el panel puede abrirse con cualquiera.
    const host = `${remoteOutput ? address : '127.0.0.1'}:${port}`;
    const localHosts = remoteOutput ? [host] : [host, `localhost:${port}`];
    if (!localHosts.includes(req.headers.host)) return json(res, 403, { error: 'Solicitud no autorizada' });
    const origin = `http://${req.headers.host}`;
    if (req.headers.origin && req.headers.origin !== origin) return json(res, 403, { error: 'Solicitud no autorizada' });
    try {
      const url = new URL(req.url, origin);
      if (req.method === 'GET' && url.pathname === '/output/cancion-actual') {
        res.writeHead(308, { Location: songOutputPath + url.search });
        return res.end();
      }
      if (req.method === 'POST' && url.pathname === '/api/ads/playback') {
        await center.tools.ads.report(req.headers['x-ad-ticket'], url.searchParams.get('event'), url.searchParams.get('reason'));
        return json(res, 200, { ok: true });
      }
      if (remoteOutput) {
        if (req.method === 'GET' && url.pathname === '/' && !url.search) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
          return res.end(directory);
        }
        const page = (url.pathname === '/' && [...outputTools].some(id => url.searchParams.has(id + '-output') || url.searchParams.has(id.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()) + '-output')))
          || (url.pathname === '/commands' && ['commands-output', 'commands-list-output'].some(key => url.searchParams.has(key)));
        const allowed = page || url.pathname === rankCardOutputPath || url.pathname === songOutputPath || layoutOutputId(url.pathname) !== undefined
          || introOutroOutputMatch(url.pathname)
          || censorOutputMatch(url.pathname)
          || /^\/(assets|notification-assets|notification-fonts|social-assets|ad-videos|banner-assets|quiz-assets|censor-assets)\//.test(url.pathname)
          || (url.pathname === '/api/events' && outputTools.has(url.searchParams.get('output')))
          || (url.pathname === '/api/output' && outputTools.has(url.searchParams.get('tool')));
        if (!allowed || req.method !== 'GET') return json(res, 403, { error: 'Solo se comparten las salidas' });
      }
      if (req.method === 'GET') {
        if (/^\/(?:spotify|cancion-actual)\/?$/.test(url.pathname)) {
          res.writeHead(308, { Location: routes.spotify + url.search });
          return res.end();
        }
        if (url.pathname === '/api/spotify/callback') {
          await center.spotify.callback(url.searchParams);
          res.writeHead(303, { Location: routes.spotify, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
          return res.end();
        }
        if (url.pathname === '/api/twitch/callback') {
          await center.twitch.callback(url.searchParams);
          res.writeHead(303, { Location: routes.home, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
          return res.end();
        }
        if (url.pathname.startsWith('/ad-videos/')) {
          const asset = center.tools.ads.asset(url.pathname.slice('/ad-videos/'.length));
          if (!asset) return json(res, 404, { error: 'Video no encontrado' });
          const handle = await fs.open(asset.path, 'r');
          try {
            const { size } = await handle.stat();
            let start = 0, end = size - 1;
            const headers = { 'Content-Type': asset.mime, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" };
            if (req.headers.range) {
              const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
              start = range?.[1] ? Number(range[1]) : Math.max(0, size - Number(range?.[2]));
              if (range?.[1] && range[2]) end = Math.min(end, Number(range[2]));
              if (!range || !(range[1] || range[2]) || !Number.isSafeInteger(start) || start > end) {
                res.writeHead(416, { 'Content-Range': 'bytes */' + size }); return res.end();
              }
              headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
            }
            res.writeHead(req.headers.range ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
            const stream = handle.createReadStream({ start, end });
            res.on('close', () => stream.destroy());
            stream.on('error', () => res.destroy());
            stream.pipe(res);
            return;
          } finally { if (!res.headersSent || res.writableEnded) await handle.close(); }
        }
        if(url.pathname.startsWith('/notification-fonts/')){
          const font=center.notifications.fonts.read(url.pathname.slice('/notification-fonts/'.length));
          if(!font)return json(res,404,{error:'Fuente no encontrada'});
          res.writeHead(200,{'Content-Type':font.mime,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'});return res.end(font.bytes);
        }
        if (url.pathname.startsWith('/notification-assets/')) {
          const asset = center.notifications.assets.read(url.pathname.slice('/notification-assets/'.length));
          if (!asset) return json(res,404,{error:'Imagen no encontrada'});
          const headers={'Content-Type':asset.mime,'Content-Length':asset.bytes.length,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
          if(req.headers.range){
            const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
            const start=match?(match[1]?Number(match[1]):Math.max(0,asset.bytes.length-Number(match[2]))):NaN;
            const end=match?(match[1]&&match[2]?Math.min(Number(match[2]),asset.bytes.length-1):asset.bytes.length-1):NaN;
            if(!match||(!match[1]&&!match[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=asset.bytes.length){res.writeHead(416,{'Content-Range':`bytes */${asset.bytes.length}`});return res.end();}
            res.writeHead(206,{...headers,'Content-Length':end-start+1,'Content-Range':`bytes ${start}-${end}/${asset.bytes.length}`});return res.end(asset.bytes.subarray(start,end+1));
          }
          res.writeHead(200, headers);
          return res.end(asset.bytes);
        }
        if (url.pathname.startsWith('/banner-assets/')) {
          const asset = center.banners.assets.read(url.pathname.slice('/banner-assets/'.length));
          if (!asset) return json(res, 404, { error: 'Imagen no encontrada' });
          const headers = { 'Content-Type': asset.mime, 'Content-Length': asset.bytes.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
          if (asset.mime === 'image/svg+xml') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
          res.writeHead(200, headers);
          return res.end(asset.bytes);
        }
        if (url.pathname.startsWith('/censor-assets/')) {
          const asset = center.censor.assets.read(url.pathname.slice('/censor-assets/'.length));
          if (!asset) return json(res, 404, { error: 'Imagen no encontrada' });
          const headers = { 'Content-Type': asset.mime, 'Content-Length': asset.bytes.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
          if (asset.mime === 'image/svg+xml') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
          res.writeHead(200, headers);
          return res.end(asset.bytes);
        }
        if (url.pathname.startsWith('/quiz-assets/')) {
          const asset = center.quiz.assets.read(url.pathname.slice('/quiz-assets/'.length));
          if (!asset) return json(res, 404, { error: 'Imagen no encontrada' });
          const headers = { 'Content-Type': asset.mime, 'Content-Length': asset.bytes.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
          if (asset.mime === 'image/svg+xml') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
          res.writeHead(200, headers);
          return res.end(asset.bytes);
        }
        if (url.pathname.startsWith('/social-assets/')) {
          const asset = center.social.assets.read(url.pathname.slice('/social-assets/'.length));
          if (!asset) return json(res, 404, { error: 'Imagen no encontrada' });
          const headers = { 'Content-Type': asset.mime, 'Content-Length': asset.bytes.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
          if (asset.mime === 'image/svg+xml') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
          res.writeHead(200, headers);
          return res.end(asset.bytes);
        }
        if (url.pathname === '/api/output') {
          const tool = url.searchParams.get('tool');
          if (!outputTools.has(tool)) return json(res, 400, { error: 'Salida no válida' });
          touchOutput(tool);
          if (tool === 'riot') void center.riot.refresh(url.searchParams.get('design') || 'principal');
          if (tool === 'introOutro') {
            const introOutro = center.tools.introOutro.state();
            const etag = '"intro-outro-' + introOutro.revision + '"';
            if (req.headers['if-none-match'] === etag) {
              res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
              return res.end();
            }
            const body = JSON.stringify({ tools: { introOutro: center.tools.introOutro.output() } });
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ETag: etag });
            return res.end(body);
          }
          if (tool !== 'layout') return json(res, 200, outputPayload(tool));
          const layout = center.tools.layout.state();
          const etag = '"layout-' + layout.revision + '-' + (layout.compositions || []).map(item => item.id + ':' + item.revision).join(',') + '"';
          if (req.headers['if-none-match'] === etag) {
            res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
            return res.end();
          }
          const body = JSON.stringify({ tools: { layout } });
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ETag: etag });
          return res.end(body);
        }
        if (url.pathname === '/api/state') return json(res, 200, snapshot());
        if (url.pathname === '/api/events') {
          if (clients.size >= 20) return json(res, 503, { error: 'Demasiadas conexiones' });
          const output = url.searchParams.get('output');
          if (output !== null && !outputTools.has(output)) return json(res, 400, { error: 'Salida no válida' });
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Content-Type-Options': 'nosniff' });
          if (output) res.write('retry: 350\n\n');
          if (output === 'riot') void center.riot.refresh(url.searchParams.get('design') || 'principal');
          res.write(eventData(output));
          clients.set(res, output);
          if (output) touchOutput(output);
          // Leave a gap for document and asset requests when Chromium fills its HTTP/1.1 connection pool.
          const rotation = output ? setTimeout(() => res.end('event: rotate\ndata: {}\n\n'), outputStreamLifetime) : null;
          res.on('close', () => {
            clearTimeout(rotation);
            clients.delete(res);
          });
          return;
        }
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const publicRoot = path.resolve(center.root, 'dist');
        const pathname = decodeURIComponent(url.pathname);
        const isPage = pathname === rankCardOutputPath || pathname === songOutputPath || viewForPath(pathname) !== null || layoutOutputId(pathname) !== undefined || introOutroOutputMatch(pathname) || censorOutputMatch(pathname);
        const file = path.resolve(publicRoot, '.' + (isPage ? '/index.html' : pathname));
        const relative = path.relative(publicRoot, file);
        if (relative.startsWith('..') || path.isAbsolute(relative) || (!isPage && !pathname.startsWith('/assets/'))) return json(res, 404, { error: 'No encontrado' });
        let content;
        try { content = await fs.readFile(file); }
        catch (error) { if (error.code === 'ENOENT' || error.code === 'EISDIR') return json(res, 404, { error: isPage ? 'Compila el frontend con npm run build.' : 'No encontrado' }); throw error; }
        const mime = mimeTypes[path.extname(file)];
        if (!mime) return json(res, 404, { error: 'No encontrado' });
        res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8', 'Content-Length': content.length, 'Cache-Control': isPage ? 'no-store' : 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
        if (req.method === 'HEAD') return res.end();
        return res.end(content);
      }
      if (req.method !== 'POST') return json(res, 405, { error: 'Método no permitido' });
      if (req.headers['x-studio'] !== token) return json(res, 403, { error: 'Solicitud no autorizada' });
      if (url.pathname === '/api/ads/upload') {
        if (transition) return json(res, 409, { error: 'Cambio de perfil en curso.' });
        const upload = center.tools.ads.upload(req, url.searchParams.get('name'), Number(url.searchParams.get('duration')), req.headers['content-type']);
        commands.add(upload);
        try { await upload; } finally { commands.delete(upload); }
        return json(res, 200, { ok: true });
      }
      let bytes = 0; const chunks = [];
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > (url.pathname==='/api/notifications/upload'||url.pathname==='/api/banners/upload'||url.pathname==='/api/social/upload'||url.pathname==='/api/quiz/upload'||url.pathname==='/api/censor/upload'?43000000:['/api/layout/save','/api/layout/create','/api/layout/save-composition','/api/introOutro/save','/api/introOutro/create','/api/introOutro/save-composition'].includes(url.pathname)?8000000:url.pathname==='/api/spotify/save'?850000:url.pathname==='/api/commands/save'?600000:url.pathname==='/api/social/save'?19000000:url.pathname==='/api/banners/save'?80000:url.pathname==='/api/activity/save'?60000:url.pathname==='/api/auction/save'?80000:url.pathname==='/api/points/save'?200000:url.pathname==='/api/wheel/save'?100000:url.pathname==='/api/giveaway/save'?100000:url.pathname==='/api/quiz/save'?300000:20000)) { json(res, 413, { error: 'Solicitud demasiado grande' }); return; }
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Solicitud inválida');
      const action = url.pathname.startsWith('/api/') ? url.pathname.slice(5) : '';
      if (req.headers['x-studio'] !== token || transition) return json(res, 409, { error: 'El perfil activo está cambiando. Intenta de nuevo.' });
      if (profiles && action === 'profiles/create') {
        profiles.create(body.name);
        publish();
        return json(res, 200, { ok: true });
      }
      if (profiles && (action === 'profiles/activate' || action === 'profiles/delete')) {
        transition = action === 'profiles/activate' ? activateProfile(body.id) : deleteProfile(body.id);
        try { await transition; } finally { transition = null; }
        return json(res, 200, { ok: true });
      }
      if (action === 'network/share') {
        if (typeof body.enabled !== 'boolean') throw new Error('Indica si deseas compartir los widgets.');
        if (sharingBusy) return json(res, 409, { error: 'Espera a que termine el cambio de red.' });
        sharingBusy = true;
        try {
          if (!body.enabled) await stopSharing();
          else if (!listener) {
            const address = await preferredAddress();
            const next = http.createServer(handleRequest);
            await new Promise((resolve, reject) => {
              next.once('error', reject);
              next.listen(server.address().port, address, resolve);
            });
            listener = next;
            sharedAddress = address;
          }
        } finally { sharingBusy = false; }
        publish();
        return json(res, 200, { ok: true });
      }
      const activeCenter = center;
      const command = activeCenter.command(action, body, { origin });
      commands.add(command);
      let result;
      try { result = await command; } finally { commands.delete(command); }
      if (!result) return json(res, 404, { error: 'No encontrado' });
      json(res, 200, { ok: true, ...(['connect','spotify/connect','twitch/connect','ads/refresh-scenes','notifications/upload','notifications/fonts/search','notifications/fonts/install','activity/save','chat/save','viewer-counter/save','likes/save','likes/export','gifters/save','gifters/export','auction/save','auction/export','points/save','points/export','points/adjust','wheel/save','wheel/spin','wheel/clear','giveaway/save','giveaway/draw','giveaway/promote','giveaway/auto','giveaway/clear','giveaway/reset','quiz/save','quiz/upload','quiz/start','quiz/next','quiz/skip','quiz/stop','quiz/clear','quiz/reset','social/save','social/upload','banners/save','banners/upload','layout/create','layout/save-composition','layout/rename','introOutro/save','introOutro/create','introOutro/save-composition','introOutro/rename','introOutro/activate','introOutro/save-settings','introOutro/countdown','introOutro/mode','introOutro/brb','censor/save','censor/upload','censor/active'].includes(action)?result:{}), ...(action==='notifications/save'?{notificationRevision:activeCenter.notifications.state().revision}:{}), ...(action==='layout/save'?{layoutRevision:activeCenter.tools.layout.state().revision}:{}) });
    } catch (error) {
      if (!res.headersSent) json(res, 400, { error: error.message });
      else res.end();
    }
  };
  const server = http.createServer(handleRequest);
  server.requestTimeout = 15 * 60 * 1000; server.headersTimeout = 10000;
  const heartbeat = setInterval(() => { for (const [client, output] of clients) if (!output && !client.writableNeedDrain && !client.writableEnded) client.write(': heartbeat\n\n'); }, 15000);
  heartbeat.unref();
  const outputWatcher = setInterval(syncOutputs, 1000);
  outputWatcher.unref();
  const poller = setInterval(() => center.poll().catch(error => center.log(error.message)), 2500);
  poller.unref();
  return {
    server,
    async close() {
      await stopSharing();
      clearInterval(heartbeat); clearInterval(outputWatcher); clearInterval(poller);
      for (const client of clients.keys()) client.end();
      const closed = new Promise(resolve => server.close(resolve));
      server.closeAllConnections();
      await transition?.catch(() => {});
      clearTimeout(publishTimer);
      center.off('state', publish);
      await center.close(); await closed;
    }
  };
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';
import { defaults, SettingsStore, validateSettings } from '../backend/settings.js';
import { TTSModule, filterText } from '../backend/modules/tts.js';
import { LocalToolModule } from '../backend/modules/local-tool.js';
import { ProcessManager } from '../backend/processes.js';
import { Center } from '../backend/center.js';
import { createDashboardServer } from '../backend/http.js';
import { StudioProfiles } from '../backend/profiles.js';
import { createLayoutModule } from '../backend/modules/layout.js';
import { defaultLayout } from '../shared/layout.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Sello que solo se obtiene publicando el código en el propio LIVE.
const verified = uniqueId => ({ uniqueId, verifiedAt: new Date().toISOString(), method: 'chat-code' });
function scratch(t) {
  const dir = path.join(root, 'tests', `scratch-${crypto.randomUUID()}`);
  fs.mkdirSync(dir);
  t.after(() => {
    // Only known flat test files are removed; never recurse over user data.
    for (const file of fs.readdirSync(dir)) {
      if(file==='notification-assets'||file==='banner-assets'||file==='social-assets'){const assets=path.join(dir,file);for(const name of fs.readdirSync(assets))fs.unlinkSync(path.join(assets,name));fs.rmdirSync(assets);}
      else fs.unlinkSync(path.join(dir, file));
    }
    fs.rmdirSync(dir);
  });
  return dir;
}
class FakeProcesses {
  constructor() { this.children = new Set(); this.starts = []; }
  start(command, args, onLine) {
    const child = new EventEmitter(); child.onLine = onLine;
    this.children.add(child); this.starts.push({ command, args, child }); return child;
  }
  async stop(child) { if (child) { this.children.delete(child); child.emit('close', 0); } }
  async close() { for (const child of this.children) await this.stop(child); }
}
function ttsFixture(t, config = {}) {
  const dataDir = scratch(t), settings = new SettingsStore(dataDir);
  settings.save({ ...defaults, Cooldown: 0, ...config });
  const processes = new FakeProcesses();
  const module = new TTSModule({ root, dataDir, settings, processes, log() {}, changed() {} });
  return { module, settings, processes };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('filters preserve named command boundaries, symbols, blocked words and links', () => {
  const s = { ...defaults, Command: '!tts', Blocked: ['spam'] };
  for (const text of ['!ttss hola', '!tts ', '!tts www.test.com', '!tts SPAM']) assert.equal(filterText(text, s), null);
  assert.equal(filterText('!TTS hola', s), 'hola');
  assert.equal(filterText('!hola', { ...s, Command: '!' }), 'hola');
  assert.equal(filterText('hola', { ...s, ReadAll: true }), 'hola');
});
test('settings reject invalid ranges, unsupported engines and voices, booleans and noninteger cooldowns', () => {
  for (const value of [{ Speed: NaN }, { Volume: 101 }, { Volume: true }, { Cooldown: .5 }, { ReadAll: 'true' }, { ReadByPoints: 'true' }, { PointsCost: 0 }, { PointsCost: 1.5 }, { Engine: 'other' }, { PocketVoice: 'other' }, { Blocked: [1] }]) {
    assert.throws(() => validateSettings({ ...defaults, ...value }));
  }
});
test('TikTok usernames are normalized to the lowercase unique id', () => {
  assert.equal(validateSettings({ ...defaults, Username: ' @ZunSeekS ' }).Username, 'zunseeks');
  assert.equal(validateSettings({ ...defaults, Username: '' }).Username, '');
});
test('el sello de verificación solo vale para la cuenta que lo consiguió', () => {
  const seal = { uniqueId: 'Ana', verifiedAt: '2026-01-01T00:00:00.000Z', method: 'chat-code' };
  const verified = validateSettings({ ...defaults, Username: 'ana', TikTokVerification: seal });
  assert.deepEqual(verified.TikTokVerification, { uniqueId: 'ana', verifiedAt: '2026-01-01T00:00:00.000Z', method: 'chat-code' });
  assert.equal(validateSettings({ ...verified, Username: 'otra' }).TikTokVerification, null, 'cambiar de usuario invalida la prueba');
  assert.throws(() => validateSettings({ ...defaults, TikTokVerification: { ...seal, method: 'login' } }));
  assert.throws(() => validateSettings({ ...defaults, TikTokVerification: { uniqueId: 'ana', verifiedAt: 'ayer', method: 'chat-code' } }));
  assert.equal(validateSettings({ ...defaults, TikTokVerification: null }).TikTokVerification, null);
});
test('stream platform settings accept one or both platforms and keep the Client ID out of settings', () => {
  assert.deepEqual(validateSettings({ ...defaults, Platforms: ['twitch'] }).Platforms, ['twitch']);
  assert.deepEqual(validateSettings({ ...defaults, Platforms: ['twitch', 'tiktok'] }).Platforms, ['tiktok', 'twitch']);
  assert.deepEqual(validateSettings({ ...defaults, Platforms: ['Twitch', 'TIKTOK'] }).Platforms, ['tiktok', 'twitch']);
  assert.deepEqual(validateSettings({ ...defaults, Platforms: ['tiktok', 'tiktok'] }).Platforms, ['tiktok']);
  assert.throws(() => validateSettings({ ...defaults, Platforms: [] }));
  assert.throws(() => validateSettings({ ...defaults, Platforms: ['youtube'] }));
  assert.equal(validateSettings({ ...defaults, TwitchClientId: 'a'.repeat(30) }).TwitchClientId, undefined);
  assert.equal(validateSettings({ ...defaults, TwitchChannel: ' @MiCanal ' }).TwitchChannel, 'micanal');
  assert.throws(() => validateSettings({ ...defaults, TwitchChannel: 'canal con espacios' }));
  const legacy = { ...defaults, Platform: 'twitch' };
  delete legacy.Platforms;
  assert.deepEqual(validateSettings(legacy).Platforms, ['twitch']);
});
test('existing UTF-8 BOM configuration is loaded without rewriting; saves are atomic', t => {
  const dir = scratch(t), file = path.join(dir, 'tts.json');
  const original = '\uFEFF' + JSON.stringify({ ...defaults, Username: 'usuario', Engine: 'Piper', Model: 'missing', PiperExe: 'missing' });
  fs.writeFileSync(file, original);
  const settings = new SettingsStore(dir);
  assert.equal(settings.read().Username, 'usuario');
  assert.equal(settings.read().Engine, 'PocketTTS');
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  settings.save({ ...settings.read(), Engine: 'Windows', Volume: 55 });
  assert.equal(new SettingsStore(dir).read().Volume, 55);
  assert.equal(fs.existsSync(file + '.tmp'), false);
});
test('a legacy single Platform setting migrates to Platforms and is removed from disk', t => {
  const dir = scratch(t), file = path.join(dir, 'tts.json');
  const legacy = { ...defaults, Platform: 'twitch' };
  delete legacy.Platforms;
  fs.writeFileSync(file, JSON.stringify(legacy));
  const settings = new SettingsStore(dir);
  assert.deepEqual(settings.read().Platforms, ['twitch']);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(Object.hasOwn(saved, 'Platform'), false);
  assert.deepEqual(saved.Platforms, ['twitch']);
});
test('cooldowns and maximum queue length are enforced', t => {
  const { module, settings } = ttsFixture(t, { Cooldown: 5 }); module.paused = true;
  module.enqueue('same', '!hola'); assert.match(module.enqueue('same', '!otra'), /Espera/);
  settings.save({ ...settings.read(), Cooldown: 0 });
  for (let i = 0; i < 49; i++) module.enqueue(String(i), '!hola');
  assert.equal(module.queue.length, 50); assert.match(module.enqueue('extra', '!hola'), /llena/);
});
test('speech is serial, pause holds queued messages and skip starts the next job', async t => {
  const { module, processes } = ttsFixture(t); module.paused = true;
  module.enqueue('1', '!primero'); module.enqueue('2', '!segundo');
  await tick(); assert.equal(processes.starts.length, 0);
  module.pause(); assert.equal(processes.starts.length, 1); assert.equal(module.queue.length, 1);
  await module.stop(false); await tick();
  assert.equal(processes.starts.length, 2); assert.equal(module.queue.length, 0);
  await module.close();
});
test('stop clears queued messages and prevents an unintended next speech', async t => {
  const { module, processes } = ttsFixture(t);
  module.enqueue('1', '!primero'); module.enqueue('2', '!segundo'); await tick();
  await module.stop(true); await tick();
  assert.equal(processes.starts.length, 1); assert.equal(module.queue.length, 0); assert.equal(module.speaker, null);
});
test('connector forwards chat to the queue and resets state after exit', async t => {
  const { module, processes } = ttsFixture(t, { Username: 'test', TikTokVerification: verified('test') }); module.paused = true;
  const alerts=[];module.onLiveEvent=event=>alerts.push(event);
  module.connectorPython = () => 'fake-python';
  module.connect(); const child = processes.starts[0].child;
  child.onLine(JSON.stringify({ kind: 'status', text: 'Conectado al directo @test' }));
  child.onLine(JSON.stringify({ kind: 'comment', user: 'u', text: '!hola' }));
  for(const kind of ['follow','gift','share','superfan','sub','chest','join','like']) child.onLine(JSON.stringify({kind,user:'u',gift:'Rosa',count:3}));
  assert.deepEqual(alerts.map(event=>event.kind),['follow','gift','share','superfan','sub','chest','join','like']);
  assert.equal(module.connected, true); assert.equal(module.queue.length, 1);
  assert.throws(() => module.connect(), /activa/);
  await module.disconnect(); assert.equal(module.connected, false); assert.equal(module.bridge, null);
});
test('connector announces each new live room without repeating the active one', t => {
  const dataDir=scratch(t), settings=new SettingsStore(dataDir);
  settings.save({ ...defaults, Username:'test', TikTokVerification: verified('test') });
  const processes=new FakeProcesses(), rooms=[];
  const module=new TTSModule({ root, dataDir, settings, processes, log(){}, changed(){}, onStreamStart: room => rooms.push(room) });
  t.after(()=>module.close());
  module.connectorPython=()=> 'fake-python'; module.connect();
  const child=processes.starts[0].child;
  child.onLine(JSON.stringify({kind:'status',text:'Conectado al directo @test (sala 123)'}));
  child.onLine(JSON.stringify({kind:'status',text:'Conectado al directo @test (sala 123)'}));
  child.onLine(JSON.stringify({kind:'status',text:'Desconectado del directo'}));
  child.onLine(JSON.stringify({kind:'status',text:'Conectado al directo @test (sala 123)'}));
  assert.deepEqual(rooms,['123','123']);
});
test('a new live room clears rankings configured to restart each stream', async t => {
  const dataDir=path.join(root,'tests',`scratch-${crypto.randomUUID()}`);fs.mkdirSync(dataDir);
  const processes=new FakeProcesses();
  const center=new Center({ root, dataDir, processes, legacyFile:path.join(dataDir,'absent') });
  t.after(async()=>{
    await center.close();
    for(const name of fs.readdirSync(dataDir)){
      const target=path.join(dataDir,name);
      if(fs.statSync(target).isDirectory())fs.rmSync(target,{recursive:true});
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  center.settings.save({ ...center.settings.read(), Username:'test', TikTokVerification: verified('test') });
  center.tts.connectorPython=()=> 'fake-python';
  center.likes.receive({userId:'1',user:'Ana',count:12},'test');
  center.gifters.receive({userId:'1',user:'Ana',count:3,diamonds:30,gift:'Rosa'},'test');
  center.tts.connect();
  processes.starts[0].child.onLine(JSON.stringify({kind:'status',text:'Conectado al directo @test (sala 100)'}));
  assert.equal(center.likes.state().total,0);
  assert.equal(center.gifters.state().total,0);
  center.tts.onLiveEvent({kind:'like',userId:'1',user:'Ana',count:4});
  center.tts.onLiveEvent({kind:'gift',userId:'1',user:'Ana',count:1,diamonds:5,gift:'Rosa'});
  center.tts.onLiveEvent({kind:'join',userId:'2',user:'Luis'});
  center.tts.onLiveEvent({kind:'chest',userId:'2',user:'Luis',coins:20});
  assert.equal(center.activity.state().counters.join,1);
  assert.equal(center.activity.state().counters.chest,1);
  await center.tts.disconnect();
  center.tts.connect();
  processes.starts[1].child.onLine(JSON.stringify({kind:'status',text:'Conectado al directo @test (sala 100)'}));
  assert.equal(center.likes.state().total,4);
  assert.equal(center.gifters.state().total,5);
  await center.tts.disconnect();
  center.tts.connect();
  processes.starts[2].child.onLine(JSON.stringify({kind:'status',text:'Conectado al directo @test (sala 200)'}));
  assert.equal(center.likes.state().total,0);
  assert.equal(center.gifters.state().total,0);
  assert.equal(center.activity.state().total,0);
});
test('Twitch events feed alerts without mixing bits into TikTok rankings', async t => {
  const dataDir = path.join(root, 'tests', `scratch-${crypto.randomUUID()}`); fs.mkdirSync(dataDir);
  const center = new Center({ root, dataDir, processes: new FakeProcesses(), legacyFile: path.join(dataDir, 'absent') });
  t.after(async () => {
    await center.close();
    for (const name of fs.readdirSync(dataDir)) {
      const target = path.join(dataDir, name);
      if (fs.statSync(target).isDirectory()) fs.rmSync(target, { recursive: true });
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  center.onLiveEvent({ kind: 'follow', platform: 'twitch', user: 'Ana', userId: 'tw-follow', messageId: 'tw-follow' });
  assert.equal(center.notifications.state().current.type, 'follow');
  assert.equal(center.notifications.state().current.platform, 'twitch');
  center.onLiveEvent({ kind: 'gift', platform: 'twitch', user: 'Luis', gift: 'Bits', count: 250, bits: 250, userId: 'tw-gift', messageId: 'tw-gift' });
  assert.equal(center.notifications.state().queued, 1);
  center.onLiveEvent({ kind: 'sub', platform: 'twitch', user: 'Sofía', subKind: 'subscribe', userId: 'tw-sub', messageId: 'tw-sub' });
  assert.equal(center.notifications.state().queued, 2);
  assert.equal(center.gifters.state().total, 0, 'Los bits no se suman a los diamantes de TikTok');
  assert.equal(center.activity.state().counters.follow, 1);
  assert.equal(center.activity.state().counters.gift, 1);
  assert.equal(center.activity.state().counters.sub, 1);
  center.onLiveEvent({ kind: 'comment', platform: 'twitch', user: 'Ana', text: 'Hola', userId: 'tw-comment', messageId: 'tw-comment' });
  assert.equal(center.activity.state().counters.comment, 1);
  // Las suscripciones regaladas individuales no duplican el resumen del regalo masivo.
  center.onLiveEvent({ kind: 'sub', platform: 'twitch', user: 'Receptor', subKind: 'gift', isGift: true, userId: 'gift-recipient', messageId: 'gift-recipient' });
  assert.equal(center.activity.state().counters.sub, 1);
  center.onLiveEvent({ kind: 'sub', platform: 'twitch', user: 'Donante', subKind: 'gift', bulk: true, count: 5, userId: 'gift-sender', messageId: 'gift-sender' });
  assert.equal(center.activity.state().counters.sub, 2);
  center.onLiveEvent({ kind: 'stream', platform: 'twitch', live: true, streamId: 'tw-stream' });
  assert.equal(center.activity.state().total, 0, 'Un directo nuevo de Twitch reinicia solo la actividad de Twitch');
  center.notifications.clear();
  center.onLiveEvent({ kind: 'superfan', user: 'María' });
  assert.equal(center.notifications.state().current.type, 'sub');
  assert.match(center.notifications.state().current.message, /Super Fan/);
  center.notifications.clear();
  center.onLiveEvent({ kind: 'sub', user: 'Sofía', userId: 's1' });
  assert.equal(center.notifications.state().current.type, 'sub');
  center.onLiveEvent({ kind: 'superfan', user: 'Sofía', userId: 's1' });
  assert.equal(center.notifications.state().queued, 0, 'La misma suscripción no se anuncia dos veces');
});
test('tool reuses external instances and never takes ownership of them', async () => {
  const processes = new FakeProcesses();
  const tool = new LocalToolModule({ id: 'test', name: 'Test', url: 'http://127.0.0.1:1', requiredFile: root, processes, changed() {}, log() {} });
  tool.health = async () => { tool.running = true; return true; };
  await Promise.all([tool.start(), tool.start()]);
  assert.equal(processes.starts.length, 0); assert.equal(tool.state().managed, false);
  await tool.close();
});

test('connector reports missing Python and preserves explicit TikTok errors', t => {
  const {module,processes}=ttsFixture(t,{Username:'test',TikTokVerification:verified('test')});
  module.connectorPython=()=> 'fake-python';module.connect();
  const child=processes.starts[0].child;
  child.onLine("did not find executable at 'old/python.exe'");child.onLine('');child.emit('close',1);
  assert.match(module.lastError,/Preparar/);assert.equal(module.state().connecting,false);
  module.connect();const second=processes.starts[1].child;
  second.onLine(JSON.stringify({kind:'error',text:'Error de TikTok específico'}));second.emit('close',1);
  assert.equal(module.lastError,'Error de TikTok específico');
});

test('connector repair uses system Python instead of a broken sibling environment and checks imports', async t => {
  const {module,processes}=ttsFixture(t);const calls=[];
  module.connectorPython=()=> 'broken-python';
  processes.run=async(command,args)=>calls.push({command,args});
  await module.install();
  assert.equal(calls[0].command,'py.exe');assert.deepEqual(calls[0].args.slice(0,3),['-3','-m','venv']);
  assert.equal(calls[1].args[1],'pip');assert.match(calls[2].args[1],/SuperFanEvent/);
  assert.equal(module.lastError,null);assert.equal(module.installing,false);
});
test('missing tools fail before spawning a process', async () => {
  const processes = new FakeProcesses();
  const tool = new LocalToolModule({ name: 'Missing', url: 'http://127.0.0.1:1', requiredFile: path.join(root, 'not-present.exe'), processes, changed() {}, log() {} });
  tool.health = async () => false;
  await assert.rejects(tool.start(), /No se encuentra/); assert.equal(processes.starts.length, 0);
});
test('process manager reports spawn failures and cleans its registry', async () => {
  const logs = [], processes = new ProcessManager(text => logs.push(text));
  await assert.rejects(processes.run(path.join(root, 'missing-program.exe'), []));
  await tick(); await tick();
  assert.ok(logs.length); await processes.close();
});
test('HTTP serves dashboard, validates origin/token, persists settings and streams updates', async t => {
  const dataDir = scratch(t), processes = new FakeProcesses();
  const tools = Object.fromEntries(['layout', 'ads'].map(id => [id, { state: () => ({ running: false, available: true }), health: async () => false, start: async () => {} }]));
  const center = new Center({ root, dataDir, processes, tools, legacyFile: path.join(dataDir, 'absent') });
  center.tools.layout=createLayoutModule({dataDir,changed:()=>center.changed(),log:()=>{}});
  const dashboard = createDashboardServer(center);
  await new Promise(resolve => dashboard.server.listen(0, '127.0.0.1', resolve));
  t.after(() => dashboard.close());
  const base = `http://127.0.0.1:${dashboard.server.address().port}`;
  assert.match(await (await fetch(base)).text(), /<title>Bambalinas<\/title>/);
  const html = await (await fetch(base)).text();
  for (const route of ['/tts', '/layout', '/layout/', '/output/layout', '/intro-outro', '/output/intro-outro', '/ads', '/notifications', '/activity', '/likes', '/gifters', '/auction', '/wheel', '/banners']) {
    const page = await fetch(base + route);
    assert.equal(page.status, 200);
    assert.equal(await page.text(), html);
    assert.equal(page.headers.get('cache-control'), 'no-store');
  }
  for (const route of ['/unknown', '/api/missing', '/package.json']) assert.equal((await fetch(base + route)).status, 404);
  const dashboardState = await (await fetch(base + '/api/state')).json();
  const introOutroOutput = await fetch(base + '/api/output?tool=introOutro');
  assert.equal(introOutroOutput.status, 200);
  const introOutroPayload = await introOutroOutput.json();
  assert.ok(introOutroPayload.tools.introOutro.intro.document, 'Intro output is available');
  assert.ok(introOutroPayload.tools.introOutro.outro.document, 'Outro output is available');
  const activityOutput = await (await fetch(base + '/api/output?tool=activity')).json();
  assert.equal(activityOutput.tools.activity.url, '/?activity-output=1#tiktok.studio');
  assert.deepEqual(activityOutput.tools.activity.events, []);
  const startCountdown = await fetch(base + '/api/introOutro/countdown', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Studio': dashboardState.token },
    body: JSON.stringify({ action: 'start' }),
  });
  assert.equal(startCountdown.status, 200);
  const started = await (await fetch(base + '/api/output?tool=introOutro')).json();
  assert.equal(started.tools.introOutro.mode, 'intro');
  assert.equal(started.tools.introOutro.intro.runtime.status, 'running');
  const script = html.match(/src="([^"]+\.js)"/)[1];
  const asset = await fetch(base + script);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /javascript/);
  assert.match(asset.headers.get('cache-control'), /immutable/);
  const wheelAudio = fs.readdirSync(path.join(root, 'dist', 'assets')).filter(name => /^wheel-(spin|win)-.*\.wav$/.test(name));
  assert.equal(wheelAudio.length, 2, 'The built wheel sounds are available');
  for (const name of wheelAudio) {
    const soundAsset = await fetch(base + '/assets/' + name);
    assert.equal(soundAsset.status, 200);
    assert.match(soundAsset.headers.get('content-type'), /audio\/wav/);
  }
  for (const route of ['/output/music', '/?spotify-output=1', '/?notifications-output=1', '/commands?commands-output=1', '/output/layout', script]) {
    const page = await fetch(base + route);
    const head = await fetch(base + route, { method: 'HEAD' });
    assert.equal(head.status, 200, route);
    assert.equal(head.headers.get('content-type'), page.headers.get('content-type'));
    assert.equal(Number(head.headers.get('content-length')), (await page.arrayBuffer()).byteLength);
    assert.equal(await head.text(), '');
  }
  assert.equal((await fetch(base + '/api/events', { method: 'HEAD' })).status, 404);
  assert.equal((await fetch(base + '/assets/missing.js')).status, 404);
  assert.equal((await fetch(base + '/assets/%2e%2e%2f%2e%2e%2fpackage.json')).status, 404);
  const state = await (await fetch(base + '/api/state')).json(); assert.equal(state.backend, 'node');
  assert.deepEqual(state.twitch.platforms, ['tiktok']);
  assert.equal(state.twitch.connected, false);
  assert.equal(state.twitch.connecting, false);
  const post = (action, body, headers = {}) => fetch(base + '/api/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  assert.equal((await post('settings', defaults)).status, 403);
  assert.equal((await post('settings', defaults, { 'X-Studio': state.token, Origin: 'https://example.com' })).status, 403);
  assert.equal((await post('settings', { ...defaults, Volume: 101 }, { 'X-Studio': state.token })).status, 400);
  assert.equal((await post('settings', { ...defaults, Volume: 33 }, { 'X-Studio': state.token })).status, 200);
  assert.equal(center.settings.read().Volume, 33);
  const gif='R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7';
  assert.equal((await post('notifications/upload',{data:'data:image/gif;base64,'+gif})).status,403);
  const upload=await post('notifications/upload',{data:'data:image/gif;base64,'+gif},{'X-Studio':state.token});
  assert.equal(upload.status,200);
  const uploaded=await upload.json();assert.match(uploaded.image,/\.gif$/);
  const image=await fetch(base+uploaded.image);
  assert.equal(image.headers.get('content-type'),'image/gif');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),Buffer.from(gif,'base64'));
  const partial=await fetch(base+uploaded.image,{headers:{Range:'bytes=2-5'}});
  assert.equal(partial.status,206);assert.deepEqual(Buffer.from(await partial.arrayBuffer()),Buffer.from(gif,'base64').subarray(2,6));
  assert.equal((await fetch(base+uploaded.image,{headers:{Range:'bytes=999999-'}})).status,416);
  assert.equal((await fetch(base+'/notification-assets/not-an-image')).status,404);
  const bannerSvg='<svg xmlns="http://www.w3.org/2000/svg"><style>@keyframes pulse{to{opacity:.4}}</style><rect width="8" height="8" onclick="alert(1)"/><script>alert(1)</script></svg>';
  assert.equal((await post('banners/upload',{data:'data:image/svg+xml;base64,'+Buffer.from(bannerSvg).toString('base64')})).status,403);
  const bannerUpload=await post('banners/upload',{data:'data:image/svg+xml;base64,'+Buffer.from(bannerSvg).toString('base64')},{'X-Studio':state.token});
  assert.equal(bannerUpload.status,200);
  const bannerAsset=await bannerUpload.json();assert.match(bannerAsset.image,/^\/banner-assets\/[a-f0-9]{64}\.svg$/);
  const bannerResponse=await fetch(base+bannerAsset.image);
  assert.equal(bannerResponse.headers.get('content-type'),'image/svg+xml');
  assert.match(bannerResponse.headers.get('content-security-policy'),/default-src 'none'/);
  const bannerText=await bannerResponse.text();
  assert.doesNotMatch(bannerText,/script|onclick/i);assert.match(bannerText,/@keyframes pulse/);
  const bannerSaved=await post('banners/save',{...center.banners.state().config,ads:[{id:'campaign-1',image:bannerAsset.image,name:'Campaña',alt:'Anuncio',advertiser:'Marca',caption:'Visita',enabled:true}]},{'X-Studio':state.token});
  assert.equal(bannerSaved.status,200);assert.ok((await bannerSaved.json()).notificationRevision);
  assert.equal(center.banners.state().config.ads[0].name,'Campaña');
  assert.equal((await fetch(base+'/banner-assets/missing.svg')).status,404);
  const socialUpload=await post('social/upload',{data:'data:image/gif;base64,'+gif},{'X-Studio':state.token});
  assert.equal(socialUpload.status,200);
  const socialAsset=await socialUpload.json();
  assert.match(socialAsset.image,/^\/social-assets\/[a-f0-9]{64}\.gif$/);
  const socialResponse=await fetch(base+socialAsset.image);
  assert.equal(socialResponse.headers.get('content-type'),'image/gif');
  assert.deepEqual(Buffer.from(await socialResponse.arrayBuffer()),Buffer.from(gif,'base64'));
  assert.equal((await fetch(base+'/social-assets/missing.gif')).status,404);
  const socialConfig = center.social.state().config;
  const rules = '.social-label{letter-spacing:.1em}\n'.repeat(300);
  const customCss = Object.fromEntries(['clean', 'neon', 'glass', 'soft'].map(style => [style, rules]));
  const individualDesigns = {
    ...socialConfig,
    channels: socialConfig.channels.map(channel => ({ ...channel, design: { customCss } })),
  };
  assert.ok(Buffer.byteLength(JSON.stringify(individualDesigns)) > 80000);
  const socialSaved = await post('social/save', individualDesigns, { 'X-Studio': state.token });
  assert.equal(socialSaved.status, 200);
  assert.equal(center.social.state().config.channels.find(channel => channel.platform === 'instagram').design.customCss.clean, rules.trim());
  assert.equal((await post('notifications/test', {type:'gift'}, {'X-Studio':state.token})).status,200);
  assert.equal(center.notifications.state().current.type,'gift');
  assert.equal((await post('notifications/clear', {}, {'X-Studio':state.token})).status,200);
  center.tts.onLiveEvent({kind:'follow',user:'Nuevo seguidor'});
  center.auction.begin();
  center.tts.onLiveEvent({kind:'like',userId:'viewer-1',user:'Ana',count:12,messageId:'like-1'});
  assert.equal(center.likes.state().ranking[0].likes,12);
  center.tts.onLiveEvent({kind:'gift',userId:'gifter-1',user:'Carlos',gift:'Rosa',count:3,diamonds:30,messageId:'gift-1'});
  assert.equal(center.gifters.state().ranking[0].gifts,3);
  assert.equal(center.gifters.state().ranking[0].diamonds,30);
  assert.equal(center.auction.state().leader.diamonds,30);
  assert.equal(center.auction.state().total,30);
  const likesSaved=await post('likes/save',{...center.likes.state().config,title:'Top de prueba'},{'X-Studio':state.token});
  assert.equal(likesSaved.status,200);assert.ok((await likesSaved.json()).notificationRevision);
  assert.equal((await post('likes/export',{})).status,403);
  const scoreboard=await post('likes/export',{}, {'X-Studio':state.token});
  assert.equal(scoreboard.status,200);assert.equal((await scoreboard.json()).users[0].likes,12);
  const giftersSaved=await post('gifters/save',{...center.gifters.state().config,metric:'diamonds'},{'X-Studio':state.token});
  assert.equal(giftersSaved.status,200);assert.ok((await giftersSaved.json()).notificationRevision);
  assert.equal((await post('gifters/export',{})).status,403);
  const giftersScoreboard=await post('gifters/export',{}, {'X-Studio':state.token});
  assert.equal(giftersScoreboard.status,200);assert.equal((await giftersScoreboard.json()).users[0].diamonds,30);
  const auctionSaved=await post('auction/save',{...center.auction.state().config,itemTitle:'Lote de prueba'},{'X-Studio':state.token});
  assert.equal(auctionSaved.status,200);assert.ok((await auctionSaved.json()).notificationRevision);
  assert.equal((await post('auction/export',{})).status,403);
  const auctionResults=await post('auction/export',{}, {'X-Studio':state.token});
  assert.equal(auctionResults.status,200);assert.equal((await auctionResults.json()).users[0].diamonds,30);
  assert.equal(center.auction.state().itemTitle,'Lote sorpresa','The running lot title stays pinned when the design changes');
  assert.match(center.notifications.state().current.message,/Nuevo seguidor/);
  const revisionBefore=center.tools.layout.state().revision;
  const saved=await post('layout/save',{...defaultLayout,theme:'custom-http',customThemes:[{id:'custom-http',name:'HTTP theme',css:'.layout-title { color: cyan; }'}]},{'X-Studio':state.token});
  assert.equal(saved.status,200);
  const receipt=await saved.json();assert.ok(receipt.layoutRevision>revisionBefore);
  assert.equal(receipt.layoutRevision,center.tools.layout.state().revision);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir,'layout.json'),'utf8')).customThemes[0].name,'HTTP theme');
  const portable={...defaultLayout,backgroundImage:'data:image/png;base64,'+'AAAA'.repeat(6000)};
  assert.equal((await post('layout/create',{name:'Privada',document:portable})).status,403);
  const created=await post('layout/create',{name:'Mi composición',document:portable},{'X-Studio':state.token});
  assert.equal(created.status,200,'Composition images may exceed the generic 20 KB request limit');
  const {compositionId}=await created.json();assert.ok(compositionId);
  assert.equal((await fetch(base+'/layout/'+compositionId)).status,200);
  const output = await fetch(base+'/output/layout/'+compositionId);
  assert.equal(output.status,200);
  assert.equal(output.headers.get('cache-control'),'no-store');
  assert.match(output.headers.get('content-type'),/^text\/html/);
  const updated=await post('layout/save-composition',{id:compositionId,document:portable},{'X-Studio':state.token});
  assert.equal(updated.status,200);assert.ok((await updated.json()).layoutRevision);
  assert.equal((await post('layout/rename',{id:compositionId,name:'Nuevo nombre'},{'X-Studio':state.token})).status,200);
  assert.equal(center.tools.layout.state().compositions[0].name,'Nuevo nombre');
  const replacement=await post('layout/create',{name:'Otra composición',document:defaultLayout},{'X-Studio':state.token});
  const survivingId=(await replacement.json()).compositionId;
  assert.equal((await post('layout/delete',{id:compositionId})).status,403);
  assert.equal((await post('layout/delete',{id:compositionId},{'X-Studio':state.token})).status,200);
  assert.equal((await post('layout/delete',{id:compositionId},{'X-Studio':state.token})).status,400);
  assert.deepEqual(center.tools.layout.state().compositions.map(item=>item.id),[survivingId]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dataDir,'layout-compositions.json'),'utf8')).map(item=>item.id),[survivingId]);
  assert.equal(center.tools.layout.state().document.theme,'custom-http');
  const outputState = await fetch(base + '/api/output?tool=notifications');
  assert.equal(outputState.status, 200);
  assert.equal(outputState.headers.get('cache-control'), 'no-store');
  const outputBody = await outputState.json();
  assert.deepEqual(Object.keys(outputBody.tools), ['notifications']);
  assert.equal((await fetch(base + '/api/output?tool=unknown')).status, 400);
  assert.equal((await fetch(base + '/api/output?tool=ads')).status, 200);
  assert.equal((await fetch(base + '/api/output?tool=wheel')).status, 200);
  const usedOutputs = await (await fetch(base + '/api/state')).json();
  assert.equal(usedOutputs.adsOutputConnected, true);
  assert.equal(usedOutputs.outputsConnected.notifications, true);
  assert.equal(usedOutputs.outputsConnected.ads, true);
  assert.equal(usedOutputs.outputsConnected.wheel, true);
  assert.equal(usedOutputs.outputsConnected.layout, false);
  const layoutPoll = await fetch(base + '/api/output?tool=layout');
  assert.equal(layoutPoll.status, 200);
  assert.equal(layoutPoll.headers.get('cache-control'), 'no-store');
  assert.equal((await layoutPoll.json()).tools.layout.document.theme, 'custom-http');
  assert.equal((await (await fetch(base + '/api/state')).json()).outputsConnected.layout, true);
  const layoutEtag = layoutPoll.headers.get('etag');
  assert.ok(layoutEtag);
  const layoutNotModified = await fetch(base + '/api/output?tool=layout', { headers: { 'If-None-Match': layoutEtag } });
  assert.equal(layoutNotModified.status, 304);
  assert.equal((await post('start', { tool: 'unknown' }, { 'X-Studio': state.token })).status, 400);
  const controller = new AbortController();
  const stream = await fetch(base + '/api/events', { signal: controller.signal });
  assert.match(stream.headers.get('content-type'), /event-stream/);
  const reader = stream.body.getReader();
  const decoder = new TextDecoder();
  const readUntil = async pattern => {
    let text = '';
    while (!pattern.test(text)) {
      const update = await Promise.race([reader.read(), new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('SSE no respondió')), 3000); timer.unref(); })]);
      if (update.done) break;
      text += decoder.decode(update.value, { stream: true });
    }
    return text;
  };
  const initial = await readUntil(/"Volume":33/); assert.match(initial, /"Volume":33/);
  center.log('evento de prueba');
  assert.match(await readUntil(/evento de prueba/), /evento de prueba/);
  controller.abort(); await reader.cancel().catch(() => {});
  const outputStream = await fetch(base + '/api/events?output=likes', { signal: AbortSignal.timeout(5000) });
  assert.equal(outputStream.status, 200);
  const outputEvents = await outputStream.text();
  const firstOutput = JSON.parse(outputEvents.match(/^data: (.+)$/m)[1]);
  assert.deepEqual(Object.keys(firstOutput), ['tools']);
  assert.deepEqual(Object.keys(firstOutput.tools), ['likes']);
  assert.match(outputEvents, /^retry: 350$/m);
  assert.match(outputEvents, /event: rotate\ndata: \{\}\n\n$/);
});

test('local profiles keep data separate and switch the active dashboard and live output', async t => {
  const temporary = fs.mkdtempSync(path.join(root, 'tests', 'scratch-profiles-'));
  const app = path.join(temporary, 'app');
  const legacy = path.join(temporary, 'tts');
  fs.mkdirSync(legacy);
  fs.writeFileSync(path.join(legacy, 'settings.json'), JSON.stringify({ ...defaults, Username: 'principal' }));
  const profiles = new StudioProfiles(app);
  const principal = profiles.open();
  principal.social.save({ ...principal.social.state().config, heading: 'Redes de Principal' });
  principal.likes.receive({ userId: 'p1', user: 'Ana', count: 4 }, 'principal');
  const dashboard = createDashboardServer(principal, profiles);
  t.after(async () => {
    await dashboard.close();
    fs.rmSync(temporary, { recursive: true });
  });
  await new Promise(resolve => dashboard.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${dashboard.server.address().port}`;
  const state = async () => (await fetch(base + '/api/state')).json();
  const post = (action, payload, token) => fetch(base + '/api/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Studio': token }, body: JSON.stringify(payload),
  });
  const initial = await state();
  assert.equal(initial.profiles.activeId, 'default');
  assert.equal(initial.settings.Username, 'principal');
  assert.equal((await post('profiles/delete', { id: 'default' }, initial.token)).status, 400);
  assert.equal((await post('profiles/create', { name: ' Segundo ' }, initial.token)).status, 200);
  assert.equal((await post('profiles/create', { name: 'segundo' }, initial.token)).status, 400);
  const { id } = (await state()).profiles.items.find(profile => profile.name === 'Segundo');
  assert.equal((await post('profiles/activate', { id: '../data' }, initial.token)).status, 400);
  const closing = Promise.withResolvers();
  const release = Promise.withResolvers();
  const closePrincipal = principal.close.bind(principal);
  principal.close = async () => {
    closing.resolve();
    await release.promise;
    await closePrincipal();
  };
  const activation = post('profiles/activate', { id }, initial.token);
  try {
    await closing.promise;
    const duringSwitch = await state();
    assert.equal(duringSwitch.profiles.activeId, 'default');
    assert.equal(duringSwitch.settings.Username, 'principal');
    assert.equal((await post('settings', defaults, initial.token)).status, 409);
  } finally { release.resolve(); }
  assert.equal((await activation).status, 200);
  const second = await state();
  assert.equal(second.profiles.activeId, id);
  assert.equal(second.settings.Username, '');
  assert.equal(second.tools.likes.total, 0);
  assert.notEqual(second.tools.social.config.heading, initial.tools.social.config.heading);
  assert.equal((await post('settings', { ...defaults, Username: 'fuera-de-perfil' }, initial.token)).status, 403);
  assert.equal((await post('settings', { ...defaults, Username: 'segundo' }, second.token)).status, 200);
  assert.equal(new StudioProfiles(app).state().activeId, id);

  const live = await fetch(base + '/api/events?output=social', { signal: AbortSignal.timeout(5000) });
  const reader = live.body.getReader();
  try {
    const decoder = new TextDecoder();
    assert.match(decoder.decode((await reader.read()).value), /SÍGUEME EN/);
    assert.equal((await post('profiles/activate', { id: 'default' }, second.token)).status, 200);
    let received = '';
    while (!received.includes('Redes de Principal')) {
      const update = await reader.read();
      if (update.done) break;
      received += decoder.decode(update.value, { stream: true });
    }
    assert.match(received, /Redes de Principal/);
  } finally {
    await reader.cancel();
  }
  const returned = await state();
  assert.equal(returned.settings.Username, 'principal');
  assert.equal(returned.tools.likes.total, 4);
  assert.equal((await post('profiles/activate', { id }, returned.token)).status, 200);
  const editing = await state();
  assert.equal(editing.settings.Username, 'segundo');
  assert.equal((await post('profiles/delete', { id }, editing.token)).status, 200);
  const afterDelete = await state();
  assert.equal(afterDelete.profiles.activeId, 'default');
  assert.deepEqual(afterDelete.profiles.items.map(profile => profile.name), ['Principal']);
  assert.equal(afterDelete.settings.Username, 'principal');
  const archive = path.join(app, 'data', 'deleted-profiles', id);
  assert.equal(JSON.parse(fs.readFileSync(path.join(archive, 'tts.json'), 'utf8')).Username, 'segundo');
  assert.equal(fs.existsSync(path.join(app, 'data', 'profiles', id)), false);
  assert.equal((await post('profiles/activate', { id }, afterDelete.token)).status, 400);
});
test('points read every comment before the voice queue and consume their own commands', async t => {
  const dataDir = path.join(root, 'tests', `scratch-${crypto.randomUUID()}`); fs.mkdirSync(dataDir);
  const processes = new FakeProcesses();
  const center = new Center({ root, dataDir, processes, legacyFile: path.join(dataDir, 'absent') });
  t.after(async () => {
    await center.close();
    for (const name of fs.readdirSync(dataDir)) {
      const target = path.join(dataDir, name);
      if (fs.statSync(target).isDirectory()) fs.rmSync(target, { recursive: true });
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  center.settings.save({ ...center.settings.read(), Username: 'test', TikTokVerification: verified('test'), ReadAll: true, Cooldown: 0 });
  center.points.save({ ...center.points.state().config, announce: { checkin: false, balance: false } });
  center.tts.paused = true;
  center.tts.connectorPython = () => 'fake-python';
  center.tts.connect();
  const child = processes.starts[0].child;
  child.onLine(JSON.stringify({ kind: 'status', text: 'Conectado al directo @test (sala 100)' }));
  child.onLine(JSON.stringify({ kind: 'comment', userId: '1', user: 'Ana', text: '!puntos' }));
  assert.equal(center.points.state().ranking[0].balance, 10);
  assert.equal(center.tts.queue.length, 0, 'Point commands are not read aloud');
  child.onLine(JSON.stringify({ kind: 'comment', userId: '1', user: 'Ana', text: 'hola' }));
  assert.equal(center.points.state().ranking[0].balance, 11, 'Regular comments still earn a point');
  assert.equal(center.tts.queue.length, 1, 'Regular comments still reach the voice queue');
  child.onLine(JSON.stringify({ kind: 'gift', userId: '1', user: 'Ana', gift: 'Rosa', count: 1, diamonds: 100, messageId: 'gift-1' }));
  assert.equal(center.points.state().ranking[0].balance, 111);
  child.onLine(JSON.stringify({ kind: 'gift', userId: '1', user: 'Ana', gift: 'Rosa', count: 1, diamonds: 100, messageId: 'gift-2' }));
  const command = { id: 'aatrox', command: '!aatrox', cost: 40, enabled: true, image: '', audio: '', audioStart: 0, audioEnd: 0, audioDuration: 0, video: '', videoStart: 0, videoEnd: 0, videoDuration: 0, text: 'Aatrox', duration: 5, volume: 80, cooldown: 0, globalCooldown: 0 };
  center.commands.save({ ...center.commands.state().config, commands: [command, { ...command, id: 'caro', command: '!caro', cost: 500 }] });
  child.onLine(JSON.stringify({ kind: 'comment', userId: '1', user: 'Ana', text: '!aatrox' }));
  assert.equal(center.commands.state().visual.text, 'Aatrox');
  assert.equal(center.points.state().ranking[0].balance, 171);
  child.onLine(JSON.stringify({ kind: 'comment', userId: '1', user: 'Ana', text: '!caro' }));
  assert.equal(center.points.state().ranking[0].balance, 171, 'A denied command does not spend points');
  assert.equal(center.points.state().banner.kind, 'error');
  center.settings.save({ ...center.settings.read(), ReadByPoints: true, PointsCost: 30 });
  const queued = center.tts.queue.length;
  child.onLine(JSON.stringify({ kind: 'comment', userId: '1', user: 'Ana', text: '!tts hola' }));
  assert.equal(center.points.state().ranking[0].balance, 141, 'TTS charges only the configured cost');
  assert.equal(center.tts.queue.length, queued + 1, 'The paid TTS message is queued');
  child.onLine(JSON.stringify({ kind: 'comment', userId: '2', user: 'Luis', text: '!tts hola' }));
  assert.equal(center.points.state().banner.kind, 'error', 'Unknown viewers cannot use paid TTS');
  assert.equal(center.tts.queue.length, queued + 1);
});

test('wheel spins from a Twitch channel points redemption without charging internal points', async t => {
  const dataDir = path.join(root, 'tests', `scratch-${crypto.randomUUID()}`); fs.mkdirSync(dataDir);
  const center = new Center({ root, dataDir, processes: new FakeProcesses(), legacyFile: path.join(dataDir, 'absent') });
  t.after(async () => {
    await center.close();
    for (const name of fs.readdirSync(dataDir)) {
      const target = path.join(dataDir, name);
      if (fs.statSync(target).isDirectory()) fs.rmSync(target, { recursive: true });
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  const fulfilled = [], canceled = [];
  center.twitch.fulfillRedemption = async event => { fulfilled.push(event.redemptionId); return true; };
  center.twitch.cancelRedemption = async event => { canceled.push(event.redemptionId); return true; };
  center.points.receive({ kind: 'comment', userId: '1', user: 'Ana', text: 'hola' }, 'test');
  center.points.adjust({ userId: '1', delta: 100, reason: 'Prueba de canje' });
  center.wheel.save({ ...center.wheel.state().config, cost: 40, duration: 5, twitch: { enabled: true, reward: 'Girar la rueda' } });
  const before = center.points.state().ranking[0].balance;
  center.onLiveEvent({ platform: 'twitch', kind: 'redeem', redemptionId: 'red-1', rewardId: 'rw-1', rewardTitle: 'Girar la rueda', cost: 300, userId: '7', user: 'Luis' });
  assert.equal(center.wheel.state().phase, 'spinning');
  assert.equal(center.wheel.state().user, 'Luis');
  assert.equal(center.points.state().ranking[0].balance, before, 'Twitch points do not touch the internal balance');
  assert.deepEqual(fulfilled, ['red-1']);
  center.onLiveEvent({ platform: 'twitch', kind: 'redeem', redemptionId: 'red-2', rewardId: 'rw-1', rewardTitle: 'Girar la rueda', cost: 300, userId: '8', user: 'Eva' });
  assert.deepEqual(canceled, ['red-2']);
  center.wheel.clearResult();
});

test('Twitch chat feeds points, commands and the wheel through the shared pipeline', async t => {
  const dataDir = path.join(root, 'tests', `scratch-${crypto.randomUUID()}`); fs.mkdirSync(dataDir);
  const center = new Center({ root, dataDir, processes: new FakeProcesses(), legacyFile: path.join(dataDir, 'absent') });
  t.after(async () => {
    await center.close();
    for (const name of fs.readdirSync(dataDir)) {
      const target = path.join(dataDir, name);
      if (fs.statSync(target).isDirectory()) fs.rmSync(target, { recursive: true });
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  center.wheel.save({ ...center.wheel.state().config, cost: 5, duration: 5 });
  const sent = [];
  center.twitch.sendChat = async message => { sent.push(message); return true; };
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!puntos', messageId: 'tw-1' });
  const luis = center.points.state().viewers.find(user => user.id === 'twitch:9');
  assert.equal(luis.balance, 10);
  assert.equal(center.points.state().banner.kind, 'checkin');
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: 'hola', messageId: 'tw-2' });
  assert.equal(luis.balance, 11, 'A normal Twitch message also awards points');
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!saldo', messageId: 'tw-2b' });
  assert.match(sent.at(-1), /Luis tiene 11 puntos/);
  const queued = center.tts.queue.length;
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!rueda', messageId: 'tw-3' });
  assert.equal(center.wheel.state().phase, 'spinning');
  assert.equal(luis.balance, 6);
  assert.equal(center.tts.queue.length, queued, 'The wheel command is not read aloud');
  const commands = center.commands.state().config;
  center.commands.save({ ...commands, listCooldown: 0, commands: commands.commands.map(row => row.id === 'aatrox' ? { ...row, enabled: true, text: 'Aatrox' } : row) });
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!aatrox', messageId: 'tw-4' });
  assert.equal(center.commands.state().visual.text, 'Aatrox');
  assert.equal(center.tts.queue.length, queued, 'The Twitch command is not read aloud');
  const selfBalance = luis.balance, selfReplies = sent.length;
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!comandos', messageId: 'tw-self', self: true });
  assert.equal(sent.length, selfReplies, 'A self message is ignored');
  assert.equal(luis.balance, selfBalance, 'A self message does not award points');
  assert.equal(center.tts.queue.length, queued, 'A self message is not read aloud');
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!comandos', messageId: 'tw-5' });
  assert.match(sent.at(-1), /Comandos:/);
  assert.match(sent.at(-1), /!Aatrox/);
  assert.equal(center.tts.queue.length, queued, 'The help list is not read aloud');
  const paid = center.commands.state().config;
  center.commands.save({ ...paid, commands: paid.commands.map(row => row.id === 'aatrox' ? { ...row, cost: 500 } : row) });
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!aatrox', messageId: 'tw-6' });
  assert.match(sent.at(-1), /!Aatrox cuesta 500 puntos/);
  assert.equal(center.commands.state().visual, null, 'A denied command does not run');
  center.wheel.clearResult();
});

test('wheel spends points before spinning and never reaches the voice queue', async t => {
  const dataDir = path.join(root, 'tests', `scratch-${crypto.randomUUID()}`); fs.mkdirSync(dataDir);
  const processes = new FakeProcesses();
  const center = new Center({ root, dataDir, processes, legacyFile: path.join(dataDir, 'absent') });
  t.after(async () => {
    await center.close();
    for (const name of fs.readdirSync(dataDir)) {
      const target = path.join(dataDir, name);
      if (fs.statSync(target).isDirectory()) fs.rmSync(target, { recursive: true });
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  center.points.receive({ kind: 'comment', userId: '1', user: 'Ana', text: 'hola' }, 'test');
  center.points.adjust({ userId: '1', delta: 100, reason: 'Prueba de rueda' });
  center.wheel.save({ ...center.wheel.state().config, cost: 40, duration: 5 });
  const before = center.points.state().ranking[0].balance;
  const queued = center.tts.queue.length;
  assert.equal(center.tts.onComment({ kind: 'comment', userId: '1', user: 'Ana', text: '!rueda', messageId: 'wheel-1' }), true);
  assert.equal(center.points.state().ranking[0].balance, before - 40);
  assert.equal(center.wheel.state().phase, 'spinning');
  assert.equal(center.tts.queue.length, queued, 'The wheel command is not read aloud');
  assert.equal(center.tts.onComment({ kind: 'comment', userId: '1', user: 'Ana', text: '!rueda', messageId: 'wheel-2' }), true);
  assert.equal(center.points.state().ranking[0].balance, before - 40, 'A busy wheel does not charge again');
  center.wheel.clearResult();
});

test('Twitch does not treat the bot own replies as commands', async t => {
  const dataDir = path.join(root, 'tests', `scratch-${crypto.randomUUID()}`); fs.mkdirSync(dataDir);
  const center = new Center({ root, dataDir, processes: new FakeProcesses(), legacyFile: path.join(dataDir, 'absent') });
  t.after(async () => {
    await center.close();
    for (const name of fs.readdirSync(dataDir)) {
      const target = path.join(dataDir, name);
      if (fs.statSync(target).isDirectory()) fs.rmSync(target, { recursive: true });
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dataDir);
  });
  const sent = [];
  center.twitch.sendChat = async message => { sent.push(message); return true; };
  // Un espectador sin puntos intenta el comando de texto en pantalla (20 puntos).
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!escribir hola', messageId: 'tw-echo-1' });
  assert.equal(sent.length, 1, 'The denial is sent once');
  assert.match(sent[0], /^!escribir cuesta 20 puntos\. Te faltan 20 puntos\.$/);
  assert.equal(center.commands.state().visual, null, 'The paid command does not run');
  // Twitch entrega la respuesta como si la hubiera escrito el propio canal.
  for (let i = 0; i < 3; i++) {
    center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: sent[0], messageId: 'tw-echo-self-' + i, self: true });
  }
  assert.equal(sent.length, 1, 'The bot echo must not trigger the command again');
  assert.equal(center.commands.state().visual, null);
  // Aunque perdiera la marca de mensaje propio, su eco tampoco es un comando.
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '8', user: 'Otra', text: sent[0], messageId: 'tw-echo-plain' });
  assert.equal(sent.length, 1, 'A reply echoed without the self flag is also ignored');
  // Los mensajes escritos desde el propio canal se ignoran por completo.
  center.onLiveEvent({ platform: 'twitch', kind: 'comment', userId: '9', user: 'Luis', text: '!comandos', messageId: 'tw-manual', self: true });
  assert.equal(sent.length, 1, 'Self messages are ignored');
});

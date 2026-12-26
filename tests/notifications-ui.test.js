import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultNotifications } from '../modules/notifications/config.js';
import { defaultLikes } from '../modules/likes/config.js';
import { defaultGifters } from '../modules/gifters/config.js';
import { defaultAuction } from '../modules/auction/config.js';
import { defaultWheel } from '../modules/wheel/config.js';
import { defaultGiveaway } from '../modules/giveaway/config.js';
import { defaultSocial } from '../modules/social/config.js';
import { defaultBanners } from '../modules/banners/config.js';
import { defaultCommands } from '../modules/commands/config.js';
const pause = () => new Promise(resolve => setTimeout(resolve,30));
test('Home copies widget URLs and the chosen layout without leaving the overview', async t => {
  const { window, publish, requests } = await mount(t, '/');
  publish({
    token: 'test', settings: defaults, tts: { resources: {} }, events: [],
    tools: {
      riot: { url: '/output/rank-card#tiktok.studio' },
      layout: { running: true, compositions: [{ id: 'pausa', name: 'Pausa' }] },
      ads: { available: true, running: true, videos: [], config: { minutes: 15, homeKey: '', adsKey: '', shuffle: false }, url: '/?ads-output=1#tiktok.studio' },
      notifications: { config: defaultNotifications, url: '/?notifications-output=1#tiktok.studio' },
      likes: { config: defaultLikes, url: '/?likes-output=1#tiktok.studio' },
      gifters: { config: defaultGifters, url: '/?gifters-output=1#tiktok.studio' },
      auction: { config: defaultAuction, url: '/?auction-output=1#tiktok.studio' },
      wheel: { config: defaultWheel, url: '/?wheel-output=1#tiktok.studio' },
      giveaway: { config: defaultGiveaway, url: '/?giveaway-output=1#tiktok.studio' },
      social: { config: defaultSocial, url: '/?social-output=1#tiktok.studio' },
      banners: { config: defaultBanners, url: '/?banners-output=1#tiktok.studio' },
      commands: {
        config: defaultCommands, url: '/commands?commands-output=1#tiktok.studio',
        listUrl: '/commands?commands-list-output=1#tiktok.studio',
      },
      spotify: { config: { mode: 'local', enabled: false }, url: '/output/music#tiktok.studio' },
    },
  });

  const doc = window.document;
  const copied = [];
  let clipboardAvailable = true;
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async url => {
    if (!clipboardAvailable) throw new Error('Clipboard unavailable');
    copied.push(url);
  } } });
  const copy = async (label, url) => {
    const selector = `.home button[aria-label="${label}"]`;
    await until(() => doc.querySelector(selector));
    const previousCount = copied.length;
    doc.querySelector(selector).click();
    await until(() => copied.length > previousCount);
    assert.equal(copied.at(-1), url);
  };
  const origin = window.location.origin;
  await until(() => doc.querySelector('.home select'));
  const menuItems = id => [...doc.querySelectorAll(`#nav-${id}-items > .nav-item`)].map(button => button.textContent);
  assert.deepEqual(menuItems('general'), ['Vista general']);
  assert.deepEqual(menuItems('voice'), ['Texto a voz', 'Chat flotante', 'Comandos de chat', 'Chat y eventos']);
  assert.deepEqual(menuItems('rankings'), ['Quién da más «Me gusta»', 'Quién envía más regalos', 'Puntos del canal', 'Subasta con regalos', 'Contador de espectadores']);
  assert.deepEqual(menuItems('scenes'), ['Editor de escenas', 'Intro, Outro y BRB', 'Censura rápida']);
  assert.deepEqual(menuItems('community'), ['Alertas del directo', 'Rueda de desafíos', 'Sorteo', 'Quiz del chat']);
  assert.deepEqual(menuItems('media'), ['Canción actual', 'Cola de anuncios', 'Anuncios rotativos', 'Redes sociales']);
  assert.deepEqual([...doc.querySelectorAll('.home-widget-title h3')].map(heading => heading.textContent), ['Chat flotante', 'Comandos de chat', 'Chat y eventos', 'Quién da más «Me gusta»', 'Quién envía más regalos', 'Puntos del canal', 'Subasta con regalos', 'Contador de espectadores', 'Editor de escenas', 'Intro, Outro y BRB', 'Censura rápida', 'Alertas del directo', 'Rueda de desafíos', 'Sorteo', 'Quiz del chat', 'Canción actual', 'Cola de anuncios', 'Anuncios rotativos', 'Redes sociales']);
  assert.equal(doc.querySelector('.home button[aria-label="Copiar URL de Tarjeta de rango"]'), null);
  const mediaToggle = doc.querySelector('[aria-labelledby="nav-media"] .nav-category-toggle');
  mediaToggle.click(); await pause();
  assert.equal(doc.querySelector('#nav-media-items').hidden, true);
  assert.equal(mediaToggle.getAttribute('aria-expanded'), 'false');
  assert.match(window.localStorage.getItem('live-studio.sidebar.collapsed.v1'), /"media":true/);
  mediaToggle.click(); await pause();
  assert.equal(doc.querySelector('#nav-media-items').hidden, false);
  await copy('Copiar URL de Editor de escenas', origin + '/output/layout#tiktok.studio');
  const select = doc.querySelector('.home select');
  select.value = 'pausa';
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  await copy('Copiar URL de Pausa', origin + '/output/layout/pausa#tiktok.studio');
  await copy('Copiar URL de Cola de anuncios', origin + '/?ads-output=1#tiktok.studio');
  await copy('Copiar URL de Alertas del directo', origin + '/?notifications-output=1#tiktok.studio');
  await copy('Copiar URL de Quién da más «Me gusta»', origin + '/?likes-output=1#tiktok.studio');
  await copy('Copiar URL de Quién envía más regalos', origin + '/?gifters-output=1#tiktok.studio');
  await copy('Copiar URL de Subasta con regalos', origin + '/?auction-output=1#tiktok.studio');
  await copy('Copiar URL de Rueda de desafíos', origin + '/?wheel-output=1#tiktok.studio');
  await copy('Copiar URL de Sorteo', origin + '/?giveaway-output=1#tiktok.studio');
  await copy('Copiar URL de Redes sociales', origin + '/?social-output=1#tiktok.studio');
  await copy('Copiar URL de Anuncios rotativos', origin + '/?banners-output=1#tiktok.studio');
  await copy('Copiar URL de Comandos de chat', origin + '/commands?commands-output=1#tiktok.studio');
  await copy('Copiar URL de la lista de comandos', origin + '/commands?commands-list-output=1#tiktok.studio');
  await copy('Copiar URL de Canción actual', origin + '/output/music#tiktok.studio');
  const spotifyCopy = doc.querySelector('.home button[aria-label="Copiar URL de Canción actual"]');
  await until(() => spotifyCopy.textContent === 'Copiada');
  clipboardAvailable = false;
  spotifyCopy.click();
  await until(() => doc.querySelector('.home-copy-fallback code')?.textContent === origin + '/output/music#tiktok.studio');
  assert.equal(doc.querySelectorAll('.home .home-copy-actions button').length, 13);
  assert.equal(window.location.pathname, '/');
  assert.equal(requests.length, 0);

  const homeButtons = [...doc.querySelectorAll('.home button')];
  assert.ok(!homeButtons.some(button => button.textContent.includes('Iniciar herramientas')));
  assert.doesNotMatch(doc.querySelector('.home').textContent, /Texto a voz|Configurar voz/);
  homeButtons.find(button => button.textContent === 'Cola de anuncios').click();
  await until(() => requests.some(request => request.url === '/api/start' && request.body.tool === 'ads'));
  assert.equal(window.location.pathname, '/ads');
});

test('Riot renders saved outputs from a still-running legacy server', async t => {
  const { window, publish } = await mount(t, '/riot');
  const config = { riotId:'Jugador#LAN', region:'la1', queue:'RANKED_SOLO_5x5' };
  publish({token:'test', settings:defaults, tts:{resources:{}},events:[],tools:{layout:{},riot:{
    config, rank:{tier:'GOLD',division:'IV',lp:10}, outputs:[{id:'principal',name:'Salida principal',format:'horizontal'}]
  }}});
  await until(() => window.document.querySelector('.rank-card strong')?.textContent.includes('Oro IV'));
  assert.match(window.document.querySelector('.rank-select-row').textContent,/Jugador#LAN/);
});

test('Riot list edits accounts independently and dispatches refresh and delete by ID', async t => {
  const { window, requests, publish } = await mount(t, '/rank-card');
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const doc = window.document;
  const config = { riotId:'Jugador#LAN', region:'la1', queue:'RANKED_SOLO_5x5' };
  const output = { id:'principal',name:'Jugador#LAN',game:'lol',format:'horizontal',config };
  publish({ token:'test',settings:defaults,tts:{resources:{}},events:[],tools:{layout:{},riot:{outputs:[output],config}} });
  await until(() => doc.querySelector('.rank-edit-row'));
  doc.querySelector('.rank-edit-row').click();
  await until(() => doc.querySelector('.rank-dialog[open]'));
  assert.equal(doc.querySelector('.rank-dialog input').value, config.riotId);
  assert.equal(doc.querySelector('.rank-dialog select').value,'la1');
  assert.equal(doc.querySelector('.rank-dialog [role="switch"]'),null);
  doc.querySelector('.rank-dialog [type="submit"]').click();
  await until(() => requests.at(-1)?.url === '/api/riot/output');
  assert.equal(requests.at(-1).body.id,output.id);
  [...doc.querySelectorAll('.rank-list button')].find(button => button.textContent === 'Actualizar').click();
  await until(() => requests.at(-1)?.url === '/api/riot/refresh');
  assert.deepEqual(requests.at(-1).body,{id:output.id});
  [...doc.querySelectorAll('.rank-list button')].find(button => button.textContent === 'Eliminar').click();
  await until(() => doc.querySelector('.rank-confirm'));
  assert.match(doc.querySelector('.rank-confirm p').textContent,/Jugador#LAN/);
  [...doc.querySelectorAll('.rank-confirm button')].find(button => button.textContent === 'Eliminar salida').click();
  await until(() => requests.at(-1)?.url === '/api/riot/delete');
  assert.deepEqual(requests.at(-1).body,{id:output.id});
  await until(() => !doc.querySelector('.rank-confirm'));
});

test('Riot history switches between five results without portraits and ten with portraits', async t => {
  const {window,publish} = await mount(t,'/output/rank-card');
  const history = Array.from({length:20},(_,i) => ({champion:'Ahri',win:i<5}));
  const output = {id:'principal',config:{riotId:'Jugador#LAN',queue:'RANKED_SOLO_5x5'},rank:{tier:'GOLD',stats:{history}},visibleStats:['recent']};
  const show = options => publish({tools:{riot:{outputs:[{...output,...options}]}}});
  const doc = window.document;
  show({historyLimit:5,championIcons:false});
  await until(() => doc.querySelectorAll('.rank-history li').length === 5);
  assert.equal(doc.querySelectorAll('.rank-history img').length,0);
  assert.match(doc.querySelector('.rank-history-summary').textContent,/100 %/);
  show({});
  await until(() => doc.querySelectorAll('.rank-history img').length === 10);
  assert.match(doc.querySelector('.rank-history-summary').textContent,/50 %/);
});

test('Riot vertical output frames the account icon and groups enabled results below the name', async t => {
  const {window,publish} = await mount(t,'/output/rank-card');
  publish({tools:{riot:{outputs:[{id:'principal',format:'vertical',config:{riotId:'Jugador#LAN',queue:'RANKED_SOLO_5x5'},
    rank:{tier:'GRANDMASTER',profileIconId:685,level:101,lp:889,stats:{wins:82,losses:42,winrate:'66%'}},visibleStats:['wins','losses','winrate']}]}}});
  const doc = window.document;
  await until(() => doc.querySelector('.rank-crest .rank-profile-icon'));
  assert.ok(doc.querySelector('.rank-crest .rank-emblem'));
  assert.equal(doc.querySelector('.rank-level').textContent,'101');
  assert.equal(doc.querySelector('.rank-nameplate .rank-player').textContent,'Jugador');
  assert.deepEqual([...doc.querySelectorAll('.rank-record b')].map(b=>b.textContent),['82 V','42 D','66%']);
});

test('Riot output shows the selected rank and replaces it on an unranked update', async t => {
  const { window, publish } = await mount(t, '/?riot-output=1');
  const config = { riotId: 'Jugador#LAN', queue: 'RANKED_SOLO_5x5' };
  publish({ tools: { riot: { config, rank: { tier: 'DIAMOND', division: 'IV', lp: 62 } } } });
  await until(() => window.document.querySelector('.rank-card strong')?.textContent.includes('Diamante IV'));
  assert.match(window.document.querySelector('.rank-card').textContent, /62 LP/);
  publish({ tools: { riot: { config, rank: { tier: 'UNRANKED' } } } });
  await until(() => window.document.querySelector('.rank-card strong')?.textContent.includes('Sin clasificar'));
  assert.doesNotMatch(window.document.querySelector('.rank-card').textContent, /62 LP/);
});

test('Rank card loads the selected local font and isolates CSS for the requested output', async t => {
  const {window,publish} = await mount(t,'/output/rank-card?design=segunda');
  const doc = window.document;
  const font = 'a'.repeat(24);
  const card = {id:'segunda',config:{riotId:'Jugador#LAN'},rank:{tier:'GOLD'},fontFamily:'google:'+font,customCss:'.riot-player { color: lime; }'};
  const show = cssEnabled => publish({tools:{riot:{outputs:[{...card,id:'principal',customCss:''},{...card,cssEnabled}]}}});
  show(true);
  await until(() => doc.querySelector('.rank-css-surface')?.shadowRoot?.querySelector('.rank-player'));
  const root = doc.querySelector('.rank-css-surface').shadowRoot;
  assert.ok(root.querySelector('style').textContent.endsWith('.rank-player { color: lime; }'));
  publish({tools:{riot:{outputs:[{...card,stylesheet:'.rank-card { display: grid; }'}]}}});
  await until(() => root.querySelector('style').textContent === '.rank-card { display: grid; }');
  assert.ok(doc.querySelector('link[href="/notification-fonts/'+font+'.css"]'));
  show(false);
  await until(() => doc.querySelector('.rank-card'));
  assert.equal(doc.querySelector('.rank-card').dataset.font,card.fontFamily);
  assert.equal(doc.querySelector('.rank-css-surface'),null);
});

test('Rank card advanced editor opens the full stylesheet and saves a replacement', async t => {
  const {window,publish,requests} = await mount(t,'/rank-card');
  const doc = window.document;
  const config = {riotId:'Jugador#LAN',region:'la1',queue:'RANKED_SOLO_5x5'};
  publish({token:'test',settings:defaults,tts:{resources:{}},events:[],tools:{layout:{},riot:{config,outputs:[{id:'principal',game:'lol',config,name:'Principal'}]}}});
  await until(() => doc.querySelector('.rank-list'));
  const advanced = [...doc.querySelectorAll('[role=tab]')].find(tab => tab.textContent === 'Avanzado');
  advanced.dispatchEvent(new window.MouseEvent('mousedown',{button:0,bubbles:true}));
  advanced.click();
  await until(() => doc.querySelector('.rank-css-editor'));
  const editor = doc.querySelector('.rank-css-editor');
  assert.match(editor.value,/\.rank-card\s*\{/);
  assert.match(editor.value,/\.rank-history img/);
  assert.match(editor.value,/data-format="ledger"/);
  assert.doesNotMatch(editor.value,/\.riot-|\.rank-editor/);
  const css = '.rank-card { padding: 32px; }';
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(editor,css);
  editor.dispatchEvent(new window.Event('input',{bubbles:true}));
  await until(() => doc.querySelector('.rank-css-surface')?.shadowRoot?.querySelector('style')?.textContent === css);
  [...doc.querySelectorAll('button')].find(button => button.textContent === 'Guardar CSS').click();
  await until(() => requests.some(request => request.body.stylesheet === css && request.body.id === 'principal'));
});

test('Top likes applies custom CSS inside an isolated output and changes sides live',async t=>{
  const {window,publish}=await mount(t,'/?likes-output=1');
  const config={...defaultLikes,style:'medals',width:380,position:'top-left',showTitle:false,customCss:'.likes-name { color: red; }'};
  const state={tools:{likes:{config,ranking:[{id:'1',name:'Ana',likes:10}],total:10}}};
  publish(state);
  await until(()=>window.document.querySelector('.likes-css-surface')?.shadowRoot?.querySelector('.likes-name'));
  const root=window.document.querySelector('.likes-css-surface').shadowRoot;
  assert.equal(root.querySelector('.likes-name').textContent,'Ana');
  assert.equal(root.querySelector('.likes-board header'),null);
  assert.equal(root.querySelector('.likes-rank').textContent,'🥇');
  assert.equal(root.querySelectorAll('style')[2].textContent,config.customCss);
  assert.ok(window.document.querySelector('.likes-stage.top-left'));
  config.position='bottom-right';publish(state);
  await until(()=>window.document.querySelector('.likes-stage.bottom-right'));
  config.cssEnabled=false;publish(state);
  await until(()=>window.document.querySelector('.likes-stage .likes-board'));
  assert.equal(window.document.querySelector('.likes-css-surface'),null);
  config.cssEnabled=true;publish(state);
  await until(()=>window.document.querySelector('.likes-css-surface')?.shadowRoot?.querySelector('.likes-name'));
  config.customCss='';publish(state);
  await until(()=>window.document.querySelector('.likes-board'));
  assert.equal(window.document.querySelector('.likes-css-surface'),null);
});
test('command dashboard preserves the chosen view and saves point costs', async t => {
  const {window,publish,requests}=await mount(t,'/commands');
  window.localStorage.setItem('studio.commands.view','list');
  publish({token:'test',settings:defaults,tts:{resources:{}},events:[],tools:{layout:{},ads:{},commands:{config:structuredClone(defaultCommands)}}});
  await until(()=>window.document.querySelector('.commands-view-list'));
  window.document.querySelector('.command-row [aria-label^="Editar"]').click();
  await until(()=>window.document.querySelector('.commands-dialog-editor'));
  const label=Array.from(window.document.querySelectorAll('label')).find(el=>el.textContent==='Coste en puntos');
  const input=window.document.getElementById(label.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'50'); input.dispatchEvent(new window.Event('input',{bubbles:true}));await pause();
  Array.from(window.document.querySelectorAll('button')).find(el=>el.getAttribute('aria-label')==='Vista de cuadrícula').click();await until(()=>window.document.querySelector('.commands-view-grid'));
  assert.equal(window.localStorage.getItem('studio.commands.view'),'grid');assert.equal(input.value,'50');
  window.document.querySelector('[aria-label="Cerrar editor"]').click();await pause();
  Array.from(window.document.querySelectorAll('button')).find(el=>el.textContent==='Guardar comandos').click();
  await until(()=>requests.some(r=>r.url==='/api/commands/save'));
  assert.equal(requests.find(r=>r.url==='/api/commands/save').body.commands[0].cost,50);
  const opened=[];window.open=(...args)=>{opened.push(args);return {focus(){}};};
  await pause();
  Array.from(window.document.querySelectorAll('button')).find(el=>el.textContent==='Probar !comandos').click();
  await until(()=>requests.some(r=>r.url==='/api/commands/test'));
  assert.match(opened[0][0],/\/commands\?commands-list-output=1#tiktok.studio$/);
  assert.equal(requests.find(r=>r.url==='/api/commands/test').body.id,'!comandos');
});
test('the command preview sends tests to the open outputs without opening a window', async t => {
  const { window, publish, requests } = await mount(t, '/commands');
  publish({ token: 'test', settings: defaults, tts: { resources: {} }, events: [],
    tools: { layout: {}, ads: {}, commands: { config: structuredClone(defaultCommands) } } });
  await until(() => window.document.querySelector('.commands-preview-actions'));
  const opened = []; window.open = (...args) => { opened.push(args); return { focus() {} }; };
  const button = [...window.document.querySelectorAll('.commands-preview-actions button')].find(el => el.textContent === 'Enviar al directo');
  assert.ok(button);
  button.click();
  await until(() => requests.some(r => r.url === '/api/commands/test'));
  assert.equal(requests.find(r => r.url === '/api/commands/test').body.id, defaultCommands.commands[0].id);
  assert.deepEqual(opened, []);
});
test('the built-in screen text command edits only its word, cost, text and effects', async t => {
  const { window, publish, requests } = await mount(t, '/commands');
  publish({ token: 'test', settings: defaults, tts: { resources: {} }, events: [],
    tools: { layout: {}, ads: {}, commands: { config: structuredClone(defaultCommands) } } });
  await until(() => [...window.document.querySelectorAll('.command-row')].some(row => row.textContent.includes('!escribir')));
  const row = [...window.document.querySelectorAll('.command-row')].find(item => item.textContent.includes('!escribir'));
  row.querySelector('[aria-label^="Editar"]').click();
  await until(() => window.document.querySelector('.commands-dialog-editor'));
  assert.equal([...window.document.querySelectorAll('.commands-dialog-footer button')].some(button => button.textContent.includes('Eliminar')), false);
  assert.equal([...window.document.querySelectorAll('.commands-dialog-footer button')].some(button => button.textContent.includes('Duplicar')), false);
  const labels = [...window.document.querySelectorAll('label')].map(label => label.textContent);
  assert.ok(labels.includes('Palabra del comando'));
  assert.ok(labels.includes('Coste en puntos'));
  assert.ok(labels.includes('Texto a mostrar'));
  assert.ok(labels.includes('Efecto de texto'));
  const costLabel = [...window.document.querySelectorAll('label')].find(label => label.textContent === 'Coste en puntos');
  const cost = window.document.getElementById(costLabel.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(cost, '30');
  cost.dispatchEvent(new window.Event('input', { bubbles: true }));
  const textLabel = [...window.document.querySelectorAll('label')].find(label => label.textContent === 'Texto a mostrar');
  const text = window.document.getElementById(textLabel.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(text, '{usuario}: {texto}');
  text.dispatchEvent(new window.Event('input', { bubbles: true }));
  await pause();
  Array.from(window.document.querySelectorAll('button')).find(button => button.textContent === 'Guardar comandos').click();
  await until(() => requests.some(request => request.url === '/api/commands/save'));
  const saved = requests.find(request => request.url === '/api/commands/save').body.commands.find(item => item.builtin === 'texto-pantalla');
  assert.equal(saved.cost, 30);
  assert.equal(saved.text, '{usuario}: {texto}');
});

test('dropping audio on a command uploads it through the audio field', async t => {
  const { window, publish, requests } = await mount(t, '/commands');
  publish({ token: 'test', settings: defaults, tts: { resources: {} }, events: [],
    tools: { layout: {}, ads: {}, commands: { config: structuredClone(defaultCommands) } } });
  const field = () => window.document.querySelector('.commands-dialog-editor section[aria-label="Sonido"]');
  await until(() => window.document.querySelector('.command-row [aria-label^="Editar"]'));
  window.document.querySelector('.command-row [aria-label^="Editar"]').click();
  await until(field);
  const drop = new window.Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(drop, 'dataTransfer', { value: { files: [new window.File(['audio'], 'alerta.mp3', { type: 'audio/mpeg' })] } });
  field().dispatchEvent(drop);
  await until(() => requests.some(request => request.url === '/api/notifications/upload'));
  const upload = requests.find(request => request.url === '/api/notifications/upload');
  assert.equal(upload.body.kind, 'audio');
  assert.match(upload.body.data, /^data:audio\/mpeg;base64,/);
  assert.equal(drop.defaultPrevented, true);
});
test('command dialogs add, duplicate and delete commands before saving', async t => {
  const { window, publish, requests } = await mount(t, '/commands');
  publish({ token: 'test', settings: defaults, tts: { resources: {} }, events: [],
    tools: { layout: {}, ads: {}, commands: { config: structuredClone(defaultCommands) } } });
  await until(() => window.document.querySelector('.commands-savebar'));
  const click = text => {
    const button = Array.from(window.document.querySelectorAll('button')).find(item => item.textContent.trim() === text);
    assert.ok(button, 'Missing button: ' + text);
    button.click();
  };
  Array.from(window.document.querySelectorAll('button')).find(button => button.textContent.includes('Nuevo comando')).click();
  await until(() => window.document.querySelector('.commands-dialog-editor'));
  assert.equal(window.document.querySelectorAll('.command-row').length, 4);
  const label = Array.from(window.document.querySelectorAll('label')).find(element => element.textContent === 'Palabra del comando');
  const input = window.document.getElementById(label.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, '!Nuevo');
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  await pause();
  click('Duplicar');
  await pause();
  assert.equal(window.document.querySelectorAll('.command-row').length, 5);
  window.document.querySelector('[aria-label="Cerrar editor"]').click();
  await pause();
  const rows = window.document.querySelectorAll('.command-row');
  rows[rows.length - 1].querySelector('[aria-label^="Eliminar"]').click();
  await until(() => window.document.querySelector('.commands-dialog-confirm'));
  click('Eliminar comando');
  await pause();
  assert.equal(window.document.querySelectorAll('.command-row').length, 4);
  assert.match(window.document.querySelector('.commands-savebar').textContent, /Cambios sin guardar/);
  click('Guardar comandos');
  await until(() => requests.some(request => request.url === '/api/commands/save'));
  const saved = requests.find(request => request.url === '/api/commands/save').body;
  assert.deepEqual(saved.commands.map(row => row.command), ['!Aatrox', '!Sion', '!escribir', '!Nuevo']);
});
test('command help lists only command names and paginates large lists', async t => {
  const {window,publish}=await mount(t,'/commands?commands-list-output');
  const names=['!score','!send [amount] [username]','!spin','!c3','!c4','!c5','!c6'];
  const help=names.map((command,index)=>({command,cost:index?10:0}));
  const visual={id:'help',help,startedAt:Date.now(),expiresAt:Date.now()+30000};
  publish({tools:{commands:{list:visual,visual:{id:'image',image:'https://example.com/a.gif',expiresAt:Date.now()+30000},audio:{id:'sound',src:'https://example.com/a.mp3',expiresAt:Date.now()+30000}}}});await until(()=>window.document.querySelector('.commands-help'));
  const list=window.document.querySelector('.commands-help');
  assert.equal(list.querySelector('h2').textContent,'Commands:');
  assert.deepEqual(Array.from(list.querySelectorAll('li'), item=>item.textContent),names.slice(0,6).map((name,index)=>name+(index?' · 10 pts':'')));
  assert.doesNotMatch(list.textContent,/Descripción oculta/);
  visual.startedAt=Date.now()-9000;publish({tools:{commands:{list:visual,visual:{id:'image',image:'https://example.com/a.gif',expiresAt:Date.now()+30000},audio:{id:'sound',src:'https://example.com/a.mp3',expiresAt:Date.now()+30000}}}});await until(()=>window.document.querySelector('.commands-help li')?.textContent.startsWith('!c6'));
  assert.equal(window.document.querySelectorAll('.commands-help li').length,1);
  assert.equal(window.document.querySelector('audio'),null);
  assert.equal(window.document.querySelector('.command-visual img'),null);
});
test('command output applies text effects to screen text',async t=>{
  const {window,publish}=await mount(t,'/commands?commands-output');
  publish({tools:{commands:{visual:{id:'effect',text:'Soy el más mejor',textEffect:'neon',textEffectColor:'#00ffff',textEffectColor2:'#ff00ff',expiresAt:Date.now()+10000}}}});
  await until(()=>window.document.querySelector('.command-visual [data-text-effect="neon"] .sb-text-fx'));
  const effect=window.document.querySelector('.command-visual [data-text-effect="neon"]');
  assert.equal(effect.querySelector('.sb-text-fx').textContent,'Soy el más mejor');
  assert.match(effect.getAttribute('style')||'',/--sb-fx-1:\s*#00ffff/i);
});
test('command output replaces media, interrupts old audio and clears on disconnect', async t => {
  const {window,publish,disconnect}=await mount(t,'/commands?commands-output');
  const state={tools:{commands:{visual:{id:'1',image:'https://example.com/a.gif',text:'Aatrox',expiresAt:Date.now()+10000},audio:{id:'1',src:'https://example.com/a.mp3',volume:35,expiresAt:Date.now()+10000}}}};
  state.tools.commands.list={id:'list',help:[{command:'!a',cost:10}],startedAt:Date.now(),expiresAt:Date.now()+30000};
  publish(state);await until(()=>window.document.querySelector('audio')?.playCalls);
  assert.equal(window.document.querySelector('.commands-help'),null);
  const old=window.document.querySelector('audio');assert.equal(old.volume,.35);
  state.tools.commands.visual={...state.tools.commands.visual,id:'2',image:'https://example.com/b.gif',text:'Otro'};
  state.tools.commands.audio={...state.tools.commands.audio,id:'2',src:'https://example.com/b.mp3'};
  publish(state);await until(()=>window.document.querySelector('audio')!==old);await pause();
  assert.ok(old.pauseCalls);assert.equal(window.document.querySelectorAll('audio').length,1);
  assert.equal(window.document.querySelectorAll('.command-visual').length,1,window.document.body.innerHTML);
  assert.equal(window.document.querySelector('.command-visual img').src,'https://example.com/b.gif');
  disconnect();await until(()=>!window.document.querySelector('audio'));
  assert.equal(window.document.querySelector('.command-visual'),null);
});
test('likes animate overtakes and the example toggle never changes the real scoreboard',async t=>{
  const {window,publish,requests}=await mount(t,'/likes');const animations=[];
  Object.defineProperty(window.HTMLElement.prototype,'offsetTop',{get(){return this.tagName==='LI'?Array.from(this.parentNode.children).indexOf(this)*80:0;}});
  window.HTMLElement.prototype.animate=function(frames){animations.push({id:this.dataset.userId,frames});return {cancel(){}};};
  const tool={config:structuredClone(defaultLikes),ranking:[{id:'1',name:'Ana',likes:100},{id:'2',name:'Luis',likes:90}],total:190,participants:2};
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},likes:tool}};
  publish(state);await until(()=>window.document.querySelector('.likes-board li'));animations.length=0;
  const luis=window.document.querySelector('[data-user-id="2"]');
  tool.ranking=[{id:'2',name:'Luis',likes:120},{id:'1',name:'Ana',likes:100}];publish(state);
  await until(()=>window.document.querySelector('.likes-board li')===luis);
  assert.ok(animations.some(a=>a.id==='2'&&a.frames[0].transform==='translateY(80px)'));
  assert.ok(luis.querySelector('.likes-crown'));
  await until(()=>luis.querySelector('.likes-counter>span').textContent==='120');
  const count=animations.length;publish(state);await pause();assert.equal(animations.length,count);
  const demoLabel=()=>Array.from(window.document.querySelectorAll('label')).find(el=>el.textContent==='Ver ejemplo');
  window.document.getElementById(demoLabel().htmlFor).click();await pause();
  assert.equal(window.document.querySelector('.likes-name').textContent,'María');
  await until(()=>window.document.querySelector('.likes-name').textContent==='Carlos');
  await until(()=>requests.some(r=>r.url==='/api/likes/save'&&r.body.previewInOutput===true));
  assert.equal(tool.ranking[0].name,'Luis','The example never overwrites the real scoreboard');
  window.document.getElementById(demoLabel().htmlFor).click();await pause();assert.equal(window.document.querySelector('.likes-name').textContent,'Luis');
  await until(()=>requests.some(r=>r.body.previewInOutput===false));
});
test('Top likes route autosaves design without losing edits on live updates',async t=>{
  const {window,publish,requests}=await mount(t,'/likes');
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},likes:{config:structuredClone(defaultLikes),ranking:[],total:0,participants:0}}};
  publish(state);await until(()=>window.document.querySelector('.likes-settings'));
  assert.equal(window.document.querySelector('.nav-item.active').textContent,'Quién da más «Me gusta»');
  const likesTabs = [...window.document.querySelectorAll('.likes-settings .editor-tabs-list [role="tab"]')].map(tab => tab.textContent);
  assert.deepEqual(likesTabs, ['Contenido', 'Estilo', 'Efectos', 'CSS']);
  assert.equal(window.document.querySelector('.likes-settings [role="tab"][aria-selected="true"]').textContent, 'Contenido');
  assert.ok(![...window.document.querySelectorAll('.likes-settings button')].some(button => button.textContent === 'Guardar diseño'));
  const mobileMonitor = [...window.document.querySelectorAll('.editor-mobile-view button')].find(button => button.textContent === 'Vista previa y conteo');
  mobileMonitor.click();
  await until(() => window.document.querySelector('.likes-editor .editor-workspace-grid').dataset.view === 'monitor');
  window.document.querySelector('.likes-editor .editor-mobile-view button').click();
  await until(() => window.document.querySelector('.likes-editor .editor-workspace-grid').dataset.view === 'editor');
  const title=window.document.querySelector('.likes-settings input:not([type])');
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(title,'Mi comunidad');title.dispatchEvent(new window.Event('input',{bubbles:true}));await pause();
  state.tools.likes.ranking=[{id:'1',name:'Ana',likes:14}];state.tools.likes.total=14;publish(state);await pause();assert.equal(title.value,'Mi comunidad');
  assert.match(window.document.querySelector('.likes-board').textContent,/Ana/);
  const restartLabel=()=>Array.from(window.document.querySelectorAll('label')).find(el=>el.textContent==='Reiniciar en cada directo');
  assert.ok(restartLabel());
  window.document.getElementById(restartLabel().htmlFor).click();
  await until(()=>requests.some(r=>r.url==='/api/likes/save'&&r.body.resetOnNewStream===false));
  const demoLabel=Array.from(window.document.querySelectorAll('label')).find(el=>el.textContent==='Ver ejemplo');window.document.getElementById(demoLabel.htmlFor).click();await pause();
  assert.match(window.document.querySelector('.likes-board').textContent,/Carlos/);
  await until(()=>requests.some(r=>r.url==='/api/likes/save'&&r.body.previewInOutput===true));
  assert.equal(requests.find(r=>r.url==='/api/likes/save'&&r.body.previewInOutput===true).body.title,'Mi comunidad');
  assert.equal(requests.some(r=>r.url==='/api/likes/reset'),false);
});
test('Top likes applies text effects and exposes their colors to custom CSS',async t=>{
  const {window,publish,requests}=await mount(t,'/likes');
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},likes:{config:structuredClone(defaultLikes),ranking:[{id:'1',name:'Ana',likes:10}],total:10,participants:1}}};
  publish(state);await until(()=>window.document.querySelector('.likes-settings'));
  [...window.document.querySelectorAll('.likes-settings [role="tab"]')].find(tab=>tab.textContent==='Efectos').click();
  await until(()=>window.document.querySelector('.text-effect-settings'));
  const select=window.document.querySelector('.text-effect-settings select');
  Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set.call(select,'gradient');
  select.dispatchEvent(new window.Event('change',{bubbles:true}));await pause();
  const board=window.document.querySelector('.likes-board');
  assert.equal(board.dataset.textEffect,'gradient');
  assert.match(board.getAttribute('style'),/--likes-text-effect-color:\s*#ffffff/);
  assert.match(board.getAttribute('style'),/--likes-text-effect-color-2:\s*#ff668e/);
  assert.equal(window.document.querySelectorAll('.text-effect-colors input[type="color"]').length,2);
  assert.ok(board.querySelector('.likes-name.sb-text-fx'));
  assert.ok(window.document.querySelector('.text-effect-preview'));
  await until(()=>requests.some(request=>request.url==='/api/likes/save'&&request.body.textEffect==='gradient'));
  const prism=window.document.querySelector('.text-effect-settings select');
  Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set.call(prism,'prism');
  prism.dispatchEvent(new window.Event('change',{bubbles:true}));await pause();
  assert.equal(window.document.querySelector('.likes-board').dataset.textEffect,'prism');
  assert.match(window.document.querySelector('.likes-board').getAttribute('style'),/--likes-text-effect-color-5:\s*#ffd166/);
  assert.equal(window.document.querySelectorAll('.text-effect-colors input[type="color"]').length,5);
  const solid=window.document.querySelector('.text-effect-settings select');
  Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set.call(solid,'solid');
  solid.dispatchEvent(new window.Event('change',{bubbles:true}));await pause();
  assert.equal(window.document.querySelector('.likes-board').dataset.textEffect,'solid');
  assert.equal(window.document.querySelectorAll('.text-effect-colors input[type="color"]').length,1);
});
test('Top likes output updates ranks, escapes names and hides when disconnected or disabled',async t=>{
  const {window,publish,disconnect}=await mount(t,'/?likes-output=1');
  const state={tools:{likes:{config:defaultLikes,ranking:[{id:'1',name:'<img src=x>',likes:12}],total:12}}};
  publish(state);await until(()=>window.document.querySelector('.likes-board'));
  assert.equal(window.document.querySelector('.likes-board img'),null);assert.equal(window.document.documentElement.style.colorScheme,'normal');
  state.tools.likes.ranking=[{id:'2',name:'Luis',likes:20,avatar:'https://example.com/luis.jpg'}];publish(state);await until(()=>window.document.querySelector('.likes-name')?.textContent==='Luis');
  const avatar=window.document.querySelector('.likes-avatar img');assert.equal(avatar.src,'https://example.com/luis.jpg');
  avatar.dispatchEvent(new window.Event('error'));await until(()=>!window.document.querySelector('.likes-avatar img'));assert.equal(window.document.querySelector('.likes-avatar').textContent,'L');
  state.tools.likes.ranking[0].avatar='https://example.com/luis-new.jpg';publish(state);await until(()=>window.document.querySelector('.likes-avatar img')?.src==='https://example.com/luis-new.jpg');
  state.tools.likes.config={...defaultLikes,enabled:false};publish(state);await until(()=>!window.document.querySelector('.likes-board'));
  state.tools.likes.config=defaultLikes;publish(state);await until(()=>window.document.querySelector('.likes-board'));
  state.tools.likes.config={...defaultLikes,previewInOutput:true};state.tools.likes.ranking=[];state.tools.likes.total=0;
  publish(state);await until(()=>window.document.querySelector('.likes-name')?.textContent==='María');
  assert.deepEqual([...window.document.querySelectorAll('.likes-name')].map(name=>name.textContent),['María','Carlos','Ana','José','Sofía']);
  assert.match(window.document.querySelector('.likes-board footer').textContent,/6500 likes/);
  state.tools.likes.ranking=[{id:'9',name:'Dato real',likes:4}];state.tools.likes.total=4;
  publish(state);await until(()=>window.document.querySelector('.likes-name')?.textContent==='Dato real');
  assert.equal(window.document.querySelectorAll('.likes-board li').length,1);
  disconnect();await until(()=>!window.document.querySelector('.likes-board'));
});
test('ranking examples repeat the existing demo users up to the configured limit',async t=>{
  const {window,publish}=await mount(t,'/?likes-output=1');
  const config={...structuredClone(defaultLikes),previewInOutput:true,limit:10};
  publish({tools:{likes:{config,ranking:[],total:0}}});
  await until(()=>window.document.querySelectorAll('.likes-board li').length===10);
  const names=[...window.document.querySelectorAll('.likes-name')].map(name=>name.textContent);
  assert.deepEqual(names,['María','Carlos','Ana','José','Sofía','María','Carlos','Ana','José','Sofía']);
  const ids=[...window.document.querySelectorAll('.likes-board li')].map(item=>item.dataset.userId);
  assert.equal(new Set(ids).size,10);
});
test('ranking outputs stay empty instead of showing a waiting placeholder',async t=>{
  const {window,publish}=await mount(t,'/?likes-output=1');
  const withPreview=config=>publish({tools:{likes:{config:{...structuredClone(defaultLikes),...config},ranking:[],total:0}}});
  withPreview({previewInOutput:true});
  await until(()=>window.document.querySelectorAll('.likes-board li').length===5);
  withPreview({previewInOutput:false});
  await until(()=>!window.document.querySelector('.likes-board'));
  assert.doesNotMatch(window.document.body.textContent,/Esperando los primeros/);
});
test('ranking width mode and style presets keep the chosen width',async t=>{
  const {window,publish,requests}=await mount(t,'/likes');
  const config={...structuredClone(defaultLikes),width:900};
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},likes:{config,ranking:[],total:0,participants:0}}};
  publish(state);await until(()=>window.document.querySelector('.likes-settings'));

  const compact=Array.from(window.document.querySelectorAll('.ranking-style-option')).find(button=>button.textContent.includes('Compacto'));
  assert.ok(compact);compact.click();
  await until(()=>requests.some(request=>request.url==='/api/likes/save'&&request.body.style==='compact'));
  const presetSave=requests.find(request=>request.url==='/api/likes/save'&&request.body.style==='compact');
  assert.equal(presetSave.body.width,900,'Changing the style must keep the chosen width');
  assert.equal(presetSave.body.fontSize,defaultLikes.fontSize);

  const modeLabel=Array.from(window.document.querySelectorAll('.likes-settings label')).find(label=>label.textContent==='Medida del ancho');
  assert.ok(modeLabel);
  const mode=window.document.getElementById(modeLabel.htmlFor);
  mode.value='percent';mode.dispatchEvent(new window.Event('change',{bubbles:true}));
  await until(()=>requests.some(request=>request.url==='/api/likes/save'&&request.body.widthMode==='percent'));

  const percentLabel=Array.from(window.document.querySelectorAll('.likes-settings label')).find(label=>label.textContent==='Ancho');
  assert.ok(percentLabel);
  const percent=window.document.getElementById(percentLabel.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(percent,'80');
  percent.dispatchEvent(new window.Event('input',{bubbles:true}));
  await until(()=>requests.some(request=>request.url==='/api/likes/save'&&request.body.widthPercent===80));
  assert.equal(requests.find(request=>request.url==='/api/likes/save'&&request.body.widthPercent===80).body.widthMode,'percent');
});
test('Top gifters output switches metrics, renders gifts and hides when disconnected',async t=>{
  const {window,publish,disconnect}=await mount(t,'/?gifters-output=1');
  const ranking=[{id:'1',name:'Ana',gifts:2,diamonds:50,avatar:'https://example.com/ana.jpg'},{id:'2',name:'Luis',gifts:9,diamonds:20}];
  const state={tools:{gifters:{config:{...defaultGifters,metric:'diamonds'},ranking,total:50,totalGifts:11,totalDiamonds:70}}};
  publish(state);await until(()=>window.document.querySelector('.gifters-board'));
  assert.deepEqual([...window.document.querySelectorAll('.gifters-name')].map(name=>name.textContent),['Ana','Luis']);
  assert.equal(window.document.querySelector('.gifters-avatar img').src,'https://example.com/ana.jpg');
  assert.equal(window.document.querySelector('.gifters-gift').textContent,'◆');
  assert.match(window.document.querySelector('.gifters-board footer').textContent,/50 diamantes/);
  assert.equal(window.document.documentElement.classList.contains('gifters-output'),true);
  state.tools.gifters.config={...defaultGifters,metric:'gifts'};state.tools.gifters.total=11;
  state.tools.gifters.ranking=[{id:'2',name:'Luis',gifts:9,diamonds:20},{id:'1',name:'Ana',gifts:2,diamonds:50,avatar:'https://example.com/ana.jpg'}];
  publish(state);await until(()=>window.document.querySelector('.gifters-gift').textContent==='🎁');
  assert.deepEqual([...window.document.querySelectorAll('.gifters-name')].map(name=>name.textContent),['Luis','Ana']);
  assert.match(window.document.querySelector('.gifters-board footer').textContent,/11 regalos/);
  state.tools.gifters.config={...defaultGifters,metric:'gifts',previewInOutput:true};state.tools.gifters.ranking=[];state.tools.gifters.total=0;
  publish(state);await until(()=>window.document.querySelector('.gifters-name')?.textContent==='María');
  assert.deepEqual([...window.document.querySelectorAll('.gifters-name')].map(name=>name.textContent),['María','Carlos','Ana','José','Sofía']);
  assert.match(window.document.querySelector('.gifters-board footer').textContent,/52 regalos/);
  state.tools.gifters.ranking=[{id:'9',name:'Dato real',gifts:1,diamonds:10}];state.tools.gifters.total=1;
  publish(state);await until(()=>window.document.querySelector('.gifters-name')?.textContent==='Dato real');
  assert.equal(window.document.querySelectorAll('.gifters-board li').length,1);
  disconnect();await until(()=>!window.document.querySelector('.gifters-board'));
});
test('Top gifters route exposes the design editor and autosaves the chosen metric',async t=>{
  const {window,publish,requests}=await mount(t,'/gifters');
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},gifters:{config:structuredClone(defaultGifters),ranking:[],total:0,totalGifts:0,totalDiamonds:0,participants:0}}};
  publish(state);await until(()=>window.document.querySelector('.gifters-settings'));
  assert.equal(window.document.querySelector('.nav-item.active').textContent,'Quién envía más regalos');
  const label=Array.from(window.document.querySelectorAll('.gifters-settings label')).find(el=>el.textContent==='Métrica');assert.ok(label);
  const select=window.document.getElementById(label.htmlFor);select.value='gifts';select.dispatchEvent(new window.Event('change',{bubbles:true}));
  await until(()=>requests.some(r=>r.url==='/api/gifters/save'));
  assert.equal(requests.find(r=>r.url==='/api/gifters/save').body.metric,'gifts');
  const previewToggle=Array.from(window.document.querySelectorAll('label')).find(el=>el.textContent==='Ver ejemplo');assert.ok(previewToggle);
  window.document.getElementById(previewToggle.htmlFor).click();
  await until(()=>requests.some(r=>r.url==='/api/gifters/save'&&r.body.previewInOutput===true));
});
test('Auction output shows the leading bid, countdown and winner, then hides when disabled or disconnected',async t=>{
  const {window,publish,disconnect}=await mount(t,'/?auction-output=1');
  const leader={id:'1',name:'Ana',diamonds:2500,gifts:6};
  const state={tools:{auction:{config:{...defaultAuction,style:'spotlight'},status:'live',round:2,itemTitle:'Guitarra',endsAt:Date.now()+60000,ranking:[leader,{id:'2',name:'Luis',diamonds:900,gifts:3}],leader,total:3400,participants:2,winner:null}}};
  publish(state);await until(()=>window.document.querySelector('.auction-board'));
  const board=window.document.querySelector('.auction-board');
  assert.equal(window.document.querySelector('.auction-title').textContent,defaultAuction.title);
  assert.match(board.textContent,/Guitarra/);assert.match(board.textContent,/Ronda 2/);
  assert.equal(board.querySelector('.auction-winner').textContent,'Ana');
  assert.match(board.querySelector('.auction-clock').textContent,/\d+:\d{2}/);
  assert.equal(board.querySelector('.auction-status').textContent,'En vivo');
  assert.equal(window.document.documentElement.classList.contains('auction-output'),true);
  assert.deepEqual([...board.querySelectorAll('.auction-name')].map(name=>name.textContent),['Ana','Luis']);
  state.tools.auction.status='ended';state.tools.auction.winner=leader;state.tools.auction.endsAt=0;
  publish(state);await until(()=>window.document.querySelector('.auction-status')?.textContent==='Cerrada');
  assert.match(window.document.querySelector('.auction-sold').textContent,/Gana Ana/);
  state.tools.auction.config={...defaultAuction,enabled:false};publish(state);await until(()=>!window.document.querySelector('.auction-board'));
  state.tools.auction.config=defaultAuction;publish(state);await until(()=>window.document.querySelector('.auction-board'));
  state.tools.auction.status='idle';state.tools.auction.round=0;state.tools.auction.winner=null;
  state.tools.auction.ranking=[];state.tools.auction.leader=null;state.tools.auction.total=0;state.tools.auction.participants=0;state.tools.auction.endsAt=0;
  state.tools.auction.config={...defaultAuction,previewInOutput:true};
  publish(state);await until(()=>window.document.querySelector('.auction-winner')?.textContent==='María');
  assert.equal(window.document.querySelector('.auction-status').textContent,'Sin iniciar');
  assert.deepEqual([...window.document.querySelectorAll('.auction-name')].map(name=>name.textContent),['María','Carlos','Ana','José','Sofía']);
  assert.match(window.document.querySelector('.auction-total').textContent,/6500 diamantes/);
  state.tools.auction.ranking=[{id:'9',name:'Dato real',diamonds:10,gifts:1}];state.tools.auction.leader=state.tools.auction.ranking[0];state.tools.auction.total=10;state.tools.auction.participants=1;
  publish(state);await until(()=>window.document.querySelector('.auction-winner')?.textContent==='Dato real');
  state.tools.auction.ranking=[];state.tools.auction.leader=null;state.tools.auction.total=0;state.tools.auction.participants=0;state.tools.auction.status='live';state.tools.auction.round=1;
  publish(state);await until(()=>window.document.querySelector('.auction-empty'));
  assert.equal(window.document.querySelectorAll('.auction-name').length,0);
  disconnect();await until(()=>!window.document.querySelector('.auction-board'));
});

test('Auction route exposes the design editor, autosaves the lot title and starts a round',async t=>{
  const {window,publish,requests}=await mount(t,'/auction');
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},auction:{config:structuredClone(defaultAuction),revision:1,status:'idle',round:0,itemTitle:'',ranking:[],total:0,totalGifts:0,participants:0,winner:null}}};
  publish(state);await until(()=>window.document.querySelector('.auction-settings'));
  assert.equal(window.document.querySelector('.nav-item.active').textContent,'Subasta con regalos');
  const label=Array.from(window.document.querySelectorAll('.auction-settings label')).find(el=>el.textContent==='Título del lote');assert.ok(label);
  const input=window.document.getElementById(label.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'Guitarra');
  input.dispatchEvent(new window.Event('input',{bubbles:true}));
  await until(()=>requests.some(r=>r.url==='/api/auction/save'));
  assert.equal(requests.find(r=>r.url==='/api/auction/save').body.itemTitle,'Guitarra');
  const start=Array.from(window.document.querySelectorAll('button')).find(b=>b.textContent==='Iniciar subasta');assert.ok(start);
  start.click();await until(()=>requests.some(r=>r.url==='/api/auction/start'));
  const previewToggle=Array.from(window.document.querySelectorAll('label')).find(el=>el.textContent==='Ver ejemplo');assert.ok(previewToggle);
  window.document.getElementById(previewToggle.htmlFor).click();
  await until(()=>requests.some(r=>r.url==='/api/auction/save'&&r.body.previewInOutput===true));
});

test('Wheel output spins, reveals the challenge and keeps the sound element ready',async t=>{
  const {window,publish,disconnect}=await mount(t,'/?wheel-output=1');
  const wheel={config:structuredClone(defaultWheel),phase:'idle',chosenIndex:-1,chosenText:'',user:'',avatar:'',startedAt:0,endsAt:0,resultEndsAt:0,spinId:''};
  const state={tools:{wheel}};
  publish(state);await pause();
  assert.equal(window.document.querySelector('.wheel-board'),null);
  wheel.phase='spinning';wheel.chosenIndex=1;wheel.chosenText=defaultWheel.items[1].text;wheel.user='Ana';wheel.startedAt=Date.now();wheel.endsAt=Date.now()+2500;wheel.spinId='spin-1';
  publish(state);await until(()=>window.document.querySelector('.wheel-board'));
  assert.equal(window.document.querySelectorAll('.wheel-segment').length,defaultWheel.items.length);
  assert.equal(window.document.querySelectorAll('.wheel-segment-text').length,defaultWheel.items.length);
  assert.match(window.document.querySelector('.wheel-status').textContent,/Ana está girando/);
  assert.ok(window.document.querySelector('audio[src*="wheel-spin"]'));
  const sound=window.document.querySelector('audio[src*="wheel-spin"]');
  await pause();
  sound.dispatchEvent(new window.Event('loadedmetadata'));
  await until(()=>sound.playCalls>0);
  assert.ok(sound.playCalls>0,'The spin sound starts when the wheel spins');
  await until(()=>sound.playbackRate<1);
  assert.ok(sound.playbackRate<1,'The spin sound slows down with the wheel');
  const pointer=window.document.querySelector('.wheel-pointer');
  const pointerAngle=()=>Number((/rotate\((-?[\d.]+)deg\)/.exec(pointer.style.transform)||[])[1]||0);
  await until(()=>Math.abs(pointerAngle())>.5);
  const pointerBefore=pointerAngle();
  await until(()=>Math.abs(pointerAngle()-pointerBefore)>.5);
  assert.ok(Math.abs(pointerAngle()-pointerBefore)>.5,'The pointer moves while the wheel spins');
  assert.equal(window.document.documentElement.classList.contains('wheel-output'),true);
  wheel.phase='result';wheel.endsAt=Date.now();
  publish(state);await until(()=>window.document.querySelector('.wheel-result'));
  assert.equal(window.document.querySelector('.wheel-result-text').textContent,defaultWheel.items[1].text);
  assert.match(window.document.querySelector('.wheel-result').textContent,/Ana/);
  assert.equal(window.document.querySelector('.wheel-board'),null);
  const winSound=window.document.querySelector('audio[src*="wheel-win"]');
  await until(()=>winSound.playCalls>0);
  assert.ok(winSound.playCalls>0,'The win sound plays when the challenge appears');
  await until(()=>sound.pauseCalls>0);
  assert.ok(sound.pauseCalls>0,'The spin sound stops when the result appears');
  wheel.config={...defaultWheel,enabled:false};publish(state);await until(()=>!window.document.querySelector('.wheel-result'));
  wheel.config={...defaultWheel,previewInOutput:true};wheel.phase='idle';wheel.chosenText='';
  publish(state);await until(()=>window.document.querySelector('.wheel-board'));
  assert.match(window.document.querySelector('.wheel-status').textContent,new RegExp(defaultWheel.items.length+' desafíos'));
  disconnect();await until(()=>!window.document.querySelector('.wheel-board'));
});

test('Wheel win sound starts exactly when the spin ends, before the result poll',async t=>{
  const {window,publish,disconnect}=await mount(t,'/?wheel-output=1');
  const wheel={config:structuredClone(defaultWheel),phase:'spinning',chosenIndex:0,chosenText:defaultWheel.items[0].text,user:'Ana',avatar:'',startedAt:Date.now(),endsAt:Date.now()+500,resultEndsAt:0,spinId:'sync-spin'};
  publish({tools:{wheel}});await until(()=>window.document.querySelector('.wheel-board'));
  const winSound=window.document.querySelector('audio[src*="wheel-win"]');
  await until(()=>winSound.playCalls>0);
  assert.ok(winSound.playCalls>0,'The win sound starts at the end of the spin');
  const calls=winSound.playCalls;
  wheel.phase='result';publish({tools:{wheel}});await pause();await pause();
  assert.equal(winSound.playCalls,calls,'The result poll does not replay the win sound');
  disconnect();await pause();
});

test('Wheel route edits the command, adds challenges, spins and saves the example toggle',async t=>{
  const {window,publish,requests}=await mount(t,'/wheel');
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},wheel:{config:structuredClone(defaultWheel),revision:1,phase:'idle',chosenIndex:-1,chosenText:'',user:'',avatar:'',startedAt:0,endsAt:0,resultEndsAt:0,lastResult:null,error:''}}};
  publish(state);await until(()=>window.document.querySelector('.wheel-settings'));
  assert.equal(window.document.querySelector('.nav-item.active').textContent,'Rueda de desafíos');
  const commandLabel=Array.from(window.document.querySelectorAll('.wheel-settings label')).find(el=>el.textContent==='Comando');assert.ok(commandLabel);
  const command=window.document.getElementById(commandLabel.htmlFor);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(command,'!reto');
  command.dispatchEvent(new window.Event('input',{bubbles:true}));
  await until(()=>requests.some(r=>r.url==='/api/wheel/save'));
  assert.equal(requests.find(r=>r.url==='/api/wheel/save').body.command,'!reto');
  const add=Array.from(window.document.querySelectorAll('button')).find(b=>b.textContent==='Añadir desafío');assert.ok(add);
  add.click();
  await until(()=>requests.some(r=>r.url==='/api/wheel/save'&&r.body.items.length===defaultWheel.items.length+1));
  assert.equal(requests.filter(r=>r.url==='/api/wheel/save').at(-1).body.items.at(-1).text,'Nuevo desafío');
  const spin=Array.from(window.document.querySelectorAll('button')).find(b=>b.textContent==='Girar ahora');assert.ok(spin);
  spin.click();await until(()=>requests.some(r=>r.url==='/api/wheel/spin'));
  const previewToggle=Array.from(window.document.querySelectorAll('label')).find(el=>el.textContent==='Ver ejemplo');assert.ok(previewToggle);
  window.document.getElementById(previewToggle.htmlFor).click();
  await until(()=>requests.some(r=>r.url==='/api/wheel/save'&&r.body.previewInOutput===true));
});

test('the subscription editor restores older pending settings and sends a customized preview', async t => {
  const {window,requests,publish}=await mount(t,'/notifications');
  const legacy=structuredClone(defaultNotifications);
  legacy.events.follow.title='Mi saludo pendiente';
  window.localStorage.setItem('live-studio.notifications.pending.v1',JSON.stringify({config:legacy}));
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),queued:0,current:null}}});
  await until(()=>window.document.querySelector('.notifications-settings'));
  assert.equal(window.document.querySelector('.notification-banner strong').textContent,'Mi saludo pendiente');
  const button=Array.from(window.document.querySelectorAll('button')).find(b=>b.textContent==='Super Fan');
  assert.ok(button);button.click();await pause();
  assert.equal(window.document.querySelector('.notification-banner strong').textContent,'¡Nuevo Super Fan!');
  const title=window.document.querySelector('.notifications-settings input:not([type])');
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(title,'Bienvenido {usuario}');
  title.dispatchEvent(new window.Event('input',{bubbles:true}));await pause();
  Array.from(window.document.querySelectorAll('button')).find(b=>b.textContent==='Enviar prueba al directo').click();
  await until(()=>requests.some(r=>r.url==='/api/notifications/test'));
  const preview=requests.find(r=>r.url==='/api/notifications/test').body;
  assert.equal(preview.type,'sub');assert.equal(preview.config.events.sub.copy.tiktok.title,'Bienvenido {usuario}');
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'));
  assert.equal(requests.find(r=>r.url==='/api/notifications/save').body.events.follow.title,'Mi saludo pendiente');
});
test('shared alert platform switches can turn a source off', async t => {
  const { window, requests, publish } = await mount(t, '/notifications');
  const state = {
    token: 'test', settings: { ...defaults, Platforms: ['tiktok', 'twitch'] },
    tts: { resources: {}, queued: 0 }, events: [],
    tools: { layout: {}, ads: {}, notifications: { config: structuredClone(defaultNotifications), queued: 0, current: null } },
  };
  publish(state);
  await until(() => window.document.querySelector('.notification-source-toggles'));
  const label = [...window.document.querySelectorAll('.notification-source-toggles label')].find(element => element.textContent === 'Avisar en Twitch');
  assert.ok(label);
  window.document.getElementById(label.htmlFor).click();
  await until(() => requests.some(request => request.url === '/api/notifications/save' && request.body.events.follow.sources.length === 1 && request.body.events.follow.sources[0] === 'tiktok'));
});
async function until(check,attempts=80) { for(let i=0;i<attempts;i++){if(check())return;await pause();}assert.ok(check()); }
async function mount(t, route) {
  const dom = new JSDOM('<div id="root"></div>', {url:'http://127.0.0.1:17900'+route,runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>dom.window.close()); const {window}=dom; let stream, latest=null, offline=false, polls=0; const requests=[];
  window.structuredClone=structuredClone;
  window.__BAMBALINAS_POLL_MS__=5;
  window.HTMLMediaElement.prototype.play=function(){this.playCalls=(this.playCalls||0)+1;return Promise.resolve();};
  window.HTMLMediaElement.prototype.pause=function(){this.pauseCalls=(this.pauseCalls||0)+1;};
  window.HTMLMediaElement.prototype.load=function(){};
  window.EventSource=class { constructor(){stream=this;} close(){} };
  window.ResizeObserver=class {observe(){}unobserve(){}disconnect(){}};
  window.fetch=async (url,options={})=>{
    if(String(url).startsWith('/api/output')){polls++;if(offline)throw new Error('sin conexión');return {ok:true,status:200,headers:{get:()=>null},json:async()=>structuredClone(latest??{tools:{}})};}
    const body=JSON.parse(options.body);requests.push({url,body});const kind=body.kind||'image';return {ok:true,json:async()=>({ok:true,...(url==='/api/notifications/upload'?{[kind]:'/notification-assets/'+'a'.repeat(64)+'.'+({image:'gif',video:'mp4',audio:'mp3'})[kind]}:{})})};
  };
  const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  window.eval(fs.readFileSync(new URL('../dist'+html.match(/src="([^"]+\.js)"/)[1],import.meta.url),'utf8'));
  await until(()=>stream||polls>0);
  return {window,requests,publish:state=>{latest=state;offline=false;if(stream)stream.onmessage({data:JSON.stringify(state)});},disconnect:()=>{if(stream)stream.onerror();else offline=true;}};
}
test('the alert editor opens a live server from an older version without the new event types',async t=>{
  const {window,publish}=await mount(t,'/notifications');
  const legacy=structuredClone(defaultNotifications);
  for(const type of ['join','sub','chest'])delete legacy.events[type];
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:legacy,queued:0,current:null}}});
  await until(()=>window.document.querySelector('.notification-types'));
  assert.deepEqual([...window.document.querySelectorAll('.notification-types button')].map(button=>button.textContent),['Nuevo seguidor','Regalo','Compartido','Super Fan','Nueva entrada','Cofre']);
  assert.equal(window.document.querySelector('.notification-banner strong').textContent,'¡Gracias por seguirme!');
});
test('notification editor preserves drafts, saves configuration and sends explicit previews',async t=>{
  const {window,requests,publish}=await mount(t,'/notifications');
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),queued:0,current:null}}};
  publish(state);await until(()=>window.document.querySelector('.notifications-settings'));
  assert.equal(window.document.querySelector('.nav-item.active').textContent,'Alertas del directo');
  const title=window.document.querySelector('.notifications-settings input:not([type])');
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(title,'Hola {usuario}');
  title.dispatchEvent(new window.Event('input',{bubbles:true}));await pause();
  publish(state);await pause();assert.equal(title.value,'Hola {usuario}');
  assert.equal(window.document.querySelector('.notification-banner strong').textContent,'Hola María');
  const click=async text=>{const button=Array.from(window.document.querySelectorAll('button')).find(b=>b.textContent===text);assert.ok(button);button.click();await pause();};
  assert.equal(window.document.querySelectorAll('.notification-attachments input[type=file]').length,3);
  assert.equal(window.document.querySelector('.notification-attachments input:not([type=file])'),null);
  assert.equal(window.document.querySelector('.notification-attachments input[type=file]').closest('details'),null);
  window.Image=class {set src(value){queueMicrotask(()=>this.onload());}};
  const fileInput=window.document.querySelector('.notifications-settings input[type=file]');
  Object.defineProperty(fileInput,'files',{value:[new window.File(['GIF89a'],'alert.gif',{type:'image/gif'})]});
  fileInput.dispatchEvent(new window.Event('change',{bubbles:true}));
  await until(()=>requests.some(r=>r.url==='/api/notifications/upload'));
  assert.match(requests.find(r=>r.url==='/api/notifications/upload').body.data,/^data:image\/gif;base64,/);
  const designTab = [...window.document.querySelectorAll('[role="tab"]')].find(tab => tab.textContent === 'Diseño');
  designTab.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  await until(() => designTab.getAttribute('aria-selected') === 'true');
  assert.equal(window.document.querySelector('[data-panel="content"]').hidden,true);
  assert.deepEqual([...window.document.querySelectorAll('.notification-design-tabs [role="tab"]')].map(tab => tab.textContent), ['Estructura', 'Colores', 'Medidas', 'Tipografía', 'CSS']);
  assert.equal(window.document.querySelector('.notification-design-tabs [role="tab"][aria-selected="true"]').textContent, 'Estructura');
  const custom=Array.from(window.document.querySelectorAll('.notifications-settings label')).find(label=>label.textContent==='Diseño propio para esta alerta');
  window.document.getElementById(custom.htmlFor).click();await pause();
  const layoutLabel=Array.from(window.document.querySelectorAll('.notifications-settings label')).find(label=>label.textContent==='Distribución');
  const layout=window.document.getElementById(layoutLabel.htmlFor);layout.value='top';layout.dispatchEvent(new window.Event('change',{bubbles:true}));await pause();
  assert.ok(window.document.querySelector('.notification-banner.layout-top'));
  await click('Regalo');assert.ok(window.document.querySelector('.notification-banner img'));
  assert.ok(window.document.querySelector('.notification-banner.layout-left'));
  await click('Nuevo seguidor');assert.ok(window.document.querySelector('.notification-banner.layout-top img'));
  await click('Enviar prueba al directo');
  const preview=requests.find(r=>r.url==='/api/notifications/test');
  assert.equal(preview.body.type,'follow');assert.equal(preview.body.config.events.follow.title,'Hola {usuario}');
  assert.match(preview.body.config.events.follow.image,/\.gif$/);
  assert.equal(preview.body.config.events.follow.appearance.layout,'top');
  assert.equal(requests.some(r=>r.url==='/api/notifications/save'),false);
  assert.ok(![...window.document.querySelectorAll('button')].some(button=>button.textContent==='Guardar notificaciones'));
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'));
  assert.equal(title.value,'Hola {usuario}','Saving must not revert the draft before SSE acknowledges it');
  const saved=requests.find(r=>r.url==='/api/notifications/save').body;
  state.tools.notifications.config=saved;publish(state);
  await until(()=>window.document.querySelector('.notifications-studio .module-header-actions .badge')?.textContent==='Guardado');
  assert.equal(window.document.querySelector('.notifications-studio .module-header-actions .badge').textContent,'Guardado');
  assert.equal(window.document.querySelector('.notifications-studio .module-header a').href,'http://127.0.0.1:17900/?notifications-output=1#tiktok.studio');
});
test('media pickers restore the bundled default image and audio',async t=>{
  const {window,publish}=await mount(t,'/notifications');
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),queued:0,current:null}}});
  await until(()=>window.document.querySelector('.notifications-settings'));
  const click=async text=>{const button=Array.from(window.document.querySelectorAll('button')).find(b=>b.textContent===text);assert.ok(button,text);button.click();await pause();};
  await click('Quitar imagen');
  assert.equal(window.document.querySelector('.notification-banner img'),null);
  await click('Reiniciar imagen');
  assert.match(window.document.querySelector('.notification-banner img').getAttribute('src'),/\/0535d7a26c5a82d3c465e70643280349fb80a71710f6c7e6fdad90e868d51420\.webp$/);
  const sound=()=>Array.from(window.document.querySelectorAll('.notification-media-summary-copy')).map(node=>node.textContent).find(text=>text.startsWith('Sonido'));
  await click('Quitar audio');
  assert.match(sound(),/Sin sonido/);
  await click('Reiniciar audio');
  assert.match(sound(),/alerta_1_seguidor\.mp3/);
});
test('notification output is empty when idle, renders escaped events and plays each alert for its full duration',async t=>{
  const {window,publish,disconnect}=await mount(t,'/?notifications-output=1');
  const state={tools:{notifications:{current:null}}};publish(state);await pause();
  assert.ok(window.document.documentElement.classList.contains('notifications-output'));
  assert.equal(window.document.documentElement.style.colorScheme,'normal','Embedded output must not inherit the dashboard dark color scheme');
  assert.equal(window.document.querySelector('.notification-banner'),null);
  state.tools.notifications.current={id:'one',type:'gift',title:'<img src=x onerror=alert(1)>',message:'Gracias',style:{...defaultNotifications,textShadow:true,duration:.3},expiresAt:Date.now()+5000};
  publish(state);await until(()=>window.document.querySelector('.notification-banner'));
  const banner=window.document.querySelector('.notification-banner');assert.equal(banner.querySelector('img'),null);
  assert.ok(banner.querySelector('.notification-copy').style.textShadow);
  publish(state);await pause();assert.equal(window.document.querySelector('.notification-banner'),banner,'SSE must not replay animation');
  state.tools.notifications.current={...state.tools.notifications.current,id:'expired',expiresAt:Date.now()-1000};
  publish(state);await pause();assert.equal(window.document.querySelector('.notification-banner'),banner,'An alert already expired in the centre is not replayed');
  await until(()=>!window.document.querySelector('.notification-banner'));
  state.tools.notifications.current={...state.tools.notifications.current,id:'two',expiresAt:Date.now()+5000};publish(state);
  await until(()=>window.document.querySelector('.notification-banner'));disconnect();
  await until(()=>!window.document.querySelector('.notification-banner'));
});
test('a queued alert waits for the current one instead of cutting it and a skip replaces it',async t=>{
  const {window,publish}=await mount(t,'/?notifications-output=1');
  const base={type:'follow',message:'Gracias',style:{...defaultNotifications,duration:.4},expiresAt:Date.now()+20000};
  const showAlert=(current,queueEpoch=0)=>publish({tools:{notifications:{queueEpoch,current}}});
  showAlert({...base,id:'first',title:'Primera'});
  await until(()=>window.document.querySelector('.notification-banner strong')?.textContent==='Primera');
  const first=window.document.querySelector('.notification-banner');
  showAlert({...base,id:'second',title:'Segunda'});
  await pause();
  assert.equal(window.document.querySelector('.notification-banner'),first,'La alerta en pantalla no se corta');
  assert.equal(first.querySelector('strong').textContent,'Primera');
  await until(()=>window.document.querySelector('.notification-banner strong')?.textContent==='Segunda');
  const second=window.document.querySelector('.notification-banner');
  assert.notEqual(second,first);
  showAlert({...base,id:'third',title:'Tercera'},1);
  await until(()=>window.document.querySelector('.notification-banner strong')?.textContent==='Tercera');
  assert.notEqual(window.document.querySelector('.notification-banner'),second,'Saltar descarta la alerta en pantalla');
});

test('video trimmer constrains the selected clip to the alert duration and saves audio volume',async t=>{
  const {window,requests,publish}=await mount(t,'/notifications');
  const config=structuredClone(defaultNotifications);
  Object.assign(config.events.follow,{video:'/notification-assets/'+'b'.repeat(64)+'.mp4',videoDuration:60,videoStart:0,videoEnd:6,audio:'/notification-assets/'+'c'.repeat(64)+'.mp3',volume:35});
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config,queued:0,current:null}}});
  await until(()=>window.document.querySelector('.alert-video-trimmer'));
  const inputFor=label=>{const node=Array.from(window.document.querySelectorAll('.notifications-studio label')).find(l=>l.textContent===label);assert.ok(node,label);return window.document.getElementById(node.htmlFor);};
  const set=async(label,value)=>{const input=inputFor(label);Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,String(value));input.dispatchEvent(new window.Event('input',{bubbles:true}));await pause();};
  await set('Inicio',12);assert.equal(inputFor('Fin').value,'18');
  await set('Fin',50);assert.equal(inputFor('Fin').value,'18');
  await set('Duración',4);await until(()=>inputFor('Fin').value==='16');
  assert.equal(inputFor('Volumen').value,'35');
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'));
  const saved=requests.find(r=>r.url==='/api/notifications/save');assert.ok(saved);
  assert.equal(saved.body.events.follow.videoStart,12);assert.equal(saved.body.events.follow.videoEnd,16);assert.equal(saved.body.events.follow.volume,35);
});

test('audio trimmer saves the selected fragment and respects the alert duration',async t=>{
  const {window,requests,publish}=await mount(t,'/notifications');
  const config=structuredClone(defaultNotifications);
  Object.assign(config.events.follow,{audio:'/notification-assets/'+'c'.repeat(64)+'.mp3',audioName:'voz.mp3',audioDuration:12,audioStart:0,audioEnd:6,volume:55});
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config,queued:0,current:null}}});
  await until(()=>window.document.querySelector('.alert-audio-trimmer'));
  const inputFor=label=>{const node=Array.from(window.document.querySelectorAll('label')).find(l=>l.textContent===label);assert.ok(node,label);return window.document.getElementById(node.htmlFor);};
  const sliderFor=label=>{const node=window.document.querySelector(`[role="slider"][aria-label="${label}"]`);assert.ok(node,label);return node;};
  const set=async(label,value)=>{const input=inputFor(label);Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,String(value));input.dispatchEvent(new window.Event('input',{bubbles:true}));await pause();};
  await set('Inicio del audio',2);
  assert.equal(inputFor('Fin del audio').value,'8');
  assert.equal(sliderFor('Inicio del audio').getAttribute('aria-valuenow'),'2');
  assert.equal(sliderFor('Fin del audio').getAttribute('aria-valuenow'),'8');
  await set('Fin del audio',20);
  assert.equal(inputFor('Fin del audio').value,'8');
  assert.equal(sliderFor('Fin del audio').getAttribute('aria-valuenow'),'8');
  await set('Fin del audio',7);
  assert.equal(sliderFor('Fin del audio').getAttribute('aria-valuenow'),'7');
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'&&r.body.events.follow.audioStart===2&&r.body.events.follow.audioEnd===7));
  const saved=requests.find(r=>r.url==='/api/notifications/save'&&r.body.events.follow.audioStart===2&&r.body.events.follow.audioEnd===7).body.events.follow;
  assert.equal(saved.audioStart,2);assert.equal(saved.audioEnd,7);assert.equal(saved.audioDuration,12);assert.equal(saved.volume,55);
});

test('output starts media at the trim point, never replays on SSE and stops on clear',async t=>{
  const {window,publish}=await mount(t,'/?notifications-output=1');
  const current={id:'media',type:'follow',title:'Hola',message:'Gracias',style:defaultNotifications,video:'/notification-assets/'+'b'.repeat(64)+'.mp4',videoStart:10,videoEnd:16,videoMuted:true,audio:'/notification-assets/'+'c'.repeat(64)+'.mp3',audioStart:3,audioEnd:5,audioDuration:10,volume:25,expiresAt:Date.now()+6000};
  const state={tools:{notifications:{current}}};publish(state);
  await until(()=>window.document.querySelector('video'));await pause();
  const video=window.document.querySelector('video'),audio=window.document.querySelector('audio');
  video.dispatchEvent(new window.Event('loadedmetadata'));audio.dispatchEvent(new window.Event('loadedmetadata'));await pause();
  assert.equal(video.currentTime,10);assert.equal(audio.volume,.25);
  assert.equal(audio.currentTime,3);
  assert.equal(video.playCalls,1);assert.equal(audio.playCalls,1);
  publish(state);await pause();assert.equal(video.playCalls,1);assert.equal(audio.playCalls,1);
  video.currentTime=16;video.dispatchEvent(new window.Event('timeupdate'));assert.ok(video.pauseCalls>=1);
  audio.currentTime=5;audio.dispatchEvent(new window.Event('timeupdate'));assert.ok(audio.pauseCalls>=1);
  publish({tools:{notifications:{queueEpoch:1,current:null}}});await until(()=>!window.document.querySelector('video'));assert.ok(audio.pauseCalls>=1);assert.equal(window.document.querySelector('video'),null);
});

test('video and audio picker uploads attach to their event and initialize a bounded trim',async t=>{
  const {window,requests,publish}=await mount(t,'/notifications');
  const create=window.document.createElement.bind(window.document);
  window.document.createElement=(tag,...args)=>{const node=create(tag,...args);if(tag==='video'){
    Object.defineProperty(node,'duration',{get:()=>43.75});
    Object.defineProperty(node,'src',{set(value){node.setAttribute('src',value);queueMicrotask(()=>node.onloadedmetadata?.());},get(){return node.getAttribute('src');}});
  }return node;};
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),queued:0,current:null}}});
  await until(()=>window.document.querySelector('.notifications-settings'));
  const upload=async(kind,name,mime)=>{const input=window.document.querySelector(`input[type=file][accept*="${kind}"]`);Object.defineProperty(input,'files',{value:[new window.File(['test'],name,{type:mime})]});input.dispatchEvent(new window.Event('change',{bubbles:true}));};
  await upload('video','intro.mp4','video/mp4');await until(()=>window.document.querySelector('.alert-video-trimmer'));
  assert.match(window.document.querySelector('.alert-video-trimmer').textContent,/43.8 s/);
  await upload('audio','sound.mp3','audio/mpeg');await until(()=>window.document.querySelector('.notifications-settings input[type=range][max="100"]'));

  await until(()=>requests.some(r=>r.url==='/api/notifications/save'));
  const event=requests.find(r=>r.url==='/api/notifications/save').body.events.follow;
  assert.equal(event.videoStart,0);assert.equal(event.videoEnd,6);assert.equal(event.videoDuration,43.75);
  assert.equal(event.videoName,'intro.mp4');assert.equal(event.audioName,'sound.mp3');
  assert.match(event.audio,/\.mp3$/);
});

test('notification output ignores external media from a stale event',async t=>{
  const {window,publish}=await mount(t,'/?notifications-output=1');
  publish({tools:{notifications:{current:{id:'legacy',type:'follow',title:'Hola',message:'Gracias',style:defaultNotifications,
    video:'https://example.com/video.mp4',image:'https://example.com/image.gif',audio:'https://example.com/audio.mp3',expiresAt:Date.now()+6000}}}});
  await until(()=>window.document.querySelector('.notification-banner'));
  assert.equal(window.document.querySelector('.output-stage img, .output-stage video, .output-stage audio, .output-stage iframe'),null);
});

test('local GIF without MIME above 5 MB replaces a previous video and reports bad files inline',async t=>{
  const {window,requests,publish}=await mount(t,'/notifications');
  const config=structuredClone(defaultNotifications);config.events.follow.video='/notification-assets/'+'b'.repeat(64)+'.mp4';
  window.Image=class{set src(value){assert.match(value,/^data:image\/gif;base64,/);queueMicrotask(()=>this.onload?.());}};
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config,queued:0,current:null}}});
  await until(()=>window.document.querySelector('.notification-banner video'));
  const input=window.document.querySelector('input[type=file][accept*=gif]');
  Object.defineProperty(input,'files',{configurable:true,value:[new window.File(['GIF89a',new Uint8Array(6*1024*1024)],'animation.GIF',{type:''})]});
  input.dispatchEvent(new window.Event('change',{bubbles:true}));
  await until(()=>window.document.querySelector('.notification-banner img'));
  assert.equal(window.document.querySelector('.notification-banner video'),null);
  const uploaded=requests.find(r=>r.url==='/api/notifications/upload');assert.match(uploaded.body.data,/^data:image\/gif;base64,/);
  const before=requests.length;
  Object.defineProperty(input,'files',{configurable:true,value:[new window.File(['not an image'],'bad.gif',{type:'image/gif'})]});
  input.dispatchEvent(new window.Event('change',{bubbles:true}));
  await until(()=>window.document.querySelector('.alert-media-picker .error'));
  assert.match(window.document.querySelector('.alert-media-picker .error').textContent,/contenido/);
  assert.equal(requests.length,before);
  assert.ok(window.document.querySelector('.notification-banner img'));
});

test('pending notification edits survive a page reload and retry saving to disk',async t=>{
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),revision:100,queued:0,current:null}}};
  const first=await mount(t,'/notifications');first.publish(state);await until(()=>first.window.document.querySelector('.notifications-settings'));
  const input=first.window.document.querySelector('.notifications-settings input:not([type])');
  Object.getOwnPropertyDescriptor(first.window.HTMLInputElement.prototype,'value').set.call(input,'Recuperado tras recargar');input.dispatchEvent(new first.window.Event('input',{bubbles:true}));await pause();
  const backup=first.window.localStorage.getItem('live-studio.notifications.pending.v1');assert.ok(backup);first.window.close();
  const second=await mount(t,'/notifications');second.window.localStorage.setItem('live-studio.notifications.pending.v1',backup);
  let attempts=0;
  second.window.fetch=async()=>{attempts++;return {ok:false,json:async()=>({error:'Disco ocupado'})};};
  second.publish(state);await until(()=>second.window.document.querySelector('.notifications-settings'));
  const restored=second.window.document.querySelector('.notifications-settings input:not([type])');assert.equal(restored.value,'Recuperado tras recargar');
  await until(()=>attempts>0);assert.ok(second.window.localStorage.getItem('live-studio.notifications.pending.v1'));
  second.publish(state);await pause();assert.equal(restored.value,'Recuperado tras recargar');
  let saved;
  second.window.fetch=async(url,options)=>{saved=JSON.parse(options.body);return {ok:true,json:async()=>({ok:true,notificationRevision:200})};};
  await until(()=>saved,200);
  await until(()=>!second.window.localStorage.getItem('live-studio.notifications.pending.v1'));
  second.publish(state);await pause();assert.equal(restored.value,'Recuperado tras recargar');
  const third=await mount(t,'/notifications');third.publish({...state,tools:{...state.tools,notifications:{...state.tools.notifications,config:saved,revision:200}}});await until(()=>third.window.document.querySelector('.notifications-settings'));
  assert.equal(third.window.document.querySelector('.notifications-settings input:not([type])').value,'Recuperado tras recargar');
});

test('text shadow, transparent border, animations and installed fonts are retained by autosave',async t=>{
  const {window,requests,publish}=await mount(t,'/notifications');const fontId='a'.repeat(24);
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),fonts:{items:[{id:fontId,name:'Montserrat'}]},revision:1,queued:0,current:null}}});
  await until(()=>window.document.querySelector('.notifications-settings'));
  const field=label=>{const node=Array.from(window.document.querySelectorAll('label')).find(l=>l.textContent===label);assert.ok(node,label);return window.document.getElementById(node.htmlFor);};
  const copy=window.document.querySelector('.notification-copy');
  assert.equal(copy.style.textShadow,'');
  field('Sombra del texto').click();await pause();
  assert.ok(copy.style.textShadow);
  field('Borde transparente').click();await pause();
  for(const [label,value] of [['Animación de entrada','bounce'],['Tipografía','google:'+fontId]]){const select=field(label);select.value=value;select.dispatchEvent(new window.Event('change',{bubbles:true}));await pause();}
  assert.equal(window.document.querySelector('.notification-banner').style.borderColor,'rgba(185, 246, 120, 0)');
  assert.ok(window.document.querySelector('.notification-banner.animate-bounce'));
  assert.ok(window.document.head.querySelector('link[href="/notification-fonts/'+fontId+'.css"]'));
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'));
  const saved=requests.filter(r=>r.url==='/api/notifications/save').at(-1).body;assert.equal(saved.borderOpacity,0);assert.equal(saved.fontFamily,'google:'+fontId);assert.equal(saved.animation,'bounce');
  assert.equal(saved.textShadow,true);
  field('Sombra del texto').click();await pause();
  assert.equal(copy.style.textShadow,'');
});

test('notification autosave serializes saves and preserves edits made during a pending request',async t=>{
  const {window,publish}=await mount(t,'/notifications');
  const state={token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),revision:1,queued:0,current:null}}};
  const pending=[];
  window.fetch=(url,options)=>new Promise(resolve=>pending.push({url,body:JSON.parse(options.body),resolve}));
  publish(state);await until(()=>window.document.querySelector('.notifications-settings'));
  const title=window.document.querySelector('.notifications-settings input:not([type])');
  const edit=value=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(title,value);title.dispatchEvent(new window.Event('input',{bubbles:true}));};
  edit('Primera edición');await until(()=>pending.length===1);
  edit('Última edición');await pause();assert.equal(pending.length,1);
  pending[0].resolve({ok:true,json:async()=>({ok:true,notificationRevision:2})});
  publish({...state,tools:{...state.tools,notifications:{...state.tools.notifications,config:pending[0].body,revision:2}}});
  await until(()=>pending.length===2);assert.equal(title.value,'Última edición');assert.equal(pending[1].body.events.follow.title,'Última edición');
  pending[1].resolve({ok:true,json:async()=>({ok:true,notificationRevision:3})});
  await until(()=>!window.localStorage.getItem('live-studio.notifications.pending.v1'));
  publish(state);await pause();assert.equal(title.value,'Última edición');
});

test('installing a Google font selects its local family and autosaves it',async t=>{
  const {window,publish}=await mount(t,'/notifications');const requests=[],id='b'.repeat(24);
  window.fetch=async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return {ok:true,json:async()=>url==='/api/notifications/fonts/install'?{ok:true,id,name:'Montserrat'}:{ok:true,notificationRevision:2}};};
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),revision:1,fonts:{items:[]},queued:0,current:null}}});
  await until(()=>window.document.querySelector('.typography-picker .typography-search-input'));
  const input=window.document.querySelector('.typography-picker .typography-search-input');Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'Montserrat');input.dispatchEvent(new window.Event('input',{bubbles:true}));await pause();
  input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'));
  assert.equal(requests.find(r=>r.url==='/api/notifications/fonts/install').body.name,'Montserrat');
  assert.equal(requests.find(r=>r.url==='/api/notifications/save').body.fontFamily,'google:'+id);
  assert.ok(window.document.head.querySelector('link[href="/notification-fonts/'+id+'.css"]'));
});
test('the typography picker searches Google Fonts, renders results and installs suggested families',async t=>{
  const {window,publish}=await mount(t,'/notifications');const requests=[],id='c'.repeat(24),suggestionId='d'.repeat(24);
  window.fetch=async(url,options)=>{
    const body=JSON.parse(options.body);requests.push({url,body});
    if(url==='/api/notifications/fonts/search')return {ok:true,json:async()=>({ok:true,items:[{name:'Montserrat'},{name:'Montserrat Alternates'}]})};
    if(url==='/api/notifications/fonts/install')return {ok:true,json:async()=>({ok:true,id:body.name==='Anton'?suggestionId:id,name:body.name})};
    return {ok:true,json:async()=>({ok:true,notificationRevision:2})};
  };
  publish({token:'test',settings:defaults,tts:{resources:{},queued:0},events:[],tools:{layout:{},ads:{},notifications:{config:structuredClone(defaultNotifications),revision:1,fonts:{items:[]},queued:0,current:null}}});
  await until(()=>window.document.querySelector('.typography-picker .typography-search-input'));
  const picker=window.document.querySelector('.typography-picker'),input=picker.querySelector('.typography-search-input');
  assert.deepEqual([...picker.querySelectorAll('.typography-suggestion')].map(button=>button.textContent),['Anton','BUNGEE','Dela Gothic One']);
  assert.ok([...picker.querySelectorAll('.typography-suggestion')].every(button=>button.style.fontWeight==='700'));
  const weightSelect=[...picker.querySelectorAll('.field')].find(field=>field.querySelector('label')?.textContent==='Grosor').querySelector('select');
  Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set.call(weightSelect,'400');weightSelect.dispatchEvent(new window.Event('change',{bubbles:true}));await pause();
  assert.ok([...picker.querySelectorAll('.typography-suggestion')].every(button=>button.style.fontWeight==='400'));
  Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set.call(weightSelect,'700');weightSelect.dispatchEvent(new window.Event('change',{bubbles:true}));await pause();
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'Mont');input.dispatchEvent(new window.Event('input',{bubbles:true}));
  await until(()=>requests.some(r=>r.url==='/api/notifications/fonts/search'));
  assert.equal(requests.find(r=>r.url==='/api/notifications/fonts/search').body.query,'Mont');
  await until(()=>picker.querySelectorAll('.typography-search-option').length===2);
  [...picker.querySelectorAll('.typography-search-option')].find(button=>button.textContent==='Montserrat Alternates').click();
  await until(()=>requests.some(r=>r.url==='/api/notifications/fonts/install'));
  assert.equal(requests.find(r=>r.url==='/api/notifications/fonts/install').body.name,'Montserrat Alternates');
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'&&r.body.fontFamily==='google:'+id));
  await until(()=>!picker.querySelector('.typography-search-menu'));
  const anton=[...picker.querySelectorAll('.typography-suggestion')].find(button=>button.textContent==='Anton');
  await until(()=>!anton.disabled);anton.click();
  await until(()=>requests.some(r=>r.url==='/api/notifications/fonts/install'&&r.body.name==='Anton'));
  await until(()=>requests.some(r=>r.url==='/api/notifications/save'&&r.body.fontFamily==='google:'+suggestionId));
  assert.ok(window.document.head.querySelector('link[href="/notification-fonts/'+id+'.css"]'));
  assert.ok(window.document.head.querySelector('link[href="/notification-fonts/'+suggestionId+'.css"]'));
});

test('ad editor submits Home and Ctrl+Delete from the scene shortcut fields', async t => {
  const { window, publish, requests } = await mount(t, '/ads');
  const config = { minutes: 5, shuffle: false, homeKey: '', adsKey: '' };
  const ads = { config, url: '/?ads-output=1', videos: [{id:'a', name:'A', duration:2}] };
  publish({ token:'test', settings:defaults, tts:{resources:{}}, events:[], tools:{layout:{}, ads} });
  await until(() => window.document.querySelectorAll('.ads-key-picker').length === 2);
  const [adPicker, homePicker] = window.document.querySelectorAll('.ads-key-picker');
  const choose = (group, key) => {
    const dropdown = group.querySelector('select');
    dropdown.value = key;
    dropdown.dispatchEvent(new window.Event('change', {bubbles:true}));
  };
  const toggle = (group, label) => [...group.querySelectorAll('button')].find(button => button.textContent === label).click();
  choose(adPicker, 'Delete');
  toggle(adPicker, 'Ctrl');
  choose(homePicker, 'Home');
  await pause();
  Array.from(window.document.querySelectorAll('button')).find(b => b.textContent === 'Iniciar programación').click();
  await until(() => requests.some(r => r.url === '/api/ads/arm'));
  assert.deepEqual(requests.find(r => r.url === '/api/ads/arm').body, {...config, homeKey:'Home', adsKey:'Ctrl+Delete'});
});

test('ad editor links to the output and reuses a connected output for tests', async t => {
  const { window, publish, requests } = await mount(t, '/ads');
  const ads = { config: { minutes: 5, shuffle: false, homeKey: '', adsKey: '' }, url: '/?ads-output=1', videos: [{id:'a', name:'A', duration:2}] };
  const snapshot = { token:'test', settings:defaults, tts:{resources:{}}, events:[], tools:{layout:{}, ads} };
  const click = label => [...window.document.querySelectorAll('button')].find(b => b.textContent === label).click();
  const actions = () => requests.map(r => r.url).filter(url => url.startsWith('/api/ads/'));
  publish(snapshot);
  await until(() => window.document.querySelector('.ads-output-card'));
  const open = [...window.document.querySelectorAll('a')].find(link => link.textContent === 'Abrir salida');
  assert.ok(open, 'Falta el enlace para abrir la salida');
  assert.equal(open.getAttribute('href'), 'http://127.0.0.1:17900/?ads-output=1');
  click('Probar salida');
  await until(() => actions().length === 2);
  publish({ ...snapshot, adsOutputConnected: true });
  await pause();
  click('Probar salida');
  await until(() => actions().length === 3);
  assert.deepEqual(actions(), ['/api/ads/open-output', '/api/ads/test', '/api/ads/test']);
});

test('scene key picker saves Shift+PageDown with Delete or Backquote', async t => {
  const { window, publish, requests } = await mount(t, '/ads');
  const config = {minutes:5, shuffle:false, adsKey:'', homeKey:''};
  publish({token:'test', settings:defaults, tts:{resources:{}}, events:[], tools:{ layout:{}, ads:{config, videos:[], url:'/?ads-output=1'} }});
  await until(() => window.document.querySelectorAll('.ads-key-picker').length === 2);
  const [ads, home] = window.document.querySelectorAll('.ads-key-picker');
  function select(group, key) {
    const dropdown = group.querySelector('select');
    dropdown.value = key;
    dropdown.dispatchEvent(new window.Event('change', {bubbles:true}));
  }
  select(home, 'PageDown');
  [...home.querySelectorAll('button')].find(button => button.textContent === 'Shift').click();
  await pause();
  for (const key of ['Delete', '`']) {
    select(ads, key);
    await pause();
    [...window.document.querySelectorAll('button')].find(b => b.textContent === 'Guardar ajustes').click();
    await until(() => requests.some(r => r.url === '/api/ads/bindings' && r.body.adsKey === key));
    assert.deepEqual(requests.at(-1).body, {adsKey:key, homeKey:'Shift+PageDown', outputWidth:1080, outputHeight:1920});
  }
});

test('ad queue selects every video and deletes them in bulk', async t => {
  const { window, publish, requests } = await mount(t, '/ads');
  const videos = [
    { id: 'a', name: 'A', duration: 2, mime: 'video/mp4' },
    { id: 'b', name: 'B', duration: 3, mime: 'video/mp4' },
  ];
  publish({ token:'test', settings:defaults, tts:{resources:{}}, events:[], tools:{ layout:{}, ads:{ config:{ minutes:5, shuffle:false, adsKey:'', homeKey:'', outputWidth:1080, outputHeight:1920 }, videos, url:'/?ads-output=1' } } });
  await until(() => window.document.querySelector('.ads-video-list'));
  window.document.querySelector('input[aria-label="Seleccionar todos los videos"]').click();
  await pause();
  assert.equal(window.document.querySelectorAll('.ads-video-list li.is-selected').length, 2);
  [...window.document.querySelectorAll('button')].find(button => button.textContent.startsWith('Eliminar')).click();
  await until(() => window.document.querySelector('.ads-confirm'));
  [...window.document.querySelectorAll('.ads-confirm button')].find(button => button.textContent === 'Eliminar videos').click();
  await until(() => requests.some(request => request.url === '/api/ads/edit'));
  assert.deepEqual(requests.find(request => request.url === '/api/ads/edit').body, { operation: 'remove-many', ids: ['a', 'b'] });
});

test('ad output size and aspect ratio update the draft and save with the bindings', async t => {
  const { window, publish, requests } = await mount(t, '/ads');
  const config = { minutes:5, shuffle:false, adsKey:'Delete', homeKey:'Home', outputWidth:1080, outputHeight:1920 };
  publish({ token:'test', settings:defaults, tts:{resources:{}}, events:[], tools:{ layout:{}, ads:{ config, videos:[], url:'/?ads-output=1' } } });
  await until(() => window.document.querySelector('input[aria-label="Ancho de salida"]'));
  const ratio = [...window.document.querySelectorAll('.ads-panel select')].find(select => [...select.options].some(option => option.value === '9:16'));
  ratio.value = '16:9';
  ratio.dispatchEvent(new window.Event('change', { bubbles:true }));
  await pause();
  assert.equal(window.document.querySelector('input[aria-label="Ancho de salida"]').value, '1080');
  assert.equal(window.document.querySelector('input[aria-label="Alto de salida"]').value, '608');
  [...window.document.querySelectorAll('button')].find(button => button.textContent === 'Guardar ajustes').click();
  await until(() => requests.some(request => request.url === '/api/ads/bindings'));
  assert.deepEqual(requests.find(request => request.url === '/api/ads/bindings').body, { adsKey:'Delete', homeKey:'Home', outputWidth:1080, outputHeight:608 });
});

test('ad editor offers detected TikTok scenes and tests the chosen shortcut', async t => {
  const { window, publish, requests } = await mount(t, '/ads');
  const config = { minutes: 5, shuffle: false, adsKey: '', homeKey: '' };
  const scenes = [
    { id: 'lol', name: 'League of Legends', orientation: 'vertical', hotkey: 'Ctrl+`' },
    { id: 'ads', name: 'Anuncios', orientation: 'vertical', hotkey: 'Shift+PageDown' },
  ];
  publish({ token:'test', settings:defaults, tts:{resources:{}}, events:[], tools:{ layout:{}, ads:{ config, url:'/?ads-output=1', videos:[], scenes } } });
  await until(() => window.document.querySelectorAll('.ads-binding select').length === 2);
  const [adsSelect] = window.document.querySelectorAll('.ads-binding select');
  assert.ok([...adsSelect.options].some(option => option.textContent === 'Anuncios · Shift+PageDown'));
  adsSelect.value = 'Shift+PageDown';
  adsSelect.dispatchEvent(new window.Event('change', { bubbles:true }));
  await pause();
  assert.match(window.document.querySelector('.ads-binding .ads-binding-status').textContent, /Anuncios/);
  [...window.document.querySelectorAll('.ads-binding button')].find(button => button.textContent === 'Probar atajo').click();
  await until(() => requests.some(request => request.url === '/api/ads/press'));
  assert.deepEqual(requests.find(request => request.url === '/api/ads/press').body, { value: 'Shift+PageDown' });
  [...window.document.querySelectorAll('button')].find(button => button.textContent === 'Actualizar escenas').click();
  await until(() => requests.some(request => request.url === '/api/ads/refresh-scenes'));
});

test('ad output reuses the video element and loads the next clip', async t => {
  const { window, publish } = await mount(t, '/?ads-output=1');
  publish({ tools: { ads: { current: { id: 'a', ticket: 't1' } } } });
  await until(() => window.document.querySelector('video')?.playCalls);
  const video = window.document.querySelector('video');
  assert.equal(video.getAttribute('src'), '/ad-videos/a');
  publish({ tools: { ads: { current: { id: 'b', ticket: 't2' } } } });
  await until(() => video.getAttribute('src') === '/ad-videos/b' && video.playCalls === 2);
  assert.equal(window.document.querySelector('video'), video);
});

test('ad widget plays with audio and acknowledges the clip that ended', async t => {
  const { window, publish } = await mount(t, '/?ads-output=1');
  const reports = [];
  const pollFetch = window.fetch;
  window.fetch = async (url, options) => {
    if (!String(url).startsWith('/api/ads/playback')) return pollFetch(url, options);
    reports.push([url, options.headers]);
    return { ok: true };
  };
  const clip = { id: 'first', ticket: 'run-1' };
  publish({ tools: { ads: { current: clip } } });
  await until(() => window.document.querySelector('video')?.playCalls);
  const video = window.document.querySelector('video');
  assert.equal(video.getAttribute('src'), '/ad-videos/first');
  assert.equal(video.muted, false);
  publish({ tools: { ads: { current: clip } } });
  await pause();
  assert.equal(window.document.querySelector('video'), video);
  video.dispatchEvent(new window.Event('ended'));
  assert.equal(reports[0][0], '/api/ads/playback?event=ended');
  assert.equal(reports[0][1]['X-Ad-Ticket'], 'run-1');
  publish({ tools: { ads: { current: null } } });
  await until(() => !window.document.querySelector('video'));
});

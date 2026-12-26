import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultLayout } from '../shared/layout.js';
import { serializeLayoutFile } from '../shared/layout-file.js';
import { defaultNotifications } from '../modules/notifications/config.js';

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('layout JSON export and import create a portable copy without replacing the current draft',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return {ok:true,json:async()=>({ok:true,compositionId:'imported'})};});
  let blob,filename;
  f.window.URL.createObjectURL=value=>{blob=value;return 'blob:test';};f.window.URL.revokeObjectURL=()=>{};
  f.window.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
  await f.click('Exportar escena');
  assert.equal(filename,'Escena-principal.json');
  const text=await new Promise(resolve=>{const reader=new f.window.FileReader();reader.onload=()=>resolve(reader.result);reader.readAsText(blob);});
  const exported=JSON.parse(text);assert.equal(exported.name,'Escena principal');assert.deepEqual(exported.document,defaultLayout);
  const importText=serializeLayoutFile('Compartida',defaultLayout);
  const input=f.window.document.querySelector('.layout-library input[type="file"]');
  Object.defineProperty(input,'files',{configurable:true,value:[new f.window.File([importText],'Compartida.json',{type:'application/json'})]});
  input.dispatchEvent(new f.window.Event('change',{bubbles:true}));
  await until(()=>requests.length===1);
  assert.equal(requests[0].url,'/api/layout/create');assert.equal(requests[0].body.name,'Compartida');
  assert.deepEqual(requests[0].body.document,defaultLayout);
  Object.defineProperty(input,'files',{configurable:true,value:[new f.window.File(['{}'],'invalido.json')]});
  input.dispatchEvent(new f.window.Event('change',{bubbles:true}));await pause(50);
  assert.equal(requests.length,1,'Invalid imports never reach the save API');
  assert.equal(f.window.document.querySelector('.layout-inspector textarea').value,defaultLayout.elements[0].text);
});

test('compositions open from the library and retain separate drafts and outputs',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return {ok:true,json:async()=>({ok:true,compositionId:'scene-a',layoutRevision:200+requests.length})};});
  await f.click('Nueva escena');
  await f.input('.layout-scene-form input','Gaming');
  await f.click('Crear escena');
  assert.equal(requests[0].url,'/api/layout/create');
  assert.equal(requests[0].body.name,'Gaming');
  f.state.tools.layout.compositions=[{id:'scene-a',name:'Gaming',document:structuredClone(defaultLayout),revision:100},{id:'scene-b',name:'Charla',document:structuredClone(defaultLayout),revision:100}];
  f.send();await pause(30);
  const visibleEditor = () => f.window.document.querySelector('div:not([hidden]) > .layout-studio');
  assert.equal(visibleEditor().querySelectorAll('.library-grid .library-thumbnail .layout-canvas').length,3);
  assert.equal(visibleEditor().querySelectorAll('.library-thumbnail .editable, .library-thumbnail button').length,0,'Previews are read-only');
  const sidebar = f.window.document.querySelector('.sidebar nav');
  assert.doesNotMatch(sidebar.textContent, /Gaming|Charla/);
  const activeEditor = () => f.window.document.querySelector('div:not([hidden]) > .layout-studio');
  const edit = async name => {
    const selector = `button[aria-label="Editar ${name}"]`;
    const button = activeEditor().querySelector(selector);
    assert.ok(button, name);
    button.click();
    await until(() => activeEditor()?.querySelector(`.library-composition.is-active ${selector}`));
  };
  await edit('Gaming');
  assert.equal(f.window.location.pathname,'/layout/scene-a');
  assert.equal(f.window.document.querySelector('.breadcrumb strong').textContent, 'Gaming');
  const currentItem = sidebar.querySelector('[aria-current="location"]');
  assert.equal(currentItem?.textContent, 'Editor de escenas');
  assert.equal(currentItem.hasAttribute('aria-expanded'), false);
  await f.input('div:not([hidden]) > .layout-studio .layout-inspector textarea','Texto A');
  assert.equal(f.window.document.querySelector('div:not([hidden]) > .layout-studio .library-composition.is-active .layout-content').textContent,'Texto A','Active preview follows the draft');
  await edit('Charla');
  await f.input('div:not([hidden]) > .layout-studio .layout-inspector textarea','Texto B');
  await edit('Gaming');
  assert.equal(f.window.document.querySelector('div:not([hidden]) > .layout-studio .layout-inspector textarea').value,'Texto A');
  await until(()=>requests.filter(r=>r.url==='/api/layout/save-composition').length===2);
  assert.equal(requests.find(r=>r.body.id==='scene-a').body.document.elements[0].text,'Texto A');
  assert.equal(requests.find(r=>r.body.id==='scene-b').body.document.elements[0].text,'Texto B');
  const compositions = f.state.tools.layout.compositions.map(item => ({
    ...item, document: requests.find(r => r.body.id === item.id).body.document,
  }));
  const copied = [];
  Object.defineProperty(f.window.navigator, 'clipboard', { value: { writeText: async url => copied.push(url) } });
  for (const item of compositions) {
    await edit(item.name);
    const header = activeEditor().querySelector('.layout-header');
    const url = header.querySelector('a').href;
    assert.equal(new URL(url).pathname, '/output/layout/' + item.id);
    assert.equal(activeEditor().querySelector('.library-composition.is-active a').href, url);
    [...header.querySelectorAll('button')].find(button => button.textContent === 'Copiar salida').click();
    assert.equal(copied.at(-1), url);
    const output = await fixture(t, async () => {}, new URL(url).pathname, compositions);
    assert.equal(output.window.document.querySelector('.layout-content')?.textContent, item.document.elements[0].text);
    output.state.tools.layout.compositions = compositions.filter(other => other.id !== item.id);
    output.send();
    await until(() => !output.window.document.querySelector('.layout-canvas'));
  }
  const legacy = await fixture(t, async () => {}, '/?layout-output=1&composition=scene-b', compositions);
  assert.equal(legacy.window.document.querySelector('.layout-content')?.textContent, 'Texto B');
});

test('composition cards rename and delete saved layouts without opening them first', async t => {
  const requests = [];
  const f = await fixture(t, async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push({ url, body });
    const layout = f.state.tools.layout;
    if (url === '/api/layout/rename') {
      layout.compositions = layout.compositions.map(item => item.id === body.id ? { ...item, name: body.name } : item);
    } else if (url === '/api/layout/delete') {
      layout.compositions = layout.compositions.filter(item => item.id !== body.id);
    }
    f.send();
    return { ok: true, json: async () => ({ ok: true }) };
  });
  f.state.tools.layout.compositions = [
    { id: 'scene-a', name: 'Gaming', document: defaultLayout, revision: 100 },
    { id: 'scene-b', name: 'Charla', document: defaultLayout, revision: 100 },
  ];
  f.send();
  const visible = selector => f.window.document.querySelector(`div:not([hidden]) > .layout-studio ${selector}`);
  const click = async label => {
    const button = visible(`button[aria-label="${label}"]`);
    assert.ok(button, label);
    button.click();
    await pause(25);
  };
  await until(() => visible('button[aria-label="Renombrar Gaming"]'));
  assert.equal(visible('button[aria-label="Eliminar Escena principal"]'), null);
  await click('Renombrar Gaming');
  assert.equal(visible('.layout-dialog-scene .layout-scene-form input').value, 'Gaming');
  await f.input('.layout-dialog-scene .layout-scene-form input', '  Gaming nuevo  ');
  await f.click('Guardar nombre');
  await until(() => visible('button[aria-label="Editar Gaming nuevo"]'));
  assert.equal(f.window.location.pathname, '/layout');
  await click('Eliminar Charla');
  await f.click('Cancelar');
  assert.equal(requests.length, 1);
  await click('Eliminar Charla');
  await f.click('Confirmar eliminación');
  await until(() => !visible('button[aria-label="Editar Charla"]'));
  await click('Editar Gaming nuevo');
  assert.equal(f.window.location.pathname, '/layout/scene-a');
  await click('Eliminar Gaming nuevo');
  await f.click('Confirmar eliminación');
  await until(() => f.window.location.pathname === '/layout');
  assert.deepEqual(requests, [
    { url: '/api/layout/rename', body: { id: 'scene-a', name: 'Gaming nuevo' } },
    { url: '/api/layout/delete', body: { id: 'scene-b' } },
    { url: '/api/layout/delete', body: { id: 'scene-a' } },
  ]);
  assert.equal(visible('.library-grid').children.length, 1);
});

test('new scenes can start blank and duplicate from the header', async t => {
  const requests = [];
  let created = 0;
  const f = await fixture(t, async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push({ url, body });
    if (url === '/api/layout/create') {
      const id = 'scene-' + created++;
      const item = { id, name: body.name, document: body.document, revision: 200 + created };
      f.state.tools.layout.compositions = [...(f.state.tools.layout.compositions ?? []), item];
      f.send();
      return { ok: true, json: async () => ({ ok: true, compositionId: id }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  });
  const activeEditor = () => f.window.document.querySelector('div:not([hidden]) > .layout-studio');
  const clickIn = async (scope, label) => {
    const button = [...scope.querySelectorAll('button')].find(button => button.textContent.trim() === label);
    assert.ok(button, label);
    button.click();
    await pause(30);
  };
  await clickIn(activeEditor(), 'Nueva escena');
  const dialog = activeEditor().querySelector('.layout-dialog-scene');
  const nameInput = dialog.querySelector('.layout-scene-form input');
  Object.getOwnPropertyDescriptor(f.window.HTMLInputElement.prototype, 'value').set.call(nameInput, 'Vacía 1');
  nameInput.dispatchEvent(new f.window.Event('input', { bubbles: true }));
  await pause(25);
  dialog.querySelector('.layout-scene-modes input[value="blank"]').click();
  await pause(25);
  await clickIn(dialog, 'Crear escena');
  await until(() => requests.length === 1);
  assert.equal(requests[0].url, '/api/layout/create');
  assert.equal(requests[0].body.name, 'Vacía 1');
  assert.deepEqual(requests[0].body.document.elements, []);
  assert.equal(requests[0].body.document.theme, defaultLayout.theme);
  await until(() => f.window.location.pathname === '/layout/scene-0');
  await clickIn(activeEditor(), 'Escena');
  const duplicate = [...activeEditor().querySelectorAll('.layout-scene-menu-panel button')].find(button => button.textContent.includes('Duplicar escena'));
  assert.ok(duplicate);
  duplicate.click();
  await until(() => requests.length === 2);
  assert.equal(requests[1].body.name, 'Vacía 1 (copia)');
  assert.deepEqual(requests[1].body.document.elements, []);
  await until(() => f.window.location.pathname === '/layout/scene-1');
});

test('XP control size autosaves and survives position changes and dragging',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  f.window.document.querySelector('.layout-layer-row[data-element-id="camera"] .layout-layer-select').click();await pause(40);
  const camera=()=>requests.at(-1)?.elements.find(e=>e.id==='camera');
  await f.input('[aria-label="Tamaño de controles (%)"]','200');
  await until(()=>camera()?.xpControls?.scale===2);
  const element=f.window.document.querySelector('.layout-stage [data-element-id="camera"]');
  const group=element.querySelector('.xp-controls');
  assert.equal(group.style.transform,'scale(2)');
  await f.input('[aria-label="Controles X (px)"]','40');
  element.getBoundingClientRect=()=>({width:972/2,height:441.6/2});
  group.setPointerCapture=()=>{};
  for(const [type,x,y] of [['pointerdown',100,50],['pointermove',110,60],['pointerup',110,60]])group.dispatchEvent(new f.window.MouseEvent(type,{bubbles:true,button:0,clientX:x,clientY:y}));
  await until(()=>camera()?.xpControls?.y>0);
  assert.equal(camera().xpControls.scale,2);
  const output=await fixture(t,async()=>{},true);
  output.state.tools.layout.document=structuredClone(requests.at(-1));output.state.tools.layout.revision++;output.send();await pause(30);
  assert.equal(output.window.document.querySelector('[data-element-id="camera"] .xp-controls').style.transform,'scale(2)');
  await f.click('Restablecer controles XP');
  await until(()=>camera()?.xpControls.scale===undefined);
  assert.equal(group.style.transform,'scale(1)');
});

test('XP controls drag as one group without moving or deleting the window',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  f.window.document.querySelector('.layout-layer-row[data-element-id="camera"] .layout-layer-select').click();await pause(40);
  const camera=()=>requests.at(-1)?.elements.find(e=>e.id==='camera');
  const element=f.window.document.querySelector('.layout-stage [data-element-id="camera"]');
  element.getBoundingClientRect=()=>({width:972/2,height:441.6/2});
  const group=element.querySelector('.xp-controls');group.setPointerCapture=()=>{};
  const close=group.querySelector('button');
  const pointer=(target,type,x,y)=>target.dispatchEvent(new f.window.MouseEvent(type,{bubbles:true,button:0,clientX:x,clientY:y}));
  pointer(close,'pointerdown',400,50);pointer(group,'pointermove',300,70);pointer(group,'pointerup',300,70);
  close.click();
  await until(()=>requests.length>0);
  const saved=camera();
  assert.equal(saved.id,'camera');assert.equal(saved.x,5);assert.equal(saved.y,14);
  assert.ok(saved.xpControls.x<1&&saved.xpControls.y>0);
  assert.equal(group.children.length,3);
  await f.input('[aria-label="Controles X (px)"]','40');
  await f.input('[aria-label="Controles Y (px)"]','30');
  await until(()=>Math.abs(camera().xpControls.y-(30-4)/(441.6-3-8-21))<.00001);
  assert.equal(parseFloat(group.style.left),40);
  assert.equal(parseFloat(group.style.top),30);
  assert.equal(camera().x,5);
  assert.equal(camera().y,14);
  await f.input('[aria-label="Ancho (px)"]','180');
  await f.input('[aria-label="Alto (px)"]','96');
  await until(()=>camera().w<20);
  assert.ok(parseFloat(group.style.left)+69<=174);
  assert.ok(parseFloat(group.style.top)+21<=93);
  const output=await fixture(t,async()=>{},true);
  output.state.tools.layout.document=structuredClone(requests.at(-1));output.state.tools.layout.revision++;output.send();await pause(30);
  const preview=output.window.document.querySelector('[data-element-id="camera"] .xp-controls');
  assert.equal(preview.style.left,group.style.left);
  assert.equal(preview.style.top,group.style.top);
  await f.click('Restablecer controles XP');
  await until(()=>camera().xpControls.x===1);
  assert.equal(camera().xpControls.y,0);
  close.click();await pause(30);
  assert.equal(f.window.document.querySelector('.layout-stage [data-element-id="camera"]'),null);
});

test('background drags and resizes at preview scale, cancels and undoes one gesture',async t=>{
  const saves=[];
  const f=await fixture(t,async(url,options)=>{
    saves.push(JSON.parse(options.body));
    return {ok:true,json:async()=>({ok:true,layoutRevision:100+saves.length})};
  });
  f.window.document.querySelector('.layout-figma-scene').click();await pause(40);
  await f.click('Color');
  const canvas=f.window.document.querySelector('.layout-stage .layout-canvas');
  canvas.setPointerCapture=()=>{};
  canvas.querySelector('.layout-plane').getBoundingClientRect=()=>({width:540,height:960});
  const pointer=(target,type,x,y)=>target.dispatchEvent(new f.window.MouseEvent(type,{bubbles:true,clientX:x,clientY:y,button:0}));
  const surface=canvas.querySelector('.layout-background > rect');
  pointer(surface,'pointerdown',40,50);
  pointer(canvas,'pointermove',50,58);
  pointer(canvas,'pointerup',50,58);
  await until(()=>saves.at(-1)?.backgroundBounds?.x===24);
  assert.deepEqual(saves.at(-1).backgroundBounds,{x:24,y:16});
  const corner=canvas.querySelector('[data-handle="nw"]');
  pointer(corner,'pointerdown',60,60);
  pointer(canvas,'pointermove',68,72);
  await pause(25);
  assert.equal(surface.getAttribute('width'),'1064');
  pointer(canvas,'pointercancel',68,72);
  await pause(25);
  assert.equal(surface.getAttribute('width'),'1080');
  pointer(corner,'pointerdown',60,60);
  pointer(canvas,'pointermove',68,72);
  pointer(canvas,'pointerup',68,72);
  await until(()=>saves.at(-1)?.backgroundBounds?.width===1064);
  assert.deepEqual(saves.at(-1).backgroundBounds,{x:40,y:40,width:1064,height:1896});
  canvas.dispatchEvent(new f.window.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));
  await until(()=>surface.getAttribute('width')==='1080');
  assert.equal(surface.getAttribute('x'),'24');
});

test('dragging snaps in canvas pixels at preview scale and ignores accidental movement',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  const canvas=f.window.document.querySelector('.layout-stage .layout-canvas');
  const plane=canvas.querySelector('.layout-plane');
  plane.getBoundingClientRect=()=>({left:0,top:0,width:540,height:960});
  const element=canvas.querySelector('[data-element-id="welcome"]');
  element.setPointerCapture=()=>{};
  const pointer=(target,type,x,y,extra={})=>target.dispatchEvent(new f.window.MouseEvent(type,{bubbles:true,button:0,clientX:x,clientY:y,...extra}));
  pointer(element,'pointerdown',100,100);
  pointer(canvas,'pointermove',101,100);await pause(30);
  assert.equal(element.style.left,'5%');
  pointer(canvas,'pointermove',109,100);pointer(canvas,'pointerup',109,100);
  await until(()=>requests.length>0);
  assert.equal(requests.at(-1).elements[0].x*1080/100,72);
  assert.equal(requests.at(-1).elements[0].y,5);
  assert.equal(f.window.document.querySelectorAll('.layout-grid-overlay').length,1,'Grid must only render in the editor');
  pointer(element,'pointerdown',100,100);
  pointer(canvas,'pointermove',105,100,{altKey:true});pointer(canvas,'pointerup',105,100);
  await until(()=>Math.abs(requests.at(-1).elements[0].x*10.8-82)<.001);
  canvas.dispatchEvent(new f.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  await until(()=>Math.abs(requests.at(-1).elements[0].x*10.8-83)<.001);
});
async function until(check,timeout=3500){const start=Date.now();while(!check()&&Date.now()-start<timeout)await pause(20);assert.ok(check(),'Timed out waiting for layout update');}
async function fixture(t,fetch,output=false,compositions){
  const path=typeof output==='string'?output:output?'/?layout-output=1':'/';
  const dom=new JSDOM('<div id="root"></div>',{url:'http://127.0.0.1:17900'+path,runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());
  const {window}=dom;let stream,latest=null,polls=0;
  window.__BAMBALINAS_POLL_MS__=5;
  window.EventSource=class{constructor(){stream=this;}close(){}};
  window.ResizeObserver=class{observe(){}disconnect(){}};
  const request=fetch;
  window.fetch=async(url,options={})=>{
    if(String(url).startsWith('/api/output')){polls++;return {ok:true,status:200,headers:{get:()=>null},json:async()=>structuredClone(latest??{tools:{}})};}
    return request(url,options);
  };
  const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),asset=html.match(/src="([^"]+\.js)"/)[1];
  window.eval(fs.readFileSync(new URL('../dist'+asset,import.meta.url),'utf8'));
  await until(()=>stream||polls>0);
  const state={token:'token',settings:defaults,tools:{layout:{revision:100,document:structuredClone(defaultLayout),compositions},ads:{}},tts:{resources:{},metrics:{}},events:[]};
  const send=()=>{latest=state;if(stream)stream.onmessage({data:JSON.stringify(state)});};send();
  await until(()=>window.document.querySelector(output?'.layout-canvas':'.layout-studio'));
  const click=async text=>{const button=[...window.document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);assert.ok(button,text);button.click();await pause(25);};
  if(!output)await click('Editor de escenas');
  const input=async(selector,value)=>{const element=window.document.querySelector(selector);assert.ok(element,selector);Object.getOwnPropertyDescriptor(element.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype,'value').set.call(element,value);element.dispatchEvent(new window.Event('input',{bubbles:true}));await pause(25);};
  return {window,state,send,click,input};
}

test('layout import uploads portable images before creating the composition',async t=>{
  const requests=[];
  const asset='/notification-assets/'+'c'.repeat(64)+'.gif';
  const image={...structuredClone(defaultLayout.elements[0]),id:'gif-1',kind:'image',title:'Gato',text:'',image:asset,fit:'contain',x:10,y:10,w:30,h:20};
  const document={...structuredClone(defaultLayout),elements:[image]};
  const f=await fixture(t,async(url,options)=>{
    const body=JSON.parse(options.body);requests.push({url,body});
    return {ok:true,json:async()=>(url==='/api/notifications/upload'?{ok:true,image:asset}:{ok:true,compositionId:'imported'})};
  });
  const text=serializeLayoutFile('Con GIF',document,undefined,{[asset]:'data:image/gif;base64,YQ=='});
  const input=f.window.document.querySelector('.layout-library input[type="file"]');
  Object.defineProperty(input,'files',{configurable:true,value:[new f.window.File([text],'Con GIF.json',{type:'application/json'})]});
  input.dispatchEvent(new f.window.Event('change',{bubbles:true}));
  await until(()=>requests.some(request=>request.url==='/api/layout/create'));
  assert.deepEqual(requests.map(request=>request.url),['/api/notifications/upload','/api/layout/create']);
  assert.equal(requests[0].body.kind,'image');
  assert.equal(requests[0].body.data,'data:image/gif;base64,YQ==');
  assert.deepEqual(requests[1].body.document,document);
});

test('image elements render as portable media, resize and duplicate on the canvas',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  const asset='/notification-assets/'+'a'.repeat(64)+'.gif';
  const image={...structuredClone(defaultLayout.elements[0]),id:'gif-1',kind:'image',title:'Gato',text:'',image:asset,fit:'cover',x:10,y:10,w:30,h:20};
  const taskbar={...structuredClone(defaultLayout.elements[0]),id:'bar',kind:'taskbar',title:'start',text:'',x:0,y:98,w:100,h:2};
  f.state.tools.layout.document={...structuredClone(defaultLayout),transparent:false,backgroundMode:'color',elements:[image,taskbar]};
  f.state.tools.layout.revision=101;f.send();
  await until(()=>f.window.document.querySelector('.layout-image-item[data-element-id="gif-1"]'));
  const canvas=f.window.document.querySelector('.layout-stage .layout-canvas');
  const item=canvas.querySelector('[data-element-id="gif-1"]');
  item.setPointerCapture=()=>{};
  const img=item.querySelector('img.layout-image');
  assert.ok(img);
  assert.equal(img.getAttribute('src'),asset);
  assert.equal(img.style.objectFit,'cover');
  assert.equal(item.querySelector('.layout-title'),null);
  assert.equal(canvas.querySelectorAll('mask rect[fill="black"]').length,0,'Images do not cut a hole in the background');
  assert.equal(canvas.querySelectorAll('.task-tab').length,0,'Images are not windows on the taskbar');
  item.dispatchEvent(new f.window.MouseEvent('pointerdown',{bubbles:true,button:0,clientX:100,clientY:100}));
  await pause(30);
  assert.ok(item.querySelector('.layout-resize'));
  const duplicate=[...f.window.document.querySelectorAll('.layout-inspector-actions button')].find(button=>button.textContent.includes('Duplicar'));
  assert.ok(duplicate);
  duplicate.click();
  await until(()=>requests.length>0);
  const elements=requests.at(-1).elements;
  assert.equal(elements.length,3);
  assert.equal(elements[2].image,asset);
  assert.notEqual(elements[2].id,elements[0].id);
});

test('shape elements render, expose CSS variables and duplicate their class',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  const shape={...structuredClone(defaultLayout.elements[0]),id:'shape-1',kind:'fill',title:'',text:'',shape:'ellipse',color:'#7dd3fc',stroke:'#a855f7',strokeWidth:4,radius:16,opacity:.8,asBackground:false,x:10,y:10,w:30,h:20,cssClass:'demo-shape'};
  f.state.tools.layout.document={...structuredClone(defaultLayout),transparent:false,backgroundMode:'color',elements:[shape]};
  f.state.tools.layout.revision=101;f.send();
  await until(()=>f.window.document.querySelector('.layout-fill-item[data-element-id="shape-1"]'));
  const canvas=f.window.document.querySelector('.layout-stage .layout-canvas');
  const item=canvas.querySelector('[data-element-id="shape-1"]');
  assert.ok(item.classList.contains('demo-shape'));
  assert.equal(item.dataset.shape,'ellipse');
  assert.equal(item.style.getPropertyValue('--shape-fill'),'#7dd3fc');
  assert.ok(item.querySelector('.layout-shape-vector ellipse'));
  item.setPointerCapture=()=>{};
  item.dispatchEvent(new f.window.MouseEvent('pointerdown',{bubbles:true,button:0,clientX:100,clientY:100}));
  await pause(30);
  const duplicate=[...f.window.document.querySelectorAll('.layout-inspector-actions button')].find(button=>button.textContent.includes('Duplicar'));
  assert.ok(duplicate);
  duplicate.click();
  await until(()=>requests.length>0);
  const elements=requests.at(-1).elements;
  assert.equal(elements.length,2);
  assert.equal(elements[1].cssClass,'demo-shape');
  assert.notEqual(elements[1].id,elements[0].id);
});
test('images marked as background are masked by window openings',async t=>{
  const f=await fixture(t,async()=>({ok:true,json:async()=>({ok:true})}));
  const asset='/notification-assets/'+'b'.repeat(64)+'.gif';
  const image={...structuredClone(defaultLayout.elements[0]),id:'bg-image',kind:'image',title:'Fondo',text:'',image:asset,fit:'cover',asBackground:true,x:0,y:0,w:100,h:100};
  const frame={...structuredClone(defaultLayout.elements[1]),id:'stage',kind:'frame',title:'Cámara',text:'',x:10,y:10,w:50,h:40};
  f.state.tools.layout.document={...structuredClone(defaultLayout),transparent:true,backgroundMode:'transparent',elements:[image,frame]};
  f.state.tools.layout.revision=101;f.send();
  await until(()=>f.window.document.querySelector('.layout-image-item[data-element-id="bg-image"]'));
  const canvas=f.window.document.querySelector('.layout-stage .layout-canvas');
  const item=canvas.querySelector('[data-element-id="bg-image"]');
  assert.equal(item.querySelector('img.layout-image'),null);
  assert.ok(item.classList.contains('is-background'));
  const svg=canvas.querySelector('.layout-background');
  assert.ok(svg,'A masked background image forces the background SVG');
  assert.equal(svg.querySelectorAll('image').length,1);
  assert.equal(svg.querySelector('image').getAttribute('href'),asset);
  assert.equal(svg.querySelectorAll('mask rect[fill="black"]').length,1);
  assert.match(f.window.document.querySelector('.layout-layer-row[data-element-id="bg-image"]').textContent,/Fondo/);
});

test('autosave serializes requests, retains newer edits and retries failures without manual saving',async t=>{
  const requests=[];
  const f=await fixture(t,(url,options)=>new Promise(resolve=>requests.push({url,body:JSON.parse(options.body),resolve})));
  await f.input('.layout-inspector textarea','First edit');
  await until(()=>requests.length===1);
  await f.input('.layout-inspector textarea','Newer edit');
  f.send();await pause(800);
  assert.equal(requests.length,1,'Only one save may be in flight');
  assert.equal(f.window.document.querySelector('.layout-inspector textarea').value,'Newer edit');
  requests[0].resolve({ok:true,json:async()=>({ok:true,layoutRevision:101})});
  await until(()=>requests.length===2);
  assert.equal(requests[1].body.elements[0].text,'Newer edit');
  requests[1].resolve({ok:true,json:async()=>({ok:true,layoutRevision:102})});
  await until(()=>f.window.document.body.textContent.includes('Guardado'));
  f.state.tools.layout.revision=101;f.send();await pause(40);
  assert.equal(f.window.document.querySelector('.layout-inspector textarea').value,'Newer edit','An older SSE must not restore stale elements');
  await f.input('.layout-inspector textarea','Retry edit');await until(()=>requests.length===3);
  requests[2].resolve({ok:false,json:async()=>({error:'Disk unavailable'})});
  await until(()=>f.window.document.body.textContent.includes('Se reintentará automáticamente'));
  const unload=new f.window.Event('beforeunload',{cancelable:true});f.window.dispatchEvent(unload);assert.equal(unload.defaultPrevented,true);
  await until(()=>requests.length===4,7000);
  assert.equal(requests[3].body.elements[0].text,'Retry edit');
  requests[3].resolve({ok:true,json:async()=>({ok:true,layoutRevision:103})});
  await until(()=>f.window.document.body.textContent.includes('Guardado'));
});

test('custom CSS themes autosave valid code, isolate styles and retain their library across templates',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  await f.click('+ Crear tema CSS');
  await until(()=>f.window.document.querySelector('.custom-theme-host')?.shadowRoot?.querySelector('.layout-title'));
  await f.input('.theme-code-editor input','Mi overlay');
  const css=':host { --accent: #ff3377; } .layout-title { color: #ff3377; } body, .sidebar { display: none; }';
  await f.input('.css-source',css);
  await until(()=>requests.some(r=>r.customThemes?.[0]?.css===css));
  const saved=requests.at(-1);
  assert.equal(saved.customThemes[0].name,'Mi overlay');assert.equal(saved.theme,saved.customThemes[0].id);
  const shadow=f.window.document.querySelector('.custom-theme-host').shadowRoot;
  assert.equal(shadow.querySelector('[data-custom-css]').textContent,css);
  assert.equal(f.window.document.querySelector('style[data-custom-css]'),null,'Theme CSS must stay inside its shadow root');
  assert.ok(f.window.document.querySelector('.sidebar'));
  const toggle=f.window.document.querySelector('.theme-code-editor [role="switch"]');
  assert.equal(toggle.getAttribute('aria-checked'),'true');
  toggle.click();
  await until(()=>shadow.querySelector('[data-custom-css]').textContent==='');
  await until(()=>requests.at(-1).customThemes[0].cssEnabled===false);
  assert.equal(requests.at(-1).customThemes[0].css,css);
  assert.equal(f.window.document.querySelector('.css-source').value,css);
  toggle.click();
  await until(()=>shadow.querySelector('[data-custom-css]').textContent===css);
  await until(()=>requests.at(-1).customThemes[0].cssEnabled===true);
  const count=requests.length;
  await f.input('.css-source','.layout-title { color: red;');
  await until(()=>f.window.document.querySelector('.theme-code-editor [role="alert"]'));
  await pause(850);assert.equal(requests.length,count,'Invalid CSS must not overwrite the saved theme');
  assert.equal(shadow.querySelector('[data-custom-css]').textContent,css);
  await f.input('.css-source',css+'\n.layout-content { letter-spacing: 1px; }');
  await until(()=>requests.length>count);
  f.window.document.querySelector('.vertical-preset').click();await pause(40);
  assert.ok(f.window.document.querySelector('.custom-theme-host'));
  await until(()=>requests.at(-1).elements[0].title==='En directo.exe');
  assert.equal(requests.at(-1).customThemes[0].name,'Mi overlay');
  await f.window.document.querySelector('[aria-label="Duplicar tema Mi overlay"]').click();await until(()=>f.window.document.querySelectorAll('.custom-theme-chip').length===2);
  await f.window.document.querySelector('[aria-label="Eliminar tema Mi overlay (copia)"]').click();assert.equal(f.window.document.querySelectorAll('.custom-theme-chip').length,1);
  await until(()=>requests.at(-1).customThemes?.length===1&&requests.at(-1).theme==='dark');
});

test('CSS files import without replacing existing themes and exports preserve the code',async t=>{
  const requests=[],downloads=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  await f.click('+ Crear tema CSS');
  await until(()=>requests.some(r=>r.customThemes?.length===1));
  const originalId=requests.at(-1).customThemes[0].id;
  const css=':host { --accent: #39d5dc; }\n.layout-title { background: #123456; }';
  const upload=async(name,contents)=>{
    const input=f.window.document.querySelector('input[aria-label="Archivo de tema CSS"]');
    Object.defineProperty(input,'files',{configurable:true,value:[new f.window.File([contents],name,{type:'text/css'})]});
    input.dispatchEvent(new f.window.Event('change',{bubbles:true}));await pause(50);
  };
  await upload('Tema océano.css','\uFEFF'+css);
  await until(()=>requests.at(-1).customThemes?.length===2);
  const saved=requests.at(-1),imported=saved.customThemes[1];
  assert.equal(saved.customThemes[0].id,originalId);assert.notEqual(imported.id,originalId);
  assert.equal(imported.name,'Tema océano');assert.equal(imported.css,css);assert.equal(saved.theme,imported.id);
  const blobs=[];
  f.window.URL.createObjectURL=blob=>{blobs.push(blob);return 'blob:theme-'+blobs.length;};
  f.window.URL.revokeObjectURL=()=>{};
  f.window.HTMLAnchorElement.prototype.click=function(){downloads.push({name:this.download,href:this.href});};
  const readBlob=blob=>new Promise((resolve,reject)=>{const reader=new f.window.FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsText(blob);});
  await f.click('Exportar CSS');
  assert.equal(downloads[0].name,'overlay-Tema-oceano.css');assert.equal(await readBlob(blobs[0]),css);
  const count=requests.length;
  await upload('Roto.css','.layout-title { color: red;');
  await until(()=>f.window.document.querySelector('.custom-theme-editor > [role="alert"]'));
  await pause(800);assert.equal(requests.length,count,'Invalid imports must not change the document');
  assert.equal(f.window.document.querySelectorAll('.custom-theme-chip').length,2);
  await upload('No es CSS.txt',css);assert.match(f.window.document.querySelector('.custom-theme-editor > [role="alert"]').textContent,/archivo \.css/);
  await f.click('Descargar plantilla');
  const {baseThemeCSS}=await import('../shared/custom-themes.js');
  assert.equal(await readBlob(blobs[1]),baseThemeCSS);
});

test('layout properties use pixels and autosave the same geometry in both orientations',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  const field=name=>f.window.document.querySelector(`[aria-label="${name} (px)"]`);
  assert.equal(field('X').value,'54');assert.equal(field('Y').value,'96');assert.equal(field('Ancho').value,'972');
  await f.input('[aria-label="Ancho (px)"]','540');
  await f.input('[aria-label="X (px)"]','108');
  await f.input('[aria-label="Y (px)"]','192');
  await f.input('[aria-label="Alto (px)"]','192');
  await until(()=>requests.length>0);
  const element=requests.at(-1).elements[0];
  for(const [key,expected] of Object.entries({x:10,y:10,w:50,h:10}))assert.ok(Math.abs(element[key]-expected)<.000001,key);
  f.window.document.querySelector('.layout-figma-scene').click();await pause(40);
  const select=[...f.window.document.querySelectorAll('.layout-inspector .field')].find(field=>field.querySelector('label')?.textContent.startsWith('Orientación')).querySelector('select');
  Object.getOwnPropertyDescriptor(f.window.HTMLSelectElement.prototype,'value').set.call(select,'landscape');select.dispatchEvent(new f.window.Event('change',{bubbles:true}));await pause(40);
  f.window.document.querySelector('.layout-layer-row[data-element-id="welcome"] .layout-layer-select').click();await pause(40);
  assert.equal(field('X').value,'192');assert.equal(field('Y').value,'108');assert.equal(field('Ancho').value,'960');assert.equal(field('Alto').value,'108');
  field('Ancho').focus();await f.input('[aria-label="Ancho (px)"]','1');
  assert.equal(field('Ancho').value,'1','Intermediate typing must not immediately clamp the input');
  await f.input('[aria-label="Ancho (px)"]','1280');field('Ancho').blur();
  await until(()=>requests.at(-1).format==='landscape'&&Math.abs(requests.at(-1).elements[0].w*19.2-1280)<.001);
});

test('Ctrl+Z undoes layout edits and Ctrl+Shift+Z / Ctrl+Y redo them',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  const body=()=>f.window.document.querySelector('.layout-inspector textarea');
  const canvas=f.window.document.querySelector('.layout-stage .layout-canvas');
  const shortcut=extra=>canvas.dispatchEvent(new f.window.KeyboardEvent('keydown',{key:'z',bubbles:true,cancelable:true,...extra}));
  const original=defaultLayout.elements[0].text;
  assert.equal(body().value,original);
  await f.input('.layout-inspector textarea','Escena editada');
  assert.equal(body().value,'Escena editada');
  shortcut({ctrlKey:true});await pause(40);
  assert.equal(body().value,original,'Ctrl+Z restores the previous document');
  shortcut({ctrlKey:true,shiftKey:true});await pause(40);
  assert.equal(body().value,'Escena editada','Ctrl+Shift+Z reapplies the edit');
  shortcut({ctrlKey:true});await pause(40);
  canvas.dispatchEvent(new f.window.KeyboardEvent('keydown',{key:'y',ctrlKey:true,bubbles:true,cancelable:true}));await pause(40);
  assert.equal(body().value,'Escena editada','Ctrl+Y also redoes the edit');
});

test('premade theme colors can be customized per theme and reset',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  const canvas=()=>f.window.document.querySelector('.layout-stage .layout-canvas');
  f.window.document.querySelector('.layout-figma-scene').click();await pause(40);
  assert.equal(f.window.document.querySelector('[aria-label="Acento y bordes del tema"]').value,'#0751e5');
  await f.input('[aria-label="Acento y bordes del tema"]','#ff0000');
  await until(()=>requests.at(-1)?.themeColors?.xp?.accent==='#ff0000');
  assert.equal(canvas().style.getPropertyValue('--layout-accent'),'#ff0000');
  f.window.document.querySelector('.layout-theme-card[data-theme="neon"]').click();
  await until(()=>f.window.document.querySelector('.layout-theme-card[data-theme="neon"]').getAttribute('aria-pressed')==='true');
  assert.equal(f.window.document.querySelector('[aria-label="Acento y bordes del tema"]').value,'#cf68ff','Each theme starts from its own palette');
  await f.input('[aria-label="Acento y bordes del tema"]','#00ff00');
  await until(()=>requests.at(-1)?.themeColors?.neon?.accent==='#00ff00');
  assert.equal(requests.at(-1).themeColors.xp.accent,'#ff0000','Built-in themes keep independent colors');
  assert.equal(canvas().style.getPropertyValue('--layout-accent'),'#00ff00');
  await f.click('Restablecer colores del tema');
  await until(()=>requests.at(-1)?.theme==='neon'&&!requests.at(-1).themeColors?.neon);
  assert.equal(requests.at(-1).themeColors.xp.accent,'#ff0000');
});

test('scene typography lists installed Google fonts, loads them and installs new ones',async t=>{
  const installedId='a'.repeat(24), installed='google:'+installedId;
  const newId='b'.repeat(24), created='google:'+newId;
  const requests=[];
  const f=await fixture(t,async(url,options)=>{const body=JSON.parse(options.body);requests.push({url,body});return {ok:true,json:async()=>url==='/api/notifications/fonts/install'?{ok:true,id:newId,name:body.name}:{ok:true,layoutRevision:100+requests.length}};});
  f.state.tools.notifications={config:structuredClone(defaultNotifications),revision:1,fonts:{items:[{id:installedId,name:'Montserrat'}]},current:null,queued:0};f.send();
  const fontField=()=>[...f.window.document.querySelectorAll('.layout-inspector .field')].find(field=>field.querySelector('label')?.textContent.startsWith('Fuente'));
  await until(()=>fontField()?.querySelector(`option[value="${installed}"]`)?.textContent==='Montserrat · instalada');
  const select=fontField().querySelector('select');
  Object.getOwnPropertyDescriptor(f.window.HTMLSelectElement.prototype,'value').set.call(select,installed);
  select.dispatchEvent(new f.window.Event('change',{bubbles:true}));
  await until(()=>requests.some(r=>r.url==='/api/layout/save'&&r.body.elements[0].fontFamily===installed));
  assert.ok(f.window.document.head.querySelector(`link[href="/notification-fonts/${installedId}.css"]`));
  const installer=f.window.document.querySelector('.layout-inspector .notification-font-installer');
  assert.ok(installer);
  const nameInput=installer.querySelector('input');
  Object.getOwnPropertyDescriptor(f.window.HTMLInputElement.prototype,'value').set.call(nameInput,'Poppins');
  nameInput.dispatchEvent(new f.window.Event('input',{bubbles:true}));await pause(25);
  [...installer.querySelectorAll('button')].find(button=>button.textContent.includes('Instalar y seleccionar')).click();
  await until(()=>requests.some(r=>r.url==='/api/notifications/fonts/install'));
  assert.equal(requests.find(r=>r.url==='/api/notifications/fonts/install').body.name,'Poppins');
  await until(()=>requests.some(r=>r.url==='/api/layout/save'&&r.body.elements[0].fontFamily===created));
  assert.equal(fontField().querySelector('select').value,created);
  assert.ok(f.window.document.head.querySelector(`link[href="/notification-fonts/${newId}.css"]`));
});
test('custom canvas dimensions autosave and drive preview and pixel properties',async t=>{
  const requests=[];
  const f=await fixture(t,async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true,layoutRevision:100+requests.length})};});
  f.window.document.querySelector('.layout-figma-scene').click();await pause(40);
  const select=[...f.window.document.querySelectorAll('.layout-inspector .field')].find(field=>field.querySelector('label')?.textContent.startsWith('Orientación')).querySelector('select');
  assert.equal(select.querySelector('[value="custom"]').disabled,false);
  Object.getOwnPropertyDescriptor(f.window.HTMLSelectElement.prototype,'value').set.call(select,'custom');
  select.dispatchEvent(new f.window.Event('change',{bubbles:true}));await pause(40);
  assert.equal(select.value,'custom');
  assert.equal(f.window.document.activeElement.getAttribute('aria-label'),'Ancho de la pantalla (px)');
  await f.input('[aria-label="Ancho de la pantalla (px)"]','');
  await f.input('[aria-label="Ancho de la pantalla (px)"]','1');
  assert.equal(f.window.document.activeElement.value,'1');
  await f.input('[aria-label="Ancho de la pantalla (px)"]','1440');
  f.window.document.activeElement.blur();
  await f.input('[aria-label="Alto de la pantalla (px)"]','1440');
  await until(()=>requests.at(-1)?.canvasHeight===1440);
  const saved=requests.at(-1);
  assert.equal(saved.canvasWidth,1440);
  assert.equal(saved.elements[0].x,5);
  f.window.document.querySelector('.layout-layer-row[data-element-id="welcome"] .layout-layer-select').click();await pause(40);
  assert.equal(f.window.document.querySelector('[aria-label="X (px)"]').value,'72');
  for(const plane of f.window.document.querySelectorAll('.layout-plane')){
    assert.equal(plane.dataset.width,'1440');assert.equal(plane.dataset.height,'1440');
  }
  assert.match(f.window.document.querySelector('.layout-preview > .help').textContent,/1440 × 1440/);
});

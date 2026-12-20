import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defaultLayout, validateLayout, themes, themePalette, createVerticalLayout, layoutTemplates, isCameraWindow, createIconRow, createShapeElement, createClockElement, createDateElement, layoutShapes, maxLayoutElements, messengerCameraKind, layoutFontStack } from '../shared/layout.js';
import { formatClock, formatClockDate, validateClockFormat, validateDateFormat } from '../shared/layout-clock.js';
import { lineChord, normalizeLineAngle } from '../shared/layout-geometry.js';
import { createLayoutModule } from '../backend/modules/layout.js';
import { parseLayoutFile } from '../shared/layout-file.js';
import { layoutOutputURL } from '../shared/layout-url.js';
import { baseThemeCSS, validateThemeCSS } from '../shared/custom-themes.js';

test('custom canvas resolution persists and invalid dimensions are rejected', t => {
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-canvas-'));
  t.after(()=>fs.rmSync(dataDir,{recursive:true,force:true}));
  const context={dataDir,changed(){},log(){}};
  const module=createLayoutModule(context);
  const document={...structuredClone(defaultLayout),canvasWidth:1440,canvasHeight:2560};
  module.save(document);
  assert.equal(createLayoutModule(context).state().document.canvasWidth,1440);
  assert.equal(createLayoutModule(context).state().document.canvasHeight,2560);
  for(const dimensions of [{canvasWidth:0},{canvasHeight:7681},{canvasWidth:720.5},{canvasHeight:undefined}]){
    assert.throws(()=>validateLayout({...document,...dimensions}),/lienzo/);
  }
});

test('built-in theme palettes accept color overrides and reject invalid values', () => {
  const document={...structuredClone(defaultLayout),theme:'neon',themeColors:{neon:{accent:'#FF0000',surface:'#170d26'}}};
  const saved=validateLayout(document);
  assert.deepEqual(saved.themeColors,{neon:{accent:'#ff0000'}},'Defaults are not persisted and colors are normalized');
  assert.deepEqual(themePalette(saved),{accent:'#ff0000',surface:'#170d26',title:'#522672',text:'#f7e5ff'});
  for(const patch of [{themeColors:[]},{themeColors:{unknown:{accent:'#ff0000'}}},{themeColors:{neon:{accent:'red'}}},{themeColors:{neon:{accent:'#ff0000ff'}}},{themeColors:{neon:null}}]){
    assert.throws(()=>validateLayout({...document,...patch}),/tema/);
  }
});

test('TikTok output links retain the local suffix and configured port', () => {
  for (const host of ['127.0.0.1','localhost','[::1]']) {
    assert.equal(layoutOutputURL(`http://${host}:17900/?editor=1#old`),'http://127.0.0.1:17900/output/layout#tiktok.studio');
  }
  assert.equal(layoutOutputURL('http://127.0.0.1:17901/'),'http://127.0.0.1:17901/output/layout#tiktok.studio');
});

test('layout persists all styles and rejects invalid documents without losing saved work', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(),'studio-layout-'));
  t.after(()=>{for(const f of fs.readdirSync(dataDir))fs.unlinkSync(path.join(dataDir,f));fs.rmdirSync(dataDir);});
  const context={dataDir,changed(){},log(){}};
  const module=createLayoutModule(context);
  assert.equal(module.state().running,true);
  for(const theme of Object.keys(themes)) {
    const document={...structuredClone(defaultLayout),theme};
    document.elements[0].text='Texto personalizado';
    module.save(document);
    assert.deepEqual(createLayoutModule(context).state().document,document);
  }
  const saved=fs.readFileSync(path.join(dataDir,'layout.json'),'utf8');
  const taskbar={...defaultLayout.elements[0],id:'bar',kind:'taskbar',title:'start',x:0,y:98,w:100,h:2};
  assert.equal(validateLayout({...defaultLayout,elements:[taskbar]}).elements[0].h,2);
  const invalid=structuredClone(defaultLayout);invalid.elements[0].x=99;
  assert.throws(()=>module.save(invalid));
  assert.equal(fs.readFileSync(path.join(dataDir,'layout.json'),'utf8'),saved);
  invalid.elements[0].x=5;invalid.elements.push(invalid.elements[0]);
  assert.throws(()=>validateLayout(invalid));
  assert.throws(()=>validateLayout({...defaultLayout,theme:'unknown'}));
  assert.throws(()=>validateLayout({...defaultLayout,background:'url(https://example.com)'}));
  module.save({...defaultLayout,elements:[]});
  assert.deepEqual(createLayoutModule(context).state().document.elements,[],'Deleting the last element persists after restart');
  const withImage={...defaultLayout,transparent:false,backgroundMode:'image',backgroundFit:'contain',backgroundImage:'data:image/png;base64,aGVsbG8='};
  module.save(withImage);
  assert.deepEqual(createLayoutModule(context).state().document,withImage);
  const row=createIconRow('row');row.icons[0]={...row.icons[0],name:'Mi juego',image:'data:image/png;base64,aGVsbG8=',style:'xp',labelPosition:'top',size:128};
  const withIcons={...withImage,elements:[row]};module.save(withIcons);
  assert.deepEqual(createLayoutModule(context).state().document,withIcons);
  const withTheme={...withIcons,theme:'custom-test',customThemes:[{id:'custom-test',name:'Mi overlay',css:baseThemeCSS}]};
  const before=module.state().revision;module.save(withTheme);assert.ok(module.state().revision>before);
  assert.deepEqual(createLayoutModule(context).state().document,withTheme);
  assert.throws(()=>validateLayout({...withTheme,customThemes:[]}));
  assert.throws(()=>validateLayout({...withTheme,customThemes:[withTheme.customThemes[0],withTheme.customThemes[0]]}));
  assert.throws(()=>validateThemeCSS('.layout-title { color: red;'));
  assert.throws(()=>validateThemeCSS('@import "https://example.com/style.css";'));
  assert.equal(validateThemeCSS('@keyframes pulse { from { opacity: .5; } to { opacity: 1; } }'),'@keyframes pulse { from { opacity: .5; } to { opacity: 1; } }');
  for(const patch of [{image:'javascript:alert(1)'},{image:'data:image/svg+xml;base64,PHN2Zz4='},{size:0},{size:257},{style:'unknown'},{labelPosition:'left'},{name:'a'.repeat(61)}]){
    const invalid=structuredClone(withIcons);Object.assign(invalid.elements[0].icons[0],patch);assert.throws(()=>validateLayout(invalid));
  }
  const duplicate=structuredClone(withIcons);duplicate.elements[0].icons.push(duplicate.elements[0].icons[0]);assert.throws(()=>validateLayout(duplicate));
  const crowded=structuredClone(withIcons);crowded.elements[0].icons=[];assert.throws(()=>validateLayout(crowded));
  for(const patch of [{backgroundImage:'https://example.com/a.png'},{backgroundImage:'data:image/svg+xml;base64,PHN2Zz4='},{backgroundImage:'a'.repeat(2000001)},{backgroundMode:'video'},{backgroundFit:'invalid'}])assert.throws(()=>validateLayout({...withImage,...patch}));
});
test('image elements accept portable assets, duplicate files and the raised element limit', () => {
  const asset='/notification-assets/'+'a'.repeat(64)+'.gif';
  const base=defaultLayout.elements[0];
  const image={...base,id:'image-1',kind:'image',title:'Gato',text:'',image:asset,fit:'cover',x:10,y:10,w:30,h:20};
  const duplicate={...image,id:'image-2',x:45};
  const document={...structuredClone(defaultLayout),elements:[image,duplicate]};
  assert.deepEqual(validateLayout(document).elements,[image,duplicate]);
  assert.equal(validateLayout({...document,elements:[{...image,asBackground:true}]}).elements[0].asBackground,true);
  for(const patch of [{image:'https://example.com/gato.gif'},{image:'data:image/gif;base64,YQ=='},{image:''},{fit:'invalid'},{asBackground:'yes'},{image:undefined}]){
    const invalid=structuredClone(document);Object.assign(invalid.elements[0],patch);assert.throws(()=>validateLayout(invalid));
  }
  const withoutFit=structuredClone(document);delete withoutFit.elements[0].fit;
  assert.equal(validateLayout(withoutFit).elements[0].fit,undefined);
  const many=Array.from({length:maxLayoutElements},(_,index)=>({...base,id:'element-'+index}));
  assert.equal(validateLayout({...structuredClone(defaultLayout),elements:many}).elements.length,maxLayoutElements);
  assert.throws(()=>validateLayout({...structuredClone(defaultLayout),elements:[...many,{...base,id:'element-extra'}]}),new RegExp('Máximo '+maxLayoutElements));
});
test('shape elements keep geometry, appearance and reusable CSS classes', () => {
  const shape={...defaultLayout.elements[0],id:'shape-1',kind:'fill',title:'',text:'',shape:'ellipse',color:'#FFAA00',stroke:'#112233',strokeWidth:4,radius:24,opacity:.5,asBackground:true,cssClass:'mi-panel',x:10,y:10,w:30,h:20};
  const result=validateLayout({...structuredClone(defaultLayout),elements:[shape]}).elements[0];
  for(const [key,value] of Object.entries({shape:'ellipse',color:'#ffaa00',stroke:'#112233',strokeWidth:4,radius:24,opacity:.5,asBackground:true,cssClass:'mi-panel'})) assert.equal(result[key],value);
  assert.equal(validateLayout({...structuredClone(defaultLayout),elements:[createShapeElement('shape-created')]}).elements[0].shape,'rect');
  assert.equal(validateLayout({...structuredClone(defaultLayout),elements:[{...shape,w:1,h:1}]}).elements[0].h,1,'Shapes allow thin dividers');
  assert.throws(()=>validateLayout({...structuredClone(defaultLayout),elements:[{...shape,w:.5}]}));
  const preset={...shape,preset:'xp-flag'};
  assert.equal(validateLayout({...structuredClone(defaultLayout),elements:[preset]}).elements[0].preset,'xp-flag');
  for(const patch of [{shape:'star'},{color:'red'},{stroke:'red'},{strokeWidth:-1},{strokeWidth:41},{radius:-1},{radius:401},{opacity:-.1},{opacity:1.1},{asBackground:'yes'},{cssClass:'1panel'},{cssClass:'mi panel'},{cssClass:'a'.repeat(61)}]){
    const invalid=structuredClone(shape);Object.assign(invalid,patch);assert.throws(()=>validateLayout({...structuredClone(defaultLayout),elements:[invalid]}));
  }
  const legacy={...shape};for(const key of ['shape','color','stroke','strokeWidth','radius','opacity','asBackground','cssClass'])delete legacy[key];
  const legacyResult=validateLayout({...structuredClone(defaultLayout),elements:[legacy]}).elements[0];
  assert.equal(legacyResult.shape,undefined);
  assert.equal(legacyResult.color,undefined);
  assert.deepEqual(Object.keys(layoutShapes),['rect','ellipse','triangle','line']);
});
test('clock and date are independent elements with editable formats', () => {
  const morning = new Date(2026, 11, 20, 9, 5, 7);
  const evening = new Date(2026, 0, 2, 21, 30, 45);
  assert.equal(formatClock(morning, 'HH:mm:ss'), '09:05:07');
  assert.equal(formatClock(morning, 'hh:mm A'), '09:05 AM');
  assert.equal(formatClock(evening, 'hh:mm A'), '09:30 PM');
  assert.equal(formatClock(evening, 'H:m:s a'), '21:30:45 pm');
  assert.equal(formatClock(evening, '[Hora] HH:mm'), 'Hora 21:30');
  assert.equal(formatClock(morning, ''), '09:05:07');
  assert.equal(formatClockDate(morning), '20.12.2026');
  assert.equal(formatClockDate(morning, 'dd/mm/yyyy'), '20/12/2026');
  assert.equal(formatClockDate(morning, 'yyyy-mm-dd'), '2026-12-20');
  assert.equal(formatClockDate(morning, 'd [de] mmmm [de] yyyy'), '20 de diciembre de 2026');
  assert.equal(formatClockDate(new Date(2027, 0, 1, 0, 0, 0)), '01.01.2027');
  assert.equal(formatClockDate(morning, ''), '20.12.2026');
  assert.equal(validateClockFormat(''), 'HH:mm:ss');
  assert.equal(validateDateFormat(''), 'dd.mm.yyyy');
  assert.throws(() => validateClockFormat('H'.repeat(41)), /Formato de reloj/);
  assert.throws(() => validateDateFormat('d'.repeat(41)), /Formato de fecha/);
  const clock = createClockElement('clock-1');
  clock.timeFormat = 'hh:mm A';
  clock.fontFamily = 'georgia';
  clock.fontWeight = 800;
  clock.textAlign = 'right';
  clock.color = '#FFAA00';
  const clockResult = validateLayout({...structuredClone(defaultLayout), elements: [clock]}).elements[0];
  for (const [key, value] of Object.entries({timeFormat: 'hh:mm A', fontFamily: 'georgia', fontWeight: 800, textAlign: 'right', color: '#ffaa00'})) assert.equal(clockResult[key], value);
  assert.equal('showDate' in clock, false, 'El reloj no incluye la fecha');
  for (const patch of [{timeFormat: 12}, {timeFormat: 'H'.repeat(41)}, {fontFamily: 'comic'}, {fontWeight: 350}, {textAlign: 'justify'}, {color: 'red'}]) {
    const invalid = structuredClone(clock); Object.assign(invalid, patch);
    assert.throws(() => validateLayout({...structuredClone(defaultLayout), elements: [invalid]}));
  }
  const date = createDateElement('date-1');
  date.dateFormat = 'd [de] mmmm [de] yyyy';
  date.fontFamily = 'serif';
  date.fontWeight = 600;
  date.textAlign = 'left';
  date.color = '#AABBCC';
  const dateResult = validateLayout({...structuredClone(defaultLayout), elements: [date]}).elements[0];
  for (const [key, value] of Object.entries({dateFormat: 'd [de] mmmm [de] yyyy', fontFamily: 'serif', fontWeight: 600, textAlign: 'left', color: '#aabbcc'})) assert.equal(dateResult[key], value);
  assert.equal(dateResult.kind, 'date');
  assert.equal(dateResult.dateFormat, 'd [de] mmmm [de] yyyy');
  for (const patch of [{dateFormat: 12}, {dateFormat: 'd'.repeat(41)}, {fontFamily: 'comic'}, {fontWeight: 350}, {textAlign: 'justify'}, {color: 'red'}]) {
    const invalid = structuredClone(date); Object.assign(invalid, patch);
    assert.throws(() => validateLayout({...structuredClone(defaultLayout), elements: [invalid]}));
  }
  const both = validateLayout({...structuredClone(defaultLayout), elements: [clock, date]}).elements;
  assert.deepEqual(both.map(element => element.kind), ['clock', 'date']);
});
test('line shapes rotate around their center while staying inside the box', () => {
  const line = {...createShapeElement('line-1'), shape: 'line', stroke: '#ffffff', strokeWidth: 6, lineAngle: 45};
  assert.equal(validateLayout({...structuredClone(defaultLayout), elements: [line]}).elements[0].lineAngle, 45);
  assert.equal(validateLayout({...structuredClone(defaultLayout), elements: [{...line, lineAngle: 360}]}).elements[0].lineAngle, 360);
  assert.ok(Math.abs(lineChord(360, 100, 20).dx - 50) < 1e-9, '360° equivale a 0°');
  const legacy = {...line}; delete legacy.lineAngle;
  assert.equal(validateLayout({...structuredClone(defaultLayout), elements: [legacy]}).elements[0].lineAngle, undefined);
  for (const angle of [-1, 361, '45', NaN]) {
    const invalid = {...line, lineAngle: angle};
    assert.throws(() => validateLayout({...structuredClone(defaultLayout), elements: [invalid]}), /Ángulo de la línea/);
  }
  const horizontal = lineChord(0, 200, 50);
  assert.ok(Math.abs(horizontal.dx - 100) < 1e-9 && Math.abs(horizontal.dy) < 1e-9);
  const vertical = lineChord(90, 200, 50);
  assert.ok(Math.abs(vertical.dx) < 1e-9 && Math.abs(vertical.dy - 25) < 1e-9);
  const diagonal = lineChord(45, 200, 50);
  assert.ok(Math.abs(diagonal.dx - 25) < 1e-9 && Math.abs(diagonal.dy - 25) < 1e-9);
  assert.equal(normalizeLineAngle(-90), 270);
  assert.equal(normalizeLineAngle(450), 90);
  assert.ok(Math.abs(lineChord(180, 200, 50).dx + 100) < 1e-9);
});
test('the base theme CSS exposes the agent contract and remains valid', () => {
  for(const token of ['CONTEXTO PARA AGENTES DE IA','.layout-fill-item','.layout-shape','.layout-shape-bg','--shape-fill','--shape-opacity','.layout-clock','.layout-date','data-shape','data-text-effect','.mi-panel','@media']) assert.ok(baseThemeCSS.includes(token),token);
  assert.equal(validateThemeCSS(baseThemeCSS),baseThemeCSS);
  assert.ok(baseThemeCSS.length<=20000);
});
test('the shapes demo scene imports as a valid layout', () => {
  const imported=parseLayoutFile(fs.readFileSync(new URL('../examples/escena-demo-formas.json',import.meta.url),'utf8'));
  assert.equal(imported.name,'Escena compleja (demo)');
  assert.equal(imported.document.theme,'custom-demo-neon');
  assert.equal(imported.document.customThemes.length,1);
  assert.equal(imported.document.elements.filter(e=>e.kind==='fill').length,10);
  assert.equal(imported.document.elements.filter(e=>e.kind==='frame').length,2);
});
test('floating camera accepts free width and height like a window', () => {
  const camera={id:'messenger',kind:messengerCameraKind,title:'Cámara flotante',text:'',x:10,y:10,w:40,h:20,fontSize:26,hidden:false};
  assert.deepEqual(validateLayout({...structuredClone(defaultLayout),elements:[camera]}).elements,[camera]);
  for(const patch of [{w:4},{h:4},{x:70},{y:90}]) assert.throws(()=>validateLayout({...structuredClone(defaultLayout),elements:[{...camera,...patch}]}));
});

test('vertical templates fit the canvas, preserve theme and have independent editable elements', () => {
  assert.equal(defaultLayout.format,'portrait');
  for(const template of Object.keys(layoutTemplates))for(const theme of Object.keys(themes)){
    const layout=createVerticalLayout(template,theme);
    assert.deepEqual(validateLayout(layout),layout);
    assert.equal(layout.format,'portrait');assert.equal(layout.theme,theme);
    assert.ok(layout.elements.some(e=>e.id==='camera'&&e.kind==='frame'));
    assert.deepEqual(layout.elements.filter(isCameraWindow).map(e=>e.id),['camera']);
    layout.elements[0].title='Edited';
    assert.notEqual(createVerticalLayout(template,theme).elements[0].title,'Edited');
  }
});
test('text elements keep typography, alignment and shared text effects', () => {
  const base=defaultLayout.elements.find(e=>e.kind==='text');
  const text={...base,id:'text-custom',fontFamily:'serif',fontWeight:700,textAlign:'center',lineHeight:1.4,letterSpacing:1,textTransform:'uppercase',fontStyle:'italic',textEffect:'neon',textEffectColor:'#ff0000'};
  const result=validateLayout({...structuredClone(defaultLayout),elements:[text]}).elements[0];
  for(const [key,value] of Object.entries({fontFamily:'serif',fontWeight:700,textAlign:'center',lineHeight:1.4,letterSpacing:1,textTransform:'uppercase',fontStyle:'italic',textEffect:'neon',textEffectColor:'#ff0000'})) assert.equal(result[key],value);
  assert.equal(result.textEffectColor2,'#ffffff');
  for(const patch of [{fontFamily:'comic'},{fontWeight:350},{textAlign:'justify'},{lineHeight:3},{letterSpacing:30},{textTransform:'lowercase'},{fontStyle:'oblique'},{textEffect:'sparkle'},{textEffectColor:'red'}]){
    const invalid=structuredClone(text);Object.assign(invalid,patch);
    assert.throws(()=>validateLayout({...structuredClone(defaultLayout),elements:[invalid]}));
  }
});
test('text, clock and date accept installed Google fonts and resolve their font stack', () => {
  const id = 'a'.repeat(24), family = 'google:' + id;
  const text = {...defaultLayout.elements.find(e=>e.kind==='text'), id:'text-google', fontFamily:family};
  const clock = {...createClockElement('clock-google'), fontFamily:family};
  const date = {...createDateElement('date-google'), fontFamily:family};
  const result = validateLayout({...structuredClone(defaultLayout), elements:[text, clock, date]}).elements;
  assert.deepEqual(result.map(e=>e.fontFamily), [family, family, family]);
  assert.equal(layoutFontStack(family), '"GoogleFont-' + id + '", sans-serif');
  assert.equal(layoutFontStack('serif'), 'Georgia, serif');
  for(const patch of ['google:short', 'google:' + 'z'.repeat(24)]) {
    const invalid = structuredClone(text); invalid.fontFamily = patch;
    assert.throws(()=>validateLayout({...structuredClone(defaultLayout), elements:[invalid]}), /Fuente de texto inválida/);
  }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createLayoutModule} from '../backend/modules/layout.js';
import {defaultLayout,createIconRow} from '../shared/layout.js';
import {layoutImageAssets,serializeLayoutFile,parseLayoutFile} from '../shared/layout-file.js';
import {layoutOutputURL} from '../shared/layout-url.js';
import {viewForPath} from '../shared/routes.js';

test('named compositions persist independently without replacing the legacy layout',t=>{
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-library-'));
  t.after(()=>fs.rmSync(dataDir,{recursive:true,force:true}));
  const context={dataDir,changed(){}};
  const library=createLayoutModule(context);
  library.save(defaultLayout);
  const original=fs.readFileSync(path.join(dataDir,'layout.json'),'utf8');
  const a=library.create({name:' Gaming ',document:defaultLayout}).compositionId;
  const b=library.create({name:'Charlando',document:defaultLayout}).compositionId;
  const changed=structuredClone(defaultLayout);changed.elements[0].title='Solo gaming';
  const before=library.state().compositions[0].revision;
  assert.ok(library.saveComposition({id:a,document:changed}).layoutRevision>before);
  library.rename({id:a,name:'Gaming nuevo'});
  const state=createLayoutModule(context).state();
  assert.equal(state.compositions[0].name,'Gaming nuevo');
  assert.equal(state.compositions[0].document.elements[0].title,'Solo gaming');
  assert.deepEqual(state.compositions[1].document,defaultLayout);
  assert.equal(fs.readFileSync(path.join(dataDir,'layout.json'),'utf8'),original);
  assert.notEqual(layoutOutputURL('http://localhost:17900',a),layoutOutputURL('http://localhost:17900',b));
  assert.equal(viewForPath('/layout/'+a),'layout:'+a);
  const output = new URL(layoutOutputURL('http://localhost:17900',a));
  assert.equal(output.pathname,'/output/layout/'+a);
  assert.equal(output.search,'');
  const saved=fs.readFileSync(path.join(dataDir,'layout-compositions.json'),'utf8');
  assert.throws(()=>library.saveComposition({id:a,document:{}}));
  assert.throws(()=>library.saveComposition({id:'missing',document:defaultLayout}));
  assert.throws(()=>library.create({name:' ',document:defaultLayout}));
  assert.equal(fs.readFileSync(path.join(dataDir,'layout-compositions.json'),'utf8'),saved);
});

test('portable layout files preserve embedded media and control geometry and reject bad imports',()=>{
  const document=structuredClone(defaultLayout);
  document.elements[0].xpControls={x:.2,y:.3,scale:2};
  const row=createIconRow('icons');row.icons[0].image='data:image/png;base64,YQ==';document.elements.push(row);
  const parsed=parseLayoutFile(serializeLayoutFile('Mi escena',document));
  assert.deepEqual(parsed,{name:'Mi escena',document});
  const videoDocument={...document,transparent:false,backgroundMode:'video',backgroundVideo:'/notification-assets/'+'a'.repeat(64)+'.mp4'};
  const backgroundData='data:video/mp4;base64,YQ==';
  assert.deepEqual(parseLayoutFile(serializeLayoutFile('Video',videoDocument,backgroundData)),{name:'Video',document:videoDocument,backgroundData});
  assert.deepEqual(parseLayoutFile(JSON.stringify(document)).document,document);
  assert.throws(()=>parseLayoutFile('{'));
  assert.throws(()=>parseLayoutFile('{"type":"live-studio-layout","version":2}'),/Versión/);
  assert.throws(()=>parseLayoutFile('{"theme":"xp"}'));
});

test('portable layout files include each GIF or image once and reject missing assets',()=>{
  const asset='/notification-assets/'+'b'.repeat(64)+'.gif';
  const base=defaultLayout.elements[0];
  const document={...structuredClone(defaultLayout),elements:[
    {...base,id:'image-1',kind:'image',title:'Gato',text:'',image:asset,fit:'contain',x:10,y:10,w:30,h:20},
    {...base,id:'image-2',kind:'image',title:'Gato copia',text:'',image:asset,fit:'cover',x:45,y:10,w:30,h:20},
  ]};
  const imageAssets={[asset]:'data:image/gif;base64,YQ=='};
  assert.deepEqual(layoutImageAssets(document),[asset]);
  assert.deepEqual(parseLayoutFile(serializeLayoutFile('GIFs',document,undefined,imageAssets)),{name:'GIFs',document,imageAssets});
  assert.throws(()=>parseLayoutFile(serializeLayoutFile('GIFs',document)),/Falta una imagen/);
  assert.throws(()=>parseLayoutFile(JSON.stringify(document)),/Falta una imagen/);
  assert.throws(()=>parseLayoutFile(JSON.stringify({type:'live-studio-layout',version:1,name:'GIFs',document,imageAssets:{[asset]:'data:image/svg+xml;base64,PHN2Zz4='}})),/Archivo de imágenes/);
  assert.throws(()=>parseLayoutFile(JSON.stringify({type:'live-studio-layout',version:1,name:'GIFs',document,imageAssets:{[asset]:'data:image/gif;base64,'+'a'.repeat(28000001)}})),/Archivo de imágenes/);
});

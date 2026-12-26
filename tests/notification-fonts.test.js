import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {notificationFonts} from '../modules/notifications/fonts.js';
test('Google font installation downloads local assets and survives offline restart',async t=>{
  const directory=fs.mkdtempSync(new URL('./scratch-fonts-',import.meta.url));
  t.after(()=>{for(const name of fs.readdirSync(directory)){const file=path.join(directory,name);if(name==='notification-fonts'){for(const asset of fs.readdirSync(file))fs.unlinkSync(path.join(file,asset));fs.rmdirSync(file);}else fs.unlinkSync(file);}fs.rmdirSync(directory);});
  const bytes=Buffer.concat([Buffer.from('wOF2'),Buffer.alloc(40)]);let calls=0,fail=false,requested='';
  t.mock.method(globalThis,'fetch',async url=>{calls++;if(String(url).startsWith('https://fonts.googleapis.com/'))requested=String(url);if(fail)return new Response('Not found',{status:404});return new Response(String(url).startsWith('https://fonts.googleapis.com/')?"@font-face{font-family:'Montserrat';font-style:normal;font-weight:400;src:url(https://fonts.gstatic.com/s/montserrat/v1/test.woff2) format('woff2');unicode-range:U+0000-00FF;}":bytes);});
  const fonts=notificationFonts(directory,()=>{}),font=await fonts.install('Montserrat');
  assert.equal(calls,2);assert.equal(font.name,'Montserrat');
  assert.match(requested,/wght%40400%3B500%3B600%3B700%3B800%3B900/);
  const css=fonts.read(font.id+'.css').bytes.toString();assert.match(css,/\/notification-fonts\/[a-f0-9]{64}\.woff2/);assert.doesNotMatch(css,/https:/);
  assert.deepEqual(fonts.read(css.match(/notification-fonts\/([^')]+)/)[1]).bytes,bytes);
  const restarted=notificationFonts(directory,()=>{});assert.equal(restarted.state().items[0].name,'Montserrat');
  await restarted.install('montserrat');assert.equal(calls,2,'Installed fonts must not need network');
  assert.equal(fonts.read('../notifications.json'),null);
  await assert.rejects(fonts.install('Bad&family=Other'));
  fail=true;
  await assert.rejects(fonts.install('Not A Font'));assert.equal(fonts.state().installing,false);assert.equal(fonts.state().items.length,1);
});
test('Google font search caches the catalog and keeps searching offline with cached families',async t=>{
  const directory=fs.mkdtempSync(new URL('./scratch-font-search-',import.meta.url));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  let calls=0,fail=false;
  const catalog={familyMetadataList:[
    {family:'Anton',popularity:20},
    {family:'Bungee',popularity:5},
    {family:'Dela Gothic One',popularity:1},
    {family:'Montserrat',popularity:10},
    {family:'M Plus 1',popularity:30},
  ]};
  t.mock.method(globalThis,'fetch',async()=>{calls++;if(fail)throw new Error('Sin conexión');return new Response(JSON.stringify(catalog),{status:200});});
  const fonts=notificationFonts(directory,()=>{});
  assert.deepEqual((await fonts.search('GOTHIC')).items,[{name:'Dela Gothic One'}]);
  assert.deepEqual((await fonts.search('  ')).items.map(item=>item.name),['Dela Gothic One','Bungee','Montserrat','Anton','M Plus 1']);
  assert.deepEqual((await fonts.search('an')).items.map(item=>item.name),['Anton']);
  assert.equal(calls,1);
  const restarted=notificationFonts(directory,()=>{});
  assert.deepEqual((await restarted.search('bungee')).items,[{name:'Bungee'}]);
  assert.equal(calls,1,'A fresh disk cache avoids downloading the catalog again');
  fs.writeFileSync(path.join(directory,'notification-fonts-catalog.json'),JSON.stringify({updatedAt:0,items:[{family:'Anton',popularity:1}]}));
  fail=true;
  const stale=notificationFonts(directory,()=>{});
  assert.deepEqual((await stale.search('anton')).items,[{name:'Anton'}]);
  assert.equal(calls,2,'A stale cache still works when Google Fonts cannot be reached');
  const emptyDirectory=fs.mkdtempSync(new URL('./scratch-font-search-empty-',import.meta.url));
  t.after(()=>fs.rmSync(emptyDirectory,{recursive:true,force:true}));
  await assert.rejects(notificationFonts(emptyDirectory,()=>{}).search('anton'),/No se pudo consultar Google Fonts/);
});

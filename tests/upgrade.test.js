import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {sources} from '../pdf.js';
import {navFile,zoneFile} from '../aero-store.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {files,revision}=JSON.parse(read('files.json'));
const scope='https://example.org/L39-Albatros/';
const prefix='albatros:'+scope+':';

for(const prior of ['r4','r5','r6','r7','r8','r9','r10','r11','r12','r13','r14','r15','r16','r17','r18','r19','r20','r21','r22','r23','r24','r25','r26','r27','r28','r29','r30','r31','r32','r33','r34','r35','r36','r37'])for(const saved of ['r13','r14','r15','r16','r17','r18','r19','r20','r21','r22','r23','r24','r25','r26','r27','r28','r29','r30','r31','r32','r33','r34','r35','r36','r37'].includes(prior)?[true,false,'nav']:[true,false])test('Переход с '+prior+', офлайн-копия книг '+(saved==='nav'?'только навигатор':saved?'есть':'удалена'),async()=>{
 const events={},storage=new Map(),old=prefix+prior,current=prefix+revision;
 const caches={
  keys:async()=>[...storage.keys()],
  delete:async k=>storage.delete(k),
  open:async k=>{
   if(!storage.has(k))storage.set(k,new Map());
   const m=storage.get(k);
   return {match:async u=>m.get(u),put:async(u,r)=>m.set(u,r)};
  }
 };
 const before=await caches.open(old);
 for(const p of ['index.html',...(prior==='r4'?['books/pad.pdf']:sources.pad.map(n=>'books/'+n)),'assets/atlas/pad0.bin','data/pages.json','data/catalog.json','training.js','app.js','books/ao.pdf']){
  if(saved==='nav'?navFile(p):saved||!p.startsWith('books/'))await before.put(scope+p,new Response('old'));
 }
 if(saved==='nav')await before.put(scope+'aero.js',new Response('old'));
 const self={registration:{scope},clients:{claim:async()=>{}},skipWaiting:async()=>{},
  addEventListener:(name,fn)=>events[name]=fn};
 const fetch=async u=>new Response(u===scope+'files.json'?read('files.json'):'new');
 runInNewContext(read('sw.js'),{self,caches,fetch,URL});
 for(const name of ['install','activate']){
  let done;
  events[name]({waitUntil:p=>done=p});
  await done;
 }
 assert.deepEqual(await caches.keys(),[current]);
 const after=await caches.open(current);
 assert.equal(await (await after.match(scope+zoneFile)).text(),'new');
 if(saved==='nav'){
  for(const p of files)assert.equal(!!await after.match(scope+p),navFile(p),p);
  return;
 }
 assert.equal(await after.match(scope+'books/pad.pdf'),undefined);
 for(const p of files)assert.equal(!!await after.match(scope+p),saved||!p.startsWith('books/'),p);
 for(const p of ['data/figures.json','assets/atlas/nav0.bin','assets/atlas/nav0.webp','data/catalog.json','data/pages.json','training.js','app.js','bank.js','method.js','data/nav.json','lib/openjpeg.wasm','lib/jbig2.wasm'])assert.equal(await (await after.match(scope+p)).text(),'new');
 assert.equal(await (await after.match(scope+'assets/atlas/pad0.bin')).text(),prior==='r4'?'new':'old');
 if(saved){
  assert.equal(await (await after.match(scope+'books/pop.pdf')).text(),'new');
  for(const name of sources.pad)assert.equal(await (await after.match(scope+'books/'+name)).text(),prior==='r4'?'new':'old');
  assert.equal(await (await after.match(scope+'books/ao.pdf')).text(),'old');
 }
});

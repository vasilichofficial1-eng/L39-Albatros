import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {entries,Index,fold,related} from '../search.js';
import {guides,questionFigures} from '../guides.js';
import {sources} from '../pdf.js';

const file=name=>new URL('../'+name,import.meta.url);
const read=name=>readFileSync(file(name));
const data=name=>JSON.parse(read('data/'+name+'.json'));
const catalog=data('catalog'),pages={...data('pages'),...data('nav')},figures=data('figures');
const {list,byId}=entries(catalog,figures);
const idx=new Index(list,pages);
const ids=(query,exact=false)=>idx.search(query,exact).map(h=>h.id);
const topic='коэффициент подъёмной силы';

test('Учтены все листы, кроме пустых листов АО и ОК',()=>{
 assert.equal(Object.values(catalog).reduce((n,b)=>n+b.count,0),1496);
 assert.equal(list.length,1630);
 assert.equal(byId.size,list.length);
 assert.deepEqual([...byId.keys()].sort(),Object.keys(pages).sort());
 for(const [b,book] of Object.entries(catalog)){
  const numbers=new Set(book.pages.map(r=>r[1]));
  const missing=Array.from({length:book.count},(_,i)=>i+1).filter(n=>!numbers.has(n));
  assert.deepEqual(missing,({ao:[137],pop:[114]})[b]||[]);
  for(const [n] of book.toc)assert.ok(byId.has(b+n),'Оглавление '+b+n);
  for(const [n,f,side] of book.pages){
   assert.ok(f>0&&f<=book.count&&[0,1,2].includes(side));
   assert.ok(byId.get(b+n).title);
   assert.ok(pages[b+n].every(t=>typeof t==='string'));
  }
 }
 assert.deepEqual([45,46,47,48].map(n=>byId.get('ao'+n).f),[23,24,24,23]);
 assert.equal(byId.get('air26').side,2);
 assert.equal(byId.get('air28').f,27);
 assert.equal(byId.get('air256').f,255);
 assert.ok(ids('вооружение').includes('av3'));
 assert.ok(ids('компрессор').includes('air169'));
 assert.ok(!list.some(e=>e.b==='sd'));
});
test('25 тем и 719 иллюстраций ведут к существующим страницам',()=>{
 const keys=new Set(figures.map(f=>f.key));
 assert.equal(keys.size,719);
 assert.equal(keys.size,figures.length);
 const counts={rle:77,pad:101,air:141,ao:128,av:55,nav:217};
 const packs=new Map();
 for(const [b,n] of Object.entries(counts))assert.equal(figures.filter(f=>byId.get(f.id)?.b===b).length,n);
 const pagesWithFigures=new Set(figures.map(f=>f.id));
 assert.ok(pagesWithFigures.size>400);
 const rle=new Set(figures.filter(f=>f.id.startsWith('rle')).map(f=>parseInt(f.num)));
 for(let i=1;i<=73;i++)assert.ok(rle.has(i));
 assert.equal(new Set(guides.map(g=>g.key)).size,25);
 for(const f of figures){
  assert.ok(byId.has(f.id),f.id);
  const [name,start,length]=f.file,[tile,position]=f.tile;
  if(!packs.has(name))packs.set(name,read('assets/atlas/'+name+'.bin'));
  const bytes=packs.get(name).subarray(start,start+length);
  assert.equal(bytes.subarray(8,12).toString(),'WEBP',f.key);
  assert.equal(bytes.readUInt32LE(4)+8,length,f.key);
  assert.ok(position>=0&&position<20&&statSync(file('assets/atlas/'+tile+'.webp')).size>0);
 }
 for(const g of guides){
  if(g.figure)assert.ok(keys.has(g.figure),g.key);
  assert.ok(ids(g.query).length,g.query);
  for(const [id,title,body] of g.links)assert.ok(byId.has(id)&&title&&body,id);
 }
});
test('Су, механизация и угол атаки находятся с разными написаниями',()=>{
 const results=ids(topic);
 assert.deepEqual(results.slice(0,2),['pad15','pad14']);
 assert.deepEqual(results,ids('коэффициент подъемной силы'));
 assert.deepEqual(results,ids('коэффициент подьёмной силы'));
 assert.ok(results.includes('air14'));
 assert.ok(results.includes('pad10'));
 for(const q of ['Cy','C_y','сУ','Сy','Cу']){
  assert.deepEqual(ids(q),ids('Су'));
  assert.equal(related(q)[0]?.key,'lift');
 }
 const mechanical=ids('Как влияет механизация на коэффициент подъемной силы?');
 for(const k of ['pad14','pad15','air14'])assert.ok(mechanical.includes(k),k);
 assert.ok(ids('щелевой эффект').includes('pad15'));
 assert.ok(ids('угол атаки').includes('pad10'));
 assert.equal(related('подъёмная сила')[0].key,'lift');
 assert.deepEqual([...new Set(related(topic)[0].links.map(x=>byId.get(x[0]).b))].sort(),['air','ao','pad','pop','rle']);
});
test('Точная фраза использует только основной текст страницы',()=>{
 const exact=ids(topic,true);
 assert.ok(exact.includes('pad15'));
 assert.ok(exact.length<ids(topic).length);
 for(const id of exact)assert.ok(fold(pages[id][0]).includes(fold(topic)));
 assert.ok(!exact.includes('pad14'));
 assert.equal(ids('  ').length,0);
 assert.equal(ids('роаолшсвдвнещгщу').length,0);
});
test('Запросы по обозначениям, системам и словоформам',()=>{
 assert.deepEqual(ids('АИ-25ТЛ'),ids('ai25tl'));
 assert.deepEqual(ids('РСБН-5С'),ids('rsbn5c'));
 assert.equal(related('закрылок')[0].key,'flaps');
 assert.ok(ids('закрылки').includes('rle190'));
 assert.ok(ids('гидросистема').includes('air80'));
 assert.ok(ids('приборная доска').includes('rle204'));
 assert.ok(ids('РСБН-5С').some(id=>id.startsWith('ao')));
});
test('Файлы PDF совпадают с оригиналами после объединения частей',()=>{
 const expected={
  nav:'dae87b202e2aaf2dba549d5bddcc0336807603665fbe440be2b00f03f003e027',
  pop:'6e5538956b48f212187c8bf6a5a2c3b65ebbfea6dbe961d7ad162bc20d877b2c',
  ao:'f7a57e7a5014ec03d5d99f773d835fb0dcf2a784e531bbd3c3c4eab90b179553',
  pad:'4042085ea89b6805463a84a7f87fd8f19edf9a23f3acca8ccd1b7e76763533fe',
  rle:'678e279259bea133b30d69c4368bac1f689bcb0d752a0714e8cea6a5dd38261f',
  air:'79a6b68bc21a0cb892049f595cb880688b13e9bedf377f0b095667bfa9af3b5e',
  av:'3d4ab8a7cee32141be4e5b77ead7b0677833ecb895dcfe0fa89efdc2125349b0'
 };
 for(const [b,parts] of Object.entries(sources)){
  const digest=createHash('sha256');
  for(const part of parts)digest.update(read('books/'+part));
  assert.equal(digest.digest('hex'),expected[b],b);
 }
});
test('Опись офлайн-режима согласована с текущей версией',()=>{
 const {files,revision}=JSON.parse(read('files.json'));
 assert.ok(read('sw.js').toString().includes("REVISION='"+revision+"'"));
 assert.equal(files.length,new Set(files).size);
 for(const name of files){
  assert.ok(!name.includes('..')&&!name.startsWith('/'),name);
  assert.ok(statSync(file(name)).size<25*1024*1024,name);
 }
 for(const base of ['index.html','app.js','style.css','worker.js','files.json','lib/pdf.worker.min.js','data/pages.json','data/catalog.json','data/figures.json',...figures.flatMap(f=>['assets/atlas/'+f.file[0]+'.bin','assets/atlas/'+f.tile[0]+'.webp']),'bank.js','method.js','guides.js','data/nav.json',...Object.values(sources).flat().map(x=>'books/'+x)]){
  assert.ok(files.includes(base),base);
 }
});

test('ПАД 1985 — все страницы, введение и приложения',()=>{
 assert.deepEqual(catalog.pad.pages,Array.from({length:248},(_,i)=>[i+1,i+1,0]));
 assert.ok(ids('Практическая аэродинамика',true).includes('pad4'));
 assert.ok(ids('первые и вторые режимы',true).includes('pad100'));
 assert.ok(ids('ПРИНЯТЫЕ СОКРАЩЕНИЯ',true).includes('pad3'));
 assert.equal(catalog.pad.toc.filter(t=>/^\d+\.\d+\./.test(t[1])).length,73);
 assert.equal(figures.filter(f=>f.id==='pad92').length,2);
 for(let i=1;i<=4;i++)assert.equal(figures.find(f=>f.key==='pad-s'+i).id,'pad'+(237+i));
 const {files}=JSON.parse(read('files.json'));
 for(const codec of ['openjpeg','jbig2'])assert.ok(files.includes('lib/'+codec+'.wasm'));
});

test('Опорный конспект — нумерация, текст и поиск',()=>{
 assert.equal(catalog.pop.count,118);
 assert.equal(catalog.pop.pages.length,117);
 assert.deepEqual(catalog.pop.pages.slice(-5),[[113,113,0],[127,115,0],[128,116,0],[129,117,0],[130,118,0]]);
 assert.ok(ids('Типовые задачи',true).includes('pop130'));
 assert.ok(ids('Дополнительные вопросы',true).includes('pop129'));
 assert.ok(ids('Индивидуальное задание',true).includes('pop35'));
 for(const [n] of catalog.pop.pages){
  const t=pages['pop'+n][0];
  assert.ok(t.length>30&&!/[\uE000-\uF8FF]/u.test(t),String(n));
 }
});

test('Все рисунки Самолётовождения открываются из галереи и доступны офлайн',()=>{
 const counts=[6,16,18,10,6,2,14,3,2,6,1,8,21,4,13,6,16,12,8,5,2,21,11,2,4];
 const nav=figures.filter(f=>byId.get(f.id)?.b==='nav');
 assert.deepEqual(nav.map(f=>f.num),counts.flatMap((n,i)=>Array.from({length:n},(_,j)=>(i+1)+'.'+(j+1))));
 const files=new Set(JSON.parse(read('files.json')).files);
 const packs=new Map();
 for(const [i,f] of nav.entries()){
  const [name,start,length]=f.file;
  const path='assets/atlas/'+name+'.bin',tile='assets/atlas/'+f.tile[0]+'.webp';
  assert.ok(files.has(path)&&files.has(tile));
  if(!packs.has(path))packs.set(path,read(path));
  const img=packs.get(path).subarray(start,start+length);
  assert.equal(img.subarray(8,12).toString(),'WEBP');
  assert.equal(img.readUInt32LE(4)+8,length);
  assert.deepEqual(f.tile,['nav'+Math.floor(i/20),i%20]);
  assert.ok(byId.get(f.id).figs.includes(f));
 }
 for(const key of Object.values(questionFigures))assert.ok(nav.some(f=>f.key===key),key);
 assert.equal(nav.find(f=>f.num==='7.3').id,'nav84');
});

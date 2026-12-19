import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cases,questions,updateCatalog} from '../study.js';
import {guides} from '../guides.js';
import {fold,entries} from '../search.js';

const read=file=>JSON.parse(readFileSync(new URL('../'+file,import.meta.url)));
const books=read('data/catalog.json'),figs=read('data/figures.json'),texts=read('data/pages.json');
updateCatalog(books.rle);
const {byId}=entries(books,figs);

test('Каждый заголовок главы VIII есть на указанной странице РЛЭ',()=>{
 assert.equal(cases.length,66);
 assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
 let position=0;
 for(const c of cases){
  assert.ok(c.page>=149&&c.page<=184&&c.top>0&&c.top<1000);
  assert.ok(c.page*1000+c.top>position,c.title);
  position=c.page*1000+c.top;
  assert.ok(fold(texts[c.source][0]).includes(fold(c.title)),c.title);
  assert.ok(byId.get(c.source).heads.includes(c.title));
 }
 assert.equal(cases.find(c=>c.title.startsWith('Самовыключение')).page,150);
 assert.equal(cases.find(c=>c.title.endsWith('2457.8')).page,167);
 assert.equal(cases.find(c=>c.title.endsWith('заданному азимуту')).page,172);
 const again=structuredClone(books.rle);
 updateCatalog(again);
 assert.deepEqual(again.toc,books.rle.toc);
});
test('Вопросы ведут на доступные страницы, в темы и галерею',()=>{
 assert.equal(new Set(questions.map(x=>x.id)).size,questions.length);
 assert.ok(questions.length>=12);
 for(const q of questions){
  assert.match(q.id,/^[a-z0-9-]+$/);
  if(q.kind)assert.ok(q.body&&q.links.length&&q.refs.length);
  else assert.ok(q.short&&q.detail&&q.refs.length);
  for(const id of q.refs)assert.ok(byId.has(id),id);
  if(q.figure)assert.ok(figs.some(f=>f.key===q.figure),q.figure);
  if(!q.kind)assert.ok(guides.some(g=>g.key===q.topic),q.topic);
 }
 assert.ok(read('files.json').files.includes('study.js'));
});


import {lessons} from '../method.js';
test('Новые вопросы с постоянными номерами, проверяемыми источниками и темами',()=>{
 assert.ok(questions.length>=100);
 for(const q of questions){
  assert.match(q.id,/^[0-9]{3}$/);
  assert.ok(q.title.endsWith('?')&&q.short.length>25&&q.detail.length>35,q.id);
  assert.equal(q.label,'№ '+q.id);
 }
 assert.equal(new Set(questions.map(x=>x.title)).size,questions.length);
 for(const g of guides)assert.ok(questions.some(q=>q.topic===g.key),g.key);
 for(const b in books)assert.ok(questions.some(q=>q.refs.some(id=>byId.get(id).b===b)),b);
 const files=read('files.json').files;
 for(const f of ['method.js','bank.js','data/nav.json'])assert.ok(files.includes(f));
 assert.ok(!files.includes('popkov.js'));
});
test('Методика сохраняет девять тем двух листов и списки методов и приёмов',()=>{
 assert.equal(lessons.length,9);
 assert.deepEqual(lessons[1][1].slice(1).map(l=>l[1].length),[7,6,3,2]);
 assert.deepEqual(lessons[6][1].slice(0,3).map(l=>l[1].length),[5,6,5]);
 assert.match(lessons[8][1].at(-1)[1],/неполное/);
});
test('Самолётовождение — 369 страниц, 25 глав и все переходы',()=>{
 const nav=read('data/nav.json');
 assert.equal(books.nav.count,369);
 assert.equal(books.nav.toc.filter(t=>t[2]).length,27);
 assert.equal(books.nav.pages.length,369);
 assert.match(nav.nav83[0],/Навигационный треугольник/);
 for(let i=1;i<=369;i++)assert.ok(nav['nav'+i][0].length);
 for(const n of [39,63,83,104,144,155,163,285,311,333,345])assert.ok(books.nav.toc.some(t=>t[0]===n),String(n));
});

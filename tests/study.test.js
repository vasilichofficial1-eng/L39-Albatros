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
  assert.ok(q.short&&q.detail&&q.refs.length);
  for(const id of q.refs)assert.ok(byId.has(id),id);
  if(q.figure)assert.ok(figs.some(f=>f.key===q.figure),q.figure);
  assert.ok(guides.some(g=>g.key===q.topic),q.topic);
 }
 assert.ok(read('files.json').files.includes('study.js'));
});

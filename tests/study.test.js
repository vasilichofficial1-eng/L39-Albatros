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

test('Карточки Попкова — все группы, номера, условия и источники',()=>{
 const rows=questions.filter(q=>q.kind);
 assert.equal(questions.length,300);
 assert.equal(rows.length,288);
 for(const [kind,count] of Object.entries({exam:35,extra:32,task:19,problem:52,self:25,one:38,two:31,example:49,inline:7})){
  const group=rows.filter(q=>q.kind===kind);
  assert.equal(group.length,count,kind);
  assert.equal(new Set(group.map(x=>x.label)).size,count);
 }
 for(const q of rows){
  assert.ok(q.source===q.refs[0]&&q.top>0&&q.top<1000,q.id);
  for(const n of q.links)assert.ok(byId.has('pop'+n),q.id);
  assert.ok(!/[\uE000-\uF8FF]/u.test(q.body));
 }
 const card=id=>rows.find(q=>q.id==='pop-'+id);
 assert.ok(card('exam-15').body.includes('боковым ветром'));
 assert.ok(card('exam-15').refs.includes('pop128'));
 assert.equal(card('extra-4').body.split('•').length,8);
 assert.equal(card('task-4').body.split('•').length,3);
 assert.ok(card('task-19').body.includes('скоростной напор'));
 assert.equal(rows.filter(x=>x.label.startsWith('Расчёт')).length,22);
 assert.ok(read('files.json').files.includes('popkov.js'));
});

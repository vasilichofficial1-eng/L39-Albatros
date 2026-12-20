import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trainingCards,trainingSources,failureTopics,theoryTopics,navigationTopics} from '../training.js';
import {cases,updateCatalog} from '../study.js';
import {entries} from '../search.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=read('data/catalog.json');
updateCatalog(catalog.rle);
const {byId}=entries(catalog,read('data/figures.json'));
test('Карточки тренажа: 12 комплексных и 3 дополнительных, все темы с фотографий',()=>{
 const cards=trainingCards();
 assert.equal(cards.length,15);
 assert.equal(failureTopics.length,12);
 assert.equal(theoryTopics.length,15);
 assert.equal(navigationTopics.length,12);
 assert.deepEqual(cards.map(c=>c.failures.length),[7,6,7,6,7,7,7,7,5,6,7,6,0,0,0]);
 assert.ok(cards.every(c=>c.theory.length===4));
 assert.ok(cards.slice(0,12).every(c=>c.navigation));
 assert.ok(cards.slice(12).every(c=>!c.navigation));
});
test('Каждая ссылка на источник существует, метки РЛЭ сохранены',()=>{
 for(const card of trainingCards()){
  const refs=[...card.failures.map(x=>x.slice(1)),...card.theory.map(x=>x.slice(2)),...(card.navigation?[card.navigation.slice(3)]:[])];
  for(const set of refs)for(const ref of set){
   const links=trainingSources([ref],cases,byId);
   assert.ok(links.length,ref);
   for(const link of links)assert.ok(byId.has(link.id),link.id);
   if(cases.some(c=>c.id===ref))assert.ok(links.some(x=>x.section===ref),ref);
  }
 }
 assert.equal(trainingSources(['150-68','150-439'],cases,byId).filter(x=>x.section).length,2);
});
test('Модуль включён в офлайн-поставку',()=>assert.ok(read('files.json').files.includes('training.js')));

import {rleSection,passages,drills,illustrations,theoryReading} from '../training.js';
import {fragments} from '../sections.js';
import {questions} from '../study.js';
import {fold} from '../search.js';
const pages=read('data/pages.json');
const passage=(number,i)=>passages(number,failureTopics[number-1][i-1].slice(1),cases,pages).map(x=>x.text).join('\n');

test('66 заголовков РЛЭ разбивают главу без пропусков, повторов и соседних заголовков',()=>{
 const rows=cases.map(c=>rleSection(c.id,cases,pages).map(x=>x.text).join('\n'));
 for(const [i,c] of cases.entries()){
  assert.ok(fold(rows[i]).startsWith(fold(c.title)),c.title);
  if(i+1<cases.length)assert.ok(!fold(rows[i]).endsWith(fold(cases[i+1].title)));
 }
 const whole=Array.from({length:36},(_,i)=>pages['rle'+(149+i)][0]).join('\n');
 const compact=s=>s.replace(/\s/g,'');
 assert.equal(compact(rows.join('\n')),compact(whole.slice(whole.indexOf('ОТКАЗ ДВИГАТЕЛЯ НА ВЗЛЕТЕ'))));
});
test('В 78 вопросах об отказах есть фрагменты. Четыре варианта запуска разделены',()=>{
 let count=0;
 for(const {number,failures} of trainingCards())for(const [i,t] of failures.entries()){
  assert.ok(passage(number,i+1).length>55,t[0]);count++;
 }
 assert.equal(count,78);
 for(const n of [3,4,5,6]){
  const body=passage(n,1);
  assert.deepEqual([...body.matchAll(/^63[0-9]\./gm)].map(m=>Number(m[0])),[630,631,629+n]);
  assert.match(body,/ПРЕДУПРЕЖДЕНИЯ/);
  assert.doesNotMatch(body,/КОЛЕБАНИЯ ОБОРОТОВ/);
 }
});
test('Ни верх предыдущей темы, ни начало следующей не выведены',()=>{
 assert.doesNotMatch(passage(1,1),/^(?:САМОВЫКЛЮЧЕНИЕ ДВИГАТЕЛЯ В ПОЛЕТЕ|Глава VIII)/m);
 assert.match(passage(1,6),/^298\./);
 assert.doesNotMatch(passage(1,6),/297\.|300\.|Штопор самолета/);
 assert.doesNotMatch(passage(2,5),/305\.|308\.|Ошибки при выполнении/);
 assert.match(passage(3,6),/317\./);
 assert.doesNotMatch(passage(3,6),/316\.|319\./);
 assert.match(passage(8,6),/несрабатывания системы управления катапультированием/);
 for(const n of [10,12]){
  const x=passage(n,5);
  assert.deepEqual([...x.matchAll(/^\d{3}\./gm)].map(m=>Number(m[0])),[693,694,695,696,699,700]);
 }
 const osp=passages(9,['rle92'],cases,pages)[0].text;
 assert.match(osp,/419\./);assert.doesNotMatch(osp,/420\./);
 assert.match(passages(12,['rle92'],cases,pages)[0].text,/421\./);
});
test('Теоретические пояснения, целевые рисунки и 12 штурманских примеров',()=>{
 for(const [title,body] of theoryTopics.flat())assert.ok(body.length>160&&!/требуется штурманское|не предоставлено/i.test(body),title);
 const figures=read('data/figures.json');
 for(const names of Object.values(illustrations))for(const key of names.split(' '))assert.ok(figures.some(fig=>fig.key===key),key);
 for(const spec of Object.values(theoryReading))assert.ok(fragments(spec).length);
 assert.equal(drills.length,12);
 for(const [pages,formula,units,example] of drills){
  assert.ok(pages&&formula.length>5&&units.length>20&&example.length>50&&/\d/.test(example));
 }
 assert.ok(drills[3][3].includes(String(Math.round(100**2/9.81))));
 assert.ok(drills[4][3].includes(String(Math.round(Math.PI*100/9.81/2))));
 assert.ok(drills[5][3].includes(String(Math.round(85-(Math.atan(.1)+Math.atan(.05))*180/Math.PI))));
 assert.ok(drills[9][3].includes((Math.asin(.1)*180/Math.PI).toFixed(2).replace('.',',')));
});
test('Фрагменты конспекта привязаны к новым вопросам. Заголовок соседней темы исключён',()=>{
 assert.ok(read('files.json').files.includes('sections.js'));
 for(const q of questions.filter(q=>q.section)){
  const clips=fragments(q.section);
  assert.ok(clips.length,q.id);
  for(const {n,top,bottom} of clips){
   assert.ok(byId.has('pop'+n)&&top>=30&&top<bottom&&bottom<570,q.id);
   assert.ok(![21,22,34,35,36,37,38,61,62,63,97,98,99].includes(n),q.id);
  }
 }
 const expected=[{n:13,top:91,bottom:563},{n:14,top:36,bottom:168}];
 assert.deepEqual(fragments(questions.find(q=>q.id==='011').section),expected);
 assert.equal(fragments('speeds')[0].top,expected[1].bottom);
 assert.equal(fragments('cy').at(-1).bottom,fragments('cx')[0].top);
 assert.equal(fragments('polar').at(-1).bottom,fragments('quality')[0].top);
 assert.equal(fragments('recover').at(-1).bottom,246);
});

import {navReading,methodReading} from '../training.js';
import {lessons} from '../method.js';
test('Самолётовождение и МЛО во всех карточках ведут на страницы и темы с текстом',()=>{
 const nav=read('data/nav.json');
 const check=spec=>{
  for(const part of spec.split(', ')){
   assert.match(part,/^\d+(?:–\d+)?$/);
   const [start,end=start]=part.split('–').map(Number);
   assert.ok(start<=end,part);
   for(let p=start;p<=end;p++)assert.ok(byId.has('nav'+p)&&nav['nav'+p]?.[0].trim(),part);
  }
 };
 assert.equal(methodReading.length,15);
 assert.equal(navReading.length,15);
 for(const [i,card] of trainingCards().entries()){
  check(navReading[i]);
  const m=methodReading[i];
  assert.ok(m.lessons.length&&m.lessons.every(n=>lessons[n-1]?.[1].length));
  if(m.pages)check(m.pages);
  if(!card.navigation)continue;
  if(card.number===7){
   assert.ok(card.navigation.includes('rle103'));
   assert.ok(drills[i][3].includes(String(400*0.775)));
  }else check(drills[i][0]);
 }
 assert.deepEqual(methodReading[14].lessons,[7,8]);
 assert.match(theoryTopics[0][3][1],/Совместное пилотирование/i);
 assert.match(theoryTopics[1][3][1],/Розыгрыш полёта/i);
 assert.match(theoryTopics[1][1][1],/Восемь элементов/);
 assert.match(theoryTopics[2][1][1],/пять правил/);
 assert.match(theoryTopics[3][1][1],/подписать время/);
});

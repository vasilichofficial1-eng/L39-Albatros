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

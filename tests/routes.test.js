import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WGS84} from '../lib/geodesic-2.2.js';
import {bindRoutes,routeBar,quickRoutes,prepareRoutes,fromBeacon,drawRoutes,tickLabel,tickDetails,routeLayers} from '../aero-routes.js';
import {field} from '../district.js';
import {projection} from '../aero-field.js';
import {camera} from '../aero-aircraft.js';

const project=projection(field.kta).toMap;
test('Истинные азимуты и дальности №14 отсчитываются от РСБН',()=>{
 const list=quickRoutes(14,0).list;
 for(const [i,[az,km]] of [[308,18],[353,25],[49,38],[55,12]].entries()){
  const p=fromBeacon(list[i].coord);
  assert.ok(Math.abs(p.az-az)<1e-6&&Math.abs(p.km-km)<1e-6);
 }
});
const toLL=projection(field.kta).toLL;
const deg=(a,b)=>Math.abs((a-b+540)%360-180);
const dist=(a,b)=>WGS84.Inverse(...a,...b).s12;
test('Предписанные ИПУ, общее начало 21/23 и отдельные цели без разворота',()=>{
 const sv=prepareRoutes(quickRoutes('sv'),project);
 assert.equal(sv.edges.length,11);assert.equal(sv.nodes.length,9);
 assert.equal(sv.edges[0].ipu,37);
 assert(sv.edges[0].ticks.every(t=>t.ids.join(',')==='21,23'));
 assert.deepEqual(sv.nodes.filter(p=>p.target).map(p=>p.name),['Тр. Меклета','Анапский']);
 const a=quickRoutes(11),b=quickRoutes(12);
 assert.deepEqual(a.list.map(p=>p.coord),b.list.map(p=>p.coord).reverse());
 assert.deepEqual(b.targets.map(t=>t.name),['Аэродром']);
 assert.equal(prepareRoutes(b,project).nodes.length,6);
 for(const [id,angles] of [[11,[28,251,174,75]],[12,[264,5,76,223]],[21,[37,139,282]],[23,[37,249,205,84]]]){
  const route=quickRoutes(id),model=id>20?sv:prepareRoutes(route,project);
  const legs=model.edges.filter(e=>e.ids.includes(id));
  assert.deepEqual(legs.filter(e=>!e.arc).map(e=>e.ipu),angles);
  assert.equal(legs.length,2*angles.length-1);
  assert(dist(toLL(legs[0].line[0]),route.list[0].coord)<.001);
  assert(dist(toLL(legs.at(-1).line.at(-1)),route.list.at(-1).coord)<.001);
  for(const [i,e] of legs.entries()){
   if(i)assert.deepEqual(legs[i-1].line.at(-1),e.line[0]);
   const start=toLL(e.line[0]),end=toLL(e.line.at(-1));
   if(!e.arc){
    const g=WGS84.Inverse(...start,...end);
    assert(deg(g.azi1,e.ipu)<1e-6);
    continue;
   }
   const {center,radius,sweep}=e.arc;
   assert(radius>1500&&radius<4000);
   for(const xy of e.line)assert(Math.abs(dist(center,toLL(xy))-radius)<.001);
   const inbound=WGS84.Inverse(...toLL(legs[i-1].line[0]),...start).azi2;
   const tangent=p=>WGS84.Inverse(...center,...p).azi2+90*Math.sign(sweep);
   assert(deg(tangent(start),inbound)<1e-6);
   assert(deg(tangent(end),legs[i+1].ipu)<1e-6);
  }
 }
});
test('МРШ СВ остаётся при переключении 11/12, кнопки 090/270 нет',()=>{
 assert.doesNotMatch(routeBar,/variant|090°|270°/);
 const buttons=['sv','11','12'].map(pair=>({dataset:{pair},setAttribute(k,v){this[k]=v}}));
 let ids;
 bindRoutes({querySelectorAll:()=>buttons},{routes(s){ids=s?.routes.map(r=>r.id)||[]}});
 for(const [i,result] of [[0,[21,23]],[1,[21,23,11]],[2,[21,23,12]],[0,[12]],[1,[11]],[1,[]]]){
  buttons[i].onclick();assert.deepEqual(ids,result);
  assert(!buttons.slice(1).every(b=>b['aria-pressed']==='true'));
 }
});
for(const key of ['11','12'])test('Засечки через 5 км от ИПМ непрерывно через все ППМ · СВ и №'+key,()=>{
 const pairs=new Set([key,'sv']);
 const all=routeLayers(pairs);
 assert.deepEqual(all.routes.map(r=>r.id),[21,23,+key]);
 const edges=prepareRoutes(all,project).edges,ticks=edges.flatMap(e=>e.ticks);
 assert(edges.some(e=>e.arc&&e.ticks.length));
 assert(ticks.some(t=>t.ids.length===2&&t.pathKm===5));
 for(const route of all.routes){
  const marks=ticks.filter(t=>t.ids.includes(route.id)).sort((a,b)=>a.pathKm-b.pathKm);
  let length=0,n=0;
  for(const edge of edges.filter(e=>e.ids.includes(route.id))){
   const coords=edge.line.map(toLL);
   for(let i=1;i<coords.length;i++){
    const a=coords[i-1],b=coords[i];
    const leg=dist(a,b);
    while((n+1)*5000<=length+leg){
     const t=marks[n++];
     assert.equal(t.pathKm,n*5);
     const d=WGS84.Inverse(...a,...t.coord).s12;
     assert(Math.abs(d+length-n*5000)<.001);
     assert(Math.abs(d+WGS84.Inverse(...t.coord,...b).s12-leg)<.001);
     const ref=WGS84.Inverse(...field.rsbn,...t.coord);
     assert(Math.abs(ref.s12/1000-t.km)<1e-8);
     assert(Math.abs((ref.azi1+360)%360-t.az)<1e-8);
     const [az,km]=tickLabel(t);
     const A=+az.match(/^А≈(\d{3})°$/)[1],D=+km.match(/^Д≈(\d+) км$/)[1];
     assert.equal(A%2,0);assert.equal(D%5,0);
     assert(Math.abs((A-t.az+540)%360-180)<=1&&Math.abs(D-t.km)<=2.5);
     assert(tickDetails(t)[0].includes(t.pathKm+' км от ИПМ'));
     assert(tickDetails(t)[1].includes(t.km.toFixed(1).replace('.',',')));
    }
    length+=leg;
   }
  }
  assert.equal(marks.length,n);
 }
 assert.deepEqual(tickLabel({az:359.8,km:27.6}),['А≈000°','Д≈30 км']);
 pairs.delete(key);assert.deepEqual(routeLayers(pairs,1).routes.map(r=>r.id),[21,23]);
 pairs.clear();assert.equal(routeLayers(pairs,0),null);
});
for(const [w,h] of [[300,430],[344,480],[366,506],[390,705],[780,420],[844,285],[980,700]]){
 for(const group of ['sv','11','12'])test('Подписи маршрутов '+group+' '+w+'×'+h,()=>{
  const model=prepareRoutes(quickRoutes(group,0),project);
  const range=[0,1].map(k=>model.nodes.map(p=>p.xy[k]));
  const center=range.map(v=>(Math.min(...v)+Math.max(...v))/2);
  const scale=Math.min(...range.map((v,k)=>(k?h-116:w-88)/(Math.max(...v)-Math.min(...v))));
  const screen=camera(w,h,center,scale).screen;
  const ctx=new Proxy({measureText:s=>({width:s.length*6})},{get:(t,k)=>t[k]||(()=>{})});
  const {cards,marks}=drawRoutes(ctx,model,screen,w,h,scale,true);
  assert.equal(cards.length,model.nodes.length);assert.ok(marks.length>0);
  for(const [i,{rows,rect:[x,y,b,d]}] of cards.entries()){
   assert.match(rows[1][0],/^А \d{3}° · Д \d+ км$/);
   assert.equal(rows.length,2);
   assert.ok(model.nodes.some(p=>p.name===rows[0][0]));
   assert.ok(x>=0&&y>=0&&x+b<=w&&y+d<=h);
   for(const {rect:[l,t,r,s]} of cards.slice(0,i))assert.ok(x+b<=l||l+r<=x||y+d<=t||t+s<=y);
  }
 });
}
test('При нажатии на засечку доступны оба расчётных значения и путь от ИПМ',()=>{
 const model=prepareRoutes(quickRoutes('sv',0),project);
 const first=model.edges[0].ticks[0],texts=[];
 const ctx=new Proxy({fillText:t=>texts.push(t),measureText:s=>({width:s.length*6})},{get:(t,k)=>t[k]||(()=>{})});
 const screen=camera(390,640,first.xy,36,47).screen;
 const {marks}=drawRoutes(ctx,model,screen,390,640,36,true,null,null,[],first);
 assert(marks.some(t=>t.tick===first&&t.rect));
 for(const label of [...tickLabel(first),...tickDetails(first)])assert(texts.includes(label),label);
 assert.equal(first.pathKm,5);assert.deepEqual(first.ids,[21,23]);
});

import {alternates,alternateCard} from '../aero-alternates.js';
test('Запасные · 10 таблиц, 20 направлений, сохранены пропуски и разные КТА',()=>{
 assert.equal(alternates.length,10);
 assert.equal(new Set(alternates.map(a=>a.name)).size,10);
 for(const a of alternates){
  assert.equal(a.sides.length,2);
  assert(Math.abs(Math.abs(a.sides[1].course-a.sides[0].course)-180)<1e-6);
  const html=alternateCard(a);
  assert.doesNotMatch(html,/undefined|null|NaN/);
  for(const p of [a.kta,a.rsbn,...a.sides.flatMap(s=>[s.threshold,s.near,s.far])].filter(Boolean)){
   assert(p.coord.every(Number.isFinite));
   assert.match(p.label,/^С \d{2}°[0-5]\d′[0-5]\d\.\d″ · В 0\d{2}°[0-5]\d′[0-5]\d\.\d″$/);
   assert(html.includes(p.label));
  }
 }
 const [a,b]=alternates.filter(f=>f.name.startsWith('Котельниково'));
 assert.notDeepEqual(a.kta,b.kta);assert.deepEqual(a.rsbn,b.rsbn);
 assert.equal(a.sides[1].threshold,null);assert.equal(b.sides[1].threshold,null);
 assert(!alternates.find(f=>f.name==='Ейск').sides[0].near);
});
test('Справка о радиусах относится только к видимым маршрутам',()=>{
 const buttons=['sv','11','12'].map(pair=>({dataset:{pair},setAttribute(){}}));
 const panel={},info={querySelector:()=>panel};
 bindRoutes({querySelectorAll:()=>buttons},{routes:s=>s?prepareRoutes(s,project):null},info);
 buttons[0].onclick();
 assert(!info.hidden&&panel.innerHTML.includes('№21')&&panel.innerHTML.includes('№23'));
 assert.match(panel.innerHTML,/37° → 139° → 282°/);
 buttons[2].onclick();assert.match(panel.innerHTML,/264° → 05° → 76° → 223°/);
 assert.match(panel.innerHTML,/1,38 км/);
 buttons[1].onclick();assert(!panel.innerHTML.includes('№12'));
 assert.match(panel.innerHTML,/28° → 251° → 174° → 75°/);
 buttons[0].onclick();buttons[1].onclick();assert(info.hidden&&!panel.innerHTML);
});

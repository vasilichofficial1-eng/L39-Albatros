import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WGS84} from '../lib/geodesic-2.2.js';
import {quickRoutes,prepareRoutes,fromBeacon,drawRoutes,tickLabel,tickDetails,routeLayers} from '../aero-routes.js';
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
test('Пары маршрутов, оба направления, общий участок, пропуск МПУ',()=>{
 for(const side of [0,1]){
  const mv=quickRoutes('mv',side),sv=quickRoutes('sv',side);
  assert.deepEqual(mv.routes.map(r=>r.id),[11,12]);
  assert.deepEqual(sv.routes.map(r=>r.id),[21,23]);
  assert.equal(mv.routes[1].list[3].mpu,null);
  assert.equal(sv.routes[0].list[0].mpu,side?47:354);
  const a=prepareRoutes(mv,project),b=prepareRoutes(sv,project);
  assert.equal(a.nodes.length,6);assert.equal(b.nodes.length,9);
  assert.ok(a.edges.some(e=>e.lanes.length===2&&e.lanes[1].reverse));
  assert.ok(b.edges.some(e=>e.lanes.length===2&&!e.lanes[1].reverse));
  assert.deepEqual(b.nodes[0].entries.map(x=>x.mpu),[side?47:354,side?47:354]);
 }
});
test('Засечки через 5 км от ИПМ непрерывно через все ППМ, включая встречные участки',()=>{
 const pairs=new Set(['mv','sv']);
 const all=routeLayers(pairs,0);
 assert.deepEqual(all.routes.map(r=>r.id),[21,23,11,12]);
 const ticks=prepareRoutes(all,project).edges.flatMap(e=>e.ticks);
 assert(ticks.some(t=>t.ids.length===2&&t.pathKm===5));
 for(const route of all.routes){
  const marks=ticks.filter(t=>t.ids.includes(route.id)).sort((a,b)=>a.pathKm-b.pathKm);
  let length=0,n=0;
  for(let i=1;i<route.list.length;i++){
   const a=route.list[i-1].coord,b=route.list[i].coord;
   const leg=WGS84.Inverse(...a,...b).s12;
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
  assert.equal(marks.length,n);
 }
 assert.deepEqual(tickLabel({az:359.8,km:27.6}),['А≈000°','Д≈30 км']);
 pairs.delete('mv');assert.deepEqual(routeLayers(pairs,1).routes.map(r=>r.id),[21,23]);
 pairs.clear();assert.equal(routeLayers(pairs,0),null);
});
for(const [w,h] of [[300,430],[344,480],[366,506],[390,705],[780,420],[844,285],[980,700]]){
 for(const group of ['sv','mv'])test('Подписи маршрутов '+group+' '+w+'×'+h,()=>{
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
   assert.ok(rows[2][0].includes('МПУ'));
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

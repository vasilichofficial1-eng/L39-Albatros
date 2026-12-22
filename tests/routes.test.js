import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quickRoutes,prepareRoutes,fromBeacon,drawRoutes} from '../aero-routes.js';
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
test('Засечки на геодезических линиях, в том числе через север',()=>{
 const ticks=prepareRoutes(quickRoutes('mv',0),project).edges.flatMap(e=>e.ticks);
 assert.ok(ticks.some(t=>t.key==='az'&&Math.round(t.az)%360===0));
 assert.ok(ticks.some(t=>t.key==='km'));
 for(const t of ticks){
  const step=t.key==='az'?10:5;
  assert.ok(Math.abs(t[t.key]/step-Math.round(t[t.key]/step))<.0001);
 }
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

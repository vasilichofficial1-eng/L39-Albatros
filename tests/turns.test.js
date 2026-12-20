import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WGS84} from '../lib/geodesic-2.2.js';
import {fieldCenter,landings,projection,makeField,drawField} from '../aero-field.js';
import {norm,polar,outline,inOutline} from '../aero-geo.js';
import {makeTurns,overlay,bankRadius,ring15,speed,bank} from '../aero-turns.js';
import {bar} from '../aero-layers.js';
import {turnCard,toolsBar,turnLayout} from '../aero-approaches.js';
import {placesFor} from '../aero-places.js';
import {tilePlan,detailPlan,satellite} from '../aero-satellite.js';
import {camera} from '../aero-aircraft.js';
const turns=makeTurns(),approaches=turns.filter(t=>!t.toCenter),returns=turns.filter(t=>t.toCenter),view=projection(fieldCenter);
const zones=JSON.parse(readFileSync(new URL('../data/L39-Zones.json',import.meta.url))).zones;
const near=(x,y,eps=.00001)=>assert.ok(Math.abs(x-y)<eps,`${x} != ${y}`);
const inverse=(x,y)=>WGS84.Inverse(...x,...y);
const sameBearing=(a,b)=>near(norm(a-b+180)-180,0);
test('Центр зоны 4, четыре точки начала, курс и направление по исходным данным',()=>{
 assert.deepEqual(zones[3].target,[120,40]);assert(inOutline(polar(120,40),outline(zones[3])));
 assert.equal(speed,350);assert.equal(approaches.length,4);
 const inputs=[[285,22,285,-1,0],[105,22,105,-1,1],[290,17,270,-1,0],[70,17,90,1,1]];
 approaches.forEach(({start,heading,sign,side,turn},i)=>{
  const p=inverse(fieldCenter,start);
  near(p.s12,inputs[i][1]*1000);sameBearing(p.azi1,inputs[i][0]);
  assert.deepEqual([heading,sign,side],inputs[i].slice(2));
  sameBearing(inverse(start,turn.centre).azi1,heading+sign*90);
  assert.equal(Math.sign(norm(inverse(turn.centre,turn.path[1]).azi1-inverse(turn.centre,start).azi1+180)-180),sign);
 });
});
test('Путь каждого разворота заканчивается касательно на продолжении оси с нужной стороны',()=>{
 for(const {start,sign,side,target,turn,final} of approaches){
  assert.deepEqual(turn.path[0],start);
  assert.deepEqual(turn.path.at(-1),final[0]);
  assert.deepEqual(final.at(-1),landings[side].point);
  assert.ok(Math.abs(turn.gap)<.00001);
  const tangent=inverse(turn.foot,landings[side].point).azi1;
  sameBearing(tangent,target);
  sameBearing(tangent,inverse(turn.centre,turn.foot).azi2+sign*90);
  sameBearing(tangent,inverse(turn.foot,landings[1-side].point).azi1);
  assert.ok(Math.abs(target-(side?270:90))<1.1);
  for(const pt of turn.path)near(inverse(turn.centre,pt).s12,turn.radius,.0001);
  for(const pt of final.slice(1))sameBearing(inverse(turn.foot,pt).azi1,tangent);
 }
});
test('Т5 и Т6 на оси ВПП в 12 км от центра, правая дуга и касательная до центра',()=>{
 assert.equal(bank,30);assert.equal(returns.length,2);near(bankRadius,1669.440860702);
 for(const [i,t] of returns.entries()){
  const {start,turn,heading,target,sign,final}=t;
  assert.equal(t.id,i+5);assert.equal(t.bank,30);assert.equal(sign,1);
  near(inverse(fieldCenter,start).s12,12000);sameBearing(inverse(fieldCenter,start).azi1,t.az);
  near(t.az,[89.9341614,271.6591580][i],.000001);
  // Both landing points must lie on the same ray behind the start.
  const ends=landings.map(t=>inverse(start,t.point));
  sameBearing(ends[0].azi1,ends[1].azi1);
  sameBearing(heading,ends[0].azi1+180);
  const length=inverse(landings[0].point,landings[1].point).s12;
  near(ends[i].s12-ends[1-i].s12,length);
  near(ends[1-i].s12*Math.sin((ends[0].azi1-ends[1].azi1)*Math.PI/180),0,.0001);
  const tangent=norm(inverse(start,turn.centre).azi1-90);
  sameBearing(tangent,heading);
  assert(turn.sweep>180&&turn.sweep<210);
  near(turn.radius,bankRadius);assert.deepEqual(turn.path[0],start);
  let angle=inverse(turn.centre,start).azi1;
  for(const p of turn.path.slice(1)){
   const g=inverse(turn.centre,p);near(g.s12,bankRadius,.0001);
   const delta=norm(g.azi1-angle);
   assert(delta>0&&delta<=1.00001);angle=g.azi1;
  }
  assert.deepEqual(turn.path.at(-1),turn.foot);
  assert.deepEqual(final[0],turn.foot);assert.deepEqual(final.at(-1),fieldCenter);
  sameBearing(target,inverse(turn.centre,turn.foot).azi2+90);
  for(const p of final.slice(1))sameBearing(inverse(turn.foot,p).azi1,target);
 }
});
test('Связи идут от Т3 к Т4 и от Т1 и Т2 к центру, радиусы четырёх исходных дуг сохранены',()=>{
 assert.deepEqual(approaches.map(t=>Math.round(t.turn.radius)),[2650,2831,2706,2928]);
 const {paths,links}=overlay(view);
 assert.deepEqual(links.map(l=>[l.from,l.to]),[[3,4],[2,0],[1,0]]);
 for(const {from,to,points} of links){
  const start=paths[from-1].start;
  assert.deepEqual(points[0],paths[from-1].xy);
  assert.deepEqual(points.at(-1),to?paths[to-1].xy:view.toMap(fieldCenter));
  const dir=inverse(start,to?paths[to-1].start:fieldCenter).azi1;
  for(const point of points.slice(1))sameBearing(inverse(start,view.toLL(point)).azi1,dir);
 }
 const screen=camera(640,480,[0,0],10).screen;
 const legs=id=>turnLayout(paths,links,id,screen,10,640,480).legs;
 assert.deepEqual(legs(1),[links[2].points.map(screen)]);
 assert.deepEqual(legs(3),[links[0].points.map(screen)]);
 assert.equal(legs(0).length,3);
 const html=turnCard(paths)+toolsBar;
 assert(!/data-compare|20°|Сравнение с креном/.test(html));
 assert(!paths.some(t=>'comparison' in t||'reference' in t));
 for(const t of turns)assert.equal(html.split('data-turn="'+t.id+'"').length,3);
 assert(html.includes('Все 6')&&html.includes('Крен 30°'));
});
test('Постоянные слои обходятся без кнопок, точки и остальные слои доступны',()=>{
 const ui=bar+toolsBar;
 assert(!/data-layer="(sat|grid)"|data-overlay="(turns|show)"/.test(ui));
 for(const k of ['labels','line','field'])assert(ui.includes('data-layer="'+k+'"'));
 for(const k of ['towns','ring'])assert(ui.includes('data-overlay="'+k+'"'));
 for(let n=0;n<=6;n++)assert(ui.includes('data-turn="'+n+'"'));
});
test('Т5 и Т6 не пересекают подписи приводов при разной ширине карты',()=>{
 const {paths,links}=overlay(view);
 const rows=makeField().map(r=>({...r,xy:view.toMap(r.point),axis:r.path.map(view.toMap),
  marks:r.beacons.map(m=>({...m,xy:view.toMap(m.coord)}))}));
 for(const id of [5,6])for(const w of [347,465,860]){
  const h=488,t=paths[id-1],all=t.curve.concat(t.finalLine);
  const bounds=[0,1].map(i=>[Math.min(...all.map(p=>p[i])),Math.max(...all.map(p=>p[i]))]);
  const center=bounds.map(([a,b])=>(a+b)/2),scale=(w-62)/(bounds[0][1]-bounds[0][0]);
  const {screen}=camera(w,h,center,scale),layout=turnLayout(paths,links,id,screen,scale,w,h);
  const labels=[];
  drawField({},rows,screen,scale,w,h,(...a)=>labels.push(a),()=>{},()=>{},-1,[],layout.keepClear);
  for(const mark of ['БПРМ','ДПРМ']){
   const label=labels.find(([name])=>name===mark);
   assert(label,mark+' на Т'+id+' при ширине '+w);
   const [x,y]=label[1];
   for(const [u,v] of layout.visible[0].leg)assert(Math.abs(u-x)>20||Math.abs(v-y)>8);
  }
 }
});
test('Окружность 15 км и покрытие всех дуг детальной офлайн-полосой',()=>{
 const ring=ring15();assert.equal(ring.length,360);
 ring.forEach((pt,i)=>{const g=inverse(fieldCenter,pt);near(g.s12,15000);sameBearing(g.azi1,i)});
 const tiles=tilePlan().filter(t=>t.z===13);
 for(const t of turns)for(const ll of [...t.turn.path,...t.final]){
  const [x,y]=view.toMap(ll);
  assert(tiles.some(q=>q.left<=x&&x<=q.left+q.span&&y<=q.top&&y>=q.top-q.span));
 }
});
test('Посёлки из региональной выборки дополнены исходными ориентирами без дублирования',()=>{
 const shapes=zones.map(z=>({places:(z.places||[]).map(t=>({...t,xy:view.toMap(t.coord)}))}));
 const places=placesFor(view,shapes,true);
 assert.equal(places.length,822);
 assert.deepEqual(placesFor(view,shapes,false).length,22);
 for(const name of ['Тихорецк','Фастовецкая','Парковый','Крутой','Новорождественская','Терновская'])assert.equal(places.filter(p=>p.name===name).length,1,name);
 for(const s of shapes)for(const p of s.places)assert(places.some(q=>q.name===p.name&&q.coord.every((v,i)=>v===p.coord[i])));
});
test('Детализация зависит от масштаба и плотности пикселей, покрывает повёрнутый экран',()=>{
 assert.equal(detailPlan(view,[0,0],4,350,450).length,0);
 for(const [s,dpr,z] of [[16,1,12],[16,2,12],[20,1,12],[20,2,13],[35,1,13],[35,2,13],[40,2,14],[95,1,14],[500,1,14]]){
  const plan=detailPlan(view,[18,-11],s,350,480,40,dpr);
  assert(plan.length>0&&plan.length<=64);assert(plan.every(t=>t.z===z));
  const cam=camera(350,480,[18,-11],s,40);
  for(const uv of [[0,0],[0,480],[350,0],[350,480]]){
   const [x,y]=cam.world(uv);
   assert(plan.some(q=>q.left<=x&&x<=q.left+q.span&&y<=q.top&&y>=q.top-q.span));
  }
 }
 assert.deepEqual(detailPlan(view,[1000,1000],60,400,550),[]);
});
test('Крупные снимки запоминаются, при сопровождении устройства нет запросов по положению',async t=>{
 const files=new Map(),calls=[];
 const stubs={window:new EventTarget(),navigator:{onLine:true},
  createImageBitmap:async()=>({width:256,height:256,close(){}}),
  caches:{open:async()=>({match:async key=>files.get(key)?.clone(),put:async(k,v)=>files.set(k,v)})},
  fetch:async (url,opts)=>{calls.push(url);assert.equal(opts.referrerPolicy,'no-referrer');return new Response('tile',{headers:{'content-type':'image/jpeg'}})}
 };
 for(const [name,value] of Object.entries(stubs)){
  const orig=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>orig?Object.defineProperty(globalThis,name,orig):delete globalThis[name]);
 }
 const abort=new AbortController(),done=Promise.withResolvers();
 const bg=satellite(view,()=>{},value=>{if(!value.running)done.resolve()},abort.signal);
 t.after(()=>abort.abort());bg.start();await done.promise;
 const initial=calls.length;
 async function open(centre,allow){
  const cam=camera(370,460,centre,100);
  bg.draw({drawImage(){},fillRect(){}},cam.screen,100,370,460,0,centre,allow);
  for(let n=0;n<80&&bg.detailStatus().includes('детализация');n++)await new Promise(r=>setTimeout(r,15));
  assert(!bg.detailStatus().includes('детализация'));
 }
 await open([20,1],false);assert.equal(calls.length,initial);
 await open([20,1],true);assert(calls.length>initial);
 assert(calls.slice(initial).every(url=>url.includes('/14/')));
 assert(bg.detailStatus().includes('сохранён'));
 const count=calls.length;
 await open([-30,-10],false);await open([20,1],false);assert.equal(calls.length,count);
 assert(bg.detailStatus().includes('сохранён'));
});

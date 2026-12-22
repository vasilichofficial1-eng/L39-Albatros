import {field} from '../district.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WGS84} from '../lib/geodesic-2.2.js';
import {fieldCenter,landings,projection,makeField,drawField} from '../aero-field.js';
import {norm,polar,outline,inOutline} from '../aero-geo.js';
import {makeTurns,overlay,ring15,speed} from '../aero-turns.js';
import {bar} from '../aero-layers.js';
import {turnCard,toolsBar,turnLayout,selectTurns,turnGroups,groupFor,bindApproaches,drawTurns} from '../aero-approaches.js';
import {placesFor} from '../aero-places.js';
import {tilePlan,detailPlan,satellite} from '../aero-satellite.js';
import {camera} from '../aero-aircraft.js';
const turns=makeTurns(),approaches=turns,view=projection(fieldCenter);
const zones=JSON.parse(readFileSync(new URL('../data/L39-Zones.json',import.meta.url))).zones;
const near=(x,y,eps=.00001)=>assert.ok(Math.abs(x-y)<eps,`${x} != ${y}`);
const inverse=(x,y)=>WGS84.Inverse(...x,...y);
const sameBearing=(a,b)=>near(norm(a-b+180)-180,0);
test('Центр зоны 4, четыре точки начала, курс и направление по исходным данным',()=>{
 assert.deepEqual(zones[3].target.map(Math.round),[120,40]);assert(inOutline(polar(120,40),outline(zones[3],fieldCenter)));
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
test('Связи идут от Т3 к Т4 и от Т1 и Т2 к центру, радиусы соответствуют новым порогам',()=>{
 assert.deepEqual(approaches.map(t=>Math.round(t.turn.radius)),[2748,2741,2801,3018]);
 const {paths,links}=overlay(view);
 assert.deepEqual(links.map(l=>[l.from,l.to]),[[3,4],[2,0],[1,0]]);
 for(const {from,to,points} of links){
  const start=paths[from-1].start;
  assert.deepEqual(points[0],paths[from-1].xy);
  assert.deepEqual(points.at(-1),to?paths[to-1].xy:view.toMap(fieldCenter));
  const dir=inverse(start,to?paths[to-1].start:fieldCenter).azi1;
  for(const point of points.slice(1))sameBearing(inverse(start,view.toLL(point)).azi1,dir);
 }
 const html=turnCard(paths)+toolsBar;
 assert(!/data-compare|20°|Сравнение с креном/.test(html));
 assert(!paths.some(t=>'comparison' in t||'reference' in t));
 for(const t of turns)assert.equal(html.split('<b>Т'+t.id+'</b>').length,2);
 assert(!/Т5|Т6|Разворот на маяк/.test(html));
});
test('Над картой только две кнопки схем, в карточках сохранены параметры без кнопок точек',()=>{
 const ui=bar+toolsBar;
 assert(!/data-layer="(sat|grid)"|data-overlay="(turns|show)"/.test(ui));
 assert(!/data-layer=|data-overlay="ring"/.test(ui));
 assert(ui.includes('data-overlay="towns"'));
 assert(!/dt-open|data-layer=/.test(readFileSync(new URL('../aero.js',import.meta.url),'utf8')));
 assert(!/data-turn=|Все 6/.test(ui+turnCard(turns)));
 assert(!turnCard(turns).includes('<button'));
 assert.equal(toolsBar.match(/<button /g).length,2);
 assert.deepEqual(turnGroups.map(g=>[g.name,...g.ids]),[
  ['2×180',3,4],['Система',1,2]
 ]);
 for(const g of turnGroups){
  assert(toolsBar.includes('aria-label="'+g.name+'"'));
  assert(toolsBar.includes('>Т'+g.ids.join(' · Т')+'</small>'));
  for(const n of g.ids)assert.equal(groupFor(n),g);
 }
});
test('В каждой схеме только своя пара, её дуги, соединения и доступные для нажатия метки',()=>{
 const routes=overlay(view),screen=camera(640,480,[0,0],10).screen;
 const paths=routes.paths;
 const cases=[
  [groupFor(3),[3,4],[[3,4]],[]],
  [groupFor(1),[1,2],[[2,0],[1,0]],[]],
  [null,[],[],[]],
  [turnGroups,[1,2,3,4],[[3,4],[2,0],[1,0]],[]]
 ];
 for(const [group,ids,edges,returns] of cases){
  const selected=selectTurns(routes,group);
  const layout=turnLayout(selected,screen,10,640,480);
  assert.deepEqual(layout.visible.map(t=>t.id),ids);
  assert.deepEqual(selected.links.map(l=>[l.from,l.to]),edges);
  assert.deepEqual(layout.legs,selected.links.map(l=>l.points.map(screen)));
  assert.deepEqual(layout.visible.filter(t=>t.leg).map(t=>t.id),returns);
  for(const t of layout.visible){
   assert.deepEqual(t.points,paths[t.id-1].curve.map(screen));
   if(t.leg){
    assert.deepEqual(t.points.at(-1),t.leg[0]);
    assert.deepEqual(t.leg.at(-1),screen(view.toMap(fieldCenter)));
   }else assert.deepEqual(t.points.at(-1),screen(paths[t.id-1].axis));
  }
  const noop=()=>{};
  const marked=drawTurns(layout,640,480,noop,noop,noop,[]);
  assert.deepEqual([...new Set(marked.map(m=>m.id))],ids);
 }
});
test('Схемы независимы, при отключении скрываются и подписи, и карточки',()=>{
 const buttons=turnGroups.map(g=>({dataset:{scheme:g.key},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]}}));
 const cards=turnGroups.map(g=>({dataset:{schemeInfo:g.key}}));
 const info={},panel={};
 const root={querySelector:k=>k==='.an-turn-info'?info:k==='.an-approaches'?panel:{},querySelectorAll:k=>k==='[data-scheme]'?buttons:cards};
 const update=bindApproaches(root,{turns},g=>update(g));
 const check=(...enabled)=>{
  assert.deepEqual(buttons.map(b=>b['aria-pressed']),buttons.map((_,i)=>String(enabled.includes(i))));
  assert.deepEqual(cards.map(x=>x.hidden),cards.map((_,i)=>!enabled.includes(i)));
  assert.equal(panel.hidden,!enabled.length);
 };
 check();buttons[0].onclick();check(0);
 buttons[1].onclick();check(0,1);
 buttons[0].onclick();check(1);
 update([groupFor(1)],1);assert.equal(info.hidden,false);
 buttons[1].onclick();check();assert(info.hidden);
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

test('Метки 2×180 идут от РСБН, в обратном порядке для ПК 90°, без дублей',()=>{
 const model=overlay(view),sel=selectTurns(model,turnGroups);
 assert.deepEqual(selectTurns(model).checks180,[]);
 assert.deepEqual(selectTurns(model,groupFor(1)).checks180,[]);
 assert.deepEqual(sel.checks180,selectTurns(model,groupFor(3)).checks180);
 assert.equal(sel.checks180.length,14);
 const az=[73,71,68,65,60,53,41,319,307,300,295,292,289,287];
 const km=[20,18,16,14,12,10,8,8,10,12,14,16,18,20];
 for(const [i,m] of sel.checks180.slice().reverse().entries()){
  const g=inverse(field.rsbn,view.toLL(m.xy));
  sameBearing(g.azi1,az[i]);near(g.s12,km[i]*1000);
  assert.equal(m.az,az[i]);assert.equal(m.km,km[i]);
 }
});

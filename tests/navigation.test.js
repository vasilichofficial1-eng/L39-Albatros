import {axesFor,courseLabel} from '../aero-diversion.js';
import {WGS84} from '../lib/geodesic-2.2.js';
import {alternates} from '../aero-alternates.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geographic,outline,validate,polar,inOutline,project,radial} from '../aero-geo.js';
import {camera,orientation,instruments,bearing,panelBox} from '../aero-aircraft.js';
import {example,positionPanel} from '../aero-position.js';
import {chart} from '../aero-map.js';
import {turnGroups,groupFor} from '../aero-approaches.js';
import {zoneSides} from '../aero-annotations.js';

import {quickRoutes,routeLayers} from '../aero-routes.js';

const data=validate(JSON.parse(readFileSync(new URL('../data/L39-Zones.json',import.meta.url))));
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);
test('Одиннадцать заданных центров и высот, включая переход через север',()=>{
 assert.deepEqual(data.zones.map(z=>[z.exitM,...z.target.map(Math.round)]),[
  [1200,45,39],[1500,57,57],[1800,85,40],[2100,120,40],[2400,162,30],
  [1500,209,30],[1800,250,40],[2100,285,40],[1500,353,22],[null,359,6],[null,103,61]
 ]);
 for(const zone of data.zones){
  const t=polar(...zone.target);
  assert(inOutline(t,outline(zone,data.center)));
  const back=radial(project(data.center,geographic(data.center,t)));
  close(back.az,zone.target[0]);close(back.km,zone.target[1]);
 }
});
test('Контур №2 сохраняет исходные пять вершин отдельно от заданных границ',()=>{
 const z=data.zones[1],vs=outline(z,data.center);
 assert.deepEqual(z.az.map(Math.round),[45,68]);assert.deepEqual(z.km.map(Math.round),[47,67]);
 assert.deepEqual(vs.map(v=>geographic(data.center,v).map(x=>+x.toFixed(6))),
  [[46.233611,40.613611],[46.233333,40.782222],[46.100556,40.911389],[46.0925,40.655278],[46.135833,40.595278]]);
 assert.deepEqual(zoneSides(z,vs).map(b=>b.label),['045°','068°','Д 47','Д 67']);
 close(radial(vs[2]).km,67.087348);
 close(radial(vs[4]).km,47.409604);
});
test('Границы привязаны к сторонам исходных фигур при разных порядках вершин и переходе через север',()=>{
 const sides=[[0,2,3,1],[0,2,3,1],[0,2,3,1],[0,2,3,1],[0,2,3,1],[1,3,0,2],[1,3,0,2],[1,4,0,2],[3,1,2,0],[],[]];
 for(const [i,z] of data.zones.entries()){
  const vs=outline(z,data.center);
  assert.deepEqual(zoneSides(z,vs).map(b=>b.index),sides[i]);
  if(z.radius)continue;
  const original=zoneSides(z,vs);
  assert.deepEqual(original.map(b=>b.value),[...z.az,...z.km]);
  const reversed=zoneSides(z,vs.slice().reverse());
  for(const [k,b] of original.entries())assert.equal(reversed[k].index,(vs.length*2-2-b.index)%vs.length);
 }
});
test('Проверяются высота, центр, форма и координаты многоугольника',()=>{
 const z=data.zones[1];
 for(const change of [{vertices:[...z.vertices,z.vertices[0]]},{vertices:[[91,0],[1,1],[2,2]]},{vertices:[]},{exitM:'1200'},{exitM:-1},{target:[57,27]},{target:[3600,57]}])
  assert.throws(()=>validate({...data,zones:[{...z,...change}]}));
});
test('При любом ПУ движение направлено вверх, экранная привязка и обратное преобразование сохраняются',()=>{
 const center=[11.3,-4.2];
 for(const up of [0,45,90,133,180,270,315,359.99,.01]){
  const {screen,world}=camera(380,480,center,3.4,up);
  assert.deepEqual(screen(center),[190,240]);
  const p=polar(up,10).map((n,i)=>n+center[i]);
  close(screen(p)[0],190);close(screen(p)[1],206);
  for(const xy of [p,[0,0],[-123,33],[12,187]]){
   const actual=world(screen(xy));close(actual[0],xy[0]);close(actual[1],xy[1]);
  }
 }
 const south=camera(380,480,center,2,180).screen;
 assert(south([center[0],center[1]+1])[1]>240);
 const east=camera(380,480,center,2,90).screen;
 assert(east([center[0],center[1]+1])[0]<190);
});
test('Панель показаний уходит с центра зоны и помещается в пределах карты',()=>{
 const fix=example(4);
 assert.equal(panelBox(fix,[167,200],334,400)[0],196);
 assert.equal(panelBox(fix,[167,200],334,400,[[242,207]])[0],39);
 assert.equal(panelBox(fix,[320,390],334,400)[0],192);
});
test('Неизвестные показания, нулевая скорость и потеря направления',()=>{
 const f=instruments({heading:270,speed:50,altitude:1493.2,altitudeAccuracy:11.1});
 assert.deepEqual(f,{speed:180,course:270,altitude:1493.2,vertical:12});
 assert.equal(orientation(f,true,true),270);
 assert.equal(orientation(f,false,true),0);assert.equal(orientation(f,true,false),0);
 assert.equal(orientation(null,true,true),0);
 for(const c of [{heading:null},{heading:NaN},{heading:90,speed:0},{heading:-1},{heading:360}]){
  const m=instruments(c);assert.equal(m.course,null);assert.equal(orientation(m,true,true),0);
  assert.equal(m.altitude,null);assert.equal(bearing(m.course),'—');
 }
 assert.equal(bearing(359.99),'000°');
 assert.equal(instruments({heading:0,speed:1,altitude:0}).altitude,0);
 assert.equal(example(20).demo,true);assert.notEqual(example(10).course,example(12).course);
});

function stub(t,name,value){
 const orig=Object.getOwnPropertyDescriptor(globalThis,name);
 Object.defineProperty(globalThis,name,{value,configurable:true});
 t.after(()=>orig?Object.defineProperty(globalThis,name,orig):delete globalThis[name]);
}
const noop=()=>{};
test('Сигнал устройства, отключение слежения, демо и отсутствие подмены данных',t=>{
 const controller=new AbortController(),ui=new Map();
 const el=k=>{
  if(!ui.has(k))ui.set(k,{classList:{add:noop,remove:noop},setAttribute:noop,getBoundingClientRect:()=>({top:0})});
  return ui.get(k);
 };
 let pos,mode,state,onMode,closed=false;
 stub(t,'document',Object.assign(new EventTarget(),{hidden:false}));
 stub(t,'window',Object.assign(new EventTarget(),{isSecureContext:true}));
 stub(t,'navigator',{geolocation:{watchPosition(cb){pos=cb;return 10},clearWatch(id){closed=id===10}}});
 const map={onMode(fn){onMode=fn},lock(follow,trackUp){mode={follow,trackUp};onMode(mode)},update(f){state=f}};
 const nav=k=>el('[data-nav="'+k+'"]');
 positionPanel({querySelector:el},data,map,controller.signal);
 nav('pos').onclick();assert.deepEqual(mode,{follow:true,trackUp:true});
 const now=Date.now();
 const coords={latitude:data.center[0],longitude:data.center[1],accuracy:5,heading:89,speed:35,altitude:52};
 pos({timestamp:now,coords});assert.equal(state.course,89);assert.equal(state.speed,126);
 assert.equal(state.demo,undefined);
 map.lock(false,true);nav('locate').onclick();assert.deepEqual(mode,{follow:true,trackUp:true});
 pos({timestamp:now+5,coords:{...coords,accuracy:501}});assert.equal(state,null);
 nav('pos').onclick();assert(closed);assert.equal(state,null);
 nav('demo').onclick();assert.equal(state.demo,true);assert.equal(el('.an-demo-flag').hidden,false);
 pos({timestamp:now+10,coords});assert.equal(state.demo,true);
 nav('pos').onclick();assert.equal(state,null);assert.equal(el('.an-demo-flag').hidden,true);
 pos({timestamp:now-10001,coords});assert.equal(state,null);
 controller.abort();assert.equal(state,null);
});

test('Карта на телефоне и компьютере, привязка при масштабе и смене направления',t=>{
 const controller=new AbortController(),signal=controller.signal;
 let paint,resize;
 stub(t,'requestAnimationFrame',fn=>{paint=fn;return 1});
 stub(t,'cancelAnimationFrame',noop);
 stub(t,'ResizeObserver',class{constructor(fn){resize=fn}observe(){}disconnect(){}});
 stub(t,'window',Object.assign(new EventTarget(),{devicePixelRatio:2}));
 let w=355,h=465;
 const labels=[],cards=[],anchors=[],rotations=[],segments=[],directLines=[];
 const ctx=new Proxy({measureText:s=>({width:s.length*6}),fillText:(...args)=>labels.push(args),roundRect:(...args)=>cards.push(args),
  beginPath(){this.path=[]},moveTo(x,y){this.path.push([x,y])},lineTo(x,y){this.path.push([x,y])},
  stroke(){
   if(this.strokeStyle==='#c6ff61')segments.push(this.path);
   if(this.strokeStyle==='#6bfce0')directLines.push(this.path);
  },
  translate:(...args)=>anchors.push(args),rotate:r=>rotations.push(r)}, {get:(o,k)=>o[k]||noop});
 const canvas=Object.assign(new EventTarget(),{getContext:()=>ctx,getBoundingClientRect:()=>({width:w,height:h,left:0,top:0})});
 const taps=[];
 canvas.setPointerCapture=noop;
 const chartUI=chart(canvas,data,noop,noop,signal,noop,noop,(...args)=>taps.push(args));
 assert.equal(chartUI.layer,undefined);assert.equal(chartUI.grid,undefined);
 for(const size of [[300,430],[350,481],[464,545],[740,470],[870,565],[1110,720]]){
  [w,h]=size;labels.length=0;cards.length=0;resize();paint();
  assert(!labels.some(([v])=>/^Т[1-4]$/.test(v)));
  for(const z of data.zones)assert(labels.some(([v])=>v===z.id||String(v).startsWith('№'+z.id+' ·')||v==='№'+z.id));
  assert(labels.some(([v])=>v==='КТА'));
  assert(labels.some(([v])=>v==='15 км'));
  assert(labels.filter(([v])=>v==='50 км').length>=2);
  assert(labels.some(([v])=>/^Д [0-9]+$/.test(v)));
  assert(labels.some(([v])=>/^\d{3}°$/.test(v)&&v!=='090°'&&v!=='270°'));
  for(const [x,y,dx,dy] of cards)assert(x>=0&&y>=0&&x+dx<=w&&y+dy<=h);
 }
 for(const z of data.zones){
  chartUI.select(z);labels.length=0;paint();
  const expected=z.radius?['R '+z.radius+' км']:[...z.az.map(bearing),...z.km.map(x=>'Д '+Math.round(x))];
  for(const value of expected)assert(labels.some(([v])=>v===value),'Зона '+z.id+' · '+value);
  assert(labels.some(([v])=>v===bearing(z.target[0])+' · '+Math.round(z.target[1])+' км'));
 }
 chartUI.select(null);
 // Check legibility and hit areas on a narrow overview and the full layout.
 for(const layout of [[300,430],[390,485],[880,560]]){
  [w,h]=layout;resize();chartUI.approach(turnGroups);labels.length=0;paint();
  for(const t of chartUI.turns){
   const tag=labels.find(([v])=>v==='Т'+t.id);
   assert(tag&&tag[1]>10&&tag[1]<w-10&&tag[2]>8&&tag[2]<h-8);
  }
  for(const group of turnGroups){
   chartUI.approach(group);
   for(const redraw of [noop,resize,()=>chartUI.zoom(.95)]){
    redraw();labels.length=0;paint();
    const tags=labels.filter(([v])=>/^Т[1-6]$/.test(v));
    assert.deepEqual(tags.map(([v])=>v),group.ids.map(id=>'Т'+id));
    if(group!==groupFor(3))assert(labels.some(([v,x,y])=>v==='КТА'&&x>0&&x<w&&y>0&&y<h));
    for(const [,x,y] of tags)assert(x>=10&&x<=w-10&&y>=8&&y<=h-8);
   }
   const [,clientX,clientY]=labels.find(([v])=>v==='Т'+group.ids[0]);
   for(const type of ['pointerdown','pointerup'])canvas.dispatchEvent(Object.assign(new Event(type),{clientX,clientY,button:0,pointerId:1}));
   assert.deepEqual(taps.pop(),[[group],group.ids[0]]);
  }
 }
 chartUI.approach(groupFor(3));labels.length=0;paint();
 const checks=labels.filter(([s])=>/^\d+°\/\d+$/.test(s));
 assert.equal(checks.length,14);
 const [,tx,ty]=checks.find(([s])=>s==='307°/10');
 for(const type of ['pointerdown','pointerup'])canvas.dispatchEvent(Object.assign(new Event(type),{clientX:tx,clientY:ty,button:0,pointerId:1}));
 labels.length=0;paint();assert(labels.some(([s])=>s==='РСБН  А 307° · Д 10 км'));
 chartUI.approach(groupFor(1));labels.length=0;paint();
 assert(!labels.some(([s])=>s==='РСБН  А 307° · Д 10 км'||/^\d+°\/\d+$/.test(s)));
 chartUI.approach(turnGroups);labels.length=0;paint();
 assert.equal(labels.filter(([v])=>/^Т[1-6]$/.test(v)).length,4);
 assert(labels.some(([v])=>/^\d+([.]\d+)?$/.test(v)),'Сетка расстояний');
 chartUI.approach([]);labels.length=0;paint();
 assert(!labels.some(([v])=>/^Т[1-4]$/.test(v)));
 assert(labels.some(([v])=>v==='15 км'));
 chartUI.select(data.zones[1]);labels.length=0;paint();
 for(const value of ['045°','068°','057° · 57 км','№2 · 1500 м','Д 47','Д 67'])assert(labels.some(([v])=>v===value),value);
 const before=labels.slice();
 for(const groups of [['11'],['11','sv'],['sv'],[]]){
  chartUI.routes(routeLayers(new Set(groups),0));labels.length=0;paint();
  assert(labels.some(([v])=>v==='№2 · 1500 м'));
 }
 assert.deepEqual(labels,before);
 chartUI.approach(groupFor(1));
 for(const layer of [quickRoutes('sv',0),null]){
  chartUI.routes(layer);labels.length=0;paint();
  for(const val of ['Т1','Т2','КТА','15 км'])assert(labels.some(([v])=>v===val),val);
 }
 chartUI.focus(-1);
 for(const layer of [quickRoutes('11',0),null]){
  chartUI.routes(layer);labels.length=0;paint();
  for(const val of ['РСБН','БПРС','ДПРС'])assert(labels.some(([v])=>v===val),val);
 }
 let clicked;
 chartUI.onAlternate(a=>clicked=a);
 for(const a of alternates){
  chartUI.alternate(a);labels.length=0;paint();
  assert(labels.some(([v])=>v===a.name));
  for(const s of a.sides)assert(labels.some(([v])=>v===courseLabel(s.course)));
  assert(labels.some(([v])=>String(v).startsWith('Круг ')));
  for(const type of ['pointerdown','pointerup'])canvas.dispatchEvent(Object.assign(new Event(type),{clientX:w/2,clientY:h/2,button:0,pointerId:1}));
  assert.equal(clicked,a);
 }
 // The direct line is an overlay, independent of the four training routes.
 let ready;
 chartUI.onAlternate(noop,(a,kind,live)=>ready=live);
 const frame=()=>{directLines.length=0;labels.length=0;paint();return directLines.slice()};
 const target=alternates[0];
 chartUI.alternate(target,'device');
 assert(!ready);assert.equal(frame().length,0);
 const fix={...example(0),time:Date.now(),demo:false,accuracy:4};
 chartUI.update(fix,[]);
 assert(ready);
 const [first]=frame();
 assert.equal(first.length,2);
 for(const [x,y] of first)assert(x>0&&x<w&&y>0&&y<h);
 chartUI.update({...fix,xy:[20,10]},[]);
 const [moved]=frame();
 assert.notDeepEqual(moved[0],first[0]);
 assert.deepEqual(moved[1],first[1]);
 chartUI.routes(quickRoutes('sv'));assert.deepEqual(frame()[0],moved);
 chartUI.routes(null);assert.deepEqual(frame()[0],moved);
 for(const f of [null,{...fix,time:Date.now()-6000},{...fix,accuracy:101},example(0)]){
  chartUI.update(f,[]);assert.equal(frame().length,0);assert(!ready);
 }
 chartUI.update(fix,[]);assert.equal(frame().length,1);
 chartUI.history([{lat:45,lon:40},{lat:45.1,lon:40.1}]);assert.equal(frame().length,0);
 chartUI.history(null);assert.equal(frame().length,1);
 chartUI.alternate(null);assert.equal(frame().length,0);
 chartUI.alternate(target,'demo');assert.equal(frame().length,0);
 chartUI.update(example(0),[]);assert.equal(frame().length,1);
 chartUI.alternate(null);chartUI.update(null,[]);
 chartUI.select(null);chartUI.lock(true,true);
 for(const course of [90,180,270,359.99,0]){
  const pos={...example(2),course};
  chartUI.update(pos,[pos.xy]);chartUI.routes(quickRoutes("12",1));chartUI.routes(null);chartUI.zoom(1.2,[10,5]);
  anchors.length=0;rotations.length=0;paint();
  assert.deepEqual(anchors[0],[w/2,h/2]);close(rotations[0],0);close(rotations.at(-1),-course*Math.PI/180);
 }
 let mode;
 chartUI.onMode(m=>mode=m);
 chartUI.update({...example(2),course:90},[]);
 for(const [type,clientX] of [['pointerdown',100],['pointermove',140],['pointerup',140]]){
  canvas.dispatchEvent(Object.assign(new Event(type),{clientX,clientY:120,button:0,pointerId:1}));
 }
 assert.equal(mode.follow,false);assert.equal(mode.frozen,90);
 chartUI.update({...example(2),course:100},[]);anchors.length=0;paint();
 close(anchors[0][0],w/2+40);close(anchors[0][1],h/2);
 chartUI.lock(true,true);anchors.length=0;paint();
 assert.deepEqual(anchors[0],[w/2,h/2]);assert.equal(mode.rotating,true);
 const gesture=(type,id,x,y,shift=false)=>canvas.dispatchEvent(Object.assign(new Event('pointer'+type),
   {clientX:x,clientY:y,button:0,pointerId:id,shiftKey:shift}));
 // A pure pinch retains follow. Rotation around an off-centre anchor releases it
 // and preserves the same world location between the two fingers.
 const mx=w/2,my=h/2;
 gesture('down',1,mx-60,my);gesture('down',2,mx+60,my);
 gesture('move',2,mx+70,my);gesture('move',1,mx-70,my);
 assert.equal(mode.follow,true);
 gesture('up',1,mx-70,my);gesture('up',2,mx+70,my);
 gesture('down',1,mx-30,my);gesture('down',2,mx+90,my);
 gesture('move',2,mx+30,my+60);gesture('move',1,mx+30,my-60);
 gesture('up',1,mx+30,my-60);gesture('up',2,mx+30,my+60);
 assert(!mode.follow);close(mode.frozen,10);
 anchors.length=0;paint();close(anchors[0][0],mx+30);close(anchors[0][1],my-30);
 chartUI.north();assert.equal(mode.frozen,0);
 gesture('down',4,mx,my,true);gesture('move',4,mx+80,my,true);gesture('up',4,mx+80,my,true);
 close(mode.frozen,320);
 chartUI.lock(true,true);assert.equal(mode.rotating,true);assert.equal(mode.frozen,0);
 chartUI.update(null,[]);anchors.length=0;paint();
 assert.equal(anchors.length,1);
 const points=[-3,-2,1,3].map((d,i)=>({lat:data.center[0]+d*.016,lon:data.center[1]+d*.03,gap:i===2}));
 chartUI.history(points);chartUI.update(example(1),[]);chartUI.seek(1);
 labels.length=0;anchors.length=0;segments.length=0;paint();
 assert.equal(anchors.length,1,'В архиве нет самолёта с текущей позицией');
 assert.deepEqual(segments.map(path=>path.length),[2,2]);
 for(const title of ['СТАРТ','ФИНИШ']){
  const tag=labels.find(([v])=>v===title);
  assert(tag&&tag[1]>=0&&tag[1]<=w&&tag[2]>=0&&tag[2]<=h);
 }
 chartUI.history(null);labels.length=0;segments.length=0;paint();
 assert(!labels.some(([v])=>v==='СТАРТ'));assert.equal(segments.length,0);
 controller.abort();
});

test('Тихорецк · параметры таблиц, обе стороны и независимые одноимённые пункты',async()=>{
 const {zones,field,points,rows,routes,selection}=await import('../district.js');
 const {WGS84}=await import('../lib/geodesic-2.2.js');
 assert.equal(points.length,23);
 assert.equal(Object.keys(routes).length,11);
 assert.deepEqual(field.kta,data.center);
 for(const [i,z] of zones.entries()){
  const profile=data.zones[i];
  assert.deepEqual(z.center,profile.centerLL);
  assert.deepEqual([z.min,z.max,z.exitM,z.radius],[profile.minM,profile.maxM,profile.exitM,profile.radius]);
  if(z.radius){
   for(const v of outline(profile,data.center)){
    const p=geographic(data.center,v);
    close(WGS84.Inverse(...z.center,...p).s12,z.radius*1000,.001);
   }
  }else assert.deepEqual(selection(1,z.id,0).bounds,profile.vertices);
 }
 for(const side of [0,1]){
  for(const id of Object.keys(routes))for(const p of rows(+id,side))assert(p.coord.every(Number.isFinite));
  assert.deepEqual(rows(5,side).at(-1).coord,field.sides[side].far);
  assert.equal(rows(21,side)[0].mpu,side?47:354);
 }
 assert.equal(rows(12,1)[3].km,null);
 assert.notDeepEqual(rows(11,0)[2].coord,rows(23,0)[2].coord);
 rows(14,0).forEach(({coord},i)=>{
  const g=WGS84.Inverse(...field.rsbn,...coord);
  close((360+g.azi1)%360,[308,353,49,55][i]);
  close(g.s12,[18,25,38,12][i]*1000,.001);
 });
});

test('Оси запасных начинаются у порогов и идут на 25 км против истинного посадочного курса',()=>{
 for(const a of alternates){
  const axes=axesFor(a);
  assert.equal(axes.length,2);
  for(const [i,{course,circuit,path}] of axes.entries()){
   assert.equal(course,a.sides[i].course);
   assert(circuit);
   const source=a.sides[i].threshold||alternates.find(f=>f!==a&&f.name.startsWith('Котельниково')).sides[0].threshold;
   const g=WGS84.Inverse(...source.coord,...path.at(-1));
   close(WGS84.Inverse(...source.coord,...path[0]).s12,0);
   close(g.s12,25000);close((g.azi1+360)%360,(course+180)%360);
  }
 }
});

test('Свайп вверх, быстрый жест, два пальца и отпускание над кнопкой карты',t=>{
 const {signal}=new AbortController(),anchors=[];
 const surface=new EventTarget();
 const ctx=new Proxy({translate:(...args)=>anchors.push(args),measureText:s=>({width:String(s).length*6})},{get:(o,k)=>o[k]||noop});
 let paint,mode,clicks=0,taps=0;
 const canvas=Object.assign(new EventTarget(),{parentElement:surface,getContext:()=>ctx,
  setPointerCapture:noop,getBoundingClientRect:()=>({width:390,height:540,left:10,top:65})});
 surface.contains=target=>target===canvas||target===surface;
 const button={click:()=>clicks++};
 stub(t,'requestAnimationFrame',fn=>{paint=fn;return 1});
 stub(t,'ResizeObserver',class{observe(){}disconnect(){}});
 stub(t,'window',Object.assign(new EventTarget(),{devicePixelRatio:3}));
 const map=chart(canvas,data,()=>taps++,()=>taps++,signal);
 map.onMode(m=>mode=m);
 const frame=(x,y)=>{anchors.length=0;paint();close(anchors[0][0],x);close(anchors[0][1],y)};
 const touch=(id,x,y)=>({identifier:id,clientX:x,clientY:y,target:canvas});
 const fire=(type,touches,changedTouches=touches)=>{
  const e=Object.assign(new Event('touch'+type,{cancelable:true}),{touches,changedTouches});
  surface.dispatchEvent(e);if(type!=='cancel')assert(e.defaultPrevented);
 };
 const a=touch(1,180,490),b=touch(1,180,379),c=touch(1,180,307);
 for(const course of [0,45,90,180,270]){
  map.lock(true,true);map.update({...example(0),course},[]);frame(195,270);
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'),{clientX:a.clientX,clientY:a.clientY,pointerId:1,button:0}));
  fire('start',[a]);
  canvas.dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:1}));
  fire('move',[b]);frame(195,159);assert(!mode.follow);close(mode.frozen,course);
  fire('end',[],[c]);frame(195,87);
  map.update({...example(0),course:course+20},[]);frame(195,87);
  fire('start',[c]);fire('end',[],[a]);frame(195,270);
 }
 surface.closest=()=>button;
 fire('start',[a]);fire('end',[],[b]);frame(195,159);assert.equal(clicks,0);
 fire('start',[a]);fire('end',[],[a]);assert.equal(clicks,1);
 surface.closest=()=>null;
 fire('start',[a]);fire('cancel',[]);
 map.lock(true,true);frame(195,270);
 const second=touch(2,260,490);
 fire('start',[a,second]);fire('move',[touch(2,260,379),b]);frame(195,159);
 fire('end',[b],[touch(2,260,379)]);fire('end',[],[b]);assert(!mode.follow);
 assert.equal(taps,0);
 map.lock(true,true);
 fire('start',[a,second]);fire('move',[touch(1,160,490),touch(2,280,490)]);
 fire('end',[second],[a]);fire('end',[],[second]);assert(mode.follow);
});
test('Панель самолёта различает ΔH, H, демо и отсутствие данных высоты',async()=>{
 const {drawAircraft}=await import('../aero-aircraft.js');
 const labels=[],ctx=new Proxy({fillText:s=>labels.push(s)},{get:(obj,key)=>obj[key]??noop});
 for(const [altitude,datum,mode,value,demo] of [[81,81,'ΔH','0 м'],[null,81,'ΔH','—'],[0,null,'H','0 м'],[1100,81,'H','1100 м',true]]){
  labels.length=0;
  drawAircraft(ctx,{...example(0),altitude,datum,demo},[180,220],0,360,440,4);
  assert(labels.includes(mode)&&labels.includes(value));
 }
});

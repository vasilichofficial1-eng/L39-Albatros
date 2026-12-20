import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WGS84} from '../lib/geodesic-2.2.js';
import {outline,validate} from '../aero-geo.js';
import {fieldCenter,makeField,sameField,projection,googleLink} from '../aero-field.js';
import {tilePlan,satellite} from '../aero-satellite.js';

const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);
const distance=(a,b)=>WGS84.Inverse(...a,...b).s12;
const profile=validate(JSON.parse(readFileSync(new URL('../data/L39-Zones.json',import.meta.url),'utf8')));
const rows=makeField();
const view=projection(profile.center);

test('Две точки посадки и две части одной геодезической по 50 км',()=>{
 const [a,b]=rows;
 assert.deepEqual(a.point,[45.880391,40.089246]);
 assert.deepEqual(b.point,[45.880086,40.120660]);
 close(a.actual,90.78515069);close(b.actual,270.80770237);
 close(a.length,2438.9124084);
 assert.ok(a.path.at(-1)[1]<a.point[1]&&b.path.at(-1)[1]>b.point[1]);
 for(const {path,point} of rows){
  assert.equal(path.length,51);
  path.forEach((x,i)=>close(distance(point,x),i*1000));
 }
 close(distance(a.path.at(-1),b.path.at(-1)),100000+a.length);
});

test('Все четыре привода остаются на исходных координатах, независимо от оси',()=>{
 const marks=rows.flatMap(r=>r.beacons);
 assert.deepEqual(marks.map(m=>m.coord),[[45.880573,40.077880],[45.880809,40.040325],[45.880060,40.138605],[45.879614,40.171335]]);
 assert.deepEqual(marks.map(m=>Math.round(m.distance)),[883,3798,1393,3934]);
 assert.deepEqual(marks.map(m=>Math.round(Math.abs(m.offset))),[8,4,17,4]);
 assert.ok(sameField(profile.center));
 assert.ok(!sameField(rows[0].point));
 close(distance(fieldCenter,profile.center),0,.01);
});

test('Снимки покрывают все зоны, обе части оси и детальный участок у приводов',()=>{
 const tiles=tilePlan(view);
 assert.equal(tiles.length,126);
 assert.equal(new Set(tiles.map(t=>t.url)).size,tiles.length);
 const covered=([x,y],z)=>tiles.some(t=>t.z===z&&x>=t.left&&x<=t.left+t.span&&y<=t.top&&y>=t.top-t.span);
 for(const z of profile.zones)for(const v of outline(z,profile.center)){
  const p=view.fromRadial(v);
  assert.ok(covered(p,11));
  const q=view.toRadial(p);
  close(q[0],v[0]);close(q[1],v[1]);
 }
 for(const row of rows){
  for(const pt of row.path)assert.ok(covered(view.toMap(pt),11));
  for(const ll of [row.point,...row.beacons.map(b=>b.coord)]){
   const p=view.toMap(ll);assert.ok(covered(p,13));
   close(distance(ll,view.toLL(p)),0);
  }
 }
 assert.ok(tiles.find(t=>t.url.endsWith('/9/182/313.jpg')));
});

test('Google Maps открывает спутник на выбранной точке без трека',()=>{
 const url=new URL(googleLink(rows[1].beacons[0].coord,17));
 assert.equal(url.origin,'https://www.google.com');
 assert.deepEqual(Object.fromEntries(url.searchParams),{api:'1',map_action:'map',center:'45.880060,40.138605',zoom:'17',basemap:'satellite'});
});

test('Неполный комплект, повтор пропуска и запуск из кэша без запросов',async t=>{
 const cache=new Map(), stubs={
  window:new EventTarget(),navigator:{onLine:true},
  caches:{open:async()=>({match:async url=>cache.get(url)?.clone(),put:async (url,r)=>cache.set(url,r),delete:async url=>cache.delete(url)})},
  createImageBitmap:async()=>({width:256,height:256,close(){}}),
  fetch:async (url,options)=>{
   assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
   attempts++;
   return attempts===1?new Response('no image',{status:503}):new Response('jpeg',{headers:{'content-type':'image/jpeg'}});
  }
 };
 let attempts=0;
 for(const [name,value] of Object.entries(stubs)){
  const orig=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>orig?Object.defineProperty(globalThis,name,orig):delete globalThis[name]);
 }
 const s=new AbortController();
 const first=Promise.withResolvers();
 let last;
 const bg=satellite(view,()=>{},state=>{last=state;if(!state.running)first.resolve()},s.signal);
 bg.start();await first.promise;
 assert.equal(last.saved,125);
 await bg.retry();
 assert.deepEqual(last,{seen:126,saved:126,total:126,running:false});
 assert.equal(attempts,127);s.abort();
 stubs.navigator.onLine=false;
 const next=Promise.withResolvers(),c=new AbortController();
 satellite(view,()=>{},state=>{if(!state.running)next.resolve(state)},c.signal).start();
 assert.deepEqual(await next.promise,{seen:126,saved:126,total:126,running:false});
 assert.equal(attempts,127);c.abort();
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fieldCenter,projection} from '../aero-field.js';
import {outline} from '../aero-geo.js';
import {camera} from '../aero-aircraft.js';
import {readVectors} from '../aero-vector.js';
import {landmarks,landmarkTiles,drawLandmarks} from '../aero-landmarks.js';

const view=projection(fieldCenter);
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const encode=n=>n<128?[n]:[128+(n&127),...encode(n>>>7)];
function field(id,data){
 const b=typeof data==='string'?[...new TextEncoder().encode(data)]:data;
 return [id*8+2,...encode(b.length),...b];
}
// MVT tags link each feature to its class. A second MoveTo starts a new
// fragment and uses negative deltas relative to the previous cursor.
const line=[9,2,2,10,10,4,9,3,1,10,8,2];
function layer(name,classes){
 return field(3,[...field(1,name),
  ...classes.flatMap((c,i)=>field(2,[...field(2,[0,i]),24,2,...field(4,line)])),
  ...field(3,'class'),...classes.flatMap(c=>field(4,field(1,c))),40,16,120,2]);
}
const sample=new Uint8Array([...layer('transportation',['trunk','motorway','primary','secondary','rail','minor','service']),
 ...layer('waterway',['river','stream','drain']),...layer('ignored',['river'])]);
test('Векторные слои сохраняют разрывы и исключают проезды и канавы',()=>{
 const groups={};
 assert.equal(readVectors(sample,(k,path)=>(groups[k]??=[]).push(path)),2);
 assert.deepEqual(Object.keys(groups),['road','secondary','rail','river','stream']);
 assert.equal(groups.road.length,6);
 assert.deepEqual(groups.river,[[1,1,6,3],[4,2,8,3]].map(a=>a.map(x=>x/16)));
 assert.throws(()=>readVectors(sample.slice(0,18),()=>{}));
 assert.throws(()=>readVectors(new Uint8Array([128]),()=>{}));
});
test('Наземные ориентиры охватывают девять зон и входят в офлайн-приложение',()=>{
 const tiles=landmarkTiles();
 assert.equal(new Set(tiles.map(t=>t.key)).size,tiles.length);
 assert.equal(tiles.length,121);
 const data=JSON.parse(read('data/L39-Zones.json'));
 for(const z of data.zones)for(const pt of outline(z,data.center)){
  const [x,y]=view.fromRadial(pt);
  assert(tiles.some(t=>t.left<=x&&x<=t.left+t.span&&t.top>=y&&y>=t.top-t.span));
 }
 const files=JSON.parse(read('files.json')).files;
 for(const f of ['aero-vector.js','aero-landmarks.js'])assert(files.includes(f));
});
test('Камера поворачивает ориентиры вместе с картой, все три слоя независимы',()=>{
 const {screen}=camera(390,600,[3,2],30,72);
 let matrix;const styles=[],strokes=[];
 const ctx=new Proxy({transform(...values){matrix=values},stroke(path){assert(this.globalAlpha>0&&this.globalAlpha<.65);styles.push(this.strokeStyle);strokes.push(path)}},{get:(o,k)=>o[k]??(()=>{})});
 const keys=['river','road','rail'];
 const t={left:0,top:10,span:12,paths:Object.fromEntries(keys.map(k=>[k,k]))};
 for(const key of keys){
  strokes.length=0;
  drawLandmarks([t],ctx,screen,30,390,600,{[key]:true});
  assert(strokes.length>1);assert(strokes.every(s=>s===key));
 }
 const [a,b,c,d,e,f]=matrix;
 assert(Math.hypot(a*3+c*2+e-195,b*3+d*2+f-300)<1e-8);
 assert(styles.includes('#40baff')&&styles.includes('#ff873a')&&styles.includes('#fafaff'));
});
test('Кэш района возобновляется, открывается без сети и не зависит от геопозиции',async t=>{
 const files=new Map(),calls=[],url='https://tiles.openfreemap.org/planet';
 let first=true,state;
 for(const [k,value] of Object.entries({
  navigator:{onLine:true},Path2D:class{moveTo(){}lineTo(){}},
  caches:{open:async()=>({match:async k=>files.get(k)?.clone(),put:async(k,r)=>files.set(k,r)})},
  fetch:async(u,opts)=>{
   calls.push(u);assert.equal(opts.referrerPolicy,'no-referrer');assert.equal(opts.credentials,'omit');
   if(u===url)return Response.json({tiles:[url+'/test/{z}/{x}/{y}.pbf']});
   if(first){first=false;return new Response(null,{status:503})}
   return new Response(sample);
  }
 })){
  const orig=Object.getOwnPropertyDescriptor(globalThis,k);
  Object.defineProperty(globalThis,k,{value,configurable:true});
  t.after(()=>orig?Object.defineProperty(globalThis,k,orig):delete globalThis[k]);
 }
 const make=()=>landmarks(view,()=>{},data=>state=data,new AbortController().signal);
 const total=landmarkTiles().length,pack=make();
 await pack.load();
 assert.equal(state.saved,total-1);assert.equal(calls.length,total+1);
 await pack.load();
 assert.deepEqual(state,{seen:total,saved:total,total,running:false});
 assert.equal(calls.length,total+3);
 navigator.onLine=false;
 await make().load();
 assert.equal(state.saved,total);assert.equal(calls.length,total+3);
});

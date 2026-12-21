import {test} from 'node:test';
import assert from 'node:assert/strict';
import {camera} from '../aero-aircraft.js';
import {projection,fieldCenter} from '../aero-field.js';
import {boundaries,drawBoundaries,townBoundaries} from '../aero-boundaries.js';

const view=projection(fieldCenter);
const point=(lat,lon)=>({lat,lon});
const a=point(45.9,40.1),b=point(45.9,40.14),c=point(45.86,40.14),d=point(45.86,40.1);
const hole=[point(45.87,40.11),point(45.89,40.12),point(45.87,40.13),point(45.87,40.11)];
const way=(geometry,role='outer')=>({type:'way',geometry,role,tags:{place:'village'}});
const data={elements:[
 {type:'relation',tags:{place:'town'},members:[way([a,b]),way([c,b]),way([c,d,a]),way(hole,'inner')]},
 way([a,b,c]),{...way([a,b,c,a]),tags:{place:'suburb'}},way([a,null,c,a])
]};
function mock(t,name,value){
 const old=Object.getOwnPropertyDescriptor(globalThis,name);
 Object.defineProperty(globalThis,name,{value,configurable:true});
 t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
}
class TestPath{
 loops=[];
 moveTo(x,y){this.loops.push([[x,y]])}
 lineTo(x,y){this.loops.at(-1).push([x,y])}
 closePath(){}
}
test('Контуры собираются из разнонаправленных частей, сохраняют вырезы и исключают незамкнутые линии',t=>{
 mock(t,'Path2D',TestPath);
 const areas=boundaries(data,view);
 assert.equal(areas.length,1);
 assert.deepEqual(areas[0].path.loops.map(l=>l.length),[4,3]);
 assert.throws(()=>boundaries({...data,remark:'timeout'},view));
 assert.throws(()=>boundaries({elements:[way([a,b,d])]},view));
 assert.equal(boundaries({elements:[way([a,b,d,a])]},view).length,1);
});
test('Поворот, отсечение за экраном и постоянная толщина границы при приближении',t=>{
 mock(t,'Path2D',TestPath);
 const areas=boundaries(data,view);
 for(const scale of [18,100]){
  const {screen}=camera(390,640,[0,0],scale,74);
  let matrix;
  const strokes=[],fills=[];
  const ctx={save(){},restore(){},transform(...m){matrix=m},fill(p,rule){fills.push(rule)},stroke(){strokes.push(this.lineWidth*scale)}};
  drawBoundaries([...areas,{...areas[0],center:[200,150]}],ctx,screen,scale,390,640);
  const [i,j,k,l,m,n]=matrix,[x,y]=areas[0].path.loops[0][0],[u,v]=screen([x,y]);
  assert(Math.hypot(i*x+k*y+m-u,j*x+l*y+n-v)<1e-8);
  assert.deepEqual(fills,['evenodd']);
  assert.deepEqual(strokes,[2.65,1.25]);
 }
});
test('Неполный ответ не попадает в кэш, резервный источник и повторное открытие без сети',async t=>{
 mock(t,'Path2D',TestPath);
 mock(t,'navigator',{onLine:true});
 const files=new Map(),calls=[];
 mock(t,'caches',{open:async()=>({match:async k=>files.get(k)?.clone(),put:async(k,r)=>files.set(k,r)})});
 mock(t,'fetch',async(url,opts)=>{
  assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  calls.push(new URL(url));
  return Response.json(calls.length===1?{...data,remark:'error'}:data);
 });
 let state;
 const make=()=>townBoundaries(view,()=>{},s=>state=s,new AbortController().signal);
 await make().load();
 assert.equal(calls.length,2);
 assert.equal(calls[0].search,calls[1].search);
 assert.deepEqual(state,{running:false,saved:true,seen:1});
 navigator.onLine=false;
 await make().load();
 assert.equal(calls.length,2);
 assert.deepEqual(state,{running:false,saved:true,seen:1});
});

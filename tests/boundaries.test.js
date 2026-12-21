import {test} from 'node:test';
import assert from 'node:assert/strict';
import {camera} from '../aero-aircraft.js';
import {projection,fieldCenter} from '../aero-field.js';
import {readFileSync} from 'node:fs';
import {encode} from '../scripts/build-towns.mjs';
import {navFile} from '../aero-store.js';
import {townFile,boundaries,drawBoundaries,townBoundaries} from '../aero-boundaries.js';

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
 const areas=boundaries(encode(data),view);
 assert.equal(areas.length,1);
 assert.deepEqual(areas[0].path.loops.map(l=>l.length),[4,3]);
 assert.throws(()=>encode({...data,remark:'timeout'}));
 assert.throws(()=>encode({elements:[way([a,b,d])]}));
 assert.equal(boundaries(encode({elements:[way([a,b,d,a])]}),view).length,1);
});
test('Поворот, отсечение за экраном и постоянная толщина границы при приближении',t=>{
 mock(t,'Path2D',TestPath);
 const areas=boundaries(encode(data),view);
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
test('Все контуры включены в автономный комплект, в том числе Тихорецк',t=>{
 mock(t,'Path2D',TestPath);
 const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
 assert(navFile(townFile)&&read('files.json').files.includes(townFile));
 const areas=boundaries(read(townFile),view);
 assert.equal(areas.length,933);
 assert(areas.every(a=>a.radius>0&&Number.isFinite(a.radius)));
 const [x,y]=view.toMap([45.854722,40.125833]);
 assert(areas.some(area=>area.path.loops.some(loop=>{
  let inside=false;
  for(let i=0,j=loop.length-1;i<loop.length;j=i++){
   const [u,v]=loop[i],[a,b]=loop[j];
   if((v>y)!==(b>y)&&x<(a-u)*(y-v)/(b-v)+u)inside=!inside;
  }
  return inside;
 })));
});
test('Без доступа к внешним серверам загружается файл приложения. Повтор после обрыва',async t=>{
 mock(t,'Path2D',TestPath);
 mock(t,'navigator',{onLine:false});
 const calls=[];
 mock(t,'fetch',async url=>{
  calls.push(url);
  return calls.length===1?new Response(null,{status:206}):Response.json(encode(data));
 });
 let state;
 const layer=townBoundaries(view,()=>{},s=>state=s,new AbortController().signal);
 await layer.load();
 assert.deepEqual(state,{running:false,seen:0});
 await layer.load();
 await layer.load();
 assert.deepEqual(calls,['./'+townFile,'./'+townFile]);
 assert.deepEqual(state,{running:false,seen:1});
});

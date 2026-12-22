import {readVectors} from './aero-vector.js';
import {projection,fieldCenter} from './aero-field.js';

// OpenFreeMap / OpenMapTiles, data © OpenStreetMap contributors (ODbL).
// Fixed local region only. Requests do not depend on device position or movement.
const endpoint='https://tiles.openfreemap.org/planet';
const cacheName='l39-landmarks-omt-1';
const z=11;
export function landmarkTiles(view=projection(fieldCenter)){
 const [a,b]=view.offset,n=2**z,span=view.world/n,tiles=[];
 const edge=68; // km along the map axes, beyond the outer boundary of every zone
 for(let y=Math.floor(b*n-edge/span);y<=Math.floor(b*n+edge/span);y++){
  for(let x=Math.floor(a*n-edge/span);x<=Math.floor(a*n+edge/span);x++){
   const left=(x-a*n)*span,top=(b*n-y)*span;
   tiles.push({x,y,left,top,span,key:endpoint+'/local/'+z+'/'+x+'/'+y+'.pbf',
    distance:Math.hypot(left+span/2,top-span/2)});
  }
 }
 return tiles.sort((p,q)=>p.distance-q.distance);
}

function compile(bytes){
 const paths={};
 readVectors(bytes,(group,coords)=>{
  const path=paths[group]??=new Path2D();
  path.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2)path.lineTo(coords[i],coords[i+1]);
 });
 return paths;
}
async function request(url,signal){
 const timer=new AbortController(),stop=()=>timer.abort();
 const limit=setTimeout(stop,18000);
 signal.addEventListener('abort',stop,{once:true});
 try{
  const r=await fetch(url,{signal:timer.signal,mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok||r.status===206)throw Error('Нет фрагмента');
  return new Uint8Array(await r.arrayBuffer());
 }finally{
  clearTimeout(limit);signal.removeEventListener('abort',stop);
 }
}

export function landmarks(view,refresh,report,signal){
 const tiles=landmarkTiles(view);
 let running=false,cache=null;
 const status=()=>{
  if(signal.aborted)return;
  report({total:tiles.length,saved:tiles.filter(t=>t.saved).length,seen:tiles.filter(t=>t.paths).length,running});
 };
 async function fromCache(t){
  try{
   const r=await cache?.match(t.key);
   if(!r||signal.aborted)return;
   t.paths=compile(new Uint8Array(await r.arrayBuffer()));t.saved=true;
  }catch{await cache?.delete(t.key).catch(()=>{})}
 }
 async function load(){
  if(running||signal.aborted)return;
  running=true;status();
  try{
   try{cache=await caches.open(cacheName)}catch{}
   const queue=tiles.filter(t=>!t.saved);
   let source;
   async function template(){
    const meta=JSON.parse(new TextDecoder().decode(await request(endpoint,signal)));
    const url=meta.tiles?.[0];
    if(typeof url!=='string'||!url.startsWith(endpoint+'/')||!['{z}','{x}','{y}'].every(k=>url.includes(k)))throw Error('Нет карты');
    return url;
   }
   async function worker(){
    while(queue.length&&!signal.aborted){
     const t=queue.shift();
     try{
      await fromCache(t);
      if(t.saved||!navigator.onLine||signal.aborted)continue;
      const url=(await (source??=template())).replace('{z}',z).replace('{x}',t.x).replace('{y}',t.y);
      if(signal.aborted)return;
      const bytes=await request(url,signal);
      if(signal.aborted)return;
      t.paths=compile(bytes);
      if(cache){await cache.put(t.key,new Response(bytes));t.saved=true}
     }catch{/* Keep other tiles and report incomplete coverage for retry. */}
     finally{if(!signal.aborted){status();refresh()}}
    }
   }
   await Promise.all(Array.from({length:4},worker));
  }finally{running=false;status()}
 }
 return {load,draw:(...args)=>drawLandmarks(tiles,...args)};
}

// Paths are built once. Apply the same affine camera as the satellite, including
// track-up rotation. Clip each tile to discard buffered copies at the seams.
export function drawLandmarks(tiles,ctx,screen,scale,w,h,show){
 if(!show.road&&!show.rail&&!show.river)return;
 const o=screen([0,0]),e=screen([1,0]),n=screen([0,1]);
 const size=Math.max(0,Math.min(1,Math.log2(scale/2)/4));
 ctx.save();
 ctx.transform(e[0]-o[0],e[1]-o[1],n[0]-o[0],n[1]-o[1],o[0],o[1]);
 ctx.lineJoin='round';ctx.lineCap='round';
 for(const {paths,left,top,span} of tiles){
  if(!paths)continue;
  const [x,y]=screen([left+span/2,top-span/2]),px=scale*span,r=px*.708+4;
  if(x+r<0||x-r>w||y+r<0||y-r>h)continue;
  ctx.save();ctx.translate(left,top);ctx.scale(span,-span);
  ctx.beginPath();ctx.rect(-.4/px,-.4/px,1+.8/px,1+.8/px);ctx.clip();
  function stroke(path,color,width,dash=[]){
   if(!path)return;
   // Keep the casing quieter than the foreground, including layered rail strokes.
   ctx.globalAlpha=opacity;
   ctx.lineWidth=width*.82/px;ctx.strokeStyle=color;
   ctx.setLineDash(dash.map(k=>k/px));ctx.stroke(path);
  }
  let opacity=.46+size*.12;
  if(show.river){
   if(scale>=9){
    stroke(paths.stream,'#082748bc',2.2+size);
    stroke(paths.stream,'#65c6ff',.9+size);
   }
   stroke(paths.river,'#06284ce8',2.8+2.7*size);
   stroke(paths.river,'#40baff',1.55+2.1*size);
  }
  opacity=.42+size*.13;
  if(show.road){
   if(scale>=4){
    stroke(paths.secondary,'#4a250fdd',2.2+size*1.9);
    stroke(paths.secondary,'#ffac61',1.15+size*1.3);
   }
   stroke(paths.road,'#401e0ef0',3.1+2.6*size);
   stroke(paths.road,'#ff873a',1.7+2*size);
   if(scale>=18)stroke(paths.road,'#ffda8c',1.05);
  }
  opacity=.36+size*.12;
  if(show.rail){
   if(scale>=18){
    stroke(paths.siding,'#101322',3);
    stroke(paths.siding,'#dddfe9',1.2,[3,4]);
   }
   // Keep the dashes on top. Two tracks running together must not erase
   // each other's light sections when their dash offsets differ.
   stroke(paths.rail,'#101322',3.9+size*2.8);
   stroke(paths.rail,'#e6eaf4',2.6+size*2.1);
   stroke(paths.rail,'#101322',2+size*1.5);
   ctx.lineCap='butt';opacity=.54+size*.09;
   stroke(paths.rail,'#fafaff',2.15+size*1.65,[4+3*size,4+3*size]);
  }
  ctx.restore();
 }
 ctx.restore();
}

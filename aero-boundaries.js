// Fixed study area, independent of the camera, selected place and GPS.
// © OpenStreetMap contributors (ODbL). Use place polygons, not municipal
// districts, individual residential blocks or buffers around label points.
const query='[out:json][timeout:35];wr["place"~"^(city|town|village|hamlet|isolated_dwelling)$"](45.0,38.85,46.75,41.35);out geom;';
const servers=['https://overpass-api.de','https://overpass.private.coffee'];
const key=servers[0]+'/api/interpreter?data='+encodeURIComponent(query);
const equal=(a,b)=>a.lat===b.lat&&a.lon===b.lon;
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&
 p.lat>43&&p.lat<49&&p.lon>36&&p.lon<44;

// Member ways can come in any order or direction. Only accept closed rings.
function rings(ways){
 const result=[],parts=[];
 for(const points of ways){
  if(!Array.isArray(points)||points.length<2||!points.every(valid))return [];
  parts.push(points.slice());
 }
 while(parts.length){
  const ring=parts.pop();
  while(!equal(ring[0],ring.at(-1))){
   const end=ring.at(-1);
   const i=parts.findIndex(p=>equal(p[0],end)||equal(p.at(-1),end));
   if(i<0)return [];
   const [next]=parts.splice(i,1);
   if(!equal(next[0],end))next.reverse();
   for(let j=1;j<next.length;j++)ring.push(next[j]);
  }
  if(ring.length<4)return [];
  result.push(ring);
 }
 return result;
}
function polygon(item){
 if(item.type==='way')return rings([item.geometry]);
 if(item.type!=='relation'||!Array.isArray(item.members))return [];
 const ways=item.members.filter(m=>m.type==='way');
 const outer=rings(ways.filter(m=>!m.role||m.role==='outer').map(m=>m.geometry));
 const holes=ways.filter(m=>m.role==='inner').map(m=>m.geometry);
 const inner=rings(holes);
 return outer.length&&(!holes.length||inner.length)?outer.concat(inner):[];
}
export function boundaries(data,view){
 if(data?.remark||!Array.isArray(data?.elements))throw Error('Неполные данные о границах');
 const areas=[];
 for(const item of data.elements){
  if(!/^(city|town|village|hamlet|isolated_dwelling)$/.test(item?.tags?.place))continue;
  const loops=polygon(item);
  if(!loops.length)continue;
  const path=new Path2D();
  let west=Infinity,east=-Infinity,north=-Infinity,south=Infinity;
  for(const loop of loops){
   for(let i=0;i<loop.length-1;i++){
    const [x,y]=view.toMap([loop[i].lat,loop[i].lon]);
    west=Math.min(west,x);east=Math.max(east,x);
    south=Math.min(south,y);north=Math.max(north,y);
    if(i===0)path.moveTo(x,y);else path.lineTo(x,y);
   }
   path.closePath();
  }
  areas.push({path,center:[(west+east)/2,(south+north)/2],radius:Math.hypot(east-west,north-south)/2});
 }
 if(!areas.length)throw Error('Границы не найдены');
 return areas;
}

export function drawBoundaries(areas,ctx,screen,scale,w,h){
 if(!areas.length)return;
 const [x,y]=screen([0,0]),e=screen([1,0]),n=screen([0,1]);
 const detail=Math.min(1,scale/18);
 ctx.save();
 ctx.transform(e[0]-x,e[1]-y,n[0]-x,n[1]-y,x,y);
 ctx.lineJoin='round';
 ctx.fillStyle='#ffdfa324';
 const width=.8+.45*detail;
 for(const {path,center,radius} of areas){
  const r=radius*scale;
  if(r<2)continue;
  const [a,b]=screen(center);
  if(a+r<-2||a-r>w+2||b+r<-2||b-r>h+2)continue;
  ctx.globalAlpha=Math.min(1,(r-2)/4);
  ctx.fill(path,'evenodd');
  ctx.lineWidth=(width+1.4)/scale;ctx.strokeStyle='#19192083';ctx.stroke(path);
  ctx.lineWidth=width/scale;ctx.strokeStyle='#ffe2adcb';ctx.stroke(path);
 }
 ctx.restore();
}

export function townBoundaries(view,refresh,report,signal){
 let areas=[],running=false,saved=false;
 const status=()=>{if(!signal.aborted)report({running,saved,seen:areas.length})};
 async function download(server){
  const controller=new AbortController(),abort=()=>controller.abort();
  const timer=setTimeout(abort,42000);
  signal.addEventListener('abort',abort,{once:true});
  try{
   const url=server+'/api/interpreter?data='+encodeURIComponent(query);
   const r=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!r.ok||r.status===206)throw Error('Границы недоступны');
   const data=await r.json();
   areas=boundaries(data,view);
   return data;
  }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
 }
 async function load(){
  if(running||saved||signal.aborted)return;
  running=true;status();
  try{
   let cache;
   try{
    cache=await caches.open('l39-place-boundaries-v1');
    const r=await cache.match(key);
    if(r){areas=boundaries(await r.json(),view);saved=true;return}
   }catch{/* A corrupt or missing cache does not block the map. */}
   for(const server of servers){
    if(signal.aborted||!navigator.onLine)return;
    let data;
    try{data=await download(server)}catch{continue}
    if(cache&&!signal.aborted){
     try{await cache.put(key,Response.json(data));saved=true}catch{/* Keep the in-memory layer. */}
    }
    return;
   }
  }finally{
   running=false;status();
   if(!signal.aborted)refresh();
  }
 }
 return {load,draw:(...args)=>drawBoundaries(areas,...args)};
}

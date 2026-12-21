// Offline snapshot of place polygons © OpenStreetMap contributors (ODbL).
// Regenerate with scripts/build-towns.mjs. No per-device Overpass queries.
export const townFile='data/L39-Towns.json';
export function boundaries(data,view){
 if(!data?.areas?.length)throw Error('Границы не найдены');
 const areas=[];
 for(const loops of data.areas){
  const path=new Path2D();
  let west=Infinity,east=-Infinity,north=-Infinity,south=Infinity;
  for(const loop of loops){
   if(loop.length<6||loop.length%2)throw Error('Повреждён контур');
   let lat=0,lon=0;
   for(let i=0;i<loop.length;i+=2){
    lat+=loop[i];lon+=loop[i+1];
    const [x,y]=view.toMap([lat/1e7,lon/1e7]);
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
 let areas=[],running=false;
 const status=()=>{if(!signal.aborted)report({running,seen:areas.length})};
 async function load(){
  if(running||areas.length||signal.aborted)return;
  running=true;status();
  try{
   const r=await fetch('./'+townFile,{signal});
   if(!r.ok||r.status===206)throw Error('Границы недоступны');
   const data=await r.json();
   if(!signal.aborted)areas=boundaries(data,view);
  }catch{/* Leave the rest of the map usable and allow a retry. */}
  finally{
   running=false;status();
   if(!signal.aborted)refresh();
  }
 }
 return {load,draw:(...args)=>drawBoundaries(areas,...args)};
}

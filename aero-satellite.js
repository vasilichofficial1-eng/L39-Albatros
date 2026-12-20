// Non-commercial teaching background. Imagery © EOX IT Services GmbH,
// contains modified Copernicus Sentinel data 2024, CC BY-NC-SA 4.0.
// The offline set is fixed. User-selected map areas can request finer detail.
// Device-follow views only read locally cached details, never send a track.
import {fieldCenter,projection} from './aero-field.js';

const base='https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/';
const cacheKey='l39-background-eox-2024-v1';
export const credit=`<a href="https://maps.eox.at/" target="_blank" rel="noopener noreferrer">EOX::Maps</a> · <a href="https://cloudless.eox.at/" target="_blank" rel="noopener noreferrer">EOxCloudless</a> by <a href="https://eox.at/" target="_blank" rel="noopener noreferrer">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2024) · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a>`;
function tilesAt(view,z,[cx,cy],hx,hy){
 const out=[],[a,b]=view.offset,n=2**z,span=view.world/n;
 const x0=Math.floor(a*n+(cx-hx)/span),x1=Math.floor(a*n+(cx+hx)/span);
 const y0=Math.floor(b*n-(cy+hy)/span),y1=Math.floor(b*n-(cy-hy)/span);
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const left=(x-a*n)*span,top=(b*n-y)*span;
  out.push({z,left,top,span,url:base+z+'/'+y+'/'+x+'.jpg',
   distance:Math.hypot(left+span/2-cx,top-span/2-cy)});
 }
 return out;
}
export function tilePlan(view=projection(fieldCenter)){
 // The high-resolution strip covers all six turns and their connecting segments.
 return [...tilesAt(view,9,[0,0],143,96),...tilesAt(view,13,[0,0],26.5,7.3),...tilesAt(view,11,[0,0],56,56)];
}
export function detailPlan(view,center,scale,w,h,angle=0,dpr=1){
 const pixels=scale*Math.min(2,dpr);
 let z=pixels>=58?14:pixels>=27?13:pixels>=13?12:11;
 if(z<12||!Number.isFinite(scale)||scale<=0)return [];
 const theta=angle*Math.PI/180,c=Math.abs(Math.cos(theta)),s=Math.abs(Math.sin(theta));
 const hx=(w*c+h*s)/scale/2,hy=(h*c+w*s)/scale/2;
 if(Math.abs(center[0])-hx>102||Math.abs(center[1])-hy>102)return [];
 while(z>=12){
  const span=view.world/2**z;
  if(w*h/(scale*scale*span*span)<=64){
   const radius=span*(c+s)/2;
   const pack=tilesAt(view,z,center,hx,hy).filter(t=>{
    const x=t.left+t.span/2,y=t.top-t.span/2;
    if(Math.abs(x)>103||Math.abs(y)>103)return false;
    const dx=x-center[0],dy=y-center[1];
    return Math.abs(dx*Math.cos(theta)-dy*Math.sin(theta))<=w/scale/2+radius&&
     Math.abs(dx*Math.sin(theta)+dy*Math.cos(theta))<=h/scale/2+radius;
   });
   if(pack.length<=64)return pack.sort((a,b)=>a.distance-b.distance);
  }
  z--;
 }
 return [];
}
const decode=async response=>{
 if(!response.ok||response.status===206)throw Error('Нет снимка');
 const b=await response.blob();
 if(!b.type.startsWith('image/'))throw Error('Неверный формат снимка');
 let img;
 if(typeof createImageBitmap==='function'){
  try{img=await createImageBitmap(b)}catch{}
 }
 if(!img){
  const url=URL.createObjectURL(b);
  try{
   img=new Image();img.src=url;await img.decode();
  }finally{URL.revokeObjectURL(url)}
 }
 if(img.width!==256||img.height!==256){img.close?.();throw Error('Неполный снимок')}
 return img;
};
export function satellite(view,refresh,report,signal){
 const tiles=tilePlan(view),total=tiles.length;
 const paintOrder=[...tiles].sort((a,b)=>a.z-b.z);
 let running=false,cache=null,attempted=false;
 function status(){
  if(signal.aborted)return;
  const saved=tiles.filter(t=>t.saved).length;
  const seen=tiles.filter(t=>t.img).length;
  report({total,seen,saved,running});
 }
 async function one(t,online=true){
  if(signal.aborted)return;
  let r=await cache?.match(t.url).catch(()=>null);
  if(r){
   try{t.img=await decode(r);t.saved=true}catch{await cache.delete(t.url).catch(()=>{})}
  }
  if(!t.img&&(!online||!navigator.onLine))return;
  if((!t.img||!t.saved)&&online){
   const time=new AbortController(),cancel=()=>time.abort();
   const limit=setTimeout(cancel,25000);
   signal.addEventListener('abort',cancel,{once:true});
   try{
    r=await fetch(t.url,{signal:time.signal,mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'});
    const img=await decode(r.clone());
    if(signal.aborted){img.close?.();return}
    t.img?.close?.();t.img=img;
    if(cache){await cache.put(t.url,r);t.saved=true}
   }finally{clearTimeout(limit);signal.removeEventListener('abort',cancel)}
  }
  if(signal.aborted)t.img?.close?.();
 }
 async function load(){
  if(running||signal.aborted)return;
  running=true;status();
  try{cache=await caches.open(cacheKey)}catch{}
  const queue=tiles.filter(t=>!t.saved);
  // Do not start more network requests during an offline launch.
  async function worker(){
   while(queue.length&&!signal.aborted){
    const t=queue.shift();
    try{
     await one(t,navigator.onLine);
    }catch{/* Keep neighbouring and coarser imagery. Mark the pack incomplete. */}
    finally{if(!signal.aborted){refresh();status()}}
   }
  }
  try{await Promise.all(Array.from({length:4},worker))}finally{running=false;status()}
 }
 function start(){
  if(attempted)return;
  attempted=true;
  tiles.sort((a,b)=>a.z===b.z?a.distance-b.distance:({9:0,13:1,11:2})[a.z]-({9:0,13:1,11:2})[b.z]);
  load();
 }
 const fixed=new Map(tiles.map(t=>[t.url,t]));
 const recent=new Map();
 let detail=[],key='',timer,job=0,waiting=false,loading=false,canFetch=false;
 function trim(){
  if(recent.size<=96)return;
  const needed=new Set(detail.map(t=>t.url));
  for(const [url,t] of recent){
   if(recent.size<=96)break;
   if(needed.has(url)||t.busy)continue;
   t.img?.close?.();recent.delete(url);
  }
 }
 function pause(){
  job++;clearTimeout(timer);key='';detail=[];waiting=false;canFetch=false;
 }
 async function drain(){
  if(loading||signal.aborted)return;
  loading=true;
  try{
   while(waiting&&!signal.aborted){
    waiting=false;
    const stamp=job;
    const queue=detail.filter(t=>!fixed.has(t.url)&&!t.img);
    const worker=async()=>{
     while(queue.length&&stamp===job&&!signal.aborted){
      const t=queue.shift();
      t.busy=true;
      try{await one(t,canFetch&&navigator.onLine)}
      catch{/* Keep the underlying mosaic visible when detail is unavailable. */}
      finally{t.busy=false;refresh()}
     }
    };
    await Promise.all([worker(),worker()]);
    trim();
   }
  }finally{loading=false;refresh()}
 }
 function requestDetail(center,scale,w,h,angle,online){
  const plan=detailPlan(view,center,scale,w,h,angle,window.devicePixelRatio||1);
  const next=String(online)+plan.map(t=>t.url).sort().join('|');
  if(key===next)return;
  pause();key=next;canFetch=online;
  detail=plan.map(t=>{
   if(fixed.has(t.url))return fixed.get(t.url);
   const existing=recent.get(t.url)||t;
   recent.delete(t.url);recent.set(t.url,existing);return existing;
  });
  trim();
  if(!detail.length||detail.every(t=>t.img||fixed.has(t.url)))return;
  waiting=true;
  timer=setTimeout(()=>{timer=null;drain()},online?280:80);
 }
 function detailStatus(){
  if(!detail.length)return '';
  const n=detail.filter(t=>t.img).length,z=detail[0].z;
  const label='Спутник · Z'+z+' · ';
  if(n===detail.length)return label+(detail.every(t=>t.saved)?'этот участок сохранён':'детали загружены');
  if(waiting||loading||running)return label+'детализация '+n+' из '+detail.length;
  if(!canFetch||!navigator.onLine)return label+'доступные детали из памяти устройства';
  return label+'доступно '+n+' из '+detail.length+' · остальное в базовом разрешении';
 }
 window.addEventListener('online',()=>{key='';if(attempted&&tiles.some(t=>!t.saved))load();refresh()},{signal});
 signal.addEventListener('abort',()=>{
  pause();for(const t of [...tiles,...recent.values()]){t.img?.close?.();t.img=null}
  recent.clear();
 },{once:true});
 function draw(ctx,screen,scale,w,h,angle=0,center=[0,0],online=false){
  if(attempted)requestDetail(center,scale,w,h,angle,online);
  const active=detail.length?[...recent.values()].filter(t=>t.img&&t.z<=detail[0].z):[];
  // Never obscure the detailed offline strip with a lower zoom tile.
  const ordered=active.length?[...paintOrder,...active].sort((a,b)=>a.z-b.z):paintOrder;
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  const theta=-angle*Math.PI/180;
  let visible=0;
  for(const t of ordered){
   if(!t.img)continue;
   const [x,y]=screen([t.left,t.top]),size=t.span*scale;
   if(angle){
    const [cx,cy]=screen([t.left+t.span/2,t.top-t.span/2]);
    const radius=size*(Math.abs(Math.cos(theta))+Math.abs(Math.sin(theta)))/2;
    if(cx-radius>=w||cy-radius>=h||cx+radius<=0||cy+radius<=0)continue;
    ctx.save();ctx.translate(x,y);ctx.rotate(theta);
    // Overlap only the subpixel seam introduced by antialiasing.
    ctx.drawImage(t.img,-.35,-.35,size+.7,size+.7);ctx.restore();
    visible++;continue;
   }
   if(x>=w||y>=h||x+size<=0||y+size<=0)continue;
   const l=Math.round(x),r=Math.round(x+size),u=Math.round(y),d=Math.round(y+size);
   ctx.drawImage(t.img,l,u,r-l,d-u);visible++;
  }
  if(visible){ctx.fillStyle='rgba(5,19,31,.21)';ctx.fillRect(0,0,w,h)}
  return visible;
 }
 return {start,retry:load,draw,pause,detailStatus};
}

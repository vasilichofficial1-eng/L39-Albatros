// Non-commercial teaching background. Imagery © EOX IT Services GmbH,
// contains modified Copernicus Sentinel data 2024, CC BY-NC-SA 4.0.
// All requests refer to one fixed area. Neither track nor user position
// are used to choose tiles. This cache survives updates to the book reader.
import {fieldCenter,projection} from './aero-field.js';

const base='https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/';
const cacheKey='l39-background-eox-2024-v1';
export const credit=`<a href="https://maps.eox.at/" target="_blank" rel="noopener noreferrer">EOX::Maps</a> · <a href="https://cloudless.eox.at/" target="_blank" rel="noopener noreferrer">EOxCloudless</a> by <a href="https://eox.at/" target="_blank" rel="noopener noreferrer">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2024) · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a>`;
export function tilePlan(view=projection(fieldCenter)){
 const out=[], [a,b]=view.offset;
 function level(z,hx,hy){
  const n=2**z,span=view.world/n;
  for(let y=Math.floor(b*n-hy/span);y<=Math.floor(b*n+hy/span);y++){
   for(let x=Math.floor(a*n-hx/span);x<=Math.floor(a*n+hx/span);x++){
    const left=(x-a*n)*span,top=(b*n-y)*span;
    out.push({z,left,top,span,url:base+z+'/'+y+'/'+x+'.jpg',
     distance:Math.hypot(left+span/2,top-span/2)});
   }
  }
 }
 // Overview first, detailed central strip, then a continuous ±56 km area.
 level(9,143,96);
 level(13,7.8,3.8);
 level(11,56,56);
 return out;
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
 async function one(t){
  if(signal.aborted)return;
  let r=await cache?.match(t.url).catch(()=>null);
  if(r){
   try{t.img=await decode(r);t.saved=true}catch{await cache.delete(t.url).catch(()=>{})}
  }
  if(!t.img||!t.saved){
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
     if(!navigator.onLine&&!(await cache?.match(t.url)))continue;
     await one(t);
    }catch{/* Keep neighbouring and coarser imagery. Mark the pack incomplete. */}
    finally{if(!signal.aborted){refresh();status()}}
   }
  }
  try{await Promise.all(Array.from({length:5},worker))}finally{running=false;status()}
 }
 function start(){
  if(attempted)return;
  attempted=true;
  tiles.sort((a,b)=>a.z===b.z?a.distance-b.distance:({9:0,13:1,11:2})[a.z]-({9:0,13:1,11:2})[b.z]);
  load();
 }
 window.addEventListener('online',()=>{if(attempted&&tiles.some(t=>!t.saved))load()},{signal});
 signal.addEventListener('abort',()=>{for(const t of tiles){t.img?.close?.();t.img=null}},{once:true});
 function draw(ctx,screen,scale,w,h,angle=0){
  const theta=-angle*Math.PI/180;
  let visible=0;
  for(const t of paintOrder){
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
 return {start,retry:load,draw};
}

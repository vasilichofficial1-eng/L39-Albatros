import {outline,inOutline,polar,radial,norm} from './aero-geo.js';
import {makeField,projection,drawField,sameField,googleLink} from './aero-field.js';
import {satellite} from './aero-satellite.js';

const tau=Math.PI*2;
const d2=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const pointOf=list=>[0,1].map(k=>list.reduce((s,item)=>s+item[k],0)/list.length);
const degrees=v=>String(Math.round(norm(v))%360).padStart(3,'0')+'°';
export function chart(canvas,p,choose,measure,signal,report=()=>{},onMove=()=>{}){
 const ctx=canvas.getContext('2d'),origin=[0,0];
 const site=sameField(p.center);
 const view=site?projection(p.center):{
  toMap:ll=>project(p.center,ll),toLL:v=>geographic(p.center,v),fromRadial:v=>v,toRadial:v=>v,
  world:40075.017*Math.cos(p.center[0]*Math.PI/180)
 };
 const rows=site?makeField().map(r=>({...r,xy:view.toMap(r.point),
  axis:r.path.map(view.toMap),marks:r.beacons.map(m=>({...m,xy:view.toMap(m.coord)}))})):[];
 const shapes=p.zones.map(z=>{
  const vs=outline(z),polygon=vs.map(view.fromRadial),edges=[];
  for(let j=0;j<vs.length;j++){
   const v=vs[j],b=vs[(j+1)%vs.length],n=Math.max(1,Math.ceil(d2(v,b)));
   for(let k=0;k<n;k++)edges.push(view.fromRadial(v.map((a,i)=>a+(b[i]-a)*k/n)));
  }
  return {z,polygon,edges,mid:pointOf(polygon),places:(z.places||[]).map(t=>({...t,xy:view.toMap(t.coord)}))};
 });
 const radius=Math.max(...p.zones.map(z=>z.km[1]),...rows.map(r=>Math.hypot(...r.axis.at(-1))+.6));
 const pointers=new Map();
 let w=1,h=1,scale=1,base=1,center=origin,highlight=null,fix=null,track=[],pin=null,follow=false,fitMode='all';
 let drag=null,raf=0,marks=[],showImagery=!!rows.length,showGrid=false,showLine=true,active=-1;
 const rings=new Map(),rays=new Map();
 const spots=[...new Map(shapes.flatMap(s=>s.places).map(t=>[t.name,t])).values()];
 const screen=([x,y])=>[w/2+(x-center[0])*scale,h/2-(y-center[1])*scale];
 const world=([x,y])=>[(x-w/2)/scale+center[0],(h/2-y)/scale+center[1]];
 const render=()=>{if(!signal.aborted&&!raf)raf=requestAnimationFrame(paint)};
 const bg=rows.length?satellite(view,render,report,signal):null;
 function fit(mode){
  fitMode=mode;follow=false;center=origin;scale=base;
  if(mode==='field'&&rows.length){
   const pts=active<0?rows.flatMap(r=>[r.xy,r.marks[1].xy]):[rows[active].xy,rows[active].marks[1].xy];
   const left=pts.reduce((a,b)=>a[0]<b[0]?a:b),right=pts.reduce((a,b)=>a[0]>b[0]?a:b);
   center=mid(left,right);scale=Math.max(base,Math.min((w-76)/(right[0]-left[0]),(h-90)/1.65));
  }
  const sel=shapes.find(s=>s.z===highlight);
  if(mode==='one'&&sel){
   const pts=sel.polygon;
   const [x,y]=[0,1].map(k=>pts.map(pt=>pt[k]));
   const min=[Math.min(...x),Math.min(...y)],max=[Math.max(...x),Math.max(...y)];
   center=mid(min,max);
   scale=Math.min((w-76)/(max[0]-min[0]),(h-86)/(max[1]-min[1]),base*64);
   scale=Math.max(scale,base);
  }
  render();
 }
 function resize(){
  const box=canvas.getBoundingClientRect(),dpi=Math.min(3,window.devicePixelRatio||1);
  w=box.width;h=box.height;
  if(w<1||h<1)return;
  canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
  ctx.setTransform(dpi,0,0,dpi,0,0);
  const previous=base;
  base=Math.max(.001,Math.min(w-48,h-68)/(2*radius));
  if(fitMode)fit(fitMode);else {scale*=base/previous;render()}
 }
 const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
 signal.addEventListener('abort',()=>{ro.disconnect();cancelAnimationFrame(raf)});
 function line(points,color,width=1,dash=[],closed=false,fill=''){
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
 }
 function circle([x,y],r,color,fill,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,tau);
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(color){ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
 }
 function text(str,[x,y],color,size=11,weight=600,align='center'){
  ctx.font=weight+' '+size+'px Manrope,Arial,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.lineWidth=3.5;ctx.strokeStyle='#0b1725';ctx.strokeText(str,x,y);
  ctx.fillStyle=color;ctx.fillText(str,x,y);
 }
 function paint(){
  raf=0;marks=[];
  ctx.clearRect(0,0,w,h);ctx.lineJoin='round';ctx.lineCap='round';
  const o=screen(origin),[x,y]=o;
  const range=Math.hypot(w,h)/scale,step=10**Math.floor(Math.log10(80/scale));
  const grid=step*(step*scale<22?5:step*scale<45?2:1);
  const maxR=Math.hypot(...center)+range/2;
  const minR=Math.max(0,Math.hypot(...center)-range/2);
  const visible=showImagery&&bg?bg.draw(ctx,screen,scale,w,h):0;
  const onMap=visible>0;
  onMove(googleLink(view.toLL(center),Math.log2(view.world*scale/256)),onMap);
  if(showGrid||(!onMap&&showImagery)){
  for(let a=0;a<360;a+=15){
   const ray=a+':'+Math.ceil(maxR/100);
   if(!rays.has(ray)){
    if(rays.size>160)rays.clear();
    rays.set(ray,Array.from({length:33},(_,i)=>view.fromRadial(polar(a,Math.ceil(maxR/100)*100*i/32))));
   }
   line(rays.get(ray).map(screen),onMap?'#d7edff5c':a%90===0?'#375569':'#223849',1,a%90?[3,6]:[]);
  }
  for(let r=Math.max(grid,Math.ceil(minR/grid)*grid);r<=maxR;r+=grid){
   const id=r.toFixed(6);
   if(!rings.has(id)){
    if(rings.size>=40)rings.delete(rings.keys().next().value);
    rings.set(id,Array.from({length:181},(_,i)=>view.fromRadial(polar(2*i,r))));
   }
   line(rings.get(id).map(screen),onMap?'#deeeff77':'#284152');
   const label=+r.toFixed(3)+'';
   const pos=screen(view.fromRadial(polar(fitMode==='all'?315:0,r)));
   if(pos[0]>8&&pos[0]<w-45&&pos[1]>8&&pos[1]<h-8)text(label,[pos[0]+5,pos[1]],'#86a5b8',10,500,'left');
  }
  }
  if(fitMode==='all'&&!onMap&&(showGrid||showImagery)){
   for(let a=0;a<360;a+=5)line([screen(polar(a,radius+5/scale)),screen(polar(a,radius+(a%30===0?11:7)/scale))],'#4c758a');
   for(let a=0;a<360;a+=30){
    if(a%90&&w<460)continue;
    const pos=screen(polar(a,radius+19/scale));
    const cardinal=({0:'С',90:'В',180:'Ю',270:'З'})[a];
    text(cardinal||degrees(a),pos,cardinal?'#d9f0fa':'#8caabe',cardinal?13:11);
   }
  }else text('↑ С',[24,20],'#fff',13);
  for(const s of shapes){
   const focus=highlight===s.z,muted=highlight&&!focus;
   const color=focus?'#ffc27a':muted?'#81c9ce':'#68ffeb';
   const vs=s.polygon.map(screen);
   const edge=s.edges.map(screen);
   if(onMap)line(edge,'#092432c9',4,[],true);
   line(edge,color,focus?2.5:1.8,[],true,focus?'#ef9b3b23':muted?'#3c737812':'#22cabc22');
   if(s.z.approxCut){
    line([vs[2],vs[3]],'#0b1926',4);
    line([vs[2],vs[3]],'#ffbb66',2.5,[4,4]);
   }
   if(focus&&scale/base>1.35){
    for(const v of vs)circle(v,3.8,'#ffca87','#172536',2);
    const [a,b]=s.z.az, n=vs.length-1;
    for(const [pt,angle,side] of [[mid(vs[0],vs[1]),a,-1],[mid(vs[n],vs[n-1]),b,1]]){
     const t=angle*Math.PI/180;
     text(degrees(angle),[pt[0]+side*15*Math.cos(t),pt[1]+side*15*Math.sin(t)],'#ffcf91',12);
    }
   }
   const pos=screen(s.mid);
   if(focus&&fitMode==='one')continue;
   marks.push([pos,s.z]);
   circle(pos,w<490?12:15,color,focus?'#ffc27a':'#102334',1.3);
   ctx.font='700 '+(w<490?13:15)+'px Manrope,Arial,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=focus?'#1b1e21':color;
   ctx.fillText(s.z.id,...pos);
  }
  if(showLine&&rows.length)drawField(ctx,rows,screen,scale,w,h,text,line,circle,active);
  if((highlight&&scale/base>1.35)||(onMap&&scale>6)){
   const used=[];
   const places=highlight?shapes.find(s=>s.z===highlight).places:spots;
   for(const t of places){
    const [u,v]=screen(t.xy);
    if(u<3||v<4||u>w-3||v>h-4)continue;
    if(marks.some(([q])=>d2(q,[u,v])<23))continue;
    const right=u>w*.58,len=t.name.length*7.2;
    const x0=right?u-7-len:u+7;
    if(used.some(([tx,ty,tw])=>Math.abs(v-ty)<18&&x0<tx+tw+3&&x0+len>tx-3))continue;
    used.push([x0,v,len]);
    circle([u,v],2.8,'#e2f0fc','#465363');
    text(t.name,[right?u-7:u+7,v-4],'#fff',12,600,right?'right':'left');
   }
  }
  if(pin){
   const pt=screen(pin);
   line([o,pt],'#ffc37a',1.5,[5,5]);circle(pt,6,'#ffc37a','#16202c',2);
   circle(pt,2,null,'#ffc37a');
  }
  const full=!rows.length||!showLine||scale>95;
  circle(o,full?8:4,'#e8f6ff','#0a1c2c',1.5);circle(o,full?3:1.7,null,'#fff');
  if(full)line([[x-14,y],[x-6,y]],'#fff',1.5);
  if(full||scale<20)text('ЦЕНТР',[x,y+25],'#d9e5ef',10);
  for(let i=1;i<track.length;i++){
   if(track[i]&&track[i-1])line([screen(track[i-1]),screen(track[i])],'#73b8ff',2);
  }
  if(fix){
   const pos=screen(fix.xy);
   if(pos[0]<0||pos[1]<0||pos[0]>w||pos[1]>h)text('Позиция за пределами схемы',[w/2,h-19],'#ffcf91',12);
   else{
    circle(pos,Math.max(12,fix.accuracy*scale/1000),'#7cc0ff88','#208dff40');
    if(fix.course==null)circle(pos,6,'white','#278dff',2);
    else{
     ctx.save();ctx.translate(...pos);ctx.rotate(fix.course*tau/360);
     line([[0,-16],[9,10],[0,6],[-9,10]],'#fff',2,[],true,'#359fff');ctx.restore();
    }
   }
  }
  const bar=grid*scale;
  line([[14,h-19],[14,h-14],[14+bar,h-14],[14+bar,h-19]],'#bad1df',1.5);
  text(grid>=1?grid+' км':Math.round(grid*1000)+' м',[14,h-27],'#bed0de',11,600,'left');
 }
 function zoom(factor,at=[w/2,h/2]){
  const before=world(at);
  scale=Math.max(.85*base,Math.min(Math.max(64*base,500),scale*factor));
  const after=world(at);
  center=center.map((v,i)=>v+before[i]-after[i]);
  fitMode='';follow=false;render();
 }
 const xy=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),xy(e))},{passive:false,signal});
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,xy(e));drag=pointers.size===1?xy(e):null;
 },{signal});
 canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  const prev=[...pointers.values()],point=xy(e);
  pointers.set(e.pointerId,point);
  const curr=[...pointers.values()];
  if(drag&&d2(drag,point)<4)return;
  const from=drag|| (prev.length>1?mid(...prev):prev[0]),to=curr.length>1?mid(...curr):curr[0];
  if(curr.length>1)zoom(d2(...curr)/Math.max(1,d2(...prev)),from);
  drag=null;follow=false;fitMode='';
  center=[center[0]-(to[0]-from[0])/scale,center[1]+(to[1]-from[1])/scale];render();
 },{signal});
 canvas.addEventListener('pointerup',e=>{
  const tap=xy(e);
  if(drag&&d2(drag,tap)<5){
   const hit=marks.find(([q])=>d2(tap,q)<19)?.[1];
   const at=world(tap);
   const z=hit||shapes.find(s=>s.z!==highlight&&inOutline(at,s.edges))?.z;
   if(z)choose(z);
   else if(Math.hypot(...at)<=2000){
    pin=at;measure(radial(view.toRadial(at)),view.toLL(at));render();
   }
  }
  pointers.delete(e.pointerId);drag=null;
 },{signal});
 for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(pointers.delete(e.pointerId))drag=null},{signal});
 return {
  field:rows,start:()=>bg?.start(),retry:()=>bg?.retry(),
  layer(on){showImagery=on;if(on)bg?.start();render()},
  grid(on){showGrid=on;render()},
  axis(on){showLine=on;render()},
  focus(i){if(!rows.length)return;active=i;highlight=null;pin=null;showLine=true;fit('field')},
  select(z){active=-1;highlight=z;pin=null;fit(z?'one':'all')},
  clearPin(){pin=null;render()},
  zoom,fit,
  locate(){if(fix){fitMode='';follow=true;center=fix.xy;render()}},
  update(f,points){
   fix=f?{...f,xy:view.fromRadial(f.xy)}:null;
   track=points.map(pt=>pt?view.fromRadial(pt):null);
   if(follow&&fix)center=fix.xy;render();
  }
 };
}

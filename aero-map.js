import {axesFor,drawAxes,guardLine,airportLabel} from './aero-diversion.js';
import {alternates} from './aero-alternates.js';
import {prepareRoutes,drawRoutes,courseLabels,fromBeacon,routeLayers} from './aero-routes.js';
import {outline,inOutline,polar,radial,geographic,project,norm,limits} from './aero-geo.js';
import {makeField,projection,drawField,sameField,googleLink} from './aero-field.js';
import {satellite} from './aero-satellite.js';
import {townBoundaries} from './aero-boundaries.js';
import {landmarks} from './aero-landmarks.js';
import {overlay} from './aero-turns.js';
import {drawRing,drawTurns,drawChecks,turnLayout,selectTurns} from './aero-approaches.js';
import {placesFor,drawPlaces} from './aero-places.js';

import {camera,orientation,drawAircraft,drawNorth,panelBox} from './aero-aircraft.js';
import {annotate,zoneSides} from './aero-annotations.js';

import {drawDistrict,field} from './district.js';
const tau=Math.PI*2;
const d2=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const pointOf=list=>[0,1].map(k=>list.reduce((s,item)=>s+item[k],0)/list.length);
export function chart(canvas,p,choose,measure,signal,report=()=>{},onMove=()=>{},openTurn=()=>{}){
 const ctx=canvas.getContext('2d'),origin=[0,0];
 const site=sameField(p.center);
 const view=site?projection(p.center):{
  toMap:ll=>project(p.center,ll),toLL:v=>geographic(p.center,v),fromRadial:v=>v,toRadial:v=>v,
  world:40075.017*Math.cos(p.center[0]*Math.PI/180)
 };
 const rows=site?makeField().map(r=>({...r,xy:view.toMap(r.point),
  axis:r.path.map(view.toMap),marks:r.beacons.map(m=>({...m,xy:view.toMap(m.coord)}))})):[];
 const routes=site?overlay(view):{paths:[],ring:[],links:[]};
 const {paths:turns,ring}=routes;
 const overlays={towns:true,road:true,rail:true,river:true};
 let shown=selectTurns(routes),turnHits=[],checkHits=[],selectedCheck=null,town=null,freeView=true;
 const shapes=p.zones.map(z=>{
  const vs=outline(z,p.center),polygon=vs.map(view.fromRadial),edges=[];
  for(let j=0;j<vs.length;j++){
   const v=vs[j],b=vs[(j+1)%vs.length],n=Math.max(1,Math.ceil(d2(v,b)));
   for(let k=0;k<n;k++)edges.push(view.fromRadial(v.map((a,i)=>a+(b[i]-a)*k/n)));
  }
  return {z,polygon,edges,sides:zoneSides(z,vs),mid:z.target?view.fromRadial(polar(...z.target)):pointOf(polygon),places:(z.places||[]).map(t=>({...t,xy:view.toMap(t.coord)}))};
 });
 const extent=site?routeLayers(new Set(['sv','11'])).bounds.map(view.toMap):[];
 const bounds=[...extent,...shapes.flatMap(s=>s.polygon),...rows.map(r=>r.axis.at(-1)),origin];
 const [xx,yy]=[0,1].map(k=>bounds.map(pt=>pt[k]));
 const low=[Math.min(...xx),Math.min(...yy)],high=[Math.max(...xx),Math.max(...yy)];
 const home=mid(low,high);
 const pointers=new Map();
 let w=1,h=1,scale=1,base=1,center=origin,highlight=null,fix=null,track=[],pin=null,follow=false,fitMode='all';
 let district=null,courseMap=null,frozen=0,tickHits=[],selectedTick=null,pinFromBeacon=false;
 let archive=null,cursor=0;
 const projected=new WeakMap();
 function trackPoint(pt){
  if(!pt)return null;
  if(!projected.has(pt))projected.set(pt,view.fromRadial(pt));
  return projected.get(pt);
 }
 let drag=null,raf=0,marks=[],active=-1;
 let trackUp=true,notifyMode=()=>{},flightRect=null;
 const rings=new Map(),rays=new Map();
 const airports=site?alternates.map(a=>({a,xy:view.toMap(a.kta.coord)})):[];
 let openAirport=null,airportHits=[],selectedAirport=null,routeSource='',routeUI=()=>{};
 let airportAxes=[],lastState='',waitingFit=false;
 function routeFix(){
  if(!selectedAirport||!routeSource||archive||!fix)return null;
  if(routeSource==='demo')return fix.demo?fix:null;
  if(fix.demo||!Number.isFinite(fix.time)||Date.now()-fix.time>limits.age||
     !Number.isFinite(fix.accuracy)||fix.accuracy>limits.accuracy)return null;
  return fix;
 }
 function syncAirport(){
  const ready=!!routeFix();
  const state=[selectedAirport?.a.name,routeSource,ready,!!archive].join('/');
  if(state===lastState)return;
  lastState=state;
  routeUI(archive?null:selectedAirport?.a,routeSource,ready);
 }
 const spots=placesFor(view,shapes,site);
 const up=()=>frozen||orientation(fix,follow,trackUp);
 const world=point=>camera(w,h,center,scale,up()).world(point);
 const mode=()=>notifyMode({follow,trackUp,frozen,rotating:follow&&trackUp&&Number.isFinite(fix?.course)});
 const render=()=>{if(!signal.aborted&&!raf)raf=requestAnimationFrame(paint)};
 let imagery=null,features=null,borders=null;
 function updateCoverage(){
  if(imagery)report({...imagery,features,borders});
 }
 const bg=site?satellite(view,render,data=>{imagery=data;updateCoverage()},signal):null;
 const towns=site?townBoundaries(view,render,data=>{borders=data;updateCoverage()},signal):null;
 const terrain=site?landmarks(view,render,data=>{features=data;updateCoverage()},signal):null;
 function fit(mode){
  selectedTick=null;fitMode=mode;follow=false;frozen=0;center=home;scale=base;freeView=true;
  if(mode!=='town')town=null;
  if(mode==='direct'||mode==='alternate'){
   const f=mode==='direct'?routeFix():null;
   const pts=airportAxes.flatMap(s=>[s.path[0],s.path.at(-1)]);
   pts.push(selectedAirport.xy);
   if(f)pts.push(f.xy);
   const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]);
   if(f)center=[(Math.max(...xs)+Math.min(...xs))/2,(Math.max(...ys)+Math.min(...ys))/2];
   else center=selectedAirport.xy;
   const spans=[xs,ys].map((v,i)=>2*Math.max(1,...v.map(x=>Math.abs(center[i]-x))));
   scale=Math.min(Math.max(60,w-126)/spans[0],Math.max(60,h-150)/spans[1],50);
   freeView=mode!=='direct';
  }
  if(mode!=='direct')waitingFit=false;
  notifyMode({follow,trackUp,rotating:false});
  if(mode==='district'&&district){
   const pts=district.bounds.map(view.toMap);
   const [xs,ys]=[0,1].map(k=>pts.map(pt=>pt[k]));
   center=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];
   scale=Math.min(62,(w-88)/Math.max(1,Math.max(...xs)-Math.min(...xs)),(h-116)/Math.max(1,Math.max(...ys)-Math.min(...ys)));
  }
  if(mode==='archive'&&archive){
   const {lo,hi}=archive;
   center=mid(lo,hi);
   scale=Math.min((w-84)/Math.max(1,hi[0]-lo[0]),(h-112)/Math.max(1,hi[1]-lo[1]),220);
   freeView=false;
  }
  if(mode==='field'&&rows.length){
   const pts=active<0?rows.flatMap(r=>[r.xy,r.marks[1].xy]):[rows[active].xy,rows[active].marks[1].xy];
   const left=pts.reduce((a,b)=>a[0]<b[0]?a:b),right=pts.reduce((a,b)=>a[0]>b[0]?a:b);
   center=mid(left,right);scale=Math.max(base,Math.min((w-76)/(right[0]-left[0]),(h-90)/1.65));
  }
  if(mode==='town'&&town){
   center=town.xy;scale=Math.min(120,Math.max(40,w/8));
  }
  if(mode==='turns'&&shown.paths.length){
   const {focus,paths,links}=shown;
   const extent=t=>t.curve;
   const pts=focus?extent(focus):paths.flatMap(extent).concat(links.flatMap(l=>l.points));
   if(!focus)pts.push(...shown.checks180.map(m=>m.xy));
   const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]);
   const lo=[Math.min(...xs),Math.min(...ys)],hi=[Math.max(...xs),Math.max(...ys)];
   center=mid(lo,hi);
   scale=Math.max(base,Math.min((w-62)/(hi[0]-lo[0]),(h-90)/(hi[1]-lo[1])));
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
  const padX=w<540?52:Math.min(135,w*.17);
  const padY=Math.min(105,h*.28);
  base=Math.max(.001,Math.min((w-padX)/Math.max(1,high[0]-low[0]),(h-padY)/Math.max(1,high[1]-low[1])));
  if(fitMode)fit(fitMode);else {if(!follow&&!frozen)scale*=base/previous;render()}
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
 function trail(points,screen){
  const color='#c6ff61';
  let path=[];
  function stroke(){
   if(path.length===1)circle(path[0],3,'#061527',color,1.5);
   else if(path.length){
    line(path,'#081e19',6);
    line(path,color,3.2);
   }
   path=[];
  }
  for(const pt of points){
   if(!pt){stroke();continue}
   path.push(screen(pt));
  }
  stroke();
 }
 function paint(){
  raf=0;marks=[];syncAirport();
  ctx.clearRect(0,0,w,h);ctx.lineJoin='round';ctx.lineCap='round';
  const angle=up(),{screen}=camera(w,h,center,scale,angle);
  const o=screen(origin),[x,y]=o;
  const range=Math.hypot(w,h)/scale,step=10**Math.floor(Math.log10(80/scale));
  const grid=step*(step*scale<22?5:step*scale<45?2:1);
  const maxR=Math.hypot(...center)+range/2;
  const minR=Math.max(0,Math.hypot(...center)-range/2);
  const visible=bg?bg.draw(ctx,screen,scale,w,h,angle,center,freeView&&!archive):0;
  const onMap=visible>0;
  onMove(googleLink(view.toLL(center),Math.log2(view.world*scale/256)),onMap,bg?.detailStatus?.()||'');
  for(let a=0;a<360;a+=15){
   const ray=a+':'+Math.ceil(maxR/100);
   if(!rays.has(ray)){
    if(rays.size>160)rays.clear();
    rays.set(ray,Array.from({length:33},(_,i)=>view.fromRadial(polar(a,Math.ceil(maxR/100)*100*i/32))));
   }
   line(rays.get(ray).map(screen),onMap?'#d7edff52':a%90===0?'#375569':'#223849',1,a%90?[3,6]:[]);
  }
  for(let r=Math.max(grid,Math.ceil(minR/grid)*grid);r<=maxR;r+=grid){
   const id=r.toFixed(6);
   if(!rings.has(id)){
    if(rings.size>=40)rings.delete(rings.keys().next().value);
    rings.set(id,Array.from({length:181},(_,i)=>view.fromRadial(polar(2*i,r))));
   }
   line(rings.get(id).map(screen),onMap?'#deeeff5e':'#284152');
   const label=+r.toFixed(3)+'';
   const pos=screen(view.fromRadial(polar(fitMode==='all'?315:0,r)));
   if(pos[0]>8&&pos[0]<w-45&&pos[1]>8&&pos[1]<h-8)text(label,[pos[0]+5,pos[1]],'#86a5b8',10,500,'left');
  }
  if(overlays.towns)towns?.draw(ctx,screen,scale,w,h);
  terrain?.draw(ctx,screen,scale,w,h,overlays);
  const reserved=[];
  if(site)drawRing(ring,screen,scale,w,h,line,text,reserved);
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
   if(!s.z.radius&&focus&&scale/base>1.35)for(const v of vs)circle(v,3.8,'#ffca87','#172536',2);
  }
  const plan=site&&shown.paths.length?turnLayout(shown,screen,scale,w,h):null;
  const full=!rows.length||scale>95;
  const toCenter=shown.links.some(l=>l.to===0);
  if(toCenter)reserved.push([x-23,y+17,46,16]);
  if(rows.length)drawField(ctx,rows,screen,scale,w,h,text,line,circle,active,reserved,plan?.keepClear);
  turnHits=plan?drawTurns(plan,w,h,line,circle,text,reserved):[];
  if(pin){
   const pt=screen(pin);
   line([pinFromBeacon?screen(view.toMap(field.rsbn)):o,pt],'#ffc37a',1.5,[5,5]);circle(pt,6,'#ffc37a','#16202c',2);
   circle(pt,2,null,'#ffc37a');
  }
  circle(o,full?8:4,'#e8f6ff','#0a1c2c',1.5);circle(o,full?3:1.7,null,'#fff');
  if(full)line([[x-14,y],[x-6,y]],'#fff',1.5);
  text(site?'КТА':'ЦЕНТР',[x,y+25],'#d9e5ef',10);
  const aircraft=fix&&!archive?screen(fix.xy):null;
  const visibleFix=aircraft&&aircraft[0]>=0&&aircraft[1]>=0&&aircraft[0]<=w&&aircraft[1]<=h;
  if(rows.length&&scale<19)reserved.push([x-18,y-7,36,14]);
  const destination=archive?null:selectedAirport;
  const live=routeFix();
  if(destination){
   reserved.push([0,0,52,54],[w-60,h-110,60,110],[0,h-40,120,40]);
   for(const axis of airportAxes)guardLine(screen(axis.path[0]),screen(axis.path.at(-1)),w,h,reserved);
  }
  if(live){
   const segment=[screen(live.xy),screen(destination.xy)];
   guardLine(...segment,w,h,reserved);
   line(segment,'#041728',6);line(segment,'#6bfce0',3);
  }
  flightRect=null;
  if(visibleFix){
   const [u,v]=aircraft;
   flightRect=panelBox(fix,aircraft,w,h,shapes.map(s=>screen(s.mid)));
   if(live){
    // Put the data panel on the clear side of the line, including near screen edges.
    const [left,top,bw,bh]=flightRect;
    const cx=Math.max(4,Math.min(w-bw-4,u-bw/2));
    const candidates=[[left,top],[u+29,top],[u-29-bw,top],[cx,v+32],[cx,v-32-bh]];
    const clear=candidates.find(([a,b])=>a>=4&&b>=4&&a+bw<w&&b+bh<h&&
     !reserved.some(([x,y,r,d])=>a<x+r&&a+bw>x&&b<y+d&&b+bh>y));
    if(clear)flightRect=[...clear,bw,bh];
   }
   reserved.push([u-25,v-25,50,50],flightRect);
  }
  reserved.push([x-20,y+16,40,18]);
  if(scale>19)for(const row of rows)for(const pt of [row,...row.marks]){
   const [a,b]=screen(pt.xy);reserved.push([a-30,b-48,60,96]);
  }
  if(town){
   const [a,b]=screen(town.xy);reserved.push([a-7,b-7,14,14]);
  }
  if(archive)for(const pt of [archive.points[0],archive.points.at(-1),archive.points[cursor]]){
   const [u,v]=screen(pt);reserved.push([u-34,v-32,68,64]);
  }
  if(site&&scale>19){
   const [u,v]=screen(view.toMap(field.rsbn));
   circle([u,v],3.5,'#ffcf83','#06192a',2);
   text('РСБН',[u-12,v-22],'#ffcf83',11);
   reserved.push([u-35,v-32,46,19]);
  }
  airportHits=[];
  if(openAirport)for(const {a,xy} of destination?[destination,...airports.filter(item=>item!==destination)]:airports){
   if(destination&&a!==destination.a&&d2(xy,destination.xy)*scale<34)continue;
   const pt=screen(xy),[u,v]=pt;
   if(u<0||u>w||v<0||v>h)continue;
   const color=a===destination?.a?'#ffcd79':'#d4f1ff';
   circle(pt,8,color,'#081725',2);
   line([[u-4,v],[u+4,v]],color,2);
   line([[u,v-4],[u,v+4]],color,2);
   const width=Math.ceil(a.name.length*8.5+14);
   const [cx,cy]=airportLabel(pt,width,w,h,reserved);
   const rect=[cx-width/2,cy-10,width,20];
   const draw=!airportHits.some(t=>t.rect&&Math.abs(t.rect[1]-rect[1])<21&&Math.abs(t.pos[0]-u)<width);
   if(draw){text(a.name,[cx,cy],color,13,750);reserved.push(rect)}
   reserved.push([u-12,v-12,24,24]);
   airportHits.push({a,pos:pt,rect:draw?rect:null});
  }
  if(destination){
   drawAxes(airportAxes,screen,w,h,line,text,reserved);
   // Preserve the target above the runway even where the sheet lists KTA at a threshold.
   const pt=screen(destination.xy);
   circle(pt,7,'#ffcd79','#081725',2);circle(pt,2,null,'#ffcd79');
  }
  checkHits=plan?.checks.length?drawChecks(plan,w,h,line,text,reserved,selectedCheck):[];
  if(checkHits.length)reserved.push(...plan.keepClear);
  const courses=courseMap?courseLabels(courseMap,screen,w,h,reserved):[];
  const labels=annotate(ctx,destination&&scale<1.6&&!highlight?[]:shapes,screen,w,h,highlight,reserved,circle,text,courseMap,courses);
  marks=labels.marks;
  let blocked=labels.taken;
  tickHits=[];
  if(courseMap){
   const layer=drawRoutes(ctx,courseMap,screen,w,h,scale,true,flightRect,visibleFix?aircraft:null,blocked,selectedTick,courses);
   tickHits=layer.marks;blocked=layer.taken;
  }
  const check=checkHits.find(hit=>hit.mark===selectedCheck);
  if(check){
   const [u,v]=check.pt,px=Math.max(84,Math.min(w-84,u)),py=v>62?v-37:v+37;
   const box=[px-81,py-13,162,26];
   line([check.pt,[px,py]],'#ffe174',1.5);
   ctx.fillStyle='#061725';ctx.beginPath();ctx.roundRect(...box,6);ctx.fill();
   text('РСБН  А '+selectedCheck.az+'° · Д '+selectedCheck.km+' км',[px,py],'#ffe174',12);
   blocked.push(box);
  }
  if(district)drawDistrict(ctx,district,ll=>screen(view.toMap(ll)),w,h,true);
  if(overlays.towns)drawPlaces(ctx,spots,town,screen,scale,w,h,blocked.concat(plan?.keepClear||[]),circle,text);
  if(archive){
   const start=screen(archive.points[0]),end=screen(archive.points.at(-1));
   trail(archive.path,screen);
   for(const [q,name,color,dy] of [[start,'СТАРТ','#96ffcf',-19],[end,'ФИНИШ','#ffcd87',19]]){
    circle(q,5,'#051426',color,2);
    text(name,[q[0],q[1]+dy],color,11,800);
   }
   const point=screen(archive.points[cursor]);
   circle(point,9,'#071a2d','#347343',3);
   circle(point,7,'#fff',null,2);
   circle(point,2.5,null,'#fff');
  }else{
   trail(track,screen);
   if(visibleFix)drawAircraft(ctx,fix,aircraft,angle,w,h,scale,flightRect);
   else if(fix)text('Самолёт за краем карты',[w/2,h-44],'#ffcf91',12);
  }
  drawNorth(ctx,angle);
  const bar=grid*scale;
  line([[14,h-19],[14,h-14],[14+bar,h-14],[14+bar,h-19]],'#bad1df',1.5);
  text(grid>=1?grid+' км':Math.round(grid*1000)+' м',[14,h-27],'#bed0de',11,600,'left');
 }
 function boundedZoom(value){
  const min=selectedAirport?Math.min(.85*base,Math.min(w,h)/2400):.85*base;
  return Math.max(min,Math.min(Math.max(64*base,500),value));
 }
 function zoom(factor,at=[w/2,h/2]){
  if(follow)at=[w/2,h/2];
  const before=world(at);
  scale=boundedZoom(scale*factor);
  const after=world(at);
  center=center.map((v,i)=>v+before[i]-after[i]);
  fitMode='';render();
 }
 let twist=0,rotating=false,mouseRotate=false,pairStart=null;
 const angleOf=([a,b])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
 function rotate(degrees){
  frozen=norm(up()-degrees);
  follow=false;fitMode='';waitingFit=false;mode();render();
 }
 const xy=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),xy(e))},{passive:false,signal});
 function begin(points,shift=false){
  pairStart=points.length===2?points:null;
  mouseRotate=points.length===1&&shift;
  drag=points.length===1&&!mouseRotate?points[0]:null;
  twist=0;rotating=false;
 }
 function move(prev,curr){
  if(!curr.length||prev.length!==curr.length)return;
  if(drag&&d2(drag,curr[0])<4)return;
  let from=drag||(prev.length>1?mid(...prev):prev[0]);
  const to=curr.length>1?mid(...curr):curr[0];
  if(curr.length===1&&d2(from,to)===0)return;
  if(mouseRotate&&curr.length===1){rotate((to[0]-from[0])*.5);return}
  if(curr.length>1){
   if(curr.length!==2)return;
   const span=d2(...prev),next=d2(...curr);
   if(span<8||next<8)return;
   twist+=norm(angleOf(curr)-angleOf(prev)+180)-180;
   // Ignore small angular jitter during a pinch. A deliberate twist releases follow.
   if(follow&&pairStart){
    // A parallel drag moves the map. A pinch around the aircraft keeps follow.
    const delta=curr.map((pt,i)=>pt.map((v,k)=>v-pairStart[i][k]));
    if(Math.min(...delta.map(p=>Math.hypot(...p)))>=6&&
       delta[0][0]*delta[1][0]+delta[0][1]*delta[1][1]>0){
     from=mid(...pairStart);frozen=up();follow=false;mode();
    }
   }
   const anchor=world(from);
   if(!rotating&&Math.abs(twist)>=3)rotating=true;
   if(rotating){rotate(twist);twist=0}
   if(follow){zoom(next/span);return}
   scale=boundedZoom(scale*next/span);
   const after=world(to);
   center=center.map((v,i)=>v+anchor[i]-after[i]);
   fitMode='';waitingFit=false;render();return;
  }
  drag=null;waitingFit=false;
  if(follow){
   // Freeze the orientation under the finger so the first move never jumps.
   frozen=up();follow=false;mode();
  }
  fitMode='';
  const a=world(from),b=world(to);
  center=[center[0]+a[0]-b[0],center[1]+a[1]-b[1]];render();
 }
 function tapMap(tap){
  const over=r=>r&&tap[0]>=r[0]&&tap[0]<=r[0]+r[2]&&tap[1]>=r[1]&&tap[1]<=r[1]+r[3];
  if(!over(flightRect)){
   const airport=airportHits.filter(t=>d2(tap,t.pos)<15).sort((a,b)=>d2(tap,a.pos)-d2(tap,b.pos))[0]||airportHits.find(t=>over(t.rect));
   if(airport){
    openAirport(airport.a);return;
   }
   const start=turnHits.filter(t=>d2(tap,t.pos)<11).sort((a,b)=>d2(tap,a.pos)-d2(tap,b.pos))[0];
   const check=checkHits.find(c=>over(c.rect))||checkHits.filter(c=>d2(tap,c.pt)<10)
    .sort((a,b)=>d2(tap,a.pt)-d2(tap,b.pt))[0];
   if(check&&(!start||over(check.rect)||d2(tap,check.pt)<d2(tap,start.pos))){
    selectedCheck=selectedCheck===check.mark?null:check.mark;
    selectedTick=null;render();return;
   }
   if(selectedCheck){selectedCheck=null;render();return}
   const tick=tickHits.find(m=>over(m.rect))||tickHits.filter(m=>d2(tap,m.hit)<11).sort((a,b)=>d2(tap,a.hit)-d2(tap,b.hit))[0];
   if(tick){
    selectedTick=selectedTick===tick.tick?null:tick.tick;
    render();return;
   }
   if(selectedTick){selectedTick=null;render();return}
   const hit=(marks.find(m=>over(m.rect))||marks.find(m=>!m.edge&&d2(tap,m.pos)<12))?.z;
   const at=world(tap);
   const z=hit||shapes.find(s=>s.z!==highlight&&inOutline(at,s.edges))?.z;
   if(!follow&&start)openTurn(shown.groups,start.id);
   else if(z&&!follow&&!district)choose(z);
   else if(Math.hypot(...at)<=2000){
    pin=at;pinFromBeacon=!!courseMap;const ll=view.toLL(at);measure(pinFromBeacon?fromBeacon(ll):radial(view.toRadial(at)),ll,pinFromBeacon);render();
   }
  }
 }
 // Include the release position. A short flick can end before a move is delivered.
 function finish(prev,point,button=null){
  if(prev.length!==1)return;
  move(prev,[point]);
  const tapped=!!drag;
  drag=null;
  if(tapped){
   if(button)button.click();
   else tapMap(point);
  }
 }

 // Native touch events provide both fingers in one frame. Once touchstart fires,
 // ignore the duplicate pointer stream, including capture loss on mobile Safari.
 const surface=canvas.parentElement||canvas;
 let touches=[],touchButton=null;
 function resetGesture(){
  touches=[];touchButton=null;pointers.clear();begin([]);
 }
 const readTouches=e=>Array.from(e.touches).filter(t=>!t.target||surface.contains(t.target))
  .sort((a,b)=>a.identifier-b.identifier).map(xy);
 const localTouch={passive:false,signal};
 surface.addEventListener('touchstart',e=>{
  if(e.cancelable)e.preventDefault();
  pointers.clear();
  touches=readTouches(e);
  touchButton=touches.length===1?e.target.closest?.('button'):null;
  begin(touches);
 },localTouch);
 surface.addEventListener('touchmove',e=>{
  if(!touches.length)return;
  if(e.cancelable)e.preventDefault();
  const next=readTouches(e);
  move(touches,next);touches=next;
 },localTouch);
 surface.addEventListener('touchend',e=>{
  if(!touches.length)return;
  if(e.cancelable)e.preventDefault();
  const prev=touches,button=touchButton;
  touches=readTouches(e);touchButton=null;
  if(!touches.length&&prev.length===1&&e.changedTouches.length===1)
   finish(prev,xy(e.changedTouches[0]),button);
  // A remaining finger can continue panning but must never trigger a tap.
  drag=null;twist=0;rotating=false;
 },localTouch);
 surface.addEventListener('touchcancel',resetGesture,{signal});
 window.addEventListener('blur',resetGesture,{signal});
 window.addEventListener('pagehide',resetGesture,{signal});
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||touches.length)return;
  pointers.set(e.pointerId,xy(e));
  begin([...pointers.values()],e.shiftKey);
  try{canvas.setPointerCapture(e.pointerId)}catch{/* An ended contact can lose capture. */}
 },{signal});
 canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  const prev=[...pointers.values()];
  pointers.set(e.pointerId,xy(e));
  move(prev,[...pointers.values()]);
 },{signal});
 canvas.addEventListener('pointerup',e=>{
  if(!pointers.has(e.pointerId))return;
  const prev=[...pointers.values()];
  pointers.delete(e.pointerId);
  finish(prev,xy(e));drag=null;
 },{signal});
 for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{
  if(pointers.delete(e.pointerId))drag=null;
 },{signal});
 return {
  turns,spots,
  overlay(key,on){overlays[key]=on;render()},
  approach(groups,id){
   shown=selectTurns(routes,groups,id);turnHits=[];checkHits=[];selectedCheck=null;
   if(!shown.paths.length||follow||archive){
    if(fitMode==='turns')fitMode='';
    render();return;
   }
   active=-1;highlight=null;pin=null;fit('turns');return true;
  },
  onAlternate(fn,ui=()=>{}){openAirport=fn;routeUI=ui;lastState='';syncAirport();render()},
  alternate(a,source=''){
   selectedAirport=airports.find(item=>item.a===a)||null;
   routeSource=selectedAirport?source:'';
   airportAxes=selectedAirport?axesFor(a,view.toMap):[];
   waitingFit=!!source&&!routeFix();
   syncAirport();
   if(selectedAirport){
    highlight=null;pin=null;active=-1;
    fit(source?'direct':'alternate');
   }else fit('all');
  },
  frameAirport(){if(selectedAirport)fit('alternate')},
  north(){rotate(up())},
  place(item){town=item;overlays.towns=true;active=-1;highlight=null;pin=null;fit('town')},
  field:rows,start(){towns?.load();terrain?.load();bg?.start()},retry(){towns?.load();terrain?.load();bg?.retry()},
  routes(s){
   courseMap=s?prepareRoutes(s,view.toMap):null;
   tickHits=[];selectedTick=null;render();
   return courseMap;
  },
  focus(i){if(!rows.length)return;active=i;highlight=null;pin=null;fit('field')},
  district(s){
   if(s.tab===0){this.routes(s);return}
   district=s;active=-1;highlight=null;pin=null;fit('district');
  },
  select(z){selectedTick=null;district=null;active=-1;highlight=z;pin=null;fit(z?'one':'all')},
  clearPin(){pin=null;render()},
  history(points){
   archive=null;pin=null;if(points?.length){district=null;selectedTick=null}
   if(!points?.length){if(fitMode==='archive')fitMode='';render();return}
   const path=[],lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
   const coords=points.map(p=>{
    const xy=view.toMap([p.lat,p.lon]);
    for(const i of [0,1]){lo[i]=Math.min(lo[i],xy[i]);hi[i]=Math.max(hi[i],xy[i])}
    if(p.gap)path.push(null);
    path.push(xy);return xy;
   });
   archive={points:coords,path,lo,hi};cursor=coords.length-1;
   active=-1;highlight=null;fit('archive');
  },
  seek(index){
   if(!archive?.points[index])return;
   cursor=index;
   const p=archive.points[index],[u,v]=camera(w,h,center,scale,up()).screen(p);
   if(u<16||u>w-16||v<16||v>h-16){center=p;fitMode=''}
   render();
  },
  zoom,fit,
  onMode(fn){notifyMode=fn;mode()},
  lock(on,rotate=trackUp){
   follow=on;frozen=0;trackUp=rotate;
   if(follow){fitMode='';freeView=false;if(fix)center=fix.xy}
   mode();render();
  },
  update(f,points){
   fix=f?{...f,xy:view.fromRadial(f.xy)}:null;
   track=points.map(trackPoint);
   if(waitingFit&&fitMode==='direct'&&routeFix()){
    waitingFit=false;fit('direct');
   }
   if(follow&&fix)center=fix.xy;
   syncAirport();mode();render();
  }
 };
}

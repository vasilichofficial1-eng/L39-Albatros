import {direct} from './aero-field.js';
import {alternates} from './aero-alternates.js';

// A published inbound true course belongs to its own threshold. The two
// Kotelnikovo sheets share a runway but specify different reference points.
export function axesFor(a,toMap=ll=>ll){
 const axes=[];
 for(const side of a.sides){
  let source=side;
  if(!side.threshold&&a.name.startsWith('Котельниково ')){
   source=alternates.find(f=>f!==a&&f.name.startsWith('Котельниково '))?.sides
    .find(s=>s.course===side.course&&s.threshold);
  }
  if(!source?.threshold)continue;
  const {course,circuit,threshold}=source;
  const path=Array.from({length:26},(_,km)=>toMap(direct(threshold.coord,(course+180)%360,km*1000)));
  axes.push({course,circuit,path});
 }
 return axes;
}

const ink='#071623',gold='#ffd07e';
const move=([x,y],dx,dy,n)=>[x+dx*n,y+dy*n];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const circuitLabel=c=>c==='левый/правый'?'Круг Л / П':c?'Круг '+c:'Круг —';
export const courseLabel=c=>c.toFixed(1).replace('.',',')+'°';

// Small obstacles prevent captions from covering a long line, even at high zoom.
export function guardLine([x,y],[u,v],w,h,reserved){
 const dx=u-x,dy=v-y;
 let lo=0,hi=1;
 for(const [a,d,max] of [[x,dx,w],[y,dy,h]]){
  if(!d){if(a<0||a>max)return;continue}
  const p=-a/d,q=(max-a)/d;
  lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q));
 }
 if(hi<lo)return;
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)*(hi-lo)/10));
 for(let j=0;j<=n;j++){
  const t=lo+(hi-lo)*j/n;
  reserved.push([x+t*dx-4,y+t*dy-4,8,8]);
 }
}
export function airportLabel([u,v],width,w,h,obstacles){
 for(const [a,b] of [[0,-24],[0,24],[1,0],[-1,0],[.8,-28],[-.8,-28],[.8,28],[-.8,28],[0,-46],[0,46]]){
  const x=clamp(u+a*(width/2+13),width/2+1,w-width/2-1),y=clamp(v+b,11,h-11);
  if(!obstacles.some(([l,t,r,d])=>l<x+width/2&&l+r>x-width/2&&t<y+10&&t+d>y-10))return [x,y];
 }
 return [clamp(u,width/2,w-width/2),v<32?v+22:v-22];
}

export function drawAxes(axes,screen,w,h,line,text,reserved){
 const paths=axes.map(s=>s.path.map(screen));
 if(paths.length===2){
  const strip=paths.map(path=>path[0]);
  line(strip,ink,8);line(strip,'#fff',4);
 }
 for(const [i,{course,circuit}] of axes.entries()){
  const path=paths[i],start=path[0],end=path.at(-1);
  const length=Math.hypot(end[0]-start[0],end[1]-start[1])||1;
  const dx=(start[0]-end[0])/length,dy=(start[1]-end[1])/length;
  const across=(pt,n)=>move(pt,-dy,dx,n);
  const tick=(pt,n)=>[across(pt,-n),across(pt,n)];
  const visible=([x,y])=>x>=1&&y>=1&&x<w-1&&y<h-1;
  line(path,ink,5);line(path,gold,2.4);
  for(const k of [0,25]){
   const bar=tick(path[k],k?5:7);
   line(bar,ink,4);line(bar,k?gold:'white',2.2);
  }
  if(length<15)continue;
  // The arrow points from the outer end of the published course to the threshold.
  const visiblePoints=path.slice(1).filter(visible);
  if(!visiblePoints.length)continue;
  const anchor=visiblePoints[Math.floor(visiblePoints.length*.58)];
  const r=clamp(length*.13,3,7),tail=move(anchor,dx,dy,-r);
  const arrow=[across(tail,r*.78),move(anchor,dx,dy,r*.5),across(tail,-r*.78)];
  line(arrow,ink,5);line(arrow,gold,2.5);
  const detail=length>=50;
  const parts=detail?[courseLabel(course),circuitLabel(circuit)]:[courseLabel(course)];
  const bw=detail?86:52,bh=detail?34:18;
  search:for(const pt of [anchor,visiblePoints.at(-1),visiblePoints[0],...visiblePoints]){
   for(const sign of [-1,1,-1.6,1.6,-2.1,2.1]){
    const [u,v]=across(pt,sign*(10+Math.abs(dy)*bw/2+Math.abs(dx)*bh/2));
    const x=clamp(u,bw/2+2,w-bw/2-2),y=clamp(v,bh/2+2,h-bh/2-2);
    const rect=[x-bw/2,y-bh/2,bw,bh];
    if(reserved.some(([l,t,b,d])=>l<x+bw/2&&l+b>x-bw/2&&t<y+bh/2&&t+d>y-bh/2))continue;
    text(parts[0],[x,y-(detail?7:0)],gold,13,800);
    if(detail)text(parts[1],[x,y+8],'#f4f9ff',11,600);
    reserved.push(rect);break search;
   }
  }
 }
}

export const destinationBar=`<div class="an-destination" hidden>
 <button type="button" class="an-dest-name" aria-label="Открыть карточку запасного"><b></b><small></small></button>
 <button type="button" class="an-dest-focus">Ось</button>
 <button type="button" class="an-dest-route">Маршрут</button>
 <button type="button" class="an-dest-close" aria-label="Убрать запасной и маршрут">×</button>
</div>`;
export function bindDestination(stage,map,show,choose){
 const bar=stage.querySelector('.an-destination'),hint=stage.querySelector('.an-route-hint');
 const get=sel=>bar.querySelector(sel);
 const route=get('.an-dest-route'),focus=get('.an-dest-focus'),name=get('.an-dest-name');
 let selected;
 name.onclick=()=>show(selected);
 focus.onclick=()=>map.frameAirport();
 route.onclick=()=>choose(selected,true);
 get('.an-dest-close').onclick=()=>choose(null);
 return (a,kind,ready)=>{
  selected=a;bar.hidden=!a;hint.hidden=!!a;
  if(!a)return;
  get('b').textContent=a.name;
  get('small').textContent=kind&&!ready?(kind==='demo'?'Демо остановлено':'Нет точной позиции'):
   (kind==='demo'?'ДЕМО · ':'')+a.sides.map(s=>courseLabel(s.course)).join(' / ');
  route.textContent=kind&&ready?'Весь путь':'Маршрут';
  route.setAttribute('aria-label',kind&&ready?'Показать весь маршрут':'Маршрут');
  focus.title='Ось ВПП · 25 км от каждого порога';
 };
}

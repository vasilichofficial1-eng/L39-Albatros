import {field,selection} from './district.js';
import {WGS84} from './lib/geodesic-2.2.js';
import {bearing} from './aero-aircraft.js';
import {norm} from './aero-geo.js';

const colors={21:'#ffd075',23:'#ffa3ec',11:'#9dccff',12:'#9dccff'},ink='#081725';
export const routeBar=`<div class="an-routes" role="group" aria-label="Основные маршруты">
 <button type="button" data-pair="sv" aria-pressed="false">МРШ СВ <span><b style="color:${colors[21]}">21</b><b style="color:${colors[23]}">23</b></span></button>
 <button type="button" data-pair="11" aria-pressed="false">МРШ 11</button>
 <button type="button" data-pair="12" aria-pressed="false">МРШ 12</button>
 <button type="button" data-alternates aria-haspopup="dialog">Запасные</button>
 </div><div class="an-route-hint">ИПУ · Засечки через 5 км пути · А и Д от РСБН</div>`;

export function quickRoutes(key,side=0){
 if(key==='sv'){
  const routes=[21,23].map(id=>selection(0,id,side));
  return {tab:0,routes,bounds:routes.flatMap(r=>r.bounds)};
 }
 const route=selection(0,Number(key),side);
 if(route.id===12){
  // The target belongs to the source table but is not a turn on the common line.
  route.targets=route.list.filter(p=>p.name==='Аэродром');
  route.list=route.list.filter(p=>!route.targets.includes(p));
 }
 return route;
}
export function routeLayers(keys){
 const routes=keys.has('sv')?quickRoutes('sv').routes:[];
 const mv=[...keys].reverse().find(k=>k==='11'||k==='12');
 if(mv)routes.push(quickRoutes(mv));
 return routes.length?{routes,bounds:routes.flatMap(r=>r.bounds)}:null;
}
export function bindRoutes(stage,map){
 const buttons=[...stage.querySelectorAll('[data-pair]')],keys=new Set();
 for(const button of buttons)button.onclick=()=>{
  const key=button.dataset.pair;
  if(!keys.delete(key)){
   if(key!=='sv'){keys.delete('11');keys.delete('12')}
   keys.add(key);
  }
  for(const b of buttons)b.setAttribute('aria-pressed',String(keys.has(b.dataset.pair)));
  map.routes(routeLayers(keys));
 };
}
export function fromBeacon(coord){
 const g=WGS84.Inverse(...field.rsbn,...coord);
 return {az:norm(g.azi1),km:g.s12/1000};
}
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clip=(x,l,h)=>Math.max(l,Math.min(x,h));

// The continuous distance along each route starts at its first published fix.
// The first leg of 21/23 is shared, with a single set of five-kilometre marks.
const stepM=5000;
function addLeg(edge,prev,node,route,color,flown,toMap){
 const g=WGS84.Inverse(...prev.coord,...node.coord);
 if(edge.line){
  edge.color='#fff3ce';
  for(const tick of edge.ticks){tick.ids.push(route.id);tick.color=edge.color}
  return flown+g.s12;
 }
 edge.color=color;
 edge.trueAz=norm(g.azi1);
 // The study label for this leg is explicitly specified as 37° (computed 37.8°).
 edge.ipu=([21,23].includes(route.id)&&flown===0)?37:Math.round(edge.trueAz)%360;
 const n=Math.max(2,Math.ceil(g.s12/750));
 function at(m){
  const pt=WGS84.Direct(...prev.coord,g.azi1,m);
  return [pt.lat2,pt.lon2];
 }
 edge.line=Array.from({length:n+1},(_,i)=>toMap(at(i*g.s12/n)));
 const end=flown+g.s12;
 for(let m=(Math.floor(flown/stepM)+1)*stepM;m<=end;m+=stepM){
  const along=m-flown,coord=at(along);
  const i=Math.min(n-1,Math.floor(along/g.s12*n));
  edge.ticks.push({coord,xy:toMap(coord),...fromBeacon(coord),along,pathKm:m/1000,ids:[route.id],
   color,tangent:edge.line.slice(i,i+2)});
 }
 return end;
}
export function prepareRoutes(s,toMap){
 const routes=s.routes||[s],nodes=new Map(),edges=new Map();
 for(const route of routes){
  const color=colors[route.id]||colors[21];
  let prev,flown=0;
  for(const p of route.list.concat(route.targets||[])){
   const key=p.coord.join(',');
   if(!nodes.has(key))nodes.set(key,{name:p.name,coord:p.coord,xy:toMap(p.coord),...fromBeacon(p.coord),entries:[]});
   const node=nodes.get(key);
   node.entries.push({id:route.id,color});
   if(route.targets?.includes(p)){node.target=true;node.entries[0].color='#ffcb84';continue}
   if(prev){
    const pair=prev.coord.join(',')+'/'+key;
    if(!edges.has(pair))edges.set(pair,{ticks:[]});
    flown=addLeg(edges.get(pair),prev,node,route,color,flown,toMap);
   }
   prev=node;
  }
 }
 return {origin:toMap(field.rsbn),nodes:[...nodes.values()],edges:[...edges.values()]};
}

export function tickLabel(t){
 return ['А≈'+bearing(2*Math.round(t.az/2)),'Д≈'+5*Math.round(t.km/5)+' км'];
}
const decimal=v=>v.toFixed(1).replace('.',',');
export function tickDetails(t){
 return ['№'+t.ids.join('/')+' · '+t.pathKm+' км от ИПМ',
  'РСБН  А '+decimal(Math.round(t.az*10)%3600/10)+'° · Д '+decimal(t.km)+' км'];
}
const overlap=(p,q,gap=0)=>p[0]<q[0]+q[2]+gap&&p[0]+p[2]+gap>q[0]&&p[1]<q[1]+q[3]+gap&&p[1]+p[3]+gap>q[1];
const inside=([x,y],w,h)=>x>=0&&y>=0&&x<=w&&y<=h;
const boxAt=([x,y],r)=>[x-r,y-r,2*r,2*r];
const posText=p=>'А '+bearing(p.az)+' · Д '+Math.round(p.km)+' км';
const caption=p=>[[p.name,'#f3f8ff'],[posText(p),'#b2eaff']];

// Keep information boxes clear of the actual fixes, the aircraft and the map buttons.
function position(point,width,height,w,h,taken,paths){
 const [x,y]=point;
 let best=Infinity,box;
 function check(left,top){
  const l=Math.round(clip(left,4,w-width-4)),t=Math.round(clip(top,5,h-height-5));
  const dx=x-l-width/2,dy=y-t-height/2;
  if(dx*dx+dy*dy>=best*best)return;
  for(let i=0;i<taken.length;i++){
   const r=taken[i];
   if(t<r[1]+r[3]+3&&t+height+3>r[1]&&l<r[0]+r[2]+3&&l+width+3>r[0])return;
  }
  let score=Math.sqrt(dx*dx+dy*dy);
  for(const [px,py] of paths)if(l<px&&px<l+width&&t<py&&py<t+height)score+=14;
  if(score<best){box=[l,t,width,height];best=score}
 }
 for(let d=0;d<Math.max(w,h);d+=14){
  for(const [a,b] of [[0,-1],[0,1],[1,0],[-1,0],[-1,-1],[1,-1],[1,1],[-1,1]]){
   check(x-width/2+a*(width/2+14+d),y-height/2+b*(height/2+14+d));
  }
  if(best<d+35)break;
 }
 if(best>90){
  // Use free strips along the edges of existing captions on small screens.
  for(const [l,t,b,d] of taken){
   for(const u of [4,w-width-4,l,l+b-width,x-width/2]){
    check(u,t-height-4);check(u,t+d+4);
   }
  }
 }
 return box;
}

// Reserve space for true track angles before placing the denser zone boundary labels.
export function courseLabels(model,screen,w,h,blocked=[]){
 const courses=[],paths=[],taken=blocked.concat([[0,0,50,54],[0,h-40,120,40],[w-60,h-110,60,110]]);
 for(const node of model.nodes)taken.push(boxAt(screen(node.xy),6));
 const lines=model.edges.map(leg=>leg.line.map(screen));
 for(const line of lines)for(const p of line)if(inside(p,w,h))paths.push(p);
 for(const [index,leg] of model.edges.entries()){
  const line=lines[index],first=line[0],last=line.at(-1),d=length(first,last)||1;
  const dx=(last[0]-first[0])/d,dy=(last[1]-first[1])/d,color=leg.color;
  if(d>=20){
   // Anchor each course near departure, with a compact fallback on small screens.
   const value=leg.ipu+'°';
   const compact=w<540||d<110;
   search:for(const label of compact?[value]:['ИПУ '+value,value]){
    const bw=label.length*7+6,bh=17;
    for(const offset of [7,15,23])for(const f of [.23,.32,.16,.41,.5,.61,.72,.84]){
     const [a,b]=line[Math.round(f*(line.length-1))];
     if(!inside([a,b],w,h))continue;
     for(const side of [-1,1]){
      const off=side*(offset+Math.abs(dy)*bw/2+Math.abs(dx)*bh/2);
      const u=a-dy*off,v=b+dx*off,rect=[u-bw/2,v-bh/2,bw,bh];
      if(u<bw/2+2||u>w-bw/2-2||v<bh/2+2||v>h-bh/2-2||taken.some(r=>overlap(rect,r,1)))continue;
      if(paths.some(p=>overlap(boxAt(p,2),rect)))continue;
      courses.push({rect,label,u,v,color});taken.push(rect);
      break search;
     }
    }
   }
  }
 }
 return courses;
}

export function drawRoutes(ctx,model,screen,w,h,scale,labels,flightRect,aircraft,blocked=[],selected=null,planned=null){
 ctx.save();
 ctx.lineJoin='round';ctx.lineCap='round';ctx.textAlign='center';ctx.textBaseline='middle';ctx.setLineDash([]);
 const path=(pts,c,size)=>{
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.strokeStyle=c;ctx.lineWidth=size;ctx.stroke();
 };
 const text=(s,x,y,color,size,max=180)=>{
  ctx.font='700 '+size+'px Arial,sans-serif';ctx.fillStyle=color;ctx.fillText(s,x,y,max);
 };
 const plate=([x,y,b,d],c)=>{
  ctx.beginPath();ctx.roundRect(x+.5,y+.5,b-1,d-1,6);
  ctx.fillStyle='#061725f2';ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=1;ctx.stroke();
 };
 const origin=screen(model.origin);
 const nodes=model.nodes.map(p=>({...p,pt:screen(p.xy)})).filter(p=>inside(p.pt,w,h));
 const taken=[...blocked,[0,0,50,54],[0,h-40,120,40],[w-60,h-110,60,110]];
 if(flightRect)taken.push(flightRect,[w-151,0,151,42]);
 if(aircraft)taken.push(boxAt(aircraft,25));
 for(const node of nodes)taken.push(boxAt(node.pt,9));
 const samples=[],ticks=[];
 const courses=labels?(planned||courseLabels(model,screen,w,h,taken)):[];
 for(const c of courses)taken.push(c.rect);
 for(const leg of model.edges){
  const line=leg.line.map(screen),first=line[0],last=line.at(-1),d=length(first,last)||1;
  const dx=(last[0]-first[0])/d,dy=(last[1]-first[1])/d;
  const color=leg.color;
  path(line,ink,6);path(line,color,3);
  if(d>=26){
   const [x,y]=line[Math.round((line.length-1)*.57)];
   const head=[[x-5*dx-dy*5,y-5*dy+dx*5],[x+3*dx,y+3*dy],[x-5*dx+dy*5,y-5*dy-dx*5]];
   path(head,ink,5);path(head,color,2.4);
  }
  for(const p of line)if(inside(p,w,h)&&(!samples.length||length(samples.at(-1),p)>7))samples.push(p);
  for(const t of leg.ticks){
   const pt=screen(t.xy);
   if(!inside(pt,w,h))continue;
   const [a,b]=t.tangent.map(screen),dist=length(a,b)||1;
   const normal=[(a[1]-b[1])/dist,(b[0]-a[0])/dist];
   ticks.push({tick:t,pt,normal,hit:pt});
  }
 }
 if(inside(origin,w,h)&&!blocked.length){
  const [x,y]=origin;
  ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();
  ctx.strokeStyle='#e2f5ff';ctx.lineWidth=1.6;ctx.stroke();
  text('РСБН',x,y+15,'white',10);
  taken.push([x-19,y-7,38,29]);
 }
 const small=w<510||h<420,font=small?10.5:12,row=small?13:15;
 // Tile arrivals cause redraws without changing any screen positions.
 const layoutKey=[w,h,scale,...origin,...taken.flat(),...nodes.flatMap(p=>p.pt),...(flightRect||[]),...(aircraft||[])].join(',');
 const cards=labels&&model.layoutKey===layoutKey?model.cards:[];
 if(labels&&model.layoutKey!==layoutKey){
  ctx.font='700 '+font+'px Arial,sans-serif';
  const items=nodes.map(p=>{
   const rows=caption(p);
   const width=Math.min(w<340?117:small?140:194,Math.ceil(Math.max(...rows.map(([t])=>ctx.measureText(t).width)))+14);
   return {p,rows,width};
  });
  // Try different priorities for crowded fixes and keep the shortest clear leaders.
  const orders=[a=>-a.p.entries.length,a=>a.p.pt[0],a=>-a.p.pt[0],a=>a.p.pt[1],a=>-a.p.pt[1],
   a=>Math.abs(a.p.pt[0]-w/2),a=>-Math.abs(a.p.pt[0]-w/2),a=>Math.abs(a.p.pt[1]-h/2)];
  let best=Infinity;
  for(const order of orders.slice(0,blocked.length&&items.length>9?2:orders.length)){
   const avoid=taken.slice(),candidate=[];
   let score=0;
   for(const {p,rows,width} of items.slice().sort((a,b)=>order(a)-order(b))){
    let rect=position(p.pt,width,row*rows.length+6,w,h,avoid,samples);
    if(!rect){rect=position(p.pt,100,rows.length*12+5,w,h,avoid,samples);score+=40}
    if(!rect){score+=10000;continue}
    const [l,t,b,d]=rect,[x,y]=p.pt,dx=clip(x,l+4,l+b-4)-x,dy=clip(y,t+4,t+d-4)-y;
    score+=Math.hypot(dx,dy)**1.15;
    for(const [u,v] of samples)if(l<u&&u<l+b&&t<v&&v<t+d)score+=25;
    avoid.push(rect);candidate.push({p,rows,rect,dx,dy});
   }
   for(const {p,rect,dx,dy} of candidate){
    for(let i=1;i<12;i++){
     const [x,y]=p.pt,u=x+dx*i/12,v=y+dy*i/12;
     if(candidate.some(c=>c.rect!==rect&&overlap(boxAt([u,v],1),c.rect)))score+=40;
    }
   }
   if(score<best){best=score;cards.splice(0,cards.length,...candidate)}
   if(best<items.length*45)break;
  }
  model.layoutKey=layoutKey;model.cards=cards;
 }
 for(const {p,rect,dx,dy} of cards){
  taken.push(rect);
  for(let i=1;i<12;i++)taken.push(boxAt([p.pt[0]+dx*i/12,p.pt[1]+dy*i/12],1));
 }
 const marks=[];
 for(const item of ticks){
  const {tick:t,pt:[x,y],normal:[nx,ny]}=item;
  const r=scale<5?3:6;
  const mark=[[x-nx*r,y-ny*r],[x+nx*r,y+ny*r]];
  path(mark,ink,3.8);path(mark,t.color,2);
  marks.push(item);
 }
 const occupied=taken.slice();
 for(const {hit} of marks)occupied.push(boxAt(hit,3));
 for(const item of marks){
  if(!labels||scale<8)break;
  const {tick:t,pt:[x,y],normal:[nx,ny]}=item;
  const bw=54,bh=29;
  const sides=[1,-1];
  for(const [side,along] of sides.flatMap(s=>[0,14,-14,26,-26].map(a=>[s,a]))){
   const off=side*(11+Math.abs(nx)*bw/2+Math.abs(ny)*bh/2);
   const u=x+nx*off+ny*along,v=y+ny*off-nx*along,rect=[u-bw/2,v-bh/2,bw,bh];
   if(u<bw/2||u>w-bw/2||v<bh/2||v>h-bh/2||occupied.some(r=>overlap(rect,r,2)))continue;
   if(samples.some(p=>overlap(boxAt(p,2),rect)))continue;
   const dest=[clip(x,rect[0],rect[0]+bw),clip(y,rect[1],rect[1]+bh)];
   path([item.hit,dest],ink,2.6);path([item.hit,dest],t.color,1);
   occupied.push(rect);taken.push(rect);item.rect=rect;plate(rect,t.color);
   tickLabel(t).forEach((value,i)=>text(value,u,v+(i?6:-6),i?'#ddfff1':'#c6ebff',10,bw-5));
   break;
  }
 }
 for(const {p,rect:[l,t,width,d]} of cards){
  const [x,y]=p.pt,link=[p.pt,[clip(x,l+4,l+width-4),clip(y,t+4,t+d-4)]];
  // Do not run a long leader across the numbers on a zone boundary.
  const [a,b]=link;
  const n=Math.max(1,Math.ceil(length(a,b)/4));
  let part=[];
  for(let k=0;k<=n;k++){
   const q=[x+(b[0]-x)*k/n,y+(b[1]-y)*k/n];
   const covered=blocked.some(r=>overlap(boxAt(q,1),r))||courses.some(c=>overlap(boxAt(q,1),c.rect));
   if(!covered)part.push(q);
   if(covered||k===n){
    if(part.length>1){path(part,ink,3);path(part,p.entries[0].color,1.3)}
    part=[];
   }
  }
 }
 for(const {rect,label,u,v,color} of courses){
  ctx.fillStyle=ink;ctx.beginPath();ctx.roundRect(...rect,4);ctx.fill();
  text(label,u,v,color,12,rect[2]-3);
 }
 for(const {p,rows,rect} of cards){
  const [l,t,b,d]=rect,dy=(d-6)/rows.length;
  plate(rect,p.entries.length>1?'#c2d5e2':p.entries[0].color);
  rows.forEach(([str,c],i)=>text(str,l+b/2,t+3+(i+.5)*dy,c,font,b-8));
 }
 for(const p of nodes){
  const [x,y]=p.pt;
  if(p.target){
   const diamond=[[x,y-4],[x+4,y],[x,y+4],[x-4,y],[x,y-4]];
   path(diamond,ink,4);path(diamond,'#ffcb84',1.8);
   continue;
  }
  ctx.beginPath();ctx.arc(x,y,4.5,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();
  ctx.strokeStyle=p.entries.length>1?'white':p.entries[0].color;ctx.lineWidth=2;ctx.stroke();
 }
 if(selected){
  const hit=marks.find(m=>m.tick===selected);
  if(hit){
   const [x,y]=hit.hit,bw=210,bh=48;
   const rightLimit=x>w-68&&y>h-148?w-bw-65:w-bw-4;
   const l=clip(x-bw/2,4,rightLimit),top=y>95?y-68:y+20;
   const rect=[l,top,bw,bh],color=selected.color;
   path([[x,y],[clip(x,l+6,l+bw-6),top+(y>top?bh:0)]],color,2);
   ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
   plate(rect,color);
   tickDetails(selected).forEach((value,i)=>text(value,l+bw/2,top+14+i*20,i?'white':color,12,bw-8));
   taken.push(rect);
  }
 }
 ctx.restore();
 return {cards,marks,taken,courses};
}

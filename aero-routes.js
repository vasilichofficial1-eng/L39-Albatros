import {field,selection} from './district.js';
import {WGS84} from './lib/geodesic-2.2.js';
import {bearing} from './aero-aircraft.js';
import {norm} from './aero-geo.js';

const groups={sv:{name:'МРШ СВ',ids:[21,23]},mv:{name:'МРШ МВ',ids:[11,12]}};
const colors=['#ffd075','#ffa3ec'],ink='#081725',azInk='#86d9ff',kmInk='#7fffc1';
export const routeBar=`<div class="an-routes" role="group" aria-label="Основные маршруты">
 ${Object.entries(groups).map(([key,{name,ids}])=>`<button type="button" data-pair="${key}" aria-pressed="false" aria-label="${name}">${name} <span>${ids.map((n,i)=>'<b style="color:'+colors[i]+'">'+n+'</b>').join(' ')}</span></button>`).join('')}
 <button type="button" data-variant aria-label="Вариант таблицы 090°. Сменить направление">090°</button>
 </div><div class="an-route-hint" hidden></div>`;

export function quickRoutes(key,side){
 const g=groups[key];
 if(!g)return selection(0,Number(key),side);
 const routes=g.ids.map(id=>selection(0,id,side));
 return {tab:0,pair:key,side,title:g.name,routes,bounds:routes.flatMap(r=>r.bounds)};
}
export function fromBeacon(coord){
 const g=WGS84.Inverse(...field.rsbn,...coord);
 return {az:norm(g.azi1),km:g.s12/1000};
}
const diff=(a,b)=>norm(b-a+180)-180;
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clip=(x,l,h)=>Math.max(l,Math.min(x,h));

// Locate crossings along each geodesic, unwrapping true bearings at north.
// Rounded values only go to labels, never back into point coordinates.
function legData(start,end,toMap){
 const g=WGS84.Inverse(...start,...end);
 const n=Math.max(2,Math.ceil(g.s12/750)),line=[],ticks=[];
 function at(t){
  const p=WGS84.Direct(...start,g.azi1,g.s12*t);
  const ll=[p.lat2,p.lon2];
  return {xy:toMap(ll),...fromBeacon(ll)};
 }
 let a=at(0);line.push(a.xy);
 for(let i=1;i<=n;i++){
  const b=at(i/n);line.push(b.xy);
  for(const [key,step] of [['az',10],['km',5]]){
   const u=a[key],v=key==='az'?u+diff(u,b.az):b.km;
   if(key==='az'&&Math.min(a.km,b.km)<.75)continue;
   for(let x=Math.floor(Math.min(u,v)/step)*step+step;x<=Math.max(u,v);x+=step){
    let lo=(i-1)/n,hi=i/n;
    for(let k=0;k<12;k++){
     const mid=(lo+hi)/2,p=at(mid),value=key==='az'?u+diff(u,p.az):p.km;
     if((value<x)===(v>u))lo=mid;else hi=mid;
    }
    const p=at((lo+hi)/2);
    ticks.push({...p,key,major:x%(2*step)===0,tangent:[a.xy,b.xy]});
   }
  }
  a=b;
 }
 return {line,ticks};
}
export function prepareRoutes(s,toMap){
 const routes=s.routes||[s],nodes=new Map(),edges=new Map();
 routes.forEach((route,k)=>{
  const color=colors[k];
  let prev;
  route.list.forEach(p=>{
   const key=p.coord.join(',');
   if(!nodes.has(key))nodes.set(key,{name:p.name,coord:p.coord,xy:toMap(p.coord),...fromBeacon(p.coord),entries:[]});
   const node=nodes.get(key);
   node.entries.push({id:route.id,color,n:p.n,role:p.role,mpu:p.mpu});
   if(prev){
    const pair=[prev.coord.join(','),key].sort().join('/');
    if(!edges.has(pair))edges.set(pair,{...legData(prev.coord,node.coord,toMap),from:prev,lanes:[]});
    const edge=edges.get(pair);
    edge.lanes.push({color,reverse:edge.from!==prev});
   }
   prev=node;
  });
 });
 return {origin:toMap(field.rsbn),nodes:[...nodes.values()],edges:[...edges.values()],dual:routes.length>1};
}

const overlap=([x,y,w,h],[l,t,a,b],gap=0)=>x<l+a+gap&&x+w+gap>l&&y<t+b+gap&&y+h+gap>t;
const inside=([x,y],w,h)=>x>=0&&y>=0&&x<=w&&y<=h;
const boxAt=([x,y],r)=>[x-r,y-r,2*r,2*r];
const posText=p=>'А '+bearing(p.az)+' · Д '+Math.round(p.km)+' км';
const mpuText=e=>'МПУ '+bearing(e.mpu);
function caption(p,dual){
 const entries=p.entries;
 const title=entries.length>1?p.name:(dual?'№'+entries[0].id+' ':'')+p.name;
 const rows=[[title,'#f3f8ff'],[posText(p),'#b2eaff']];
 if(entries.length===1)rows.push([entries[0].role+' · '+mpuText(entries[0]),entries[0].color]);
 else for(const e of entries)rows.push(['№'+e.id+' '+e.role+' · '+mpuText(e),e.color]);
 return rows;
}

// Keep information boxes clear of the actual fixes, the aircraft and the map buttons.
function position(point,width,height,w,h,taken,paths){
 const [x,y]=point;
 let best=Infinity,box;
 function check(left,top){
  const l=Math.round(clip(left,4,w-width-4)),t=Math.round(clip(top,5,h-height-5));
  const rect=[l,t,width,height];
  if(taken.some(r=>overlap(rect,r,3)))return;
  let score=Math.hypot(x-l-width/2,y-t-height/2);
  if(score>=best)return;
  for(const [px,py] of paths)if(l<px&&px<l+width&&t<py&&py<t+height)score+=14;
  if(score<best){box=rect;best=score}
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

export function drawRoutes(ctx,model,screen,w,h,scale,labels,flightRect,aircraft){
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
 const taken=[[0,0,50,54],[0,h-40,120,40],[w-60,h-110,60,110]];
 if(flightRect)taken.push(flightRect,[w-151,0,151,42]);
 if(aircraft)taken.push(boxAt(aircraft,25));
 for(const node of nodes)taken.push(boxAt(node.pt,9));
 const samples=[],ticks=[];
 for(const leg of model.edges){
  const line=leg.line.map(screen),first=line[0],last=line.at(-1),d=length(first,last)||1;
  const dx=(last[0]-first[0])/d,dy=(last[1]-first[1])/d;
  const shift=([x,y],s)=>[x-dy*s,y+dx*s];
  const multi=leg.lanes.length>1;
  path(line,ink,multi?9:6);
  leg.lanes.forEach(({color,reverse},i)=>{
   const offset=multi?(i?2:-2):0;
   path(line.map(p=>shift(p,offset)),color,multi?2.6:3);
   if(d<26)return;
   const at=clip(Math.round((line.length-1)*(multi?(i ? .68 : .32):.5)),0,line.length-1);
   const [x,y]=shift(line[at],offset),f=reverse?-1:1;
   const head=[[x-5*dx*f-dy*5,y-5*dy*f+dx*5],[x+3*dx*f,y+3*dy*f],[x-5*dx*f+dy*5,y-5*dy*f-dx*5]];
   path(head,ink,5);path(head,color,2.4);
  });
  for(const p of line)if(inside(p,w,h)&&(!samples.length||length(samples.at(-1),p)>7))samples.push(p);
  for(const t of leg.ticks){
   const pt=screen(t.xy);
   if(!inside(pt,w,h)||length(pt,first)<13||length(pt,last)<13)continue;
   const [a,b]=t.tangent.map(screen),dist=length(a,b)||1;
   ticks.push({...t,pt,normal:[(a[1]-b[1])/dist,(b[0]-a[0])/dist]});
  }
 }
 if(inside(origin,w,h)){
  const [x,y]=origin;
  ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();
  ctx.strokeStyle='#e2f5ff';ctx.lineWidth=1.6;ctx.stroke();
  text('РСБН',x,y+15,'white',10);
  taken.push([x-19,y-7,38,29]);
 }
 const small=w<510||h<420,font=small?10.5:12,row=small?13:15;
 // Tile arrivals cause redraws without changing any screen positions.
 const layoutKey=[w,h,scale,...origin,...nodes.flatMap(p=>p.pt),...(flightRect||[]),...(aircraft||[])].join(',');
 const cards=labels&&model.layoutKey===layoutKey?model.cards:[];
 if(labels&&model.layoutKey!==layoutKey){
  ctx.font='700 '+font+'px Arial,sans-serif';
  const items=nodes.map(p=>{
   const rows=caption(p,model.dual);
   const width=Math.min(w<340?117:small?140:194,Math.ceil(Math.max(...rows.map(([t])=>ctx.measureText(t).width)))+14);
   return {p,rows,width};
  });
  // Try different priorities for crowded fixes and keep the shortest clear leaders.
  const orders=[a=>-a.p.entries.length,a=>a.p.pt[0],a=>-a.p.pt[0],a=>a.p.pt[1],a=>-a.p.pt[1],
   a=>Math.abs(a.p.pt[0]-w/2),a=>-Math.abs(a.p.pt[0]-w/2),a=>Math.abs(a.p.pt[1]-h/2)];
  let best=Infinity;
  for(const order of orders){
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
 for(const t of ticks.sort((a,b)=>Number(b.major)-Number(a.major))){
  if(marks.some(v=>length(v,t.pt)<(scale<6?15:9)))continue;
  if(taken.some(r=>overlap(boxAt(t.pt,3),r)))continue;
  marks.push(t.pt);
  const [x,y]=t.pt,[nx,ny]=t.normal,color=t.key==='az'?azInk:kmInk;
  const tick=[[x-nx*6,y-ny*6],[x+nx*6,y+ny*6]];
  path(tick,ink,3.8);path(tick,color,2);
  if(!labels)continue;
  const label=t.key==='az'?'А '+bearing(t.az):'Д '+Math.round(t.km);
  const bw=t.key==='az'?43:33;
  for(const sign of [1,-1]){
   const off=sign*(17+Math.abs(nx)*bw*.35);
   const u=x+nx*off,v=y+ny*off,rect=[u-bw/2,v-8,bw,16];
   if(u<bw/2||u>w-bw/2||v<9||v>h-9||taken.some(r=>overlap(rect,r,2)))continue;
   if(samples.some(p=>overlap(boxAt(p,2),rect)))continue;
   taken.push(rect);plate(rect,color+'80');text(label,u,v,color,10);break;
  }
 }
 for(const {p,rect:[l,t,b,d]} of cards){
  const [x,y]=p.pt,link=[p.pt,[clip(x,l+4,l+b-4),clip(y,t+4,t+d-4)]];
  path(link,ink,3);path(link,p.entries[0].color,1.3);
 }
 for(const {p,rows,rect} of cards){
  const [l,t,b,d]=rect,dy=(d-6)/rows.length;
  plate(rect,p.entries.length>1?'#c2d5e2':p.entries[0].color);
  rows.forEach(([str,c],i)=>text(str,l+b/2,t+3+(i+.5)*dy,c,font,b-8));
 }
 for(const p of nodes){
  const [x,y]=p.pt;
  ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();
  ctx.strokeStyle=p.entries.length>1?'white':p.entries[0].color;ctx.lineWidth=2;ctx.stroke();
  text(p.entries.length>1?'•':String(p.entries[0].n),x,y,'white',11);
 }
 ctx.restore();
 return {cards,marks};
}

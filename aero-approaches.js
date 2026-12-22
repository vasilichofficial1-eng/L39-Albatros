import {speed} from './aero-turns.js';
import {bearing} from './aero-aircraft.js';

export const turnGroups=[
 {key:'double',name:'2×180',ids:[3,4]},
 {key:'system',name:'Система',ids:[1,2]}
];
export const groupFor=id=>turnGroups.find(g=>g.ids.includes(id));

// Use the same paths for framing, drawing, label placement and hit testing.
export function selectTurns({paths,links,checks180=[]},group=null,id=null){
 const groups=Array.isArray(group)?group:group?[group]:[];
 const include=n=>groups.some(g=>g.ids.includes(n));
 const visible=paths.filter(t=>include(t.id));
 return {groups,checks180:include(3)?checks180:[],paths:visible,focus:visible.find(t=>t.id===id),expanded:true,
  links:links.filter(l=>include(l.from)&&(l.to===0||include(l.to)))};
}

const km=n=>(n/1000).toFixed(3).replace('.',',')+' км';
const side=t=>t.sign===-1?'влево':'вправо';
const course=t=>t.side===0?'090°':'270°';
const direction=n=>n.toFixed(2).padStart(6,'0').replace('.',',')+'°';
const input=t=>`А ${bearing(t.az)} · ${t.km} км · вход ${bearing(t.heading)} · ${side(t)}`;

export const toolsBar=`<div class="an-turn-focus" hidden>
 <div class="an-turn-choice" role="group" aria-label="Схемы заходов и разворотов">
  ${turnGroups.map(g=>`<button type="button" data-scheme="${g.key}" aria-pressed="false" aria-label="${g.name}" aria-describedby="pair-${g.key}">
   ${g.name}<small id="pair-${g.key}">${g.ids.map(n=>'Т'+n).join(' · ')}</small>
  </button>`).join('')}
 </div>
 <div class="an-turn-info" hidden></div>
</div>`;

export function turnCard(turns){
 if(!turns.length)return '';
 return `<section class="an-list an-approaches" hidden>
  <div class="an-flex"><h2>Заходы и развороты</h2><span>${speed} км/ч</span></div>
  <div class="an-turn-list">
   ${turnGroups.map(g=>`<div data-scheme-info="${g.key}"><h3>${g.name}</h3>
   ${turns.filter(t=>g.ids.includes(t.id)).map(t=>`<div class="an-turn-row">
    <b>Т${t.id}</b><span>${input(t)}<small>На ${course(t)} · R ${km(t.turn.radius)}</small></span>
   </div>`).join('')}${g.key==='double'?'<p class="an-note">Засечки ПК 90° / 270° даны от РСБН. Нажмите на метку, чтобы увидеть азимут и дальность.</p>':''}</div>`).join('')}
  </div>
  <p class="an-note">Т1–Т4 касаются оси ВПП. Расчёт для штиля, без учёта ввода и вывода из крена.</p>
  <p class="an-warn">Только для наземного разбора. Не использовать для выполнения захода.</p>
 </section>`;
}

export function bindApproaches(root,map,open){
 if(!map.turns.length)return ()=>{};
 const get=k=>root.querySelector('[data-overlay="'+k+'"]');
 root.querySelector('.an-turn-focus').hidden=false;
 const info=root.querySelector('.an-turn-info');
 const state=(b,on)=>b.setAttribute('aria-pressed',String(on));
 const isOn=b=>b.getAttribute('aria-pressed')==='true';
 const buttons=[...root.querySelectorAll('[data-scheme]')];
 const cards=[...root.querySelectorAll('[data-scheme-info]')];
 const panel=root.querySelector('.an-approaches');
 function update(groups=[],id=null){
  const active=new Set(groups.map(g=>g.key));
  for(const b of buttons)state(b,active.has(b.dataset.scheme));
  panel.hidden=!active.size;
  for(const card of cards)card.hidden=!active.has(card.dataset.schemeInfo);
  const t=map.turns.find(t=>t.id===id);
  info.hidden=!t;
  info.textContent=t?input(t)+' · R '+km(t.turn.radius)+' · касательная '+direction(t.target):'';
 }
 for(const b of buttons){
  b.onclick=()=>{
   const groups=turnGroups.filter(g=>{
    const button=buttons.find(btn=>btn.dataset.scheme===g.key);
    return button===b?!isOn(button):isOn(button);
   });
   open(groups);
  };
 }
 update();
 const towns=get('towns');
 towns.onclick=()=>{
  const on=!isOn(towns);
  state(towns,on);map.overlay('towns',on);
 };
 return update;
}

const accent='#ffaddd';
function arrow(path,at,color,line){
 const a=path[at-1],b=path[at],c=path[at+1];
 const t=Math.atan2(c[1]-a[1],c[0]-a[0]);
 const wing=sign=>[b[0]-8*Math.cos(t+sign*.54),b[1]-8*Math.sin(t+sign*.54)];
 for(const [ink,size] of [['#1a1523',4.8],[color,2.4]])line([wing(-1),b,wing(1)],ink,size);
}
export function drawRing(ring,screen,scale,w,h,line,text,reserved){
 const pts=ring.map(screen);
 line(pts,'#092432c9',4,[],true);
 line(pts,'#68ffeb',1.8,[],true);

 for(const n of [0,180,320,140,50,230]){
  const [x,y]=pts[n];
  if(x<35||x>w-35||y<19||y>h-19)continue;
  text('15 км',[x,y],'#86ffec',12,750);
  reserved.push([x-22,y-9,44,18]);break;
 }
}
// Plan the visible segments once so map labels can avoid the same geometry
// that will be drawn. Avoid reserving an entire diagonal's bounding box.
export function turnLayout({paths,links,expanded,focus,checks180=[]},screen,scale,w,h){
 const detail=expanded||scale>5;
 const visible=paths.map(t=>({
  ...t,points:t.curve.map(screen),leg:t===focus?t.finalLine.map(screen):null
 }));
 const legs=links.map(t=>t.points.map(screen));
 const keepClear=[];
 function reserve(points){
  let [x,y]=points[0];
  for(let i=1;i<points.length;i++){
   const [a,b]=points[i],dx=a-x,dy=b-y;
   if(i+1<points.length&&Math.abs(dx)<7&&Math.abs(dy)<7)continue;
   if(Math.max(x,a)>=-6&&Math.min(x,a)<=w+6&&Math.max(y,b)>=-6&&Math.min(y,b)<=h+6){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/10));
    for(let k=0;k<n;k++)keepClear.push([
     x+dx*k/n+Math.min(0,dx/n)-3,y+dy*k/n+Math.min(0,dy/n)-3,
     Math.abs(dx/n)+6,Math.abs(dy/n)+6
    ]);
   }
   x=a;y=b;
  }
 }
 if(detail){
  for(const path of legs)reserve(path);
  for(const t of visible){
   reserve(t.points);if(t.leg)reserve(t.leg);
  }
 }
 const checks=checks180.map(mark=>({mark,pt:screen(mark.xy)}));
 for(const {pt:[x,y]} of checks)if(x>=0&&x<w&&y>=0&&y<h)keepClear.push([x-4,y-5,8,10]);
 return {detail,visible,legs,keepClear,checks,scale};
}
export function drawTurns({detail,visible,legs},w,h,line,circle,text,reserved){
 const marked=[];
 const stroke=pts=>{
  line(pts,'#231628',detail?5:3.4);
  line(pts,accent,detail?2.6:1.8);
 };
 for(const path of legs)stroke(path);
 for(const {leg,points} of visible){
  if(leg){
   stroke(leg);
   if(detail)arrow(leg,Math.floor(leg.length*.39),accent,line);
  }
  stroke(points);
  if(detail){
   arrow(points,Math.floor(points.length*.49),accent,line);
   circle(points.at(-1),3.8,'#1e1623','#fff',1.7);
  }
 }
 // Draw all start markers last so no connecting leg covers a point.
 for(const t of visible){
  const start=t.points[0],[x,y]=start;
  if(x<-5||x>w+5||y<-5||y>h+5)continue;
  circle(start,detail?5:2.6,'#251528',accent,detail?2:1.2);
  marked.push({pos:start,id:t.id});
  if(!detail)continue;
  const u=Math.max(18,Math.min(w-18,x));
  const v=y+(t.id===2?19:-19);
  if(v<10||v>h-10)continue;
  text('Т'+t.id,[u,v],accent,13,800);
  marked.push({pos:[u,v],id:t.id});
  reserved.push([u-15,Math.min(y,v)-10,30,39]);
 }
 return marked;
}

export function drawChecks({checks,scale},w,h,line,text,reserved,selected){
 const hits=[],labels=[];
 const clashes=([x,y,b,d])=>reserved.some(([u,v,r,s])=>x<u+r+2&&u<x+b+2&&y<v+s+2&&v<y+d+2);
 for(const [i,{pt:[x,y],mark}] of checks.entries()){
  if(x<0||x>w||y<0||y>h)continue;
  const [a,b]=checks[Math.max(0,i-1)].pt,[c,d]=checks[Math.min(i+1,checks.length-1)].pt;
  const n=Math.hypot(d-b,c-a)||1,len=mark===selected?7:scale<7?3:4.5;
  const u=(b-d)*len/n,v=(c-a)*len/n;
  const segment=[[x-u,y-v],[x+u,y+v]];
  line(segment,'#231628',4);line(segment,mark===selected?'#ffe174':'#ffe6f4',2);
  reserved.push([x-4,y-5,8,10]);
  hits.push({mark,pt:[x,y]});
 }
 for(const hit of hits){
  const {mark,pt:[x,y]}=hit;
  if(mark===selected||scale<16)continue;
  const label=mark.az+'°/'+mark.km;
  for(const dy of [-16,16,24,-33,34,-50]){
   const rect=[x-22,y+dy-7,44,14];
   if(x<24||x>w-24||y+dy<10||y+dy>h-10||clashes(rect))continue;
   if(Math.abs(dy)>18)line([[x,y+Math.sign(dy)*5],[x,y+dy-Math.sign(dy)*7]],'#ffdaed',1);
   hit.rect=rect;reserved.push(rect);labels.push([label,[x,y+dy]]);break;
  }
 }
 for(const [s,pos] of labels)text(s,pos,'#ffe6f4',10,700);
 return hits;
}

import {starts,speed} from './aero-turns.js';
import {bearing} from './aero-aircraft.js';

const km=n=>(n/1000).toFixed(3).replace('.',',')+' км';
const side=t=>t.sign===-1?'влево':'вправо';
const course=t=>t.side===0?'090°':'270°';
const direction=n=>n.toFixed(2).padStart(6,'0').replace('.',',')+'°';
const input=t=>`А ${t.toCenter?direction(t.az):bearing(t.az)} · ${t.km} км · вход ${t.toCenter?direction(t.heading):bearing(t.heading)} · ${side(t)}`;

export const toolsBar=`<div class="an-overlay-tools" hidden>
 <button type="button" data-overlay="show">Заходы</button>
 <button type="button" data-overlay="turns" aria-pressed="true">Дуги</button>
 <button type="button" data-overlay="ring" aria-pressed="true">15 км</button>
 <button type="button" data-overlay="towns" aria-pressed="true">Нас. пункты</button>
</div>
<div class="an-turn-focus" hidden>
 <div class="an-turn-choice">
  <button type="button" data-turn="0">Все ${starts.length}</button>
  ${starts.map(t=>`<button type="button" data-turn="${t.id}" aria-label="${t.toCenter?'Разворот на центр':'Заход'} №${t.id}">Т${t.id}</button>`).join('')}
 </div>
 <div class="an-turn-info"></div>
</div>`;

export function turnCard(turns){
 if(!turns.length)return '';
 return `<section class="an-list an-approaches">
  <div class="an-flex"><h2>Заходы и развороты</h2><span>${speed} км/ч</span></div>
  <div class="an-turn-list">
   ${[false,true].map(back=>`<h3>${back?'На центр аэродрома':'К оси ВПП'}</h3>
   ${turns.filter(t=>!!t.toCenter===back).map(t=>`<button type="button" data-turn="${t.id}" aria-pressed="false">
    <b>Т${t.id}</b><span>${input(t)}<small>${back?'Крен '+t.bank+'°':'На '+course(t)} · R ${km(t.turn.radius)}</small></span>
    <i>›</i></button>`).join('')}`).join('')}
  </div>
  <p class="an-note">Т1–Т4 касаются оси ВПП. Т5 и Т6 лежат на продолжении оси ВПП в 12 км от центра. Выход с дуги по касательной на центр. Расчёт для штиля, без учёта ввода и вывода из крена.</p>
  <p class="an-warn">Только для наземного разбора. Не использовать для выполнения захода.</p>
 </section>`;
}

export function bindApproaches(root,map,open,clear){
 if(!map.turns.length)return ()=>{};
 const get=k=>root.querySelector('[data-overlay="'+k+'"]');
 const box=root.querySelector('.an-turn-focus');
 const state=(b,on)=>b.setAttribute('aria-pressed',String(on));
 const isOn=b=>b.getAttribute('aria-pressed')==='true';
 root.querySelector('.an-overlay-tools').hidden=false;
 const buttons=[...root.querySelectorAll('[data-turn]')];
 let selected=null;
 function update(id){
  selected=id;box.hidden=id==null;
  for(const b of buttons)state(b,+b.dataset.turn===id);
  state(get('show'),id!=null);
  if(id==null)return;
  state(get('turns'),true);
  const t=map.turns[id-1];
  root.querySelector('.an-turn-info').textContent=t?
   input(t)+' · '+(t.toCenter?'крен '+t.bank+'° · '+speed+' км/ч · R '+km(t.turn.radius)+' · с оси на центр':
   'R '+km(t.turn.radius)+' · касательная '+direction(t.target)):
   'Т1 и Т3 → 090° · Т2 и Т4 → 270° · Т5 и Т6 → центр';
 }
 for(const b of buttons)b.onclick=()=>open(+b.dataset.turn);
 get('show').onclick=()=>selected===0?clear():open(0);
 for(const key of ['turns','towns','ring']){
  const b=get(key);
  b.onclick=()=>{
   const on=!isOn(b);
   if(!on&&key==='turns'&&selected!=null)clear();
   state(b,on);map.overlay(key,on);
  };
 }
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
 if(scale<5)return;
 for(const n of [0,180,320,140,50,230]){
  const [x,y]=pts[n];
  if(x<35||x>w-35||y<19||y>h-19)continue;
  text('15 км',[x,y],'#86ffec',12,750);
  reserved.push([x-22,y-9,44,18]);break;
 }
}
// Plan the visible segments once so map labels can avoid the same geometry
// that will be drawn. Avoid reserving an entire diagonal's bounding box.
export function turnLayout(turns,links,id,screen,scale,w,h){
 const detail=id!=null||scale>5;
 const visible=turns.filter(t=>!id||t.id===id).map(t=>({
  ...t,points:t.curve.map(screen),leg:id||t.toCenter?t.finalLine.map(screen):null
 }));
 const legs=links.filter(t=>!id||t.from===id||t.to===id).map(t=>t.points.map(screen));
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
 return {detail,visible,legs,keepClear};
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
  const u=Math.max(18,Math.min(w-18,x+(t.id===5?10:t.id===6?-10:0)));
  const v=y+([2,6].includes(t.id)?19:-19);
  if(v<10||v>h-10)continue;
  text('Т'+t.id,[u,v],accent,13,800);
  marked.push({pos:[u,v],id:t.id});
  reserved.push([u-15,Math.min(y,v)-10,30,39]);
 }
 return marked;
}

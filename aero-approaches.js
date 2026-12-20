import {bank,bankRadius,speed} from './aero-turns.js';
import {bearing} from './aero-aircraft.js';

const km=n=>(n/1000).toFixed(3).replace('.',',')+' км';
const side=t=>t.sign===-1?'влево':'вправо';
const course=t=>t.side===0?'090°':'270°';
const direction=n=>n.toFixed(2).padStart(6,'0').replace('.',',')+'°';
const input=t=>`А ${bearing(t.az)} · ${t.km} км · вход ${bearing(t.heading)} · ${side(t)}`;

export const toolsBar=`<div class="an-overlay-tools" hidden>
 <button type="button" data-overlay="show">Заходы</button>
 <button type="button" data-overlay="turns" aria-pressed="true">Дуги</button>
 <button type="button" data-overlay="ring" aria-pressed="true">15 км</button>
 <button type="button" data-overlay="towns" aria-pressed="true">Нас. пункты</button>
</div>
<div class="an-turn-focus" hidden>
 <div class="an-turn-choice">
  <button type="button" data-turn="0">Все 4</button>
  ${[1,2,3,4].map(id=>`<button type="button" data-turn="${id}" aria-label="Заход №${id}">Т${id}</button>`).join('')}
  <button type="button" data-compare aria-pressed="false" title="Добавить пунктирную дугу при 20°">+ 20°</button>
 </div>
 <div class="an-turn-info"></div>
</div>`;

export function turnCard(turns){
 if(!turns.length)return '';
 return `<section class="an-list an-approaches">
  <div class="an-flex"><h2>Точки захода</h2><span>${speed} км/ч</span></div>
  <div class="an-turn-list">
  ${turns.map(t=>`<button type="button" data-turn="${t.id}" aria-pressed="false">
   <b>Т${t.id}</b><span>${input(t)}<small>На ${course(t)} · R ${km(t.turn.radius)}</small></span>
   <i>›</i></button>`).join('')}
  </div>
  <p class="an-note">Розовые дуги касаются оси через точки посадки. 090° и 270° — обозначения сторон. Угол касательной рассчитан по координатам.</p>
  <details><summary>Сравнение с креном 20°</summary>
   <p>Для ${speed} км/ч истинной воздушной скорости в штиль при крене ${bank}° расчётный радиус составляет ${km(bankRadius)}. Пунктир «+ 20°» показывает этот вариант. У сплошных дуг радиусы подобраны по условию касания, крен отличается от 20°.</p>
   <table><thead><tr><th>№</th><th>Касательная</th><th>Зазор при 20°</th></tr></thead>
   <tbody>${turns.map(t=>`<tr><td>Т${t.id}</td><td>${direction(t.target)}</td><td>≈ ${Math.round(Math.abs(t.comparison.gap))} м</td></tr>`).join('')}</tbody></table>
   <p>Зазор — кратчайшее расстояние между окружностью при 20° и осью в модели. Значения относятся к заданным точкам. Не учтены ветер, ввод и вывод из крена, профиль высоты и препятствия.</p>
  </details>
  <p class="an-warn">Только для наземного разбора. Не использовать для выполнения захода.</p>
 </section>`;
}

export function bindApproaches(root,map,open,clear){
 if(!map.turns.length)return ()=>{};
 const get=k=>root.querySelector('[data-overlay="'+k+'"]');
 const compare=root.querySelector('[data-compare]'),box=root.querySelector('.an-turn-focus');
 const state=(b,on)=>b.setAttribute('aria-pressed',String(on));
 const isOn=b=>b.getAttribute('aria-pressed')==='true';
 root.querySelector('.an-overlay-tools').hidden=false;
 const buttons=[...root.querySelectorAll('[data-turn]')];
 let selected=null;
 function update(id){
  selected=id;box.hidden=id==null;
  for(const b of buttons)state(b,+b.dataset.turn===id);
  state(get('show'),id!=null);
  if(id==null){state(compare,false);map.compare(false);return}
  state(get('turns'),true);
  const t=map.turns[id-1];
  root.querySelector('.an-turn-info').textContent=(t?
   input(t)+' · R '+km(t.turn.radius)+' · касательная '+direction(t.target):
   'Т1 и Т3 → 090° · Т2 и Т4 → 270° · 350 км/ч')+
   (isOn(compare)?' · Пунктир 20°'+(t?' · зазор ≈ '+Math.round(Math.abs(t.comparison.gap))+' м':''):' · Касание по координатам');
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
 compare.onclick=()=>{
  const on=!isOn(compare);state(compare,on);map.compare(on);update(selected);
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
 if(scale<5)return;
 for(const n of [0,180,320,140,50,230]){
  const [x,y]=pts[n];
  if(x<35||x>w-35||y<19||y>h-19)continue;
  text('15 км',[x,y],'#86ffec',12,750);
  reserved.push([x-22,y-9,44,18]);break;
 }
}
export function drawTurns(turns,id,showCompare,screen,scale,w,h,line,circle,text,reserved){
 const marked=[],detail=id!=null||scale>5;
 for(const t of turns){
  if(id&&t.id!==id)continue;
  const points=t.curve.map(screen),start=points[0],finish=points.at(-1);
  const [x,y]=start;
  if(id){
   const path=t.finalLine.map(screen);
   line(path,'#21172b',5);line(path,accent,2.6);
   arrow(path,Math.floor(path.length*.39),accent,line);
  }
  line(points,'#231628',detail?5:3.4);
  line(points,accent,detail?2.6:1.8);
  if(showCompare){
   const ref=t.reference.map(screen);
   line(ref,'#121820',4,[5,5]);line(ref,'#f7fbff',1.9,[5,5]);
   circle(ref.at(-1),3,'#fff','#152133',1.4);
  }
  if(detail){
   arrow(points,Math.floor(points.length*.49),accent,line);
   circle(finish,3.8,'#1e1623','#fff',1.7);
  }
  if(x<-5||x>w+5||y<-5||y>h+5)continue;
  circle(start,detail?5:2.6,'#251528',accent,detail?2:1.2);
  marked.push({pos:start,id:t.id});
  if(!detail)continue;
  const u=Math.max(18,Math.min(w-18,x)),v=y+(t.id===2?19:-19);
  if(v<10||v>h-10)continue;
  text('Т'+t.id,[u,v],accent,13,800);
  marked.push({pos:[u,v],id:t.id});
  reserved.push([u-15,Math.min(y,v)-10,30,39]);
 }
 return marked;
}

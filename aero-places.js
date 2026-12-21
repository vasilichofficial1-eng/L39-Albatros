import {settlements} from './aero-settlements.js';

const key=s=>s.toLowerCase().replaceAll('ё','е');
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function placesFor(view,shapes,site){
 const originals=shapes.flatMap(s=>s.places);
 const places=site?settlements.map(([name,lat,lon,population])=>({
  name,coord:[lat,lon],xy:view.toMap([lat,lon]),population
 })):[];
 for(const src of originals){
  // Keep the reference positions from the supplied scheme. Homonyms in
  // different parts of the district are separate settlements.
  const match=places.find(t=>key(t.name)===key(src.name)&&distance(t.xy,src.xy)<3);
  if(match)Object.assign(match,src,{reference:true});
  else places.push({...src,population:0,reference:true});
 }
 return places.sort((a,b)=>b.population-a.population);
}

export function townSearch(spots,site){
 if(!site||!spots.length)return '';
 return `<details class="an-help an-places"><summary>Населённые пункты · ${spots.length}</summary>
  <label>Найти на карте<input type="search" placeholder="Станица, город или хутор" autocomplete="off"></label>
  <div class="an-results"></div>
  <p>Мелкие населённые пункты видны при увеличении. Выбор из списка показывает подпись и приближает участок. Координаты обозначают ориентир внутри населённого пункта.</p>
  <p>Песочным цветом выделены границы населённых пунктов по данным OpenStreetMap от 21.12.2026. Контуры входят в офлайн-карту. Если контура нет, остаётся точка с названием. Кнопка «Нас. пункты» скрывает и границы, и названия.</p>
  <p>Источник — <a href="https://github.com/NickyX3/russia_settlements" rel="noopener noreferrer" target="_blank">Минздрав РФ, ЦПУР, NickyX3</a>. Региональная выборка, сокращённые поля и округлённые координаты. <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a>.</p>
 </details>`;
}
export function bindTownSearch(root,spots,open){
 const container=root.querySelector('.an-places');
 if(!container)return;
 const input=container.querySelector('input'),list=container.querySelector('.an-results');
 function render(){
  const q=key(input.value.trim());
  const matches=spots.filter(t=>key(t.name).includes(q));
  if(q)matches.sort((a,b)=>key(a.name).indexOf(q)-key(b.name).indexOf(q));
  list.replaceChildren();
  if(!matches.length)list.textContent='Нет совпадений в этом районе';
  for(const item of matches.slice(0,12)){
   const b=document.createElement('button'),desc=document.createElement('small');
   b.type='button';b.textContent=item.name;
   desc.textContent=item.coord.map(n=>n.toFixed(4)).join(' · ');b.append(desc);
   b.onclick=()=>open(item);list.append(b);
  }
 }
 input.oninput=render;container.ontoggle=()=>{if(container.open)render()};
}

const intersects=([x,y,w,h],[a,b,c,d],gap=0)=>x<a+c+gap&&x+w+gap>a&&y<b+d+gap&&y+h+gap>b;
export function drawPlaces(ctx,spots,selected,screen,scale,w,h,used,circle,text){
 const min=scale<4?40000:scale<6?14000:scale<10?4700:scale<15?1100:scale<22?400:0;
 const labels=selected?[selected,...spots.filter(t=>t!==selected)]:spots;
 const occupied=used.concat([[0,0,53,53],[0,h-41,115,41]]);
 for(const t of labels){
  const focus=t===selected;
  if(!focus&&t.population<min&&!(t.reference&&scale>=7))continue;
  const [x,y]=screen(t.xy);
  if(x<3||y<5||x>w-3||y>h-5)continue;
  if(!focus&&occupied.some(q=>intersects([x-2,y-2,4,4],q)))continue;
  const size=focus?14:t.population>=25000?13:t.population>=3000?12:11;
  const weight=focus||t.population>=25000?800:650;
  ctx.font=weight+' '+size+'px Manrope,Arial,sans-serif';
  const len=Math.ceil(ctx.measureText(t.name)?.width||t.name.length*7.3)+4;
  const high=size+5;
  const positions=[[x+6,y-high/2],[x-len-6,y-high/2],[x-len/2,y-high-6],[x-len/2,y+6]];
  if(x>w*.58)positions.unshift(positions.splice(1,1)[0]);
  const label=positions.map(p=>[...p,len,high]).find(([a,b,c,d])=>
   a>2&&a+c<w-2&&b>2&&b+d<h-2&&!occupied.some(q=>intersects([a,b,c,d],q,3)));
  if(!label&&!focus)continue;
  const [u,v]=label||positions[2];
  const color=focus?'#ffdf9c':t.population>=25000?'#fff4d5':'#f6f9ff';
  circle([x,y],focus?5:2.5,'#112431',color,1.5);
  text(t.name,[u+2,v+high/2],color,size,weight,'left');
  occupied.push([u,v,len,high],[x-4,y-4,8,8]);
 }
}

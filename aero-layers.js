import {googleLink} from './aero-field.js';
import {credit} from './aero-satellite.js';

export const bar=`<div class="an-layers">
 <div class="an-options" data-layers>
  <button type="button" data-layer="labels" aria-pressed="true">Подписи</button>
  <button type="button" data-layer="line" aria-pressed="true">Ось</button>
  <button type="button" data-layer="field">Аэродром</button>
  <button type="button" data-overlay="ring" aria-pressed="true">15 км</button>
  <button type="button" data-overlay="towns" aria-pressed="true">Нас. пункты</button>
 </div>
 <div class="an-terrain" role="group" aria-label="Наземные ориентиры">
  <button type="button" data-terrain="road" aria-pressed="true"><i></i>Трассы</button>
  <button type="button" data-terrain="rail" aria-pressed="true" aria-label="Железные дороги"><i></i>Ж/д</button>
  <button type="button" data-terrain="river" aria-pressed="true"><i></i>Реки</button>
 </div>
 <span class="an-demo-flag" hidden>ДЕМО · условные данные</span>
 <a class="an-google" data-map-link rel="noopener noreferrer" target="_blank" title="Открыть видимый участок в Google Maps" href="https://www.google.com/maps/">Google Maps ↗</a>
 </div>`;
export const sources=`<div class="an-sources"><div class="an-sat-state"></div><div class="an-hd" hidden></div><div class="an-ground-state" hidden></div><div class="an-ground-state an-border-state" hidden></div>
 <div class="an-credits"><div class="an-imagery-credit">${credit}</div>
 <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> (ODbL)</div></div>`;
const dist=m=>Math.round(m).toLocaleString('ru-RU')+' м';
const number=n=>n.toFixed(2).replace('.',',');
const link=(p,name)=>`<a target="_blank" rel="noopener noreferrer" href="${googleLink(p,17)}" title="${p.join(', ')} · Google Maps">${name} ↗</a>`;

export function fieldCard(rows){
 if(!rows.length)return '';
 return `<section class="an-list an-site">
  <div class="an-flex"><h2>Посадочная линия</h2><span>±50 км</span></div>
  <div class="an-runway-tabs">
   ${rows.map((r,i)=>`<button type="button" aria-pressed="false" data-side="${i}"><b>${r.course}</b>${i?'с востока':'с запада'}</button>`).join('')}
  </div>
  <table>
   <thead><tr><th>Курс</th><th>БПРМ</th><th>ДПРМ</th></tr></thead>
   <tbody>${rows.map(r=>`<tr><td>${link(r.point,r.course)}</td>${r.beacons.map(b=>`<td>${link(b.coord,dist(b.distance))}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>
  <p class="an-note">Расстояния от точки посадки. Нажмите на курс или расстояние для сверки в Google Maps.</p>
  <details><summary>Точки и направление</summary>
   <p>Белый отрезок соединяет две точки посадки (${dist(rows[0].length)}). Жёлтая линия продолжает его по геодезической на 50 км в обе стороны. Деления через 10 км.</p>
   <p>Направления по координатам ${rows.map(r=>number(r.actual).padStart(6,'0')+'°').join(' и ')}. Обозначения 090° и 270° условные. Координаты приводов оставлены без смещения.</p>
   ${rows.map(r=>`<div class="an-locations"><strong>${r.course}</strong>
    ${[{name:'Точка посадки',coord:r.point},...r.beacons].map(b=>`<p>${link(b.coord,b.name)}${b.offset!=null?' · от оси ≈ '+dist(Math.abs(b.offset)):''}<br>${b.coord.map(v=>v.toFixed(6)).join(' · ')}</p>`).join('')}
   </div>`).join('')}
   <p>Источник — пользовательские отметки из Google Maps. Координаты не подтверждены аэронавигационными документами. Только для наземной сверки.</p>
  </details></section>`;
}

export function bindLayers(root,map,focus,report,signal){
 const el=s=>root.querySelector(s),button=k=>el('[data-layer="'+k+'"]');
 const toggle=(b,on)=>b.setAttribute('aria-pressed',String(on));
 const isOn=b=>b.getAttribute('aria-pressed')==='true';
 const note=el('.an-sat-state'),terrain=el('.an-ground-state'),google=el('[data-map-link]');
 const site=map.field.length>0;
 let status=null,inView=false;
 if(!site){
  for(const key of ['line','field'])button(key).hidden=true;
  for(const b of root.querySelectorAll('[data-overlay]'))b.hidden=true;
  el('.an-sources').hidden=true;el('.an-terrain').hidden=true;
 }
 function update(){
  if(!site||!status)return;
  const {running,seen,saved,total}=status;
  const complete=saved===total;
  const b=status.borders,info=el('.an-border-state');
  info.hidden=!b||b.saved;
  if(!info.hidden)info.textContent=b.running?'Загружаем границы населённых пунктов…':
   (b.seen?'Границы видны, но не сохранены.':'Границы населённых пунктов недоступны.')+' Для повтора нажмите «Сохранить офлайн».';
  const f=status.features;
  terrain.hidden=!f||f.saved===f.total;
  if(f&&!terrain.hidden)terrain.textContent=f.running?'Трассы, ж/д, реки · загрузка '+f.seen+' из '+f.total:
   'Ориентиры · сохранено '+f.saved+' из '+f.total+'. Для повтора нажмите «Сохранить офлайн».';
  
  note.hidden=complete&&inView;
  if(seen&&!inView)note.textContent='За пределами загруженной карты';
  else if(running)note.textContent='Sentinel-2 · загрузка '+seen+' из '+total;
  else if(!complete)note.textContent=seen?'Спутник · сохранено '+saved+' из '+total+'. Нажмите «Сохранить офлайн» для повтора.':'Снимки недоступны. Показана схема. Для загрузки проверьте сеть.';
  else note.textContent='';
 }
 for(const b of root.querySelectorAll('[data-terrain]'))b.onclick=()=>{
  const on=!isOn(b);toggle(b,on);map.overlay(b.dataset.terrain,on);
 };
 button('labels').onclick=()=>{
  const on=!isOn(button('labels'));toggle(button('labels'),on);map.labels(on);
  el('.an-key').hidden=!on;
 };
 button('line').onclick=()=>{
  const on=!isOn(button('line'));toggle(button('line'),on);map.axis(on);
 };
 button('field').onclick=()=>focus(-1);
 for(const b of root.querySelectorAll('[data-side]'))b.onclick=()=>focus(+b.dataset.side);
 return {
  status(value){status=value;report(value);update()},
  move(url,visible,info){
   const hd=el('.an-hd');
   if(hd.textContent!==(info||'')){hd.textContent=info||'';hd.hidden=!info}
   if(google.href!==url)google.href=url;
   if(inView!==visible){inView=visible;update()}
  },
  side(i){
   if(i!=null)toggle(button('line'),true);
   toggle(button('field'),i===-1);
   for(const b of root.querySelectorAll('[data-side]'))toggle(b,+b.dataset.side===i);
  },
  retry:map.retry,
  start(){if(!site)report(null);else map.start()}
 };
}

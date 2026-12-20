import {validate,geographic,outline,norm,project,radial,polar} from './aero-geo.js';
import {chart} from './aero-map.js';
import {toolsBar,turnCard,bindApproaches} from './aero-approaches.js';
import {townSearch,bindTownSearch} from './aero-places.js';
import {fieldCard,bar,sources,bindLayers} from './aero-layers.js';
import {inspect} from './aero-review.js';
import {positionPanel,positionUI,followUI} from './aero-position.js';
import {navOffline,localProfile,defaultZones} from './aero-store.js';

const num=(v,d=1)=>v.toFixed(d).replace('.',',');
const az=v=>v==null?'—':String(Math.round(norm(v))%360).padStart(3,'0')+'°';
const coord=([a,b],d=6)=>Math.abs(a).toFixed(d)+(a<0?'° S':'° N')+' · '+Math.abs(b).toFixed(d)+(b<0?'° W':'° E');
const rose=`<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor"><circle cx="50" cy="50" r="39" opacity=".45"/><circle cx="50" cy="50" r="32" stroke-dasharray="1.8 5.9"/><path d="M50 2v16M50 82v16M2 50h16m64 0h16"/><path d="M62 24 58 56 38 76 42 44Z" fill="#102737" stroke-width="2"/><path d="M62 24 58 56 42 44Z" fill="currentColor"/></svg>`;

export function mountAero(main,esc){
 const scope=new AbortController(),{signal}=scope;
 const el=s=>main.querySelector(s);
 let sub,stored=false,profile,ready=false,bundled=false,pack=null,baseReady=false,saving=false,layers=null;
 main.innerHTML=`<div class="an-page">
  <div class="an-top"><a href="#home" aria-label="К справочнику" class="an-back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12H4m7-7-7 7 7 7"/></svg></a>
   <div class="an-identity">${rose}<div><h1>Аэронавигатор</h1><small>Учебный режим · не для полёта</small></div></div>
   <div class="an-tools"><button type="button" class="an-btn" data-nav="offline" disabled>Загрузка…</button>
    <button type="button" class="an-btn" data-nav="file" hidden>Профиль</button></div></div>
  <input type="file" accept=".json,application/json" hidden id="profilePicker">
  <div class="an-message" hidden role="status"></div>
  <div class="an-body"><p class="an-note" role="status">Открываем карту зон…</p></div>
 </div>`;
 const body=el('.an-body'),picker=el('#profilePicker'),file=el('[data-nav="file"]'),offline=el('[data-nav="offline"]');
 function message(s){
  if(signal.aborted)return;
  const box=el('.an-message');box.hidden=!s;box.textContent=s||'';
 }
 function syncOffline(){
  if(signal.aborted)return;
  ready=baseReady&&(!pack||pack.saved===pack.total);
  offline.disabled=saving||!!pack?.running;
  const label=pack?.running?'Карта '+Math.floor(100*pack.saved/pack.total)+'%':saving?'Загрузка…':'Сохранить офлайн';
  offline.textContent=ready?'Офлайн ✓':label;
  offline.classList.toggle('is-good',ready);
  offline.title=ready?'Навигатор сохранён на устройстве':'Сохранить навигатор без книг';
 }
 const offlineStatus=()=>bundled||stored?'Навигатор и карта доступны без сети.':'Основная схема сохранена. Выбранный файл доступен только в этом окне.';
 async function saveOffline(response=null,automatic=false){
  if(ready){if(!automatic)message(offlineStatus());return}
  if(saving)return;
  saving=true;syncOffline();
  try{
   if(!automatic)message('');
   baseReady=await navOffline(true,response);
   if(!baseReady)throw Error();
  }catch{baseReady=false;message('Офлайн-копия не готова. Проверьте сеть и повторите сохранение.')}
  finally{saving=false;syncOffline()}
  if(ready&&!automatic)message(offlineStatus());
 }
 offline.onclick=()=>{if(!ready)layers?.retry();saveOffline()};
 async function openDefault(){
  try{
   const data=await defaultZones(signal);
   if(signal.aborted)return;
   message('');start(data.profile,true);saveOffline(data.response,true);
  }catch{if(!signal.aborted)empty()}
 }
 function empty(){
  sub?.abort();profile=null;file.hidden=true;offline.disabled=true;offline.textContent='Нет схемы';
  body.innerHTML=`<div class="an-empty"><div>${rose}</div><h2>Схема пока недоступна</h2>
  <p>При первом запуске нужна сеть для загрузки зон. Можно также открыть свой файл JSON.</p>
  <button type="button" class="an-btn filled" data-nav="retry">Повторить загрузку</button>
  <button type="button" class="an-btn" data-nav="open">Выбрать файл зон</button></div>`;
  el('[data-nav="retry"]').onclick=()=>{
   body.innerHTML='<p class="an-note" role="status">Открываем схему зон…</p>';
   openDefault();
  };
  el('[data-nav="open"]').onclick=()=>picker.click();
 }
 file.onclick=()=>{
  const dialog=document.createElement('dialog');dialog.className='an-settings';
  dialog.innerHTML=`<h2>${bundled?'Основная схема':'Личный профиль'}</h2><p>${coord(profile.center)}<br>Зон в файле · ${profile.zones.length}</p>
    <p>${bundled?'Схема из репозитория открывается автоматически. Другой файл можно выбрать только для этого браузера.':stored?'Этот файл выбран в текущем браузере. Можно вернуться к основной схеме.':'Выбранный файл доступен до закрытия схемы.'}</p>
    <button type="button" class="an-btn filled" data-nav="swap">Выбрать другой файл</button>
    <button type="button" class="an-btn" data-nav="delete" ${bundled?'hidden':''}>Вернуть основную схему</button>
    <button type="button" class="an-btn" data-nav="close">Закрыть</button>`;
  main.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()};
  el('[data-nav="swap"]').onclick=()=>{dialog.close();picker.click()};
  el('[data-nav="delete"]').onclick=async e=>{
   if(!e.target.dataset.sure){e.target.dataset.sure='1';e.target.textContent='Убрать личный профиль из браузера';return}
   e.target.disabled=true;
   try{
    const data=await defaultZones(signal);
    if(signal.aborted||!dialog.open)return;
    if(stored)await localProfile('delete');
    if(signal.aborted)return;
    dialog.close();stored=false;message('');start(data.profile,true);saveOffline(data.response,true);
   }catch{message('Не удалось вернуть основную схему. Выбранный профиль сохранён.');dialog.close()}
  };
  el('[data-nav="close"]').onclick=()=>dialog.close();dialog.showModal();
 };
 picker.onchange=async()=>{
  const f=picker.files[0];picker.value='';if(!f)return;
  message('Проверяем данные…');
  try{
   if(f.size>limits.bytes)throw Error('Файл больше 18 МБ.');
   const parsed=validate(JSON.parse((await f.text()).replace(/^\uFEFF/,'')));
   if(signal.aborted)return;
   try{await localProfile('save',parsed);stored=true}
   catch{stored=false}
   if(signal.aborted)return;
   start(parsed);message(stored?'':'Браузер не сохранил профиль. После перезапуска снова выберите файл.');
   if(!ready)saveOffline(null,true);
  }catch(e){message(e instanceof SyntaxError?'Нужен файл зон в формате JSON. Предыдущий профиль не изменён.':e.message)}
 };
 function start(p,isDefault=false){
  sub?.abort();sub=new AbortController();profile=p;bundled=isDefault;file.hidden=false;
  pack=null;layers=null;
  const list=p.zones.slice().sort((a,b)=>a.id-b.id);
  body.innerHTML=`<div class="an-grid">
   <div class="an-left">
    <div class="an-board">
     <div class="an-chart-head"><div><strong class="an-title">Все зоны</strong><small class="an-orientation">Север вверх · км</small></div>
      <div class="an-zoom"><button type="button" aria-label="Приблизить" data-nav="in">+</button><button type="button" aria-label="Отдалить" data-nav="out">−</button></div>
      <button type="button" data-nav="all" class="an-btn">Обзор</button></div>
     ${bar}
     ${toolsBar}
     ${followUI}
     <div class="an-canvas"><canvas aria-label="Карта пилотажных зон. Выбрать зону можно кнопками в списке."></canvas>
     </div>
     <div class="an-key"><span><b>№</b> Высота выхода</span><span><i></i> Центр · Аз / D</span><span>Границы · Аз</span></div>
     ${sources}
     <div class="an-readout"><div class="an-measure"></div><button type="button" class="an-btn" data-nav="reset" hidden>Сброс</button></div>
    </div>
    ${positionUI}
   </div>
   <aside class="an-side">
    <div class="an-turn-slot"></div>
    <div class="an-town-slot"></div>
    <div class="an-field-slot"></div>
    <section class="an-list"><div class="an-flex"><h2>Пилотажные зоны</h2><span>${list.length}</span></div>
     <div class="an-chips">${list.map(z=>`<button type="button" aria-pressed="false" aria-label="Зона №${z.id}" data-zone="${z.id}">${z.id}${z.approxCut?'<i>*</i>':''}</button>`).join('')}</div>
     <div class="an-detail"></div>
    </section>
    <details class="an-help"><summary>Как читать схему</summary>
     <p>Азимуты отсчитаны от истинного севера по часовой стрелке. В верхней строке подписи показаны номер зоны и высота выхода, в средней — азимут и дальность центра, в нижней — граничные азимуты. Для зоны №2 задан контур по пяти координатам. Стороны прямые в азимутальной равнопромежуточной проекции с центром в указанной точке. Для совмещения со снимками контуры пересчитаны в Web Mercator. Между вершинами расстояние меняется.</p>
     <p>Нажмите по свободному месту для замера. Двигайте карту пальцем и меняйте масштаб двумя пальцами. «Обзор» возвращает все зоны.</p>
     <p>Только для наземной проверки. Схема не содержит проверенных границ воздушного пространства, препятствий или высотных ограничений. Источник данных — ${bundled?'основная схема приложения':'выбранный локальный файл'}.</p>
     <p>«Включить позицию» закрепляет самолёт в центре. Карта поворачивается по направлению движения. Кнопка «Путь вверх» переключает ориентацию. Для перемещения карты отключите «Самолёт в центре». «Демо» показывает вымышленные данные без обращения к геопозиции.</p>
     <p>ПУ — истинный путевой угол по данным устройства. Курс носа может отличаться из-за сноса. V — скорость относительно земли. H — высота над эллипсоидом WGS 84. Отсчёт высот выхода не задан. Сравнивать их с H напрямую нельзя. При отсутствии направления карта ориентируется на север, самолёт выделяется серым цветом и знаком вопроса. Прочерк означает отсутствие данных. Метка скрывается при ошибке, точности хуже 100 м или возрасте данных более 5 с.</p>
     <p>След за последние 600 измерений хранится в памяти. При сворачивании и выходе позиционирование отключается, след очищается. Приложение не передаёт трек поставщику снимков. Базовые снимки сохраняются для фиксированного района. При ручном увеличении со связью загружаются более детальные фрагменты видимой области. При привязке к устройству используются только сохранённые фрагменты. Откройте нужные места заранее. Галочка «Офлайн» относится к базовому комплекту. Переход в Google Maps открывает выбранную точку или центр видимой карты на внешнем сайте.</p>
    </details>
   </aside></div>`;
  const reset=el('[data-nav="reset"]'),out=el('.an-measure'),detail=el('.an-detail');
  const map=chart(el('canvas'),p,select,measure,sub.signal,
   status=>layers?.status(status),(url,on,info)=>layers?.move(url,on,info),openTurn);
  const site=!!map.field.length;
  el('.an-turn-slot').innerHTML=turnCard(map.turns);
  el('.an-town-slot').innerHTML=townSearch(map.spots,site);
  const turnState=bindApproaches(body,map,openTurn,()=>select(null));
  function toBoard(){
   if(el('.an-board').getBoundingClientRect().top<0)el('.an-board').scrollIntoView({block:'start'});
  }
  function openTurn(id){
   select(null);map.approach(id);turnState(id);
   el('[data-layer="line"]').setAttribute('aria-pressed','true');
   el('.an-title').textContent=id?'Заход Т'+id:'Заходы';
   toBoard();
  }
  bindTownSearch(body,map.spots,place=>{
   select(null);map.place(place);
   el('[data-overlay="towns"]').setAttribute('aria-pressed','true');
   el('.an-title').textContent=place.name;
   out.innerHTML=`<b>${esc(place.name)}</b><small>${coord(place.coord,5)}</small>`;
   toBoard();
  });
  el('.an-field-slot').innerHTML=fieldCard(map.field);
  layers=bindLayers(body,map,focus,status=>{pack=status;syncOffline()},sub.signal);
  function focus(i){
   select(null);map.focus(i);layers.side(i);
   el('.an-title').textContent=i<0?'Аэродром':'Посадка '+map.field[i].course;
   if(el('.an-board').getBoundingClientRect().top<0)el('.an-board').scrollIntoView({block:'start'});
  }
  function measure(r,point){
   reset.hidden=!point;
   out.innerHTML=point?`<b>Замер · ${az(r.az)} · ${num(r.km,2)} км</b><small>${coord(point,5)}</small>`:
    `<b>Центр · WGS 84</b><small>${coord(p.center,7)}</small>`;
  }
  reset.onclick=()=>{map.clearPin();measure()};
  el('[data-nav="in"]').onclick=()=>map.zoom(1.5);
  el('[data-nav="out"]').onclick=()=>map.zoom(1/1.5);
  el('[data-nav="all"]').onclick=()=>select(null);
  for(const btn of main.querySelectorAll('[data-zone]'))btn.onclick=()=>{
   select(list.find(z=>z.id===+btn.dataset.zone));
   if(el('.an-board').getBoundingClientRect().top<0)el('.an-board').scrollIntoView({block:'start'});
  };
  function select(z){
   map.select(z);layers.side(null);turnState(null);measure();
   el('.an-title').textContent=z?'Зона №'+z.id:'Все зоны';
   for(const btn of main.querySelectorAll('[data-zone]'))btn.setAttribute('aria-pressed',String(+btn.dataset.zone===z?.id));
   if(!z){
    detail.innerHTML=`<p class="an-note">Выберите номер или нажмите на зону. Для замера нажмите по свободному месту карты.</p>
     <table class="an-zone-table"><thead><tr><th>№</th><th>Выход</th><th>Центр · Аз / D</th><th>Границы</th></tr></thead><tbody>
     ${list.map(t=>`<tr><td>${t.id}${t.approxCut?'*':''}</td><td>${t.exitM!=null?t.exitM+' м':'—'}</td>
      <td>${t.target?az(t.target[0])+' / '+t.target[1]+' км':'—'}</td>
      <td>${t.az.map(az).join('–')}<small>${t.km.join('–')} км</small></td></tr>`).join('')}</tbody></table>
     ${list.some(t=>t.approxCut)?'<p class="an-warn">* Срез угла нанесён приблизительно по снимку.</p>':''}`;
    return;
   }
   const points=outline(z,p.center),cross=z.az[1]<z.az[0];
   const center=z.target?geographic(p.center,polar(...z.target)):null;
   const computed=points.map(radial);
   const extent=key=>[Math.min(...computed.map(v=>v[key])),Math.max(...computed.map(v=>v[key]))].map(v=>num(v,2)).join('–');
   const labels=(z.places||[]).map(t=>{
    const r=radial(project(p.center,t.coord));
    return `<tr><td>${esc(t.name)}</td><td>${r.az==null?'—':num(r.az)+'°'}</td><td>${num(r.km,1)}</td></tr>`;
   });
   detail.innerHTML=`<div class="an-pair"><div>А истинный<b>${z.az.map(az).join(' – ')}</b></div><div>Дальность<b>${z.km.join('–')} км</b></div></div>
    ${z.target||z.exitM!=null?`<div class="an-pair an-heights"><div>Центр · Аз / D<b>${z.target?az(z.target[0])+' / '+z.target[1]+' км':'—'}</b></div><div>Высота выхода<b>${z.exitM!=null?z.exitM+' м':'—'}</b></div></div>`:''}
    ${center?`<p class="an-note">Центр · ${coord(center,6)}</p>`:''}
    ${z.vertices?`<p class="an-warn">Контур построен по ${points.length} точкам. По вершинам получаются ${extent('az')}° и ${extent('km')} км. На карте подписаны заданные границы.</p>`:''}
    ${cross?'<p class="an-note">Сектор пересекает 000°.</p>':''}
    ${z.approxCut?'<p class="an-warn">Пунктир — срез по снимку. Точные координаты двух вершин неизвестны.</p>':''}
    ${z.image?'<button type="button" class="an-shot" data-nav="review"><img alt=""><span>Сверить со снимком ↗</span></button>':''}
    ${labels.length?`<table><thead><tr><th>Ориентир</th><th>А ист.</th><th>Д, км</th></tr></thead><tbody>${labels.join('')}</tbody></table>`:''}
    <details><summary>${z.vertices?'Исходные вершины':'Расчётные вершины'}</summary>
    ${points.map((xy,i)=>`<p>${i+1} · ${z.approxCut&&(i===2||i===3)?'Срез · требуется уточнение':coord(z.vertices?.[i]||geographic(p.center,xy),6)}</p>`).join('')}
    <p>Стороны соединены прямыми. Координаты выведены для сверки.</p></details>`;
   if(z.image){
    el('.an-shot img').src=z.image;
    el('[data-nav="review"]').onclick=()=>inspect(main,p,z,esc);
   }
  }
  el('.an-key').hidden=!list.some(z=>z.target);
  positionPanel(body,p,map,sub.signal,()=>select(null));select(null);layers.start();
 }
 async function load(){
  let selected=null;
  try{
   const v=await localProfile();
   if(v)selected=validate(v);
  }catch{/* Основная схема доступна и без IndexedDB. */}
  if(signal.aborted)return;
  if(selected){stored=true;start(selected);saveOffline(null,true)}
  else await openDefault();
 }
 load();
 return ()=>{scope.abort();sub?.abort()};
}

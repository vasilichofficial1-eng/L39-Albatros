import {destinationBar,bindDestination} from './aero-diversion.js';
import {bindAlternates} from './aero-alternates.js';
import {bindRoutes,routeBar} from './aero-routes.js';
import {validate,geographic,norm,polar,limits} from './aero-geo.js';
import {chart} from './aero-map.js';
import {toolsBar,turnCard,bindApproaches} from './aero-approaches.js';
import {townSearch,bindTownSearch} from './aero-places.js';
import {fieldCard,bar,sources,bindLayers} from './aero-layers.js';
import {positionPanel,positionUI,followUI,deviceUI} from './aero-position.js';
import {reviewUI} from './aero-journal.js';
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
  const total=(pack?.total||0)+(pack?.features?.total||0)+(pack?.borders?1:0);
  const saved=(pack?.saved||0)+(pack?.features?.saved||0)+(pack?.borders?.seen?1:0);
  const running=pack?.running||pack?.features?.running||pack?.borders?.running;
  ready=baseReady&&saved===total;
  offline.disabled=saving||!!running;
  const label=running?'Карта '+Math.floor(100*saved/total)+'%':saving?'Загрузка…':'Сохранить офлайн';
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
     ${reviewUI}
     <div class="an-stage">
     ${isDefault?routeBar+destinationBar:''}
     <div class="an-canvas"><canvas aria-label="Карта маршрутов и пилотажных зон. Маршруты выбираются над картой, зоны — в списке."></canvas>
      ${deviceUI}
      ${followUI}
     </div>
     <div class="an-wide-tools">
       <button type="button" data-wide="in" aria-label="Увеличить масштаб">+</button>
       <button type="button" data-wide="out" aria-label="Уменьшить масштаб">−</button>
       <button type="button" data-wide="all">Обзор</button>
       <span class="an-wide-note">Учебная схема · не для полёта</span>
     </div></div>
     <div class="an-key"><span><b>№</b> Высота выхода</span><span><i></i> Центр · А / Д</span><span>Боковые · А</span><span>Ближняя и дальняя · Д, км</span></div>
     ${sources}
     <div class="an-readout"><div class="an-measure"></div><button type="button" class="an-btn" data-nav="reset" hidden>Сброс</button></div>
    </div>
    ${positionUI}
   </div>
   <aside class="an-side">
    <details class="an-help" data-arc-info hidden><summary>ИПУ и радиусы разворотов</summary><div></div></details>
    <div class="an-turn-slot"></div>
    <div class="an-town-slot"></div>
    <div class="an-field-slot"></div>
    <section class="an-list"><div class="an-flex"><h2>Пилотажные зоны</h2><span>${list.length}</span></div>
     <div class="an-chips">${list.map(z=>`<button type="button" aria-pressed="false" aria-label="Зона №${z.id}" data-zone="${z.id}">${z.id}${z.approxCut?'<i>*</i>':''}</button>`).join('')}</div>
     <div class="an-detail"></div>
    </section>
    <details class="an-help"><summary>Как читать схему</summary>
     <p>Для зон А и Д отсчитываются от КТА. На боковых границах указаны крайние истинные азимуты, на ближней и дальней — дальности в километрах. У многоугольников №1–9 это границы по вершинам, значения вдоль стороны могут меняться. Для круглых зон №10 и 11 указан радиус. В центре — номер, высота выхода и А / Д центра, если заданы. При увеличении видны подробные подписи. Нажмите на зону для приближения.</p>
     <p>«МРШ СВ» показывает №21 и 23 с общим первым участком. У №11 и №12 одинаковые пункты в обратном порядке. ИПУ заданы отдельно, поэтому линии различаются. Ромбы отмечают отдельные цели «Тр. Меклета», «Анапский» и «Аэродром». Повторное нажатие выключает выбранный слой.</p>
     <p>Засечки идут через каждые 5 км пути от ИПМ каждого маршрута. В путь входят прямые и дуги разворотов. На засечках и у пунктов А — истинный азимут от РСБН, Д — дальность от РСБН по поверхности WGS 84 в километрах. У засечек знак ≈ означает округление азимута до ближайших 2° и дальности до ближайших 5 км. При увеличении видны дополнительные подписи. Нажмите на засечку, чтобы увидеть пройденный путь и расчётные А и Д до десятых. ИПУ указан в начале участка в целых градусах от истинного севера. ИПУ маршрутов №11, 12, 21 и 23 взяты с учебных карточек. На остальных маршрутах углы рассчитаны по координатам WGS 84.</p>
     <p>Трассы выделены оранжевым, железные дороги чёрно-белым, реки синим. Кнопки над картой переключают каждый слой отдельно. При увеличении видны второстепенные дороги, ручьи и боковые пути. Данные OpenStreetMap могут быть неполными. Слои района сохраняются вместе с базовыми снимками и не зависят от положения устройства.</p>
     <p>«Система» показывает Т1 и Т2, «2×180» — Т3, Т4 и 14 засечек от РСБН. Для ПК 270° и ПК 90° порядок засечек обратный. При увеличении подпись 307°/10 означает азимут 307° и дальность 10 км. Каждая схема включается и выключается отдельно. При выключенных кнопках точки, дуги и соединительные линии скрыты.</p>
     <p>Нажмите по свободному месту для замера. Двигайте карту пальцем. Двумя пальцами можно менять масштаб и вращать карту. На компьютере перетаскивайте мышью с зажатым Shift. Нажмите на компас для возврата к северу. «Обзор» возвращает все зоны.</p>
     <p>«Запасные» → «Маршрут» соединяет текущую позицию и КТА прямой на карте. «Ось» приближает посадочные курсы, «Весь путь» возвращает оба конца линии. При потере позиции линия скрывается. В режиме «Демо» показан только учебный пример. Линия не учитывает рельеф, воздушное пространство или схему захода.</p>
     <p>Только для наземной проверки. Схема не содержит проверенных границ воздушного пространства, препятствий или высотных ограничений. Источник данных — ${bundled?'основная схема приложения':'выбранный локальный файл'}.</p>
     <p>«Включить позицию» закрепляет самолёт в центре. Карта поворачивается по направлению движения. Перетащите карту для свободного обзора. Значок самолёта внизу справа вернёт слежение и развернёт карту по пути. Кнопка над ним открывает карту на весь экран. «Демо» показывает вымышленные данные без обращения к геопозиции.</p>
     <p>ПУ — истинный путевой угол по данным устройства. Курс носа может отличаться из-за сноса. V — скорость относительно земли. H — высота над эллипсоидом WGS 84. Чтобы отсчитывать изменение высоты от своей точки, на земле нажмите «Установить 0 м» под картой. ΔH показывает разницу с зафиксированной высотой телефона. Рельеф под самолётом не учитывается. При потере сигнала ноль сохраняется, при отключении позиции или перезапуске приложения сбрасывается. «Вернуть H» снимает поправку. Трек и GPX сохраняют исходную высоту. Отсчёт высот выхода не задан. Сравнивать их с H напрямую нельзя. При отсутствии направления карта ориентируется на север, самолёт выделяется серым цветом и знаком вопроса. Прочерк означает отсутствие данных. Метка скрывается при ошибке, точности хуже 100 м или возрасте данных более 5 с.</p>
     <p>После первого включения позиция запускается при открытии карты. Снимите отметку «Позиция при открытии», чтобы отключить автозапуск. При потере сигнала поиск продолжается. Если координаты неточные, разрешите браузеру точную геопозицию в настройках телефона. Телефон сам оценивает точность, подмену координат схема не распознаёт.</p>
     <p>«Начать запись» сохраняет трек в журнале этого браузера. Нажмите «Стоп» для завершения, затем «На карте» для разбора по точкам. На линии пропущены участки без свежих данных. Когда экран заблокирован или приложение свёрнуто, запись приостанавливается. При возврате к открытой карте она продолжается. При выходе из раздела запись завершается. Без записи хранится временный след до 600 точек.</p>
     <p>Приложение не передаёт трек поставщику снимков. Базовые снимки сохраняются для фиксированного района. При ручном увеличении со связью загружаются более детальные фрагменты видимой области. При привязке к устройству и просмотре трека используются только сохранённые фрагменты. Откройте нужные места заранее. Галочка «Офлайн» относится к базовому комплекту. Переход в Google Maps открывает выбранную точку или центр видимой карты на внешнем сайте.</p>
    </details>
   </aside></div>`;
  const reset=el('[data-nav="reset"]'),out=el('.an-measure'),detail=el('.an-detail');
  const map=chart(el('canvas'),p,select,measure,sub.signal,
   status=>layers?.status(status),(url,on,info)=>layers?.move(url,on,info),openTurn);
  const site=!!map.field.length;
  const stage=el('.an-stage'),expand=el('[data-nav="expand"]');
  if(isDefault){
   bindRoutes(stage,map,el('[data-arc-info]'));
   function chooseAirport(a,route){
    select(null);
    if(!a){map.alternate(null);return}
    const source=route?position.routeSource():'';
    map.alternate(a,source);
    el('.an-title').textContent=a.name;
    out.innerHTML='<b>'+a.name+' · КТА</b><small>'+a.kta.label+'</small>';
    if(!stage.classList.contains('an-wide'))toBoard();
   }
   const show=bindAlternates(stage,chooseAirport,sub.signal);
   map.onAlternate(show,bindDestination(stage,map,show,chooseAirport));
  }
  el('.an-north').onclick=()=>map.north();
  function wide(on){
   stage.classList.toggle('an-wide',on);
   expand.setAttribute('aria-pressed',String(on));
   expand.setAttribute('aria-label',on?'Свернуть карту':'На весь экран');
   if(!on)stage.scrollIntoView({block:'nearest'});
  }
  expand.onclick=()=>wide(!stage.classList.contains('an-wide'));
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&stage.classList.contains('an-wide')&&!document.querySelector('dialog[open]'))wide(false);
  },{signal:sub.signal});
  for(const b of stage.querySelectorAll('[data-wide]'))b.onclick=()=>el('[data-nav="'+b.dataset.wide+'"]').click();
  el('.an-turn-slot').innerHTML=turnCard(map.turns);
  el('.an-town-slot').innerHTML=townSearch(map.spots,site);
  const turnState=bindApproaches(body,map,openTurn);
  function toBoard(){
   if(el('.an-board').getBoundingClientRect().top<0)el('.an-board').scrollIntoView({block:'start'});
  }
  function openTurn(groups,id=null){
   if(map.approach(groups,id)){
    layers.side(null);measure();showZone(null);
   }
   turnState(groups,id);
   el('.an-title').textContent=id?'Заход Т'+id:groups.map(g=>g.name).join(' · ')||'Карта';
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
  function measure(r,point,route=false){
   reset.hidden=!point;
   out.innerHTML=point?`<b>${route?'От РСБН':'Замер'} · ${az(r.az)} · ${route?Math.round(r.km):num(r.km,2)} км</b><small>${coord(point,5)}</small>`:
    `<b>${site?'КТА':'Центр'} · WGS 84</b><small>${coord(p.center,7)}</small>`;
  }
  reset.onclick=()=>{map.clearPin();measure()};
  el('[data-nav="in"]').onclick=()=>map.zoom(1.5);
  el('[data-nav="out"]').onclick=()=>map.zoom(1/1.5);
  el('[data-nav="all"]').onclick=()=>select(null);
  for(const btn of main.querySelectorAll('[data-zone]'))btn.onclick=()=>{
   select(list.find(z=>z.id===+btn.dataset.zone));
   if(el('.an-board').getBoundingClientRect().top<0)el('.an-board').scrollIntoView({block:'start'});
  };
  let position;
  function select(z){
   position?.closeReview();
   map.select(z);layers.side(null);measure();showZone(z);
  }
  function showZone(z){
   el('.an-title').textContent=z?'Зона №'+z.id:'Все зоны';
   for(const btn of main.querySelectorAll('[data-zone]'))btn.setAttribute('aria-pressed',String(+btn.dataset.zone===z?.id));
   if(!z){
    detail.innerHTML=`<p class="an-note">Выберите номер или нажмите на зону. Для замера нажмите по свободному месту карты.</p>
     <table class="an-zone-table"><thead><tr><th>№</th><th>Выход</th><th>Центр · Аз / D</th><th>Границы${isDefault?' / Н':''}</th></tr></thead><tbody>
     ${list.map(t=>`<tr><td>${t.id}${t.approxCut?'*':''}</td><td>${t.exitM!=null?t.exitM+' м':'—'}</td>
      <td>${t.target?az(t.target[0])+' / '+num(t.target[1])+' км':'—'}</td>
      <td>${t.radius?'R '+t.radius+' км':t.az.map(az).join('–')}<small>${t.minM!=null?t.minM+'–'+t.maxM+' м':t.km.join('–')+' км'}</small></td></tr>`).join('')}</tbody></table>
     ${list.some(t=>t.approxCut)?'<p class="an-warn">* Срез угла обозначен приблизительно.</p>':''}`;
    return;
   }
   const center=z.target?geographic(p.center,polar(...z.target)):null;
   detail.innerHTML=`${z.radius?'<p>Круг · R '+z.radius+' км</p>':'<div class="an-pair"><div>А истинный<b>'+z.az.map(az).join(' – ')+'</b></div><div>Дальность<b>'+z.km.map(x=>num(x)).join('–')+' км</b></div></div>'}
    ${z.minM!=null?'<p class="an-note">Н мин–макс · '+z.minM+'–'+z.maxM+' м</p>':''}
    ${z.target||z.exitM!=null?`<div class="an-pair an-heights"><div>Центр · Аз / D<b>${z.target?az(z.target[0])+' / '+num(z.target[1])+' км':'—'}</b></div><div>Высота выхода<b>${z.exitM!=null?z.exitM+' м':'—'}</b></div></div>`:''}
    ${center?`<p class="an-note">Центр · ${coord(center,6)}</p>`:''}
    ${z.vertices?'<p class="an-note">Контур по заданным вершинам. Подписаны заданные границы.</p>':''}
    ${z.approxCut?'<p class="an-warn">Пунктир обозначает приблизительный срез угла.</p>':''}`;
  }
  el('.an-key').hidden=!list.some(z=>z.target);
  select(null);
  position=positionPanel(body,p,map,sub.signal,()=>select(null));
  layers.start();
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

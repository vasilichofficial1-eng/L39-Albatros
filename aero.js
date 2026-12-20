import {validate,limits,geographic,outline,norm,project,radial} from './aero-geo.js';
import {chart} from './aero-map.js';
import {inspect} from './aero-review.js';
import {positionPanel} from './aero-position.js';
import {navOffline,localProfile} from './aero-store.js';

const num=(v,d=1)=>v.toFixed(d).replace('.',',');
const az=v=>v==null?'—':String(Math.round(norm(v))%360).padStart(3,'0')+'°';
const coord=([a,b],d=6)=>Math.abs(a).toFixed(d)+(a<0?'° S':'° N')+' · '+Math.abs(b).toFixed(d)+(b<0?'° W':'° E');
const rose=`<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor"><circle cx="50" cy="50" r="39" opacity=".45"/><circle cx="50" cy="50" r="32" stroke-dasharray="1.8 5.9"/><path d="M50 2v16M50 82v16M2 50h16m64 0h16"/><path d="M62 24 58 56 38 76 42 44Z" fill="#102737" stroke-width="2"/><path d="M62 24 58 56 42 44Z" fill="currentColor"/></svg>`;

export function mountAero(main,esc){
 const scope=new AbortController(),{signal}=scope;
 const el=s=>main.querySelector(s);
 let sub,stored=false,profile,ready=false;
 main.innerHTML=`<div class="an-page">
  <div class="an-top"><a href="#home" aria-label="К справочнику" class="an-back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12H4m7-7-7 7 7 7"/></svg></a>
   <div class="an-identity">${rose}<div><h1>Аэронавигатор</h1><small>Учебный режим · не для полёта</small></div></div>
   <div class="an-tools"><button type="button" class="an-btn" data-nav="offline">Офлайн</button>
    <button type="button" class="an-btn" data-nav="file" hidden>Профиль</button></div></div>
  <input type="file" accept=".json,application/json" hidden id="profilePicker">
  <div class="an-message" hidden role="status"></div>
  <div class="an-body"><p class="an-note">Читаем локальный профиль…</p></div>
 </div>`;
 const body=el('.an-body'),picker=el('#profilePicker'),file=el('[data-nav="file"]'),offline=el('[data-nav="offline"]');
 function message(s){
  if(signal.aborted)return;
  const box=el('.an-message');box.hidden=!s;box.textContent=s||'';
 }
 function offlineLabel(ok){
  ready=ok;offline.textContent=ok?'Офлайн ✓':'Сохранить офлайн';offline.classList.toggle('is-good',ok);
  offline.title=ok?'Приложение сохранено на устройстве':'Сохранить навигатор без книг';
 }
 navOffline().then(ok=>{if(!signal.aborted&&!offline.disabled)offlineLabel(ok)}).catch(()=>{});
 offline.onclick=async()=>{
  if(ready){message(stored?'Навигатор и профиль сохранены в этом браузере.':'Приложение сохранено. Для открытия схемы нужен местный файл зон.');return}
  offline.disabled=true;offline.textContent='Загрузка…';
  try{
   if(!await navOffline(true))throw Error();
   offlineLabel(true);
   message(stored?'Навигатор и профиль доступны без сети. Проверьте запуск в авиарежиме.':'Навигатор сохранён без книг. Для просмотра зон откройте личный файл.');
  }catch{offlineLabel(false);message('Не удалось проверить все файлы. Откройте приложение с сетью и повторите сохранение.')}
  finally{offline.disabled=false}
 };
 function empty(){
  sub?.abort();profile=null;file.hidden=true;
  body.innerHTML=`<div class="an-empty"><div>${rose}</div><h2>Откройте схему зон</h2>
  <p>Выберите личный файл JSON. В нём хранятся центр, границы и снимки. Приложение сохранит их в этом браузере.</p>
  <button type="button" class="an-btn filled" data-nav="open">Выбрать файл зон</button>
  <small>Файл остаётся на устройстве. Для работы без сети нажмите «Сохранить офлайн».</small></div>`;
  el('[data-nav="open"]').onclick=()=>picker.click();
 }
 file.onclick=()=>{
  const dialog=document.createElement('dialog');dialog.className='an-settings';
  dialog.innerHTML=`<h2>Личный профиль</h2><p>${coord(profile.center)}<br>Зон в файле · ${profile.zones.length}</p>
    <p>${stored?'Сохранён в этом браузере. На другом устройстве откройте файл заново.':'Доступен до закрытия схемы.'} Сохраните исходный файл на случай очистки данных.</p>
    <button type="button" class="an-btn filled" data-nav="swap">Выбрать другой файл</button>
    <button type="button" class="an-btn" data-nav="delete">Убрать профиль с устройства</button>
    <button type="button" class="an-btn" data-nav="close">Закрыть</button>`;
  main.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()};
  el('[data-nav="swap"]').onclick=()=>{dialog.close();picker.click()};
  el('[data-nav="delete"]').onclick=async e=>{
   if(!e.target.dataset.sure){e.target.dataset.sure='1';e.target.textContent='Подтвердить удаление из браузера';return}
   try{
    await localProfile('delete');
    if(signal.aborted)return;
    dialog.close();stored=false;empty();message('Профиль удалён из браузера. Исходный файл сохранён.');
   }catch{message('Не удалось удалить профиль из браузера.');dialog.close()}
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
  }catch(e){message(e instanceof SyntaxError?'Нужен файл зон в формате JSON. Предыдущий профиль не изменён.':e.message)}
 };
 function start(p){
  sub?.abort();sub=new AbortController();profile=p;file.hidden=false;
  const list=p.zones.slice().sort((a,b)=>a.id-b.id);
  body.innerHTML=`<div class="an-grid">
   <div class="an-left">
    <div class="an-board">
     <div class="an-chart-head"><div><strong class="an-title">Все зоны</strong><small>Истинный север ↑ · км</small></div>
      <button type="button" data-nav="all" class="an-btn">Обзор</button></div>
     <div class="an-canvas"><canvas aria-label="Схема зон. Выбрать зону можно кнопками в списке."></canvas>
      <div class="an-zoom"><button type="button" aria-label="Приблизить" data-nav="in">+</button><button type="button" aria-label="Отдалить" data-nav="out">−</button></div>
     </div>
     <div class="an-readout"><div class="an-measure"></div><button type="button" class="an-btn" data-nav="reset" hidden>Сброс</button></div>
    </div>
    <div class="an-pos"><div class="an-flex"><strong class="an-status" role="status">Геопозиция выключена</strong>
     <div class="an-tools"><button type="button" class="an-btn" data-nav="locate" hidden>К позиции</button><button type="button" class="an-btn" data-nav="pos" aria-pressed="false">Включить позицию</button></div>
    </div><div class="an-values"></div></div>
   </div>
   <aside class="an-side">
    <section class="an-list"><div class="an-flex"><h2>Пилотажные зоны</h2><span>${list.length}</span></div>
     <div class="an-chips">${list.map(z=>`<button type="button" aria-pressed="false" aria-label="Зона №${z.id}" data-zone="${z.id}">${z.id}${z.approxCut?'<i>*</i>':''}</button>`).join('')}</div>
     <div class="an-detail"></div>
    </section>
    <details class="an-help"><summary>Как читать схему</summary>
     <p>Азимуты отсчитаны от истинного севера по часовой стрелке. Дальности соответствуют вершинам. Стороны прямые в азимутальной равнопромежуточной проекции с центром в указанной точке. Между вершинами расстояние меняется.</p>
     <p>Нажмите по свободному месту для замера. Двигайте карту пальцем и меняйте масштаб двумя пальцами. «Обзор» возвращает все зоны.</p>
     <p>Только для наземной проверки. Схема не содержит проверенных границ воздушного пространства, препятствий или высотных ограничений. Данные получены из личного файла.</p>
     <p>Браузер выбирает источник позиции. Стрелка показывает путевой угол, круг — точку без известного направления. Высота относительно эллипсоида WGS 84. Метка скрывается при ошибке, точности хуже 100 м или возрасте данных более 5 с.</p>
     <p>След за последние 600 измерений хранится в памяти. При сворачивании и выходе позиционирование отключается, след очищается. Приложение не отсылает профиль или координаты на сервер.</p>
    </details>
   </aside></div>`;
  const reset=el('[data-nav="reset"]'),out=el('.an-measure'),detail=el('.an-detail');
  const map=chart(el('canvas'),p,select,measure,sub.signal);
  function measure(r,point){
   reset.hidden=!point;
   out.innerHTML=point?`<b>Замер · ${az(r.az)} · ${num(r.km,2)} км</b><small>${coord(point,5)}</small>`:
    `<b>Центр · WGS 84</b><small>${coord(p.center,7)}</small>`;
  }
  reset.onclick=()=>{map.clearPin();measure()};
  el('[data-nav="in"]').onclick=()=>map.zoom(1.5);
  el('[data-nav="out"]').onclick=()=>map.zoom(1/1.5);
  el('[data-nav="all"]').onclick=()=>select(null);
  for(const btn of main.querySelectorAll('[data-zone]'))btn.onclick=()=>select(list.find(z=>z.id===+btn.dataset.zone));
  function select(z){
   map.select(z);measure();
   el('.an-title').textContent=z?'Зона №'+z.id:'Все зоны';
   for(const btn of main.querySelectorAll('[data-zone]'))btn.setAttribute('aria-pressed',String(+btn.dataset.zone===z?.id));
   if(!z){
    detail.innerHTML=`<p class="an-note">Выберите номер или нажмите на зону. Для замера нажмите по свободному месту схемы.</p>
     <table><thead><tr><th>№</th><th>Азимуты</th><th>Дальность</th></tr></thead><tbody>
     ${list.map(t=>`<tr><td>${t.id}${t.approxCut?'*':''}</td><td>${t.az.map(az).join(' – ')}</td><td>${t.km.join('–')} км</td></tr>`).join('')}</tbody></table>
     ${list.some(t=>t.approxCut)?'<p class="an-warn">* Срез угла нанесён приблизительно по снимку.</p>':''}`;
    return;
   }
   const points=outline(z),cross=z.az[1]<z.az[0];
   const labels=(z.places||[]).map(t=>{
    const r=radial(project(p.center,t.coord));
    return `<tr><td>${esc(t.name)}</td><td>${r.az==null?'—':num(r.az)+'°'}</td><td>${num(r.km,1)}</td></tr>`;
   });
   detail.innerHTML=`<div class="an-pair"><div>А истинный<b>${z.az.map(az).join(' – ')}</b></div><div>Дальность<b>${z.km.join('–')} км</b></div></div>
    ${cross?'<p class="an-note">Сектор пересекает 000°.</p>':''}
    ${z.approxCut?'<p class="an-warn">Пунктир — срез по снимку. Точные координаты двух вершин неизвестны.</p>':''}
    ${z.image?'<button type="button" class="an-shot" data-nav="review"><img alt=""><span>Сверить со снимком ↗</span></button>':''}
    ${labels.length?`<table><thead><tr><th>Ориентир</th><th>А ист.</th><th>Д, км</th></tr></thead><tbody>${labels.join('')}</tbody></table>`:''}
    <details><summary>Расчётные вершины</summary>
    ${points.map((xy,i)=>`<p>${i+1} · ${z.approxCut&&(i===2||i===3)?'Срез · требуется уточнение':coord(geographic(p.center,xy),5)}</p>`).join('')}
    <p>Стороны соединены прямыми. Координаты выведены для сверки.</p></details>`;
   if(z.image){
    el('.an-shot img').src=z.image;
    el('[data-nav="review"]').onclick=()=>inspect(main,p,z,esc);
   }
  }
  positionPanel(body,p,map,sub.signal);select(null);
 }
 localProfile().then(v=>{
  if(signal.aborted)return;
  if(v){stored=true;start(validate(v))}else empty();
 }).catch(()=>{if(!signal.aborted){empty();message('Не удалось прочитать сохранённый профиль. Откройте файл на устройстве.')}});
 return ()=>{scope.abort();sub?.abort()};
}

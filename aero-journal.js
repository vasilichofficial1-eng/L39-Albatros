import {flightStore,recorder,duration,gpx,readTrack} from './aero-tracks.js';
import {limits} from './aero-geo.js';
import {bearing,heightLabel,speedLabel} from './aero-aircraft.js';

export const journalUI=`<section class="an-journal">
 <div class="an-flex"><h2>Журнал полётов</h2>
  <button type="button" class="an-btn" data-nav="record" aria-pressed="false">Начать запись</button>
 </div>
 <div class="an-record-state" role="status"></div>
 <div class="an-log-list"></div>
 <input type="file" accept=".gpx,application/gpx+xml" data-nav="gpx-file" hidden>
 <button type="button" class="an-import" data-nav="gpx-import">Импорт GPX</button>
 <small>Треки хранятся только в этом браузере. Для резервной копии сохраните GPX. Блокировка экрана ставит запись на паузу.</small>
</section>`;

export const reviewUI=`<section class="an-review" hidden>
 <div class="an-flex"><b></b><button type="button" class="an-btn" data-nav="end-review">Закрыть трек</button></div>
 <input type="range" min="0" step="1" aria-label="Точка записи">
 <div class="an-track-values"></div>
</section>`;

const stamp=time=>new Date(time).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
const distance=m=>(m/1000).toFixed(2).replace('.',',')+' км';
const stats=f=>duration(f.end-f.start)+' · '+distance(f.metres)+' · точек '+f.count+(f.gaps?' · разрывов '+f.gaps:'');
function download(points){
 const a=document.createElement('a');
 const url=URL.createObjectURL(new Blob([gpx(points)],{type:'application/gpx+xml'}));
 a.href=url;a.download='L39-'+new Date(points[0].time).toISOString().replace(/[:.]/g,'-')+'.gpx';
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function journal(root,map,signal,callbacks,store=flightStore()){
 const el=s=>root.querySelector(s);
 const record=el('[data-nav="record"]'),list=el('.an-log-list'),message=el('.an-record-state');
 const panel=el('.an-review'),slider=el('.an-review input'),values=el('.an-track-values');
 const picker=el('[data-nav="gpx-file"]'),load=el('[data-nav="gpx-import"]');
 let current=null,review=null,waiting=false,listVersion=0,actionVersion=0;
 function paint(){
  const f=current?.flight;
  record.setAttribute('aria-pressed',String(!!f));
  record.textContent=f?'Стоп':'Начать запись';
  record.disabled=waiting||!!review||callbacks.demo();
  load.hidden=waiting||!!f;
  list.hidden=!!f||waiting;
  if(f)message.textContent=f.count?stats(f):'Ожидание точной позиции. Запись начнётся автоматически.';
  callbacks.changed();
 }
 function seek(){
  const i=Number(slider.value),p=review.points[i];
  map.seek(i);
  const readings=[new Date(p.time).toLocaleTimeString('ru-RU'),'ПУ '+bearing(p.course),'H '+heightLabel(p.altitude),'V '+speedLabel(p.speed)];
  if(Number.isFinite(p.accuracy))readings.push('±'+Math.ceil(p.accuracy)+' м');
  values.textContent=readings.join(' · ')+(p.gap?' · после разрыва':'');
 }
 function closeReview(restore=true){
  actionVersion++;
  if(!review)return;
  review=null;panel.hidden=true;map.history(null);paint();
  callbacks.leave(restore);
 }
 function view(flight,points){
  if(!points.length)throw Error('Пустая запись');
  if(!review)callbacks.enter();
  review={flight,points};
  panel.hidden=false;
  el('.an-review b').textContent=(flight.imported?'GPX · ':'Архив · ')+stamp(flight.start);
  slider.max=String(points.length-1);slider.value=slider.max;
  map.history(points);seek();paint();
  panel.scrollIntoView({block:'start'});
 }
 slider.oninput=seek;
 el('[data-nav="end-review"]').onclick=()=>closeReview();
 async function action(kind,f){
  if(current||waiting||signal.aborted)return;
  const ticket=++actionVersion;
  try{
   if(kind==='delete'){
    if(!window.confirm('Удалить трек от '+stamp(f.start)+' с этого устройства?'))return;
    if(review?.flight.id===f.id)closeReview();
    await store.remove(f.id);
    if(!signal.aborted){message.textContent='Трек удалён';await refresh()}
    return;
   }
   const points=await store.read(f.id);
   if(ticket!==actionVersion||signal.aborted)return;
   if(kind==='export')download(points);else view(f,points);
  }catch{message.textContent='Не удалось открыть или изменить трек.'}
 }
 async function refresh(){
  const ticket=++listVersion;
  try{
   const flights=await store.list();
   if(signal.aborted||ticket!==listVersion)return;
   list.textContent=flights.length?'':'Пока нет записей';
   for(const f of flights.sort((a,b)=>b.start-a.start)){
    const row=document.createElement('div');
    row.className='an-log-row';
    row.innerHTML='<div><b></b><small></small></div><div class="an-log-actions"><button type="button">На карте</button><button type="button">GPX</button><button type="button">Удалить</button></div>';
    row.querySelector('b').textContent=stamp(f.start)+(f.imported?' · GPX':'');
    row.querySelector('small').textContent=stats(f);
    row.querySelectorAll('button').forEach((b,i)=>{b.onclick=()=>action(['view','export','delete'][i],f)});
    list.append(row);
   }
  }catch{if(!signal.aborted)list.textContent='Хранилище треков недоступно'}
 }
 async function finish(){
  if(!current)return;
  const result=current;current=null;waiting=true;
  message.textContent='Сохранение…';paint();
  const saved=await result.finish();
  if(signal.aborted)return;
  waiting=false;
  message.textContent=saved?'Трек сохранён · '+stats(result.flight):
   result.flight.count?'Ошибка записи. В журнале остались только сохранённые точки.':'Точных точек не было. Запись не создана.';
  paint();await refresh();
 }
 function start(){
  if(waiting||current||review||callbacks.demo()||signal.aborted)return;
  actionVersion++;
  if(!callbacks.enable())return;
  const id=crypto.randomUUID();
  current=recorder(store,id,()=>{if(current?.flight.id===id)finish()});
  callbacks.begin();paint();
 }
 record.onclick=()=>current?finish():start();
 load.onclick=()=>picker.click();
 picker.onchange=async()=>{
  const file=picker.files[0];picker.value='';
  if(!file||waiting||current||signal.aborted)return;
  const ticket=++actionVersion;
  waiting=true;paint();message.textContent='Читаем GPX…';
  try{
   if(file.size>limits.bytes)throw Error('Файл больше 18 МБ.');
   const xml=await file.text().catch(()=>{throw Error('Не удалось прочитать GPX. Сохраните файл на устройство и выберите его ещё раз.')});
   if(signal.aborted||ticket!==actionVersion)return;
   if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('GPX с описанием сущностей не поддерживается.');
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   const {flight,points}=readTrack(doc,callbacks.center,crypto.randomUUID());
   await store.import(flight,points);
   if(signal.aborted)return;
   message.textContent='Трек из GPX сохранён · '+stats(flight);
   if(ticket===actionVersion)view(flight,points);
   await refresh();
  }catch(e){message.textContent=e.name==='Error'?e.message:'Не удалось сохранить GPX на этом устройстве.'}
  finally{waiting=false;if(!signal.aborted)paint()}
 };
 signal.addEventListener('abort',()=>{
  const session=current;current=null;
  if(session)session.finish().then(()=>store.close());else store.close();
 },{once:true});
 refresh();
 return {
  start,finish,paint,closeReview,
  get reviewing(){return !!review},
  get recording(){return !!current},
  get flight(){return current?.flight},
  sample(f){if(current){current.push(f);paint()}},
  gap(){current?.gap()}
 };
}

import {checkedFix,limits,project,radial,polar,norm} from './aero-geo.js';
import {instruments,bearing,heightLabel,heightReading,speedLabel} from './aero-aircraft.js';
import {journal,journalUI} from './aero-journal.js';
import {duration} from './aero-tracks.js';

export const positionUI=`<div class="an-pos">
 <div class="an-flex">
  <strong class="an-status" role="status">Геопозиция выключена</strong>
  <div class="an-tools">
   <button type="button" class="an-btn" data-nav="demo" aria-pressed="false">Демо</button>
   <button type="button" class="an-btn" data-nav="pos" aria-pressed="false">Включить позицию</button>
  </div>
 </div>
 <div class="an-values"></div>
 <div class="an-altimeter" hidden>
  <div class="an-tools">
   <button type="button" class="an-btn" data-nav="zero">Установить 0 м</button>
   <button type="button" class="an-btn" data-nav="absolute" hidden>Вернуть H</button>
  </div>
  <small role="status" class="an-datum"></small>
 </div>
 <div class="an-device-options">
  <label><input type="checkbox" data-nav="auto">Позиция при открытии</label>
  <label><input type="checkbox" data-nav="awake" checked>Не гасить экран</label>
 </div>
 <small class="an-awake" hidden></small>
 ${journalUI}
</div>`;
export const deviceUI='<button class="an-north" type="button" aria-label="Север вверх" title="Север вверх · Shift и перетаскивание для поворота"></button><div class="an-signal" hidden></div>';
export const followUI=`<div class="an-map-actions">
 <button type="button" class="an-expand" data-nav="expand" aria-label="На весь экран" aria-pressed="false">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
   <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/><path d="M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3"/>
  </svg>
 </button>
 <button type="button" data-nav="locate" aria-label="Самолёт в центр, путь вверх" aria-pressed="false">
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10.6 4Q11 1 12 1t1.4 3l.4 5 8.2 5v2.2l-8-2.6-.4 5.2 2.8 2.1V23L12 21.7 7.6 23v-2.1l2.8-2.1-.4-5.2-8 2.6V14l8.2-5Z"/></svg>
 </button>
 </div>`;

// The optional visual example is local, explicitly labelled and mutually
// exclusive with geolocation. Never fill in missing device data from it.
export function example(seconds){
 const speed=360,r=4.6,az=norm(315+seconds*speed/3600/r*180/Math.PI);
 return {demo:true,xy:polar(az,r),accuracy:0,speed,course:norm(az+90),altitude:1100,vertical:null};
}
export function positionPanel(root,profile,map,signal,overview=()=>{},store){
 const el=s=>root.querySelector(s),status=el('.an-status'),out=el('.an-values');
 const nav=k=>el('[data-nav="'+k+'"]');
 const toggle=nav('pos'),loc=nav('locate'),demo=nav('demo');
 const altimeter=el('.an-altimeter'),zero=nav('zero'),absolute=nav('absolute'),datumNote=el('.an-datum');
 let datum=null;
 const modeText=el('.an-orientation'),flag=el('.an-demo-flag');
 const auto=nav('auto'),awake=nav('awake'),wakeNote=el('.an-awake'),badge=el('.an-signal');
 let watch=null,timer,version=0,last=null,track=[],active='',follow=false,trackUp=true;
 let lastTime=0,retryAt=0,suspended=false,wake=null,wakeVersion=0,restoreFollow=false,log;
 const key='l39:aero:'+window.location?.pathname.replace(/index\.html$/,'');
 function pref(name,fallback){
  try{return window.localStorage.getItem(key+name)??fallback}catch{return fallback}
 }
 function save(name,on){
  try{window.localStorage.setItem(key+name,on?'1':'0')}catch{/* Current tab only. */}
 }
 auto.checked=pref('auto','0')==='1';awake.checked=pref('awake','1')==='1';
 const fixed=(n,d=0)=>n.toFixed(d).replace('.',',');
 const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
 const board=el('.an-board');
 const showMap=()=>{if(board.getBoundingClientRect().top<0)board.scrollIntoView({block:'start'})};
 map.onMode(m=>{
  follow=m.follow;trackUp=m.trackUp;
  press(loc,follow);
  const title=m.rotating?'Путь вверх · ПУ ист.':follow&&trackUp?'Север вверх · нет ПУ':m.frozen?'Вверх '+bearing(m.frozen)+' · вручную':'Север вверх · км';
  if(modeText.textContent!==title)modeText.textContent=title;
 });
 function heightControls(){
  altimeter.hidden=active!=='device'||!!log?.reviewing;
  zero.disabled=!last||!!checkedFix(last)||!Number.isFinite(last.coords.altitude);
  absolute.hidden=datum===null;
  const message=(zero.disabled?'Ждём высоту от телефона. ':'')+(datum===null?
   'Установите ноль на земле для отсчёта ΔH.':'Ноль ΔH установлен на '+heightLabel(datum)+' WGS 84. Журнал сохраняет исходную высоту.');
  if(datumNote.textContent!==message)datumNote.textContent=message;
 }
 function updateBadge(){
  heightControls();
  const f=log?.flight;
  const accuracy=last?'±'+Math.ceil(last.coords.accuracy)+' м':status.textContent;
  badge.hidden=!active&&!log?.reviewing;
  badge.setAttribute('data-state',log?.reviewing?'archive':!last?'waiting':f?'recording':'ok');
  badge.textContent=active==='demo'?'ДЕМО':log?.reviewing?'АРХИВ · трек':(f?(last?'● Запись ':'● Пауза ')+duration(f.count?f.end-f.start:0)+' · ':'')+accuracy;
  loc.hidden=!!log?.reviewing;
  out.hidden=!!log?.reviewing;
 }
 function reset(msg,clear=false){
  last=null;status.textContent=msg;out.textContent='';
  status.classList.remove('is-good');
  if(clear)track=[];else if(track.at(-1))track.push(null);
  log?.gap();map.update(null,track);updateBadge();
 }
 function releaseScreen(){
  wakeVersion++;wakeNote.hidden=true;
  const handle=wake;wake=null;
  if(handle)handle.release().catch(()=>{});
 }
 async function keepScreen(){
  releaseScreen();
  if(!awake.checked||active!=='device'||suspended||document.hidden||signal.aborted)return;
  const token=wakeVersion;
  wakeNote.hidden=false;
  wakeNote.textContent='Запрашиваем активный экран…';
  try{
   const lock=await navigator.wakeLock.request('screen');
   if(token!==wakeVersion){await lock.release();return}
   wake=lock;wakeNote.textContent='Экран остаётся включённым, пока карта открыта.';
   lock.addEventListener('release',()=>{
    if(wake!==lock)return;
    wake=null;wakeNote.textContent='Телефон снял удержание экрана. Возможна автоблокировка.';
   },{once:true});
  }catch{
   if(token===wakeVersion)wakeNote.textContent='Телефон не разрешил удерживать экран. Возможна автоблокировка.';
  }
 }
 function clearWatch(){
  version++;clearInterval(timer);
  if(watch!==null)navigator.geolocation.clearWatch(watch);
  watch=null;
 }
 function stop(msg='Геопозиция выключена'){
  const wasDemo=active==='demo';
  active='';suspended=false;lastTime=0;datum=null;
  clearWatch();releaseScreen();log?.finish();
  toggle.textContent='Включить позицию';press(toggle,false);
  demo.textContent='Демо';press(demo,false);demo.hidden=false;
  flag.hidden=true;map.lock(false,true);
  reset(msg,true);
  log?.paint();
  if(wasDemo&&!signal.aborted)overview();
 }
 function attach(which){
  if(active)stop();
  active=which;flag.hidden=which!=='demo';
  demo.hidden=which==='device';
  map.lock(true,true);showMap();log?.paint();
 }
 function measured(pos){
  const c=pos.coords,xy=project(profile.center,[c.latitude,c.longitude]);
  return {xy,time:pos.timestamp,lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,...instruments(c)};
 }
 function show(f,sample=true){
  if(!f.demo&&datum!==null)f={...f,datum};
  const {az,km}=radial(f.xy);
  const alt=heightLabel(f.altitude)+(f.vertical!=null&&f.altitude!=null?' ±'+f.vertical+' м':'');
  const parts=[['ПУ истинный',bearing(f.course)],['Путевая скорость',speedLabel(f.speed)],['Высота WGS 84',alt],
   ['А от центра',az===null||km<=f.accuracy/1000?'—':fixed(az,1)+'°'],['До центра',fixed(km,2)+' км']];
  if(Number.isFinite(f.datum))parts.splice(2,0,['ΔH от нуля',heightReading(f)[1]]);
  const html=parts.map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('');
  if(out.innerHTML!==html)out.innerHTML=html;
  if(sample){
   track.push(f.xy);
   if(!log.recording&&track.length>600)track=track.slice(-600);
   if(!f.demo)log.sample(f);
  }
  map.update(f,track);
 }
 function changeDatum(set){
  if(active!=='device'||log?.reviewing||signal.aborted)return;
  const current=last&&!checkedFix(last);
  if(set&&(!current||!Number.isFinite(last.coords.altitude))){heightControls();return}
  datum=set?last.coords.altitude:null;
  if(current)show(measured(last),false);
  heightControls();
 }
 zero.onclick=()=>changeDatum(true);
 absolute.onclick=()=>changeDatum(false);
 function refresh(){
  if(active!=='device'||suspended||document.hidden)return;
  if(!last){
   if(Date.now()>=retryAt)observe();
   return;
  }
  const err=checkedFix(last);
  if(err){reset(err+' · ищем сигнал');observe();return}
  const age=Math.max(0,(Date.now()-last.timestamp)/1000);
  status.textContent='Устройство · ±'+Math.ceil(last.coords.accuracy)+' м · '+fixed(age,1)+' с';
  updateBadge();
 }
 function observe(){
  if(active!=='device'||suspended||document.hidden||signal.aborted)return;
  clearWatch();
  const ticket=version;
  retryAt=Date.now()+12000;
  timer=setInterval(refresh,500);
  try{
   const handle=navigator.geolocation.watchPosition(pos=>{
    if(ticket!==version||document.hidden||signal.aborted)return;
    if(pos.timestamp<=lastTime)return;
    const err=checkedFix(pos);
    if(err)return reset(err+' · ждём уточнения');
    if(last&&pos.timestamp-last.timestamp>limits.age)reset('Перерыв связи');
    const fix=measured(pos);
    if(Math.hypot(...fix.xy)>1000)return reset('Дальше 1 000 км от центра схемы');
    last=pos;lastTime=pos.timestamp;status.classList.add('is-good');
    show(fix);refresh();
   },err=>{
    if(ticket!==version||signal.aborted)return;
    if(err.code===1){
     auto.checked=false;save('auto',false);stop('Разрешите точную геопозицию в настройках браузера');
    }else{
     reset(err.code===3?'Нет свежих данных · ищем сигнал':'Позиция недоступна · повторяем');
     retryAt=Date.now()+4000;
    }
   },{enableHighAccuracy:true,maximumAge:0,timeout:10000});
   if(ticket===version)watch=handle;
   else navigator.geolocation.clearWatch(handle);
  }catch{stop('Геопозиция недоступна')}
 }
 function start(remember=true){
  if(!window.isSecureContext||!navigator.geolocation){
   stop('Нужны HTTPS и доступ к геопозиции');return false;
  }
  log.closeReview(false);
  if(remember){auto.checked=true;save('auto',true)}
  attach('device');
  reset('Ищем точную позицию…',true);
  toggle.textContent='Отключить позицию';press(toggle,true);
  suspended=document.hidden;
  observe();keepScreen();
  return active==='device';
 }
 function preview(){
  log.closeReview(false);
  overview();attach('demo');const ticket=++version;
  reset('Демо · пример показаний',true);demo.textContent='Стоп';press(demo,true);
  const since=performance.now();
  const tick=()=>{if(ticket===version&&!document.hidden)show(example((performance.now()-since)/1000))};
  tick();timer=setInterval(tick,200);
 }
 log=journal(root,map,signal,{
  center:profile.center,
  demo:()=>active==='demo',
  enable:()=>active==='device'||start(false),
  begin(){
   track=[];map.lock(true,trackUp);showMap();
   if(last&&!checkedFix(last))show(measured(last));
   else map.update(null,track);
  },
  changed:updateBadge,
  enter(){
   if(active==='demo')stop();
   restoreFollow=follow;overview();el('.an-title').textContent='Трек полёта';
  },
  leave(restore){
   if(restore){overview();if(active==='device'&&restoreFollow)map.lock(true,trackUp)}
  }
 },store);
 toggle.onclick=()=>{
  if(active==='device'){auto.checked=false;save('auto',false);stop()}
  else start();
 };
 auto.onchange=()=>{
  save('auto',auto.checked);
  if(auto.checked&&active!=='device')start();
 };
 awake.onchange=()=>{save('awake',awake.checked);keepScreen()};
 demo.onclick=()=>active==='demo'?stop():preview();
 loc.onclick=()=>{
  if(!active)start(false);
  else map.lock(true,true);
 };
 function pause(){
  if(active==='demo')return stop();
  if(active!=='device'||suspended)return;
  suspended=true;clearWatch();releaseScreen();reset('Пауза · карта свёрнута');
 }
 function resume(){
  if(!suspended||document.hidden||active!=='device')return;
  suspended=false;reset('Ищем точную позицию…');observe();keepScreen();
 }
 document.addEventListener('visibilitychange',()=>document.hidden?pause():resume(),{signal});
 window.addEventListener('pagehide',pause,{signal});
 window.addEventListener('pageshow',resume,{signal});
 signal.addEventListener('abort',()=>stop(),{once:true});
 log.paint();
 if(auto.checked)start();
 return {stop,closeReview:()=>log.closeReview(false),routeSource(){
  if(active==='demo')return 'demo';
  if(active!=='device')start(false);
  return 'device';
 }};
}

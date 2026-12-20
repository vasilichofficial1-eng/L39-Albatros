import {checkedFix,limits,project,radial,polar,norm} from './aero-geo.js';
import {instruments,bearing,heightLabel,speedLabel} from './aero-aircraft.js';

export const positionUI=`<div class="an-pos">
 <div class="an-flex">
  <strong class="an-status" role="status">Геопозиция выключена</strong>
  <div class="an-tools">
   <button type="button" class="an-btn" data-nav="demo" aria-pressed="false">Демо</button>
   <button type="button" class="an-btn" data-nav="pos" aria-pressed="false">Включить позицию</button>
  </div>
 </div>
 <div class="an-values"></div>
</div>`;
export const followUI=`<div class="an-follow" hidden>
 <button type="button" data-nav="locate" aria-pressed="false">Самолёт в центре</button>
 <button type="button" data-nav="turn" aria-pressed="false">Путь вверх</button>
 </div>`;

// The optional visual example is local, explicitly labelled and mutually
// exclusive with geolocation. Never fill in missing device data from it.
export function example(seconds){
 const speed=360,r=4.6,az=norm(315+seconds*speed/3600/r*180/Math.PI);
 return {demo:true,xy:polar(az,r),accuracy:0,speed,course:norm(az+90),altitude:1100,vertical:null};
}
export function positionPanel(root,profile,map,signal,overview=()=>{}){
 const el=s=>root.querySelector(s),status=el('.an-status'),out=el('.an-values');
 const nav=k=>el('[data-nav="'+k+'"]');
 const toggle=nav('pos'),loc=nav('locate'),turn=nav('turn'),demo=nav('demo');
 const modeText=el('.an-orientation'),controls=el('.an-follow'),flag=el('.an-demo-flag');
 let watch=null,timer,version=0,last=null,track=[],active='',follow=false,trackUp=true;
 const fixed=(n,d=0)=>n.toFixed(d).replace('.',',');
 const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
 const board=el('.an-board');
 const showMap=()=>{if(board.getBoundingClientRect().top<0)board.scrollIntoView({block:'start'})};
 map.onMode(m=>{
  follow=m.follow;trackUp=m.trackUp;
  press(loc,follow);press(turn,follow&&trackUp);
  const title=m.rotating?'Путь вверх · ПУ ист.':follow&&trackUp?'Север вверх · нет ПУ':'Север вверх · км';
  if(modeText.textContent!==title)modeText.textContent=title;
 });
 function reset(msg,clear=false){
  last=null;status.textContent=msg;out.textContent='';
  status.classList.remove('is-good');
  if(clear)track=[];else if(track.at(-1))track.push(null);
  map.update(null,track);
 }
 function stop(msg='Геопозиция выключена'){
  const wasDemo=active==='demo';
  version++;active='';
  if(watch!==null)navigator.geolocation.clearWatch(watch);
  watch=null;clearInterval(timer);
  toggle.textContent='Включить позицию';press(toggle,false);
  demo.textContent='Демо';press(demo,false);demo.hidden=false;
  controls.hidden=true;flag.hidden=true;map.lock(false,true);
  reset(msg,true);
  if(wasDemo&&!signal.aborted)overview();
 }
 function attach(which){
  if(active)stop();
  active=which;controls.hidden=false;flag.hidden=which!=='demo';
  demo.hidden=which==='device';
  map.lock(true,true);showMap();
 }
 function show(f){
  const {az,km}=radial(f.xy);
  const alt=heightLabel(f.altitude)+(f.vertical!=null&&f.altitude!=null?' ±'+f.vertical+' м':'');
  const parts=[['ПУ истинный',bearing(f.course)],['Путевая скорость',speedLabel(f.speed)],['Высота WGS 84',alt],
   ['А от центра',az===null||km<=f.accuracy/1000?'—':fixed(az,1)+'°'],['До центра',fixed(km,2)+' км']];
  const html=parts.map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('');
  if(out.innerHTML!==html)out.innerHTML=html;
  track.push(f.xy);if(track.length>600)track.shift();
  map.update(f,track);
 }
 function refresh(){
  if(!last)return;
  const err=checkedFix(last);
  if(err){reset(err);return}
  const age=Math.max(0,(Date.now()-last.timestamp)/1000);
  status.textContent='Устройство · ±'+Math.ceil(last.coords.accuracy)+' м · '+fixed(age,1)+' с';
 }
 function start(){
  if(!window.isSecureContext||!navigator.geolocation)return stop('Нужны HTTPS и доступ к геопозиции');
  attach('device');const ticket=++version;
  reset('Запрашиваем позицию…',true);
  toggle.textContent='Отключить позицию';press(toggle,true);
  timer=setInterval(refresh,500);
  try{
   watch=navigator.geolocation.watchPosition(pos=>{
    if(ticket!==version||document.hidden)return;
    if(last&&pos.timestamp<=last.timestamp)return;
    const err=checkedFix(pos);
    if(err)return reset(err);
    if(last&&pos.timestamp-last.timestamp>limits.age)reset('Перерыв связи');
    const c=pos.coords,point=[c.latitude,c.longitude],xy=project(profile.center,point);
    if(Math.hypot(...xy)>1000)return reset('Дальше 1 000 км от центра схемы');
    last=pos;status.classList.add('is-good');
    show({xy,accuracy:c.accuracy,...instruments(c)});refresh();
   },err=>{
    if(ticket!==version)return;
    if(err.code===1)stop('Доступ запрещён в настройках браузера');
    else reset(err.code===3?'Нет свежих данных · ждём позицию':'Позиция недоступна');
   },{enableHighAccuracy:true,maximumAge:0,timeout:10000});
  }catch{stop('Геопозиция недоступна')}
 }
 function preview(){
  overview();attach('demo');const ticket=++version;
  reset('Демо · пример показаний',true);demo.textContent='Стоп';press(demo,true);
  const since=performance.now();
  const tick=()=>{if(ticket===version&&!document.hidden)show(example((performance.now()-since)/1000))};
  tick();timer=setInterval(tick,200);
 }
 toggle.onclick=()=>active==='device'?stop():start();
 demo.onclick=()=>active==='demo'?stop():preview();
 loc.onclick=()=>map.lock(!follow,trackUp);
 turn.onclick=()=>map.lock(true,!follow||!trackUp);
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&active)stop('Позиция отключена при сворачивании');
 },{signal});
 window.addEventListener('pagehide',()=>stop(),{signal});
 signal.addEventListener('abort',()=>stop(),{once:true});
 return stop;
}

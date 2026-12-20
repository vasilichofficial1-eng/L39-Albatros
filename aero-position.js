import {checkedFix,limits,project,radial} from './aero-geo.js';

export function positionPanel(root,profile,map,signal){
 const el=s=>root.querySelector(s),status=el('.an-status'),out=el('.an-values');
 const toggle=el('[data-nav="pos"]'),loc=el('[data-nav="locate"]');
 let watch=null,timeout,version=0,last=null,track=[],active=false;
 const fixed=(n,d=0)=>n.toFixed(d).replace('.',',');
 function reset(msg,clear=false){
  last=null;status.textContent=msg;out.textContent='';loc.hidden=true;
  status.classList.remove('is-good');
  if(clear)track=[];else if(track.at(-1))track.push(null);
  map.update(null,track);
 }
 function stop(msg='Геопозиция выключена'){
  version++;active=false;
  if(watch!==null)navigator.geolocation.clearWatch(watch);
  watch=null;clearInterval(timeout);
  toggle.textContent='Включить позицию';toggle.setAttribute('aria-pressed','false');
  reset(msg,true);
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
  const ticket=++version;
  active=true;reset('Запрашиваем позицию…',true);
  toggle.textContent='Отключить позицию';toggle.setAttribute('aria-pressed','true');
  timeout=setInterval(refresh,500);
  try{
   watch=navigator.geolocation.watchPosition(pos=>{
    if(ticket!==version||document.hidden)return;
    if(last&&pos.timestamp<=last.timestamp)return;
    const err=checkedFix(pos);
    if(err)return reset(err);
    if(last&&pos.timestamp-last.timestamp>limits.age)reset('Перерыв связи');
    const c=pos.coords,point=[c.latitude,c.longitude],xy=project(profile.center,point);
    if(Math.hypot(...xy)>1000)return reset('Дальше 1 000 км от центра схемы');
    const {az,km}=radial(xy);
    const course=c.speed!==0&&Number.isFinite(c.heading)&&c.heading>=0&&c.heading<360?c.heading:null;
    const speed=Number.isFinite(c.speed)&&c.speed>=0?fixed(c.speed*3.6)+' км/ч':'—';
    const heading=course===null?'—':Math.round(course)%360+'°';
    const alt=Number.isFinite(c.altitude)&&Number.isFinite(c.altitudeAccuracy)?fixed(c.altitude)+' ±'+Math.ceil(c.altitudeAccuracy)+' м':'—';
    last=pos;track.push(xy);if(track.length>600)track.shift();
    loc.hidden=false;status.classList.add('is-good');
    out.innerHTML=[['А от центра',az===null||km<=c.accuracy/1000?'—':fixed(az,1)+'°'],['До центра',fixed(km,2)+' км'],['Путевой угол',heading],['Скорость',speed],['Высота WGS 84',alt]].map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('');
    map.update({xy,accuracy:c.accuracy,course},track);refresh();
   },err=>{
    if(ticket!==version)return;
    if(err.code===1)stop('Доступ запрещён в настройках браузера');
    else reset(err.code===3?'Нет свежих данных · ждём позицию':'Позиция недоступна');
   },{enableHighAccuracy:true,maximumAge:0,timeout:10000});
  }catch{stop('Геопозиция недоступна')}
 }
 toggle.onclick=()=>active?stop():start();loc.onclick=map.locate;
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&active)stop('Позиция отключена при сворачивании');
 },{signal});
 window.addEventListener('pagehide',()=>stop(),{signal});
 signal.addEventListener('abort',()=>stop());
 return stop;
}

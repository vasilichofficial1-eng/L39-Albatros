import {WGS84} from './lib/geodesic-2.2.js';
import {limits} from './aero-geo.js';

// All distances are between consecutive accepted fixes within a segment.
export function newFlight(id){
 return {id,start:null,end:null,count:0,gaps:0,metres:0};
}
export function appendFix(flight,previous,fix,interrupted=false,maxInterval=limits.age){
 if(previous&&fix.time<=previous.time)return null;
 const gap=!!previous&&(interrupted||fix.time-previous.time>maxInterval);
 const {time,lat,lon,altitude,speed,course,accuracy,vertical}=fix;
 const point={time,lat,lon,altitude,speed,course,accuracy,vertical,gap};
 if(!previous)flight.start=time;
 else if(gap)flight.gaps++;
 else flight.metres+=WGS84.Inverse(previous.lat,previous.lon,lat,lon).s12;
 flight.end=time;flight.count++;
 return point;
}
export function duration(ms){
 const sec=Math.max(0,Math.floor(ms/1000));
 return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function gpx(points){
 const xml=['<?xml version="1.0" encoding="UTF-8"?>',
  '<gpx version="1.1" creator="L39-Albatros" xmlns="http://www.topografix.com/GPX/1/1" xmlns:l39="urn:l39:track:1">',
  '<trk><name>Л-39 · '+new Date(points[0].time).toISOString()+'</name><trkseg>'];
 for(const [i,p] of points.entries()){
  if(i&&p.gap)xml.push('</trkseg><trkseg>');
  xml.push('<trkpt lat="'+p.lat+'" lon="'+p.lon+'">');
  if(Number.isFinite(p.altitude))xml.push('<ele>'+p.altitude+'</ele>');
  xml.push('<time>'+new Date(p.time).toISOString()+'</time><extensions>');
  for(const [key,val] of [['accuracyM',p.accuracy],['speedKmh',p.speed],['trackDeg',p.course],['verticalM',p.vertical]]){
   if(Number.isFinite(val))xml.push('<l39:'+key+'>'+val+'</l39:'+key+'>');
  }
  xml.push('</extensions></trkpt>');
 }
 xml.push('</trkseg></trk></gpx>');
 return xml.join('\n');
}

// An imported track is a historical document, never a live position. Use
// its own segment boundaries because sampling intervals differ by recorder.
export function readTrack(doc,center,id){
 if(doc.documentElement?.localName!=='gpx')throw Error('Нужен файл GPX.');
 const flight={...newFlight(id),imported:true},points=[];
 const numeric=s=>s?.trim()&&Number.isFinite(Number(s))?Number(s):null;
 const children=(node,key)=>Array.from(node.children).filter(n=>n.localName===key);
 for(const trk of children(doc.documentElement,'trk'))for(const segment of children(trk,'trkseg')){
  let first=true;
  for(const node of children(segment,'trkpt')){
   if(points.length>=50000)throw Error('В файле больше 50 000 точек.');
   const lat=numeric(node.getAttribute('lat')),lon=numeric(node.getAttribute('lon'));
   const time=Date.parse(children(node,'time')[0]?.textContent);
   if(lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180||!Number.isFinite(time))
    throw Error('Проверьте координаты и время точек в GPX.');
   if(WGS84.Inverse(...center,lat,lon).s12>1000000)throw Error('Трек выходит за пределы 1 000 км от центра схемы.');
   const ext=children(node,'extensions')[0];
   const field=key=>ext?numeric(children(ext,key)[0]?.textContent):null;
   const fix={lat,lon,time,altitude:numeric(children(node,'ele')[0]?.textContent),
    speed:field('speedKmh'),course:field('trackDeg'),accuracy:field('accuracyM'),vertical:field('verticalM')};
   const p=appendFix(flight,points.at(-1),fix,first,Infinity);
   if(!p)throw Error('Точки GPX должны идти по возрастанию времени.');
   points.push(p);first=false;
  }
 }
 if(!points.length)throw Error('В GPX нет точек трека с отметками времени.');
 return {flight,points};
}

// Separate from the application caches. Each commit writes just one sample
// and its matching summary, so a killed tab leaves a readable partial flight.
export function flightStore(){
 let connection;
 function open(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   const req=indexedDB.open('albatros:flights:'+location.pathname.replace(/index\.html$/,''),1);
   req.onupgradeneeded=()=>{
    req.result.createObjectStore('flights',{keyPath:'id'});
    req.result.createObjectStore('points');
   };
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
    const db=req.result;
    db.onversionchange=()=>{db.close();connection=null};
    db.onclose=()=>{connection=null};
    resolve(db);
   };
  }).catch(e=>{connection=null;throw e});
  return connection;
 }
 async function transaction(write,run){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(['flights','points'],write?'readwrite':'readonly');
   tx.onabort=()=>reject(tx.error);
   try{
    const req=run(tx.objectStore('flights'),tx.objectStore('points'));
    tx.oncomplete=()=>resolve(req?.result);
   }catch(e){tx.abort();reject(e)}
  });
 }
 const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
 return {
  list:()=>transaction(false,flights=>flights.getAll()),
  read:id=>transaction(false,(_,points)=>points.getAll(range(id))),
  import:(flight,samples)=>transaction(true,(flights,points)=>{
   flights.add(flight);
   samples.forEach((p,i)=>points.add(p,[flight.id,i+1]));
  }),
  write(summary,point){
   const snapshot={...summary};
   return transaction(true,(flights,points)=>{
    points.add(point,[snapshot.id,snapshot.count]);
    flights.put(snapshot);
   });
  },
  remove:id=>transaction(true,(flights,points)=>{
   points.delete(range(id));flights.delete(id);
  }),
  close(){connection?.then(db=>db.close(),()=>{});connection=null}
 };
}

// A failed write must not be followed by a summary claiming missing samples.
export function recorder(store,id,onError){
 const flight=newFlight(id);
 let previous=null,broken=false,failed=false,pending=Promise.resolve();
 return {
  flight,
  gap(){broken=true},
  push(fix){
   if(failed||fix.demo)return;
   const point=appendFix(flight,previous,fix,broken);
   if(!point)return;
   previous=point;broken=false;
   const summary={...flight};
   pending=pending.then(()=>failed?undefined:store.write(summary,point)).catch(()=>{
    failed=true;onError();
   });
  },
  async finish(){await pending;return !failed&&flight.count>0}
 };
}

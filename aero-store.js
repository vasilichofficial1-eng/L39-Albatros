import {townFile} from './aero-boundaries.js';
import {prepare} from './offline.js';
import {validate} from './aero-geo.js';

export const zoneFile='data/L39-Zones.json';
export async function defaultZones(signal){
 const response=await fetch('./'+zoneFile,{signal,cache:'no-cache'});
 if(!response.ok||response.status===206)throw Error('Схема недоступна');
 const profile=validate(await response.clone().json());
 return {profile,response};
}
export function navFile(f){
 return !f.includes('/')||f===zoneFile||f===townFile||/^data\/(catalog|figures)\.json$/.test(f)||
  /^lib\/geodesic-/.test(f)||/^assets\/(icon|manrope|flight\.webp)/.test(f);
}

// Keep the imported object separate from the static, versioned service worker cache.
export async function localProfile(action='read',value){
 const databaseName='albatros:local:'+location.pathname.replace(/index\.html$/,'');
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open(databaseName,1);
  req.onupgradeneeded=()=>req.result.createObjectStore('local');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('local',action==='read'?'readonly':'readwrite');
   const s=tx.objectStore('local');
   const r=action==='read'?s.get('zones'):action==='delete'?s.delete('zones'):s.put(value,'zones');
   tx.oncomplete=()=>resolve(r.result);
   tx.onabort=()=>reject(tx.error);
  });
 }finally{db.close()}
}
export async function navOffline(save=false,zoneResponse=null){
 const {files,cache}=await prepare();
 const needed=files.filter(navFile);
 if(!needed.includes(zoneFile))throw Error('Требуется обновить приложение');
 const zoneUrl=new URL(zoneFile,location.href).href;
 const urls=needed.map(k=>new URL(k,location.href).href);
 const have=new Set((await cache.keys()).map(k=>k.url));
 const missing=urls.filter(u=>!have.has(u));
 if(!save)return !missing.length;
 while(missing.length){
  await Promise.all(missing.splice(0,4).map(async u=>{
   const r=u===zoneUrl&&zoneResponse?zoneResponse:await fetch(u,{cache:'no-cache'});
   if(!r.ok||r.status===206)throw Error('Не удалось загрузить приложение.');
   if(u===zoneUrl&&!zoneResponse)validate(await r.clone().json());
   await cache.put(u,r);
  }));
 }
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 return navOffline(false);
}

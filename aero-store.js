import {prepare} from './offline.js';

// Keep the imported object separate from the static, versioned service worker cache.
const databaseName='albatros:local:'+location.pathname.replace(/index\.html$/,'');
export async function localProfile(action='read',value){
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
export async function navOffline(save=false){
 const {files,cache}=await prepare();
 const needed=files.filter(f=>!f.includes('/')||/^data\/(catalog|figures)\.json$/.test(f)||
  /^lib\/geodesic-/.test(f)||/^assets\/(icon|manrope|flight\.webp)/.test(f));
 const urls=needed.map(k=>new URL(k,location.href).href);
 const have=new Set((await cache.keys()).map(k=>k.url));
 const missing=urls.filter(u=>!have.has(u));
 if(!save)return !missing.length;
 while(missing.length){
  await Promise.all(missing.splice(0,4).map(async u=>{
   const r=await fetch(u,{cache:'no-cache'});
   if(!r.ok||r.status===206)throw Error('Не удалось загрузить приложение.');
   await cache.put(u,r);
  }));
 }
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 return navOffline(false);
}

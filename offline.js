let config;
async function settings(){
 if(!config)config=(async()=>{
  if(!('serviceWorker' in navigator)||!('caches' in self))throw Error('Для офлайн-режима нужен HTTPS или localhost.');
  const registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  await navigator.serviceWorker.ready;
  const r=await fetch('./files.json');if(!r.ok)throw Error('Список материалов недоступен.');
  const {revision,files}=await r.json();
  const prefix='albatros:'+registration.scope+':';
  const name=prefix+revision;
  return {files,cache:await caches.open(name),prefix,name};
 })().catch(error=>{config=null;throw error});
 return config;
}
export async function prepare(){return settings()}
export async function offlineState(){
 const {cache,files}=await settings();
 const seen=new Set((await cache.keys()).map(v=>v.url));
 return files.every(f=>seen.has(new URL(f,location.href).href));
}
export async function downloadAll(report){
 const {cache,files,prefix,name}=await settings();
 const seen=new Set((await cache.keys()).map(v=>v.url));
 let completed=0,stopped=false;
 const queue=[...files];
 const work=async()=>{
  try{
   while(!stopped&&queue.length){
    const f=queue.shift(),u=new URL(f,location.href);
    if(!seen.has(u.href)){
     const r=await fetch(u,{cache:'no-cache'});
     if(!r.ok||r.status===206)throw Error('Не удалось сохранить '+f);
     await cache.put(u,r);
    }
    completed+=1;if(!stopped)report(Math.round(completed/files.length*100));
   }
  }catch(error){stopped=true;throw error}
 };
 await Promise.all([work(),work()]);
 if(!await offlineState())throw Error('Не все файлы удалось проверить.');
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name)await caches.delete(k);
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
}
export async function removeAll(){
 const {prefix}=await settings();
 for(const k of await caches.keys())if(k.startsWith(prefix)){
  const cache=await caches.open(k);
  for(const req of await cache.keys())if(req.url.startsWith(new URL('books/',location.href).href))await cache.delete(req);
 }
}

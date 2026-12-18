// Меняйте REVISION при каждом обновлении и запускайте python3 tests/files.py.
const REVISION='r1';
const scope=self.registration.scope;
const prefix='albatros:'+scope+':';
const name=prefix+REVISION;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||!req.url.startsWith(scope))return;
 // Адрес приложения может заканчиваться на /#home или /?…#read/…
 u.hash='';u.search='';
 if(u.href===scope)u.pathname+='index.html';
 event.respondWith((async()=>{
  const local=await caches.match(u.href,{cacheName:name});
  if(local)return local;
  try{return await fetch(req)}
  catch(e){
   for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name){
    const stale=await caches.match(u.href,{cacheName:k});if(stale)return stale;
   }
   throw e;
  }
 })());
});

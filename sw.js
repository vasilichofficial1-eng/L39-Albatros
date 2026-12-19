// Меняйте REVISION при каждом обновлении и запускайте python3 tests/files.py.
const REVISION='r4';
const scope=self.registration.scope;
const prefix='albatros:'+scope+':';
const name=prefix+REVISION;
// Переносим сохранённые файлы из прежней версии, кроме заменённых PDF.
async function install(){
 const keys=await caches.keys();
 const previous=['r3','r2','r1'].map(v=>prefix+v).find(k=>keys.includes(k));
 if(previous){
  const old=await caches.open(previous);
  const url=f=>new URL(f,scope).href;
  if(await old.match(url('index.html'))){
   const manifest=await fetch(url('files.json'),{cache:'reload'});
   const {revision,files}=await manifest.clone().json();
   if(revision!==REVISION)throw Error('Опись обновления пока недоступна');
   const next=await caches.open(name);
   for(const file of files){
    const unchanged=/^(books|lib)\//.test(file)||file.startsWith('assets/atlas/');
    const response=unchanged?await old.match(url(file)):file==='files.json'?manifest:await fetch(url(file),{cache:'reload'});
    if(!response)continue;
    if(!response.ok||response.status===206)throw Error('Ошибка обновления '+file);
    await next.put(url(file),response);
   }
  }
 }
 await self.skipWaiting();
}
self.addEventListener('install',event=>event.waitUntil(install()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 for(const k of await caches.keys())if(['r1','r2','r3'].some(v=>k===prefix+v))await caches.delete(k);
})()));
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

// Меняйте REVISION при каждом обновлении и запускайте python3 tests/files.py.
const REVISION='r38';
const scope=self.registration.scope;
const prefix='albatros:'+scope+':';
const name=prefix+REVISION;
// Переносим сохранённые файлы из прежней версии, кроме заменённых PDF.
async function install(){
 const keys=await caches.keys();
 const previous=['r37','r36','r35','r34','r33','r32','r31','r30','r29','r28','r27','r26','r25','r24','r23','r22','r21','r20','r19','r18','r17','r16','r15','r14','r13','r12','r11','r10','r9','r8','r7','r6','r5','r4','r3','r2','r1'].map(v=>prefix+v).find(k=>keys.includes(k));
 if(previous){
  const old=await caches.open(previous);
  const url=f=>new URL(f,scope).href;
  if(await old.match(url('index.html'))){
   const manifest=await fetch(url('files.json'),{cache:'reload'});
   const {revision,files}=await manifest.clone().json();
   if(revision!==REVISION)throw Error('Опись обновления пока недоступна');
   const next=await caches.open(name);
   const hasPDF=!!(await old.match(url('books/pad.part00')) || await old.match(url('books/pad.pdf')));
   const navOnly=!hasPDF&&!(await old.match(url('data/pages.json')))&&!!(await old.match(url('aero.js')));
   // Загружаем изменённые материалы до активации. Если пользователь
   // удалил PDF, оставляем только каталог, текст и иллюстрации.
   await Promise.all(Array.from({length:4},async()=>{
    while(files.length){
     const file=files.shift();
     const pdf=file.startsWith('books/');
     if(pdf&&!hasPDF)continue;
     // При обновлении отдельного навигатора сохраняем его компактную комплектацию.
     if(navOnly&&file.includes('/')&&file!=='data/L39-Zones.json'&&file!=='data/L39-Towns.json'&&
        !/^data\/(catalog|figures)\.json$/.test(file)&&!/^lib\/geodesic-/.test(file)&&
        !/^assets\/(icon|manrope|flight\.webp)/.test(file))continue;
     const reusable=(pdf&&(!file.startsWith('books/pad')||['r5','r6','r7','r8','r9','r10','r11','r12','r13','r14','r15','r16','r17','r18','r19','r20','r21','r22','r23','r24','r25','r26','r27','r28','r29','r30','r31','r32','r33','r34','r35','r36','r37'].some(v=>previous===prefix+v)))||
      (file.startsWith('lib/')&&!file.endsWith('.wasm'))||
      /^assets\/atlas\/(?!pad)/.test(file)||
      (['r5','r6','r7','r8','r9','r10','r11','r12','r13','r14','r15','r16','r17','r18','r19','r20','r21','r22','r23','r24','r25','r26','r27','r28','r29','r30','r31','r32','r33','r34','r35','r36','r37'].some(v=>previous===prefix+v)&&file.startsWith('assets/atlas/pad'));
     let response=reusable?await old.match(url(file)):null;
     if(!response)response=file==='files.json'?manifest:await fetch(url(file),{cache:'reload'});
     if(!response.ok||response.status===206)throw Error('Ошибка обновления '+file);
     await next.put(url(file),response);
    }
   }));
  }
 }
 await self.skipWaiting();
}
self.addEventListener('install',event=>event.waitUntil(install()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 for(const k of await caches.keys())if(['r1','r2','r3','r4','r5','r6','r7','r8','r9','r10','r11','r12','r13','r14','r15','r16','r17','r18','r19','r20','r21','r22','r23','r24','r25','r26','r27','r28','r29','r30','r31','r32','r33','r34','r35','r36','r37'].some(v=>k===prefix+v))await caches.delete(k);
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
  return fetch(req,{cache:'no-cache'});
 })());
});

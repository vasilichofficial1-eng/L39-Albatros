// Полные исходные файлы используются и для чтения, и для сохранения.
const splitBook=(name,n)=>Array.from({length:n},(_,i)=>name+'.part'+String(i).padStart(2,'0'));
export const sources={rle:['rle.pdf'],pad:['pad.pdf'],ao:['ao.pdf'],air:splitBook('airframe',23),av:splitBook('av',9)};
let current='',pending,task,version=0;
export async function bytes(book){
 const names=sources[book],parts=[];
 let next=0;
 async function load(){
  while(next<names.length){
   const i=next++,name=names[i];
   const r=await fetch('./books/'+name);
   if(!r.ok)throw Error('Не удалось получить '+name);
   parts[i]=await r.arrayBuffer();
  }
 }
 await Promise.all(Array.from({length:Math.min(names.length,4)},load));
 return parts.length===1?parts[0]:new Blob(parts).arrayBuffer();
}
async function documentFor(b){
 if(current===b&&pending)return pending;
 const prev=pending;
 current=b;
 const request=(async()=>{
   if(prev){try{const old=await prev;await old.destroy()}catch{}}
   const [pdf,data]=await Promise.all([import('./lib/pdf.min.js'),bytes(b)]);
   pdf.GlobalWorkerOptions.workerSrc=new URL('./lib/pdf.worker.min.js',import.meta.url).href;
   return pdf.getDocument({data,isEvalSupported:false,useWasm:false,useWorkerFetch:false,enableXfa:false}).promise;
 })();
 pending=request;
 try{return await request}catch(e){if(pending===request)pending=null;throw e}
}
export function stopRender(){version++;if(task)task.cancel();task=null}
export async function renderPage(box,entry,spread=false,rotation=0){
 stopRender();
 const seq=version;
 const doc=await documentFor(entry.b);
 if(seq!==version||!box.isConnected)return;
 const page=await doc.getPage(entry.f);
 if(seq!==version||!box.isConnected)return;
 const natural=page.getViewport({scale:1});
 let x=0,y=0,w=natural.width,h=natural.height;
 if(['ao','pad'].includes(entry.b)){
  const img=(await page.getViewport({scale:1}));
  if(entry.b==='ao'){
   if(!spread){
    x=entry.side?455:24;y=24;w=entry.side?370:362;h=548;
   }
  }else if(entry.side===2){x=0;y=24;w=img.width;h=794}
  else{
   y=197.87;h=446.25;w=img.width;
   if(!spread){x=entry.side?img.width*.45:0;w=img.width*.55}
  }
 }
 const scale=Math.min(12,Math.max(1.7,1550/w),2350/h);
 const viewport=page.getViewport({scale});
 const canvas=document.createElement('canvas');
 canvas.setAttribute('aria-label','Страница '+entry.n+' · '+entry.title);
 const width=Math.round(w*scale),height=Math.round(h*scale);
 const swap=rotation%180!==0;
 canvas.width=swap?height:width;canvas.height=swap?width:height;
 const ctx=canvas.getContext('2d',{alpha:false});
 let transform=[1,0,0,1,-x*scale,-y*scale];
 if(rotation===90)transform=[0,1,-1,0,height+y*scale,-x*scale];
 if(rotation===180)transform=[-1,0,0,-1,width+x*scale,height+y*scale];
 if(rotation===270)transform=[0,-1,1,0,-y*scale,width+x*scale];
 const job=page.render({canvasContext:ctx,viewport,transform,background:'#fff'});
 task=job;
 try{
  await job.promise;
  if(seq===version&&box.isConnected)box.replaceChildren(canvas);
 }catch(e){if(e.name!=='RenderingCancelledException')throw e}
 finally{if(seq===version){task=null;page.cleanup()}}
}
export async function fileURL(b){
 const data=await bytes(b);
 const u=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));setTimeout(()=>URL.revokeObjectURL(u),240000);
 return u;
}

// Тихорецк. Транскрипция семи таблиц. Дата, система координат и отсчёт высот не указаны.
// DDMMSS DDMMSS (север и восток). Дробные секунды сохраняются.
const angle=s=>+s.slice(0,2)+Number(s.slice(2,4))/60+Number(s.slice(4))/3600;
const ll=s=>s.split(' ').map(angle);
const dms=s=>s.split(' ').map((v,k)=>(k?'В 0':'С ')+v.slice(0,2)+'°'+v.slice(2,4)+'′'+v.slice(4)+'″').join(' · ');
const kta='455248.9 400618.8',rsbn='455243.3 400612.7';
const runway=[
 {course:'090°',trueCourse:'090,8°',pattern:'левый',alt:80,point:'455249.3 400520.2',near:'455250.1 400440.3',far:'455251.1 400225.4',calls:['К','КО']},
 {course:'270°',trueCourse:'270,8°',pattern:'правый',alt:82,point:'455248.2 400715.9',near:'455248.3 400819.0',far:'455246.6 401016.9',calls:['Д','ДА']}
];
export const field={kta:ll(kta),rsbn:ll(rsbn),sides:runway.map(v=>({course:v.course,point:ll(v.point),near:ll(v.near),far:ll(v.far)}))};
export const zones=[
 [200,4000,1200,'460737 402744','460606 401956','461357 402754','460730 403637','460208 402524'],
 [900,8000,1500,'460925 404313','461401 403649','461400 404656','460602 405441','460533 403919','460809 403543'],
 [400,6500,1800,'455430 403711','455709 402852','455954 404345','455032 404449','455129 402931'],
 [1000,6500,2100,'454154 403258','454712 402816','454332 404232','453531 403542','454223 402409'],
 [1000,4000,2400,'453726 401326','454327 401403','453414 402145','453117 400835','454204 400726'],
 [1000,4000,1500,'453837 395508','454429 395636','454226 400214','453205 395805','453616 394642'],
 [900,5400,1800,'454523 393719','454956 394348','454439 394632','453910 393306','454758 392829'],
 [200,8000,2100,'455822 393623','455935 394519','455415 394318','455511 392746','460258 393042','460332 393310'],
 [50,4000,1500,'460426 400420','460729 395636','460828 401218','460135 400938','460119 400038'],
 [50,4000,null,'455558 400613',7],
 [1000,4000,null,'454504 405214',4]
].map(([min,max,exitM,raw,...v],i)=>({id:i+1,min,max,exitM,raw,center:ll(raw),radius:v.length===1?v[0]:null,corners:v.length===1?[]:v}));
export const points=[
 ['Староулешковская','455921 394538'],['Калниболотская','460048 402729'],
 ['Казаче-Борисовский','454236 402253'],['Александро-Невская','454131 395244'],
 ['Балка Грузская','455902 401635'],['Незамаевский','460717 402250'],
 ['Октябрьский','455817 393703'],['Заречный','454356 393739'],
 ['Газырь','454604 395609'],['Аэродром','455721 393818'],
 ['Новоивановская','461021 402914'],['Тр. Меклета','455235 405557'],
 ['Горьковский','453911 411200'],['Ерем. Борисовский','454242 402948'],
 ['Анапский','454652 392903'],['Братковское','453824 392331'],
 ['Архангельская','453947 401703'],['Ленинский','454504 405214'],
 ['Терновская','455100 402409'],['Челбас','454823 395914'],
 ['Ирклиевская','455112 393912'],['Краснопартизанское','460439 394651'],
 ['Красный','460436 400447']
].map(([name,raw],i)=>({name,raw,ll:ll(raw),id:i+1}));
const oct='455843 393732';
// Each row retains the printed МПУ and Sэт, including unsplit values and blanks.
// No inferred departure, return or connection through a missing point.
export const routes={
 5:[[1,'ППМ1','298/286','28/36'],[2,'ППМ2',88,55],[0,'ДПРМ','250/240','37/29']],
 6:[[2,'ППМ1','70/57','37/26'],[3,'ППМ2',192,35],[0,'ДПРМ','308/323','34/26']],
 7:[[3,'ППМ1','122/140','34/25'],[4,'ППМ2',270,40],[0,'ДПРМ','35/50','25/32']],
 8:[[4,'ППМ1','210/230','24/32'],[1,'ППМ2',346,36],[0,'ДПРМ','123/113','26/35']],
 11:[[5,'ИПМ',35,15],[6,'ППМ1',28,18],[7,'ППМ2',251,65],[8,'ППМ3 / ЦЕЛЬ',174,28],[9,'КПМ',75,25]],
 12:[[9,'ИПМ',210,16],[8,'ППМ1',264,24],[7,'ППМ2',5,28],[10,'ЦЕЛЬ',null,null],[6,'ППМ3',76,63],[5,'КПМ',223,20]],
 14:[['Новоулешковская','ИПМ','301/321','11/15','А 308° · Д 18'],['Красный','ППМ1',46,18,'А 353° · Д 25'],['Заря','ППМ2 / ЦЕЛЬ',90,33,'А 49° · Д 38'],['Фастовецкая','КПМ',235,31,'А 55° · Д 12']],
 21:[[5,'ИПМ','354/47','13/20'],[11,'ППМ1',37,27],[12,'ЦЕЛЬ',139,50],[13,'ППМ2',139,83],[14,'КПМ',282,62]],
 23:[[5,'ИПМ','354/47','13/20'],[11,'ППМ1',37,27],[7,'ППМ2',249,75,oct],[15,'ЦЕЛЬ',249,25],[16,'ППМ3',205,42],[17,'КПМ',84,73]],
 32:[[5,'ИПМ','354/47','13/20'],[11,'ППМ1',37,27],[12,'ЦЕЛЬ / ППМ2',139,50],[18,'ППМ3',210,15],[19,'КПМ',290,40]],
 33:[[5,'ИПМ','354/47','13/20'],[11,'ППМ1',37,27],[7,'ППМ2',249,75,oct],[15,'ЦЕЛЬ / ППМ3',205,25],[20,'КПМ',80,44]]
};
// WGS84.Direct from РСБН (true azimuth in degrees, range in km).
// Keep route 14 independent of the similarly named point in the general list.
const radial14=[
 [45.978250368653526,39.92049084699273],
 [46.10193015013202,40.06412414035425],
 [46.102385552219104,40.47443937835875],
 [45.9405490218301,40.23028865327229]
];
const split=(v,side)=>v==null?null:Number(String(v).split('/')[side]??v);
export function rows(id,side){
 return routes[id].map(([key,role,m,s,alt],i)=>{
  const p=points[key-1],raw=alt||p?.raw||(key===0?runway[side].far:null);
  return {role,name:p?.name??(key===0?'ДПРМ '+runway[side].calls[1]:key),coord:p||key===0?ll(raw):radial14[i],
   location:p||key===0?dms(raw):raw+' км · '+radial14[i].map(n=>n.toFixed(5)+'°').join(' / '),mpu:split(m,side),km:split(s,side),note:key===7};
 });
}
const duration=(km,speed)=>{
 if(km==null||!speed)return '—';
 const sec=Math.round(km*3600/speed);
 return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
};
const attributes=(k,v)=>'<div class="dt-pair"><span>'+k+'</span><strong>'+v+'</strong></div>';
const warn=s=>'<p class="dt-warn">'+s+'</p>';
const range=z=>z.min+'–'+z.max+' м';
const exit=z=>z.exitM==null?'не задана':z.exitM+' м';
function zoneInfo(z){
 return attributes('Н мин–макс',range(z))+attributes('Высота выхода',exit(z))+
 (z.radius?attributes('Радиус',z.radius+' км'):'')+
 '<div class="dt-row"><b>Центр</b><small>'+dms(z.raw)+'</small></div>'+
 z.corners.map((c,i)=>'<div class="dt-pair"><span>'+(i+1)+'</span>'+dms(c)+'</div>').join('')+
 '<p>Высота выхода взята из прежней схемы. Отсчёт высот в таблице не указан.</p>';
}
function fieldInfo(side){
 const r=runway[side];
 return attributes('КТА · Н абс. 81 м',dms(kta))+attributes('РСБН · нав. 38 / пос. 40',dms(rsbn))+
 attributes('ΔМ','+7°')+attributes('ШПМ','5,0 км')+attributes('ИК пос.',r.trueCourse)+attributes('Круг',r.pattern+' · Н абс. 300 м')+
 attributes('S1 / S3','10,3 / 3,7')+attributes('УНГ','3°00′')+
 attributes('Порог · '+r.alt+' м',dms(r.point))+attributes('ДПРС '+r.calls[1]+' · 345 кГц',dms(r.far))+
 attributes('БПРС '+r.calls[0]+' · 705 кГц',dms(r.near));
}
function routeInfo(id,side){
 const a=rows(id,side);
 return (id===14?warn('А истинный и Д в км от РСБН. «Красный» по А/Д находится примерно в 3,1 км от пункта №23 общего списка. Показана точка по А/Д.'):'')+
 (a.some(p=>p.note)?warn('Октябрьский · №11 и 12 — '+dms(points[6].raw)+'. №23 и 33 — '+dms(oct)+'. Показан вариант выбранной таблицы.'):'')+
 (id===12?warn('У строки «Аэродром» пропущены МПУ и расстояние. Для неё время не вычисляется.'):'')+
 '<p>ΔМ +7°. МПУ и Sэт перенесены по строкам таблицы. Время в минутах и секундах рассчитано по Sэт и заданной путевой скорости. На карте соединены только перечисленные точки.</p>'+
 a.map((p,i)=>'<div class="dt-row"><b>'+(i+1)+'. '+p.name+'</b> <em>'+p.role+'</em><small>'+p.location+'</small>'+
 '<div class="dt-stats"><span>МПУ '+(p.mpu==null?'—':String(p.mpu).padStart(3,'0')+'°')+'</span><span>'+(p.km==null?'—':p.km+' км')+'</span><strong data-time></strong></div></div>').join('')+
 '<div class="dt-pair"><span>'+(a.some(p=>p.km==null)?'По заполненным строкам':'Сумма по таблице')+'</span><b data-total></b></div>';
}
export function catalog(button,onSelect,signal,currentSide){
 const d=document.createElement('dialog');
 d.className='dt-panel';d.setAttribute('aria-label','Тихорецк · учебные таблицы');
 d.innerHTML=`<div class="dt-head"><b>Тихорецк</b><button data-close aria-label="Закрыть">✕</button></div>
 <div class="dt-scroll">
 <div class="dt-nav">${['Маршруты','Зоны','Пункты','Аэродром'].map((t,i)=>'<button data-tab="'+i+'">'+t+'</button>').join('')}</div>
 <div class="dt-dir"><label>Направление<select data-side-select><option value="0">090°</option><option value="1">270°</option></select></label>
 <label>Скорость, км/ч<input data-speed type="number" inputmode="numeric" min="1" max="3000" value="350" required></label></div>
 <div class="dt-chips"></div><div class="dt-content"></div>
 <p>Учебная копия семи таблиц. Дата и система координат в них не указаны. Для отображения принят WGS 84. Только для наземного разбора.</p></div>
 <div class="dt-actions"><button data-clear>Сбросить</button><button data-apply>На карте</button></div>`;
 document.body.append(d);
 signal?.addEventListener('abort',()=>{d.close();d.remove()},{once:true});
 const get=q=>d.querySelector(q),content=get('.dt-content'),chips=get('.dt-chips'),dir=get('[data-side-select]'),speed=get('[data-speed]');
 let tab=0,id=5,zone=0,point=0;
 const choose=(type,key)=>{tab=type;if(type===0)id=key;if(type===1)zone=key;if(type===2)point=key;render()};
 function timings(){
  if(tab!==0)return;
  const a=rows(id,+dir.value),v=speed.checkValidity()?+speed.value:0;
  content.querySelectorAll('[data-time]').forEach((el,i)=>el.textContent=duration(a[i].km,v));
  const sum=a.reduce((s,p)=>s+(p.km||0),0);
  get('[data-total]').textContent=sum+' км · '+(v?duration(sum,v):'Введите 1–3000 км/ч');
 }
 function render(){
  d.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.tab===tab)));
  get('.dt-dir').hidden=tab===1||tab===2;speed.parentElement.hidden=tab!==0;
  const keys=[Object.keys(routes).map(Number),[0,...zones.map(z=>z.id)],[],[]][tab];
  chips.innerHTML=keys.map(k=>'<button data-key="'+k+'" aria-pressed="'+(k===(tab?zone:id))+'">'+(k||'Все')+'</button>').join('');
  chips.hidden=!keys.length;
  content.innerHTML=tab===0?routeInfo(id,+dir.value):tab===1?
   (zone?zoneInfo(zones[zone-1]):zones.map(z=>'<button class="dt-item" data-key="'+z.id+'"><b>№'+z.id+'</b> '+range(z)+' <small>Выход · '+exit(z)+'</small></button>').join('')):
   tab===2?'<p>ΔМ +7°. Пункт №10 «Аэродром» и КТА Тихорецка имеют разные координаты. Повторный выбор пункта вернёт весь список.</p>'+points.map(p=>'<button class="dt-item" data-key="'+p.id+'" aria-pressed="'+(point===p.id)+'">'+p.id+'. '+p.name+'<small>'+dms(p.raw)+'</small></button>').join(''):fieldInfo(+dir.value);
  get('[data-apply]').textContent=tab===0?'На карте · №'+id:tab===2&&point?'Пункт №'+point:tab===2?'Все пункты':'На карте';
  get('.dt-scroll').scrollTop=0;timings();
 }
 d.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-close'))d.close();
  if(b.hasAttribute('data-clear')){d.close();onSelect(null)}
  if(b.dataset.tab)choose(+b.dataset.tab,[id,zone,point,0][+b.dataset.tab]);
  if(b.dataset.key){
   const key=+b.dataset.key;
   if(tab===2){
    point=point===key?0:key;
    content.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.key===point)));
    get('[data-apply]').textContent=point?'Пункт №'+point:'Все пункты';
   }else choose(tab,key);
  }
  if(b.hasAttribute('data-apply')){
   const side=+dir.value;
   d.close();onSelect(selection(tab,[id,zone,point,0][tab],side));
  }
 };
 dir.onchange=render;speed.oninput=timings;
 button.onclick=()=>{if(currentSide)dir.value=String(currentSide());render();d.showModal()};
 return button.onclick;
}
export function selection(tab,id,side){
 const title=['Маршрут №'+id,id?'Зона №'+id:'Все зоны',id?'Пункт №'+id:'Все пункты','Аэродром'][tab];
 const list=tab===0?rows(id,side).map((p,i)=>({...p,n:i+1})):tab===2?points.filter(p=>!id||id===p.id).map(p=>({coord:p.ll,name:p.name,n:p.id})):[];
 const areas=tab===1?zones.filter(z=>!id||z.id===id):[];
 const bounds=list.length?list.map(p=>p.coord):tab===3?field.sides.flatMap(r=>[r.far,r.point]):areas.flatMap(polygon);
 return {tab,id,side,title,list,areas,bounds};
}
// Small circles in the local WGS 84 tangent plane for the overview.
function polygon(z){
 if(!z.radius)return z.corners.map(ll);
 const [a,b]=z.center,r=Math.PI/180,u=1-.00669438*Math.sin(a*r)**2;
 const north=6378.137*(1-.00669438)/u**1.5,east=6378.137*Math.cos(a*r)/Math.sqrt(u);
 return Array.from({length:120},(_,i)=>[a+z.radius*Math.cos(i*3*r)/north/r,b+z.radius*Math.sin(i*3*r)/east/r]);
}
export function drawDistrict(ctx,s,screen,w,h,native=false){
 const gold='#ffd37d',mint='#72ffe0',ink='#081926',white='#f6fafb';
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([]);
 const busy=native?[[0,0,49,54]]:[[0,0,w,60],[w-60,h/2-82,60,164],[0,h-67,w,67]];
 function stroke(v,color,width,fill){
  ctx.beginPath();v.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 }
 function dot([x,y],color,n){
  ctx.beginPath();ctx.arc(x,y,n?10:4,0,7);ctx.fillStyle=ink;ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
  if(n){ctx.fillStyle=color;ctx.font='bold 11px system-ui';ctx.fillText(n,x,y)}
 }
 function label([x,y],str,color){
  ctx.font='600 11px system-ui';
  const width=ctx.measureText(str).width+12;
  for(const [a,b] of [[0,-24],[0,24],[0,-44],[0,44],[0,-64],[0,64]]){
   const l=Math.max(3,Math.min(w-width-3,x+a-width/2)),t=y+b-9;
   if(t<3||t+18>h-3||busy.some(([u,v,f,g])=>l<u+f+2&&l+width+2>u&&t<v+g+1&&t+19>v))continue;
   busy.push([l,t,width,18]);stroke([[x,y+Math.sign(b)*6],[x,t+9]],color,1);
   ctx.beginPath();ctx.roundRect(l,t,width,18,5);ctx.fillStyle='#061725ed';ctx.fill();ctx.fillStyle=color;ctx.fillText(str,l+width/2,t+9);return;
  }
 }
 if(!native&&s.tab===1)for(const z of s.areas){
  const pos=screen(z.center);
  stroke(polygon(z).map(screen),mint,1.8,'#26c8b521');dot(pos,mint,z.id);
  if(s.id)label(pos,range(z),white);
 }
 if(s.tab===3){
  if(!native){
   stroke(field.sides.map(r=>screen(r.point)),white,5);
   for(const [i,r] of field.sides.entries()){
    const color=i===s.side?gold:white;
    for(const [key,name] of [['point',r.course],['far','ДПРС '+runway[i].calls[1]],['near','БПРС '+runway[i].calls[0]]]){
     const pos=screen(r[key]);dot(pos,color);label(pos,name,color);
    }
   }
  }
  for(const [pt,name,color] of [[field.kta,'КТА',mint],[field.rsbn,'РСБН',gold]]){
   const pos=screen(pt);dot(pos,color);label(pos,name,color);
  }
 }
 const pts=s.list.map(p=>screen(p.coord));
 if(s.tab===0){
  stroke(pts,ink,6);stroke(pts,gold,3);
  pts.slice(1).forEach(([x,y],i)=>{
   const [u,v]=pts[i],d=Math.hypot(x-u,y-v);
   if(d<34)return;
   ctx.save();ctx.translate((x+u)/2,(y+v)/2);ctx.rotate(Math.atan2(y-v,x-u));
   const arrow=[[-5,-5],[4,0],[-5,5]];stroke(arrow,ink,6);stroke(arrow,gold,3);ctx.restore();
  });
 }
 for(const [x,y] of pts)busy.push([x-11,y-11,22,22]);
 pts.forEach(([x,y],i)=>{
  if(x<0||x>w||y<0||y>h)return;
  const p=s.list[i];dot([x,y],gold,p.n);
  if(s.tab===0||s.id||!pts.some(([a,b],j)=>i!==j&&Math.hypot(a-x,b-y)<50))
   label([x,y],p.role?p.role+' · '+p.name:p.name,white);
 });
 ctx.restore();
}

// Учебные таблицы. В парах координат сохранены градусы, минуты и секунды
// с десятыми. Прочерки остаются пропусками, включая обратные направления.
function point(value){
 const parts=value.split(' ');
 return {
  coord:parts.map(s=>+s.slice(0,2)+Number(s.slice(2,4))/60+Number(s.slice(4))/3600),
  label:parts.map((s,i)=>(i?'В 0':'С ')+s.slice(0,2)+'°'+s.slice(2,4)+'′'+s.slice(4)+'″').join(' · ')
 };
}
function beacon(call,freq,location){return {call,freq,...point(location)}}
function side(course,height,circuit,s1,s3,threshold,elevation,slope,far,near){
 return {course,height,circuit,s1,s3,threshold:threshold?point(threshold):null,elevation,slope,far,near};
}
function airfield(name,decl,kta,height,width,nav,landing,rsbn,sides,note=''){
 return {name,decl,kta:point(kta),height,width,nav,landing,rsbn:point(rsbn),sides,note};
}
const standard='2°40′';
export const alternates=[
 airfield('Армавир',5,'445807.5 410626.9',217,5,35,33,'445812.8 410648.7',[
  side(109.4,600,'левый/правый',5.2,5.9,'445821.2 410532.0',217,standard,
   beacon('ТГ',740,'445859.9 410248.0'),beacon('Т',362,'445826.8 410510.3')),
  side(289.4,600,'левый/правый',5.2,3.2,'445754.2 410719.8',214,standard,
   beacon('ВМ',740,'445706.0 411030.0'),beacon('В',362,'445748.2 410743.7'))
 ]),
 airfield('Ханская',8,'444046.3 400210.0',183,7,34,36,'444039.8 400149.1',[
  side(50.7,600,'левый',7.5,9.8,'444020.6 400126.2',180,standard,
   beacon('ДГ',288,'443858.0 395905.5'),beacon('Д',591,'443959.6 400050.3')),
  side(230.7,600,'правый',7.5,10,'444111.9 400254.0',183,standard,
   beacon('РК',288,'444229.7 400506.3'),beacon('Р',591,'444132.2 400329.2'))
 ]),
 airfield('Краснодар',7.5,'450502.9 385640.5',32,5,40,38,'450446.6 385558.2',[
  side(86.2,400,'левый',8.1,5.3,'450500.2 385543.1',29,standard,
   beacon('МБ',625,'450451.3 385239.5'),beacon('М',303,'450457.8 385455.6')),
  side(266.2,400,'правый',8.4,4.9,'450514.9 390101.5',32,standard,
   beacon('ОЧ',625,'450502.9 385640.5'),beacon('О',303,'450507.6 385819.0'))
 ],'В таблице координаты ДПРС ОЧ совпадают с КТА. Требуется сверка.'),
 airfield('Крымск',6,'445746.6 375956.8',14,8,28,33,'445720.3 375935.1',[
  side(49.4,600,'левый',7,6,'445713.2 375906.6',25,'3°30′',
   beacon('ОЮ',408,'445354.1 375407.1'),beacon('О',830,'445658.2 375844.2')),
  side(229.4,600,'правый',7,6,'445819.7 380046.5',12,standard,
   beacon('КВ',408,'445948.8 380300.9'),beacon('К',830,'445843.1 380120.7'))
 ]),
 airfield('Кущевская',8,'463221.0 393251.7',45,5.5,32,40,'463215.0 393312.0',[
  side(93.2,600,'левый',12.5,6,'463221.0 393251.7',45,standard,
   beacon('МЮ',315,'463230.6 392840.0'),beacon('М',650,'463225.1 393101.9')),
  side(273.2,600,'правый',12.5,6,'463218.4 393357.5',35,standard,
   beacon('ЦК',315,'463212.1 393634.8'),beacon('Ц',650,'463216.9 393440.5'))
 ],'В таблице координаты порога 93,2° совпадают с КТА. Требуется сверка.'),
 airfield('Прим-Ахтарск',7,'460334.9 381422.8',5,7,2,4,'460319.7 381327.9',[
  side(97.7,300,'левый',8,5.9,'460338.5 381326.1',5,standard,
   beacon('ХЗ',920,'460353.6 381018.7'),beacon('Х',452,'460341.9 381237.9')),
  side(277.7,300,'правый',8,5.9,'460331.5 381517.8',5,standard,
   beacon('ГВ',920,'460323.6 381818.7'),beacon('Г',452,'460329.0 381605.2'))
 ]),
 airfield('Ростов (Ц)',7,'471639.5 393809.8',90,4.5,37,39,'471628.3 393817.9',[
  side(59.9,300,'левый',8,3.2,'471619.5 393718.0',75,standard,
   beacon('НЖ',515,'471511.9 393436.0'),beacon('Н',250,'471601.9 393632.3')),
  side(239.9,300,'правый',9.5,1.7,'471659.4 393901.5',90,'3°00′',
   beacon('ЬС',515,'471829.9 394254.0'),beacon('Ь',250,'471713.5 393937.4'))
 ]),
 airfield('Котельниково 120',9,'473824.2 430510.8',65,7,39,37,'473837.5 430515.6',[
  side(128.9,600,'правый',8.8,8.7,'473844.5 430434.0',57,standard,
   beacon('УЧ',475.5,'474017.7 430142.8'),beacon('У',963,'473922.5 430323.8')),
  side(308.9,600,null,8.5,9)
 ],'В таблицах 120 и 300 указаны разные КТА. Маршрут ведёт к КТА выбранной таблицы. Для оси взяты оба порога из таблиц 120 и 300.'),
 airfield('Котельниково 300',9,'473737.8 430628.5',65,7,39,37,'473837.5 430515.6',[
  side(308.9,600,'левый',8.5,9,'473712.3 430714.7',60,standard,
   beacon('ЦЛ',475.5,'473548.2 430949.1'),beacon('Ц',963,'473651.6 430752.8')),
  side(128.9,600,null,8.8,8.7)
 ],'В таблицах 120 и 300 указаны разные КТА. Маршрут ведёт к КТА выбранной таблицы. Для оси взяты оба порога из таблиц 120 и 300.'),
 airfield('Ейск',7,'464048.1 381313.0',22,6,31,29,'464100.0 381222.7',[
  side(82.7,400,'левый',10,4,'464041.0 381151.4',22,standard,
   beacon('ЖТ',687,'464015.7 380742.6')),
  side(262.7,400,'правый',10,4,'464055.3 381434.7',23,standard,
   beacon('ВУ',687,'464111.4 381749.1'),beacon('В',335,'464059.7 381520.6'))
 ])
].sort((a,b)=>a.name.localeCompare(b.name,'ru'));

const num=x=>x.toFixed(1).replace('.',',');
const angle=x=>num(x)+'°';
const row=(key,value,p)=>`<div><span>${key}</span><b>${value}</b>${p?'<small>'+p.label+'</small>':''}</div>`;
const radio=(key,p)=>row(key,p?p.call+' · '+num(p.freq)+' кГц':'—',p);
export function alternateCard(a){
 return `<div class="alt-actions"><button type="button" class="alt-locate">Показать КТА на карте</button>
  <button type="button" class="alt-direct">Маршрут</button></div>
  <small>Прямая от текущей позиции до КТА. Ось продлена на 25 км от каждого порога. Стрелки указывают направление посадки.</small>
  ${a.note?'<p>'+a.note+'</p>':''}
  ${row('КТА · Набс',a.height+' м',a.kta)}
  ${row('ΔМ · ШПМ','+'+angle(a.decl)+' · '+num(a.width)+' км')}
  ${row('РСБН · нав / пос',a.nav+' / '+a.landing,a.rsbn)}
  ${a.sides.map(s=>`<section><h3>ИК пос ${angle(s.course)}</h3>
   ${row('Круг · Набс',(s.circuit||'—')+' · '+s.height+' м')}
   ${row('S1 / S3',num(s.s1)+' / '+num(s.s3))}
   ${row('Порог · Набс',s.threshold?s.elevation+' м':'—',s.threshold)}
   ${row('УНГ',s.slope||'—')}
   ${radio('ДПРС',s.far)}${radio('БПРС',s.near)}
  </section>`).join('')}`;
}
export function bindAlternates(stage,locate,signal){
 const d=document.createElement('dialog');
 d.className='an-alts';
 d.setAttribute('aria-labelledby','alt-title');
 d.innerHTML=`<header><button type="button" class="alt-back" aria-label="Список аэродромов">‹</button>
  <h2 id="alt-title"></h2><button type="button" class="alt-close" aria-label="Закрыть">×</button></header>
  <p>Учебные таблицы · Актуальность не проверена · Не для полёта</p><article></article>`;
 stage.append(d);
 signal.addEventListener('abort',()=>d.remove(),{once:true});
 const back=d.querySelector('.alt-back'),body=d.querySelector('article');
 function show(a){
  back.hidden=!a;
  d.querySelector('h2').textContent=a?.name||'Запасные аэродромы';
  if(a){
   body.innerHTML=alternateCard(a);
   body.querySelector('.alt-locate').onclick=()=>{d.close();locate(a,false)};
   body.querySelector('.alt-direct').onclick=()=>{d.close();locate(a,true)};
  }else{
   body.innerHTML=alternates.map(f=>`<button type="button" class="alt-item">${f.name}<small>${f.sides.map(s=>angle(s.course)).join(' / ')}</small></button>`).join('');
   body.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>show(alternates[i]));
  }
  if(!d.open)d.showModal();
  d.scrollTop=0;
  (a?back:d.querySelector('.alt-close')).focus({preventScroll:true});
 }
 back.onclick=()=>show();
 d.querySelector('.alt-close').onclick=()=>d.close();
 stage.querySelector('[data-alternates]').onclick=()=>show();
 return show;
}

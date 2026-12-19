import {questionSections,fragments,zhukAnswer} from './sections.js';
import {trainingCards,trainingSources,passages,drills,navReading,illustrations,theoryReading} from './training.js';
import {cases,questions,updateCatalog} from './study.js';
import {I,art,logo} from './art.js';
import {guides} from './guides.js';
import {entries,tokens,fold,stem,related,Index} from './search.js';
import {renderPage,stopRender,fileURL} from './pdf.js';
import {prepare,offlineState,downloadAll,removeAll} from './offline.js';

const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const main=$('#main'),dialog=$('#dialog');
const esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
const safe=s=>encodeURIComponent(String(s));
const many=(n,one,two,other)=>n+' '+(n%100>=11&&n%100<=14?other:n%10===1?one:n%10>=2&&n%10<=4?two:other);
const count=n=>many(n,'страница','страницы','страниц');
const refs=n=>many(n,'раздел','раздела','разделов');
const json=async name=>{const r=await fetch('./data/'+name+'.json');if(!r.ok)throw Error(name);return r.json()};
const mem={};
const prefix='l39:'+location.pathname.replace(/index\.html$/,'')+':';
function get(k,d){try{return JSON.parse(localStorage.getItem(prefix+k))??mem[k]??d}catch{return mem[k]??d}}
function put(k,v){mem[k]=v;try{localStorage.setItem(prefix+k,JSON.stringify(v))}catch{notify('Данные сохранятся только в этом окне')}}
let timer;
function notify(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').classList.add('show');timer=setTimeout(()=>$('#toast').classList.remove('show'),2700)}
const btn=(a,icon,label,cls='ib',other='')=>`<button type="button" class="${cls}" data-action="${a}" aria-label="${esc(label)}" title="${esc(label)}" ${other}>${I(icon)}</button>`;
const tag=b=>`<span class="tag ${b}">${books[b].short}</span>`;
const bname=(e)=>`${books[e.b].short} · с. ${e.n}${e.side===2?'–'+(e.n+1):''}`;
const label=e=>`${tag(e.b)} <span class="sub">с. ${e.n}${e.side===2?'–'+(e.n+1):''}</span>`;
const linkTo=(id,q='')=>'#read/'+id+(q?'?q='+safe(q):'');
const variants=['Подъёмная сила','Закрылки','АИ-25ТЛ','РСБН-5С'];
const searchLink=q=>'#search?q='+safe(q);
const nav=[['home','home','Главная'],['topics','grid','Темы'],['gallery','image','Иллюстрации'],['saved','save','Закладки']];
const figSrc=k=>'./assets/figures/'+k+'.webp';
let books,figs,list,byId,texts,worker,fallback,ready=false,loadError=false;
let route='',key='',params=new URLSearchParams(),backPos=0;
let saved=get('saved',[]),historyList=get('history',[]),recent=get('queries',[]);
let seq=0,searchResults=[],visible=20,filter='',exact=false,phrase='',delay;
let reading='page',zoom=1,angle=0,expanded=false,offline=false,progress=null;
const storagePage=e=>e?bname(e)+' · PDF '+e.f:'';
function saveBtn(id){
 const on=saved.includes(id);
 return btn('save','save',on?'Убрать из закладок':'Добавить в закладки','ib mark'+(on?' checked':''),`data-save="${id}" aria-pressed="${on}"`);
}
function changeSaved(id){
 const was=saved.includes(id);
 saved=was?saved.filter(i=>i!==id):[id,...saved];put('saved',saved);
 $$('[data-save="'+id+'"]').forEach(node=>node.outerHTML=saveBtn(id));
 if(route==='saved')showSaved();
 notify(was?'Закладка удалена':'Сохранено в закладки');
}
function trackQuery(q){
 if(!q||!q.trim())return;
 recent=[q,...recent.filter(v=>v!==q)].slice(0,7);put('queries',recent);
}
const goto=(hash,replace=false)=>{if(!replace&&hash!==location.hash){savePos();history.pushState({inside:true,y:0},'',hash)}else history.replaceState({...history.state,y:0},'',hash);render()};
function savePos(){history.replaceState({...history.state,y:scrollY},'')}
function back(){
 if(history.state?.inside)return history.back();
 if(route==='read'){const e=byId.get(key),x=caseAt(e);return goto(x?(e.b==='pop'?'#questions/'+x.id:'#cases'):'#book/'+e.b,true)}
 goto(route==='questions'&&key?'#questions':route==='training'&&key?'#training':'#home',true);
}
function setURL(hash){history.replaceState({...history.state},'',hash)}
function pageHead(title,hint=''){
 return `<div class="pagehead"><button class="back ib" data-action="back" aria-label="Назад">${I('back')}</button><div><h1>${esc(title)}</h1>${hint?'<p>'+esc(hint)+'</p>':''}</div></div>`;
}
function makeNav(mobile){
 const tabs=mobile?[nav[0],['search','search','Поиск'],...nav.slice(1)]:nav;
 return tabs.map(([n,i,t])=>`<a href="#${n}" ${(n===route||n==='topics'&&['topic','cases','questions','training'].includes(route)||n==='home'&&route==='book')?'aria-current="page"':''}>${I(i,mobile?22:18)}<span>${t}</span></a>`).join('');
}
function header(){
 $('#head').innerHTML=`<div class="wrap head-inner"><a class="brand" href="#home" aria-label="Л-39, главная">${logo}<strong>Л-39</strong></a>
  <nav aria-label="Меню">${makeNav(false)}</nav>
  <div class="right">${route!=='home'&&route!=='search'?'<a href="#search" class="ib" aria-label="Поиск">'+I('search')+'</a>':''}
    <button class="offline" data-action="offline"></button>${btn('info','info','О справочнике','ib headinfo')}
  </div></div>`;
 $('#mobile').innerHTML=makeNav(true);updateOffline();
}
function updateOffline(){
 const target=$('.offline');if(!target)return;
 target.classList.toggle('available',offline);
 target.innerHTML=I(offline?'check':'cloud',19)+`<span>${progress!==null?progress+'%':offline?'Сохранено':'Офлайн'}</span>`;
}
const chipLinks=arr=>arr.map(x=>`<a class="chip" href="${searchLink(x)}">${esc(x)}</a>`).join('');
function bookCard(b){
 const v=books[b];
 return `<a class="bookcard ${b}" href="#book/${b}">${art(b)}<div class="booktext"><h3>${v.name}</h3>
 <div>${v.short}<i></i>${v.count} стр.</div></div><span class="edge">${I('up',17)}</span></a>`;
}
function topicCard(g){
 return `<a class="topiccard" href="#topic/${g.key}"><span class="topicicon">${I(g.icon,23)}</span><div><h3>${g.title}</h3><span>${g.sub}</span></div>${I('right',17)}</a>`;
}
function figCard(f){
 return `<button type="button" class="figcard" data-action="figure" data-fig="${f.key}"><span class="picture"><span class="tile"><img loading="lazy" decoding="async" src="./assets/atlas/${f.tile[0]}.webp" style="left:-${f.tile[1]%4*100}%;top:-${Math.floor(f.tile[1]/4)*100}%" alt=""></span><span>${I('zoom',17)}</span></span><strong>${f.name}</strong><small>${bname(byId.get(f.id))} · ${figureRef(f)}</small></button>`;
}
function recentPage(){
 const e=byId.get(historyList[0]);if(!e)return '';
 return `<a class="resume" href="#read/${e.id}">${I('clock',18)}<span>Продолжить чтение</span> ${label(e)} <strong>${esc(e.title)}</strong>${I('arrow',18)}</a>`;
}
const foot=()=>`<footer><span>Л-39 · Версия 1.7</span><button data-action="info">Источники и точность поиска ${I('info',16)}</button></footer>`;
const studyNames={cases:'Особые случаи в полёте',questions:'Актуальные вопросы',training:'Карточки тренажа'};
const repeat=new Set(get('repeat',[]).filter(id=>questions.some(q=>q.id===id)));
const caseAt=e=>(e?.b==='pop'?questions:cases).find(c=>c.id===params.get('section')&&c.source===e?.id);
const caseURL=c=>'#read/'+c.source+'?section='+c.id;
function studyCards(){
 const icon=path=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
 return `<nav class="studyCards" aria-label="Учебные разделы">
  <a href="#cases"><span>${icon('M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3ZM12 9v5m0 3v.1')}</span>
  <div><strong>Особые случаи в полёте</strong><small>РЛЭ · Глава VIII</small></div>${I('right',18)}</a>
  <a href="#training"><span>${I('list',24)}</span><div><strong>Карточки тренажа</strong><small>12 карточек · отказы, теория, штурманский тренаж</small></div>${I('right',18)}</a>
  <a href="#questions"><span>${icon('M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20ZM9 9a3 3 0 1 1 4.5 2.6C12.5 12.2 12 13 12 14m0 3v.1')}</span>
  <div><strong>Актуальные вопросы</strong><small>${many(questions.length,'карточка','карточки','карточек')}</small></div>${I('right',18)}</a>
 </nav>`;
}
const navBook=encodeURI('http://akvictoria.by/wp-content/uploads/2019/01/Черный-М.А.-Кораблин-В.И.-Самолетовождение.pdf');
function navigationSource(pages){
 if(!pages)return '';
 if(pages==='-')return '<p class="sourceNote">Дополнение по определению плотности. Отдельного примера перевода топлива в книге не найдено.</p>';
 const sun=pages==='41, 324';
 return `<p class="sourceNote"><a href="${navBook}#page=${parseInt(pages,10)}" target="_blank" rel="noopener noreferrer">М. А. Чёрный, В. И. Кораблин. «Самолётовождение», 1973 · с. ${esc(pages)} ↗</a>${sun?' · Углы и астрономические таблицы. Формула азимута приведена дополнительно по <a href="https://aa.usno.navy.mil/faq/alt_az" target="_blank" rel="noopener noreferrer">USNO ↗</a>.':''}</p>`;
}
function originalLinks(refs){
 const sources=trainingSources(refs,cases,byId);
 if(!sources.length)return '';
 return `<div class="trainReadBar">${sources.map(r=>{
  const e=byId.get(r.id);
  return `<a class="secondary" href="#read/${e.id}${r.section?'?section='+r.section:''}">${I('book',16)} ${esc(books[e.b].short)} · с. ${e.n}${r.range?'–'+r.range:''}</a>`;
 }).join('')}</div>`;
}
function passageHTML(number,refs){
 if(!texts&&!loadError)return '<p class="note">Загружаем текст РЛЭ…</p>';
 try{
  const chunks=passages(number,refs,cases,texts);
  return chunks.map(({n,text,section})=>`<div class="trainReadBar"><a class="secondary" href="#read/rle${n}${section?'?section='+section:''}">${I('book',16)} РЛЭ · с. ${n}</a></div><div class="trainText">${esc(text)}</div>`).join('');
 }catch{return '<p class="note">Фрагмент РЛЭ недоступен. Перейдите к оригиналу.</p>'+originalLinks(refs)}
}
function trainingAnswer(item,number){
 const {id,body,refs,za,manual,drill}=item;
 const figures=(illustrations[id]||'').split(' ').map(k=>figs.find(f=>f.key===k)).filter(Boolean);
 const src=drill?drills[drill-1][0]:item.pages;
 let html=za?`<p class="note">ЗА по карточке · ${esc(za)}</p>`:'';
 if(number===8&&refs[0]==='165-150')html+='<p class="sourceNote">Пункт 665 РЛЭ объединяет разрушение остекления и срыв откидной части фонаря.</p>';
 if(id?.endsWith('.4'))html+='<p class="sourceNote">Пояснение для самоподготовки. Порядок занятия определяет утверждённая программа.</p>';
 if(body)html+=`<div class="trainText">${body.split('\n').map(s=>`<p>${esc(s)}</p>`).join('')}</div>`;
 if(drill){
  const [,formula,units,example]=drills[drill-1];
  html+=`<div class="trainMath">${esc(formula)}</div><p>${esc(units)}</p><div class="trainExample"><strong>Пример расчёта</strong><p>${esc(example)}</p></div>`;
 }
 if(manual)html+=`<div class="trainSources">${passageHTML(number,refs)}</div>`;
 if(figures.length)html+=`<div class="figgrid two">${figures.map(figCard).join('')}</div>`;
 if(theoryReading[id])html+=`<details class="trainExtra"><summary>Фрагмент конспекта Попкова ${I('down',17)}</summary>${paperHTML(fragments(theoryReading[id]))}</details>`;
 if(id==='8.1'||id==='9.1')html+='<a class="link related" href="#questions/pop-exam-5">Кривые Жуковского · график и формулы →</a>';
 return html+navigationSource(src)+(manual?'':originalLinks(refs));
}
function trainingView(){
 const cards=trainingCards(),card=cards.find(c=>String(c.number)===key);
 if(!card){
  const tile=c=>`<a class="trainTile" href="#training/${c.number}"><strong>Карточка №${c.number}</strong><span>${c.failures.length?c.failures.length+' отказов · ':''}${c.theory.length} теоретических вопроса${c.navigation?' · 1 тренаж':''}</span>${I('right',18)}</a>`;
  main.innerHTML=`<div class="inner narrow study training">${pageHead('Карточки тренажа','12 комплексных карточек и 3 дополнительные по теории')}
  <div class="trainGrid">${cards.slice(0,12).map(tile).join('')}</div>
  <h2>Дополнительная теория</h2><div class="trainGrid">${cards.slice(12).map(tile).join('')}</div>${foot()}</div>`;
  return;
 }
 const n=card.number,sections=[];
 if(card.failures.length)sections.push(['Отказы и особые случаи',card.failures.map(([title,...refs])=>({title,refs,manual:true}))]);
 sections.push(['Теория',card.theory.map(([title,body,...refs],i)=>{
  const id=n+'.'+(i+1),manual=['9.2','10.2','12.2'].includes(id);
  const pages=i===1?navReading[n-1]:i===3?({13:'110–115',14:'115–122',15:'123–124'})[n]:null;
  return {id,title,body,refs,manual,pages,drill:id==='1.2'?8:id==='13.2'?12:null};
 })]);
 if(card.navigation){
  const [title,za,body,...refs]=card.navigation;
  sections.push(['Штурманский тренаж',[{title,body,refs,za,drill:n}]]);
 }
 const topics=[];
 const groupHTML=sections.map(([title,items])=>`<section class="trainSection"><h2>${esc(title)} <small>${items.length}</small></h2>${items.map(item=>{
   const id=topics.push(item)-1;
   return `<details class="trainTopic" data-training-topic="${id}"><summary><span>${esc(item.title)}</span>${I('down',18)}</summary><div class="trainBody"></div></details>`;
 }).join('')}</section>`).join('');
 main.innerHTML=`<article class="inner narrow training">${pageHead('Карточка №'+card.number,'Карточки тренажа')}
 <a class="secondary" href="#training">${I('list',17)} Все карточки</a><p class="sourceNote">Для самоподготовки. Фрагменты РЛЭ 2016 года сверяйте с оригиналом и действующей документацией вашего самолёта.</p>${groupHTML}
 <div class="trainNav">${card.number>1?`<a class="secondary" href="#training/${card.number-1}">${I('back',17)} №${card.number-1}</a>`:''}
 ${card.number<cards.length?`<a class="secondary" href="#training/${card.number+1}">№${card.number+1} ${I('arrow',17)}</a>`:''}</div>${foot()}</article>`;
 for(const node of $$('[data-training-topic]')){
  const index=node.dataset.trainingTopic,item=topics[Number(index)],body=$('.trainBody',node);
  node.refreshTraining=()=>{
   if(!node.open)return;
   if(body.childElementCount){
    if(item.manual)$('.trainSources',body).innerHTML=passageHTML(n,item.refs);
    return;
   }
   body.innerHTML=trainingAnswer(item,n);
   const more=$('.trainExtra',body);
   if(more)more.addEventListener('toggle',()=>{if(more.open)bindPaper(more)});
  };
  node.addEventListener('toggle',()=>{
   node.refreshTraining();
   if(node.isConnected&&route==='training'&&key===String(n)){
    history.replaceState({...history.state,training:n,expandedTopics:$$('[data-training-topic][open]').map(t=>t.dataset.trainingTopic)},'');
   }
  });
  if(history.state?.training===n&&history.state.expandedTopics?.includes(index)){
   node.open=true;node.refreshTraining();
  }
 }
}

const studyIndex=new Map([...cases,...questions].map(x=>{
 const words=[x.title,x.group,x.aliases,x.short,x.detail,x.page,x.body,x.label,x.source?.slice(3)].filter(Boolean).join(' ');
 // Для коротких запросов и сокращений сохраняем также исходные формы слов.
 const plain=fold(words).split(' ');
 return [x,[...new Set([...plain,...plain.map(stem)])]];
}));
function studyMatches(list,query){
 if(!query.trim())return list;
 const terms=tokens(fold(query).split(' ').filter(w=>!['почему','такое','чем','отличается','как','зачем','при','от','и','на','для','ли','что'].includes(w)).join(' '));
 if(!terms.length)return [];
 return list.filter(x=>terms.every(t=>studyIndex.get(x).some(w=>w===t||t.length>=2&&w.startsWith(t))));
}
function studyHints(query){
 if(exact||fold(query).length<2)return '';
 const parts=[];
 const special=/^(особые случаи|особый случай|особые случаи в полете|осл|осо)$/i.test(fold(query));
 const faq=/^(вопросы|актуальные вопросы|вопрос|актуальные)$/i.test(fold(query));
 const hits=special?cases:studyMatches(cases,query);
 const qs=(faq?questions:studyMatches(questions,query)).filter(x=>!filter||x.refs.some(id=>byId.get(id)?.b===filter));
 if(hits.length&&(!filter||filter==='rle')){
  const c=hits[0],href=hits.length===1?caseURL(c):'#cases'+(special?'':'?q='+safe(query));
  parts.push(`<a href="${href}">${I('book',18)}<span><small>Особые случаи в полёте · РЛЭ</small>${hits.length===1?esc(c.title):'Разделы главы VIII · '+hits.length}</span>${I('right',16)}</a>`);
 }
 if(qs.length){
  const href=qs.length===1?'#questions/'+qs[0].id:'#questions'+(filter==='pop'?'?set=pop'+(faq?'':'&q='+safe(query)):faq?'':'?q='+safe(query));
  parts.push(`<a href="${href}">${I('text',18)}<span><small>Актуальные вопросы</small>${qs.length===1?esc(qs[0].title):'Вопросы по теме · '+qs.length}</span>${I('right',16)}</a>`);
 }
 return parts.length?'<div class="studyHints">'+parts.join('')+'</div>':'';
}
const sets={all:'Все',pop:'Конспект',exam:'К зачёту',calc:'Расчёты',ind:'Индивидуальные',base:'Разборы'};
function inSet(x,mode){
 switch(mode){
  case 'pop':return !!x.kind;
  case 'exam':return ['exam','extra','task'].includes(x.kind);
  case 'calc':return ['task','self','example'].includes(x.kind)||x.label?.startsWith('Расчёт')||x.id==='pop-one-q-21';
  case 'ind':return ['one','two'].includes(x.kind);
  case 'base':return !x.kind;
  default:return true;
 }
}
function studyList(){
 const emergencies=route==='cases';
 const items=emergencies?cases:questions;
 const question=!emergencies&&items.find(x=>x.id===key);
 if(question)return questionView(question);
 const groups=[...new Set(items.map(x=>x.group))];
 let mode=!emergencies&&Object.hasOwn(sets,params.get('set'))?params.get('set'):'all';
 const savedOnly=!emergencies&&params.get('repeat')==='1';
 const placeholder=emergencies?'Например, помпаж или шасси':'Поиск по вопросам и ответам';
 main.innerHTML=`<div class="inner narrow study">
 ${pageHead(studyNames[route],emergencies?'РЛЭ Л-39 · 2016 · Глава VIII, с. 149–184':'Вопросы, расчёты и материалы для подготовки')}
 ${emergencies?'<p class="studyNotice">Учебный указатель. Каждая ссылка открывает оригинал РЛЭ. Для полётов используйте действующую документацию вашего борта.</p>':''}
 <form class="searchbar" id="studyform" role="search">${I('search',21)}
 <input id="studyquery" type="search" aria-label="${placeholder}" placeholder="${placeholder}" autocomplete="off" maxlength="160" value="${esc(params.get('q')||'')}">
 <button class="ib" type="button" aria-label="Очистить запрос" id="studyreset">${I('close')}</button></form>
 ${emergencies?'':`<div class="popPills" aria-label="Фильтр карточек">${Object.entries(sets).map(([v,t])=>`<button type="button" class="chip" data-set="${v}">${t}</button>`).join('')}</div>`}
 <div class="studyTools"><select aria-label="Выберите тему" id="studygroup">
 <option value="">${emergencies?'Все разделы':'Все темы'}</option>${groups.map(g=>`<option${g===params.get('group')?' selected':''}>${esc(g)}</option>`).join('')}</select>
 ${emergencies?'<a href="#read/rle149" class="link">Начало главы '+I('up',15)+'</a>':`<button class="chip" id="repeat" aria-pressed="${savedOnly}">${I('save',16)} Повторить · ${repeat.size}</button>`}
 </div>
 <div id="studyresult"></div>${foot()}</div>`;
 const field=$('#studyquery'),group=$('#studygroup'),flag=$('#repeat');
 function update(change){
  const q=field.value.trim(),g=group.value,only=flag?.getAttribute('aria-pressed')==='true';
  $('#studyreset').hidden=!field.value;
  for(const chip of $$('[data-set]'))chip.setAttribute('aria-pressed',String(chip.dataset.set===mode));
  for(const opt of Array.from(group.options))if(opt.value)opt.hidden=!items.some(x=>x.group===opt.value&&inSet(x,mode));
  if(change){
   const p=new URLSearchParams();
   if(field.value)p.set('q',field.value);
   if(g)p.set('group',g);
   if(only)p.set('repeat','1');if(mode!=='all')p.set('set',mode);
   setURL('#'+route+(String(p)?'?'+p:''));
  }
  const matches=studyMatches(items,q).filter(x=>inSet(x,mode)&&(!g||x.group===g)&&(!only||repeat.has(x.id)));
  const out=$('#studyresult');
  if(!matches.length){
   const none=only&&!repeat.size;
   out.innerHTML=`<div class="empty"><h2>${none?'Пока нечего повторять':'Совпадений нет'}</h2><p>${none?'Откройте вопрос и нажмите «Повторить позже».':'Измените запрос или выберите другую тему.'}</p>
   <button id="clearstudy" class="secondary">${none?'К вопросам':'Сбросить фильтры'}</button>
   ${q?`<a class="secondary" href="${searchLink(q)}">Искать в книгах</a>`:''}</div>`;
   $('#clearstudy').onclick=()=>{mode='all';field.value='';group.value='';flag?.setAttribute('aria-pressed','false');update(true)};
   return;
  }
  out.innerHTML=`<p role="status" class="studyCount">Найдено ${matches.length} из ${items.length}</p>`+groups.map(g=>{
   const subset=matches.filter(x=>x.group===g);
   if(!subset.length)return '';
   return `<section><h2>${esc(g)} <small>${subset.length}</small></h2><div class="studyRows">${subset.map(x=>`
    <a href="${emergencies?caseURL(x):'#questions/'+x.id}">
     <span>${x.kind?`<small class="popLabel">${esc(x.label)} · с. ${x.source.slice(3)}</small>`:''}${highlight(x.title,q)}</span>
     ${emergencies?`<b>с. ${x.page}</b>`:repeat.has(x.id)?I('save',17):''}${I('right',16)}
    </a>`).join('')}</div></section>`;
  }).join('');
 }
 for(const chip of $$('[data-set]'))chip.onclick=()=>{mode=chip.dataset.set;group.value='';update(true)};
 field.oninput=group.onchange=()=>update(true);
 $('#studyform').onsubmit=e=>{e.preventDefault();field.blur()};
 $('#studyreset').onclick=()=>{field.value='';field.focus();update(true)};
 if(flag)flag.onclick=()=>{flag.setAttribute('aria-pressed',String(flag.getAttribute('aria-pressed')!=='true'));update(true)};
 update(false);
}
const extraSources={'pop-exam-23':[75,76,77],'pop-exam-33':[72,73,74],'pop-extra-1':[241],'pop-extra-2':[4],'pop-extra-3':[185]};
function popCard(x){
 const parts=questionSections(x.id);
 const zhuk=x.id==='pop-exam-5'||x.id==='pop-example-5';
 const siblings=questions.filter(q=>q.kind===x.kind),i=siblings.indexOf(x);
 const source=byId.get(x.source),example=x.kind==='example';
 const data=x.id.startsWith('pop-one-calc')?35:x.id.startsWith('pop-two-calc')?98:0;
 const rle=extraSources[x.id]||[];
 const turn=(q,label)=>q?`<a class="secondary" href="#questions/${q.id}">${label}</a>`:'';
 const first=x.body.split('\n')[0];
 const standAlone=!example&&!x.title.endsWith('…')&&first.replace(/[:;.]+$/,'')===x.title;
 const body=standAlone?x.body.split('\n').slice(1).join('\n'):x.body;
 const caption=x.title.endsWith('…')?x.group+' · '+x.label:x.title;
 return `<article class="inner narrow answer popSheet">
 ${pageHead('Актуальные вопросы')}
 <div class="answerMeta"><span>${esc(x.group)}</span><button id="keep" class="chip"></button></div>
 <p class="metaLine">Н. П. Попков · ${esc(x.label)} · с. ${source.n}</p>
 <h2>${esc(caption)}</h2>
 ${body?`<p class="short">${esc(body)}</p>`:''}
 <div class="popOrig">
 <a class="secondary" href="#read/${x.source}?section=${x.id}">${I('book',16)} ${example?'Полная страница':'Условие'} · с. ${source.n}</a>
 ${x.id==='pop-exam-15'?'<a class="secondary" href="#read/pop128">Продолжение · с. 128</a>':''}
 ${data?`<a class="secondary" href="#read/pop${data}">Исходные данные · с. ${data}</a>`:''}</div>
 ${rle.length?`<p class="sourceNote">Нумерация РЛЭ в издании 2003 года отличается от РЛЭ 2016 года в библиотеке.</p><div class="popOrig">${rle.map(n=>`<a class="chip" href="#read/rle${n}">РЛЭ · с. ${n}</a>`).join('')}</div>`:''}
 ${zhuk?`<div class="trainText">${zhukAnswer.split('\n').map(s=>`<p>${esc(s)}</p>`).join('')}</div>`:''}
 <h3 class="paperTitle">${example?'Расчёт в конспекте':inSet(x,'calc')?'Материал для решения':'Материал для ответа'}</h3>
 ${paperHTML(parts)}
 <p class="sourceNote">${parts.at(-1).n===113?'В этой копии с. 114–126 отсутствуют. ':''}Фрагменты учебного пособия 2003 года. Для полётов используйте действующее РЛЭ.</p>
 <div class="popTurn">${turn(siblings[i-1],'← Назад')}${turn(siblings[i+1],'Далее →')}</div>
 <a class="secondary full" href="#questions?set=pop&group=${safe(x.group)}">${esc(x.group)} · ${siblings.length}</a>
 <a class="link related" href="#book/pop">Опорный конспект ${I('book',16)}</a>
 ${foot()}</article>`;
}
function paperHTML(parts){
 return parts.map(({n,top,bottom})=>`<a class="paperPart" href="#read/pop${n}" aria-label="Открыть в конспекте страницу ${n}"><span class="paperLabel">Попков · с. ${n} ${I('up',14)}</span><span class="paper" data-page="${n}" data-top="${top}" data-bottom="${bottom}" style="aspect-ratio:419.6 / ${bottom-top}"></span></a>`).join('');
}
// PDF.js использует один активный рендер. Не прерываем фрагмент при открытии
// нескольких тем и пропускаем задания, если пользователь уже сменил экран.
let paperQueue=Promise.resolve();
function bindPaper(root){
 for(const box of $$('.paper[data-page]',root)){
  if(box.dataset.pending||$('canvas',box))continue;
  const {page,top,bottom}=box.dataset;
  box.dataset.pending='1';
  paperQueue=paperQueue.then(async()=>{
   try{
    if(!box.isConnected||box.closest('details:not([open])'))return;
    await renderPage(box,byId.get('pop'+page),false,0,{top:+top,bottom:+bottom});
   }catch{
    if(box.isConnected)box.innerHTML='<span class="note">Открыть оригинал в читалке</span>';
   }finally{delete box.dataset.pending}
  });
 }
}

function questionView(x){
 const fig=figs.find(f=>f.key===x.figure),g=guides.find(g=>g.key===x.topic);
 const more=questions.filter(q=>!q.kind&&q!==x&&(q.group===x.group||q.topic===x.topic)).slice(0,2);
 document.title=x.title+' · Л-39';
 main.innerHTML=x.kind?popCard(x):`<article class="inner narrow answer">
 ${pageHead('Актуальные вопросы')}
 <div class="answerMeta"><span>${esc(x.group)}</span><button id="keep" class="chip"></button></div>
 <h2>${esc(x.title)}</h2>
 <p class="short">${esc(x.short)}</p><p>${esc(x.detail)}</p>
 ${fig?`<div class="asidefig">${figCard(fig)}</div>`:''}
 <h3>Где читать</h3><div class="studyRows">
 ${x.refs.map(id=>{const e=byId.get(id);return `<a href="#read/${id}">${tag(e.b)}<span>${esc(e.title)}</span><b>с. ${e.n}</b>${I('right',16)}</a>`}).join('')}</div>
 ${g?`<a class="link related" href="#topic/${g.key}">Тема «${esc(g.title)}» ${I('arrow',17)}</a>`:''}
 ${more.length?`<h3>По этой теме</h3><div class="studyRows">${more.map(q=>`<a href="#questions/${q.id}"><span>${esc(q.title)}</span>${I('right',16)}</a>`).join('')}</div>`:''}
 <a class="secondary full" href="#questions">Все вопросы ${I('list',17)}</a>${foot()}</article>`;
 if(x.kind)bindPaper(main);
 const button=$('#keep');
 function redraw(){
  button.setAttribute('aria-pressed',String(repeat.has(x.id)));
  button.innerHTML=repeat.has(x.id)?I('check',16)+' На повторении':I('save',16)+' Повторить позже';
 }
 button.onclick=()=>{
  if(repeat.has(x.id))repeat.delete(x.id);else repeat.add(x.id);
  put('repeat',[...repeat]);redraw();
 };
 redraw();
}
// Полоса в поле страницы не меняет PDF и не скрывает текст.
function locateHeading(box,e){
 const selected=caseAt(e),canvas=$('canvas',box);
 if(!selected||!canvas||!box.isConnected||angle!==0||reading!=='page'||box.querySelector('.headingMark'))return;
 const sheet=document.createElement('div'),mark=document.createElement('div');
 sheet.className='caseSheet';mark.className='headingMark';mark.setAttribute('aria-hidden','true');
 mark.style.top=(selected.top/10)+'%';
 canvas.replaceWith(sheet);sheet.append(canvas,mark);
 const viewport=box.parentElement;
 viewport.scrollTop=canvas.clientHeight*selected.top/1000-viewport.clientHeight*.16;
}


function home(){
 main.innerHTML=`<section class="hero"><div class="sky"></div><div class="wrap hero-inner"><div class="overline"><b></b>Интерактивный справочник</div>
  <h1>Л-39 Альбатрос</h1>
  <form class="searchbar" id="homeform" role="search">${I('search',23)}<input type="search" id="hero-input" name="q" placeholder="Поиск по всем книгам" aria-label="Поиск по всем книгам" autocomplete="off" enterkeyhint="search"><kbd>/</kbd><button aria-label="Найти">${I('arrow',23)}</button></form>
  <div class="chips quick">${chipLinks(variants)}</div></div></section>
  <div class="wrap content">${studyCards()}${recentPage()}
    <section><div class="sectionhead"><h2>Библиотека</h2><span>6 книг <i></i>${Object.values(books).reduce((sum,b)=>sum+b.count,0).toLocaleString('ru-RU')} стр. PDF</span></div>
    <div class="shelf">${['rle','pad','pop','air','ao','av'].map(bookCard).join('')}</div></section>
    <section><div class="sectionhead"><h2>Ключевые темы</h2><a href="#topics">Все темы ${I('arrow',17)}</a></div>
    <div class="topicgrid">${guides.slice(0,6).map(topicCard).join('')}</div></section>
    <section><div class="sectionhead"><h2>Иллюстрации</h2><a href="#gallery">Все ${figs.length} ${I('arrow',17)}</a></div>
    <div class="figgrid featured">${['panel','lift','airframe','turbine'].map(k=>figs.find(f=>f.key===k)).map(figCard).join('')}</div></section>${foot()}
  </div>`;
 $('#homeform').onsubmit=e=>{e.preventDefault();goto(searchLink($('#hero-input').value.trim()))};
 $('#hero-input').oninput=e=>{if(!e.isComposing&&e.target.value){goto(searchLink(e.target.value));const x=$('#query');x.focus();x.setSelectionRange(x.value.length,x.value.length)}};
}
function topics(){
 main.innerHTML=`<div class="wrap inner">${pageHead('Темы','Подборки по материалам библиотеки с переходами к первоисточникам.')}
 ${studyCards()}<div class="topicgrid">${guides.map(topicCard).join('')}</div>${foot()}</div>`;
}
let galleryResults=[],viewerList=[],figureIndex=0,figureURL='';
const figureRef=f=>f.num.startsWith('Прил.')?f.num.replace('.','. '):'Рис. '+f.num;
function gallery(){
 const options=[...new Set(figs.map(f=>f.group))];
 const volumes=['rle','pad','air','ao','av'];
 const size=b=>figs.filter(f=>byId.get(f.id).b===b).length;
 main.innerHTML=`<div class="wrap inner study atlas">${pageHead('Иллюстрации',figs.length+' изображения из пяти книг')}
 <form class="searchbar" id="figform" role="search">${I('search',21)}
 <input id="figquery" type="search" aria-label="Поиск по иллюстрациям" placeholder="Название или номер рисунка" autocomplete="off" maxlength="160" value="${esc(params.get('q')||'')}">
 <button class="ib" type="button" aria-label="Очистить запрос" id="figclear">${I('close')}</button></form>
 <div class="studyTools"><select aria-label="Книга" id="figbook"><option value="">Все книги</option>
 ${volumes.map(b=>`<option value="${b}" ${params.get('b')===b?'selected':''}>${books[b].name} · ${size(b)}</option>`).join('')}</select>
 <select aria-label="Тема" id="figgroup"><option value="">Все темы</option>
 ${options.map(x=>`<option ${params.get('group')===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div>
 <div class="atlas-count"><span role="status"></span><button class="link" id="figreset">Сбросить всё</button></div>
 <div class="figgrid" id="figresults"></div>
 <button class="secondary full" id="figmore"></button>
 <p class="note">В скане «Самолёт и двигатель» после рисунка 47 идёт 49. Гидравлическая схема есть в <a class="link" href="#read/rle189">РЛЭ на с. 189</a>.</p>${foot()}</div>`;
 const field=$('#figquery'),book=$('#figbook'),group=$('#figgroup'),more=$('#figmore'),grid=$('#figresults');
 const lookup=figs.map(f=>{
  const e=byId.get(f.id);
  const title=fold([f.name,f.num.startsWith("Прил.")?"приложение "+f.num.slice(5)+" "+figureRef(f):"",books[e.b].short,books[e.b].name,e.title,e.chapter,f.group].join(' '));
  return title+' '+title.split(' ').map(stem).join(' ');
 });
 let shown=0;
 function append(n){
  grid.insertAdjacentHTML('beforeend',galleryResults.slice(shown,shown+n).map(figCard).join(''));
  shown=Math.min(shown+n,galleryResults.length);
  more.hidden=shown===galleryResults.length;
  more.textContent='Показать ещё · '+(galleryResults.length-shown);
  history.replaceState({...history.state,figCount:shown},'');
 }
 function update(change){
  const q=field.value.trim(),b=book.value,g=group.value;
  const terms=q.toLowerCase().replace(/^рис(?:унок)?\.?\s*/u,'');
  const number=terms.match(/^(\d+(?:[.,]\d+)?)([аб]?)$/);
  const words=fold(terms).split(' ').filter(Boolean);
  galleryResults=figs.filter((f,i)=>{
   if((b&&byId.get(f.id).b!==b)||(g&&f.group!==g))return false;
   if(number)return (number[2]?f.num:f.num.replace(/[аб]$/,''))===terms.replace(',','.');
   return words.every(w=>lookup[i].includes(w)||lookup[i].includes(stem(w)));
  });
  if(change){
   const url=new URLSearchParams();
   if(b)url.set('b',b);if(g)url.set('group',g);if(q)url.set('q',q);
   setURL('#gallery'+(url.toString()?'?'+url:''));
  }
  $('.atlas-count span').textContent='Найдено '+galleryResults.length+' из '+figs.length;
  $('#figreset').hidden=!(b||g||q);
  $('#figclear').hidden=!field.value;
  grid.innerHTML=galleryResults.length?'':'<p class="note">Измените запрос или сбросьте фильтры.</p>';
  shown=0;append(change?40:Math.max(40,history.state?.figCount||0));
 }
 more.onclick=()=>append(40);
 field.oninput=book.onchange=group.onchange=()=>update(true);
 $('#figform').onsubmit=e=>{e.preventDefault();field.blur()};
 $('#figclear').onclick=()=>{field.value='';update(true);field.focus()};
 $('#figreset').onclick=()=>{field.value=book.value=group.value='';update(true)};
 update(false);
}
function releaseFigure(){
 if(figureURL)URL.revokeObjectURL(figureURL);
 figureURL='';
}
dialog.addEventListener('close',releaseFigure);
function showFigure(f){
 if(!f)return;
 viewerList=route==='gallery'?galleryResults:figs.filter(x=>byId.get(x.id).b===byId.get(f.id).b);
 openFigure(viewerList.indexOf(f));
}
async function openFigure(index){
 if(index<0||index>=viewerList.length)return;
 figureIndex=index;
 const f=viewerList[index],e=byId.get(f.id);
 releaseFigure();
 modal(`<div class="modhead"><div>${label(e)} <span class="sub"> · ${figureRef(f)}</span><h2>${esc(f.name)}</h2></div>${btn('close','close','Закрыть')}</div>
  <div class="figure-scroll"><span class="sub">Загрузка…</span></div>
  <div class="figure-nav">${btn('figprev','left','Предыдущая иллюстрация','ib',index?'':'disabled')}<span>${index+1} из ${viewerList.length}</span>${btn('fignext','right','Следующая иллюстрация','ib',index+1<viewerList.length?'':'disabled')}</div>
  <div class="modfoot">${btn('figzoom','zoom','Увеличить или уменьшить')}${saveBtn(e.id)}<a class="primary" href="#read/${f.id}">В книге ${I('arrow',18)}</a></div>`,'viewer');
 const pane=$('.figure-scroll'),[pack,start,length]=f.file;
 try{
  const result=await fetch('./assets/atlas/'+pack+'.bin');
  if(!result.ok)throw Error('HTTP '+result.status);
  const blob=(await result.blob()).slice(start,start+length,'image/webp');
  if(!pane.isConnected||!dialog.open)return;
  const img=new Image();
  img.src=figureURL=URL.createObjectURL(blob);
  img.alt=f.name;img.dataset.action='figzoom';
  await img.decode();pane.replaceChildren(img);
 }catch{
  pane.innerHTML='<span class="sub">Изображение недоступно. Откройте страницу в книге.</span>';
 }
}
dialog.addEventListener('keydown',evt=>{
 if(!$('.figure-scroll'))return;
 if(evt.key==='ArrowRight'||evt.key==='ArrowLeft'){
  evt.preventDefault();openFigure(figureIndex+(evt.key==='ArrowRight'?1:-1));
 }
});
const configs=[
 ['Полётная','1,31',65.5,'Закрылки убраны (0°), шасси убрано. Это исходная кривая для сравнения.'],
 ['Взлётная-1','1,63',81.5,'Закрылки отклонены на 25°, шасси выпущено. Максимум Су на 0,32 выше, чем в полётной конфигурации.'],
 ['Посадочная-1','1,87',93.5,'Закрылки отклонены на 44°, шасси выпущено. Максимум Су на 0,24 выше, чем во взлётной конфигурации № 1.']
];
function compare(){
 return `<div class="compare"><div class="muted">Максимальный Су · <a href="#read/pad15">рис. 1.7, б</a></div>
  <div class="barlist" role="group" aria-label="Выберите конфигурацию">${configs.map(([l,v,w],i)=>`<button data-action="config" data-number="${i}" aria-pressed="${i===0}"><span>${l}</span><span class="track"><b style="width:${w}%"></b></span><strong>${v}</strong></button>`).join('')}</div>
  <div id="config-body" aria-live="polite">${configs[0][3]}</div>
  <small>Выберите строку для сравнения. <a href="#read/pad16">Конфигурации на с. 16</a></small></div>`;
}

function topic(g){
 const f=figs.find(f=>f.key===g.figure);
 main.innerHTML=`<div class="wrap inner">${pageHead(g.title)}
 <div class="topic-layout"><div><div class="intro"><p>${g.intro}</p>${g.key==='lift'?compare():g.key==='airframe'?'<a href="#read/rle185" class="specs"><span>Размах <b>9,12 м</b></span><span>Длина <b>12,13 м</b></span><span>Крыло <b>18,8 м²</b></span></a>':''}</div>
 ${g.key==='limits'?'<a class="secondary full reviewLink" href="#cases">Указатель особых случаев '+I('arrow',17)+'</a>':''}
 <a class="secondary full" href="${searchLink(g.query)}">${I('search',18)} Все упоминания в книгах ${I('arrow',17)}</a>
 <div class="asidefig">${figCard(f)}</div></div>
 <section><h2>Где читать</h2><div class="items">${g.links.map(([id,t,s])=>resultRow(byId.get(id),t,s,g.query)).join('')}</div></section>
 </div>${foot()}</div>`;
}
function resultRow(e,title,s='',q='',kind=''){
 return `<article class="result"><a href="${linkTo(e.id,q)}"><div class="meta">${label(e)}${kind==='scan'?'<small>Распознано</small>':kind==='note'?'<small>По теме</small>':''}</div>
 <h3>${esc(title)}</h3>${s?'<p>'+highlight(s,q)+'</p>':''}</a>${saveBtn(e.id)}</article>`;
}
function highlight(s,q){
 if(!q)return esc(s);
 const terms=tokens(q);
 return esc(s).replace(/[\p{L}\d]+(?:-[\p{L}\d]+)*/gu,w=>{
 const v=stem(fold(w));return v&&terms.some(k=>k===v||k.length>=3&&v.startsWith(k))?'<mark>'+w+'</mark>':w
 });
}
function showSaved(){
 const recentTab=key==='history',ids=(recentTab?historyList:saved).filter(k=>byId.has(k));
 main.innerHTML=`<div class="inner narrow">${pageHead('Закладки')}
  ${repeat.size&&!recentTab?`<a class="secondary full reviewLink" href="#questions?repeat=1">${I('save',17)} Вопросы для повторения · ${repeat.size} ${I('right',17)}</a>`:''}
  <div class="chips filters"><a href="#saved" class="chip ${!recentTab?'chosen':''}">Сохранённые · ${saved.length}</a><a href="#saved/history" class="chip ${recentTab?'chosen':''}">Недавние</a></div>
  ${ids.length?'<div class="items">'+ids.map(id=>{const e=byId.get(id);return resultRow(e,e.title,e.chapter===e.title?'':e.chapter)}).join('')+'</div>':empty(recentTab?'Вы ещё не открывали книги':'Нет сохранённых страниц',recentTab?'Откройте раздел из библиотеки.':'Нажмите на значок закладки в читалке или рядом с результатом поиска.')}
  ${recentTab&&ids.length?'<button data-action="clearhistory" class="link">Очистить историю чтения</button>':''}${foot()}</div>`;
}
function empty(title,body){return `<div class="empty"><h2>${esc(title)}</h2><p>${esc(body)}</p><a class="secondary" href="#home">К библиотеке ${I('arrow',16)}</a></div>`}
function bookView(b){
 const book=books[b],last=historyList.find(id=>byId.get(id)?.b===b);
 let groups=[],current;
 for(const [n,t,head,section]of book.toc){
  if(head){current={n,t,links:[]};groups.push(current)}else current.links.push({n,t:t===current.t&&['air','av'].includes(b)?'Открыть раздел':t,section});
 }
 main.innerHTML=`<div class="inner narrow">${pageHead(book.name)}<div class="bookhero ${b}">${art(b)}
 <div>${tag(b)} <span class="sub">${book.count} стр. PDF</span><h2>${book.title}</h2>
 <div class="actions"><a href="#read/${last||b+book.pages[0][0]}" class="primary">${I('book',18)} ${last?'Продолжить':'Читать'}</a>
 <a class="secondary" href="#search?b=${b}">${I('search',18)} Поиск</a>${pdfButton(b)}</div></div></div>
 ${b==='pop'?`<div class="popLinks"><a href="#questions?set=pop" class="secondary">Вопросы и задания ${I('arrow',16)}</a><a href="#questions?set=calc" class="secondary">Расчёты ${I('arrow',16)}</a></div>`:`<a class="link volumeGallery" href="#gallery?b=${b}">${I('image',18)} Иллюстрации · ${figs.filter(f=>byId.get(f.id).b===b).length} ${I('right',16)}</a>`}
 <div class="note">${book.note}</div><div class="sectionhead"><h2>Оглавление</h2><button class="secondary" data-action="jump">К странице ${I('up',16)}</button></div>
 <div class="toc">${groups.map((c,i)=>`<details ${i===0?'open':''}><summary><span>${c.t}</span><small>${c.n}</small>${I('down',17)}</summary>
 ${c.links.map(x=>`<a href="#read/${b+x.n}${x.section?'?section='+x.section:''}"><span>${x.t}</span><b>${x.n}</b></a>`).join('')}</details>`).join('')}</div>${foot()}</div>`;
}
function pdfButton(b){
 return `<button type="button" class="secondary" data-action="pdf" data-book="${b}" aria-label="Открыть файл PDF">${I('download',16)} PDF</button>`;
}
function modal(markup,cls=''){
 dialog.className=cls;dialog.innerHTML=markup;
 if(!dialog.open)dialog.showModal();document.body.classList.add('modal');
}
dialog.onclose=()=>document.body.classList.remove('modal');
function info(){
 modal(`<div class="modhead"><h2>О справочнике</h2>${btn('close','close','Закрыть')}</div>
 <p>Личная учебная библиотека Л-39. Поиск выполняется на устройстве. Закладки и история остаются в этом браузере.</p>
 ${Object.keys(books).map(b=>`<a class="booklink" href="#book/${b}">${tag(b)} <span>${books[b].title}</span>${I('right',16)}</a>`).join('')}
 <p>Нумерация в читалке соответствует печатным страницам. Номер листа PDF показан отдельно. Один лист может содержать две страницы.</p>
 <p>В РЛЭ и конспекте Попкова использован текст PDF. Остальные книги распознаны по сканам. Поиск может пропустить слова или неверно прочитать обозначения и цифры. Сверяйте фрагменты с изображением страницы.</p>
 <p class="notice">Для самостоятельного изучения. Для реальных полётов используйте действующую утверждённую документацию для конкретного самолёта.</p>
 <small>Обложка создана с помощью ИИ. Схемы в галерее взяты из книг. Читалка использует PDF.js и шрифт Manrope.</small>`);
}
let pendingRestore=0;
function searchPage(){
 filter=Object.hasOwn(books,params.get('b'))?params.get('b'):'';
 exact=params.get('exact')==='1';phrase=params.get('q')||'';
 visible=Math.max(20,Math.min(list.length,history.state?.visible||20));
 main.innerHTML=`<div class="inner narrow searchpage"><div class="searchrow">${btn('back','back','Назад')}
 <form id="searchform" role="search" class="searchbar">${I('search',21)}
 <input id="query" type="search" placeholder="Поиск по всем книгам" aria-label="Поиск по всем книгам" maxlength="160" autocomplete="off" autocapitalize="off" enterkeyhint="search" value="${esc(phrase)}">
 ${btn('erase','close','Очистить запрос')}</form></div>
 <div id="options"></div><div id="results"></div></div>`;
 const field=$('#query');
 if(!phrase||!backPos&&document.activeElement?.id==='hero-input')field.focus();
 field.oninput=e=>{
  phrase=e.target.value;visible=20;
  updateQuery();clearTimeout(delay);seq++;delay=setTimeout(runQuery,90);
 };
 $('#searchform').onsubmit=e=>{e.preventDefault();field.blur();trackQuery(phrase.trim());clearTimeout(delay);runQuery()};
 runQuery();
}
function updateQuery(){
 const p=new URLSearchParams();
 if(phrase)p.set('q',phrase);
 if(filter)p.set('b',filter);
 if(exact)p.set('exact','1');
 history.replaceState({...history.state,visible},'','#search'+(String(p)?'?'+p:''));
}
function searchControls(counts){
 const options=['',...Object.keys(books)].map(b=>`<button data-action="filter" data-b="${b}" class="chip ${filter===b?'chosen':''}">${b?books[b].short:'Все книги'}${counts?'<span>'+(counts[b]||0)+'</span>':''}</button>`).join('');
 $('#options').innerHTML=`<div class="chips filters">${options}</div>
 <label class="exact"><input id="exact" type="checkbox" ${exact?'checked':''}>Точная фраза в тексте</label>`;
 $('#exact').onchange=e=>{exact=e.target.checked;visible=20;updateQuery();runQuery()};
 const a=$('.filters .chosen');if(a)a.parentNode.scrollLeft=Math.max(0,a.offsetLeft-a.parentNode.offsetLeft-30);
}
function runQuery(){
 if(route!=='search')return;
 const q=phrase.trim(),id=++seq;
 const out=$('#results');
 $('[data-action="erase"]').hidden=!phrase;
 if(!q){
  searchControls();
  out.innerHTML=`${studyCards()}${recent.length?'<div class="sectionhead"><h2>Недавние запросы</h2><button class="link" data-action="clearqueries">Очистить</button></div><div class="chips">'+chipLinks(recent)+'</div>':''}
   <div class="sectionhead"><h2>С чего начать</h2></div>
   <div class="chips">${chipLinks([...variants,'Су','Перегрузка','Авиагоризонт','Топливная система','Шасси','Гидросистема'])}</div>
   <p class="note">Можно вводить слова в разных формах, сокращения и обозначения. Для поиска дословного выражения включите «Точная фраза».</p>
   <div class="topicgrid two">${guides.slice(0,4).map(topicCard).join('')}</div>`;return;
 }
 if(!ready){
  searchControls();out.innerHTML=loadError?`<p>Индекс не загрузился. Проверьте подключение.</p><button class="secondary" data-action="retry">Повторить</button>`:'<div class="loading">Загружаем указатель шести книг…</div>';return;
 }
 if(!$('#options').children.length)searchControls();
 if(worker)worker.postMessage({type:'search',q,id,exact});
 else{searchResults=fallback.search(q,exact);showResults()}
}
function showResults(){
 if(route!=='search')return;
 const counts={'':searchResults.length},q=phrase.trim();
 for(const h of searchResults){const b=byId.get(h.id).b;counts[b]=(counts[b]||0)+1}
 searchControls(counts);
 const filtered=searchResults.filter(h=>!filter||byId.get(h.id).b===filter);
 const suggestions=exact?[]:related(q).filter(g=>!filter||g.links.some(x=>x[0].startsWith(filter)));
 const g=suggestions[0];
 const match=g?`<a class="best" href="#topic/${g.key}"><div><small>Разбор темы</small><h2>${g.title}</h2><span>${g.sub}</span></div><div class="tinyfig"><img src="${figSrc(g.figure)}" alt=""></div>${I('right',19)}</a>`:'';
 let extra=[];
 if(g&&!exact){
  const done=new Set(filtered.map(x=>x.id));
  for (const [id,t,s]of g.links){
   if(!done.has(id)&&(!filter||byId.get(id).b===filter))extra.push(resultRow(byId.get(id),t,s,q,'note'));
  }
 }
 const ids=filtered.slice(0,visible).map(v=>v.id);
 const hints=studyHints(q);
 const content=filtered.length?`<div class="sectionhead"><h2>Результаты</h2><span role="status">${count(filtered.length)}</span></div>
 <div id="matches" class="items"></div>${visible<filtered.length?'<button class="secondary full more" data-action="more">Показать ещё '+Math.min(20,filtered.length-visible)+' '+I('down',16)+'</button>':''}`:
 `<div class="empty"><h2>${hints?'В тексте книг совпадений нет':'Совпадений нет'}</h2><p>${exact?'Выключите точную фразу или сократите запрос.':filter?'Попробуйте поиск во всех книгах.':'Попробуйте другой термин или сокращение. В сканах возможны ошибки распознавания.'}</p>
 ${filter?'<button class="secondary" data-action="filter" data-b="">Все книги</button>':exact?'<button class="secondary" data-action="loose">Поиск по смыслу темы</button>':chipLinks(['Закрылки','Су','АИ-25ТЛ'])}</div>`;
 $('#results').innerHTML=`${hints}${match}${suggestions.length>1?'<div class="chips related">'+suggestions.slice(1).map(z=>'<a class="chip" href="#topic/'+z.key+'">'+z.title+' ↗</a>').join('')+'</div>':''}
 ${extra.length?'<details class="also" '+(!filtered.length?'open':'')+'><summary>Связанные разделы · '+extra.length+I('down',17)+'</summary><div class="items">'+extra.join('')+'</div></details>':''}${content}
 <p class="note">Четыре книги распознаны по сканам. Проверяйте формулы и числа на исходной странице.</p>`;
 if(ids.length){
  if(worker)worker.postMessage({type:'snippets',id:seq,q,exact,ids});
  else snippets(ids.map(k=>[k,fallback.snippet(k,q,exact)]));
 }
}
function snippets(snips){
 if(!$('#matches'))return;
 $('#matches').innerHTML=snips.map(([id,item])=>{
   const e=byId.get(id);
   const name=e.heads.length>1?e.heads.slice().reverse().sort((x,y)=>tokens(y).filter(k=>tokens(phrase).includes(k)).length-tokens(x).filter(k=>tokens(phrase).includes(k)).length)[0]:e.title;
   return resultRow(e,name,item.s,phrase.trim(),item.kind);
 }).join('');
 if(pendingRestore){window.scrollTo(0,pendingRestore);pendingRestore=0}
}
async function loadTexts(){
 try{
  texts=await json('pages');
  if(route==='training')$$('[data-training-topic][open]').forEach(n=>n.refreshTraining?.());
  if(route==='read'&&reading==='text')drawReader();
  try{
   worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
   worker.onerror=useFallback;
   worker.onmessage=({data})=>{
    if(data.type==='ready'){ready=true;runQuery();return}
    if(data.type==='error'){useFallback();return}
    if(route!=='search'||data.id!==seq)return;
    if(data.type==='search'){searchResults=data.items;showResults()}else snippets(data.items);
   };
   worker.postMessage({type:'init',books,figs,texts});
  }catch{useFallback()}
 }catch{loadError=true;if(route==='training')$$('[data-training-topic][open]').forEach(n=>n.refreshTraining?.());runQuery()}
}
function useFallback(){
 if(fallback)return;
 worker?.terminate();worker=null;fallback=new Index(list,texts);ready=true;runQuery();
}
function jump(b,e){
 const book=books[b],pages=book.pages;
 modal(`<div class="modhead"><h2>К странице</h2>${btn('close','close','Закрыть')}</div><form id="jumpform">
 <label>Нумерация<select id="type"><option value="printed">Страница книги</option><option value="file">Лист PDF</option></select></label>
 <label>Номер<input id="number" autofocus inputmode="numeric" type="number" min="1" value="${e?.n||pages[0][0]}" required></label>
 <p class="note" id="range"></p><button class="primary full">Открыть ${I('arrow',18)}</button></form>`);
 const type=$('#type'),input=$('#number'),hint=$('#range');
 type.onchange=()=>{
   hint.textContent=type.value==='file'?'Листы 1–'+book.count:b==='pop'?'Страницы 1–113 и 127–130':'Страницы '+pages[0][0]+'–'+pages.at(-1)[0];
   input.value=type.value==='file'?e?.f||1:e?.n||pages[0][0];input.select()
 };if(e&&expanded&&reading!=='text'&&b==='ao')type.value='file';type.onchange();
 $('#jumpform').onsubmit=evt=>{
  evt.preventDefault();const n=Number(input.value),pdf=type.value==='file';
  let row=pages.find(([z,f,s])=>pdf?f===n:z===n||(s===2&&z+1===n));
  if(!row){hint.textContent=b==='pop'&&pdf&&n===114?'Лист PDF 114 пуст. Вопросы начинаются с листа 115.':b==='pop'&&!pdf&&n>=114&&n<127?'В этой копии нет страниц 114–126. Вопросы начинаются на с. 127.':pdf&&b==='ao'&&n===137?'В исходном PDF лист 137 пуст.':'Этого номера нет в загруженной книге.';return}
  dialog.close();expanded=pdf&&b==='ao';goto(linkTo(b+row[0],params.get('q')),route==='read');
 };
}
function reader(e){
 const book=books[e.b],pages=book.pages;

 historyList=[e.id,...historyList.filter(id=>id!==e.id)].slice(0,50);put('history',historyList);
 main.innerHTML=`<div class="reader">
 <div class="rhead">${btn('back','back','Назад')}<a class="rtitle" href="#book/${e.b}"><strong>${esc(caseAt(e)?.title||e.title)}</strong><span>${bname(e)} · PDF ${e.f}</span></a>
  <a class="ib" href="#book/${e.b}" aria-label="Оглавление">${I('list')}</a>${saveBtn(e.id)}
  ${btn('readmore','info','Источник и файл PDF')}</div>
  <div class="rbar"><button class="mode" data-action="page">Оригинал</button><button class="mode" data-action="text">Текст</button>
    <div class="space"></div>${btn('rotate','rotate','Повернуть страницу')}${btn('minus','minus','Уменьшить')}${btn('reset','reset','Исходный размер')}${btn('plus','plus','Увеличить')}</div>
  <div id="viewport"><div id="page"></div></div>
  <div class="rfoot">${btn('prev','left','Предыдущая страница')}
   <button data-action="jump">${I('book',17)} с. ${e.n}${e.side===2?'–'+(e.n+1):''} <small>из ${pages.at(-1)[0]}</small>${I('down',16)}</button>
   ${btn('next','right','Следующая страница')}</div></div>`;
 drawReader();
}
function adjacent(e,direction){
 const {pages,count}=books[e.b];
 if(e.b!=='ao'||!expanded||reading==='text')return pages[pages.findIndex(r=>r[0]===e.n)+direction];
 for(let f=e.f+direction;f>0&&f<=count;f+=direction){
  const first=pages.find(r=>r[1]===f);
  if(first)return first;
 }
}
function turnPage(direction){
 if(route!=='read')return;
 const e=byId.get(key),row=adjacent(e,direction);
 if(row)goto(linkTo(e.b+row[0],params.get('q')),true);
}
function resizeContent(){
 const box=$('#page');if(!box)return;
 if(reading==='page'){
  box.style.width=zoom*100+'%';box.style.maxWidth=zoom*(expanded?1250:830)+'px';box.style.fontSize='';
 }else{
  box.style.width='100%';box.style.maxWidth='760px';box.style.fontSize=(18*zoom)+'px';
 }
}
async function drawReader(){
 if(route!=='read')return;
 const e=byId.get(key),isText=reading==='text',box=$('#page');
 stopRender();resizeContent();
 $('.rfoot [data-action=prev]').disabled=!adjacent(e,-1);
 $('.rfoot [data-action=next]').disabled=!adjacent(e,1);
 const pages=books[e.b].pages;
 const pagesLabel=expanded&&!isText&&e.b==='ao'?'Лист PDF '+e.f+' <small>из '+books[e.b].count+'</small>':'с. '+e.n+(e.side===2?'–'+(e.n+1):'')+' <small>из '+pages.at(-1)[0]+'</small>';
 $('.rfoot [data-action=jump]').innerHTML=I('book',17)+' '+pagesLabel+I('down',16);
 $('.rbar [data-action=rotate]').hidden=isText;
 $$('.rbar .mode').forEach(n=>n.classList.toggle('on',n.dataset.action===reading));
 $('#viewport').scrollTo(0,0);
 if(!isText){
  box.innerHTML='<div class="loading">Открываем страницу…</div>';
  try{await renderPage(box,e,expanded,angle);locateHeading(box,e)}
  catch{if(box.isConnected)box.innerHTML=`<div class="empty">Не удалось открыть оригинал. Проверьте подключение или офлайн-загрузку.<p><button class="secondary" data-action="retryread">Повторить</button> ${pdfButton(e.b)}</p></div>`}
 }else{
  const s=texts?.[e.id]?.[0],q=caseAt(e)?.title||params.get('q')||'';
  box.innerHTML=`<div class="transcript"><div class="notice">${['rle','pop'].includes(e.b)?'Текст из PDF. Таблицы и формулы смотрите в оригинале.':'Текст по скану. Возможны ошибки распознавания. Формулы, числа и обозначения сверяйте с оригиналом.'}</div>
   ${e.figs.length?'<div class="figgrid two">'+e.figs.map(figCard).join('')+'</div>':''}
   ${s?s.split('\\n').map(l=>'<p>'+highlight(l,q)+'</p>').join(''):loadError?'Текст недоступен.':texts?'На этом листе нет текста. Перейдите к оригиналу.':'Загружаем текст…'}</div>`;
  const heading=caseAt(e);
  const target=heading&&$$('p',box).find(node=>fold(node.textContent).includes(fold(heading.title).slice(0,40)));
  if(q)(target||$('mark',box))?.scrollIntoView({block:'center'});
 }
}
function readerInfo(){
 const e=byId.get(key);
 modal(`<div class="modhead"><div>${tag(e.b)}<h2>${books[e.b].title}</h2></div>${btn('close','close','Закрыть')}</div>
  <p>${storagePage(e)} из ${books[e.b].count}</p>
  <p>${books[e.b].note}</p>${e.figs.length?'<div class="figgrid two">'+e.figs.map(figCard).join('')+'</div>':''}
  <div class="actions">${e.b==='ao'?'<button class="secondary" data-action="spread">'+(expanded?'Одна страница':'Весь разворот')+'</button>':''}${pdfButton(e.b)}
  <a class="secondary" href="#search?b=${e.b}">${I('search',17)} В книге</a></div>
  <p class="notice">Учебная копия. Сверяйте данные с действующей документацией.</p>`);
}
function offlineDialog(){
 const text=progress!==null?'Загружаем материалы. Не закрывайте приложение до завершения.':offline?'Книги, поиск и иллюстрации доступны без сети на этом устройстве.':'Сохраните все шесть книг, поиск и иллюстрации на этом устройстве. Потребуется около 200 МБ.';
 modal(`<div class="modhead"><h2>Чтение без сети</h2>${btn('close','close','Закрыть')}</div>
 <p>${text}</p>
 ${progress!==null?'<progress max="100" value="'+progress+'"></progress><p id="percent">'+progress+'%</p>':offline?'<button class="secondary" data-action="remove">Удалить офлайн-копии книг</button>':'<button class="primary full" data-action="download">'+I('cloud')+' Сохранить для офлайна</button>'}
 <p class="note">На iPhone сначала добавьте сайт на экран «Домой» через меню «Поделиться» в Safari. Затем откройте приложение с экрана «Домой» и сохраните книги в нём. Браузер может очистить данные при нехватке места.</p>`,'offlinebox');
}
async function getOffline(){
 if(progress!==null)return;
 progress=0;updateOffline();offlineDialog();
 try{
  await downloadAll(p=>{progress=p;updateOffline();if(dialog.open&&dialog.matches('.offlinebox')){$('progress',dialog).value=p;$('#percent').textContent=p+'%'}});
  offline=await offlineState();if(!offline)throw Error('Проверка загрузки не пройдена.');
  notify('Все шесть книг сохранены');
 }catch(e){notify('Не удалось завершить загрузку');if(dialog.open&&dialog.matches('.offlinebox'))modal(`<div class="modhead"><h2>Загрузка прервана</h2>${btn('close','close','Закрыть')}</div><p>${esc(e.message)} Проверьте сеть и свободное место.</p><button class="secondary" data-action="download">Повторить</button>`)}
 finally{progress=null;updateOffline();if(dialog.open&&dialog.matches('.offlinebox'))offlineDialog()}
}
function render(){
 let [path,p='']=location.hash.slice(1).split('?');
 [route,key='']=(path||'home').split('/');params=new URLSearchParams(p);
 clearTimeout(delay);stopRender();seq++;
 if(dialog.open)dialog.close();
 if(route==='book'&&!Object.hasOwn(books,key)||route==='read'&&!byId.has(key)||route==='topic'&&!guides.some(v=>v.key===key))route='home';
 document.body.dataset.view=route;header();
 document.title=(Object.hasOwn(studyNames,route)?studyNames[route]:route==='read'?(caseAt(byId.get(key))?.title||byId.get(key).title):route==='book'?books[key].name:route==='topic'?guides.find(g=>g.key===key).title:nav.find(n=>n[0]===route)?.[2]||'Справочник')+' · Л-39 Альбатрос';
 if(route!=='search')pendingRestore=0;
 if(route!=='read'||caseAt(byId.get(key))){angle=0;zoom=1;expanded=false;reading='page'}
 const handlers={home,cases:studyList,questions:studyList,training:trainingView,topics,gallery,saved:showSaved,search:searchPage,book:()=>bookView(key),read:()=>reader(byId.get(key)),topic:()=>topic(guides.find(g=>g.key===key))};
 if(Object.hasOwn(handlers,route))handlers[route]();else home();
 window.scrollTo(0,backPos);
 if(route==='search'&&phrase&&backPos)pendingRestore=backPos;
 backPos=0;
}

async function perform(node){
 const a=node.dataset.action;
 switch(a){
  case 'back':back();break;
  case 'close':dialog.close();break;
  case 'save':changeSaved(node.dataset.save);break;
  case 'config':
   $$('.barlist button').forEach(button=>button.setAttribute('aria-pressed',String(node===button)));
   $('#config-body').textContent=configs[Number(node.dataset.number)][3];break;
  case 'figure':showFigure(figs.find(f=>f.key===node.dataset.fig));break;
  case 'figprev':openFigure(figureIndex-1);break;
  case 'fignext':openFigure(figureIndex+1);break;
  case 'figzoom':$('.figure-scroll').classList.toggle('enlarged');break;
  case 'clearhistory':historyList=[];put('history',[]);showSaved();break;
  case 'clearqueries':recent=[];put('queries',[]);runQuery();break;
  case 'erase':phrase='';$('#query').value='';updateQuery();runQuery();$('#query').focus();break;
  case 'loose':exact=false;updateQuery();runQuery();break;
  case 'filter':filter=node.dataset.b;visible=20;updateQuery();runQuery();break;
  case 'more':pendingRestore=window.scrollY;visible+=20;updateQuery();showResults();break;
  case 'jump':if(route==='book')jump(key);else jump(byId.get(key).b,byId.get(key));break;
  case 'next':turnPage(1);break;
  case 'prev':turnPage(-1);break;
  case 'page':case 'text':reading=a;zoom=1;drawReader();break;
  case 'minus':case 'plus':case 'reset':
   zoom=a==='reset'?1:Math.max(reading==='page'?0.55:0.8,Math.min(reading==='page'?4:2,zoom*(a==='minus'?0.8:1.25)));resizeContent();break;
  case 'rotate':angle=(angle+90)%360;drawReader();break;
  case 'readmore':readerInfo();break;
  case 'spread':dialog.close();expanded=!expanded;reading='page';zoom=1;drawReader();break;
  case 'pdf':{
   const b=node.dataset.book,orig=node.innerHTML;
   node.disabled=true;node.textContent='Готовим PDF…';
   try{
    const u=await fileURL(b);
    const n=route==='read'?byId.get(key).f:1;
    modal(`<div class="modhead"><h2>${books[b].name}</h2>${btn('close','close','Закрыть')}</div><p>Полный исходный файл, ${count(books[b].count)}.</p><div class="actions"><a href="${u}#page=${n}" class="primary" target="_blank" rel="noopener">Открыть PDF ${I('up',17)}</a><a href="${u}" class="secondary" download="L39-${b==='pad'?'Aerodinamika-1985':b==='pop'?'Popkov-2003':b}.pdf">Скачать ${I('download',16)}</a></div>`);
   }catch{notify('Файл недоступен. Проверьте соединение.')}
   finally{node.disabled=false;node.innerHTML=orig}
   break;
  }
  case 'info':info();break;
  case 'offline':offlineDialog();break;
  case 'download':getOffline();break;
  case 'remove':await removeAll();offline=false;updateOffline();offlineDialog();break;
  case 'retry':location.reload();break;
  case 'retryread':drawReader();break;
 }
}
document.addEventListener('click',e=>{
 const action=e.target.closest('[data-action]');
 if(action){e.preventDefault();perform(action);return}
 const a=e.target.closest('a[href^="#"]');
 if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey)return;
 e.preventDefault();
 const hash=a.getAttribute('href');
 if(route==='search'&&hash.startsWith('#read/'))trackQuery(phrase.trim());
 goto(hash);
 if(hash==='#search')$('#query')?.focus();
});
document.addEventListener('keydown',e=>{
 if(dialog.open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key==='/'){e.preventDefault();if($('#figquery'))return $('#figquery').focus();if($('#studyquery'))return $('#studyquery').focus();if(route!=='search')goto('#search');$('#query')?.focus()}
 if(route==='read'&&['ArrowRight','ArrowLeft'].includes(e.key))turnPage(e.key==='ArrowRight'?1:-1);
 if(e.key==='Escape'&&route!=='home')back()
});
history.scrollRestoration='manual';
window.addEventListener('popstate',()=>{if(!books)return;backPos=history.state?.y||0;render()});
async function init(){
 try{
  [books,figs]=await Promise.all([json('catalog'),json('figures')]);
  updateCatalog(books.rle);
  ({list,byId}=entries(books,figs));
  if(!get('edition1980',false)){
   // Сохраняем старые номера отдельно. У разных изданий нет общей пагинации.
   const matches={"sd15": "air7", "sd18": "air12", "sd19": "air13", "sd20": "air14", "sd40": "air26", "sd42": "air28", "sd49": "air80", "sd59": "air56", "sd71": "air99", "sd86": "air110", "sd96": "air101", "sd99": "air103", "sd120": "air129", "sd122": "air130", "sd134": "air138", "sd144": "air153", "sd178": "air160", "sd185": "air169", "sd194": "air182", "sd196": "air186", "sd205": "air197", "sd216": "air211", "sd218": "air213"};
   const migrate=ids=>[...new Set(ids.map(k=>matches[k]||k).filter(k=>byId.has(k)))];
   const old=saved.filter(k=>k.startsWith('sd'));
   if(old.length)put('legacySD',old);
   saved=migrate(saved);historyList=migrate(historyList);
   put('saved',saved);put('history',historyList);put('edition1980',true);
   if(old.some(k=>!matches[k]))notify('У части закладок СД нет соответствия в новом издании');
  }
  saved=saved.filter(k=>byId.has(k));historyList=historyList.filter(k=>byId.has(k));
  render();loadTexts();
  prepare().then(offlineState).then(v=>{offline=v;updateOffline()}).catch(()=>{});
 }catch(e){console.error(e);main.innerHTML='<div class="wrap boot">Справочник не загрузился. <button class="secondary" data-action="retry">Повторить</button></div>'}
}
init();

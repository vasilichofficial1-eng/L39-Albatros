// Словарь предназначен для поиска, исходный текст он не изменяет.
import {guides} from './guides.js';

const skip=new Set('а и на в у по от с при об о для что как где чем или из за во со мне найти покажи про который какие какой это будет какой есть связан связано все влияет влияют влияние определения работу'.split(' '));
const group={
  cy:'су', 'cу':'су', 'сy':'су', 'сᵧ':'су','сyа':'су','cya':'су','суа':'су',cl:'су','сl':'су','α':'атак',альфа:'атак',
  'cx':'сх','cх':'сх','сx':'сх','rsbn':'рсбн',agd:'агд', 'ai':'аи','l':'л','l39':'л39',knd:'кнд',kvd:'квд',
  max:'максимум',макс:'максимум',максимальный:'максимум',максимального:'максимум',максимальная:'максимум',размах:'размах',размаха:'размах',тех:'технич', ттх:'лтх',крыльев:'крыл',крылья:'крыл',крыла:'крыл', крылами:'крыл',крыло:'крыл',
  'закрылок':'закрылк', 'щиток':'щитк', 'угла':'угол','углу':'угол','углы':'угол','углов':'угол','углом':'угол','углах':'угол','углами':'угол',
  'торможения':'торможен','торможение':'торможен', 'летчик':'летчик','летчиков':'летчик', 'коэф':'коэффициент','коэфф':'коэффициент', 'коеф':'коэффициент',
  'двигатель':'двигател','двигателя':'двигател','самолета':'самолет','самолете':'самолет','сила':'сил','силе':'сил','силой':'сил','силы':'сил','силу':'сил','сил':'сил','силою':'сил','силами':'сил','силам':'сил',
  'оси':'ось','тягой':'тяг','тяги':'тяг','тяга':'тяг','тягу':'тяг','тяге':'тяг','топлива':'топлив','топливо':'топлив','поляра':'поляр',
};
export function fold(s){
 return s.toLowerCase().replace(/[‐‑‒–—−]/g,'-').replace(/ё/g,'е').replace(/подьем/g,'подъем').replace(/подемн/g,'подъемн')
  .replace(/([сc])[\s_]*[yуᵧ](?=\s*(?:max|макс)|\b|[^\p{L}]|$)/gu,'су').replace(/([сc])_[xх]/g,'сх')
  .replace(/(?:ai|аи)[\s-]*25[\s-]*(?:тл|tl|tл)/g,'аи25тл').replace(/(?:рсбн|rsbn)[\s-]*5[\s-]*[сc]/g,'рсбн5с')
  .replace(/(?:л|l)[ -]?39/g,'л39').replace(/(^|[^\p{L}])(?:агд|agd)[ -]?1(?=[^\d]|$)/gu,'$1агд1')
  .replace(/(^|[^\p{L}])(рв|ркл|арк|рсбн|сапфир|кко|спу|сарпп|гмк|мрп|агд|ртл|пвд|кп|лу[нм]|р|аи)[\s-]+(\d+(?:-\d+)?[а-яa-z]{0,3})/gu,(_,p,x,y)=>p+x+y.replace('-',''))
  .replace(/су(?:макс|мах|max)/g,'су максимум').replace(/(^|\s)мах(?=\s|$)/g,' максимум').replace(/[^\p{L}\d]+/gu,' ').trim();
}
const endings=/(иями|ении|ения|ению|ение|ений|ений|иями|ами|ями|ыми|ими|ого|его|ему|ому|ией|ают|ить|ать|ять|ая|яя|ое|ее|ие|ые|ый|ий|ой|ом|ем|юю|ую|ых|их|ым|им|ия|ию|ии|ах|ам|ях|ов|ев|ет|ют|ей|ям|ь|я|ю|ы|а|у|е|о|и)$/;
export function stem(t){
 if(Object.hasOwn(group,t))return group[t];
 if(t.length<5||/\d/.test(t))return t;
 if(/^подъемн/.test(t))return 'подъемн';
 if(/^(?:ко[зэе]ф[фе]|коэфф)/.test(t))return 'коэффициент';
 if(/^гидравл/.test(t)||/^гидросистем/.test(t))return 'гидравл';
 if(/^атак/.test(t))return 'атак';
 if(/^крыл(ь|[аеоуы]|$)/.test(t))return 'крыл';
 if(/^тормоз(а|ов|ами|ах|ы|ом)?$/.test(t))return 'тормоз';
 if(/^закрыл(ок|к)/.test(t))return 'закрылк';
 if(/^скорост/.test(t))return 'скорост';
 if(/^топлив/.test(t))return 'топлив';
 if(/^давлен/.test(t))return 'давлен';
 const w=t.replace(endings,'');return w.length<3?t:w;
}
export function tokens(q){
 const all=fold(q).split(' ').filter(Boolean);
 const useful=all.filter(t=>!skip.has(t));
 const terms=(useful.length?useful:all).map(stem);
 if(terms.includes('сил')&&terms.includes('подъем'))terms[terms.indexOf('подъем')]='подъемн';
 return [...new Set(terms)].slice(0,16);
}

const isLift=keys=>keys.includes('су')||keys.includes('подъемн')&&(keys.includes('сил')||keys.includes('коэффициент'));
const curated=guides.map(g=>[g,g.terms.map(tokens)]);
export function related(q){
 let keys=tokens(q);
 if(!keys.length||keys.join('').length<2)return [];
 return curated.map(([g,terms])=>{
  let best=0;
  for (const t of terms){
   let count=t.filter(x=>keys.some(y=>x===y||(y.length>=3&&x.startsWith(y))||(x.length>=3&&y.startsWith(x)))).length;
   if(count)best=Math.max(best,count*3+count/t.length+(count===keys.length?3:0));
  }
  if(g.key==='lift' && isLift(keys))best+=30;
  if(g.key==='flaps' && keys.some(t=>t==='закрылк'||t==='механизац'))best+=8;
  return {g,best};
 }).filter(x=>x.best>=4).sort((a,b)=>b.best-a.best).slice(0,3).map(x=>x.g);
}
export function entries(catalog,figures){
 const list=[],byId=new Map();
 for(const [b,book] of Object.entries(catalog)){
  let chapter='',label='';
  for(const [n,f,side]of book.pages){
   const lines=book.toc.filter(t=>t[0]===n);
   const id=b+n;for(const [,name,head]of lines){if(head)chapter=name;else label=name}
   const e={id,b,n,f,side,title:label,chapter,heads:lines.map(t=>t[1]),notes:[],figs:figures.filter(x=>x.id===id)};
   list.push(e);byId.set(id,e);
  }
 }
 for(const g of guides)for(const [id,title,body] of g.links)byId.get(id)?.notes.push(title+'. '+body);
 return {list,byId};
}
function distanceOne(x,y){
 if(Math.abs(x.length-y.length)>1)return false;
 if(x.length>y.length)[x,y]=[y,x];
 let i=0;while(i<x.length&&x[i]===y[i])i++;
 if(x.length===y.length)return x.slice(i+1)===y.slice(i+1)||(x[i]===y[i+1]&&x[i+1]===y[i]&&x.slice(i+2)===y.slice(i+2));
 return x.slice(i)===y.slice(i+1);
}
function excerpt(s,keys){
 const re=/[\p{L}\d]+(?:-[\p{L}\d]+)*/gu;let hits=[];
 for(const m of s.matchAll(re)){
  const w=stem(fold(m[0]));
  if(keys.some(k=>k===w||k.length>=3&&w.startsWith(k)))hits.push([m.index,w]);
 }
 let pos=0,score=0;
 for(let i=0;i<hits.length;i++){
  const group=new Set();let j=i;
  while(j<hits.length&&hits[j][0]<hits[i][0]+118){group.add(hits[j][1]);j++}
  let v=group.size*10+j-i;
  if(v>score){pos=hits[i][0];score=v;}
 }
 const first=pos<42?0:s.lastIndexOf(' ',pos-32)+1;
 const last=s.indexOf(' ',first+170);
 return (first?'…':'')+s.slice(first,last<0?undefined:last).trim()+(last<0?'':'…');
}
const liftRefs={pad15:184,pad14:162,air14:143,pad9:151,pad10:145,pad11:119,pad16:107,pad80:111,pad13:82,pad12:70,pad25:55,pad69:55,pad82:50,pad147:32,pad40:42,pad71:52,pad81:47,pad144:42,pad145:41,pad171:41,pad185:49,pad198:50,pad236:43};
const liftAliases='коэффициент подъемной силы су';
const tags={pad9:'распределение давления по профилю крыла',pad10:'альфа угол атаки срыв потока су максимум',pad14:'механизация крыла профиль дефлектор щелевой эффект',pad15:'механизация крыла угол атаки конфигурация закрылки су максимум поляра сх аэродинамическое качество',pad16:'эффект земли экран сжимаемость механизация',air14:'механизация крыла закрылки',pad80:'минимальная скорость закрылки су максимум',pad69:'скорость сваливания конфигурация су максимум',pad82:'скорость высота су максимум',air13:'силовая схема крыла лонжерон элерон закрылок бак дефлектор',air12:'подъемная сила крыла',air26:'схема кабины приборная доска',air28:'схема кабины приборная доска',ao46:'закрылки электросхема управление',ao72:'авиагоризонт агд-1',rle185:'лтх размеры характеристики крыла механизация',rle187:'механизация крыла',rle190:'механизация управление закрылками',rle241:'лтх летные характеристики',air161:'аи-25тл принцип работы двигателя',air169:'компрессор кнд квд',rle202:'Сапфир-5 запуск двигателя'};
export class Index{
 constructor(list,pages){
  this.list=list;this.pages=pages;this.postings=new Map();this.plain=[];this.liftPages=new Set();
  for(let i=0;i<list.length;i++){
   const e=list[i],[text,second]=pages[e.id],scores=new Map();
   const add=(s,v,normalized=false)=>{
    for(let w of (normalized?s:fold(s)).split(' ')){
     if(!w)continue;
     w=stem(w);let prev=scores.get(w)||0;
     scores.set(w,prev?Math.max(prev,v)+.15:v);
    }
   };
   this.plain[i]=' '+fold(text)+' ';
   add(this.plain[i],7,true);add(second,2);add(e.notes.join(' '),10);add(e.figs.map(f=>f.name).join(' '),16);add(e.heads.join(' '),18);
   add((tags[e.id]||'')+(liftRefs[e.id]?' '+liftAliases:''),10);
   if(scores.has('су')&&e.b==='pad'&&(scores.has('атак')||scores.has('коэффициент')||scores.has('подъемн')))add(liftAliases,5);
   if(scores.has('подъемн')&&scores.has('коэффициент')){add('су',6);this.liftPages.add(i)}
   for(const [w,score]of scores){
    if(!this.postings.has(w))this.postings.set(w,[]);
    this.postings.get(w).push([i,score]);
   }
  }
  this.words=[...this.postings.keys()].sort();
 }
 lookup(k){
  const found=new Map(),add=(w,m)=>{
   for(const [i,s]of this.postings.get(w)||[])found.set(i,Math.max(found.get(i)||0,s*m));
  };
  add(k,1);
  if(k.length>=3||k==='аи'||k==='рв'){
   let a=0,b=this.words.length;
   while(a<b){const m=(a+b)>>1;if(this.words[m]<k)a=m+1;else b=m}
   for(let j=a;j<this.words.length&&this.words[j].startsWith(k);j++){
    const w=this.words[j];if(w!==k&&(k.length>=4||/\d/.test(w)||!this.postings.has(k)))add(w,.7);
   }
  }
  if(!found.size&&k.length>=5){
   for(const w of this.words)if(distanceOne(k,w)&&this.postings.get(w).length>=2)add(w,.45);
  }
  return found;
 }
 search(q,exact=false){
  const phrase=fold(q),keys=tokens(q),lift=isLift(keys);
  if(!keys.length)return [];
  let candidates;
  if(exact)candidates=this.list.map((_,i)=>[i,0]);
  else{
   const matches=keys.map(k=>this.lookup(k)).sort((a,b)=>a.size-b.size);
   candidates=[];
   for(const i of matches[0].keys()){
    if(!matches.every(m=>m.has(i)))continue;
    candidates.push([i,matches.reduce((s,m)=>s+m.get(i),0)]);
   }
  }
  const scores=[];
  for(let [i,score]of candidates){
   const e=this.list[i];
   const same=this.plain[i].includes(' '+phrase+' ');
   if(exact&&!same)continue;
   if(same)score+=9;
   if(!exact){
    if(lift)score+=liftRefs[e.id]||0;
    // Отдельное «СУ» в схемах также означает «сравнивающее устройство».
    // Не смешиваем его с коэффициентом. Дословный режим сохраняет все совпадения.
    if(keys.length===1&&keys[0]==='су'&&!liftRefs[e.id]&&!this.liftPages.has(i))continue;
    if(e.heads.some(s=>fold(s)===phrase))score+=22;
    if(e.b==='rle'&&e.n>=253||e.b==='ao'&&e.n>=265)score-=8;
   }
   scores.push({id:e.id,score,same});
  }
  return scores.sort((a,b)=>b.score-a.score);
 }
 snippet(id,q,exact){
  const e=this.list.find(v=>v.id===id),keys=tokens(q);
  if(!exact&&e.notes.length){
   const n=e.notes.map(note=>({note,score:tokens(note).filter(t=>keys.includes(t)).length})).sort((a,b)=>b.score-a.score)[0];
   if(n.score||isLift(keys)&&liftRefs[id])return {s:n.note,kind:'note'};
  }
  const t=this.pages[id][0];
  return {s:excerpt(t,keys),kind:e.b==='rle'?'text':'scan'};
 }
}


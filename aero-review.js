import {register,project,outline,radial} from './aero-geo.js';

const number=(n,d=1)=>n.toFixed(d).replace('.',',');
export function inspect(imageBox,profile,z,escape){
 const shell=document.createElement('dialog');
 shell.className='an-photo';
 shell.innerHTML=`<div class="an-photo-head"><div><b>Зона №${z.id} · сверка</b><small>Снимок из файла · север может быть повёрнут</small></div>
 <button type="button" aria-label="Закрыть" class="an-btn">Закрыть</button></div>
 <div class="an-scroll">
 <div class="an-flex an-image-tools"><label><input type="checkbox" checked> Расчётный контур</label>
 <button type="button" class="an-btn" aria-pressed="false">Увеличить</button></div>
 <div class="an-overflow"><div class="an-frame"><img alt="Исходная схема зоны №${z.id}"><svg aria-hidden="true"></svg></div></div>
 <div class="an-photo-info"></div></div>`;
 imageBox.append(shell);
 const get=q=>shell.querySelector(q),img=get('img'),svg=get('svg'),info=get('.an-photo-info');
 get('button').onclick=()=>shell.close();
 shell.addEventListener('close',()=>shell.remove(),{once:true});
 shell.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
 get('input').onchange=e=>{svg.style.display=e.target.checked?'':'none'};
 get('[aria-pressed]').onclick=e=>{
  const zoom=get('.an-frame').classList.toggle('big');
  e.target.setAttribute('aria-pressed',String(zoom));e.target.textContent=zoom?'Вписать':'Увеличить';
 };
 img.onerror=()=>{info.textContent='Не удалось прочитать этот снимок.'};
 img.onload=()=>{
  const w=img.naturalWidth,h=img.naturalHeight,r=register(z,w/h);
  if(!r){get('label').hidden=true;return}
  const px=([u,v])=>[u*w,v*h],place=xy=>px(r.uv(xy));
  const verts=outline(z,profile.center).map(place);
  const segment=(a,b,dashed)=>`<line x1="${a[0]}" x2="${b[0]}" y1="${a[1]}" y2="${b[1]}" stroke="#65ffff" stroke-width="4" ${dashed?'stroke-dasharray="11 10"':''}/>`;
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  let drawing=verts.map((v,i)=>segment(v,verts[(i+1)%verts.length],z.approxCut&&i===2)).join('');
  let rows='',sources='';
  (z.places||[]).forEach((t,i)=>{
   const xy=project(profile.center,t.coord),[x,y]=place(xy),v=radial(xy);
   let err='—';
   if(t.uv){
    const [u,b]=px(t.uv);err=number(r.error(xy,t.uv),2);
    drawing+=`<line x1="${x}" y1="${y}" x2="${u}" y2="${b}" stroke="white" stroke-width="2"/>
     <circle cx="${u}" cy="${b}" r="7" fill="#ffb945" stroke="black"/>`;
   }
   drawing+=`<circle cx="${x}" cy="${y}" r="10" fill="none" stroke="#65ffff" stroke-width="4"/>
    <text x="${x+12}" y="${y-12}" fill="white" stroke="#10202c" paint-order="stroke" font-weight="bold" stroke-width="5" font-size="29">${i+1}</text>`;
   rows+=`<tr><td>${i+1}. ${escape(t.name)}</td><td>${v.az==null?'—':number(v.az)+'°'}</td><td>${number(v.km,2)}</td><td>${err}</td></tr>`;
   if(t.source)sources+=`<p><b>${escape(t.name)}</b> · ${t.coord.map(a=>a.toFixed(5)).join(' / ')}<br>${escape(decodeURL(t.source))}</p>`;
  });
  svg.innerHTML=drawing;
  info.innerHTML=`<p>Бирюзовая линия соединяет расчётные вершины. ${z.approxCut?'Пунктир показывает примерный срез. ':''}Круги показывают справочные центры населённых пунктов, жёлтые точки — места подписей.</p>
   ${rows?`<table><thead><tr><th>Ориентир</th><th>А ист.</th><th>Д, км</th><th>Δ, км</th></tr></thead><tbody>${rows}</tbody></table>`:''}
   <p>Схема совмещена по четырём углам с общим масштабом и поворотом. ${z.approxCut?'Для среза использовано пересечение продолжений сторон. ':''}Δ показывает расстояние между подписью и справочным центром. Подписи смещены, поэтому Δ нельзя считать погрешностью аэродромной точки.</p>
   ${sources?`<details><summary>Координаты и источники</summary>${sources}<p>Среди источников есть данные © OpenStreetMap contributors (ODbL), GeoNames (CC BY) и Википедии (CC BY-SA).</p></details>`:''}`;
 };
 img.src=z.image;
 shell.showModal();
}
function decodeURL(url){try{return decodeURI(url)}catch{return url}}

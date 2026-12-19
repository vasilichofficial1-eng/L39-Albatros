const paths={
 home:'<path d="m3 10 9-7 9 7v10H14v-6h-4v6H3Z"/>',
 book:'<path d="M12 6C8 3 6 3 2 4v15c4-1 6-1 10 2 4-3 6-3 10-2V4c-4-1-6-1-10 2v15"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 image:'<rect x="2.5" y="3.5" width="19" height="17" rx="2.5"/><path d="m3 17 5-5 4 4 4.5-6 5 6"/><circle cx="8" cy="8.5" r="1.3"/>',
 save:'<path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5L5 21Z"/>',
 search:'<circle cx="10.6" cy="10.6" r="7.4"/><path d="m16 16 5 5"/>',
 arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
 up:'<path d="m5 19 14-14M5 5h14v14"/>',right:'<path d="m9 6 6 6-6 6"/>',left:'<path d="m15 6-6 6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',
 cloud:'<path d="M5.5 17a4.8 4.8 0 0 1-.2-9.2A6.7 6.7 0 0 1 18 7a5 5 0 0 1 .5 10"/><path d="M12 12v9m-3.5-3.5L12 21l3.5-3.5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',check:'<path d="m4 12 5 5L20 6"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
 wind:'<path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5M2 12h17a2.4 2.4 0 1 0-2.4-2.4M5 16h10a2.5 2.5 0 1 1-2.5 2.5"/>',
 turbine:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2"/>'+Array.from({length:9},(_,i)=>'<path d="M12 10q5-2 2-7" transform="rotate('+40*i+' 12 12)"/>').join(''),
 gauge:'<circle cx="12" cy="12" r="9.5"/><path d="m12 12 5-4M5 12h1m1-5 1 1m4-3v1m6 6h1M9 17h6"/>',
 drop:'<path d="M12 2C10 6 5 10 5 14a7 7 0 1 0 14 0c0-4-5-8-7-12zM9 14q0 3 3 3"/>',
 wing:'<path d="M2 16q-1-4 9-5l11-1L9 16q-6 3-7 0ZM3 8l13-3m-1 11 7-3"/>',
 plane:'<path d="M10 10 2 15v2l8.5-2.6.4 4.2L8 21v1l4-1 4 1v-1l-2.9-2.4.4-4.2L22 17v-2l-8-5-.6-6c-.3-3-2.5-3-2.8 0Z" transform="rotate(35 12 12)"/>',
 network:'<path d="M12 9v4m-6 3v-3h12v3"/><rect x="9" y="3" width="6" height="6" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6Z"/>',
 chart:'<path d="M3 3v17h18M6 15l4-5 4 3 6-8m-5 0h5v5"/>',
 bolt:'<path d="M14 2 4 14h7l-1 8 10-13h-7Z"/>',air:'<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 2 3-2M9 20l3-2 3 2M4 10l3-1-1-3m14 4-3-1 1-3M4 14l3 1-1 3m14-4-3 1 1 3"/>',
 route:'<path d="M7 5h10a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h10"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/>',
 layers:'<path d="m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5"/>',
 plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.4M3 12h.4M3 18h.4"/>',
 zoom:'<circle cx="10.6" cy="10.6" r="7.4"/><path d="m16 16 5 5M7 10.5h7m-3.5-3.5v7"/>',
 reset:'<path d="M9 4H4v5m11-5h5v5m-5 11h5v-5M9 20H4v-5"/>',rotate:'<path d="M20 10a8 8 0 1 0-1.6 7M20 4v6h-6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',text:'<path d="M4 7V4h16v3m-8-3v16m-4 0h8"/>',
 share:'<path d="M5 11v9h14v-9M12 15V3m-4 4 4-4 4 4"/>',
};
export function I(name,size=20){return '<svg class="icon" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>'}
const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
export const logo='<svg aria-hidden="true" viewBox="0 0 54 32" fill="currentColor"><path d="m27 1 3 4v6l23-4-5 6-18 3-1 8 6 3v2l-8-1-8 1v-2l6-3-1-8-18-3-5-6 23 4V5ZM8 16l13 2v3l-10-2Zm38 0-13 2v3l10-2Z"/></svg>';
const foil=rep(7,i=>'<path opacity="'+(.43+i*.08)+'" d="M9 '+(21+i*9)+' C77 '+(13+i*11)+' 91 '+(8+i*6)+' 150 '+(13+i*7)+' S245 '+(37+i*8)+' 310 '+(28+i*10)+'"/>')+
 rep(5,i=>'<path opacity=".6" d="M6 '+(82+i*10)+' C60 '+(85+i*10)+' 80 '+(104+i*8)+' 174 '+(103+i*8)+' S255 '+(111+i*8)+' 313 '+(117+i*6)+'"/>')+
 '<path d="M64 82C62 51 149 55 274 105Q173 86 103 93Q64 96 64 82Z" fill="#192b38" stroke-width="2.4"/><path d="m20 82 277 26M130 131V9" stroke-dasharray="4 5"/><path d="M130 86V8l-5 9m5-9 5 9M131 85l97 12-10-5m10 5-10 3" stroke-width="2"/>'+
 rep(28,i=>'<path opacity=".55" d="M'+(74+5*i)+' '+(90+1.4*Math.cos(i/4))+'l'+(16-i*.37)+' -'+(Math.min(11+i*2,27-i*.47))+'"/>');
const turbine='<g transform="rotate(-9 160 80)"><path d="M82 21l69 8 12 9 47 7 19 8 42 13 14 4v24l-14 3-51 9-58 10-35 14-45 3Z" fill="#14253a"/>'+
 rep(11,i=>'<ellipse opacity=".75" cx="'+(106+i*7)+'" cy="79" rx="'+(32-i*1.1)+'" ry="'+(52-i*1.6)+'"/>')+
 '<path d="M110 33l40 6 32 12 35 4 35 11 30 9m-175 48 43-7 40-14 64-7 30-7M130 70h139m-139 9h154m-150 7h137M177 52l9-15 33 4 8 14M145 118l10 14 31-4 16-20"/>'+
 rep(12,i=>'<path d="M'+(170+i*7)+' '+(50+i*1.2)+' l6 5 v39l-6 6Z" opacity=".8"/>')+
 '<ellipse cx="92" cy="78" rx="43" ry="57" fill="#14253a" stroke-width="2"/>'+rep(3,i=>'<ellipse cx="92" cy="78" rx="'+(37-i*3)+'" ry="'+(52-i*3)+'"/>')+
 '<g transform="translate(92 78) scale(.7 1)">'+rep(24,i=>'<path transform="rotate('+i*15+')" d="M0 -9Q15 -32 3 -46H-2Q8-28-3-10Z"/>')+
 '<circle fill="#14253a" r="11"/><circle r="8"/><circle r="2"/></g><path d="M35 78h260" opacity=".45" stroke-dasharray="4 6"/></g>';
const gauge='<g transform="translate(158 76)"><rect x="-68" y="-68" rx="20" width="136" height="136" fill="#1e243b"/>'+
 rep(4,i=>'<g transform="rotate('+90*i+')"><circle cx="-54" cy="-54" r="5"/><path d="m-56-56 4 4"/></g>')+
 rep(4,i=>'<circle r="'+(64-i*3)+'"/>')+
 rep(60,i=>'<path d="M0 -53v'+(i%5?3:8)+'" transform="rotate('+i*6+')" stroke-width="'+(i%5?1:2)+'"/>')+
 '<circle r="40"/><path d="M-39 0h78a39 39 0 0 1-78 0Z" fill="currentColor" opacity=".16" transform="rotate(18)"/><path d="m-38-12 76 24" stroke-width="2"/><path d="M-33 0h21l5 8h14l5-8h21M0-51l-4 6h8z" stroke-width="2.5"/><circle r="2.5"/>'+rep(5,i=>'<path d="M-9 '+(i*9-19)+'h18" opacity=".8" transform="rotate(18)"/>')+
 '<circle cx="53" cy="53" r="10" fill="#1e243b"/><circle cx="53" cy="53" r="7"/></g><path stroke-dasharray="4 6" d="M32 76h55m142 0h54M80 9h-8v134h8M236 9h8v134h-8"/>';
export function art(b){
 return '<div class="art '+b+'" aria-hidden="true">'+(b==='rle'?'<img alt="" src="./assets/figures/airframe.webp">':'<svg viewBox="0 0 320 152" stroke="currentColor" stroke-width="1.25" fill="none" stroke-linejoin="round">'+({nav:'<g transform="translate(160 76)"><circle r="65"/><circle r="60" stroke-dasharray="1 4.236"/><circle r="46"/><ellipse rx="25" ry="46" opacity=".58"/><path d="M-46 0h92M0-46v92M-40-23h80M-40 23h80" opacity=".45"/><path d="M-103 40Q-35-6 97-39" stroke-dasharray="5 5"/><circle cx="-103" cy="40" r="4"/><circle cx="97" cy="-39" r="4"/><g transform="rotate(29)"><path d="M0-54L13 8 0 0-13 8Z" fill="currentColor"/><path d="M0 54L13-8 0 0-13-8Z"/></g></g>',pop:'<g transform="translate(85 9)"><rect x="7" width="145" height="133" rx="8" fill="#22263e"/><path d="M25 0v133M39 21h97M39 31h52M43 49v64h91M48 91l78-32" opacity=".65"/><path d="M47 89Q68 57 95 64L136 73Q83 69 47 89ZM48 107Q68 107 84 96T117 88L132 92" stroke-width="2"/><path d="M90 69v-28l-4 7m4-7 4 7"/>'+rep(7,i=>'<path d="M0 '+(12+18*i)+'h14" stroke-width="3" stroke-linecap="round"/>')+'</g>',pad:foil,air:turbine,ao:gauge,av:'<g transform="translate(160 76)"><circle r="58"/><circle r="49"/><circle r="21"/><circle r="3" fill="currentColor"/><path d="M-84 0h69m30 0h69M0 -71v56m0 30v56M-39 -5v10m12 -10v10m54 -10v10m12 -10v10M-5 -39h10m-10 12h10m-10 54h10m-10 12h10"/><circle r="41" stroke-dasharray="1 6.16"/></g>' }[b])+'</svg>')+'</div>';
}

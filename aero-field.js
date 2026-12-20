import {WGS84} from './lib/geodesic-2.2.js';
import {geographic,project,norm} from './aero-geo.js';

// User-supplied Google Maps observations. These are not runway thresholds
// from an aeronautical publication. Labels are nominal, in true degrees.
export const fieldCenter=[45+52/60+43/3600,40+6/60+19/3600];
export const landings=[
 {course:'090°',point:[45.880391,40.089246],near:[45.880573,40.077880],far:[45.880809,40.040325]},
 {course:'270°',point:[45.880086,40.120660],near:[45.880060,40.138605],far:[45.879614,40.171335]}
];
export const extension=50000;
export function sameField(center){
 return WGS84.Inverse(...center,...fieldCenter).s12<1;
}
const radians=Math.PI/180;
export function direct(a,az,m){
 const d=WGS84.Direct(...a,az,m);
 return [d.lat2,d.lon2];
}
export function makeField(){
 return landings.map(({point,course,near,far},index)=>{
  const other=landings[1-index].point;
  const {azi1,s12}=WGS84.Inverse(...point,...other);
  // Outward back azimuth at each endpoint. Sample the same geodesic
  // on both sides. Do not snap navaids or the zone origin to this line.
  const out=norm(azi1+180);
  const path=Array.from({length:1+extension/1000},(_,i)=>direct(point,out,i*1000));
  const beacons=[near,far].map((coord,j)=>{
   const g=WGS84.Inverse(...point,...coord);
   return {coord,name:j?'ДПРМ':'БПРМ',distance:g.s12,offset:g.s12*Math.sin((g.azi1-out)*radians)};
  });
  return {point,course,actual:norm(azi1),length:s12,out,path,beacons};
 });
}

// Web Mercator on screen, local east/north at the profile centre in km.
// All azimuths and measurements still use WGS 84 via aero-geo.js.
export function projection(center){
 const R=6378.137*Math.cos(center[0]*radians);
 const merc=lat=>Math.asinh(Math.tan(lat*radians));
 const m0=merc(center[0]);
 const toMap=([lat,lon])=>[R*radians*(norm(lon-center[1]+180)-180),R*(merc(lat)-m0)];
 const toLL=([x,y])=>[Math.atan(Math.sinh(m0+y/R))/radians,norm(center[1]+x/R/radians+180)-180];
 return {toMap,toLL,fromRadial:v=>toMap(geographic(center,v)),toRadial:v=>project(center,toLL(v)),
  world:2*Math.PI*R,offset:[(center[1]+180)/360,(1-m0/Math.PI)/2]};
}
export function googleLink(ll,zoom=16){
 const u=new URL('https://www.google.com/maps/@');
 u.search=new URLSearchParams({api:'1',map_action:'map',center:ll.map(x=>x.toFixed(6)).join(','),zoom:String(Math.max(1,Math.min(20,Math.round(zoom)))),basemap:'satellite'});
 return u.href;
}

export function drawField(ctx,rows,screen,scale,width,height,text,line,circle,active,reserved=[],routes=[]){
 const a=screen(rows[0].xy),b=screen(rows[1].xy);
 const close=scale>19,big=scale>52;
 const hue='#ffd581';
 const direction=Math.atan2(b[1]-a[1],b[0]-a[0]);
 const along=[Math.cos(direction),Math.sin(direction)];
 const normal=[-along[1],along[0]];
 const shift=([x,y],v,n)=>[x+v[0]*n,y+v[1]*n];
 const tick=(pt,n)=>[shift(pt,normal,-n),shift(pt,normal,n)];
 // Prefer the usual side of the axis. Try the other side or move the
 // caption farther out when a visible turn or connecting line runs across it.
 function caption(pt,offset,radius,multi=false){
  for(const k of [1,-1,1.6,-1.6,2.2,-2.2]){
   const [x,y]=shift(pt,normal,offset*k);
   const extra=multi?15:0,lo=y-9-(y<pt[1]?extra:0),hi=lo+18+extra;
   if(x-radius<0||x+radius>width||lo<0||hi>height)continue;
   const collision=([a,b,w,h])=>a<x+radius&&a+w>x-radius&&b<hi&&b+h>lo;
   if(routes.some(collision)||reserved.some(collision))continue;
   reserved.push([x-radius,lo,2*radius,hi-lo]);return [x,y];
  }
  return null;
 }
 for(const [i,row] of rows.entries()){
  const path=row.axis.map(screen);
  line(path,'#081423dc',5);
  line(path,hue,2.4);
  const dir=i===0?-1:1;
  for(let j=10;j<=50;j+=10){
   const [x,y]=path[j];
   if(x<0||x>width||y<0||y>height)continue;
   line(tick([x,y],4),'#0a1b28',4);
   line(tick([x,y],4),hue,1.6);
   if((j===50&&scale>=1.55)||scale>6.8){
    const side=j===50&&i===1?1:-1;
    const off=side*(15+10*Math.abs(normal[0]));
    if(j===50){
     const [ux,uy]=shift([x,y],normal,off);
     const u=Math.min(width-21,Math.max(21,ux));
     reserved.push([u-21,uy-8,42,16]);text('50 км',[u,uy],hue,11);
    }else{
     const q=caption([x,y],off,9);
     if(q)text(String(j),q,hue,11);
    }
   }
  }
  const [u,v]=path[0];
  if(!close&&scale>2.1&&u>=0&&u<=width){
   const offset=Math.min(72,Math.max(37,scale*9));
   const q=caption(shift([u,v],along,dir*offset),17,18);
   if(q)text(row.course,q,hue,12,700);
  }
 }
 line([a,b],'#081423',close?10:7);
 line([a,b],'#fafaf7',close?6:4);
 if(big)line([a,b],'#173145',2,[5,4]);
 if(!close)return;
 for(const [i,row] of rows.entries()){
  const [x,y]=screen(row.xy),d=i===0?-1:1;
  const ink=active===i?'#ffdc87':'#fff';
  line(tick([x,y],8),'#101926',5);line(tick([x,y],8),ink,2.6);
  if(x>-5&&x<width+5){
   const q=caption(shift([x,y],along,big?0:d*9),-24-14*Math.abs(normal[0]),big?30:18);
   if(q)text((big?'ТП ':'')+row.course,q,ink,12,750);
  }
  for(const [k,mark] of row.marks.entries()){
   const [u,v]=screen(mark.xy);
   if(u<-12||u>width+12||v<-10||v>height+10)continue;
   const c=k?'#9eeaff':'#fff7cd';
   circle([u,v],7.5,'#0d2030','#091b2a',3);circle([u,v],6.5,c,null,2);
   if(k)circle([u,v],3,c,null,1);
   circle([u,v],1.6,null,c);
   const off=(k?-1:1)*(30+12*Math.abs(normal[0]));
   const q=caption([u,v],off,23,big);
   if(!q)continue;
   const [labelX,yy]=q;
   const sign=Math.sign((labelX-u)*normal[0]+(yy-v)*normal[1]);
   line([shift([u,v],normal,sign*9),shift([labelX,yy],normal,-sign*9)],c,1);
   text(mark.name,[labelX,yy],c,11,750);
   if(big)text(Math.round(mark.distance).toLocaleString('ru-RU')+' м',[labelX,yy+(yy<v?-15:15)],c,11);
  }
 }
}

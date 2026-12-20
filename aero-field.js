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

export function drawField(ctx,rows,screen,scale,width,height,text,line,circle,active){
 const a=screen(rows[0].xy),b=screen(rows[1].xy);
 const close=scale>19,big=scale>52;
 const hue='#ffd581';
 for(const [i,row] of rows.entries()){
  const path=row.axis.map(screen);
  line(path,'#081423dc',5);
  line(path,hue,2.4);
  const dir=i===0?-1:1;
  for(let j=10;j<=50;j+=10){
   const [x,y]=path[j];
   if(x<0||x>width||y<0||y>height)continue;
   line([[x,y-4],[x,y+4]],'#0a1b28',4);
   line([[x,y-4],[x,y+4]],hue,1.6);
   if((j===50&&scale>=2.2)||scale>6.8){
    const u=Math.min(width-27,Math.max(27,x));
    text(j+(j===50?' км':''),[u,y-14],hue,11);
   }
  }
  const [u,v]=path[0];
  if(!close&&scale>2.1&&u>=0&&u<=width){
   const offset=Math.min(72,Math.max(37,scale*9));
   text(row.course,[u+dir*offset,v+16],hue,12,700);
  }
 }
 line([a,b],'#081423',close?10:7);
 line([a,b],'#fafaf7',close?6:4);
 if(big)line([a,b],'#173145',2,[5,4]);
 if(!close)return;
 for(const [i,row] of rows.entries()){
  const [x,y]=screen(row.xy),d=i===0?-1:1;
  const ink=active===i?'#ffdc87':'#fff';
  line([[x,y-8],[x,y+8]],'#101926',5);line([[x,y-8],[x,y+8]],ink,2.6);
  if(x>-5&&x<width+5){
   const shift=big?0:d*9;
   text((big?'ТП ':'')+row.course,[x+shift,y-24],ink,12,750);
  }
  for(const [k,mark] of row.marks.entries()){
   const [u,v]=screen(mark.xy);
   if(u<-12||u>width+12||v<-10||v>height+10)continue;
   const c=k?'#9eeaff':'#fff7cd';
   circle([u,v],7.5,'#0d2030','#091b2a',3);circle([u,v],6.5,c,null,2);
   if(k)circle([u,v],3,c,null,1);
   circle([u,v],1.6,null,c);
   const labelY=v+(k?-1:1)*(big?29:32);
   const labelX=Math.min(width-25,Math.max(25,u));
   line([[u,v+(k?-9:9)],[labelX,labelY+(k?9:-9)]],c,1);
   text(mark.name,[labelX,labelY],c,11,750);
   if(big)text(Math.round(mark.distance).toLocaleString('ru-RU')+' м',[labelX,labelY+(k?-15:15)],c,11);
  }
 }
}

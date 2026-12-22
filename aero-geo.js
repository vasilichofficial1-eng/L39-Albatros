import {WGS84} from './lib/geodesic-2.2.js';

// Azimuthal equidistant projection at the profile's origin, east/right,
// north/up, kilometres. Never infer magnetic variation or a slant range.
export const norm=a=>(a%360+360)%360;
export function polar(az,km){
 const t=az*Math.PI/180;
 return [km*Math.sin(t),km*Math.cos(t)];
}
export function radial([x,y]){
 const km=Math.hypot(x,y);
 return {km,az:km<1e-7?null:norm(Math.atan2(x,y)*180/Math.PI)};
}
export function project(center,point){
 const g=WGS84.Inverse(...center,...point);
 return polar(g.azi1,g.s12/1000);
}
export function geographic(center,xy){
 const {az,km}=radial(xy);
 if(az===null)return center.slice();
 const p=WGS84.Direct(...center,az,km*1000);
 return [p.lat2,p.lon2];
}
const between=(n,l,h)=>Number.isFinite(n)&&n>=l&&n<=h;
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const ll=p=>pair(p)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
const uv=p=>pair(p)&&p.every(n=>between(n,0,1));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export function corners(z){
 const [a,b]=z.az,[n,f]=z.km;
 return [polar(a,n),polar(a,f),polar(b,f),polar(b,n)];
}
// The optional chamfer is a visual estimate measured on the source.
// The virtual corner is not part of the outline and is never a waypoint.
export function outline(z,center){
 if(z.radius)return Array.from({length:120},(_,i)=>{
  const p=WGS84.Direct(...z.centerLL,i*3,z.radius*1000);
  return project(center,[p.lat2,p.lon2]);
 });
 if(z.vertices)return z.vertices.map(ll=>project(center,ll));
 const [a,b,c,d]=corners(z);
 return z.approxCut?[a,b,mix(c,b,z.approxCut[0]),mix(c,d,z.approxCut[1]),d]:[a,b,c,d];
}
export function inOutline(p,vertices){
 const [x,y]=p;
 let inside=false;
 for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){
  const [a,b]=vertices[i],[c,d]=vertices[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
 }
 return inside;
}
export const limits={bytes:18*1024*1024,age:5000,accuracy:100};
export function checkedFix(pos,now=Date.now()){
 const c=pos?.coords;
 if(!c||!ll([c.latitude,c.longitude])||!Number.isFinite(pos.timestamp)||
    pos.timestamp>now+1000||!Number.isFinite(c.accuracy)||c.accuracy<0)return 'Нет корректной позиции';
 if(now-pos.timestamp>limits.age)return 'Позиция устарела';
 if(c.accuracy>limits.accuracy)return 'Низкая точность · '+Math.round(c.accuracy)+' м';
 return '';
}
export function validate(p){
 const fail=()=>{throw Error('Проверьте формат, азимуты, дальности и снимки файла зон.')};
 if(!p||p.format!=='albatros-zones/1'||!ll(p.center)||p.north!=='true'||p.edges!=='straight'||
   !Array.isArray(p.zones)||!between(p.zones.length,1,60))fail();
 const ids=new Set();
 for(const z of p.zones){
  if(!z||!Number.isInteger(z.id)||!between(z.id,1,999)||ids.has(z.id)||(!z.radius&&(
    !pair(z.az)||!z.az.every(a=>between(a,0,360))||
    !between(norm(z.az[1]-z.az[0]),0.1,179.9)||
    !pair(z.km)||z.km[0]<=0||z.km[0]>=z.km[1]||z.km[1]>500)))fail();
  if(z.radius!=null&&(!between(z.radius,.01,500)||!ll(z.centerLL)||!z.target||z.vertices||z.anchors||z.approxCut))fail();
  if(z.centerLL!=null&&!ll(z.centerLL))fail();
  if(z.minM!=null&&(!between(z.minM,0,30000)||!between(z.maxM,z.minM,30000)))fail();
  ids.add(z.id);
  if(z.exitM!=null&&(!Number.isInteger(z.exitM)||!between(z.exitM,0,30000)))fail();
  if(z.target!=null&&(!pair(z.target)||!between(z.target[0],0,360)||!between(z.target[1],.01,500)))fail();
  if(z.vertices!=null){
   if(!Array.isArray(z.vertices)||!between(z.vertices.length,3,30)||z.approxCut||z.anchors||
     z.vertices.some(pt=>!ll(pt)||Math.hypot(...project(p.center,pt))>550))fail();
   if(new Set(z.vertices.map(v=>v.join(','))).size!==z.vertices.length)fail();
  }
  if(z.approxCut!=null&&(!pair(z.approxCut)||!z.approxCut.every(f=>f>0&&f<1)))fail();
  if(z.target&&!inOutline(polar(...z.target),outline(z,p.center)))fail();
  if(z.image!=null&&(typeof z.image!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(z.image)))fail();
  if(z.anchors!=null&&(!Array.isArray(z.anchors)||z.anchors.length!==4||!z.anchors.every(uv)))fail();
  if(z.places!=null){
   if(!Array.isArray(z.places)||z.places.length>60)fail();
   for(const t of z.places)if(!t||typeof t.name!=='string'||t.name.length>70||!ll(t.coord)||
      (t.uv!=null&&!uv(t.uv))||(t.source!=null&&(typeof t.source!=='string'||t.source.length>1024)))fail();
  }
 }
 return p;
}

// Least-squares similarity (translation, rotation and common scale) from
// the four corners to the reference image. Settlement labels are held out.
export function register(z,aspect){
 if(!z.anchors||!between(aspect,.1,10))return null;
 const xy=corners(z),px=z.anchors.map(([u,v])=>[u*aspect,-v]);
 const mean=(a,k)=>a.reduce((s,p)=>s+p[k],0)/a.length;
 const X=mean(xy,0),Y=mean(xy,1),U=mean(px,0),V=mean(px,1);
 let r=0,s=0,d=0;
 xy.forEach(([x,y],i)=>{
  x-=X;y-=Y;
  const u=px[i][0]-U,v=px[i][1]-V;
  r+=x*u+y*v;s+=x*v-y*u;d+=x*x+y*y;
 });
 r/=d;s/=d;
 const k=Math.hypot(r,s);
 if(!Number.isFinite(k)||k<1e-8)return null;
 return {
  uv:([x,y])=>[(U+r*(x-X)-s*(y-Y))/aspect,-(V+s*(x-X)+r*(y-Y))],
  error(point,actual){
   const [u,v]=this.uv(point);
   return Math.hypot((u-actual[0])*aspect,v-actual[1])/k;
  }
 };
}

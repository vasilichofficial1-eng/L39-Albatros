import {WGS84} from './lib/geodesic-2.2.js';
import {direct,fieldCenter,landings,projection} from './aero-field.js';
import {norm} from './aero-geo.js';

// User-supplied reference geometry only. No wind, roll-in, descent,
// obstacles, timing or guidance. Neither the inputs nor arcs define a procedure.
export const starts=[
 {id:1,az:285,km:22,heading:285,sign:-1,side:0},
 {id:2,az:105,km:22,heading:105,sign:-1,side:1},
 {id:3,az:290,km:17,heading:270,sign:-1,side:0},
 {id:4,az:70,km:17,heading:90,sign:1,side:1},
 {id:5,outward:1,km:12,sign:1,toCenter:true},
 {id:6,outward:-1,km:12,sign:1,toCenter:true}
];
export const speed=350,bank=30;
const radians=Math.PI/180;
export const bankRadius=(speed/3.6)**2/(9.80665*Math.tan(bank*radians));
const west=landings[0].point;
const axis=WGS84.Inverse(...west,...landings[1].point);
const along=m=>WGS84.Direct(...west,axis.azi1,m);

// Project onto the extended geodesic between the landing observations.
// m is signed distance from the western observation. All distances are metres.
function normalFoot(centre){
 const initial=WGS84.Inverse(...west,...centre);
 let m=initial.s12*Math.cos((initial.azi1-axis.azi1)*radians);
 for(let i=0;i<8;i++){
  const p=along(m),foot=[p.lat2,p.lon2];
  const d=WGS84.Inverse(...foot,...centre);
  const delta=d.s12*Math.cos((d.azi1-p.azi2)*radians);
  if(Math.abs(delta)<1e-6)return {m,foot,distance:d.s12,east:p.azi2};
  m+=delta;
 }
 throw Error('Не удалось проверить перпендикуляр к оси');
}

function arc(start,sign,q){
 const a=WGS84.Inverse(...q.centre,...start).azi1;
 const b=WGS84.Inverse(...q.centre,...q.foot).azi1;
 const sweep=norm(sign*(b-a)),n=Math.ceil(sweep);
 const path=Array.from({length:n+1},(_,i)=>direct(q.centre,a+sign*sweep*i/n,q.radius));
 path[0]=start;path[n]=q.foot;
 return {...q,path,sweep};
}

// Draw sampled WGS 84 geodesics, including both original endpoints.
function segment(a,b){
 const g=WGS84.Inverse(...a,...b);
 const points=Array.from({length:65},(_,i)=>direct(a,g.azi1,g.s12*i/64));
 points[0]=a;points[64]=b;
 return points;
}

function approach(entry){
 const {az,km,heading,sign,side}=entry;
 const start=direct(fieldCenter,az,km*1000);
 function at(radius){
  const centre=direct(start,heading+sign*90,radius);
  const q=normalFoot(centre);
  return {...q,centre,radius,gap:q.distance-radius};
 }
 // A circle through the start has its centre on the local normal to the
 // incoming track. Tangency requires distance(centre, axis) == radius.
 let lo=0,hi=4000;
 if(at(lo).gap<=0||at(hi).gap>=0)throw Error('Касание не найдено');
 for(let i=0;i<38;i++){
  const r=(lo+hi)/2;
  if(at(r).gap>0)lo=r;else hi=r;
 }
 const turn=arc(start,sign,at((lo+hi)/2));
 const target=norm(turn.east+side*180);
 return {...entry,start,target,turn,final:segment(turn.foot,landings[side].point)};
}

// Intersect the WGS 84 runway geodesic with the circle about the field
// centre. Range is measured from the zone origin, never from a landing point.
function axisStart({km,outward}){
 const radius=km*1000;
 const origin=outward===1?axis.s12:0;
 const at=d=>along(origin+outward*d);
 const distance=p=>WGS84.Inverse(...fieldCenter,p.lat2,p.lon2).s12;
 let lo=0,hi=2*radius;
 if(distance(at(lo))>=radius||distance(at(hi))<=radius)throw Error('Не найдено пересечение с осью ВПП');
 for(let i=0;i<42;i++){
  const m=(lo+hi)/2;
  if(distance(at(m))<radius)lo=m;else hi=m;
 }
 const p=at((lo+hi)/2),start=[p.lat2,p.lon2];
 const az=norm(WGS84.Inverse(...fieldCenter,...start).azi1);
 const heading=norm(p.azi2+(outward<0?180:0));
 return {start,az,heading};
}
function returnToCenter(entry){
 const {sign}=entry;
 const {start,az,heading}=axisStart(entry);
 const radius=bankRadius,centre=direct(start,heading+sign*90,radius);
 const toward=WGS84.Inverse(...centre,...fieldCenter);
 if(toward.s12<=radius)throw Error('Нет внешней касательной к центру');
 // At the exit the radius is perpendicular to the geodesic to the field.
 // Choose the tangent in the direction of motion, never the opposite ray.
 let lo=0,hi=90;
 for(let i=0;i<42;i++){
  const a=(lo+hi)/2;
  const p=WGS84.Direct(...centre,toward.azi1-sign*a,radius);
  const line=WGS84.Inverse(p.lat2,p.lon2,...fieldCenter);
  if(Math.cos((line.azi1-p.azi2)*radians)>0)lo=a;else hi=a;
 }
 const foot=direct(centre,toward.azi1-sign*(lo+hi)/2,radius);
 const target=norm(WGS84.Inverse(...foot,...fieldCenter).azi1);
 const turn=arc(start,sign,{centre,foot,radius});
 return {...entry,az,heading,start,bank,target,turn,final:segment(foot,fieldCenter)};
}

export function makeTurns(){
 return starts.map(t=>t.toCenter?returnToCenter(t):approach(t));
}
export function ring15(){
 return Array.from({length:360},(_,a)=>direct(fieldCenter,a,15000));
}
export function overlay(view=projection(fieldCenter)){
 const toMap=view.toMap;
 const paths=makeTurns().map(t=>({
  ...t,xy:toMap(t.start),axis:toMap(t.turn.foot),
  curve:t.turn.path.map(toMap),finalLine:t.final.map(toMap)
 }));
 // 0 denotes the zone origin, which is distinct from both landing points.
 const node=id=>id?paths[id-1].start:fieldCenter;
 const links=[[3,4],[2,0],[3,0]].map(([from,to])=>({
  from,to,points:segment(node(from),node(to)).map(toMap)
 }));
 return {paths,links,ring:ring15().map(toMap)};
}

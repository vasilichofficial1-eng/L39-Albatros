import {WGS84} from './lib/geodesic-2.2.js';
import {direct,fieldCenter,landings,projection} from './aero-field.js';
import {field} from './district.js';
import {norm} from './aero-geo.js';

// User-supplied reference geometry only. No wind, roll-in, descent,
// obstacles, timing or guidance. Neither the inputs nor arcs define a procedure.
export const starts=[
 {id:1,az:285,km:22,heading:285,sign:-1,side:0},
 {id:2,az:105,km:22,heading:105,sign:-1,side:1},
 {id:3,az:290,km:17,heading:270,sign:-1,side:0},
 {id:4,az:70,km:17,heading:90,sign:1,side:1}
];
export const speed=350;
const radians=Math.PI/180;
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

export function makeTurns(){
 return starts.map(approach);
}
export function ring15(){
 return Array.from({length:360},(_,a)=>direct(fieldCenter,a,15000));
}
// The two printed rows (ПК 270 / ПК 90) traverse the same marks in reverse.
// These polar observations are independent of the calculated T3/T4 geometry.
const checks=[[287,20],[289,18],[292,16],[295,14],[300,12],[307,10],[319,8],
 [41,8],[53,10],[60,12],[65,14],[68,16],[71,18],[73,20]];
export function overlay(view=projection(fieldCenter)){
 const toMap=view.toMap;
 const paths=makeTurns().map(t=>({
  ...t,xy:toMap(t.start),axis:toMap(t.turn.foot),
  curve:t.turn.path.map(toMap),finalLine:t.final.map(toMap)
 }));
 // 0 denotes the zone origin, which is distinct from both landing points.
 const node=id=>id?paths[id-1].start:fieldCenter;
 const links=[[3,4],[2,0],[1,0]].map(([from,to])=>({
  from,to,points:segment(node(from),node(to)).map(toMap)
 }));
 const checks180=checks.map(([az,km])=>({az,km,xy:toMap(direct(field.rsbn,az,km*1000))}));
 return {paths,links,checks180,ring:ring15().map(toMap)};
}

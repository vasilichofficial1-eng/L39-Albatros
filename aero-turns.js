import {WGS84} from './lib/geodesic-2.2.js';
import {direct,fieldCenter,landings,projection} from './aero-field.js';
import {norm} from './aero-geo.js';

// User-supplied reference geometry only. No wind, roll-in, descent,
// obstacles, timing or guidance. Neither the inputs nor arcs define a procedure.
export const starts=[
 {id:1,az:285,km:22,heading:285,sign:-1,side:0},
 {id:2,az:105,km:22,heading:105,sign:-1,side:1},
 {id:3,az:290,km:17,heading:270,sign:-1,side:0},
 {id:4,az:70,km:17,heading:90,sign:1,side:1}
];
export const speed=350,bank=20;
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

function solve(entry){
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
 const exact=at((lo+hi)/2);
 function arc(q){
  const a=WGS84.Inverse(...q.centre,...start).azi1;
  const b=WGS84.Inverse(...q.centre,...q.foot).azi1;
  const sweep=norm(sign*(b-a)),n=Math.ceil(sweep);
  const path=Array.from({length:n+1},(_,i)=>direct(q.centre,a+sign*sweep*i/n,q.radius));
  path[0]=start;
  if(q===exact)path[n]=q.foot;
  return {...q,path,sweep};
 }
 const target=norm(exact.east+side*180);
 const turn=arc(exact),comparison=arc(at(bankRadius));
 const end=side===0?0:axis.s12;
 const final=Array.from({length:65},(_,i)=>{
  const p=along(exact.m+(end-exact.m)*i/64);
  return [p.lat2,p.lon2];
 });
 final[0]=turn.foot;final[64]=landings[side].point;
 return {...entry,start,target,turn,comparison,final};
}

export function makeTurns(){
 return starts.map(solve);
}
export function ring15(){
 return Array.from({length:360},(_,a)=>direct(fieldCenter,a,15000));
}
export function overlay(view=projection(fieldCenter)){
 const toMap=view.toMap;
 const paths=makeTurns().map(t=>({
  ...t,xy:toMap(t.start),axis:toMap(t.turn.foot),
  curve:t.turn.path.map(toMap),finalLine:t.final.map(toMap),
  reference:t.comparison.path.map(toMap)
 }));
 return {paths,ring:ring15().map(toMap)};
}

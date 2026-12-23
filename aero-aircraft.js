import {norm} from './aero-geo.js';

const rad=Math.PI/180;
export const bearing=v=>Number.isFinite(v)?String(Math.round(norm(v))%360).padStart(3,'0')+'°':'—';
export const heightLabel=v=>Number.isFinite(v)?Math.round(v)+' м':'—';
export const speedLabel=v=>Number.isFinite(v)?Math.round(v)+' км/ч':'—';

// A selected datum is for display only. Missing observations stay missing.
export function heightReading(fix){
 const relative=Number.isFinite(fix.datum)&&!fix.demo;
 const h=Number.isFinite(fix.altitude)?fix.altitude-(relative?fix.datum:0):null;
 return [relative?'ΔH':'H',heightLabel(h)];
}

// The Geolocation heading is a true ground track, not aircraft attitude.
export function instruments(c){
 const speed=Number.isFinite(c.speed)&&c.speed>=0?c.speed*3.6:null;
 return {
  course:speed!==0&&Number.isFinite(c.heading)&&c.heading>=0&&c.heading<360?c.heading:null,
  speed,altitude:Number.isFinite(c.altitude)?c.altitude:null,
  vertical:Number.isFinite(c.altitudeAccuracy)&&c.altitudeAccuracy>=0?Math.ceil(c.altitudeAccuracy):null
 };
}

// A single invertible ground-to-pixel transform for all map features and hits.
// Rotate north-up coordinates by the negative true ground track on the canvas.
export function camera(w,h,center,scale,up=0){
 const c=Math.cos(up*rad),s=Math.sin(up*rad),a=w/2,b=h/2;
 const screen=([x,y])=>{
  const dx=(x-center[0])*scale,dy=(y-center[1])*scale;
  return [a+dx*c-dy*s,b-dx*s-dy*c];
 };
 const world=([x,y])=>{
  const dx=(x-a)/scale,dy=(b-y)/scale;
  return [center[0]+dx*c+dy*s,center[1]-dx*s+dy*c];
 };
 return {screen,world};
}

export function orientation(fix,locked,trackUp){
 return locked&&trackUp&&Number.isFinite(fix?.course)?fix.course:0;
}

export function drawNorth(ctx,up){
 ctx.save();ctx.translate(27,28);
 ctx.beginPath();ctx.arc(0,0,21,0,Math.PI*2);
 ctx.fillStyle='#091b2ae6';ctx.fill();ctx.strokeStyle='#90afc285';ctx.lineWidth=1;ctx.stroke();
 ctx.save();ctx.rotate(-up*rad);
 ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(5,-9);ctx.lineTo(0,-11);ctx.lineTo(-5,-9);
 ctx.closePath();ctx.fillStyle='#ffae69';ctx.fill();ctx.restore();
 ctx.font='750 12px Manrope,Arial,sans-serif';ctx.fillStyle='#f0fbff';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('С',0,0);
 ctx.restore();
}

// Prefer a stable right-hand panel. Move it across the aircraft only if it
// would conceal a zone centre or cross the edge of the map.
export function panelBox(fix,[x,y],w,h,centres=[]){
 const bw=99,bh=fix.demo?75:61;
 const top=Math.min(h-bh-5,Math.max(5,y-bh/2));
 const right=x+29,left=x-29-bw;
 const covered=l=>centres.filter(([u,v])=>u>l-8&&u<l+bw+8&&v>top-8&&v<top+bh+8).length;
 const useLeft=left>=4&&(right+bw>w-5||covered(left)<covered(right));
 return [useLeft?left:Math.min(w-bw-4,right),top,bw,bh];
}

// Original top-view jet silhouette. The fuselage centre is the measured position.
export function drawAircraft(ctx,fix,pos,up,w,h,scale,rect=panelBox(fix,pos,w,h)){
 const [x,y]=pos,known=Number.isFinite(fix.course);
 const ink=fix.demo?'#ffce86':known?'#83f6ff':'#c0cbd5';
 ctx.save();ctx.translate(x,y);
 const uncertainty=fix.accuracy*scale/1000;
 if(uncertainty>18){
  ctx.beginPath();ctx.arc(0,0,uncertainty,0,2*Math.PI);
  ctx.fillStyle='#46beff1c';ctx.fill();ctx.strokeStyle='#93dfff8c';ctx.lineWidth=1;ctx.stroke();
 }
 ctx.rotate(known?(fix.course-up)*rad:0);
 ctx.beginPath();ctx.moveTo(0,-24);
 ctx.bezierCurveTo(2,-22,3,-15,3,-9);
 ctx.lineTo(5,-7);ctx.lineTo(5,-4);
 ctx.lineTo(20,3);ctx.lineTo(21,8);ctx.lineTo(4,5);
 ctx.lineTo(2.7,14);ctx.lineTo(8.5,18);ctx.lineTo(8.5,21);ctx.lineTo(1.9,19);
 ctx.lineTo(0,22);
 ctx.lineTo(-1.9,19);ctx.lineTo(-8.5,21);ctx.lineTo(-8.5,18);ctx.lineTo(-2.7,14);
 ctx.lineTo(-4,5);ctx.lineTo(-21,8);ctx.lineTo(-20,3);
 ctx.lineTo(-5,-4);ctx.lineTo(-5,-7);ctx.lineTo(-3,-9);
 ctx.bezierCurveTo(-3,-15,-2,-22,0,-24);
 ctx.closePath();ctx.lineJoin='round';ctx.strokeStyle='#061725';ctx.lineWidth=5;ctx.stroke();
 ctx.fillStyle=ink;ctx.fill();ctx.lineWidth=1.2;ctx.strokeStyle='#fff';ctx.stroke();
 ctx.fillStyle='#0b354c';ctx.beginPath();ctx.ellipse(0,-9,1.85,5,0,0,Math.PI*2);ctx.fill();
 ctx.fillRect(-.9,9,1.8,9);
 if(!known){
  ctx.fillStyle='#152839';ctx.font='bold 13px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',0,2);
 }
 ctx.restore();
 const [l,top,bw,bh]=rect;
 ctx.save();ctx.beginPath();ctx.roundRect(l,top,bw,bh,8);
 ctx.fillStyle='#061624f2';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=1.2;ctx.stroke();
 ctx.textBaseline='middle';ctx.textAlign='left';
 if(fix.demo){ctx.font='800 10px Manrope,Arial,sans-serif';ctx.fillStyle=ink;ctx.fillText('ДЕМО',l+8,top+10)}
 const fields=[['ПУ',bearing(fix.course)],heightReading(fix),['V',speedLabel(fix.speed)]];
 fields.forEach(([k,v],i)=>{
  const yy=top+(fix.demo?27:13)+i*17;
  ctx.textAlign='left';ctx.font='700 10px Manrope,Arial,sans-serif';ctx.fillStyle=ink;ctx.fillText(k,l+8,yy);
  ctx.textAlign='right';ctx.font='750 12px Manrope,Arial,sans-serif';ctx.fillStyle='#fff';ctx.fillText(v,l+bw-7,yy);
 });
 ctx.restore();
 return [l,top,bw,bh];
}

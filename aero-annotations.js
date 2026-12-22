import {bearing} from './aero-aircraft.js';
import {norm,radial} from './aero-geo.js';

const overlap=([x,y,w,h],[l,t,a,b],gap=1)=>x<l+a+gap&&x+w+gap>l&&y<t+b+gap&&y+h+gap>t;
const mix=(p,q,t)=>p.map((v,k)=>v+(q[k]-v)*t);
const midBox=([x,y],w,h)=>[x-w/2,y-h/2,w,h];

// Work in unwrapped polar coordinates around the KTA, never in screen axes.
// Match the four limits to actual edges. A fifth (cut) side stays in the outline.
export function zoneSides(z,vertices){
 if(z.radius)return [];
 const span=norm(z.az[1]-z.az[0]),depth=z.km[1]-z.km[0];
 const polar=vertices.map(v=>{
  const {az,km}=radial(v);
  return [(norm(az-z.az[0]+180)-180)/span,(km-z.km[0])/depth];
 });
 return ['left','right','near','far'].map((side,i)=>{
  const k=i>>1,limit=i%2;
  let index=0,best=Infinity;
  for(let j=0;j<polar.length;j++){
   const a=polar[j],b=polar[(j+1)%polar.length];
   const error=Math.abs(a[k]-limit)+Math.abs(b[k]-limit)-.15*Math.abs(a[1-k]-b[1-k]);
   if(error<best){best=error;index=j}
  }
  const value=k?z.km[limit]:z.az[limit];
  return {side,index,value,label:k?'Д '+Math.round(value):bearing(value)};
 });
}

export function annotate(ctx,shapes,screen,w,h,highlight,blocked,circle,text){
 const marks=[],taken=blocked.concat([[0,0,50,54],[0,h-40,117,40],[w-60,h-110,60,110]]);
 const items=shapes.map(s=>{
  const vs=s.polygon.map(screen);
  const [x,y]=[0,1].map(k=>vs.map(p=>p[k]));
  const size=Math.min(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y));
  return {...s,vs,pos:screen(s.mid),size,focus:s.z===highlight};
 }).filter(({vs})=>![0,1].some(k=>vs.every(p=>p[k]<-30)||vs.every(p=>p[k]>(k?h:w)+30)))
 .sort((a,b)=>Number(b.focus)-Number(a.focus)||b.size-a.size);
 const fits=rect=>rect[0]>=2&&rect[1]>=2&&rect[0]+rect[2]<=w-2&&rect[1]+rect[3]<=h-2&&!taken.some(r=>overlap(rect,r));
 function plate([x,y,b,d],c){
  ctx.beginPath();ctx.roundRect(x,y,b,d,5);
  ctx.fillStyle='#061d2de8';ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=1;ctx.stroke();
 }
 const color=i=>i.focus?'#ffd295':'#84ffea';
 for(const item of items){
  const {z,pos:[x,y],size,focus}=item;
  if(x<0||y<0||x>w||y>h)continue;
  const c=color(item),rich=focus||size>=98;
  const tag='№'+z.id+(z.exitM!=null?' · '+z.exitM+' м':'');
  const center=z.target?bearing(z.target[0])+' · '+Math.round(z.target[1])+' км':'';
  const compact=midBox([x,y],z.id>9?23:17,17);
  let rect=compact;
  if(rich&&center){
   const big=midBox([x,y],93,36);
   if(fits(big))rect=big;
  }else if(size>=63&&z.exitM!=null){
   const medium=midBox([x,y],73,18);
   if(fits(medium))rect=medium;
  }
  if(rect===compact){
   if(!fits(compact)){
    const alt=[[0,-16],[0,16],[-16,0],[16,0]].map(([u,v])=>midBox([x+u,y+v],compact[2],17)).find(fits);
    if(alt)rect=alt;
   }
   plate(rect,c);text(z.id,[rect[0]+rect[2]/2,rect[1]+8.5],c,11,800);
  }else{
   plate(rect,c);text(tag,[x,rect[3]>18?y-8:y],'white',rect[3]>18?12:10,750);
   if(rect[3]>18)text(center,[x,y+8],c,11,700);
  }
  taken.push(rect);marks.push({pos:[x,y],z,rect});
 }
 for(const item of items){
  const {z,vs,pos,size,focus}=item,c=color(item);
  const limits=z.radius?[{index:0,label:'R '+z.radius+' км'}]:item.sides;
  const font=focus||size>95?12:10;
  for(const {index,label} of limits){
   const a=vs[index],b=vs[(index+1)%vs.length];
   const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
   let nx=(a[1]-b[1])/d,ny=(b[0]-a[0])/d;
   if((a[0]-pos[0])*nx+(a[1]-pos[1])*ny<0){nx=-nx;ny=-ny}
   const bw=z.radius?50:font===12?39:31,bh=font+5;
   let placed=false;
   for(const shift of [0,1,-1,1.7,-1.7]){
    const off=shift*(Math.abs(nx)*bw/2+Math.abs(ny)*bh/2+2);
    for(const k of [.5,.36,.64,.22,.78,.1,.9]){
     const p=mix(a,b,k);
     if(p[0]<0||p[1]<0||p[0]>w||p[1]>h)continue;
     const q=[p[0]+nx*off,p[1]+ny*off],rect=midBox(q,bw,bh);
     if(!fits(rect))continue;
     if(shift){
      ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.strokeStyle=c;ctx.lineWidth=1.1;ctx.stroke();
      circle(p,1.7,null,c);
     }
     plate(rect,c+'aa');text(label,q,c,font,750);
     taken.push(rect);marks.push({z,pos:p,rect,edge:true});placed=true;break;
    }
    if(placed)break;
   }
  }
 }
 return {marks,taken};
}

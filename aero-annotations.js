import {bearing} from './aero-aircraft.js';
import {norm,radial} from './aero-geo.js';

const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const overlap=(a,b,p=0)=>Math.max(0,Math.min(a[0]+a[2]+p,b[0]+b[2])-Math.max(a[0]-p,b[0]))*
 Math.max(0,Math.min(a[1]+a[3]+p,b[1]+b[3])-Math.max(a[1]-p,b[1]));
const rectAt=([x,y],r)=>[x-r,y-r,2*r,2*r];
const near=(x,y,r)=>[clamp(x,r[0],r[0]+r[2]),clamp(y,r[1],r[1]+r[3])];
const boxOf=points=>{
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
 return [x,y,Math.max(...xs)-x,Math.max(...ys)-y];
};

// The supplied polygon has no radial sides. Mark the extreme vertices
// instead of inventing two radial edges or discarding its fifth vertex.
export function edgeAnchors(z,vertices,projected){
 if(z.vertices)return z.az.map(a=>{
  const diff=v=>Math.abs(norm(radial(v).az-a+180)-180);
  const k=projected.reduce((j,v,i)=>diff(v)<diff(projected[j])?i:j,0);
  return vertices[k];
 });
 const n=vertices.length;
 return [[0,1],[n-1,n-2]].map(([i,j])=>vertices[i].map((v,k)=>(v+vertices[j][k])/2));
}

// On narrow portrait overviews, give the nine labels stable slots around
// the outside. Their leader lines still use the actual projected centres.
function portrait(items,w,h){
 const left=6,right=w-86,middle=Math.round(w/2)-40;
 const top=Math.max(60,Math.round((h-430)*.25+60));
 const row=Math.max(top+58,Math.round(h/2-113));
 const lower=Math.min(h-152,Math.round(h/2+77));
 const bottom=Math.min(h-93,lower+66);
 const slots={
  1:[middle,top-13],2:[right,top-15],3:[right,Math.round(h/2-55)],
  4:[right,lower],5:[middle+44,bottom],6:[middle-44,bottom],
  7:[left,lower],8:[left,row],9:[left,top]
 };
 return items.map(i=>({...i,rect:[...slots[i.z.id],80,52],small:true,rich:true}));
}
export function arrange(items,w,h,origin,blocked=[],overview=false){
 if(overview&&w>=277&&w<540&&h>=430&&items.length===9&&items.every(i=>i.z.id<=9&&i.z.target&&i.z.exitM!=null))
  return portrait(items,w,h);
 const small=w<540||h<410;
 const busy=[[3,4,50,50],[0,h-39,110,39],...blocked];
 const avoid=items.map(i=>rectAt(i.pos,9));
 const shapes=items.map(i=>i.box).filter(b=>b[2]*b[3]<16000);
 const ordered=items.slice().sort((a,b)=>Number(b.focus)-Number(a.focus)||a.z.id-b.z.id);
 const places=[];
 for(const item of ordered){
  const {z,pos,box}=item,[x,y]=pos;
  if(x<0||x>w||y<0||y>h)continue;
  const rich=z.target&&z.exitM!=null;
  const bw=rich?(small?80:98):28,bh=rich?(small?52:60):27;
  const large=Math.min(box[2],box[3])>140;
  const ax=x-origin[0],ay=y-origin[1],d=Math.hypot(ax,ay)||1;
  const aim=large?-Math.PI/2:Math.atan2(ay,ax);
  let best=Infinity,rect;
  // Penalise covering a centre or another card more than a long leader.
  // Try to put each card outside its polygon and on the same side of the field.
  for(let j=0;j<24;j++){
   const angle=aim+j*Math.PI/12,dx=Math.cos(angle),dy=Math.sin(angle);
   const r0=Math.min((bw/2+9)/Math.abs(dx),(bh/2+9)/Math.abs(dy));
   for(let r=r0;r<=r0+Math.min(290,Math.max(w,h)*.68);r+=10){
    const l=clamp(Math.round(x+dx*r-bw/2),5,w-5-bw),t=clamp(Math.round(y+dy*r-bh/2),5,h-5-bh);
    const b=[l,t,bw,bh],cx=l+bw/2-x,cy=t+bh/2-y;
    const dist=Math.hypot(cx,cy);
    let score=dist+(large?8*(1+cy/(dist||1)):1.15*(dist-(cx*ax+cy*ay)/d));
    if(score>=best)continue;
    for(const q of busy)score+=overlap(b,q,4)*50;
    for(const q of avoid)score+=overlap(b,q,2)*7;
    if(score>=best)continue;
    for(const q of shapes)score+=overlap(b,q,2)*.17;
    if(score>=best)continue;
    const [ex,ey]=near(x,y,b);
    for(const q of busy){
     for(let k=1;k<5;k++){
      const a=x+(ex-x)*k/5,c=y+(ey-y)*k/5;
      if(a>q[0]&&a<q[0]+q[2]&&c>q[1]&&c<q[1]+q[3]){score+=100;break}
     }
    }
    if(score<best){rect=b;best=score}
   }
  }
  if(!rect)continue;
  busy.push(rect);places.push({...item,rect,small,rich});
 }
 return places;
}

export function annotate(ctx,shapes,screen,origin,width,height,highlight,show,blocked,line,circle,text,overview=false){
 const focused=shapes.find(s=>s.z===highlight);
 const items=shapes.map(s=>{
  const vs=s.polygon.map(screen);
  return {...s,pos:screen(s.mid),box:boxOf(vs),vs,focus:s===focused};
 }).filter(({box:[x,y,w,h]})=>x+w>=0&&y+h>=0&&x<=width&&y<=height);
 const layout=show?arrange(items,width,height,origin,blocked,overview):[];
 const ink=i=>i.focus?'#ffd088':highlight?'#bfe6e2':'#7cffe8';
 const marks=[];
 for(const i of layout){
  const [x,y]=i.pos,q=near(x,y,i.rect);
  line([i.pos,q],'#081826',3.3);
  line([i.pos,q],ink(i),1.2);
 }
 for(const i of items){
  const [x,y]=i.pos;
  if(x<0||y<0||x>width||y>height)continue;
  const color=ink(i);
  if(!show){
   circle(i.pos,12,color,'#0b2131',1.5);text(i.z.id,i.pos,color,13,750);
  }else{
   circle(i.pos,6.1,'#061725','#102736',2.6);
   circle(i.pos,5,color,null,1.6);circle(i.pos,2,null,'#ffffff');
  }
  marks.push({pos:i.pos,z:i.z,rect:layout.find(p=>p.z===i.z)?.rect});
 }
 // At detailed scales each boundary is also labelled at its own side.
 const taken=blocked.concat(layout.map(t=>t.rect));
 if(show)for(const i of items){
  if(i.z.radius)continue;
  if(!i.focus&&Math.min(i.box[2],i.box[3])<125)continue;
  const edges=edgeAnchors(i.z,i.vs,i.vsRadial);
  edges.forEach(([x,y],k)=>{
   if(x<0||x>width||y<0||y>height)return;
   const theta=Math.atan2(y-i.pos[1],x-i.pos[0]);
   const [a,b]=[clamp(x+24*Math.cos(theta),24,width-24),clamp(y+17*Math.sin(theta),12,height-12)];
   const rect=[a-20,b-10,40,20];
   if(!taken.some(r=>overlap(r,rect,1))){
    text(bearing(i.z.az[k]),[a,b],ink(i),12,750);taken.push(rect);
   }
  });
 }
 for(const i of layout){
  const {z,rect:[l,t,w,h],small}=i,c=ink(i);
  ctx.save();ctx.beginPath();ctx.roundRect(l+.5,t+.5,w-1,h-1,8);
  ctx.fillStyle='#071b2bf2';ctx.fill();ctx.strokeStyle=i.focus?'#ffbe69':'#599a9e';ctx.lineWidth=1;ctx.stroke();
  ctx.textBaseline='middle';ctx.textAlign='center';
  function label(v,x,y,size,color,weight=700){
   ctx.font=weight+' '+size+'px Manrope,Arial,sans-serif';ctx.fillStyle=color;ctx.fillText(v,l+x,t+y);
  }
  if(i.rich){
   const row=small?12:14,chip=small?18:21;
   ctx.beginPath();ctx.roundRect(l+4,t+4,chip,chip,5);ctx.fillStyle=c;ctx.fill();
   label(z.id,4+chip/2,5+chip/2,small?13:15,'#082031',800);
   label(z.exitM+' м',(w+chip+4)/2,row+1,small?12:14,'#fff');
   const cy=small?29:34;
   circle([l+9,t+cy],3.6,c,null,1);circle([l+9,t+cy],1.4,null,c);
   label(bearing(z.target[0])+' · '+Math.round(z.target[1])+' км',(w+11)/2,cy,small?10:12,c);
   label(z.az.map(bearing).join('–'),w/2,h-9.5,small?10:11,'#d2dfed',600);
  }else label(z.id,w/2,h/2,14,c);
  ctx.restore();
 }
 return {marks,taken};
}

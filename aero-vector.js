// Minimal MVT 2.1 reader for the OpenMapTiles linear features used here.
// https://github.com/mapbox/vector-tile-spec/tree/master/2.1
// No evaluation of styles or remote code. Ignore IDs and unrelated layers.
const decoder=new TextDecoder();
function invalid(){throw Error('Повреждённый фрагмент карты')}
function reader(bytes){
 let i=0;
 const uint=()=>{
  let n=0,factor=1;
  for(let k=0;k<10&&i<bytes.length;k++){
   const b=bytes[i++];n+=(b&127)*factor;
   if(b<128)return n;
   factor*=128;
  }
  invalid();
 };
 function take(len){
  const from=i;i+=len;
  if(i>bytes.length)invalid();
  return bytes.subarray(from,i);
 }
 function fields(visit){
  while(i<bytes.length){
   const key=uint(),field=key>>>3;
   switch(key&7){
    case 0:visit(field,uint());break;
    case 1:take(8);break;
    case 2:visit(field,take(uint()));break;
    case 5:take(4);break;
    default:invalid();
   }
  }
 }
 return {uint,fields,more:()=>i<bytes.length};
}
function stringValue(b){
 let s='';
 reader(b).fields((tag,data)=>{if(tag===1)s=decoder.decode(data)});
 return s;
}
function kind(layer,category,subclass,service){
 if(layer==='waterway'){
  if(category==='river')return 'river';
  if(category==='stream')return 'stream';
 }else{
  if(['motorway','trunk','primary'].includes(category))return 'road';
  if(category==='secondary')return 'secondary';
  if((category==='rail'||category==='railway'||category==='transit')&&
   (!subclass||subclass==='rail'||subclass==='narrow_gauge')){
   return service?'siding':'rail';
  }
 }
}
// Normalized Web Mercator coordinates, y positive downwards. A feature can
// hold several disjoint LineStrings. Keep the MVT cursor across MoveTo commands.
function lines(data,extent,add){
 const r=reader(data);
 const delta=()=>{const u=r.uint();return (u>>>1)^-(u&1)};
 let x=0,y=0,points=[];
 function finish(){if(points.length>=4)add(points);points=[]}
 while(r.more()){
  const cmd=r.uint(),n=cmd>>>3,op=cmd&7;
  if(!n||(op!==1&&op!==2)||(op===2&&!points.length)||n>data.length/2)invalid();
  for(let j=0;j<n;j++){
   if(op===1)finish();
   x+=delta();y+=delta();
   if(Math.abs(x)>4*extent||Math.abs(y)>4*extent)invalid();
   points.push(x/extent,y/extent);
  }
 }
 finish();
}
function unpack(layer,add){
 const features=[],keys=[],values=[];
 let name='',extent=4096;
 reader(layer).fields((tag,b)=>{
  if(tag===1)name=decoder.decode(b);
  if(tag===2)features.push(b);
  if(tag===3)keys.push(b);
  if(tag===4)values.push(b);
  if(tag===5)extent=b;
 });
 if(name!=='transportation'&&name!=='waterway')return false;
 if(!Number.isInteger(extent)||extent<1||extent>65536)invalid();
 const names=keys.map(b=>decoder.decode(b)),strings=values.map(stringValue);
 for(const feature of features){
  let tags,type,geometry;
  reader(feature).fields((id,b)=>{
   if(id===2)tags=b;
   if(id===3)type=b;
   if(id===4)geometry=b;
  });
  if(type!==2||!tags||!geometry)continue;
  const attrs=reader(tags);
  let category,subclass,service;
  while(attrs.more()){
   const key=names[attrs.uint()],s=strings[attrs.uint()];
   if(key==='class')category=s;
   if(key==='subclass')subclass=s;
   if(key==='service')service=s;
  }
  const group=kind(name,category,subclass,service);
  if(group)lines(geometry,extent,points=>add(group,points));
 }
 return true;
}
export function readVectors(bytes,add){
 if(!bytes.length||bytes.length>8*1024*1024)invalid();
 let count=0;
 reader(bytes).fields((id,layer)=>{if(id===3&&unpack(layer,add))count++});
 // Empty rural tiles may lack one or both requested layers.
 return count;
}

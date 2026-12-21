// node scripts/build-towns.mjs overpass.json > data/L39-Towns.json
// Export the unmodified JSON response to this query using Overpass Turbo.
import {readFileSync} from 'node:fs';
const query='[out:json][timeout:35];wr["place"~"^(city|town|village|hamlet|isolated_dwelling)$"](45.0,38.85,46.75,41.35);out geom;';
const equal=(a,b)=>a.lat===b.lat&&a.lon===b.lon;
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&
 p.lat>43&&p.lat<49&&p.lon>36&&p.lon<44;

// Member ways can come in any order or direction. Only accept closed rings.
function rings(ways){
 const result=[],parts=[];
 for(const points of ways){
  if(!Array.isArray(points)||points.length<2||!points.every(valid))return [];
  parts.push(points.slice());
 }
 while(parts.length){
  const ring=parts.pop();
  while(!equal(ring[0],ring.at(-1))){
   const end=ring.at(-1);
   const i=parts.findIndex(p=>equal(p[0],end)||equal(p.at(-1),end));
   if(i<0)return [];
   const [next]=parts.splice(i,1);
   if(!equal(next[0],end))next.reverse();
   for(let j=1;j<next.length;j++)ring.push(next[j]);
  }
  if(ring.length<4)return [];
  result.push(ring);
 }
 return result;
}
function polygon(item){
 if(item.type==='way')return rings([item.geometry]);
 if(item.type!=='relation'||!Array.isArray(item.members))return [];
 const ways=item.members.filter(m=>m.type==='way');
 const outer=rings(ways.filter(m=>!m.role||m.role==='outer').map(m=>m.geometry));
 const holes=ways.filter(m=>m.role==='inner').map(m=>m.geometry);
 const inner=rings(holes);
 return outer.length&&(!holes.length||inner.length)?outer.concat(inner):[];
}

// Keep original OSM precision and ring order. Each ring starts with an
// absolute coordinate followed by lat/lon deltas in ten-millionths of a degree.
export function encode(data){
 if(data?.remark||!data?.elements?.length)throw Error('Неполные данные о границах');
 const areas=[];
 for(const item of data.elements){
  if(!/^(city|town|village|hamlet|isolated_dwelling)$/.test(item?.tags?.place))continue;
  const loops=polygon(item);
  if(!loops.length)continue;
  areas.push(loops.map(loop=>{
   let lat=0,lon=0;
   const result=[];
   for(const p of loop.slice(0,-1)){
    const a=Math.round(p.lat*1e7),b=Math.round(p.lon*1e7);
    result.push(a-lat,b-lon);
    lat=a;lon=b;
   }
   return result;
  }));
 }
 if(!areas.length)throw Error('Границы не найдены');
 return {source:'© OpenStreetMap contributors · https://www.openstreetmap.org/copyright',
  license:'ODbL 1.0 · https://opendatacommons.org/licenses/odbl/1-0/',
  timestamp:data.osm3s?.timestamp_osm_base,query,areas};
}
if(import.meta.main)console.log(JSON.stringify(encode(JSON.parse(readFileSync(process.argv[2],'utf8')))));

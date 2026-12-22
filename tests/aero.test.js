import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultZones,zoneFile,navFile} from '../aero-store.js';
import {checkedFix,geographic,outline,corners,polar,project,radial,validate,register,inOutline} from '../aero-geo.js';

const sample=()=>({format:'albatros-zones/1',center:[0,179.98],north:'true',edges:'straight',zones:[{id:21,az:[345,15],km:[10,25]}]});
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' / '+b);

test('Ось востока и переход через антимеридиан на WGS 84',()=>{
 const o=sample().center;
 const p=project(o,[0,-179.02]);
 near(p[0],111.31949079327);near(p[1],0);
 near(geographic(o,p)[1],-179.02);
 assert.equal(radial([0,0]).az,null);
 for(const a of [0,2,90,169,181,277,359])for(const km of [0.1,17,100]){
  const c=[58,-1],r=radial(project(c,geographic(c,polar(a,km))));
  near(r.km,km);near(Math.min(Math.abs(a-r.az),360-Math.abs(a-r.az)),0);
 }
});
test('Север внутри, юг снаружи, стороны по хордам',()=>{
 const z=validate(sample()).zones[0],v=outline(z);
 assert.equal(v.length,4);
 assert(inOutline([0,14],v));assert(!inOutline([0,-14],v));
 assert(!inOutline([0,24.9],v));assert(inOutline([0,9.8],v));
 near(v[1][1],25*Math.cos(Math.PI/12));
 const clipped=outline({...z,approxCut:[0.25,0.25]});
 assert.equal(clipped.length,5);assert(!inOutline(v[2].map(n=>n*.999),clipped));
});
test('Поворот, перенос и масштаб снимка без подгонки по посёлкам',()=>{
 const z=sample().zones[0];
 const uv=([x,y])=>[.4+y/100,.6+x/50];
 z.anchors=corners(z).map(uv);
 const t=register(z,2);near(t.error([1,4],uv([1,4])),0);
 near(t.error([1,4],uv([1,6])),2);
});
test('Неверный профиль не проходит проверку',()=>{
 for(const change of [{center:[91,0]},{north:'magnetic'},{edges:'arc'},{zones:[]},{zones:[sample().zones[0],sample().zones[0]]}])
  assert.throws(()=>validate({...sample(),...change}));
 for(const change of [{az:[5,5]},{az:[-1,10]},{km:[25,10]},{image:'https://invalid.example/image.jpg'},{approxCut:[0,1]},{id:'<svg>'},{anchors:[[0,1]]}]){
  const p=sample();Object.assign(p.zones[0],change);assert.throws(()=>validate(p));
 }
});
test('Невалидные, старые и неточные позиции скрываются',()=>{
 const fix={timestamp:10000,coords:{longitude:0,latitude:0,accuracy:10}};
 assert.equal(checkedFix(fix,10300),'');
 assert(checkedFix(fix,15001));assert(checkedFix(fix,8000));
 for(const change of [{latitude:91},{longitude:NaN},{accuracy:-1},{accuracy:101},{accuracy:null}])
  assert(checkedFix({...fix,coords:{...fix.coords,...change}},10000));
});
test('Навигатор доступен из справочника и включён в опись офлайн-файлов',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const {files}=JSON.parse(read('files.json'));
 for(const f of ['aero.css','aero.js','aero-geo.js','aero-map.js','aero-store.js','aero-turns.js','aero-approaches.js','aero-position.js','lib/geodesic-2.2.js'])assert(files.includes(f));
 assert(read('app.js').includes('href="#aero"'));
 assert(read('index.html').includes('href="aero.css"'));
});

test('Встроенный профиль открывается без импорта и сохраняется вместе с навигатором',async t=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const manifest=JSON.parse(read('files.json'));
 assert(manifest.files.includes(zoneFile)&&navFile(zoneFile));
 assert(!navFile('data/pages.json')&&!navFile('books/rle.pdf'));
 const bytes=read(zoneFile);
 const fetch=t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(url,'./'+zoneFile);
  return new Response(bytes);
 });
 const {profile,response}=await defaultZones();
 assert.equal(fetch.mock.calls.length,1);
 assert.equal(await response.text(),bytes);
 assert.deepEqual(profile.zones.map(z=>z.id),[1,2,3,4,5,6,7,8,9,10,11]);
 assert(profile.zones.every(z=>!z.image&&!z.anchors&&(z.places||[]).every(p=>!p.uv)));
 assert(!manifest.files.includes('aero-review.js'));
 assert(!/an-shot|data-nav="review"|z\.image|aero-review/.test(read('aero.js')));
 assert(bytes.length<25000);
});

test('Повреждённая или неполная основная схема не считается загруженной',async t=>{
 const f=t.mock.method(globalThis,'fetch',async()=>new Response('пусто',{status:404}));
 await assert.rejects(defaultZones());
 f.mock.mockImplementation(async()=>new Response(JSON.stringify(sample()),{status:206}));
 await assert.rejects(defaultZones());
 f.mock.mockImplementation(async()=>new Response('{}'));
 await assert.rejects(defaultZones());
});

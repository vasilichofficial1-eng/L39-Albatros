import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newFlight,appendFix,recorder,duration,gpx,readTrack} from '../aero-tracks.js';
import {heightReading} from '../aero-aircraft.js';
import {positionPanel} from '../aero-position.js';
import {fieldCenter} from '../aero-field.js';
import {navFile} from '../aero-store.js';

const fix=(n,extra={})=>({time:1700000000000+n*1000,lat:fieldCenter[0],lon:fieldCenter[1]+.001*n,
 speed:180,course:90,accuracy:10,altitude:900,vertical:14,...extra});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const noop=()=>{};
test('Офлайн-модули журнала входят в обновление навигатора',()=>{
 const {files}=JSON.parse(readFileSync(new URL('../files.json',import.meta.url)));
 for(const f of ['aero-journal.js','aero-tracks.js'])assert(files.includes(f)&&navFile(f));
});
test('Журнал длиннее 600 точек, без демо, повторов и соединений через пропуск',async()=>{
 const rows=[];
 const r=recorder({write:async (f,p)=>rows.push([f,p])},'flight',assert.fail);
 r.push(fix(0,{demo:true}));
 for(let i=0;i<650;i++)r.push(fix(i));
 r.push(fix(649));r.push(fix(600));
 r.gap();r.push(fix(650,{lon:39,altitude:null}));
 r.push(fix(670));
 assert(await r.finish());assert.equal(rows.length,652);
 assert.equal(rows[0][0].count,1);assert.equal(rows[649][0].count,650);
 assert.equal(rows[649][0].metres,r.flight.metres);
 assert.equal(r.flight.gaps,2);assert(rows[650][1].gap&&rows[651][1].gap);
 assert.equal(duration(r.flight.end-r.flight.start),'00:11:10');
 const xml=gpx(rows.map(r=>r[1]));
 assert.equal(xml.match(/<trkseg>/g).length,3);
 assert.equal(xml.match(/<trkpt /g).length,652);
 assert.equal(xml.match(/<ele>/g).length,651);
 assert(xml.includes('<l39:speedKmh>180</l39:speedKmh>'));
 assert(!/null|undefined|NaN/.test(xml));
});
test('Ошибка сохранения завершает очередь, существующие точки остаются',async()=>{
 let warnings=0;const writes=[];
 const r=recorder({write:async f=>{if(f.count===2)throw Error('quota');writes.push(f.count)}},'test',()=>warnings++);
 r.push(fix(0));r.push(fix(1));r.push(fix(2));
 assert.equal(await r.finish(),false);assert.equal(warnings,1);assert.deepEqual(writes,[1]);
 assert.equal(await recorder({},'empty',assert.fail).finish(),false);
});
test('GPX сохраняет отдельные сегменты и неизвестные значения, проверяет время и координаты',()=>{
 const tag=(localName,children=[],textContent='')=>({localName,children,textContent});
 const pt=f=>({...tag('trkpt',[tag('time',[],new Date(f.time).toISOString())]),getAttribute:k=>String(f[k])});
 const doc=(...segs)=>({documentElement:tag('gpx',[tag('trk',segs.map(s=>tag('trkseg',s.map(pt))))])});
 const {flight,points}=readTrack(doc([fix(0),fix(9)],[fix(12)]),fieldCenter,'test');
 assert(flight.imported&&flight.gaps===1);assert(points[2].gap);
 assert.equal(points[0].accuracy,null);assert.equal(points[1].altitude,null);
 for(const file of [doc([]),doc([fix(0,{lat:100})]),doc([fix(2),fix(1)]),doc([fix(0,{lon:0})])])
  assert.throws(()=>readTrack(file,fieldCenter,'invalid'));
 const empty=newFlight('empty');
 assert.equal(appendFix(empty,null,fix(5),true).gap,false);
});

// Simulate the browser, including stalled watches and late callbacks.
function setup(t){
 const prefs=new Map(),els=new Map(),watches=[],locks=[],saved=[],rows=[],timers=new Set();
 let now=fix(0).time,state=null,trail=[],follow=false,history,index;
 const get=k=>{
  if(!els.has(k))els.set(k,{setAttribute(k,v){this[k]=v},classList:{add:noop,remove:noop},
   getBoundingClientRect:()=>({top:0}),scrollIntoView:noop,append:r=>rows.push(r)});
  return els.get(k);
 };
 const nav=k=>get('[data-nav="'+k+'"]');
 const doc=Object.assign(new EventTarget(),{hidden:false,createElement(){
  const buttons=[{},{},{}];
  return {querySelector:()=>({}),querySelectorAll:()=>buttons,buttons};
 }});
 const win=Object.assign(new EventTarget(),{isSecureContext:true,location:{pathname:'/'},
  localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)}});
 const browser={geolocation:{
  watchPosition(cb,error,opts){watches.push({cb,error,opts});return watches.length-1},
  clearWatch(n){watches[n].closed=true}
 },wakeLock:{async request(type){
  assert.equal(type,'screen');const lock=Object.assign(new EventTarget(),{async release(){this.released=true}});
  locks.push(lock);return lock;
 }}};
 for(const [k,v] of Object.entries({window:win,document:doc,navigator:browser,
  setInterval:fn=>{timers.add(fn);return fn},clearInterval:fn=>timers.delete(fn)})){
  const old=Object.getOwnPropertyDescriptor(globalThis,k);
  Object.defineProperty(globalThis,k,{value:v,configurable:true});
  t.after(()=>old?Object.defineProperty(globalThis,k,old):delete globalThis[k]);
 }
 t.mock.method(Date,'now',()=>now);
 function mount(){
  const ctrl=new AbortController();
  let mode;
  const map={onMode(fn){mode=fn},lock(f,trackUp){follow=f;mode({follow,trackUp})},
   update(f,points){state=f;trail=points.slice()},history:p=>{history=p},seek:i=>{index=i}};
  const store={write:async(f,p)=>saved.push([f,p]),list:async()=>saved.length?[saved.at(-1)[0]]:[],
   read:async()=>saved.map(s=>s[1]),close:noop};
  positionPanel({querySelector:get},{center:fieldCenter},map,ctrl.signal,noop,store);
  return ()=>ctrl.abort();
 }
 function send(n,accuracy=5,watch=watches.at(-1),altitude=800){
  const p=fix(n);now=p.time;
  watch.cb({timestamp:now,coords:{latitude:p.lat,longitude:p.lon,accuracy,speed:50,heading:90,altitude}});
 }
 return {mount,nav,get,send,saved,rows,watches,locks,timers,
  hide(hidden){doc.hidden=hidden;doc.dispatchEvent(new Event('visibilitychange'))},
  advance(ms){now+=ms;for(const fn of [...timers])fn()},
  get state(){return state},get trail(){return trail},get follow(){return follow},
  get history(){return history},get index(){return index}};
}
test('От неточной позиции к точной, пропадание и перезапуск без устаревших ответов',async t=>{
 const ui=setup(t),stop=ui.mount();
 assert.equal(ui.watches.length,0);
 ui.nav('pos').onclick();await tick();
 const first=ui.watches[0];assert(first.opts.enableHighAccuracy&&first.opts.maximumAge===0);
 ui.send(0,500);assert.equal(ui.state,null);assert.match(ui.get('.an-signal').textContent,/500 м/);
 ui.send(1,8);assert(ui.state&&ui.follow);
 ui.advance(5100);assert.equal(ui.state,null);assert(first.closed);
 ui.send(7,8,first);assert.equal(ui.state,null);
 ui.send(8,10);assert.equal(ui.state.speed,180);assert.equal(ui.trail[1],null);
 ui.watches.at(-1).error({code:3});assert.equal(ui.state,null);
 ui.advance(4100);assert.equal(ui.watches.length,3);
 ui.send(13);assert(ui.state);assert.equal(ui.saved.length,0);
 stop();assert.equal(ui.timers.size,0);assert(ui.locks[0].released);
 const stop2=ui.mount();assert.equal(ui.watches.length,4);assert(ui.follow);
 ui.watches.at(-1).error({code:1});ui.advance(20000);
 assert.equal(ui.watches.length,4);assert.equal(ui.nav('auto').checked,false);stop2();
 const stop3=ui.mount();assert.equal(ui.watches.length,4);stop3();
});
test('Запись во время поиска, возврат после блокировки, экран, журнал и просмотр',async t=>{
 const ui=setup(t),stop=ui.mount(),record=ui.nav('record');
 record.onclick();await tick();
 ui.send(0,401);assert.equal(ui.saved.length,0);
 ui.send(1);ui.send(2);ui.send(3,120);ui.send(4,12);
 ui.hide(true);assert(ui.watches[0].closed&&ui.locks[0].released);
 assert.equal(ui.state,null);assert(ui.follow);
 ui.hide(false);await tick();assert.equal(ui.locks.length,2);assert.equal(ui.watches.length,2);
 ui.send(5,4,ui.watches[0]);assert.equal(ui.state,null);
 ui.send(6);assert(ui.state&&ui.follow);assert.equal(record.textContent,'Стоп');
 await record.onclick();assert.equal(ui.saved.length,4);
 assert.deepEqual(ui.saved.map(([,p])=>p.gap),[false,false,true,true]);
 assert.equal(ui.rows.length,1);await ui.rows[0].buttons[0].onclick();
 assert.equal(ui.history.length,4);assert.equal(ui.index,3);
 assert.equal(ui.get('.an-signal').textContent,'АРХИВ · трек');
 const slider=ui.get('.an-review input');slider.value='1';slider.oninput();assert.equal(ui.index,1);
 ui.nav('end-review').onclick();assert.equal(ui.history,null);
 ui.send(7);await tick();assert.equal(ui.saved.length,4);
 ui.nav('awake').checked=false;ui.nav('awake').onchange();assert(ui.locks[1].released);
 ui.nav('pos').onclick();ui.hide(true);ui.hide(false);assert.equal(ui.watches.length,2);
 stop();
});
test('ΔH · калибровка меняет только показания, журнал и GPX сохраняют исходную высоту',async t=>{
 const ui=setup(t),stop=ui.mount();
 const record=ui.nav('record'),zero=ui.nav('zero'),absolute=ui.nav('absolute');
 const reading=()=>heightReading(ui.state);
 assert(ui.get('.an-altimeter').hidden);
 record.onclick();await tick();
 assert(zero.disabled);assert(absolute.hidden);
 ui.send(1,5,undefined,null);
 zero.onclick();assert.deepEqual(reading(),['H','—']);
 ui.send(2,5,undefined,81.4);
 assert(!zero.disabled);assert.deepEqual(reading(),['H','81 м']);
 zero.onclick();assert.deepEqual(reading(),['ΔH','0 м']);
 assert.equal(ui.trail.length,2);
 assert.match(ui.get('.an-values').innerHTML,/ΔH от нуля<b>0 м/);
 assert(!absolute.hidden);
 ui.send(3,5,undefined,93.6);assert.deepEqual(reading(),['ΔH','12 м']);
 ui.send(4,5,undefined,null);assert.deepEqual(reading(),['ΔH','—']);
 assert(zero.disabled);zero.onclick();
 ui.hide(true);assert.equal(ui.state,null);ui.hide(false);
 ui.send(5,5,undefined,78.4);assert.deepEqual(reading(),['ΔH','-3 м']);
 absolute.onclick();assert.deepEqual(reading(),['H','78 м']);
 ui.send(6,5,undefined,0);zero.onclick();assert.deepEqual(reading(),['ΔH','0 м']);
 ui.send(7,5,undefined,14);assert.deepEqual(reading(),['ΔH','14 м']);
 await record.onclick();
 const rows=ui.saved.map(([,p])=>p);
 assert.deepEqual(rows.map(p=>p.altitude),[null,81.4,93.6,null,78.4,0,14]);
 assert(rows.every(p=>!('datum' in p)));assert(gpx(rows).includes('<ele>93.6</ele>'));
 await ui.rows[0].buttons[0].onclick();assert(ui.get('.an-altimeter').hidden);
 ui.nav('end-review').onclick();
 ui.nav('pos').onclick();ui.nav('pos').onclick();ui.send(8);
 assert.deepEqual(reading(),['H','800 м']);
 ui.advance(5100);assert(zero.disabled);zero.onclick();ui.send(15);assert.deepEqual(reading(),['H','800 м']);
 stop();
});

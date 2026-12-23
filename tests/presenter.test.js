const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const R=require('../weather/radar-map');
const M=require('../weather/model');
const Studio=require('../weather/studio');
const source=name=>fs.readFileSync(path.join(__dirname,'..','weather',name),'utf8');
const counties=JSON.parse(source('counties.geojson'));
Studio.indexCounties(counties);

test('different warning extents never share image keys and map coordinates round trip',()=>{
  const bounds=[-89.56,34.4,-88.9,35.2];
  const a=R.view({id:'focus',bounds},1.9);
  const b=R.view({id:'focus',bounds:[-90.3,30.15,-89.8,30.65]},1.9);
  assert.notEqual(a.key,b.key);
  const [w,s,e,n]=R.geographicBounds(a);
  assert.ok(w<=bounds[0]+1e-8&&s<=bounds[1]+1e-8&&e>=bounds[2]-1e-8&&n>=bounds[3]-1e-8);
  const bb=[...R.merc([w,s]),...R.merc([e,n])];
  bb.forEach((v,i)=>assert.ok(Math.abs(v-a.bbox[i])<1e-5));
});

// Run the production client and controller with synthetic feeds and no network.
// A small DOM adapter records only the UI state asserted by these tests.
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class Element{
  constructor(){
    this.children=[];this.style={setProperty(){}};this.dataset={};
    const classes=new Set();
    this.classList={toggle:(k,b)=>b?classes.add(k):classes.delete(k),contains:k=>classes.has(k),add:k=>classes.add(k)};
  }
  querySelectorAll(){return [];}
  setAttribute(k,v){this[k]=v;}
  removeAttribute(k){delete this[k];}
  addEventListener(){}
  getBoundingClientRect(){return {width:1200,height:645};}
  append(...els){this.children.push(...els);}
  replaceChildren(...els){this.children=els;}
  cloneNode(){return new Element();}
}
async function preview(query=''){
  const elements=new Map(),intervals=new Map(),time=new Date().toISOString();
  const el=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  const body=el('body'),client={alerts:[],stale:false,body,el,intervals,time};
  const fetch=async url=>{
    const kind=new URL(url,'https://fixture.local').searchParams.get('kind');
    let data;
    if(kind==='radar')data={wms:'https://fixture.local/radar',layer:'composite',times:[time]};
    if(kind==='alerts')data=client.alerts;
    if(kind==='forecast')data={periods:[],updated:time};
    return {ok:true,json:async()=>url.startsWith('/weather/')?JSON.parse(source(url.slice(9))):{data,fetchedAt:time,stale:client.stale}};
  };
  const window={WeatherModel:M,RadarMap:R,addEventListener(){},WXStudio:{...Studio,mount(opts){
    const desk=Studio.controller(opts.onChange);
    Object.assign(client,{desk,opts});return {...desk,act:desk.choose};
  }}};
  const document={body,getElementById:el,querySelector:el,addEventListener(){},createElement:()=>new Element(),createElementNS:()=>new Element()};
  class Image{set src(url){this.url=url;queueMicrotask(()=>this.onload());}get src(){return this.url;}}
  vm.runInNewContext(source('weather.js'),{
    document,window,console,location:{pathname:'/weather/live',search:query},fetch,Image,
    ResizeObserver:class{observe(){}},AbortSignal,URL,URLSearchParams,
    setInterval:(f,n)=>intervals.set(n,f),setTimeout:()=>0,clearTimeout(){},clearInterval(){}
  });
  await tick();return client;
}
test('broadcast locks to warnings, supports county fallback and restores the show',async()=>{
  const c=await preview(),until=new Date(Date.now()+600000).toISOString();
  const a={id:'1',event:'Severe Thunderstorm Warning',same:['028139'],areaDesc:'Tippah, MS',expires:until,sent:c.time};
  c.alerts=[a];await c.intervals.get(30000)();await tick();
  assert.equal(c.el('warning-type').textContent,a.event);
  assert.equal(c.el('warning-time-label').textContent,'Bulletin expires');
  assert.match(c.el('map-key').textContent,/Dashed/);
  assert.equal(c.body.classList.contains('warning-focus'),true);
  const old=c.opts.getBounds();
  assert.ok(old[0]<-88.95&&old[2]>-88.95);
  c.desk.choose('warning','1');
  c.alerts=[{...a,id:'2',replaces:['1'],same:['028047'],areaDesc:'Harrison, MS',ends:until}];
  await c.intervals.get(30000)();await tick();
  assert.equal(c.el('warning-time-label').textContent,'Until');
  assert.notDeepEqual(c.opts.getBounds(),old);
  assert.equal(c.el('warning-area').textContent,'Harrison');
  c.alerts=[];await c.intervals.get(30000)();await tick();
  assert.equal(c.desk.state().mode,'auto');
  assert.equal(c.body.classList.contains('studio-hold'),false);
  assert.equal(c.el('warning-rail').hidden,true);
});
test('holding a region pauses city rotation, and a different product cannot inherit old scans',async()=>{
  const c=await preview('?radar=north&city=tupelo');
  c.desk.choose('radar');c.intervals.get(18000)();await tick();
  assert.equal(c.el('city-name').textContent,'Tupelo');
  const image=()=>c.el('radar-images').children.at(-1)?.href;
  assert.match(image(),/layers=composite/);
  c.opts.onProduct({label:'Base velocity',station:'KGWX',units:'kt',layer:'velocity',wms:'https://fixture.local/velocity',times:[c.time],caption:'Base velocity'});
  assert.equal(image(),undefined);await tick();
  assert.match(image(),/layers=velocity/);
  assert.equal(c.el('reflectivity-scale').hidden,true);
  c.opts.onProduct(null);await tick();
  assert.match(image(),/layers=composite/);
  assert.equal(c.el('reflectivity-scale').hidden,false);
  c.desk.choose('auto');c.intervals.get(18000)();await tick();
  assert.notEqual(c.el('city-name').textContent,'Tupelo');
});
test('expired or delayed warning input cannot trigger a new takeover',async()=>{
  const c=await preview();c.stale=true;
  c.alerts=[{id:'old',event:'Tornado Warning',same:['028139'],expires:new Date(Date.now()+100000).toISOString(),sent:c.time}];
  await c.intervals.get(30000)();c.desk.choose('warning');await tick();
  assert.equal(c.body.classList.contains('warning-focus'),false);
  assert.equal(c.el('ticker-tag').textContent,'FEED DELAYED');
});

test('a county hold uses a nearby forecast and restores the original city afterward',async()=>{
  const c=await preview(), hold={label:'Tippah County',bbox:Studio.fit(Studio.rings({same:['028139']}))};
  c.desk.choose('radar',hold);await tick();
  assert.equal(c.el('city-name').textContent,'Ripley');
  c.desk.choose('auto');await tick();
  assert.equal(c.el('city-name').textContent,'Jackson');
  const fixed=await preview('?city=tupelo');
  fixed.desk.choose('radar',hold);await tick();
  assert.equal(fixed.el('city-name').textContent,'Tupelo');
});

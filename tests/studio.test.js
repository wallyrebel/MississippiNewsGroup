const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const studio=require('../weather/studio.js');
studio.indexCounties(JSON.parse(fs.readFileSync(path.join(__dirname,'../weather/counties.geojson'))));
const t=Date.parse('2026-03-01T14:00:00Z');
const alert=(id,event,props={})=>({id,event,sent:new Date(t-5000).toISOString(),expires:new Date(t+180000).toISOString(),same:['028139'],areaDesc:'Tippah, MS',...props});
test('A tornado takes priority without converting a watch into a warning',()=>{
  const c=studio.controller(()=>{});
  c.update([alert('watch','Tornado Watch')],true,t);
  assert.equal(c.state().alert,null);
  c.update([alert('b','Flash Flood Warning'),alert('a','Tornado Warning')],true,t);
  assert.equal(c.state().alert.id,'a');
  assert.equal(c.choose('next').id,'b');
  assert.equal(c.choose('auto').id,'a');
  assert.equal(c.state().mode,'auto');
});
test('Pinned selection survives an NWS update, unlocks on expiration and ignores cancellations',()=>{
  const c=studio.controller(()=>{});
  const old=alert('https://api.weather.gov/alerts/old','Tornado Warning');
  c.update([old],true,t); c.choose('warning',old.id);
  c.update([alert('new','Tornado Warning',{replaces:['old']})],true,t);
  assert.equal(c.state().mode,'warning');
  assert.equal(c.state().id,'new');
  c.update([alert('new','Tornado Warning',{ends:new Date(t).toISOString()}),alert('gone','Tornado Warning',{messageType:'Cancel'})],true,t);
  assert.equal(c.state().mode,'auto');assert.equal(c.state().alert,null);
});
test('Pinned radar resists rotation and stale data cannot pin an alert',()=>{
  const c=studio.controller(()=>{}), item=alert('t','Tornado Warning');
  c.choose('radar',{label:'Tippah',bbox:[-90,33,-88,35]});
  c.update([item],true,t);assert.equal(c.state().label,'Tippah');
  c.choose('warning');c.update([item],false,t);
  assert.equal(c.state().alert,null);assert.equal(c.choose('warning').mode,'auto');
  assert.equal(c.update([item],true,t).id,'t');
});
test('Shapes use actual NWS polygons first, then census outlines, otherwise statewide',()=>{
  const f=alert('a','Severe Thunderstorm Warning');
  const county=studio.fit(studio.rings(f));
  assert.ok(county[0]<-88.95&&county[2]>-88.95&&county[1]<34.73&&county[3]>34.73);
  const poly=[[[-89,34],[-88.9,34],[-88.9,34.2],[-89,34]]];
  assert.deepEqual(studio.rings({...f,geometry:{type:'Polygon',coordinates:poly}}),poly);
  assert.equal(studio.fit(studio.rings({...f,same:[]})),null);
});
test('Station metadata uses exact observed scans and rejects stale, foreign and future layers',async()=>{
  const {availableLayers}=await import('../weather/station.js');
  const layer=(name,time)=>'<Layer queryable="1"><Name>'+name+'</Name><Dimension name="time" units="ISO8601">'+time+'</Dimension></Layer>';
  const inst=n=>new Date(t+n*60000).toISOString();
  const data=availableLayers('<Layer>'+layer('kgwx:kgwx_sr_bvel',[inst(-5),inst(-2),inst(2)].join(','))+
    layer('kgwx_boha',inst(-26))+layer('knqa_sr_bref',inst(-2))+'</Layer>','kgwx',t);
  assert.deepEqual(Object.keys(data),['sr_bvel']);assert.deepEqual(data.sr_bvel.times,[inst(-5),inst(-2)]);
});

test('Station choice follows coastal warnings, Tippah County and the Jackson metro',()=>{
  const coastal=[-89.2,30.35,-89,30.6], tippah=studio.fit(studio.rings({same:['028139']}));
  assert.equal(studio.nearest(coastal),'kmob');
  assert.equal(studio.nearest(tippah),'knqa');
  assert.equal(studio.nearest([-90.4,32.15,-90,32.46]),'kdgx');
});

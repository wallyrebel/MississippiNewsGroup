const test=require('node:test');
const assert=require('node:assert/strict');
const {handler}=require('../netlify/functions/weather-data');
const query=(kind,city)=>handler({queryStringParameters:{kind,city}});

test('share fresh weather keys only, with independent city forecasts and no lifetime stacking',async t=>{
  const realFetch=global.fetch,clock=Date.now;
  t.after(()=>{global.fetch=realFetch; Date.now=clock;});
  let calls=0;
  global.fetch=async url=>{
    calls++;
    if(url.includes('/alerts/'))return Response.json({features:[]});
    if(url.includes('/points/'))return Response.json({properties:{forecast:'https://api.weather.gov/gridpoints/test'}});
    if(url.includes('/gridpoints/'))return Response.json({properties:{periods:[{temperature:65}]}});
    return new Response('<Dimension name="time">2026-12-23T15:00:00Z,2026-12-23T15:02:00Z</Dimension>');
  };
  const [a,b]=await Promise.all([query('alerts'),query('alerts')]);
  assert.equal(calls,1);
  assert.equal(a.body,b.body);
  for (const [response,seconds] of [[a,20],[await query('radar'),45],[await query('forecast','tupelo'),300]]) {
    assert.equal(response.headers['Netlify-Vary'],'query=kind|city');
    assert.equal(response.headers['Netlify-CDN-Cache-Control'],'public, durable, max-age='+seconds+', must-revalidate');
  }
  assert.equal(JSON.parse((await query('forecast','oxford')).body).data.city.id,'oxford');
  const start=Date.parse(JSON.parse(a.body).fetchedAt);
  Date.now=()=>start+27000;
  assert.match((await query('alerts')).headers['Netlify-CDN-Cache-Control'],/max-age=3,/);
  Date.now=()=>start+31000;
  global.fetch=async()=>Response.json({notAnAlertFeed:true});
  const stale=await query('alerts');
  assert.equal(JSON.parse(stale.body).stale,true);
  assert.equal(Date.parse(JSON.parse(stale.body).fetchedAt),start);
  for(const response of [stale,await query('invalid')]){
    assert.equal(response.headers['Cache-Control'],'no-store');
    assert.equal(response.headers['Netlify-CDN-Cache-Control'],undefined);
  }
});

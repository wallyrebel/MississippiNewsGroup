(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WeatherModel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const priorities = new Map([
    'Tornado Warning','Flash Flood Warning','Severe Thunderstorm Warning','Extreme Wind Warning',
    'Hurricane Warning','Storm Surge Warning','Tropical Storm Warning'
  ].map((event,i)=>[event,i]));
  function priority(a) {
    return priorities.get(a.event) ?? (/Warning$/.test(a.event) ? 7 :
      a.event==='Tornado Watch' ? 8 : a.event==='Severe Thunderstorm Watch' ? 9 :
      /Watch$/.test(a.event) ? 10 : 11);
  }
  // NWS CAP: expires retires a bulletin. Only ends gives the event's expected
  // end time. An update may replace the bulletin while the hazard continues.
  function alertEnd(a) {
    return Number.isFinite(Date.parse(a.ends)) ? a.ends : null;
  }
  function isActiveAlert(a,now=Date.now()) {
    return Date.parse(a.effective || a.sent)<=+now && Date.parse(a.expires)>+now &&
      (a.ends==null || Date.parse(a.ends)>+now);
  }
  function msCounties(geocode) {
    // Keep six-digit SAME strings, including any county subdivision prefix.
    // A county UGC is usable as backup; forecast zone numbers are not FIPS.
    const same=Array.isArray(geocode.SAME) ? geocode.SAME : [];
    const codes=same.map(s=>String(s).padStart(6,'0')).filter(s=>/^\d28\d{3}$/.test(s));
    for (const code of Array.isArray(geocode.UGC) ? geocode.UGC : []) {
      if (/^MSC\d{3}$/.test(code) && !codes.some(s=>s.endsWith(code.slice(3)))) codes.push('028'+code.slice(3));
    }
    return [...new Set(codes)];
  }
  function alertGeometry(g) {
    const polygon=rings=>Array.isArray(rings) && rings.length && rings.every(ring=>
      Array.isArray(ring) && ring.length>=4 && ring.every(p=>Array.isArray(p) &&
        Number.isFinite(p[0]) && Math.abs(p[0])<=180 && Number.isFinite(p[1]) && Math.abs(p[1])<=90));
    if (g?.type==='Polygon' && polygon(g.coordinates)) return g;
    if (g?.type==='MultiPolygon' && Array.isArray(g.coordinates) && g.coordinates.length && g.coordinates.every(polygon)) return g;
    if (g?.type==='GeometryCollection' && Array.isArray(g.geometries) && g.geometries.length && g.geometries.every(alertGeometry)) return g;
    return null;
  }
  function normalizeAlerts(data,now=Date.now()) {
    if (!Array.isArray(data?.features)) throw Error('Invalid NWS alerts response');
    const current=new Map();
    for (const f of data.features) {
      const p=f?.properties;
      if (!p?.status) throw Error('Invalid NWS alert');
      if (p.status!=='Actual' || p.messageType==='Cancel') continue;
      const id=p.id || f.id || p['@id'];
      if (!id || !p.event || !Number.isFinite(Date.parse(p.effective||p.sent)) ||
          !Number.isFinite(Date.parse(p.expires)) || (p.ends!=null && !alertEnd(p))) {
        throw Error('Invalid NWS alert metadata');
      }
      if (!isActiveAlert(p,now)) continue;
      const geocode=p.geocode || {}, same=msCounties(geocode);
      const references=Array.isArray(p.references) ? p.references : [];
      const replaces=references.map(r=>String(r?.identifier || r?.['@id'] || '').split('/').pop()).filter(Boolean);
      current.set(id,{
        id,event:p.event,headline:p.headline,description:p.description,instruction:p.instruction,
        areaDesc:p.areaDesc,severity:p.severity,sent:p.sent,effective:p.effective,
        expires:p.expires,ends:alertEnd(p),geometry:alertGeometry(f.geometry),
        same,geocode,affectedZones:p.affectedZones || [],replaces,url:p['@id'] || f.id
      });
    }
    return [...current.values()].sort((a,b)=>priority(a)-priority(b) || Date.parse(b.sent)-Date.parse(a.sent));
  }
  function alertColor(a) {
    return a.event==='Tornado Warning' ? '#ff4b67' : a.event==='Flash Flood Warning' ? '#3cdd97' :
      a.event==='Severe Thunderstorm Warning' ? '#ffda42' : /Warning/.test(a.event) ? '#ff8155' :
      /Watch/.test(a.event) ? '#ffc857' : '#6bc9ff';
  }
  function spotlightAlerts(alerts) {
    for (const level of [1,3,7,10]) {
      const top=alerts.filter(a=>priority(a)<=level);
      if (top.length) return top;
    }
    return alerts;
  }
  function showSequence(alerts, camerasEnabled=true) {
    if (alerts.some(a=>priority(a)<=3)) return ['warnings','radar'];
    return ['radar','warnings',...(camerasEnabled?['camera']:[]),'radar','watches','forecast'];
  }
  function activeAlerts(alerts, now=Date.now()) {
    return alerts.filter(a=>isActiveAlert(a,now));
  }
  function parseRadarTimes(xml) {
    const value = xml.match(/<Dimension\b[^>]*name=["']time["'][^>]*>([^<]+)<\/Dimension>/i)?.[1];
    if (!value) throw new Error('Radar time metadata unavailable');
    let times;
    if (value.includes('/')) {
      const [start,end,step] = value.trim().split('/');
      const duration = step?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
      const ms = duration ? ((+duration[1] || 0)*3600+(+duration[2] || 0)*60+(+duration[3] || 0))*1000 : 0;
      if (!ms || !Number.isFinite(Date.parse(end))) throw new Error('Unsupported radar time interval');
      times = [];
      for (let t=Date.parse(end); t>=Date.parse(start) && times.length<90; t-=ms) times.unshift(new Date(t).toISOString());
    } else times = value.split(',').map(s => s.trim()).filter(s => Number.isFinite(Date.parse(s)));
    times = [...new Set(times)].sort((a,b) => Date.parse(a)-Date.parse(b));
    if (!times.length) throw new Error('No radar frames available');
    // Approximately the last hour, every third source frame, always including newest.
    const recent = times.filter(t => Date.parse(t) >= Date.parse(times.at(-1))-60*60*1000);
    return [...new Set(recent.filter((_,i) => i%3===0).concat(times.at(-1)))].slice(-12);
  }
  function dayKey(time) { return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(time)); }
  function forecastDays(periods, now = Date.now()) {
    const days = new Map();
    for (const p of periods || []) {
      if (Date.parse(p.endTime)<=now) continue;
      const key = dayKey(p.startTime);
      if (!days.has(key)) days.set(key,{key, label:new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short'}).format(new Date(p.startTime)), high:null,low:null,summary:p.shortForecast,precipitation:null,isDaytime:p.isDaytime});
      const day = days.get(key);
      if (p.isDaytime) {day.high=p.temperature;day.summary=p.shortForecast;day.isDaytime=true;} else day.low=p.temperature;
      const pop = p.probabilityOfPrecipitation?.value;
      if (pop != null) day.precipitation=Math.max(day.precipitation ?? 0,pop);
    }
    return [...days.values()].slice(0,7);
  }
  function cameraScore(camera, alerts) {
    const county = String(camera.county || '').replace(/ County$/i,'').toLowerCase();
    const matches = alerts.filter(a => (a.geocode?.SAME || []).some(s => String(s).slice(-5)===camera.countyFips) || (county && (a.areaDesc || '').split(';').some(area => area.trim().replace(/ County$/i,'').toLowerCase()===county)));
    return matches.length ? 100 - Math.min(...matches.map(priority)) : 0;
  }
  return {priority,alertEnd,isActiveAlert,alertColor,spotlightAlerts,showSequence,normalizeAlerts,activeAlerts,parseRadarTimes,forecastDays,cameraScore};
});

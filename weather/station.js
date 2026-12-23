// Only advertised NOAA products and actual scan timestamps are eligible. Keep
// image transfer direct to NOAA. One station lookup serves all three products.
const sites=new Set(['kgwx','knqa','kdgx','kmob','khdc','khtx','kbmx','kshv','klzk']);
const kinds=['sr_bvel','sr_bref','boha'];
function availableLayers(xml,site,now=Date.now()){
  const data={};
  if(!sites.has(site))return data;
  for(const part of xml.split(/<Layer(?:\s[^>]*)?>/i).slice(1)){
    const layer=part.split(/<\/Layer\s*>/i)[0];
    const name=layer.match(/<Name>\s*([\w:.-]+)\s*<\/Name>/i)?.[1];
    if(!name)continue;
    const bare=name.split(':').pop().toLowerCase();
    const kind=kinds.find(k=>bare===site+'_'+k||bare===k);
    if(!kind)continue;
    const dimension=layer.match(/<(?:Dimension|Extent)\b[^>]*name=["']time["'][^>]*>([^<]+)<\/(?:Dimension|Extent)\s*>/i)?.[1];
    if(!dimension)continue;
    const stamps=[...new Set(dimension.trim().split(',').map(t=>t.trim()).filter(t=>{
      const at=Date.parse(t);
      return !t.includes('/')&&Number.isFinite(at)&&at<=now&&now-at<=3600000;
    }))].sort((a,b)=>Date.parse(a)-Date.parse(b));
    if(!stamps.length||now-Date.parse(stamps.at(-1))>15*60000)continue;
    data[kind]={layer:name,times:stamps.slice(-6)};
  }
  return data;
}
const recent=new Map(),pending=new Map();
async function scans(site){
  if(!sites.has(site))return {error:'Unsupported radar site'};
  const prev=recent.get(site);
  if(prev&&Date.now()-prev.checked<60000)return prev;
  if(pending.has(site))return pending.get(site);
  const load=(async()=>{
    const url='https://opengeo.ncep.noaa.gov/geoserver/'+site+'/ows?service=wms&version=1.3.0&request=GetCapabilities';
    const res=await fetch(url,{headers:{Accept:'application/xml,text/xml','User-Agent':'MississippiWeatherDesk/1.0 (https://mississippinewsgroup.com/weather/)'},signal:AbortSignal.timeout(9500)});
    if(!res.ok)throw Error('Station metadata unavailable');
    const products=availableLayers(await res.text(),site);
    if(!Object.keys(products).length)throw Error('No recent scans');
    const result={site,products,checked:Date.now()};
    recent.set(site,result);
    return result;
  })();
  pending.set(site,load);
  try{return await load;}finally{pending.delete(site);}
}
module.exports={availableLayers,scans,sites};

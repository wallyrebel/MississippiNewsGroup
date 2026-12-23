/* Weather desk. Controls and ink are local to this output window. No control
   server, credentials, or incoming postMessage handlers are required. */
(function(root) {
  'use strict';
  const browser = typeof document !== 'undefined';
  const byFips = new Map();
  const statewide = [-91.82,29.76,-88,35.27];
  const hazards = ['Tornado Warning','Severe Thunderstorm Warning','Extreme Wind Warning','Flash Flood Warning'];
  const rank = a => { const n = hazards.indexOf(a.event); return n>=0 ? n : /Warning$/.test(a.event)?4:/Watch$/.test(a.event)?5:6; };
  const fips = f => f.properties.GEOID;
  function indexCounties(data) {
    for (const f of data.features) if (/^28\d{3}$/.test(fips(f))) byFips.set(fips(f),f);
    return data;
  }
  const counties = browser ? fetch(new URL('counties.geojson',document.currentScript.src),{signal:AbortSignal.timeout(16000)})
    .then(r=>r.ok?r.json():Promise.reject()).then(indexCounties).catch(()=>null) : Promise.resolve(null);
  function shape(g) {
    if (g?.type==='Polygon') return g.coordinates;
    if (g?.type==='MultiPolygon') return g.coordinates.flat();
    if (g?.type==='GeometryCollection') return g.geometries.flatMap(shape);
    return [];
  }
  function rings(a) {
    const exact = shape(a?.geometry);
    return exact.length ? exact : (a?.same||[]).flatMap(code=>shape(byFips.get(String(code).slice(-5))?.geometry));
  }
  function fit(segments) {
    let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
    for (const line of segments) for (const [lon,lat] of line) {
      left=Math.min(left,lon); right=Math.max(right,lon);
      top=Math.max(top,lat); bottom=Math.min(bottom,lat);
    }
    if (![left,right,top,bottom].every(Number.isFinite) || left> -85 || right< -94 || top<27 || bottom>38) return null;
    // Frame the whole polygon with upstream context. Never infer a smaller
    // hazard area from a county-wide alert.
    const dx=Math.max(.18,(right-left)*.24), dy=Math.max(.14,(top-bottom)*.24);
    return [left-dx,bottom-dy,right+dx,top+dy].map(n=>+n.toFixed(5));
  }
  const area = a => a?.areaDesc||a?.area||'Mississippi';
  const idOf = a => String(a?.id||'');
  const lastId = a => idOf(a).split('/').pop();
  function controller(onChange) {
    let mode='auto', current=[], selected=null, hand=false, custom=null, fresh=false, previousKey='auto||';
    let reason='';
    const severe = () => current.find(a=>rank(a)<4);
    const active = () => mode==='warning'?selected:mode==='auto'&&fresh?severe():null;
    function state() {
      const alert=active()||null;
      const bbox=custom?.bbox || (alert?fit(rings(alert))||statewide:null);
      const label=custom?.label||(alert?area(alert):mode==='radar'?'Radar hold':'Automatic');
      const id=idOf(alert);
      const key=[mode,id,bbox?.join(',')||''].join('|');
      return {mode,alert,bbox,label,id,key,commanded:hand,reason};
    }
    function notify(force=false) {
      const s=state();
      if (force || previousKey!==s.key) { previousKey=s.key; onChange(s); }
      return s;
    }
    function update(alerts,isFresh,now=Date.now()) {
      fresh=!!isFresh;
      current=(alerts||[]).filter(a=>a && a.mississippi!==false && a.messageType!=='Cancel' &&
        (!a.status||a.status==='Actual') && Date.parse(a.expires)>now && (!a.ends||Date.parse(a.ends)>now)
        && (!a.effective||Date.parse(a.effective)<=now)).slice()
        .sort((a,b)=>rank(a)-rank(b) || Date.parse(b.sent)-Date.parse(a.sent) || idOf(a).localeCompare(idOf(b)));
      if (mode==='warning') {
        const next=current.find(a=>lastId(a)===lastId(selected)) ||
          current.find(a=>a.replaces?.some(id=>String(id).split('/').pop()===lastId(selected)));
        if (next && fresh) {
          if (idOf(next)!==idOf(selected)) custom=null;
          selected=next;
        } else {
          mode='auto'; selected=custom=null;
          reason=fresh?'Selection ended or was replaced. Automatic coverage resumed.':'Alert feed delayed. Automatic coverage resumed.';
        }
      }
      return notify();
    }
    function choose(command, value) {
      reason='';
      if (command==='warning' || command==='next' || command==='prev') {
        const list=current.filter(a=>rank(a)<=4), i=list.findIndex(a=>idOf(a)===idOf(active()));
        const next=value?current.find(a=>idOf(a)===value):command==='warning'?list[0]:
          list[(i<0?command==='prev'?list.length-1:0:(i+(command==='prev'?-1:1)+list.length)%list.length)];
        if (!fresh || !next) {
          reason=!fresh?'Waiting for a current NWS alert feed.':'No active warning to select. Choose a county to hold the radar.';
          return state();
        }
        mode='warning'; selected=next; custom=null;
      } else if (command==='auto') {
        mode='auto'; selected=custom=null;
      } else if (command==='radar' || command==='frame') {
        if (command==='frame' && active()) { selected=active(); mode='warning'; }
        else { mode='radar'; selected=null; }
        custom=value || null;
      } else return state();
      hand=true;
      return notify(true);
    }
    return {state,update,choose,all:()=>current,fresh:()=>fresh,refit:()=>notify()};
  }
  const stations=[
    ['kgwx','Columbus AFB',-88.329,33.897],['knqa','Memphis',-89.873,35.345],
    ['kdgx','Jackson',-89.984,32.28],['kmob','Mobile',-88.24,30.68],['khdc','Hammond',-90.407,30.52],
    ['khtx','Huntsville',-86.084,34.93],['kbmx','Birmingham',-86.77,33.17],
    ['kshv','Shreveport',-93.84,32.45],['klzk','Little Rock',-92.26,34.84]
  ];
  function nearest(b=statewide){
    const dist=([,,x,y])=>((x-(b[0]+b[2])/2)*.84)**2+(y-(b[1]+b[3])/2)**2;
    return stations.slice().sort((a,b)=>dist(a)-dist(b))[0][0];
  }
  const api={nearest,counties,rings,fit,controller,indexCounties,mount};
  if (!browser) { module.exports=api;return; }
  root.WXStudio=api;
  const styleURL=new URL('studio.css',document.currentScript.src);
  styleURL.search=new URL(document.currentScript.src).search;
  function mount({broadcast,name,onChange,onPlayback,onProduct,getBounds=()=>null}) {
    const query=new URLSearchParams(location.search);
    const embedded=query.get('embed')==='1'||window!==window.top;
    const map=document.querySelector('[data-wx-map]');
    const channel=name==='RCTV19'?'/weather/broadcast/rotating/':'/weather/live';
    const fromOrigin=location.origin+channel;
    const ua=document.createElement('div');
    ua.id='wx-studio';
    document.body.append(ua);
    const shadow=ua.attachShadow({mode:'open'});
    const css=document.createElement('link');css.rel='stylesheet';css.href=styleURL.href;
    const panel=document.createElement('aside');
    panel.id='wx-panel';panel.setAttribute('aria-label','Presenter controls');panel.hidden=true;
    const button=(cmd,txt,key='')=>'<button type="button" data-cmd="'+cmd+'">'+txt+(key?'<kbd>'+key+'</kbd>':'')+'</button>';
    const get=id=>panel.querySelector('#desk-'+id);
    panel.innerHTML=`
      <header><div><small id="desk-brand"></small><h2>Presenter controls</h2></div>
      <button type="button" data-cmd="close" aria-label="Hide controls" title="Hide controls (H)">✕</button></header>
      <div id="desk-status" role="status"></div>
      <div class="wx-scroll">
      <div class="wx-pair">${button('auto','Auto','A')}${button('radar','Hold radar','R')}</div>
      <div class="wx-pair">${button('warning','Top warning','W')}${button('next','Next warning','N')}</div>
      <div id="desk-notice" aria-live="polite"></div>
      <h3>Active NWS alerts <span id="desk-count"></span></h3>
      <div id="desk-list"></div>
      <details id="desk-copy"><summary>Read the selected bulletin</summary><div id="desk-copytext"></div></details>
      <div id="desk-sitebox">
        <h3>Radar product</h3>
        <select id="desk-product" aria-label="Radar product">
          <option value="mosaic">Regional mosaic · Reflectivity</option>
          <option value="sr_bref">Single site · High-resolution reflectivity</option>
          <option value="sr_bvel">Single site · Base velocity</option>
          <option value="boha">Single site · One-hour rainfall</option>
        </select>
        <select id="desk-station" aria-label="Radar station"><option value="">Nearest radar to map center</option></select>
        <p id="desk-productstatus" role="status"></p>
        <p>V toggles velocity and the mosaic. Single-site coverage is limited. Blank areas may be outside radar range.</p>
      </div>
      <h3>Map position</h3>
      <div class="wx-pair county"><select id="desk-county" aria-label="Choose Mississippi county"><option value="">Choose a county</option></select>${button('state','All MS')}</div>
      <div class="wx-trio">${button('out','Zoom −')}${button('in','Zoom +')}${button('pan','Pan','P')}</div>
      <div class="wx-pair">${button('wide','Big map','B')}${button('full','Full screen','F')}</div>
      <h3>Playback and drawing</h3>
      <div class="wx-pair">${button('play','Play / pause','Space')}${button('latest','Latest','L')}</div>
      <div class="wx-trio">${button('pen','Draw','D')}${button('undo','Undo')}${button('clear','Clear','C')}</div>
      <p>Drag on the radar to mark or move the map. Marks clear when the view changes. Press H to hide or reopen this panel.</p>
      <details><summary>Website and broadcast links</summary>
      <p>Paste this responsive weather display into a Custom HTML block. Each viewer gets an independent automatic show.</p>
      <textarea id="desk-embed" readonly rows="4" aria-label="Weather embed HTML"></textarea>
      <div class="wx-pair">${button('embed','Copy embed')}${button('link','Copy TV link')}</div>
      <a id="desk-open" target="_blank" rel="noopener">Open 16:9 broadcast ↗</a>
      <a href="/weather/" target="_blank" rel="noopener">Open public weather page ↗</a>
      </details>
      <p>Controls affect this screen only. Verify warnings and radar timestamps with the <a href="https://www.weather.gov/" rel="noopener" target="_blank">National Weather Service</a>.</p>
      </div>
      <footer>${button('detach','Move controls to separate window')}</footer>`;
    const tab=document.createElement('button');
    tab.id='wx-handle';tab.type='button';tab.textContent='Presenter  ·  H';tab.hidden=true;
    const toast=document.createElement('div'); toast.id='wx-note';toast.hidden=true;toast.setAttribute('role','status');
    shadow.append(css,tab,panel,toast);
    get('brand').textContent=name;
    get('open').href=fromOrigin;
    get('embed').value='<iframe src="'+fromOrigin+'?embed=1" title="'+name+' weather radar and warnings" loading="lazy" allowfullscreen style="display:block;width:100%;aspect-ratio:16/9;height:auto;border:0"></iframe>';
    if(!broadcast) panel.querySelector('[data-cmd=wide]').hidden=true;
    let popup=null,hoverTimer,noteTimer,tool='',panning=null,strokes=[],drag=null,lastView='',sig='',wide=false;
    const desk=controller(s=>{
      resetInk();
      if(s.mode==='auto'){
        if(wide)setWide(false);
        if(productMenu.value!=='mosaic')mosaic();
        if(tool)changeTool('');
      }
      // Never carry a distant site's blank image over to a new warning area.
      // A manual station selection deliberately stays fixed across map moves.
      const retune=s.bbox && targetSite && !siteMenu.value && nearest(s.bbox)!==targetSite;
      if(retune){
        ++loadSerial;
        if(liveProduct){liveProduct=null;onProduct(null);}
      }
      onChange(s);
      if(retune)void productChange();
      paint();
    });
    function note(text) {
      if (!panel.hidden) { get('notice').textContent=text;return; }
      if (embedded) return;
      toast.textContent=text;toast.hidden=false;
      clearTimeout(noteTimer);noteTimer=setTimeout(()=>toast.hidden=true,2400);
    }
    const shortTime=t=>new Intl.DateTimeFormat('en-US',{weekday:'short',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago',timeZoneName:'short'}).format(new Date(t));
    function paint(){
      const s=desk.state(),items=desk.all(),fresh=desk.fresh();
      const active=s.alert, copy=get('copy');
      const summary=(s.mode==='auto'?'Automatic':s.mode==='warning'?'Warning hold':'Radar hold')+
        (active?' · '+active.event:s.bbox?' · '+s.label:'');
      if(get('status').textContent!==summary)get('status').textContent=summary;
      for(const b of panel.querySelectorAll('[data-cmd]')){
        if(b.hasAttribute('data-id'))continue;
        const cmd=b.dataset.cmd;
        if(['auto','warning','radar','pan','pen','wide'].includes(cmd))
          b.setAttribute('aria-pressed',String(cmd===s.mode||cmd===tool||(cmd==='wide'&&wide)));
      }
      if(s.reason)get('notice').textContent=s.reason;
      const key=[fresh,s.key,...items.map(a=>[a.id,a.ends,a.sent,a.event].join('|'))].join(';');
      if(key===sig)return;
      sig=key;
      get('count').textContent=fresh?String(items.length):'Check feed';
      const list=get('list');list.replaceChildren();
      if(!fresh)list.textContent='Alert status unavailable. Waiting for current NWS data.';
      else if(!items.length)list.textContent='No active Mississippi alerts reported.';
      else for(const a of items) {
        const b=document.createElement('button'); b.type='button';b.dataset.cmd='warning';b.dataset.id=idOf(a);
        b.dataset.rank=String(rank(a));b.setAttribute('aria-pressed',String(active===a||s.id===idOf(a)));
        const title=document.createElement('strong'),meta=document.createElement('span'),locations=document.createElement('span');
        title.textContent=a.event;
        locations.textContent=area(a);
        meta.textContent=(a.ends?'Until '+shortTime(a.ends):'No end time supplied')+' · '+
          (shape(a.geometry).length?'NWS polygon':rings(a).length?'County outline':'State view');
        b.append(title,locations,meta);list.append(b);
      }
      copy.hidden=!active;
      get('copytext').textContent=active?[active.headline,active.description,active.instruction].filter(Boolean).join('\n\n'):'';
    }
    function visible(show) {
      if(embedded)return;
      tab.hidden=true;toast.hidden=true;
      panel.hidden=!show;
      if(show){paint();if(popup&&!popup.closed)popup.focus();}
    }
    function toggle(){if(popup&&!popup.closed)popup.focus();else visible(panel.hidden);}
    function dock() {
      if(!popup)return;
      shadow.append(panel);panel.hidden=true;
      panel.querySelector('[data-cmd=detach]').textContent='Move controls to separate window';
      popup=null;
    }
    function detach(){
      if(popup&&!popup.closed){popup.close();dock();visible(true);return;}
      popup=window.open('','_blank','popup,width=410,height=880');
      if(!popup){note('Pop-up blocked. Allow pop-ups for this site or use H to hide the controls.');return;}
      const d=popup.document;
      d.title=name+' | Presenter controls';
      d.body.style.cssText='margin:0;background:#091729;color:white';
      const host=d.createElement('div');d.body.append(host);
      const out=host.attachShadow({mode:'open'});out.append(css.cloneNode(true),panel);
      panel.querySelector('[data-cmd=detach]').textContent='Dock controls back on this screen';
      popup.addEventListener('keydown',keyDown);
      const child=popup; popup.addEventListener('pagehide',()=>{if(child===popup)dock();},{once:true});
      
      tab.hidden=true;
    }
    window.addEventListener('pagehide',()=>{if(popup&&!popup.closed)popup.close();});
    function resetInk(){
      strokes=[];drag=panning=null;
      if(ink)ink.replaceChildren();
    }
    function changeTool(next){
      tool=next;tab.hidden=true;
      if(ink) {
        ink.style.pointerEvents=tool?'auto':'none';
        ink.style.cursor=tool==='pen'?'crosshair':tool?'grab':'';
      }
      paint();
    }
    function setWide(value){
      if(!broadcast)return;
      wide=value;document.body.classList.toggle('wx-wide',value);
      resetInk();window.dispatchEvent(new Event('resize'));paint();
    }
    function hold(){
      const s=desk.state();
      if(s.mode!=='auto')return;
      if(s.alert)desk.choose('warning',s.id);
      else desk.choose('radar');
    }
    function reframe(scale=1,dx=0,dy=0) {
      const b=getBounds();
      if(!b||b.length!==4||!b.every(Number.isFinite)){note('Wait for the radar map to load.');return;}
      // Map images are Web Mercator. Measure pan and zoom in projected units.
      const merc=x=>Math.log(Math.tan((90+x)*Math.PI/360))*180/Math.PI;
      const lat=y=>Math.atan(Math.sinh(y*Math.PI/180))*180/Math.PI;
      const [w,s,e,n]=b, h=merc(n)-merc(s),width=e-w;
      const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
      const zoom=clamp(scale,.22/h,12/h);
      const x=clamp((e+w)/2-dx*width,-95,-83),y=clamp((merc(s)+merc(n))/2+dy*h,merc(26),merc(39));
      const bbox=[x-width*zoom/2,lat(y-h*zoom/2),x+width*zoom/2,lat(y+h*zoom/2)].map(z=>+z.toFixed(5));
      desk.choose('frame',{bbox,label:'Local radar'});
    }
    const ink=map&&!embedded?document.createElementNS('http://www.w3.org/2000/svg','svg'):null;
    if(ink){
      ink.setAttribute('aria-hidden','true');ink.setAttribute('viewBox','0 0 1000 1000');ink.setAttribute('preserveAspectRatio','none');
      ink.style.cssText='position:absolute;inset:0;z-index:12;width:100%;height:100%;pointer-events:none;touch-action:none;overflow:hidden';
      map.append(ink);
      const coords=e=>{const r=ink.getBoundingClientRect();return [Math.round(1000*(e.clientX-r.left)/r.width),Math.round(1000*(e.clientY-r.top)/r.height)];};
      ink.addEventListener('pointerdown',e=>{
        if(!tool||!e.isPrimary||e.button!==0)return;
        e.preventDefault();ink.setPointerCapture(e.pointerId);
        const pt=coords(e);
        if(tool==='pan'){panning=pt;return;}
        const path=document.createElementNS(ink.namespaceURI,'path');
        for (const [k,v] of Object.entries({fill:'none',stroke:'#ffef42','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round','vector-effect':'non-scaling-stroke',d:'M'+pt.join(' ')+'l.1 .1'}))path.setAttribute(k,v);
        path.style.filter='drop-shadow(0 1px 2px #071323)';
        ink.append(path);drag=path;strokes.push(path);if(strokes.length>55)strokes.shift().remove();
      });
      ink.addEventListener('pointermove',e=>{
        if(drag&&e.isPrimary&&ink.hasPointerCapture(e.pointerId))drag.setAttribute('d',drag.getAttribute('d')+'L'+coords(e).join(' '));
      });
      ink.addEventListener('pointerup',e=>{
        if(!e.isPrimary)return;
        if(panning) {const [x,y]=coords(e),dx=(x-panning[0])/1000,dy=(y-panning[1])/1000;if(Math.abs(dx)+Math.abs(dy)>.012)reframe(1,dx,dy);}
        panning=drag=null;
      });
      ink.addEventListener('lostpointercapture',()=>{drag=panning=null;});
      new ResizeObserver(resetInk).observe(map);
      // Guards against ink staying over a new radar extent after asynchronous frame loads.
      setInterval(()=>{if(!strokes.length){lastView='';return;}const view=getBounds()?.join(',');if(lastView&&lastView!==view)resetInk();lastView=view;},250);
    }
    const products={
      sr_bvel:['Base velocity','kt','Green toward · Red away · kt'],
      sr_bref:['Site reflectivity','dBZ','Base reflectivity · dBZ'],
      boha:['1-hour rain','in','One-hour precipitation estimate · in']
    };
    const siteMenu=get('station'),productMenu=get('product');
    const stationStatus=get('productstatus');
    let liveProduct=null,loadSerial=0,targetSite='';
    for(const [id,location] of stations){
      const opt=document.createElement('option');opt.value=id;opt.textContent=id.toUpperCase()+' · '+location;siteMenu.append(opt);
    }
    function mosaic(msg=''){
      loadSerial++;targetSite='';productMenu.value='mosaic';
      const active=liveProduct;
      liveProduct=null;stationStatus.textContent=msg;
      if(active){resetInk();onProduct(null);}
    }
    async function productChange(){
      const kind=productMenu.value;
      if(!products[kind])return mosaic();
      hold();
      const token=++loadSerial;
      const site=siteMenu.value||nearest(desk.state().bbox||getBounds()||statewide);
      targetSite=site;
      const endpoint=name==='RCTV19'?'/api/weather-station':'/.netlify/functions/weather-station';
      const wms='https://opengeo.ncep.noaa.gov/geoserver/'+site+'/ows';
      stationStatus.textContent='Checking '+site.toUpperCase()+' scans…';
      try{
        const r=await fetch(endpoint+'?site='+site,{signal:AbortSignal.timeout(13000)});
        if(!r.ok)throw Error('No scans');
        const data=await r.json(),p=data.products?.[kind];
        if(token!==loadSerial)return;
        const stamp=Date.parse(p?.times?.at(-1)),delta=Date.now()-stamp;
        if(data.site!==site||!p?.layer||!Number.isFinite(stamp)||delta<0||delta>900000)throw Error('Old scan');
        const legendUrl=wms+'?'+new URLSearchParams({service:'WMS',version:'1.3.0',request:'GetLegendGraphic',format:'image/png',width:'500',height:'30',layer:p.layer});
        const [label,units,caption]=products[kind];
        const product={label,station:site.toUpperCase(),units,layer:p.layer,wms,times:p.times,legendUrl,caption};
        const changed=liveProduct?.layer!==product.layer||liveProduct?.station!==product.station;
        stationStatus.textContent=product.station+'  ·  '+label+'  ·  '+shortTime(p.times.at(-1))+
          (kind==='sr_bvel'?' · Radial wind only. Rotation alone cannot confirm a tornado.':'');
        if(changed)resetInk();
        liveProduct=product;
        onProduct(product);
      }catch{
        if(token===loadSerial)mosaic('Station data unavailable or delayed. Returning to the NOAA mosaic.');
      }
    }
    get('sitebox').hidden=typeof onProduct!=='function';
    siteMenu.onchange=()=>{if(productMenu.value!=='mosaic')void productChange();siteMenu.blur();};
    productMenu.onchange=()=>{void productChange();productMenu.blur();};
    setInterval(()=>{if(liveProduct)void productChange();},120000);
    function act(cmd,arg){
      get('notice').textContent='';
      switch(cmd){
        case 'mosaic':mosaic();break;
        case 'velocity':if(onProduct){productMenu.value=productMenu.value==='sr_bvel'?'mosaic':'sr_bvel';void productChange();}break;
        case 'auto':changeTool('');desk.choose('auto');get('county').value='';break;
        case 'radar':{
          const s=desk.state();
          desk.choose('radar',s.bbox?{bbox:s.bbox,label:s.alert?'Local radar':s.label}:null);
          break;
        }
        case 'warning':case 'next':case 'prev':{
          const s=desk.choose(cmd,arg);
          if(s.reason) note(s.reason);else get('county').value='';
          break;
        }
        case 'state':desk.choose('radar',{label:'Mississippi',bbox:statewide});get('county').value='';break;
        case 'county':{
          const f=byFips.get(arg);
          if(f)desk.choose('radar',{label:f.properties.NAME,bbox:fit(shape(f.geometry))});break;
        }
        case 'pen':case 'pan':if(ink){hold();changeTool(tool===cmd?'':cmd);}break;
        case 'clear':resetInk();changeTool('');break;
        case 'undo':strokes.pop()?.remove();break;
        case 'in':case 'out':hold();reframe(cmd==='in'?.65:1/.65);break;
        case 'wide':hold();setWide(!wide);break;
        case 'full':{
          const op=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
          op?.catch(()=>note('Use full screen in the output window.'));break;
        }
        case 'play':case 'latest':onPlayback(cmd);break;
        case 'toggle':toggle();break;
        case 'close':if(popup&&!popup.closed)popup.close();dock();visible(false);break;
        case 'detach':detach();break;
        case 'embed':case 'link':{
          const val=cmd==='embed'?get('embed').value:fromOrigin;
          const nav=panel.ownerDocument.defaultView.navigator;
          (nav.clipboard?.writeText(val)||Promise.reject()).then(()=>note('Copied to clipboard.')).catch(()=>{
            if(cmd==='embed'){get('embed').select();note('Select Copy to copy the embed code.');}
            else note(fromOrigin);
          });
          break;
        }
      }
    }
    panel.addEventListener('click',e=>{
      const b=e.target.closest('button[data-cmd]');
      if(!b)return;
      act(b.dataset.cmd,b.dataset.id);
      if(e.detail)b.blur();
    });
    get('county').addEventListener('change',e=>{act('county',e.target.value);e.target.blur();});
    function keyDown(e) {
      if(e.defaultPrevented||e.repeat||e.ctrlKey||e.metaKey||e.altKey||embedded)return;
      if(document.querySelector('dialog[open]'))return;
      const el=e.composedPath()[0];
      if(e.key==='Escape') {changeTool('');if(!popup)visible(false);return;}
      if(el?.matches?.('input,select,textarea,[contenteditable=true]')||(e.key===' '&&el?.matches?.('button,a')))return;
      const action=({a:'auto',v:'velocity',r:'radar',w:'warning',n:'next',']':'next','[':'prev',b:'wide',d:'pen',p:'pan',c:'clear',z:'undo',
        '+':'in','=':'in','-':'out',' ':'play',l:'latest',f:'full',h:'toggle','0':'state'})[e.key.toLowerCase()];
      if(action){e.preventDefault();act(action);}
    }
    if(!embedded){
      window.addEventListener('keydown',keyDown);
      tab.onclick=toggle;
      if(broadcast)document.addEventListener('pointermove',e=>{
        if(popup||!panel.hidden||tool||e.clientY>64||e.clientX<innerWidth-210)return;
        tab.hidden=false;clearTimeout(hoverTimer);hoverTimer=setTimeout(()=>tab.hidden=true,2500);
      });
      if(query.get('studio')==='1')visible(true);
    }
    let waitForWarning=query.get('mode')==='warning', pendingMode=query.get('mode')==='radar';
    counties.then(()=>{
      const sel=get('county');
      const target=(query.get('county')||'').replace(/ county$/i,'').trim().toLowerCase();
      const list=[...byFips.values()].sort((a,b)=>a.properties.NAME.localeCompare(b.properties.NAME));
      if(!list.length){sel.disabled=true;sel.options[0].textContent='County map unavailable';}
      for(const f of list){
        const opt=document.createElement('option');opt.value=fips(f);opt.textContent=f.properties.NAME;sel.append(opt);
        if(target===f.properties.NAME.replace(/ County$/i,'').toLowerCase()&&!desk.state().commanded){
          sel.value=opt.value;act('county',opt.value);
        }
      }
      sig='';desk.refit();paint();
    });
    // Defer command-line startup until the caller has assigned its instance.
    queueMicrotask(()=>{
      if(pendingMode&&!query.get('county')&&!desk.state().commanded)act('radar');
      if(query.get('wide')==='1'&&broadcast&&!wide)setWide(true);
    });
    function update(alerts,fresh){
      desk.update(alerts,fresh);
      if(waitForWarning&&fresh&&!desk.state().commanded&&desk.all().some(a=>rank(a)<=4)){
        waitForWarning=false;desk.choose('warning');
      }
      paint();
      return desk.state();
    }
    paint();
    return {update,state:desk.state,toggle,act};
  }
})(typeof window==='undefined'?null:window);

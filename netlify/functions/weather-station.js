const {scans,sites}=require('../../weather/station.js');
exports.handler=async function(event) {
  const site=event.queryStringParameters?.site;
  const json=(statusCode,data)=>({statusCode,body:JSON.stringify(data),headers:{
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':statusCode===200?'public, max-age=30, s-maxage=60':'no-store',
    'Netlify-CDN-Cache-Control':statusCode===200?'public, durable, s-maxage=60':'no-store'
  }});
  if(event.httpMethod!=='GET')return json(405,{error:'Method not allowed'});
  if(!sites.has(site))return json(400,{error:'Unknown radar site'});
  try{return json(200,await scans(site));}
  catch{return json(503,{error:'No current site imagery'});}
};

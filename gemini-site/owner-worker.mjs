export {ShowroomContent} from './content-store.mjs';
import {initialVehicleMarkup} from './public/vehicle-initial.mjs';
import {buildVehicleOpenGraphMeta,findVehicleByQueryOrPath} from './public/facebook-catalog.mjs';
import {computeSmartCrop} from './public/smart-crop-core.mjs';
const encoder=new TextEncoder();
const COOKIE='__Host-danny-owner';
const MAX_AGE=8*60*60;
const privateHeaders={'Cache-Control':'no-store, private','X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY','Referrer-Policy':'same-origin'};
const bytesToBase64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromBase64=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{...privateHeaders,'Content-Type':'application/json',...extra}});
const redirect=(url,extra={})=>new Response(null,{status:303,headers:{...privateHeaders,Location:url,...extra}});
const escAttr=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
async function sessionKey(env){return crypto.subtle.importKey('raw',encoder.encode(env.OWNER_SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function authenticated(request,env){
 if(!env.OWNER_SESSION_SECRET)return false;
 const token=request.headers.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 if(!token||token.length>1024)return false;
 try{
  const [payload,signature,...rest]=token.split('.');if(rest.length||!signature)return false;
  if(!await crypto.subtle.verify('HMAC',await sessionKey(env),fromBase64(signature),encoder.encode(payload)))return false;
  const data=JSON.parse(new TextDecoder().decode(fromBase64(payload)));
  const now=Math.floor(Date.now()/1000);
  return data.sub==='danny'&&Number.isInteger(data.exp)&&data.exp>now&&data.exp<=now+MAX_AGE;
 }catch{return false;}
}
async function correctPassword(password,stored){
 const [salt,expected]=stored.split(':');
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const actual=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:fromBase64(salt),iterations:100000},key,256));
 const target=fromBase64(expected);if(target.length!==actual.length)return false;
 let mismatch=0;for(let i=0;i<actual.length;i++)mismatch|=actual[i]^target[i];return mismatch===0;
}
function protectResponse(response){return new Response(response.body,{status:response.status,statusText:response.statusText,headers:new Headers([...response.headers,...Object.entries(privateHeaders)])});}

async function handleOwnerSmartCrop(request,env,url,ctx){
 if(request.method!=='POST')return json({error:'Method not allowed.'},405);
 let body;try{body=await request.json();}catch{return json({error:'Invalid JSON body.'},400);}
 const imageUrl=String(body?.imageUrl||'').trim();
 const naturalWidth=Number(body?.naturalWidth||1200);
 const naturalHeight=Number(body?.naturalHeight||900);
 if(!imageUrl||(!imageUrl.startsWith('/')&&!/^https:\/\//i.test(imageUrl)))return json({error:'Valid cover image URL required.'},400);
 const cacheKey=new Request(`https://smart-crop-cache.internal/${encodeURIComponent(imageUrl)}?w=${naturalWidth}&h=${naturalHeight}`);
 const edgeCache=typeof caches!=='undefined'?caches.default:null;
 if(edgeCache){
  const hit=await edgeCache.match(cacheKey);
  if(hit){const cached=await hit.json();return json({ok:true,cached:true,result:cached});}
 }
 if(!env.GEMINI_API_KEY){
  return json({ok:true,needsClientFallback:true,reason:'Server-side GEMINI_API_KEY not configured.'});
 }
 const resolvedUrl=imageUrl.startsWith('/')?`${url.origin}${imageUrl}`:imageUrl;
 const imgRes=await fetch(resolvedUrl);
 if(!imgRes.ok)return json({error:`Could not load cover photo (HTTP ${imgRes.status}).`},502);
 const mime=imgRes.headers.get('content-type')?.split(';')[0]||'image/webp';
 const imgBytes=new Uint8Array(await imgRes.arrayBuffer());
 let bin='';for(let i=0;i<imgBytes.length;i+=8192)bin+=String.fromCharCode(...imgBytes.subarray(i,i+8192));
 const b64=btoa(bin);
 const model=env.NANO_BANANA_MODEL||'gemini-2.5-flash';
 const prompt='Detect the main car in this dealership photo for safe framing. Return ONLY JSON: {"carCount":<int>,"clipped":<bool true if bumpers/wheels/roof are already cut off by image edges>,"confidence":<0..1>,"box":{"xMin":<0..1>,"yMin":<0..1>,"xMax":<0..1>,"yMax":<0..1>}}. Never invent details.';
 const apiRes=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,{
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({
   contents:[{parts:[{text:prompt},{inline_data:{mime_type:mime,data:b64}}]}],
   generationConfig:{responseMimeType:'application/json',temperature:0}
  })
 });
 if(!apiRes.ok)return json({ok:true,needsClientFallback:true,reason:`Segmentation service unavailable (HTTP ${apiRes.status}).`});
 const apiData=await apiRes.json();
 const rawText=apiData?.candidates?.[0]?.content?.parts?.[0]?.text||'{}';
 let segmentation;try{segmentation=JSON.parse(rawText);}catch{segmentation={carCount:0,confidence:0};}
 const result=computeSmartCrop({naturalWidth,naturalHeight,segmentation});
 if(edgeCache){
  const cacheResp=new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=2592000'}});
  if(ctx&&typeof ctx.waitUntil==='function')ctx.waitUntil(edgeCache.put(cacheKey,cacheResp));else await edgeCache.put(cacheKey,cacheResp);
 }
 return json({ok:true,cached:false,result});
}

export default{
 async fetch(request,env,ctx){
  const url=new URL(request.url);let path;
  try{path=decodeURIComponent(url.pathname).replace(/\/+/g,'/').toLowerCase();}catch{return new Response('Invalid path',{status:400});}
  if(path==='/api/analytics/visit'||path==='/api/analytics/event'){
   if(request.method!=='POST')return json({error:'Method not allowed.'},405);
   if(request.headers.get('Origin')!==url.origin)return json({error:'Request not allowed.'},403);
   if(!env.CONTENT_STORE)return json({error:'Statistics are unavailable.'},503);
   if(await authenticated(request,env))return json({ok:true,excluded:true});
   const agent=request.headers.get('User-Agent')||'';
   if(/bot|crawler|spider|headless|preview/i.test(agent))return json({ok:true,excluded:true});
   const ip=request.headers.get('CF-Connecting-IP');
   if(ip&&env.LOGIN_LIMITER&&!(await env.LOGIN_LIMITER.limit({key:'visits:'+ip})).success)return json({error:'Please try later.'},429);
   if(Number(request.headers.get('Content-Length')||0)>400)return json({error:'Invalid visit.'},413);const text=await request.text();if(text.length>400)return json({error:'Invalid visit.'},400);
   let data;try{data=JSON.parse(text);}catch{return json({error:'Invalid visit.'},400);}
   if(path==='/api/analytics/event'){
    const eventName=typeof data?.event==='string'?data.event.slice(0,32):'';
    if(!eventName)return json({error:'Invalid event.'},400);
    const evtPayload={event:eventName};
    if(typeof data.id==='string'&&data.id.trim())evtPayload.id=data.id.trim().slice(0,48);
    if(typeof data.s==='string'&&data.s.trim())evtPayload.s=data.s.trim().slice(0,24);
    if(typeof data.c==='string'&&data.c.trim())evtPayload.c=data.c.trim().slice(0,32);
    if(typeof data.v==='string'&&data.v.trim())evtPayload.v=data.v.trim().slice(0,64);
    return env.CONTENT_STORE.get(env.CONTENT_STORE.idFromName('showroom')).fetch(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(evtPayload)}));
   }
   if(!/^[a-f0-9-]{36}$/i.test(data?.id||''))return json({error:'Invalid visit.'},400);
   const country=request.cf?.country||'Unknown',device=/iPad|Tablet|Android(?!.*Mobile)/i.test(agent)?'Tablet':/Mobi|Android|iPhone/i.test(agent)?'Mobile':'Desktop';
   const visitPayload={id:data.id,country,device};
   if(typeof data.s==='string'&&data.s.trim())visitPayload.s=data.s.trim().slice(0,24);
   if(typeof data.c==='string'&&data.c.trim())visitPayload.c=data.c.trim().slice(0,32);
   if(typeof data.v==='string'&&data.v.trim())visitPayload.v=data.v.trim().slice(0,64);
   return env.CONTENT_STORE.get(env.CONTENT_STORE.idFromName('showroom')).fetch(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(visitPayload)}));
  }
  if(path==='/api/facebook/catalog.csv'||path==='/api/facebook/catalog.json'){
   if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed.'},405);
   if(!env.CONTENT_STORE)return env.ASSETS.fetch(new Request(new URL(path.endsWith('.csv')?'/facebook-catalog.csv':'/facebook-catalog.json',url),request));
   return env.CONTENT_STORE.get(env.CONTENT_STORE.idFromName('showroom')).fetch(request);
  }
  if(path==='/api/content/published'||path.startsWith('/assets/uploads/')){
   if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed.'},405);
   if(!env.CONTENT_STORE)return path.startsWith('/assets/')?env.ASSETS.fetch(request):json({document:null,revision:0});
   const isOwner=path.startsWith('/assets/')?await authenticated(request,env):false;
   const edgeCache=!isOwner&&path.startsWith('/assets/uploads/')&&request.method==='GET'&&typeof caches!=='undefined'?caches.default:null;
   const cacheKey=edgeCache?new Request(url.origin+url.pathname,{method:'GET'}):null;
   if(edgeCache&&cacheKey){const cached=await edgeCache.match(cacheKey);if(cached)return cached;}
   const headers=new Headers(request.headers);headers.delete('X-Owner-Media');if(isOwner)headers.set('X-Owner-Media','1');
   const response=await env.CONTENT_STORE.get(env.CONTENT_STORE.idFromName('showroom')).fetch(new Request(request,{headers}));
   if(response.status===404&&path.startsWith('/assets/'))return env.ASSETS.fetch(request);
   const result=new Response(request.method==='HEAD'?null:response.body,response);
   if(path==='/api/content/published')result.headers.set('Access-Control-Allow-Origin','*');
   if(edgeCache&&cacheKey&&result.ok&&result.headers.get('Cache-Control')?.includes('public')){
    const toCache=result.clone();
    if(ctx&&typeof ctx.waitUntil==='function')ctx.waitUntil(edgeCache.put(cacheKey,toCache));else await edgeCache.put(cacheKey,toCache);
   }
   return result;
  }
  if(path.startsWith('/api/owner/')){
   if(!['/api/owner/login','/api/owner/logout'].includes(path)){
    if(!await authenticated(request,env))return json({error:'Please log in again.'},401);
    if(!['GET','POST'].includes(request.method))return json({error:'Method not allowed.'},405);
    if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return json({error:'Request not allowed.'},403);
    if(path==='/api/owner/smart-crop')return handleOwnerSmartCrop(request,env,url,ctx);
    if(!env.CONTENT_STORE)return json({error:'Publishing storage is unavailable.'},503);
    return protectResponse(await env.CONTENT_STORE.get(env.CONTENT_STORE.idFromName('showroom')).fetch(request));
   }
   if(request.method!=='POST')return json({error:'Method not allowed.'},405,{'Allow':'POST'});
   if(request.headers.get('Origin')!==url.origin)return json({error:'Request not allowed.'},403);
   if(path==='/api/owner/logout')return redirect('/owner-login/',{'Set-Cookie':`${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`});
   if(path!=='/api/owner/login')return json({error:'Not found.'},404);
   if(!env.OWNER_PASSWORD_HASH||!env.OWNER_SESSION_SECRET||!env.LOGIN_LIMITER)return json({error:'Owner login is temporarily unavailable.'},503);
   const {success}=await env.LOGIN_LIMITER.limit({key:'owner-login:'+request.headers.get('CF-Connecting-IP')});
   if(!success)return json({error:'Too many attempts. Please wait one minute and try again.'},429,{'Retry-After':'60'});
   if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid request.'},400);
   if(Number(request.headers.get('Content-Length')||0)>1024)return json({error:'Invalid request.'},413);const body=await request.text();if(body.length>1024)return json({error:'Invalid request.'},400);
   let data;try{data=JSON.parse(body);}catch{return json({error:'Invalid request.'},400);}
   if(typeof data.username!=='string'||typeof data.password!=='string'||data.password.length>128)return json({error:'Incorrect owner name or password.'},401);
   const valid=await correctPassword(data.password,env.OWNER_PASSWORD_HASH);
   if(data.username!=='danny'||!valid)return json({error:'Incorrect owner name or password.'},401);
   const payload=bytesToBase64(encoder.encode(JSON.stringify({sub:'danny',exp:Math.floor(Date.now()/1000)+MAX_AGE,nonce:crypto.randomUUID()})));
   const signature=bytesToBase64(await crypto.subtle.sign('HMAC',await sessionKey(env),encoder.encode(payload)));
   return json({ok:true},200,{'Set-Cookie':`${COOKIE}=${payload}.${signature}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}`});
  }
  if(path==='/inventory-workbench.json'){if(!await authenticated(request,env))return json({error:'Please log in.'},401);return protectResponse(await env.ASSETS.fetch(request));}
  const ownerPage=/^\/(studio|admin|workbench)(\/|\.html(?:\/|$)|$)/.test(path);
  const loginPage=/^\/owner-login(?:\/|$)/.test(path);
  if(ownerPage||loginPage){
   const loggedIn=await authenticated(request,env);
   if(ownerPage&&!loggedIn)return redirect('/owner-login/');
   if(loginPage&&loggedIn)return redirect('/studio/');
   return protectResponse(await env.ASSETS.fetch(request));
  }
  const vehiclePage=/^\/(vehicle|stock)\/[^/]+\/?$/.test(path);
  const publicPage=vehiclePage||(!path.startsWith('/assets/')&&(!/\.[a-z0-9]+$/.test(path)||path.endsWith('.html')));
  const assetHeaders=new Headers(request.headers);
  if(publicPage){assetHeaders.delete('If-None-Match');assetHeaders.delete('If-Modified-Since');}
  const assetRequest=new Request(request,{headers:assetHeaders});
  let response=await env.ASSETS.fetch(assetRequest);
  const missingGeneratedPage=response.status===404;
  const vehicleNotFound=async()=>{
   const page=await env.ASSETS.fetch(new Request(new URL('/404',url),assetRequest));
   const headers=new Headers(page.headers);headers.set('Cache-Control','no-store');
   return new Response(page.body,{status:404,headers});
  };
  if(response.status===404&&vehiclePage)response=await env.ASSETS.fetch(new Request(new URL('/audi/',url),assetRequest));
  if(publicPage&&response.ok&&response.headers.get('Content-Type')?.includes('text/html')&&env.CONTENT_STORE){
   try{
    const pubUrl=new URL('/api/content/published',url);
    const hiddenLookupKey=url.searchParams.get('vehicle')||url.searchParams.get('car')||(path.match(/^\/(?:vehicle|stock)\/([^/?#]+)/i)?.[1]||'');
    if(hiddenLookupKey)pubUrl.searchParams.set('resolveHiddenVehicle',decodeURIComponent(hiddenLookupKey));
    const published=await env.CONTENT_STORE.get(env.CONTENT_STORE.idFromName('showroom')).fetch(new Request(pubUrl));
    if(!published.ok)throw Error('Published content unavailable');
    const {document}=await published.json();
    const vehicle=findVehicleByQueryOrPath(document,path,url.searchParams)||document?.hiddenLandingVehicle||null;
    if(vehiclePage&&document&&!vehicle)return vehicleNotFound();
    if(document){
     const data=JSON.stringify(document).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
     const ogMeta=vehicle?buildVehicleOpenGraphMeta(vehicle,document,url.origin,url.href):null;
     const rewriter=new HTMLRewriter();
     if(vehiclePage&&vehicle)rewriter.on('#vehicleContent',{element(element){element.setInnerContent(initialVehicleMarkup(vehicle,document,{pathname:url.pathname,origin:url.origin,listingUrl:url.href}),{html:true});}});
     if(ogMeta){
      rewriter.on('title',{element(el){el.setInnerContent(ogMeta.title);}});
      rewriter.on('meta[name="description"]',{element(el){el.setAttribute('content',ogMeta.description);}});
      rewriter.on('meta[property="og:type"]',{element(el){el.setAttribute('content','product');}});
      rewriter.on('meta[property="og:title"],meta[name="twitter:title"]',{element(el){el.setAttribute('content',ogMeta.title);}});
      rewriter.on('meta[property="og:description"],meta[name="twitter:description"]',{element(el){el.setAttribute('content',ogMeta.description);}});
      rewriter.on('meta[property="og:image"],meta[name="twitter:image"]',{element(el){el.setAttribute('content',ogMeta.imageUrl);}});
      rewriter.on('meta[property="og:url"]',{element(el){el.setAttribute('content',ogMeta.canonicalUrl);}});
     }
     const extraHead=ogMeta?`<meta property="og:locale" content="${escAttr(ogMeta.locale||'en_MY')}"><meta property="og:image:alt" content="${escAttr(ogMeta.imageAlt||ogMeta.title)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="product:brand" content="${escAttr(ogMeta.brand)}"><meta property="product:availability" content="${escAttr(ogMeta.availability)}"><meta property="product:retailer_item_id" content="${escAttr(ogMeta.retailerItemId)}">${ogMeta.priceAmount!=null?`<meta property="product:price:amount" content="${escAttr(ogMeta.priceAmount)}"><meta property="product:price:currency" content="MYR">`:''}`:'';
     let heroPreload='';
     try{const firstV=document?.vehicles?.[0];const hUrl=firstV?.coverImageUrl||firstV?.imageUrl||firstV?.image||'';if(hUrl&&typeof hUrl==='string'&&!hUrl.startsWith('data:'))heroPreload=`<link rel="preload" as="image" href="${escAttr(hUrl)}" fetchpriority="high">`;}catch{}
     response=rewriter.on('head',{element(element){element.append(`${extraHead}${heroPreload}<script>window.CMS_DATA=${data};window.CMS_CONTENT_CURRENT=true;</script>`,{html:true});}}).transform(response);
     const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');headers.delete('ETag');headers.delete('Last-Modified');
     return new Response(response.body,{status:response.status,headers});
    }
   }catch{return new Response('The showroom is temporarily unavailable. Please refresh in a moment.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Retry-After':'5'}});}
  }
  if(vehiclePage&&missingGeneratedPage)return vehicleNotFound();
  return response;
 }
};

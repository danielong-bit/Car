import {validateContent,publicContent,referencedMedia} from './content-contracts.mjs';
import {visitorAnalytics} from './visitor-analytics.mjs';
import {buildFacebookCatalogFeed,diagnoseVehicleForFacebook,findVehicleByQueryOrPath} from './public/facebook-catalog.mjs';
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',...extra}});
const CHUNK=60000;
const MEDIA_CLEANUP_BATCH=25;
const MEDIA_CLEANUP_QUEUE_KEY='pending-media-cleanup';
const FACEBOOK_PROFILE_FIELDS=['facebookPixelId','facebookPageId'];

// Compare owner documents, not the public projection; sort object keys but
// preserve meaningful array ordering (gallery, featured stock, and stories).
function ownerDocumentKey(doc){
 return JSON.stringify(doc,(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
}
function preserveFacebookFields(website,current){
 const restored=structuredClone(website);
 const copy=(target,source,keys)=>{
  for(const key of keys){
   if(source&&Object.hasOwn(source,key))target[key]=source[key];
   else delete target[key];
  }
 };
 if(restored.profile||current.profile)copy(restored.profile??={},current.profile,FACEBOOK_PROFILE_FIELDS);
 const currentVehicles=new Map(current.vehicles.map(v=>[v.id,v]));
 for(const vehicle of restored.vehicles){
  const live=currentVehicles.get(vehicle.id);
  if(live)copy(vehicle,live,['facebookHidden']);
 }
 return restored;
}
export class ShowroomContent{
 constructor(ctx,env){this.storage=ctx.storage;this.env=env;}
 async read(key){const meta=await this.storage.get(key);if(!meta)return null;let text='';for(let i=0;i<meta.chunks;i++)text+=await this.storage.get(key+':'+i);return JSON.parse(text);}
 async write(key,value){const text=JSON.stringify(value),old=await this.storage.get(key),count=Math.ceil(text.length/CHUNK);for(let i=0;i<count;i++)await this.storage.put(key+':'+i,text.slice(i*CHUNK,(i+1)*CHUNK));await this.storage.put(key,{chunks:count});for(let i=count;i<(old?.chunks||0);i++)await this.storage.delete(key+':'+i);}
 async drainMediaCleanupQueue(extraPaths=[]){
  const existing=await this.storage.get(MEDIA_CLEANUP_QUEUE_KEY);
  const queue=Array.from(new Set([...(Array.isArray(existing)?existing:[]),...(Array.isArray(extraPaths)?extraPaths:[])].filter(p=>typeof p==='string'&&p.startsWith('/assets/uploads/'))));
  if(!queue.length){if(existing)await this.storage.delete(MEDIA_CLEANUP_QUEUE_KEY);return {deleted:0,remaining:0};}
  const [pub,drf,prv]=await Promise.all([this.read('published'),this.read('draft'),this.read('previous')]);
  const keep=new Set([
   ...referencedMedia(pub?.document),
   ...referencedMedia(drf?.document),
   ...referencedMedia(prv?.document),
  ]);
  const candidates=queue.filter(p=>!keep.has(p));
  const batch=candidates.slice(0,MEDIA_CLEANUP_BATCH);
  const remaining=candidates.slice(MEDIA_CLEANUP_BATCH);
  const staleKeys=[];
  for(const assetPath of batch){
   const meta=await this.storage.get('media:'+assetPath);
   if(!meta)continue;
   staleKeys.push('media:'+assetPath);
   for(let i=0;i<(meta.chunks||0);i++)staleKeys.push('media:'+assetPath+':'+i);
  }
  for(let i=0;i<staleKeys.length;i+=100)await this.storage.delete(staleKeys.slice(i,i+100));
  if(remaining.length){
   await this.storage.put(MEDIA_CLEANUP_QUEUE_KEY,remaining);
   if(typeof this.storage.setAlarm==='function')await this.storage.setAlarm(Date.now()+1000);
  }else if(existing||extraPaths.length){
   await this.storage.delete(MEDIA_CLEANUP_QUEUE_KEY);
  }
  return {deleted:batch.length,remaining:remaining.length};
 }
 async alarm(){
  try{await this.drainMediaCleanupQueue();}catch{}
 }
 async fetch(request){
  const url=new URL(request.url),path=url.pathname;
  if(((path==='/api/analytics/visit'||path==='/api/analytics/event')&&request.method==='POST')||(path==='/api/owner/analytics'&&request.method==='GET'))return visitorAnalytics(this.storage,request);
  if(path==='/api/content/published'){
   const p=await this.read('published');
   if(!p)return json({document:null,revision:0});
   const pubDoc=publicContent(p.document,url.origin);
   const hiddenKey=String(url.searchParams.get('resolveHiddenVehicle')||'').trim();
   if(hiddenKey){
    const allPublic=publicContent(p.document,url.origin,{includeWebsiteHidden:true});
    const match=findVehicleByQueryOrPath(allPublic,'/',new URLSearchParams([['vehicle',hiddenKey]]));
    if(match&&match.websiteHidden&&['available','reserved'].includes(match.status)&&diagnoseVehicleForFacebook(match).ready){
     pubDoc.hiddenLandingVehicle=match;
    }
   }
   return json({...p,document:pubDoc});
  }
  if((path==='/api/facebook/catalog.csv'||path==='/api/facebook/catalog.json')&&['GET','HEAD'].includes(request.method)){
   const p=await this.read('published');
   let doc=p?.document?publicContent(p.document,url.origin,{includeWebsiteHidden:true}):null;
   if(!doc&&this.env?.ASSETS){try{const baseRes=await this.env.ASSETS.fetch(new URL('/published-baseline.json',request.url));if(baseRes.ok)doc=(await baseRes.json()).document;}catch{}}
   const feed=buildFacebookCatalogFeed(doc||{vehicles:[]},url.origin);
   if(path.endsWith('.csv'))return new Response(request.method==='HEAD'?null:feed.csv,{status:200,headers:{'Content-Type':'text/csv; charset=utf-8','Cache-Control':'public, max-age=300','Access-Control-Allow-Origin':'*'}});
   return json({items:feed.items,stats:feed.stats},200,{'Access-Control-Allow-Origin':'*'});
  }
  if(path==='/api/owner/facebook/diagnostics'&&request.method==='GET'){
   const draft=await this.read('draft'),published=await this.read('published');
   const activeDoc=(draft||published)?.document||{vehicles:[]};
   const feed=buildFacebookCatalogFeed(activeDoc,url.origin);
   return json({diagnostics:feed.diagnostics,stats:feed.stats,pixelConfigured:Boolean(activeDoc.profile?.facebookPixelId)});
  }
  if(path.startsWith('/assets/uploads/')){
   const key='media:'+path,meta=await this.storage.get(key);const allowed=await this.storage.get('public-media')||[];
   const isPublic=allowed.includes(path);
   if(!meta||(!request.headers.has('X-Owner-Media')&&!isPublic))return new Response('Not found',{status:404});
   const headers={'Content-Type':meta.type,'X-Content-Type-Options':'nosniff','Content-Disposition':'inline','Cache-Control':isPublic?'public, max-age=31536000, immutable':'private, no-store'};
   if(Number.isFinite(meta.size)&&meta.size>0)headers['Content-Length']=String(meta.size);
   if(request.method==='HEAD')return new Response(null,{status:200,headers});
   const pieces=await Promise.all(Array.from({length:meta.chunks},(_,i)=>this.storage.get(key+':'+i)));return new Response(new Blob(pieces,{type:meta.type}),{headers});
  }
  if(path==='/api/owner/media'&&request.method==='POST'){
   const type=request.headers.get('Content-Type')?.split(';')[0],allowed=['image/jpeg','image/png','image/webp','application/pdf'];if(!allowed.includes(type))return json({error:'Upload JPG, PNG, WebP or PDF.'},400);
   const cl=Number(request.headers.get('Content-Length')||0);if(cl>10*1024*1024)return json({error:'Maximum file size is 10 MB.'},413);const bytes=new Uint8Array(await request.arrayBuffer());if(!bytes.length||bytes.length>10*1024*1024)return json({error:'Maximum file size is 10 MB.'},400);
   const valid=type==='application/pdf'?new TextDecoder().decode(bytes.slice(0,5))==='%PDF-':type==='image/jpeg'?bytes[0]===255&&bytes[1]===216:type==='image/png'?bytes[0]===137&&bytes[1]===80&&bytes[2]===78:new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP';
   if(!valid)return json({error:'The file content does not match its format.'},400);
   const ext={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','application/pdf':'.pdf'}[type],asset='/assets/uploads/'+crypto.randomUUID()+ext,key='media:'+asset,count=Math.ceil(bytes.length/CHUNK);
   for(let i=0;i<count;i++)await this.storage.put(key+':'+i,bytes.slice(i*CHUNK,(i+1)*CHUNK));await this.storage.put(key,{type,chunks:count,size:bytes.length,createdAt:new Date().toISOString()});return json({url:asset,size:bytes.length});
  }
  if(path==='/api/owner/content'&&request.method==='GET'){return json({draft:await this.read('draft'),published:await this.read('published')});}
  if(['/api/owner/content','/api/owner/publish','/api/owner/rollback'].includes(path)&&request.method==='POST'){
   const cl=Number(request.headers.get('Content-Length')||0);if(cl>1600000)return json({error:'Content is too large.'},413);let body;try{const text=await request.text();if(text.length>1600000)throw Error('Content is too large.');body=JSON.parse(text);}catch{return json({error:'Invalid content request.'},400);}
   let removedMedia=[];
   const result=await this.storage.transaction(async txn=>{
    const store=Object.create(this);store.storage=txn;
    const old=await store.read('draft'),published=await store.read('published'),prevBefore=await store.read('previous');
    if(body.baseRevision!==(old?.revision||0))return json({error:'A newer draft exists. Reload before saving to avoid overwriting it.'},409);
    const facebookSettings=body.scope?.section==='facebookSettings';
    if(facebookSettings&&path!=='/api/owner/publish')return json({error:'Choose the Facebook settings action.'},400);
    const applyFieldPatch=(target,source,allowedFields)=>{
     const merged=structuredClone(target);
     for(const key of allowedFields){
      if(Object.prototype.hasOwnProperty.call(source,key))merged[key]=structuredClone(source[key]);
      else delete merged[key];
     }
     return merged;
    };
    const isRollback=path==='/api/owner/rollback';
    if(isRollback&&!prevBefore?.document)return json({error:'No previous website publication to restore.'},400);
    let input=isRollback
     ?(published?.document?preserveFacebookFields(prevBefore.document,published.document):prevBefore.document)
     :body.document;
    let draftInput=input;
    let facebookOnly=facebookSettings;
    let draftOnlyQuickEdit=false;
    if(body.scope&&path==='/api/owner/content'){
     try{
      const {collection,id,fields}=body.scope;
      if(!['vehicles','stories','tintPackages'].includes(collection)||typeof id!=='string'||!id)throw Error('Choose a valid item to save.');
      const latestDraftBase=old?.document?structuredClone(old.document):(published?.document?structuredClone(published.document):{vehicles:[],stories:[],homepage:{},profile:{},finance:{},articles:[],tintPackages:[]});
      const draftList=latestDraftBase[collection]||[];
      const draftIdx=draftList.findIndex(x=>x&&x.id===id);
      if(Array.isArray(fields)&&fields.length>0){
       const allowedFields=fields.filter(f=>typeof f==='string'&&f&&!['id','__proto__','constructor','prototype'].includes(f));
       if(!allowedFields.length)throw Error('Choose a valid field to save.');
       const patchSource=(body.patch&&typeof body.patch==='object'&&!Array.isArray(body.patch))?body.patch:null;
       if(!patchSource)throw Error('Provide changes to save.');
       if(draftIdx>=0){
        draftList[draftIdx]=applyFieldPatch(draftList[draftIdx],patchSource,allowedFields);
       }else{
        const pubItem=(published?.document?.[collection]||[]).find(x=>x&&x.id===id);
        if(pubItem)draftList.push(applyFieldPatch(pubItem,patchSource,allowedFields));
        else throw Error('Item not found in draft.');
       }
      }else if(body.item&&typeof body.item==='object'&&!Array.isArray(body.item)){
       if(draftIdx<0)draftList.push(structuredClone(body.item));
       else draftList[draftIdx]=structuredClone(body.item);
      }else{
       throw Error('Provide an item or field patch to save.');
      }
      latestDraftBase[collection]=draftList;
      validateContent(latestDraftBase,false);
      input=latestDraftBase;
      draftInput=latestDraftBase;
     }catch(e){return json({error:e.message},400);}
    }
    if(body.scope&&path==='/api/owner/publish'){
     try{
      let baseline=published?.document;
      if(facebookSettings&&!baseline)throw Error('Publish the website in Website Admin before changing Facebook settings.');
      if(!baseline){const response=await this.env.ASSETS.fetch(new URL('/published-baseline.json',request.url));if(!response.ok)throw Error('The live baseline is unavailable. Review the full website before publishing.');baseline=(await response.json()).document;baseline.stories=(baseline.stories||[]).map(s=>({...s,consent:'approved',published:true}));validateContent(baseline,true);}
      input=structuredClone(baseline);
      const {collection,id,section,fields}=body.scope;
      const isFieldPatch=['vehicles','stories','tintPackages'].includes(collection)&&typeof id==='string'&&Array.isArray(fields)&&fields.length>0;
      if(facebookSettings){
       // Use separate server snapshots; Studio may not publish the rest of a website draft.
       const patch=body.patch;
       const keys=patch&&typeof patch==='object'&&!Array.isArray(patch)?Object.keys(patch):[];
       if(Object.keys(body.scope).length!==1||Object.hasOwn(body,'document')||Object.hasOwn(body,'item')||
          !keys.length||keys.some(k=>!FACEBOOK_PROFILE_FIELDS.includes(k)||typeof patch[k]!=='string')){
        throw Error('Provide only the Meta Pixel ID and/or Facebook Page ID.');
       }
       draftInput=structuredClone(old?.document||baseline);
       for(const doc of [input,draftInput]){
        doc.profile??={};
        for(const key of keys)doc.profile[key]=patch[key].trim();
       }
       validateContent(draftInput,false);
      }else if(isFieldPatch){
       const allowedFields=fields.filter(f=>typeof f==='string'&&f&&!['id','__proto__','constructor','prototype'].includes(f));
       if(!allowedFields.length)throw Error('Choose a valid field to publish.');
       facebookOnly=collection==='vehicles'&&allowedFields.length===1&&allowedFields[0]==='facebookHidden';
       const patchSource=(body.patch&&typeof body.patch==='object'&&!Array.isArray(body.patch))
        ?body.patch
        :(draftInput?.[collection]||[]).find(x=>x&&x.id===id);
       if(!patchSource)throw Error('Save the item before publishing.');
       const latestDraftBase=old?.document?structuredClone(old.document):(published?.document?structuredClone(published.document):(draftInput?structuredClone(draftInput):structuredClone(baseline)));
       const draftList=latestDraftBase[collection]||[];
       const draftIdx=draftList.findIndex(x=>x&&x.id===id);
       const pubList=input[collection]||[];
       const pubIdx=pubList.findIndex(x=>x&&x.id===id);
       if(draftIdx>=0){
        draftList[draftIdx]=applyFieldPatch(draftList[draftIdx],patchSource,allowedFields);
       }else{
        const fullFromBody=(draftInput?.[collection]||[]).find(x=>x&&x.id===id);
        if(fullFromBody){
         draftList.push(structuredClone(fullFromBody));
        }else if(pubIdx>=0){
         draftList.push(applyFieldPatch(pubList[pubIdx],patchSource,allowedFields));
        }else{
         throw Error('Save the item before publishing.');
        }
       }
       latestDraftBase[collection]=draftList;
       validateContent(latestDraftBase,false);
       draftInput=latestDraftBase;
       if(pubIdx<0){
        draftOnlyQuickEdit=true;
       }else{
        pubList[pubIdx]=applyFieldPatch(pubList[pubIdx],patchSource,allowedFields);
        input[collection]=pubList;
       }
      }else if(['vehicles','stories','tintPackages'].includes(collection)&&typeof id==='string'&&body.item&&typeof body.item==='object'&&!Array.isArray(body.item)){
       const latestDraftBase=old?.document?structuredClone(old.document):(published?.document?structuredClone(published.document):structuredClone(baseline));
       const dList=latestDraftBase[collection]||[];
       const dIdx=dList.findIndex(x=>x&&x.id===id);
       if(dIdx<0)dList.push(structuredClone(body.item));
       else dList[dIdx]=structuredClone(body.item);
       latestDraftBase[collection]=dList;
       validateContent(latestDraftBase,false);
       draftInput=latestDraftBase;
       validateContent(input);
       const list=input[collection]||[];const index=list.findIndex(x=>x&&x.id===id);
       if(index<0)list.push(structuredClone(body.item));
       else list[index]=structuredClone(body.item);
       input[collection]=list;
      }else{
       validateContent(input);
       validateContent(draftInput);
       if(['vehicles','stories','tintPackages'].includes(collection)&&typeof id==='string'){
        const item=(draftInput[collection]||[]).find(x=>x.id===id);if(!item)throw Error('Save the item before publishing.');
        const list=input[collection]||[];const index=list.findIndex(x=>x.id===id);
        if(index<0)list.push(structuredClone(item));
        else list[index]=structuredClone(item);
        input[collection]=list;
       }else if(section==='settings'){
        input.profile=structuredClone(draftInput.profile);input.finance=structuredClone(draftInput.finance);
        for(const key of ['brandFilterMode','brandFilters','showSoldVehicles','hideAvailableBadge','autoLowKmBadge'])input.homepage[key]=draftInput.homepage[key];
       }else if(['homepage','profile','finance'].includes(section)){
        input[section]=structuredClone(draftInput[section]||{});
        if(section==='homepage')for(const v of input.vehicles){const draft=draftInput.vehicles.find(x=>x.id===v.id);if(draft){v.featured=draft.featured;v.isFeatured=draft.isFeatured;}}
       }else throw Error('Choose a valid item to publish.');
      }
     }catch(e){return json({error:e.message},400);}
    }
    const effectivePublish=path!=='/api/owner/content'&&!draftOnlyQuickEdit;
    try{validateContent(input,effectivePublish);}catch(e){return json({error:e.message},400);}
    const snapshot={document:input,revision:(old?.revision||0)+1,updatedAt:new Date().toISOString()};
    if(effectivePublish){
     const files=referencedMedia(publicContent(input,'',{includeWebsiteHidden:true}));for(const file of files){if(!await store.storage.get('media:'+file)){const existing=await this.env.ASSETS.fetch(new URL(file,request.url));if(!existing.ok)return json({error:'An uploaded file is missing. Re-upload it before publishing.'},400);}}
     // A Facebook-only change must not consume the website's undo slot.
     if(published&&!facebookOnly)await store.write('previous',published);
     await store.write('published',snapshot);await store.storage.put('public-media',files);
    }
    const keptDraftDoc=isRollback&&old?.document?old.document:(body.scope?draftInput:input);
    if(effectivePublish&&!facebookOnly&&prevBefore?.document){
     const keep=new Set([...referencedMedia(input),...referencedMedia(published?.document),...referencedMedia(keptDraftDoc)]);
     removedMedia=referencedMedia(prevBefore.document).filter(f=>!keep.has(f));
    }
    const pendingChanges=!effectivePublish||ownerDocumentKey(keptDraftDoc)!==ownerDocumentKey(input);
    await store.write('draft',{...snapshot,document:keptDraftDoc,pendingChanges});return json({ok:true,revision:snapshot.revision,updatedAt:snapshot.updatedAt,pendingChanges,published:effectivePublish,draftOnly:draftOnlyQuickEdit});
   });
   if(result.ok&&removedMedia.length){
    try{await this.drainMediaCleanupQueue(removedMedia);}catch{}
   }
   return result;
  }
  return json({error:'Not found.'},404);
 }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {pbkdf2Sync,randomBytes} from 'node:crypto';
import worker from '../../owner-worker.mjs';
import {ShowroomContent} from '../../content-store.mjs';
import {publicContent,validateContent} from '../../content-contracts.mjs';
import {loanSchedule,roadTax} from '../../public/finance-engine.mjs';
const origin='https://example.workers.dev';
function storage(){const map=new Map();const api={get:async k=>structuredClone(map.get(k)),put:async(k,v)=>{map.set(k,structuredClone(v));},delete:async k=>map.delete(k),transaction:async fn=>fn(api)};return api;}
const documentFixture=()=>({vehicles:[{id:'test-car',stockId:'TEST-CAR',make:'Toyota',model:'Test',status:'available',priceRm:200000,internalCost:12345,gallery:[{id:'fixture',url:'/assets/fixture.webp',visible:true}]}],homepage:{showSoldVehicles:false},finance:{rate:2.7},profile:{name:'Danny',phone:'6012',privateNote:'secret'},stories:[{id:'handover',published:true,consent:'pending',customerPhone:'private'}]});
function createEnv(){const salt=randomBytes(32);const env={OWNER_PASSWORD_HASH:salt.toString('base64url')+':'+pbkdf2Sync('fixture-only',salt,100000,32,'sha256').toString('base64url'),OWNER_SESSION_SECRET:randomBytes(48).toString('base64url'),LOGIN_LIMITER:{limit:async()=>({success:true})},ASSETS:{fetch:async request=>new Response('asset:'+new URL(request.url).pathname)}};env.fixtureStorage=storage();const content=new ShowroomContent({storage:env.fixtureStorage},env);env.CONTENT_STORE={idFromName:x=>x,get:()=>content};return env;}
const post=(path,data,cookie)=>new Request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});
async function signIn(env){const r=await worker.fetch(post('/api/owner/login',{username:'danny',password:'fixture-only'}),env);assert.equal(r.status,200);return r.headers.get('Set-Cookie').split(';')[0];}
test('public projection excludes costs, private profile fields, unapproved deliveries and drafts',()=>{const d=documentFixture();d.vehicles.push({id:'draft',stockId:'DRAFT',status:'draft'});const p=publicContent(d);assert.equal(p.vehicles.length,1);assert.equal(p.vehicles[0].internalCost,undefined);assert.equal(p.profile.privateNote,undefined);assert.equal(p.stories.length,0);});
test('content rejects duplicate IDs and unsafe links',()=>{const d=documentFixture();d.vehicles.push({...d.vehicles[0]});assert.throws(()=>validateContent(d),/unique/);const e=documentFixture();e.profile.email='javascript:alert(1)';assert.throws(()=>validateContent(e),/Unsafe/);});
test('all legacy admin paths and private snapshot require authentication',async()=>{const env=createEnv();for(const path of ['/studio/','/admin.html','/admin/index.html','/workbench.html','/%73tudio/']){const r=await worker.fetch(new Request(origin+path),env);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/owner-login/');}assert.equal((await worker.fetch(new Request(origin+'/inventory-workbench.json'),env)).status,401);});
test('login rejects wrong credentials, cross-origin posts, and rate-limited attempts',async()=>{const env=createEnv();assert.equal((await worker.fetch(post('/api/owner/login',{username:'danny',password:'wrong'}),env)).status,401);assert.equal((await worker.fetch(post('/api/owner/login',{username:'Other',password:'fixture-only'}),env)).status,401);assert.equal((await worker.fetch(new Request(origin+'/api/owner/login',{method:'POST',headers:{Origin:'https://evil.example'},body:'{}'}),env)).status,403);env.LOGIN_LIMITER.limit=async()=>({success:false});assert.equal((await worker.fetch(post('/api/owner/login',{}),env)).status,429);});
test('owner session is HttpOnly, Secure, SameSite Strict and permits studio',async()=>{const env=createEnv();const cookie=await signIn(env);assert.equal((await worker.fetch(new Request(origin+'/studio/',{headers:{Cookie:cookie}}),env)).status,200);assert.equal((await worker.fetch(new Request(origin+'/studio/',{headers:{Cookie:cookie+'tampered'}}),env)).status,303);const logout=await worker.fetch(new Request(origin+'/api/owner/logout',{method:'POST',headers:{Origin:origin,Cookie:cookie}}),env);assert.match(logout.headers.get('Set-Cookie'),/HttpOnly; Secure; SameSite=Strict; Max-Age=0/);});
test('private draft save, conflict protection, publish, separate visitor read and rollback',async()=>{const env=createEnv(),cookie=await signIn(env),d=documentFixture();const save=await worker.fetch(post('/api/owner/content',{document:d,baseRevision:0},cookie),env);assert.equal(save.status,200);assert.equal((await worker.fetch(post('/api/owner/content',{document:d,baseRevision:0},cookie),env)).status,409);const before=await(await worker.fetch(new Request(origin+'/api/content/published'),env)).json();assert.equal(before.document,null);assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:1},cookie),env)).status,200);const live=await(await worker.fetch(new Request(origin+'/api/content/published'),env)).json();assert.equal(live.document.vehicles[0].priceRm,200000);assert.equal(live.document.vehicles[0].internalCost,undefined);d.vehicles[0].priceRm=210000;assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:2},cookie),env)).status,200);assert.equal((await worker.fetch(post('/api/owner/rollback',{baseRevision:3},cookie),env)).status,200);const restored=await(await worker.fetch(new Request(origin+'/api/content/published'),env)).json();assert.equal(restored.document.vehicles[0].priceRm,200000);});
test('anonymous writes, unsafe cross-origin writes and non-image uploads are blocked',async()=>{const env=createEnv(),cookie=await signIn(env);assert.equal((await worker.fetch(post('/api/owner/content',{}),env)).status,401);assert.equal((await worker.fetch(new Request(origin+'/api/owner/content',{method:'POST',headers:{Origin:'https://evil.example',Cookie:cookie},body:'{}'}),env)).status,403);const file=await worker.fetch(new Request(origin+'/api/owner/media',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'image/png'},body:'not png'}),env);assert.equal(file.status,400);});
test('uploaded media is private until publication and survives a content-store instance restart',async()=>{const env=createEnv(),cookie=await signIn(env),png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jY1sAAAAASUVORK5CYII=','base64'));const upload=await worker.fetch(new Request(origin+'/api/owner/media',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'image/png'},body:png}),env);assert.equal(upload.status,200);const {url}=await upload.json();assert.equal((await worker.fetch(new Request(origin+url),env)).status,200); /* asset fallback remains public; no uploaded bytes are exposed */ const publicBefore=await worker.fetch(new Request(origin+url),env);assert.equal(await publicBefore.text(),'asset:'+url);const ownerImage=await worker.fetch(new Request(origin+url,{headers:{Cookie:cookie}}),env);assert.equal(ownerImage.headers.get('Content-Type'),'image/png');const d=documentFixture();d.vehicles[0].gallery=[{id:'photo',url,visible:true,cropX:25,cropY:75}];const publish=await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:0},cookie),env);assert.equal(publish.status,200);const restarted=new ShowroomContent({storage:env.fixtureStorage},env);env.CONTENT_STORE.get=()=>restarted;const publicImage=await worker.fetch(new Request(origin+url),env);assert.equal(publicImage.headers.get('Content-Type'),'image/png');assert.equal((await publicImage.arrayBuffer()).byteLength,png.length);const live=await(await worker.fetch(new Request(origin+'/api/content/published'),env)).json();assert.equal(live.document.vehicles[0].gallery[0].cropX,25);});
test('loan calculations and official JPJ boundary examples',()=>{const flat=loanSchedule(180000,9,2.7,'flat');assert.equal(flat.monthly,(180000+180000*.027*9)/108);assert.equal(loanSchedule(12000,1,0).monthly,1000);assert.equal(roadTax(1600,'AB'),90);assert.equal(roadTax(1601,'AB'),200.4);assert.equal(roadTax(1998,'AB'),379);assert.equal(roadTax(2500,'AD'),840);assert.equal(roadTax(3000,'AC'),6010);assert.throws(()=>roadTax(2000,'AB','sabah'));assert.throws(()=>roadTax(1.5,'AB'));});
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
const themeSource=readFileSync(new URL('../../public/site-theme-init.js',import.meta.url),'utf8');
test('shared theme follows system by default and persistent manual selection wins', t => {
  const dom = new JSDOM('<meta name="theme-color">', {
    url: 'https://preview.test/', runScripts: 'outside-only',
  });
  t.after(() => dom.window.close());
  const {window} = dom;
  const {document, localStorage} = window;
  const root = document.documentElement;
  let systemDark = true;
  const media = new window.EventTarget();
  Object.defineProperty(media, 'matches', {get: () => systemDark});
  window.matchMedia = () => media;
  vm.runInContext(themeSource, dom.getInternalVMContext());
  function check(mode, theme) {
    assert.equal(root.dataset.themeMode, mode);
    assert.equal(root.dataset.theme, theme);
    assert.equal(root.classList.contains('dark'), theme === 'dark');
  }
  function systemChange(dark) {
    systemDark = dark;
    media.dispatchEvent(new window.Event('change'));
  }
  check('system', 'dark');
  window.DannyTheme.set('light');
  assert.equal(localStorage.getItem('danny-theme'), 'light');
  assert.equal(localStorage.getItem('danny-theme-mode'), 'light');
  systemChange(false);
  check('light', 'light');
  systemChange(true);
  check('light', 'light');
  window.DannyTheme.set('system');
  check('system', 'dark');
  assert.equal(localStorage.getItem('danny-theme'), null);
  systemChange(false);
  check('system', 'light');
  window.DannyTheme.set('dark');
  check('dark', 'dark');
  assert.equal(localStorage.getItem('danny-theme-mode'), 'dark');
});
test('mobile comparison is enabled and protected snapshot has private response headers',async()=>{const source=readFileSync(new URL('../../public/showroom.mjs',import.meta.url),'utf8');assert.doesNotMatch(source,/if\(isMobileViewport\(\)\)\{el.checked=false/);const env=createEnv(),cookie=await signIn(env);const response=await worker.fetch(new Request(origin+'/inventory-workbench.json',{headers:{Cookie:cookie}}),env);assert.match(response.headers.get('Cache-Control'),/no-store/);});

test('publication blocks missing public vehicle identity or cover without blocking private drafts',async()=>{const env=createEnv(),cookie=await signIn(env),d=documentFixture();d.vehicles[0].gallery=[];assert.equal((await worker.fetch(post('/api/owner/content',{document:d,baseRevision:0},cookie),env)).status,200);assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:1},cookie),env)).status,400);});

const workbenchSource=readFileSync(new URL('../../public/workbench.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n');
test('vehicle save locks navigation and retains the clicked target across a delayed save',async()=>{
 const d=documentFixture(),target=d.vehicles[0],scopes=[];const context={busy:false,editing:structuredClone(target),doc:d,editorDirty:true,structuredClone,document:{querySelectorAll:()=>[]},captureForm:()=>{},vehicleIssues:()=>[],toast:()=>{},activate:()=>{},$:()=>({}),persist:async()=>{assert.equal(context.busy,true);context.editing={...target,id:'another-vehicle'};},publishItem:async scope=>scopes.push(scope)};
 vm.createContext(context);vm.runInContext(workbenchSource.match(/async function saveVehicle\([\s\S]*?(?=\nasync function upload\()/)[0],context);await context.saveVehicle(false);assert.equal(scopes[0].id,'test-car');assert.equal(context.busy,false);
});
test('scoped publication changes one vehicle and retains unrelated private drafts',async()=>{
 const env=createEnv(),cookie=await signIn(env),d=documentFixture();d.vehicles.push({...structuredClone(d.vehicles[0]),id:'second',stockId:'SECOND',priceRm:300000});
 assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:0},cookie),env)).status,200);
 d.vehicles[0].priceRm=210000;d.vehicles[1].priceRm=399999;d.profile.name='Unreviewed profile';
 assert.equal((await worker.fetch(post('/api/owner/content',{document:d,baseRevision:1},cookie),env)).status,200);
 const response=await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:2,scope:{collection:'vehicles',id:'test-car'}},cookie),env);assert.equal(response.status,200,await response.text());
 const live=await(await worker.fetch(new Request(origin+'/api/content/published'),env)).json();assert.equal(live.document.vehicles[0].priceRm,210000);assert.equal(live.document.vehicles[1].priceRm,300000);assert.equal(live.document.profile.name,'Danny');
 const owner=await(await worker.fetch(new Request(origin+'/api/owner/content',{headers:{Cookie:cookie}}),env)).json();assert.equal(owner.draft.document.vehicles[1].priceRm,399999);assert.equal(owner.draft.pendingChanges,true);
 assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:2,scope:{section:'profile'}},cookie),env)).status,409);
 assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:3,scope:{section:'unknown'}},cookie),env)).status,400);
});
test('first scoped save uses the committed public baseline, not other browser drafts',async()=>{
 const env=createEnv(),cookie=await signIn(env),baseline=documentFixture(),draft=documentFixture();baseline.profile.name='Published Danny';baseline.stories=[{id:'existing-handover',title:'Existing public handover',image:'/assets/fixture.webp'}];draft.profile.name='Private change';draft.vehicles[0].priceRm=220000;
 env.ASSETS.fetch=async()=>new Response(JSON.stringify({document:baseline}),{headers:{'Content-Type':'application/json'}});
 assert.equal((await worker.fetch(post('/api/owner/publish',{document:draft,baseRevision:0,scope:{collection:'vehicles',id:'test-car'}},cookie),env)).status,200);
 const live=await(await worker.fetch(new Request(origin+'/api/content/published'),env)).json();assert.equal(live.document.profile.name,'Published Danny');assert.equal(live.document.vehicles[0].priceRm,220000);assert.equal(live.document.stories[0].title,'Existing public handover');
});
test('delivery scoped save and unavailable baseline never expose unrelated edits',async()=>{
 const env=createEnv(),cookie=await signIn(env),d=documentFixture();env.ASSETS.fetch=async()=>new Response('missing',{status:404});
 assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:0,scope:{section:'homepage'}},cookie),env)).status,400);
 assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:0},cookie),env)).status,200);
 d.stories=[{id:'handover',title:'Real handover',consent:'approved',published:true,image:'/assets/fixture.webp'}];d.vehicles[0].priceRm=999999;
 assert.equal((await worker.fetch(post('/api/owner/publish',{document:d,baseRevision:1,scope:{collection:'stories',id:'handover'}},cookie),env)).status,200);
 const live=await(await worker.fetch(new Request(origin+'/api/content/published'),env)).json();assert.equal(live.document.stories[0].title,'Real handover');assert.equal(live.document.vehicles[0].priceRm,200000);
});
test('delivery uploader stores cloud media before saving and can publish its photograph',async()=>{
 const env=createEnv(),cookie=await signIn(env),doc=documentFixture();
 doc.stories=[{id:'handover',published:true,consent:'approved'}];
 const png=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jY1sAAAAASUVORK5CYII=','base64')],{type:'image/png'});
 const messages=[],local=new Map();let revision=0,uploads=0;
 const context={doc,busy:false,cloudReady:true,crypto:globalThis.crypto,compressPhoto:async()=>png,writeLocal:async(url,blob)=>local.set(url,blob),render:()=>{},toast:(message,error)=>{messages.push({message,error});},uploadCloudMedia:async blob=>{
  uploads++;const response=await worker.fetch(new Request(origin+'/api/owner/media',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':blob.type},body:await blob.arrayBuffer()}),env);
  assert.equal(response.status,200);return(await response.json()).url;
 },persist:async()=>{const response=await worker.fetch(post('/api/owner/content',{document:doc,baseRevision:revision},cookie),env);assert.equal(response.status,200);revision=(await response.json()).revision;}};
 vm.createContext(context);
 vm.runInContext(workbenchSource.match(/async function uploadStoryPhoto\([\s\S]*?(?=\nfunction render\()/)[0],context);
 await context.uploadStoryPhoto('handover',png);
 assert.equal(messages.some(m=>m.error),false,JSON.stringify(messages));assert.equal(uploads,1);assert.equal(revision,1);assert.equal(local.has(doc.stories[0].image),true);
 const published=await worker.fetch(post('/api/owner/publish',{document:doc,baseRevision:revision},cookie),env);
 assert.equal(published.status,200,await published.text());
 const photo=await worker.fetch(new Request(origin+doc.stories[0].image),env);assert.equal(photo.headers.get('Content-Type'),'image/png');
});
test('site backup includes uploaded homepage, vehicle, report and delivery media exactly once',async()=>{
 const doc=documentFixture(),cover='/assets/uploads/cover.webp',report='/assets/uploads/report.pdf',story='/assets/uploads/delivery.webp',hero='/assets/uploads/banner.webp';
 doc.vehicles[0].gallery=[{url:cover},{url:cover}];doc.vehicles[0].auctionReport={url:report};doc.stories=[{image:story}];doc.homepage.heroImage=hero;
 const button={disabled:false,textContent:'Publish website'},messages=[],fetched=[];let files,downloaded;
 const context={doc,busy:false,editorDirty:false,Blob,Date,Set,Uint8Array,structuredClone,draftMeta:{},base:origin+'/',
  $:()=>button,publicSnapshot:d=>d,strToU8:s=>new TextEncoder().encode(s),readLocal:async url=>url===hero?null:new Blob([url]),
  fetch:async url=>{fetched.push(url);return new Response('banner bytes');},zipSync:value=>{files=value;return new Uint8Array([1]);},
  download:(name,blob)=>{downloaded={name,blob};},computeFingerprint:()=>42,writeLocal:async()=>{},syncStatusBanner:()=>{},toast:(message,error)=>messages.push({message,error})};
 vm.createContext(context);vm.runInContext(workbenchSource.match(/async function exportUpdate\([\s\S]*?(?=\n\$\('#exportUpdate'\))/)[0],context);
 await context.exportUpdate();
 assert.equal(messages.some(m=>m.error),false,JSON.stringify(messages));assert.ok(downloaded);
 assert.deepEqual(Object.keys(files).filter(k=>k.startsWith('public/')).sort(),[cover,report,story,hero].map(url=>'public'+url).sort());
 assert.deepEqual(fetched,[origin+hero]);assert.equal(button.textContent,'Publish options');
});

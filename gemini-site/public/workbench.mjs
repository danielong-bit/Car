const previewEditor=window.DANNY_PREVIEW_EDITOR===true;
import {vehiclePreviewDocument} from './vehicle-preview.mjs';
import {applyPhotoFraming} from './photo-framing.mjs';
import {displayPhoto} from './photo-sources.mjs';
import {showroomLocationOptions} from './showroom-locations.mjs';
import {stockSortChoices,compareStock} from './inventory-order.mjs';
import './choice-controls.mjs';
import {loadVisitorStats} from './visitor-stats.mjs';
import {ownerSidebarMarkup,bindSidebarToggle} from './workbench-navigation.mjs?v=owner-ads-20261119';
import {themeButtonMarkup,bindThemeControls,applyTheme,workbenchTheme,saveWorkbenchTheme} from './site-theme.mjs';
import {enhanceLanguageControls} from './site-shell.mjs';
import {inventoryBrands,visibleBrandFilters} from './inventory-brand-filters.mjs?v=stock-20261019d';
import {photoCategory} from './vehicle-gallery.mjs';
import {normalizeDocument,normalizeVehicle,normalizeTintPackage,vehicleIssues,STATUSES,GRADES,INTERIORS,SPECIAL_TAGS,vehicleSpecialBadges,label,estimate,number,sameMediaUrl,resolveCoverPhoto,resolveCoverPhotoUrl,validReportUrl} from './inventory-domain.mjs?v=owner-workflow-4';
import {tintPackages as defaultTintPackages} from './tint-packages.mjs';
import {readLocal,writeLocal,deleteLocal,photoUrl,compressPhoto,prepareReportFile,uploadCloudMedia} from './browser-stock.mjs';
import {icon} from './stock-icons.mjs';
import {zipSync,strToU8} from './vendor/zip.mjs';
import {frameControlsMarkup,bindPhotoFraming} from './photo-framing.mjs';
import {createPhotoInspector} from './photo-inspector.mjs';
import {extraSpecificationText,updateExtraSpecifications} from './specification-editor.mjs';
import {bindListingImport,listingImportMarkup} from './listing-import.mjs';
import {openFacebookPost,openFacebookAdStudio,buildFacebookAdUrl,buildFacebookAdCampaignData,FB_AD_PRESETS,FB_COPY_LANGUAGES,FB_COPY_TONES,buildMarketplaceListingFields,renderFacebookAdPreviewMarkup,resolveLiveOrigin} from './facebook-post.mjs?v=owner-ads-20261119';
import {diagnoseVehicleForFacebook,buildFacebookCatalogFeed} from './facebook-catalog.mjs';

const $=s=>document.querySelector(s),base=window.SITE_BASE||'/',esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n==null?'Enquire':'RM '+Number(n).toLocaleString('en-MY');
const statusName=s=>s==='reserved'?'Booked':label(s);
const PRIMARY_KPIS=['available','reserved','sold','draft'];
let saveQueue=Promise.resolve();
let serverRevision=0,cloudReady=false,publishedRevision=0,cloudStatus='',lastPublishedAt=null,pendingDraftChanges=true,publishedVehicleIds=new Set();
let doc,editing,view='overview',filter='all',issueFilter='',query='',make='',year='',sort='newest',cards=false,moreFilters=false,selection=new Set(),busy=false,toastTimer,editorDirty=false;
let overviewChartTab='brands';
let overviewActivityFilter='all';
let overviewSpotlightId='';
let adsSelectedId='',adsCampaign='fb_feed_ad',adsPromo='',adsLang='en',adsTone='standard',adsIncludeMonthly=true,adsRightTab='preview',adsPreviewFormat='feed',adsMatrixFilter='all';
let analyticsSnapshot=null;
let draftMeta={updatedAt:null,exportFingerprint:null,exportGeneratedAt:null};
const content=$('#workspaceContent');
const ACTIVITY_STORAGE_KEY='danny-wb-activity-log';
const CAMPAIGN_STORAGE_KEY='danny-fb-campaigns';

function setBusyState(next,labelText=''){
 busy=Boolean(next);
 if(typeof document!=='undefined'&&typeof CustomEvent==='function'){
  document.dispatchEvent(new CustomEvent('danny:workbench-busy',{detail:{busy,label:labelText}}));
 }
}
function readActivityLog(){
 try{
  const raw=JSON.parse(localStorage.getItem(ACTIVITY_STORAGE_KEY)||'[]');
  return Array.isArray(raw)?raw:[];
 }catch{return [];}
}
function recordActivityLog(entry){
 try{
  const current=readActivityLog();
  const item={
   id:'act-'+Date.now()+'-'+Math.random().toString(36).slice(2,6),
   at:new Date().toISOString(),
   ...entry
  };
  const updated=[item,...current].slice(0,30);
  localStorage.setItem(ACTIVITY_STORAGE_KEY,JSON.stringify(updated));
  return item;
 }catch{return null;}
}
function recordCampaignLaunch(entry){
 try{
  const raw=JSON.parse(localStorage.getItem(CAMPAIGN_STORAGE_KEY)||'[]');
  const list=Array.isArray(raw)?raw:[];
  const filtered=list.filter(item=>!(item.vehicleId===entry.vehicleId&&item.campaign===entry.campaign));
  const next=[{...entry,at:new Date().toISOString()},...filtered].slice(0,20);
  localStorage.setItem(CAMPAIGN_STORAGE_KEY,JSON.stringify(next));
 }catch{}
}
function readCampaignLaunches(){
 try{
  const raw=JSON.parse(localStorage.getItem(CAMPAIGN_STORAGE_KEY)||'[]');
  return Array.isArray(raw)?raw:[];
 }catch{return [];}
}
function buildRecentActivities(){
 return readActivityLog().slice(0,10).map(item=>{
  const minutes=Math.max(0,Math.round((Date.now()-Date.parse(item.at))/60000));
  const timeLabel=minutes<1?'Just now':minutes<60?`${minutes}m ago`:`${Math.round(minutes/60)}h ago`;
  return {...item,timeLabel};
 });
}
function staticWbSrc(u){
 const p=String(u||'');
 if(!p)return '';if(p.startsWith('/assets/uploads/'))return p;
 if(base!=='/'&&p.startsWith(base))return p;
 return p.startsWith('/assets/')?base+p.slice(1):p;
}
function computeFingerprint(d){
 try{
  const s=JSON.stringify({vehicles:d.vehicles,stories:d.stories,tintPackages:d.tintPackages,profile:d.profile,finance:d.finance,homepage:d.homepage});
  let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
  return 'fp-'+(h>>>0).toString(16)+'-'+s.length;
 }catch{return '';}
}
function syncStatusBanner(){
 const saveEl=$('#saveState'),bannerEl=$('#wbLocalBanner'),textEl=$('#wbLocalStatusText');
 if(!doc||!saveEl)return;
 if(cloudReady){saveEl.textContent=cloudStatus||'Cloud draft saved';if(textEl)textEl.textContent=!pendingDraftChanges&&serverRevision===publishedRevision?'Website is up to date. Changes appear for every visitor.':'Draft saved to your account. Preview, then publish when ready.';if(bannerEl)bannerEl.dataset.state=!pendingDraftChanges&&serverRevision===publishedRevision?'clean':'dirty';return;}
 const fp=computeFingerprint(doc);
 const exported=Boolean(draftMeta.exportFingerprint&&draftMeta.exportFingerprint===fp);
 const timeStr=draftMeta.updatedAt?new Date(draftMeta.updatedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';
 if(exported){
  const expTime=draftMeta.exportGeneratedAt?new Date(draftMeta.exportGeneratedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):timeStr;
  saveEl.textContent=`Saved locally · Export ZIP ready (${expTime})`;
  if(bannerEl)bannerEl.dataset.state='exported';
  if(textEl)textEl.textContent=`Saved Locally · Export ZIP Generated (${expTime}) · Commit or upload to Cloudflare Pages / GitHub Pages to publish live.`;
 }else if(draftMeta.updatedAt){
  saveEl.textContent=`Saved locally (${timeStr}) · Export needed`;
  if(bannerEl)bannerEl.dataset.state='dirty';
  if(textEl)textEl.textContent='Saved Locally (This Browser) · Click “Preview showroom” to test or “Export site update” to publish to Cloudflare / GitHub.';
 }else{
  saveEl.textContent='Website stock loaded · Ready to edit';
  if(bannerEl)bannerEl.dataset.state='clean';
  if(textEl)textEl.textContent='Interactive Workbench Ready · Edit vehicles, XPEL/3M tint prices, deliveries, or settings below.';
 }
}
function showToast(options){if(typeof window.dannyWorkbenchShowToast==='function'){window.dannyWorkbenchShowToast(options);return true;}return false;}
function toast(message,error=false){if(showToast({title:message,variant:error?'error':'default'}))return;const t=$('#workbenchToast');if(!t)return;t.textContent=message;t.hidden=false;t.classList.toggle('error',error);clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,6500);}
function confirmAction(title,message){
 const destructive=/delete|remove|restore|reset/i.test(title);
 if(typeof window.dannyConfirmAction==='function')return window.dannyConfirmAction({title,description:message,confirmLabel:destructive?'Continue':'Confirm',destructive});
 const dialog=$('#confirmDialog');if(!dialog||typeof dialog.showModal!=='function')return Promise.resolve(false);
 $('#confirmTitle').textContent=title;$('#confirmCopy').textContent=message;
 return new Promise(resolve=>{let done=false;const end=value=>{if(done)return;done=true;try{dialog.close();}catch{}resolve(value);};$('#confirmYes').onclick=()=>end(true);$('#confirmCancel').onclick=()=>end(false);dialog.querySelector('[data-close]').onclick=()=>end(false);dialog.oncancel=e=>{e.preventDefault();end(false);};try{dialog.showModal();}catch{resolve(false);}});
}document.querySelectorAll('dialog [data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
let wbLazyObserver;
async function resolveWbImg(img){if(!img.dataset.source||img.dataset.hydrated===img.dataset.source)return;img.dataset.hydrated=img.dataset.source;try{img.src=await photoUrl(img.dataset.source,base);}catch{img.alt='Photo unavailable. Add a replacement.';}}
async function hydrateImages(){
 const imgs=[...document.querySelectorAll('img[data-source]')];
 imgs.forEach(img=>{if(!img.hasAttribute('loading'))img.setAttribute('loading','lazy');if(!img.hasAttribute('decoding'))img.setAttribute('decoding','async');});
 if(!('IntersectionObserver' in window)){await Promise.all(imgs.map(resolveWbImg));return;}
 if(!wbLazyObserver)wbLazyObserver=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){wbLazyObserver.unobserve(entry.target);resolveWbImg(entry.target);}});},{rootMargin:'350px 0px'});
 imgs.forEach(img=>{const rect=img.getBoundingClientRect();if(rect.top<window.innerHeight+350)resolveWbImg(img);else wbLazyObserver.observe(img);});
}
async function persist(){
 const at=new Date().toISOString();draftMeta.updatedAt=at;
 await writeLocal('inventory',{document:doc,updatedAt:at,exportFingerprint:draftMeta.exportFingerprint,exportGeneratedAt:draftMeta.exportGeneratedAt});await writeLocal('preview',publicSnapshot(doc));
 if(cloudReady){const snapshot=structuredClone(doc);const operation=saveQueue.then(async()=>{const response=await fetch('/api/owner/content',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({document:snapshot,baseRevision:serverRevision})});const result=await response.json();if(!response.ok){cloudStatus='Local copy saved — cloud save needs attention';syncStatusBanner();throw Error(result.error||'Cloud save failed');}serverRevision=result.revision;pendingDraftChanges=true;cloudStatus='Cloud draft saved';});const checked=operation.catch(error=>{cloudStatus='Cloud save unavailable — local backup kept';syncStatusBanner();throw error;});saveQueue=checked.catch(()=>{});await checked;}
 syncStatusBanner();
}

function activate(next){
 if(busy){toast('Please wait until the current file operation finishes.');return;}
 view=next;editorDirty=false;selection.clear();
 $('#pageHeading').textContent={overview:'Overview',ads:'Facebook Ads & Stock Sync',media:'Media Library',homepage:'Homepage Editor',tools:'Calculator & JPJ',advanced:'Advanced Studio',inventory:'Vehicles',edit:doc.vehicles.some(v=>v.id===editing?.id)?'Edit vehicle':'Add a vehicle',services:'Services & Tinted (XPEL / 3M)',deliveries:'Deliveries & Handovers',settings:'Website Settings'}[view]||'Inventory';
 const activeNav=view==='edit'?'inventory':view;
 document.querySelectorAll('.wb-sidebar [data-nav]').forEach(b=>{if(b.dataset.nav===activeNav)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 render();
}
function newVehicle(){if(busy)return toast('Wait for the photos to finish.');editing=normalizeVehicle({id:crypto.randomUUID(),status:'draft',conditionType:'Recond',conditionExample:false,transmission:'',location:doc.profile.locations?.[0]||'Glenmarie',gallery:[]});activate('edit');}
const statusUndoTokens=new Map();
function openVehicleEditor(id,photos=false){if(busy)return;const vehicle=doc?.vehicles.find(v=>v.id===id);if(!vehicle)return;editing=structuredClone(vehicle);activate('edit');if(photos)$('#photosSection')?.scrollIntoView({block:'start'});}
async function saveStatusRollback(vehicleId,status){const vehicle=doc?.vehicles.find(item=>item.id===vehicleId);if(!vehicle)return;vehicle.status=status;try{await persist();}catch{}}
async function undoVehicleStatus(vehicleId,previous,next,token){if(statusUndoTokens.get(vehicleId)!==token)return;const vehicle=doc?.vehicles.find(item=>item.id===vehicleId);if(!vehicle||vehicle.status!==next)return;const undoToken=Symbol('status-undo');statusUndoTokens.set(vehicleId,undoToken);vehicle.status=previous;try{await persist();render();toast('Status restored to '+statusName(previous)+'.');}catch(error){if(statusUndoTokens.get(vehicleId)===undoToken&&vehicle.status===previous)await saveStatusRollback(vehicleId,next);render();toast(error.message,true);}}
async function changeVehicleStatus(select){const vehicle=doc?.vehicles.find(item=>item.id===select.dataset.status);if(!vehicle)return;const previous=vehicle.status,next=select.value;if(previous===next)return;if(['archived','unavailable'].includes(next)&&!await confirmAction('Change stock visibility?','This car will be hidden from the showroom preview.')){select.value=previous;return;}const token=Symbol('status-change');statusUndoTokens.set(vehicle.id,token);vehicle.status=next;select.disabled=true;recordActivityLog({vehicleId:vehicle.id,stockId:vehicle.stockId||'DRS',title:`${vehicle.year||vehicle.manufactureYear||''} ${vehicle.make||''} ${vehicle.model||''}`.trim(),cover:vehicle.coverImageUrl||vehicle.gallery?.[0]?.url||'',kind:'status',prevStatus:previous,nextStatus:next,priceRm:Number(vehicle.priceRm)||0,status:next});try{await persist();render();if(!showToast({title:'Status changed to '+statusName(next)+'.',description:'Undo is available for a few seconds.',actionLabel:'Undo',duration:8000,onAction:()=>{void undoVehicleStatus(vehicle.id,previous,next,token);}}))toast('Status changed to '+statusName(next)+'.');}catch(error){if(statusUndoTokens.get(vehicle.id)===token){statusUndoTokens.delete(vehicle.id);await saveStatusRollback(vehicle.id,previous);}render();toast(error.message,true);}}
async function archiveVehicle(vehicleId){if(busy)return toast('Please wait until the current file operation finishes.');const vehicle=doc?.vehicles.find(item=>item.id===vehicleId);if(!vehicle||vehicle.status==='archived')return;const previous=vehicle.status;vehicle.status='archived';try{await persist();render();toast(vehicle.stockId+' archived.');}catch(error){await saveStatusRollback(vehicleId,previous);render();toast(error.message,true);}}
document.addEventListener('danny:workbench-row-action',event=>{const {id,action}=event.detail||{};if(id&&(action==='edit'||action==='photos'))openVehicleEditor(id,action==='photos');});
document.addEventListener('danny:workbench-archive-request',event=>{const id=event.detail?.id;if(id)void archiveVehicle(id);});
document.addEventListener('danny:workbench-filter-status',event=>{const status=event.detail?.status;if(status&&!busy){filter=status;issueFilter='';make='';year='';query='';activate('inventory');}});
document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=async()=>{if(busy)return;if(editorDirty&&!await confirmAction('Leave unsaved changes?','Save this vehicle first to keep your edits. Leave the editor anyway?'))return;if(b.dataset.nav==='edit')newVehicle();else activate(b.dataset.nav);});
const FIELD_GUIDES={
 stockId:{placeholder:'e.g. H89451 or DRS-2026-09',hint:'Unique stock code (letters, numbers, - or _). Click “⚡ Auto ID” to generate automatically.'},
 make:{placeholder:'e.g. Honda, Toyota, Mercedes-Benz, BMW, Porsche',hint:'Brand name — used for homepage brand buttons. Manage visible brands in Settings.'},
 model:{placeholder:'e.g. Civic Type R, Alphard, Vellfire, Stepwgn, A45s',hint:'Main model name shown on the card title.'},
 variant:{placeholder:'e.g. FL5, 2.5 SC Package, Z Premier, Spada RP8, RF',hint:'Trim or chassis generation — helps auto-detect RS / RF / TYPE R badges.'},
 manufactureYear:{placeholder:'e.g. 2022',hint:'Unregistered / manufacture year (4 digits, e.g. 2020–2026).'},
 priceRm:{placeholder:'e.g. 248000 (leave blank for “Enquire”)',hint:'Selling price in RM (numbers only). Leave empty to show “Enquire”.'},
 mileageKm:{placeholder:'e.g. 18500',hint:'Mileage in km (numbers only). Under 25,000 km automatically qualifies for LOW KM badge.'},
 status:{hint:'Available = public on site · Booked = reserved badge · Sold = sold badge · Draft = hidden while editing.'},
 location:{placeholder:'e.g. Glenmarie, Shah Alam',hint:'Showroom location shown on the card & detail page.'},
 transmission:{hint:'Auto (including CVT / DCT / PDK) or Manual (6MT).'},
 body:{hint:'Body style shown on the top-left gold chip of each car card.'},
 conditionType:{hint:'Recond = Japan/UK unregistered import · Pre-owned = local used · Consignment = owner consignment.'},
 badgeLabel:{placeholder:'e.g. MUGEN / EDITION 1 / MODELLISTA',hint:'Optional custom highlight badge shown on the car card.'},
 auctionGrade:{hint:'Overall Japanese auction grade (e.g. 5, 4.5, 4, S, RA).'},
 interiorGrade:{hint:'Cabin condition grade (A = near-new, B = clean minor wear, C = noticeable wear).'},
 auctionHouse:{placeholder:'e.g. USS Tokyo, TAA Kinki, HAA Kobe, CAA Chubu',hint:'Optional auction hall name shown under the grade.'},
 registrationYear:{placeholder:'e.g. Unregistered or 2024',hint:'Leave blank for unregistered recond units.'},
 engineCc:{placeholder:'e.g. 1996 or 2493',hint:'Engine displacement in cc (numbers only).'},
 engine:{placeholder:'e.g. 2.0L VTEC Turbo / 2.5L Dual VVT-i',hint:'Short engine description shown in specifications.'},
 fuelType:{hint:'Petrol, Hybrid, Diesel, or Electric.'},
 exteriorColor:{placeholder:'e.g. Championship White / Pearl White / Obsidian Black',hint:'Exterior paint name shown on detail page & search.'},
 interiorColor:{placeholder:'e.g. Red/Black Suede / Black Leather',hint:'Cabin trim & seat colour.'},
 chassisCode:{placeholder:'e.g. FL5 / FK8 / AGH30 / RP8 / ZG16',hint:'Chassis prefix from auction sheet or AP.'},
 warrantyInfo:{placeholder:'e.g. Up to 5-Year Warranty (Engine, Gearbox, ECU & Steering Rack)',hint:'Click a quick-fill button below or type your warranty coverage.'},
 conditionNotes:{placeholder:'e.g. Verified Grade 4.5B unit. Original paintwork, clean undercarriage, non-smoker cabin.',hint:'Summary of physical condition — click “✨ Auto-Write Copy” to generate automatically.'},
 description:{placeholder:'e.g. Hand-picked Japan recond unit inspected in Glenmarie, Shah Alam...',hint:'Main showroom story — click “✨ Auto-Write Copy” to generate from your vehicle specs.'}
};
const MODEL_PRESETS=[
 {id:'civic-fl5',label:'Honda Civic Type R FL5',make:'Honda',model:'Civic Type R',variant:'2.0 VTEC Turbo (FL5)',manufactureYear:2023,transmission:'Manual',body:'Hatchback',engineCc:1996,engine:'2.0L K20C1 VTEC Turbo',fuelType:'Petrol',exteriorColor:'Championship White',interiorColor:'Red / Black Alcantara Bucket Seats',chassisCode:'FL5',auctionGrade:'5',interiorGrade:'A',specialBadges:['TYPE R','LOW KM'],features:['Honda LogR 2.0 Performance Datalogger','Brembo 4-Pot Front Brake Calipers','19-inch Matte Black Forged Alloy Wheels',' Type R Suede Sport Bucket Seats','Adaptive Damper System (ADS)','Apple CarPlay & Android Auto','Honda SENSING Safety Suite','3-Mode Drive System (+R / Individual / Comfort)']},
 {id:'civic-fk8',label:'Honda Civic Type R FK8',make:'Honda',model:'Civic Type R',variant:'2.0 VTEC Turbo GT (FK8)',manufactureYear:2021,transmission:'Manual',body:'Hatchback',engineCc:1996,engine:'2.0L K20C1 VTEC Turbo',fuelType:'Petrol',exteriorColor:'Championship White',interiorColor:'Red / Black Suede Bucket Seats',chassisCode:'FK8',auctionGrade:'4.5',interiorGrade:'B',specialBadges:['TYPE R'],features:['20-inch Piano Black Alloy Wheels','Brembo Front Braking System','Triple Center Exhaust System','Red Type R Bucket Seats','Adaptive Damper System','Honda SENSING','Apple CarPlay & Reverse Camera']},
 {id:'alphard-sc',label:'Toyota Alphard 2.5 SC',make:'Toyota',model:'Alphard',variant:'2.5 SC Package',manufactureYear:2022,transmission:'Auto',body:'MPV',engineCc:2493,engine:'2.5L 2AR-FE Dual VVT-i',fuelType:'Petrol',exteriorColor:'Pearl White',interiorColor:'Black Perforated Leather',chassisCode:'AGH30W',auctionGrade:'4.5',interiorGrade:'A',specialBadges:['SC PACKAGE'],features:['Twin Moonroof / Sunroof','Pilot Executive Power Ottoman Seats','3-Eye LED Sequential Headlamps','Digital Inner Mirror (DIM)','Power Sliding Doors & Power Boot','JBL / Display Audio with Apple CarPlay','Ventilated & Heated Front + Rear Seats','360° Surround View Camera','Toyota Safety Sense (TSS)']},
 {id:'vellfire-z',label:'Toyota Vellfire 2.5 Z Premier',make:'Toyota',model:'Vellfire',variant:'2.4 Turbo Z Premier (40-Series)',manufactureYear:2023,transmission:'Auto',body:'MPV',engineCc:2393,engine:'2.4L T24A-FTS Turbo',fuelType:'Petrol',exteriorColor:'Precious Metal / Black',interiorColor:'Sunset Brown / Black Nappa Leather',chassisCode:'TAHA40W',auctionGrade:'5',interiorGrade:'A',specialBadges:['Z PREMIER','LOW KM'],features:['Left & Right Independent Moonroof','Executive Power Ottoman Captain Seats','14-inch HD Infotainment + Rear Entertainment','Head-Up Display (HUD)','360° Panoramic View Monitor','Digital Inner Mirror','Power Side Sunshades & Ambient Lighting','Toyota Safety Sense 3.0']},
 {id:'stepwgn-rp8',label:'Honda Stepwgn Spada RP8',make:'Honda',model:'Stepwgn',variant:'1.5 VTEC Turbo Spada Premium Line',manufactureYear:2022,transmission:'Auto',body:'MPV',engineCc:1496,engine:'1.5L VTEC Turbo',fuelType:'Petrol',exteriorColor:'Platinum White Pearl',interiorColor:'Black Prime Smooth Leather & Suede',chassisCode:'RP8',auctionGrade:'4.5',interiorGrade:'A',specialBadges:['RS'],features:['2nd Row Captain Seats with Ottoman','3rd Row Magic Fold-Flat Seats','Dual Power Sliding Doors + Power Tailgate','11.4-inch Honda CONNECT Display','Multi-View 360° Camera System','Honda SENSING Full Suite','Tri-Zone Climate Control']},
 {id:'mx5-rf',label:'Mazda MX-5 RF 2.0',make:'Mazda',model:'MX-5',variant:'2.0 RF Retractable Fastback RS',manufactureYear:2021,transmission:'Auto',body:'Convertible',engineCc:1998,engine:'2.0L SkyActiv-G',fuelType:'Petrol',exteriorColor:'Soul Red Crystal',interiorColor:'Black / Auburn Nappa Leather',chassisCode:'NDERC',auctionGrade:'4.5',interiorGrade:'A',specialBadges:['RF','RS'],features:['Power Retractable Hardtop Roof','Bose 9-Speaker Headrest Audio System','Recaro / Heated Leather Sport Seats','17-inch BBS / Dark Gunmetal Wheels','Apple CarPlay & Blind Spot Monitoring','Smart Keyless Entry & Push Start']},
 {id:'gr-yaris',label:'Toyota GR Yaris RZ High Perf',make:'Toyota',model:'GR Yaris',variant:'1.6 Turbo RZ High Performance 4WD',manufactureYear:2022,transmission:'Manual',body:'Hatchback',engineCc:1618,engine:'1.6L G16E-GTS Turbo GR-FOUR',fuelType:'Petrol',exteriorColor:'Platinum White Pearl',interiorColor:'Black GR Ultrasuede Sport Seats',chassisCode:'GXPA16',auctionGrade:'4.5',interiorGrade:'A',specialBadges:['RZ','LOW KM'],features:['GR-FOUR Configurable AWD System','Torsen Limited-Slip Differentials (Front & Rear)','18-inch BBS Forged Alloy Wheels','Carbon Fibre Roof Panel','JBL 8-Speaker Sound System','Head-Up Display (HUD)']},
 {id:'a45s-amg',label:'Mercedes-AMG A45 S 4MATIC+',make:'Mercedes-Benz',model:'A45 S AMG',variant:'2.0 4MATIC+ Plus',manufactureYear:2021,transmission:'Auto',body:'Hatchback',engineCc:1991,engine:'2.0L M139 Handcrafted Turbo (421 HP)',fuelType:'Petrol',exteriorColor:'Mountain Grey Magno',interiorColor:'Black Artico / Dinamica Microfibre with Yellow Stitching',chassisCode:'W177',auctionGrade:'4.5',interiorGrade:'A',specialBadges:['AMG'],features:['AMG Performance Bucket Seats','AMG Aerodynamics Package','Burmester Surround Sound System','Panoramic Sliding Sunroof','Head-Up Display (HUD) & MBUX Dual Widescreen','360° Surround Camera','AMG Ride Control Adaptive Damping']},
 {id:'audi-s5',label:'Audi S5 Sportback 3.0 TFSI',make:'Audi',model:'S5',variant:'3.0 TFSI Quattro Sportback',manufactureYear:2022,transmission:'Auto',body:'Coupe',engineCc:2995,engine:'3.0L V6 TFSI Turbo Quattro',fuelType:'Petrol',exteriorColor:'Daytona Grey Pearl',interiorColor:'Magma Red / Black Fine Nappa Leather',chassisCode:'F5',auctionGrade:'4.5',interiorGrade:'A',specialBadges:['S LINE'],features:['Bang & Olufsen 3D Premium Sound System','Quattro Permanent All-Wheel Drive','S Super Sport Diamond-Quilted Seats with Massage','Matrix LED Headlights with Dynamic Indicators','Audi Virtual Cockpit Plus','360° Area View Camera','Carbon Atlas Interior Inlays']},
 {id:'lexus-rx350',label:'Lexus RX350 F Sport',make:'Lexus',model:'RX350',variant:'2.4 Turbo F Sport AWD',manufactureYear:2023,transmission:'Auto',body:'SUV',engineCc:2393,engine:'2.4L T24A-FTS Turbo',fuelType:'Petrol',exteriorColor:'White Nova Glass Flake',interiorColor:'Dark Rose / Black F Sport Leather',chassisCode:'TALA15',auctionGrade:'5',interiorGrade:'A',specialBadges:['F SPORT','LOW KM'],features:['Panoramic Glass Roof','Mark Levinson / Premium Surround Sound','14-inch Tazuna Touchscreen Display','Head-Up Display (HUD) & Digital Inner Mirror','F Sport Adaptive Variable Suspension (AVS)','360° Panoramic View Monitor','Lexus Safety System+ 3.0']}
];
const QUICK_FEATURES=[
 'Sunroof / Panoramic Roof',
 '360° Surround Camera',
 'Apple CarPlay & Android Auto',
 'Head-Up Display (HUD)',
 'Pilot / Ottoman Captain Seats',
 'Power Boot / Hands-Free Tailgate',
 'Blind Spot Monitor (BSM)',
 'Adaptive Cruise Control (ACC)',
 'Digital Inner Mirror (DIM)',
 'Bose / JBL / Burmester Premium Audio',
 'Electric Memory Leather Seats',
 'LED Matrix Sequential Headlamps',
 'Keyless Entry & Push Start',
 'Ventilated & Heated Seats'
];
function generateUniqueStockId(makeStr=''){
 const prefix=(makeStr||'DRS').replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase()||'DRS';
 const existing=new Set((doc?.vehicles||[]).map(v=>String(v.stockId||'').toUpperCase()));
 for(let n=101;n<999;n++){
  const candidate=`${prefix}-${n}`;
  if(!existing.has(candidate))return candidate;
 }
 return `${prefix}-${Math.floor(1000+Math.random()*9000)}`;
}
function generateAutoCopy(v){const title=[v.manufactureYear||v.year||'',v.make,v.model,v.variant].filter(Boolean).join(' ');const mileage=v.mileageKm==null?'':Number(v.mileageKm).toLocaleString('en-MY')+' km';return {conditionNotes:'Ask Danny to review the original report and vehicle condition before purchase.',description:[title,mileage,v.exteriorColor||'',v.transmission||''].filter(Boolean).join(' · ')+'. Contact Danny to confirm availability, specifications and a viewing.'};}

function field(name,key,type='text',options,required=false,extraAction=''){
 const value=editing[key];
 const guide=FIELD_GUIDES[key]||{};
 const ph=guide.placeholder?`placeholder="${esc(guide.placeholder)}"`:'';
 return `<label class="field"><span class="field-label-row"><span>${name}${required?' <span aria-hidden="true">*</span>':''}</span>${extraAction}</span>${type==='select'?`<select name="${key}" ${required?'required':''}>${options.map(o=>`<option value="${esc(o)}" ${String(value)===String(o)?'selected':''}>${esc(key==='status'?statusName(o):o||'Not specified')}</option>`).join('')}</select>`:type==='textarea'?`<textarea name="${key}" rows="3" ${ph}>${esc(value)}</textarea>`:`<input name="${key}" type="${type}" value="${esc(value)}" ${ph} ${type==='number'?'min="0" step="1"':''} ${required?'required':''} ${key==='stockId'?'pattern="[A-Za-z0-9_-]+" maxlength="80"':''}>`}${guide.hint?`<small class="field-hint">${esc(guide.hint)}</small>`:''}<small class="field-error" data-error="${key}"></small></label>`;
}
function buildHookMarkup(){
 const total=doc.vehicles.length;
 if(!total){
  return `<div class="wb-hook-bar is-cold"><div class="wb-hook-copy"><span class="wb-hook-eyebrow">DAY 1 · COLD START</span><strong>Currently 0 vehicles in stock → Click “+ Add vehicle” to create your first listing or restore a JSON backup</strong></div><div class="wb-hook-actions"><button type="button" class="button small" data-action="new">${icon('plus')} Add first vehicle</button><button type="button" class="button small quiet" data-action="go-backup">Restore backup</button></div></div>`;
 }
 const avail=doc.vehicles.filter(v=>v.status==='available').length;
 const booked=doc.vehicles.filter(v=>v.status==='reserved').length;
 const missingPhoto=doc.vehicles.filter(v=>v.status==='available'&&!v.gallery.length).length;
 const drafts=doc.vehicles.filter(v=>v.status==='draft').length;
 const exampleGrades=doc.vehicles.filter(v=>v.status==='available'&&v.conditionExample).length;
 let headline,ctaLabel='',ctaAction='';
 if(missingPhoto>0){
  headline=`Available ${avail} · Booked ${booked} · ${missingPhoto} available car${missingPhoto>1?'s':''} missing cover photo → Add photos first`;
  ctaLabel='Show missing photos';ctaAction='filter-missing-photo';
 }else if(drafts>0){
  headline=`Available ${avail} · Booked ${booked} · ${drafts} draft vehicle${drafts>1?'s':''} pending → Complete & set Available when ready`;
  ctaLabel='Review drafts';ctaAction='filter-draft';
 }else if(exampleGrades>0){
  headline=`Available ${avail} · Booked ${booked} · ${exampleGrades} car${exampleGrades>1?'s':''} using example report/grade → Replace with verified sheet when ready`;
  ctaLabel='Review example grades';ctaAction='filter-example-grade';
 }else{
  headline=`Available ${avail} · Booked ${booked} · All available stock have cover photos → Ready to preview or export GitHub update`;
  ctaLabel='Export GitHub update ↓';ctaAction='export';
 }
 return `<div class="wb-hook-bar"><div class="wb-hook-copy"><span class="wb-hook-eyebrow">LIVE STOCK PULSE</span><strong>${esc(headline)}</strong></div>${ctaAction?`<div class="wb-hook-actions"><button type="button" class="button small quiet" data-action="${ctaAction}">${esc(ctaLabel)}</button></div>`:''}</div>`;
}
function getFilteredInventory(){
 const filtered=doc.vehicles.filter(v=>{
  if(issueFilter==='missing-photo'&&!(v.status==='available'&&!v.gallery.length))return false;
  if(issueFilter==='example-grade'&&!(v.status==='available'&&v.conditionExample))return false;
  if(filter==='all'){if(v.status==='archived')return false;}
  else if(v.status!==filter)return false;
  if(make&&v.make!==make)return false;
  if(year&&String(v.year)!==String(year))return false;
  return [v.stockId,v.make,v.model,v.variant,...(v.specialBadges||[])].join(' ').toLowerCase().includes(query.toLowerCase());
 });
 filtered.sort((a,b)=>sort==='price-up'?(a.priceRm??Infinity)-(b.priceRm??Infinity):sort==='price-down'?(b.priceRm??-1)-(a.priceRm??-1):sort==='mileage'?(a.mileageKm??Infinity)-(b.mileageKm??Infinity):(b.year||0)-(a.year||0));
 return filtered;
}
function inventoryRowsMarkup(filtered){
 const rows=filtered.map(v=>{const sp=vehicleSpecialBadges(v,doc.homepage),cSrc=staticWbSrc(v.coverImageUrl);return `<div class="wb-swipe-host" data-swipe-host><article class="wb-row" data-id="${esc(v.id)}"><label class="row-check"><input data-select="${esc(v.id)}" type="checkbox" ${selection.has(v.id)?'checked':''} aria-label="Select ${esc(v.stockId)}"></label><button type="button" class="wb-vehicle" data-edit="${esc(v.id)}">${v.coverImageUrl?`<img ${cSrc?`src="${esc(cSrc)}" `:''}data-source="${esc(v.coverImageUrl)}" alt="${esc(v.make+' '+v.model)}" loading="lazy" decoding="async">`:`<span class="wb-photo-placeholder">${icon('photo')}</span>`}<span><strong>${v.year||''} ${esc(v.make)} ${esc(v.model)}</strong><small>${esc(v.variant||v.body)} · ${esc(v.transmission)}${v.auctionGrade?` · Grade ${esc(v.auctionGrade)}${esc(v.interiorGrade||'')}`:''}</small><code>${esc(v.stockId)}</code></span></button><div class="row-status-group"><div class="quick-status-pills" role="group" aria-label="Quick status for ${esc(v.stockId)}">${[['available','Available'],['reserved','Booked'],['sold','Sold']].map(([st,lbl])=>`<button type="button" class="quick-status-btn ${v.status===st?'is-active '+st:''}" data-quick-status="${esc(v.id)}" data-status-val="${st}">${lbl}</button>`).join('')}</div><label class="row-status"><span class="sr-only">Status for ${esc(v.stockId)}</span><select class="status-pill ${v.status}" data-status="${esc(v.id)}">${STATUSES.map(s=>`<option value="${s}" ${v.status===s?'selected':''}>${statusName(s)}</option>`).join('')}</select></label>${sp.length?`<div class="wb-badge-chips">${sp.map(b=>`<span class="wb-mini-badge">${esc(b)}</span>`).join('')}</div>`:''}</div><div class="row-price"><label class="quick-price-field" aria-label="Price RM for ${esc(v.stockId)}"><span class="quick-price-prefix">RM</span><input type="number" min="0" step="1000" class="quick-price-input" data-quick-price="${esc(v.id)}" value="${v.priceRm??''}" placeholder="Enquire"></label><small>${esc(v.location||'Glenmarie')}</small></div><button type="button" class="photo-count" data-photos="${esc(v.id)}">${icon('photo')} ${v.gallery.length}</button><div class="row-actions"><button type="button" data-edit="${esc(v.id)}">Edit</button><details><summary aria-label="More actions for ${esc(v.stockId)}">•••</summary><div class="row-menu"><button type="button" data-fb-post="${esc(v.id)}">Facebook Ad &amp; Live Link</button><button type="button" data-duplicate="${esc(v.id)}">Duplicate as draft</button><div class="archive-fuse-mount" data-archive-mount="${esc(v.id)}"></div><button type="button" data-delete="${esc(v.id)}" class="danger-text">Delete</button></div></details></div></article></div>`;}).join('')||`<div class="empty-state"><h3>${doc.vehicles.length?'No matching vehicles':'No vehicles in inventory yet'}</h3><p>${doc.vehicles.length?'Try another search or clear the active filter to see your collection.':'Add your first vehicle or restore a JSON backup from Website Settings.'}</p><button type="button" class="button quiet" data-action="${doc.vehicles.length?'reset-filters':'new'}">${doc.vehicles.length?'Reset filters':'+ Add first vehicle'}</button></div>`;
 return `<div class="wb-table-head"><label><input type="checkbox" id="selectAll" ${filtered.length&&filtered.every(v=>selection.has(v.id))?'checked':''} aria-label="Select all shown vehicles"></label><span>VEHICLE / STOCK ID</span><span>STATUS &amp; QUICK SWITCH</span><span>PRICE (RM) / LOCATION</span><span>PHOTOS</span><span>ACTIONS</span></div>${rows}`;
}
function inventory(){
 const totals=Object.fromEntries(STATUSES.map(s=>[s,doc.vehicles.filter(v=>v.status===s).length]));
 const missingPhotoCars=doc.vehicles.filter(v=>v.status==='available'&&!v.gallery.length);
 const draftCars=doc.vehicles.filter(v=>v.status==='draft');
 const exampleCars=doc.vehicles.filter(v=>v.status==='available'&&v.conditionExample);
 const years=[...new Set(doc.vehicles.map(v=>v.year).filter(Boolean))].sort((a,b)=>b-a);
 const filtered=getFilteredInventory();
 const hasAttention=missingPhotoCars.length>0||draftCars.length>0||exampleCars.length>0;
 return `${buildHookMarkup()}
 <section class="wb-kpis wb-kpis-4" aria-label="Filter by primary stock status">${PRIMARY_KPIS.map(s=>`<button type="button" data-status-filter="${s}" aria-pressed="${filter===s}"><span>${statusName(s)}</span><strong>${totals[s]||0}</strong></button>`).join('')}</section>
 <section class="wb-panel"><div class="wb-section-head"><div><h2>Your vehicles <span class="count" id="inventoryResultCount">${filtered.length}</span></h2><p>Update a status inline, generate tracked Facebook Ad links, or open a car to edit its photos and specs.</p></div><div class="wb-head-actions">${filter!=='all'||issueFilter||query||make||year?`<button type="button" class="button quiet" data-action="reset-filters">Show all (${doc.vehicles.filter(v=>v.status!=='archived').length})</button>`:''}<button type="button" class="button quiet" data-owner-nav="ads">${icon('share')} FB Ads Sync</button><button type="button" class="button" data-action="new">${icon('plus')} Add vehicle</button></div></div>
 ${hasAttention?`<div class="stock-attention-bar" role="region" aria-label="Stock attention">
  <span class="attention-label">Stock Attention:</span>
  <div class="attention-chips">
   ${missingPhotoCars.length?`<button type="button" class="attention-chip is-warn ${issueFilter==='missing-photo'?'is-active':''}" data-action="filter-missing-photo">${missingPhotoCars.length} available missing cover photo</button>`:''}
   ${draftCars.length?`<button type="button" class="attention-chip ${filter==='draft'?'is-active':''}" data-action="filter-draft">${draftCars.length} unpublished draft${draftCars.length>1?'s':''}</button>`:''}
   ${exampleCars.length?`<button type="button" class="attention-chip ${issueFilter==='example-grade'?'is-active':''}" data-action="filter-example-grade">${exampleCars.length} using example grade/report</button>`:''}
   ${issueFilter||filter!=='all'?`<button type="button" class="text-button" data-action="reset-filters">Clear filter</button>`:''}
  </div>
 </div>`:''}
 <div class="wb-toolbar ${moreFilters?'expanded':''}"><label class="search-field">${icon('search')}<input id="stockSearch" type="search" placeholder="Search stock ID, make, model, RS / RF…" value="${esc(query)}" aria-label="Search inventory"></label><label class="compact-field"><span>Make</span><select id="makeFilter" data-choice-presentation="select"><option value="">All makes</option>${[...new Set(doc.vehicles.map(v=>v.make).filter(Boolean))].sort().map(v=>`<option ${make===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label class="compact-field"><span>Sort</span><select id="stockSort" data-choice-presentation="select">${[['price-up','Price: low to high'],['price-down','Price: high to low'],['mileage','Lowest mileage'],['newest','Newest year']].map(([v,t])=>`<option value="${v}" ${sort===v?'selected':''}>${t}</option>`).join('')}</select></label><button type="button" class="button quiet" data-action="toggle-filters" aria-expanded="${moreFilters}">More Filters ${moreFilters?'▴':'▾'}</button><button type="button" class="button quiet view-toggle" data-action="toggle-view">${cards?'Table view':'Card view'}</button></div>
 ${moreFilters?`<div class="wb-more-filters"><label class="compact-field"><span>All Statuses (incl. Archived / Unavailable)</span><select id="statusSelectFilter"><option value="all" ${filter==='all'?'selected':''}>All active (excl. Archived)</option>${STATUSES.map(s=>`<option value="${s}" ${filter===s?'selected':''}>${statusName(s)} (${totals[s]||0})</option>`).join('')}</select></label><label class="compact-field"><span>Year</span><select id="yearFilter"><option value="">All years</option>${years.map(y=>`<option value="${y}" ${String(year)===String(y)?'selected':''}>${y}</option>`).join('')}</select></label><label class="compact-field"><span>Stock Check Filter</span><select id="issueSelectFilter"><option value="" ${!issueFilter?'selected':''}>All vehicles</option><option value="missing-photo" ${issueFilter==='missing-photo'?'selected':''}>Missing cover photo (${missingPhotoCars.length})</option><option value="example-grade" ${issueFilter==='example-grade'?'selected':''}>Using example grade/report (${exampleCars.length})</option></select></label><button type="button" class="button quiet" data-action="reset-filters">Reset all filters</button></div>`:''}
 <div id="inventoryBulkMount">${selection.size?`<div class="bulk-bar"><strong>${selection.size} selected</strong><label>Change status <select id="bulkStatus"><option value="">Choose…</option>${STATUSES.map(s=>`<option value="${s}">${statusName(s)}</option>`).join('')}</select></label><button type="button" class="text-button" data-action="bulk-clear">Clear</button></div>`:''}</div>
 <div class="wb-inventory ${cards?'card-layout':''}" id="inventoryRowsMount">${inventoryRowsMarkup(filtered)}</div></section>`;
}
let ownerReportsOpen=false;
function updateListingReadiness(form){
 const fields=form.elements;
 const status=fields.namedItem('status').value;
 const missing=[];
 if(!fields.namedItem('make').value.trim())missing.push('make');
 if(!fields.namedItem('model').value.trim())missing.push('model');
 if(['draft','available','reserved','sold'].includes(status)&&!editing.gallery.some(photo=>photo.url&&photo.visible!==false&&!photo.video))missing.push('a cover photo');
 $('#editorReadiness').textContent=missing.length?'Before publishing, add '+missing.join(', ')+'.':'You can preview or publish this listing.';
}
function editor(){
 const activeTags=new Set((editing.specialBadges||[]).map(t=>String(t).toUpperCase()));
 const currentFeatures=new Set((editing.features||[]).map(f=>f.trim()));
 return `<form id="vehicleForm" class="vehicle-form owner-listing-form" novalidate><div class="editor-heading"><div><h2>${esc([editing.manufactureYear,editing.make,editing.model].filter(Boolean).join(' ')||(editing.stockId?'Untitled draft':'Add your next vehicle'))}</h2><p>Enter the basics first. Add more details when you have them.</p></div><div class="actions"><button type="button" class="button quiet" data-action="facebook-post">Generate Facebook post</button><button type="button" class="button quiet" data-action="back">← Back to inventory</button></div></div>
 <nav class="listing-jump" aria-label="Listing sections">
  <button type="button" data-editor-jump="listingBasics">Listing basics</button>
  <button type="button" data-editor-jump="photosSection">Photos</button>
  <button type="button" data-editor-jump="listingSpecs">Engine, equipment &amp; warranty</button>
 </nav>
 <section class="wb-panel form-section" id="listingBasics" tabindex="-1">
  <div class="form-section-title"><span>01</span><div><h3>Listing basics</h3><p>Enter the make and model before publishing. Leave the price blank to show “Enquire”.</p></div></div>
  <div class="form-grid">${field("Make","make","text",null,true)}${field("Model","model","text",null,true)}${field("Variant / trim","variant")}${field("Year made","manufactureYear","number")}${field("Asking price (RM)","priceRm","number")}${field("Mileage (km)","mileageKm","number")}${field("Auction grade","auctionGrade","select",GRADES)}${field("Status","status","select",STATUSES,true)}${field("Showroom location","location")}</div>
  <details class="listing-extra"><summary>Model shortcuts</summary><div class="wb-preset-chips">${MODEL_PRESETS.map(p=>`<button type="button" class="wb-preset-chip" data-preset="${esc(p.id)}">+ ${esc(p.label)}</button>`).join('')}</div></details>
 </section>
 <section class="wb-panel form-section" id="photosSection" tabindex="-1"><div class="form-section-title"><span>02</span><div><h3>Photos</h3><p>New photos show in full. Use Set cover to choose the photo buyers see first.</p></div><span class="count">${editing.gallery.length} photos</span></div><label class="upload-zone" id="photoDrop">${icon('photo')}<strong>Add photos</strong><span>Automatically resized · JPG, PNG or WebP · up to 25 MB each</span><input id="photoFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>${editing.gallery.some(photo=>photo.framing!=='full')?'<button type="button" class="button quiet photo-fit-all" data-action="fit-gallery">Show all photos in full</button>':''}<div id="uploadProgress" aria-live="polite"></div><p id="photoUploadFeedback" role="status" hidden></p><div class="photo-editor-grid">${editing.gallery.map((m,i)=>{const mSrc=staticWbSrc(m.url),activeCover=resolveCoverPhoto(editing.gallery,editing.coverPhotoId,editing.coverImageUrl),isCover=Boolean(m.url&&!m.video&&m.visible!==false&&(activeCover.id&&m.id?String(m.id)===activeCover.id:sameMediaUrl(m.url,activeCover.url)));return `<article class="photo-tile"><div><img ${mSrc?`src="${esc(mSrc)}" `:''}data-source="${esc(m.url)}" alt="Photo ${i+1}" loading="lazy" decoding="async">${isCover?'<span class="cover-label">Cover photo</span>':`<span class="cover-label" style="background:#080b10cc;color:#f8fafc">${i+1}/${editing.gallery.length}</span>`}</div><div class="photo-actions"><button type="button" data-cover="${i}" ${isCover?'disabled':''}>${isCover?'Current cover':'Set cover'}</button><button type="button" class="photo-tile-crop-btn" data-open-crop-studio="${i}">Adjust crop</button></div><details class="photo-options"><summary>Photo options</summary><label class="photo-category-field">Photo category<select data-choice-presentation="select" data-media-category="${i}">${[['exterior','Exterior'],['interior','Interior'],['engine','Engine'],['details','Details']].map(([key,name])=>`<option value="${name}" ${photoCategory(m.category)===key?'selected':''}>${name}</option>`).join('')}</select></label><div class="photo-actions"><button type="button" data-move="${i}" data-step="-1" ${i===0?'disabled':''} aria-label="Move photo ${i+1} left">←</button><button type="button" data-move="${i}" data-step="1" ${i===editing.gallery.length-1?'disabled':''} aria-label="Move photo ${i+1} right">→</button><label class="replace-photo">Replace<input type="file" accept="image/jpeg,image/png,image/webp" data-replace="${i}"></label><button type="button" data-remove="${i}" class="danger-text">Remove</button></div></details></article>`;}).join('')}</div></section>
 <section class="wb-panel form-section" id="listingSpecs" tabindex="-1">
  <div class="form-section-title"><span>03</span><div><h3>Engine, equipment &amp; warranty</h3><p>Add the details you can confirm. All fields here are optional.</p></div></div>
  ${listingImportMarkup()}
  <div class="listing-spec-group"><h4>Engine &amp; transmission</h4><div class="form-grid">${field("Engine (e.g. 2.4L Turbo)","engine")}${field("Engine size (cc, e.g. 2393)","engineCc","number")}${field("Transmission","transmission")}${field("Fuel type","fuelType","select",["","Petrol","Diesel","Hybrid","Electric"])}</div></div>
  <div class="listing-spec-group"><div class="field"><span class="field-label-row"><span>Equipment</span></span><div class="wb-feature-chips">${QUICK_FEATURES.map(f=>`<button type="button" class="wb-feature-chip ${currentFeatures.has(f)?'is-active':''}" data-toggle-feature="${esc(f)}">${currentFeatures.has(f)?'✓ ':'+ '}${esc(f)}</button>`).join('')}</div><textarea name="features" rows="5" placeholder="e.g.&#10;Sunroof / Panoramic Roof&#10;360° Surround Camera&#10;Apple CarPlay &amp; Android Auto">${esc(editing.features.join('\n'))}</textarea><small class="field-hint">Choose common equipment, or type your own, one item per line.</small></div></div>
  <div class="listing-spec-group"><div class="form-grid">${field('Warranty','warrantyInfo','text',null,false,`<span class="field-quick-group"><button type="button" class="field-quick-btn" data-warranty-preset="Up to 5-Year Warranty (Engine, Gearbox, ECU &amp; Steering Rack)">5-Yr</button><button type="button" class="field-quick-btn" data-warranty-preset="Up to 7-Year / Unlimited Mileage Warranty Available">7-Yr</button></span>`)}</div></div>
  <details class="listing-extra"><summary>More vehicle details</summary>
   <div class="form-grid">${field("Stock ID","stockId")}${field("Interior grade","interiorGrade","select",INTERIORS)}${field("Exterior colour","exteriorColor")}${field("Interior colour","interiorColor")}${field("Auction house","auctionHouse")}${field("Registration year","registrationYear","number")}${field("Chassis model code","chassisCode")}${field("Chassis / frame number","chassisNumber")}${field("Body type","body","select",["","MPV","SUV","Sedan","Wagon","Coupe","Hatchback","Convertible","Pickup"])}${field("Condition","conditionType","select",["Recond","Pre-owned","Consignment"])}</div>
   <div class="form-grid wide"><label class="field">Other specs<textarea name="extraSpecifications" rows="6" placeholder="Drive: AWD&#10;Camera: 360° camera">${esc(extraSpecificationText(editing))}</textarea><small class="field-hint">One per line, e.g. Drive: AWD. Use Equipment for items like a sunroof.</small></label>${field('Condition notes','conditionNotes','textarea',null,false,`<button type="button" class="field-quick-btn" data-action="auto-copy">✨ Auto-Write</button>`)}${field('Description','description','textarea',null,false,`<button type="button" class="field-quick-btn" data-action="auto-copy">✨ Auto-Write</button>`)}<div class="field-stack"><label class="field">Danny's TikTok explanation<input name="presenterUrl" type="url" value="${esc(editing.presenter?.url||'')}" placeholder="https://www.tiktok.com/@dannyongg/video/…"><small class="field-hint">Optional — embeds Danny's TikTok walkthrough video on the car detail page.</small></label><label class="field" style="margin-top:14px">Facebook video fallback<input name="presenterFacebook" type="url" value="${esc(editing.presenter?.facebook||'')}" placeholder="https://www.facebook.com/reel/…"><small class="field-hint">Optional Facebook Reel link shown alongside TikTok.</small></label></div></div>
   <div class="badge-picker-block"><div class="badge-picker-head"><strong>Optional Trim &amp; Highlight Tags</strong><small>Stored with the vehicle for search &amp; detail view.</small></div><div class="badge-tag-grid">${SPECIAL_TAGS.map(tag=>`<label class="badge-tag-option"><input type="checkbox" name="specialBadgeTag" value="${esc(tag)}" ${activeTags.has(tag)||(tag==='LOW KM'&&editing.lowKm)?'checked':''}><span>${esc(tag)}</span></label>`).join('')}</div><div class="form-grid" style="margin-top:12px">${field('Custom badge label (optional, e.g. MUGEN / EDITION 1)','badgeLabel')}<label class="check-field" style="align-self:end"><input type="checkbox" name="lowKm" ${editing.lowKm||(editing.mileageKm!=null&&editing.mileageKm<=25000)?'checked':''}> Highlight as Low Mileage (LOW KM)</label></div></div><label class="check-field"><input type="checkbox" name="conditionExample" ${editing.conditionExample?'checked':''}> Show example grade &amp; demonstration report notice</label><label class="check-field"><input type="checkbox" name="gradeVerified" ${editing.gradeVerified?'checked':''}> Auction grade checked against the original report</label><label class="check-field"><input type="checkbox" name="isFeatured" ${editing.isFeatured?'checked':''}> Feature on the homepage</label>
  </details>
 </section>
 <div class="editor-save"><div class="editor-save-status"><small id="editorReadiness"></small><span id="editorError" role="alert"></span></div><div><button type="button" class="button quiet" data-action="preview-card">Preview vehicle</button><button type="button" class="button quiet" data-action="save-draft">Save as draft</button><button type="submit" class="button" id="saveVehicle">Publish vehicle ${icon('check')}</button></div></div></form>`;
}
function deliveriesMarkup(){
 const stories=doc.stories||[];
 const pubCount=stories.filter(s=>s.published).length;
 const vidCount=stories.filter(s=>s.videoUrl).length;
 return `<div class="wb-section-head" style="padding:0 0 18px">
   <div>
    <p class="eyebrow">RECENT DELIVERIES · PHOTOS &amp; VIDEOS (${pubCount} SHOWN · ${vidCount} VIDEO)</p>
    <h3>Handover moments &amp; customer stories <span class="count">${stories.length}</span></h3>
    <p>Upload handover photos or attach a TikTok / Reel / MP4 link. Toggle “Show on website” to display or hide any item on the homepage.</p>
   </div>
   <button type="button" class="button" data-action="add-story">${icon('plus')} Add photo / video</button>
  </div>
  <div class="story-workbench-grid" style="padding:0">
   ${stories.map((s,idx)=>{const sSrc=staticWbSrc(s.image);return `<details class="wb-story-card ${s.published?'is-published':''}" data-story-id="${esc(s.id)}" data-story-idx="${idx}"><summary class="delivery-summary"><span class="wb-drag-handle" title="Drag to reorder delivery" aria-hidden="true">⋮⋮</span><img ${sSrc?`src="${esc(sSrc)}"`:''} data-source="${esc(s.image)}" alt=""><span><strong>${esc(s.title||'New handover')}</strong><small>#${idx+1} · ${s.published?'Shown after publication':'Hidden'} · ${s.videoUrl?'Photo + video':'Photo'}</small></span><span class="delivery-edit">Edit ↓</span></summary>
    <div class="wb-story-media">
     ${s.image?`<img ${sSrc?`src="${esc(sSrc)}" `:''}data-source="${esc(s.image)}" alt="${esc(s.title)}" loading="lazy" decoding="async">`:`<div class="wb-photo-placeholder">${icon('photo')}</div>`}
     <span class="wb-story-badge ${s.videoUrl?'is-video':''}">${s.videoUrl?'VIDEO + PHOTO':'PHOTO'}</span>
     <label class="wb-story-upload button quiet">${icon('photo')} ${s.image?'Change cover photo':'Upload photo'}<input type="file" accept="image/jpeg,image/png,image/webp" data-story-photo="${esc(s.id)}" hidden></label>
    </div>
    <div class="wb-story-body">
     <div class="form-grid">
      <label class="field">Title (e.g. Porsche 911 Handover)<input type="text" data-story-input="title" data-story-id="${esc(s.id)}" value="${esc(s.title)}" placeholder="e.g. Honda Civic Type R FL5 Handover"></label>
      <label class="field">Location / Tag (optional)<input type="text" data-story-input="date" data-story-id="${esc(s.id)}" value="${esc(s.date||'')}" placeholder="Glenmarie · Handover"></label>
     </div>
     <label class="field"><span class="field-label-row"><span>Short caption</span><button type="button" class="field-quick-btn" data-story-autofill="${esc(s.id)}">✨ Auto-Fill Caption</button></span><input type="text" data-story-input="caption" data-story-id="${esc(s.id)}" value="${esc(s.caption)}" placeholder="e.g. Handed over in Glenmarie after full inspection and detailing."></label>
     <label class="field">Video URL (optional — TikTok, Facebook Reel, or .mp4)<input type="url" data-story-input="videoUrl" data-story-id="${esc(s.id)}" value="${esc(s.videoUrl||'')}" placeholder="https://www.tiktok.com/@dannyongg/video/..."></label>
     <div class="owner-item-save"><button type="button" class="button" data-live-story="${esc(s.id)}">Save and go live</button><small>Only this handover is published.</small></div>
     <div class="wb-story-footer">
      <label class="check-field"><input type="checkbox" data-story-publish="${esc(s.id)}" ${s.published?'checked':''}> <strong>Show on website</strong></label>
      <div class="wb-story-actions">
       <button type="button" class="button quiet" data-story-move="${idx}" data-step="-1" ${idx===0?'disabled':''} aria-label="Move earlier">←</button>
       <button type="button" class="button quiet" data-story-move="${idx}" data-step="1" ${idx===stories.length-1?'disabled':''} aria-label="Move later">→</button>
       <button type="button" class="text-button danger-text" data-story-delete="${esc(s.id)}">Delete</button>
      </div>
     </div>
    </div>
   </details>`;}).join('')||'<div class="empty-state"><h3>No delivery moments yet</h3><p>Add your first customer handover photo or video above.</p></div>'}
  </div>`;
}
function deliveriesView(){
 return `<section class="wb-panel" style="padding:23px">${deliveriesMarkup()}</section>`;
}
function servicesMarkup(){
 const pkgs=doc.tintPackages||[];
 const xpel=pkgs.filter(p=>p.brand==='XPEL');
 const threeM=pkgs.filter(p=>p.brand==='3M');
 const renderPkgCard=p=>{
  const isXpel=p.brand==='XPEL';
  const cats=isXpel?['Standard','Large','SUV','MPV']:['Standard','SUV','MPV'];
  const imgSrc=staticWbSrc('/'+String(p.image||'').replace(/^\//,''));
  return `<article class="wb-tint-card ${p.published!==false?'is-published':''}" data-tint-id="${esc(p.id)}">
   <div class="wb-tint-head">
    <div class="wb-tint-brand-group">
     <span class="wb-tint-brand-pill ${isXpel?'is-xpel':'is-3m'}">${esc(p.brand)}</span>
     <input type="text" class="wb-tint-name-input" data-tint-field="name" data-tint-id="${esc(p.id)}" value="${esc(p.name)}" aria-label="Package name">
    </div>
    <label class="check-field"><input type="checkbox" data-tint-publish="${esc(p.id)}" ${p.published!==false?'checked':''}> <strong>Active</strong></label>
   </div>
   <div class="wb-tint-prices">
    ${cats.map(cat=>`<label class="field"><span>${cat} (RM)</span><input type="number" min="0" step="50" data-tint-price="${cat}" data-tint-id="${esc(p.id)}" value="${esc(p.prices?.[cat]??'')}"></label>`).join('')}
   </div>
   ${!isXpel?`<div class="wb-tint-specs-grid">
    <label class="field"><span>Film Options / Code</span><input type="text" data-tint-field="code" data-tint-id="${esc(p.id)}" value="${esc(p.code||'')}"></label>
    <label class="field"><span>Warranty</span><input type="text" data-tint-field="warranty" data-tint-id="${esc(p.id)}" value="${esc(p.warranty||'5 YEARS')}"></label>
    <label class="field"><span>VLT</span><input type="text" data-tint-field="vlt" data-tint-id="${esc(p.id)}" value="${esc(p.vlt||'')}"></label>
    <label class="field"><span>IRR</span><input type="text" data-tint-field="irr" data-tint-id="${esc(p.id)}" value="${esc(p.irr||'')}"></label>
    <label class="field"><span>TSER</span><input type="text" data-tint-field="tser" data-tint-id="${esc(p.id)}" value="${esc(p.tser||'')}"></label>
    <label class="field"><span>UVR</span><input type="text" data-tint-field="uvr" data-tint-id="${esc(p.id)}" value="${esc(p.uvr||'99%')}"></label>
   </div>`:`<div class="wb-tint-xpel-meta">
    ${imgSrc?`<img src="${esc(imgSrc)}" alt="${esc(p.name)}" class="wb-tint-thumb" loading="lazy">`:''}
    <span>XPEL 4-category pricing (Standard, Large, SUV, MPV) · Shown with supplied XPEL package artwork on the Services page.</span>
   </div>`}
   <div class="wb-tint-foot">
    <small>Edits save to your cloud draft. Use Save and go live to update this package.</small>
    <button type="button" class="text-button danger-text" data-tint-delete="${esc(p.id)}">Remove</button>
   </div>
  </article>`;
 };
 return `<div class="wb-hook-bar">
   <div class="wb-hook-copy">
    <span class="wb-hook-eyebrow">WINDOW TINTING · XPEL &amp; 3M PRICE SHEET MANAGER</span>
    <strong>${xpel.filter(p=>p.published!==false).length} XPEL packages · ${threeM.filter(p=>p.published!==false).length} 3M packages active on the public Services &amp; Tinted page</strong>
   </div>
   <div class="wb-hook-actions">
    <a class="button small quiet" href="${base}services/?local-preview=1">Preview Services page ↗</a>
    <button type="button" class="button small quiet" data-action="reset-tint">Reset default prices</button>
   </div>
  </div>
  <section class="wb-panel" style="padding:23px;margin-bottom:20px">
   <div class="wb-section-head" style="padding:0 0 18px">
    <div>
     <p class="eyebrow">01 · XPEL WINDOW TINT PACKAGES (${xpel.length})</p>
     <h2>XPEL packages &amp; 4-tier vehicle pricing</h2>
     <p>Edit Standard, Large, SUV, and MPV prices (RM) directly below. Changes save automatically.</p>
    </div>
    <button type="button" class="button small" data-action="add-xpel">${icon('plus')} Add XPEL package</button>
   </div>
   <div class="wb-tint-grid">${xpel.map(renderPkgCard).join('')}</div>
  </section>
  <section class="wb-panel" style="padding:23px">
   <div class="wb-section-head" style="padding:0 0 18px">
    <div>
     <p class="eyebrow">02 · 3M WINDOW FILM PACKAGES (${threeM.length})</p>
     <h2>3M packages, specifications &amp; 3-tier pricing</h2>
     <p>Edit Standard, SUV, and MPV prices (RM) as well as film codes, VLT, IRR, TSER, UVR, and warranty details.</p>
    </div>
    <button type="button" class="button small" data-action="add-3m">${icon('plus')} Add 3M package</button>
   </div>
   <div class="wb-tint-grid">${threeM.map(renderPkgCard).join('')}</div>
  </section>`;
}
function brandFilterSettingsMarkup(){
 const makes=inventoryBrands(doc.vehicles),manual=doc.homepage.brandFilterMode==='manual';
 const selected=new Set(manual||doc.homepage.brandFilters.length?doc.homepage.brandFilters:visibleBrandFilters(doc));
 return `<section class="wb-brand-settings" aria-labelledby="brandFilterSettingsTitle"><div class="wb-brand-settings-heading"><h3 id="brandFilterSettingsTitle">Homepage brand buttons · 首页品牌按钮</h3><p>Brand buttons sit beside All stock / Available / Booked / Sold. Removing a button never deletes cars or their sold history.</p></div><label class="field">Display mode · 显示方式<select name="brandFilterMode" id="brandFilterMode"><option value="auto" ${!manual?'selected':''}>Automatic: brands with available or booked cars · 自动显示有库存的品牌</option><option value="manual" ${manual?'selected':''}>Manual: choose brands below · 手动选择品牌</option></select></label><p class="wb-brand-hint">Automatic mode removes sold-out brands from the buttons. Sold still shows every published sold car. 手动隐藏品牌，不会影响 Sold 内的车辆。</p><fieldset id="brandFilterChoices" ${manual?'':'hidden'}><legend>Choose buttons to show · 勾选首页要显示的品牌</legend><div class="wb-brand-options">${makes.map(make=>{const active=doc.vehicles.filter(v=>v.make===make&&['available','reserved'].includes(v.status)).length,sold=doc.vehicles.filter(v=>v.make===make&&v.status==='sold').length;return `<label><input type="checkbox" name="brandFilters" value="${esc(make)}" ${selected.has(make)?'checked':''}><span><strong>${esc(make)}</strong><small>${active} in stock · ${sold} sold</small></span></label>`;}).join('')||'<p>Add a vehicle and enter its brand first. Brands appear here automatically.</p>'}</div></fieldset><p class="wb-brand-hint">Add a vehicle with a new brand to add it to this list. Choose Manual to hide individual buttons; leave all unchecked to hide the entire brand row. 新增车辆时填写品牌，这里就会出现。</p><button class="button small" type="submit">Save brand buttons · 保存品牌显示</button></section>`;
}
function themeSettingsMarkup(){return '<section class="wb-theme-settings"><h3>Appearance</h3><p>Theme choices follow you between the showroom, login and workbench. The system preference is used until you choose Day or Night.</p>'+themeButtonMarkup()+'</section>';}

function settings(){
 return `<form id="settingsForm">
 <details class="wb-panel form-section settings-group" open>
  <summary><span class="form-section-title"><span>01</span><span><strong>Brand, Contact &amp; Facebook / Meta Integration</strong><small>Appears in the showroom header, About Danny section, WhatsApp enquiry links, and Meta Pixel browser events.</small></span></span></summary>
  <div class="form-grid">${[['Name','name'],['WhatsApp (country code, digits only)','phone'],['Email','email'],['Full business / showroom address','location'],['TikTok URL','tiktok'],['Facebook URL','facebook'],['小红书 URL','rednote'],['Meta Pixel ID (8–24 digits, optional)','facebookPixelId'],['Facebook Page ID / Handle (optional)','facebookPageId']].map(([name,key])=>`<label class="field">${name}<input name="${key}" value="${esc(doc.profile[key]||'')}" ${key==='phone'?'pattern="[0-9]{8,15}" required':''} ${key==='facebookPixelId'?'pattern="[0-9]{8,24}" placeholder="e.g. 123456789012345"':''} ${key==='facebookPageId'?'pattern="[A-Za-z0-9._-]{3,64}" placeholder="e.g. DannyReconSelect"':''} ${key==='email'?'type="email"':''}></label>`).join('')}<label class="field">Showroom locations (one per line)<textarea name="locations">${esc((doc.profile.locations||['Glenmarie','Bukit Jelutong']).join('\n'))}</textarea></label><label class="field">Intro<textarea name="intro">${esc(doc.profile.intro)}</textarea></label></div>
  <div style="margin-top:16px"><button class="button" type="submit">Save Brand &amp; Showroom Settings</button></div>
 </details>
 <details class="wb-panel form-section settings-group" open>
  <summary><span class="form-section-title"><span>02</span><span><strong>Showroom Display &amp; Calculator Defaults</strong><small>Control RS/RF/LOW KM card badges, sold vehicle visibility, and default loan calculator rates.</small></span></span></summary>
  <div class="form-grid">${[['Example annual rate (%)','rate',0,30],['Tenure (years)','tenure',1,9],['Down payment (%)','downPayment',0,100]].map(([name,key,min,max])=>`<label class="field">${name}${key==='tenure'?`<select name="tenure">${[5,7,9].map(year=>`<option value="${year}" ${doc.finance.tenure===year?'selected':''}>${year}</option>`).join('')}</select>`:`<input name="${key}" type="number" min="${min}" max="${max}" step="${key==='rate'?'any':'5'}" value="${doc.finance[key]}" required>`}</label>`).join('')}</div>
  <div class="settings-checks">
   <label class="check-field"><input type="checkbox" name="hideAvailableBadge" ${doc.homepage.hideAvailableBadge!==false?'checked':''}> <strong>Replace generic “Available” card badge with RS / RF / Trim &amp; LOW KM badges</strong></label>
   <label class="check-field"><input type="checkbox" name="autoLowKmBadge" ${doc.homepage.autoLowKmBadge!==false?'checked':''}> <strong>Automatically add “LOW KM” badge</strong> to vehicles with mileage under 25,000 km</label>
   <label class="check-field"><input type="checkbox" name="showSoldVehicles" ${doc.homepage.showSoldVehicles?'checked':''}> Show sold vehicles in the public showroom</label>
  </div>
  ${themeSettingsMarkup()}
  ${brandFilterSettingsMarkup()}
  <button class="button" type="submit">Save settings and go live</button>
 </details>
 </form>
 <details class="wb-panel form-section backup-panel settings-group" id="backupGroup">
  <summary><span class="form-section-title"><span>03</span><span><strong>Export, Backup &amp; Reset</strong><small>Download a site update ZIP, save/restore a JSON backup, or reset local edits.</small></span></span></summary>
  <div class="actions" style="margin-top:12px">
   <button type="button" class="button" data-action="export">Export site update ZIP</button>
   <button type="button" class="button quiet" data-action="json">Download public-site.json</button>
   <label class="button quiet">Restore JSON backup<input id="restoreBackup" type="file" accept=".json" hidden></label>
   <button type="button" class="button quiet danger-text" data-action="reset">Reset to website stock</button>
  </div>
 </details>`;
}
function captureForm(){const form=$('#vehicleForm');if(!form)return;const data=new FormData(form);for(const [key,value] of data){if(['features','extraSpecifications','presenterUrl','presenterFacebook','gradeVerified','isFeatured','conditionExample','specialBadgeTag','lowKm'].includes(key))continue;editing[key]=['manufactureYear','priceRm','mileageKm','engineCc','registrationYear'].includes(key)?value===''?null:Number(value):String(value).trim();}editing.conditionExample=data.has('conditionExample');editing.gradeVerified=data.has('gradeVerified');editing.isFeatured=data.has('isFeatured');editing.lowKm=data.has('lowKm');editing.specialBadges=data.getAll('specialBadgeTag').map(v=>String(v).trim()).filter(Boolean);editing.specs=updateExtraSpecifications(editing,String(data.get('extraSpecifications')||''));editing.features=String(data.get('features')||'').split('\n').map(v=>v.trim()).filter(Boolean);editing.presenter={...editing.presenter,url:String(data.get('presenterUrl')||''),facebook:String(data.get('presenterFacebook')||'')};const cov=resolveCoverPhoto(editing.gallery,editing.coverPhotoId,editing.coverImageUrl);editing.coverPhotoId=cov.id;editing.coverImageUrl=cov.url;editing=normalizeVehicle(editing);}
async function saveVehicle(asDraft){
  if(busy)return;
  const form=$('#vehicleForm');
  const invalid=[...(form?.elements||[])].find(control=>control.name&&control.validity&&!control.validity.valid
    &&!(asDraft&&control.validity.valueMissing&&['make','model'].includes(control.name)));
  if(invalid){
   const details=invalid.closest('details');
   if(details)details.open=true;
   $('#editorError').textContent=invalid.validationMessage;
   invalid.reportValidity();
   return;
  }
  try{captureForm();}catch(error){
   $('#editorError').textContent=error.message;
   return;
  }
  const existingVehicle=doc.vehicles.find(vehicle=>vehicle.id===editing.id);
  const vehicle={...editing,stockId:editing.stockId||generateUniqueStockId(editing.make)};
  if(asDraft&&(!existingVehicle||existingVehicle.status==='draft'))vehicle.status='draft';
  if(!asDraft&&vehicle.status==='draft')vehicle.status='available';
  const errors=vehicleIssues(vehicle);
  if(doc.vehicles.some(existing=>existing.id!==vehicle.id&&existing.stockId.toLowerCase()===vehicle.stockId.toLowerCase())){
   errors.push('Stock ID already exists. Choose a unique ID under More vehicle details.');
  }
  const needsCover=!asDraft&&['available','reserved','sold'].includes(vehicle.status)
   &&!vehicle.gallery.some(photo=>photo.url&&photo.visible!==false&&!photo.video);
  if(needsCover)errors.push('Add a cover photo before publishing.');
  if(vehicle.presenter?.url&&!/^https:\/\/(www\.)?tiktok\.com\/@[\w.-]+\/video\/\d+(\?.*)?$/.test(vehicle.presenter.url)){
   errors.push('Use a TikTok video URL for the vehicle walkthrough.');
  }
  if(vehicle.presenter?.facebook&&!/^https:\/\/(www\.)?facebook\.com\/reel\/\d+\/?$/.test(vehicle.presenter.facebook)){
   errors.push('Use a Facebook Reel URL for the fallback.');
  }
  if(errors.length){
   $('#editorError').textContent=errors.join(' ');
   if(needsCover&&!asDraft&&errors.length===1)$('#photosSection')?.scrollIntoView({block:'start'});
   return toast(errors[0],true);
  }
  const controls=[...document.querySelectorAll('#vehicleForm input,#vehicleForm select,#vehicleForm textarea,#vehicleForm button,[data-nav]')];
  const previousDisabled=controls.map(control=>control.disabled);
  const before=structuredClone(doc);
  busy=true;
  controls.forEach(control=>control.disabled=true);
  const index=doc.vehicles.findIndex(item=>item.id===vehicle.id);
  if(index<0)doc.vehicles.push(vehicle);
  else doc.vehicles[index]=vehicle;
  try{
   await persist();
  }catch(error){
   doc=before;
   toast(error.message,true);
   busy=false;
   controls.forEach((control,index)=>control.disabled=previousDisabled[index]);
   return;
  }
  editing=structuredClone(vehicle);
  try{
   if(asDraft)toast('Vehicle draft saved.');
   else await publishItem({collection:'vehicles',id:vehicle.id});
   busy=false;
   activate('inventory');
  }catch(error){
   editorDirty=true;
   render();
   $('#editorError').textContent='Draft saved. '+error.message;
   toast(error.message,true);
  }finally{
   busy=false;
   controls.forEach((control,index)=>control.disabled=previousDisabled[index]);
  }
 }
async function upload(files,replaceIndex){
  if(busy||!files.length)return;
  captureForm();
  if(files.length>30)return toast('Choose up to 30 photos at once.',true);
  if(replaceIndex==null&&editing.gallery.length+files.length>60)return toast('A car can have up to 60 photos.',true);
  busy=true;
  const target=editing,progress=$('#uploadProgress');
  const controls=[...document.querySelectorAll('[data-nav],#openPreview,#exportUpdate,#vehicleForm input,#vehicleForm select,#vehicleForm textarea,#vehicleForm button')];
  const previousDisabled=controls.map(control=>control.disabled);
  controls.forEach(control=>control.disabled=true);
  const feedback=$('#photoUploadFeedback');
  if(feedback)feedback.hidden=true;
  let uploaded=0;
  const failed=[];
  try{
   for(const [index,file] of [...files].entries()){
    progress.textContent=`Uploading photo ${index+1} of ${files.length}…`;
    try{
     const blob=await compressPhoto(file);
     const url=cloudReady?await uploadCloudMedia(blob):'/assets/uploads/'+crypto.randomUUID()+'.webp';
     if(!cloudReady)await writeLocal(url,blob);
     const media={id:crypto.randomUUID(),url,visible:true,category:'Detail',framing:'full'};
     if(replaceIndex!=null)target.gallery[replaceIndex]=media;
     else target.gallery.push(media);
     uploaded++;
     editorDirty=true;
    }catch(error){failed.push(error.message.startsWith(file.name)?error.message:`${file.name}: ${error.message}`);}
   }
  }finally{
   busy=false;
   const cov=resolveCoverPhoto(target.gallery,target.coverPhotoId,target.coverImageUrl);target.coverPhotoId=cov.id;target.coverImageUrl=cov.url;
   controls.forEach((control,index)=>control.disabled=previousDisabled[index]);
   render();
  }
  const notice=$('#photoUploadFeedback');
  if(notice){
   notice.hidden=false;
   notice.textContent=failed.length?`${uploaded} added. ${failed.length} could not upload. Retry only the failed photos. ${failed.join(' ')}`:`${uploaded} ${uploaded===1?'photo':'photos'} added.`;
  }
 }
async function uploadStoryPhoto(storyId,file){
 if(!file||busy)return;
 const story=(doc.stories||[]).find(s=>s.id===storyId);
 if(!story)return;
 busy=true;
 try{
  const blob=await compressPhoto(file);
  const url=cloudReady?await uploadCloudMedia(blob):'/assets/uploads/story-'+crypto.randomUUID()+'.webp';
  await writeLocal(url,blob);
  story.image=url;
  await persist();
  toast(cloudReady?'Delivery photo saved to your cloud draft. Publish when ready.':'Delivery photo saved in this browser. Reconnect before publishing.');
 }catch(e){toast(e.message,true);}
 finally{busy=false;render();}
}
function bindInventoryRows(){
 document.querySelectorAll('#inventoryRowsMount [data-edit],#inventoryRowsMount [data-photos]').forEach(b=>b.onclick=()=>openVehicleEditor(b.dataset.edit||b.dataset.photos,Boolean(b.dataset.photos)));
 document.querySelectorAll('#inventoryRowsMount [data-select]').forEach(b=>b.onchange=()=>{if(b.checked)selection.add(b.dataset.select);else selection.delete(b.dataset.select);updateInventorySelection();});
 if($('#selectAll'))$('#selectAll').onchange=e=>{document.querySelectorAll('#inventoryRowsMount [data-select]').forEach(b=>{b.checked=e.target.checked;if(e.target.checked)selection.add(b.dataset.select);else selection.delete(b.dataset.select);});updateInventorySelection();};
 document.querySelectorAll('#inventoryRowsMount [data-status]').forEach(select=>select.onchange=()=>changeVehicleStatus(select));
 document.querySelectorAll('#inventoryRowsMount [data-quick-status]').forEach(btn=>btn.onclick=()=>{const id=btn.dataset.quickStatus,next=btn.dataset.statusVal,sel=document.querySelector(`select[data-status="${CSS.escape(id)}"]`);if(sel&&sel.value!==next){sel.value=next;void changeVehicleStatus(sel);}});
 document.querySelectorAll('#inventoryRowsMount [data-quick-price]').forEach(inp=>{
  inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();inp.blur();}};
  inp.onchange=async()=>{const v=doc?.vehicles.find(item=>item.id===inp.dataset.quickPrice);if(!v)return;const raw=inp.value.trim(),next=raw===''?null:Number(raw);if(next!=null&&(Number.isNaN(next)||next<0))return toast('Enter a valid price in RM.',true);if(v.priceRm===next)return;const prev=v.priceRm;v.priceRm=next;if(prev!=null&&next!=null){recordActivityLog({vehicleId:v.id,stockId:v.stockId||'DRS',title:`${v.year||v.manufactureYear||''} ${v.make||''} ${v.model||''}`.trim(),cover:v.coverImageUrl||v.gallery?.[0]?.url||'',kind:'price',prevPrice:Number(prev),nextPrice:Number(next),delta:Number(next)-Number(prev),status:v.status});}try{await persist();inp.classList.add('is-saved');setTimeout(()=>inp.classList.remove('is-saved'),1200);if(cloudReady&&publishedVehicleIds.has(v.id))await publishItem({collection:'vehicles',id:v.id,fields:Object.prototype.hasOwnProperty.call(v,'price')?['priceRm','price']:['priceRm']});else toast(`${v.stockId} price saved to draft (${money(next)}). Publish listing to go live.`);}catch(err){v.priceRm=prev;inp.value=prev??'';toast(err.message,true);}};
 });
 document.querySelectorAll('#inventoryRowsMount [data-fb-post]').forEach(b=>b.onclick=()=>openVehicleAdDialog(b.dataset.fbPost));
 for(const action of ['duplicate','delete'])document.querySelectorAll('#inventoryRowsMount [data-'+action+']').forEach(b=>b.onclick=async()=>{const v=doc.vehicles.find(v=>v.id===b.dataset[action]);if(!v)return;if(action==='duplicate'){editing=normalizeVehicle({...v,id:crypto.randomUUID(),stockId:v.stockId+'-COPY',status:'draft'});while(doc.vehicles.some(x=>x.stockId===editing.stockId))editing.stockId+='-COPY';activate('edit');return;}if(!await confirmAction(label(action)+' '+v.stockId+'?','Remove this car from your browser inventory? Export a backup first.'))return;const before=structuredClone(doc);doc.vehicles=doc.vehicles.filter(x=>x.id!==v.id);try{await persist();render();toast('Vehicle removed locally.');}catch(error){doc=before;try{await persist();}catch{}render();toast(error.message,true);}});
}
function updateInventorySelection(){
 const bulk=$('#inventoryBulkMount');
 if(!bulk)return;
 bulk.innerHTML=selection.size?`<div class="bulk-bar"><strong>${selection.size} selected</strong><label>Change status <select id="bulkStatus"><option value="">Choose…</option>${STATUSES.map(s=>`<option value="${s}">${statusName(s)}</option>`).join('')}</select></label><button type="button" class="text-button" data-action="bulk-clear">Clear</button></div>`:'';
 if($('#bulkStatus'))$('#bulkStatus').onchange=async e=>{const next=e.target.value;if(!next)return;if(!await confirmAction('Update '+selection.size+' vehicles?','Set the selected cars to '+statusName(next)+' in your local inventory.'))return;const before=structuredClone(doc);for(const v of doc.vehicles)if(selection.has(v.id))v.status=next;try{await persist();selection.clear();render();toast('Selected vehicle statuses updated.');}catch(error){doc=before;toast(error.message,true);}};
 bulk.querySelector('[data-action="bulk-clear"]')?.addEventListener('click',()=>{selection.clear();render();});
}
function updateInventoryRows(){
 const mount=$('#inventoryRowsMount');
 if(!mount)return render();
 const filtered=getFilteredInventory();
 const countEl=$('#inventoryResultCount');
 if(countEl)countEl.textContent=String(filtered.length);
 mount.innerHTML=inventoryRowsMarkup(filtered);
 hydrateImages();
 bindInventoryRows();
 mount.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>runAction(b.dataset.action));
}
function openVehicleAdDialog(vehicleId){
 const v=doc?.vehicles.find(item=>item.id===vehicleId);
 if(!v)return;
 const origin=resolveLiveOrigin(document);
 openFacebookAdStudio(v,doc.profile,document,{
  origin,
  campaign:adsCampaign,
  promoHeadline:adsPromo,
  lang:adsLang,
  tone:adsTone,
  includeMonthly:adsIncludeMonthly,
  finance:doc.finance,
  onAdGenerated:({vehicle,campaign,adUrl})=>{
   recordCampaignLaunch({vehicleId:vehicle.id,stockId:vehicle.stockId,title:`${vehicle.year||''} ${vehicle.make} ${vehicle.model}`.trim(),campaign,adUrl,status:vehicle.status});
   recordActivityLog({vehicleId:vehicle.id,stockId:vehicle.stockId||'DRS',title:`${vehicle.year||vehicle.manufactureYear||''} ${vehicle.make||''} ${vehicle.model||''}`.trim(),cover:vehicle.coverImageUrl||vehicle.gallery?.[0]?.url||'',kind:'ad',campaign,priceRm:Number(vehicle.priceRm)||0,status:vehicle.status});
   if(view==='ads'||view==='overview')render();
  }
 });
}
let analyticsFetching=false;
async function ensureAnalyticsSnapshot(force=false){
 if(analyticsFetching||(analyticsSnapshot&&!force))return;
 analyticsFetching=true;
 try{
  const r=await fetch('/api/owner/analytics',{credentials:'same-origin',cache:'no-store'});
  if(r.ok){
   analyticsSnapshot=await r.json();
   if(view==='ads')render();
  }
 }catch{}finally{analyticsFetching=false;}
}
function render(){
 syncStatusBanner();
 content.setAttribute('aria-busy','false');
 content.innerHTML=view==='overview'?overviewMarkup():view==='ads'?adsSyncMarkup():view==='media'?mediaLibraryMarkup():view==='homepage'?homepageEditorMarkup():view==='tools'?toolsSettingsMarkup():view==='advanced'?advancedMarkup():view==='inventory'?inventory():view==='edit'?editor():view==='services'?servicesMarkup():view==='deliveries'?deliveriesView():settings();
 hydrateImages();
 bind();
 bindOwnerExtras();
 if(view==='overview'||view==='ads')loadVisitorStats();
 if(view==='ads')void ensureAnalyticsSnapshot();
}
function bind(){
 if($('#workbenchThemeSelect'))$('#workbenchThemeSelect').onchange=e=>saveWorkbenchTheme(e.target.value);
 if($('#brandFilterMode'))$('#brandFilterMode').onchange=event=>{$('#brandFilterChoices').hidden=event.target.value!=='manual';};
 document.querySelectorAll('[data-editor-jump]').forEach(button=>button.onclick=()=>{
  const section=document.getElementById(button.dataset.editorJump);
  section?.focus({preventScroll:true});
  section?.scrollIntoView({block:'start'});
 });
 const vehicleForm=$('#vehicleForm');
 if(vehicleForm){
  const refresh=()=>updateListingReadiness(vehicleForm);
  vehicleForm.oninput=event=>{
   if(!event.target.name)return;
   editorDirty=true;
   $('#editorError').textContent='';
   if(['auctionGrade','interiorGrade','auctionHouse','gradeVerified'].includes(event.target.name)){
    editing.conditionExample=false;
    vehicleForm.elements.namedItem('conditionExample').checked=false;
   }
   refresh();
  };
  vehicleForm.addEventListener('change',refresh);
  bindListingImport(vehicleForm);
  refresh();
 }
 const reports=$('#ownerReports');
 if(reports)reports.ontoggle=()=>{ownerReportsOpen=reports.open;};
 const search=$('#stockSearch');if(search)search.oninput=()=>{query=search.value;updateInventoryRows();};
 for(const [id,setter] of [['makeFilter',v=>make=v],['yearFilter',v=>year=v],['stockSort',v=>sort=v],['statusSelectFilter',v=>{filter=v;issueFilter='';}],['issueSelectFilter',v=>issueFilter=v]]){const node=$('#'+id);if(node)node.onchange=()=>{setter(node.value);updateInventoryRows();};}
 document.querySelectorAll('[data-status-filter]').forEach(b=>b.onclick=()=>{filter=filter===b.dataset.statusFilter?'all':b.dataset.statusFilter;issueFilter='';selection.clear();render();});
 document.querySelectorAll('[data-edit],[data-photos]').forEach(b=>b.onclick=()=>openVehicleEditor(b.dataset.edit||b.dataset.photos,Boolean(b.dataset.photos)));
 bindInventoryRows();
 updateInventorySelection();
 if($('#vehicleForm'))$('#vehicleForm').onsubmit=e=>{e.preventDefault();if(!busy)saveVehicle(false);};
 if($('#chooseAuctionReport'))$('#chooseAuctionReport').onclick=()=>$('#auctionReportFile').click();
 if($('#auctionReportFile'))$('#auctionReportFile').onchange=e=>uploadReport(e.target.files[0]);
 if($('#removeAuctionReport'))$('#removeAuctionReport').onclick=async()=>{if(busy)return;captureForm();if(!await confirmAction('Remove report?','Remove the auction report attached to this vehicle?'))return;editing.auctionReport=null;editorDirty=true;render();};
 if($('#photoFiles'))$('#photoFiles').onchange=e=>upload(e.target.files);
 const drop=$('#photoDrop');if(drop){drop.ondragover=e=>{e.preventDefault();drop.classList.add('dragging');};drop.ondragleave=()=>drop.classList.remove('dragging');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('dragging');upload(e.dataTransfer.files);};}
 document.querySelectorAll('[data-replace]').forEach(b=>b.onchange=()=>upload(b.files,Number(b.dataset.replace)));
 document.querySelectorAll('[data-media-category]').forEach(select=>select.onchange=()=>{captureForm();const media=editing.gallery[Number(select.dataset.mediaCategory)];media.category=select.value;media.categoryVerified=true;editorDirty=true;});
 document.querySelectorAll('[data-cover],[data-move],[data-remove]').forEach(b=>b.onclick=async()=>{if(busy)return;captureForm();const index=Number(b.dataset.cover??b.dataset.move??b.dataset.remove);if(b.dataset.remove!=null){if(!await confirmAction('Remove photo?','Remove this photo from the vehicle gallery?'))return;editing.gallery.splice(index,1);const cov=resolveCoverPhoto(editing.gallery,editing.coverPhotoId,editing.coverImageUrl);editing.coverPhotoId=cov.id;editing.coverImageUrl=cov.url;}else if(b.dataset.cover!=null){const chosen=editing.gallery[index];const cov=resolveCoverPhoto(editing.gallery,chosen?.id||'',chosen?.url||editing.coverImageUrl);editing.coverPhotoId=cov.id;editing.coverImageUrl=cov.url;}else{const destination=index+Number(b.dataset.step);const [photo]=editing.gallery.splice(index,1);editing.gallery.splice(destination,0,photo);const cov=resolveCoverPhoto(editing.gallery,editing.coverPhotoId,editing.coverImageUrl);editing.coverPhotoId=cov.id;editing.coverImageUrl=cov.url;}editorDirty=true;render();});
 document.querySelectorAll('[data-story-input]').forEach(inp=>inp.onchange=async()=>{const s=(doc.stories||[]).find(x=>x.id===inp.dataset.storyId);if(!s)return;s[inp.dataset.storyInput]=inp.value.trim();s.mediaType=s.videoUrl?'video':'photo';await persist();if(inp.dataset.storyInput==='videoUrl')render();});
 document.querySelectorAll('[data-story-publish]').forEach(chk=>chk.onchange=async()=>{const s=(doc.stories||[]).find(x=>x.id===chk.dataset.storyPublish);if(!s)return;s.published=chk.checked;if(chk.checked)s.consent='approved';await persist();render();toast('Delivery visibility saved to draft. Use Save and go live to update the website.');});
 document.querySelectorAll('[data-story-photo]').forEach(inp=>inp.onchange=e=>uploadStoryPhoto(inp.dataset.storyPhoto,e.target.files[0]));
 document.querySelectorAll('[data-story-move]').forEach(b=>b.onclick=async()=>{const i=Number(b.dataset.storyMove),dest=i+Number(b.dataset.step);if(dest<0||dest>=doc.stories.length)return;const [item]=doc.stories.splice(i,1);doc.stories.splice(dest,0,item);await persist();render();});
 document.querySelectorAll('[data-story-delete]').forEach(b=>b.onclick=async()=>{const s=(doc.stories||[]).find(x=>x.id===b.dataset.storyDelete);if(!s||!await confirmAction('Remove delivery moment?','Delete “'+(s.title||'this delivery')+'” from Deliveries?'))return;doc.stories=doc.stories.filter(x=>x.id!==s.id);await persist();render();toast('Delivery moment removed.');});
 document.querySelectorAll('[data-tint-price]').forEach(inp=>inp.onchange=async()=>{const p=(doc.tintPackages||[]).find(x=>x.id===inp.dataset.tintId);if(!p)return;const val=number(inp.value);if(val==null||val<0)return toast('Enter a valid price in RM.',true);p.prices=p.prices||{};p.prices[inp.dataset.tintPrice]=val;await persist();toast(`${p.brand} ${p.name} (${inp.dataset.tintPrice}) updated to RM ${val.toLocaleString('en-MY')}.`);});
 document.querySelectorAll('[data-tint-field]').forEach(inp=>inp.onchange=async()=>{const p=(doc.tintPackages||[]).find(x=>x.id===inp.dataset.tintId);if(!p)return;p[inp.dataset.tintField]=inp.value.trim();await persist();toast(`${p.brand} ${p.name} updated.`);});
 document.querySelectorAll('[data-tint-publish]').forEach(chk=>chk.onchange=async()=>{const p=(doc.tintPackages||[]).find(x=>x.id===chk.dataset.tintPublish);if(!p)return;p.published=chk.checked;await persist();render();toast(chk.checked?`${p.brand} ${p.name} active on Services page.`:`${p.brand} ${p.name} hidden from Services page.`);});
 document.querySelectorAll('[data-tint-delete]').forEach(b=>b.onclick=async()=>{const p=(doc.tintPackages||[]).find(x=>x.id===b.dataset.tintDelete);if(!p||!await confirmAction('Remove tint package?',`Delete ${p.brand} ${p.name} from Services & Tinted?`))return;doc.tintPackages=doc.tintPackages.filter(x=>x.id!==p.id);await persist();render();toast(`${p.brand} ${p.name} removed.`);});
 document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{const preset=MODEL_PRESETS.find(p=>p.id===b.dataset.preset);if(!preset)return;captureForm();editing.make=preset.make;editing.model=preset.model;editing.variant=preset.variant;if(!editing.stockId)editing.stockId=generateUniqueStockId(preset.make);editing.body=editing.body||preset.body;editing.transmission=editing.transmission||preset.transmission;editing.engineCc=editing.engineCc||preset.engineCc;editing.engine=editing.engine||preset.engine;editing.fuelType=editing.fuelType||preset.fuelType;editing.chassisCode=editing.chassisCode||preset.chassisCode;editorDirty=true;render();toast('Model preset applied. Confirm exact specs against vehicle documents.');});
 document.querySelectorAll('[data-toggle-feature]').forEach(b=>b.onclick=()=>{
  captureForm();
  const feat=b.dataset.toggleFeature;
  const list=new Set(editing.features||[]);
  if(list.has(feat))list.delete(feat);else list.add(feat);
  editing.features=[...list];
  editorDirty=true;
  render();
 });
 document.querySelectorAll('[data-warranty-preset]').forEach(b=>b.onclick=()=>{
  captureForm();
  editing.warrantyInfo=b.dataset.warrantyPreset;
  editorDirty=true;
  render();
  toast('Warranty field filled.');
 });
 document.querySelectorAll('[data-story-autofill]').forEach(b=>b.onclick=async()=>{
  const s=(doc.stories||[]).find(x=>x.id===b.dataset.storyAutofill);
  if(!s)return;
  const loc=s.date||'Glenmarie, Shah Alam';
  const title=s.title&&s.title!=='New customer handover'?s.title:'Japan Recond Handover';
  s.caption=`${title.replace(/handover/i,'').trim()} handed over to its new owner at ${loc.split('·')[0].trim()} after full pre-delivery inspection and detailing by Danny.`;
  await persist();
  render();
  toast('✨ Handover caption auto-filled.');
 });
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>runAction(b.dataset.action));
 if($('#settingsForm'))$('#settingsForm').onsubmit=async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.target));for(const key of ['tiktok','facebook','rednote'])if(values[key]&&!/^https:\/\//i.test(values[key]))return toast('Social links must start with https://',true);const pixelVal=String(values.facebookPixelId||'').trim();if(pixelVal&&!/^\d{8,24}$/.test(pixelVal))return toast('Meta Pixel ID must be 8–24 digits.',true);const pageVal=String(values.facebookPageId||'').trim();if(pageVal&&!/^[A-Za-z0-9._-]{3,64}$/.test(pageVal))return toast('Facebook Page ID / handle must be 3–64 characters.',true);const before=structuredClone(doc);for(const key of ['name','phone','email','location','intro','tiktok','facebook','rednote']){if(['tiktok','facebook','rednote'].includes(key)&&values[key]&&!/^https:\/\//i.test(values[key]))return toast('Social links must start with https://',true);doc.profile[key]=values[key];}doc.profile.facebookPixelId=pixelVal;doc.profile.facebookPageId=pageVal;doc.profile.locations=String(values.locations).split('\n').map(s=>s.trim()).filter(Boolean);for(const k of ['rate','tenure','downPayment'])doc.finance[k]=Number(values[k]);doc.homepage.brandFilterMode=values.brandFilterMode==='manual'?'manual':'auto';doc.homepage.brandFilters=new FormData(e.target).getAll('brandFilters').map(String);doc.homepage.showSoldVehicles=values.showSoldVehicles==='on';doc.homepage.hideAvailableBadge=values.hideAvailableBadge==='on';doc.homepage.autoLowKmBadge=values.autoLowKmBadge==='on';try{await persist();await publishItem({section:'settings'});}catch(error){doc=before;toast(error.message,true);}};
 if($('#restoreBackup'))$('#restoreBackup').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>8*1024*1024)throw Error('Use a JSON backup under 8 MB.');const value=JSON.parse(await file.text()),restored=normalizeDocument(value.document||value);if(!Array.isArray(value.vehicles||value.document?.vehicles)||restored.vehicles.length>500)throw Error('Choose a valid inventory-workbench.json backup.');for(const v of restored.vehicles)if(vehicleIssues(v).length)throw Error('The backup contains invalid vehicle details.');if(!await confirmAction('Restore inventory?','Replace the inventory saved in this browser with this JSON backup?'))return;doc=restored;await persist();render();toast('Inventory restored. Keep uploaded photos in their matching website folder.');}catch(error){toast(error.message,true);}};
}
async function runAction(action){
 if(busy)return toast('Please wait until the current file operation finishes.');
 if(action==='new')return newVehicle();
 if(action==='auto-stock-id'){captureForm();editing.stockId=generateUniqueStockId(editing.make);editorDirty=true;render();toast(`Generated unique Stock ID: ${editing.stockId}`);return;}
 if(action==='auto-copy'){captureForm();const copy=generateAutoCopy(editing);editing.conditionNotes=copy.conditionNotes;editing.description=copy.description;editorDirty=true;render();toast('✨ Condition notes & showroom description auto-generated!');return;}
 if(action==='smart-complete'){captureForm();if(!editing.stockId)editing.stockId=generateUniqueStockId(editing.make);editing=normalizeVehicle(editing);editorDirty=true;render();toast('Stock ID and formatting updated. Confirm the vehicle specifications and grade from its documents.');return;}
 if(action==='fb-post-editing'){captureForm();return openVehicleAdDialog(editing.id);}
 if(action==='go-deliveries')return activate('deliveries');
 if(action==='go-backup'){activate('settings');const g=$('#backupGroup');if(g){g.open=true;g.scrollIntoView({block:'start'});}return;}
 if(action==='filter-missing-photo'){filter='available';issueFilter=issueFilter==='missing-photo'?'':'missing-photo';return render();}
 if(action==='filter-draft'){filter=filter==='draft'?'all':'draft';issueFilter='';return render();}
 if(action==='filter-example-grade'){filter='available';issueFilter=issueFilter==='example-grade'?'':'example-grade';return render();}
 if(action==='add-story'){doc.stories=doc.stories||[];doc.stories.unshift({id:'delivery-'+crypto.randomUUID().slice(0,8),title:'New customer handover',caption:'A delivery moment shared by Danny.',image:'/assets/customer-stories/1.jpeg',videoUrl:'',mediaType:'photo',consent:'pending',published:false,date:'Glenmarie · Handover',vehicleId:''});await persist();render();toast('New delivery added as hidden draft. Confirm customer consent before publishing.');return;}
 if(action==='add-xpel'){doc.tintPackages=doc.tintPackages||[];doc.tintPackages.push(normalizeTintPackage({id:'xpel-'+crypto.randomUUID().slice(0,6),brand:'XPEL',name:'New XPEL Package',prices:{Standard:2200,Large:2400,SUV:2600,MPV:2800},image:'assets/tint/xpel-titan.jpeg',published:true}));await persist();render();toast('New XPEL package added.');return;}
 if(action==='add-3m'){doc.tintPackages=doc.tintPackages||[];doc.tintPackages.push(normalizeTintPackage({id:'3m-'+crypto.randomUUID().slice(0,6),brand:'3M',name:'New 3M Series',code:'3M Custom Series',vlt:'50, 35, 20%',irr:'90%',tser:'58%',uvr:'99%',thickness:'2 MIL',warranty:'5 YEARS',prices:{Standard:2800,SUV:3000,MPV:3200},image:'assets/tint/3m-tint-packages.jpg',published:true}));await persist();render();toast('New 3M package added.');return;}
 if(action==='reset-tint'){if(!await confirmAction('Reset XPEL & 3M prices?','Restore the default supplied XPEL (6 packages) and 3M (4 packages) price sheets?'))return;doc.tintPackages=defaultTintPackages.map(normalizeTintPackage);await persist();render();toast('Default XPEL & 3M prices restored.');return;}
 if(action==='back'){if(editorDirty&&!await confirmAction('Leave unsaved changes?','Save this vehicle first to keep your edits. Leave the editor anyway?'))return;return activate('inventory');}
 if(action==='toggle-filters'){moreFilters=!moreFilters;return render();}
 if(action==='toggle-view'){cards=!cards;return render();}
 if(action==='bulk-clear'){selection.clear();return render();}
 if(action==='reset-filters'){query=make=year='';filter='all';issueFilter='';return render();}
 if(action==='save-draft')return saveVehicle(true);
 if(action==='export')return exportUpdate();
 if(action==='json')return download('public-site.json',new Blob([JSON.stringify({document:publicSnapshot(doc)},null,2)],{type:'application/json'}));
 if(action==='reset'){if(!await confirmAction('Reset browser inventory?','Remove local stock edits and return to the website’s saved inventory? Export your changes first.'))return;await deleteLocal('inventory');await deleteLocal('preview');location.reload();}
 if(action==='facebook-post'){captureForm();return openFacebookPost(editing,doc.profile);}
 if(action==='fit-gallery'){
  captureForm();
  editing.gallery.forEach(photo=>{photo.framing='full';});
  editorDirty=true;
  render();
  document.querySelector('#photosSection')?.focus({preventScroll:true});
  const feedback=$('#photoUploadFeedback');
  if(feedback){feedback.hidden=false;feedback.textContent='Full photos selected. Save to keep this change.';}
  return;
 }
 if(action==='preview-card')return openEditingVehiclePreview();
}
let photoInspector;
async function openEditingVehiclePreview(){
 if(busy)return toast('Wait for the photos to finish.');
 captureForm();if(!editing)return;
 const previewWindow=window.open('about:blank','_blank');
 if(!previewWindow)return toast('Allow a preview tab for this website, then try again.',true);
 previewWindow.opener=null;
 try{
  const snapshot=publicSnapshot(vehiclePreviewDocument(doc,editing));
  await writeLocal('preview',snapshot);
  previewWindow.location.href=base+'?vehicle='+encodeURIComponent(editing.id)+'&local-preview=1';
 }catch(error){previewWindow.close();toast('Could not open the preview. '+error.message,true);}
}
function publicSnapshot(input){const d=structuredClone(input);d.vehicles=d.vehicles.filter(v=>['available','reserved','sold'].includes(v.status)&&(v.status!=='sold'||d.homepage.showSoldVehicles)).map(v=>{delete v.internalCost;delete v.internalFees;delete v.legacyFeatures;delete v.actualPage;
 const report=v.auctionReport,reportUrl=typeof report==='string'?report:report?.url;
 const hideReport=Boolean(reportUrl&&(report?.visible===false||v.conditionExample===true));
 if(!validReportUrl(reportUrl)||hideReport)delete v.auctionReport;
 else v.auctionReport={url:reportUrl,name:String(report?.name||'Auction report')};
 const vis=v.gallery.filter(m=>m&&m.visible!==false&&!(hideReport&&sameMediaUrl(m.url,reportUrl))),cov=resolveCoverPhoto(vis,v.coverPhotoId,v.coverImageUrl||v.image||''),cIdx=cov.id?vis.findIndex(m=>m.url&&!m.video&&m.id&&String(m.id)===cov.id):(cov.url?vis.findIndex(m=>m.url&&!m.video&&sameMediaUrl(m.url,cov.url)):-1);v.gallery=cIdx>0?[vis[cIdx],...vis.slice(0,cIdx),...vis.slice(cIdx+1)]:vis;const visPhotos=v.gallery.filter(m=>m.url&&!m.video);v.galleryUrls=visPhotos.map(m=>m.url);v.coverImageUrl=v.galleryUrls[0]||'';v.coverPhotoId=String(visPhotos[0]?.id||'');return v;});d.stories=(d.stories||[]).filter(s=>s.published&&s.consent==='approved');d.tintPackages=(d.tintPackages||[]).filter(p=>p.published!==false);return d;}
function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function exportUpdate(){
 if(!doc||busy)return;
 if(editorDirty)return toast('Save this vehicle before exporting your update.',true);
 busy=true;
 const b=$('#exportUpdate');b.disabled=true;b.textContent='Preparing files…';
 try{
  const files={},nowIso=new Date().toISOString(),pubDoc=publicSnapshot(doc),snapshot={document:pubDoc,revision:Date.now(),updatedAt:nowIso};
  files['data/public-site.json']=strToU8(JSON.stringify(snapshot,null,2));
  files['README-UPDATE.txt']=strToU8('Danny Recond Select — Public Site Snapshot Export\n\nContains only approved public inventory, approved handovers, and public media (no internal drafts or costs).\n');
  for(const url of new Set([...pubDoc.vehicles.flatMap(v=>[...(v.gallery||[]).map(m=>m.url),typeof v.auctionReport==='string'?v.auctionReport:v.auctionReport?.url].filter(Boolean)),...(pubDoc.stories||[]).map(s=>s.image),pubDoc.homepage?.heroImage].filter(p=>typeof p==='string'&&p.startsWith('/assets/uploads/')))){
   const blob=await readLocal(url);
   if(blob instanceof Blob)files['public'+url]=new Uint8Array(await blob.arrayBuffer());
   else{const response=await fetch(base+url.slice(1));if(!response.ok)throw Error('Missing photo: '+url);files['public'+url]=new Uint8Array(await response.arrayBuffer());}
  }
  download('danny-recond-site-update-'+new Date().toLocaleDateString('en-CA')+'.zip',new Blob([zipSync(files,{level:6})],{type:'application/zip'}));
  draftMeta.exportFingerprint=computeFingerprint(doc);
  draftMeta.exportGeneratedAt=nowIso;
  await writeLocal('inventory',{document:doc,updatedAt:draftMeta.updatedAt||nowIso,exportFingerprint:draftMeta.exportFingerprint,exportGeneratedAt:draftMeta.exportGeneratedAt});
  syncStatusBanner();
  toast('Export ZIP generated for Cloudflare Pages & GitHub Pages.');
 }catch(error){toast('Export failed: '+error.message,true);}
 finally{busy=false;b.disabled=false;b.textContent='Publish options';}
}
$('#exportUpdate').onclick=()=>activate('advanced');$('#exportUpdate').textContent=previewEditor?'Backups & export':'Publish options';
if($('#exportHelp'))$('#exportHelp').onclick=()=>confirmAction('How publishing works (Local → Export ZIP → Cloudflare / GitHub Pages)','1. Auto-Saved in Browser: All edits to vehicles, XPEL/3M tint packages, and deliveries save immediately in your browser.\n2. Preview Anytime: Click “Preview showroom” to inspect your changes on the website.\n3. Publish to Cloudflare Pages or GitHub Pages: Click “Export site update” to download a ZIP containing data/public-site.json, data/inventory-workbench.json, and public/assets/uploads/*. In Car-Recond-Japan, copy those folders into gemini-site/ and commit to deploy.');
$('#openPreview').onclick=async()=>{if(editorDirty)return toast('Save your current edits before opening a preview.',true);if(busy)return toast('Wait for the photos to finish.');try{await writeLocal('preview',publicSnapshot(doc));location.href=(view==='services'?base+'services/':base)+'?local-preview=1';}catch(error){toast(error.message,true);}};
window.addEventListener('beforeunload',e=>{if(busy||editorDirty){e.preventDefault();e.returnValue='';}});
try{
 let stored;
 try{stored=await readLocal('inventory');}catch{}
 let source=stored?.document;
 if(stored){
  draftMeta={updatedAt:stored.updatedAt||null,exportFingerprint:stored.exportFingerprint||null,exportGeneratedAt:stored.exportGeneratedAt||null};
 }
 if(!source){
  try{
   const response=await fetch(base+'inventory-workbench.json',{cache:'no-store'});
   if(response.ok)source=(await response.json()).document;
  }catch{}
 }
 if(!source)source=window.CMS_DATA;
 if(!source)throw Error('Could not load the website inventory. Refresh to try again.');
 if(!previewEditor)try{const response=await fetch('/api/owner/content',{cache:'no-store',signal:AbortSignal.timeout(6000)});if(response.ok){const remote=await response.json();cloudReady=true;serverRevision=remote.draft?.revision||0;publishedRevision=remote.published?.revision||0;lastPublishedAt=remote.published?.updatedAt||null;pendingDraftChanges=remote.draft?.pendingChanges??serverRevision!==publishedRevision;publishedVehicleIds=new Set((remote.published?.document?.vehicles||[]).map(v=>v.id));if(remote.draft?.document)source=remote.draft.document;cloudStatus=!pendingDraftChanges&&serverRevision===publishedRevision?'Website is up to date':'Cloud draft saved';}}catch{}
 doc=normalizeDocument(source);
 applyTheme();initOwnerNavigation();
 syncStatusBanner();
 render();
}catch(error){content.innerHTML=`<section class="wb-panel empty-state"><h2>Inventory could not load</h2><p>${esc(error.message)}</p><button class="button" onclick="location.reload()">Try again</button></section>`;}

async function uploadReport(file){
 if(!file||busy)return;captureForm();const target=editing;busy=true;
 document.querySelectorAll('[data-nav],#openPreview,#exportUpdate,#vehicleForm input,#vehicleForm button,#vehicleForm select,#vehicleForm textarea').forEach(el=>el.disabled=true);
 try{const {blob,extension}=await prepareReportFile(file);
 const url=cloudReady?await uploadCloudMedia(blob):'/assets/uploads/'+crypto.randomUUID()+extension;await writeLocal(url,blob);target.auctionReport={url,name:file.name};target.conditionExample=false;editorDirty=true;toast('Report attached. Save this vehicle before previewing or exporting.');
 }catch(error){toast(error.message,true);}finally{busy=false;document.querySelectorAll('[data-nav],#openPreview,#exportUpdate').forEach(el=>el.disabled=false);render();}
}



if($('#wbThemeToggle'))$('#wbThemeToggle').onclick=()=>{const value=saveWorkbenchTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');const select=$('#workbenchThemeSelect');if(select)select.value=value;};
function initOwnerNavigation(){
 $('#pageHeading').textContent='Overview';
 document.querySelector('.wb-sidebar').outerHTML=ownerSidebarMarkup(base,view);
 bindSidebarToggle();
 bindThemeControls();
 $('#exportUpdate').classList.add('quiet');
 if($('#exportHelp'))$('#exportHelp').textContent='Publishing help';if($('#exportHelp'))$('#exportHelp').onclick=()=>confirmAction('Save, preview, publish','Save keeps your draft in your account. Preview shows your draft in this browser. Publish website updates the public Cloudflare site for every visitor. Advanced Studio contains a downloadable backup and one-version rollback.');
}
function overviewMarkup(){
 const count=status=>doc.vehicles.filter(v=>v.status===status).length;
 const counts={available:count('available'),booked:count('reserved'),sold:count('sold'),drafts:count('draft')};
 window.dannyOwnerCounts=counts;
 const totalCars=Math.max(1,counts.available+counts.booked+counts.sold+counts.drafts);
 const availCars=doc.vehicles.filter(v=>v.status==='available');
 const bookedCars=doc.vehicles.filter(v=>v.status==='reserved');
 const availValue=availCars.reduce((s,v)=>s+(Number(v.priceRm)||0),0);
 const bookedValue=bookedCars.reduce((s,v)=>s+(Number(v.priceRm)||0),0);
 const pricedAvail=availCars.filter(v=>v.priceRm!=null&&v.priceRm>0);
 const avgPrice=pricedAvail.length?Math.round(availValue/pricedAvail.length):0;
 const missing=availCars.filter(v=>!v.coverImageUrl&&!v.gallery?.length).length;
 const examples=doc.vehicles.filter(v=>v.conditionExample).length;
 const readyCount=availCars.filter(v=>(v.coverImageUrl||v.gallery?.length)&&!v.conditionExample).length;
 const readinessPct=availCars.length?Math.round((readyCount/availCars.length)*100):100;
 const publishedAt=lastPublishedAt?'Last published '+esc(new Date(lastPublishedAt).toLocaleString()):'Local & cloud workspace ready';

 // Brand distribution data
 const brandMap=new Map();
 for(const v of doc.vehicles.filter(x=>x.status!=='archived')){
  const b=v.make||'Other';
  const entry=brandMap.get(b)||{name:b,count:0,available:0,value:0};
  entry.count+=1;
  if(v.status==='available')entry.available+=1;
  entry.value+=(Number(v.priceRm)||0);
  brandMap.set(b,entry);
 }
 const brandList=[...brandMap.values()].sort((a,b)=>b.count-a.count||b.value-a.value).slice(0,6);
 const maxBrandCount=Math.max(1,...brandList.map(b=>b.count));

 // Price tier distribution data
 const tiers=[
  {label:'Under RM 200k',min:0,max:199999,count:0,color:'var(--mint)'},
  {label:'RM 200k – 350k',min:200000,max:349999,count:0,color:'var(--price-accent)'},
  {label:'RM 350k – 500k',min:350000,max:499999,count:0,color:'#3b82f6'},
  {label:'RM 500k+',min:500000,max:Infinity,count:0,color:'#8b5cf6'},
 ];
 for(const v of doc.vehicles.filter(x=>x.status!=='archived'&&x.priceRm!=null)){
  const p=Number(v.priceRm)||0;
  const t=tiers.find(tier=>p>=tier.min&&p<=tier.max);
  if(t)t.count+=1;
 }
 const maxTierCount=Math.max(1,...tiers.map(t=>t.count));

 const stackedSegments=[
  {key:'available',status:'available',label:'Available',count:counts.available,color:'var(--mint)'},
  {key:'booked',status:'reserved',label:'Booked',count:counts.booked,color:'var(--price-accent)'},
  {key:'sold',status:'sold',label:'Sold',count:counts.sold,color:'#b42d45'},
  {key:'drafts',status:'draft',label:'Drafts',count:counts.drafts,color:'var(--muted)'},
 ];

 // Recent Activity data with price/status trend indicators
 const allActivities=buildRecentActivities();
 const filteredActivities=allActivities.filter(item=>overviewActivityFilter==='all'?true:item.kind===overviewActivityFilter);

 // Showroom Spotlight Deck data (Surprise Interactive 3D-Tilt Stage)
 const spotlightPool=doc.vehicles.filter(v=>v.status!=='archived');
 if(!overviewSpotlightId||!spotlightPool.some(v=>v.id===overviewSpotlightId)){
  const preferred=spotlightPool.find(v=>v.status==='available'&&(v.coverImageUrl||v.gallery?.length))||spotlightPool[0];
  overviewSpotlightId=preferred?.id||'';
 }
 const spotCar=spotlightPool.find(v=>v.id===overviewSpotlightId)||spotlightPool[0]||null;
 const spotCover=spotCar?staticWbSrc(spotCar.coverImageUrl||spotCar.gallery?.[0]?.url||''):'';
 const spotMonthly=spotCar&&spotCar.priceRm?estimate(spotCar,doc.finance):null;
 const spotBadges=spotCar?vehicleSpecialBadges(spotCar,doc.homepage):[];

 const spotlightDeckMarkup=spotCar?`<section class="wb-panel wb-spotlight-deck" id="wbSpotlightDeck" aria-label="Interactive Showroom Spotlight Command Deck">
  <div class="wb-spotlight-grid">
   <div class="wb-spotlight-stage" id="wbSpotlightStage">
    <div class="wb-spotlight-glare" aria-hidden="true"></div>
    <div class="wb-spotlight-photo-wrap">
     ${spotCover?`<img src="${esc(spotCover)}" data-source="${esc(spotCar.coverImageUrl||spotCar.gallery?.[0]?.url||'')}" alt="${esc(spotCar.make+' '+spotCar.model)}" class="wb-spotlight-img">`:`<div class="wb-spotlight-placeholder">${icon('photo')}<span>No cover photo</span></div>`}
     <div class="wb-spotlight-overlay-top">
      <span class="wb-spotlight-status is-${esc(spotCar.status)}">● ${esc(statusName(spotCar.status))}</span>
      <div class="wb-spotlight-chips">
       ${spotCar.auctionGrade?`<span class="wb-spotlight-chip">Grade ${esc(spotCar.auctionGrade)}${esc(spotCar.interiorGrade||'')}</span>`:''}
       ${spotBadges.slice(0,2).map(b=>`<span class="wb-spotlight-chip is-gold">${esc(b)}</span>`).join('')}
      </div>
     </div>
     <div class="wb-spotlight-overlay-bottom">
      <div>
       <small class="wb-spotlight-code">STOCK #${esc(spotCar.stockId)} · ${esc(spotCar.location||'Glenmarie')}</small>
       <h3 class="wb-spotlight-title">${spotCar.year||spotCar.manufactureYear||''} ${esc(spotCar.make)} ${esc(spotCar.model)}</h3>
       <p class="wb-spotlight-sub">${esc(spotCar.variant||spotCar.body||'Japan Recond')} · ${esc(spotCar.transmission||'Auto')}${spotCar.mileageKm!=null?` · ${Number(spotCar.mileageKm).toLocaleString('en-MY')} km`:''}</p>
      </div>
      <div class="wb-spotlight-price-block">
       <strong>${money(spotCar.priceRm)}</strong>
       <small>${spotMonthly?`≈ ${money(spotMonthly)} / mo`:'Custom financing'}</small>
      </div>
     </div>
    </div>
   </div>
   <div class="wb-spotlight-controls">
    <div class="wb-spotlight-head">
     <div>
      <span class="wb-widget-eyebrow">✦ INTERACTIVE SHOWROOM COMMAND DECK</span>
      <h3>Live Vehicle Spotlight &amp; Instant Tuner</h3>
      <p>Hover the 3D stage to inspect, or tune price &amp; status below — every adjustment updates your live KPIs and logs to Recent Activity automatically.</p>
     </div>
     <button type="button" class="button quiet small wb-surprise-btn" data-spotlight-surprise title="Spotlight a random standout vehicle">✦ Surprise Pick</button>
    </div>
    <div class="wb-spotlight-tuner">
     <div class="wb-tuner-box">
      <span class="wb-tuner-label">Instant Price Adjustment (Logs Trend)</span>
      <div class="wb-tuner-actions">
       <button type="button" class="wb-tune-btn is-down" data-spotlight-price-step="-2000" data-vehicle-id="${esc(spotCar.id)}">▼ −RM 2,000</button>
       <strong class="wb-tuner-current">${money(spotCar.priceRm)}</strong>
       <button type="button" class="wb-tune-btn is-up" data-spotlight-price-step="2000" data-vehicle-id="${esc(spotCar.id)}">▲ +RM 2,000</button>
      </div>
     </div>
     <div class="wb-tuner-box">
      <span class="wb-tuner-label">1-Click Status Switch</span>
      <div class="wb-tuner-actions">
       ${[['available','Available'],['reserved','Booked'],['sold','Sold']].map(([st,lbl])=>`<button type="button" class="wb-tune-status ${spotCar.status===st?'is-active '+st:''}" data-spotlight-status="${st}" data-vehicle-id="${esc(spotCar.id)}">${lbl}</button>`).join('')}
      </div>
     </div>
    </div>
    <div class="wb-spotlight-carousel" role="tablist" aria-label="Select spotlight vehicle">
     ${spotlightPool.slice(0,8).map(v=>{
      const thumb=staticWbSrc(v.coverImageUrl||v.gallery?.[0]?.url||'');
      const active=v.id===spotCar.id;
      return `<button type="button" role="tab" aria-selected="${active}" class="wb-spot-thumb ${active?'is-active':''}" data-spotlight-select="${esc(v.id)}">
       ${thumb?`<img src="${esc(thumb)}" data-source="${esc(v.coverImageUrl||v.gallery?.[0]?.url||'')}" alt="${esc(v.make+' '+v.model)}">`:`<span class="wb-spot-thumb-fallback">${esc((v.make||'D')[0])}</span>`}
       <span class="wb-spot-thumb-meta">
        <strong>${esc(v.make)} ${esc(v.model)}</strong>
        <small>${money(v.priceRm)}</small>
       </span>
      </button>`;
     }).join('')}
    </div>
    <div class="wb-spotlight-foot">
     <button type="button" class="button small" data-edit="${esc(spotCar.id)}">Open full 3-step editor →</button>
     <button type="button" class="button quiet small" data-photos="${esc(spotCar.id)}">${icon('photo')} Manage ${spotCar.gallery?.length||0} photos</button>
     <button type="button" class="button quiet small" data-fb-post="${esc(spotCar.id)}">${icon('share')} FB Ad</button>
    </div>
   </div>
  </div>
 </section>`:'';

 const widgets={
  activity:`<section class="wb-panel wb-overview-widget" data-overview-widget="activity">
   <div class="wb-widget-head">
    <div>
     <span class="wb-widget-eyebrow">LIVE AUDIT &amp; MOVEMENT FEED</span>
     <h3>Recent Activity &amp; Price/Status Trends</h3>
    </div>
    <div class="wb-widget-controls">
     <div class="wb-chart-tabs" role="tablist" aria-label="Filter recent activity">
      <button type="button" role="tab" class="wb-chart-tab ${overviewActivityFilter==='all'?'is-active':''}" data-activity-filter="all">All</button>
      <button type="button" role="tab" class="wb-chart-tab ${overviewActivityFilter==='price'?'is-active':''}" data-activity-filter="price">Price</button>
      <button type="button" role="tab" class="wb-chart-tab ${overviewActivityFilter==='status'?'is-active':''}" data-activity-filter="status">Status</button>
      <button type="button" role="tab" class="wb-chart-tab ${overviewActivityFilter==='ad'?'is-active':''}" data-activity-filter="ad">FB Ads</button>
     </div>
     <span class="wb-drag-pill" title="Drag to reorder panel">⋮⋮ Drag</span>
    </div>
   </div>
   <div class="wb-activity-list" role="list">
    ${filteredActivities.slice(0,6).map(act=>{
     const thumb=staticWbSrc(act.cover);
     let trendBadge='',summaryLine='';
     if(act.kind==='price'){
      const delta=Number(act.delta)||0;
      const isUp=delta>=0;
      const pct=act.prevPrice?Math.abs((delta/act.prevPrice)*100).toFixed(1):'1.0';
      const sign=isUp?'+':'−';
      trendBadge=`<span class="wb-trend-badge ${isUp?'is-up':'is-down'}" title="${isUp?'Price increased':'Price reduced / value offer'}">${isUp?'▲':'▼'} ${sign}RM ${Math.abs(delta).toLocaleString('en-MY')} (${pct}%)</span>`;
      summaryLine=`Price adjusted from <s>${money(act.prevPrice)}</s> to <strong>${money(act.nextPrice)}</strong>`;
     }else if(act.kind==='ad'){
      const adLabel=FB_AD_PRESETS.find(p=>p.id===act.campaign)?.label||'Facebook Ad';
      trendBadge=`<span class="wb-trend-badge is-ad">📣 ${esc(adLabel)}</span>`;
      summaryLine=`Synced Facebook Ad link &amp; copy prepared${act.priceRm?` · ${money(act.priceRm)}`:''}`;
     }else if(act.kind==='stock'){
      const st=act.status||'available';
      const stClass=st==='available'?'is-avail':st==='reserved'?'is-booked':'is-sold';
      trendBadge=`<span class="wb-trend-badge ${stClass}">${esc(statusName(st))}</span>`;
      summaryLine=`Active showroom unit${act.priceRm?` · Quoted at ${money(act.priceRm)}`:''}`;
     }else{
      const nextSt=act.nextStatus||act.status||'available';
      const prevSt=act.prevStatus||'draft';
      const stClass=nextSt==='available'?'is-avail':nextSt==='reserved'?'is-booked':'is-sold';
      const stIcon=nextSt==='available'?'✓':nextSt==='reserved'?'●':'★';
      trendBadge=`<span class="wb-trend-badge ${stClass}">${stIcon} ${esc(statusName(prevSt))} → ${esc(statusName(nextSt))}</span>`;
      summaryLine=`Status updated to <strong>${esc(statusName(nextSt))}</strong>${act.priceRm?` · Listed at ${money(act.priceRm)}`:''}`;
     }
     return `<button type="button" role="listitem" class="wb-activity-row" data-activity-edit="${esc(act.vehicleId)}" title="Click to open ${esc(act.title)}">
      <div class="wb-activity-avatar">
       ${thumb?`<img src="${esc(thumb)}" data-source="${esc(act.cover)}" alt="${esc(act.title)}">`:`<span>${esc((act.title||'D')[0])}</span>`}
      </div>
      <div class="wb-activity-body">
       <div class="wb-activity-top">
        <strong>${esc(act.title)} <code class="wb-activity-code">#${esc(act.stockId)}</code></strong>
        <small class="wb-activity-time">${esc(act.timeLabel||'Recent')}</small>
       </div>
       <div class="wb-activity-bottom">
        <span class="wb-activity-desc">${summaryLine}</span>
        ${trendBadge}
       </div>
      </div>
     </button>`;
    }).join('')||'<p class="muted">No matching activity records yet.</p>'}
   </div>
  </section>`,
  portfolio:`<section class="wb-panel wb-overview-widget" data-overview-widget="portfolio">
   <div class="wb-widget-head">
    <div>
     <span class="wb-widget-eyebrow">PORTFOLIO &amp; STOCK COMPOSITION</span>
     <h3>Showroom Valuation &amp; Status Mix</h3>
    </div>
    <span class="wb-drag-pill" title="Drag to reorder panel">⋮⋮ Drag</span>
   </div>
   <div class="wb-portfolio-metrics">
    <div class="wb-metric-box">
     <span>Available Stock Value</span>
     <strong>${money(availValue)}</strong>
     <small>${counts.available} units ready for immediate viewing</small>
    </div>
    <div class="wb-metric-box">
     <span>Average Asking Price</span>
     <strong>${avgPrice?money(avgPrice):'—'}</strong>
     <small>Booked pipeline: ${money(bookedValue)}</small>
    </div>
    <div class="wb-metric-box">
     <span>Listing Readiness</span>
     <strong>${readinessPct}%</strong>
     <small>${missing?`${missing} missing cover photo`:'All covers complete'}</small>
    </div>
   </div>
   <div class="wb-composition-block">
    <div class="wb-composition-head">
     <span>Interactive Stock Status Ratio (Click any segment to filter)</span>
     <strong>${doc.vehicles.length} total vehicles</strong>
    </div>
    <div class="wb-stacked-bar" role="group" aria-label="Stock composition bar">
     ${stackedSegments.map(seg=>{
      const pct=Math.round((seg.count/totalCars)*100);
      return seg.count>0?`<button type="button" class="wb-stacked-seg" data-status-jump="${seg.status}" style="width:${Math.max(6,pct)}%;background:${seg.color}" title="${seg.label}: ${seg.count} (${pct}%)"></button>`:'';
     }).join('')}
    </div>
    <div class="wb-stacked-legend">
     ${stackedSegments.map(seg=>{
      const pct=Math.round((seg.count/totalCars)*100);
      return `<button type="button" class="wb-legend-pill" data-status-jump="${seg.status}"><i style="background:${seg.color}"></i><span>${seg.label}</span><strong>${seg.count}</strong><small>${pct}%</small></button>`;
     }).join('')}
    </div>
   </div>
  </section>`,
  distribution:`<section class="wb-panel wb-overview-widget" data-overview-widget="distribution">
   <div class="wb-widget-head">
    <div>
     <span class="wb-widget-eyebrow">INVENTORY ANALYTICS GRAPH</span>
     <h3>Brand &amp; Price Bracket Breakdown</h3>
    </div>
    <div class="wb-widget-controls">
     <div class="wb-chart-tabs" role="tablist">
      <button type="button" role="tab" class="wb-chart-tab ${overviewChartTab==='brands'?'is-active':''}" data-chart-tab="brands">By Brand</button>
      <button type="button" role="tab" class="wb-chart-tab ${overviewChartTab==='prices'?'is-active':''}" data-chart-tab="prices">By Price Tier</button>
     </div>
     <span class="wb-drag-pill" title="Drag to reorder panel">⋮⋮ Drag</span>
    </div>
   </div>
   ${overviewChartTab==='brands'?`<div class="wb-bar-chart" aria-label="Vehicles by brand">
    ${brandList.map(b=>{
     const pct=Math.round((b.count/maxBrandCount)*100);
     return `<button type="button" class="wb-bar-row" data-brand-jump="${esc(b.name)}" title="Click to filter ${esc(b.name)} vehicles">
      <div class="wb-bar-label">
       <strong>${esc(b.name)} <span class="wb-bar-jump-cue">Filter →</span></strong>
       <span>${b.available} avail · ${b.count} total · ${money(b.value)}</span>
      </div>
      <div class="wb-bar-track"><span class="wb-bar-fill" style="width:${Math.max(8,pct)}%"></span></div>
     </button>`;
    }).join('')||'<p class="muted">No vehicles in stock yet.</p>'}
   </div>`:`<div class="wb-bar-chart" aria-label="Vehicles by price bracket">
    ${tiers.map(t=>{
     const pct=Math.round((t.count/maxTierCount)*100);
     return `<div class="wb-bar-row is-static">
      <div class="wb-bar-label">
       <strong>${esc(t.label)}</strong>
       <span>${t.count} vehicle${t.count===1?'':'s'} (${Math.round((t.count/totalCars)*100)}% of stock)</span>
      </div>
      <div class="wb-bar-track"><span class="wb-bar-fill" style="width:${t.count?Math.max(8,pct):0}%;background:${t.color}"></span></div>
     </div>`;
    }).join('')}
   </div>`}
  </section>`,
  visitors:`<section class="wb-panel owner-visitors wb-overview-widget" data-overview-widget="visitors">
   <div class="owner-overview-heading">
    <div>
     <span class="wb-widget-eyebrow">SHOWROOM TRAFFIC &amp; AUDIENCE</span>
     <h3>Website Visitors</h3>
     <p>Real visits to your showroom across devices and regions</p>
    </div>
    <div class="wb-widget-controls">
     <button type="button" class="button quiet small" id="refreshVisitorStats">Refresh</button>
     <span class="wb-drag-pill" title="Drag to reorder panel">⋮⋮ Drag</span>
    </div>
   </div>
   <div id="ownerVisitorStats" aria-live="polite">Loading visitor statistics…</div>
  </section>`,
  tasks:`<div class="owner-task-grid wb-overview-widget" data-overview-widget="tasks">
   <section class="wb-panel">
    <div class="wb-widget-head">
     <div>
      <span class="wb-widget-eyebrow">QUICK WORKFLOWS</span>
      <h3>Your next actions</h3>
     </div>
     <span class="wb-drag-pill" title="Drag to reorder panel">⋮⋮ Drag</span>
    </div>
    <div class="owner-task-list">
     <button data-owner-nav="inventory"><span>Manage ${doc.vehicles.length} vehicles</span><span aria-hidden="true">→</span></button>
     <button data-owner-nav="edit"><span>+ Add a new recond vehicle</span><span aria-hidden="true">→</span></button>
     <button data-owner-nav="homepage"><span>Update homepage banner, headline &amp; layout</span><span aria-hidden="true">→</span></button>
     <button data-owner-nav="deliveries"><span>Add a customer handover (${(doc.stories||[]).filter(s=>s.published).length} live)</span><span aria-hidden="true">→</span></button>
     <button data-owner-nav="services"><span>Update XPEL &amp; 3M tinting price sheets</span><span aria-hidden="true">→</span></button>
    </div>
   </section>
   <section class="wb-panel">
    <div class="wb-widget-head">
     <div>
      <span class="wb-widget-eyebrow">QUALITY AUDIT</span>
      <h3>Before publishing</h3>
     </div>
    </div>
    <div class="wb-checklist">
     <div class="wb-check-item ${missing?'is-warn':'is-ok'}">
      <span class="wb-check-icon">${missing?'!':'✓'}</span>
      <div>
       <strong>${missing?`${missing} available vehicle(s) need a cover photo`:'All available vehicles have a cover photo'}</strong>
       <p>Every public vehicle requires at least 1 clear exterior cover photo before publishing.</p>
      </div>
     </div>
     <div class="wb-check-item ${examples?'is-warn':'is-ok'}">
      <span class="wb-check-icon">${examples?'!':'✓'}</span>
      <div>
       <strong>${examples?`${examples} vehicle(s) still use example grades`:'All vehicle grades verified'}</strong>
       <p>Replace demonstration condition notices with each car’s actual auction sheet grade.</p>
      </div>
     </div>
    </div>
    <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
     <button class="button quiet small" data-owner-nav="inventory">Review vehicles</button>
     <button class="button quiet small" data-owner-nav="media">Open Media Library</button>
    </div>
   </section>
  </div>`
 };

 const defaultOrder=['activity','portfolio','distribution','visitors','tasks'];
 let savedOrder=[...defaultOrder];
 try{
  const parsed=JSON.parse(localStorage.getItem('danny-wb-overview-order')||'null');
  if(Array.isArray(parsed)&&parsed.every(k=>widgets[k])){
   const merged=[...parsed];
   for(const k of defaultOrder)if(!merged.includes(k))merged.unshift(k);
   savedOrder=merged;
  }
 }catch{}

 const openDrafts=doc.vehicles.filter(v=>v.status==='draft').slice(-3).reverse();
 return `<section class="owner-overview">
  <div class="owner-overview-heading">
   <div>

    <h2>Manage your stock</h2>
    <p class="owner-last-published">${publishedAt}</p>
   </div>
   <div style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="button" data-owner-nav="edit">${icon('plus')} Add vehicle</button>
    <button class="button quiet" data-owner-nav="inventory">View vehicles →</button>
   </div>
  </div>
  <div id="ownerCountMount" class="owner-count-mount">
   <div class="owner-count-grid">
    <div class="owner-count-card"><span>Available</span><strong>${counts.available}</strong></div>
    <div class="owner-count-card"><span>Booked</span><strong>${counts.booked}</strong></div>
    <div class="owner-count-card"><span>Sold</span><strong>${counts.sold}</strong></div>
    <div class="owner-count-card"><span>Drafts</span><strong>${counts.drafts}</strong></div>
   </div>
  </div>
  ${openDrafts.length?'<section class="owner-resume" aria-labelledby="ownerResumeTitle"><h3 id="ownerResumeTitle">Continue a draft</h3><ul>'+openDrafts.map(car=>'<li><button class="button quiet" data-edit="'+esc(car.id)+'"><span>'+esc([car.make,car.model].filter(Boolean).join(' ')||'Untitled vehicle')+'</span><small>'+esc(car.stockId)+'</small><span aria-hidden="true">→</span></button></li>').join('')+'</ul></section>':''}
  <details class="owner-reports" id="ownerReports" ${ownerReportsOpen?'open':''}>
   <summary>Reports and quick tools</summary>
   <div class="wb-overview-widgets" id="overviewWidgetsGrid">${savedOrder.map(k=>widgets[k]).join('')}</div>
   ${spotlightDeckMarkup}
  </details>
 </section>`;
}
function adsSyncMarkup(){
 const pool=doc.vehicles.filter(v=>v.status!=='archived');
 if(!adsSelectedId||!pool.some(v=>v.id===adsSelectedId)){
  adsSelectedId=(pool.find(v=>v.status==='available')||pool[0])?.id||'';
 }
 const selectedCar=pool.find(v=>v.id===adsSelectedId)||pool[0]||null;
 const liveOrigin=resolveLiveOrigin(document);
 const campaignData=selectedCar?buildFacebookAdCampaignData(selectedCar,doc.profile,liveOrigin,{campaign:adsCampaign,promoHeadline:adsPromo,lang:adsLang,tone:adsTone,includeMonthly:adsIncludeMonthly,finance:doc.finance,includeDraftLink:true}):null;
 const mpFields=selectedCar?buildMarketplaceListingFields(selectedCar,doc.profile,liveOrigin,doc.finance):null;
 const launches=readCampaignLaunches();
 const topAdMap=new Map((analyticsSnapshot?.topAdVehicles||[]).map(item=>[String(item.name||'').toLowerCase(),Number(item.count)||0]));
 const findAdClicks=v=>{
  const code=(v.stockId||'').toLowerCase(),id=(v.id||'').toLowerCase();
  let clicks=0;
  for(const [name,cnt] of topAdMap){
   if((code&&name.includes('#'+code))||(id&&name.includes(id)))clicks+=cnt;
  }
  return clicks;
 };
 const diagnosticsList=pool.map(v=>({vehicle:v,diag:diagnoseVehicleForFacebook(v)}));
 const readyCount=diagnosticsList.filter(d=>d.diag.ready).length;
 const attentionCount=diagnosticsList.length-readyCount;
 const avgScore=diagnosticsList.length?Math.round(diagnosticsList.reduce((acc,d)=>acc+d.diag.score,0)/diagnosticsList.length):100;
 const fbClicks=Number(analyticsSnapshot?.fbClicks)||0;
 const fbLeads=Number(analyticsSnapshot?.fbLeads)||0;
 const leadsTotal=Number(analyticsSnapshot?.leadsTotal)||0;
 const convPct=fbClicks>0?Math.round((fbLeads/fbClicks)*100):0;
 const catalogCsvUrl=`${liveOrigin.replace(/\/+$/,'')}/api/facebook/catalog.csv`;
 const catalogJsonUrl=`${liveOrigin.replace(/\/+$/,'')}/api/facebook/catalog.json`;
 const pixelId=doc.profile?.facebookPixelId||'';
 const filteredMatrix=diagnosticsList.filter(({diag})=>adsMatrixFilter==='ready'?diag.ready:adsMatrixFilter==='attention'?!diag.ready:true);
 const isPending=cloudReady&&pendingDraftChanges;
 const isSelectedLive=selectedCar&&['available','reserved','sold'].includes(selectedCar.status);
 return `<section class="wb-ads-studio">
  <div class="wb-hook-bar ${isPending?'is-cold':''}">
   <div class="wb-hook-copy">
    <span class="wb-hook-eyebrow">FACEBOOK ADS · META CATALOG · WHATSAPP CONVERSION SUITE</span>
    <strong>${isPending?'Draft edits waiting to publish — publish below so your Facebook Ads, OpenGraph cards, and Meta Catalog feed reflect the latest stock.':`Connected live domain: ${esc(liveOrigin)} · Dynamic OpenGraph cards & Meta Automotive Catalog sync automatically.`}</strong>
   </div>
   <div class="wb-hook-actions">
    ${cloudReady?`<button type="button" class="button small" id="adsPublishNow">${icon('check')} ${isPending?'Publish Latest Stock Now':'Re-sync Live Stock'}</button>`:''}
    <button type="button" class="button small quiet" data-action="export">Export ZIP Update</button>
    <button type="button" class="button small quiet" id="adsRefreshStats">Refresh Funnel</button>
   </div>
  </div>
  <div class="wb-fb-kpi-strip" aria-label="Facebook Ads & Catalog Performance">
   <div class="wb-fb-kpi">
    <span>Catalog Readiness</span>
    <strong>${readyCount} / ${diagnosticsList.length}</strong>
    <small>${avgScore}% feed health · ${attentionCount?`${attentionCount} need attention`:'All units ready'}</small>
   </div>
   <div class="wb-fb-kpi">
    <span>Facebook Ad Clicks (30d)</span>
    <strong>${fbClicks.toLocaleString('en-MY')}</strong>
    <small>Tracked via UTM &amp; fbclid</small>
   </div>
   <div class="wb-fb-kpi">
    <span>WhatsApp Ad Leads (30d)</span>
    <strong>${fbLeads.toLocaleString('en-MY')}</strong>
    <small>${fbClicks>0?`${convPct}% click-to-WhatsApp`:`${leadsTotal} total showroom leads`}</small>
   </div>
   <div class="wb-fb-kpi">
    <span>Meta Pixel &amp; Catalog Feed</span>
    <strong>${pixelId?'Pixel Active':'Feed Live'}</strong>
    <small>${pixelId?`ID #${esc(pixelId)}`:'Set Pixel ID below for ViewContent/Lead'}</small>
   </div>
  </div>
  <section class="wb-panel wb-catalog-bar">
   <div class="wb-catalog-info">
    <span class="wb-widget-eyebrow">META COMMERCE MANAGER · AUTOMOTIVE INVENTORY ADS (AIA) FEED</span>
    <strong>Scheduled Data Feed URL &amp; Browser Pixel</strong>
    <p>Paste the CSV feed URL into Meta Commerce Manager → Data Sources → Scheduled Feed so Carousel &amp; Dynamic Retargeting ads stay synced with your showroom prices and availability.</p>
   </div>
   <div class="wb-catalog-controls">
    <div class="fb-link-row">
     <input id="adsCatalogCsvUrl" type="text" readonly value="${esc(catalogCsvUrl)}" aria-label="Meta Automotive Catalog CSV Feed URL">
     <button type="button" class="button quiet small" id="adsCopyCatalogUrlBtn">Copy Feed URL</button>
     <button type="button" class="button quiet small" id="adsDownloadCsvBtn">Download CSV</button>
     <a class="button quiet small" href="${esc(catalogJsonUrl)}" target="_blank" rel="noopener">JSON Feed ↗</a>
    </div>
    <div class="wb-pixel-inline">
     <label for="adsQuickPixelInput">Meta Pixel ID</label>
     <input id="adsQuickPixelInput" type="text" inputmode="numeric" pattern="[0-9]{8,24}" placeholder="Optional 15-digit Pixel ID (fires ViewContent &amp; Lead)" value="${esc(pixelId)}">
     <button type="button" class="button quiet small" id="adsSavePixelBtn">Save Pixel</button>
    </div>
   </div>
  </section>
  ${selectedCar&&campaignData?`<div class="wb-ads-grid">
   <section class="wb-panel" style="padding:22px">
    <div class="wb-widget-head" style="margin-bottom:14px">
     <div>
      <span class="wb-widget-eyebrow">01. CAMPAIGN, LANGUAGE &amp; DESTINATION BUILDER</span>
      <h3>Tracked Ad Link &amp; Multi-Language Hook</h3>
     </div>
     <span class="wb-trend-badge ${isSelectedLive?'is-avail':'is-booked'}">${isSelectedLive?'Live on Website':'Draft Only'}</span>
    </div>
    <div class="fb-sync-banner ${isSelectedLive?'is-live':'is-draft'}" style="margin-bottom:16px">
     <strong>${esc(selectedCar.manufactureYear||selectedCar.year||'')} ${esc(selectedCar.make)} ${esc(selectedCar.model)} (#${esc(selectedCar.stockId)}) · ${money(selectedCar.priceRm)}</strong>
     <span>${isSelectedLive?'Sharing or advertising this URL renders a rich vehicle OpenGraph card (photo, RM price & stock status) on Facebook & WhatsApp.':'Set status to Available or Booked and publish so Facebook Ad visitors can view this unit.'}</span>
    </div>
    <div class="fb-builder-grid">
     <label class="field">
      <span>Target Vehicle</span>
      <select id="adsVehicleSelect">
       ${pool.map(v=>`<option value="${esc(v.id)}" ${v.id===selectedCar.id?'selected':''}>${esc((v.year||v.manufactureYear||'')+' '+v.make+' '+v.model)} (#${esc(v.stockId)}) — ${v.status==='sold'?'SOLD':money(v.priceRm)}</option>`).join('')}
      </select>
     </label>
     <label class="field">
      <span>Facebook Ad Placement</span>
      <select id="adsCampaignSelect">
       ${FB_AD_PRESETS.map(p=>`<option value="${esc(p.id)}" ${p.id===adsCampaign?'selected':''}>${esc(p.label)}</option>`).join('')}
      </select>
     </label>
    </div>
    <div class="fb-lang-toolbar">
     <div class="fb-seg-group" role="group" aria-label="Ad copy language">
      ${FB_COPY_LANGUAGES.map(l=>`<button type="button" class="fb-seg-btn ${l.id===adsLang?'is-active':''}" data-ads-lang="${esc(l.id)}">${esc(l.label)}</button>`).join('')}
     </div>
     <label class="fb-inline-select">
      <span class="sr-only">Copy Tone</span>
      <select id="adsToneSelect" aria-label="Copy Tone">
       ${FB_COPY_TONES.map(t=>`<option value="${esc(t.id)}" ${t.id===adsTone?'selected':''}>${esc(t.label)}</option>`).join('')}
      </select>
     </label>
     <label class="fb-monthly-toggle">
      <input type="checkbox" id="adsMonthlyToggle" ${adsIncludeMonthly?'checked':''}>
      <span>Include monthly RM</span>
     </label>
    </div>
    <label class="field" style="margin-top:12px">
     <span>Promo Headline Hook (Optional)</span>
     <input id="adsPromoInput" type="text" value="${esc(adsPromo)}" placeholder="e.g. Fresh Arrival · Verified Grade 4.5A" maxlength="80">
    </label>
    <div class="fb-promo-chips">
     ${['Fresh Arrival','Verified Grade','Zero Deposit Option','Price Reduced','Low Mileage','Ready for Viewing'].map(tag=>`<button type="button" class="fb-promo-chip" data-ads-promo-chip="${esc(tag)}">+ ${esc(tag)}</button>`).join('')}
    </div>
    <div class="fb-link-box">
     <label for="adsGeneratedUrl">Tracked Facebook Destination URL (Dynamic OG Preview Ready)</label>
     <div class="fb-link-row">
      <input id="adsGeneratedUrl" type="text" readonly value="${esc(campaignData.adUrl)}">
      <button type="button" class="button quiet small" id="adsCopyUrlBtn">Copy URL</button>
      <a class="button quiet small" id="adsShareFbBtn" href="${esc(campaignData.shareUrl)}" target="_blank" rel="noopener">Share on FB ↗</a>
      <a class="button quiet small" id="adsOpenLanding" href="${esc(campaignData.adUrl)}" target="_blank" rel="noopener">Open ↗</a>
     </div>
    </div>
    <div class="wb-spotlight-foot" style="margin-top:14px">
     <a class="button quiet small" id="adsWhatsappTest" href="${esc(campaignData.whatsappUrl)}" target="_blank" rel="noopener">Test WhatsApp Ad Lead ↗</a>
     <button type="button" class="button quiet small" data-edit="${esc(selectedCar.id)}">Edit Car Specs &amp; Photos →</button>
    </div>
   </section>
   <section class="wb-panel wb-ads-right-panel" style="padding:22px;display:flex;flex-direction:column;gap:14px">
    <div class="wb-widget-head" style="margin-bottom:0">
     <div>
      <span class="wb-widget-eyebrow">02. CREATIVE PREVIEW, AD COPY &amp; MARKETPLACE</span>
      <h3>${adsRightTab==='preview'?'Live Facebook Ad Mockup':adsRightTab==='marketplace'?'1-Click Marketplace Listing Fields':'Ready-to-Post Primary Ad Copy'}</h3>
     </div>
     <div class="fb-seg-group" role="tablist" aria-label="Creative studio mode">
      <button type="button" class="fb-seg-btn ${adsRightTab==='preview'?'is-active':''}" data-ads-tab="preview">Visual Preview</button>
      <button type="button" class="fb-seg-btn ${adsRightTab==='copy'?'is-active':''}" data-ads-tab="copy">Ad Copy</button>
      <button type="button" class="fb-seg-btn ${adsRightTab==='marketplace'?'is-active':''}" data-ads-tab="marketplace">Marketplace</button>
     </div>
    </div>
    <div class="${adsRightTab==='preview'?'wb-ads-pane':'wb-ads-pane is-hidden'}" data-ads-pane="preview">
     <div class="fb-preview-toolbar">
      <div class="fb-seg-group" role="group" aria-label="Ad mockup format">
       <button type="button" class="fb-seg-btn ${adsPreviewFormat==='feed'?'is-active':''}" data-ads-format="feed">Feed Ad</button>
       <button type="button" class="fb-seg-btn ${adsPreviewFormat==='reels'?'is-active':''}" data-ads-format="reels">Reels 9:16</button>
       <button type="button" class="fb-seg-btn ${adsPreviewFormat==='marketplace'?'is-active':''}" data-ads-format="marketplace">Marketplace</button>
      </div>
      <button type="button" class="button small" id="adsCopyPostQuickBtn">Copy Full Ad Copy</button>
     </div>
     <div id="adsPreviewStage" class="fb-preview-stage">${renderFacebookAdPreviewMarkup(campaignData,selectedCar,doc.profile,adsPreviewFormat,base)}</div>
    </div>
    <div class="${adsRightTab==='copy'?'wb-ads-pane':'wb-ads-pane is-hidden'}" data-ads-pane="copy">
     <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px">
      <span class="field-hint">Headline: <strong id="adsSuggestedHeadline" style="color:var(--ink)">${esc(campaignData.headline)}</strong></span>
      <button type="button" class="button small" id="adsCopyPostBtn">Copy Full Ad Copy</button>
     </div>
     <textarea id="adsGeneratedCopy" rows="14" spellcheck="true" style="width:100%;min-height:285px">${esc(campaignData.postText)}</textarea>
     <p class="facebook-post-note" style="margin:8px 0 0">Switch EN / 中文 / BM / EN+中文 on the left to tailor your post for different buyer audiences.</p>
    </div>
    ${mpFields?`<div class="${adsRightTab==='marketplace'?'wb-ads-pane':'wb-ads-pane is-hidden'}" data-ads-pane="marketplace">
     <p class="field-hint" style="margin:0 0 10px">Click any field below to copy clean, formatted values directly into Facebook Marketplace → Create Vehicle Listing.</p>
     <div class="wb-mp-fields-grid">
      ${[['Listing Title (≤99 chars)',mpFields.title],['Price (MYR)',mpFields.price],['Year',mpFields.year],['Make & Model',`${mpFields.make} ${mpFields.model}`.trim()],['Mileage (km)',mpFields.mileageKm],['Transmission',mpFields.transmission],['Body Style & Colour',`${mpFields.bodyStyle}${mpFields.exteriorColor?' · '+mpFields.exteriorColor:''}`],['Showroom Location',mpFields.location]].map(([lbl,val])=>`<div class="wb-mp-field-card"><div><small>${esc(lbl)}</small><strong>${esc(val||'—')}</strong></div><button type="button" class="button quiet small" data-mp-copy="${esc(val||'')}" data-mp-label="${esc(lbl)}">Copy</button></div>`).join('')}
     </div>
     <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button type="button" class="button small" id="adsCopyMpDescBtn">Copy Marketplace Description</button>
      <a class="button quiet small" href="https://www.facebook.com/marketplace/create/vehicle" target="_blank" rel="noopener">Open FB Marketplace Create ↗</a>
     </div>
    </div>`:''}
   </section>
  </div>`:'<div class="wb-panel empty-state"><h3>Add a vehicle first</h3><p>Add or publish a vehicle to generate tracked Facebook Ad links.</p></div>'}
  <section class="wb-panel wb-ads-matrix" style="margin-top:20px;padding:22px">
   <div class="wb-widget-head" style="flex-wrap:wrap;gap:12px">
    <div>
     <span class="wb-widget-eyebrow">03. LIVE STOCK, CATALOG HEALTH &amp; PER-UNIT AD MATRIX</span>
     <h3>Sync Latest Prices, Availability &amp; Catalog Readiness</h3>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
     <div class="fb-seg-group" role="group" aria-label="Filter matrix by catalog readiness">
      <button type="button" class="fb-seg-btn ${adsMatrixFilter==='all'?'is-active':''}" data-ads-matrix-filter="all">All (${diagnosticsList.length})</button>
      <button type="button" class="fb-seg-btn ${adsMatrixFilter==='ready'?'is-active':''}" data-ads-matrix-filter="ready">Catalog Ready (${readyCount})</button>
      <button type="button" class="fb-seg-btn ${adsMatrixFilter==='attention'?'is-active':''}" data-ads-matrix-filter="attention">Needs Attention (${attentionCount})</button>
     </div>
    </div>
   </div>
   <div class="wb-ads-matrix-list">
    ${filteredMatrix.slice(0,24).map(({vehicle:v,diag})=>{
     const thumb=staticWbSrc(v.coverImageUrl);
     const adUrl=buildFacebookAdUrl(v,liveOrigin,adsCampaign,{includeUtm:true});
     const clicks=findAdClicks(v);
     const diagTip=[...diag.issues,...diag.warnings].join(' · ')||'Ready for Meta Automotive Catalog & Dynamic Ads';
     return `<div class="wb-ads-matrix-row ${v.id===adsSelectedId?'is-selected':''}">
      <button type="button" class="wb-vehicle" data-select-ad-car="${esc(v.id)}">
       ${thumb?`<img src="${esc(thumb)}" data-source="${esc(v.coverImageUrl)}" alt="${esc(v.make+' '+v.model)}" loading="lazy">`:`<span class="wb-photo-placeholder">${icon('photo')}</span>`}
       <span><strong>${v.year||''} ${esc(v.make)} ${esc(v.model)}</strong><small>#${esc(v.stockId)} · ${v.gallery.length} photos · <em class="wb-diag-inline ${diag.ready?'is-ready':'is-warn'}" title="${esc(diagTip)}">${diag.ready?`Ready ${diag.score}%`:esc(diag.issues[0]||'Check fields')}</em></small></span>
      </button>
      <div class="quick-status-pills" role="group" aria-label="Sync status for ${esc(v.stockId)}">
       ${[['available','Available'],['reserved','Booked'],['sold','Sold']].map(([st,lbl])=>`<button type="button" class="quick-status-btn ${v.status===st?'is-active '+st:''}" data-ads-status="${esc(v.id)}" data-status-val="${st}">${lbl}</button>`).join('')}
      </div>
      <label class="quick-price-field" aria-label="Sync price for ${esc(v.stockId)}">
       <span class="quick-price-prefix">RM</span>
       <input type="number" min="0" step="1000" class="quick-price-input" data-ads-price="${esc(v.id)}" value="${v.priceRm??''}" placeholder="Enquire">
      </label>
      <div class="wb-ads-clicks">
       <strong>${clicks}</strong>
       <small>ad clicks</small>
      </div>
      <div class="wb-ads-row-actions">
       <button type="button" class="button quiet small" data-copy-ad-url="${esc(v.id)}" data-ad-url="${esc(adUrl)}">Copy Link</button>
       <button type="button" class="button quiet small" data-fb-post="${esc(v.id)}">Ad Studio</button>
      </div>
     </div>`;
    }).join('')||'<div class="empty-state"><p>No vehicles match this catalog filter.</p></div>'}
   </div>
  </section>
  ${launches.length?`<section class="wb-panel" style="margin-top:20px;padding:22px">
   <div class="wb-widget-head" style="margin-bottom:12px">
    <div>
     <span class="wb-widget-eyebrow">04. RECENT LAUNCHED CAMPAIGN LINKS</span>
     <h3>Recently Copied &amp; Opened Facebook Ad Posts</h3>
    </div>
   </div>
   <div class="wb-launches-list">
    ${launches.slice(0,6).map(item=>`<div class="wb-launch-item">
     <div><strong>${esc(item.title||item.stockId)}</strong><small>${esc(FB_AD_PRESETS.find(p=>p.id===item.campaign)?.label||item.campaign)} · ${esc(new Date(item.at).toLocaleString())}</small></div>
     <a class="button quiet small" href="${esc(item.adUrl)}" target="_blank" rel="noopener">Verify Live Landing ↗</a>
    </div>`).join('')}
   </div>
  </section>`:''}
  <section class="wb-panel owner-visitors" style="margin-top:20px;padding:22px">
   <div class="owner-overview-heading" style="padding:0 0 12px">
    <div>
     <span class="wb-widget-eyebrow">LIVE ATTRIBUTION &amp; WHATSAPP CONVERSION FUNNEL</span>
     <h3>Facebook Ad Referral &amp; Lead Breakdown</h3>
    </div>
    <button type="button" class="button quiet small" id="refreshVisitorStats">Refresh</button>
   </div>
   <div id="ownerVisitorStats" aria-live="polite">Loading visitor statistics…</div>
  </section>
 </section>`;
}
function mediaLibraryMarkup(){return `<section><p class="eyebrow">YOUR VEHICLE PHOTOGRAPHY</p><h2>Media Library</h2><p class="owner-intro">Choose a vehicle to upload, reorder or frame its photographs. Original images stay intact.</p><div class="owner-media-grid">${doc.vehicles.map(v=>`<article>${v.coverImageUrl?`<img data-source="${esc(v.coverImageUrl)}" alt="${esc(v.make+' '+v.model)}">`:'<div class="photo-placeholder">No cover photo</div>'}<p><strong>${esc(v.make+' '+v.model)}</strong><br>${v.gallery.length} photos · ${esc(v.stockId)}</p><button class="button quiet small" data-owner-media="${esc(v.id)}">Manage photos</button></article>`).join('')}</div></section>`;}
function homepageEditorMarkup(){
 const isDeliveriesFirst=doc.homepage.sectionOrder==='deliveries-first';
 const seqItems=isDeliveriesFirst
  ?[['deliveries','Customer Deliveries & Handovers','Showcases owner handover photos & TikTok videos'],['inventory','Showroom Vehicle Inventory','Main filterable grid of available, booked & sold cars']]
  :[['inventory','Showroom Vehicle Inventory','Main filterable grid of available, booked & sold cars'],['deliveries','Customer Deliveries & Handovers','Showcases owner handover photos & TikTok videos']];
 return `<form id="ownerHomepageForm" class="wb-panel" style="padding:24px"><p class="eyebrow">HOMEPAGE EDITOR</p><h2>Let the cars lead.</h2><p class="owner-intro">Edit the content inside a designed layout. Drag sections to reorder, save a draft, preview it, then publish.</p>${doc.homepage.heroImage?`<img class="owner-home-preview" data-source="${esc(doc.homepage.heroImage)}" alt="Showroom photo preview">`:''}<label class="button quiet" style="margin-top:14px">Choose optional showroom photo<input id="ownerHeroFile" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><div class="form-grid" style="margin-top:18px">${[['en','English headline','Find your next car.'],['zh','中文标题','找下一辆车。'],['ms','Tajuk Bahasa Melayu','Cari kereta anda.']].map(([key,name,fallback])=>`<label class="field">${name}<input name="hero-${key}" value="${esc(doc.homepage.heroTitles?.[key]||fallback)}" maxlength="120"></label>`).join('')}<label class="field">Layout<select name="layout"><option value="showroom" ${doc.homepage.layout!=='compact'?'selected':''}>Showroom — show optional photo</option><option value="compact" ${doc.homepage.layout==='compact'?'selected':''}>Compact — stock only</option></select></label><label class="field">Section order<select name="sectionOrder" id="homepageSectionOrderSelect"><option value="inventory-first" ${!isDeliveriesFirst?'selected':''}>Vehicles, deliveries, contact</option><option value="deliveries-first" ${isDeliveriesFirst?'selected':''}>Deliveries, vehicles, contact</option></select></label></div><div class="wb-drag-sequencer"><h4>Interactive Section Order (Drag to reorder homepage flow)</h4><div class="wb-sequencer-list" id="homepageSequencerList">${seqItems.map(([id,title,desc],idx)=>`<div class="wb-sequencer-item" draggable="true" data-seq-id="${id}"><span class="wb-drag-handle" aria-hidden="true">⋮⋮</span><span class="wb-seq-num">0${idx+1}</span><div><strong>${title}</strong><small>${desc}</small></div></div>`).join('')}</div></div><div class="owner-section-tabs" style="margin-top:16px"><label class="check-field"><input type="checkbox" name="showDeliveries" ${doc.homepage.showDeliveries!==false?'checked':''}> Show deliveries section</label><label class="check-field"><input type="checkbox" name="showContact" ${doc.homepage.showContact!==false?'checked':''}> Show contact &amp; map section</label></div><h3>Featured vehicles</h3><div class="owner-section-tabs">${doc.vehicles.filter(v=>v.status==='available').map(v=>`<label class="check-field"><input type="checkbox" name="featured" value="${esc(v.id)}" ${v.featured?'checked':''}> ${esc(v.make+' '+v.model)}</label>`).join('')}</div><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><button class="button" type="submit">Save and go live</button><button class="button quiet" type="submit" name="draftOnly" value="yes">Save draft</button><button class="button quiet" type="button" data-owner-preview>Preview website</button></div><p class="owner-intro" style="margin-top:14px">Use your browser’s device preview to review the desktop and mobile layout before publishing.</p></form>`;
}
function toolsSettingsMarkup(){return `<section class="wb-panel" style="padding:24px"><p class="eyebrow">BUYING TOOLS</p><h2>Calculator & JPJ</h2><p>Loan assumptions are editable in Website Settings. JPJ rate tables stay linked to the official reference, rather than allowing accidental changes.</p><div class="owner-section-tabs"><button class="button" data-owner-nav="settings">Edit loan assumptions</button><a class="button quiet" href="${base}tools/" target="_blank" rel="noopener">Open customer tools ↗</a></div><p>Default annual rate: ${Number(doc.finance.rate)}% · Deposit: ${Number(doc.finance.downPayment)}% · Tenure: ${Number(doc.finance.tenure)} years</p><p>Road tax supports petrol/diesel private saloon and non-saloon codes AB / AC / AD / AE in Peninsular Malaysia. EVs, East Malaysia and other classes need the applicable JPJ schedule.</p></section>`;}
function advancedMarkup(){return `<section class="wb-panel" style="padding:24px"><p class="eyebrow">ADVANCED STUDIO</p><h2>Backups & recovery</h2><p>Everyday editing lives in Vehicles, Homepage and Deliveries. Keep a backup before making major changes.</p><div class="owner-section-tabs"><button class="button" id="ownerPublishAll">Review &amp; publish all drafts</button><button class="button quiet" id="ownerBackup">Download site backup</button><button class="button quiet" id="ownerRollback">Restore previous publication</button><button class="button quiet" data-owner-nav="settings">Imports & advanced settings</button></div><p>Rollback restores the immediately previous publication. It is only available after at least two successful publications.</p></section>`;}
async function publishWebsite(){
 if(busy||!doc)return;if(editorDirty)return toast('Save your current edits before publishing.',true);if(!cloudReady)return toast('Publishing is unavailable. Your local copy remains saved; reconnect and reload.',true);
 if(!await confirmAction('Publish website?','Your saved vehicles, homepage content, tint packages and approved delivery photographs will become visible to customers.'))return;
 setBusyState(true,'Publishing live website…');const b=$('#exportUpdate');b.disabled=true;b.textContent='Publishing…';
 try{const response=await fetch('/api/owner/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({document:doc,baseRevision:serverRevision})});const result=await response.json();if(!response.ok)throw Error(result.error||'Publishing failed.');serverRevision=publishedRevision=result.revision;publishedVehicleIds=new Set((doc?.vehicles||[]).map(v=>v.id));pendingDraftChanges=false;lastPublishedAt=result.updatedAt;cloudStatus='Website published';syncStatusBanner();toast('Website published. Your changes are now live.');if(view==='ads')render();}catch(e){toast(e.message,true);}finally{setBusyState(false);b.disabled=false;b.textContent='Publish options';}
}
function bindOwnerExtras(){
 enhanceLanguageControls();
 document.querySelectorAll('[data-fb-post]').forEach(btn=>{if(!btn.closest('#inventoryRowsMount'))btn.onclick=()=>openVehicleAdDialog(btn.dataset.fbPost);});
 if(view==='ads'){
  const syncAdsComposer=()=>{
   const selCar=doc.vehicles.find(v=>v.id===adsSelectedId);if(!selCar)return;
   const liveOrigin=resolveLiveOrigin(document);
   const next=buildFacebookAdCampaignData(selCar,doc.profile,liveOrigin,{campaign:adsCampaign,promoHeadline:adsPromo,lang:adsLang,tone:adsTone,includeMonthly:adsIncludeMonthly,finance:doc.finance,includeDraftLink:true});
   if($('#adsGeneratedUrl'))$('#adsGeneratedUrl').value=next.adUrl;
   if($('#adsShareFbBtn'))$('#adsShareFbBtn').href=next.shareUrl;
   if($('#adsOpenLanding'))$('#adsOpenLanding').href=next.adUrl;
   if($('#adsGeneratedCopy'))$('#adsGeneratedCopy').value=next.postText;
   if($('#adsSuggestedHeadline'))$('#adsSuggestedHeadline').textContent=next.headline;
   if($('#adsWhatsappTest'))$('#adsWhatsappTest').href=next.whatsappUrl;
   if($('#adsPreviewStage'))$('#adsPreviewStage').innerHTML=renderFacebookAdPreviewMarkup(next,selCar,doc.profile,adsPreviewFormat,base);
  };
  if($('#adsVehicleSelect'))$('#adsVehicleSelect').onchange=e=>{adsSelectedId=e.target.value;render();};
  if($('#adsCampaignSelect'))$('#adsCampaignSelect').onchange=e=>{adsCampaign=e.target.value;if(adsCampaign==='fb_reels_ad')adsPreviewFormat='reels';else if(adsCampaign==='fb_marketplace')adsPreviewFormat='marketplace';else adsPreviewFormat='feed';render();};
  if($('#adsToneSelect'))$('#adsToneSelect').onchange=e=>{adsTone=e.target.value;syncAdsComposer();};
  if($('#adsMonthlyToggle'))$('#adsMonthlyToggle').onchange=e=>{adsIncludeMonthly=e.target.checked;syncAdsComposer();};
  document.querySelectorAll('[data-ads-lang]').forEach(btn=>btn.onclick=()=>{adsLang=btn.dataset.adsLang||'en';document.querySelectorAll('[data-ads-lang]').forEach(b=>b.classList.toggle('is-active',b.dataset.adsLang===adsLang));syncAdsComposer();});
  document.querySelectorAll('[data-ads-tab]').forEach(btn=>btn.onclick=()=>{adsRightTab=btn.dataset.adsTab||'preview';render();});
  document.querySelectorAll('[data-ads-format]').forEach(btn=>btn.onclick=()=>{adsPreviewFormat=btn.dataset.adsFormat||'feed';document.querySelectorAll('[data-ads-format]').forEach(b=>b.classList.toggle('is-active',b.dataset.adsFormat===adsPreviewFormat));syncAdsComposer();});
  document.querySelectorAll('[data-ads-matrix-filter]').forEach(btn=>btn.onclick=()=>{adsMatrixFilter=btn.dataset.adsMatrixFilter||'all';render();});
  if($('#adsPromoInput'))$('#adsPromoInput').oninput=e=>{adsPromo=e.target.value;syncAdsComposer();};
  document.querySelectorAll('[data-ads-promo-chip]').forEach(btn=>btn.onclick=()=>{adsPromo=btn.dataset.adsPromoChip;if($('#adsPromoInput'))$('#adsPromoInput').value=adsPromo;syncAdsComposer();});
  if($('#adsCopyCatalogUrlBtn'))$('#adsCopyCatalogUrlBtn').onclick=async()=>{const feedUrl=$('#adsCatalogCsvUrl')?.value||'';if(!feedUrl)return;try{await navigator.clipboard.writeText(feedUrl);toast('Meta Catalog CSV Feed URL copied! Paste into Meta Commerce Manager.');}catch{toast('Copy the feed URL manually.',true);}};
  if($('#adsDownloadCsvBtn'))$('#adsDownloadCsvBtn').onclick=()=>{const feed=buildFacebookCatalogFeed(doc,{origin:resolveLiveOrigin(document),includeSold:false});const blob=new Blob([feed.csv],{type:'text/csv;charset=utf-8'});download('danny-facebook-catalog.csv',blob);toast(`Downloaded Meta Catalog CSV (${feed.count} vehicles).`);};
  if($('#adsSavePixelBtn'))$('#adsSavePixelBtn').onclick=async()=>{const val=String($('#adsQuickPixelInput')?.value||'').trim();if(val&&!/^\d{8,24}$/.test(val))return toast('Enter an 8–24 digit Meta Pixel ID (or leave blank to clear).',true);const before=structuredClone(doc);doc.profile.facebookPixelId=val;try{await persist();if(cloudReady)await publishItem({section:'settings'});render();toast(val?`Meta Pixel #${val} saved & active.`:'Meta Pixel cleared.');}catch(err){doc=before;toast(err.message,true);}};
  if($('#adsCopyUrlBtn'))$('#adsCopyUrlBtn').onclick=async()=>{const url=$('#adsGeneratedUrl')?.value||'';const v=doc.vehicles.find(x=>x.id===adsSelectedId);if(!url)return;try{await navigator.clipboard.writeText(url);if(v){recordCampaignLaunch({vehicleId:v.id,stockId:v.stockId,title:`${v.year||''} ${v.make} ${v.model}`.trim(),campaign:adsCampaign,adUrl:url,status:v.status});recordActivityLog({vehicleId:v.id,stockId:v.stockId||'DRS',title:`${v.year||''} ${v.make} ${v.model}`.trim(),cover:v.coverImageUrl||'',kind:'ad',campaign:adsCampaign,priceRm:Number(v.priceRm)||0,status:v.status});}toast('Tracked Facebook Ad link copied! Paste into Ads Manager.');}catch{toast('Copy the destination URL manually.',true);}};
  const copyFullPost=async()=>{const selCar=doc.vehicles.find(x=>x.id===adsSelectedId);const liveOrigin=resolveLiveOrigin(document);const built=selCar?buildFacebookAdCampaignData(selCar,doc.profile,liveOrigin,{campaign:adsCampaign,promoHeadline:adsPromo,lang:adsLang,tone:adsTone,includeMonthly:adsIncludeMonthly,finance:doc.finance,includeDraftLink:true}):null;const txt=$('#adsGeneratedCopy')?.value||built?.postText||'';const url=$('#adsGeneratedUrl')?.value||built?.adUrl||'';if(!txt)return;try{await navigator.clipboard.writeText(txt);if(selCar){recordCampaignLaunch({vehicleId:selCar.id,stockId:selCar.stockId,title:`${selCar.year||''} ${selCar.make} ${selCar.model}`.trim(),campaign:adsCampaign,adUrl:url,status:selCar.status});recordActivityLog({vehicleId:selCar.id,stockId:selCar.stockId||'DRS',title:`${selCar.year||''} ${selCar.make} ${selCar.model}`.trim(),cover:selCar.coverImageUrl||'',kind:'ad',campaign:adsCampaign,priceRm:Number(selCar.priceRm)||0,status:selCar.status});render();}toast('Facebook Ad copy copied & campaign logged!');}catch{toast('Copy the ad text manually.',true);}};
  if($('#adsCopyPostBtn'))$('#adsCopyPostBtn').onclick=copyFullPost;
  if($('#adsCopyPostQuickBtn'))$('#adsCopyPostQuickBtn').onclick=copyFullPost;
  document.querySelectorAll('[data-mp-copy]').forEach(btn=>btn.onclick=async()=>{const val=btn.dataset.mpCopy||'';if(!val)return toast('Field is empty on this vehicle.',true);try{await navigator.clipboard.writeText(val);toast(`Copied ${btn.dataset.mpLabel||'field'}!`);}catch{toast('Copy manually.',true);}});
  if($('#adsCopyMpDescBtn'))$('#adsCopyMpDescBtn').onclick=async()=>{const selCar=doc.vehicles.find(x=>x.id===adsSelectedId);if(!selCar)return;const mp=buildMarketplaceListingFields(selCar,doc.profile,resolveLiveOrigin(document),doc.finance);try{await navigator.clipboard.writeText(mp.description);toast('Marketplace description copied!');}catch{toast('Copy failed.',true);}};
  if($('#adsPublishNow'))$('#adsPublishNow').onclick=publishWebsite;
  if($('#adsRefreshStats'))$('#adsRefreshStats').onclick=()=>{analyticsSnapshot=null;void ensureAnalyticsSnapshot(true);$('#refreshVisitorStats')?.click();toast('Refreshing live ad analytics…');};
  document.querySelectorAll('[data-select-ad-car]').forEach(btn=>btn.onclick=()=>{adsSelectedId=btn.dataset.selectAdCar;render();window.scrollTo({top:0,behavior:'smooth'});});
  document.querySelectorAll('[data-copy-ad-url]').forEach(btn=>btn.onclick=async()=>{const url=btn.dataset.adUrl;const v=doc.vehicles.find(x=>x.id===btn.dataset.copyAdUrl);if(!url)return;try{await navigator.clipboard.writeText(url);if(v){recordCampaignLaunch({vehicleId:v.id,stockId:v.stockId,title:`${v.year||''} ${v.make} ${v.model}`.trim(),campaign:adsCampaign,adUrl:url,status:v.status});recordActivityLog({vehicleId:v.id,stockId:v.stockId||'DRS',title:`${v.year||''} ${v.make} ${v.model}`.trim(),cover:v.coverImageUrl||'',kind:'ad',campaign:adsCampaign,priceRm:Number(v.priceRm)||0,status:v.status});}toast(`Copied Ad URL for #${v?.stockId||''}`);}catch{toast('Copy failed — select from builder above.',true);}});
  document.querySelectorAll('[data-ads-status]').forEach(btn=>btn.onclick=async()=>{const v=doc.vehicles.find(x=>x.id===btn.dataset.adsStatus),next=btn.dataset.statusVal;if(!v||!next||v.status===next)return;const prev=v.status;v.status=next;recordActivityLog({vehicleId:v.id,stockId:v.stockId||'DRS',title:`${v.year||''} ${v.make} ${v.model}`.trim(),cover:v.coverImageUrl||'',kind:'status',prevStatus:prev,nextStatus:next,priceRm:Number(v.priceRm)||0,status:next});try{await persist();if(cloudReady&&publishedVehicleIds.has(v.id))await publishItem({collection:'vehicles',id:v.id,fields:['status']});else toast(`${v.stockId} status saved to draft only. Publish listing to go live.`);render();}catch(err){v.status=prev;toast(err.message,true);}});
  document.querySelectorAll('[data-ads-price]').forEach(inp=>{
   inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();inp.blur();}};
   inp.onchange=async()=>{const v=doc.vehicles.find(x=>x.id===inp.dataset.adsPrice);if(!v)return;const raw=inp.value.trim(),next=raw===''?null:Number(raw);if(next!=null&&(Number.isNaN(next)||next<0))return toast('Enter a valid price in RM.',true);if(v.priceRm===next)return;const prev=v.priceRm,prevPrice=v.price,hadPrice=Object.prototype.hasOwnProperty.call(v,'price');v.priceRm=next;if(hadPrice){if(next==null)delete v.price;else v.price=next;}if(prev!=null&&next!=null){recordActivityLog({vehicleId:v.id,stockId:v.stockId||'DRS',title:`${v.year||''} ${v.make} ${v.model}`.trim(),cover:v.coverImageUrl||'',kind:'price',prevPrice:Number(prev),nextPrice:Number(next),delta:Number(next)-Number(prev),status:v.status});}try{await persist();inp.classList.add('is-saved');setTimeout(()=>inp.classList.remove('is-saved'),1200);if(cloudReady&&publishedVehicleIds.has(v.id))await publishItem({collection:'vehicles',id:v.id,fields:hadPrice?['priceRm','price']:['priceRm']});else toast(`${v.stockId} price saved to draft only. Publish listing to go live.`);if(v.id===adsSelectedId)syncAdsComposer();}catch(err){v.priceRm=prev;if(hadPrice)v.price=prevPrice;inp.value=prev??'';toast(err.message,true);}};
  });
 }
 document.querySelectorAll('[data-chart-tab]').forEach(btn=>btn.onclick=()=>{overviewChartTab=btn.dataset.chartTab;render();});
 document.querySelectorAll('[data-activity-filter]').forEach(btn=>btn.onclick=()=>{overviewActivityFilter=btn.dataset.activityFilter||'all';render();});
 document.querySelectorAll('[data-activity-edit]').forEach(btn=>btn.onclick=()=>{if(busy)return;openVehicleEditor(btn.dataset.activityEdit,false);});
 document.querySelectorAll('[data-spotlight-select]').forEach(btn=>btn.onclick=()=>{overviewSpotlightId=btn.dataset.spotlightSelect||'';render();});
 document.querySelectorAll('[data-spotlight-surprise]').forEach(btn=>btn.onclick=()=>{
  const pool=doc.vehicles.filter(v=>v.status!=='archived'&&v.id!==overviewSpotlightId);
  if(!pool.length)return;
  const pick=pool[Math.floor(Math.random()*pool.length)];
  overviewSpotlightId=pick.id;
  render();
  toast(`✦ Spotlighted ${pick.year||''} ${pick.make} ${pick.model} (${money(pick.priceRm)})`);
 });
 document.querySelectorAll('[data-spotlight-price-step]').forEach(btn=>btn.onclick=async()=>{
  if(busy)return;
  const v=doc.vehicles.find(item=>item.id===btn.dataset.vehicleId);
  if(!v)return;
  const step=Number(btn.dataset.spotlightPriceStep)||0;
  const prev=Number(v.priceRm)||200000;
  const next=Math.max(10000,prev+step);
  v.priceRm=next;
  recordActivityLog({
   vehicleId:v.id,
   stockId:v.stockId||'DRS',
   title:`${v.year||v.manufactureYear||''} ${v.make||''} ${v.model||''}`.trim(),
   cover:v.coverImageUrl||v.gallery?.[0]?.url||'',
   kind:'price',
   prevPrice:prev,
   nextPrice:next,
   delta:step,
   status:v.status
  });
  await persist();
  render();
  toast(`${v.stockId} price ${step>=0?'increased':'reduced'} to ${money(next)} · Logged to Recent Activity`);
 });
 document.querySelectorAll('[data-spotlight-status]').forEach(btn=>btn.onclick=async()=>{
  if(busy)return;
  const v=doc.vehicles.find(item=>item.id===btn.dataset.vehicleId);
  const next=btn.dataset.spotlightStatus;
  if(!v||!next||v.status===next)return;
  const prev=v.status;
  v.status=next;
  recordActivityLog({
   vehicleId:v.id,
   stockId:v.stockId||'DRS',
   title:`${v.year||v.manufactureYear||''} ${v.make||''} ${v.model||''}`.trim(),
   cover:v.coverImageUrl||v.gallery?.[0]?.url||'',
   kind:'status',
   prevStatus:prev,
   nextStatus:next,
   priceRm:Number(v.priceRm)||0,
   status:next
  });
  await persist();
  render();
  toast(`${v.stockId} status updated to ${statusName(next)} · Logged to Recent Activity`);
 });
 // 3D Tilt & Spotlight Glare interaction on #wbSpotlightStage
 const stage=$('#wbSpotlightStage');
 if(stage){
  stage.onpointermove=e=>{
   const rect=stage.getBoundingClientRect();
   const x=(e.clientX-rect.left)/Math.max(1,rect.width);
   const y=(e.clientY-rect.top)/Math.max(1,rect.height);
   const rx=((0.5-y)*9).toFixed(2);
   const ry=((x-0.5)*11).toFixed(2);
   stage.style.setProperty('--tilt-rx',`${rx}deg`);
   stage.style.setProperty('--tilt-ry',`${ry}deg`);
   stage.style.setProperty('--spot-x',`${(x*100).toFixed(1)}%`);
   stage.style.setProperty('--spot-y',`${(y*100).toFixed(1)}%`);
  };
  stage.onpointerleave=()=>{
   stage.style.setProperty('--tilt-rx','0deg');
   stage.style.setProperty('--tilt-ry','0deg');
   stage.style.setProperty('--spot-x','50%');
   stage.style.setProperty('--spot-y','50%');
  };
 }
 // Interactive cursor-tracking border glow on overview widgets
 document.querySelectorAll('.wb-overview-widget,.wb-spotlight-deck').forEach(card=>{
  card.onpointermove=e=>{
   const rect=card.getBoundingClientRect();
   card.style.setProperty('--card-mx',`${(e.clientX-rect.left).toFixed(0)}px`);
   card.style.setProperty('--card-my',`${(e.clientY-rect.top).toFixed(0)}px`);
  };
 });
 document.querySelectorAll('[data-status-jump]').forEach(btn=>btn.onclick=()=>{if(busy)return;filter=btn.dataset.statusJump||'all';issueFilter='';make='';year='';query='';activate('inventory');});
 document.querySelectorAll('[data-brand-jump]').forEach(btn=>btn.onclick=()=>{if(busy)return;make=btn.dataset.brandJump||'';filter='all';issueFilter='';year='';query='';activate('inventory');});
 // Overview widgets drag-and-drop
 const widgetsGrid=$('#overviewWidgetsGrid');
 if(widgetsGrid){
  const panels=[...widgetsGrid.querySelectorAll('[data-overview-widget]')];
  let draggedWidget=null;
  panels.forEach(panel=>{
   panel.draggable=true;
   panel.ondragstart=e=>{
    if(e.target.closest('button,a,input,select')){e.preventDefault();return;}
    draggedWidget=panel.dataset.overviewWidget;
    panel.classList.add('is-dragging');
    e.dataTransfer.setData('text/plain',draggedWidget);
   };
   panel.ondragend=()=>panel.classList.remove('is-dragging');
   panel.ondragover=e=>{e.preventDefault();panel.classList.add('drag-over');};
   panel.ondragleave=()=>panel.classList.remove('drag-over');
   panel.ondrop=e=>{
    e.preventDefault();panel.classList.remove('drag-over');
    const targetKey=panel.dataset.overviewWidget;
    if(!draggedWidget||draggedWidget===targetKey)return;
    const order=panels.map(p=>p.dataset.overviewWidget);
    const fromIdx=order.indexOf(draggedWidget),toIdx=order.indexOf(targetKey);
    if(fromIdx<0||toIdx<0)return;
    order.splice(fromIdx,1);order.splice(toIdx,0,draggedWidget);
    try{localStorage.setItem('danny-wb-overview-order',JSON.stringify(order));}catch{}
    render();
    toast('Dashboard panel layout updated.');
   };
  });
 }
 // Homepage sequencer drag-and-drop
 const seqList=$('#homepageSequencerList');
 if(seqList){
  const items=[...seqList.querySelectorAll('.wb-sequencer-item')];
  let draggedSeq=null;
  items.forEach(item=>{
   item.ondragstart=e=>{draggedSeq=item.dataset.seqId;item.classList.add('is-dragging');e.dataTransfer.setData('text/plain',draggedSeq);};
   item.ondragend=()=>item.classList.remove('is-dragging');
   item.ondragover=e=>{e.preventDefault();item.classList.add('drag-over');};
   item.ondragleave=()=>item.classList.remove('drag-over');
   item.ondrop=e=>{
    e.preventDefault();item.classList.remove('drag-over');
    if(!draggedSeq||draggedSeq===item.dataset.seqId)return;
    const select=$('#homepageSectionOrderSelect');
    if(select){
     select.value=select.value==='deliveries-first'?'inventory-first':'deliveries-first';
     doc.homepage.sectionOrder=select.value;
     editorDirty=true;
     render();
     toast('Homepage section order swapped. Click Save to apply.');
    }
   };
  });
 }
 // Deliveries drag-and-drop reorder
 const storyCards=[...document.querySelectorAll('.story-workbench-grid .wb-story-card')];
 let draggedStoryIdx=null;
 storyCards.forEach((card,idx)=>{
  card.draggable=true;
  card.ondragstart=e=>{
   if(e.target.closest('input,select,textarea,button,label')){e.preventDefault();return;}
   draggedStoryIdx=idx;
   card.classList.add('is-dragging');
   e.dataTransfer.setData('text/plain',String(idx));
  };
  card.ondragend=()=>card.classList.remove('is-dragging');
  card.ondragover=e=>{e.preventDefault();card.classList.add('drag-over');};
  card.ondragleave=()=>card.classList.remove('drag-over');
  card.ondrop=async e=>{
   e.preventDefault();card.classList.remove('drag-over');
   if(draggedStoryIdx==null||draggedStoryIdx===idx)return;
   const [moved]=doc.stories.splice(draggedStoryIdx,1);
   doc.stories.splice(idx,0,moved);
   await persist();
   render();
   toast(`Moved “${moved.title||'handover'}” to position #${idx+1}.`);
  };
 });
 document.querySelectorAll('[data-live-story]').forEach(b=>b.onclick=()=>saveCurrentItem(b,{collection:'stories',id:b.dataset.liveStory}));
 document.querySelectorAll('.wb-tint-card').forEach(card=>{if(card.querySelector('.wb-tint-live-btn'))return;const b=document.createElement('button');b.type='button';b.className='button wb-tint-live-btn';b.textContent='Save and go live';b.onclick=()=>saveCurrentItem(b,{collection:'tintPackages',id:card.dataset.tintId});card.append(b);});
 document.querySelectorAll('.wb-story-card').forEach(item=>item.addEventListener('toggle',()=>{if(item.open)document.querySelectorAll('.wb-story-card').forEach(other=>{if(other!==item)other.open=false;});}));
 document.querySelectorAll('[data-nav],[data-owner-nav]').forEach(b=>b.onclick=async()=>{if(busy)return;if(editorDirty&&!await confirmAction('Leave unsaved changes?','Save this vehicle to keep your edits. Leave anyway?'))return;const next=b.dataset.ownerNav||b.dataset.nav;if(next==='edit')newVehicle();else activate(next);});
 document.querySelectorAll('[data-owner-media]').forEach(b=>b.onclick=()=>{editing=structuredClone(doc.vehicles.find(v=>v.id===b.dataset.ownerMedia));activate('edit');$('#photosSection')?.scrollIntoView({block:'start'});});
 if($('#ownerPublishAll'))$('#ownerPublishAll').onclick=publishWebsite;
 if($('#ownerBackup'))$('#ownerBackup').onclick=exportUpdate;
 if($('#ownerRollback'))$('#ownerRollback').onclick=async()=>{if(!cloudReady||!await confirmAction('Restore previous publication?','This replaces the current live website with its previous saved publication.'))return;try{const response=await fetch('/api/owner/rollback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({baseRevision:serverRevision})});const result=await response.json();if(!response.ok)throw Error(result.error);location.reload();}catch(e){toast(e.message,true);}};
 if($('#ownerHomepageForm'))$('#ownerHomepageForm').oninput=()=>{editorDirty=true;};
 if($('#ownerHomepageForm'))$('#ownerHomepageForm').onsubmit=async e=>{e.preventDefault();const values=new FormData(e.target);doc.homepage.heroTitles=Object.fromEntries(['en','zh','ms'].map(k=>[k,String(values.get('hero-'+k)||'').trim()]));doc.homepage.layout=values.get('layout');doc.homepage.sectionOrder=values.get('sectionOrder');doc.homepage.showDeliveries=values.has('showDeliveries');doc.homepage.showContact=values.has('showContact');const featured=new Set(values.getAll('featured'));doc.vehicles.forEach(v=>v.featured=v.isFeatured=featured.has(v.id));try{await persist();if(e.submitter?.name!=='draftOnly')await publishItem({section:'homepage'});else toast('Homepage draft saved.');editorDirty=false;}catch(e){toast(e.message,true);}};
 if($('#ownerHeroFile'))$('#ownerHeroFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;const form=new FormData($('#ownerHomepageForm'));doc.homepage.heroTitles=Object.fromEntries(['en','zh','ms'].map(k=>[k,String(form.get('hero-'+k)||'')]));doc.homepage.layout=form.get('layout');doc.homepage.sectionOrder=form.get('sectionOrder');try{const blob=await compressPhoto(file);doc.homepage.heroImage=cloudReady?await uploadCloudMedia(blob):'/assets/uploads/'+crypto.randomUUID()+'.webp';await writeLocal(doc.homepage.heroImage,blob);await persist();editorDirty=false;render();toast('Banner photo saved to draft.');}catch(e){toast(e.message,true);}};
 document.querySelectorAll('[data-owner-preview]').forEach(b=>b.onclick=()=>$('#openPreview').click());
 const helper=document.querySelector('.wb-autofill-bar');if(helper&&!helper.parentElement.classList.contains('owner-helpers')){helper.querySelectorAll('p').forEach(p=>p.textContent='Model templates assist naming only. Enter specifications, equipment, grade and warranty from the vehicle documents.');const wrapper=document.createElement('details');wrapper.className='owner-helpers';wrapper.innerHTML='<summary>Optional model naming helpers</summary>';helper.before(wrapper);wrapper.append(helper);}
 const tiles=[...document.querySelectorAll('.photo-editor-grid .photo-tile')];let dragged=null;
 tiles.forEach((tile,i)=>{
  tile.draggable=true;tile.setAttribute('aria-label',`Photo ${i+1}. Drag to reorder or use arrow buttons.`);
  tile.ondragstart=e=>{if(e.target.closest('input,select,button,summary,details')){e.preventDefault();return;}dragged=i;tile.classList.add('is-dragging');e.dataTransfer.setData('text/plain',String(i));};
  tile.ondragend=()=>tile.classList.remove('is-dragging');
  tile.ondragover=e=>{e.preventDefault();tile.classList.add('drag-over');};
  tile.ondragleave=()=>tile.classList.remove('drag-over');
  tile.ondrop=e=>{if(dragged==null)return;e.preventDefault();tile.classList.remove('drag-over');if(dragged===i)return;captureForm();const [photo]=editing.gallery.splice(dragged,1);editing.gallery.splice(i,0,photo);dragged=null;const cov=resolveCoverPhoto(editing.gallery,editing.coverPhotoId,editing.coverImageUrl);editing.coverPhotoId=cov.id;editing.coverImageUrl=cov.url;editorDirty=true;render();};
  const m=editing.gallery[i],img=tile.querySelector('img');img.draggable=false;applyPhotoFraming(img,m);
  const inspect=document.createElement('button');inspect.type='button';inspect.className='photo-inspect-trigger';inspect.setAttribute('aria-label',`Enlarge photo ${i+1}`);inspect.textContent='View photo ↗';
  img.parentElement.append(inspect);
  inspect.onclick=()=>{photoInspector??=createPhotoInspector();photoInspector.open(()=>editing.gallery,i,`${editing.make} ${editing.model} · ${editing.stockId}`);};
  img.onclick=inspect.onclick;
  tile.querySelector('.photo-options').insertAdjacentHTML('beforeend',frameControlsMarkup(i,m));
 });
 if(tiles.length&&editing?.gallery){
  bindPhotoFraming(tiles,()=>editing.gallery,{
   source:m=>photoUrl(m.url,base),
   title:`${editing.make||''} ${editing.model||''}`.trim()||'Photo',
   onChange:()=>{editorDirty=true;},
   onError:err=>toast(err?.message||'Could not analyze photo framing.',true)
  });
 }
 bindThemeControls();
}
window.addEventListener('unhandledrejection',event=>{if(event.reason?.message){toast(event.reason.message,true);event.preventDefault();}});

async function publishItem(scope){
  if(previewEditor){syncStatusBanner();toast('Preview draft saved in this browser. Use Preview showroom to review your changes.');return;}
 if(!cloudReady)throw Error('Not live yet. Reconnect and reload; your draft is kept.');
 await saveQueue;
 let publishBody={document:doc,baseRevision:serverRevision,scope};if(scope?.collection&&scope.id&&Array.isArray(scope.fields)&&scope.fields.length){const target=(doc?.[scope.collection]||[]).find(x=>x&&x.id===scope.id);if(target){const patch={};for(const key of scope.fields){if(Object.prototype.hasOwnProperty.call(target,key))patch[key]=target[key];}publishBody={baseRevision:serverRevision,scope,patch};}}const response=await fetch('/api/owner/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(publishBody)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Not live yet. Try saving again.');
 serverRevision=result.revision;pendingDraftChanges=result.pendingChanges;if(result.draftOnly||result.published===false){cloudStatus='Cloud draft saved';syncStatusBanner();toast('Saved to draft only. Publish the listing to make it live.');return;}publishedRevision=result.revision;if(scope?.collection==='vehicles'&&scope.id)publishedVehicleIds.add(scope.id);lastPublishedAt=result.updatedAt;cloudStatus='Saved and live · '+new Date(result.updatedAt).toLocaleTimeString();syncStatusBanner();toast('Saved and live. View the website to see your update.');
}
async function saveCurrentItem(button,scope){if(busy)return;busy=true;button.disabled=true;try{await persist();await publishItem(scope);}catch(e){toast(e.message,true);}finally{busy=false;button.disabled=false;}}

import {validReportUrl} from './public/inventory-domain.mjs';
import {normalizeCatalogProfile,normalizeStockRecord} from './public/stock-data.mjs';
const vehicleKeys=['id','stockId','brand','make','model','variant','body','year','manufactureYear','registrationYear','price','priceRm','monthlyEstimateRm','mileage','mileageKm','engine','engineCc','power','torque','color','exteriorColor','interiorColor','sub','status','websiteHidden','facebookHidden','sample','gallery','galleryUrls','coverImageUrl','coverPhotoId','specs','features','tour','featured','presenter','chassisNumber','chassisCode','conditionType','transmission','fuelType','seats','auctionGrade','interiorGrade','conditionExample','auctionReport','conditionNotes','description','warrantyInfo','location','isFeatured','auctionHouse','gradeVerified','specialBadges','badgeLabel','lowKm','focalX','focalY','zoom','highlights','showroomId','origin'];
function sameMediaUrl(a,b){
 const sa=String(a||'').trim(),sb=String(b||'').trim();
 if(!sa||!sb)return false;
 if(sa===sb)return true;
 const pa=sa.startsWith('/')?sa:(sa.match(/^https?:\/\/[^/]+(\/.*)$/i)?.[1]||'');
 const pb=sb.startsWith('/')?sb:(sb.match(/^https?:\/\/[^/]+(\/.*)$/i)?.[1]||'');
 return Boolean(pa&&pb&&pa===pb&&(sa.startsWith('/')!==sb.startsWith('/')));
}
function findCoverIndex(visibleGallery,savedCoverId,savedCoverUrl){
 const id=String(savedCoverId||'').trim();
 if(id){
  const byId=visibleGallery.findIndex(m=>m.url&&!m.video&&m.id&&String(m.id).trim()===id);
  if(byId>=0)return byId;
 }
 const url=String(savedCoverUrl||'').trim();
 if(url){
  const byUrl=visibleGallery.findIndex(m=>m.url&&!m.video&&sameMediaUrl(m.url,url));
  if(byUrl>=0)return byUrl;
 }
 return -1;
}
export function validateContent(d,publishing=false){
 if(!d||typeof d!=='object'||!Array.isArray(d.vehicles)||d.vehicles.length>500)throw Error('Provide up to 500 vehicle records.');
 const ids=new Set(),stocks=new Set();for(const v of d.vehicles){if(!/^[a-zA-Z0-9_-]{1,90}$/.test(v.id)||ids.has(v.id))throw Error('Each vehicle needs a unique valid ID.');ids.add(v.id);if(!['draft','available','reserved','sold','unavailable','archived'].includes(v.status))throw Error('Choose a valid vehicle status.');if(publishing&&['available','reserved','sold'].includes(v.status)&&(!String(v.make??'').trim()||!String(v.model??'').trim()||!(v.gallery||[]).some(m=>m.url&&m.visible!==false&&!m.video)))throw Error('Each public vehicle needs a make, model and visible cover photo.');if(!v.stockId||stocks.has(String(v.stockId).toLowerCase()))throw Error('Each vehicle needs a unique stock ID.');stocks.add(String(v.stockId).toLowerCase());if((v.gallery||[]).length>60)throw Error('Limit each gallery to 60 photos.');for(const photo of v.gallery||[]){if(photo.framing!=null&&!['full','crop'].includes(photo.framing))throw Error('Choose full photo or crop to fill.');}}
 if(d.profile?.facebookPixelId&&!/^\d{8,24}$/.test(String(d.profile.facebookPixelId).trim()))throw Error('Meta Pixel ID must contain 8–24 digits only.');
 if(d.profile?.facebookPageId&&!/^[a-zA-Z0-9._-]{3,64}$/.test(String(d.profile.facebookPageId).trim()))throw Error('Facebook Page ID or handle is invalid.');
 if(JSON.stringify(d).length>1500000)throw Error('Content is too large.');
 const visit=x=>{if(typeof x==='string'&&/^\s*(javascript:|data:text\/html)/i.test(x))throw Error('Unsafe link in content.');if(x&&typeof x==='object')Object.values(x).forEach(visit);};visit(d);return d;
}
export function publicContent(d,origin='',opts={}){
 const includeWebsiteHidden=Boolean(opts&&opts.includeWebsiteHidden);
 const profile=normalizeCatalogProfile(d.profile);
 const result={vehicles:d.vehicles.filter(v=>['available','reserved','sold'].includes(v.status)&&(includeWebsiteHidden||!v.websiteHidden)&&(v.status!=='sold'||d.homepage?.showSoldVehicles)).map(normalizeStockRecord).map(v=>{
  const clean=Object.fromEntries(vehicleKeys.filter(k=>k in v).map(k=>[k,v[k]]));
  const report=v.auctionReport;
  const reportUrl=typeof report==='string'?report:report?.url;
  const hideReport=Boolean(reportUrl&&(report?.visible===false||v.conditionExample===true));
  if(report&&(!validReportUrl(reportUrl)||hideReport))delete clean.auctionReport;
  else if(reportUrl)clean.auctionReport={url:reportUrl,name:String(report?.name||'Auction report')};
  if(hideReport){
   if(Array.isArray(clean.galleryUrls))clean.galleryUrls=clean.galleryUrls.filter(url=>!sameMediaUrl(url,reportUrl));
   if(sameMediaUrl(clean.coverImageUrl,reportUrl)){delete clean.coverImageUrl;delete clean.coverPhotoId;}
  }
  const visibleGallery=(v.gallery||[]).filter(m=>m&&m.visible!==false&&!(hideReport&&sameMediaUrl(m.url,reportUrl)));
  const savedCover=String(v.coverImageUrl||v.image||'').trim();
  const coverIdx=findCoverIndex(visibleGallery,v.coverPhotoId,savedCover);
  clean.gallery=coverIdx>0?[visibleGallery[coverIdx],...visibleGallery.slice(0,coverIdx),...visibleGallery.slice(coverIdx+1)]:visibleGallery;
  if(Array.isArray(v.gallery)){
   const visiblePhotos=clean.gallery.filter(m=>m.url&&!m.video);
   clean.galleryUrls=visiblePhotos.map(m=>m.url);
   clean.coverImageUrl=clean.galleryUrls[0]||'';
   if(visiblePhotos[0]?.id)clean.coverPhotoId=String(visiblePhotos[0].id);
  }
  return clean;
 }),homepage:d.homepage||{},finance:d.finance||{},profile:Object.fromEntries(['name','phone','email','location','locations','intro','tiktok','facebook','rednote','photo','facebookPixelId','facebookPageId'].filter(k=>k in profile).map(k=>[k,profile[k]])),stories:(d.stories||[]).filter(s=>s.published!==false&&s.consent==='approved').map(s=>Object.fromEntries(['id','title','caption','image','videoUrl','mediaType','date','vehicleId','published','consent'].filter(k=>k in s).map(k=>[k,s[k]]))),tintPackages:(d.tintPackages||[]).filter(p=>p.published!==false)};
 const absolute=x=>typeof x==='string'&&x.startsWith('/assets/uploads/')?origin+x:Array.isArray(x)?x.map(absolute):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,absolute(v)])):x;
 return absolute(result);
}
export function referencedMedia(d){const files=new Set();const visit=x=>{if(typeof x==='string'){const m=x.match(/(?:^|https:\/\/[^/]+)(\/assets\/uploads\/[\w.-]+)$/);if(m)files.add(m[1]);}else if(x&&typeof x==='object')Object.values(x).forEach(visit);};visit(d);return [...files];}

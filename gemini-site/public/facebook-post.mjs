import {buyerSpecificationGroups} from './buyer-specifications.mjs';
import {estimate} from './inventory-domain.mjs';
import {POSTER_FORMATS,POSTER_THEMES,renderAdPosterToCanvas,downloadPosterPng} from './facebook-poster.mjs';

const clean=value=>String(value??'').replace(/[\r\n]+/g,' ').trim();
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usable=value=>clean(value)&&!/\b(demo|not provided|to verify)\b/i.test(clean(value));
const DEFAULT_ORIGIN='https://danny.stocklist.workers.dev';

export const FB_AD_PRESETS=[
 {id:'fb_feed_ad',label:'Facebook Feed Ad',medium:'paid_social',hint:'Tracked Paid Ad link (?utm_source=facebook&utm_campaign=fb_feed_ad)'},
 {id:'fb_reels_ad',label:'Facebook / IG Reels Ad',medium:'paid_social',hint:'Short-form video & Reels ad attribution'},
 {id:'fb_whatsapp_ctwa',label:'Click-to-WhatsApp Ad (CTWA)',medium:'paid_social',hint:'High-intent WhatsApp lead ad with pre-filled stock code'},
 {id:'fb_marketplace',label:'Facebook Marketplace',medium:'marketplace',hint:'Marketplace listing link synced to live stock'},
 {id:'fb_carousel_catalog',label:'Dynamic Catalog Carousel',medium:'catalog',hint:'Meta Automotive Inventory Ad (AIA) destination'},
 {id:'fb_page_post',label:'Organic Page Post',medium:'social',hint:'Standard Danny Recon Select page post'},
];

export const FB_COPY_LANGUAGES=[
 {id:'en',label:'EN'},
 {id:'zh',label:'中文'},
 {id:'ms',label:'BM'},
 {id:'bi',label:'EN + 中文'},
];

export const FB_COPY_TONES=[
 {id:'standard',label:'Showroom Full'},
 {id:'editorial',label:'Apple Editorial / 极简高级'},
 {id:'concierge',label:'VIP Concierge'},
 {id:'urgent',label:'Hot Arrival'},
 {id:'marketplace',label:'Marketplace Clean'},
];

export function resolveLiveOrigin(doc=typeof document!=='undefined'?document:null,fallback=DEFAULT_ORIGIN){
 const winOrigin=doc?.defaultView?.location?.origin;
 if(winOrigin&&/^https?:\/\//i.test(winOrigin))return winOrigin;
 return fallback;
}

export function buildFacebookShareSharerUrl(targetUrl,quote=''){
 if(!targetUrl)return '';
 const share=new URL('https://www.facebook.com/sharer/sharer.php');
 share.searchParams.set('u',targetUrl);
 if(clean(quote))share.searchParams.set('quote',clean(quote));
 return share.href;
}

export function buildFacebookAdUrl(vehicle,origin=DEFAULT_ORIGIN,campaign='fb_feed_ad',{includeUtm=true}={}){
 const v=vehicle||{};
 if(!v.id)return '';
 const target=new URL('/?vehicle='+encodeURIComponent(v.id),origin||DEFAULT_ORIGIN);
 if(includeUtm&&campaign){
  const preset=FB_AD_PRESETS.find(p=>p.id===campaign);
  target.searchParams.set('utm_source','facebook');
  target.searchParams.set('utm_medium',preset?.medium||'paid_social');
  target.searchParams.set('utm_campaign',campaign);
  if(v.stockId)target.searchParams.set('utm_content',clean(v.stockId));
 }
 return target.href;
}

function buildLocalizedPost(vehicle,profile,origin,options,lang,tone){
 const v=vehicle||{},phone=clean(profile.phone||'60125686528').replace(/\D/g,'')||'60125686528',name=[v.make||v.brand,v.model,v.variant].map(clean).filter(Boolean).join(' ');
 const yearRaw=v.manufactureYear??v.year,year=yearRaw!=null&&clean(yearRaw)!==''&&Number(yearRaw)>0?clean(yearRaw):'',km=v.mileageKm,price=v.priceRm??v.price;
 const hasNumericPrice=price!=null&&price!==''&&Number.isFinite(Number(price))&&Number(price)>0;
 const monthly=options.includeMonthly&&hasNumericPrice&&v.status!=='sold'?estimate({priceRm:Number(price)},options.finance||{}):null;
 const promo=clean(options.promoHeadline||'');
 const specs=buyerSpecificationGroups(v);
 const performance=specs.core.filter(([key,value])=>['Engine','Transmission','Drive','Fuel'].includes(key)&&usable(value));
 const extras=[...specs.additional.map(([key,value])=>`${clean(key)}: ${clean(value)}`),...specs.features].filter(usable);
 const grade=[v.auctionGrade,v.interiorGrade].filter(Boolean).join('/');
 const kmText=km!=null&&clean(km)!==''&&Number.isFinite(Number(km))&&Number(km)>0?Number(km).toLocaleString('en-MY')+' km':null;
 const colorText=usable(v.exteriorColor||v.color)?clean(v.exteriorColor||v.color):null;
 const locationText=usable(v.location||profile.location)?clean(v.location||profile.location):'';
 const priceText=hasNumericPrice?'RM'+Number(price).toLocaleString('en-MY'):null;
 const link=(v.id&&(['available','reserved','sold'].includes(v.status)||options.includeDraftLink))
  ?buildFacebookAdUrl(v,origin,options.campaign,{includeUtm:Boolean(options.campaign||options.includeUtm)})
  :'';
 const hashtag=value=>clean(value).toLowerCase().replace(/[^a-z0-9]/g,'');
 const tags=[hashtag(v.make||v.brand),hashtag((v.make||v.brand||'')+' '+(v.model||'')),'recondcarmalaysia','KeretaRecondSelangor','DannyReconSelect'];
 const tagLine=[...new Set(tags.filter(Boolean))].map(value=>'#'+value).join(' ');
 const joinLines=list=>list.filter(line=>line!==null&&line!==undefined&&line!==false).join('\n');

 if(lang==='zh'){
  const zhStatus={sold:'已售 SOLD',reserved:'已预订 BOOKED'}[v.status]||'现车在售 FOR SALE';
  if(tone==='editorial'){
   const editorialPrefix=v.status==='sold'?'已售 SOLD · ':v.status==='reserved'?'已预订 BOOKED · ':'';
   const facts=[year?`${year}年`:null,colorText,kmText].filter(Boolean).join(' · ');
   const authorLine=clean(profile.name||'Danny Ong')+' 亲自甄选'+(locationText?` · ${locationText}`:'');
   return joinLines([`${promo?promo+' — ':''}${editorialPrefix}${name}`,facts||null,priceText?`${priceText}${monthly?` · 月供约 RM${monthly.toLocaleString('en-MY')}/月`:''}`:null,grade?`拍卖评级 Grade ${grade}${v.conditionExample?' (示例)':' · 原装拍卖报告可供核对'}`:null,extras.length?extras.slice(0,4).map(clean).join(' · '):null,'',authorLine,phone?`WhatsApp Danny: https://wa.me/${phone}`:null,link?`实拍画廊与月供试算 → ${link}`:null,tagLine]);
  }
  const hook=tone==='urgent'?'⚡ 热门现车刚到港 · 手快有手慢无':tone==='concierge'?'🎩 Danny 甄选日本/英国进口现车 · 一对一私人鉴赏':'';
  const lines=[`${promo?promo+' — ':''}🔥 ${zhStatus} | ${name.toUpperCase()}`];
  if(hook)lines.push(hook);
  if(phone)lines.push(`💬 WhatsApp 专线: https://wa.me/${phone}`);
  const summary=[year?`${year}年`:null,colorText,kmText,priceText,monthly?`月供约 RM${monthly.toLocaleString('en-MY')}/月`:null].filter(Boolean);
  if(summary.length)lines.push('🚘 '+summary.map(clean).join(' | '));
  if(grade)lines.push(`⭐ 原厂拍卖评级 Grade ${grade}${v.conditionExample?' (示例)':' · 附原装报告核对'}`);
  if(tone!=='marketplace'&&performance.length)lines.push('','✨ 动力与核心规格:',...performance.map(([key,value])=>`✅ ${key}: ${clean(value)}`));
  if(extras.length)lines.push('','✨ 精选配置亮点:',...extras.slice(0,tone==='marketplace'?6:12).map(value=>'✅ '+clean(value)));
  if(usable(v.warrantyInfo))lines.push('','🛡️ 保修保障:',clean(v.warrantyInfo));
  if(locationText)lines.push('','📍 看车展厅: '+locationText);
  if(phone)lines.push(`📞 预约看车 ${clean(profile.name||'Danny')}: +${phone}`);
  if(link)lines.push('','👇 点击下方专属链接查看高清实拍图库、实时车价与银行月供计算器：',link);
  lines.push(tagLine);
  return lines.join('\n');
 }

 if(lang==='ms'){
  const msStatus={sold:'TERJUAL | SOLD',reserved:'DITEMPAH | BOOKED'}[v.status]||'UNTUK DIJUAL | READY STOCK';
  if(tone==='editorial'){
   const editorialPrefix=v.status==='sold'?'TERJUAL · ':v.status==='reserved'?'DITEMPAH · ':'';
   const facts=[year,colorText,kmText].filter(Boolean).join(' · ');
   const authorLine=`Pilihan ${clean(profile.name||'Danny Ong')}`+(locationText?` · ${locationText}`:'');
   return joinLines([`${promo?promo+' — ':''}${editorialPrefix}${name}`,facts||null,priceText?`${priceText}${monthly?` · Anggaran RM${monthly.toLocaleString('en-MY')}/bln`:''}`:null,grade?`Gred Lelong ${grade}${v.conditionExample?' (contoh)':' · Laporan Asal Disediakan'}`:null,extras.length?extras.slice(0,4).map(clean).join(' · '):null,'',authorLine,phone?`WhatsApp Danny: https://wa.me/${phone}`:null,link?`Galeri HD & kalkulator ansuran → ${link}`:null,tagLine]);
  }
  const hook=tone==='urgent'?'⚡ Unit Terhangat Baru Tiba · Sedia Untuk Viewing!':tone==='concierge'?'🎩 Koleksi Terpilih Danny Recon Select · Pemeriksaan Laporan Lelong Asal':'';
  const lines=[`${promo?promo+' — ':''}🔥 ${msStatus} | ${name.toUpperCase()}`];
  if(hook)lines.push(hook);
  if(phone)lines.push(`💬 WhatsApp Terus: https://wa.me/${phone}`);
  const summary=[year,colorText,kmText,priceText,monthly?`Anggaran RM${monthly.toLocaleString('en-MY')}/bln`:null].filter(Boolean);
  if(summary.length)lines.push('🚘 '+summary.map(clean).join(' | '));
  if(grade)lines.push(`⭐ Gred Lelong ${grade}${v.conditionExample?' (contoh)':' · Laporan Asal Disediakan'}`);
  if(tone!=='marketplace'&&performance.length)lines.push('','✨ Spesifikasi Utama:',...performance.map(([key,value])=>`✅ ${key}: ${clean(value)}`));
  if(extras.length)lines.push('','✨ Kelengkapan Pilihan:',...extras.slice(0,tone==='marketplace'?6:12).map(value=>'✅ '+clean(value)));
  if(usable(v.warrantyInfo))lines.push('','🛡️ Waranti:',clean(v.warrantyInfo));
  if(locationText)lines.push('','📍 Lokasi Showroom: '+locationText);
  if(phone)lines.push(`📞 Hubungi ${clean(profile.name||'Danny')}: +${phone}`);
  if(link)lines.push('','👇 Tekan pautan di bawah untuk galeri penuh, status terkini & kiraan pinjaman bulanan:',link);
  lines.push(tagLine);
  return lines.join('\n');
 }

 if(lang==='bi'){
  const biStatus={sold:'SOLD 已售',reserved:'BOOKED 已预订'}[v.status]||'FOR SALE 现车在售';
  if(tone==='editorial'){
   const editorialPrefix=v.status==='sold'?'SOLD 已售 · ':v.status==='reserved'?'BOOKED 已预订 · ':'';
   const facts=[year,colorText,kmText].filter(Boolean).join(' · ');
   const authorLine=`Selected by ${clean(profile.name||'Danny Ong')} / Danny 亲自甄选`+(locationText?` · ${locationText}`:'');
   return joinLines([`${promo?promo+' — ':''}${editorialPrefix}${name}`,facts||null,priceText?`${priceText}${monthly?` · Est. RM${monthly.toLocaleString('en-MY')}/mo`:''}`:null,grade?`Grade ${grade}${v.conditionExample?' (example)':' · Original Auction Sheet Available'}`:null,extras.length?extras.slice(0,4).map(clean).join(' · '):null,'',authorLine,phone?`Direct WhatsApp: https://wa.me/${phone}`:null,link?`HD Gallery & Calculator / 实拍图库与月供 → ${link}`:null,tagLine]);
  }
  const lines=[`${promo?promo+' — ':''}🔥 ${biStatus} | ${name.toUpperCase()}`];
  lines.push('🇯🇵 Curated Unregistered Recond · 日本原装甄选进口现车');
  if(phone)lines.push(`💬 Direct WhatsApp: https://wa.me/${phone}`);
  const summary=[year,colorText,kmText,priceText,monthly?`Est. RM${monthly.toLocaleString('en-MY')}/mo`:null].filter(Boolean);
  if(summary.length)lines.push('🚘 '+summary.map(clean).join(' | '));
  if(grade)lines.push(`⭐ ${v.conditionExample?`Example Grade ${grade} (示例)`:`${v.gradeVerified?'Verified ':''}Auction Grade ${grade} · 附原装拍卖报告`}`);
  if(extras.length||performance.length){
   const merged=[...performance.map(([k,val])=>`${clean(k)}: ${clean(val)}`),...extras].slice(0,8);
   lines.push('','✨ Highlights / 核心亮点:',...merged.map(item=>'✅ '+clean(item)));
  }
  if(locationText)lines.push('','📍 Showroom / 展厅: '+locationText);
  if(phone)lines.push(`📞 ${clean(profile.name||'Danny')}: +${phone}`);
  if(link)lines.push('','Tap below for HD gallery, live stock status & monthly loan calculator / 点击查看实拍与月供计算：',link);
  lines.push(tagLine);
  return lines.join('\n');
 }

 // Default English ('en') — preserves exact test contract when tone === 'standard'
 const status={sold:'SOLD',reserved:'BOOKED'}[v.status]||'FOR SALE';
 if(tone==='editorial'){
  const editorialPrefix=v.status==='sold'?'SOLD · ':v.status==='reserved'?'BOOKED · ':'';
  const facts=[year,colorText,kmText].filter(Boolean).join(' · ');
  const authorLine=`Personally selected by ${clean(profile.name||'Danny Ong')}`+(locationText?` · ${locationText}`:'');
  const editorialTags=[...new Set([hashtag(v.make||v.brand),hashtag((v.make||v.brand||'')+' '+(v.model||'')),'recondcarmalaysia','DannyReconSelect'].filter(Boolean))].map(value=>'#'+value).join(' ');
  return joinLines([`${promo?promo+' — ':''}${editorialPrefix}${name}`,facts||null,priceText?`${priceText}${monthly?` · Est. RM${monthly.toLocaleString('en-MY')}/mo`:''}`:null,grade?`Grade ${grade}${v.conditionExample?' (example)':' · Original auction sheet ready for viewing'}`:null,extras.length?extras.slice(0,4).map(clean).join(' · '):null,'',authorLine,phone?`WhatsApp Danny: https://wa.me/${phone}`:null,link?`Full gallery & monthly calculator → ${link}`:null,editorialTags]);
 }
 const lines=[`${promo?promo+' — ':''}🔥 ${status} | ${name.toUpperCase()}`];
 if(tone==='concierge')lines.push('🎩 Private Showroom Viewing · Original Auction Sheet Verification');
 else if(tone==='urgent')lines.push('⚡ High-Demand Spec Just Landed · Arrange Immediate Inspection');
 if(phone)lines.push(`💬 https://wa.me/${phone}`);
 const summary=[year,colorText,kmText,priceText,monthly?`Est. RM${monthly.toLocaleString('en-MY')}/mo`:null].filter(value=>value!==null&&value!==false&&clean(value));
 if(summary.length)lines.push('🚘 '+summary.map(clean).join(' | '));
 if(grade)lines.push(`⭐ Grade ${grade}${v.conditionExample?' (example)':''}`);
 if(tone!=='marketplace'&&performance.length)lines.push('','✨ Performance:',...performance.map(([key,value])=>`✅ ${key}: ${clean(value)}`));
 if(extras.length)lines.push('','✨ Features:',...extras.slice(0,tone==='marketplace'?6:14).map(value=>'✅ '+clean(value)));
 if(usable(v.warrantyInfo))lines.push('','🛡️ Warranty:',clean(v.warrantyInfo));
 if(locationText)lines.push('','📍 '+locationText);
 if(phone)lines.push(`📞 ${clean(profile.name||'Danny')}: +${phone}`);
 lines.push('','Tap link below for live pricing, full photo gallery & loan calculator:');
 if(link)lines.push(link);
 lines.push([...new Set([hashtag(v.make||v.brand),hashtag((v.make||v.brand||'')+' '+(v.model||'')),'recondcarmalaysia','KeretaRecondSelangor'].filter(Boolean))].map(value=>'#'+value).join(' '));
 return lines.join('\n');
}

export function generateFacebookPost(vehicle,profile={},origin=DEFAULT_ORIGIN,options={}){
 const lang=FB_COPY_LANGUAGES.some(l=>l.id===options.lang)?options.lang:'en';
 const tone=FB_COPY_TONES.some(t=>t.id===options.tone)?options.tone:'standard';
 return buildLocalizedPost(vehicle,profile,origin,options,lang,tone);
}

export function buildMarketplaceListingFields(vehicle,profile={},origin=DEFAULT_ORIGIN,finance={}){
 const v=vehicle||{};
 const year=v.manufactureYear??v.year??'';
 const make=clean(v.make||v.brand||'');
 const model=clean(v.model||'');
 const variant=clean(v.variant||'');
 const title=[year,make,model,variant].filter(Boolean).join(' ').slice(0,99);
 const rawPrice=v.priceRm??v.price;
 const price=rawPrice!=null&&Number.isFinite(Number(rawPrice))&&Number(rawPrice)>0?Math.round(Number(rawPrice)):0;
 const km=v.mileageKm!=null&&Number.isFinite(Number(v.mileageKm))?Math.round(Number(v.mileageKm)):0;
 const description=generateFacebookPost(v,profile,origin,{
  campaign:'fb_marketplace',
  tone:'marketplace',
  includeMonthly:true,
  finance,
  includeDraftLink:true,
 });
 return {
  title,
  price:price>0?String(price):'',
  priceFormatted:price>0?`RM ${price.toLocaleString('en-MY')}`:'Enquire',
  year:String(year||''),
  make,
  model,
  mileageKm:km>0?String(km):'',
  transmission:/manual/i.test(v.transmission||'')?'Manual':'Automatic',
  bodyStyle:clean(v.body||'Sedan'),
  exteriorColor:clean(v.exteriorColor||v.color||''),
  location:clean(v.location||'Bukit Jelutong, Shah Alam'),
  condition:'Used – Like New (Unregistered Recond)',
  description,
 };
}

export function buildFacebookAdCampaignData(vehicle,profile={},origin=DEFAULT_ORIGIN,options={}){
 const v=vehicle||{};
 const campaign=options.campaign||'fb_feed_ad';
 const adUrl=buildFacebookAdUrl(v,origin,campaign,{includeUtm:options.includeUtm!==false});
 const price=v.priceRm??v.price;
 const hasPrice=price!=null&&price!==''&&Number.isFinite(Number(price))&&Number(price)>0;
 const priceStr=v.status==='sold'?'SOLD':hasPrice?`RM ${Number(price).toLocaleString('en-MY')}`:'Enquire for Price';
 const monthly=hasPrice&&v.status!=='sold'?estimate({priceRm:Number(price)},options.finance||{}):null;
 const carTitle=[v.manufactureYear??v.year,v.make||v.brand,v.model,v.variant].map(clean).filter(Boolean).join(' ');
 const phone=clean(profile.phone||'60125686528').replace(/\D/g,'')||'60125686528';
 const stockRef=clean(v.stockId);
 const locationLabel=usable(v.location||profile.location)?clean(v.location||profile.location):'Shah Alam';
 const postText=generateFacebookPost(v,profile,origin,{...options,campaign,includeUtm:options.includeUtm!==false});
 const isLive=['available','reserved','sold'].includes(v.status);
 const ctaLabel=v.status==='sold'
  ?'View Similar Stock'
  :campaign==='fb_whatsapp_ctwa'
   ?'WhatsApp Danny'
   :campaign==='fb_marketplace'
    ?'Message Seller'
    :'Learn More';
 const linkDescription=[
  monthly?`Est. RM ${monthly.toLocaleString('en-MY')}/mo`:(v.status==='sold'?'Sold · Japan Recond':'Selected Japan Recond'),
  stockRef?`Stock #${stockRef}`:'',
  locationLabel,
 ].filter(Boolean).join(' · ');
 const waPrompt=v.status==='sold'
  ?`Hi Danny, saw your Facebook post for ${carTitle}${stockRef?` (#${stockRef})`:''}. Please share similar available stock.`
  :`Hi Danny, saw your Facebook post for ${carTitle}${stockRef?` (#${stockRef})`:''}. Is it still available?`;
 return {
  vehicleId:v.id||'',
  stockId:v.stockId||'',
  campaign,
  adUrl,
  shareUrl:buildFacebookShareSharerUrl(adUrl,`${carTitle} · ${priceStr}`),
  postText,
  headline:`${carTitle} · ${priceStr}`,
  linkDescription,
  primaryText:postText,
  ctaLabel,
  monthlyRm:monthly,
  whatsappUrl:phone?`https://wa.me/${phone}?text=${encodeURIComponent(adUrl?`${waPrompt}\n${adUrl}`:waPrompt)}`:'',
  isLive,
  status:v.status||'draft',
 };
}

export function buildMetaAdsManagerPack(vehicle,profile={},origin=DEFAULT_ORIGIN,options={}){
 const campaignData=buildFacebookAdCampaignData(vehicle,profile,origin,options);
 const packLines=[
  `=== META ADS MANAGER PACK (${campaignData.campaign}) ===`,
  `Headline: ${campaignData.headline}`,
  `Description: ${campaignData.linkDescription}`,
  `CTA Button: ${campaignData.ctaLabel}`,
  campaignData.adUrl?`Destination URL: ${campaignData.adUrl}`:null,
  campaignData.whatsappUrl?`Click-to-WhatsApp URL: ${campaignData.whatsappUrl}`:null,
  '',
  '--- Primary Text ---',
  campaignData.postText,
 ].filter(line=>line!==null&&line!==undefined);
 return {
  ...campaignData,
  formattedPack:packLines.join('\n'),
 };
}

export function renderFacebookAdPreviewMarkup(campaignData,vehicle,profile={},format='feed',base='/'){
 const v=vehicle||{};
 const rawCover=v.coverImageUrl||v.gallery?.find(m=>m?.visible!==false&&!m?.video)?.url||'';
 const cover=rawCover?(rawCover.startsWith('/assets/')&&base!=='/'?base+rawCover.slice(1):rawCover):'';
 const hostLabel=(()=>{try{return new URL(campaignData.adUrl||'https://danny.stocklist.workers.dev').hostname.toUpperCase();}catch{return 'DANNYRECOND.MY';}})();
 const firstLines=String(campaignData.postText||'').split('\n').filter(Boolean).slice(0,4).join('\n');
 const statusPill=v.status==='sold'?'SOLD':v.status==='reserved'?'BOOKED':'AVAILABLE';
 const grade=[v.auctionGrade,v.interiorGrade].filter(Boolean).join('/');
 const locationLabel=usable(v.location||profile.location)?clean(v.location||profile.location):'Shah Alam Showroom';
 const mediaImg=cover?`<img src="${esc(cover)}" alt="${esc(campaignData.headline)}" loading="lazy">`:'<div class="fb-mock-empty">No vehicle photo yet</div>';

 if(format==='reels'){
  return `<div class="fb-mock-card is-reels" aria-label="Facebook Reels 9:16 Ad Preview">
   <div class="fb-reels-stage">
    ${mediaImg}
    <div class="fb-reels-top">
     <span class="fb-reels-pill">Reels · Sponsored</span>
     <span class="fb-reels-status is-${esc(v.status||'available')}">${esc(statusPill)}</span>
    </div>
    <div class="fb-reels-overlay">
     <div class="fb-reels-author">
      <span class="fb-mock-avatar">DR</span>
      <div>
       <strong>Danny Recon Select</strong>
       <small>Sponsored · ${esc(locationLabel)}</small>
      </div>
     </div>
     <p class="fb-reels-caption">${esc(firstLines)}</p>
     <a class="fb-reels-cta" href="${esc(campaignData.campaign==='fb_whatsapp_ctwa'?campaignData.whatsappUrl:campaignData.adUrl)}" target="_blank" rel="noopener">
      <span>${esc(campaignData.headline)}</span>
      <strong>${esc(campaignData.ctaLabel)} ›</strong>
     </a>
    </div>
   </div>
  </div>`;
 }

 if(format==='marketplace'){
  const mp=buildMarketplaceListingFields(v,profile);
  return `<div class="fb-mock-card is-marketplace" aria-label="Facebook Marketplace Listing Preview">
   <div class="fb-mp-photo">
    ${mediaImg}
    <span class="fb-mp-badge">Marketplace · ${esc(locationLabel)}</span>
   </div>
   <div class="fb-mp-body">
    <p class="fb-mp-price">${esc(mp.priceFormatted)}</p>
    <h4>${esc(mp.title||'Vehicle Listing')}</h4>
    <p class="fb-mp-sub">${esc([mp.year,mp.mileageKm?Number(mp.mileageKm).toLocaleString('en-MY')+' km':'',mp.transmission,grade?`Grade ${grade}`:''].filter(Boolean).join(' · '))}</p>
    <div class="fb-mp-seller">
     <span class="fb-mock-avatar">DR</span>
     <div>
      <strong>${esc(profile.name||'Danny Ong')} · Very Responsive</strong>
      <small>${esc(mp.location)}</small>
     </div>
    </div>
   </div>
  </div>`;
 }

 return `<div class="fb-mock-card is-feed" aria-label="Facebook Feed Ad Preview">
  <div class="fb-mock-head">
   <span class="fb-mock-avatar">DR</span>
   <div class="fb-mock-page">
    <strong>Danny Recon Select <span class="fb-verified-dot" title="Verified Dealer">✓</span></strong>
    <small>Sponsored · 🌍</small>
   </div>
   <span class="fb-mock-more" aria-hidden="true">•••</span>
  </div>
  <p class="fb-mock-copy">${esc(firstLines)}</p>
  <div class="fb-mock-media">
   ${mediaImg}
   ${grade&&!v.conditionExample?`<span class="fb-mock-grade">Grade ${esc(grade)}</span>`:''}
  </div>
  <div class="fb-mock-cta-bar">
   <div class="fb-mock-meta">
    <small>${esc(hostLabel)}</small>
    <strong>${esc(campaignData.headline)}</strong>
    <span>${esc(campaignData.linkDescription)}</span>
   </div>
   <a class="fb-mock-btn" href="${esc(campaignData.campaign==='fb_whatsapp_ctwa'?campaignData.whatsappUrl:campaignData.adUrl)}" target="_blank" rel="noopener">${esc(campaignData.ctaLabel)}</a>
  </div>
 </div>`;
}

export function openFacebookAdStudio(vehicle,profile={},doc=document,options={}){
 const origin=options.origin||resolveLiveOrigin(doc);
 let activeCampaign=options.campaign||'fb_feed_ad';
 let activeLang=options.lang||'en';
 let activeTone=options.tone||'standard';
 let activePreview='feed';
 let activePosterFormat=activeCampaign==='fb_reels_ad'?'9:16':'4:5';
 let activePosterTheme='light';
 let includeMonthly=options.includeMonthly!==false;
 let promoHeadline=options.promoHeadline||'';
 const dialog=doc.createElement('dialog');
 dialog.className='facebook-post-dialog is-wide';
 dialog.setAttribute('aria-labelledby','facebookPostTitle');
 const isLive=['available','reserved','sold'].includes(vehicle?.status);
 const statusLabel={available:'Available (Live)',reserved:'Booked (Live Notice)',sold:'Sold (Live Notice)'}[vehicle?.status]||'Draft (Not Public Yet)';
 const carName=[vehicle?.manufactureYear||vehicle?.year,vehicle?.make||vehicle?.brand,vehicle?.model].filter(Boolean).join(' ');
 dialog.innerHTML=`
  <header>
   <div>
    <p class="fb-dialog-eyebrow">FACEBOOK ADS · MARKETPLACE · LIVE WEBSITE SYNC</p>
    <h2 id="facebookPostTitle">${carName?esc(carName):'Facebook Ad & Post Builder'}</h2>
   </div>
   <button type="button" data-close-post aria-label="Close Facebook post">×</button>
  </header>
  <div class="fb-sync-banner ${isLive?'is-live':'is-draft'}">
   <strong>Stock Sync: ${statusLabel}</strong>
   <span>${isLive?'Dynamic OpenGraph tags + live price/availability sync automatically when buyers tap or share this URL on Facebook.':'Publish or set this unit to Available/Booked so Facebook visitors see it immediately when they tap your ad link.'}</span>
  </div>
  <div class="fb-modal-columns">
   <div class="fb-modal-left">
    <div class="fb-builder-grid">
     <label class="field">
      <span>Ad Placement / Objective</span>
      <select id="fbCampaignSelect">
       ${FB_AD_PRESETS.map(p=>`<option value="${p.id}" ${p.id===activeCampaign?'selected':''}>${p.label}</option>`).join('')}
      </select>
     </label>
     <label class="field">
      <span>Copy Tone</span>
      <select id="fbToneSelect">
       ${FB_COPY_TONES.map(t=>`<option value="${t.id}" ${t.id===activeTone?'selected':''}>${t.label}</option>`).join('')}
      </select>
     </label>
    </div>
    <div class="fb-lang-toolbar">
     <div class="fb-seg-group" role="group" aria-label="Ad copy language">
      ${FB_COPY_LANGUAGES.map(l=>`<button type="button" class="fb-seg-btn ${l.id===activeLang?'is-active':''}" data-fb-lang="${l.id}">${l.label}</button>`).join('')}
     </div>
     <label class="fb-inline-toggle">
      <input type="checkbox" id="fbIncludeMonthly" ${includeMonthly?'checked':''}>
      <span>Include monthly RM</span>
     </label>
    </div>
    <label class="field" style="margin-top:10px">
     <span>Promo Hook (Optional)</span>
     <input id="fbPromoInput" type="text" value="${esc(promoHeadline)}" placeholder="e.g. Fresh Arrival · Verified Grade 4.5A" maxlength="80">
    </label>
    <div class="fb-promo-chips">
     ${['Fresh Arrival','Verified Grade','Zero Deposit Option','Price Reduced','Ready Stock'].map(tag=>`<button type="button" class="fb-promo-chip" data-fb-promo="${tag}">+ ${tag}</button>`).join('')}
    </div>
    <div class="fb-link-box">
     <label for="facebookAdLink">Tracked Destination URL (Paste in Ads Manager)</label>
     <div class="fb-link-row">
      <input id="facebookAdLink" type="text" readonly>
      <button type="button" class="button quiet small" data-copy-link>Copy URL</button>
      <a class="button quiet small" id="facebookShareDirect" target="_blank" rel="noopener">Share to FB ↗</a>
      <a class="button quiet small" id="facebookOgDebugger" target="_blank" rel="noopener" title="Refresh Facebook OpenGraph preview card">OG Debugger ↗</a>
      <a class="button quiet small" id="facebookAdPreviewLink" target="_blank" rel="noopener">Landing ↗</a>
     </div>
    </div>
    <label for="facebookPostText" style="margin-top:12px;display:block;font-size:12px;font-weight:700">Facebook Primary Text / Post Copy (Editable)</label>
    <textarea id="facebookPostText" rows="10" spellcheck="true"></textarea>
   </div>
   <div class="fb-modal-right">
    <div class="fb-preview-toolbar">
     <span class="fb-dialog-eyebrow" style="margin:0">LIVE AD MOCKUP</span>
     <div class="fb-seg-group" role="group" aria-label="Mockup format">
      <button type="button" class="fb-seg-btn is-active" data-fb-format="feed">Feed</button>
      <button type="button" class="fb-seg-btn" data-fb-format="reels">Reels 9:16</button>
      <button type="button" class="fb-seg-btn" data-fb-format="marketplace">Marketplace</button>
      <button type="button" class="fb-seg-btn" data-fb-format="poster">Poster PNG</button>
     </div>
    </div>
    <div id="fbLiveMockupMount" class="fb-mockup-mount"></div>
   </div>
  </div>
  <footer>
   <span role="status" aria-live="polite"></span>
   <div class="fb-footer-actions">
    <button type="button" class="button quiet" data-open-poster>Poster PNG Studio</button>
    <button type="button" class="button quiet" data-copy-mp>Copy Marketplace Title + Price</button>
    <button type="button" class="button quiet" data-copy-ads-pack>Copy Ads Manager Pack</button>
    <button type="button" class="button" data-copy-post>Copy full ad copy</button>
   </div>
  </footer>`;

 const text=dialog.querySelector('#facebookPostText');
 const linkInput=dialog.querySelector('#facebookAdLink');
 const previewAnchor=dialog.querySelector('#facebookAdPreviewLink');
 const shareAnchor=dialog.querySelector('#facebookShareDirect');
 const ogDebugAnchor=dialog.querySelector('#facebookOgDebugger');
 const campaignSel=dialog.querySelector('#fbCampaignSelect');
 const toneSel=dialog.querySelector('#fbToneSelect');
 const monthlyChk=dialog.querySelector('#fbIncludeMonthly');
 const promoInput=dialog.querySelector('#fbPromoInput');
 const mockupMount=dialog.querySelector('#fbLiveMockupMount');
 const statusEl=dialog.querySelector('[role=status]');

 let posterRenderSeq=0;
 const renderPosterMount=()=>{
  if(!mockupMount)return;
  const fmt=POSTER_FORMATS[activePosterFormat]||POSTER_FORMATS['4:5'];
  const base=doc.defaultView?.SITE_BASE||'/';
  mockupMount.innerHTML=`<div class="fb-poster-studio" style="display:flex;flex-direction:column;gap:10px;width:100%">
   <div class="fb-poster-controls" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
    <div class="fb-seg-group" role="group" aria-label="Poster aspect ratio">
     ${Object.values(POSTER_FORMATS).map(f=>`<button type="button" class="fb-seg-btn ${f.id===activePosterFormat?'is-active':''}" data-poster-format="${f.id}">${esc(f.shortLabel)}</button>`).join('')}
    </div>
    <div class="fb-seg-group" role="group" aria-label="Poster luxury theme">
     ${Object.values(POSTER_THEMES).map(th=>`<button type="button" class="fb-seg-btn ${th.id===activePosterTheme?'is-active':''}" data-poster-theme="${th.id}">${th.id==='light'?'Apple Light':'Porsche Night'}</button>`).join('')}
    </div>
   </div>
   <div class="fb-poster-stage" style="display:flex;justify-content:center;align-items:center;padding:8px;border-radius:14px;background:rgba(128,128,128,0.06)">
    <canvas id="fbPosterCanvas" class="fb-poster-canvas" width="${fmt.width}" height="${fmt.height}" style="width:100%;max-width:${activePosterFormat==='9:16'?'250px':'330px'};height:auto;border-radius:14px;display:block;box-shadow:0 16px 36px rgba(17,19,23,0.18)"></canvas>
   </div>
   <div class="fb-poster-actions" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
    <span class="field-hint" style="font-size:11px;margin:0">${fmt.width}×${fmt.height} PNG · 100% original car photo</span>
    <button type="button" class="button small" data-download-poster>Download ${esc(fmt.shortLabel)} PNG ↓</button>
   </div>
  </div>`;

  const canvas=mockupMount.querySelector('#fbPosterCanvas');
  const seq=++posterRenderSeq;
  if(canvas){
   renderAdPosterToCanvas(canvas,vehicle,profile,{
    format:activePosterFormat,
    theme:activePosterTheme,
    includeMonthly,
    finance:options.finance,
    promoHeadline,
    base,
   }).catch(()=>{/* Canvas 2D unavailable in headless test DOM */});
  }
  mockupMount.querySelectorAll('[data-poster-format]').forEach(btn=>btn.onclick=()=>{
   activePosterFormat=btn.dataset.posterFormat;
   renderPosterMount();
  });
  mockupMount.querySelectorAll('[data-poster-theme]').forEach(btn=>btn.onclick=()=>{
   activePosterTheme=btn.dataset.posterTheme;
   renderPosterMount();
  });
  const dlBtn=mockupMount.querySelector('[data-download-poster]');
  if(dlBtn)dlBtn.onclick=async()=>{
   if(!canvas)return;
   const mySeq=posterRenderSeq;
   try{
    await renderAdPosterToCanvas(canvas,vehicle,profile,{
     format:activePosterFormat,
     theme:activePosterTheme,
     includeMonthly,
     finance:options.finance,
     promoHeadline,
     base,
    });
    if(mySeq!==posterRenderSeq)return;
    const slug=[vehicle?.stockId||vehicle?.id||'danny-car',activePosterFormat.replace(':','x'),activePosterTheme].join('-').toLowerCase();
    downloadPosterPng(canvas,`${slug}-poster.png`,doc);
    statusEl.textContent=`Exported ${fmt.width}×${fmt.height} PNG (${POSTER_THEMES[activePosterTheme]?.label||activePosterTheme})!`;
    options.onAdGenerated?.({vehicle,campaign:activeCampaign,adUrl:linkInput.value,postText:text.value});
   }catch{
    statusEl.textContent='Poster PNG export unavailable in this browser context.';
   }
  };
 };

 const syncBuilder=(preserveEditedText=false)=>{
  const campaignData=buildFacebookAdCampaignData(vehicle,profile,origin,{
   campaign:activeCampaign,
   lang:activeLang,
   tone:activeTone,
   includeMonthly,
   finance:options.finance,
   promoHeadline,
   includeDraftLink:true,
  });
  linkInput.value=campaignData.adUrl;
  previewAnchor.href=campaignData.adUrl||'#/';
  shareAnchor.href=campaignData.shareUrl||campaignData.adUrl||'#/';
  if(ogDebugAnchor)ogDebugAnchor.href=campaignData.adUrl?`https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(campaignData.adUrl)}`:'#';
  if(!preserveEditedText)text.value=campaignData.postText;
  else campaignData.postText=text.value;
  if(mockupMount){
   if(activePreview==='poster')renderPosterMount();
   else mockupMount.innerHTML=renderFacebookAdPreviewMarkup(campaignData,vehicle,profile,activePreview,doc.defaultView?.SITE_BASE||'/');
  }
 };
 syncBuilder();

 campaignSel.onchange=()=>{
  activeCampaign=campaignSel.value;
  if(activeCampaign==='fb_reels_ad'){activePreview='reels';activePosterFormat='9:16';}
  else if(activeCampaign==='fb_marketplace')activePreview='marketplace';
  dialog.querySelectorAll('[data-fb-format]').forEach(b=>b.classList.toggle('is-active',b.dataset.fbFormat===activePreview));
  syncBuilder();
 };
 toneSel.onchange=()=>{activeTone=toneSel.value;syncBuilder();};
 monthlyChk.onchange=()=>{includeMonthly=monthlyChk.checked;syncBuilder();};
 promoInput.oninput=()=>{promoHeadline=promoInput.value;syncBuilder();};
 text.oninput=()=>syncBuilder(true);

 dialog.querySelectorAll('[data-fb-lang]').forEach(btn=>btn.onclick=()=>{
  activeLang=btn.dataset.fbLang;
  dialog.querySelectorAll('[data-fb-lang]').forEach(b=>b.classList.toggle('is-active',b===btn));
  syncBuilder();
 });
 dialog.querySelectorAll('[data-fb-format]').forEach(btn=>btn.onclick=()=>{
  activePreview=btn.dataset.fbFormat;
  dialog.querySelectorAll('[data-fb-format]').forEach(b=>b.classList.toggle('is-active',b===btn));
  syncBuilder(true);
 });
 dialog.querySelectorAll('[data-fb-promo]').forEach(btn=>btn.onclick=()=>{
  promoHeadline=btn.dataset.fbPromo;
  promoInput.value=promoHeadline;
  syncBuilder();
 });

 const copyText=async(value,msg)=>{
  try{
   await doc.defaultView.navigator.clipboard.writeText(value);
   statusEl.textContent=msg;
   options.onAdGenerated?.({vehicle,campaign:activeCampaign,adUrl:linkInput.value,postText:text.value});
  }catch{
   text.focus();
   text.select();
   statusEl.textContent='Text selected. Copy it using your device’s Copy command.';
  }
 };

 dialog.querySelector('[data-open-poster]')?.addEventListener('click',()=>{
  activePreview='poster';
  dialog.querySelectorAll('[data-fb-format]').forEach(b=>b.classList.toggle('is-active',b.dataset.fbFormat==='poster'));
  syncBuilder(true);
 });
 dialog.querySelector('[data-copy-link]').onclick=()=>copyText(linkInput.value,'Ad link copied! Paste into Facebook Ads Manager Destination URL.');
 dialog.querySelector('[data-copy-ads-pack]')?.addEventListener('click',()=>{
  const pack=buildMetaAdsManagerPack(vehicle,profile,origin,{campaign:activeCampaign,lang:activeLang,tone:activeTone,includeMonthly,finance:options.finance,promoHeadline,includeDraftLink:true});
  void copyText(pack.formattedPack,'Full Meta Ads Manager pack copied (Headline, Description, CTA, URL & Copy)!');
 });
 dialog.querySelector('[data-copy-post]').onclick=()=>copyText(text.value,'Ad post copied! Logged to recent Facebook ad activity.');
 dialog.querySelector('[data-copy-mp]').onclick=()=>{
  const mp=buildMarketplaceListingFields(vehicle,profile,origin,options.finance||{});
  void copyText(`${mp.title}\nPrice: ${mp.priceFormatted}\nMileage: ${mp.mileageKm?Number(mp.mileageKm).toLocaleString('en-MY')+' km':'TBA'}\nLocation: ${mp.location}\n\n${mp.description}`,'Marketplace listing fields & description copied!');
 };
 previewAnchor.onclick=()=>{options.onAdGenerated?.({vehicle,campaign:activeCampaign,adUrl:linkInput.value,postText:text.value});};

 const overflow=doc.body.style.overflow;
 doc.body.append(dialog);
 doc.body.style.overflow='hidden';
 dialog.querySelector('[data-close-post]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{doc.body.style.overflow=overflow;dialog.remove();});
 dialog.showModal();
 return dialog;
}

export function openFacebookPost(vehicle,profile,doc=document){
 const dialog=doc.createElement('dialog');dialog.className='facebook-post-dialog';dialog.setAttribute('aria-labelledby','facebookPostTitle');
 dialog.innerHTML='<header><h2 id="facebookPostTitle">Facebook post</h2><button type="button" data-close-post aria-label="Close Facebook post">×</button></header><label for="facebookPostText">Edit your post before copying</label><textarea id="facebookPostText" rows="18" spellcheck="true"></textarea><p class="facebook-post-note">Attach your vehicle photos in Facebook. This copies text only.</p><footer><span role="status" aria-live="polite"></span><button type="button" class="button" data-copy-post>Copy post</button></footer>';
 const text=dialog.querySelector('textarea');text.value=generateFacebookPost(vehicle,profile,resolveLiveOrigin(doc));
 const overflow=doc.body.style.overflow;doc.body.append(dialog);doc.body.style.overflow='hidden';
 dialog.querySelector('[data-close-post]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{doc.body.style.overflow=overflow;dialog.remove();});
 dialog.querySelector('[data-copy-post]').onclick=async()=>{
  const status=dialog.querySelector('[role=status]');
  try{await doc.defaultView.navigator.clipboard.writeText(text.value);status.textContent='Copied. Paste into Facebook.';}
  catch{text.focus();text.select();status.textContent='Text selected. Copy it using your device’s Copy command.';}
 };
 dialog.showModal();return dialog;
}

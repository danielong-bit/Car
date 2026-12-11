import {galleryMarkup} from './vehicle-gallery.mjs';
import {escapeHtml as esc,calculatorMarkup,conditionValues} from './vehicle-tools.mjs';
import {normalizeVehicle,estimate} from './inventory-domain.mjs';
import {buyerSpecificationGroups} from './buyer-specifications.mjs';
import {icon} from './stock-icons.mjs';

function isPdfAsset(url=''){
 const s=String(url||'').trim();
 return /\.pdf(?:$|[?#])/i.test(s)||/^data:application\/pdf/i.test(s);
}

// Server/build rendered first view. The interactive detail renderer takes over
// without waiting for a second network request.
export function initialVehicleMarkup(input,document,{base='/',pathname='',origin='https://danny.stocklist.workers.dev',listingUrl=''}={}){
 const v=normalizeVehicle(input),title=[v.year,v.make,v.model,v.variant].filter(Boolean).join(' ');
 const hasPrice=Number(v.priceRm)>0;
 const money=n=>(n==null||Number(n)<=0)?'Enquire':'RM '+Number(n).toLocaleString('en-MY');
 const monthly=hasPrice?estimate(v,document.finance):null,stock=base+'#inventory';
 const phone=String(document.profile?.phone||'60125686528').replace(/\D/g,'')||'60125686528';
 const unavailable=['sold','reserved'].includes(v.status);
 const cleanOrigin=String(origin||'https://danny.stocklist.workers.dev').replace(/\/+$/,'');
 const resolvedListingUrl=listingUrl||`${cleanOrigin}${pathname||`/vehicle/${encodeURIComponent(v.id||v.stockId)}`}`;
 const stockRef=String(v.stockId||v.id||'').trim();
 const enquiryText=v.status==='sold'
  ?`Hi Danny, I saw the ${title} (Stock #${stockRef}) is sold. Do you have similar stock?\nListing: ${resolvedListingUrl}`
  :unavailable
   ?`Hi Danny, please share similar available stock to ${title} (Stock #${stockRef}).\nListing: ${resolvedListingUrl}`
   :!hasPrice
    ?`Hi Danny, I am interested in ${title} (Stock #${stockRef}). Please share the price.\nListing: ${resolvedListingUrl}`
    :`Hi Danny, I am interested in ${title} (Stock #${stockRef}) — ${money(v.priceRm)}. Please share the details.\nListing: ${resolvedListingUrl}`;
 const enquiry='https://wa.me/'+phone+'?text='+encodeURIComponent(enquiryText);
 const enquiryLabel='Ask about this car';
 const visibleMedia=(v.gallery||[]).filter(m=>m&&m.visible!==false&&!m.video);
 const photos=visibleMedia.filter(m=>!isPdfAsset(m.url));
 const pdfDocs=[];
 const seenPdf=new Set();
 for(const m of visibleMedia){
  if(m?.url&&isPdfAsset(m.url)&&!seenPdf.has(m.url)){
   seenPdf.add(m.url);
   pdfDocs.push({url:m.url,label:m.caption||m.label||'Auction / Inspection Report (PDF)'});
  }
 }
 const rawAuctionUrl=typeof v.auctionReport==='string'?v.auctionReport:(v.auctionReport?.url||'');
 if(rawAuctionUrl&&isPdfAsset(rawAuctionUrl)&&!seenPdf.has(rawAuctionUrl)){
  seenPdf.add(rawAuctionUrl);
  pdfDocs.push({url:rawAuctionUrl,label:v.auctionReport?.name||'Original Auction Report (PDF)'});
 }
 const sections=[['vehicleGallery','Photos'],['vehicleSpecifications','Equipment & specs'],...(hasPrice?[['vehicleCalculator','Loan calculator']]:[]),['vehicleContact','Enquire & visit']];
 const mileageVal=v.mileage||(v.mileageKm!=null?Number(v.mileageKm).toLocaleString('en-MY')+' km':'');
 const gradeParts=[v.auctionGrade,v.interiorGrade].filter(Boolean);
 const gradeVal=gradeParts.length?gradeParts.join(' / '):'';
 const showroomVal=String(v.location||'').trim();
 const facts=[
  ['mileage','Mileage',mileageVal&&!/^(?:not provided|—|-)$/i.test(String(mileageVal).trim())?mileageVal:'Not listed'],
  ['shield','Auction Grade',gradeVal&&!v.conditionExample?gradeVal:'Not listed'],
  ['map','Showroom',showroomVal&&!/^(?:not provided|—|-)$/i.test(showroomVal)?showroomVal:'Not listed'],
  ['calendar','Year',v.year?String(v.year):'Not listed'],
 ];
 const specs=buyerSpecificationGroups(v,conditionValues(v)).core;
 const gallery=galleryMarkup(photos,title,'en');
 const pdfMarkup=pdfDocs.length
  ?`<section class="detail-info vehicle-documents" id="vehicleDocuments" aria-label="Vehicle documents"><h2 class="spec-list-heading">Documents</h2><div class="detail-quick-chips">${pdfDocs.map(d=>`<a class="detail-quick-chip" href="${esc(d.url)}" target="_blank" rel="noopener" data-pdf-document="true">📄 ${esc(d.label)} ↗</a>`).join('')}</div></section>`
  :'';
 const askWa=q=>'https://wa.me/'+phone+'?text='+encodeURIComponent(`Hi Danny, ${title} (Stock #${stockRef}): ${q}\nListing: ${resolvedListingUrl}`);
 const quickChips=[
  [unavailable?'Similar stock?':'Still available?',unavailable?`Please share similar available stock to ${title} (Stock #${stockRef}).`:`Is ${title} (Stock #${stockRef}) still available for viewing?`],
  ['Original auction sheet',`Please send the original Japanese auction sheet for ${title} (Stock #${stockRef}).`],
  ...(hasPrice&&v.status!=='sold'?[['9-yr loan quote',`Please calculate a 9-year bank loan quote for ${title} (Stock #${stockRef}, ${money(v.priceRm)}).`]]:(!hasPrice&&!unavailable?[['Ask for price',`Please share the price for ${title} (Stock #${stockRef}).`]]:[])),
  ['Warranty & condition',`Please explain the vehicle condition, inspection report, and warranty options for ${title} (Stock #${stockRef}).`]
 ];
 return `<div class="detail-topline"><a class="detail-back-btn" href="${esc(stock)}" id="detailBackBtn"><span class="back-arrow" aria-hidden="true">←</span><span>Back to Stock</span></a><a class="mobile-detail-wordmark" href="${esc(base)}" aria-label="Danny Recon Select"><span class="brand-logo full-brand" aria-hidden="true"><img class="brand-logo-img brand-wordmark logo-dark" src="${esc(base)}assets/brand-wordmark-black.png" alt="" width="28" height="20" decoding="async"><img class="brand-logo-img brand-wordmark logo-light" src="${esc(base)}assets/brand-wordmark-white.png" alt="" width="28" height="20" decoding="async"></span><span class="brand-wordmark-text"><span>DANNY</span><small>RECON SELECT</small></span></a><div class="breadcrumbs"><a href="${esc(base)}">Home</a><span>/</span><a href="${esc(stock)}">Stock</a><span>/</span><span>${esc(stockRef)}</span></div></div>
 <nav class="detail-section-nav" aria-label="Vehicle sections">${sections.map(([id,name],i)=>`<a href="${esc(pathname)}#${id}" data-detail-section="${id}" ${i===0?'aria-current="location"':''}>${name}</a>`).join('')}</nav>
 <div class="detail-grid" data-initial-vehicle="${esc(v.id)}"><div class="vehicle-reading-column">${gallery}${pdfMarkup}<section class="detail-info vehicle-specifications" id="vehicleSpecifications"><h2 class="spec-list-heading">Key specifications</h2><dl class="full-spec-list">${specs.filter(([,value])=>value).map(([name,value])=>`<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></section></div>
 <aside class="detail-purchase" aria-label="Vehicle summary and enquiries"><section class="purchase-heading" aria-labelledby="vehicleTitle"><div class="detail-status"><span class="detail-eyebrow-meta">${esc(v.year)} · ${esc(v.conditionType==='Recond'?'JAPAN RECOND':v.conditionType)}</span><span class="vehicle-availability" data-status="${esc(v.status)}">${v.status==='reserved'?'Booked':v.status==='sold'?'Sold':'Available'}</span></div><h1 id="vehicleTitle">${esc(v.make+' '+v.model)}</h1>${v.variant?`<p class="vehicle-variant">${esc(v.variant)}</p>`:''}<div class="purchase-price-row"><div class="purchase-price-main"><p class="stock-price${v.status==='sold'?' is-sold':''}">${v.status==='sold'?'SOLD':money(v.priceRm)}</p>${monthly!=null?`<p class="detail-monthly-est">≈ ${money(monthly)}/month est.</p>`:''}</div><div class="purchase-stock-actions"><button type="button" class="share-car-btn" id="shareCarButton">${icon('share')}<span>Share car</span></button><button type="button" class="share-car-btn share-family-btn" id="shareFamilyButton">${icon('wa')}<span>Share to Family</span></button></div></div><p class="vehicle-stock-ref">Stock reference <code>${esc(stockRef)}</code></p></section>
 <section class="purchase-summary"><h2 class="detail-card-title">At a glance</h2><div class="purchase-facts">${facts.map(([ico,name,value])=>`<div>${icon(ico)}<span><small>${name}</small><strong>${esc(value)}</strong></span></div>`).join('')}</div></section>
 <section class="vehicle-contact" id="vehicleContact"><h2 class="detail-card-title">Talk to Danny</h2><p class="contact-card-copy">Ask a question or arrange to see this car.</p><a class="button vehicle-primary-enquiry" data-wa-vehicle="${esc(v.id)}" href="${esc(enquiry)}" target="_blank" rel="noopener">${icon('wa')}<span>${enquiryLabel}</span>${icon('arrow')}</a><div class="detail-quick-chips" aria-label="Quick questions">${quickChips.map(([label,prompt])=>`<a class="detail-quick-chip" data-wa-vehicle="${esc(v.id)}" href="${esc(askWa(prompt))}" target="_blank" rel="noopener">${esc(label)}</a>`).join('')}</div><div class="danny-trust-strip" aria-label="Danny Recon Select assurance"><div class="danny-trust-item"><span class="danny-trust-dot" aria-hidden="true"></span><span><strong>Direct with Danny</strong><span>Shah Alam showroom</span></span></div><div class="danny-trust-item"><span class="danny-trust-dot" aria-hidden="true"></span><span><strong>Original Auction Sheet</strong><span>Inspection welcome</span></span></div><div class="danny-trust-item"><span class="danny-trust-dot" aria-hidden="true"></span><a class="danny-trust-link" href="${esc(base)}services/"><strong>XPEL / 3M Tint Ready</strong><span>Tint packages ↗</span></a></div></div></section>${hasPrice?calculatorMarkup(v,document.finance,'en'):''}</aside></div>`;
}

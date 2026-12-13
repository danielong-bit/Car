import {validReportUrl} from './inventory-domain.mjs';
import {escapeHtml as esc,translator} from './vehicle-tools.mjs';

const isPdf=url=>/\.pdf(?:$|[?#])|^data:application\/pdf/i.test(String(url||'').trim());
const value=text=>/^(?:not provided|尚未提供|belum diberikan|—|-|n\/a)$/i.test(String(text??'').trim())?'':String(text??'').trim();

export function auctionGradeMarkup(v,lang='en'){
 const tr=translator(lang),report=v.auctionReport;
 const source=typeof report==='string'?report:report?.url;
 const reportUrl=!v.conditionExample&&report?.visible!==false&&validReportUrl(source)?source:'';
 const auction=!v.conditionExample&&value(v.auctionGrade||v.grade);
 const interior=auction&&value(v.interiorGrade);
 if(!auction&&!interior&&!reportUrl)return '';
 const title=auction||interior?tr('What does the grade mean?','这个等级是什么意思？','Apakah maksud gred ini?'):tr('Auction report','拍卖报告','Laporan lelong');
 const context=auction||interior?tr('Auction grades describe condition at the time of auction. Interior grades describe the cabin. Grading varies by auction house.','拍卖等级反映当时的车况，内饰等级反映车厢状况。各拍卖行的评分标准可能不同。','Gred lelong menunjukkan keadaan kereta ketika dilelong. Gred dalaman merujuk kepada kabin. Skala berbeza mengikut rumah lelong.'):'';
 return `<details class="auction-grade-help"><summary>${title}</summary>${context?`<p>${context}</p>`:''}${reportUrl?`<a class="spec-report-link" href="${esc(reportUrl)}" target="_blank" rel="noopener">${tr('View this car’s auction report','查看这辆车的拍卖报告','Lihat laporan lelong kereta ini')} ↗</a>`:''}</details>`;
}

// One ordered gallery, one set of facts, before and after hydration.
export function listingView(v,lang='en'){
 const tr=translator(lang),photos=[],documents=new Map();
 const addReport=(url,label)=>{
  if(url&&isPdf(url)&&/^(?:\/(?!\/)|https?:\/\/|data:application\/pdf|(?:\.\/)?assets\/)/i.test(url)&&!documents.has(url))documents.set(url,label||tr('Auction / Inspection Report (PDF)','拍卖或验车报告 (PDF)','Laporan lelong / pemeriksaan (PDF)'));
 };
 for(const m of v.gallery||[]){
  if(!m?.url||m.visible===false||m.video)continue;
  if(isPdf(m.url))addReport(m.url,m.caption||m.label);
  else photos.push(m);
 }
 const cover=photos.findIndex(m=>m.url===v.coverImageUrl);
 if(cover>0)photos.unshift(...photos.splice(cover,1));
 const report=v.auctionReport;
 if(report?.visible!==false)addReport(typeof report==='string'?report:report?.url,report?.name||tr('Original Auction Report (PDF)','原始拍卖报告 (PDF)','Laporan lelong asal (PDF)'));
 const docs=tr('Documents','文件','Dokumen');
 const pdfMarkup=documents.size
  ?`<section class="detail-info vehicle-documents" id="vehicleDocuments" aria-label="${docs}"><h2 class="spec-list-heading">${docs}</h2><div class="detail-quick-chips">${[...documents].map(([url,label])=>`<a class="detail-quick-chip" href="${esc(url)}" target="_blank" rel="noopener" data-pdf-document="true">${esc(label)} ↗</a>`).join('')}</div></section>`:'';
 const grade=!v.conditionExample&&value(v.auctionGrade)?[value(v.auctionGrade),value(v.interiorGrade)].filter(Boolean).join(' / '):'';
 const mileage=value(v.mileage)||(v.mileageKm!=null&&Number.isFinite(Number(v.mileageKm))?Number(v.mileageKm).toLocaleString('en-MY')+' km':'');
 const missing=tr('Not listed','未列明','Tidak dinyatakan');
 const location=value(v.location);
 const facts=[
  ['mileage',tr('Mileage','里程','Perbatuan'),mileage||missing],
  ['shield',tr('Auction Grade','拍卖评分','Gred lelong'),grade||missing],
  ['map',tr('Showroom','看车地点','Bilik pameran'),location||missing]
 ];
 const name=[/^bmw$/i.test(v.make)?'BMW':v.make,v.model].filter(Boolean).join(' ');
 const variant=value(v.variant).replace(/(?:\s*[·•|])+$/,'').trim();
 const stock=String(v.stockId||v.id||'').trim();
 const reference=[v.year,stock&&tr('Stock','库存','Stok')+' #'+stock].filter(Boolean).join(' · ');
 return {photos,pdfMarkup,facts,name,location,reference,variant:/^base$/i.test(variant)?'':variant};
}

export function listingEnquiry(v,href,lang='en'){
 const tr=translator(lang);
 const car=[v.year,/^bmw$/i.test(v.make)?'BMW':v.make,v.model,value(v.variant).replace(/(?:\s*[·•|])+$/,'')].filter(Boolean).join(' ');
 const ref=`${car} (Stock #${String(v.stockId||v.id||'').trim()})`;
 const price=Number(v.priceRm)>0?'RM '+Number(v.priceRm).toLocaleString('en-MY'):'';
 const unavailable=['sold','reserved'].includes(v.status);
 const request=unavailable
  ?tr(`I saw ${ref} is ${v.status==='sold'?'sold':'booked'}. Do you have similar stock?`,`${ref} 已${v.status==='sold'?'售出':'被预订'}，还有类似的现车吗？`,`${ref} sudah ${v.status==='sold'?'dijual':'ditempah'}. Ada stok lain yang serupa?`)
  :price?tr(`I am interested in ${ref} — ${price}. Please share the details.`,`我想了解 ${ref}（${price}）的详情。`,`Saya berminat dengan ${ref} pada harga ${price}. Boleh kongsi butirannya?`)
  :tr(`I am interested in ${ref}. Please share the price.`,`请问 ${ref} 的价格是多少？`,`Boleh kongsikan harga ${ref}?`);
 return tr('Hi Danny, ','Danny 你好，','Hai Danny, ')+request+'\n'+tr('Listing: ','车源：','Pautan: ')+href;
}

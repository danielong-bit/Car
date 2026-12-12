import test from 'node:test';
import assert from 'node:assert/strict';
import {listingView,listingEnquiry} from '../../public/listing-focus.mjs';
import {initialVehicleMarkup} from '../../public/vehicle-initial.mjs';

const car={id:'test',stockId:'01507',make:'Bmw',model:'525LI',variant:'Grey ·',status:'available',priceRm:343800,year:2025,mileageKm:7200,location:'Mai Auto (Bukit Jelutong)',auctionGrade:'5',interiorGrade:'A'};
const href='https://example.com/stock/01507/?utm_source=facebook';

test('direct listing uses the selected cover and separates visible reports in both render paths',()=>{
 const pdf='/assets/uploads/test.pdf?view=1';
 const data={...car,coverImageUrl:'/assets/cover.webp',gallery:[
  {url:pdf,caption:'Report & inspection'}, {url:'/assets/other.jpg'}, {url:'/assets/cover.webp'}, {url:'/assets/private.pdf',visible:false}
 ],auctionReport:{url:pdf}};
 const view=listingView(data);
 assert.deepEqual(view.photos.map(p=>p.url),['/assets/cover.webp','/assets/other.jpg']);
 assert.equal((view.pdfMarkup.match(/data-pdf-document/g)||[]).length,1);
 assert.ok(view.pdfMarkup.includes('Report &amp; inspection'));
 assert.ok(!view.pdfMarkup.includes('private'));
 const html=initialVehicleMarkup(data,{profile:{},finance:{}},{listingUrl:href});
 assert.ok(html.includes('2025 · Stock #01507')&&html.includes('BMW 525LI')&&html.includes('5 / A'));
 assert.match(html, /<p class="vehicle-variant">Grey<\/p>/);
 assert.doesNotMatch(html, /Grey%20%C2%B7/i, 'WhatsApp drafts must not append a trailing separator');
 assert.ok(html.includes('data-pdf-document')&&!html.match(/<img[^>]*\.pdf/));
 assert.match(html,/class="listing-questions"><summary>Quick questions/);
});

test('empty and example values never become auction claims',()=>{
 const view=listingView({...car,conditionExample:true,location:'—',mileageKm:null},'zh');
 assert.deepEqual(view.facts.map(f=>f[2]),['未列明','未列明','未列明']);
 assert.equal(listingView({...car,auctionGrade:''},'ms').facts[1][2],'Tidak dinyatakan');
});

test('stock number, campaign, condition and language survive WhatsApp handoff',()=>{
 for(const lang of ['en','zh','ms']){
  for(const status of ['available','reserved','sold']){
   for(const priceRm of [0,null,343800]){
    const text=listingEnquiry({...car,status,priceRm},href,lang);
    assert.ok(text.includes('#01507')&&text.includes(href));
    assert.equal(text.includes('RM 343,800'),Boolean(priceRm)&&status==='available');
    assert.doesNotMatch(text,/Grey ·|RM 0/);
    if(status!=='available')assert.match(text,/similar|类似|serupa/);
    else if(!priceRm)assert.match(text,/price|价格|harga/);
   }
  }
 }
});

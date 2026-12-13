import test from 'node:test';
import assert from 'node:assert/strict';
import {publicContent} from '../../content-contracts.mjs';
import {publicDocument} from '../../lib/cms/contracts.mjs';
import {normalizeDocument,normalizeVehicle} from '../../public/inventory-domain.mjs';
import {DANNY_FACEBOOK_URL,normalizeStockRecord} from '../../public/stock-data.mjs';

const listing={
 id:'f4fbdd61-31ec-442e-8d6c-65d0facb175f',stockId:'01507',make:' Bmw ',brand:'Bmw',model:'525LI',
 variant:'Grey ·',sub:' | Grey ·  ',year:2025,status:'available',engine:'—',engineCc:null,fuelType:'',body:'',
 warrantyInfo:'Owner confirmed terms',features:[],description:'',coverPhotoId:'front',
 albumNote:'Private note',
 gallery:[
  {id:'front',url:'/assets/uploads/24237ac9-ff55-4e02-b5d3-805ee9f6f141.webp',category:'Exterior',label:'Photo',focalX:50,focalY:43,framing:'crop'},
  {id:'engine',url:'/assets/uploads/e352fd08-2053-4331-9c7c-6bc5f3380be6.webp',category:'Exterior',label:'Photo'},
  {id:'wheel',url:'/assets/uploads/32647cd6-0524-41ea-aebf-92950fbf3ca3.webp',category:'Exterior',label:'Photo'},
  {id:'seats',url:'/assets/uploads/2827985a-e4b7-4916-b03f-bde31c4e92ff.webp',category:'Exterior',label:'Photo',visible:false},
 ]
};
const m2={id:'d766eeb4-f4a9-4787-b42f-6c09e00d3abb',stockId:'26815',make:'Bmw',model:'M2 Coupe',body:'Performance',year:2024,status:'available'};
const reqDoc={profile:{name:'Danny',phone:'60125686528',facebook:''},homepage:{},vehicles:[listing,m2,{...m2,id:'draft',status:'draft'}]};
test('Normalize known casing, descriptors and body; keep unknown models and preserve powertrain choices',()=>{
 const cases=[
  [{make:'Bmw',model:'M2 Coupe',body:'Performance'},['BMW','M2 Coupe','Coupe']],
  [{brand:'lexus',model:'Rx300'},['Lexus','RX300',undefined]],
  [{make:'Lexus',model:'Rx 500H F Sport'},['Lexus','RX 500h F Sport',undefined]],
  [{make:'Unknown',model:'Car-X',body:'Custom'},['Unknown','Car-X','Custom']],
 ];
 for(const [raw,expected] of cases){const o=normalizeStockRecord(raw);assert.deepEqual([o.make,o.model,o.body],expected);}
 const input={...listing,engine:'Verified owner engine',engineCc:1998,fuelType:'Owner fuel',features:['Owner option'],description:'Owner description'};
 const row=normalizeStockRecord(input);
 assert.deepEqual([row.engine,row.engineCc,row.fuelType,row.features,row.description,row.warrantyInfo],
  ['Verified owner engine',1998,'Owner fuel',['Owner option'],'Owner description','Owner confirmed terms']);
 assert.equal(normalizeStockRecord({...listing,id:'replacement'}).engineCc,null);
 assert.equal(normalizeStockRecord({...listing,year:2023}).engineCc,null);
});

test('Live/public build projections agree on reviewed stock without leaking draft/photo content',()=>{
 const untouched=structuredClone(reqDoc);
 for(const serialize of [publicContent,publicDocument]){
  const doc=serialize(reqDoc),[v,c]=doc.vehicles;
  assert.deepEqual(doc.vehicles.map(x=>x.id),[listing.id,m2.id]);
  assert.deepEqual([v.make,v.model,v.variant,v.sub,v.body,v.engineCc,v.fuelType],['BMW','525Li','Grey','Grey','Sedan',1998,'Petrol']);
  assert.deepEqual([c.make,c.model,c.body,c.engineCc,c.fuelType],['BMW','M2 Coupe','Coupe',2993,'Petrol']);
  assert.equal(c.warrantyInfo||'','');
  assert.ok(v.features.includes('Digital instrument display'));
  assert.equal(v.warrantyInfo,listing.warrantyInfo);
  assert.deepEqual(v.gallery.map(x=>x.category),['Exterior','Engine','Detail']);
  assert.deepEqual(v.gallery[0],listing.gallery[0]);
  assert.equal(v.coverImageUrl,listing.gallery[0].url);
  assert.equal(v.albumNote,undefined);
  assert.equal(doc.profile.facebook,DANNY_FACEBOOK_URL);
 }
 assert.deepEqual(reqDoc,untouched);
});

test('CMS preserves explicit photo categories (including Exterior), picture geometry and owner Facebook URL',()=>{
 const edits=structuredClone(listing);
 edits.gallery[1]={...edits.gallery[1],category:'Exterior',categoryVerified:true};
 edits.gallery[2]={...edits.gallery[2],category:'Interior'};
 const v=normalizeVehicle(edits);
 assert.deepEqual(v.gallery.map(x=>x.category),['Exterior','Exterior','Interior','Interior']);
 assert.deepEqual(v.gallery[0],listing.gallery[0]);
 assert.equal(v.coverPhotoId,'front');
 assert.equal(v.gallery[3].visible,false);
 assert.equal(normalizeStockRecord({...listing,gallery:[{...listing.gallery[1],url:'/assets/uploads/different.webp'}]}).gallery[0].category,'Exterior');
 assert.equal(normalizeStockRecord({gallery:[{id:'new',url:'/example.webp',category:'Photo'}]}).gallery[0].category,'Detail');
 assert.equal(normalizeDocument(reqDoc).profile.facebook,DANNY_FACEBOOK_URL);
 const own={...reqDoc.profile,facebook:'https://www.facebook.com/owner-confirmed'};
 assert.equal(normalizeDocument({...reqDoc,profile:own}).profile.facebook,own.facebook);
 assert.equal(publicContent({...reqDoc,profile:own}).profile.facebook,own.facebook);
 assert.equal(publicContent({...reqDoc,profile:{name:'Test only'}}).profile.facebook,undefined);
});

// Dealer's existing published Facebook destination, previously hard-coded in buyer templates.
export const DANNY_FACEBOOK_URL='https://www.facebook.com/reel/1834658307548568';

const makeNames={bmw:'BMW',mini:'MINI',byd:'BYD',mg:'MG',gmc:'GMC',lexus:'Lexus',audi:'Audi',toyota:'Toyota'};
const cleanLabel=value=>typeof value==='string'?value.split(/[·|]/).map(s=>s.trim()).filter(Boolean).join(' · '):'';
const unknown=value=>value==null||/^(?:|[-—]+|n\/?a|not (?:listed|provided)|unknown)$/i.test(String(value).trim());

// Match the inspected publication by permanent ID, stock number, make, model
// and year. Do not carry equipment or photographs over to replacement stock.
// M2 engine: BMW G87 documentation (BMW Group launch and BMW Malaysia technical data).
// 525Li engine: BMW China G68 specifications. Cabin/wheel features below are
// conservative descriptions of what is visible in each car's own photos.
const checkedStocks={
 '28615':{id:'bedfbcec-69b7-4137-bf93-8601bef78958',model:'M2 Coupe',year:2023},
 '05064':{id:'ad0d7d71-3549-4f54-98dd-b2887326aefe',model:'M2 Coupe',year:2024},
 '26815':{id:'d766eeb4-f4a9-4787-b42f-6c09e00d3abb',model:'M2 Coupe',year:2024},
 '01507':{id:'f4fbdd61-31ec-442e-8d6c-65d0facb175f',model:'525Li',year:2025},
};
const reviewedAlbums={
 '28615':{
  Interior:['70bc5049-a1ce-41ab-9f73-1852c5ccae66'],
  Detail:['11d77ab5-2b04-4507-a291-89b972ee591e','c29b291f-829a-4a57-bb4c-55a7a321d1be','a82c01f4-eb05-4d32-953b-ffb5586a8c37']
 },
 '05064':{
  Detail:['9cbabe62-e0cc-4f14-8fc1-c4fea4b2849c','a1e29b0d-a5cc-43ef-a9a8-99a7257707f1','ab404844-9f4e-40ad-b883-955afab352ad','6ccdc2e5-9283-4f9b-947d-2df96c2be435']
 },
 '26815':{
  Interior:['c0453561-3460-4b2c-893f-b4095bf33c35','70908973-b817-4b03-9cc3-97aec5068118','bcdca8b1-92a6-42dc-8b76-c934a02ba337','dbebd044-56bc-4267-a0f3-c873a287e842','4d7c95db-1bb2-4724-bd68-2ac6d036273b','489c3429-189a-4ba1-860f-11f782610102','3b6f5833-6682-4c60-973e-b03c7575a358'],
  Engine:['38361582-d13d-4891-a1f4-ed5e582438c6'],
  Detail:['508341f8-c7cf-4c57-bc0f-6a98dc8b785a','bd1f2ee4-2e18-47e3-86a1-25ca5e3bb95d','1ec6c95f-f5bf-4e4a-9fd6-b3a0e24b95a1','a1711ad0-de6c-411c-b4c4-ffa72aa1c0c5']
 },
 '01507':{
  Interior:['63526ede-2a3a-4b6a-b888-bbf4efa8327c','a2bb1c95-ecd9-4385-b6aa-fd59aab2ec59','618cc3b4-e691-44c6-b5f0-075c3d849165','8a76b956-798c-469b-a64d-eca097d62f5c','cfa67a6a-f1a9-4e68-93ee-02438ff4f2cb','2827985a-e4b7-4916-b03f-bde31c4e92ff','69acc5b4-81ee-4a7b-8fc6-d947406fcf62','59cac45e-9794-4826-8d86-901bd397105c','cfe04675-31dd-4d15-be54-f7fdb0e5f98d','e0fc003b-a124-49bc-ad87-41305edeabe2','bd81a758-395d-4781-bbfb-1b20fae7a329','bf940e15-7723-440e-bef9-867aafad059b'],
  Engine:['e352fd08-2053-4331-9c7c-6bc5f3380be6'],
  Detail:['d144e70f-d758-4998-9bc5-ac5eefb8b4ea','32647cd6-0524-41ea-aebf-92950fbf3ca3','7e22d2d3-541f-4810-9c25-b9b7b53af90c','9e9fac93-2931-43ad-af68-03e9b38a8b66']
 }
};
const categoryNames={exterior:'Exterior',interior:'Interior',engine:'Engine',detail:'Detail',details:'Detail'};
function stockPhoto(media,album){
 if(!media||typeof media!=='object'||media.video)return media;
 const current=String(media.category||'').trim(),caption=String(media.label||media.caption||'').trim();
 const key=String(media.url||'').match(/^(?:https:\/\/danny\.stocklist\.workers\.dev)?\/?assets\/uploads\/([\da-f-]+)\.webp(?:[?#].*)?$/i)?.[1];
 // Older bulk imports put Photo/Exterior placeholders under Exterior.
 // Explicit selections and existing descriptive labels win.
 const legacyTag=media.categoryVerified!==true&&(!current||/^(photo|exterior)$/i.test(current))&&/^(photo|exterior)$/i.test(caption);
 let category=legacyTag&&key&&Object.keys(album||{}).find(k=>album[k].includes(key));
 if(!category)category=categoryNames[current.toLowerCase()]||(/^(?:photo|image)?$/i.test(current)?(categoryNames[caption.toLowerCase()]||'Detail'):current);
 return {...media,category};
}
export function normalizeCatalogProfile(profile={}){
 profile=profile&&typeof profile==='object'&&!Array.isArray(profile)?profile:{};
 const name=String(profile.name||'').trim(),phone=String(profile.phone||'').replace(/\D/g,'');
 const facebook=typeof profile.facebook==='string'?profile.facebook.trim():'';
 if(facebook)return {...profile,facebook};
 // This is the same contact already used by Danny's deployed social buttons.
 if(/^danny(?: ong)?$/i.test(name)&&phone==='60125686528')return {...profile,facebook:DANNY_FACEBOOK_URL};
 return profile;
}
export function normalizeStockRecord(input={}){
 const v={...input};
 const brand=String(v.make||v.brand||'').trim();
 if(brand)v.make=v.brand=Object.hasOwn(makeNames,brand.toLowerCase())?makeNames[brand.toLowerCase()]:brand;
 if(typeof v.model==='string'){
  v.model=v.model.trim();
  if(makeNames.lexus===v.make)v.model=v.model.replace(/\brx(\s*\d{3}h?\+?)\b/i,(_,suffix)=>'RX'+suffix.toLowerCase());
  if(makeNames.bmw===v.make)v.model=v.model.replace(/^525li$/i,'525Li').replace(/^m2\s+coup[eé]$/i,'M2 Coupe');
 }
 for(const key of ['variant','sub'])if(Object.hasOwn(v,key))v[key]=cleanLabel(v[key]);
 const stockId=String(v.stockId||'').trim(),record=Object.hasOwn(checkedStocks,stockId)?checkedStocks[stockId]:null;
 const verified=record&&record.id===v.id&&v.make==='BMW'&&v.model===record.model&&Number(v.manufactureYear??v.year)===record.year;
 const body=typeof v.body==='string'?v.body.trim():'';
 if(v.make==='BMW'&&v.model==='M2 Coupe'&&(!body||/^performance$/i.test(body)))v.body='Coupe';
 else if(v.make==='BMW'&&v.model==='525Li'&&!body)v.body='Sedan';
 else if(body!==v.body&&Object.hasOwn(v,'body'))v.body=body;
 if(verified){
  const sedan=v.model==='525Li';
  if(unknown(v.engine))v.engine=sedan?'2.0L turbocharged petrol inline-four':'3.0L twin-turbo petrol inline-six';
  if(unknown(v.engineCc))v.engineCc=sedan?1998:2993;
  if(unknown(v.fuelType))v.fuelType='Petrol';
  if(unknown(v.description))v.description=sedan
   ?'BMW 525Li long-wheelbase sedan with a 2.0L turbocharged petrol engine.'
   :'BMW M2 Coupe with a 3.0L twin-turbo petrol inline-six.';
  if(v.features==null||Array.isArray(v.features)&&v.features.length===0){
   v.features=sedan?['Digital instrument display','Glass roof','Rear cabin air vents','Alloy wheels']:['Digital instrument display','Alloy wheels'];
  }
 }
 if(Array.isArray(v.gallery))v.gallery=v.gallery.map(m=>stockPhoto(m,verified?reviewedAlbums[stockId]:null));
 return v;
}

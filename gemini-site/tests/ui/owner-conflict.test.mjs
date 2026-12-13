import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const script = readFileSync(new URL('../../public/warp-speed-enhancements.js',import.meta.url),'utf8');
const turn = () => new Promise(resolve=>setImmediate(resolve));
const vehicle = { id:'internal-car', stockId:'00012', status:'reserved', priceRm:360000, mileageKm:12000, coverPhotoId:'second',
  gallery:[{id:'first',url:'/front.webp'},{id:'second',url:'/rear.webp'}] };
const documentFor = (vehicles) => ({document:{vehicles},revision:3});
const response = data => new Response(JSON.stringify(data));

async function conflict(t, handler) {
  const dom = new JSDOM('<div id="publishConfirmCarInfo">BMW · Stock #00012</div><div id="publishConfirmError" class="hidden"></div>' +
    '<input id="editPrice" value="888888"><input id="editMileage" value="999 km">',{runScripts:'outside-only'});
  const w = dom.window, calls=[];
  t.after(()=>w.close());
  const get = id => w.document.getElementById(id);
  Object.assign(get('publishConfirmCarInfo').dataset,{vehicleId:'internal-car',stockId:'00012',status:'In Stock',price:'340000',mileage:'10,000 km',coverPhotoId:'first'});
  w.fetch = async (url,opts) => {
    calls.push([url,opts?.method || 'GET']);
    return handler();
  };
  w.eval(script);
  await turn();
  const notice = get('publishConfirmError');
  notice.innerHTML = '<button id="publishConflictReloadBtn">Reload latest</button>';
  notice.classList.remove('hidden');
  await turn();
  const click = async () => { get('publishConflictCompareBtn').click(); await turn(); };
  return {get,click,calls,box:get('publishConflictDiffBox')};
}

test('Conflict compare uses the selected listing and latest owner draft, not stale drawer values or stock ID as internal ID',async t=>{
  const {click,calls,box}=await conflict(t,()=>response({
    draft:documentFor([{...vehicle,id:'00012',stockId:'other',priceRm:550000},vehicle]),
    published:documentFor([{...vehicle,priceRm:480000}]),
  }));
  await click();
  assert.deepEqual(calls,[['/api/owner/content','GET']]);
  for (const expected of ['RM 340,000','RM 360,000','In Stock','Booked','10,000 km','12,000 km','Cover']) assert.ok(box.textContent.includes(expected),expected);
  assert.doesNotMatch(box.textContent,/550,000|480,000|888,888|999 km|no longer exists/);
});

test('Conflict compare distinguishes an absent draft listing from a published-only baseline',async t=>{
  let draft=documentFor([]);
  const {click,box}=await conflict(t,()=>response({draft,published:documentFor([vehicle])}));
  await click();
  assert.match(box.textContent,/not in the latest draft/i);
  assert.doesNotMatch(box.textContent,/360,000/);
  draft=null;
  await click();
  assert.match(box.textContent,/360,000/);
});

test('Conflict compare does not mistake expired sessions or unavailable data for a deleted car',async t=>{
  let status=401;
  const {click,box}=await conflict(t,()=>new Response('{}',{status}));
  await click();
  assert.match(box.textContent,/sign in/i);
  for (status of [500,200]) {
    await click();
    assert.match(box.textContent,/could not load/i);
    assert.doesNotMatch(box.textContent,/no longer exists/);
  }
});

test('A delayed answer may not show another car’s data after switching rows',async t=>{
  let resolveRequest;
  const {click,box,get}=await conflict(t,()=>new Promise(resolve=>{resolveRequest=resolve;}));
  await click();
  get('publishConfirmCarInfo').dataset.vehicleId='replacement';
  resolveRequest(response({draft:documentFor([vehicle])}));
  await turn();
  assert.doesNotMatch(box.textContent,/360,000|no longer exists/);
});

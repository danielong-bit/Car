import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { injectUnifiedHeader } from '../../scripts/header-inject.mjs';
import { ShowroomContent } from '../../content-store.mjs';

const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const home = injectUnifiedHeader(read('templates/index.html'), 'index.html');

async function owner(t) {
  const entries = new Map();
  const storage = {
    get: async k => structuredClone(entries.get(k)),
    put: async (k, v) => entries.set(k, structuredClone(v)),
    delete: async k => entries.delete(k),
    transaction: fn => fn(storage),
  };
  const store = new ShowroomContent({storage}, {});
  const origin = 'https://fixture.invalid/';
  const live = {vehicles:[{id:'car1',stockId:'00012',make:'BMW',model:'M2',body:'Coupe',year:2024,
    status:'available',priceRm:340000,mileage:'20,000 km',mileageKm:20000,
    gallery:[{id:'one',url:'/one.webp'},{id:'two',url:'/two.webp'}],coverPhotoId:'two',coverImageUrl:'/two.webp'}],
    stories:[],profile:{},finance:{},homepage:{},articles:[],tintPackages:[]};
  const post = await store.fetch(new Request(origin+'api/owner/publish', {method:'POST',body:JSON.stringify({baseRevision:0,document:live})}));
  assert.equal(post.status, 200);
  const dom = new JSDOM(home, {url:origin, pretendToBeVisual:true,runScripts:'outside-only'});
  const w = dom.window, writes = [], shellRequests = [];
  t.after(()=>w.close());
  const fetch = (p, opts={}) => {
    const req = new Request(new URL(p,origin), opts);
    if (new URL(req.url).pathname === '/owner-ui/admin/') {
      shellRequests.push(req.url);
      return Promise.resolve(new Response(read('public/owner-ui/admin/index.html')));
    }
    if (req.method === 'POST' && req.url.includes('/api/owner/')) writes.push(JSON.parse(opts.body));
    return store.fetch(req);
  };
  const catalog = async () => (await (await fetch('/api/facebook/catalog.json')).json()).items[0];
  Object.assign(w, {CMS_CONTENT_CURRENT:true, CMS_DATA:structuredClone(live), structuredClone,
    matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{observe(){}},scrollTo(){},fetch});
  w.Element.prototype.scrollIntoView = () => {};
  for (const f of ['site-theme-init.js','site-header.js','apple-showroom.js']) w.eval(read('public/' + f));
  const settle = () => new Promise(resolve => w.requestAnimationFrame(()=>w.requestAnimationFrame(resolve)));
  await settle();
  const $ = selector => w.document.querySelector(selector);
  const edit = val => {
    const field = $('#editMileage');
    field.value = val;
    field.dispatchEvent(new w.Event('input',{bubbles:true}));
  };
  assert.equal(shellRequests.length, 0, 'Admin shell is not fetched on a buyer boot');
  $('#footerOwnerBtn').click();
  await settle();
  assert.equal(shellRequests.length, 1);
  $('[data-admin-edit="car1"]').click();
  return {store,writes,edit,$,catalog,settle};
}

test('Website Admin mileage-only publish updates both units, the card and Facebook while leaving cover and price unchanged', async t => {
  const {store,edit,$,catalog,settle,writes} = await owner(t);
  edit('25,000 km');
  $('#doneEditBtn').click();
  $('#confirmPublishCarBtn').click();
  await settle();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].scope.fields.sort(), ['mileage','mileageKm']);
  const car = (await store.read('published')).document.vehicles[0];
  assert.equal(car.mileageKm, 25000);
  assert.equal(car.mileage, '25,000 km');
  assert.equal(car.coverPhotoId,'two');
  assert.equal(car.priceRm,340000);
  assert.equal((await catalog())['mileage.value'], 25000);
  assert.match($('#vehicleGrid').textContent,/25,000 km/);
});

test('Admin rejects ambiguous mileage before saving; bare kilometres save as a draft only', async t => {
  const {store,edit,$,catalog,settle,writes} = await owner(t);
  for (const reading of ['25k','25,12','-5','20,000 miles','10–15 km']) {
    edit(reading);
    $('#saveDraftBtn').click();
    $('#doneEditBtn').click();
    await settle();
    assert.equal(writes.length,0);
    assert.equal($('#publishConfirmModal').classList.contains('open'), false);
  }
  edit('25000');
  $('#saveDraftBtn').click();
  await settle();
  assert.equal(writes.length,1);
  const draft = (await store.read('draft')).document.vehicles[0];
  assert.equal(draft.mileageKm,25000);
  assert.equal(draft.mileage,'25,000 km');
  assert.equal((await catalog())['mileage.value'],20000);
  assert.equal((await store.read('published')).document.vehicles[0].mileageKm,20000);
});

for (const [reading, expected] of [['',null],['0 km',0]]) {
  test('Owner mileage distinguishes cleared and zero readings: '+JSON.stringify(reading), async t=>{
    const {store,edit,$,catalog,settle} = await owner(t);
    edit(reading);
    $('#doneEditBtn').click();
    $('#confirmPublishCarBtn').click();
    await settle();
    const saved = (await store.read('published')).document.vehicles[0];
    assert.equal(saved.mileageKm,expected);
    assert.equal(saved.mileage,reading);
    assert.equal((await catalog())['mileage.value'],expected);
  });
}

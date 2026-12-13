import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { injectUnifiedHeader } from '../../scripts/header-inject.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const home = injectUnifiedHeader(read('templates/index.html'), 'index.html');
const cars = [
  {stockId: '28615', showroomId: 'mai-auto', year: 2023, mileage: '24,000 km', auctionGrade: '4.5', interiorGrade: 'B', priceRm: 349800, exteriorColor: 'Black'},
  {stockId: '05064', year: 2024, mileageKm: 9000, auctionGrade: '4.5', interiorGrade: 'B', priceRm: 379800, exteriorColor: 'Light Blue', showroomId: 'zaman-motors'},
  {stockId: '26815', showroomId: 'mai-auto', year: 2024, mileageKm: 13000, auctionGrade: '5', interiorGrade: 'A', priceRm: 369800, gallery: [{id: 'front', url: '/front.webp', focalX: 65, focalY: 70}]},
  {stockId: '00200', model: 'X3', body: 'SUV', priceRm: null},
].map((v, i) => ({id:'test-' + i, make:'BMW', model:'M2 Coupe', body:'Coupe', status:'available', ...v}));

async function stock(t) {
  const dom = new JSDOM(home, {url:'https://test.invalid/', pretendToBeVisual:true, runScripts:'outside-only'});
  const w = dom.window;
  t.after(() => w.close());
  Object.assign(w, {
    CMS_CONTENT_CURRENT:true, CMS_DATA:{vehicles:cars}, structuredClone,
    matchMedia:()=>({matches:false,addEventListener(){}}),
    IntersectionObserver:class {observe(){}}, scrollTo(){}, fetch:async()=>({ok:false}),
  });
  w.Element.prototype.scrollIntoView = () => {};
  for (const f of ['site-theme-init.js','site-header.js','apple-showroom.js']) w.eval(read('public/' + f));
  await new Promise(done => w.requestAnimationFrame(() => w.requestAnimationFrame(done)));
  const $ = query => w.document.querySelector(query);
  const ids = () => [...w.document.querySelectorAll('.showroom-card-stock')].map(e => e.textContent);
  const enter = (id, value) => {
    const field = $('#' + id);
    field.value = value;
    field.dispatchEvent(new w.Event('input', { bubbles:true }));
    field.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Enter',bubbles:true}));
  };
  const select = (id, value) => {
    $('#' + id + ' + button').click();
    $('#appleSelectMenu [data-opt-val="' + value + '"]').click();
  };
  return {w, $, ids, enter, select};
}

test('Repeated models use real cover framing, grades and exact IDs; search combines terms in any order', async t => {
  const {$, ids, enter} = await stock(t);
  const grey = $('#vehicleGrid article:nth-child(3)');
  assert.equal(grey.querySelector('img').style.objectPosition, '65% 70%');
  assert.deepEqual([...grey.querySelectorAll('dd')].map(el=>el.textContent), ['2024','13,000 km','5 / A']);
  const unknown = $('#vehicleGrid article:last-child');
  assert.match(unknown.textContent, /Enquire/);
  assert.doesNotMatch(unknown.textContent, /2024|RM 0|Mai Auto|0 km|Owner Studio/);
  for (const [q, expected] of [['2024 m2',['#05064','#26815']],['blue m2',['#05064']],['m2 # 05064',['#05064']],['#2024',[]]]) {
    enter('searchInput', q);
    assert.deepEqual(ids(), expected);
  }
});

test('Cash ceiling is inclusive; chips clear independently and missing prices/mileage always sort last', async t => {
  const {$, ids, enter, select} = await stock(t);
  $('#stockFilterToggle').click();
  select('sortSelect','mileage-asc');
  assert.deepEqual(ids(), ['#05064','#26815','#28615','#00200']);
  for (const key of ['price-asc','price-desc','year-desc']) {
    select('sortSelect',key);
    assert.equal(ids().at(-1), '#00200');
  }
  enter('searchInput','M2');
  enter('stockMaxPrice','RM 349,800');
  assert.deepEqual(ids(), ['#28615']);
  enter('stockMaxPrice','350k');
  assert.deepEqual(ids(), ['#28615']);
  $('#stockFilterToggle').click();
  $('[data-hdr-lang="zh"]').click();
  assert.match($('[data-clear-stock="maxPrice"]').textContent,/350,000/);
  $('[data-clear-stock="maxPrice"]').click();
  assert.equal($('#searchInput').value,'M2');
  assert.equal(ids().length,3);
  enter('stockMaxPrice','abc');
  assert.equal($('#stockMaxPrice').getAttribute('aria-invalid'),'true');
  assert.match($('#stockPriceHint').textContent,/请输入金额/);
});

test('A save retains focus and photo; showroom, category, saved and budget remain independent', async t => {
  const {w, $, ids, enter} = await stock(t);
  const save = $('[data-toggle-save]'), image = $('#vehicleGrid img');
  save.focus();
  save.click();
  assert.equal(w.document.activeElement,save);
  assert.equal($('#vehicleGrid img'),image);
  $('#toggleSavedOnlyBtn').click();
  $('[data-cat="Sports"]').click();
  assert.equal($('#toggleSavedOnlyBtn').getAttribute('aria-pressed'),'true');
  assert.deepEqual(ids(),['#28615']);
  enter('stockMaxPrice','200000');
  assert.deepEqual(ids(),[]);
  $('#locCarsHereBtn').click();
  assert.equal($('#stockMaxPrice').value,'');
  $('[data-cat="Sports"]').click();
  assert.ok($('[data-clear-stock="showroomFilter"]'));
  assert.deepEqual(ids(),['#28615','#26815']);
  $('#bentoBudgetSlider').value='5000';
  $('#bentoFilterJumpBtn').click();
  $('[data-cat="Sports"]').click();
  assert.ok($('[data-clear-stock="maxBudgetFilter"]'));
  assert.equal(ids().length,3);
});

test('No-match enquiry previews just the current buyer criteria without clearing them', async t => {
  const {$, ids, enter, select} = await stock(t);
  enter('searchInput', 'M2  <rare>');
  enter('stockMaxPrice', '300k');
  select('statusFilter', 'In Stock');
  const link = $('#stockEnquiryLink');
  const draft = () => new URL(link.href).searchParams.get('text');
  assert.deepEqual(ids(), []);
  assert.match(draft(), /Looking for: M2 <rare>\nMax price: RM 300,000\nStatus: In stock/);
  assert.equal($('#stockEnquirySummary').children.length, 0);
  assert.equal($('#searchInput').value, 'M2  <rare>');
  $('[data-hdr-lang="zh"]').click();
  assert.match(draft(), /想找: M2 <rare>\n最高售价: RM 300,000\n车辆状态: 现车/);
  $('#clearFiltersBtn').click();
  assert.equal(ids().length, cars.length);
  assert.equal($('#emptyGridState').classList.contains('hidden'), true);
  assert.equal($('#searchInput').value, '');
});

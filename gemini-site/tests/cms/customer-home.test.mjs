import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {injectUnifiedHeader} from '../../scripts/header-inject.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const template = injectUnifiedHeader(read('templates/index.html'), 'index.html');

for (const width of [1280, 390]) test(`homepage at ${width}px renders stock states, saved deliveries and the exact address`, async t => {
  const dom = new JSDOM(template, {url: 'https://preview.test/', pretendToBeVisual: true, runScripts: 'outside-only'});
  t.after(() => dom.window.close());
  const {window: win} = dom;
  const doc = win.document;
  const fixture = JSON.parse(read('data/public-site.json')).document;
  const car = fixture.vehicles[0];
  fixture.vehicles = ['available', 'reserved', 'sold'].map((status, i) => ({
    ...car, id: 'fixture-' + status, stockId: ['01507', '26815', '28615'][i], status,
    model: 'Same model', priceRm: 200000 + i * 1000, auctionGrade: i ? '4.5' : '', interiorGrade: i ? 'B' : '',
    conditionExample: false, grade: '', transmission: 'AMG SPEEDSHIFT 9G automatic',
  }));
  fixture.stories = [{vehicle: 'Approved delivery', imageUrl: '/assets/handover.jpg', visible: true}];
  fixture.homepage.showSoldVehicles = true;
  Object.defineProperty(win, 'innerWidth', {value: width});
  Object.assign(win, {
    CMS_DATA: fixture, CMS_CONTENT_CURRENT: true, SITE_BASE: '/', structuredClone,
    matchMedia: query => {
      const match = query.match(/(min|max)-width:\s*(\d+)px/);
      const matches = match ? (match[1] === 'max' ? width <= Number(match[2]) : width >= Number(match[2])) : false;
      return {matches, addEventListener() {}, removeEventListener() {}};
    },
    IntersectionObserver: class {observe() {} unobserve() {} disconnect() {}},
    scrollTo() {},
    fetch: async () => new Response('{}', {status: 401}),
  });
  const errors = [];
  win.addEventListener('error', event => errors.push(event.message));
  const style = doc.createElement('style');
  style.textContent = read('public/apple-showroom.css');
  doc.head.append(style);
  assert.ok(doc.querySelector('script[src^="/apple-showroom.js"]'));
  assert.ok(doc.querySelector('link[href^="/apple-showroom.css"]'));
  vm.runInContext(read('public/apple-showroom.js'), dom.getInternalVMContext());
  // The real storefront paints the hero, then stock and showroom tiles on the second frame.
  await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
  assert.deepEqual(errors, []);

  const cards = () => [...doc.querySelectorAll('#vehicleGrid .showroom-card')];
  assert.equal(cards().length, 3);
  const stockStates = [['stock', 'In Stock'], ['booked', 'Booked'], ['sold', 'Sold']];
  for (const [index, card] of cards().entries()) {
    const [type, label] = stockStates[index];
    const badge = card.querySelector('.status-pill-' + type);
    assert.equal(badge.textContent.trim().toLowerCase(), label.toLowerCase());
    assert.match(card.textContent, new RegExp('#' + fixture.vehicles[index].stockId));
    assert.match(card.textContent, new RegExp('RM ' + (200 + index) + ',000'));
    assert.doesNotMatch(card.textContent, /AMG|SPEEDSHIFT|automatic|HERO/);
    assert.equal(card.querySelector('[data-toggle-compare]').textContent.trim(), 'Compare');
    assert.equal(card.querySelector('[data-toggle-save]').getAttribute('aria-pressed'), 'false');
    assert.equal(win.getComputedStyle(card.querySelector('img')).filter.includes('grayscale(1)'), index !== 0);
  }
  const inspect = index => {
    cards()[index].querySelector('button[data-open-detail]').click();
    const specs = doc.querySelector('#detailSpecsGrid').textContent;
    doc.querySelector('#closeDetailBtn').click();
    return specs;
  };
  assert.match(inspect(0), /Auction GradeNot listed/);
  assert.match(inspect(1), /Auction Grade4\.5\s*\/\s*B/);
  const profile = doc.querySelector('#dannyPortraitImg').closest('.bento-tile');
  assert.equal(profile.querySelector('h3').textContent, 'Danny Ong');
  assert.ok(profile.querySelector('a[href^="https://wa.me/"][rel~="noopener"]'));
  assert.equal(doc.querySelectorAll('#location .loc-tab').length, 3);
  const address = doc.querySelector('#locAddress').textContent;
  assert.match(address, /4, Jalan Para U8\/103/);
  assert.ok(new URL(doc.querySelector('#locMapsLink').href).searchParams.get('query').includes(address));
  assert.ok(new URL(doc.querySelector('#locWazeLink').href).searchParams.get('q').includes(address));
  // Reading directions and changing showroom must not contact Google until explicitly previewed.
  const frame = doc.querySelector('#googleMapFrame');
  const panel = doc.querySelector('#showroomMapPanel');
  assert.equal(frame.getAttribute('src'), 'about:blank');
  doc.querySelector('[data-loc-id="zaman-motors"]').click();
  assert.equal(frame.getAttribute('src'), 'about:blank');
  assert.match(doc.querySelector('#locWazeLink').href, /Zaman/);
  panel.open = true;
  panel.dispatchEvent(new win.Event('toggle'));
  assert.match(frame.src, /Zaman/);
  doc.querySelector('[data-loc-id="mai-auto"]').click();
  assert.match(frame.src, /Mai/);
  panel.open = false;
  doc.querySelector('[data-loc-id="zaman-motors"]').click();
  assert.match(frame.src, /Mai/);
  assert.equal(doc.querySelectorAll('#deliveryRail img').length, 1);
  assert.equal(doc.querySelector('#deliveryRail img').alt, 'Approved delivery');
  assert.doesNotMatch(doc.querySelector('main').textContent, /Marcus Tan|Jason Lim|Kelvin Wong|Mont Kiara|Subang Jaya|Petaling Jaya|Verified Owner/);

  doc.querySelector('#layoutMorphBtn').click();
  assert.ok(doc.querySelector('#vehicleGrid').classList.contains('layout-list'));
  assert.equal(cards().length, 3);
  const input = doc.querySelector('#searchInput');
  input.value = '#01507';
  input.dispatchEvent(new win.Event('input', {bubbles: true}));
  await new Promise(resolve => win.setTimeout(resolve, 125));
  assert.equal(cards().length, 1);
  assert.equal(cards()[0].querySelector('[data-open-detail]').dataset.openDetail, 'fixture-available');
  // A stale search and status must not leak into the advertised monthly match count.
  doc.querySelector('#showroom').scrollIntoView = () => {};
  input.value = 'no matches';
  input.dispatchEvent(new win.Event('input', {bubbles:true}));
  const status = doc.querySelector('#statusFilter');
  status.value = 'Sold';
  status.dispatchEvent(new win.Event('change', {bubbles:true}));
  assert.equal(cards().length, 0);
  assert.equal(doc.querySelector('#bentoMatchCount').textContent, '1');
  doc.querySelector('#bentoFilterJumpBtn').click();
  assert.equal(input.value, '');
  assert.equal(status.value, 'In Stock');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /#01507/);
  assert.deepEqual(errors, []);
});

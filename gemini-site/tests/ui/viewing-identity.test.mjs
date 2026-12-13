import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SHOWROOMS, showroomLinks } from '../../public/showroom-locations.mjs';

const file = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const turn = () => new Promise(resolve => setImmediate(resolve));
const vehicles = [
  { id: 'internal-first', stockId: '28615', model: 'M2', showroomId: 'mai-auto' },
  { id: 'internal-second', stockId: '05064', model: 'M2', showroomId: 'zaman-motors' },
  { id: 'internal-other', stockId: '01507', model: '525Li', showroomId: 'v-ventures' },
  { id: 'internal-unlisted', model: 'X5' },
  { id: 'internal-sold', stockId: '88888', model: 'M2', status: 'sold' },
].map(car => ({ brand: 'BMW', year: 2024, status: 'available', priceRm: 350000, coverImageUrl: '/car.webp', ...car }));

async function openShowroom(t, published = async () => ({ vehicles })) {
  const dom = new JSDOM(file('templates/index.html'), {
    url: 'https://showroom.test/?local-preview&vehicle=28615',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => dom.window.close());
  const win = dom.window;
  const errors = [];
  win.addEventListener('error', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  Object.assign(win, {
    CMS_DATA: { vehicles }, CMS_CONTENT_CURRENT: true,
    structuredClone,
    matchMedia: () => ({ matches: false }),
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    fetch: async url => url === '/api/content/published' ? { ok: true, json: published } : { ok: false },
  });
  win.HTMLElement.prototype.scrollTo = () => {};
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.eval(file('public/apple-showroom.js'));
  win.eval(file('public/warp-speed-enhancements.js'));
  await turn();
  return id => win.document.getElementById(id);
}

test('Viewing follows the active unit (not model text or stale URL), with matching stock IDs and directions', async t => {
  const el = await openShowroom(t);
  assert.match(el('detailViewingStock').textContent, /Stock #28615/);
  el('detailNextCarBtn').click();
  await turn();
  assert.match(el('detailViewingStock').textContent, /Stock #05064/);
  el('detailPlanViewingBtn').click();
  assert.equal(el('detailViewingPanel').classList.contains('hidden'), false);
  const showroom = SHOWROOMS.find(s => s.id === 'zaman-motors');
  const links = showroomLinks(showroom);
  assert.equal(el('detailViewingAddress').textContent, showroom.address);
  assert.equal(el('detailViewingMapsLink').href, links.maps);
  assert.equal(el('detailViewingWazeLink').href, links.waze);
  const draft = new URL(el('detailViewingWaLink').href).searchParams.get('text');
  assert.match(draft, /Stock #05064/);
  assert.ok(draft.includes('?vehicle=internal-second'));
  assert.ok(draft.includes(links.maps));
  assert.doesNotMatch(draft, /Stock #internal|#28615/);
  const rail = el('detailMoreRail');
  assert.match(rail.textContent, /#01507/);
  assert.doesNotMatch(rail.textContent, /internal-|#88888/);
  rail.querySelector('[data-more-car-id="internal-other"]').click();
  await turn();
  assert.match(el('detailViewingStock').textContent, /#01507/);
  assert.equal(el('detailViewingAddress').textContent, SHOWROOMS.find(s => s.id === 'v-ventures').address);
  el('detailNextCarBtn').click();
  await turn();
  assert.doesNotMatch(el('detailViewingStock').textContent, /Stock #|internal-/);
  el('detailNextCarBtn').click();
  await turn();
  assert.ok(el('detailViewingWrap').classList.contains('hidden'), 'No viewing action for a sold listing');
});

test('A delayed inventory response cannot restore a previous car’s viewing action', async t => {
  let release;
  const response = new Promise(resolve => { release = resolve; });
  const el = await openShowroom(t, () => response);
  el('detailNextCarBtn').click();
  await turn();
  assert.ok(el('detailViewingWrap').classList.contains('hidden'));
  release({ vehicles });
  await turn();
  assert.match(el('detailViewingStock').textContent, /Stock #05064/);
  assert.ok(!el('detailViewingWrap').classList.contains('hidden'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const file = (name) => readFileSync(new URL('../../' + name, import.meta.url), 'utf8');
const images = ['/a.jpg', '/b.jpg', '/c.jpg'];

test('Quick view: photo and count change together, stale responses are ignored, and retry works with Save-Data', (t) => {
  const dom = new JSDOM(file('templates/index.html'), {
    url: 'https://showroom.test/?local-preview&vehicle=gallery-car',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => dom.window.close());
  const win = dom.window;
  const queued = new Map();
  class ControlledImage {
    complete = false;
    naturalWidth = 0;
    set src(source) { this.url = source; queued.set(source, this); }
    resolve() { this.complete = true; this.naturalWidth = 640; this.onload?.(); }
    reject() { this.complete = true; this.onerror?.(); }
  }
  const vehicle = {
    id: 'gallery-car', stockId: '01507', make: 'BMW', model: '525Li',
    status: 'available', priceRm: 343800, coverImageUrl: images[0],
    gallery: images.map((url, i) => ({ id: String(i), url, role: 'exterior' })),
  };
  Object.assign(win, {
    Image: ControlledImage,
    CMS_DATA: { vehicles: [vehicle] }, CMS_CONTENT_CURRENT: true,
    structuredClone, matchMedia: () => ({ matches: false }),
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    fetch: async () => ({ ok: false }),
  });
  Object.defineProperty(win.navigator, 'connection', { value: { saveData: true } });
  win.HTMLElement.prototype.scrollTo = () => {};
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.scrollTo = () => {};
  win.eval(file('public/apple-showroom.js'));
  const el = (id) => win.document.getElementById(id);
  queued.get(images[0]).resolve();
  assert.equal(el('detailPhotoCounter').textContent, '1 / 3');
  assert.equal(el('detailImage').getAttribute('src'), images[0]);
  assert.ok(!queued.has(images[1]), 'Save-Data must not warm the next full photo');
  assert.ok(el('detailGalleryTabs').classList.contains('hidden'), 'no duplicate tabs or unverified cockpit');
  assert.equal(el('detailLoanCalcBox').open, false);

  el('detailNextPhotoBtn').click();
  el('detailNextPhotoBtn').click();
  queued.get(images[1]).resolve();
  assert.equal(el('detailPhotoCounter').textContent, '1 / 3');
  assert.equal(el('detailImage').getAttribute('src'), images[0]);
  queued.get(images[2]).reject();
  assert.ok(!el('detailImgErrorOverlay').classList.contains('hidden'));
  assert.equal(el('detailPhotoCounter').textContent, '1 / 3');
  el('detailImgRetryBtn').click();
  const url = [...queued.keys()].find((u) => u.startsWith('/c.jpg?_retry='));
  assert.ok(url);
  queued.get(url).resolve();
  assert.equal(el('detailPhotoCounter').textContent, '3 / 3');
  assert.match(el('detailImage').getAttribute('src'), /^\/c\.jpg\?_retry=/);
  assert.ok(el('detailImgErrorOverlay').classList.contains('hidden'));
});

test('Quick view keeps the committed photo, source scroll and exact unit when returning from zoom', async (t) => {
  const dom = new JSDOM(file('templates/index.html'), {
    url: 'https://showroom.test/?local-preview&vehicle=01507&utm_source=facebook&utm_campaign=album',
    runScripts: 'outside-only', pretendToBeVisual: true,
  });
  const win = dom.window;
  t.after(() => win.close());
  const el = id => win.document.getElementById(id);
  const tick = () => new Promise(resolve => setImmediate(resolve));
  let restored = null;
  const vehicle = {
    id: 'exact', stockId: '01507', make: 'Bmw', model: '525Li', year: 2025, status: 'available',
    priceRm: 343800, conditionExample: true, auctionGrade: '4.5', interiorGrade: 'B',
    coverImageUrl: images[1], gallery: images.map((url, i) => ({ id: String(i), url, category: i === 2 ? 'Interior' : 'Exterior' })),
    auctionReport: { url: '/unpublished.pdf', visible: false },
  };
  class InstantImage {
    set src(path) {
      this.complete = true;
      this.naturalWidth = path === images[2] ? 480 : 960;
      this.naturalHeight = 720;
      queueMicrotask(() => this.onload?.());
    }
  }
  Object.assign(win, {
    Image: InstantImage, scrollY: 724, scrollTo(x, y) { restored = y; },
    CMS_DATA: { vehicles: [vehicle, { ...vehicle, id: 'other', stockId: '05064' }] },
    CMS_CONTENT_CURRENT: true, structuredClone, matchMedia: () => ({ matches: false }),
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    fetch: async () => ({ ok: false }),
  });
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.eval(file('public/apple-showroom.js'));
  await tick();
  const original = el('detailWhatsappLink').href;
  const draft = new URL(original).searchParams.get('text');
  assert.match(draft, /Stock #01507.*RM 343,800/);
  assert.match(draft, /vehicle=exact/);
  assert.match(draft, /facebook · album/);
  assert.equal(el('detailFullLink').getAttribute('href'), '/stock/01507/?utm_source=facebook&utm_campaign=album');
  assert.equal(el('detailReference').textContent, 'Stock #01507');
  assert.equal(el('detailName').textContent, 'BMW 525Li');
  assert.equal(el('detailImage').getAttribute('src'), images[1]);
  assert.doesNotMatch(el('detailSpecsGrid').textContent, /4\.5|Mai Auto/);
  assert.doesNotMatch(el('detailDocumentsWrap').innerHTML, /unpublished/);
  el('detailExpandBtn').click();
  assert.equal(el('detailModal').inert, true);
  el('detailZoomPrev').click();
  await tick();
  assert.equal(el('lightboxImg').getAttribute('src'), el('detailImage').src);
  assert.equal(el('detailImage').getAttribute('src'), images[2]);
  assert.equal(el('detailPhotoCounter').textContent, '3 / 3');
  assert.ok(el('detailStageFrame').classList.contains('is-fit-mode'), 'portrait photo must fit');
  el('closeLightboxBtn').click();
  assert.equal(el('detailModal').inert, false);
  assert.equal(win.document.activeElement.id, 'detailExpandBtn');
  el('detailNextCarBtn').click();
  await tick();
  assert.equal(el('detailReference').textContent, 'Stock #05064');
  assert.equal(el('detailPhotoCounter').textContent, '1 / 3');
  el('detailPrevCarBtn').click();
  await tick();
  assert.equal(el('detailPhotoCounter').textContent, '3 / 3');
  assert.equal(el('detailWhatsappLink').href, original);
  el('detailScroll').scrollTop = 300;
  el('closeDetailBtn').click();
  assert.equal(restored, 724);
  assert.equal(win.document.body.style.overflow, '');
  el('heroInspectBtn').click();
  await tick();
  assert.equal(el('detailPhotoCounter').textContent, '3 / 3');
  assert.equal(el('detailScroll').scrollTop, 0);
  assert.equal(el('detailWhatsappLink').href, original);
});

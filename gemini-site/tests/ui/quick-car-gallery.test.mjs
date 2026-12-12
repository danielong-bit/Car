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

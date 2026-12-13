import { normalizeVehicle, resolveCoverPhotoUrl, resolveCoverPhoto, sameMediaUrl, validReportUrl } from '../../public/inventory-domain.mjs';
import { publicContent } from '../../content-contracts.mjs';
import { publicDocument } from '../../lib/cms/contracts.mjs';
import { buildVehicleOpenGraphMeta, injectVehicleOpenGraphHtml } from '../../public/facebook-catalog.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {ShowroomContent} from '../../content-store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(__dirname, '../..');

function makeMemoryStorage() {
  const map = new Map();
  let alarmAt = null;
  const storage = {
    async get(key) { return map.has(key) ? structuredClone(map.get(key)) : undefined; },
    async put(key, val) { map.set(key, structuredClone(val)); },
    async delete(keyOrKeys) {
      if (Array.isArray(keyOrKeys)) {
        for (const k of keyOrKeys) map.delete(k);
      } else {
        map.delete(keyOrKeys);
      }
    },
    async transaction(fn) { return fn(storage); },
    async setAlarm(ts) { alarmAt = ts; },
    _map: map,
    _getAlarm: () => alarmAt,
    _clearAlarm: () => { alarmAt = null; },
  };
  return storage;
}

function makeDoc(vehicles) {
  return {
    vehicles,
    stories: [],
    homepage: {},
    profile: { name: 'Danny', phone: '60125686528' },
    finance: { defaultDownpaymentPct: 10, defaultTenureYears: 9, defaultRatePct: 2.5 },
    articles: [],
    tintPackages: [],
  };
}

test('GitHub Pages redirect script parses and preserves car path, query, and campaign tags', async t => {
  // Run the real build in isolation: the generator replaces its sibling dist-pages.
  const buildRoot = await fs.mkdtemp(path.join(tmpdir(), 'showroom-redirect-'));
  t.after(() => fs.rm(buildRoot, {recursive: true, force: true}));
  const generator = 'scripts/build-pages-redirect.mjs';
  await fs.mkdir(path.join(buildRoot, 'scripts'));
  await fs.copyFile(path.join(siteRoot, generator), path.join(buildRoot, generator));
  execFileSync(process.execPath, [generator], {cwd: buildRoot});
  for (const file of ['dist-pages/index.html', 'dist-pages/404.html']) {
    const html = await fs.readFile(path.join(buildRoot, file), 'utf8');
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match, `${file} should contain inline redirect script`);
    const scriptBody = match[1];

    const runRedirect = (pathname, search, hash) => {
      let replaced = null;
      const sandbox = {
        location: {
          pathname,
          search,
          hash,
          replace(url) { replaced = url; },
        },
      };
      vm.runInNewContext(scriptBody, sandbox);
      return replaced;
    };

    assert.equal(
      runRedirect('/Car/', '?vehicle=01507&utm_source=facebook&utm_campaign=fb_feed_ad&fbclid=test123', '#photo2'),
      'https://danny.stocklist.workers.dev/?vehicle=01507&utm_source=facebook&utm_campaign=fb_feed_ad&fbclid=test123#photo2',
    );
    assert.equal(
      runRedirect('/Car/vehicle/01507', '?utm_source=facebook&utm_medium=paid_social', ''),
      'https://danny.stocklist.workers.dev/vehicle/01507?utm_source=facebook&utm_medium=paid_social',
    );
  }
});

test('ShowroomContent field-scoped publish updates only requested fields without publishing unrelated draft edits', async () => {
  const storage = makeMemoryStorage();
  const env = { ASSETS: { fetch: async () => new Response('ok', { status: 200 }) } };
  const store = new ShowroomContent({ storage }, env);

  const liveVehicle = {
    id: 'bmw-525li',
    stockId: '01507',
    make: 'BMW',
    model: '525Li',
    status: 'available',
    priceRm: 343800,
    price: 343800,
    description: 'Live approved description',
    gallery: [{ id: 'p1', url: '/assets/car.jpg', visible: true, framing: 'full' }],
  };

  // 1. Initial full publish
  let res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([liveVehicle]), baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);
  const r1 = await res.json();
  assert.equal(r1.revision, 1);

  // 2. Save a draft with an unapproved description change + status change
  const draftVehicle = {
    ...structuredClone(liveVehicle),
    description: 'UNPUBLISHED WIP DRAFT DESCRIPTION',
    status: 'reserved',
  };
  res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([draftVehicle]), baseRevision: 1 }),
  }));
  assert.equal(res.status, 200);
  const r2 = await res.json();
  assert.equal(r2.revision, 2);

  // 3. Ads quick-edit publishes ONLY status field
  res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      document: makeDoc([draftVehicle]),
      baseRevision: 2,
      scope: { collection: 'vehicles', id: 'bmw-525li', fields: ['status'] },
    }),
  }));
  assert.equal(res.status, 200);
  const r3 = await res.json();
  assert.equal(r3.pendingChanges, true);

  const pub = await store.read('published');
  const drf = await store.read('draft');
  assert.equal(pub.document.vehicles[0].status, 'reserved');
  assert.equal(pub.document.vehicles[0].description, 'Live approved description');
  assert.equal(drf.document.vehicles[0].description, 'UNPUBLISHED WIP DRAFT DESCRIPTION');
});

test('ShowroomContent queues media cleanup beyond 25 candidates and drains via alarm while respecting re-referenced assets', async () => {
  const storage = makeMemoryStorage();
  const env = { ASSETS: { fetch: async () => new Response('ok', { status: 200 }) } };
  const store = new ShowroomContent({ storage }, env);

  // Seed 35 uploaded media objects directly in storage
  const urls = [];
  for (let i = 0; i < 35; i++) {
    const u = `/assets/uploads/test-img-${i}.jpg`;
    urls.push(u);
    await storage.put('media:' + u, { type: 'image/jpeg', chunks: 1, size: 10 });
    await storage.put('media:' + u + ':0', new Uint8Array([255, 216, 255]));
  }
  const keepUrl = '/assets/uploads/keep-img.jpg';
  await storage.put('media:' + keepUrl, { type: 'image/jpeg', chunks: 1, size: 10 });
  await storage.put('media:' + keepUrl + ':0', new Uint8Array([255, 216, 255]));

  const makeCarWith = (galUrls) => ({
    id: 'car-media',
    stockId: 'M01',
    make: 'BMW',
    model: 'M2',
    status: 'available',
    priceRm: 350000,
    gallery: galUrls.map((u, idx) => ({ id: `g-${idx}`, url: u, visible: true })),
  });

  // Publish v1 with all 35 images
  let res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([makeCarWith(urls)]), baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);

  // Publish v2 with keepUrl (v1 moves to previous)
  res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([makeCarWith([keepUrl])]), baseRevision: 1 }),
  }));
  assert.equal(res.status, 200);

  // Publish v3 with keepUrl (previous had all 35, now unreferenced!)
  res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([makeCarWith([keepUrl])]), baseRevision: 2 }),
  }));
  assert.equal(res.status, 200);

  const remainingAfterFirst = urls.filter((u) => storage._map.has('media:' + u));
  assert.equal(remainingAfterFirst.length, 10, 'First pass should delete 25 and leave 10 queued');
  assert.ok(storage._getAlarm() !== null, 'Alarm should be scheduled for remaining 10');
  const queued = await storage.get('pending-media-cleanup');
  assert.equal(queued.length, 10);

  // Run alarm to drain remaining 10
  storage._clearAlarm();
  await store.alarm();

  const remainingAfterAlarm = urls.filter((u) => storage._map.has('media:' + u));
  assert.equal(remainingAfterAlarm.length, 0, 'Alarm should delete remaining 10 media items');
  assert.equal(await storage.get('pending-media-cleanup'), undefined);
  assert.equal(storage._map.has('media:' + keepUrl), true, 'Active media must never be deleted');
});

test('Homepage editor preserves hidden photos, framing, photo IDs, PDF metadata, saves only edited fields, stops on 409 conflict, and preserves campaign tags + analytics', async () => {
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');

  // Minimal DOM mock sufficient to boot apple-showroom.js and exercise edit/save/409/deep-link
  const elements = new Map();
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => (force === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (force ? set.add(c) : set.delete(c))),
      contains: (c) => set.has(c),
    };
  };
  const makeEl = (id = '') => {
    const listeners = new Map();
    const el = {
      id,
      tagName: 'DIV',
      value: '',
      textContent: '',
      innerHTML: '',
      src: '',
      href: '',
      checked: false,
      disabled: false,
      min: '',
      max: '',
      dataset: {},
      style: {},
      className: '',
      classList: makeClassList(),
      children: [],
      scrollWidth: 0,
      clientWidth: 0,
      scrollLeft: 0,
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener() {},
      async dispatchEvent(ev) {
        const fns = listeners.get(ev.type || ev) || [];
        const evtObj = typeof ev === 'string' ? { type: ev, target: this } : { target: this, ...ev };
        for (const fn of fns) await fn(evtObj);
      },
      async click() {
        await this.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {}, target: this });
      },
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      closest: () => null,
      getAttribute: () => null,
      setAttribute() {},
      removeAttribute() {},
      appendChild(c) { this.children.push(c); return c; },
      remove() {},
      appendChild() {},
      removeChild() {},
      focus() {},
      scrollIntoView() {},
      scrollBy() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }),
    };
    return el;
  };
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };

  const dummyVehicle = {
    id: 'bmw-525li-01507',
    stockId: '01507',
    brand: 'BMW',
    make: 'BMW',
    model: '525Li',
    variant: 'M Sport',
    body: 'Performance',
    year: 2025,
    manufactureYear: 2025,
    price: 343800,
    priceRm: 343800,
    status: 'available',
    mileage: '7,200 km',
    engine: '2.0L Turbo',
    color: 'Grey',
    exteriorColor: 'Grey',
    location: 'Mai Auto (Bukit Jelutong)',
    showroomId: 'mai-auto',
    description: 'Untouched backend description',
    coverImageUrl: '/assets/uploads/visible-1.jpg',
    image: '/assets/uploads/visible-1.jpg',
    focalX: 50,
    focalY: 54,
    zoom: 100,
    auctionReport: {
      url: '/assets/uploads/525li-report.pdf',
      name: '525Li-Grade-4.5.pdf',
      type: 'application/pdf',
    },
    gallery: [
      { id: 'orig-visible-id-1', url: '/assets/uploads/visible-1.jpg', category: 'Exterior', label: 'Front', visible: true, framing: 'full', focalX: 45, focalY: 55 },
      { id: 'orig-hidden-id-2', url: '/assets/uploads/hidden-2.jpg', category: 'Interior', label: 'Hidden Shot', visible: false, framing: 'crop', focalX: 22, focalY: 78, focalZoom: 118 },
    ],
  };

  const cmsDoc = makeDoc([dummyVehicle]);
  const fetchCalls = [];
  let publishMode = 'ok';
  const pushHistoryCalls = [];

  const sessionMap = new Map();
  const localMap = new Map();
  const sandbox = {
    console,
    setTimeout: (fn) => { return 1; },
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => fn(),
    structuredClone,
    URL,
    URLSearchParams,
    crypto: globalThis.crypto,
    performance: { now: () => 0, getEntriesByName: () => [] },
    localStorage: {
      getItem: (k) => (localMap.has(k) ? localMap.get(k) : null),
      setItem: (k, v) => localMap.set(k, String(v)),
    },
    sessionStorage: {
      getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
      setItem: (k, v) => sessionMap.set(k, String(v)),
    },
    location: {
      origin: 'https://danny.stocklist.workers.dev',
      href: 'https://danny.stocklist.workers.dev/?vehicle=01507&utm_source=facebook&utm_medium=paid_social&utm_campaign=fb_feed_ad&utm_content=01507',
      pathname: '/',
      search: '?vehicle=01507&utm_source=facebook&utm_medium=paid_social&utm_campaign=fb_feed_ad&utm_content=01507',
      hash: '',
    },
    history: {
      state: null,
      pushState(st, _t, url) { this.state = st; pushHistoryCalls.push({ op: 'push', url }); },
      replaceState(st, _t, url) { this.state = st; pushHistoryCalls.push({ op: 'replace', url }); },
      back() {},
    },
    navigator: { clipboard: { writeText: async () => {} } },
    Image: class { set src(v) { this._src = v; } get src() { return this._src; } },
    Event: class { constructor(type) { this.type = type; } },
    IntersectionObserver: class { observe() {} disconnect() {} },
    fetch: async (url, init = {}) => {
      const entry = { url: String(url), method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null };
      fetchCalls.push(entry);
      if (url === '/api/owner/content') {
        return { ok: true, status: 200, json: async () => ({ draft: { document: structuredClone(cmsDoc), revision: 7 }, published: { document: structuredClone(cmsDoc), revision: 7 } }) };
      }
      if (url === '/api/owner/publish') {
        if (publishMode === 'conflict') {
          return { ok: false, status: 409, json: async () => ({ error: 'A newer draft exists. Reload before saving to avoid overwriting it.' }) };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true, revision: 8 }) };
      }
      if (url === '/api/analytics/visit' || url === '/api/analytics/event') {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
    document: {
      documentElement: makeEl('html'),
      body: makeEl('body'),
      activeElement: makeEl('body'),
      getElementById: getEl,
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      createElement: (tag) => { const e = makeEl(); e.tagName = tag.toUpperCase(); return e; },
      addEventListener() {},
    },
  };
  sandbox.window = sandbox;
  sandbox.window.CMS_DATA = structuredClone(cmsDoc);
  sandbox.window.CMS_CONTENT_CURRENT = true;
  sandbox.window.matchMedia = () => ({ matches: false });
  sandbox.window.addEventListener = () => {};

  vm.runInNewContext(scriptSrc, sandbox);
  // Wait for checkServerSession() & recordHomepageVisit() promises to settle
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  // 1. Verify analytics captured campaign tags and pushState kept location.search
  const visitCall = fetchCalls.find((c) => c.url === '/api/analytics/visit');
  assert.ok(visitCall, 'Homepage should send /api/analytics/visit');
  assert.equal(visitCall.body.s, 'facebook');
  assert.equal(visitCall.body.c, 'fb_feed_ad');
  assert.equal(visitCall.body.v, '01507');

  const modalPush = pushHistoryCalls.find((c) => c.op === 'push' && c.url.includes('#car/bmw-525li-01507'));
  assert.ok(modalPush, 'Opening detail modal should push #car/ hash');
  assert.ok(modalPush.url.includes('utm_source=facebook'), 'Address bar must keep utm_source');
  assert.ok(modalPush.url.includes('utm_campaign=fb_feed_ad'), 'Address bar must keep utm_campaign');
  assert.ok(decodeURIComponent(getEl('detailWhatsappLink').href).includes('[Ref: facebook · fb_feed_ad]'));

  // 2. Open edit drawer via heroQuickEditBtn, edit ONLY price, and click Save
  await getEl('heroQuickEditBtn').click();
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true, `Drawer must open (loginOpen=${getEl('ownerLoginModal').classList.contains('open')}, hero=${getEl('heroTitle').textContent}, toast=${getEl('toastText').textContent})`);
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true);
  getEl('editPrice').value = '339800';
  await getEl('editPrice').dispatchEvent({ type: 'input' });

  const publishCountBefore = fetchCalls.filter((c) => c.url === '/api/owner/publish').length;
  await getEl('doneEditBtn').click();
  assert.equal(getEl('publishConfirmModal').classList.contains('open'), true, 'Publish confirmation modal must open before publishing');
  await getEl('confirmPublishCarBtn').click();

  const publishCalls = fetchCalls.filter((c) => c.url === '/api/owner/publish');
  assert.equal(publishCalls.length, publishCountBefore + 1);
  const savedPayload = publishCalls[publishCalls.length - 1].body;

  assert.deepEqual(savedPayload.scope, { collection: 'vehicles', id: 'bmw-525li-01507', fields: ['price', 'priceRm'] });
  assert.equal(savedPayload.document, undefined, 'Field-scoped homepage edit should submit only changed fields, not a full document');
  assert.deepEqual(savedPayload.patch, { price: 339800, priceRm: 339800 }, 'Patch should contain only the edited price fields');
  assert.equal(getEl('ownerDrawer').classList.contains('open'), false, 'Drawer should close after successful save');

  // 3. Simulate two-tab 409 conflict: open drawer, edit focalX (triggers gallery serialization too), click Save
  publishMode = 'conflict';
  await getEl('heroQuickEditBtn').click();
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true, `Drawer must open (loginOpen=${getEl('ownerLoginModal').classList.contains('open')}, hero=${getEl('heroTitle').textContent}, toast=${getEl('toastText').textContent})`);
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true);
  getEl('editFocalX').value = '62';
  await getEl('editFocalX').dispatchEvent({ type: 'input' });

  const contentCallsBefore409 = fetchCalls.filter((c) => c.url === '/api/owner/content').length;
  const publishCallsBefore409 = fetchCalls.filter((c) => c.url === '/api/owner/publish').length;

  await getEl('doneEditBtn').click();
  assert.equal(getEl('publishConfirmModal').classList.contains('open'), true, 'Publish confirmation modal must open for focal edit');
  await getEl('confirmPublishCarBtn').click();

  const contentCallsAfter409 = fetchCalls.filter((c) => c.url === '/api/owner/content').length;
  const publishCallsAfter409 = fetchCalls.filter((c) => c.url === '/api/owner/publish').length;

  assert.equal(publishCallsAfter409, publishCallsBefore409 + 1, 'Must NOT retry /api/owner/publish on 409');
  assert.equal(contentCallsAfter409, contentCallsBefore409, 'Must NOT refetch /api/owner/content on 409');
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true, 'Drawer must stay open on 409 conflict');
  assert.ok(getEl('toastText').textContent.toLowerCase().includes('newer draft'), 'Conflict toast must be shown');

  // Verify that even when gallery was serialized on focal edit, hidden photo + IDs + framing + PDF metadata stayed intact!
  const conflictPayload = fetchCalls.filter((c) => c.url === '/api/owner/publish').at(-1).body;
  assert.equal(conflictPayload.document, undefined, 'Focal/gallery patch must not submit a full document');
  const conflictCar = conflictPayload.patch;
  assert.equal(conflictCar.gallery.length, 2);
  assert.equal(conflictCar.gallery[0].id, 'orig-visible-id-1');
  assert.equal(conflictCar.gallery[0].framing, 'full');
  assert.equal(conflictCar.gallery[0].focalX, 62);
  assert.equal(conflictCar.gallery[1].id, 'orig-hidden-id-2');
  assert.equal(conflictCar.gallery[1].visible, false);
  assert.equal(conflictCar.gallery[1].framing, 'crop');
  assert.equal(conflictCar.auctionReport, undefined, 'Unedited auctionReport must not be included in focal/gallery patch');
});

test('publicContent and publicDocument keep saved visible cover first without changing owner gallery order', () => {
  const ownerDoc = {
    vehicles: [
      {
        id: 'bmw-525li-01507',
        stockId: '01507',
        make: 'BMW',
        model: '525Li',
        year: 2025,
        priceRm: 343800,
        status: 'available',
        coverImageUrl: '/assets/uploads/photo-2.jpg',
        gallery: [
          { id: 'g1', url: '/assets/uploads/photo-1.jpg', category: 'Exterior', visible: true },
          { id: 'g2', url: '/assets/uploads/photo-2.jpg', category: 'Exterior', visible: true },
          { id: 'g3', url: '/assets/uploads/photo-3.jpg', category: 'Interior', visible: true },
          { id: 'g4', url: '/assets/uploads/hidden-4.jpg', category: 'Details', visible: false },
        ],
      },
    ],
    homepage: {},
    finance: {},
    profile: { phone: '60125686528' },
    stories: [],
    tintPackages: [],
  };

  const pub = publicContent(ownerDoc, 'https://danny.stocklist.workers.dev');
  const pubCar = pub.vehicles[0];
  assert.equal(pubCar.coverImageUrl, 'https://danny.stocklist.workers.dev/assets/uploads/photo-2.jpg');
  assert.deepEqual(pubCar.galleryUrls, [
    'https://danny.stocklist.workers.dev/assets/uploads/photo-2.jpg',
    'https://danny.stocklist.workers.dev/assets/uploads/photo-1.jpg',
    'https://danny.stocklist.workers.dev/assets/uploads/photo-3.jpg',
  ]);
  assert.deepEqual(pubCar.gallery.map((g) => g.id), ['g2', 'g1', 'g3']);
  // Owner gallery order must remain untouched
  assert.deepEqual(ownerDoc.vehicles[0].gallery.map((g) => g.id), ['g1', 'g2', 'g3', 'g4']);

  // Absolute coverImageUrl matching relative gallery URL
  const absCoverDoc = structuredClone(ownerDoc);
  absCoverDoc.vehicles[0].coverImageUrl = 'https://danny.stocklist.workers.dev/assets/uploads/photo-2.jpg';
  const pubAbs = publicContent(absCoverDoc, 'https://danny.stocklist.workers.dev');
  assert.equal(pubAbs.vehicles[0].coverImageUrl, 'https://danny.stocklist.workers.dev/assets/uploads/photo-2.jpg');
  assert.deepEqual(pubAbs.vehicles[0].gallery.map((g) => g.id), ['g2', 'g1', 'g3']);

  // publicDocument behaves consistently
  const pubDoc = publicDocument(ownerDoc);
  assert.equal(pubDoc.vehicles[0].coverImageUrl, '/assets/uploads/photo-2.jpg');
  assert.deepEqual(pubDoc.vehicles[0].gallery.map((g) => g.id), ['g2', 'g1', 'g3']);

  // Hidden cover photo must fall back to first visible photo and never leak
  const hiddenCoverDoc = structuredClone(ownerDoc);
  hiddenCoverDoc.vehicles[0].coverImageUrl = '/assets/uploads/hidden-4.jpg';
  const pubHidden = publicContent(hiddenCoverDoc, 'https://danny.stocklist.workers.dev');
  assert.equal(pubHidden.vehicles[0].coverImageUrl, 'https://danny.stocklist.workers.dev/assets/uploads/photo-1.jpg');
  assert.deepEqual(pubHidden.vehicles[0].gallery.map((g) => g.id), ['g1', 'g2', 'g3']);
});

test('end-to-end: selecting photo #2 as cover, publishing, and refreshing updates hero, stock card, detail gallery, share preview, and Facebook feed', async () => {
  const origin = 'https://danny.stocklist.workers.dev';
  const state = { storage: makeMemoryStorage() };
  const initialDoc = {
    vehicles: [
      {
        id: 'bmw-525li-01507',
        stockId: '01507',
        make: 'BMW',
        brand: 'BMW',
        model: '525Li',
        variant: 'M Sport',
        year: 2025,
        manufactureYear: 2025,
        price: 343800,
        priceRm: 343800,
        mileage: '7,200 km',
        mileageKm: 7200,
        status: 'available',
        location: 'Mai Auto',
        coverImageUrl: '/assets/uploads/photo-1.jpg',
        gallery: [
          { id: 'p1', url: '/assets/uploads/photo-1.jpg', category: 'Exterior', label: 'Front', visible: true, framing: 'full' },
          { id: 'p2', url: '/assets/uploads/photo-2.jpg', category: 'Exterior', label: 'Side Angle', visible: true, framing: 'full' },
          { id: 'p3', url: '/assets/uploads/photo-3.jpg', category: 'Interior', label: 'Cabin', visible: true, framing: 'full' },
        ],
      },
    ],
    homepage: {},
    finance: { rate: 2.5, tenure: 9, downPayment: 10 },
    profile: { name: 'Danny', phone: '60125686528' },
    stories: [],
    tintPackages: [],
  };

  for (const file of ['/assets/uploads/photo-1.jpg', '/assets/uploads/photo-2.jpg', '/assets/uploads/photo-3.jpg']) {
    await state.storage.put('media:' + file, new ArrayBuffer(8));
  }
  const store = new ShowroomContent(state, { ASSETS: { fetch: async () => new Response('not found', { status: 404 }) } });
  const seedRes = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: structuredClone(initialDoc), baseRevision: 0 }),
  }));
  assert.equal(seedRes.status, 200, 'Initial seed publish must succeed');

  function makeDomHost(cmsData, authed) {
    const elements = new Map();
    const getEl = (id) => {
      if (!elements.has(id)) {
        const classes = new Set();
        const listeners = {};
        const el = {
          id,
          value: '',
          textContent: '',
          innerHTML: '',
          src: '',
          href: '',
          dataset: {},
          style: {},
          files: [],
          checked: false,
          offsetWidth: 100,
          children: [],
          className: '',
          classList: {
            add: (...c) => c.forEach((x) => classes.add(x)),
            remove: (...c) => c.forEach((x) => classes.delete(x)),
            toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
            contains: (c) => classes.has(c),
          },
          setAttribute(k, v) { this[k] = v; },
          getAttribute(k) { return this[k] ?? null; },
          removeAttribute(k) { delete this[k]; },
          addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
          async dispatchEvent(ev) {
            const event = { target: el, currentTarget: el, preventDefault() {}, stopPropagation() {}, ...ev };
            for (const fn of listeners[event.type] || []) await fn(event);
          },
          async click(extra = {}) { await this.dispatchEvent({ type: 'click', ...extra }); },
          querySelector: () => null,
          querySelectorAll: () => [],
          closest: () => null,
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
          scrollIntoView() {},
          focus() {},
          reset() {},
        };
        elements.set(id, el);
      }
      return elements.get(id);
    };

    const docObj = {
      documentElement: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {}, setAttribute() {} },
      body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {}, appendChild() {} },
      getElementById: getEl,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => getEl('dyn-' + Math.random().toString(36).slice(2)),
      addEventListener() {},
      title: 'Danny Recon Select',
    };

    const sandbox = {
      console,
      URL,
      URLSearchParams,
      Date,
      Math,
      JSON,
      Number,
      String,
      Array,
      Object,
      Set,
      Map,
      Promise,
      RegExp,
      Error,
      isFinite,
      isNaN,
      parseInt,
      parseFloat,
      encodeURIComponent,
      decodeURIComponent,
      structuredClone,
      crypto: { randomUUID: () => 'uuid-test-2' },
      setTimeout: () => 1,
      clearTimeout() {},
      requestAnimationFrame: (fn) => fn(),
      localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
      sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
      location: { origin, pathname: '/', search: '', hash: '', href: `${origin}/` },
      history: { pushState() {}, replaceState() {} },
      navigator: { sendBeacon: () => true, clipboard: { writeText: async () => {} } },
      document: docObj,
      fetch: async (url, init = {}) => {
        if (url === '/api/owner/session') {
          return new Response(JSON.stringify({ authenticated: authed, user: authed ? { email: 'danny@example.com' } : null }), { status: 200 });
        }
        if (url === '/api/owner/content' || url === '/api/owner/publish' || url === '/api/content/published') {
          return store.fetch(new Request(`${origin}${url}`, {
            method: init.method || 'GET',
            headers: init.headers || { 'Content-Type': 'application/json' },
            body: init.body,
          }));
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
      Image: class { set src(v) { this._src = v; queueMicrotask(() => { if (this.onload) this.onload(); }); } },
      IntersectionObserver: class { observe() {} disconnect() {} },
      ResizeObserver: class { observe() {} disconnect() {} },
      Intl,
      scrollTo() {},
      open() {},
      alert() {},
      confirm: () => true,
      visualViewport: { addEventListener() {} },
    };
    sandbox.window = sandbox;
    sandbox.window.CMS_DATA = structuredClone(cmsData);
    sandbox.window.CMS_CONTENT_CURRENT = true;
    sandbox.window.matchMedia = () => ({ matches: false });
    sandbox.window.addEventListener = () => {};
    return { sandbox, getEl };
  }

  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');

  // Step 1: Owner loads page, opens edit drawer, selects photo #2, clicks Set Cover, and publishes
  const initialPub = await (await store.fetch(new Request(`${origin}/api/content/published`))).json();
  const ownerHost = makeDomHost(initialPub.document, true);
  vm.runInNewContext(scriptSrc, ownerHost.sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  await ownerHost.getEl('heroQuickEditBtn').click();
  // Click photo #2 thumbnail in the owner gallery strip
  await ownerHost.getEl('ownerGalleryStrip').dispatchEvent({
    type: 'click',
    target: { closest: (sel) => (sel === '[data-select-gal-idx]' ? { dataset: { selectGalIdx: '1' } } : null) },
  });
  await ownerHost.getEl('ownerSetCoverBtn').click();
  await ownerHost.getEl('doneEditBtn').click();
  assert.equal(ownerHost.getEl('publishConfirmModal').classList.contains('open'), true, 'Publish confirmation modal must open');
  await ownerHost.getEl('confirmPublishCarBtn').click();

  // Verify stored owner draft & published records kept owner gallery order [p1, p2, p3] with coverImageUrl = photo-2
  const storedDraft = await store.read('draft');
  const storedPublished = await store.read('published');
  assert.deepEqual(storedDraft.document.vehicles[0].gallery.map((g) => g.id), ['p1', 'p2', 'p3'], 'Owner draft gallery order must stay unchanged');
  assert.deepEqual(storedPublished.document.vehicles[0].gallery.map((g) => g.id), ['p1', 'p2', 'p3'], 'Stored published gallery order must stay unchanged');
  assert.ok(storedPublished.document.vehicles[0].coverImageUrl.endsWith('/assets/uploads/photo-2.jpg'), 'Stored coverImageUrl must be photo #2');

  // Step 2: Public API (/api/content/published) puts photo #2 first
  const refreshedPubRes = await store.fetch(new Request(`${origin}/api/content/published`));
  assert.equal(refreshedPubRes.status, 200);
  const refreshedPub = await refreshedPubRes.json();
  const pubVehicle = refreshedPub.document.vehicles[0];
  const expectedPhoto2 = `${origin}/assets/uploads/photo-2.jpg`;
  const expectedPhoto1 = `${origin}/assets/uploads/photo-1.jpg`;
  const expectedPhoto3 = `${origin}/assets/uploads/photo-3.jpg`;
  assert.equal(pubVehicle.coverImageUrl, expectedPhoto2);
  assert.deepEqual(pubVehicle.galleryUrls, [expectedPhoto2, expectedPhoto1, expectedPhoto3]);
  assert.deepEqual(pubVehicle.gallery.map((g) => g.id), ['p2', 'p1', 'p3']);

  // Step 3: Refresh public showroom page -> hero, stock card, and detail gallery all use photo #2
  const visitorHost = makeDomHost(refreshedPub.document, false);
  vm.runInNewContext(scriptSrc, visitorHost.sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  assert.equal(visitorHost.getEl('heroImage').src, expectedPhoto2, 'Hero image must use photo #2 after refresh');
  assert.ok(visitorHost.getEl('vehicleGrid').innerHTML.includes(`src="${expectedPhoto2}"`), 'Stock card must use photo #2 after refresh');

  await visitorHost.getEl('heroInspectBtn').click();
  await new Promise((r) => setImmediate(r));
  assert.equal(visitorHost.getEl('detailImage').src, expectedPhoto2, 'Detail gallery main image must open on photo #2 after refresh');
  assert.ok(visitorHost.getEl('detailGalleryThumbs').innerHTML.indexOf(expectedPhoto2) < visitorHost.getEl('detailGalleryThumbs').innerHTML.indexOf(expectedPhoto1), 'Detail gallery thumbnail #1 must be photo #2');

  // Step 4: Share preview (OpenGraph / Twitter card) uses photo #2
  const ogMeta = buildVehicleOpenGraphMeta(pubVehicle, refreshedPub.document, origin, `${origin}/?vehicle=bmw-525li-01507`);
  assert.equal(ogMeta.imageUrl, expectedPhoto2, 'Share preview og:image must use photo #2');
  const injectedHtml = injectVehicleOpenGraphHtml(
    '<html><head><title>x</title><meta property="og:image" content=""><meta name="twitter:image" content=""></head><body></body></html>',
    pubVehicle,
    refreshedPub.document,
    origin,
  );
  assert.ok(injectedHtml.includes(`<meta property="og:image" content="${expectedPhoto2}">`), 'Injected og:image must use photo #2');
  assert.ok(injectedHtml.includes(`<meta name="twitter:image" content="${expectedPhoto2}">`), 'Injected twitter:image must use photo #2');

  // Step 5: Facebook catalog feed (JSON + CSV) uses photo #2 as image_link
  const fbJsonRes = await store.fetch(new Request(`${origin}/api/facebook/catalog.json`));
  assert.equal(fbJsonRes.status, 200);
  const fbJson = await fbJsonRes.json();
  assert.equal(fbJson.items[0].image_link, expectedPhoto2, 'Facebook JSON catalog image_link must use photo #2');
  assert.equal(fbJson.items[0].additional_image_link, `${expectedPhoto1},${expectedPhoto3}`, 'Facebook JSON additional_image_link must list remaining photos');

  const fbCsvRes = await store.fetch(new Request(`${origin}/api/facebook/catalog.csv`));
  assert.equal(fbCsvRes.status, 200);
  const fbCsv = await fbCsvRes.text();
  assert.ok(fbCsv.includes(`,${expectedPhoto2},"${expectedPhoto1},${expectedPhoto3}",`), 'Facebook CSV catalog must use photo #2 as image_link');
});

test('Owner Studio normalizeVehicle and mileage-only edit preserve cover photo even across full URL vs relative path mismatch', () => {
  const origin = 'https://danny.stocklist.workers.dev';
  // Photo B is stored as a full URL in coverImageUrl while gallery has relative paths
  const rawFromHomepage = {
    id: 'bmw-m2-26815',
    stockId: '26815',
    make: 'BMW',
    model: 'M2 Coupe',
    year: 2024,
    priceRm: 369800,
    mileageKm: 13000,
    status: 'available',
    coverImageUrl: `${origin}/assets/uploads/photo-b.jpg`,
    gallery: [
      { id: 'ga', url: '/assets/uploads/photo-a.jpg', category: 'Exterior', visible: true },
      { id: 'gb', url: '/assets/uploads/photo-b.jpg', category: 'Exterior', visible: true },
      { id: 'gc', url: '/assets/uploads/photo-c.jpg', category: 'Interior', visible: true },
    ],
  };

  // Studio loads the vehicle via normalizeVehicle
  const loadedInStudio = normalizeVehicle(rawFromHomepage);
  assert.equal(loadedInStudio.coverImageUrl, '/assets/uploads/photo-b.jpg', 'Studio must keep photo B as cover, not reset to photo A');
  assert.deepEqual(loadedInStudio.gallery.map((g) => g.id), ['ga', 'gb', 'gc'], 'Studio must preserve owner gallery order');

  // Simulate Studio changing ONLY mileage and running captureForm -> resolveCoverPhotoUrl -> normalizeVehicle
  const edited = structuredClone(loadedInStudio);
  edited.mileageKm = 13500;
  edited.coverImageUrl = resolveCoverPhotoUrl(edited.gallery, edited.coverImageUrl);
  const savedFromStudio = normalizeVehicle(edited);

  assert.equal(savedFromStudio.mileageKm, 13500);
  assert.equal(savedFromStudio.coverImageUrl, '/assets/uploads/photo-b.jpg', 'Mileage-only edit in Studio must leave photo B as cover');
  assert.deepEqual(savedFromStudio.gallery.map((g) => g.id), ['ga', 'gb', 'gc']);

  // Reverse direction: relative coverImageUrl with absolute gallery URLs
  const reverseRaw = {
    ...structuredClone(rawFromHomepage),
    coverImageUrl: '/assets/uploads/photo-b.jpg',
    gallery: [
      { id: 'ga', url: `${origin}/assets/uploads/photo-a.jpg`, category: 'Exterior', visible: true },
      { id: 'gb', url: `${origin}/assets/uploads/photo-b.jpg`, category: 'Exterior', visible: true },
    ],
  };
  const reverseNorm = normalizeVehicle(reverseRaw);
  assert.equal(reverseNorm.coverImageUrl, `${origin}/assets/uploads/photo-b.jpg`);
  assert.equal(sameMediaUrl(reverseNorm.coverImageUrl, '/assets/uploads/photo-b.jpg'), true);

  // Public projection still puts photo B first
  const pub = publicContent(makeDoc([savedFromStudio]), origin);
  assert.equal(pub.vehicles[0].coverImageUrl, `${origin}/assets/uploads/photo-b.jpg`);
  assert.deepEqual(pub.vehicles[0].gallery.map((g) => g.id), ['gb', 'ga', 'gc']);
});

test('Ads field-scoped quick edits on a draft-only car stay draft-only until explicitly published', async () => {
  const origin = 'https://danny.stocklist.workers.dev';
  const storage = makeMemoryStorage();
  const env = { ASSETS: { fetch: async () => new Response('ok', { status: 200 }) } };
  const store = new ShowroomContent({ storage }, env);

  const liveCar = {
    id: 'live-car-1',
    stockId: 'L001',
    make: 'BMW',
    model: 'M2',
    status: 'available',
    priceRm: 369800,
    price: 369800,
    gallery: [{ id: 'l1', url: '/assets/live.jpg', visible: true }],
  };

  // 1. Publish only liveCar
  let res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([liveCar]), baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);

  // 2. Add a draft-only car (even if its status is 'available' in draft, it has never been published)
  const draftOnlyCar = {
    id: 'draft-car-2',
    stockId: 'D002',
    make: 'Porsche',
    model: '911 Carrera',
    status: 'available',
    priceRm: 798000,
    price: 798000,
    description: 'WIP draft-only car',
    gallery: [{ id: 'd1', url: '/assets/draft.jpg', visible: true }],
  };
  res = await store.fetch(new Request(`${origin}/api/owner/content`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([liveCar, draftOnlyCar]), baseRevision: 1 }),
  }));
  assert.equal(res.status, 200);

  // 3. Ads price-only quick edit on draftOnlyCar
  const repricedDraft = { ...structuredClone(draftOnlyCar), priceRm: 788000, price: 788000 };
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      document: makeDoc([liveCar, repricedDraft]),
      baseRevision: 2,
      scope: { collection: 'vehicles', id: 'draft-car-2', fields: ['priceRm', 'price'] },
    }),
  }));
  assert.equal(res.status, 200);
  const priceResult = await res.json();
  assert.equal(priceResult.published, false, 'Price quick edit on draft-only car must NOT publish');
  assert.equal(priceResult.draftOnly, true);
  assert.equal(priceResult.pendingChanges, true);

  let pub = await store.read('published');
  let drf = await store.read('draft');
  assert.deepEqual(pub.document.vehicles.map((v) => v.id), ['live-car-1'], 'Published inventory must NOT include draft-only car after price quick edit');
  assert.equal(drf.document.vehicles.find((v) => v.id === 'draft-car-2').priceRm, 788000, 'Draft must store updated price');

  // 4. Ads status quick edit on draftOnlyCar also stays draft-only
  const bookedDraft = { ...structuredClone(repricedDraft), status: 'reserved' };
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      document: makeDoc([liveCar, bookedDraft]),
      baseRevision: priceResult.revision,
      scope: { collection: 'vehicles', id: 'draft-car-2', fields: ['status'] },
    }),
  }));
  assert.equal(res.status, 200);
  const statusResult = await res.json();
  assert.equal(statusResult.published, false);
  assert.equal(statusResult.draftOnly, true);

  pub = await store.read('published');
  assert.deepEqual(pub.document.vehicles.map((v) => v.id), ['live-car-1'], 'Published inventory must still exclude draft-only car after status quick edit');

  // 5. Explicit full-listing publish (no fields array) DOES publish the car
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      document: makeDoc([liveCar, bookedDraft]),
      baseRevision: statusResult.revision,
      scope: { collection: 'vehicles', id: 'draft-car-2' },
    }),
  }));
  assert.equal(res.status, 200);
  const explicitResult = await res.json();
  assert.equal(explicitResult.published, true);
  assert.equal(explicitResult.draftOnly, false);

  pub = await store.read('published');
  assert.deepEqual(pub.document.vehicles.map((v) => v.id), ['live-car-1', 'draft-car-2'], 'Explicit publish must add the car to published');
});
test('Draft protection: homepage price-only patch merges separately into latest draft and published without clobbering Studio draft notes or photos', async () => {
  const storage = makeMemoryStorage();
  const env = { ASSETS: { async fetch() { return new Response('ok', { status: 200 }); } } };
  const store = new ShowroomContent({ storage }, env);

  const publishedDoc = {
    vehicles: [
      {
        id: 'car-525li',
        stockId: '01507',
        make: 'BMW',
        model: '525Li',
        year: 2025,
        price: 343800,
        priceRm: 343800,
        status: 'available',
        conditionNotes: 'Published note v1',
        coverPhotoId: 'photo-a',
        coverImageUrl: '/assets/uploads/a.jpg',
        gallery: [
          { id: 'photo-a', url: '/assets/uploads/a.jpg', visible: true, framing: 'full' },
        ],
      },
    ],
    stories: [],
    homepage: { showSoldVehicles: true },
    profile: { name: 'Danny', phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9, downPayment: 10 },
    tintPackages: [],
  };

  // Seed published rev 1
  let res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: publishedDoc, baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);
  const pubRev = (await res.json()).revision;

  // Owner Studio saves unpublished draft notes + extra draft photo (rev 2)
  const studioDraftDoc = structuredClone(publishedDoc);
  studioDraftDoc.vehicles[0].conditionNotes = 'Studio unpublished inspection note';
  studioDraftDoc.vehicles[0].gallery.push({
    id: 'photo-draft-new',
    url: '/assets/uploads/draft-extra.jpg',
    visible: true,
    framing: 'full',
  });
  res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: studioDraftDoc, baseRevision: pubRev }),
  }));
  assert.equal(res.status, 200);
  const draftRev = (await res.json()).revision;

  // Homepage sends ONLY price patch (no full document)
  res = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseRevision: draftRev,
      scope: { collection: 'vehicles', id: 'car-525li', fields: ['price', 'priceRm'] },
      patch: { price: 338800, priceRm: 338800 },
    }),
  }));
  assert.equal(res.status, 200);
  const patchRes = await res.json();
  assert.equal(patchRes.published, true);
  assert.equal(patchRes.draftOnly, false);
  assert.equal(patchRes.pendingChanges, true);

  const stateRes = await store.fetch(new Request('https://danny.stocklist.workers.dev/api/owner/content'));
  const state = await stateRes.json();

  // Latest draft MUST keep Studio's unpublished notes & new photo AND get the new price
  const draftCar = state.draft.document.vehicles[0];
  assert.equal(draftCar.priceRm, 338800);
  assert.equal(draftCar.conditionNotes, 'Studio unpublished inspection note');
  assert.equal(draftCar.gallery.length, 2);
  assert.equal(draftCar.gallery[1].id, 'photo-draft-new');

  // Published MUST get the new price WITHOUT leaking Studio's unpublished notes or photo
  const pubCar = state.published.document.vehicles[0];
  assert.equal(pubCar.priceRm, 338800);
  assert.equal(pubCar.conditionNotes, 'Published note v1');
  assert.equal(pubCar.gallery.length, 1);
});

test('Cover photo selection uses stable coverPhotoId even when URLs differ or coverImageUrl is stale', async () => {
  const { normalizeVehicle, resolveCoverPhoto } = await import('../../public/inventory-domain.mjs');
  const car = {
    id: 'car-cover-id',
    stockId: '26815',
    make: 'BMW',
    model: 'M2 Coupe',
    year: 2024,
    priceRm: 369800,
    status: 'available',
    coverPhotoId: 'photo-b-id',
    coverImageUrl: 'https://old-origin.example/assets/uploads/completely-different.jpg',
    gallery: [
      { id: 'photo-a-id', url: '/assets/uploads/a.jpg', visible: true, framing: 'full' },
      { id: 'photo-b-id', url: '/assets/uploads/b.jpg', visible: true, framing: 'full' },
    ],
  };

  const resolved = resolveCoverPhoto(car.gallery, car.coverPhotoId, car.coverImageUrl);
  assert.deepEqual(resolved, { id: 'photo-b-id', url: '/assets/uploads/b.jpg' });

  const normalized = normalizeVehicle(car);
  assert.equal(normalized.coverPhotoId, 'photo-b-id');
  assert.equal(normalized.coverImageUrl, '/assets/uploads/b.jpg');
  assert.equal(normalized.gallery[0].id, 'photo-a-id', 'Owner gallery order stays unchanged');

  const pub = publicContent({ vehicles: [normalized], homepage: {}, profile: {}, finance: {}, stories: [], tintPackages: [] }, 'https://danny.stocklist.workers.dev');
  assert.equal(pub.vehicles[0].coverPhotoId, 'photo-b-id');
  assert.equal(pub.vehicles[0].coverImageUrl, 'https://danny.stocklist.workers.dev/assets/uploads/b.jpg');
  assert.equal(pub.vehicles[0].gallery[0].id, 'photo-b-id');
});

test('Webpage calcMonthly and Facebook Catalog Feed estimate agree on 525Li RM 343,800 (RM 3,198/mo)', async () => {
  const { estimate } = await import('../../public/inventory-domain.mjs');
  const { buildFacebookCatalogFeed } = await import('../../public/facebook-catalog.mjs');

  const finance = { rate: 2.5, tenure: 9, downPayment: 10, method: 'reducing' };
  const feedMonthly = estimate({ priceRm: 343800 }, finance);
  assert.equal(feedMonthly, 3198);

  const feed = buildFacebookCatalogFeed({
    vehicles: [{
      id: 'bmw-525li',
      stockId: '01507',
      make: 'BMW',
      model: '525Li',
      year: 2025,
      priceRm: 343800,
      status: 'available',
      coverImageUrl: '/assets/uploads/525li.jpg',
      gallery: [{ id: 'p1', url: '/assets/uploads/525li.jpg', visible: true }],
    }],
    finance,
    profile: { name: 'Danny', phone: '60125686528' },
    homepage: {},
  }, 'https://danny.stocklist.workers.dev');
  assert.equal(feed.items[0].custom_label_1, 'RM 3,198/mo');

  // Verify apple-showroom.js calcMonthly uses the exact same effective monthly rate formula
  const showroomSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  assert.ok(showroomSrc.includes('Math.pow(1 + rt / 100, 1 / 12) - 1'), 'apple-showroom.js calcMonthly must use effective monthly rate');
  const fnMatch = showroomSrc.match(/const calcMonthly = \(price, down, yrs, rate\) => \{[\s\S]*?\n  \};/);
  assert.ok(fnMatch, 'Could not locate calcMonthly in apple-showroom.js');
  const calcMonthly = new Function('state', `${fnMatch[0]}\nreturn calcMonthly;`)({ cmsDocument: { finance } });
  assert.equal(calcMonthly(343800), 3198);
  assert.equal(calcMonthly(343800, 10, 9, 2.5), feedMonthly);
});

test('Homepage bulk Publish Live is rerouted to Owner Studio and unpublished photo, note, and draft-only car survive homepage publish', async () => {
  // 1. Verify the on-demand Admin shell has a real Publish to website button.
  const adminHtml = await fs.readFile(path.join(siteRoot, 'public/owner-ui/admin/index.html'), 'utf8');
  assert.match(adminHtml, /<button\s+id="adminPublishNowBtn"[^>]*>[\s\S]*?Publish to website[\s\S]*?<\/button>/, 'Admin publish button must be a real Publish to website button');

  // 2. Seed ShowroomContent with a published car, then save Studio draft with unpublished photo + note + draft-only car
  const storage = makeMemoryStorage();
  const env = { ASSETS: { async fetch() { return new Response('ok', { status: 200 }); } } };
  const store = new ShowroomContent({ storage }, env);
  const origin = 'https://danny.stocklist.workers.dev';

  const liveCar = {
    id: 'car-live-525li',
    stockId: '01507',
    make: 'BMW',
    model: '525Li',
    year: 2025,
    price: 343800,
    priceRm: 343800,
    status: 'available',
    conditionNotes: 'Published inspection note v1',
    coverPhotoId: 'photo-pub-1',
    coverImageUrl: '/assets/uploads/pub-1.jpg',
    gallery: [{ id: 'photo-pub-1', url: '/assets/uploads/pub-1.jpg', visible: true, framing: 'full' }],
  };

  let res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([liveCar]), baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);
  const r1 = await res.json();

  const studioDraftDoc = makeDoc([
    {
      ...structuredClone(liveCar),
      conditionNotes: 'Studio unpublished inspection note',
      gallery: [
        ...structuredClone(liveCar.gallery),
        { id: 'photo-studio-wip', url: '/assets/uploads/studio-wip.jpg', visible: true, framing: 'full' },
      ],
    },
    {
      id: 'car-draft-only',
      stockId: 'DRF-999',
      make: 'Porsche',
      model: '911 Carrera',
      year: 2024,
      price: 788000,
      priceRm: 788000,
      status: 'draft',
      conditionNotes: 'Draft-only car note',
      coverPhotoId: 'photo-draft-car-1',
      coverImageUrl: '/assets/uploads/draft-car-1.jpg',
      gallery: [{ id: 'photo-draft-car-1', url: '/assets/uploads/draft-car-1.jpg', visible: true, framing: 'full' }],
    },
  ]);

  res = await store.fetch(new Request(`${origin}/api/owner/content`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: studioDraftDoc, baseRevision: r1.revision }),
  }));
  assert.equal(res.status, 200);
  const r2 = await res.json();

  // 3. Boot homepage script with ONLY the public snapshot (no draft photo, note, or draft-only car)
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const elements = new Map();
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => (force === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (force ? set.add(c) : set.delete(c))),
      contains: (c) => set.has(c),
    };
  };
  const makeEl = (id = '', tagName = 'DIV') => {
    const listeners = new Map();
    const el = {
      id,
      tagName,
      value: '',
      textContent: '',
      innerHTML: '',
      src: '',
      href: '',
      checked: false,
      disabled: false,
      min: '',
      max: '',
      dataset: {},
      style: {},
      className: '',
      classList: makeClassList(),
      children: [],
      scrollWidth: 0,
      clientWidth: 0,
      scrollLeft: 0,
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev, eventObj = {}) {
        const list = listeners.get(ev) || [];
        let prevented = false;
        for (const fn of list) {
          fn({
            target: el,
            currentTarget: el,
            preventDefault() { prevented = true; },
            stopPropagation() {},
            ...eventObj,
          });
        }
        return prevented;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      appendChild(c) { this.children.push(c); return c; },
      remove() {},
      focus() {},
      click() { this.dispatch('click'); },
      scrollIntoView() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      setAttribute(k, v) { this[k] = v; },
      getAttribute(k) { return this[k] ?? null; },
    };
    return el;
  };
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id, id === 'adminPublishNowBtn' ? 'BUTTON' : 'DIV'));
    return elements.get(id);
  };

  let navigatedTo = null;
  let publishRequests = 0;
  const publicDoc = makeDoc([structuredClone(liveCar)]);

  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith('/api/owner/session')) {
      return new Response(JSON.stringify({ authenticated: true, draftRevision: r2.revision }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (u.startsWith('/api/public/content') || u.startsWith('/public-site.json')) {
      return new Response(JSON.stringify({ document: publicDoc }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (u.startsWith('/api/owner/publish')) {
      publishRequests++;
      return store.fetch(new Request(`${origin}/api/owner/publish`, {
        method: init.method || 'POST',
        headers: init.headers || { 'Content-Type': 'application/json' },
        body: init.body,
      }));
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Promise,
    JSON,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    WeakMap,
    URL,
    URLSearchParams,
    RegExp,
    Error,
    structuredClone,
    fetch: fetchImpl,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { clipboard: { writeText: async () => {} }, sendBeacon: () => true },
    location: {
      origin,
      pathname: '/',
      search: '',
      hash: '',
      href: origin + '/',
      assign(target) { navigatedTo = target; },
      replace(target) { navigatedTo = target; },
    },
    history: { replaceState() {}, pushState() {} },
    document: {
      documentElement: makeEl('html'),
      body: makeEl('body'),
      title: '',
      getElementById: getEl,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag) => makeEl('', tag.toUpperCase()),
      addEventListener() {},
      removeEventListener() {},
    },
    window: null,
    addEventListener() {},
    removeEventListener() {},
    scrollTo() {},
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: (fn) => fn(1000),
    IntersectionObserver: class { observe() {} disconnect() {} },
    CMS_CONTENT_CURRENT: true,
    CMS_DATA: { document: publicDoc },
    lucide: { createIcons() {} },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setTimeout(r, 40));

  // 4. Clicking #adminPublishNowBtn opens Publish to website preview modal without bulk-publishing
  getEl('adminPublishNowBtn').click();
  assert.equal(navigatedTo, null, 'Clicking #adminPublishNowBtn must NOT redirect to Owner Studio');
  assert.equal(publishRequests, 0, 'Opening Publish to website modal must not send a bulk publish request');

  // 5. Homepage scoped price-only publish preserves unpublished photo, note, and draft-only car
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseRevision: r2.revision,
      scope: { collection: 'vehicles', id: 'car-live-525li', fields: ['price', 'priceRm'] },
      patch: { price: 339800, priceRm: 339800 },
    }),
  }));
  assert.equal(res.status, 200);
  const r3 = await res.json();

  // 6. Homepage single-vehicle add publish (item payload) ALSO preserves unpublished photo, note, and draft-only car
  const newHomeCar = {
    id: 'car-home-added',
    stockId: 'H001',
    make: 'Honda',
    model: 'Civic Type R',
    year: 2024,
    price: 318000,
    priceRm: 318000,
    status: 'available',
    coverPhotoId: 'photo-home-1',
    coverImageUrl: '/assets/uploads/home-1.jpg',
    gallery: [{ id: 'photo-home-1', url: '/assets/uploads/home-1.jpg', visible: true, framing: 'full' }],
  };
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseRevision: r3.revision,
      scope: { collection: 'vehicles', id: 'car-home-added' },
      item: newHomeCar,
    }),
  }));
  assert.equal(res.status, 200);

  const finalStateRes = await store.fetch(new Request(`${origin}/api/owner/content`));
  const finalState = await finalStateRes.json();

  // Verify draft kept unpublished photo, unpublished note, AND draft-only car
  const draftLive = finalState.draft.document.vehicles.find((v) => v.id === 'car-live-525li');
  const draftOnly = finalState.draft.document.vehicles.find((v) => v.id === 'car-draft-only');
  assert.ok(draftLive, 'Live car must remain in draft');
  assert.equal(draftLive.priceRm, 339800, 'Draft must reflect homepage price edit');
  assert.equal(draftLive.conditionNotes, 'Studio unpublished inspection note', 'Unpublished inspection note must survive homepage publish');
  assert.ok(draftLive.gallery.some((g) => g.id === 'photo-studio-wip'), 'Unpublished photo must survive homepage publish');
  assert.ok(draftOnly, 'Draft-only car must survive homepage publish');
  assert.equal(draftOnly.status, 'draft');

  // Verify published updated live car + added new car WITHOUT leaking unpublished photo, note, or draft-only car
  const pubIds = finalState.published.document.vehicles.map((v) => v.id);
  assert.deepEqual(pubIds, ['car-live-525li', 'car-home-added']);
  const pubLive = finalState.published.document.vehicles.find((v) => v.id === 'car-live-525li');
  assert.equal(pubLive.priceRm, 339800);
  assert.equal(pubLive.conditionNotes, 'Published inspection note v1');
  assert.equal(pubLive.gallery.length, 1);
});

test('Website Admin restores recoverable Delete listing (no Delete in Studio redirect) and WhatsApp drafts include stock ID and listing link', async () => {
  const indexHtml = await fs.readFile(path.join(siteRoot, 'templates/index.html'), 'utf8');
  assert.ok(
    !/id="manageInStudioBtn"/.test(indexHtml) && !indexHtml.includes('Delete in Studio'),
    'Website Admin template must not include the "Delete in Studio" redirect'
  );
  assert.match(
    indexHtml,
    /<button[^>]*id="deleteCarBtn"[^>]*>/,
    'Website Admin editor footer must include #deleteCarBtn'
  );
  assert.ok(
    indexHtml.includes('id="deleteConfirmModal"') && indexHtml.includes('id="confirmDeleteCarBtn"'),
    'Website Admin template must include #deleteConfirmModal confirmation dialog'
  );

  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const origin = 'https://danny.stocklist.workers.dev';
  const storage = makeMemoryStorage();
  const store = new ShowroomContent({ storage }, { ASSETS: { fetch: async () => new Response('ok', { status: 200 }) } });

  // Seed dummy uploaded photos in storage
  for (const asset of ['/assets/uploads/dummy-525li.jpg', '/assets/uploads/dummy-m2.jpg', '/assets/uploads/dummy-draft-extra.jpg', '/assets/uploads/dummy-draft-only.jpg']) {
    await storage.put('media:' + asset, { type: 'image/jpeg', chunks: 1, size: 10 });
    await storage.put('media:' + asset + ':0', new Uint8Array([255, 216, 255]));
  }

  const publishedSeed = {
    vehicles: [
      {
        id: 'dummy-525li-01507',
        stockId: '01507',
        make: 'BMW',
        brand: 'BMW',
        model: '525Li',
        year: 2025,
        price: 343800,
        priceRm: 343800,
        status: 'available',
        conditionNotes: 'Published 525Li note',
        coverPhotoId: 'photo-1',
        coverImageUrl: '/assets/uploads/dummy-525li.jpg',
        gallery: [{ id: 'photo-1', url: '/assets/uploads/dummy-525li.jpg', visible: true, framing: 'full' }],
      },
      {
        id: 'dummy-m2-26815',
        stockId: '26815',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 369800,
        priceRm: 369800,
        status: 'available',
        conditionNotes: 'Published M2 note',
        coverPhotoId: 'photo-m2-1',
        coverImageUrl: '/assets/uploads/dummy-m2.jpg',
        gallery: [{ id: 'photo-m2-1', url: '/assets/uploads/dummy-m2.jpg', visible: true, framing: 'full' }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };

  let res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: publishedSeed, baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);
  const rev1 = (await res.json()).revision;

  // Save Studio draft with unrelated unpublished note, photo, and draft-only dummy car
  const studioDraft = structuredClone(publishedSeed);
  studioDraft.vehicles[1].conditionNotes = 'Unrelated Studio M2 draft note';
  studioDraft.vehicles[1].gallery.push({ id: 'photo-m2-draft', url: '/assets/uploads/dummy-draft-extra.jpg', visible: true, framing: 'full' });
  studioDraft.vehicles.push({
    id: 'dummy-draft-only-999',
    stockId: 'DRF-999',
    make: 'Honda',
    brand: 'Honda',
    model: 'NSX Dummy Draft',
    year: 2023,
    price: 550000,
    priceRm: 550000,
    status: 'draft',
    conditionNotes: 'Unrelated draft-only car',
    coverPhotoId: 'photo-draft-only',
    coverImageUrl: '/assets/uploads/dummy-draft-only.jpg',
    gallery: [{ id: 'photo-draft-only', url: '/assets/uploads/dummy-draft-only.jpg', visible: true, framing: 'full' }],
  });
  res = await store.fetch(new Request(`${origin}/api/owner/content`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: studioDraft, baseRevision: rev1 }),
  }));
  assert.equal(res.status, 200);

  const elements = new Map();
  const makeEl = (id = '') => {
    const listeners = {};
    const classes = new Set();
    const el = {
      id,
      tagName: 'BUTTON',
      value: '',
      textContent: '',
      innerHTML: '',
      href: '',
      src: '',
      disabled: false,
      style: { setProperty() {}, removeProperty() {} },
      dataset: {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
        contains: (c) => classes.has(c),
      },
      addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
      dispatchEvent: async (e) => { for (const fn of listeners[e.type] || []) await fn(e); },
      click: async (extra = {}) => {
        const evt = { type: 'click', currentTarget: el, target: el, preventDefault() {}, stopPropagation() {}, ...extra };
        for (const fn of listeners.click || []) await fn(evt);
      },
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      closest: () => null,
      getBoundingClientRect: () => ({ width: 320, height: 240, left: 0, top: 0 }),
      getAttribute(k) { return this[k] ?? null; },
      setAttribute(k, v) { this[k] = v; },
      removeAttribute(k) { delete this[k]; },
      appendChild() {},
      removeChild() {},
      focus() {},
      scrollIntoView() {},
    };
    return el;
  };
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };

  let failDeleteOnce = true;
  let publishCount = 0;
  let navigatedTo = null;
  const sandbox = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    URL,
    URLSearchParams,
    structuredClone,
    performance: { now: () => 0, getEntriesByName: () => [] },
    navigator: { clipboard: { writeText: async () => {} } },
    localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    location: {
      origin,
      pathname: '/',
      search: '?vehicle=dummy-525li-01507&utm_source=facebook&utm_campaign=fb_feed_ad',
      hash: '',
      href: `${origin}/?vehicle=dummy-525li-01507&utm_source=facebook&utm_campaign=fb_feed_ad`,
      assign: (u) => { navigatedTo = u; },
    },
    history: { pushState() {}, replaceState() {} },
    document: {
      documentElement: makeEl('html'),
      body: makeEl('body'),
      getElementById: getEl,
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      addEventListener: () => {},
    },
    fetch: async (url, init = {}) => {
      const s = String(url);
      if (s === '/api/owner/content') {
        return store.fetch(new Request(`${origin}/api/owner/content`, { method: init.method || 'GET', headers: init.headers, body: init.body }));
      }
      if (s === '/api/owner/publish') {
        publishCount += 1;
        if (failDeleteOnce) {
          failDeleteOnce = false;
          return new Response(JSON.stringify({ error: 'Simulated server delete error' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        }
        return store.fetch(new Request(`${origin}/api/owner/publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: init.body }));
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: (fn) => fn(1000),
    IntersectionObserver: class { observe() {} disconnect() {} },
    Image: class { set src(v) { this._src = v; } },
    CMS_CONTENT_CURRENT: true,
    CMS_DATA: structuredClone(publishedSeed),
    lucide: { createIcons() {} },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  // 1. Verify both Hero and Detail WhatsApp drafts include exact Stock ID, listing URL, and UTM ref
  const heroMsg = decodeURIComponent(getEl('heroWhatsappLink').href);
  assert.ok(heroMsg.includes('Stock #01507'), `Hero WhatsApp draft must include Stock #01507, got: ${heroMsg}`);
  assert.ok(
    heroMsg.includes(`${origin}/?vehicle=dummy-525li-01507`),
    `Hero WhatsApp draft must include canonical listing link, got: ${heroMsg}`
  );
  assert.ok(heroMsg.includes('[Ref: facebook · fb_feed_ad]'), 'Hero WhatsApp draft must preserve attribution ref');

  const detailMsg = decodeURIComponent(getEl('detailWhatsappLink').href);
  assert.ok(detailMsg.includes('Stock #01507'), `Detail WhatsApp draft must include Stock #01507, got: ${detailMsg}`);
  assert.ok(
    detailMsg.includes(`${origin}/?vehicle=dummy-525li-01507`),
    `Detail WhatsApp draft must include canonical listing link, got: ${detailMsg}`
  );
  assert.ok(detailMsg.includes('RM 343,800'), 'Detail WhatsApp draft must include vehicle price');
  assert.ok(detailMsg.includes('[Ref: facebook · fb_feed_ad]'), 'Detail WhatsApp draft must preserve attribution ref');

  // 2. Add both dummy cars to comparison and open quick search
  for (const id of ['dummy-525li-01507', 'dummy-m2-26815']) {
    await getEl('vehicleGrid').click({
      target: { closest: (sel) => (sel === '[data-toggle-compare]' ? { dataset: { toggleCompare: id } } : null) },
    });
  }
  assert.equal(getEl('compareCountText').textContent, '2 Selected');
  await getEl('navQuickSearchBtn').click();
  assert.ok(getEl('cmdResults').innerHTML.includes('525Li'), 'Search must include dummy 525Li before delete');

  // 3. Open edit drawer and click Delete -> confirmation shows car name + stock ID + public-website-only notice
  await getEl('heroQuickEditBtn').click();
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true, `Drawer must open (loginOpen=${getEl('ownerLoginModal').classList.contains('open')}, hero=${getEl('heroTitle').textContent}, toast=${getEl('toastText').textContent})`);
  await getEl('deleteCarBtn').click();
  assert.equal(navigatedTo, null, 'Delete button must not redirect to Owner Studio');
  assert.equal(getEl('deleteConfirmModal').classList.contains('open'), true, 'Delete confirmation modal must open');
  assert.ok(getEl('deleteConfirmCarInfo').textContent.includes('2025 BMW 525Li'), 'Confirmation must show car name');
  assert.ok(getEl('deleteConfirmCarInfo').textContent.includes('Stock #01507'), 'Confirmation must show Stock ID');
  assert.equal(getEl('deleteConfirmTitle').textContent, 'Remove from website?', 'Confirmation title must match exact copy');
  assert.equal(getEl('deleteConfirmBody').textContent, 'You can restore it in Admin. Facebook listing stays in the feed.', 'Confirmation body must include Facebook stays in the feed notice for FB-eligible car');
  assert.equal(getEl('confirmDeleteCarBtn').textContent, 'Remove', 'Confirm button must read Remove');

  // 4. First confirm attempt fails (500): must show error, must NOT claim deleted, must keep car intact
  await getEl('confirmDeleteCarBtn').click();
  assert.equal(publishCount, 1);
  assert.equal(getEl('deleteConfirmModal').classList.contains('open'), true, 'Modal must stay open on failure');
  assert.equal(getEl('deleteConfirmError').classList.contains('hidden'), false, 'Error box must be visible on failure');
  assert.ok(getEl('deleteConfirmError').textContent.includes('Simulated server delete error'));
  assert.ok(!/deleted/i.test(getEl('toastText').textContent), 'Toast must not falsely claim deletion succeeded on error');
  assert.equal(getEl('heroCounter').textContent, '01 / 02', 'Listing must stay on homepage when delete fails');
  assert.equal(getEl('compareCountText').textContent, '2 Selected', 'Listing must stay in comparison when delete fails');

  // 5. Second confirm attempt succeeds: removes listing from homepage, search, comparison, and direct listing page
  await getEl('confirmDeleteCarBtn').click();
  assert.equal(publishCount, 2);
  assert.equal(getEl('deleteConfirmModal').classList.contains('open'), false, 'Modal must close after successful delete');
  assert.equal(getEl('ownerDrawer').classList.contains('open'), false, 'Edit drawer must close after deleting active car');
  assert.equal(getEl('heroCounter').textContent, '01 / 01', 'Homepage must have only 1 remaining car');
  assert.ok(!getEl('vehicleGrid').innerHTML.includes('525Li'), 'Deleted car must be removed from homepage grid');
  assert.ok(!getEl('heroSwitcherDock').innerHTML.includes('525Li'), 'Deleted car must be removed from hero carousel');
  assert.equal(getEl('compareCountText').textContent, '1 Selected', 'Deleted car must be removed from comparison');
  assert.equal(getEl('compareDock').classList.contains('hidden'), true, 'Compare dock must hide when fewer than 2 cars remain');
  await getEl('navQuickSearchBtn').click();
  assert.ok(!getEl('cmdResults').innerHTML.includes('525Li'), 'Deleted car must be removed from search results');
  assert.ok(getEl('cmdResults').innerHTML.includes('M2 Coupe'), 'Remaining car must stay in search results');

  // 6. Verify direct listing page (/vehicle/dummy-525li-01507/) returns 404 via owner-worker.mjs
  const { default: worker } = await import('../../owner-worker.mjs');
  const workerEnv = {
    CONTENT_STORE: { idFromName: () => 'showroom', get: () => store },
    ASSETS: {
      fetch: async (req) => {
        const p = new URL(req.url).pathname;
        if (p === '/404') return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/html' } });
        return new Response('<html><head></head><body><div id="vehicleContent"></div></body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
      },
    },
  };
  // Facebook catalog feed and landing link must STILL work after website-only removal
  const fbJsonRes = await store.fetch(new Request(`${origin}/api/facebook/catalog.json`));
  const fbJson = await fbJsonRes.json();
  assert.ok(fbJson.items.some((i) => i.vehicle_id === '01507' || i.id === '01507'), 'Website-only removal must keep Facebook catalog JSON live');
  const fbCsvText = await (await store.fetch(new Request(`${origin}/api/facebook/catalog.csv`))).text();
  assert.ok(fbCsvText.includes('01507'), 'Website-only removal must keep Facebook catalog CSV live');
  const pubCheck = await (await store.fetch(new Request(`${origin}/api/content/published`))).json();
  assert.ok(!pubCheck.document.vehicles.some((v) => v.id === 'dummy-525li-01507'), 'Website-removed car must be excluded from public website list');
  const prevRewriter = globalThis.HTMLRewriter;
  globalThis.HTMLRewriter = class { on() { return this; } transform(r) { return r; } };
  try {
    const landingRes = await worker.fetch(new Request(`${origin}/?vehicle=dummy-525li-01507&utm_source=facebook&utm_medium=catalog`), workerEnv);
    assert.equal(landingRes.status, 200, 'Facebook landing link must still return 200 after website-only removal');
  } finally { globalThis.HTMLRewriter = prevRewriter; }

  // 7. Verify recoverable website-only removal + unrelated drafts & photos untouched in ShowroomContent
  const pubAfter = await store.read('published');
  const draftAfter = await store.read('draft');
  const prevAfter = await store.read('previous');
  assert.ok(prevAfter?.document?.vehicles?.some((v) => v.id === 'dummy-525li-01507' && v.status === 'available'), 'Previous snapshot must preserve pre-delete state');
  const hiddenInDraft = draftAfter.document.vehicles.find((v) => v.id === 'dummy-525li-01507');
  assert.ok(hiddenInDraft && hiddenInDraft.websiteHidden === true && hiddenInDraft.status === 'available', 'Website-removed car must preserve its status with websiteHidden: true');
  assert.equal(hiddenInDraft.gallery[0].url, '/assets/uploads/dummy-525li.jpg', 'Removed car photo must stay intact for recovery');

  const unrelatedM2Draft = draftAfter.document.vehicles.find((v) => v.id === 'dummy-m2-26815');
  assert.equal(unrelatedM2Draft.conditionNotes, 'Unrelated Studio M2 draft note', 'Unrelated Studio draft notes must stay untouched');
  assert.ok(unrelatedM2Draft.gallery.some((g) => g.url === '/assets/uploads/dummy-draft-extra.jpg'), 'Unrelated Studio draft photo must stay untouched');
  assert.ok(draftAfter.document.vehicles.some((v) => v.id === 'dummy-draft-only-999' && v.status === 'draft'), 'Unrelated draft-only car must stay untouched');

  // Unrelated published car must NOT leak Studio draft edits
  const pubM2 = pubAfter.document.vehicles.find((v) => v.id === 'dummy-m2-26815');
  assert.equal(pubM2.conditionNotes, 'Published M2 note');
  assert.equal(pubM2.gallery.length, 1);

  // Zero uploaded photos deleted or queued for cleanup
  for (const asset of ['/assets/uploads/dummy-525li.jpg', '/assets/uploads/dummy-m2.jpg', '/assets/uploads/dummy-draft-extra.jpg', '/assets/uploads/dummy-draft-only.jpg']) {
    assert.equal(storage._map.has('media:' + asset), true, `Uploaded photo ${asset} must stay untouched`);
  }
  assert.equal(await storage.get('pending-media-cleanup'), undefined, 'Recoverable delete must not queue any media for cleanup');
});

function createShowroomDomSandbox(doc, search = '') {
  const elements = new Map();
  const makeEl = (id = '') => {
    const listeners = {};
    const classes = new Set();
    const el = {
      id,
      tagName: 'BUTTON',
      value: id === 'calcDownSlider' ? '10' : id === 'calcTenureSlider' ? '9' : id === 'calcRateSlider' ? '2.5' : '',
      textContent: '',
      innerHTML: '',
      href: '',
      src: '',
      style: {},
      dataset: {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
        contains: (c) => classes.has(c),
      },
      addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
      dispatchEvent: (e) => { (listeners[e.type] || []).forEach((fn) => fn(e)); },
      click: (extra = {}) => {
        const evt = { type: 'click', currentTarget: el, target: el, preventDefault() {}, ...extra };
        (listeners.click || []).forEach((fn) => fn(evt));
      },
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      closest: () => null,
      getBoundingClientRect: () => ({ width: 320, height: 240, left: 0, top: 0 }),
      getAttribute(k) { return this[k] ?? null; },
      setAttribute(k, v) { this[k] = v; },
      removeAttribute(k) { delete this[k]; },
      appendChild() {},
      removeChild() {},
      focus() {},
      scrollIntoView() {},
    };
    return el;
  };
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };
  const origin = 'https://danny.stocklist.workers.dev';
  const sandbox = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    URL,
    URLSearchParams,
    structuredClone,
    navigator: { clipboard: { writeText: async () => {} } },
    localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    location: { origin, pathname: '/', search, hash: '', href: `${origin}/${search}` },
    history: { pushState() {}, replaceState() {} },
    document: {
      documentElement: makeEl('html'),
      body: makeEl('body'),
      getElementById: getEl,
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      addEventListener: () => {},
    },
    fetch: async () => ({ ok: false, status: 401, json: async () => ({}) }),
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: (fn) => fn(1000),
    IntersectionObserver: class { observe() {} disconnect() {} },
    Image: class { set src(v) { this._src = v; } },
    CMS_CONTENT_CURRENT: true,
    CMS_DATA: doc,
    lucide: { createIcons() {} },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, getEl };
}

test('WhatsApp draft for unknown-price vehicle asks for price without RM 0 or loan estimate', async () => {
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const doc = {
    vehicles: [
      {
        id: 'bmw-m2-99001',
        stockId: '99001',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 0,
        priceRm: 0,
        status: 'available',
        coverImageUrl: '/assets/uploads/m2-1.jpg',
        gallery: [{ id: 'p1', url: '/assets/uploads/m2-1.jpg', visible: true }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };
  const { sandbox, getEl } = createShowroomDomSandbox(doc, '?vehicle=bmw-m2-99001');
  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  for (const [label, elId] of [['Hero', 'heroWhatsappLink'], ['Detail', 'detailWhatsappLink']]) {
    const msg = decodeURIComponent(getEl(elId).href);
    assert.ok(msg.includes('Please share the price'), `${label} WhatsApp draft must ask to share the price, got: ${msg}`);
    assert.ok(!msg.includes('RM 0'), `${label} WhatsApp draft must not include RM 0, got: ${msg}`);
    assert.ok(!/Loan:|\/mo/i.test(msg), `${label} WhatsApp draft must not include loan estimate, got: ${msg}`);
    assert.ok(msg.includes('Stock #99001'), `${label} WhatsApp draft must include exact stock ID, got: ${msg}`);
    assert.ok(msg.includes('https://danny.stocklist.workers.dev/?vehicle=bmw-m2-99001'), `${label} WhatsApp draft must include listing link, got: ${msg}`);
  }
});

test('WhatsApp draft for sold vehicle asks for similar stock with exact stock ID and listing link', async () => {
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const doc = {
    vehicles: [
      {
        id: 'bmw-m2-26815',
        stockId: '26815',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 369800,
        priceRm: 369800,
        status: 'sold',
        coverImageUrl: '/assets/uploads/m2-1.jpg',
        gallery: [{ id: 'p1', url: '/assets/uploads/m2-1.jpg', visible: true }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };
  const { sandbox, getEl } = createShowroomDomSandbox(doc, '?vehicle=bmw-m2-26815');
  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  for (const [label, elId] of [['Hero', 'heroWhatsappLink'], ['Detail', 'detailWhatsappLink']]) {
    const msg = decodeURIComponent(getEl(elId).href);
    assert.ok(msg.includes('Do you have similar stock?'), `${label} WhatsApp draft must ask for similar stock, got: ${msg}`);
    assert.ok(!msg.includes('RM 0'), `${label} WhatsApp draft must not include RM 0, got: ${msg}`);
    assert.ok(!/Loan:|\/mo/i.test(msg), `${label} WhatsApp draft must not include loan estimate for sold car, got: ${msg}`);
    assert.ok(msg.includes('Stock #26815'), `${label} WhatsApp draft must include exact stock ID, got: ${msg}`);
    assert.ok(msg.includes('https://danny.stocklist.workers.dev/?vehicle=bmw-m2-26815'), `${label} WhatsApp draft must include listing link, got: ${msg}`);
  }
});

test('Compare modal shows stock ID and highlights differences in price, mileage, grade, and showroom', async () => {
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const doc = {
    vehicles: [
      {
        id: 'bmw-m2-26815',
        stockId: '26815',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 369800,
        priceRm: 369800,
        mileage: '12,400 km',
        engine: '3.0L Twin-Turbo',
        auctionGrade: '4.5',
        interiorGrade: 'A',
        location: 'Mai Auto (Bukit Jelutong)',
        status: 'available',
        coverImageUrl: '/assets/uploads/m2-grey.jpg',
        gallery: [{ id: 'p1', url: '/assets/uploads/m2-grey.jpg', visible: true }],
      },
      {
        id: 'bmw-m2-30412',
        stockId: '30412',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 382800,
        priceRm: 382800,
        mileage: '6,800 km',
        engine: '3.0L Twin-Turbo',
        auctionGrade: '5',
        interiorGrade: 'A',
        location: 'Zaman Motors (Glenmarie)',
        status: 'available',
        coverImageUrl: '/assets/uploads/m2-blue.jpg',
        gallery: [{ id: 'p2', url: '/assets/uploads/m2-blue.jpg', visible: true }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };
  const { sandbox, getEl } = createShowroomDomSandbox(doc);
  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  // Select both M2s for comparison via vehicleGrid compare toggle
  for (const id of ['bmw-m2-26815', 'bmw-m2-30412']) {
    getEl('vehicleGrid').click({
      target: { closest: (sel) => (sel === '[data-toggle-compare]' ? { dataset: { toggleCompare: id } } : null) },
    });
  }
  getEl('openCompareModalBtn').click();

  const html = getEl('compareBody').innerHTML;
  assert.ok(html.includes('Stock #26815') && html.includes('Stock #30412'), 'Compare modal must show stock IDs for both M2s');
  assert.ok(html.includes('data-compare-row="price" data-compare-diff="true"'), 'Price row must be highlighted as different');
  assert.ok(html.includes('data-compare-row="mileage" data-compare-diff="true"'), 'Mileage row must be highlighted as different');
  assert.ok(html.includes('data-compare-row="grade" data-compare-diff="true"'), 'Grade row must be highlighted as different');
  assert.ok(html.includes('data-compare-row="showroom" data-compare-diff="true"'), 'Showroom row must be highlighted as different');
  assert.ok(!html.includes('data-compare-row="year"'), 'Identical Year row must be hidden in default Differences only mode');
  await getEl('compareBody').click({
    target: { closest: (sel) => (sel === '[data-compare-mode]' ? { dataset: { compareMode: 'all' } } : null) },
  });
  const allHtml = getEl('compareBody').innerHTML;
  assert.ok(allHtml.includes('data-compare-row="year" data-compare-diff="false"'), 'Identical Year row must not be marked as different in Show all mode');
  assert.ok(html.includes('4.5 / A') && html.includes('5 / A'), 'Compare modal must render vehicle grades');
  assert.ok(html.includes('Mai Auto (Bukit Jelutong)') && html.includes('Zaman Motors (Glenmarie)'), 'Compare modal must render showrooms');
  assert.ok(html.includes('Price') && html.includes('Mileage') && html.includes('Grade') && html.includes('Showroom'), 'Key differences summary must mention Price, Mileage, Grade, and Showroom');
});

test('Unpriced vehicle shows Enquire everywhere and hides detail loan calculator until priced', async () => {
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const htmlSrc = await fs.readFile(path.join(siteRoot, 'templates/index.html'), 'utf8');
  assert.ok(htmlSrc.includes('id="detailLoanCalcBox"'), 'templates/index.html must expose #detailLoanCalcBox wrapper');

  const doc = {
    vehicles: [
      {
        id: 'porsche-new-arrival-99002',
        stockId: '99002',
        make: 'Porsche',
        brand: 'Porsche',
        model: 'New Arrival',
        year: 2025,
        price: 0,
        priceRm: 0,
        status: 'available',
        coverImageUrl: '/assets/uploads/porsche-1.jpg',
        gallery: [{ id: 'p1', url: '/assets/uploads/porsche-1.jpg', visible: true }],
      },
      {
        id: 'bmw-m2-26815',
        stockId: '26815',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 369800,
        priceRm: 369800,
        status: 'available',
        coverImageUrl: '/assets/uploads/m2-grey.jpg',
        gallery: [{ id: 'p2', url: '/assets/uploads/m2-grey.jpg', visible: true }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };

  const { sandbox, getEl } = createShowroomDomSandbox(doc, '?vehicle=porsche-new-arrival-99002');
  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  // Homepage hero carousel pill & card must show Enquire, never RM 0
  const dockHtml = getEl('heroSwitcherDock').innerHTML;
  assert.ok(dockHtml.includes('Enquire'), `Hero carousel must show Enquire for unpriced car, got: ${dockHtml}`);
  assert.ok(!dockHtml.includes('RM 0'), `Hero carousel must not show RM 0, got: ${dockHtml}`);
  assert.equal(getEl('heroPrice').textContent, 'Enquire');
  assert.ok(!getEl('vehicleGrid').innerHTML.includes('RM 0'), 'Inventory grid must not show RM 0');

  // Detail modal must show Enquire, hide calculator box, and never show 10% (RM 0)
  assert.equal(getEl('detailPrice').textContent, 'Enquire');
  assert.equal(getEl('detailLoanCalcBox').classList.contains('hidden'), true, 'Detail loan calculator must be hidden when vehicle has no price');
  assert.ok(!getEl('calcDownLabel').textContent.includes('RM 0'), `calcDownLabel must not show RM 0, got: ${getEl('calcDownLabel').textContent}`);

  // Switching to a priced car must reveal the calculator and populate formatted values
  getEl('vehicleGrid').click({
    target: { closest: (sel) => (sel === '[data-open-detail]' ? { dataset: { openDetail: 'bmw-m2-26815' } } : null) },
  });
  assert.equal(getEl('detailLoanCalcBox').classList.contains('hidden'), false, 'Detail loan calculator must be visible when vehicle has a price');
  assert.ok(getEl('calcDownLabel').textContent.includes('RM 36,980'), `Priced car downpayment must render, got: ${getEl('calcDownLabel').textContent}`);
});

test('New listings start without a borrowed Audi S5 cover photo', async () => {
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const doc = {
    vehicles: [
      {
        id: 'bmw-m2-26815',
        stockId: '26815',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 369800,
        priceRm: 369800,
        status: 'available',
        coverImageUrl: '/assets/uploads/m2-grey.jpg',
        gallery: [{ id: 'p2', url: '/assets/uploads/m2-grey.jpg', visible: true }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };

  const { sandbox, getEl } = createShowroomDomSandbox(doc, '');
  sandbox.fetch = async (url) => {
    if (String(url).includes('/api/owner/content')) {
      return { ok: true, status: 200, json: async () => ({ draft: { document: doc, revision: 1 } }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  // Trigger Add Car from owner bar
  getEl('addCarBtn').click({});
  const previewSrc = String(getEl('ownerPreviewImg').src || '');
  assert.ok(!previewSrc.includes('audi-s5'), `New car must not borrow Audi S5 cover, got: ${previewSrc}`);
  assert.ok(previewSrc.startsWith('data:image/svg+xml'), `New car must use neutral placeholder SVG, got: ${previewSrc}`);
  assert.ok(!getEl('vehicleGrid').innerHTML.includes('audi-s5'), 'Inventory grid must not render borrowed Audi S5 cover for new car');
});

test('Separate vehicle page applies same price rules for RM 0 and null (Enquire, no 9-yr loan quote, no RM 0 in WhatsApp)', async () => {
  const { initialVehicleMarkup } = await import('../../public/vehicle-initial.mjs');
  const { estimate } = await import('../../public/inventory-domain.mjs');
  const { estimateVehiclePayment } = await import('../../public/vehicle-tools.mjs');
  const showroomSrc = await fs.readFile(path.join(siteRoot, 'public/showroom.mjs'), 'utf8');

  const doc = {
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9, downPayment: 10, method: 'reducing' },
  };
  const unpricedZero = {
    id: 'porsche-zero',
    stockId: '99002',
    make: 'Porsche',
    model: 'New Arrival',
    year: 2025,
    priceRm: 0,
    status: 'available',
    gallery: [{ id: 'g1', url: '/assets/uploads/porsche-1.jpg', visible: true }],
  };

  assert.equal(estimate(unpricedZero, doc.finance), null, 'estimate() must return null for priceRm === 0');
  assert.throws(() => estimateVehiclePayment(unpricedZero, doc.finance, 10, 9), /Price is not provided/);

  const html = initialVehicleMarkup(unpricedZero, doc, { base: '/', pathname: '/vehicle/porsche-zero/' });
  assert.match(html, />Enquire</);
  assert.ok(!html.includes('9-yr loan quote'), 'Unpriced separate vehicle page must not offer 9-yr loan quote chip');
  assert.ok(!html.includes('id="vehicleCalculator"'), 'Unpriced separate vehicle page must hide loan calculator');
  assert.ok(!html.includes('RM 0') && !html.includes('RM%200'), 'Unpriced separate vehicle page must never contain RM 0 in HTML or WhatsApp links');
  assert.ok(html.includes(encodeURIComponent('Please share the price.')), 'Primary WhatsApp draft must ask for the price');
  assert.ok(html.includes('Stock%20%2399002') || html.includes('99002'), 'WhatsApp draft must keep exact stock ID');

  // Verify showroom.mjs uses the same hasPrice guard for 9-yr loan quote and calculator
  assert.ok(showroomSrc.includes("const hasPrice=Number(v.priceRm)>0;"), 'showroom.mjs must guard on Number(v.priceRm) > 0');
  assert.ok(showroomSrc.includes("${hasPrice?calculatorMarkup(v,d.finance,lang):''}"), 'showroom.mjs must hide calculator when unpriced');
});

test('Detail modal ArrowRight/ArrowLeft steps photos and never switches cars (car switching reserved for labelled buttons)', async () => {
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const doc = {
    vehicles: [
      {
        id: 'porsche-1',
        stockId: '99002',
        make: 'Porsche',
        brand: 'Porsche',
        model: '911 Carrera',
        year: 2025,
        price: 0,
        priceRm: 0,
        status: 'available',
        coverImageUrl: '/assets/uploads/porsche-1.jpg',
        gallery: [
          { id: 'p1', url: '/assets/uploads/porsche-1.jpg', visible: true },
          { id: 'p2', url: '/assets/uploads/porsche-2.jpg', visible: true },
        ],
      },
      {
        id: 'bmw-m2-26815',
        stockId: '26815',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 369800,
        priceRm: 369800,
        status: 'available',
        coverImageUrl: '/assets/uploads/m2-grey.jpg',
        gallery: [{ id: 'm1', url: '/assets/uploads/m2-grey.jpg', visible: true }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };

  const { sandbox, getEl } = createShowroomDomSandbox(doc, '?vehicle=porsche-1');
  const winListeners = {};
  const origWinAdd = sandbox.window.addEventListener;
  sandbox.window.addEventListener = (type, fn) => {
    (winListeners[type] ||= []).push(fn);
    if (origWinAdd) origWinAdd(type, fn);
  };
  const focus = { tagName: 'BUTTON', closest: sel => sel === '#detailModal' ? getEl('detailModal') : null };
  sandbox.document.activeElement = focus;
  sandbox.Image = class {
    set src(value) {
      this.url = value;
      queueMicrotask(() => { this.complete = true; this.naturalWidth = 640; this.onload?.(); });
    }
  };

  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  assert.equal(getEl('detailTitle').textContent, '911 Carrera');
  assert.equal(getEl('detailPhotoCounter').textContent, '1 / 2');

  // Press ArrowRight: must advance photo to 2 / 2 and STAY on 911 Carrera (never switch to M2)
  for (const fn of winListeners.keydown || []) {
    fn({ target: focus, key: 'ArrowRight', metaKey: false, ctrlKey: false, shiftKey: false, preventDefault() {} });
  }
  await new Promise((r) => setImmediate(r));
  assert.equal(getEl('detailTitle').textContent, '911 Carrera', 'ArrowRight in detail view must not switch cars');
  assert.equal(getEl('detailPhotoCounter').textContent, '2 / 2', 'ArrowRight in detail view must advance photo');
  const waAfterKey = decodeURIComponent(getEl('detailWhatsappLink').href);
  assert.ok(waAfterKey.includes('911 Carrera') && waAfterKey.includes('Stock #99002'), `WhatsApp draft must stay on Porsche, got: ${waAfterKey}`);

  // Labelled Next Car button must still switch to the M2
  getEl('detailNextCarBtn').click({});
  assert.equal(getEl('detailTitle').textContent, 'M2 Coupe', 'Labelled Next Car button must switch cars');
});

test('Delete works even when live listing is missing from Studio draft, and Undo restores it from toast or Admin Deleted list', async () => {
  const indexHtml = await fs.readFile(path.join(siteRoot, 'templates/index.html'), 'utf8');
  const adminHtml = await fs.readFile(path.join(siteRoot, 'public/owner-ui/admin/index.html'), 'utf8');
  assert.ok(adminHtml.includes('id="adminDeletedSection"') && adminHtml.includes('id="adminDeletedList"'), 'Website Admin shell must include the Deleted Listings section');
  assert.ok(indexHtml.includes('z-[70]') && indexHtml.includes('pointer-events-auto'), 'Toast undo button must be above modals and clickable');

  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const origin = 'https://danny.stocklist.workers.dev';
  const storage = makeMemoryStorage();
  const store = new ShowroomContent({ storage }, { ASSETS: { fetch: async () => new Response('ok', { status: 200 }) } });

  for (const asset of ['/assets/uploads/dummy-audi.jpg', '/assets/uploads/dummy-m2.jpg', '/assets/uploads/dummy-draft-only.jpg']) {
    await storage.put('media:' + asset, { type: 'image/jpeg', chunks: 1, size: 10 });
    await storage.put('media:' + asset + ':0', new Uint8Array([255, 216, 255]));
  }

  const publishedSeed = {
    vehicles: [
      {
        id: 'drs-1796982744845',
        stockId: 'DRS-1796982744845',
        make: 'Audi',
        brand: 'Audi',
        model: 'New Arrival',
        year: 2025,
        price: 0,
        priceRm: 0,
        status: 'available',
        coverPhotoId: 'photo-audi',
        coverImageUrl: '/assets/uploads/dummy-audi.jpg',
        gallery: [{ id: 'photo-audi', url: '/assets/uploads/dummy-audi.jpg', visible: true, framing: 'full' }],
      },
      {
        id: 'dummy-m2-26815',
        stockId: '26815',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 369800,
        priceRm: 369800,
        status: 'available',
        conditionNotes: 'Published M2 note',
        coverPhotoId: 'photo-m2',
        coverImageUrl: '/assets/uploads/dummy-m2.jpg',
        gallery: [{ id: 'photo-m2', url: '/assets/uploads/dummy-m2.jpg', visible: true, framing: 'full' }],
      },
    ],
    stories: [],
    tintPackages: [],
    homepage: {},
    profile: { phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9 },
  };

  // Publish both cars
  let res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: publishedSeed, baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);
  const rev1 = (await res.json()).revision;

  // Simulate Studio draft where Audi was ALREADY removed from draft (still live in published!) + unrelated draft note/car
  const studioDraftMissingAudi = structuredClone(publishedSeed);
  studioDraftMissingAudi.vehicles = [
    { ...structuredClone(publishedSeed.vehicles[1]), conditionNotes: 'Unrelated Studio M2 draft note' },
    {
      id: 'dummy-draft-only',
      stockId: 'DRF-777',
      make: 'Honda',
      brand: 'Honda',
      model: 'Civic Draft',
      year: 2024,
      price: 318000,
      priceRm: 318000,
      status: 'draft',
      coverPhotoId: 'photo-d',
      coverImageUrl: '/assets/uploads/dummy-draft-only.jpg',
      gallery: [{ id: 'photo-d', url: '/assets/uploads/dummy-draft-only.jpg', visible: true, framing: 'full' }],
    },
  ];
  res = await store.fetch(new Request(`${origin}/api/owner/content`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: studioDraftMissingAudi, baseRevision: rev1 }),
  }));
  assert.equal(res.status, 200);

  const elements = new Map();
  const makeEl = (id = '') => {
    const listeners = {};
    const classes = new Set();
    const el = {
      id,
      tagName: 'BUTTON',
      value: '',
      textContent: '',
      innerHTML: '',
      href: '',
      src: '',
      disabled: false,
      style: { setProperty() {}, removeProperty() {} },
      dataset: {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
        contains: (c) => classes.has(c),
      },
      addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
      dispatchEvent: async (e) => { for (const fn of listeners[e.type] || []) await fn(e); },
      click: async (extra = {}) => {
        const evt = { type: 'click', currentTarget: el, target: el, preventDefault() {}, stopPropagation() {}, ...extra };
        for (const fn of listeners.click || []) await fn(evt);
      },
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      closest: () => null,
      getBoundingClientRect: () => ({ width: 320, height: 240, left: 0, top: 0 }),
      getAttribute(k) { return this[k] ?? null; },
      setAttribute(k, v) { this[k] = v; },
      removeAttribute(k) { delete this[k]; },
      appendChild() {},
      removeChild() {},
      focus() {},
      scrollIntoView() {},
    };
    return el;
  };
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };

  let failRestoreOnce = false;
  const sandbox = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    URL,
    URLSearchParams,
    structuredClone,
    performance: { now: () => 0, getEntriesByName: () => [] },
    navigator: { clipboard: { writeText: async () => {} } },
    localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    location: { origin, pathname: '/', search: '', hash: '', href: `${origin}/` },
    history: { pushState() {}, replaceState() {} },
    document: {
      documentElement: makeEl('html'),
      body: makeEl('body'),
      getElementById: getEl,
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      addEventListener: () => {},
    },
    fetch: async (url, init = {}) => {
      const s = String(url);
      if (s === '/api/owner/content') {
        return store.fetch(new Request(`${origin}/api/owner/content`, { method: init.method || 'GET', headers: init.headers, body: init.body }));
      }
      if (s === '/api/owner/publish') {
        if (failRestoreOnce) {
          failRestoreOnce = false;
          return new Response(JSON.stringify({ error: 'Simulated restore failure' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        }
        return store.fetch(new Request(`${origin}/api/owner/publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: init.body }));
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: (fn) => fn(1000),
    IntersectionObserver: class { observe() {} disconnect() {} },
    Image: class { set src(v) { this._src = v; } },
    CMS_CONTENT_CURRENT: true,
    CMS_DATA: structuredClone(publishedSeed),
    lucide: { createIcons() {} },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  // 1. Delete Audi (which was live in published but missing from Studio draft!) -> MUST succeed without "Save the item before publishing."
  await getEl('adminInventoryList').click({
    target: { closest: (sel) => (sel === '[data-admin-delete]' ? { dataset: { adminDelete: 'drs-1796982744845' } } : null) },
  });
  await getEl('confirmDeleteCarBtn').click();

  assert.equal(getEl('deleteConfirmModal').classList.contains('open'), false, 'Delete must succeed even when listing was missing from Studio draft');
  assert.equal(getEl('heroCounter').textContent, '01 / 01', 'Audi must be removed from public homepage');
  assert.equal(getEl('toastUndoBtn').classList.contains('hidden'), false, 'Toast must expose Undo button after delete');
  assert.equal(getEl('adminDeletedSection').classList.contains('hidden'), false, 'Admin Deleted Listings section must appear');
  assert.equal(getEl('adminDeletedCount').textContent, '1');
  assert.ok(getEl('adminDeletedList').innerHTML.includes('data-admin-restore="drs-1796982744845"'), 'Admin Deleted list must include Undo/Restore button');

  // Verify direct listing page returns 404 while deleted
  const { default: worker } = await import('../../owner-worker.mjs');
  const prevRewriter = globalThis.HTMLRewriter;
  globalThis.HTMLRewriter = class { on() { return this; } transform(r) { return r; } };
  const workerEnv = {
    CONTENT_STORE: { idFromName: () => 'showroom', get: () => store },
    ASSETS: {
      fetch: async (req) => {
        const pathname = new URL(req.url).pathname;
        if (pathname === '/404') return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/html' } });
        return new Response('<html><head></head><main id="vehicleContent"></main></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
      },
    },
  };
  try {
  assert.equal((await worker.fetch(new Request(`${origin}/vehicle/drs-1796982744845/`), workerEnv)).status, 404);

  // 2. If Undo fails (500), it must show error and keep item in Deleted Listings
  failRestoreOnce = true;
  await getEl('toastUndoBtn').click();
  assert.ok(getEl('toastText').textContent.includes('Simulated restore failure'), 'Failed Undo must show server error');
  assert.equal(getEl('heroCounter').textContent, '01 / 01', 'Failed Undo must not falsely restore car');
  assert.equal(getEl('adminDeletedCount').textContent, '1', 'Failed Undo must keep listing in Deleted list for retry');

  // 3. Click Undo / Restore from Admin Deleted Listings -> restores listing everywhere & preserves unrelated drafts/photos
  await getEl('adminDeletedList').click({
    target: { closest: (sel) => (sel === '[data-admin-restore]' ? { dataset: { adminRestore: 'drs-1796982744845' } } : null) },
  });
  assert.ok(getEl('heroCounter').textContent.endsWith('/ 02') && getEl('vehicleGrid').innerHTML.includes('New Arrival'), 'Undo must restore Audi to homepage');
  assert.equal(getEl('adminDeletedSection').classList.contains('hidden'), true, 'Deleted Listings section must hide once empty');
  assert.equal((await worker.fetch(new Request(`${origin}/vehicle/drs-1796982744845/`), workerEnv)).status, 200, 'Direct listing page must return 200 after Undo');
  } finally { globalThis.HTMLRewriter = prevRewriter; }

  const draftAfterUndo = await store.read('draft');
  assert.equal(draftAfterUndo.document.vehicles.find((v) => v.id === 'dummy-m2-26815').conditionNotes, 'Unrelated Studio M2 draft note');
  assert.ok(draftAfterUndo.document.vehicles.some((v) => v.id === 'dummy-draft-only' && v.status === 'draft'));
  assert.equal(storage._map.has('media:/assets/uploads/dummy-audi.jpg'), true);

  // 4. Deleting an unsaved local "+ Add Car" draft works locally without server error and supports Undo
  await getEl('addCarBtn').click();
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true, 'Local Add Car opens the private editor');
  assert.ok(getEl('heroCounter').textContent.endsWith('/ 02'), 'An unsaved draft must not change the customer hero');
  await getEl('deleteCarBtn').click();
  await getEl('confirmDeleteCarBtn').click();
  assert.ok(getEl('heroCounter').textContent.endsWith('/ 02'), 'Unsaved local draft must be removed cleanly');
  assert.equal(getEl('toastUndoBtn').classList.contains('hidden'), false, 'Unsaved local draft removal must offer Undo');
  await getEl('toastUndoBtn').click();
  assert.ok(getEl('adminInventoryList').innerHTML.includes('Unsaved'), 'Undo restores the local draft in Website Admin');
  assert.ok(getEl('heroCounter').textContent.endsWith('/ 02'), 'Restoring a local draft cannot publish it or change the hero');
});


test('Website-only removal preserves Sold/Booked status across reload, omits FB notice when not in feed, and keeps FB feed + landing link live', async () => {
  const { ShowroomContent } = await import('../../content-store.mjs');
  const { classifyVehicleForStudio } = await import('../../public/studio-facebook.mjs');
  const storage = makeMemoryStorage();
  const origin = 'https://danny.stocklist.workers.dev';
  const baseDoc = {
    vehicles: [
      {
        id: 'dummy-booked-m2',
        stockId: 'DRS-BK-1',
        make: 'BMW',
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: 398000,
        priceRm: 398000,
        status: 'reserved',
        gallery: [{ id: 'p1', url: '/assets/uploads/dummy-m2.jpg', visible: true }],
        coverImageUrl: '/assets/uploads/dummy-m2.jpg',
      },
      {
        id: 'dummy-sold-porsche',
        stockId: 'DRS-SL-2',
        make: 'Porsche',
        brand: 'Porsche',
        model: '911 Carrera',
        year: 2023,
        price: 780000,
        priceRm: 780000,
        status: 'sold',
        gallery: [{ id: 'p2', url: '/assets/uploads/dummy-911.jpg', visible: true }],
        coverImageUrl: '/assets/uploads/dummy-911.jpg',
      },
      {
        id: 'dummy-enquire-car',
        stockId: 'DRS-NQ-3',
        make: 'Audi',
        brand: 'Audi',
        model: 'RS3',
        year: 2025,
        price: 0,
        priceRm: 0,
        status: 'available',
        gallery: [{ id: 'p3', url: '/assets/uploads/dummy-rs3.jpg', visible: true }],
        coverImageUrl: '/assets/uploads/dummy-rs3.jpg',
      },
    ],
    homepage: { showSoldVehicles: true },
    profile: { name: 'Danny', phone: '60125686528' },
    finance: { rate: 2.5, tenure: 9, downPayment: 10 },
    stories: [],
    tintPackages: [],
  };

  // Verify Studio classification into Ready / Needs fixes / Not in feed
  assert.equal(classifyVehicleForStudio(baseDoc.vehicles[0]).label, 'Ready');
  assert.equal(classifyVehicleForStudio(baseDoc.vehicles[1]).label, 'Not in feed');
  assert.equal(classifyVehicleForStudio(baseDoc.vehicles[2]).label, 'Needs fixes');

  const store = new ShowroomContent({ storage }, {
    ASSETS: { fetch: async () => new Response('ok', { status: 200 }) },
  });
  await store.write('published', { document: structuredClone(baseDoc), revision: 1, updatedAt: new Date().toISOString() });
  await store.write('draft', { document: structuredClone(baseDoc), revision: 1, updatedAt: new Date().toISOString(), pendingChanges: false });

  // 1. Remove Booked car (FB-eligible) from website via websiteHidden: true
  const r1 = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseRevision: 1, scope: { collection: 'vehicles', id: 'dummy-booked-m2', fields: ['websiteHidden'] }, patch: { websiteHidden: true } }),
  }));
  assert.equal(r1.status, 200);

  // 2. Remove Sold car (NOT in FB feed) from website via websiteHidden: true
  const r2 = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseRevision: 2, scope: { collection: 'vehicles', id: 'dummy-sold-porsche', fields: ['websiteHidden'] }, patch: { websiteHidden: true } }),
  }));
  assert.equal(r2.status, 200);

  // Verify both are hidden from public website list, while Booked car stays in FB feed & landing resolver
  const pubRes = await (await store.fetch(new Request(`${origin}/api/content/published?resolveHiddenVehicle=dummy-booked-m2`))).json();
  assert.equal(pubRes.document.vehicles.length, 1);
  assert.equal(pubRes.document.vehicles[0].id, 'dummy-enquire-car');
  assert.equal(pubRes.document.hiddenLandingVehicle?.id, 'dummy-booked-m2', 'FB-live hidden car must resolve on landing link');

  const soldLanding = await (await store.fetch(new Request(`${origin}/api/content/published?resolveHiddenVehicle=dummy-sold-porsche`))).json();
  assert.equal(soldLanding.document.hiddenLandingVehicle, undefined, 'Non-FB sold hidden car must not resolve as FB landing vehicle');

  const fbFeed = await (await store.fetch(new Request(`${origin}/api/facebook/catalog.json`))).json();
  assert.equal(fbFeed.items.length, 1);
  assert.equal(fbFeed.items[0].vehicle_id, 'DRS-BK-1', 'Booked car must remain in Facebook catalog feed after website-only removal');

  // 3. Simulate reload: restore both via websiteHidden: false -> status must remain reserved (Booked) and sold (Sold)
  const r3 = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseRevision: 3, scope: { collection: 'vehicles', id: 'dummy-booked-m2', fields: ['websiteHidden'] }, patch: { websiteHidden: false } }),
  }));
  assert.equal(r3.status, 200);
  const r4 = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseRevision: 4, scope: { collection: 'vehicles', id: 'dummy-sold-porsche', fields: ['websiteHidden'] }, patch: { websiteHidden: false } }),
  }));
  assert.equal(r4.status, 200);

  const pubRestored = await (await store.fetch(new Request(`${origin}/api/content/published`))).json();
  const restoredBooked = pubRestored.document.vehicles.find((v) => v.id === 'dummy-booked-m2');
  const restoredSold = pubRestored.document.vehicles.find((v) => v.id === 'dummy-sold-porsche');
  assert.equal(restoredBooked?.status, 'reserved', 'Restoring Booked car after reload must keep status reserved (Booked), not In Stock');
  assert.equal(restoredSold?.status, 'sold', 'Restoring Sold car after reload must keep status sold (Sold), not In Stock');
});

test('Batch 1: Save draft never publishes, Publish to website previews exact stock ID + field diff, stops on 409, and legacy archived restore asks for status', async () => {
  const storage = makeMemoryStorage();
  const env = { ASSETS: { async fetch() { return new Response('ok', { status: 200 }); } } };
  const store = new ShowroomContent({ storage }, env);
  const origin = 'https://danny.stocklist.workers.dev';

  const carA = {
    id: 'car-m2-26815',
    stockId: '26815',
    make: 'BMW',
    model: 'M2 Coupe',
    year: 2024,
    price: 388000,
    priceRm: 388000,
    status: 'available',
    coverPhotoId: 'p1',
    coverImageUrl: '/assets/uploads/m2-1.jpg',
    gallery: [
      { id: 'p1', url: '/assets/uploads/m2-1.jpg', visible: true, framing: 'full' },
      { id: 'p2', url: '/assets/uploads/m2-2.jpg', visible: true, framing: 'full' },
    ],
  };
  const carB = {
    id: 'car-draft-unrelated',
    stockId: '99100',
    make: 'Porsche',
    model: '911 Carrera',
    year: 2025,
    price: 788000,
    priceRm: 788000,
    status: 'draft',
    coverPhotoId: 'dp1',
    coverImageUrl: '/assets/uploads/p911.jpg',
    gallery: [{ id: 'dp1', url: '/assets/uploads/p911.jpg', visible: true, framing: 'full' }],
  };
  const legacyArchived = {
    id: 'car-legacy-archived',
    stockId: '77777',
    make: 'Mercedes-Benz',
    model: 'A45S',
    year: 2023,
    price: 318000,
    priceRm: 318000,
    status: 'archived',
    coverPhotoId: 'lp1',
    coverImageUrl: '/assets/uploads/a45s.jpg',
    gallery: [{ id: 'lp1', url: '/assets/uploads/a45s.jpg', visible: true, framing: 'full' }],
  };

  // Seed published with carA + legacyArchived, then add carB only in draft
  let res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([carA, legacyArchived]), baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);
  const r1 = await res.json();

  res = await store.fetch(new Request(`${origin}/api/owner/content`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([carA, carB, legacyArchived]), baseRevision: r1.revision }),
  }));
  assert.equal(res.status, 200);

  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const elements = new Map();
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => (force === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (force ? set.add(c) : set.delete(c))),
      contains: (c) => set.has(c),
    };
  };
  const getEl = (id) => {
    if (!elements.has(id)) {
      const listeners = {};
      const el = {
        id,
        value: '',
        checked: false,
        disabled: false,
        textContent: '',
        innerHTML: '',
        href: '',
        src: '',
        style: { setProperty() {}, removeProperty() {} },
        dataset: {},
        classList: makeClassList(),
        setAttribute(k, v) { this[k] = v; },
        getAttribute(k) { return this[k] ?? null; },
        addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
        async dispatchEvent(ev) {
          const event = { target: el, currentTarget: el, preventDefault() {}, stopPropagation() {}, ...ev };
          for (const fn of listeners[event.type] || []) await fn(event);
        },
        async click(extra = {}) { await this.dispatchEvent({ type: 'click', ...extra }); },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
        scrollIntoView() {},
        focus() {},
        reset() {},
        appendChild() {},
        removeChild() {},
        remove() {},
      };
      elements.set(id, el);
    }
    return elements.get(id);
  };

  let forceConflict = false;
  const fetchLog = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = String(url);
    const method = (opts.method || 'GET').toUpperCase();
    fetchLog.push({ url: u, method });
    if (u.startsWith('/api/owner/session')) {
      return { ok: true, status: 200, async json() { return { authenticated: true, owner: { username: 'danny' } }; } };
    }
    if (forceConflict && u.startsWith('/api/owner/publish') && method === 'POST') {
      return { ok: false, status: 409, async json() { return { error: 'A newer draft exists (revision 99). Reload before saving.', code: 'VERSION_CONFLICT' }; } };
    }
    const req = new Request(`${origin}${u.startsWith('/') ? u : '/' + u}`, {
      method,
      headers: opts.headers || {},
      body: opts.body,
    });
    const r = await store.fetch(req);
    const text = await r.text();
    return {
      ok: r.ok,
      status: r.status,
      async json() { return JSON.parse(text); },
      async text() { return text; },
    };
  };

  const initialPub = await (await store.fetch(new Request(`${origin}/api/content/published`))).json();
  const sandbox = {
    console, URL, URLSearchParams, Date, Math, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakMap, Promise, RegExp, Error,
    isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent, structuredClone,
    setTimeout: () => 1,
    clearTimeout() {},
    performance: { now: () => 1000 },
    requestAnimationFrame: (fn) => fn(999999),
    localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    navigator: { clipboard: { writeText: async () => {} }, sendBeacon: () => true },
    location: { origin, pathname: '/', search: '', hash: '', href: origin + '/', assign() {}, replace() {}, reload() {} },
    history: { replaceState() {}, pushState() {} },
    document: {
      documentElement: getEl('html'),
      body: getEl('body'),
      title: 'Danny Recon Select',
      getElementById: getEl,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => getEl('dyn-' + Math.random().toString(36).slice(2)),
      addEventListener() {},
      removeEventListener() {},
    },
    addEventListener() {},
    removeEventListener() {},
    scrollTo() {},
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    IntersectionObserver: class { observe() {} disconnect() {} },
    fetch: fetchImpl,
    CMS_CONTENT_CURRENT: true,
    CMS_DATA: { document: initialPub.document },
    lucide: { createIcons() {} },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setTimeout(r, 40));

  // 1. Edit cover photo on carA and click Save draft -> MUST NOT publish!
  await getEl('heroQuickEditBtn').click();
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true, `Drawer must open (loginOpen=${getEl('ownerLoginModal').classList.contains('open')}, hero=${getEl('heroTitle').textContent}, toast=${getEl('toastText').textContent})`);
  await getEl('ownerGalleryStrip').dispatchEvent({
    type: 'click',
    target: { closest: (sel) => (sel === '[data-select-gal-idx]' ? { dataset: { selectGalIdx: '1' } } : null) },
  });
  await getEl('ownerSetCoverBtn').click();
  const pubBeforeDraft = fetchLog.filter((c) => c.url.includes('/api/owner/publish')).length;
  await getEl('saveDraftBtn').click();
  const pubAfterDraft = fetchLog.filter((c) => c.url.includes('/api/owner/publish')).length;
  assert.equal(pubAfterDraft, pubBeforeDraft, 'Save draft must NEVER call /api/owner/publish');

  const pubAfterDraftRead = await store.read('published');
  assert.ok(pubAfterDraftRead.document.vehicles[0].coverImageUrl.endsWith('/m2-1.jpg'), 'Published cover must remain unchanged after Save draft');
  const draftAfterSave = await store.read('draft');
  assert.ok(draftAfterSave.document.vehicles[0].coverImageUrl.endsWith('/m2-2.jpg'), `Draft cover must be updated after Save draft (got ${draftAfterSave.document.vehicles[0].coverImageUrl}, log=${JSON.stringify(fetchLog)})`);
  assert.ok(draftAfterSave.document.vehicles.some((v) => v.id === 'car-draft-unrelated'), 'Unrelated draft car must survive Save draft');

  // 2. Click Publish to website -> diff preview shows exact stock ID and Cover changed / Price unchanged
  await getEl('doneEditBtn').click();
  assert.equal(getEl('publishConfirmModal').classList.contains('open'), true);
  assert.ok(getEl('publishConfirmCarInfo').textContent.includes('Stock #26815'), 'Publish modal must show exact stock ID');
  assert.ok(getEl('publishConfirmSummary').textContent.includes('Cover changed.'), `Publish summary must say Cover changed (got: ${getEl('publishConfirmSummary').textContent})`);
  assert.ok(getEl('publishConfirmSummary').textContent.includes('Price unchanged.'), 'Publish summary must say Price unchanged');
  assert.ok(getEl('publishConfirmSummary').textContent.includes('Only stock #26815 goes live.'), 'Publish summary must specify only stock #26815 goes live');

  // 3. Simulate 409 conflict on confirm -> shows conflict error and keeps published untouched
  forceConflict = true;
  await getEl('confirmPublishCarBtn').click();
  assert.equal(getEl('publishConfirmModal').classList.contains('open'), true, 'Publish modal must remain open on 409 conflict');
  assert.equal(getEl('publishConfirmError').classList.contains('hidden'), false, 'Conflict error must be shown');
  assert.ok(getEl('publishConfirmError').innerHTML.toLowerCase().includes('newer draft'), 'Conflict message must explain newer edit');
  assert.ok(getEl('publishConfirmError').innerHTML.includes('publishConflictReloadBtn'), 'Reload button must appear inside conflict notice on 409');

  // 4. Confirm publish cleanly -> only carA goes live; unrelated carB stays unpublished
  forceConflict = false;
  await getEl('confirmPublishCarBtn').click();
  assert.equal(getEl('publishConfirmModal').classList.contains('open'), false, 'Publish modal closes after success');
  const pubFinal = await store.read('published');
  assert.ok(pubFinal.document.vehicles.find((v) => v.id === 'car-m2-26815').coverImageUrl.endsWith('/m2-2.jpg'), 'Published cover must now be photo #2');
  assert.equal(pubFinal.document.vehicles.some((v) => v.id === 'car-draft-unrelated'), false, 'Unrelated draft car must NOT be published');

  // 5. Legacy archived record restore -> opens #restoreStatusModal instead of silently making it In Stock
  await getEl('adminDeletedList').click({
    target: { closest: (sel) => (sel === '[data-admin-restore]' ? { dataset: { adminRestore: 'car-legacy-archived' } } : null) },
  });
  assert.equal(getEl('restoreStatusModal').classList.contains('open'), true, 'Legacy archived record with unknown previous status must open status chooser modal');
  assert.ok(getEl('restoreStatusCarInfo').textContent.includes('Stock #77777'));
  // Choose 'reserved' (Booked)
  await getEl('restoreStatusModal').click({
    target: { closest: (sel) => (sel === '[data-restore-status-choice]' ? { dataset: { restoreStatusChoice: 'reserved' } } : null) },
  });
  assert.equal(getEl('restoreStatusModal').classList.contains('open'), false, 'Restore status modal closes after choosing status');
  const pubAfterLegacyRestore = await store.read('published');
  const restoredLegacy = pubAfterLegacyRestore.document.vehicles.find((v) => v.id === 'car-legacy-archived');
  assert.equal(restoredLegacy.status, 'reserved', 'Legacy archived car must restore with the chosen Booked (reserved) status, never silently In Stock');
});

test('Batch 2: Facebook Studio truthful feed + independent Website/Facebook channel removal (both directions + 404 when removed from both)', async () => {
  const { classifyVehicleForStudio } = await import('../../public/studio-facebook.mjs');
  const storage = makeMemoryStorage();
  const env = { ASSETS: { async fetch() { return new Response('ok', { status: 200 }); } } };
  const store = new ShowroomContent({ storage }, env);
  const origin = 'https://danny.stocklist.workers.dev';

  const dummyCarA = {
    id: 'dummy-fb-a',
    stockId: 'FBA01',
    make: 'BMW',
    model: 'M3 Touring',
    year: 2024,
    price: 548000,
    priceRm: 548000,
    status: 'available',
    coverPhotoId: 'pa1',
    coverImageUrl: '/assets/uploads/m3t.jpg',
    gallery: [{ id: 'pa1', url: '/assets/uploads/m3t.jpg', visible: true, framing: 'full' }],
  };
  const dummyCarB = {
    id: 'dummy-fb-b',
    stockId: 'FBB02',
    make: 'Porsche',
    model: 'Cayman GTS',
    year: 2023,
    price: 498000,
    priceRm: 498000,
    status: 'available',
    coverPhotoId: 'pb1',
    coverImageUrl: '/assets/uploads/cayman.jpg',
    gallery: [{ id: 'pb1', url: '/assets/uploads/cayman.jpg', visible: true, framing: 'full' }],
  };

  // Publish both cars live on both channels
  let res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: makeDoc([dummyCarA, dummyCarB]), baseRevision: 0 }),
  }));
  assert.equal(res.status, 200);
  let rev = (await res.json()).revision;

  // Direction 1: Remove dummyCarA from Website ONLY (websiteHidden: true)
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseRevision: rev,
      scope: { collection: 'vehicles', id: 'dummy-fb-a', fields: ['websiteHidden'] },
      patch: { websiteHidden: true },
    }),
  }));
  assert.equal(res.status, 200);
  rev = (await res.json()).revision;

  const pubAfterWebRemove = await (await store.fetch(new Request(`${origin}/api/content/published?resolveHiddenVehicle=dummy-fb-a`))).json();
  assert.equal(pubAfterWebRemove.document.vehicles.some((v) => v.id === 'dummy-fb-a'), false, 'Direction 1 Website: hidden car must be removed from public website list');
  assert.equal(pubAfterWebRemove.document.hiddenLandingVehicle?.id, 'dummy-fb-a', 'Direction 1 Ad-link: tracked link must still resolve exact car while in FB feed');
  const feedAfterWebRemove = await (await store.fetch(new Request(`${origin}/api/facebook/catalog.json`))).json();
  assert.equal(feedAfterWebRemove.items.some((i) => i.id === 'FBA01'), true, 'Direction 1 Feed: website removal must NOT remove Facebook feed row');

  // Direction 2: Remove dummyCarB from Facebook ONLY (facebookHidden: true)
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseRevision: rev,
      scope: { collection: 'vehicles', id: 'dummy-fb-b', fields: ['facebookHidden'] },
      patch: { facebookHidden: true },
    }),
  }));
  assert.equal(res.status, 200);
  rev = (await res.json()).revision;

  const pubAfterFbRemove = await (await store.fetch(new Request(`${origin}/api/content/published`))).json();
  assert.equal(pubAfterFbRemove.document.vehicles.some((v) => v.id === 'dummy-fb-b'), true, 'Direction 2 Website: Facebook removal must NOT change website visibility');
  const feedAfterFbRemove = await (await store.fetch(new Request(`${origin}/api/facebook/catalog.json`))).json();
  assert.equal(feedAfterFbRemove.items.some((i) => i.id === 'FBB02'), false, 'Direction 2 Feed: Facebook removal must exclude car from catalog JSON');
  const csvAfterFbRemove = await (await store.fetch(new Request(`${origin}/api/facebook/catalog.csv`))).text();
  assert.equal(csvAfterFbRemove.includes('FBB02'), false, 'Direction 2 Feed CSV: Facebook removal must exclude car from catalog CSV');

  // Direction 3: Remove dummyCarA from Facebook too (now removed from BOTH channels) -> direct link no longer resolves (404)
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseRevision: rev,
      scope: { collection: 'vehicles', id: 'dummy-fb-a', fields: ['facebookHidden'] },
      patch: { facebookHidden: true },
    }),
  }));
  assert.equal(res.status, 200);
  rev = (await res.json()).revision;

  const pubBothRemoved = await (await store.fetch(new Request(`${origin}/api/content/published?resolveHiddenVehicle=dummy-fb-a`))).json();
  assert.equal(pubBothRemoved.document.vehicles.some((v) => v.id === 'dummy-fb-a'), false, 'Both removed Website: car absent from website');
  assert.equal(pubBothRemoved.document.hiddenLandingVehicle, undefined, 'Both removed Ad-link: hiddenLandingVehicle must NOT resolve so direct page returns 404');
  const feedBothRemoved = await (await store.fetch(new Request(`${origin}/api/facebook/catalog.json`))).json();
  assert.equal(feedBothRemoved.items.length, 0, 'Both removed Feed: 0 vehicles in published feed');

  // Re-add dummyCarB to Facebook -> back in feed, website still live
  res = await store.fetch(new Request(`${origin}/api/owner/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseRevision: rev,
      scope: { collection: 'vehicles', id: 'dummy-fb-b', fields: ['facebookHidden'] },
      patch: { facebookHidden: false },
    }),
  }));
  assert.equal(res.status, 200);
  const feedReAdded = await (await store.fetch(new Request(`${origin}/api/facebook/catalog.json`))).json();
  assert.equal(feedReAdded.items.some((i) => i.id === 'FBB02'), true, 'Re-adding to Facebook restores feed row');

  // Truthful Studio classifier checks
  const fbHiddenInfo = classifyVehicleForStudio({ ...dummyCarA, facebookHidden: true }, { publishedVehicle: { ...dummyCarA, facebookHidden: true }, inCatalogFeed: false });
  assert.equal(fbHiddenInfo.bucket, 'notinfeed');
  assert.equal(fbHiddenInfo.inCatalogFeed, false);
  assert.equal(fbHiddenInfo.facebookHidden, true);

  const draftModifiedInfo = classifyVehicleForStudio({ ...dummyCarB, price: 488000, priceRm: 488000 }, { publishedVehicle: dummyCarB, inCatalogFeed: true });
  assert.equal(draftModifiedInfo.inCatalogFeed, true);
  assert.equal(draftModifiedInfo.isDraftPreview, true, 'Draft price difference must be labeled Draft preview');
});

test('Batch 3: Phone buyer flow — 3-car Compare (Differences only/Show all, RM gaps, Not listed, shareable ?compare=), SSR WhatsApp with stock ID + listing link, PDF as doc, Back scroll restore, and image Retry', async () => {
  const { initialVehicleMarkup } = await import('../../public/vehicle-initial.mjs');
  const origin = 'https://danny.stocklist.workers.dev';

  // 1. SSR /vehicle/:id before JS loads: includes exact stock ID + listing link, Ask about this car, PDF as document link (not <img>), and no RM 0 for unknown price
  const ssrCar = {
    id: 'bmw-m2-26815',
    stockId: '26815',
    make: 'BMW',
    model: 'M2 Coupe',
    year: 2024,
    price: 388000,
    priceRm: 388000,
    status: 'available',
    mileage: '8,400 km',
    auctionGrade: '4.5',
    interiorGrade: 'A',
    location: 'Glenmarie',
    coverImageUrl: '/assets/uploads/m2-cover.jpg',
    gallery: [
      { id: 'p1', url: '/assets/uploads/m2-cover.jpg', visible: true },
      { id: 'pdf1', url: '/assets/uploads/m2-auction.pdf', visible: true, caption: 'Auction Sheet PDF' },
    ],
    auctionReport: { url: '/assets/uploads/m2-auction.pdf', name: 'Original Auction Report (PDF)' },
  };
  const ssrHtml = initialVehicleMarkup(ssrCar, { profile: { phone: '60125686528' }, finance: {} }, {
    pathname: '/vehicle/bmw-m2-26815',
    origin,
    listingUrl: `${origin}/vehicle/bmw-m2-26815?utm_source=facebook`,
  });
  assert.ok(ssrHtml.includes('Ask about this car'), 'SSR main action must be Ask about this car');
  const waMatch = ssrHtml.match(/class="button vehicle-primary-enquiry"[^>]*href="([^"]+)"/);
  assert.ok(waMatch, 'SSR must render primary WhatsApp link');
  const decodedWa = decodeURIComponent(waMatch[1].replaceAll('&amp;', '&'));
  assert.ok(decodedWa.includes('Stock #26815'), 'SSR WhatsApp link must include exact stock ID before JS loads');
  assert.ok(decodedWa.includes(`${origin}/vehicle/bmw-m2-26815?utm_source=facebook`), 'SSR WhatsApp link must include exact listing link before JS loads');
  assert.ok(ssrHtml.includes('data-pdf-document="true"'), 'SSR must render PDF as clickable document link');
  assert.ok(!ssrHtml.includes('<img') || !ssrHtml.match(/<img[^>]*m2-auction\.pdf/), 'SSR must NEVER render PDF inside <img>');
  assert.ok(ssrHtml.includes('galleryImgRetryBtn'), 'SSR gallery must include in-place Retry button');

  // Unpriced SSR car: Enquire, no RM 0, no loan calculator
  const unpricedSsr = initialVehicleMarkup({ ...ssrCar, price: 0, priceRm: 0, auctionGrade: '', location: '' }, { profile: { phone: '60125686528' }, finance: {} }, { pathname: '/vehicle/bmw-m2-26815', origin });
  assert.ok(unpricedSsr.includes('Enquire'), 'Unpriced SSR car must show Enquire');
  assert.ok(unpricedSsr.includes('Not listed'), 'Missing grade/showroom must render Not listed');
  assert.ok(!unpricedSsr.includes('RM 0'), 'Unpriced SSR car must never show RM 0');
  assert.ok(!unpricedSsr.includes('vehicleCalculator'), 'Unpriced SSR car must hide loan calculator');

  // 2. Homepage 3-car Compare (?compare= deep link, Differences only default + Show all, RM price gaps, Not listed, PDF doc, Back scroll restore)
  const scriptSrc = await fs.readFile(path.join(siteRoot, 'public/apple-showroom.js'), 'utf8');
  const car1 = {
    id: 'cmp-1', stockId: '05064', make: 'BMW', model: 'M2 Coupe', year: 2024,
    price: 376200, priceRm: 376200, status: 'available', mileage: '12,000 km',
    auctionGrade: '4.5', location: 'Glenmarie', highlights: ['Carbon Roof', 'Harman Kardon'],
    coverImageUrl: '/assets/uploads/c1.jpg',
    gallery: [
      { id: 'c1p1', url: '/assets/uploads/c1.jpg', visible: true },
      { id: 'c1pdf', url: '/assets/uploads/c1-report.pdf', visible: true },
    ],
    auctionReport: '/assets/uploads/c1-report.pdf',
  };
  const car2 = {
    id: 'cmp-2', stockId: '26815', make: 'BMW', model: 'M2 Coupe', year: 2024,
    price: 388000, priceRm: 388000, status: 'available', mileage: '8,400 km',
    auctionGrade: '5', location: 'Bukit Jelutong', highlights: ['Carbon Roof', 'Bucket Seats'],
    coverImageUrl: '/assets/uploads/c2.jpg',
    gallery: [{ id: 'c2p1', url: '/assets/uploads/c2.jpg', visible: true }],
  };
  const car3 = {
    id: 'cmp-3', stockId: '33019', make: 'Porsche', model: '911 Carrera', year: 2023,
    price: 0, priceRm: 0, status: 'available', mileage: '',
    auctionGrade: '', location: '', highlights: [],
    coverImageUrl: '/assets/uploads/c3.jpg',
    gallery: [{ id: 'c3p1', url: '/assets/uploads/c3.jpg', visible: true }],
  };
  const doc = makeDoc([car1, car2, car3]);

  const elements = new Map();
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => (force === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (force ? set.add(c) : set.delete(c))),
      contains: (c) => set.has(c),
    };
  };
  const getEl = (id) => {
    if (!elements.has(id)) {
      const listeners = {};
      const el = {
        id, value: '', checked: false, disabled: false, textContent: '', innerHTML: '', href: '', src: '',
        style: { setProperty() {}, removeProperty() {} }, dataset: {}, classList: makeClassList(),
        setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k] ?? null; }, removeAttribute(k) { delete this[k]; },
        addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
        async dispatchEvent(ev) {
          const event = { target: el, currentTarget: el, preventDefault() {}, stopPropagation() {}, ...ev };
          for (const fn of listeners[event.type] || []) await fn(event);
        },
        async click(extra = {}) { await this.dispatchEvent({ type: 'click', ...extra }); },
        querySelector: () => null, querySelectorAll: () => [], closest: () => null,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
        scrollIntoView() {}, focus() {}, reset() {}, appendChild() {}, removeChild() {}, remove() {},
      };
      elements.set(id, el);
    }
    return elements.get(id);
  };

  let lastScrollToY = null;
  let winListeners = {};
  const sandbox = {
    console, URL, URLSearchParams, Date, Math, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakMap, Promise, RegExp, Error,
    isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent, structuredClone,
    setTimeout: () => 1, clearTimeout() {}, performance: { now: () => 1000 }, requestAnimationFrame: (fn) => fn(999999),
    localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    navigator: { clipboard: { writeText: async () => {} }, sendBeacon: () => true },
    location: { origin, pathname: '/', search: '?compare=05064,26815,33019&utm_source=facebook', hash: '', href: `${origin}/?compare=05064,26815,33019&utm_source=facebook`, assign() {}, replace() {}, reload() {} },
    history: { replaceState() {}, pushState() {} },
    document: {
      documentElement: getEl('html'), body: getEl('body'), title: 'Danny Recon Select',
      getElementById: getEl, querySelector: () => null, querySelectorAll: () => [],
      createElement: () => getEl('dyn-' + Math.random().toString(36).slice(2)),
      addEventListener() {}, removeEventListener() {},
    },
    addEventListener(type, fn) { (winListeners[type] ||= []).push(fn); },
    removeEventListener() {},
    scrollY: 640,
    scrollTo(_x, y) { lastScrollToY = y; },
    innerWidth: 390, innerHeight: 844,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    IntersectionObserver: class { observe() {} disconnect() {} },
    Image: class { set src(v) { this._s = v; } },
    fetch: async (url) => {
      if (String(url).includes('/api/content/published')) return { ok: true, status: 200, async json() { return { document: doc }; } };
      return { ok: false, status: 401, async json() { return { error: 'Unauthorized' }; } };
    },
    CMS_CONTENT_CURRENT: true,
    CMS_DATA: { document: doc },
    lucide: { createIcons() {} },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptSrc, sandbox);
  await new Promise((r) => setTimeout(r, 40));

  // ?compare=05064,26815,33019 automatically opens Compare modal with all 3 cars!
  assert.equal(getEl('compareModal').classList.contains('open'), true, '?compare= shortlist URL must open Compare modal without an account');
  const cmpHtml = getEl('compareBody').innerHTML;
  assert.ok(cmpHtml.includes('Stock #05064') && cmpHtml.includes('Stock #26815') && cmpHtml.includes('Stock #33019'), 'Compare must show all 3 stock IDs');
  assert.ok(cmpHtml.includes('Lowest') && cmpHtml.includes('+RM 11,800'), 'Compare must show actual RM price gaps');
  assert.ok(cmpHtml.includes('Not listed'), 'Compare must show Not listed for missing specs');
  assert.ok(cmpHtml.includes('Verified Options'), 'Compare must show Verified Options row');
  assert.ok(cmpHtml.includes('Differences only') && cmpHtml.includes('Show all'), 'Compare must have Differences only and Show all toggle');
  assert.ok(cmpHtml.includes('Share shortlist'), 'Compare must have Share shortlist button');
  assert.ok(!cmpHtml.includes('data-compare-row="status"'), 'Default Differences only mode must hide identical Status row');

  // Click Show all -> identical Status row appears
  await getEl('compareBody').click({
    target: { closest: (sel) => (sel === '[data-compare-mode]' ? { dataset: { compareMode: 'all' } } : null) },
  });
  assert.ok(getEl('compareBody').innerHTML.includes('data-compare-row="status"'), 'Show all must reveal matching rows like Status');

  // Close compare, open car1 detail modal at scrollY=640, verify PDF rendered as document link (not <img>), and Back restores scrollY=640
  getEl('compareModal').classList.remove('open');
  await getEl('heroInspectBtn').click();
  assert.equal(getEl('detailModal').classList.contains('open'), true);
  assert.ok(getEl('detailDocumentsWrap').innerHTML.includes('c1-report.pdf'), 'PDF auction report must render in documents wrap');
  assert.ok(getEl('detailDocumentsWrap').innerHTML.includes('data-pdf-document="true"'), 'PDF link must be marked as document');
  assert.ok(!getEl('detailGalleryThumbs').innerHTML.includes('c1-report.pdf'), 'PDF must NOT appear as photo thumbnail');

  // Trigger popstate (Back button) -> restores scrollY = 640
  for (const fn of winListeners.popstate || []) await fn({});
  assert.equal(getEl('detailModal').classList.contains('open'), false, 'Back must close detail modal');
  assert.equal(lastScrollToY, 640, 'Back must restore buyer scroll position');
});

test('Workbench public snapshot removes hidden auction reports and their gallery copies without touching owner data', async () => {
 const source = await fs.readFile(path.join(siteRoot,'public/workbench.mjs'),'utf8');
 const impl = source.slice(source.indexOf('function publicSnapshot('),source.indexOf('function download('));
 const run = vm.runInNewContext(impl+'\npublicSnapshot',{structuredClone,resolveCoverPhoto,sameMediaUrl,validReportUrl});
 const url='/assets/uploads/draft-only-auction.pdf';
 const vehicle={id:'vehicle',status:'available',gallery:[{url:'/assets/cover.jpg'},{url:'https://example.com'+url,visible:true}],auctionReport:{url,name:'Confidential report',visible:false}};
 const out=run(makeDoc([vehicle]));
 assert.doesNotMatch(JSON.stringify(out),/draft-only-auction|Confidential report/);
 assert.equal(out.vehicles[0].coverImageUrl,'/assets/cover.jpg');
 assert.equal(vehicle.auctionReport.visible,false);
 const pub=run(makeDoc([{...vehicle,auctionReport:{url,name:'Public report',visible:true,internal:'omit this'}}]));
 assert.equal(pub.vehicles[0].auctionReport.url,url);
 assert.doesNotMatch(JSON.stringify(pub),/omit this/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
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

test('GitHub Pages redirect script parses and preserves car path, query, and campaign tags', async () => {
  for (const file of ['dist-pages/index.html', 'dist-pages/404.html']) {
    const html = await fs.readFile(path.join(siteRoot, file), 'utf8');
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
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true);
  getEl('editPrice').value = '339800';
  await getEl('editPrice').dispatchEvent({ type: 'input' });

  const publishCountBefore = fetchCalls.filter((c) => c.url === '/api/owner/publish').length;
  await getEl('doneEditBtn').click();

  const publishCalls = fetchCalls.filter((c) => c.url === '/api/owner/publish');
  assert.equal(publishCalls.length, publishCountBefore + 1);
  const savedPayload = publishCalls[publishCalls.length - 1].body;

  assert.deepEqual(savedPayload.scope, { collection: 'vehicles', id: 'bmw-525li-01507', fields: ['price', 'priceRm'] });
  const savedCar = savedPayload.document.vehicles[0];
  assert.equal(savedCar.priceRm, 339800);
  assert.equal(savedCar.description, 'Untouched backend description');
  assert.deepEqual(savedCar.auctionReport, {
    url: '/assets/uploads/525li-report.pdf',
    name: '525Li-Grade-4.5.pdf',
    type: 'application/pdf',
  }, 'PDF metadata on auctionReport must be preserved');
  assert.equal(savedCar.gallery.length, 2, 'Hidden photo must not be dropped');
  assert.equal(savedCar.gallery[0].id, 'orig-visible-id-1', 'Visible photo ID must be preserved');
  assert.equal(savedCar.gallery[0].framing, 'full', 'Visible photo framing must be preserved');
  assert.deepEqual(savedCar.gallery[1], {
    id: 'orig-hidden-id-2',
    url: '/assets/uploads/hidden-2.jpg',
    category: 'Interior',
    label: 'Hidden Shot',
    visible: false,
    framing: 'crop',
    focalX: 22,
    focalY: 78,
    focalZoom: 118,
  }, 'Hidden photo and its framing settings must be preserved');
  assert.equal(getEl('ownerDrawer').classList.contains('open'), false, 'Drawer should close after successful save');

  // 3. Simulate two-tab 409 conflict: open drawer, edit focalX (triggers gallery serialization too), click Save
  publishMode = 'conflict';
  await getEl('heroQuickEditBtn').click();
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true);
  getEl('editFocalX').value = '62';
  await getEl('editFocalX').dispatchEvent({ type: 'input' });

  const contentCallsBefore409 = fetchCalls.filter((c) => c.url === '/api/owner/content').length;
  const publishCallsBefore409 = fetchCalls.filter((c) => c.url === '/api/owner/publish').length;

  await getEl('doneEditBtn').click();

  const contentCallsAfter409 = fetchCalls.filter((c) => c.url === '/api/owner/content').length;
  const publishCallsAfter409 = fetchCalls.filter((c) => c.url === '/api/owner/publish').length;

  assert.equal(publishCallsAfter409, publishCallsBefore409 + 1, 'Must NOT retry /api/owner/publish on 409');
  assert.equal(contentCallsAfter409, contentCallsBefore409, 'Must NOT refetch /api/owner/content on 409');
  assert.equal(getEl('ownerDrawer').classList.contains('open'), true, 'Drawer must stay open on 409 conflict');
  assert.ok(getEl('toastText').textContent.toLowerCase().includes('newer draft'), 'Conflict toast must be shown');

  // Verify that even when gallery was serialized on focal edit, hidden photo + IDs + framing + PDF metadata stayed intact!
  const conflictPayload = fetchCalls.filter((c) => c.url === '/api/owner/publish').at(-1).body;
  const conflictCar = conflictPayload.document.vehicles[0];
  assert.equal(conflictCar.gallery.length, 2);
  assert.equal(conflictCar.gallery[0].id, 'orig-visible-id-1');
  assert.equal(conflictCar.gallery[0].framing, 'full');
  assert.equal(conflictCar.gallery[0].focalX, 62);
  assert.equal(conflictCar.gallery[1].id, 'orig-hidden-id-2');
  assert.equal(conflictCar.gallery[1].visible, false);
  assert.equal(conflictCar.gallery[1].framing, 'crop');
  assert.deepEqual(conflictCar.auctionReport, dummyVehicle.auctionReport);
});

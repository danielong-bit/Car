import test from 'node:test';
import assert from 'node:assert/strict';
import { ShowroomContent } from '../../content-store.mjs';

function fixture() {
  const entries = new Map();
  const storage = {
    get: async k => structuredClone(entries.get(k)),
    put: async (k, v) => entries.set(k, structuredClone(v)),
    delete: async k => entries.delete(k),
    transaction: fn => fn(storage),
  };
  const store = new ShowroomContent({ storage }, {});
  const call = (route, data) => store.fetch(new Request('https://fixture.invalid/api/' + route,
    data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}));
  const publish = (baseRevision, patch, extras = {}) => call('owner/publish', {
    baseRevision, scope: { section: 'facebookSettings' }, patch, ...extras,
  });
  const read = async () => (await call('owner/content')).json();
  const live = {
    vehicles: [{ id: 'a', stockId: '00012', make: 'BMW', model: 'M2', year: 2023,
      status: 'available', priceRm: 340000, mileageKm: 20000, gallery: [{ id: 'front', url: '/a.webp' }] }],
    profile: { name: 'Test', phone: '60100000000', facebookPixelId: '12121212', facebookPageId: 'old.page' },
    finance: { defaultRatePct: 2.5 }, homepage: { showSoldVehicles: false, brandFilterMode: 'auto' },
    stories: [], tintPackages: [], articles: [],
  };
  return { store, call, publish, read, live };
}

test('Studio publishes only the two Facebook settings; pending stock, contact, finance and visibility remain independent', async () => {
  const { store, call, publish, read, live } = fixture();
  const draft = structuredClone(live);
  draft.profile.phone = '60122222222';
  draft.profile.intro = 'Private draft';
  draft.finance.defaultRatePct = 9;
  draft.homepage.showSoldVehicles = true;
  draft.homepage.brandFilterMode = 'manual';
  draft.vehicles[0].priceRm = 350000;
  draft.vehicles[0].gallery.push({ id: 'back', url: '/assets/uploads/draft.webp' });
  draft.vehicles.push({ id: 'b', stockId: '00013', status: 'draft' });
  assert.equal((await call('owner/publish', { baseRevision: 0, document: live })).status, 200);
  assert.equal((await call('owner/content', { baseRevision: 1, document: draft })).status, 200);
  const feed = async () => (await (await call('facebook/catalog.json')).json()).items;
  const previousFeed = await feed();
  assert.equal(previousFeed.length, 1);
  const changes = { facebookPixelId: '123456789012345678901234', facebookPageId: 'test.page-01' };
  const response = await publish(2, changes);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.published, true);
  assert.equal(result.pendingChanges, true);
  const current = await read();
  assert.equal(current.draft.revision, 3);
  assert.equal(current.published.revision, 3);
  assert.deepEqual(current.published.document, { ...live, profile: { ...live.profile, ...changes } });
  assert.deepEqual(current.draft.document, { ...draft, profile: { ...draft.profile, ...changes } });
  assert.deepEqual((await store.read('previous')).document, live);
  assert.deepEqual(await feed(), previousFeed);
  assert.deepEqual(await store.storage.get('public-media'), []);
  assert.equal((await publish(2, { facebookPageId: 'stale' })).status, 409);
  assert.deepEqual(await read(), current);
});

test('Clearing one Facebook field preserves the other field and a draft-only car', async () => {
  const { call, publish, read, live } = fixture();
  const draft = structuredClone(live);
  draft.vehicles.push({ id: 'new', stockId: '00014', status: 'draft' });
  await call('owner/publish', { baseRevision: 0, document: live });
  await call('owner/content', { baseRevision: 1, document: draft });
  const response = await publish(2, { facebookPixelId: '' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).pendingChanges, true, 'draft-only stock is still pending');
  const current = await read();
  assert.deepEqual(current.published.document, { ...live, profile: { ...live.profile, facebookPixelId: '' } });
  assert.deepEqual(current.draft.document, { ...draft, profile: { ...draft.profile, facebookPixelId: '' } });
});

test('Facebook settings refuse mixed scopes, whole drafts, unrelated fields and invalid IDs without changing either snapshot', async () => {
  const { call, publish, read, live } = fixture();
  await call('owner/publish', { baseRevision: 0, document: live });
  const before = await read();
  const pixel = { facebookPixelId: '12345678' };
  for (const [patch, extras] of [
    [null], [{}], [[]], [{ phone: '60122222222', ...pixel }], [{ facebookPixelId: 12345678 }],
    [{ facebookPixelId: '123' }], [{ facebookPageId: 'a b' }], [{ facebookPageId: false }],
    [pixel, { document: live }], [pixel, { item: live.vehicles[0] }],
    [pixel, { scope: { section: 'facebookSettings', collection: 'vehicles', id: 'a', fields: ['priceRm'] } }],
  ]) {
    assert.equal((await publish(1, patch, extras)).status, 400);
    assert.deepEqual(await read(), before);
  }
});

test('Studio cannot create the first published website from a draft or a fallback snapshot', async () => {
  const { call, publish, read, live } = fixture();
  await call('owner/content', { baseRevision: 0, document: live });
  const before = await read();
  const res = await publish(1, { facebookPageId: 'test.page' });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /Website Admin/);
  assert.deepEqual(await read(), before);
  assert.equal(before.published, null);
});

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
  assert.equal(await store.read('previous'), null, 'Studio must not create a website rollback point');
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

test('Website undo restores its previous price, not newer Facebook settings or catalog visibility', async () => {
  const { store, call, publish, read, live } = fixture();
  const saveField = (revision, key, value) => call('owner/publish', {
    baseRevision: revision, scope: { collection: 'vehicles', id: 'a', fields: [key] }, patch: { [key]: value },
  });
  assert.equal((await call('owner/publish', { baseRevision: 0, document: live })).status, 200);
  assert.equal((await saveField(1, 'priceRm', 349000)).status, 200);
  const websiteUndo = await store.read('previous');
  assert.equal(websiteUndo.document.vehicles[0].priceRm, 340000);
  assert.equal((await publish(2, { facebookPageId: 'new.page', facebookPixelId: '' })).status, 200);
  assert.equal((await saveField(3, 'facebookHidden', true)).status, 200);
  assert.deepEqual(await store.read('previous'), websiteUndo, 'Neither Studio action spends the website undo slot');
  const rollback = await call('owner/rollback', { baseRevision: 4 });
  assert.equal(rollback.status, 200);
  const result = await read();
  assert.equal(result.published.document.vehicles[0].priceRm, 340000);
  assert.equal(result.published.document.vehicles[0].facebookHidden, true);
  assert.equal(result.published.document.profile.facebookPageId, 'new.page');
  assert.equal(result.published.document.profile.facebookPixelId, '');
  assert.equal(result.draft.document.vehicles[0].priceRm, 349000, 'Undo does not overwrite the current draft');
  assert.equal(result.draft.pendingChanges, true);
  assert.deepEqual((await (await call('facebook/catalog.json')).json()).items, []);
});

test('Website undo can read an older saved snapshot without restoring stale Facebook profile fields', async () => {
  const { store, call, read, live } = fixture();
  const newer = structuredClone(live);
  delete newer.profile.facebookPageId;
  newer.vehicles[0].facebookHidden = false;
  newer.vehicles[0].priceRm = 348000;
  const older = structuredClone(live);
  older.vehicles[0].facebookHidden = true;
  await store.write('published', { document: newer, revision: 2 });
  await store.write('draft', { document: newer, revision: 2 });
  await store.write('previous', { document: older, revision: 1 });
  assert.equal((await call('owner/rollback', { baseRevision: 1 })).status, 409);
  assert.equal((await call('owner/rollback', { baseRevision: 2 })).status, 200);
  const {published} = await read();
  assert.equal(published.document.vehicles[0].priceRm, 340000);
  assert.equal(published.document.vehicles[0].facebookHidden, false);
  assert.equal(Object.hasOwn(published.document.profile, 'facebookPageId'), false);
});

test('Price quick-publish still reports a genuinely draft-only car and owner notes as pending', async () => {
  for (const difference of ['draft vehicle', 'owner notes', 'key order', 'none']) {
    const { call, read, live } = fixture();
    assert.equal((await call('owner/publish', { baseRevision: 0, document: live })).status, 200);
    const draft = structuredClone(live);
    if(difference==='draft vehicle')draft.vehicles.push({id:'unlisted',stockId:'00024',status:'draft'});
    if(difference==='owner notes')draft.vehicles[0].internalCost = 150000;
    if(difference==='key order')draft.vehicles[0]=Object.fromEntries(Object.entries(draft.vehicles[0]).reverse());
    assert.equal((await call('owner/content', { baseRevision: 1, document: draft })).status, 200);
    const response = await call('owner/publish', { baseRevision: 2,
      scope: { collection: 'vehicles', id: 'a', fields: ['priceRm'] }, patch: { priceRm: 351000 } });
    assert.equal(response.status, 200);
    const pending = difference==='draft vehicle'||difference==='owner notes';
    assert.equal((await response.json()).pendingChanges, pending, difference);
    const {draft:saved, published} = await read();
    assert.equal(saved.document.vehicles.length, draft.vehicles.length);
    assert.equal(saved.document.vehicles[0].internalCost, draft.vehicles[0].internalCost);
    assert.equal(published.document.vehicles.length, 1);
    assert.equal(published.document.vehicles[0].internalCost, undefined);
    assert.equal(published.document.vehicles[0].priceRm, 351000);
    assert.equal(saved.pendingChanges, pending);
  }
});

test('Studio settings alone do not fabricate a website undo point', async () => {
  const { call, publish, read, live } = fixture();
  assert.equal((await call('owner/publish', {baseRevision:0,document:live})).status,200);
  assert.equal((await publish(1,{facebookPageId:'test.page'})).status,200);
  const before=await read();
  const rollback=await call('owner/rollback',{baseRevision:2});
  assert.equal(rollback.status,400);
  assert.match((await rollback.json()).error,/No previous website publication/);
  assert.deepEqual(await read(),before);
});

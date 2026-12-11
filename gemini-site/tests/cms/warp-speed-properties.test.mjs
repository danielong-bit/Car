import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeDocument, resolveCoverPhotoUrl, estimate } from '../../public/inventory-domain.mjs';
import { buildFacebookCatalogFeed, buildFacebookCatalogItem, buildVehicleOpenGraphMeta } from '../../public/facebook-catalog.mjs';
import { publicDocument } from '../../lib/cms/contracts.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const APP_JS = readFileSync(resolve(ROOT, 'public/apple-showroom.js'), 'utf8');
const WS_JS = readFileSync(resolve(ROOT, 'public/warp-speed-enhancements.js'), 'utf8');
const INDEX_HTML = readFileSync(resolve(ROOT, 'templates/index.html'), 'utf8');

function baseDoc(vehicles) {
  return normalizeDocument({
    vehicles,
    stories: [],
    homepage: {},
    profile: { name: 'Danny Ong', phone: '60125686528' },
    finance: { depositPct: 10, years: 9, interestRate: 2.5 },
    articles: [],
    tintPackages: [],
  });
}

test('Property 1: Missing or zero prices never produce RM0 loan estimates or fake pricing', () => {
  const missingPriceCases = [0, null, undefined, '', -500];
  for (const rawPrice of missingPriceCases) {
    const doc = baseDoc([
      {
        id: `DUMMY-P-${String(rawPrice)}`,
        brand: 'BMW',
        model: 'M2 Coupe',
        year: 2024,
        price: rawPrice,
        status: 'available',
        coverImageUrl: '/assets/uploads/m2.jpg',
        gallery: [{ id: 'p1', url: '/assets/uploads/m2.jpg', role: 'exterior' }],
        showroomId: 'mai-auto',
      },
    ]);
    const v = doc.vehicles[0];
    const est = estimate(v, doc.finance);
    assert.ok(!est || !est.monthly || est.monthly === 0, `Missing/zero price ${rawPrice} must not produce positive loan quote`);
    const og = buildVehicleOpenGraphMeta(v, doc, 'https://danny.stocklist.workers.dev');
    assert.ok(!/RM\s*0\b/i.test(og.description || ''), `OG description must not contain RM 0 for price=${rawPrice}`);
  }
});

test('Property 2: Chosen cover photo stays first across randomized gallery order and PDFs stay separated', () => {
  const cover = '/assets/uploads/chosen-cover.jpg';
  const extras = [
    { id: 'p-rear', url: '/assets/uploads/rear.jpg', role: 'exterior' },
    { id: 'p-int', url: '/assets/uploads/interior.jpg', role: 'interior' },
    { id: 'p-pdf', url: '/assets/uploads/auction-sheet.pdf', role: 'document' },
    { id: 'p-eng', url: '/assets/uploads/engine.jpg', role: 'engine' },
  ];
  for (let trial = 0; trial < 8; trial++) {
    const shuffled = [...extras].sort((a, b) => ((a.id.charCodeAt(2) + trial * 7) % 11) - ((b.id.charCodeAt(2) + trial * 7) % 11));
    const gallery = [shuffled[0], { id: 'p-cover', url: cover, role: 'exterior' }, ...shuffled.slice(1)];
    assert.equal(resolveCoverPhotoUrl(gallery, cover, 'p-cover'), cover, 'resolveCoverPhotoUrl must keep chosen cover');
    const doc = baseDoc([
      {
        id: `DUMMY-GAL-${trial}`,
        brand: 'Porsche',
        model: '911 Carrera',
        year: 2023,
        price: 780000,
        status: 'available',
        coverPhotoId: 'p-cover',
        coverImageUrl: cover,
        gallery,
      },
    ]);
    const pub = publicDocument(doc);
    assert.equal(pub.vehicles[0].coverImageUrl, cover, 'Public document must keep chosen cover');
    assert.equal(pub.vehicles[0].gallery[0].url, cover, 'Public gallery index 0 must be chosen cover');
  }
});

test('Property 3: Duplicate model names are disambiguated by exact stock ID in catalog & OG URLs', () => {
  const doc = baseDoc([
    { id: '26815', brand: 'BMW', model: 'M2 Coupe', year: 2024, price: 388000, status: 'available', coverImageUrl: '/assets/uploads/a.jpg', gallery: [{ id: 'a1', url: '/assets/uploads/a.jpg' }], mileageKm: 8500 },
    { id: '26816', brand: 'BMW', model: 'M2 Coupe', year: 2024, price: 398000, status: 'available', coverImageUrl: '/assets/uploads/b.jpg', gallery: [{ id: 'b1', url: '/assets/uploads/b.jpg' }], mileageKm: 4200 },
    { id: '26817', brand: 'BMW', model: 'M2 Coupe', year: 2024, price: 379000, status: 'available', coverImageUrl: '/assets/uploads/c.jpg', gallery: [{ id: 'c1', url: '/assets/uploads/c.jpg' }], mileageKm: 12000 },
  ]);
  const urls = new Set();
  for (const v of doc.vehicles) {
    const item = buildFacebookCatalogItem(v, 'https://danny.stocklist.workers.dev', doc.finance);
    assert.ok(item.url.includes(v.id), `Tracked link must include exact stock ID ${v.id}`);
    urls.add(item.url);
    const og = buildVehicleOpenGraphMeta(v, doc, 'https://danny.stocklist.workers.dev');
    assert.ok(og.canonicalUrl.includes(v.id), `OG URL must include exact stock ID ${v.id}`);
  }
  assert.equal(urls.size, 3, 'All three identical-model units must produce distinct stock-ID URLs');
});

test('Property 4: Stale edits (409) offer Compare changes and Reload without silent overwrite', () => {
  assert.match(WS_JS, /publishConflictCompareBtn/, '409 conflict handler must render Compare changes button');
  assert.match(APP_JS, /publishConflictReloadBtn/, '409 conflict handler must render Reload latest button');
  assert.match(WS_JS, /publishConflictDiffBox/, '409 conflict handler must render side-by-side diff box');
});

test('Property 5: Restore preserves Sold/Booked and prompts for legacy archived listings without prior status', () => {
  assert.match(INDEX_HTML, /id="restoreStatusModal"/, 'Legacy restore status picker modal must exist');
  assert.match(INDEX_HTML, /data-restore-status-choice="reserved"/, 'Booked restore choice must exist');
  assert.match(INDEX_HTML, /data-restore-status-choice="sold"/, 'Sold restore choice must exist');
  assert.match(APP_JS, /previousStatus/, 'Restore flow must read previousStatus before restoring');
});

test('Property 6: Website vs Facebook channel visibility remain strictly independent', () => {
  const doc = baseDoc([
    {
      id: 'DUMMY-WEB-OFF-FB-ON',
      brand: 'BMW',
      model: 'M2 Coupe',
      year: 2024,
      price: 388000,
      status: 'available',
      websiteHidden: true,
      facebookHidden: false,
      coverImageUrl: '/assets/uploads/m2.jpg',
      gallery: [{ id: 'g1', url: '/assets/uploads/m2.jpg' }],
      mileageKm: 9000,
      showroomId: 'mai-auto',
    },
    {
      id: 'DUMMY-WEB-ON-FB-OFF',
      brand: 'Porsche',
      model: 'Cayman',
      year: 2023,
      price: 420000,
      status: 'available',
      websiteVisible: true,
      facebookHidden: true,
      coverImageUrl: '/assets/uploads/cayman.jpg',
      gallery: [{ id: 'g2', url: '/assets/uploads/cayman.jpg' }],
      mileageKm: 11000,
      showroomId: 'mai-auto',
    },
  ]);
  const feed = buildFacebookCatalogFeed(doc, 'https://danny.stocklist.workers.dev');
  const feedIds = feed.items.map((x) => x.vehicle_id || x.id);
  assert.ok(feedIds.includes('DUMMY-WEB-OFF-FB-ON'), 'Website-removed car with facebookEligible=true must stay in Facebook feed');
  assert.ok(!feedIds.includes('DUMMY-WEB-ON-FB-OFF'), 'Facebook-removed car must be excluded from Facebook feed');
  const pub = publicDocument(doc);
  const pubIds = pub.vehicles.map((v) => v.id);
  assert.ok(!pubIds.includes('DUMMY-WEB-OFF-FB-ON'), 'Website-removed car must be hidden from public website');
  assert.ok(pubIds.includes('DUMMY-WEB-ON-FB-OFF'), 'Facebook-removed car must stay visible on public website');
});

test('Warp Speed UI contracts: Admin bar Facebook Studio, Single Estimate label, Plan my viewing, Same budget different car, 1-next preload', () => {
  assert.match(INDEX_HTML, /id="ownerFacebookStudioLink" href="\/studio\/"/);
  assert.match(INDEX_HTML, /id="detailPlanViewingBtn"/);
  assert.match(INDEX_HTML, /id="detailViewingPanel"/);
  assert.match(INDEX_HTML, /Same budget, different car/);
  assert.match(INDEX_HTML, />Estimate</);
  assert.match(WS_JS, /syncPlanViewing/);
  assert.match(WS_JS, /syncSameBudgetRail/);
});

test('Warp Speed property: vehicle gallery preloads strictly 1 next photo and respects saveData; unused legacy files stay deleted', () => {
  const galleryJs = readFileSync(new URL('../../public/vehicle-gallery.mjs', import.meta.url), 'utf8');

  assert.doesNotMatch(galleryJs, /for\(const offset of \[1,-1,2,-2\]\)/);
  assert.match(galleryJs, /wrapIndex\(selectedPosition\+1,filtered\.length\)/);
  assert.match(galleryJs, /navigator\.connection\.saveData/);

  for (const deadFile of ['contact-lanyard.mjs', 'mobile-filter-sheet.css', 'workbench-theme.css']) {
    assert.equal(
      existsSync(new URL(`../../public/${deadFile}`, import.meta.url)),
      false,
      `Unused legacy file should be removed: ${deadFile}`
    );
  }
});

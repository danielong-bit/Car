import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {transform} from 'esbuild';
import {JSDOM} from 'jsdom';
import {paymentEstimate} from '../../public/vehicle-tools.mjs';
import {publicContent} from '../../content-contracts.mjs';
import {buildFacebookCatalogFeed} from '../../public/facebook-catalog.mjs';
import {
  FB_COPY_LANGUAGES,
  FB_COPY_TONES,
  buildMetaAdsManagerPack,
  generateFacebookPost,
} from '../../public/facebook-post.mjs';
import {appendAttributionToMessage, getAttributionContext} from '../../public/visitor-stats.mjs';
import {createGalleryPhotoCache} from '../../public/vehicle-gallery.mjs';
import {initialVehicleMarkup} from '../../public/vehicle-initial.mjs';
import {
  buildEditorialAlbumPlan,
  choosePosterLayout,
  classifyPhotoAspect,
  pickBestCoverPhoto,
} from '../../public/photo-layout.mjs';
import {parseSpotlightBudget, searchSpotlightVehicles} from '../../public/spotlight-search.mjs';
import {
  POSTER_FORMATS,
  POSTER_THEMES,
  buildPosterPayload,
  wrapPosterText,
} from '../../public/facebook-poster.mjs';
import {jpjComplianceForVlt, renderServiceCare} from '../../public/service-care.mjs';
import {renderBuyingTools} from '../../public/buying-tools.mjs';
import {optimizedPhotoMeta, optimizedPhotos} from '../../public/optimized-photos.mjs';
import {clampCropState, openInteractiveCropper} from '../../public/photo-framing.mjs';

test('invariant: finance monthly payments obey monotonicity and principal conservation across grid', () => {
  const prices = [85000, 188000, 328000, 560000];
  const downs = [0, 10, 20, 30, 50];
  const tenures = [5, 7, 9];
  const rates = [0, 2.5, 3.2];
  const methods = ['reducing', 'flat'];

  let checked = 0;
  for (const price of prices) {
    for (const method of methods) {
      for (const rate of rates) {
        for (const tenure of tenures) {
          let prevMonthly = Infinity;
          for (const down of downs) {
            const res = paymentEstimate(price, down, tenure, rate, method);
            checked++;
            assert.equal(res.deposit + res.principal, price, 'deposit + principal must equal cash price');
            assert.ok(Number.isFinite(res.monthly) && res.monthly >= 0, 'monthly payment must be finite non-negative');
            assert.ok(res.monthly <= prevMonthly + 1e-9, 'higher down payment must never increase monthly payment');
            prevMonthly = res.monthly;
            if (rate === 0 && res.principal > 0) {
              assert.ok(Math.abs(res.monthly * tenure * 12 - res.principal) < 1e-6, 'zero rate must conserve principal');
            }
          }
        }
        // Longer tenure must reduce monthly payment for positive principal
        const shortTerm = paymentEstimate(price, 10, 5, rate, method);
        const longTerm = paymentEstimate(price, 10, 9, rate, method);
        assert.ok(longTerm.monthly < shortTerm.monthly, '9-year monthly must be lower than 5-year monthly');
      }
    }
  }
  assert.ok(checked >= 180);
});

test('invariant: zero-fabrication and draft isolation across vehicle states', () => {
  const doc = {
    profile: {name: 'Danny Ong', phone: '12025550123', privateNote: 'example-fixture-omit-from-public'},
    finance: {rate: 3.0, tenure: 7, downPayment: 10, method: 'reducing'},
    stories: [
      {id: 'pub-approved', title: 'Approved handover', published: true, consent: 'approved', image: '/assets/story.webp'},
      {id: 'pending-story', title: 'Pending handover', published: true, consent: 'pending', customerPhone: '12025550124'},
    ],
    vehicles: [
      {
        id: 'draft-1',
        stockId: 'DRF-1',
        make: 'Porsche',
        model: '911',
        status: 'draft',
        priceRm: 880000,
        internalCost: 750000,
        gallery: [{id: 'g1', url: '/assets/car.webp', visible: true}],
      },
      {
        id: 'arch-1',
        stockId: 'ARC-1',
        make: 'BMW',
        model: 'M3',
        status: 'archived',
        priceRm: 450000,
        gallery: [{id: 'g2', url: '/assets/car.webp', visible: true}],
      },
      {
        id: 'no-price-car',
        stockId: 'NP-1',
        make: 'Toyota',
        model: 'Alphard',
        year: 2023,
        status: 'available',
        priceRm: null,
        auctionGrade: '',
        interiorGrade: '',
        conditionExample: false,
        gallery: [{id: 'g3', url: '/assets/car.webp', visible: true}],
      },
    ],
  };

  const pub = publicContent(doc);
  assert.equal(pub.vehicles.length, 1);
  assert.equal(pub.vehicles[0].id, 'no-price-car');
  assert.equal(pub.profile.privateNote, undefined);
  assert.equal(pub.stories.length, 1);

  const feed = buildFacebookCatalogFeed(doc, 'https://danny.stocklist.workers.dev');
  assert.equal(feed.count, 0, 'drafts, archived, and unpriced cars must never enter Meta catalog export');

  const html = initialVehicleMarkup(doc.vehicles[2], pub, {base: '/', pathname: '/vehicle/no-price-car/'});
  assert.match(html, /Enquire/);
  assert.doesNotMatch(html, /RM 0\b/);
  assert.doesNotMatch(html, /4\.5\/B/);
  assert.match(html, /danny-trust-strip/);
});

test('invariant: attribution appends cleanly, is idempotent, and never leaks undefined/null', () => {
  const emptyCtx = getAttributionContext('', '/');
  assert.equal(appendAttributionToMessage('Hi Danny', emptyCtx), 'Hi Danny');

  const fbCtx = getAttributionContext('?vehicle=audi-s5&utm_source=facebook&utm_campaign=fb_reels_ad', '/');
  assert.equal(fbCtx.utmSource, 'facebook');
  assert.equal(fbCtx.utmCampaign, 'fb_reels_ad');

  const once = appendAttributionToMessage('Hi Danny, interested in Audi S5', fbCtx);
  assert.match(once, /\n\[Ref: facebook · fb_reels_ad\]$/);
  const twice = appendAttributionToMessage(once, fbCtx);
  assert.equal(twice, once, 'attribution must never be appended twice');
  assert.doesNotMatch(once, /undefined|null/);

  const fbclidOnly = getAttributionContext('?fbclid=IwAR12345', '/');
  assert.equal(fbclidOnly.utmSource, 'facebook');
  assert.match(appendAttributionToMessage('Hello', fbclidOnly), /\[Ref: facebook\]$/);
});

test('invariant: editorial Facebook tone across all 4 languages never fabricates missing fields', () => {
  assert.equal(FB_COPY_LANGUAGES.length, 4);
  assert.ok(FB_COPY_TONES.some(t => t.id === 'editorial'));

  const minimalCar = {
    id: 'minimal-1',
    stockId: 'MIN-1',
    make: 'Lexus',
    model: 'RX350',
    status: 'available',
    priceRm: null,
    mileageKm: null,
    auctionGrade: '',
    interiorGrade: '',
  };

  for (const lang of FB_COPY_LANGUAGES) {
    const copy = generateFacebookPost(minimalCar, {name: 'Danny Ong', phone: '12025550123'}, 'https://danny.stocklist.workers.dev', {
      lang: lang.id,
      tone: 'editorial',
      includeMonthly: true,
    });
    assert.match(copy, /Lexus RX350/);
    assert.doesNotMatch(copy, /undefined|null|RM 0|Grade|km/i);
  }

  const fullCar = {...minimalCar, year: 2024, priceRm: 368000, mileageKm: 11200, auctionGrade: '4.5', interiorGrade: 'A'};
  const pack = buildMetaAdsManagerPack(fullCar, {name: 'Danny Ong', phone: '12025550123'}, 'https://danny.stocklist.workers.dev', {
    campaign: 'fb_feed_ad',
    tone: 'editorial',
    lang: 'en',
  });
  assert.match(pack.formattedPack, /Headline:/);
  assert.match(pack.formattedPack, /Destination URL: https:\/\/danny\.stocklist\.workers\.dev\/\?vehicle=minimal-1/);
  assert.match(pack.formattedPack, /Click-to-WhatsApp URL: https:\/\/wa\.me\/12025550123/);
});

test('invariant: gallery photo cache respects LRU maxEntries bound and evicts errors', async () => {
  const cache = createGalleryPhotoCache(
    async p => p,
    () => ({decoding: '', fetchPriority: '', src: '', async decode() { if (this.src.includes('bad')) throw new Error('decode failed'); }}),
    {maxEntries: 3},
  );
  await cache.load('/a.webp');
  await cache.load('/b.webp');
  await cache.load('/c.webp');
  assert.equal(cache.size, 3);
  await cache.load('/d.webp');
  assert.equal(cache.size, 3, 'cache must remain bounded at maxEntries');
  await assert.rejects(() => cache.load('/bad.webp'));
  assert.equal(cache.size, 2, 'failed loads must still be evicted');
});

test('invariant: active showroom and detail templates keep critical assets, touch targets and correct origins', () => {
  for (const tpl of ['cms-vehicle.html', 'audi.html', 'services.html', 'tools.html']) {
    const html = readFileSync(new URL(`../../templates/${tpl}`, import.meta.url), 'utf8');
    assert.match(html, /apple-craft\.css/, `${tpl} must link apple-craft.css`);
    assert.match(html, /rel="preconnect" href="https:\/\/wa\.me"/, `${tpl} must preconnect WhatsApp`);
  }
  const indexTpl = readFileSync(new URL('../../templates/index.html', import.meta.url), 'utf8');
  assert.match(indexTpl, /href="\/apple-showroom\.css/);
  assert.match(indexTpl, /src="\/apple-showroom\.js/);
  for (const id of ['heroStageWrap', 'heroTitle', 'heroSwitcherDock', 'heroInspectBtn', 'liveStockPill', 'searchInput', 'vehicleGrid']) {
    assert.ok(indexTpl.includes(`id="${id}"`), `missing showroom hook: ${id}`);
  }
  // WhatsApp only opens on demand on the homepage; check the actual destination and tab safety.
  assert.match(indexTpl, /id="heroWhatsappLink"[^>]*href="https:\/\/wa\.me\/\d+"[^>]*target="_blank"[^>]*rel="noopener"/);
  assert.match(indexTpl, /id="heroImage"[^>]*fetchpriority="high"/);
  assert.match(indexTpl, /id="dannyPortraitImg"[^>]*loading="lazy"/);
  const homeCss = readFileSync(new URL('../../public/apple-showroom.css', import.meta.url), 'utf8');
  assert.match(homeCss, /\.tap-target\s*\{[^}]*min-height:\s*44px[^}]*min-width:\s*44px/);
  assert.match(homeCss, /\.showroom-primary[^{]*\{[^}]*min-height:\s*44px/);
  assert.match(homeCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(homeCss, /content-visibility:\s*auto/);
  const appleCss = readFileSync(new URL('../../public/apple-craft.css', import.meta.url), 'utf8');
  assert.match(appleCss, /min-height:\s*44px/);
  assert.match(appleCss, /html body #inventory #viewToggle button/);
  assert.match(appleCss, /html:not\(\[data-theme=dark\]\) body #inventory #viewToggle button\[aria-pressed=true\]/);
  assert.match(appleCss, /#vehicleDetailModal \.vehicle-reading-column[\s\S]*?position:\s*sticky/);
  assert.match(appleCss, /html\[data-theme=dark\] body \.mountain-hero \.actions \.showroom-browse[\s\S]*?#f4f5f7/i);
  assert.match(appleCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(appleCss, /content-visibility:\s*auto/);

  if (existsSync(new URL('../../dist-pages/index.html', import.meta.url))) {
    const builtPagesIdx = readFileSync(new URL('../../dist-pages/index.html', import.meta.url), 'utf8');
    // GitHub Pages ships a redirect, not the full storefront bundle.
    assert.match(builtPagesIdx, /location\.replace\(/);
    assert.match(builtPagesIdx, /rel="canonical" href="https:\/\/danny\.stocklist\.workers\.dev\/"/);
  }
  if (existsSync(new URL('../../dist-cloudflare/index.html', import.meta.url))) {
    const builtCfIdx = readFileSync(new URL('../../dist-cloudflare/index.html', import.meta.url), 'utf8');
    assert.doesNotMatch(builtCfIdx, /danielong-bit\.github\.io/, 'Cloudflare build must never emit GitHub Pages canonical URLs');
    assert.match(builtCfIdx, /rel="canonical" href="https:\/\/danny\.stocklist\.workers\.dev\/"/);
    assert.match(builtCfIdx, /og:locale/);
    assert.match(builtCfIdx, /og:image:width/);
    const localStyles = (builtCfIdx.match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi) || [])
      .filter(tag => !/href=["'](?:https?:)?\/\//i.test(tag));
    assert.ok(localStyles.length >= 2, 'the storefront separates shared CSS from route-specific styles');
    assert.ok(localStyles.every(tag => /href="\/assets\/styles\/(?:shared|route|utilities)-[a-f0-9]{16}\.css"/.test(tag)));
    assert.ok(localStyles.some(tag => /\/assets\/styles\/utilities-/.test(tag)));
    assert.doesNotMatch(builtCfIdx, /cdn\.tailwindcss\.com|tailwind\.config/);
    const common = localStyles.filter(tag => /\/assets\/styles\/shared-/.test(tag)).map(tag => tag.match(/href="([^"]+)"/)[1]);
    assert.ok(common.length > 0);
    const cfDir = new URL('../../dist-cloudflare/', import.meta.url);
    const stock = readdirSync(new URL('stock/', cfDir))[0];
    for (const route of ['tools/index.html', 'services/index.html', `stock/${stock}/index.html`]) {
      const page = readFileSync(new URL(route, cfDir), 'utf8');
      assert.ok(common.some(href => page.includes(`href="${href}"`)), `${route} reuses a cached homepage stylesheet`);
    }
  }
});

test('invariant: all public CSS files compile with zero esbuild warnings and balanced braces', async () => {
  const publicDir = new URL('../../public/', import.meta.url);
  const cssFiles = readdirSync(publicDir).filter(name => name.endsWith('.css'));
  assert.ok(cssFiles.length >= 10);
  for (const name of cssFiles) {
    const raw = readFileSync(new URL(`../../public/${name}`, import.meta.url), 'utf8');
    const openCount = (raw.match(/\{/g) || []).length;
    const closeCount = (raw.match(/\}/g) || []).length;
    assert.equal(openCount, closeCount, `${name} must have balanced braces (${openCount} vs ${closeCount})`);
    const {warnings} = await transform(raw, {loader: 'css', minify: true});
    assert.equal(warnings.length, 0, `${name} must compile with zero warnings: ${JSON.stringify(warnings)}`);
  }
});

test('invariant: storefront bundle keeps the desktop header, inventory and tint at top-level cascade', t => {
  const brandCss = readFileSync(new URL('../../public/brand-system.css', import.meta.url), 'utf8');
  const productCss = readFileSync(new URL('../../public/product-system.css', import.meta.url), 'utf8');
  const mapCss = readFileSync(new URL('../../public/contact-map.css', import.meta.url), 'utf8');
  const appleCss = readFileSync(new URL('../../public/apple-craft.css', import.meta.url), 'utf8');

  // Verify brace balance at the end of product-system.css so downstream CSS is never swallowed in @media
  let depth = 0;
  for (const ch of productCss) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    assert.ok(depth >= 0, 'product-system.css brace depth must never go negative');
  }
  assert.equal(depth, 0, 'product-system.css must end at brace depth 0');

  if (existsSync(new URL('../../dist-cloudflare/index.html', import.meta.url))) {
    const html = readFileSync(new URL('../../dist-cloudflare/index.html', import.meta.url), 'utf8');
    const authored = [...html.matchAll(/href="\/(assets\/styles\/(?:shared|route)-[a-f0-9]{16}\.css)"/g)];
    assert.ok(authored.length > 0, 'Cloudflare storefront must reference content-hashed authored CSS');
    const bundle = authored.map(([, file]) => readFileSync(new URL(`../../dist-cloudflare/${file}`, import.meta.url), 'utf8')).join('\n');
    // Every minified stylesheet line in the bundle must start and end at brace depth 0
    for (const [lineIdx, line] of bundle.split('\n').entries()) {
      let d = 0;
      for (const ch of line) {
        if (ch === '{') d++;
        else if (ch === '}') d--;
        assert.ok(d >= 0, `bundle line ${lineIdx + 1} brace depth went negative`);
      }
      assert.equal(d, 0, `bundle line ${lineIdx + 1} must end at brace depth 0`);
    }
    // Check that each critical desktop rule appears outside any @media block (brace depth 0)
    for (const marker of ['.drs-header{', '.drs-brand{', '.showroom-stock-card{', '.showroom-card-actions{', '.vt-tile{', 'footer{', '--apple-ease:']) {
      const idx = bundle.indexOf(marker);
      assert.ok(idx !== -1, `bundle must contain ${marker}`);
      let d = 0;
      for (let i = 0; i < idx; i++) {
        if (bundle[i] === '{') d++;
        else if (bundle[i] === '}') d--;
      }
      assert.ok(d <= (marker.startsWith('--') ? 1 : 0), `${marker} must not be trapped inside @media (depth=${d})`);
    }
  }

  // Verify JSDOM desktop computed style for top-left brand wordmark visibility
  const dom = new JSDOM(
    `<!doctype html><html data-theme="light"><head><style>${productCss}\n${mapCss}\n${brandCss}\n${appleCss}</style></head><body><header id="top"><a class="wordmark"><span class="brand-logo full-brand"><img class="brand-logo-img brand-wordmark logo-dark" src="/d.png"><img class="brand-logo-img brand-symbol logo-dark" src="/sd.png"><img class="brand-logo-img brand-wordmark logo-light" src="/l.png"><img class="brand-logo-img brand-symbol logo-light" src="/sl.png"></span><span>DANNY</span></a></header></body></html>`,
    {pretendToBeVisual: true},
  );
  t.after(() => dom.window.close());
  Object.defineProperty(dom.window, 'innerWidth', {value: 1280});
  const doc = dom.window.document;
  assert.equal(dom.window.getComputedStyle(doc.querySelector('.brand-wordmark.logo-dark')).display, 'block');
  assert.equal(dom.window.getComputedStyle(doc.querySelector('.brand-wordmark.logo-light')).display, 'none');
  assert.equal(dom.window.getComputedStyle(doc.querySelector('.brand-symbol.logo-dark')).display, 'none');
  assert.equal(dom.window.getComputedStyle(doc.querySelector('.brand-symbol.logo-light')).display, 'none');
});

test('invariant: photo-layout classifies aspects, plans mixed albums without bumper cropping, and picks safe poster zones', () => {
  assert.equal(classifyPhotoAspect(1920, 1080), 'wide');
  assert.equal(classifyPhotoAspect(1600, 1000), 'landscape');
  assert.equal(classifyPhotoAspect(1080, 1080), 'square');
  assert.equal(classifyPhotoAspect(900, 1200), 'portrait');

  const mixedPhotos = [
    {url: '/assets/audi-s5/gallery/front-seats.jpg', category: 'Interior', width: 1600, height: 1000, visible: true},
    {url: '/assets/audi-s5/main-car-16x9.jpg', category: 'Exterior', width: 1600, height: 900, visible: true},
    {url: '/assets/customer-stories/1.jpeg', category: 'Detail', width: 900, height: 1200, visible: true},
    {url: '/assets/audi-s5/wheel_16x9.jpg', category: 'Detail', width: 1080, height: 1080, visible: true},
  ];
  const best = pickBestCoverPhoto(mixedPhotos);
  assert.equal(best?.url, '/assets/audi-s5/main-car-16x9.jpg', 'must prefer exterior wide/landscape cover');

  assert.equal(buildEditorialAlbumPlan([mixedPhotos[1]]).layout, 'cinematic-hero');
  assert.equal(buildEditorialAlbumPlan([mixedPhotos[1], mixedPhotos[2]]).layout, 'golden-split');
  assert.equal(buildEditorialAlbumPlan(mixedPhotos.slice(0, 3)).layout, 'flagship-stack');

  const bento = buildEditorialAlbumPlan(mixedPhotos);
  assert.equal(bento.layout, 'editorial-bento');
  assert.equal(bento.slots.length, 4);
  const portraitSlot = bento.slots.find(s => s.aspect === 'portrait');
  assert.equal(portraitSlot?.frameAspect, '3 / 4', 'portraits must stay in portrait frames');
  assert.equal(bento.slots[0].role, 'hero');
  assert.equal(bento.slots[0].url, '/assets/audi-s5/main-car-16x9.jpg');

  const reelsLayout = choosePosterLayout({width: 1600, height: 900, targetFormat: '9:16'});
  assert.equal(reelsLayout.mode, 'editorial-split');
  assert.equal(reelsLayout.textZone, 'top-and-bottom');
  const skyLayout = choosePosterLayout({width: 1600, height: 900, targetFormat: '4:5', hasClearSky: true});
  assert.equal(skyLayout.mode, 'full-bleed');
  assert.equal(skyLayout.textZone, 'top');
});

test('invariant: spotlight-search parses EN/ZH/BM budgets & aliases and falls back to available recommendations', () => {
  assert.deepEqual(parseSpotlightBudget('200k'), {amount: 200000, mode: 'target', stripped: ''});
  assert.deepEqual(parseSpotlightBudget('18万 Alphard'), {amount: 180000, mode: 'target', stripped: 'alphard'});
  assert.deepEqual(parseSpotlightBudget('under 300k'), {amount: 300000, mode: 'max', stripped: ''});
  assert.deepEqual(parseSpotlightBudget('bawah 250k'), {amount: 250000, mode: 'max', stripped: ''});

  const fleet = [
    {id: 'alphard-z', stockId: 'ALP-1', make: 'Toyota', model: 'Alphard Z', year: 2024, exteriorColor: 'Pearl White', priceRm: 329000, status: 'available'},
    {id: 'crown-rs', stockId: 'CRW-1', make: 'Toyota', model: 'Crown Crossover RS', year: 2022, exteriorColor: 'Bronze', priceRm: 278000, status: 'available'},
    {id: 'sold-gtr', stockId: 'GTR-9', make: 'Nissan', model: 'GT-R', year: 2021, exteriorColor: 'Black', priceRm: 580000, status: 'sold'},
  ];

  const zhMatch = searchSpotlightVehicles(fleet, '埃尔法');
  assert.equal(zhMatch.results[0]?.id, 'alphard-z');

  const bmColor = searchSpotlightVehicles(fleet, 'putih');
  assert.equal(bmColor.results[0]?.id, 'alphard-z');

  const budgetFilter = searchSpotlightVehicles(fleet, 'under 300k');
  assert.deepEqual(budgetFilter.results.map(v => v.id), ['crown-rs']);

  const miss = searchSpotlightVehicles(fleet, 'Ferrari 999k');
  assert.equal(miss.results.length, 0);
  assert.ok(miss.recommendations.length >= 1);
  assert.ok(miss.recommendations.every(v => v.status !== 'sold'), 'recommendations must exclude sold cars when available exist');
});

test('invariant: facebook-poster enforces exact Retina poster dims and strict zero-fabrication payload', () => {
  assert.equal(POSTER_FORMATS['4:5'].width, 1080);
  assert.equal(POSTER_FORMATS['4:5'].height, 1350);
  assert.equal(POSTER_FORMATS['1:1'].width, 1080);
  assert.equal(POSTER_FORMATS['1:1'].height, 1080);
  assert.equal(POSTER_FORMATS['9:16'].width, 1080);
  assert.equal(POSTER_FORMATS['9:16'].height, 1920);
  assert.ok(POSTER_THEMES.light && POSTER_THEMES.dark);

  const sparse = buildPosterPayload(
    {id: 'sp-1', make: 'Lexus', model: 'LM350h', status: 'available', priceRm: null, mileageKm: null, auctionGrade: ''},
    {name: 'Danny Ong', phone: '12025550123'},
    {format: '9:16', theme: 'dark'},
  );
  assert.equal(sparse.priceText, 'Enquire for Price');
  assert.equal(sparse.monthlyText, '');
  assert.equal(sparse.facts.length, 0);
  assert.doesNotMatch(JSON.stringify(sparse), /undefined|null|RM 0/);

  const sold = buildPosterPayload(
    {id: 'sd-1', make: 'Audi', model: 'S5', status: 'sold', priceRm: 350000},
    {name: 'Danny Ong'},
    {format: '4:5', theme: 'light'},
  );
  assert.equal(sold.status, 'SOLD');
  assert.equal(sold.priceText, 'SOLD');
  assert.equal(sold.monthlyText, '');

  const wrapped = wrapPosterText(null, '2024 Toyota Alphard Executive Lounge Hybrid Modellista', 220, 2);
  assert.ok(wrapped.length <= 2 && wrapped.length >= 1);
  assert.ok(wrapped[wrapped.length - 1].endsWith('…'));
});

test('invariant: service-care split slider, JPJ legal VLT compliance, and forbidden-string guard hold', t => {
  assert.deepEqual(jpjComplianceForVlt(70), {windscreen: true, frontSide: true, rear: true});
  assert.deepEqual(jpjComplianceForVlt(50), {windscreen: false, frontSide: true, rear: true});
  assert.deepEqual(jpjComplianceForVlt(30), {windscreen: false, frontSide: false, rear: true});

  const dom = new JSDOM('<!doctype html><html><body><main id="host" data-vlt="30"></main></body></html>', {
    url: 'https://danny.stocklist.workers.dev/services/',
  });
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;
  const prevElem = globalThis.Element;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.location = dom.window.location;
  globalThis.Element = dom.window.Element;
  t.after(() => {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.location = prevLoc;
    globalThis.Element = prevElem;
    dom.window.close();
  });

  const host = dom.window.document.getElementById('host');
  renderServiceCare(host, [], 'en');
  const simCard = host.querySelector('.tint-simulator-card');
  assert.ok(simCard);
  assert.match(simCard.textContent, /Lower % = darker/);
  assert.doesNotMatch(simCard.textContent, /°C|IRR|TSER|Executive|Obsidian|Solar Heat Rejection/);
  assert.ok(host.querySelector('.tint-split-range'));
  assert.ok(host.querySelector('.tint-split-divider'));
  assert.ok(host.querySelector('.tint-scene-btn[data-scene="night"]'));
  assert.ok(host.querySelector('.tint-jpj-card'));
  assert.match(host.querySelector('.tint-sim-stage').getAttribute('style') || '', /--tint-overlay-alpha:\s*0\.62/);
});

test('invariant: buying-tools renders Sport Chrono gauges, LKM notice, and UTM-attributed WhatsApp budget card', t => {
  const dom = new JSDOM('<!doctype html><html><body><main id="host"></main></body></html>', {
    url: 'https://danny.stocklist.workers.dev/tools/?utm_source=facebook&utm_campaign=omega_qa',
  });
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;
  const prevFormData = globalThis.FormData;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.location = dom.window.location;
  globalThis.FormData = dom.window.FormData;
  t.after(() => {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.location = prevLoc;
    globalThis.FormData = prevFormData;
    dom.window.close();
  });

  const host = dom.window.document.getElementById('host');
  renderBuyingTools(
    host,
    {
      profile: {phone: '12025550123'},
      finance: {rate: 3.0, tenure: 7, downPayment: 10, method: 'reducing'},
      vehicles: [{id: 'crown-1', stockId: 'CRW-1', make: 'Toyota', model: 'Crown', year: 2022, status: 'available', priceRm: 278000}],
    },
    'en',
  );
  assert.ok(host.querySelector('#chronoPrincipalArc'));
  assert.ok(host.querySelector('#chronoInterestArc'));
  assert.ok(host.querySelector('#buyingMonthly')?.textContent?.includes('RM'));
  assert.ok(host.querySelector('[data-sync-range="price"]'));
  assert.ok(host.querySelector('[data-quick-years="9"]'));
  assert.ok(host.querySelector('.tools-lkm-notice'));
  const waHref = decodeURIComponent(host.querySelector('#buyingLoanWa')?.getAttribute('href') || '');
  assert.match(waHref, /\[Ref: facebook · omega_qa\]/);
});

test('invariant: optimized-photos registers existing WebP variants and positive dimensions', () => {
  const keys = Object.keys(optimizedPhotos);
  assert.ok(keys.length >= 25, `expected >= 25 optimized photos, got ${keys.length}`);
  for (const key of keys) {
    const entry = optimizedPhotos[key];
    assert.match(entry.card, /^\/assets\/optimized\/.*\.webp$/);
    assert.match(entry.detail, /^\/assets\/optimized\/.*\.webp$/);
    assert.ok(existsSync(new URL(`../../public${entry.card}`, import.meta.url)), `missing card WebP ${entry.card}`);
    assert.ok(existsSync(new URL(`../../public${entry.detail}`, import.meta.url)), `missing detail WebP ${entry.detail}`);
    const meta = optimizedPhotoMeta[key];
    assert.ok(meta && meta.width > 0 && meta.height > 0, `missing dimensions for ${key}`);
  }
});

test('invariant: workbench-apple.css compiles with zero warnings, balanced braces, and aligns photo-editor-grid start', async () => {
  const raw = readFileSync(new URL('../../public/workbench-apple.css', import.meta.url), 'utf8');
  const openCount = (raw.match(/\{/g) || []).length;
  const closeCount = (raw.match(/\}/g) || []).length;
  assert.equal(openCount, closeCount, `workbench-apple.css must have balanced braces (${openCount} vs ${closeCount})`);
  const {code, warnings} = await transform(raw, {loader: 'css', minify: true});
  assert.equal(warnings.length, 0);
  assert.match(code, /\.photo-editor-grid\{align-items:start/);
});

test('invariant: photo-framing cropper and presets clamp cropX/cropY [0,100] and cropZoom [100,200]', async t => {
  assert.deepEqual(clampCropState({cropX: -40, cropY: 190, cropZoom: 45}), {
    framing: 'crop',
    cropX: 0,
    cropY: 100,
    cropZoom: 100,
  });
  assert.deepEqual(clampCropState({framing: 'crop', cropX: 250, cropY: -5, cropZoom: 380}), {
    framing: 'crop',
    cropX: 100,
    cropY: 0,
    cropZoom: 200,
  });

  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  t.after(() => dom.window.close());
  const photo = {url: '/assets/audi-s5/main-car-16x9.jpg', framing: 'crop', cropX: 140, cropY: -20, cropZoom: 280};
  let applied = null;
  const dialog = openInteractiveCropper(photo, '/assets/audi-s5/main-car-16x9.jpg', {
    doc: dom.window.document,
    onApply: next => { applied = {...next}; },
  });
  assert.ok(dialog);
  await dialog.querySelector('[data-crop-preset="tight"]').onclick();
  assert.equal(dom.window.document.getElementById('cropZoomSlider').value, '122');
  dialog.querySelector('[data-crop-done]').onclick();
  assert.ok(applied);
  assert.ok(applied.cropX >= 0 && applied.cropX <= 100);
  assert.ok(applied.cropY >= 0 && applied.cropY <= 100);
  assert.equal(applied.cropZoom, 122);
});

test('invariant: vehicleContact in showroom.mjs and vehicle-initial.mjs omits legacy context-enquiries clutter and Not provided facts', () => {
  const showroomSrc = readFileSync(new URL('../../public/showroom.mjs', import.meta.url), 'utf8');
  const initialSrc = readFileSync(new URL('../../public/vehicle-initial.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(showroomSrc, /context-enquiries/);
  assert.doesNotMatch(initialSrc, /context-enquiries/);

  const html = initialVehicleMarkup(
    {
      id: 'bmw-m2',
      stockId: 'M2-1',
      make: 'BMW',
      model: 'M2 Coupe',
      year: 2023,
      mileageKm: 12000,
      transmission: 'Auto',
      body: '',
      exteriorColor: 'Brooklyn Grey',
      engine: '3.0L TwinPower Turbo',
      status: 'available',
      priceRm: 438000,
      gallery: [{id: 'g1', url: '/assets/car.webp', visible: true}],
    },
    {profile: {name: 'Danny Ong', phone: '12025550123'}, finance: {rate: 3.0, tenure: 7, downPayment: 10, method: 'reducing'}},
    {base: '/', pathname: '/vehicle/bmw-m2/'},
  );
  assert.doesNotMatch(html, /Not provided/);
  assert.doesNotMatch(html, /context-enquiries/);
  assert.match(html, /detail-quick-chips/);
  assert.match(html, /Brooklyn Grey/);
});

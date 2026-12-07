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
    profile: {name: 'Danny Ong', phone: '60125686528', privateNote: 'secret-margin'},
    finance: {rate: 3.0, tenure: 7, downPayment: 10, method: 'reducing'},
    stories: [
      {id: 'pub-approved', title: 'Approved handover', published: true, consent: 'approved', image: '/assets/story.webp'},
      {id: 'pending-story', title: 'Pending handover', published: true, consent: 'pending', customerPhone: '0190000000'},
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
    const copy = generateFacebookPost(minimalCar, {name: 'Danny Ong', phone: '60125686528'}, 'https://danny.stocklist.workers.dev', {
      lang: lang.id,
      tone: 'editorial',
      includeMonthly: true,
    });
    assert.match(copy, /Lexus RX350/);
    assert.doesNotMatch(copy, /undefined|null|RM 0|Grade|km/i);
  }

  const fullCar = {...minimalCar, year: 2024, priceRm: 368000, mileageKm: 11200, auctionGrade: '4.5', interiorGrade: 'A'};
  const pack = buildMetaAdsManagerPack(fullCar, {name: 'Danny Ong', phone: '60125686528'}, 'https://danny.stocklist.workers.dev', {
    campaign: 'fb_feed_ad',
    tone: 'editorial',
    lang: 'en',
  });
  assert.match(pack.formattedPack, /Headline:/);
  assert.match(pack.formattedPack, /Destination URL: https:\/\/danny\.stocklist\.workers\.dev\/\?vehicle=minimal-1/);
  assert.match(pack.formattedPack, /Click-to-WhatsApp URL: https:\/\/wa\.me\/60125686528/);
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

test('invariant: templates, apple-craft.css, and static builds enforce single-CSS bundle, touch targets, and correct origins', () => {
  for (const tpl of ['index.html', 'cms-vehicle.html', 'audi.html', 'services.html', 'tools.html']) {
    const html = readFileSync(new URL(`../../templates/${tpl}`, import.meta.url), 'utf8');
    assert.match(html, /apple-craft\.css/, `${tpl} must link apple-craft.css`);
    assert.match(html, /rel="preconnect" href="https:\/\/wa\.me"/, `${tpl} must preconnect WhatsApp`);
  }
  const indexTpl = readFileSync(new URL('../../templates/index.html', import.meta.url), 'utf8');
  assert.match(indexTpl, /mountain-retreat-hero\.webp/);
  assert.match(indexTpl, /id="profilePhoto"[^>]*loading="lazy"/);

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
    const links = builtPagesIdx.match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi) || [];
    assert.equal(links.length, 1, 'dist-pages/index.html must bundle all CSS into 1 stylesheet');
    assert.match(links[0], /bundle-[a-f0-9]+\.css/);
    assert.match(builtPagesIdx, /og:locale/);
    assert.match(builtPagesIdx, /og:image:width/);
  }
  if (existsSync(new URL('../../dist-cloudflare/index.html', import.meta.url))) {
    const builtCfIdx = readFileSync(new URL('../../dist-cloudflare/index.html', import.meta.url), 'utf8');
    assert.doesNotMatch(builtCfIdx, /danielong-bit\.github\.io/, 'Cloudflare build must never emit GitHub Pages canonical URLs');
    assert.match(builtCfIdx, /https:\/\/danny\.stocklist\.workers\.dev\//);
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

test('invariant: bundled CSS keeps desktop logo, contact-map, footer, and apple-craft at top-level cascade', t => {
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

  if (existsSync(new URL('../../dist-pages/index.html', import.meta.url))) {
    const html = readFileSync(new URL('../../dist-pages/index.html', import.meta.url), 'utf8');
    const match = html.match(/href="\/Car-Recond-Japan\/(bundle-[a-f0-9]+\.css)"/);
    assert.ok(match, 'dist-pages/index.html must reference bundle-*.css');
    const bundle = readFileSync(new URL(`../../dist-pages/${match[1]}`, import.meta.url), 'utf8');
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
    for (const marker of ['html body .brand-logo.full-brand{', '.contact-map-card{', '.minimal-footer{', '--apple-ease:']) {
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

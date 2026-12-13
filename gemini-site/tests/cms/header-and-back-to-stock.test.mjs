import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initialVehicleMarkup } from '../../public/vehicle-initial.mjs';
import { injectUnifiedHeader } from '../../scripts/header-inject.mjs';

const doc = { profile: { phone: '60125686528' }, finance: { rate: 6, tenure: 7, downPayment: 10, method: 'reducing' } };
const sampleCar = {
  id: 'toyota-alphard-sc-01',
  make: 'Toyota',
  model: 'Alphard',
  variant: '2.5 SC',
  stockId: 'DRS-101',
  year: 2022,
  priceRm: 258000,
  status: 'available',
  gallery: [{ url: '/assets/uploads/alphard.webp', category: 'Exterior' }]
};

test('Worker-rendered initial listing HTML links Back to Stock and breadcrumb to /#showroom before JS runs', () => {
  const html = initialVehicleMarkup(sampleCar, doc, { base: '/', pathname: '/vehicle/toyota-alphard-sc-01/' });
  assert.match(html, /id="detailBackBtn"[^>]*href="\/#showroom"|href="\/#showroom"[^>]*id="detailBackBtn"/);
  assert.match(html, /<a href="\/#showroom">Stock<\/a>/);
  assert.ok(!html.includes('#inventory'), 'Initial HTML must not contain legacy #inventory links');
  assert.match(html, /Ask about this car/);
  assert.match(html, /wa\.me\/60125686528\?text=.*Alphard.*DRS-101/);
});

test('site-header.js handles explicit stock-return state, capture Back to Stock override, and suppresses duplicate mobileWaFab', () => {
  const src = readFileSync(new URL('../../public/site-header.js', import.meta.url), 'utf8');
  assert.ok(src.includes("STOCK_RETURN_KEY = 'danny-stock-return'"), 'Must track explicit stock-return session state');
  assert.ok(src.includes("replace('#inventory', '#showroom')"), 'Must normalize any legacy #inventory links to #showroom');
  assert.ok(src.includes("getElementById('mobileWaFab')"), 'Must remove duplicate mobileWaFab on listing pages');
  assert.ok(src.includes('Ask about this car'), 'Must preserve Ask about this car label');
  assert.ok(src.includes("e.key === 'Escape'"), 'Must dismiss menu on Escape');
  assert.ok(src.includes('menuBtn.focus()'), 'Must restore focus to Menu button when dismissing without navigating');
  assert.ok(src.includes('verifyStockReturnOnDetailLoad'), 'Must verify stock-result origin on listing load and clear stale direct-link filters');
  assert.ok(!/pagehide[\s\S]{0,120}saveStockReturnState/.test(src), 'pagehide must never save stock-return state for direct URL navigation');
});

test('injectUnifiedHeader produces unified slim header, drawer destinations, and language/appearance prefs on homepage and listings', () => {
  for (const name of ['index.html', 'cms-vehicle.html', 'audi.html']) {
    const raw = readFileSync(new URL(`../../templates/${name}`, import.meta.url), 'utf8');
    const html = injectUnifiedHeader(raw, name);
    assert.ok(html.includes('/site-theme-init.js'), `${name} loads site-theme-init.js`);
    assert.ok(html.includes('/site-header.css'), `${name} loads site-header.css`);
    assert.ok(html.includes('/site-header.js'), `${name} loads site-header.js`);
    assert.ok(html.includes('id="mobileStockLink"'), `${name} keeps mobile Stock link visible`);
    assert.ok(html.includes('/assets/icons/whatsapp-official.svg'), `${name} uses official WhatsApp brand icon`);
    assert.ok(html.includes('id="siteMenuBtn"'), `${name} has Menu button`);
    assert.ok(html.includes('id="siteNavDrawer"'), `${name} has Menu drawer`);
    assert.match(html, /data-desktop-nav="tint"[^>]*>Services &amp; Tint</, `${name} uses the new desktop services label`);
    assert.ok(html.includes('Search stock') && html.includes('Tint &amp; Services') && html.includes('Showrooms') && html.includes('About Danny'), `${name} includes all four menu destinations`);
    assert.ok(html.includes('data-hdr-lang="en"') && html.includes('data-hdr-lang="ms"') && html.includes('data-hdr-lang="zh"'), `${name} includes English / Bahasa Melayu / 中文`);
    assert.ok(html.includes('data-hdr-theme="system"') && html.includes('data-hdr-theme="light"') && html.includes('data-hdr-theme="dark"'), `${name} includes System / Light / Dark`);
    assert.ok(!html.includes('#inventory'), `${name} must not contain legacy #inventory links`);
  }
});

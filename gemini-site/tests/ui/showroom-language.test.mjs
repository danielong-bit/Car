import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { injectUnifiedHeader } from '../../scripts/header-inject.mjs';

const source = (file) => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const home = injectUnifiedHeader(source('templates/index.html'), 'index.html');
const stock = [
  { id: 'test-a', stockId: '01507', make: 'BMW', model: '525Li', priceRm: 343800, year: 2025, status: 'available', body: 'Sedan' },
  { id: 'test-b', stockId: '26815', make: 'BMW', model: 'M2 Coupe', priceRm: 379800, year: 2024, status: 'reserved', body: 'Coupe' },
];

async function showroom(t, vehicles, savedLang = 'en') {
  const dom = new JSDOM(home, { url: 'https://test.invalid/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  t.after(() => w.close());
  w.localStorage.setItem('danny-language', savedLang);
  w.CMS_CONTENT_CURRENT = true;
  w.CMS_DATA = { vehicles };
  w.structuredClone = structuredClone;
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.fetch = async () => ({ ok: false });
  w.scrollTo = () => {};
  for (const script of ['site-theme-init.js', 'site-header.js', 'apple-showroom.js']) w.eval(source('public/' + script));
  await new Promise(resolve => w.requestAnimationFrame(() => w.requestAnimationFrame(resolve)));
  const find = selector => w.document.querySelector(selector);
  return { w, find };
}

test('Buyer stock filters stay selected through EN / 中文 / BM and reload in the shared language', async t => {
  const { w, find } = await showroom(t, stock);
  const choose = (id, value) => {
    find('#' + id + ' + button').click();
    find('#appleSelectMenu [data-opt-val="' + value + '"]').click();
  };
  assert.equal(find('#liveStockPill').textContent, '1 available');
  choose('statusFilter', 'Booked');
  choose('sortSelect', 'price-asc');
  find('[data-hdr-lang="zh"]').click();
  assert.equal(find('#statusFilter').value, 'Booked');
  assert.equal(find('#statusFilter + button').textContent, '已预订');
  assert.equal(find('#sortSelect + button').getAttribute('aria-label'), '排序: 价格从低到高');
  assert.equal(find('#heroStatusBadge').textContent, '现车');
  assert.equal(find('[data-cat="Performance"]').textContent, '性能车');
  assert.equal(find('#liveStockPill').textContent, '找到 1 辆');
  assert.match(find('#vehicleGrid').textContent, /M2 Coupe/);
  assert.doesNotMatch(find('#vehicleGrid').textContent, /525Li/);
  find('[data-cat="Performance"]').click();
  assert.equal(find('#liveStockPill').textContent, '找到 0 辆');
  assert.equal(find('#emptyGridState p').textContent, '没有符合条件的车辆');
  find('[data-hdr-lang="ms"]').click();
  assert.equal(find('#statusFilter + button').textContent, 'Ditempah');
  assert.equal(find('[data-cat="Performance"]').getAttribute('aria-pressed'), 'true');
  assert.equal(find('#clearFiltersBtn').textContent, 'Kosongkan penapis');
  find('#clearFiltersBtn').click();
  assert.equal(find('#statusFilter + button').textContent, 'Semua status');
  assert.equal(find('#sortSelect').value, 'price-asc');
  assert.equal(find('#liveStockPill').textContent, '1 tersedia');
  assert.equal(w.localStorage.getItem('danny-language'), 'ms');
  const next = await showroom(t, stock, w.localStorage.getItem('danny-language'));
  assert.equal(next.find('#statusFilter + button').textContent, 'Semua status');
  assert.equal(next.find('#heroStatusBadge').textContent, 'Tersedia');
});

test('An empty showroom never offers a filter reset that cannot bring stock back', async t => {
  const { find } = await showroom(t, [], 'zh');
  assert.equal(find('#emptyGridState p').textContent, '暂时没有上架车辆');
  assert.equal(find('#clearFiltersBtn').hidden, true);
});

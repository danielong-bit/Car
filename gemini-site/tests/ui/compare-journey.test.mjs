import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { injectUnifiedHeader } from '../../scripts/header-inject.mjs';

const source = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const home = injectUnifiedHeader(source('templates/index.html'), 'index.html');
const cars = ['05064', '26815', '33019', '06789'].map((stockId, i) => ({
  id: 'internal-' + i, stockId, make: 'BMW', model: 'M2', year: 2024, body: 'Coupe',
  priceRm: [349800, 369800, null, 379800][i], status: 'available', mileageKm: [8500, 9800, 7600, 6500][i],
}));

async function compare(t, lang = 'en', query = 'utm_source=facebook') {
  const dom = new JSDOM(home, { url: 'https://test.invalid/?' + query, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  t.after(() => w.close());
  w.localStorage.setItem('danny-language', lang);
  w.CMS_CONTENT_CURRENT = true;
  w.CMS_DATA = { vehicles: cars };
  w.structuredClone = structuredClone;
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.fetch = async () => ({ ok: false });
  w.scrollTo = () => {};
  for (const script of ['site-theme-init.js', 'site-header.js', 'apple-showroom.js']) w.eval(source('public/' + script));
  await new Promise(resolve => w.requestAnimationFrame(() => w.requestAnimationFrame(resolve)));
  return { w, find: selector => w.document.querySelector(selector) };
}

test('Compare keeps cards, covers and keyboard focus; switching filters only updates specs', async t => {
  const { w, find } = await compare(t);
  const buttons = [...w.document.querySelectorAll('[data-toggle-compare]')];
  assert.equal(buttons.length, 4);
  for (const button of buttons) {
    button.focus();
    button.click();
    assert.ok(button.isConnected);
    assert.equal(w.document.activeElement, button);
  }
  assert.equal(buttons.filter(b => b.getAttribute('aria-pressed') === 'true').length, 3);
  const opener = find('#openCompareModalBtn');
  opener.click();
  assert.equal(w.document.activeElement, find('#closeCompareBtn'));
  assert.equal(find('[data-compare-mode="diff"]').getAttribute('aria-pressed'), 'true');
  assert.equal(find('[data-compare-row="year"]'), null);
  const cover = find('.compare-photos img');
  const all = find('[data-compare-mode="all"]');
  all.focus();
  all.click();
  assert.equal(w.document.activeElement, all);
  assert.equal(all.getAttribute('aria-pressed'), 'true');
  assert.equal(find('.compare-photos img'), cover);
  assert.equal(find('[data-compare-row="year"]').dataset.compareDiff, 'false');
  find('#closeCompareBtn').click();
  assert.equal(w.document.activeElement, opener);
  assert.equal(w.document.body.style.overflow, '');
  find('#clearCompareBtn').click();
  assert.equal(find('[data-toggle-compare][aria-pressed="true"]'), null);
});

test('Shortlist shares exact stock IDs and keeps campaign, cancel never copies and blocked clipboard offers a selectable URL', async t => {
  const { w, find } = await compare(t, 'en', 'compare=05064,26815,33019&utm_source=facebook');
  const btn = find('#shareCompareShortlistBtn');
  const url = new URL(btn.dataset.shortlistUrl);
  assert.equal(url.searchParams.get('compare'), '05064,26815,33019');
  assert.equal(url.searchParams.get('utm_source'), 'facebook');
  assert.match(find('#compareBody').textContent, /\+RM 20,000/);
  assert.match(find('#compareBody').textContent, /Enquire/);
  assert.doesNotMatch(find('#compareBody').textContent, /RM 0\b|internal-/);
  let copies = 0;
  w.navigator.share = async () => { throw new w.DOMException('cancelled', 'AbortError'); };
  w.navigator.clipboard = { writeText: async () => { copies++; throw new Error('denied'); } };
  btn.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(copies, 0);
  assert.ok(find('#compareShareUrl').hidden);
  delete w.navigator.share;
  btn.click();
  await new Promise(resolve => setImmediate(resolve));
  const field = find('#compareShareUrl');
  assert.equal(copies, 1);
  assert.equal(field.hidden, false);
  assert.equal(field.value, url.href);
  assert.equal(field.selectionEnd, field.value.length);
});

test('Compare controls, prices and missing data respect 中文 and BM', async t => {
  for (const [lang, diff, price, enquire, missing] of [
    ['zh', '只看差异', '售价', '询价', '未列明'],
    ['ms', 'Perbezaan sahaja', 'Harga', 'Tanya harga', 'Tiada maklumat'],
  ]) {
    const { find } = await compare(t, lang, 'compare=05064,26815,33019');
    assert.equal(find('[data-compare-mode="diff"]').textContent, diff);
    assert.equal(find('#compare-price').textContent, price);
    assert.ok(find('[data-compare-row="price"]').textContent.includes(enquire));
    find('[data-compare-mode="all"]').click();
    assert.ok(find('#compareBody').textContent.includes(missing));
  }
});

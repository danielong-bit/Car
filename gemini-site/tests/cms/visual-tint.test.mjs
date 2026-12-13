import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import vm from 'node:vm';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const vtSandbox = { module: { exports: {} } };
vtSandbox.exports = vtSandbox.module.exports;
const tintScript = readFileSync(resolve(ROOT, 'public/visual-tint.js'), 'utf8');
vm.runInNewContext(tintScript, vtSandbox);
const vt = vtSandbox.module.exports;
const INDEX_HTML = readFileSync(resolve(ROOT, 'templates/index.html'), 'utf8') + '\n' + readFileSync(resolve(ROOT, 'scripts/build-github-pages.mjs'), 'utf8');
const TINT_CSS = readFileSync(resolve(ROOT, 'public/visual-tint.css'), 'utf8');

test('Visual Tint: maps Sedan, SUV and MPV to their own Clear and Tinted WebP pairs', () => {
  const ids = Array.from(vt.BODY_TYPES, (b) => b.id);
  assert.deepEqual(ids, ['Standard', 'SUV', 'MPV']);

  for (const bt of vt.BODY_TYPES) {
    // The build fetches the actual WebPs. pages.test.mjs verifies the emitted bytes.
    assert.equal(bt.clearImg, `/assets/tint-cars/${bt.label.toLowerCase()}-clear.webp`);
    assert.equal(bt.tintedImg, `/assets/tint-cars/${bt.label.toLowerCase()}-tinted.webp`);
  }
});

test('Visual Tint: preserves existing XPEL and 3M packages and prices verbatim', () => {
  const expected = {
    'xpel-titan': { Standard: 3000, SUV: 3400, MPV: 3600 },
    'xpel-pro': { Standard: 3400, SUV: 3800, MPV: 4000 },
    '3m-blk': { Standard: 4000, SUV: 4300, MPV: 4600 },
    '3m-ir': { Standard: 3000, SUV: 3200, MPV: 3400 },
  };
  assert.equal(vt.PACKAGES.length, 4);
  for (const pkg of vt.PACKAGES) {
    assert.deepEqual(
      { Standard: pkg.prices.Standard, SUV: pkg.prices.SUV, MPV: pkg.prices.MPV },
      expected[pkg.id],
      `Prices must stay unchanged for ${pkg.id}`
    );
  }
});

test('Visual Tint: infers Sedan, SUV, or MPV from listing details and builds accurate WhatsApp draft', () => {
  assert.equal(vt.inferBodyTypeFromVehicle({ make: 'Toyota', model: 'Crown RS' }), 'Standard');
  assert.equal(vt.inferBodyTypeFromVehicle({ make: 'Toyota', model: 'Harrier Z', category: 'SUV / Crossover' }), 'SUV');
  assert.equal(vt.inferBodyTypeFromVehicle({ make: 'Toyota', model: 'Alphard SC', category: 'Luxury MPV' }), 'MPV');

  const msg = vt.buildWhatsappMessage({
    pkgLabel: 'XPEL Titan',
    bodyTypeId: 'MPV',
    confirmedPrice: 3600,
    stockId: '26815',
    carLabel: '2024 Toyota Alphard',
    customModel: '',
  });
  assert.match(msg, /XPEL Titan \(MPV - RM 3,600\)/);
  assert.match(msg, /Stock #26815/);
});

test('Visual Tint: HTML & CSS keep Ask on WhatsApp, Clear/Tinted toggle, Illustration only, and touch-hidden slider', () => {
  assert.match(INDEX_HTML, /Which one looks like your car\?/);
  assert.match(INDEX_HTML, /id="vtCarPicker"/);
  assert.match(INDEX_HTML, /id="vtPreviewViewport"/);
  assert.match(INDEX_HTML, /id="vtModeClear"/);
  assert.match(INDEX_HTML, /id="vtModeTinted"/);
  assert.match(INDEX_HTML, /Illustration only/);
  assert.match(INDEX_HTML, /Not sure\? Tell us your car model\./);
  assert.match(INDEX_HTML, /<span>Ask on WhatsApp<\/span>/);
  assert.match(INDEX_HTML, /class="vt-drag-hint"/);
  assert.match(TINT_CSS, /@media \(max-width: 1023px\), \(pointer: coarse\)/);
});

test('Visual Tint: defaults to My own car and never scrapes detailModal previews into WhatsApp drafts', () => {
  const vtSrc = readFileSync(resolve(ROOT, 'public/visual-tint.js'), 'utf8');
  assert.ok(!vtSrc.includes("getElementById('detailModal')"), 'Must not silently scrape detailModal previews into tint quotes');
  assert.ok(!vtSrc.includes('detailViewingStock'), 'Must not scrape raw modal text as a stock ID');

  const ownCarMsg = vt.buildWhatsappMessage({
    pkgLabel: 'XPEL Titan',
    bodyTypeId: 'SUV',
    confirmedPrice: 3400,
    stockId: '',
    carLabel: '',
    customModel: '',
  });
  assert.equal(ownCarMsg, "Hi Danny, I'd like to ask about XPEL Titan (SUV - RM 3,400).");
});

async function tintWidget(t, search = '', vehicles = []) {
  const markup = INDEX_HTML.match(/const VISUAL_TINT_MARKUP = `([\s\S]*?)`;/)?.[1];
  assert.ok(markup, 'Use the actual homepage widget markup');
  const dom = new JSDOM(markup, { runScripts: 'outside-only', url: 'https://example.test/' + search });
  t.after(() => dom.window.close());
  const { window } = dom;
  await new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
  window.CMS_DATA = { vehicles };
  window.eval(tintScript);
  const el = (selector) => window.document.querySelector(selector);
  const draft = () => new URL(el('#tintWhatsappBtn').href).searchParams.get('text');
  const enter = (model) => {
    el('#vtUnsureInput').value = model;
    el('#vtUnsureInput').dispatchEvent(new window.Event('input', { bubbles: true }));
  };
  return { el, draft, enter };
}

test('Visual Tint: SUV → unsure → Toyota Sienta → change film → confirm MPV', async (t) => {
  const { el, draft, enter } = await tintWidget(t, '?vehicle=01507');
  const suv = el('[data-vt-body="SUV"]');
  suv.focus();
  suv.click();
  assert.equal(suv.ownerDocument.activeElement, suv);
  assert.match(draft(), /XPEL Titan \(SUV - RM 3,400\)/);
  el('#vtUnsureBtn').click();
  assert.equal(el('#vtUnsureInput').ownerDocument.activeElement, el('#vtUnsureInput'));
  assert.equal(el('#tintSelectedPrice').textContent, 'Ask for a quote');
  assert.equal(el('[data-vt-body][aria-pressed=true]'), null);
  assert.doesNotMatch(el('#tintPackageGrid').textContent, /RM/);
  assert.doesNotMatch(draft(), /RM|SUV|Sedan|MPV|Stock/);
  enter('  Toyota Sienta  ');
  assert.match(draft(), /quote for XPEL Titan on my Toyota Sienta\?/);
  const film = el('[data-vt-pkg="3m-ir"]');
  film.focus();
  film.click();
  assert.equal(film.ownerDocument.activeElement, film);
  el('#vtModeClear').click();
  el('#vtUnsureBtn').click(); // Closing the field does not confirm a body type.
  assert.equal(el('#vtUnsureBtn').getAttribute('aria-expanded'), 'false');
  assert.equal(el('#tintSelectedPrice').textContent, 'Ask for a quote');
  assert.match(draft(), /quote for 3M Ceramic IR on my Toyota Sienta\?/);
  assert.doesNotMatch(draft(), /RM|SUV|Sedan|MPV|Stock/);
  el('[data-vt-body="MPV"]').click();
  assert.equal(el('#vtUnsureInput').value, '');
  assert.equal(el('#tintSelectedPrice').textContent, 'RM 3,400');
  assert.match(draft(), /3M Ceramic IR \(MPV - RM 3,400\)/);
  assert.doesNotMatch(draft(), /Sienta|Stock/);
});

test('Visual Tint: explicitly matched stock stays separate from an own-car quote', async (t) => {
  const { el, draft, enter } = await tintWidget(t, '?tintStock=01507', [
    { id: 'vehicle-1', stockId: '01507', model: '525Li' },
  ]);
  assert.match(draft(), /Sedan - RM 3,000.*Stock #01507/);
  el('#vtUnsureBtn').click();
  enter('A & B + 六座');
  assert.match(draft(), /A & B \+ 六座/);
  assert.doesNotMatch(draft(), /RM|Stock|525Li|Sedan/);
  assert.ok(el('#vtMatchedChip').classList.contains('hidden'));
  enter(' ');
  assert.doesNotMatch(draft(), /RM|Sedan|Stock/);
  el('[data-vt-body="Standard"]').click();
  assert.match(draft(), /Sedan - RM 3,000/);
  assert.doesNotMatch(draft(), /Stock/);
});

test('Visual Tint: missing or unsupported sizes and missing prices never become a Sedan or RM0', async (t) => {
  for (const bodyTypeId of [null, undefined, 'unknown']) {
    assert.equal(vt.getConfirmedPrice(vt.PACKAGES[0], bodyTypeId), null);
    const text = vt.buildWhatsappMessage({ pkgLabel: 'XPEL Pro', bodyTypeId, confirmedPrice: 3400 });
    assert.doesNotMatch(text, /RM|Sedan/);
  }
  for (const confirmedPrice of [null, 0, NaN, Infinity]) {
    assert.doesNotMatch(vt.buildWhatsappMessage({ pkgLabel: 'XPEL Pro', bodyTypeId: 'SUV', confirmedPrice }), /RM/);
  }
  const { draft, el } = await tintWidget(t, '?tintStock=98765', [{ stockId: '98765', model: 'Unknown model' }]);
  assert.match(draft(), /quote.*Stock #98765/);
  assert.doesNotMatch(draft(), /RM|Sedan/);
  assert.equal(el('#tintSelectedPrice').textContent, 'Ask for a quote');
});

test('Visual Tint: do not price a coupé as a Sedan or carry #01507 into a different-size quote', async (t) => {
  for (const model of ['M2 Coupe', '525Li Coupé', 'S5 Avant', '911 Carrera', 'Unknown']) {
    assert.equal(vt.inferBodyTypeFromVehicle({ model }), null, model);
  }
  const vehicles = [{ stockId: '01507', model: '525Li' }];
  const { el, draft } = await tintWidget(t, '?tintStock=01507', vehicles);
  assert.match(draft(), /Stock #01507/);
  el('[data-vt-body="SUV"]').click();
  assert.match(draft(), /SUV - RM 3,400/);
  assert.doesNotMatch(draft(), /Stock|01507|525Li/);
  assert.ok(el('#vtMatchedChip').classList.contains('hidden'));
});

test('Visual Tint: language changes preserve the selected film, preview and quote-only model', async (t) => {
  const { el, draft, enter } = await tintWidget(t);
  const doc = el('#bentoTintTile').ownerDocument;
  const lang = (detail) => doc.dispatchEvent(new doc.defaultView.CustomEvent('danny:language-change', { detail }));
  el('[data-vt-body="MPV"]').click();
  el('[data-vt-pkg="3m-ir"]').click();
  el('#vtModeClear').click();
  lang('ms');
  assert.match(draft(), /Hai Danny.*3M Ceramic IR.*MPV.*RM 3,400/);
  assert.equal(el('#vtModeClear').getAttribute('aria-pressed'), 'true');
  el('#vtUnsureBtn').click();
  enter('Toyota Sienta');
  lang('zh');
  assert.match(draft(), /我的 Toyota Sienta.*3M Ceramic IR/);
  assert.equal(el('#tintSelectedPrice').textContent, '咨询报价');
  assert.equal(el('#vtUnsureInput').value, 'Toyota Sienta');
  assert.doesNotMatch(draft(), /MPV|RM|Stock/);
  lang('en');
  assert.equal(el('#tintSelectedPrice').textContent, 'Ask for a quote');
  assert.match(draft(), /quote.*Toyota Sienta/);
});

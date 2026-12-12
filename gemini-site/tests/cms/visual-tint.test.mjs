import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const vtSandbox = { module: { exports: {} } };
vtSandbox.exports = vtSandbox.module.exports;
vm.runInNewContext(readFileSync(resolve(ROOT, 'public/visual-tint.js'), 'utf8'), vtSandbox);
const vt = vtSandbox.module.exports;
const INDEX_HTML = readFileSync(resolve(ROOT, 'templates/index.html'), 'utf8') + '\n' + readFileSync(resolve(ROOT, 'scripts/build-github-pages.mjs'), 'utf8');
const TINT_CSS = readFileSync(resolve(ROOT, 'public/visual-tint.css'), 'utf8');

test('Visual Tint: provides 3 photorealistic Nano Banana 3 Sedan, SUV, MPV WebP pairs (clear + tinted)', () => {
  const ids = Array.from(vt.BODY_TYPES, (b) => b.id);
  assert.deepEqual(ids, ['Standard', 'SUV', 'MPV']);

  for (const bt of vt.BODY_TYPES) {
    assert.match(bt.clearImg, /^\/assets\/tint-cars\/.+\.webp$/);
    assert.match(bt.tintedImg, /^\/assets\/tint-cars\/.+\.webp$/);
    assert.equal(existsSync(resolve(ROOT, 'public' + bt.clearImg)) || existsSync(resolve(ROOT, 'public' + bt.clearImg + '.b64')), true, `Missing ${bt.clearImg}`);
    assert.equal(existsSync(resolve(ROOT, 'public' + bt.tintedImg)) || existsSync(resolve(ROOT, 'public' + bt.tintedImg + '.b64')), true, `Missing ${bt.tintedImg}`);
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

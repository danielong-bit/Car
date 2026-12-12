import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeSmartCrop,
  evaluateUpscaleCandidate,
  preserveManualOverrideOnEdit,
} from '../../public/smart-crop-core.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');

test('Smart Crop: calculates separate card (4:3), hero (16:9), and thumb frames protecting bumpers, roof, and wheels', () => {
  // Wide 16:9 photo where the car spans horizontally from 0.12 to 0.88 (76% width)
  // On 4:3 card, cover visible width is 0.75 < 0.76 + 0.12 -> MUST switch to contain + padding so bumpers are never cut!
  // On 16:9 hero, cover visible width is 1.0 >= 0.88 -> safely uses cover centered on the car!
  const res = computeSmartCrop({
    naturalWidth: 1600,
    naturalHeight: 900,
    segmentation: {
      carCount: 1,
      clipped: false,
      confidence: 0.94,
      box: { xMin: 0.12, yMin: 0.28, xMax: 0.88, yMax: 0.82 },
    },
  });

  assert.equal(res.status, 'smart_ok');
  assert.equal(res.frames.card.fit, 'contain');
  assert.equal(res.frames.card.padded, true);
  assert.equal(res.frames.hero.fit, 'cover');
  assert.equal(res.frames.hero.padded, false);
  // Verify visible hero crop window encloses the car's [yMin=0.28, yMax=0.82] bounds without clipping roof or wheels
  const effVisH = 1 / (res.frames.hero.zoom / 100);
  const topEdge = (res.frames.hero.focalY / 100) * (1 - effVisH);
  const bottomEdge = topEdge + effVisH;
  assert.ok(topEdge <= 0.28 && bottomEdge >= 0.82, `Hero crop [${topEdge.toFixed(2)}, ${bottomEdge.toFixed(2)}] must enclose [0.28, 0.82]`);
  assert.equal(res.frames.thumb.fit, 'contain');
});

test('Smart Crop: tall 4:3 photo fits cleanly on 4:3 card and protects roof/wheels on 16:9 hero with padding', () => {
  const res = computeSmartCrop({
    naturalWidth: 1200,
    naturalHeight: 900,
    segmentation: {
      carCount: 1,
      clipped: false,
      confidence: 0.91,
      box: { xMin: 0.14, yMin: 0.16, xMax: 0.86, yMax: 0.84 },
    },
  });

  assert.equal(res.status, 'smart_ok');
  assert.equal(res.frames.card.fit, 'cover');
  // 16:9 hero from 4:3 image only shows 75% of height; car height + margin = 0.80 -> must pad!
  assert.equal(res.frames.hero.fit, 'contain');
  assert.equal(res.frames.hero.padded, true);
});

test('Smart Crop: falls back to original when photo already cuts off car, has 2+ ambiguous cars, or model is unsure', () => {
  const twoCars = computeSmartCrop({
    naturalWidth: 1200,
    naturalHeight: 900,
    segmentation: { carCount: 2, clipped: false, confidence: 0.92, box: { xMin: 0.1, yMin: 0.2, xMax: 0.9, yMax: 0.8 } },
  });
  assert.equal(twoCars.status, 'fallback_original');
  assert.equal(twoCars.mode, 'original');
  assert.match(twoCars.reason, /Multiple cars/i);

  const clipped = computeSmartCrop({
    naturalWidth: 1200,
    naturalHeight: 900,
    segmentation: { carCount: 1, clipped: true, confidence: 0.95, box: { xMin: 0.0, yMin: 0.2, xMax: 0.9, yMax: 0.85 } },
  });
  assert.equal(clipped.status, 'fallback_original');
  assert.match(clipped.reason, /cuts off/i);

  const unsure = computeSmartCrop({
    naturalWidth: 1200,
    naturalHeight: 900,
    segmentation: { carCount: 1, clipped: false, confidence: 0.41, box: { xMin: 0.2, yMin: 0.2, xMax: 0.8, yMax: 0.8 } },
  });
  assert.equal(unsure.status, 'fallback_original');
  assert.match(unsure.reason, /unsure/i);
});

test('Smart Crop: manual override survives reload, photo reordering, and price edits when cover stays the same', () => {
  const saved = {
    coverSrc: '/assets/audi-s5-v2/cover-front-left.webp',
    mode: 'manual',
    manualOverride: true,
    frames: {
      card: { fit: 'cover', focalX: 38, focalY: 62, zoom: 112, padded: false },
      hero: { fit: 'cover', focalX: 44, focalY: 58, zoom: 105, padded: false },
      thumb: { fit: 'cover', focalX: 38, focalY: 62, zoom: 112, padded: false },
    },
  };

  // Same cover after reload, gallery reorder, or price edit -> preserved!
  const kept = preserveManualOverrideOnEdit(saved, '/assets/audi-s5-v2/cover-front-left.webp');
  assert.ok(kept);
  assert.equal(kept.manualOverride, true);
  assert.equal(kept.frames.card.focalX, 38);
  assert.equal(kept.frames.hero.focalY, 58);

  // Different cover selected -> cleared so new cover gets fresh Smart Crop
  const cleared = preserveManualOverrideOnEdit(saved, '/assets/audi-s5-v2/rear-three-quarter.webp');
  assert.equal(cleared, null);
});

test('Smart Crop: upscale gate triggers only for genuinely small sources and protects original quality', () => {
  const small = evaluateUpscaleCandidate({ naturalWidth: 640, naturalHeight: 420 });
  assert.equal(small.shouldTryUpscale, true);
  assert.match(small.reason, /keep original if result looks softer/i);

  const hd = evaluateUpscaleCandidate({ naturalWidth: 1600, naturalHeight: 1200 });
  assert.equal(hd.shouldTryUpscale, false);
});

test('Smart Crop: server endpoint requires owner auth and keeps GEMINI_API_KEY strictly server-side', () => {
  const worker = readFileSync(resolve(ROOT, 'owner-worker.mjs'), 'utf8');
  const adminJs = readFileSync(resolve(ROOT, 'public/smart-crop-admin.js'), 'utf8');
  const contracts = readFileSync(resolve(ROOT, 'content-contracts.mjs'), 'utf8');

  assert.match(worker, /if\(path==='\/api\/owner\/smart-crop'\)return handleOwnerSmartCrop/);
  assert.match(worker, /env\.GEMINI_API_KEY/);
  assert.doesNotMatch(adminJs, /GEMINI_API_KEY/);
  assert.match(contracts, /'smartCrop'/);
});

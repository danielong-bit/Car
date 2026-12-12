// Pure Smart Crop segmentation-to-framing math (shared by Cloudflare Worker, Admin UI, and tests).
// Never redraws real listing photos: calculates safe framing from the original photo only.

export const TARGET_RATIOS = {
  card: 4 / 3,   // Mobile stock card
  hero: 16 / 9,  // Desktop hero
  thumb: 4 / 3,  // Gallery thumbnail
};

export const SAFETY_MARGIN = 0.06; // 6% buffer around bumpers, roof, and wheels
export const MIN_CONFIDENCE = 0.65;

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function defaultOriginalFrame() {
  return {
    fit: 'cover',
    focalX: 50,
    focalY: 50,
    zoom: 100,
    padded: false,
  };
}

export function defaultOriginalFrames() {
  return {
    card: defaultOriginalFrame(),
    hero: defaultOriginalFrame(),
    thumb: defaultOriginalFrame(),
  };
}

/**
 * Compute framing for a single target aspect ratio from a normalized car bounding box.
 * Protects bumpers (xMin/xMax), roof (yMin), and wheels (yMax).
 * If `object-fit: cover` would clip any part of the car + margin, returns `fit: 'contain'` with padding.
 */
export function computeTargetFrame({ naturalWidth, naturalHeight, box, targetRatio }) {
  const nw = Number(naturalWidth) || 0;
  const nh = Number(naturalHeight) || 0;
  if (nw <= 0 || nh <= 0 || !box) return defaultOriginalFrame();

  const imgRatio = nw / nh;
  const xMin = clamp(Number(box.xMin), 0, 1);
  const yMin = clamp(Number(box.yMin), 0, 1);
  const xMax = clamp(Number(box.xMax), 0, 1);
  const yMax = clamp(Number(box.yMax), 0, 1);

  const boxW = xMax - xMin;
  const boxH = yMax - yMin;
  if (boxW <= 0.05 || boxH <= 0.05) return defaultOriginalFrame();

  // Visible normalized slice of the image under `object-fit: cover` at zoom=100%
  const visW = imgRatio > targetRatio ? targetRatio / imgRatio : 1;
  const visH = imgRatio < targetRatio ? imgRatio / targetRatio : 1;

  // Required span including safety margin around bumpers, wheels, and roof
  const reqW = Math.min(1, boxW + SAFETY_MARGIN * 2);
  const reqH = Math.min(1, boxH + SAFETY_MARGIN * 2);

  // If cover crop would slice bumpers, wheels, or roof, fit the whole car with padding
  if (reqW > visW + 0.001 || reqH > visH + 0.001) {
    return {
      fit: 'contain',
      focalX: 50,
      focalY: 50,
      zoom: 100,
      padded: true,
    };
  }

  // Otherwise `cover` safely holds the whole car: center focal point on car and clamp within bounds
  const cx = (xMin + xMax) / 2;
  const cy = (yMin + yMax) / 2;

  // Safe zoom that still preserves full padded car inside the viewport (capped 100..118%)
  const maxSafeZoom = Math.min(visW / reqW, visH / reqH);
  const zoom = Math.round(clamp(maxSafeZoom >= 1.08 ? Math.min(maxSafeZoom, 1.16) * 100 : 100, 100, 118));

  // Compute object-position % (0% aligns left/top edge, 100% aligns right/bottom edge)
  const effVisW = visW / (zoom / 100);
  const effVisH = visH / (zoom / 100);

  let focalX = 50;
  if (effVisW < 0.999) {
    const minLeft = Math.max(0, xMax + SAFETY_MARGIN - effVisW);
    const maxLeft = Math.min(1 - effVisW, Math.max(0, xMin - SAFETY_MARGIN));
    const idealLeft = clamp(cx - effVisW / 2, minLeft, Math.max(minLeft, maxLeft));
    focalX = Math.round(clamp((idealLeft / (1 - effVisW)) * 100, 0, 100));
  }

  let focalY = 50;
  if (effVisH < 0.999) {
    const minTop = Math.max(0, yMax + SAFETY_MARGIN - effVisH);
    const maxTop = Math.min(1 - effVisH, Math.max(0, yMin - SAFETY_MARGIN));
    const idealTop = clamp(cy - effVisH / 2, minTop, Math.max(minTop, maxTop));
    focalY = Math.round(clamp((idealTop / (1 - effVisH)) * 100, 0, 100));
  }

  return {
    fit: 'cover',
    focalX,
    focalY,
    zoom,
    padded: false,
  };
}

/**
 * Evaluate segmentation output and generate separate frames for card (4:3), hero (16:9), and thumb (4:3).
 * Falls back to original photo whenever the photo already cuts off the car, has 2+ ambiguous cars, or confidence is low.
 */
export function computeSmartCrop({ naturalWidth, naturalHeight, segmentation }) {
  const seg = segmentation || {};
  const carCount = Number(seg.carCount ?? 0);
  const confidence = Number(seg.confidence ?? 0);
  const clipped = Boolean(seg.clipped);
  const box = seg.box && typeof seg.box === 'object' ? seg.box : null;

  if (carCount > 1) {
    return {
      status: 'fallback_original',
      reason: 'Multiple cars detected — showing original so you can frame manually.',
      mode: 'original',
      confidence,
      carCount,
      clipped,
      box: null,
      frames: defaultOriginalFrames(),
    };
  }

  if (carCount === 0 || !box) {
    return {
      status: 'fallback_original',
      reason: 'Could not clearly isolate a single car — showing original for manual framing.',
      mode: 'original',
      confidence,
      carCount,
      clipped,
      box: null,
      frames: defaultOriginalFrames(),
    };
  }

  if (clipped) {
    return {
      status: 'fallback_original',
      reason: 'Original photo already cuts off part of the car — showing original so you can adjust.',
      mode: 'original',
      confidence,
      carCount,
      clipped: true,
      box,
      frames: defaultOriginalFrames(),
    };
  }

  if (confidence < MIN_CONFIDENCE) {
    return {
      status: 'fallback_original',
      reason: 'Model unsure about car boundaries — showing original so you can adjust.',
      mode: 'original',
      confidence,
      carCount,
      clipped: false,
      box,
      frames: defaultOriginalFrames(),
    };
  }

  const frames = {
    card: computeTargetFrame({ naturalWidth, naturalHeight, box, targetRatio: TARGET_RATIOS.card }),
    hero: computeTargetFrame({ naturalWidth, naturalHeight, box, targetRatio: TARGET_RATIOS.hero }),
    thumb: computeTargetFrame({ naturalWidth, naturalHeight, box, targetRatio: TARGET_RATIOS.thumb }),
  };

  const anyPadded = frames.card.padded || frames.hero.padded || frames.thumb.padded;
  return {
    status: 'smart_ok',
    reason: anyPadded
      ? 'Whole car protected — fitted with padding where crop would clip bumpers, roof, or wheels.'
      : 'Whole car framed — bumpers, wheels, and roof protected.',
    mode: 'smart',
    confidence,
    carCount: 1,
    clipped: false,
    box,
    frames,
  };
}

/**
 * Upscaling policy: only try upscaling for a genuinely small source (< 800x500);
 * always instruct keeping the original if upscaling invents detail or looks softer.
 */
export function evaluateUpscaleCandidate({ naturalWidth, naturalHeight }) {
  const w = Number(naturalWidth) || 0;
  const h = Number(naturalHeight) || 0;
  if (w > 0 && h > 0 && (w < 800 || h < 500)) {
    return {
      shouldTryUpscale: true,
      reason: `Small source (${w}×${h}) — optional upscale eligible; keep original if result looks softer or invents detail.`,
    };
  }
  return {
    shouldTryUpscale: false,
    reason: 'Source resolution is already sufficient; keep original photo.',
  };
}

/**
 * Preserve a manual framing override across reload, photo reordering, and price edits
 * as long as the selected cover photo URL has not changed.
 */
export function preserveManualOverrideOnEdit(prevSmartCrop, currentCoverSrc) {
  if (!prevSmartCrop || !prevSmartCrop.manualOverride) return null;
  const prevSrc = String(prevSmartCrop.coverSrc || '').trim();
  const curSrc = String(currentCoverSrc || '').trim();
  if (!prevSrc || !curSrc || prevSrc !== curSrc) return null;
  return {
    ...prevSmartCrop,
    manualOverride: true,
    mode: prevSmartCrop.mode || 'manual',
    frames: {
      card: { ...defaultOriginalFrame(), ...(prevSmartCrop.frames?.card || {}) },
      hero: { ...defaultOriginalFrame(), ...(prevSmartCrop.frames?.hero || {}) },
      thumb: { ...defaultOriginalFrame(), ...(prevSmartCrop.frames?.thumb || {}) },
    },
  };
}

/**
 * Apply a computed frame object onto an <img> element without redrawing the photo.
 */
export function applyFrameToImage(imgEl, frame) {
  if (!imgEl || !frame) return;
  if (frame.fit === 'contain') {
    imgEl.style.objectFit = 'contain';
    imgEl.style.objectPosition = '50% 50%';
    imgEl.style.transformOrigin = '50% 50%';
    imgEl.style.transform = 'scale(1)';
    imgEl.style.backgroundColor = '#09090b';
  } else {
    const fx = Number(frame.focalX ?? 50);
    const fy = Number(frame.focalY ?? 50);
    const z = Number(frame.zoom ?? 100);
    imgEl.style.objectFit = 'cover';
    imgEl.style.objectPosition = `${fx}% ${fy}%`;
    imgEl.style.transformOrigin = `${fx}% ${fy}%`;
    imgEl.style.transform = `scale(${z / 100})`;
    imgEl.style.backgroundColor = '';
  }
}

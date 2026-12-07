import {photoMeta as lookupPhotoMeta} from './photo-sources.mjs';

const ASPECT_RATIO_WIDE = 1.65;
const ASPECT_RATIO_LANDSCAPE_MIN = 1.12;
const ASPECT_RATIO_SQUARE_MIN = 0.88;

const EXTERIOR_HINT_RE = /exterior|front|rear|three-quarter|quarter|side|profile|hero|main-car|cover|外观/i;
const NON_EXTERIOR_HINT_RE = /interior|seat|cockpit|dash|dashboard|climate|audio|bang|olufsen|infotainment|engine|boot|trunk|cargo|wheel|brake|tyre|tire|内饰|座|引擎|发动机|轮/i;

function resolveDimensions(photo = {}) {
  const meta = photo?.url ? lookupPhotoMeta(photo.url) : null;
  const rawW = Number(photo?.width ?? photo?.naturalWidth ?? meta?.width);
  const rawH = Number(photo?.height ?? photo?.naturalHeight ?? meta?.height);
  if (Number.isFinite(rawW) && rawW > 0 && Number.isFinite(rawH) && rawH > 0) {
    return {width: rawW, height: rawH, known: true};
  }
  return {width: 1600, height: 1000, known: false};
}

function isExteriorCandidate(photo = {}) {
  const category = String(photo?.category || '');
  const url = String(photo?.url || '');
  if (/interior|engine|seat|cockpit|wheel|boot|trunk/i.test(category)) return false;
  if (/exterior/i.test(category)) return true;
  if (NON_EXTERIOR_HINT_RE.test(url)) return false;
  if (EXTERIOR_HINT_RE.test(url)) return true;
  return category.trim() === '';
}

function safeObjectPosition(photo = {}, aspect = 'landscape') {
  if (photo?.framing === 'full') return '50% 50%';
  if (photo?.cropX != null || photo?.cropY != null) {
    const x = Math.max(0, Math.min(100, Number(photo.cropX ?? 50) || 50));
    const y = Math.max(0, Math.min(100, Number(photo.cropY ?? 50) || 50));
    return `${x}% ${y}%`;
  }
  if (aspect === 'portrait') return '50% 35%';
  return '50% 52%';
}

function defaultFrameAspect(aspect) {
  if (aspect === 'portrait') return '3 / 4';
  if (aspect === 'square') return '1 / 1';
  if (aspect === 'wide') return '16 / 9';
  return '16 / 10';
}

function buildSlot(photo, index, {role, span, frameAspect, group}) {
  const {width, height, known} = resolveDimensions(photo);
  const aspect = classifyPhotoAspect(width, height);
  const resolvedFrame = frameAspect || defaultFrameAspect(aspect);
  const isPortrait = aspect === 'portrait';
  const explicitCrop = photo?.cropX != null || photo?.cropY != null || Number(photo?.cropZoom) > 100;
  const objectFit = photo?.framing === 'full' || (isPortrait && !explicitCrop && resolvedFrame !== '3 / 4' && resolvedFrame !== '4 / 5')
    ? 'contain'
    : 'cover';
  return {
    index,
    photo,
    url: photo?.url || '',
    category: photo?.category || '',
    width,
    height,
    dimensionsKnown: known,
    aspect,
    role,
    span,
    group,
    frameAspect: resolvedFrame,
    objectFit,
    objectPosition: safeObjectPosition(photo, aspect),
  };
}

/**
 * Classifies an image's orientation bucket from its pixel dimensions.
 * @param {number|{width?:number,height?:number,naturalWidth?:number,naturalHeight?:number}} width
 * @param {number} [height]
 * @returns {'wide'|'landscape'|'square'|'portrait'}
 */
export function classifyPhotoAspect(width, height) {
  let w = width;
  let h = height;
  if (width && typeof width === 'object') {
    w = width.width ?? width.naturalWidth;
    h = width.height ?? width.naturalHeight;
  }
  const nw = Number(w);
  const nh = Number(h);
  if (!Number.isFinite(nw) || !Number.isFinite(nh) || nw <= 0 || nh <= 0) {
    return 'landscape';
  }
  const ratio = nw / nh;
  if (ratio >= ASPECT_RATIO_WIDE) return 'wide';
  if (ratio > ASPECT_RATIO_LANDSCAPE_MIN) return 'landscape';
  if (ratio >= ASPECT_RATIO_SQUARE_MIN) return 'square';
  return 'portrait';
}

/**
 * Selects the highest-resolution landscape or wide exterior photograph as cover.
 * Falls back cleanly to any landscape/wide, then highest-resolution visible photo.
 * @param {Array<object>} photos
 * @returns {object|null}
 */
export function pickBestCoverPhoto(photos = []) {
  if (!Array.isArray(photos) || !photos.length) return null;
  const candidates = photos
    .map((photo, index) => ({photo, index}))
    .filter(({photo}) => photo && photo.url && photo.visible !== false && !photo.video);
  if (!candidates.length) return null;

  let best = null;
  let bestScore = -Infinity;

  for (const {photo, index} of candidates) {
    const {width, height} = resolveDimensions(photo);
    const aspect = classifyPhotoAspect(width, height);
    const area = width * height;
    const isWideOrLandscape = aspect === 'wide' || aspect === 'landscape';
    const isExterior = isExteriorCandidate(photo);

    let tierScore = 0;
    if (isWideOrLandscape && isExterior) tierScore = 4_000_000_000;
    else if (isWideOrLandscape) tierScore = 3_000_000_000;
    else if (isExterior) tierScore = 2_000_000_000;
    else tierScore = 1_000_000_000;

    const aspectBonus = aspect === 'wide' ? 200_000_000 : aspect === 'landscape' ? 150_000_000 : 0;
    const score = tierScore + aspectBonus + Math.min(area, 50_000_000) - index;
    if (score > bestScore) {
      bestScore = score;
      best = photo;
    }
  }
  return best;
}

/**
 * Builds a Porsche-brochure editorial album plan tailored to photo count and mixed aspects.
 * Preserves heads and bumpers by routing portraits to portrait frames and landscapes to wide frames.
 * @param {Array<object>} photos
 * @returns {{count:number, layout:string, columns:string, slots:Array<object>, groups:object}}
 */
export function buildEditorialAlbumPlan(photos = []) {
  const list = Array.isArray(photos) ? photos.filter(p => p && p.url && p.visible !== false && !p.video) : [];
  const count = list.length;
  const groups = {wide: [], landscape: [], square: [], portrait: []};

  if (count === 0) {
    return {count: 0, layout: 'empty', columns: '1fr', slots: [], groups};
  }

  const analyzed = list.map((photo, index) => {
    const {width, height} = resolveDimensions(photo);
    const aspect = classifyPhotoAspect(width, height);
    return {photo, index, width, height, aspect, area: width * height};
  });

  if (count === 1) {
    const item = analyzed[0];
    const slot = buildSlot(item.photo, 0, {
      role: 'hero',
      span: 'full',
      frameAspect: item.aspect === 'portrait' ? '4 / 5' : item.aspect === 'square' ? '4 / 3' : '16 / 9',
      group: item.aspect,
    });
    groups[item.aspect].push(slot);
    return {count: 1, layout: 'cinematic-hero', columns: '1fr', slots: [slot], groups};
  }

  if (count === 2) {
    const hasMixed = analyzed.some(a => a.aspect === 'portrait') && analyzed.some(a => a.aspect !== 'portrait');
    const bothPortrait = analyzed.every(a => a.aspect === 'portrait');
    const leadFirst = hasMixed && analyzed[0].aspect === 'portrait' ? [analyzed[1], analyzed[0]] : analyzed;

    const slots = leadFirst.map((item, pos) => buildSlot(item.photo, item.index, {
      role: pos === 0 ? 'hero' : 'detail',
      span: bothPortrait ? 'half' : pos === 0 ? 'lead-65' : 'side-35',
      frameAspect: item.aspect === 'portrait' ? '3 / 4' : item.aspect === 'square' ? '1 / 1' : '16 / 10',
      group: item.aspect,
    }));
    for (const slot of slots) groups[slot.aspect].push(slot);
    return {
      count: 2,
      layout: bothPortrait ? 'portrait-duo' : 'golden-split',
      columns: bothPortrait ? '1fr 1fr' : '65fr 35fr',
      slots,
      groups,
    };
  }

  if (count === 3) {
    const bestCover = pickBestCoverPhoto(list);
    const coverIdx = bestCover ? list.indexOf(bestCover) : 0;
    const flagship = analyzed[coverIdx] || analyzed[0];
    const rest = analyzed.filter((_, i) => i !== coverIdx);
    const ordered = [flagship, ...rest];
    const slots = ordered.map((item, pos) => buildSlot(item.photo, item.index, {
      role: pos === 0 ? 'flagship' : 'detail',
      span: pos === 0 ? 'lead-flagship' : 'detail-stack',
      frameAspect: pos === 0
        ? (item.aspect === 'portrait' ? '4 / 5' : '16 / 10')
        : (item.aspect === 'portrait' ? '3 / 4' : item.aspect === 'square' ? '1 / 1' : '16 / 10'),
      group: item.aspect,
    }));
    for (const slot of slots) groups[slot.aspect].push(slot);
    return {
      count: 3,
      layout: 'flagship-stack',
      columns: '1.35fr 1fr',
      slots,
      groups,
    };
  }

  // 4+ photos: group landscapes/wide into wide showcase slots and portraits into portrait frames
  const bestCover = pickBestCoverPhoto(list);
  const coverIdx = bestCover ? list.indexOf(bestCover) : 0;
  const flagship = analyzed[coverIdx] || analyzed[0];
  const remaining = analyzed.filter((_, i) => i !== coverIdx);

  const widePool = remaining.filter(a => a.aspect === 'wide' || a.aspect === 'landscape');
  const squarePool = remaining.filter(a => a.aspect === 'square');
  const portraitPool = remaining.filter(a => a.aspect === 'portrait');

  const slots = [];
  const flagshipSlot = buildSlot(flagship.photo, flagship.index, {
    role: 'hero',
    span: flagship.aspect === 'portrait' ? 'portrait-hero' : 'full',
    frameAspect: flagship.aspect === 'portrait' ? '4 / 5' : '16 / 9',
    group: flagship.aspect,
  });
  slots.push(flagshipSlot);

  for (let i = 0; i < widePool.length; i++) {
    const item = widePool[i];
    const isLeadRow = i === 0 && widePool.length % 2 === 1;
    slots.push(buildSlot(item.photo, item.index, {
      role: 'showcase',
      span: isLeadRow ? 'wide' : 'half',
      frameAspect: item.aspect === 'wide' ? '16 / 9' : '16 / 10',
      group: item.aspect,
    }));
  }

  for (let i = 0; i < portraitPool.length; i++) {
    const item = portraitPool[i];
    slots.push(buildSlot(item.photo, item.index, {
      role: 'portrait',
      span: portraitPool.length >= 3 ? 'third' : 'half',
      frameAspect: '3 / 4',
      group: 'portrait',
    }));
  }

  for (let i = 0; i < squarePool.length; i++) {
    const item = squarePool[i];
    slots.push(buildSlot(item.photo, item.index, {
      role: 'detail',
      span: 'half',
      frameAspect: '1 / 1',
      group: 'square',
    }));
  }

  for (const slot of slots) groups[slot.aspect].push(slot);

  return {
    count,
    layout: 'editorial-bento',
    columns: 'repeat(12, minmax(0, 1fr))',
    slots,
    groups,
  };
}

/**
 * Selects a poster layout mode and safe text zone so ad typography never overlaps the car body.
 * @param {object} [photoMeta]
 * @returns {{mode:'full-bleed'|'editorial-split', textZone:string, safeAspect:string}}
 */
export function choosePosterLayout(photoMeta = {}) {
  const {width, height} = resolveDimensions(photoMeta);
  const aspect = photoMeta?.aspect || classifyPhotoAspect(width, height);
  const ratio = width / height;
  const targetFormat = String(photoMeta?.targetFormat || photoMeta?.format || '').toLowerCase();
  const hasClearSky = Boolean(photoMeta?.hasClearSky);
  const hasClearGround = Boolean(photoMeta?.hasClearGround);
  const carBounds = photoMeta?.carBounds;

  if (carBounds && typeof carBounds === 'object') {
    const topClear = Number(carBounds.top ?? 0);
    const bottomClear = 1 - Number(carBounds.bottom ?? 1);
    if (topClear >= 0.28 && bottomClear >= 0.22) {
      return {mode: 'full-bleed', textZone: 'top-and-bottom', safeAspect: defaultFrameAspect(aspect).replace(/\s+/g, '')};
    }
    if (topClear >= 0.30) {
      return {mode: 'full-bleed', textZone: 'top', safeAspect: defaultFrameAspect(aspect).replace(/\s+/g, '')};
    }
    if (bottomClear >= 0.30) {
      return {mode: 'full-bleed', textZone: 'bottom', safeAspect: defaultFrameAspect(aspect).replace(/\s+/g, '')};
    }
  }

  if (hasClearSky && (aspect === 'wide' || aspect === 'landscape')) {
    return {
      mode: 'full-bleed',
      textZone: hasClearGround ? 'top-and-bottom' : 'top',
      safeAspect: aspect === 'wide' ? '16:9' : '16:10',
    };
  }

  if ((targetFormat === '9:16' || targetFormat === 'reels' || targetFormat === 'story') && ratio >= 1.45) {
    return {
      mode: 'editorial-split',
      textZone: 'top-and-bottom',
      safeAspect: aspect === 'wide' ? '16:9' : '16:10',
    };
  }

  if (aspect === 'portrait') {
    return {
      mode: 'editorial-split',
      textZone: 'split-bottom',
      safeAspect: '3:4',
    };
  }

  if (aspect === 'square') {
    return {
      mode: 'editorial-split',
      textZone: targetFormat === '1:1' ? 'split-top' : 'split-bottom',
      safeAspect: '1:1',
    };
  }

  return {
    mode: 'editorial-split',
    textZone: 'split-bottom',
    safeAspect: aspect === 'wide' ? '16:9' : '16:10',
  };
}

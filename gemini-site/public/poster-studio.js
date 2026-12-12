/* Danny Recond Select — Buyer-Side Apple Obsidian Poster Studio
 * Pure HTML5 Canvas poster generator (1:1 Feed/Profile & 4:5 Facebook Ads)
 * Pulls live vehicle data, existing gallery photos, and Danny's fixed branding.
 */
(function () {
  'use strict';

  const BRAND = {
    name: 'Danny Ong',
    phone: '012-568 6528',
    brandTitle: 'DANNY RECOND SELECT',
    avatarSrc: '/assets/danny-recon-profile.png',
    logoWhiteSrc: '/assets/brand-symbol-white.png',
    cta: 'WhatsApp Danny for quotation, monthly instalments & viewing.',
  };

  const FONT_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif';
  const imgCache = new Map();

  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imgCache.has(src)) return imgCache.get(src);
    const p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imgCache.set(src, p);
    return p;
  }

  function drawCover(ctx, img, x, y, w, h, fx = 0.5, fy = 0.5, zoom = 1.0, offsetX = 0, offsetY = 0) {
    if (!img || !img.width || !img.height) return;
    const sc = Math.max(w / img.width, h / img.height) * zoom;
    const dw = img.width * sc;
    const dh = img.height * sc;
    ctx.drawImage(img, x + (w - dw) * fx + offsetX, y + (h - dh) * fy + offsetY, dw, dh);
  }

  function formatRM(n) {
    const num = Number(n);
    if (!Number.isFinite(num) || num <= 0) return 'POA';
    return 'RM ' + Math.round(num).toLocaleString('en-MY');
  }

  function formatMileage(m) {
    if (m == null || m === '') return '';
    const s = String(m).trim();
    if (/km/i.test(s)) return s;
    const num = Number(s.replace(/[^0-9.]/g, ''));
    return Number.isFinite(num) && num > 0 ? `${Math.round(num).toLocaleString('en-MY')} km` : s;
  }

  function formatGrade(v) {
    const g = v.grade || v.auctionGrade || v.auction_grade || '';
    const ig = v.interiorGrade || v.interior_grade || '';
    const gStr = String(g || '').trim();
    const igStr = String(ig || '').trim();
    if (gStr && igStr && !gStr.includes('/')) return `${gStr} / ${igStr}`;
    return gStr || '';
  }

  function normalizePhotos(vehicle) {
    const raw = [];
    const push = (src, category = '', caption = '') => {
      if (!src || typeof src !== 'string') return;
      const clean = src.trim();
      if (!clean || raw.some((x) => x.url === clean)) return;
      raw.push({ url: clean, category: String(category || ''), caption: String(caption || '') });
    };
    if (vehicle.image) push(vehicle.image, 'Exterior', 'Hero');
    if (vehicle.coverImage) push(vehicle.coverImage, 'Exterior', 'Hero');
    const list = Array.isArray(vehicle.gallery) ? vehicle.gallery
      : (Array.isArray(vehicle.photos) ? vehicle.photos : []);
    for (const item of list) {
      if (typeof item === 'string') push(item);
      else if (item && typeof item === 'object') {
        push(item.url || item.src || item.image || '', item.category || item.group || '', item.caption || item.label || '');
      }
    }
    return raw;
  }

  function isMeaningfulCaption(cap) {
    const c = String(cap || '').trim();
    return Boolean(c && !/^(hero|photo|image|img|picture|\d+)$/i.test(c));
  }

  function pickDefaultHighlights(vehicle, photos) {
    const heroUrl = photos[0]?.url || '';
    const others = photos.filter((p) => p.url !== heroUrl);
    const interior = others.find((p) => /interior|cabin|seat|cockpit/i.test(p.category + ' ' + p.caption)) || others[0] || photos[0] || null;
    const engineOrDetail = others.find((p) => p !== interior && /engine|power|wheel|brake|kit|detail/i.test(p.category + ' ' + p.caption))
      || others.find((p) => p !== interior)
      || interior;

    const highlights = Array.isArray(vehicle.highlights) ? vehicle.highlights : [];
    const h1Title = (interior && isMeaningfulCaption(interior.caption))
      ? interior.caption
      : (highlights[0] || 'Signature Interior');
    const h2Title = (engineOrDetail && isMeaningfulCaption(engineOrDetail.caption))
      ? engineOrDetail.caption
      : (vehicle.engine || highlights[1] || 'Performance Spec');

    return [
      {
        photoUrl: interior ? interior.url : heroUrl,
        eyebrow: interior && /interior|cabin|seat/i.test(interior.category) ? 'Interior Highlight' : 'Key Highlight',
        title: String(h1Title).slice(0, 34),
        fx: 50,
        fy: 45,
        zoom: 1.0,
      },
      {
        photoUrl: engineOrDetail ? engineOrDetail.url : heroUrl,
        eyebrow: engineOrDetail && /engine/i.test(engineOrDetail.category) ? 'Powertrain' : 'Spec Highlight',
        title: String(h2Title).slice(0, 34),
        fx: 50,
        fy: 45,
        zoom: 1.0,
      },
    ];
  }

  function buildPosterDefaults(vehicle) {
    const photos = normalizePhotos(vehicle || {});
    const [h1, h2] = pickDefaultHighlights(vehicle || {}, photos);
    const year = vehicle?.year ? String(vehicle.year).trim() : '';
    const brand = vehicle?.brand || vehicle?.make || '';
    const model = vehicle?.model || vehicle?.title || 'Recond Vehicle';
    const fullTitle = [year, brand, model].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    const origin = (vehicle?.origin || 'Japan Spec').toUpperCase();
    const portraitEl = typeof document !== 'undefined' ? document.getElementById('dannyPortraitImg') : null;
    const liveAvatar = portraitEl && portraitEl.getAttribute('src') ? portraitEl.getAttribute('src') : BRAND.avatarSrc;

    return {
      vehicleId: vehicle?.id || 'vehicle',
      title: fullTitle,
      price: Number(vehicle?.price ?? vehicle?.priceRm ?? 0),
      mileage: formatMileage(vehicle?.mileage),
      grade: formatGrade(vehicle || {}),
      originTag: `SHAH ALAM · ${origin.includes('SPEC') ? origin : origin + ' SPEC'}`,
      heroUrl: photos[0]?.url || '',
      cutoutUrl: vehicle?.posterCutoutUrl || '',
      photos,
      ratio: '1:1', // '1:1' (1080x1080) or '4:5' (1080x1350)
      highlightCount: photos.length >= 2 ? 2 : 0, // 0 = Hide, 1, or 2
      showPrice: Number(vehicle?.price ?? vehicle?.priceRm ?? 0) > 0,
      carXOffset: 0,
      carYOffset: 40,
      carZoom: 1.06,
      h1,
      h2,
      avatarSrc: liveAvatar,
      logoWhiteSrc: BRAND.logoWhiteSrc,
      agentName: BRAND.name,
      agentPhone: BRAND.phone,
      cta: BRAND.cta,
    };
  }

  async function renderToCanvas(canvas, st) {
    const W = 1080;
    const H = st.ratio === '4:5' ? 1350 : 1080;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');
    const extraH = H - 1080; // 0 for 1:1, 270 for 4:5

    const [heroImg, h1Img, h2Img, cutoutImg, avatarImg, logoImg] = await Promise.all([
      loadImage(st.heroUrl),
      st.highlightCount >= 1 ? loadImage(st.h1.photoUrl) : Promise.resolve(null),
      st.highlightCount >= 2 ? loadImage(st.h2.photoUrl) : Promise.resolve(null),
      st.cutoutUrl ? loadImage(st.cutoutUrl) : Promise.resolve(null),
      loadImage(st.avatarSrc),
      loadImage(st.logoWhiteSrc),
    ]);

    // 1. Deep Apple Obsidian base
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, W, H);

    // 2. Hero car photo — unrestricted X/Y/Zoom positioning so any car framing fits cleanly
    const footerY = 845 + extraH;
    const heroXShift = Number(st.carXOffset) || 0;
    const heroYShift = Number(st.carYOffset) || 0;
    const heroZoom = Math.max(0.7, Math.min(2.5, Number(st.carZoom) || 1.06));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, footerY);
    ctx.clip();
    drawCover(ctx, heroImg, 0, 0, W, footerY, 0.5, 0.5, heroZoom, heroXShift, heroYShift);
    ctx.restore();

    // 3. Seamless top obsidian gradient (minimal when highlights are hidden)
    const topGradH = st.highlightCount > 0 ? 395 + Math.round(extraH * 0.22) : 148;
    const topGrad = ctx.createLinearGradient(0, 0, 0, topGradH);
    topGrad.addColorStop(0, '#09090b');
    topGrad.addColorStop(st.highlightCount > 0 ? 0.42 : 0.35, st.highlightCount > 0 ? 'rgba(9,9,11,0.96)' : 'rgba(9,9,11,0.82)');
    topGrad.addColorStop(0.76, st.highlightCount > 0 ? 'rgba(9,9,11,0.68)' : 'rgba(9,9,11,0.32)');
    topGrad.addColorStop(1, 'rgba(9,9,11,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, topGradH);

    // 4. Top micro-brand header
    ctx.save();
    ctx.textAlign = 'left';
    if (logoImg) ctx.drawImage(logoImg, 56, 36, 36, 26);
    ctx.fillStyle = '#e4e4e7';
    ctx.font = `700 18px ${FONT_STACK}`;
    ctx.fillText(BRAND.brandTitle, logoImg ? 104 : 56, 55);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#71717a';
    ctx.font = `600 16px ${FONT_STACK}`;
    ctx.fillText(st.originTag || 'SHAH ALAM · JAPAN SPEC', W - 56, 55);
    ctx.restore();

    // 5. Compact Apple Obsidian highlight cards with per-card pan/zoom controls
    const drawHighlight = (img, x, y, w, h, slot) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 10;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 20);
      ctx.fillStyle = 'rgba(24,24,27,0.82)';
      ctx.fill();
      ctx.restore();

      const hasText = Boolean(String(slot.eyebrow || '').trim() || String(slot.title || '').trim());
      const fx = Math.max(0, Math.min(1, (Number(slot.fx ?? 50)) / 100));
      const fy = Math.max(0, Math.min(1, (Number(slot.fy ?? 45)) / 100));
      const zoom = Math.max(1.0, Math.min(2.6, Number(slot.zoom) || 1.0));

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 20);
      ctx.clip();
      drawCover(ctx, img, x, y, w, h, fx, fy, zoom);
      if (hasText) {
        const scrim = ctx.createLinearGradient(x, y + h * 0.25, x, y + h);
        scrim.addColorStop(0, 'rgba(9,9,11,0.05)');
        scrim.addColorStop(0.55, 'rgba(9,9,11,0.58)');
        scrim.addColorStop(1, 'rgba(9,9,11,0.88)');
        ctx.fillStyle = scrim;
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 20);
      ctx.stroke();

      if (hasText) {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#a1a1aa';
        ctx.font = `600 15px ${FONT_STACK}`;
        ctx.fillText(String(slot.eyebrow || '').toUpperCase(), x + 18, y + h - 42, w - 36);
        ctx.fillStyle = '#fafafa';
        ctx.font = `700 22px ${FONT_STACK}`;
        ctx.fillText(String(slot.title || ''), x + 18, y + h - 16, w - 36);
        ctx.restore();
      }
    };

    const cardY = 92 + Math.round(extraH * 0.06);
    const cardH = st.ratio === '4:5' ? 196 : 168;
    if (st.highlightCount === 2) {
      drawHighlight(h1Img, 56, cardY, 466, cardH, st.h1);
      drawHighlight(h2Img, 558, cardY, 466, cardH, st.h2);
    } else if (st.highlightCount === 1) {
      drawHighlight(h1Img, 180, cardY, 720, cardH + 16, st.h1);
    }

    // Optional Layer 3: Pre-generated transparent car cutout if present
    if (cutoutImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, footerY);
      ctx.clip();
      drawCover(ctx, cutoutImg, 0, 0, W, footerY, 0.5, 0.5, heroZoom, heroXShift, heroYShift);
      ctx.restore();
    }

    // 6. Smooth bottom obsidian gradient strictly beneath the tires
    const botGradTop = footerY - 90;
    const botGrad = ctx.createLinearGradient(0, botGradTop, 0, footerY);
    botGrad.addColorStop(0, 'rgba(9,9,11,0)');
    botGrad.addColorStop(0.6, 'rgba(9,9,11,0.84)');
    botGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, botGradTop, W, 92);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, footerY, W, H - footerY);

    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(56, footerY - 9, W - 112, 1);

    // 7. LEFT FOOTER: Danny Circular Avatar + Dark Logo Badge + Name + Phone
    const cx = 148;
    const cy = footerY + 79;
    const r = 62;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      drawCover(ctx, avatarImg, cx - r, cy - r, r * 2, r * 2, 0.5, 0.18, 1.0);
    } else {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.restore();

    if (logoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx + 44, cy + 42, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#18181b';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.stroke();
      ctx.drawImage(logoImg, cx + 31, cy + 32, 26, 19);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 28px ${FONT_STACK}`;
    ctx.fillText(st.agentName, cx, footerY + 173);
    ctx.fillStyle = '#a1a1aa';
    ctx.font = `500 21px ${FONT_STACK}`;
    ctx.fillText(st.agentPhone, cx, footerY + 203);

    // Vertical Hairline Divider
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(262, footerY + 17, 1.5, 188);

    // 8. RIGHT FOOTER: Vehicle Title + Dynamic Spec Columns + CTA
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 44px ${FONT_STACK}`;
    ctx.fillText(st.title, 302, footerY + 57, 720);

    const cols = [];
    if (st.showPrice && st.price > 0) cols.push({ label: 'PRICE', value: formatRM(st.price) });
    if (st.mileage) cols.push({ label: 'MILEAGE', value: st.mileage });
    if (st.grade) cols.push({ label: 'GRADE', value: st.grade });
    if (!cols.length) cols.push({ label: 'PRICE', value: 'Ask for Quote' });

    const colStart = 302;
    const colSpan = 720;
    const positions = cols.length === 3
      ? [302, 610, 845]
      : cols.length === 2
        ? [302, 650]
        : [302];

    cols.forEach((col, i) => {
      const x = positions[i] ?? (colStart + i * Math.floor(colSpan / cols.length));
      ctx.fillStyle = '#71717a';
      ctx.font = `600 17px ${FONT_STACK}`;
      ctx.fillText(col.label, x, footerY + 99);
      ctx.fillStyle = '#fafafa';
      ctx.font = `700 ${cols.length <= 2 ? 46 : 40}px ${FONT_STACK}`;
      ctx.fillText(col.value, x, footerY + 147, 290);
    });

    ctx.fillStyle = '#a1a1aa';
    ctx.font = `400 21px ${FONT_STACK}`;
    ctx.fillText(st.cta, 302, footerY + 195, 720);
  }

  // === BUYER-SIDE MODAL UI ===
  let activeState = null;
  let lastTriggerEl = null;
  let renderSeq = 0;

  function ensureStyles() {
    if (document.getElementById('dannyPosterStyles')) return;
    const style = document.createElement('style');
    style.id = 'dannyPosterStyles';
    style.textContent = `
      #dannyPosterModal { position:fixed; inset:0; z-index:95; display:none; align-items:center; justify-content:center; padding:12px; background:rgba(0,0,0,0.78); backdrop-filter:blur(16px); -webkit-backdrop-filter:blur(16px); }
      #dannyPosterModal.is-open { display:flex; }
      .dp-sheet { width:100%; max-width:980px; max-height:92vh; overflow-y:auto; border-radius:24px; background:#0c0c0f; color:#fafafa; border:1px solid rgba(255,255,255,0.12); box-shadow:0 30px 90px rgba(0,0,0,0.65); display:flex; flex-direction:column; font-family:${FONT_STACK}; }
      .dp-head { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:14px 18px; border-bottom:1px solid rgba(255,255,255,0.08); position:sticky; top:0; background:rgba(12,12,15,0.92); backdrop-filter:blur(12px); z-index:4; }
      .dp-title { font-size:15px; font-weight:700; letter-spacing:-0.01em; margin:0; }
      .dp-sub { font-size:11px; color:#a1a1aa; margin:2px 0 0; }
      .dp-close { width:40px; height:40px; min-width:40px; border-radius:999px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.06); color:#fff; font-size:20px; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; }
      .dp-close:hover { background:rgba(255,255,255,0.14); }
      .dp-body { display:grid; grid-template-columns:1fr; gap:16px; padding:16px 18px 20px; }
      @media (min-width: 820px) { .dp-body.has-custom { grid-template-columns:minmax(0,1fr) minmax(0,1fr); align-items:start; } }
      .dp-preview-col { display:flex; flex-direction:column; align-items:center; gap:12px; position:sticky; top:76px; }
      .dp-canvas-wrap { width:100%; max-width:440px; border-radius:16px; overflow:hidden; border:1px solid rgba(255,255,255,0.12); background:#09090b; box-shadow:0 16px 40px rgba(0,0,0,0.45); }
      .dp-canvas-wrap canvas { display:block; width:100%; height:auto; }
      .dp-actions { width:100%; max-width:440px; display:flex; flex-wrap:wrap; gap:8px; }
      .dp-btn { min-height:44px; padding:0 16px; border-radius:999px; font-size:13px; font-weight:700; cursor:pointer; border:1px solid rgba(255,255,255,0.14); background:rgba(255,255,255,0.08); color:#fff; display:inline-flex; align-items:center; justify-content:center; gap:6px; flex:1 1 130px; transition:background 150ms, transform 120ms; }
      .dp-btn:hover { background:rgba(255,255,255,0.15); }
      .dp-btn:active { transform:scale(0.98); }
      .dp-btn-primary { background:#ffffff; color:#09090b; border-color:#ffffff; }
      .dp-btn-primary:hover { background:#e4e4e7; }
      .dp-btn-wa { background:#10b981; color:#052e16; border-color:#10b981; }
      .dp-btn-wa:hover { background:#34d399; }
      .dp-pills { display:flex; gap:6px; width:100%; max-width:440px; }
      .dp-pill { flex:1; min-height:40px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.04); color:#d4d4d8; font-size:12px; font-weight:600; cursor:pointer; }
      .dp-pill[aria-pressed="true"] { background:#ffffff; color:#09090b; border-color:#ffffff; }
      .dp-custom-panel { display:none; flex-direction:column; gap:14px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.09); border-radius:18px; padding:14px; }
      .dp-custom-panel.is-open { display:flex; }
      .dp-section { display:flex; flex-direction:column; gap:8px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.08); }
      .dp-section:first-child { padding-top:0; border-top:none; }
      .dp-field { display:flex; flex-direction:column; gap:5px; }
      .dp-label { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; color:#a1a1aa; display:flex; justify-content:space-between; align-items:center; }
      .dp-reset-btn { font-size:11px; font-weight:600; color:#38bdf8; background:none; border:none; padding:2px 6px; cursor:pointer; text-transform:none; letter-spacing:0; }
      .dp-reset-btn:hover { text-decoration:underline; }
      .dp-input { width:100%; min-height:38px; padding:7px 10px; border-radius:10px; border:1px solid rgba(255,255,255,0.14); background:#18181b; color:#fff; font-size:13px; box-sizing:border-box; }
      .dp-row { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
      .dp-row-3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; }
      .dp-thumbs { display:grid; grid-template-columns:repeat(6, 1fr); gap:6px; max-height:142px; overflow-y:auto; padding-right:2px; }
      .dp-thumb { aspect-ratio:4/3; border-radius:8px; overflow:hidden; border:2px solid transparent; padding:0; cursor:pointer; background:#18181b; }
      .dp-thumb[aria-pressed="true"] { border-color:#38bdf8; }
      .dp-thumb img { width:100%; height:100%; object-fit:cover; display:block; }
      .dp-toggle-row { display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:13px; color:#e4e4e7; }
      .dp-range { width:100%; accent-color:#38bdf8; }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    ensureStyles();
    let modal = document.getElementById('dannyPosterModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'dannyPosterModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'dpModalTitle');
    modal.innerHTML = `
      <div class="dp-sheet">
        <div class="dp-head">
          <div>
            <h2 id="dpModalTitle" class="dp-title">Share Poster</h2>
            <p class="dp-sub">Danny Recond Select · Ready for Facebook &amp; WhatsApp</p>
          </div>
          <button type="button" id="dpCloseBtn" class="dp-close" aria-label="Close poster studio">×</button>
        </div>
        <div id="dpBody" class="dp-body">
          <div class="dp-preview-col">
            <div class="dp-canvas-wrap"><canvas id="dpCanvas" width="1080" height="1080"></canvas></div>
            <div class="dp-pills" role="group" aria-label="Poster aspect ratio">
              <button type="button" class="dp-pill" data-dp-ratio="1:1" aria-pressed="true">1:1 Feed / Profile</button>
              <button type="button" class="dp-pill" data-dp-ratio="4:5" aria-pressed="false">4:5 Facebook Ads</button>
            </div>
            <div class="dp-actions">
              <button type="button" id="dpDownloadBtn" class="dp-btn dp-btn-primary">Download PNG</button>
              <button type="button" id="dpShareBtn" class="dp-btn dp-btn-wa">Share</button>
              <button type="button" id="dpCustomizeToggle" class="dp-btn" aria-expanded="false" aria-controls="dpCustomPanel">Customize</button>
            </div>
          </div>

          <div id="dpCustomPanel" class="dp-custom-panel">
            <div class="dp-section">
              <div class="dp-label"><span>Highlights</span></div>
              <div class="dp-pills" role="group" aria-label="Highlight card count">
                <button type="button" class="dp-pill" data-dp-hl="2" aria-pressed="true">2 Cards</button>
                <button type="button" class="dp-pill" data-dp-hl="1" aria-pressed="false">1 Card</button>
                <button type="button" class="dp-pill" data-dp-hl="0" aria-pressed="false">Hide</button>
              </div>
              <label class="dp-toggle-row">
                <span>Show Price on Poster</span>
                <input id="dpShowPrice" type="checkbox" checked />
              </label>
            </div>

            <div class="dp-section">
              <div class="dp-label">
                <span>Main Car Photo</span>
                <button type="button" id="dpResetCarBtn" class="dp-reset-btn">Reset</button>
              </div>
              <div class="dp-row-3">
                <div class="dp-field">
                  <label class="dp-label" for="dpCarY"><span>Up / Down</span><span id="dpCarYVal">+40</span></label>
                  <input id="dpCarY" type="range" min="-450" max="450" step="5" value="40" class="dp-range" />
                </div>
                <div class="dp-field">
                  <label class="dp-label" for="dpCarX"><span>Left / Right</span><span id="dpCarXVal">0</span></label>
                  <input id="dpCarX" type="range" min="-360" max="360" step="5" value="0" class="dp-range" />
                </div>
                <div class="dp-field">
                  <label class="dp-label" for="dpCarZoom"><span>Zoom</span><span id="dpCarZoomVal">1.06×</span></label>
                  <input id="dpCarZoom" type="range" min="0.80" max="2.20" step="0.02" value="1.06" class="dp-range" />
                </div>
              </div>
              <div id="dpHeroThumbs" class="dp-thumbs"></div>
            </div>

            <div id="dpSlot1Box" class="dp-section">
              <div class="dp-label">
                <span>Highlight 1 (Left)</span>
                <button type="button" id="dpResetH1Btn" class="dp-reset-btn">Reset</button>
              </div>
              <div class="dp-row">
                <input id="dpH1Eye" type="text" class="dp-input" placeholder="Eyebrow (e.g. Interior)" />
                <input id="dpH1Title" type="text" class="dp-input" placeholder="Headline" />
              </div>
              <div class="dp-row-3">
                <div class="dp-field">
                  <label class="dp-label" for="dpH1Y"><span>Up / Down</span><span id="dpH1YVal">45%</span></label>
                  <input id="dpH1Y" type="range" min="0" max="100" step="2" value="45" class="dp-range" />
                </div>
                <div class="dp-field">
                  <label class="dp-label" for="dpH1X"><span>Left / Right</span><span id="dpH1XVal">50%</span></label>
                  <input id="dpH1X" type="range" min="0" max="100" step="2" value="50" class="dp-range" />
                </div>
                <div class="dp-field">
                  <label class="dp-label" for="dpH1Zoom"><span>Zoom</span><span id="dpH1ZoomVal">1.00×</span></label>
                  <input id="dpH1Zoom" type="range" min="1.00" max="2.40" step="0.05" value="1.00" class="dp-range" />
                </div>
              </div>
              <div id="dpSlot1Thumbs" class="dp-thumbs"></div>
            </div>

            <div id="dpSlot2Box" class="dp-section">
              <div class="dp-label">
                <span>Highlight 2 (Right)</span>
                <button type="button" id="dpResetH2Btn" class="dp-reset-btn">Reset</button>
              </div>
              <div class="dp-row">
                <input id="dpH2Eye" type="text" class="dp-input" placeholder="Eyebrow (e.g. Powertrain)" />
                <input id="dpH2Title" type="text" class="dp-input" placeholder="Headline" />
              </div>
              <div class="dp-row-3">
                <div class="dp-field">
                  <label class="dp-label" for="dpH2Y"><span>Up / Down</span><span id="dpH2YVal">45%</span></label>
                  <input id="dpH2Y" type="range" min="0" max="100" step="2" value="45" class="dp-range" />
                </div>
                <div class="dp-field">
                  <label class="dp-label" for="dpH2X"><span>Left / Right</span><span id="dpH2XVal">50%</span></label>
                  <input id="dpH2X" type="range" min="0" max="100" step="2" value="50" class="dp-range" />
                </div>
                <div class="dp-field">
                  <label class="dp-label" for="dpH2Zoom"><span>Zoom</span><span id="dpH2ZoomVal">1.00×</span></label>
                  <input id="dpH2Zoom" type="range" min="1.00" max="2.40" step="0.05" value="1.00" class="dp-range" />
                </div>
              </div>
              <div id="dpSlot2Thumbs" class="dp-thumbs"></div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const scheduleRender = () => {
      if (!activeState) return;
      const mySeq = ++renderSeq;
      const canvas = document.getElementById('dpCanvas');
      renderToCanvas(canvas, activeState).catch(() => {});
      if (mySeq !== renderSeq) return;
    };

    const closeModal = () => {
      modal.classList.remove('is-open');
      if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
        lastTriggerEl.focus();
      }
    };

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    modal.querySelector('#dpCloseBtn').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        e.stopPropagation();
        closeModal();
      }
    });

    modal.querySelectorAll('[data-dp-ratio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeState) return;
        activeState.ratio = btn.getAttribute('data-dp-ratio');
        modal.querySelectorAll('[data-dp-ratio]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        scheduleRender();
      });
    });

    modal.querySelectorAll('[data-dp-hl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeState) return;
        activeState.highlightCount = Number(btn.getAttribute('data-dp-hl'));
        modal.querySelectorAll('[data-dp-hl]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        modal.querySelector('#dpSlot1Box').style.display = activeState.highlightCount >= 1 ? 'flex' : 'none';
        modal.querySelector('#dpSlot2Box').style.display = activeState.highlightCount >= 2 ? 'flex' : 'none';
        scheduleRender();
      });
    });

    const customBtn = modal.querySelector('#dpCustomizeToggle');
    const customPanel = modal.querySelector('#dpCustomPanel');
    const dpBody = modal.querySelector('#dpBody');
    customBtn.addEventListener('click', () => {
      const open = !customPanel.classList.contains('is-open');
      customPanel.classList.toggle('is-open', open);
      dpBody.classList.toggle('has-custom', open);
      customBtn.setAttribute('aria-expanded', String(open));
      customBtn.textContent = open ? 'Hide Customize' : 'Customize';
    });

    // Main Car sliders + Reset
    const carYInput = modal.querySelector('#dpCarY');
    const carYVal = modal.querySelector('#dpCarYVal');
    const carXInput = modal.querySelector('#dpCarX');
    const carXVal = modal.querySelector('#dpCarXVal');
    const carZoomInput = modal.querySelector('#dpCarZoom');
    const carZoomVal = modal.querySelector('#dpCarZoomVal');

    const syncCarReadouts = () => {
      carYInput.value = String(activeState.carYOffset);
      carYVal.textContent = (activeState.carYOffset > 0 ? '+' : '') + activeState.carYOffset;
      carXInput.value = String(activeState.carXOffset);
      carXVal.textContent = (activeState.carXOffset > 0 ? '+' : '') + activeState.carXOffset;
      carZoomInput.value = String(activeState.carZoom);
      carZoomVal.textContent = activeState.carZoom.toFixed(2) + '×';
    };

    carYInput.addEventListener('input', () => {
      if (!activeState) return;
      activeState.carYOffset = Number(carYInput.value);
      syncCarReadouts();
      scheduleRender();
    });
    carXInput.addEventListener('input', () => {
      if (!activeState) return;
      activeState.carXOffset = Number(carXInput.value);
      syncCarReadouts();
      scheduleRender();
    });
    carZoomInput.addEventListener('input', () => {
      if (!activeState) return;
      activeState.carZoom = Number(carZoomInput.value);
      syncCarReadouts();
      scheduleRender();
    });
    modal.querySelector('#dpResetCarBtn').addEventListener('click', () => {
      if (!activeState) return;
      activeState.carXOffset = 0;
      activeState.carYOffset = 40;
      activeState.carZoom = 1.06;
      syncCarReadouts();
      scheduleRender();
    });

    // Highlight 1 & 2 text + pan/zoom sliders + Reset
    const bindSlotControls = (slotKey, prefix) => {
      const eyeEl = modal.querySelector(`#${prefix}Eye`);
      const titleEl = modal.querySelector(`#${prefix}Title`);
      const yEl = modal.querySelector(`#${prefix}Y`);
      const yVal = modal.querySelector(`#${prefix}YVal`);
      const xEl = modal.querySelector(`#${prefix}X`);
      const xVal = modal.querySelector(`#${prefix}XVal`);
      const zEl = modal.querySelector(`#${prefix}Zoom`);
      const zVal = modal.querySelector(`#${prefix}ZoomVal`);

      const syncSlot = () => {
        const s = activeState[slotKey];
        eyeEl.value = s.eyebrow;
        titleEl.value = s.title;
        yEl.value = String(s.fy);
        yVal.textContent = `${s.fy}%`;
        xEl.value = String(s.fx);
        xVal.textContent = `${s.fx}%`;
        zEl.value = String(s.zoom);
        zVal.textContent = `${s.zoom.toFixed(2)}×`;
      };

      eyeEl.addEventListener('input', () => { if (activeState) { activeState[slotKey].eyebrow = eyeEl.value; scheduleRender(); } });
      titleEl.addEventListener('input', () => { if (activeState) { activeState[slotKey].title = titleEl.value; scheduleRender(); } });
      yEl.addEventListener('input', () => { if (activeState) { activeState[slotKey].fy = Number(yEl.value); yVal.textContent = `${activeState[slotKey].fy}%`; scheduleRender(); } });
      xEl.addEventListener('input', () => { if (activeState) { activeState[slotKey].fx = Number(xEl.value); xVal.textContent = `${activeState[slotKey].fx}%`; scheduleRender(); } });
      zEl.addEventListener('input', () => { if (activeState) { activeState[slotKey].zoom = Number(zEl.value); zVal.textContent = `${activeState[slotKey].zoom.toFixed(2)}×`; scheduleRender(); } });

      modal.querySelector(`#dpReset${slotKey === 'h1' ? 'H1' : 'H2'}Btn`).addEventListener('click', () => {
        if (!activeState) return;
        activeState[slotKey].fx = 50;
        activeState[slotKey].fy = 45;
        activeState[slotKey].zoom = 1.0;
        syncSlot();
        scheduleRender();
      });

      return syncSlot;
    };

    modal._syncCarReadouts = syncCarReadouts;
    modal._syncH1 = bindSlotControls('h1', 'dpH1');
    modal._syncH2 = bindSlotControls('h2', 'dpH2');

    const showPriceInput = modal.querySelector('#dpShowPrice');
    showPriceInput.addEventListener('change', () => {
      if (!activeState) return;
      activeState.showPrice = showPriceInput.checked;
      scheduleRender();
    });

    const getFilename = () => {
      const slug = (activeState?.title || 'danny-recond').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const ratioTag = activeState?.ratio === '4:5' ? '4x5' : '1x1';
      return `danny-recond-${slug}-${ratioTag}.png`;
    };

    const triggerDownload = () => {
      const canvas = document.getElementById('dpCanvas');
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = getFilename();
      a.click();
    };

    modal.querySelector('#dpDownloadBtn').addEventListener('click', triggerDownload);

    modal.querySelector('#dpShareBtn').addEventListener('click', async () => {
      const canvas = document.getElementById('dpCanvas');
      try {
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        if (blob && typeof File !== 'undefined' && navigator.share) {
          const file = new File([blob], getFilename(), { type: 'image/png' });
          if (!navigator.canShare || navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: activeState?.title || 'Danny Recond Select',
              text: `${activeState?.title || 'Vehicle'} — ${BRAND.name} (${BRAND.phone})`,
            });
            return;
          }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      triggerDownload();
    });

    modal._scheduleRender = scheduleRender;
    modal._closeModal = closeModal;
    return modal;
  }

  function populateThumbs(container, photos, selectedUrl, onPick) {
    container.innerHTML = '';
    photos.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dp-thumb';
      btn.setAttribute('aria-label', `Choose photo ${idx + 1}`);
      btn.setAttribute('aria-pressed', String(p.url === selectedUrl));
      const img = document.createElement('img');
      img.src = p.url;
      img.alt = '';
      img.loading = 'lazy';
      btn.appendChild(img);
      btn.addEventListener('click', () => {
        container.querySelectorAll('.dp-thumb').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        onPick(p.url);
      });
      container.appendChild(btn);
    });
  }

  function open(vehicle, triggerEl) {
    if (!vehicle) return;
    lastTriggerEl = triggerEl || document.activeElement;
    activeState = buildPosterDefaults(vehicle);
    const modal = ensureModal();

    modal.querySelector('#dpModalTitle').textContent = `Poster · ${activeState.title}`;
    modal.querySelectorAll('[data-dp-ratio]').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-dp-ratio') === activeState.ratio)));
    modal.querySelectorAll('[data-dp-hl]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-dp-hl')) === activeState.highlightCount)));
    modal.querySelector('#dpShowPrice').checked = activeState.showPrice;
    modal._syncCarReadouts();
    modal._syncH1();
    modal._syncH2();
    modal.querySelector('#dpSlot1Box').style.display = activeState.highlightCount >= 1 ? 'flex' : 'none';
    modal.querySelector('#dpSlot2Box').style.display = activeState.highlightCount >= 2 ? 'flex' : 'none';

    const customPanel = modal.querySelector('#dpCustomPanel');
    const customBtn = modal.querySelector('#dpCustomizeToggle');
    customPanel.classList.remove('is-open');
    modal.querySelector('#dpBody').classList.remove('has-custom');
    customBtn.setAttribute('aria-expanded', 'false');
    customBtn.textContent = 'Customize';

    populateThumbs(modal.querySelector('#dpHeroThumbs'), activeState.photos, activeState.heroUrl, (url) => {
      activeState.heroUrl = url;
      modal._scheduleRender();
    });
    populateThumbs(modal.querySelector('#dpSlot1Thumbs'), activeState.photos, activeState.h1.photoUrl, (url) => {
      activeState.h1.photoUrl = url;
      modal._scheduleRender();
    });
    populateThumbs(modal.querySelector('#dpSlot2Thumbs'), activeState.photos, activeState.h2.photoUrl, (url) => {
      activeState.h2.photoUrl = url;
      modal._scheduleRender();
    });

    modal.classList.add('is-open');
    modal._scheduleRender();
    modal.querySelector('#dpCloseBtn').focus();
  }

  function close() {
    const modal = document.getElementById('dannyPosterModal');
    if (modal && modal._closeModal) modal._closeModal();
  }

  // === AUTO-MOUNT ON BUYER-SIDE DETAIL MODAL & STANDALONE VEHICLE PAGES ===
  let publishedVehiclesPromise = null;
  function getPublishedVehicles() {
    if (!publishedVehiclesPromise) {
      publishedVehiclesPromise = fetch('/api/content/published', { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const doc = d && (d.document || d);
          return Array.isArray(doc?.vehicles) ? doc.vehicles : [];
        })
        .catch(() => []);
    }
    return publishedVehiclesPromise;
  }

  function scrapeModalVehicleFromDom() {
    const title = document.getElementById('detailTitle')?.textContent?.trim() || 'Recond Vehicle';
    const brandTop = document.getElementById('detailBrandTop')?.textContent?.trim() || '';
    const brandParts = brandTop.split('·').map((s) => s.trim()).filter(Boolean);
    const priceText = document.getElementById('detailPrice')?.textContent?.trim() || '';
    const priceNum = Number(priceText.replace(/[^0-9]/g, '')) || 0;
    const specText = document.getElementById('detailSpecsGrid')?.textContent || '';
    const kmMatch = specText.match(/([0-9,]+\s*km)/i);
    const gradeMatch = specText.match(/Auction\s*Grade\s*([0-9.]+\s*\/\s*[A-Z0-9]+|[0-9.]+[A-Z]*)/i);
    const yearMatch = brandTop.match(/(19|20)\d{2}/) || specText.match(/Year\s*((?:19|20)\d{2})/i);
    const photos = [];
    const mainImg = document.getElementById('detailImage')?.getAttribute('src');
    if (mainImg) photos.push({ url: mainImg, category: 'Exterior' });
    document.querySelectorAll('#detailGalleryThumbs img').forEach((img) => {
      const s = img.getAttribute('src');
      if (s && !photos.some((p) => p.url === s)) photos.push({ url: s });
    });
    return {
      id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      year: yearMatch ? yearMatch[0].replace(/[^0-9]/g, '') : '',
      brand: brandParts[0] || '',
      model: title,
      price: priceNum,
      mileage: kmMatch ? kmMatch[1] : '',
      grade: gradeMatch ? gradeMatch[1].trim() : '',
      origin: 'Japan',
      image: photos[0]?.url || '',
      gallery: photos,
    };
  }

  async function resolveCurrentVehicle(isStandalone) {
    const list = await getPublishedVehicles();
    if (isStandalone) {
      const m = location.pathname.match(/\/vehicle\/([^/]+)/i);
      const id = m ? decodeURIComponent(m[1]) : '';
      const hit = list.find((v) => String(v.id) === id || String(v.stockId || '') === id);
      if (hit) {
        return {
          ...hit,
          brand: hit.make || hit.brand || '',
          price: hit.priceRm ?? hit.price ?? 0,
          mileage: hit.mileageKm ? `${Number(hit.mileageKm).toLocaleString('en-MY')} km` : (hit.mileage || ''),
          grade: hit.auctionGrade || hit.grade || '',
          interiorGrade: hit.interiorGrade || '',
          image: (Array.isArray(hit.photos) && hit.photos[0]?.url) || hit.coverImage || hit.image || '',
          gallery: Array.isArray(hit.photos) ? hit.photos : (Array.isArray(hit.gallery) ? hit.gallery : []),
        };
      }
      const h1 = document.querySelector('#vehicleContent h1')?.textContent?.trim() || 'Recond Vehicle';
      const priceEl = document.querySelector('#vehicleContent .stock-price')?.textContent || '';
      const imgs = [...document.querySelectorAll('#vehicleContent img')].map((i) => i.getAttribute('src')).filter((s) => s && !s.includes('brand-') && !s.includes('whatsapp'));
      return { id: id || 'vehicle', model: h1, price: Number(priceEl.replace(/[^0-9]/g, '')) || 0, image: imgs[0] || '', gallery: imgs.map((u) => ({ url: u })) };
    }

    const domCar = scrapeModalVehicleFromDom();
    const hit = list.find((v) => {
      const m = String(v.model || '').trim().toLowerCase();
      const dm = String(domCar.model || '').trim().toLowerCase();
      const p = Number(v.priceRm ?? v.price ?? 0);
      return m && dm && (dm === m || dm.includes(m)) && (!domCar.price || !p || Math.abs(p - domCar.price) < 10);
    });
    if (hit) {
      const photos = Array.isArray(hit.photos) ? hit.photos : (Array.isArray(hit.gallery) ? hit.gallery : []);
      return {
        ...hit,
        brand: hit.make || hit.brand || domCar.brand || '',
        price: hit.priceRm ?? hit.price ?? domCar.price,
        mileage: hit.mileageKm ? `${Number(hit.mileageKm).toLocaleString('en-MY')} km` : (hit.mileage || domCar.mileage),
        grade: hit.auctionGrade || hit.grade || domCar.grade,
        interiorGrade: hit.interiorGrade || '',
        image: photos[0]?.url || hit.coverImage || hit.image || domCar.image,
        gallery: photos.length ? photos : domCar.gallery,
      };
    }
    return domCar;
  }

  function mountPosterButtons() {
    if (typeof document === 'undefined') return;
    const shareLinkBtn = document.getElementById('detailShareLinkBtn');
    if (shareLinkBtn && !document.getElementById('detailPosterBtn')) {
      const btn = document.createElement('button');
      btn.id = 'detailPosterBtn';
      btn.type = 'button';
      btn.className = shareLinkBtn.className;
      btn.title = 'Share Poster';
      btn.setAttribute('aria-label', 'Share Poster');
      btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg><span class="hidden sm:inline">Poster</span>';
      btn.addEventListener('click', async () => {
        const car = await resolveCurrentVehicle(false);
        open(car, btn);
      });
      shareLinkBtn.insertAdjacentElement('afterend', btn);
    }

    const stockActions = document.querySelector('#vehicleContent .purchase-stock-actions');
    if (stockActions && !stockActions.querySelector('[data-open-poster]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stock-share-btn';
      btn.setAttribute('data-open-poster', '1');
      btn.setAttribute('aria-label', 'Share Poster');
      btn.textContent = 'Poster';
      btn.addEventListener('click', async () => {
        const car = await resolveCurrentVehicle(true);
        open(car, btn);
      });
      stockActions.appendChild(btn);
    }
  }

  if (typeof document !== 'undefined') {
    const initMount = () => {
      mountPosterButtons();
      const vc = document.getElementById('vehicleContent');
      if (vc && typeof MutationObserver !== 'undefined') {
        new MutationObserver(() => mountPosterButtons()).observe(vc, { childList: true, subtree: true });
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initMount);
    } else {
      initMount();
    }
  }

  const api = { open, close, renderToCanvas, buildPosterDefaults, BRAND };
  if (typeof window !== 'undefined') window.DannyPoster = api;
  if (typeof globalThis !== 'undefined') globalThis.DannyPoster = api;
})();

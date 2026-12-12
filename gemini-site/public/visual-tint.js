(() => {
  'use strict';

  const WA_DEFAULT = '60125686528';

  // Exact 3 body types matching Danny's confirmed XPEL & 3M pricing tiers.
  const BODY_TYPES = [
    {
      id: 'Standard',
      slug: 'sedan',
      label: 'Sedan',
      clearImg: '/assets/tint-cars/sedan-clear.webp',
      tintedImg: '/assets/tint-cars/sedan-tinted.webp',
    },
    {
      id: 'SUV',
      slug: 'suv',
      label: 'SUV',
      clearImg: '/assets/tint-cars/suv-clear.webp',
      tintedImg: '/assets/tint-cars/suv-tinted.webp',
    },
    {
      id: 'MPV',
      slug: 'mpv',
      label: 'MPV',
      clearImg: '/assets/tint-cars/mpv-clear.webp',
      tintedImg: '/assets/tint-cars/mpv-tinted.webp',
    },
  ];

  // Existing XPEL & 3M packages and confirmed prices kept verbatim.
  const PACKAGES = [
    { id: 'xpel-titan', label: 'XPEL Titan', prices: { Standard: 3000, SUV: 3400, MPV: 3600 } },
    { id: 'xpel-pro', label: 'XPEL Pro', prices: { Standard: 3400, SUV: 3800, MPV: 4000 } },
    { id: '3m-blk', label: '3M Crystalline BLK', prices: { Standard: 4000, SUV: 4300, MPV: 4600 } },
    { id: '3m-ir', label: '3M Ceramic IR', prices: { Standard: 3000, SUV: 3200, MPV: 3400 } },
  ];

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRM(n) {
    return Number.isFinite(n) && n > 0 ? 'RM ' + n.toLocaleString('en-MY') : 'Ask for a quote';
  }

  function getBodyType(id) {
    return BODY_TYPES.find((b) => b.id === id || b.slug === id);
  }

  function getConfirmedPrice(pkg, bodyTypeId) {
    const bt = getBodyType(bodyTypeId);
    const raw = bt && pkg?.prices?.[bt.id];
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }

  function inferBodyTypeFromVehicle(vehicle) {
    if (!vehicle) return null;
    const raw = [
      vehicle.bodyType,
      vehicle.category,
      vehicle.make,
      vehicle.brand,
      vehicle.model,
      vehicle.variant,
      vehicle.title,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (/\b(mpv|alphard|vellfire|voxy|noah|odyssey|stepwgn|v-class|v250|carnival|staria|serena|estima|elgrand)\b/.test(raw)) return 'MPV';
    if (/\b(suv|crossover|cayenne|macan|urus|x3|x4|x5|x6|x7|glc|gle|gls|g63|q5|q7|q8|rx350|nx350|lx600|harrier|rav4|defender|range rover|velar|evoque|forester|cr-v|crv|cx-5|cx-8)\b/.test(raw)) return 'SUV';
    if (/\b(sedan|saloon|coupe|coupé|crown|525li?|520i?|530i?|320i?|330i?|m2|m3|m4|m5|c200|c300|c43|c63|e200|e300|e53|s500|s580|a4|a5|s5|a6|rs3|911|carrera|cayman|camry|accord|panamera|taycan)\b/.test(raw)) return 'Standard';
    return null;
  }

  function buildWhatsappMessage({ pkgLabel, bodyTypeId, confirmedPrice, stockId, carLabel, customModel }) {
    const model = customModel?.trim();
    if (model) return `Hi Danny, could I get a quote for ${pkgLabel} on my ${model}?`;
    const bt = getBodyType(bodyTypeId);
    const priced = bt && Number.isFinite(confirmedPrice) && confirmedPrice > 0;
    const parts = [priced
      ? `Hi Danny, I'd like to ask about ${pkgLabel} (${bt.label} - ${formatRM(confirmedPrice)})`
      : `Hi Danny, could I get a quote for ${pkgLabel}`];
    if (stockId) {
      parts.push(carLabel ? `— ${carLabel} (Stock #${stockId})` : `— Stock #${stockId}`);
    }
    return parts.join(' ') + (priced ? '.' : '?');
  }

  function initVisualTint() {
    const tile = document.getElementById('bentoTintTile');
    const pickerEl = document.getElementById('vtCarPicker');
    const stageEl = document.getElementById('vtPreviewViewport');
    const pkgGrid = document.getElementById('tintPackageGrid');
    const nameEl = document.getElementById('tintSelectedName');
    const priceEl = document.getElementById('tintSelectedPrice');
    const waBtn = document.getElementById('tintWhatsappBtn');
    const clearBtn = document.getElementById('vtModeClear');
    const tintedBtn = document.getElementById('vtModeTinted');
    const splitSlider = document.getElementById('vtSplitSlider');
    const matchedChip = document.getElementById('vtMatchedChip');
    const matchedText = document.getElementById('vtMatchedText');
    const matchedClearBtn = document.getElementById('vtMatchedClearBtn');
    const unsureBtn = document.getElementById('vtUnsureBtn');
    const unsureWrap = document.getElementById('vtUnsureWrap');
    const unsureInput = document.getElementById('vtUnsureInput');
    const stageCaption = document.getElementById('vtStageCaption');

    if (!tile || !pickerEl || !stageEl || !pkgGrid) return;

    const state = {
      bodyType: 'Standard', // null means quote only, not an implicit sedan
      previewType: 'Standard',
      pkgId: 'xpel-titan',
      splitPct: 100, // 0 = Clear, 100 = Tinted
      listingStockId: '',
      listingCarLabel: '',
      customModel: '',
      userOverrodeBody: false,
    };

    function isTouchLayout() {
      return (
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(max-width: 1023px), (pointer: coarse)').matches
      );
    }

    function getWaPhone() {
      const link = document.getElementById('navPublicWhatsapp')?.href || waBtn?.href;
      return link?.match(/wa\.me\/(\d+)/)?.[1] || WA_DEFAULT;
    }

    function applySplitVisual(pct, { animate = false } = {}) {
      state.splitPct = Math.max(0, Math.min(100, Number(pct)));
      const leftPct = 100 - state.splitPct;
      const tintedImg = document.getElementById('vtStageTintedImg');
      const dividerLine = document.getElementById('vtDividerLine');

      if (tintedImg) {
        tintedImg.classList.toggle('vt-smooth', Boolean(animate));
        tintedImg.style.clipPath = `inset(0 0 0 ${leftPct.toFixed(1)}%)`;
      }
      if (splitSlider && Number(splitSlider.value) !== state.splitPct) {
        splitSlider.value = String(state.splitPct);
      }
      if (dividerLine) {
        dividerLine.classList.toggle('vt-smooth', Boolean(animate));
        const showDivider = state.splitPct > 2 && state.splitPct < 98;
        dividerLine.style.opacity = showDivider ? '1' : '0';
        dividerLine.style.left = `${leftPct}%`;
      }
      if (clearBtn) clearBtn.setAttribute('aria-pressed', String(state.splitPct <= 10));
      if (tintedBtn) tintedBtn.setAttribute('aria-pressed', String(state.splitPct >= 90));
      if (stageCaption) {
        const bt = getBodyType(state.bodyType);
        const modeTxt = state.splitPct <= 10 ? 'Clear glass' : state.splitPct >= 90 ? 'Tinted glass' : 'Clear / Tinted split';
        stageCaption.textContent = `${bt?.label || 'Example'} · ${modeTxt}`;
      }
    }

    function renderPicker() {
      if (!pickerEl.childElementCount) pickerEl.innerHTML = BODY_TYPES.map((bt) =>
        `<button type="button" class="vt-car-btn" data-vt-body="${bt.id}">
          <img src="${bt.tintedImg}" alt="" width="960" height="368" loading="eager" decoding="async" class="vt-car-thumb" />
          <span class="vt-car-label">${esc(bt.label)}</span>
        </button>`
      ).join('');
      for (const btn of pickerEl.querySelectorAll('[data-vt-body]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.vtBody === state.bodyType));
      }
    }

    function renderStage() {
      // Keep the last illustration for comparing glass, never for pricing.
      if (state.bodyType) state.previewType = state.bodyType;
      const bt = getBodyType(state.previewType);
      const leftPct = 100 - state.splitPct;
      stageEl.innerHTML = `
        <img id="vtStageClearImg" src="${bt.clearImg}" alt="${esc(bt.label)} with clear windows" width="960" height="368" decoding="async" class="vt-stage-img vt-stage-clear" />
        <img id="vtStageTintedImg" src="${bt.tintedImg}" alt="${esc(bt.label)} with tinted windows" width="960" height="368" decoding="async" class="vt-stage-img vt-stage-tinted" style="clip-path:inset(0 0 0 ${leftPct.toFixed(1)}%);" />
        <div id="vtDividerLine" class="vt-divider-line" aria-hidden="true" style="opacity:${state.splitPct > 2 && state.splitPct < 98 ? '1' : '0'};left:${leftPct}%;"><span class="vt-divider-knob">↔</span></div>
      `;
      applySplitVisual(state.splitPct, { animate: false });
    }

    function renderPackagesAndQuote() {
      if (!pkgGrid.childElementCount) pkgGrid.innerHTML = PACKAGES.map((p) =>
        `<button type="button" data-vt-pkg="${p.id}" class="vt-pkg-btn">
          <span class="vt-pkg-name">${esc(p.label)}</span>
          <span class="vt-pkg-price"></span>
        </button>`
      ).join('');
      for (const btn of pkgGrid.querySelectorAll('[data-vt-pkg]')) {
        const pkg = PACKAGES.find((p) => p.id === btn.dataset.vtPkg);
        const amount = getConfirmedPrice(pkg, state.bodyType);
        btn.setAttribute('aria-pressed', String(btn.dataset.vtPkg === state.pkgId));
        btn.querySelector('.vt-pkg-price').textContent = amount ? formatRM(amount) : '';
      }
      renderQuote();
    }

    function renderQuote() {
      const bt = getBodyType(state.bodyType);
      const pkg = PACKAGES.find((p) => p.id === state.pkgId) || PACKAGES[0];
      const confirmedPrice = getConfirmedPrice(pkg, state.bodyType);
      if (nameEl) {
        nameEl.textContent = [pkg.label, bt?.label || state.customModel.trim()].filter(Boolean).join(' · ');
      }
      if (priceEl) {
        priceEl.textContent = formatRM(confirmedPrice);
      }
      if (waBtn) {
        const phone = getWaPhone();
        const msg = buildWhatsappMessage({
          pkgLabel: pkg.label,
          bodyTypeId: state.bodyType,
          confirmedPrice,
          stockId: state.listingStockId,
          carLabel: state.listingCarLabel,
          customModel: state.customModel,
        });
        waBtn.href = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
      }
      if (matchedChip && matchedText) {
        if (state.listingStockId) {
          matchedChip.classList.remove('hidden');
          matchedText.textContent = `From Stock #${state.listingStockId} · You can change body type`;
        } else {
          matchedChip.classList.add('hidden');
        }
      }
    }

    function renderAll() {
      renderPicker();
      renderStage();
      renderPackagesAndQuote();
    }

    function normalizeStockId(raw) {
      const cleaned = String(raw ?? '').trim().replace(/^#/, '');
      return /^[A-Za-z0-9_-]{1,32}$/.test(cleaned) ? cleaned : '';
    }

    function applyListingContext(vehicle) {
      if (!vehicle) return;
      const stockId = normalizeStockId(vehicle.stockId || vehicle.id);
      if (!stockId) return;
      const inferred = inferBodyTypeFromVehicle(vehicle);
      state.listingStockId = stockId;
      state.listingCarLabel = [vehicle.year, vehicle.make || vehicle.brand, vehicle.model].filter(Boolean).join(' ').trim();
      if (!state.userOverrodeBody) {
        state.bodyType = inferred;
      }
      renderAll();
    }

    const unsureLabel = unsureBtn?.textContent;
    function showModelInput(open) {
      if (!unsureBtn || !unsureWrap) return;
      unsureWrap.classList.toggle('hidden', !open);
      unsureBtn.setAttribute('aria-expanded', String(open));
      unsureBtn.textContent = open ? 'Hide model field' : state.customModel.trim() ? 'Edit car model' : unsureLabel;
    }

    pickerEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vt-body]');
      if (!btn) return;
      state.bodyType = btn.dataset.vtBody;
      state.userOverrodeBody = true;
      state.customModel = '';
      if (unsureInput) unsureInput.value = '';
      showModelInput(false);
      renderAll();
    });

    pkgGrid.addEventListener(
      'click',
      (e) => {
        const btn = e.target.closest('[data-vt-pkg]');
        if (!btn) return;
        e.stopImmediatePropagation();
        state.pkgId = btn.dataset.vtPkg;
        renderPackagesAndQuote();
      },
      true
    );

    if (clearBtn) clearBtn.addEventListener('click', () => applySplitVisual(0, { animate: true }));
    if (tintedBtn) tintedBtn.addEventListener('click', () => applySplitVisual(100, { animate: true }));
    if (splitSlider) splitSlider.addEventListener('input', (e) => applySplitVisual(e.target.value, { animate: false }));

    // Direct interactive drag on PC + tap-to-toggle Clear/Tinted on phone & PC
    let dragging = false;
    let dragged = false;
    let startX = 0;

    function updateFromClientX(clientX) {
      const rect = stageEl.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      applySplitVisual(Math.round((1 - ratio) * 100), { animate: false });
    }

    stageEl.addEventListener('pointerdown', (e) => {
      if (isTouchLayout() || e.pointerType === 'touch') return;
      if (e.button !== 0) return;
      dragging = true;
      dragged = false;
      startX = e.clientX;
      try {
        stageEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    stageEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      if (Math.abs(e.clientX - startX) > 4) dragged = true;
      if (dragged) updateFromClientX(e.clientX);
    });

    stageEl.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      try {
        stageEl.releasePointerCapture(e.pointerId);
      } catch (_) {}
    });

    stageEl.addEventListener('pointercancel', () => {
      dragging = false;
    });

    stageEl.addEventListener('click', () => {
      if (dragged) {
        dragged = false;
        return;
      }
      applySplitVisual(state.splitPct >= 50 ? 0 : 100, { animate: true });
    });

    if (matchedClearBtn) {
      matchedClearBtn.addEventListener('click', () => {
        state.listingStockId = '';
        state.listingCarLabel = '';
        renderPackagesAndQuote();
      });
    }
    if (unsureBtn && unsureWrap) {
      unsureBtn.addEventListener('click', () => {
        const open = unsureWrap.classList.contains('hidden');
        showModelInput(open);
        // Collapsing the field isn't confirmation of a car size.
        if (!open) return;
        state.bodyType = null;
        state.userOverrodeBody = true;
        state.listingStockId = '';
        state.listingCarLabel = '';
        renderPicker();
        applySplitVisual(state.splitPct);
        renderPackagesAndQuote();
        unsureInput?.focus();
      });
    }
    if (unsureInput) {
      unsureInput.addEventListener('input', () => {
        state.customModel = unsureInput.value;
        renderQuote();
      });
    }

    function detectInitialListingContext() {
      // Default to "My own car" (no listing attached).
      // Only attach an official stock ID when explicitly requested for tint on a specific listing.
      const params = new URLSearchParams(window.location.search);
      const explicitTintStock = normalizeStockId(params.get('tintStock') || params.get('tint_stock'));
      if (!explicitTintStock) return;
      const vehicles = (window.CMS_DATA && Array.isArray(window.CMS_DATA.vehicles)) ? window.CMS_DATA.vehicles : [];
      const match = vehicles.find((v) =>
        normalizeStockId(v.stockId) === explicitTintStock || normalizeStockId(v.id) === explicitTintStock
      );
      if (match) applyListingContext(match);
      else state.bodyType = null;
    }

    detectInitialListingContext();
    renderAll();

    window.__visualTint = {
      BODY_TYPES,
      PACKAGES,
      getConfirmedPrice,
      inferBodyTypeFromVehicle,
      buildWhatsappMessage,
      applyListingContext,
      getState: () => ({ ...state }),
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      BODY_TYPES,
      PACKAGES,
      getConfirmedPrice,
      inferBodyTypeFromVehicle,
      buildWhatsappMessage,
    };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initVisualTint);
    } else {
      initVisualTint();
    }
  }
})();

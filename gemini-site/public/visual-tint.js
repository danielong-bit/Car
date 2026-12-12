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
    return 'RM ' + Number(n).toLocaleString('en-MY');
  }

  function getBodyType(id) {
    return BODY_TYPES.find((b) => b.id === id || b.slug === id) || BODY_TYPES[0];
  }

  function getConfirmedPrice(pkg, bodyTypeId) {
    const bt = getBodyType(bodyTypeId);
    const raw = pkg && pkg.prices ? pkg.prices[bt.id] : null;
    return typeof raw === 'number' && raw > 0 ? raw : null;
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
    const bt = getBodyType(bodyTypeId);
    const parts = [`Hi Danny, I'd like to ask about ${pkgLabel} (${bt.label} - ${formatRM(confirmedPrice)})`];
    if (stockId) {
      parts.push(carLabel ? `— ${carLabel} (Stock #${stockId})` : `— Stock #${stockId}`);
    }
    if (customModel && customModel.trim()) {
      parts.push(`— Car model: ${customModel.trim()}`);
    }
    return parts.join(' ') + '.';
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
      bodyType: 'Standard',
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
      if (waBtn && waBtn.href) {
        const m = waBtn.href.match(/wa\.me\/(\d+)/);
        if (m) return m[1];
      }
      return WA_DEFAULT;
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
        stageCaption.textContent = `${bt.label} · ${modeTxt}`;
      }
    }

    function renderPicker() {
      pickerEl.innerHTML = BODY_TYPES.map((bt) => {
        const active = bt.id === state.bodyType;
        return `<button type="button" class="vt-car-btn" data-vt-body="${bt.id}" aria-pressed="${active}">
          <img src="${bt.tintedImg}" alt="" width="960" height="368" loading="eager" decoding="async" class="vt-car-thumb" />
          <span class="vt-car-label">${esc(bt.label)}</span>
        </button>`;
      }).join('');
    }

    function renderStage() {
      const bt = getBodyType(state.bodyType);
      const leftPct = 100 - state.splitPct;
      stageEl.innerHTML = `
        <img id="vtStageClearImg" src="${bt.clearImg}" alt="${esc(bt.label)} with clear windows" width="960" height="368" decoding="async" class="vt-stage-img vt-stage-clear" />
        <img id="vtStageTintedImg" src="${bt.tintedImg}" alt="${esc(bt.label)} with tinted windows" width="960" height="368" decoding="async" class="vt-stage-img vt-stage-tinted" style="clip-path:inset(0 0 0 ${leftPct.toFixed(1)}%);" />
        <div id="vtDividerLine" class="vt-divider-line" aria-hidden="true" style="opacity:${state.splitPct > 2 && state.splitPct < 98 ? '1' : '0'};left:${leftPct}%;"><span class="vt-divider-knob">↔</span></div>
      `;
      applySplitVisual(state.splitPct, { animate: false });
    }

    function renderPackagesAndQuote() {
      const bt = getBodyType(state.bodyType);
      const pkg = PACKAGES.find((p) => p.id === state.pkgId) || PACKAGES[0];
      const confirmedPrice = getConfirmedPrice(pkg, state.bodyType);

      pkgGrid.innerHTML = PACKAGES.map((p) => {
        const act = p.id === state.pkgId;
        const pPrice = getConfirmedPrice(p, state.bodyType);
        return `<button type="button" data-vt-pkg="${p.id}" aria-pressed="${act}" class="vt-pkg-btn">
          <div class="vt-pkg-name">${esc(p.label)}</div>
          <div class="vt-pkg-price">${esc(formatRM(pPrice))}</div>
        </button>`;
      }).join('');

      if (nameEl) {
        nameEl.textContent = `${pkg.label} · ${bt.label}`;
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

    function applyListingContext(vehicle) {
      if (!vehicle) return;
      const inferred = inferBodyTypeFromVehicle(vehicle);
      state.listingStockId = String(vehicle.id || vehicle.stockId || '').trim();
      state.listingCarLabel = [vehicle.year, vehicle.make || vehicle.brand, vehicle.model].filter(Boolean).join(' ').trim();
      if (inferred && !state.userOverrodeBody) {
        state.bodyType = inferred;
      }
      renderAll();
    }

    pickerEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vt-body]');
      if (!btn) return;
      state.bodyType = btn.dataset.vtBody;
      state.userOverrodeBody = true;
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
        const isHidden = unsureWrap.classList.toggle('hidden');
        unsureBtn.setAttribute('aria-expanded', String(!isHidden));
        if (!isHidden && unsureInput) unsureInput.focus();
      });
    }
    if (unsureInput) {
      unsureInput.addEventListener('input', () => {
        state.customModel = unsureInput.value;
        renderPackagesAndQuote();
      });
    }

    function detectInitialListingContext() {
      const params = new URLSearchParams(window.location.search);
      const qVehicle = params.get('vehicle') || params.get('car') || params.get('stock');
      if (qVehicle) state.listingStockId = qVehicle.trim();

      const detailModal = document.getElementById('detailModal');
      if (detailModal && typeof MutationObserver !== 'undefined') {
        const syncFromDetailDom = () => {
          if (detailModal.classList.contains('hidden')) return;
          const title = document.getElementById('detailTitle')?.textContent || '';
          const cat = document.getElementById('detailCategory')?.textContent || '';
          const stockEl = document.getElementById('detailStockId') || document.getElementById('detailViewingStock');
          const rawStock = (stockEl?.textContent || '').replace(/[^A-Za-z0-9_-]/g, '').replace(/^Stock/i, '');
          const stockId = rawStock || state.listingStockId;
          if (title || stockId) {
            applyListingContext({ id: stockId, title, category: cat });
          }
        };
        new MutationObserver(syncFromDetailDom).observe(detailModal, { attributes: true, attributeFilter: ['class'] });
        const titleEl = document.getElementById('detailTitle');
        if (titleEl) {
          new MutationObserver(syncFromDetailDom).observe(titleEl, { childList: true, characterData: true, subtree: true });
        }
      }
    }

    detectInitialListingContext();
    renderAll();
    setTimeout(renderPackagesAndQuote, 450);
    setTimeout(renderPackagesAndQuote, 1400);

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

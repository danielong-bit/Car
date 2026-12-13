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

  // Package and body identifiers never change with the language or the preview.
  const COPY = {
    en: {
      car: 'Which one looks like your car?', model: 'Your car model', example: 'e.g. Toyota Sienta',
      other: 'Other model?', edit: 'Edit model', hide: 'Hide model field', hint: 'Not sure? Tell us your car model.',
      clear: 'Clear', tinted: 'Tinted', split: 'Clear / Tinted', compare: 'Compare clear and tinted glass',
      drag: 'Drag to compare', sedan: 'Sedan', exampleCar: 'Example', quote: 'Ask for a quote',
      ask: 'Ask on WhatsApp', own: 'My own car', stock: 'Stock',
    },
    ms: {
      car: 'Pilih jenis kereta anda', model: 'Model kereta anda', example: 'Cth. Toyota Sienta',
      other: 'Model lain?', edit: 'Ubah model', hide: 'Tutup ruangan model', hint: 'Tak pasti? Beritahu kami model kereta anda.',
      clear: 'Sebelum', tinted: 'Selepas', split: 'Sebelum / Selepas', compare: 'Bandingkan cermin sebelum dan selepas pemasangan filem',
      drag: 'Seret untuk bandingkan', sedan: 'Sedan', exampleCar: 'Contoh', quote: 'Minta sebut harga',
      ask: 'Tanya di WhatsApp', own: 'Kereta sendiri', stock: 'Stok',
    },
    zh: {
      car: '选择您的车身类型', model: '您的车型', example: '例如 Toyota Sienta',
      other: '其他车型？', edit: '修改车型', hide: '收起输入框', hint: '不确定车身类型？告诉我们您的车型。',
      clear: '贴膜前', tinted: '贴膜后', split: '贴膜前后对比', compare: '对比贴膜前后的车窗',
      drag: '拖动对比', sedan: '轿车', exampleCar: '示意图', quote: '咨询报价',
      ask: 'WhatsApp 询价', own: '我的车', stock: '车源',
    },
  };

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
    // Only the three published price tiers are valid. A coupé, wagon or
    // ambiguous marketing description is not confirmation of the Sedan rate.
    const body = [vehicle.bodyType, vehicle.body, vehicle.category].filter(Boolean).join(' ');
    const model = String(vehicle.model || '');
    if (/\b(coup[eé]|hatchback|wagon|estate|avant|pickup|convertible|roadster)(?=\W|$)/iu.test(body + ' ' + model)) return null;
    if (/\bmpv\b/i.test(body)) return 'MPV';
    if (/\b(suv|crossover)\b/i.test(body)) return 'SUV';
    if (/\b(sedan|saloon)\b/i.test(body)) return 'Standard';
    if (/^(alphard|vellfire|voxy|noah|odyssey|stepwgn|carnival|staria|serena|estima|elgrand)\b/i.test(model)) return 'MPV';
    if (/^(crown crossover|harrier|rav4|cayenne|macan|defender|forester|cr-v|cx-5|cx-8)\b/i.test(model)) return 'SUV';
    if (/^(crown( rs| sedan)?$|525li|520i|530i|320i|330i|camry|accord)\b/i.test(model)) return 'Standard';
    return null;
  }

  function buildWhatsappMessage({ pkgLabel, bodyTypeId, confirmedPrice, stockId, carLabel, customModel, lang = 'en' }) {
    const model = customModel?.trim();
    if (model) {
      if (lang === 'zh') return `Danny 你好，请问我的 ${model} 贴 ${pkgLabel} 多少钱？`;
      if (lang === 'ms') return `Hai Danny, boleh saya dapatkan sebut harga ${pkgLabel} untuk ${model} saya?`;
      return `Hi Danny, could I get a quote for ${pkgLabel} on my ${model}?`;
    }
    const bt = getBodyType(bodyTypeId);
    const priced = bt && Number.isFinite(confirmedPrice) && confirmedPrice > 0;
    if (lang === 'zh' || lang === 'ms') {
      const copy = COPY[lang];
      const stock = stockId ? ` · ${carLabel ? carLabel + ' ' : ''}${copy.stock} #${stockId}` : '';
      const detail = priced ? ` (${bt.id === 'Standard' ? copy.sedan : bt.label} · ${formatRM(confirmedPrice)})` : '';
      if (lang === 'zh') return `Danny 你好，我想咨询 ${pkgLabel}${detail}${stock}，请问可以报价吗？`;
      return `Hai Danny, boleh saya dapatkan sebut harga ${pkgLabel}${detail}${stock}?`;
    }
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
    };
    let lang = window.DannyLang?.get?.() || document.documentElement.dataset.lang || 'en';
    let copy = COPY[lang] || COPY.en;
    const bodyLabel = (bt) => bt?.id === 'Standard' ? copy.sedan : bt?.label;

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
      if (clearBtn) clearBtn.setAttribute('aria-pressed', String(state.splitPct === 0));
      if (tintedBtn) tintedBtn.setAttribute('aria-pressed', String(state.splitPct === 100));
      if (stageCaption) {
        const bt = getBodyType(state.bodyType);
        const modeTxt = state.splitPct === 0 ? copy.clear : state.splitPct === 100 ? copy.tinted : copy.split;
        const label = `${bodyLabel(bt) || copy.exampleCar} · ${modeTxt}`;
        if (stageCaption.textContent !== label) stageCaption.textContent = label;
        splitSlider?.setAttribute('aria-valuetext', `${copy.tinted} ${state.splitPct}%`);
      }
    }

    function renderPicker() {
      if (!pickerEl.childElementCount) pickerEl.innerHTML = BODY_TYPES.map((bt) =>
        `<button type="button" class="vt-car-btn" data-vt-body="${bt.id}">
          <img src="${bt.tintedImg}" alt="" width="960" height="368" loading="lazy" decoding="async" class="vt-car-thumb" />
          <span class="vt-car-label">${esc(bt.label)}</span>
        </button>`
      ).join('');
      for (const btn of pickerEl.querySelectorAll('[data-vt-body]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.vtBody === state.bodyType));
        btn.querySelector('.vt-car-label').textContent = bodyLabel(getBodyType(btn.dataset.vtBody));
      }
    }

    function renderStage() {
      // Keep the last illustration for comparing glass, never for pricing.
      if (state.bodyType) state.previewType = state.bodyType;
      const bt = getBodyType(state.previewType);
      const leftPct = 100 - state.splitPct;
      stageEl.innerHTML = `
        <img id="vtStageClearImg" src="${bt.clearImg}" alt="" loading="lazy" width="960" height="368" decoding="async" class="vt-stage-img vt-stage-clear" />
        <img id="vtStageTintedImg" src="${bt.tintedImg}" alt="" loading="lazy" width="960" height="368" decoding="async" class="vt-stage-img vt-stage-tinted" style="clip-path:inset(0 0 0 ${leftPct.toFixed(1)}%);" />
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
        nameEl.textContent = [pkg.label, bodyLabel(bt) || state.customModel.trim()].filter(Boolean).join(' · ');
      }
      if (priceEl) {
        priceEl.textContent = confirmedPrice ? formatRM(confirmedPrice) : copy.quote;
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
          lang,
        });
        waBtn.href = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
      }
      if (matchedChip && matchedText) {
        if (state.listingStockId) {
          matchedChip.classList.remove('hidden');
          matchedText.textContent = `${copy.stock} #${state.listingStockId}`;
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
      state.bodyType = inferred;
      state.customModel = '';
      if (unsureInput) unsureInput.value = '';
      showModelInput(false);
      renderAll();
    }

    function showModelInput(open) {
      if (!unsureBtn || !unsureWrap) return;
      unsureWrap.classList.toggle('hidden', !open);
      unsureBtn.setAttribute('aria-expanded', String(open));
      unsureBtn.textContent = open ? copy.hide : state.customModel.trim() ? copy.edit : copy.other;
    }

    pickerEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vt-body]');
      if (!btn) return;
      // Picking a different size is an own-car enquiry, not a new price
      // for an unrelated stock item (e.g. #01507 Sedan → SUV).
      if (state.bodyType !== btn.dataset.vtBody) {
        state.listingStockId = '';
        state.listingCarLabel = '';
      }
      state.bodyType = btn.dataset.vtBody;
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

    function localize(next) {
      lang = Object.hasOwn(COPY, next) ? next : 'en';
      copy = COPY[lang];
      pickerEl.setAttribute('aria-label', copy.car);
      clearBtn.textContent = copy.clear;
      tintedBtn.textContent = copy.tinted;
      tile.querySelector('.vt-mode-pill').setAttribute('aria-label', copy.compare);
      tile.querySelector('.vt-drag-hint').textContent = copy.drag;
      splitSlider.setAttribute('aria-label', copy.compare);
      unsureBtn.title = copy.hint;
      unsureInput.placeholder = copy.example;
      unsureInput.setAttribute('aria-label', copy.model);
      showModelInput(unsureBtn.getAttribute('aria-expanded') === 'true');
      matchedClearBtn.textContent = copy.own;
      matchedClearBtn.setAttribute('aria-label', copy.own);
      waBtn.querySelector('span').textContent = copy.ask;
      renderPicker();
      applySplitVisual(state.splitPct);
      renderQuote();
    }

    detectInitialListingContext();
    renderAll();
    localize(lang);
    document.addEventListener('danny:language-change', (e) => localize(e.detail));
    // Don't strand a half-tinted preview when the slider disappears on resize.
    window.matchMedia?.('(max-width: 1023px), (pointer: coarse)').addEventListener?.('change', (e) => {
      if (e.matches) applySplitVisual(state.splitPct >= 50 ? 100 : 0);
    });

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

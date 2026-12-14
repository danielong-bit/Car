/* Project Warp Speed modular enhancements:
 * 1. Admin 409 Conflict -> "Compare changes" side-by-side diff (Your tab vs Latest saved)
 * 2. Detail modal -> "Plan my viewing" (exact stock ID, showroom address, Maps/Waze, WhatsApp)
 * 3. Detail modal -> "Same budget, different car" (real In Stock alternatives with RM gaps)
 */
(function () {
  'use strict';

  const WA_PHONE = '60125686528';
  let cachedVehicles = [];
  let loadingVehicles;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const formatRM = (n) => (Number(n) > 0 ? `RM ${Math.round(Number(n)).toLocaleString('en-MY')}` : 'Enquire');
  const waUrl = (msg) => `https://wa.me/${WA_PHONE}?text=${encodeURIComponent(msg)}`;

  function normalizeList(doc) {
    const list = Array.isArray(doc?.vehicles) ? doc.vehicles : (Array.isArray(doc?.document?.vehicles) ? doc.document.vehicles : []);
    return list.map((v) => ({
      id: String(v.id || v.stockId || ''),
      stockId: String(v.stockId || '').trim(),
      brand: v.brand || v.make || '',
      model: v.model || '',
      year: v.year || v.manufactureYear || '',
      price: Number(v.priceRm ?? v.price ?? 0) || 0,
      status: v.status === 'available' || v.status === 'In Stock' ? 'In Stock' : (v.status === 'reserved' || v.status === 'Booked' ? 'Booked' : (v.status === 'sold' || v.status === 'Sold' ? 'Sold' : String(v.status || ''))),
      mileage: v.mileage || (Number(v.mileageKm) > 0 ? `${Number(v.mileageKm).toLocaleString('en-MY')} km` : 'Not listed'),
      image: v.coverImageUrl || v.image || (Array.isArray(v.gallery) && v.gallery[0] ? (v.gallery[0].url || v.gallery[0].src || '') : ''),
      zoom: Number(v.zoom ?? 100) || 100,
      gallery: Array.isArray(v.gallery) ? v.gallery.map((g) => ({
        url: String(g?.url || g?.src || ''),
        zoom: g?.focalZoom ?? g?.cropZoom ?? null,
        isDoc: Boolean(g?.isDoc || g?.cat === 'Docs' || g?.framing === 'full'),
      })) : [],
    })).filter((v) => v.id);
  }

  async function ensureVehicles() {
    if (cachedVehicles.length) return cachedVehicles;
    if (!loadingVehicles) {
      loadingVehicles = fetch('/api/content/published', { credentials: 'same-origin' })
        .then((res) => res.ok ? res.json() : null)
        .then((doc) => { cachedVehicles = normalizeList(doc); document.dispatchEvent(new CustomEvent('danny:vehicles-ready')); })
        .catch(() => {})
        .finally(() => { loadingVehicles = null; });
    }
    await loadingVehicles;
    return cachedVehicles;
  }

  function syncPlanViewing(car, { showroomName, showroomLabel, showroomAddress }) {
    const panel = document.getElementById('detailViewingPanel');
    const btn = document.getElementById('detailPlanViewingBtn');
    const hint = document.getElementById('detailViewingToggleHint');
    if (!panel || !btn || !car) return;
    panel.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
    if (hint) hint.textContent = `${showroomName} ▾`;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    const setHref = (id, val) => { const el = document.getElementById(id); if (el) el.href = val; };
    const name = [car.year, car.brand, car.model].filter(Boolean).join(' ');
    const stock = car.stockId ? `Stock #${car.stockId}` : '';
    set('detailViewingStock', [name, stock].filter(Boolean).join(' · '));
    set('detailViewingShowroom', showroomLabel);
    set('detailViewingAddress', showroomAddress);
    const q = encodeURIComponent(showroomName + ' ' + showroomAddress);
    const maps = 'https://www.google.com/maps/search/?api=1&query=' + q;
    setHref('detailViewingMapsLink', maps);
    setHref('detailViewingWazeLink', 'https://waze.com/ul?q=' + q + '&navigate=yes');
    const origin = window.location.origin || 'https://danny.stocklist.workers.dev';
    const link = `${origin}/?vehicle=${encodeURIComponent(car.id)}`;
    const subject = stock ? `${name} (${stock})` : name;
    setHref('detailViewingWaLink', waUrl(`Hi Danny, I'd like to plan a viewing for the ${subject} at ${showroomLabel}.\n${link}\n${maps}`));
  }

  function syncSameBudgetRail(car) {
    const wrap = document.getElementById('detailMoreWrap');
    const rail = document.getElementById('detailMoreRail');
    const cnt = document.getElementById('detailMoreCount');
    const heading = document.getElementById('detailMoreHeading');
    if (!wrap || !rail || !car) return;
    const basePrice = Number(car.price) || 0;
    const curModelKey = `${car.brand} ${car.model}`.trim().toLowerCase();
    const availableOthers = cachedVehicles.filter((v) => v.id !== car.id && v.status === 'In Stock');
    const sameBudgetDiffCar = basePrice > 0
      ? availableOthers
          .filter((v) => {
            const p = Number(v.price) || 0;
            const key = `${v.brand} ${v.model}`.trim().toLowerCase();
            return p > 0 && key !== curModelKey && Math.abs(p - basePrice) <= Math.max(basePrice * 0.25, 35000);
          })
          .sort((a, b) => Math.abs(a.price - basePrice) - Math.abs(b.price - basePrice))
      : [];
    const others = sameBudgetDiffCar.length
      ? sameBudgetDiffCar
      : availableOthers.sort((a, b) => Math.abs(a.price - basePrice) - Math.abs(b.price - basePrice));
    if (!others.length) {
      wrap.classList.add('hidden');
      rail.innerHTML = '';
      return;
    }
    wrap.classList.remove('hidden');
    if (heading) heading.textContent = sameBudgetDiffCar.length ? 'Same budget, different car' : 'More available in showroom';
    if (cnt) cnt.textContent = `${others.length} available`;
    rail.innerHTML = others.map((v) => {
      const gap = basePrice > 0 && v.price > 0 ? v.price - basePrice : null;
      const gapLabel = gap === null ? '' : (gap === 0 ? 'Same price' : `${gap > 0 ? '+' : '−'}RM ${Math.abs(gap).toLocaleString('en-MY')}`);
      return `<button type="button" data-more-car-id="${esc(v.id)}" class="detail-more-card w-[168px] sm:w-[190px] shrink-0 snap-start rounded-2xl overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-left cursor-pointer flex flex-col">
        <div class="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
          <img src="${esc(v.image)}" alt="${esc(v.brand + ' ' + v.model)}" loading="lazy" decoding="async" class="w-full h-full object-cover car-photo-instock" />
          <span class="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/70 text-white backdrop-blur-md">${esc(v.year)}</span>
        </div>
        <div class="p-2.5 flex-1 flex flex-col justify-between gap-1">
          <div>
            <div class="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">${esc(v.brand)}${v.stockId ? ` · #${esc(v.stockId)}` : ''}</div>
            <div class="text-xs font-bold text-[var(--text-primary)] truncate">${esc(v.model)}</div>
          </div>
          <div class="flex items-baseline justify-between gap-1">
            <span class="text-xs font-bold text-[var(--accent)] tabular-nums">${esc(formatRM(v.price))}</span>
            ${gapLabel ? `<span class="text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">${esc(gapLabel)}</span>` : ''}
          </div>
        </div>
      </button>`;
    }).join('');
  }

  function enhancePublishConflict() {
    const errEl = document.getElementById('publishConfirmError');
    if (!errEl || errEl.classList.contains('hidden')) return;
    const reloadBtn = document.getElementById('publishConflictReloadBtn');
    if (!reloadBtn || document.getElementById('publishConflictCompareBtn')) return;

    const btnRow = document.createElement('div');
    btnRow.className = 'flex flex-wrap gap-2 pt-1';
    const compareBtn = document.createElement('button');
    compareBtn.type = 'button';
    compareBtn.id = 'publishConflictCompareBtn';
    compareBtn.className = 'px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-rose-500/40 text-[var(--text-primary)] text-xs font-bold';
    compareBtn.textContent = 'Compare changes';

    const diffBox = document.createElement('div');
    diffBox.id = 'publishConflictDiffBox';
    diffBox.className = 'hidden pt-2 text-[11px] text-[var(--text-primary)]';

    reloadBtn.parentNode?.insertBefore(btnRow, reloadBtn);
    btnRow.appendChild(compareBtn);
    btnRow.appendChild(reloadBtn);
    errEl.appendChild(diffBox);

    compareBtn.setAttribute('aria-controls', diffBox.id);
    compareBtn.setAttribute('aria-expanded', 'false');
    compareBtn.addEventListener('click', async () => {
      const info = document.getElementById('publishConfirmCarInfo');
      const local = { ...info?.dataset };
      const carId = local.vehicleId;
      const stillCurrent = () => diffBox.isConnected && info?.dataset.vehicleId === carId && !errEl.classList.contains('hidden');
      compareBtn.disabled = true;
      compareBtn.setAttribute('aria-expanded', 'true');
      diffBox.classList.remove('hidden');
      diffBox.textContent = 'Checking the latest saved version…';
      try {
        if (!carId) throw Error('Missing selection');
        const res = await fetch('/api/owner/content', { credentials: 'same-origin', cache: 'no-store' });
        if (!stillCurrent()) return;
        if (res.status === 401) {
          diffBox.textContent = 'Please sign in again to compare changes.';
          return;
        }
        if (!res.ok) throw Error('Inventory unavailable');
        const data = await res.json();
        if (!stillCurrent()) return;
        const source = data.draft ?? data.published;
        if (!Array.isArray(source?.document?.vehicles)) throw Error('No saved inventory');
        const raw = source.document.vehicles.find(v => v?.id === carId);
        if (!raw) {
          diffBox.textContent = data.draft
            ? 'This listing is not in the latest draft. Your edits are still in this tab.'
            : 'This listing is not in the published inventory. Your edits are still in this tab.';
          return;
        }
        const [latest] = normalizeList({vehicles:[raw]});
        const photoName = id => {
          const index = (raw.gallery || []).filter(g => g && !g.video && g.visible !== false).findIndex(g => g.id === id);
          return index < 0 ? 'Other photo' : 'Photo ' + (index + 1);
        };
        const rows = [
          ['Stock', local.stockId, latest.stockId],
          ['Price', formatRM(local.price), formatRM(latest.price)],
          ['Status', local.status, latest.status],
          ['Mileage', local.mileage && local.mileage !== '—' ? local.mileage : 'Not listed',
            raw.mileageKm === 0 && !raw.mileage ? '0 km' : latest.mileage],
        ].filter(([, mine, theirs]) => mine != null && mine !== theirs);
        if (local.coverPhotoId && raw.coverPhotoId && local.coverPhotoId !== raw.coverPhotoId) {
          rows.push(['Cover', photoName(local.coverPhotoId), photoName(raw.coverPhotoId)]);
        }
        if (raw.websiteHidden || raw.status === 'archived') rows.push(['Website', 'Listing', 'Removed']);
        const heading = data.draft ? 'Latest draft' : 'Published';
        const table = rows.length
          ? '<table class="w-full table-fixed text-left text-xs tabular-nums" style="overflow-wrap:anywhere"><thead><tr><th scope="col">Field</th><th scope="col">Your tab</th><th scope="col">' + heading + '</th></tr></thead><tbody>' +
            rows.map(([field, mine, theirs]) => '<tr class="border-t border-[var(--border-subtle)]"><th scope="row" class="py-2">' + esc(field) + '</th><td>' + esc(mine) + '</td><td class="font-semibold">' + esc(theirs) + '</td></tr>').join('') +
            '</tbody></table>'
          : '<p>No differences in the main details. Other edits may have changed.</p>';
        diffBox.innerHTML = table + '<p class="pt-2 text-xs">Reload replaces unsaved edits in this tab.</p>';
      } catch (_) {
        if (stillCurrent()) diffBox.textContent = 'Could not load the latest version. Try comparing again.';
      } finally {
        compareBtn.disabled = false;
      }
    });
  }

  function init() {
    document.getElementById('detailPlanViewingBtn')?.addEventListener('click', () => {
      const panel = document.getElementById('detailViewingPanel');
      const btn = document.getElementById('detailPlanViewingBtn');
      if (!panel || !btn) return;
      const opening = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !opening);
      btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    });

    const detailModal = document.getElementById('detailModal');
    const viewingWrap = document.getElementById('detailViewingWrap');
    const refreshDetail = async () => {
      const id = detailModal.dataset.vehicleId;
      if (!id || !detailModal.classList.contains('open')) return;
      // Never show the last vehicle's booking action while a new selection resolves.
      viewingWrap?.classList.add('hidden');
      const list = await ensureVehicles();
      if (id !== detailModal.dataset.vehicleId || !detailModal.classList.contains('open')) return;
      const car = list.find((vehicle) => vehicle.id === id);
      if (!car) return;
      if (car.status === 'In Stock' && detailModal.dataset.showroomAddress) {
        syncPlanViewing(car, detailModal.dataset);
        viewingWrap?.classList.remove('hidden');
      }
      syncSameBudgetRail(car);
    };

    // Comprehensive Desktop-First & Elder-Friendly UI/UX layer:
    // 1. Full-bleed edge-to-edge car photos (no black or blurred sidebars; contain only for auction docs)
    // 2. Desktop (>=960px): no hidden dropdowns for Filters, Showroom Map, Finance Estimate, or Visit Showroom
    // 3. Mobile (<960px): keep collapsible panels to save screen space
    // 4. Clear monthly estimate under price + higher-contrast, larger elder-friendly controls
    function initShowroomUxPolish() {
      if (!document.getElementById('dannyUxPolishStyle')) {
        const st = document.createElement('style');
        st.id = 'dannyUxPolishStyle';
        st.textContent = [
          /* 1. Full-bleed edge-to-edge car photography (zero sidebars); contain ONLY for docs */
          '#detailStageFrame:not([data-is-doc="true"]) #detailImage{object-fit:cover !important;}',
          '#detailModal #detailFullLink{display:none !important;}',
          '#detailStageFrame[data-is-doc="true"] #detailImage{object-fit:contain !important;object-position:50% 50% !important;background:#0b0d11;}',
          '#detailStageFrame #detailPrevPhotoBtn,#detailStageFrame #detailNextPhotoBtn{width:44px;height:44px;background:rgba(9,14,23,.78);border:1px solid rgba(255,255,255,.32);}',
          '#detailStageFrame #detailPrevPhotoBtn:hover,#detailStageFrame #detailNextPhotoBtn:hover{background:rgba(9,14,23,.95);}',

          /* 2. 60fps Quick View performance (remove full-viewport backdrop-blur GPU stall) */
          '#detailModal{backdrop-filter:none !important;-webkit-backdrop-filter:none !important;background:rgba(7,9,13,.74) !important;}',
          '#detailModal .quick-car-panel{will-change:transform,opacity;contain:layout style;}',
          '#detailGalleryThumbs{scrollbar-width:none;-ms-overflow-style:none;}',
          '#detailGalleryThumbs::-webkit-scrollbar{display:none;}',

          /* 3. Quick View monthly estimate pill right under price (mobile only; desktop already expands Finance) */
          '#detailMonthlyQuickBadge{margin-top:6px;font-size:.95rem;font-weight:650;color:var(--text-secondary);font-variant-numeric:tabular-nums;display:inline-flex;align-items:center;gap:6px;}',
          '#detailMonthlyQuickBadge strong{color:var(--text-primary);font-weight:750;}',
          '#detailMonthlyQuickBadge:empty{display:none;}',

          /* 4. Quiet-luxury flagship showroom polish (BMW / Porsche buyer aesthetic + universal clarity) */
          '#hero .showroom-hero-price{letter-spacing:-.03em;font-variant-numeric:tabular-nums;}',
          '#hero .showroom-hero-specs span{letter-spacing:.02em;font-weight:580;}',
          '.showroom-card-facts dt{font-size:.8125rem !important;font-weight:550;letter-spacing:.03em;text-transform:uppercase;color:var(--text-secondary);}',
          '.showroom-card-facts dd{font-size:.98rem !important;font-weight:650;letter-spacing:-.01em;font-variant-numeric:tabular-nums;}',
          '.showroom-card-asking strong{font-size:1.45rem !important;letter-spacing:-.03em;font-variant-numeric:tabular-nums;}',
          '.showroom-card-asking small{font-size:.875rem !important;font-weight:580;color:var(--text-secondary);}',
          '.showroom-card-actions button,.showroom-primary,.showroom-browse,.showroom-card-button{font-size:.9rem !important;min-height:44px;letter-spacing:-.01em;transition:transform .2s cubic-bezier(.22,1,.36,1),box-shadow .2s ease,background-color .2s ease,border-color .2s ease;}',
          '#vehicleGrid [data-owner-edit]{background:#161920 !important;color:#fff !important;border:1px solid rgba(255,255,255,.12) !important;box-shadow:0 2px 8px rgba(0,0,0,.14);}',
          '#vehicleGrid [data-owner-edit]:hover{background:#272c38 !important;}',
          '#vehicleGrid article,#vehicleGrid .showroom-card{border:1px solid var(--border-subtle);transition:transform .28s cubic-bezier(.22,1,.36,1),box-shadow .28s ease,border-color .28s ease;}',
          '#vehicleGrid article:hover,#vehicleGrid .showroom-card:hover{transform:translateY(-3px);box-shadow:0 18px 42px rgba(0,0,0,.10);border-color:var(--border-strong);}',
          '#vehicleGrid article img,#vehicleGrid .showroom-card img{transition:transform .5s cubic-bezier(.22,1,.36,1);}',
          '#vehicleGrid article:hover img,#vehicleGrid .showroom-card:hover img{transform:scale(1.025);}',
          '#detailSpecsGrid dt{font-size:.8125rem !important;font-weight:550;letter-spacing:.03em;text-transform:uppercase;color:var(--text-secondary);}',
          '#detailSpecsGrid dd{font-size:1.02rem !important;font-weight:650;letter-spacing:-.01em;}',
          '#detailName{letter-spacing:-.035em !important;line-height:1.1 !important;}',
          '#detailPrice{letter-spacing:-.03em !important;font-variant-numeric:tabular-nums;}',
          '#detailStageFrame{box-shadow:0 14px 36px rgba(0,0,0,.14);}',
          '#detailModal .quick-car-actions #detailWhatsappLink{font-size:.96rem !important;font-weight:700 !important;min-height:50px !important;padding-inline:22px !important;letter-spacing:-.01em;box-shadow:0 8px 20px rgba(16,185,129,.22);}',
          '#detailModal .quick-car-actions #detailCompareToggleBtn{font-size:.9rem !important;min-height:50px !important;border:1px solid var(--border-subtle);}',
          '#location #locAddress{font-size:.9375rem !important;line-height:1.55 !important;}',
          '#location .location-actions a,#location .location-actions button{min-height:44px !important;font-size:.875rem !important;padding-inline:18px !important;letter-spacing:-.01em;}',
          '#location #showroomTabs button{min-height:44px !important;font-size:.875rem !important;transition:background-color .18s ease,color .18s ease,box-shadow .18s ease;}',

          /* 5. Precision hairline sliders, filter bar, bento tiles & clean grade help */
          'input[type="range"]#bentoBudgetSlider,input[type="range"]#calcDownSlider,input[type="range"]#calcTenureSlider,input[type="range"]#calcRateSlider{height:4px !important;min-height:4px !important;padding:0 !important;margin:10px 0 !important;border:0 !important;border-radius:999px !important;background:rgba(15,23,42,.18) !important;cursor:pointer;}',
          'input[type="range"]#bentoBudgetSlider::-webkit-slider-thumb,input[type="range"]#calcDownSlider::-webkit-slider-thumb,input[type="range"]#calcTenureSlider::-webkit-slider-thumb,input[type="range"]#calcRateSlider::-webkit-slider-thumb{width:18px !important;height:18px !important;border-radius:999px;background:#111318 !important;border:2px solid #fff !important;box-shadow:0 2px 6px rgba(0,0,0,.28);cursor:grab;}',
          'input[type="range"]#bentoBudgetSlider::-moz-range-thumb,input[type="range"]#calcDownSlider::-moz-range-thumb,input[type="range"]#calcTenureSlider::-moz-range-thumb,input[type="range"]#calcRateSlider::-moz-range-thumb{width:18px !important;height:18px !important;border-radius:999px;background:#111318 !important;border:2px solid #fff !important;box-shadow:0 2px 6px rgba(0,0,0,.28);cursor:grab;}',
          '.showroom-filter-bar #searchInput{min-height:46px !important;font-size:.9375rem !important;border:1px solid var(--border-subtle) !important;transition:border-color .18s ease,box-shadow .18s ease;}',
          '.showroom-filter-bar #stockMaxPrice,.showroom-filter-bar select{min-height:44px !important;font-size:.875rem !important;border:1px solid var(--border-subtle) !important;}',
          '#categoryPills button{min-height:38px !important;padding-inline:14px !important;font-size:.85rem !important;font-weight:620 !important;letter-spacing:-.01em;}',
          '#dannyContact .contact-actions a{min-height:46px !important;font-size:.92rem !important;font-weight:700 !important;}',
          '#bentoBudgetTile #bentoBudgetValue{font-size:2rem !important;font-weight:750 !important;letter-spacing:-.03em;font-variant-numeric:tabular-nums;}',
          '#bentoBudgetTile #bentoFilterJumpBtn{min-height:46px !important;font-size:.92rem !important;font-weight:680 !important;}',
          '#detailAuctionGradeHelp{border:0 !important;border-top:1px solid var(--border-subtle) !important;border-radius:0 !important;padding:4px 0 !important;background:transparent !important;}',
          '#detailAuctionGradeHelp summary{min-height:36px;display:inline-flex;align-items:center;gap:6px;font-size:.84rem !important;font-weight:600;color:var(--text-secondary);cursor:pointer;}',
          '#detailAuctionGradeHelp summary:hover{color:var(--text-primary);}',
          '#detailAuctionGradeHelp p{font-size:.85rem !important;line-height:1.55;padding:4px 0 8px;color:var(--text-secondary);}',
          '#detailGalleryTabs button{min-height:36px !important;padding-inline:12px !important;font-size:.84rem !important;font-weight:620 !important;}',
          '#detailGalleryThumbs button{min-height:56px !important;border-radius:10px !important;transition:transform .16s ease,opacity .16s ease;}',
          '#detailGalleryThumbs button:hover{opacity:1;transform:translateY(-1px);}',

          /* 6. Expanded desktop panels. Hero composition lives in apple-showroom.css. */
          '@media (min-width: 960px){',
          '  #detailMonthlyQuickBadge{display:none !important;}',
          '  #stockFilterToggle{display:none !important;}',
          '  #stockFilterPanel{display:flex !important;flex-wrap:wrap;align-items:center;gap:10px;}',
          '  #detailModal .quick-car-panel{max-width:78rem !important;}',
          '  #detailModal .quick-car-scroll{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) !important;gap:28px !important;align-items:start !important;}',
          '  #detailModal .quick-car-photos{position:static !important;align-self:start !important;}',
          '  #detailModal .quick-car-info{gap:14px !important;}',
          '  #detailModal #detailLoanCalcBox,#detailModal #detailViewingWrap{border:1px solid var(--border-subtle) !important;border-radius:16px !important;background:var(--bg-subtle) !important;padding:0 16px !important;}',
          '  #detailModal #detailLoanCalcBox summary{pointer-events:none;font-size:1rem !important;font-weight:700 !important;min-height:44px !important;padding:12px 0 6px !important;}',
          '  #detailModal #detailLoanCalcBox summary::after{display:none !important;}',
          '  #detailModal #detailPlanViewingBtn{pointer-events:none;padding:12px 0 6px !important;min-height:42px !important;font-size:1rem !important;font-weight:700 !important;}',
          '  #detailModal #detailPlanViewingBtn::after,#detailModal #detailViewingToggleHint{display:none !important;}',
          '  #detailModal #detailViewingPanel{display:block !important;border-top:0 !important;padding:4px 0 14px !important;}',
          '  #detailModal #detailViewingAddress{font-size:.9rem !important;line-height:1.55 !important;}',
          '  #detailModal #detailViewingPanel a{min-height:44px !important;font-size:.875rem !important;padding:0 14px !important;}',
          '  #detailModal #detailFullLink{display:none !important;}',
          '  #showroomMapPanel > summary{pointer-events:none;list-style:none;font-size:.95rem !important;font-weight:700 !important;margin-bottom:8px;}',
          '  #showroomMapPanel > summary::after,#showroomMapPanel > summary::-webkit-details-marker{display:none !important;}',
          '}',

          /* 7. Silky Apple/Porsche-grade directional transitions (uses CSS `translate` so `transform: scale(zoom)` is never overridden) */
          '@keyframes dannyGlideNext{0%{opacity:0;translate:22px 0;}100%{opacity:1;translate:0 0;}}',
          '@keyframes dannyGlidePrev{0%{opacity:0;translate:-22px 0;}100%{opacity:1;translate:0 0;}}',
          '@keyframes dannySoftFade{0%{opacity:0;translate:0 6px;}100%{opacity:1;translate:0 0;}}',
          '@keyframes dannyHeroTextIn{0%{opacity:0;translate:0 10px;}100%{opacity:1;translate:0 0;}}',
          '#heroImage.danny-glide-next{animation:dannyGlideNext .44s cubic-bezier(.22,1,.36,1) both;}',
          '#heroImage.danny-glide-prev{animation:dannyGlidePrev .44s cubic-bezier(.22,1,.36,1) both;}',
          '#heroVehicleInfo.danny-text-in,#heroPrice.danny-text-in{animation:dannyHeroTextIn .38s cubic-bezier(.22,1,.36,1) both;}',
          '#detailImage.danny-glide-next{animation:dannyGlideNext .28s cubic-bezier(.22,1,.36,1) both;}',
          '#detailImage.danny-glide-prev{animation:dannyGlidePrev .28s cubic-bezier(.22,1,.36,1) both;}',
          '#detailImage.danny-soft-fade{animation:dannySoftFade .24s cubic-bezier(.22,1,.36,1) both;}',
          '#detailModal .quick-car-info.danny-glide-next{animation:dannyGlideNext .32s cubic-bezier(.22,1,.36,1) both;}',
          '#detailModal .quick-car-info.danny-glide-prev{animation:dannyGlidePrev .32s cubic-bezier(.22,1,.36,1) both;}',
          /* 8. Restored Apple x Porsche signature micro-interactions (spotlight, tactile spring, scroll reveal, border-beam) */
          '.bento-tile.no-tilt::after{opacity:0;transition:opacity .35s ease;background:radial-gradient(420px circle at var(--tx,50%) var(--ty,50%),rgba(255,255,255,.11),transparent 62%) !important;}',
          'html:not(.dark) .bento-tile.no-tilt::after{background:radial-gradient(420px circle at var(--tx,50%) var(--ty,50%),rgba(15,23,42,.055),transparent 62%) !important;}',
          '.bento-tile.no-tilt:hover::after{opacity:1 !important;}',
          '#heroInspectBtn,#heroWhatsappLink,#bentoFilterJumpBtn,.showroom-card-actions button{transition:transform .24s cubic-bezier(.22,1,.36,1),box-shadow .24s ease,background-color .22s ease,border-color .22s ease !important;}',
          '#heroInspectBtn:active,#heroWhatsappLink:active,#bentoFilterJumpBtn:active,.showroom-card-actions button:active{transform:scale(.965) !important;}',
          '#heroInspectBtn{position:relative;isolation:isolate;box-shadow:0 10px 28px -8px rgba(0,0,0,.45);}',
          '#heroInspectBtn:hover{box-shadow:0 14px 34px -8px rgba(255,255,255,.28);}',
          '.danny-reveal-ready{opacity:0;translate:0 16px;transition:opacity .52s cubic-bezier(.22,1,.36,1),translate .52s cubic-bezier(.22,1,.36,1);}',
          '.danny-reveal-ready.danny-revealed{opacity:1;translate:0 0;}',
          '#showroomTabs button,#categoryPills button,#detailGalleryTabs button{transition:transform .22s cubic-bezier(.22,1,.36,1),background-color .22s ease,color .22s ease,box-shadow .22s ease,border-color .22s ease !important;}',
          '#showroomTabs button:active,#categoryPills button:active,#detailGalleryTabs button:active{transform:scale(.96) !important;}',
          '.danny-xfade-ghost{position:absolute !important;inset:0 !important;width:100% !important;height:100% !important;object-fit:cover !important;pointer-events:none !important;z-index:1 !important;opacity:1;transition:opacity .42s cubic-bezier(.22,1,.36,1) !important;}',
          '.danny-xfade-ghost.is-out{opacity:0 !important;}',
          '#hero .showroom-hero-photo{isolation:isolate;z-index:0;}',
          '#heroImage{position:absolute !important;inset:0 !important;width:100% !important;height:100% !important;object-fit:cover !important;z-index:2;}',
          '#hero .showroom-hero-photo::after{z-index:3 !important;}',
          '#hero .showroom-hero-nav{z-index:3;}',
          '@media (prefers-reduced-motion: reduce){',
          '  .danny-reveal-ready{opacity:1 !important;translate:none !important;transition:none !important;}',
          '  #heroImage.danny-glide-next,#heroImage.danny-glide-prev,#heroVehicleInfo.danny-text-in,#heroPrice.danny-text-in,#detailImage.danny-glide-next,#detailImage.danny-glide-prev,#detailImage.danny-soft-fade,#detailModal .quick-car-info.danny-glide-next,#detailModal .quick-car-info.danny-glide-prev{animation:none !important;}',
          '}'
        ].join('');
        document.head.appendChild(st);
      }

      const isDesktop = () => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 960px)').matches && !/jsdom/i.test(navigator.userAgent || '');

      // Sync portrait/doc stage mode (cover for car photos, contain only for Docs/auction sheets)
      // and preserve saved Adjust Focus X/Y + Zoom even when apple-showroom sets is-fit-mode on portrait photos.
      const frame = document.getElementById('detailStageFrame');
      const img = document.getElementById('detailImage');
      if (frame && img) {
        let syncingFraming = false;
        const cleanUrl = (u) => String(u || '').split('#')[0].split('?')[0];
        const syncDocFlag = () => {
          if (syncingFraming) return;
          syncingFraming = true;
          try {
            const activeTab = document.querySelector('#detailGalleryTabs button[aria-pressed="true"]');
            const cat = activeTab?.getAttribute('data-gal-cat') || '';
            const src = img.getAttribute('src') || '';
            const modalId = document.getElementById('detailModal')?.dataset?.vehicleId || '';
            const car = modalId ? cachedVehicles.find((v) => v.id === modalId) : null;
            const match = car?.gallery?.find((g) => g.url && cleanUrl(g.url) === cleanUrl(src)) || null;
            const isDoc = cat === 'Docs' || Boolean(match?.isDoc) || /auction[-_]?report|auction[-_]?sheet/i.test(src);
            frame.setAttribute('data-is-doc', isDoc ? 'true' : 'false');
            if (!isDoc && frame.classList.contains('is-fit-mode')) {
              const origin = (img.style.transformOrigin || '').trim();
              if (origin && img.style.objectPosition !== origin) {
                img.style.objectPosition = origin;
              }
              const rawZoom = match?.zoom ?? (car && cleanUrl(car.image) === cleanUrl(src) ? car.zoom : null);
              const zoomPct = Number(rawZoom);
              if (zoomPct > 100) {
                const wantTransform = `scale(${zoomPct / 100})`;
                if (img.style.transform !== wantTransform) img.style.transform = wantTransform;
              }
            }
          } finally {
            syncingFraming = false;
          }
        };
        new MutationObserver(syncDocFlag).observe(img, { attributes: true, attributeFilter: ['src', 'class', 'style'] });
        new MutationObserver(syncDocFlag).observe(frame, { attributes: true, attributeFilter: ['class'] });
        const tabs = document.getElementById('detailGalleryTabs');
        if (tabs) new MutationObserver(syncDocFlag).observe(tabs, { subtree: true, attributes: true, childList: true });
        document.addEventListener('danny:vehicles-ready', syncDocFlag);
        syncDocFlag();
      }

      // Live monthly estimate right under cash price in Quick View
      const priceEl = document.getElementById('detailPrice');
      const monthlyOut = document.getElementById('calcMonthlyOut');
      if (priceEl && monthlyOut) {
        let badge = document.getElementById('detailMonthlyQuickBadge');
        if (!badge) {
          badge = document.createElement('div');
          badge.id = 'detailMonthlyQuickBadge';
          priceEl.insertAdjacentElement('afterend', badge);
        }
        const syncMonthly = () => {
          const txt = (monthlyOut.textContent || '').trim();
          const loanBox = document.getElementById('detailLoanCalcBox');
          if (txt && txt !== '—' && loanBox && !loanBox.classList.contains('hidden')) {
            badge.innerHTML = `<span>Est. monthly:</span><strong>${esc(txt)}</strong>`;
          } else {
            badge.textContent = '';
          }
        };
        new MutationObserver(syncMonthly).observe(monthlyOut, { childList: true, characterData: true, subtree: true });
        syncMonthly();
      }

      // Desktop-only auto-open for Filters, Showroom Map, and Quick View Finance Estimate
      const syncDesktopPanels = () => {
        if (!isDesktop()) return;
        const filterPanel = document.getElementById('stockFilterPanel');
        const filterBtn = document.getElementById('stockFilterToggle');
        if (filterPanel && filterPanel.hidden) {
          filterPanel.hidden = false;
          filterBtn?.setAttribute('aria-expanded', 'true');
        }
        const mapPanel = document.getElementById('showroomMapPanel');
        if (mapPanel && !mapPanel.open) {
          mapPanel.open = true;
          mapPanel.dispatchEvent(new Event('toggle'));
        }
        const loanBox = document.getElementById('detailLoanCalcBox');
        if (loanBox && !loanBox.classList.contains('hidden') && !loanBox.open) {
          loanBox.open = true;
        }
      };

      syncDesktopPanels();
      if (detailModal) {
        new MutationObserver(() => {
          if (detailModal.classList.contains('open')) syncDesktopPanels();
        }).observe(detailModal, { attributes: true, attributeFilter: ['class', 'data-vehicle-id'] });
      }
      window.addEventListener('resize', syncDesktopPanels, { passive: true });
      // Direct 1-click Log out button in #ownerBar so owner never has to hunt for sign-out
      const ownerBar = document.getElementById('ownerBar');
      if (ownerBar && !document.getElementById('ownerBarLogoutBtn')) {
        const outBtn = document.createElement('button');
        outBtn.type = 'button';
        outBtn.id = 'ownerBarLogoutBtn';
        outBtn.className = 'tap-target px-3.5 rounded-full border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors';
        outBtn.textContent = 'Log out';
        outBtn.addEventListener('click', async () => {
          outBtn.disabled = true;
          outBtn.textContent = 'Logging out…';
          const adminOut = document.getElementById('adminSignOutBtn');
          if (adminOut) {
            adminOut.click();
            setTimeout(() => { outBtn.disabled = false; outBtn.textContent = 'Log out'; }, 800);
            return;
          }
          try {
            await fetch('/api/owner/logout', { method: 'POST', credentials: 'same-origin' });
          } catch (_) {}
          window.location.reload();
        });
        ownerBar.appendChild(outBtn);
      }

      // Smooth directional transitions for Hero car switch, Quick View car switch, and Quick View photo switch
      // + preloading adjacent Hero covers so pressing right/left arrows never flashes blank.
      const replayAnim = (el, cls) => {
        if (!el) return;
        el.classList.remove('danny-glide-next', 'danny-glide-prev', 'danny-soft-fade', 'danny-text-in');
        void el.offsetWidth;
        el.classList.add(cls);
      };

      let heroDir = 1;
      const heroDock = document.getElementById('heroSwitcherDock');
      heroDock?.addEventListener('click', (e) => {
        const btn = e.target.closest?.('[data-hero-step]');
        if (btn) heroDir = Number(btn.dataset.heroStep) < 0 ? -1 : 1;
      }, true);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { heroDir = -1; detailPhotoDir = -1; }
        else if (e.key === 'ArrowRight') { heroDir = 1; detailPhotoDir = 1; }
      }, true);

      const heroImg = document.getElementById('heroImage');
      let lastHeroSrc = heroImg?.getAttribute('src') || '';
      const preloadedHero = new Set();
      const warmHeroNeighbors = () => {
        if (navigator.connection?.saveData || !cachedVehicles.length || !heroImg) return;
        const curSrc = (heroImg.getAttribute('src') || '').split('?')[0];
        const idx = cachedVehicles.findIndex((v) => v.image && v.image.split('?')[0] === curSrc);
        if (idx < 0) return;
        [-1, 1, 2].forEach((offset) => {
          const target = cachedVehicles[(idx + offset + cachedVehicles.length) % cachedVehicles.length];
          if (target?.image && !preloadedHero.has(target.image)) {
            preloadedHero.add(target.image);
            const pre = new Image();
            pre.decoding = 'async';
            pre.src = target.image;
          }
        });
      };
      const spawnCrossfadeGhost = (targetImg, prevSrc, prevPos, prevTransform, prevOrigin, prevLandscape) => {
        if (!canReveal || !targetImg || !prevSrc || !targetImg.parentElement) return;
        const host = targetImg.parentElement;
        host.querySelectorAll('.danny-xfade-ghost').forEach((n) => n.remove());
        const ghost = document.createElement('img');
        ghost.src = prevSrc;
        ghost.alt = '';
        ghost.setAttribute('aria-hidden', 'true');
        ghost.className = 'danny-xfade-ghost';
        if (prevLandscape) ghost.dataset.heroLandscape = prevLandscape;
        if (prevPos) ghost.style.objectPosition = prevPos;
        if (prevOrigin) ghost.style.transformOrigin = prevOrigin;
        if (prevTransform) ghost.style.transform = prevTransform;
        host.insertBefore(ghost, targetImg);
        requestAnimationFrame(() => ghost.classList.add('is-out'));
        setTimeout(() => ghost.remove(), 460);
      };

      if (heroImg) {
        let lastHeroPos = heroImg.style.objectPosition || '';
        let lastHeroTf = heroImg.style.transform || '';
        let lastHeroOrigin = heroImg.style.transformOrigin || '';
        let lastHeroLandscape = heroImg.dataset.heroLandscape;
        new MutationObserver(() => {
          const nextSrc = heroImg.getAttribute('src') || '';
          if (!nextSrc) return;
          if (nextSrc === lastHeroSrc) {
            if (heroImg.dataset.heroLandscape !== undefined) lastHeroLandscape = heroImg.dataset.heroLandscape;
            return;
          }
          const prevSrc = lastHeroSrc;
          const pPos = lastHeroPos;
          const pTf = lastHeroTf;
          const pOr = lastHeroOrigin;
          const pLandscape = lastHeroLandscape;
          lastHeroSrc = nextSrc;
          lastHeroPos = heroImg.style.objectPosition || '';
          lastHeroTf = heroImg.style.transform || '';
          lastHeroOrigin = heroImg.style.transformOrigin || '';
          lastHeroLandscape = heroImg.dataset.heroLandscape;
          if (prevSrc) {
            spawnCrossfadeGhost(heroImg, prevSrc, pPos, pTf, pOr, pLandscape);
            replayAnim(heroImg, heroDir < 0 ? 'danny-glide-prev' : 'danny-glide-next');
            replayAnim(document.getElementById('heroVehicleInfo'), 'danny-text-in');
            replayAnim(document.getElementById('heroPrice'), 'danny-text-in');
          }
          warmHeroNeighbors();
        }).observe(heroImg, { attributes: true, attributeFilter: ['src', 'data-hero-landscape'] });
        document.addEventListener('danny:vehicles-ready', warmHeroNeighbors);
        ensureVehicles().then(warmHeroNeighbors).catch(() => {});
      }

      let detailCarDir = 1;
      let detailPhotoDir = 0;
      document.getElementById('detailPrevCarBtn')?.addEventListener('click', () => { detailCarDir = -1; detailPhotoDir = -1; }, true);
      document.getElementById('detailNextCarBtn')?.addEventListener('click', () => { detailCarDir = 1; detailPhotoDir = 1; }, true);
      document.getElementById('detailPrevPhotoBtn')?.addEventListener('click', () => { detailPhotoDir = -1; }, true);
      document.getElementById('detailNextPhotoBtn')?.addEventListener('click', () => { detailPhotoDir = 1; }, true);
      document.getElementById('detailGalleryThumbs')?.addEventListener('click', () => { detailPhotoDir = 0; }, true);

      let lastModalCarId = '';
      if (detailModal) {
        new MutationObserver(() => {
          const isOpen = detailModal.classList.contains('open');
          const curId = detailModal.dataset.vehicleId || '';
          if (isOpen && curId && lastModalCarId && curId !== lastModalCarId) {
            replayAnim(detailModal.querySelector('.quick-car-info'), detailCarDir < 0 ? 'danny-glide-prev' : 'danny-glide-next');
          }
          lastModalCarId = isOpen ? curId : '';
        }).observe(detailModal, { attributes: true, attributeFilter: ['class', 'data-vehicle-id'] });
      }

      if (img) {
        let lastDetailImgSrc = img.getAttribute('src') || '';
        new MutationObserver(() => {
          const nextSrc = img.getAttribute('src') || '';
          if (!nextSrc || nextSrc === lastDetailImgSrc) return;
          const hadPrev = Boolean(lastDetailImgSrc);
          lastDetailImgSrc = nextSrc;
          if (hadPrev) {
            const cls = detailPhotoDir < 0 ? 'danny-glide-prev' : (detailPhotoDir > 0 ? 'danny-glide-next' : 'danny-soft-fade');
            replayAnim(img, cls);
          }
        }).observe(img, { attributes: true, attributeFilter: ['src'] });
      }

      // Restored Apple x Porsche micro-interactions (desktop pointer spotlight, subtle magnetic CTAs, smooth scroll-reveal)
      const isFinePointer = typeof window.matchMedia === 'function'
        && window.matchMedia('(hover: hover) and (pointer: fine)').matches
        && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        && !/jsdom/i.test(navigator.userAgent || '');

      if (isFinePointer) {
        // 1. Cursor-following glass spotlight on all Bento tiles
        document.querySelectorAll('.bento-tile').forEach((tile) => {
          let raf = 0;
          tile.addEventListener('pointermove', (e) => {
            if (raf) return;
            raf = requestAnimationFrame(() => {
              raf = 0;
              const r = tile.getBoundingClientRect();
              tile.style.setProperty('--tx', `${Math.round(e.clientX - r.left)}px`);
              tile.style.setProperty('--ty', `${Math.round(e.clientY - r.top)}px`);
            });
          }, { passive: true });
        });

        // 2. Subtle magnetic spring pull (max 4px) on hero & primary CTA buttons
        const bindMagnetic = (el) => {
          if (!el || el.dataset.dannyMagnetic) return;
          el.dataset.dannyMagnetic = '1';
          el.addEventListener('pointermove', (e) => {
            const r = el.getBoundingClientRect();
            const dx = ((e.clientX - r.left) / r.width - 0.5) * 8;
            const dy = ((e.clientY - r.top) / r.height - 0.5) * 6;
            el.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
          }, { passive: true });
          el.addEventListener('pointerleave', () => { el.style.translate = '0px 0px'; }, { passive: true });
        };
        ['heroInspectBtn', 'heroWhatsappLink', 'bentoFilterJumpBtn', 'detailWhatsappLink'].forEach((id) => {
          bindMagnetic(document.getElementById(id));
        });
      }

      // 3. Smooth staggered scroll-reveal for Bento tiles & Stock cards (safe in real browsers, skipped in jsdom/reduced-motion)
      const canReveal = typeof IntersectionObserver === 'function'
        && !/jsdom/i.test(navigator.userAgent || '')
        && !(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      if (canReveal) {
        const revObs = new IntersectionObserver((entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) {
              en.target.classList.add('danny-revealed');
              revObs.unobserve(en.target);
            }
          });
        }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });

        const attachReveal = (nodes) => {
          let delayIdx = 0;
          nodes.forEach((node) => {
            if (!node || node.dataset.dannyRevealBound) return;
            node.dataset.dannyRevealBound = '1';
            const rect = node.getBoundingClientRect();
            if (rect.top < window.innerHeight * 0.92) return; // already visible above fold
            node.classList.add('danny-reveal-ready');
            node.style.transitionDelay = `${Math.min(delayIdx * 45, 220)}ms`;
            delayIdx += 1;
            revObs.observe(node);
          });
        };

        attachReveal(document.querySelectorAll('.bento-tile'));
        const grid = document.getElementById('vehicleGrid');
        if (grid) {
          attachReveal(grid.querySelectorAll('article, .showroom-card'));
          new MutationObserver(() => {
            attachReveal(grid.querySelectorAll('article, .showroom-card'));
          }).observe(grid, { childList: true });
        }
      }

      // 4. Hero ambient slide progress hairline (synced to #heroCounter, zero impact on pricing/framing)
      const heroSection = document.getElementById('hero');
      if (heroSection && !document.getElementById('heroProgressRail')) {
        const rail = document.createElement('div');
        rail.id = 'heroProgressRail';
        rail.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('div');
        fill.id = 'heroProgressFill';
        rail.appendChild(fill);
        heroSection.appendChild(rail);
        const syncHeroProgress = () => {
          const txt = (document.getElementById('heroCounter')?.textContent || '').trim();
          const m = txt.match(/(\d+)\s*\/\s*(\d+)/);
          if (!m) { rail.style.opacity = '0'; return; }
          const cur = Math.max(1, Number(m[1]));
          const tot = Math.max(1, Number(m[2]));
          rail.style.opacity = tot > 1 ? '1' : '0';
          fill.style.width = `${Math.min(100, Math.round((cur / tot) * 100))}%`;
        };
        const dock = document.getElementById('heroSwitcherDock');
        if (dock) new MutationObserver(syncHeroProgress).observe(dock, { childList: true, characterData: true, subtree: true });
        syncHeroProgress();
      }

      // 4b. Scroll-aware header glass elevation
      const topHeader = document.querySelector('body > header');
      if (topHeader && !/jsdom/i.test(navigator.userAgent || '')) {
        const syncHdrScroll = () => topHeader.classList.toggle('at-scrolled', window.scrollY > 24);
        window.addEventListener('scroll', syncHdrScroll, { passive: true });
        syncHdrScroll();
      }

      // 4c. Hardware-grade glowing filled-track range sliders
      const syncSliderFill = (el) => {
        if (!el) return;
        const min = Number(el.min || 0);
        const max = Number(el.max || 100);
        const val = Number(el.value || min);
        const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
        el.dataset.atSlider = '1';
        el.style.setProperty('--slider-pct', `${pct.toFixed(1)}%`);
      };
      ['bentoBudgetSlider', 'calcDownSlider', 'calcTenureSlider', 'calcRateSlider', 'editFocalX', 'editFocalY', 'editZoom'].forEach((sid) => {
        const s = document.getElementById(sid);
        if (!s || s.dataset.atSliderBound) return;
        s.dataset.atSliderBound = '1';
        s.addEventListener('input', () => syncSliderFill(s));
        s.addEventListener('change', () => syncSliderFill(s));
        syncSliderFill(s);
      });

      // 4d. Interactive Desktop Hero Thumbnail Filmstrip (jumps natively via #heroSwitcherDock)
      const renderHeroFilmstrip = () => {
        if (!heroSection || /jsdom/i.test(navigator.userAgent || '')) return;
        const dock = document.getElementById('heroSwitcherDock');
        const txt = (document.getElementById('heroCounter')?.textContent || '').trim();
        const m = txt.match(/(\d+)\s*\/\s*(\d+)/);
        const curIdx = m ? Math.max(0, Number(m[1]) - 1) : 0;
        const tot = m ? Number(m[2]) : cachedVehicles.length;
        let strip = document.getElementById('heroFilmstrip');
        if (!strip) {
          strip = document.createElement('div');
          strip.id = 'heroFilmstrip';
          strip.setAttribute('role', 'group');
          strip.setAttribute('aria-label', 'Featured vehicles');
          heroSection.appendChild(strip);
        }
        const sourceList = cachedVehicles.length ? cachedVehicles : (typeof window !== 'undefined' && window.CMS_DATA ? normalizeList(window.CMS_DATA) : []);
        const available = sourceList.filter((v) => v.image && v.status === 'In Stock');
        const pool = available.length >= 2 ? available : sourceList.filter((v) => v.image);
        const list = pool.slice(0, Math.min(tot || pool.length, 6));
        if (list.length <= 1) {
          strip.hidden = true;
          return;
        }
        strip.hidden = false;
        if (strip.dataset.count !== String(list.length)) {
          strip.dataset.count = String(list.length);
          strip.innerHTML = list.map((v, i) =>
            `<button type="button" class="at-filmstrip-btn${i === curIdx ? ' is-active' : ''}" data-film-idx="${i}" aria-label="${esc([v.year, v.brand, v.model].filter(Boolean).join(' '))}">` +
            `<img src="${esc(v.image)}" alt="" loading="lazy" decoding="async" />` +
            `<span class="at-filmstrip-cap">${esc(v.model || v.brand)}</span></button>`
          ).join('');
          strip.onclick = (e) => {
            const btn = e.target.closest?.('[data-film-idx]');
            if (!btn || !dock) return;
            const targetIdx = Number(btn.dataset.filmIdx);
            const curMatch = (document.getElementById('heroCounter')?.textContent || '').match(/(\d+)\s*\/\s*(\d+)/);
            const nowIdx = curMatch ? Number(curMatch[1]) - 1 : 0;
            const delta = targetIdx - nowIdx;
            if (!delta) return;
            heroDir = delta < 0 ? -1 : 1;
            const proxy = document.createElement('button');
            proxy.type = 'button';
            proxy.hidden = true;
            proxy.dataset.heroStep = String(delta);
            dock.appendChild(proxy);
            proxy.click();
            proxy.remove();
          };
        } else {
          strip.querySelectorAll('.at-filmstrip-btn').forEach((b, i) => b.classList.toggle('is-active', i === curIdx));
        }
      };
      const heroDockForStrip = document.getElementById('heroSwitcherDock');
      if (heroDockForStrip) {
        new MutationObserver(renderHeroFilmstrip).observe(heroDockForStrip, { childList: true, characterData: true, subtree: true });
      }
      document.addEventListener('danny:vehicles-ready', renderHeroFilmstrip);
      renderHeroFilmstrip();

      // 4e. Desktop Card Hover Photo Scrubbing (Porsche / Collecting Cars style instant gallery peek)
      const bindCardScrub = () => {
        if (!isFinePointer || !cachedVehicles.length) return;
        const grid = document.getElementById('vehicleGrid');
        if (!grid) return;
        grid.querySelectorAll('article, .showroom-card').forEach((card) => {
          if (card.dataset.atScrubBound) return;
          const cardImg = card.querySelector('img');
          if (!cardImg) return;
          const rawSrc = (cardImg.getAttribute('src') || '').split('?')[0];
          const carId = card.dataset.vehicleId || card.dataset.id || card.querySelector('[data-vehicle-id]')?.dataset.vehicleId || '';
          const car = (carId && cachedVehicles.find((v) => v.id === carId))
            || cachedVehicles.find((v) => v.image && v.image.split('?')[0] === rawSrc);
          if (!car) return;
          const photos = [car.image, ...(car.gallery || []).filter((g) => g.url && !g.isDoc).map((g) => g.url)]
            .filter((u, idx, arr) => u && arr.indexOf(u) === idx)
            .slice(0, 5);
          if (photos.length < 2) return;
          card.dataset.atScrubBound = '1';
          const photoHost = cardImg.parentElement;
          if (!photoHost) return;
          if (getComputedStyle(photoHost).position === 'static') photoHost.style.position = 'relative';
          const bars = document.createElement('div');
          bars.className = 'at-scrub-bars';
          bars.setAttribute('aria-hidden', 'true');
          bars.innerHTML = photos.map((_, i) => `<span class="at-scrub-seg${i === 0 ? ' is-on' : ''}"></span>`).join('');
          photoHost.appendChild(bars);
          const segs = bars.querySelectorAll('.at-scrub-seg');
          const origSrc = cardImg.getAttribute('src') || photos[0];
          let activeIdx = 0;
          let warmed = false;
          photoHost.addEventListener('pointerenter', () => {
            if (warmed || navigator.connection?.saveData) return;
            warmed = true;
            photos.slice(1).forEach((u) => { const p = new Image(); p.decoding = 'async'; p.src = u; });
          }, { passive: true });
          photoHost.addEventListener('pointermove', (e) => {
            const r = photoHost.getBoundingClientRect();
            if (!r.width) return;
            const ratio = Math.max(0, Math.min(0.999, (e.clientX - r.left) / r.width));
            const idx = Math.floor(ratio * photos.length);
            if (idx === activeIdx) return;
            activeIdx = idx;
            cardImg.src = photos[idx];
            segs.forEach((s, i) => s.classList.toggle('is-on', i === idx));
          }, { passive: true });
          photoHost.addEventListener('pointerleave', () => {
            if (activeIdx !== 0) {
              activeIdx = 0;
              cardImg.src = origSrc;
              segs.forEach((s, i) => s.classList.toggle('is-on', i === 0));
            }
          }, { passive: true });
        });
      };
      const gridForScrub = document.getElementById('vehicleGrid');
      if (gridForScrub && isFinePointer) {
        new MutationObserver(bindCardScrub).observe(gridForScrub, { childList: true });
        document.addEventListener('danny:vehicles-ready', bindCardScrub);
      }

      // 4f. Owner Pro Studio — Live Lot Telemetry Pill + Leica Rule-of-Thirds Viewfinder
      const syncOwnerTelemetry = () => {
        if (!ownerBar || !cachedVehicles.length) return;
        let tel = document.getElementById('ownerLotTelemetry');
        if (!tel) {
          tel = document.createElement('div');
          tel.id = 'ownerLotTelemetry';
          tel.setAttribute('aria-label', 'Lot status summary');
          ownerBar.insertBefore(tel, ownerBar.firstChild);
        }
        const inStock = cachedVehicles.filter((v) => v.status === 'In Stock').length;
        const booked = cachedVehicles.filter((v) => v.status === 'Booked').length;
        const sold = cachedVehicles.filter((v) => v.status === 'Sold').length;
        tel.innerHTML =
          `<span class="at-tel-item"><span class="at-tel-dot" style="background:#10b981"></span>${inStock}</span>` +
          (booked ? `<span class="at-tel-item"><span class="at-tel-dot" style="background:#f59e0b"></span>${booked}</span>` : '') +
          (sold ? `<span class="at-tel-item"><span class="at-tel-dot" style="background:#f43f5e"></span>${sold}</span>` : '');
      };
      document.addEventListener('danny:vehicles-ready', syncOwnerTelemetry);

      const ownerPreviewFrame = document.getElementById('ownerPreviewFrame');
      if (ownerPreviewFrame && !document.getElementById('ownerRuleOfThirds')) {
        const thirds = document.createElement('div');
        thirds.id = 'ownerRuleOfThirds';
        thirds.setAttribute('aria-hidden', 'true');
        ownerPreviewFrame.appendChild(thirds);
      }

      // 5. Enrich #siteFooter with clean verified Shah Alam showroom line
      const siteFooter = document.getElementById('siteFooter');
      const sig = siteFooter?.querySelector('.drf-signature');
      if (sig && !siteFooter.querySelector('.drf-meta')) {
        const meta = document.createElement('p');
        meta.className = 'drf-meta';
        meta.textContent = 'Shah Alam · Bukit Jelutong & Glenmarie · +60 12-568 6528';
        sig.insertAdjacentElement('afterend', meta);
      }

    }
    initShowroomUxPolish();

    if (detailModal) {
      new MutationObserver(refreshDetail).observe(detailModal, { attributes: true, attributeFilter: ['data-vehicle-id'] });
      refreshDetail();
    }

    const publishErr = document.getElementById('publishConfirmError');
    if (publishErr) {
      new MutationObserver(() => { enhancePublishConflict(); }).observe(publishErr, { childList: true, attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

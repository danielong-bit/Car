/* Danny Recond Select — Modular Showroom & Owner Enhancements (v5 Lean) */
(function () {
  'use strict';

  const WA_PHONE = '60125686528';
  const SLIDER_IDS = ['bentoBudgetSlider', 'calcDownSlider', 'calcTenureSlider', 'calcRateSlider', 'editFocalX', 'editFocalY', 'editZoom'];
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const formatRM = (n) => (Number(n) > 0 ? `RM ${Math.round(Number(n)).toLocaleString('en-MY')}` : 'Enquire');
  const waUrl = (msg) => `https://wa.me/${WA_PHONE}?text=${encodeURIComponent(msg)}`;
  const cleanUrl = (u) => String(u || '').split('#')[0].split('?')[0];

  let cachedVehicles = [];
  let loadingVehicles;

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
      image: v.coverImageUrl || v.image || v.gallery?.[0]?.url || v.gallery?.[0]?.src || '',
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
        .then((res) => (res.ok ? res.json() : null))
        .then((doc) => { cachedVehicles = normalizeList(doc); document.dispatchEvent(new CustomEvent('danny:vehicles-ready')); })
        .catch(() => {})
        .finally(() => { loadingVehicles = null; });
    }
    await loadingVehicles;
    return cachedVehicles;
  }

  function syncPlanViewing(car, { showroomName, showroomLabel, showroomAddress }) {
    const panel = $('detailViewingPanel'), btn = $('detailPlanViewingBtn'), hint = $('detailViewingToggleHint');
    if (!panel || !btn || !car) return;
    panel.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
    if (hint) hint.textContent = `${showroomName} ▾`;
    const set = (id, val) => { const el = $(id); if (el) el.textContent = val; };
    const setHref = (id, val) => { const el = $(id); if (el) el.href = val; };
    const name = [car.year, car.brand, car.model].filter(Boolean).join(' ');
    const stock = car.stockId ? `Stock #${car.stockId}` : '';
    set('detailViewingStock', [name, stock].filter(Boolean).join(' · '));
    set('detailViewingShowroom', showroomLabel);
    set('detailViewingAddress', showroomAddress);
    const q = encodeURIComponent(`${showroomName} ${showroomAddress}`);
    const maps = `https://www.google.com/maps/search/?api=1&query=${q}`;
    setHref('detailViewingMapsLink', maps);
    setHref('detailViewingWazeLink', `https://waze.com/ul?q=${q}&navigate=yes`);
    const link = `${window.location.origin || 'https://danny.stocklist.workers.dev'}/?vehicle=${encodeURIComponent(car.id)}`;
    const subject = stock ? `${name} (${stock})` : name;
    setHref('detailViewingWaLink', waUrl(`Hi Danny, I'd like to plan a viewing for the ${subject} at ${showroomLabel}.\n${link}\n${maps}`));
  }

  function syncSameBudgetRail(car) {
    const wrap = $('detailMoreWrap'), rail = $('detailMoreRail'), cnt = $('detailMoreCount'), heading = $('detailMoreHeading');
    if (!wrap || !rail || !car) return;
    const basePrice = Number(car.price) || 0;
    const curKey = `${car.brand} ${car.model}`.trim().toLowerCase();
    const avail = cachedVehicles.filter((v) => v.id !== car.id && v.status === 'In Stock');
    const byGap = (a, b) => Math.abs(a.price - basePrice) - Math.abs(b.price - basePrice);
    const sameBudget = basePrice > 0
      ? avail.filter((v) => v.price > 0 && `${v.brand} ${v.model}`.trim().toLowerCase() !== curKey && Math.abs(v.price - basePrice) <= Math.max(basePrice * 0.25, 35000)).sort(byGap)
      : [];
    const others = sameBudget.length ? sameBudget : avail.sort(byGap);
    if (!others.length) { wrap.classList.add('hidden'); rail.innerHTML = ''; return; }
    wrap.classList.remove('hidden');
    if (heading) heading.textContent = sameBudget.length ? 'Same budget, different car' : 'More available in showroom';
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
    const errEl = $('publishConfirmError'), reloadBtn = $('publishConflictReloadBtn');
    if (!errEl || errEl.classList.contains('hidden') || !reloadBtn || $('publishConflictCompareBtn')) return;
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
    btnRow.append(compareBtn, reloadBtn);
    errEl.appendChild(diffBox);
    compareBtn.setAttribute('aria-controls', diffBox.id);
    compareBtn.setAttribute('aria-expanded', 'false');

    compareBtn.addEventListener('click', async () => {
      const info = $('publishConfirmCarInfo');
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
        if (res.status === 401) { diffBox.textContent = 'Please sign in again to compare changes.'; return; }
        if (!res.ok) throw Error('Inventory unavailable');
        const data = await res.json();
        if (!stillCurrent()) return;
        const source = data.draft ?? data.published;
        if (!Array.isArray(source?.document?.vehicles)) throw Error('No saved inventory');
        const raw = source.document.vehicles.find((v) => v?.id === carId);
        if (!raw) {
          diffBox.textContent = data.draft
            ? 'This listing is not in the latest draft. Your edits are still in this tab.'
            : 'This listing is not in the published inventory. Your edits are still in this tab.';
          return;
        }
        const [latest] = normalizeList({ vehicles: [raw] });
        const photoName = (id) => {
          const i = (raw.gallery || []).filter((g) => g && !g.video && g.visible !== false).findIndex((g) => g.id === id);
          return i < 0 ? 'Other photo' : `Photo ${i + 1}`;
        };
        const rows = [
          ['Stock', local.stockId, latest.stockId],
          ['Price', formatRM(local.price), formatRM(latest.price)],
          ['Status', local.status, latest.status],
          ['Mileage', local.mileage && local.mileage !== '—' ? local.mileage : 'Not listed', raw.mileageKm === 0 && !raw.mileage ? '0 km' : latest.mileage],
        ].filter(([, mine, theirs]) => mine != null && mine !== theirs);
        if (local.coverPhotoId && raw.coverPhotoId && local.coverPhotoId !== raw.coverPhotoId) {
          rows.push(['Cover', photoName(local.coverPhotoId), photoName(raw.coverPhotoId)]);
        }
        if (raw.websiteHidden || raw.status === 'archived') rows.push(['Website', 'Listing', 'Removed']);
        const head = data.draft ? 'Latest draft' : 'Published';
        diffBox.innerHTML = (rows.length
          ? `<table class="w-full table-fixed text-left text-xs tabular-nums" style="overflow-wrap:anywhere"><thead><tr><th scope="col">Field</th><th scope="col">Your tab</th><th scope="col">${head}</th></tr></thead><tbody>${rows.map(([f, m, t]) => `<tr class="border-t border-[var(--border-subtle)]"><th scope="row" class="py-2">${esc(f)}</th><td>${esc(m)}</td><td class="font-semibold">${esc(t)}</td></tr>`).join('')}</tbody></table>`
          : '<p>No differences in the main details. Other edits may have changed.</p>') + '<p class="pt-2 text-xs">Reload replaces unsaved edits in this tab.</p>';
      } catch (_) {
        if (stillCurrent()) diffBox.textContent = 'Could not load the latest version. Try comparing again.';
      } finally {
        compareBtn.disabled = false;
      }
    });
  }

  function init() {
    const isJsdom = /jsdom/i.test(navigator.userAgent || '');
    const match = (q) => typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
    const reducedMotion = match('(prefers-reduced-motion: reduce)');
    const isDesktop = () => !isJsdom && match('(min-width: 960px)');
    const isFinePointer = !isJsdom && !reducedMotion && match('(hover: hover) and (pointer: fine)');
    const canReveal = !isJsdom && !reducedMotion && typeof IntersectionObserver === 'function';

    const detailModal = $('detailModal'), viewingWrap = $('detailViewingWrap'), ownerBar = $('ownerBar');
    const frame = $('detailStageFrame'), detailImg = $('detailImage'), heroSection = $('hero'), heroImg = $('heroImage');

    // Sliders: filled track + Leica viewfinder activation on touch/drag
    const syncSliderFill = (el) => {
      if (!el) return;
      const min = Number(el.min || 0), max = Number(el.max || 100), val = Number(el.value || min);
      el.dataset.atSlider = '1';
      el.style.setProperty('--slider-pct', `${(max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0).toFixed(1)}%`);
    };
    const syncAllSliders = () => SLIDER_IDS.forEach((id) => syncSliderFill($(id)));
    let framingTimer = 0;
    const pulseFramingGrid = () => {
      const pf = $('ownerPreviewFrame');
      if (!pf) return;
      pf.classList.add('is-framing');
      clearTimeout(framingTimer);
      framingTimer = setTimeout(() => pf.classList.remove('is-framing'), 650);
    };
    SLIDER_IDS.forEach((id) => {
      const s = $(id);
      if (!s || s.dataset.atSliderBound) return;
      s.dataset.atSliderBound = '1';
      const isFrameSlider = id === 'editFocalX' || id === 'editFocalY' || id === 'editZoom';
      s.addEventListener('input', () => { syncSliderFill(s); if (isFrameSlider) pulseFramingGrid(); });
      s.addEventListener('change', () => syncSliderFill(s));
      syncSliderFill(s);
    });

    // Quick View: Plan viewing toggle, async refresh, doc-vs-photo framing & monthly pill
    $('detailPlanViewingBtn')?.addEventListener('click', () => {
      const panel = $('detailViewingPanel'), btn = $('detailPlanViewingBtn');
      if (!panel || !btn) return;
      const opening = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !opening);
      btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    });

    let lastRefreshKey = '';
    const refreshDetail = async () => {
      const id = detailModal?.dataset.vehicleId;
      const isOpen = detailModal?.classList.contains('open');
      if (!id || !isOpen) { lastRefreshKey = ''; return; }
      const key = `${id}:${detailModal.dataset.showroomAddress || ''}`;
      if (key === lastRefreshKey) return;
      lastRefreshKey = key;
      viewingWrap?.classList.add('hidden');
      const list = await ensureVehicles();
      if (id !== detailModal.dataset.vehicleId || !detailModal.classList.contains('open')) return;
      const car = list.find((v) => v.id === id);
      if (!car) { lastRefreshKey = ''; return; }
      if (car.status === 'In Stock' && detailModal.dataset.showroomAddress) {
        syncPlanViewing(car, detailModal.dataset);
        viewingWrap?.classList.remove('hidden');
      }
      syncSameBudgetRail(car);
      syncAllSliders();
    };

    if (frame && detailImg) {
      let syncingFraming = false;
      const syncDocFlag = () => {
        if (syncingFraming) return;
        syncingFraming = true;
        try {
          const cat = document.querySelector('#detailGalleryTabs button[aria-pressed="true"]')?.getAttribute('data-gal-cat') || '';
          const src = detailImg.getAttribute('src') || '';
          const car = cachedVehicles.find((v) => v.id === (detailModal?.dataset?.vehicleId || '')) || null;
          const matchPhoto = car?.gallery?.find((g) => g.url && cleanUrl(g.url) === cleanUrl(src)) || null;
          const isDoc = cat === 'Docs' || Boolean(matchPhoto?.isDoc) || /auction[-_]?report|auction[-_]?sheet/i.test(src);
          frame.setAttribute('data-is-doc', isDoc ? 'true' : 'false');
          if (!isDoc && frame.classList.contains('is-fit-mode')) {
            const origin = (detailImg.style.transformOrigin || '').trim();
            if (origin && detailImg.style.objectPosition !== origin) detailImg.style.objectPosition = origin;
            const zoomPct = Number(matchPhoto?.zoom ?? (car && cleanUrl(car.image) === cleanUrl(src) ? car.zoom : null));
            if (zoomPct > 100 && detailImg.style.transform !== `scale(${zoomPct / 100})`) {
              detailImg.style.transform = `scale(${zoomPct / 100})`;
            }
          }
        } finally { syncingFraming = false; }
      };
      new MutationObserver(syncDocFlag).observe(detailImg, { attributes: true, attributeFilter: ['src', 'class', 'style'] });
      new MutationObserver(syncDocFlag).observe(frame, { attributes: true, attributeFilter: ['class'] });
      const tabs = $('detailGalleryTabs');
      if (tabs) new MutationObserver(syncDocFlag).observe(tabs, { subtree: true, attributes: true, childList: true });
      document.addEventListener('danny:vehicles-ready', syncDocFlag);
      syncDocFlag();
    }

    const priceEl = $('detailPrice'), monthlyOut = $('calcMonthlyOut');
    if (priceEl && monthlyOut) {
      let badge = $('detailMonthlyQuickBadge');
      if (!badge) { badge = document.createElement('div'); badge.id = 'detailMonthlyQuickBadge'; priceEl.insertAdjacentElement('afterend', badge); }
      const syncMonthly = () => {
        const txt = (monthlyOut.textContent || '').trim(), loanBox = $('detailLoanCalcBox');
        badge.innerHTML = txt && txt !== '—' && loanBox && !loanBox.classList.contains('hidden') ? `<span>Est. monthly:</span><strong>${esc(txt)}</strong>` : '';
      };
      new MutationObserver(syncMonthly).observe(monthlyOut, { childList: true, characterData: true, subtree: true });
      syncMonthly();
    }

    const syncDesktopPanels = () => {
      if (!isDesktop()) return;
      const fp = $('stockFilterPanel');
      if (fp?.hidden) { fp.hidden = false; $('stockFilterToggle')?.setAttribute('aria-expanded', 'true'); }
      const mp = $('showroomMapPanel');
      if (mp && !mp.open) { mp.open = true; mp.dispatchEvent(new Event('toggle')); }
      const lb = $('detailLoanCalcBox');
      if (lb && !lb.classList.contains('hidden') && !lb.open) lb.open = true;
    };
    syncDesktopPanels();
    window.addEventListener('resize', syncDesktopPanels, { passive: true });

    // Owner bar: 1-click Logout + live Lot Telemetry + Leica Rule-of-Thirds overlay
    if (ownerBar && !$('ownerBarLogoutBtn')) {
      const outBtn = document.createElement('button');
      outBtn.type = 'button';
      outBtn.id = 'ownerBarLogoutBtn';
      outBtn.className = 'tap-target px-3.5 rounded-full border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors';
      outBtn.textContent = 'Log out';
      outBtn.addEventListener('click', async () => {
        outBtn.disabled = true;
        outBtn.textContent = 'Logging out…';
        const adminOut = $('adminSignOutBtn');
        if (adminOut) { adminOut.click(); setTimeout(() => { outBtn.disabled = false; outBtn.textContent = 'Log out'; }, 800); return; }
        try { await fetch('/api/owner/logout', { method: 'POST', credentials: 'same-origin' }); } catch (_) {}
        window.location.reload();
      });
      ownerBar.appendChild(outBtn);
    }
    const syncOwnerTelemetry = () => {
      if (!ownerBar || !cachedVehicles.length) return;
      let tel = $('ownerLotTelemetry');
      if (!tel) { tel = document.createElement('div'); tel.id = 'ownerLotTelemetry'; tel.setAttribute('aria-label', 'Lot status summary'); ownerBar.insertBefore(tel, ownerBar.firstChild); }
      const cnt = (st) => cachedVehicles.filter((v) => v.status === st).length;
      const inStock = cnt('In Stock'), booked = cnt('Booked'), sold = cnt('Sold');
      tel.innerHTML = `<span class="at-tel-item"><span class="at-tel-dot" style="background:#10b981"></span>${inStock}</span>`
        + (booked ? `<span class="at-tel-item"><span class="at-tel-dot" style="background:#f59e0b"></span>${booked}</span>` : '')
        + (sold ? `<span class="at-tel-item"><span class="at-tel-dot" style="background:#f43f5e"></span>${sold}</span>` : '');
    };
    document.addEventListener('danny:vehicles-ready', syncOwnerTelemetry);
    syncOwnerTelemetry();

    const ownerPreviewFrame = $('ownerPreviewFrame');
    if (ownerPreviewFrame && !$('ownerRuleOfThirds')) {
      const thirds = document.createElement('div');
      thirds.id = 'ownerRuleOfThirds';
      thirds.setAttribute('aria-hidden', 'true');
      ownerPreviewFrame.appendChild(thirds);
    }
    const ownerDrawer = $('ownerDrawer');
    if (ownerDrawer) {
      new MutationObserver(() => { if (ownerDrawer.classList.contains('open')) setTimeout(syncAllSliders, 60); })
        .observe(ownerDrawer, { attributes: true, attributeFilter: ['class'] });
    }

    // Hero & Quick View directional transitions + crossfade ghost + neighbor preload
    const replayAnim = (el, cls) => {
      if (!el || reducedMotion) return;
      el.classList.remove('danny-glide-next', 'danny-glide-prev', 'danny-soft-fade', 'danny-text-in');
      void el.offsetWidth;
      el.classList.add(cls);
    };
    let heroDir = 1, detailCarDir = 1, detailPhotoDir = 0;
    const heroDock = $('heroSwitcherDock');
    heroDock?.addEventListener('click', (e) => {
      const btn = e.target.closest?.('[data-hero-step]');
      if (btn) heroDir = Number(btn.dataset.heroStep) < 0 ? -1 : 1;
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { heroDir = -1; detailPhotoDir = -1; }
      else if (e.key === 'ArrowRight') { heroDir = 1; detailPhotoDir = 1; }
    }, true);

    const preloadedHero = new Set();
    const warmHeroNeighbors = () => {
      if (navigator.connection?.saveData || !cachedVehicles.length || !heroImg) return;
      const curSrc = cleanUrl(heroImg.getAttribute('src'));
      const idx = cachedVehicles.findIndex((v) => v.image && cleanUrl(v.image) === curSrc);
      if (idx < 0) return;
      [-1, 1, 2].forEach((offset) => {
        const target = cachedVehicles[(idx + offset + cachedVehicles.length) % cachedVehicles.length];
        if (target?.image && !preloadedHero.has(target.image)) {
          preloadedHero.add(target.image);
          const pre = new Image(); pre.decoding = 'async'; pre.src = target.image;
        }
      });
    };
    const spawnCrossfadeGhost = (targetImg, prevSrc, prevPos, prevTf, prevOrigin) => {
      if (!canReveal || !targetImg || !prevSrc || !targetImg.parentElement) return;
      const host = targetImg.parentElement;
      host.querySelectorAll('.danny-xfade-ghost').forEach((n) => n.remove());
      const ghost = document.createElement('img');
      ghost.src = prevSrc; ghost.alt = ''; ghost.setAttribute('aria-hidden', 'true'); ghost.className = 'danny-xfade-ghost';
      if (prevPos) ghost.style.objectPosition = prevPos;
      if (prevOrigin) ghost.style.transformOrigin = prevOrigin;
      if (prevTf) ghost.style.transform = prevTf;
      host.insertBefore(ghost, targetImg);
      requestAnimationFrame(() => ghost.classList.add('is-out'));
      setTimeout(() => ghost.remove(), 460);
    };

    if (heroImg) {
      let lastSrc = heroImg.getAttribute('src') || '', lastPos = heroImg.style.objectPosition || '', lastTf = heroImg.style.transform || '', lastOr = heroImg.style.transformOrigin || '';
      new MutationObserver(() => {
        const nextSrc = heroImg.getAttribute('src') || '';
        if (!nextSrc || nextSrc === lastSrc) return;
        const prev = [lastSrc, lastPos, lastTf, lastOr];
        lastSrc = nextSrc; lastPos = heroImg.style.objectPosition || ''; lastTf = heroImg.style.transform || ''; lastOr = heroImg.style.transformOrigin || '';
        if (prev[0]) {
          spawnCrossfadeGhost(heroImg, ...prev);
          replayAnim(heroImg, heroDir < 0 ? 'danny-glide-prev' : 'danny-glide-next');
          replayAnim($('heroVehicleInfo'), 'danny-text-in');
          replayAnim($('heroPrice'), 'danny-text-in');
        }
        warmHeroNeighbors();
      }).observe(heroImg, { attributes: true, attributeFilter: ['src'] });
      document.addEventListener('danny:vehicles-ready', warmHeroNeighbors);
      ensureVehicles().then(warmHeroNeighbors).catch(() => {});
    }

    $('detailPrevCarBtn')?.addEventListener('click', () => { detailCarDir = -1; detailPhotoDir = -1; }, true);
    $('detailNextCarBtn')?.addEventListener('click', () => { detailCarDir = 1; detailPhotoDir = 1; }, true);
    $('detailPrevPhotoBtn')?.addEventListener('click', () => { detailPhotoDir = -1; }, true);
    $('detailNextPhotoBtn')?.addEventListener('click', () => { detailPhotoDir = 1; }, true);
    $('detailGalleryThumbs')?.addEventListener('click', () => { detailPhotoDir = 0; }, true);

    if (detailImg) {
      let lastDetailSrc = detailImg.getAttribute('src') || '';
      new MutationObserver(() => {
        const nextSrc = detailImg.getAttribute('src') || '';
        if (!nextSrc || nextSrc === lastDetailSrc) return;
        const hadPrev = Boolean(lastDetailSrc);
        lastDetailSrc = nextSrc;
        if (hadPrev) replayAnim(detailImg, detailPhotoDir < 0 ? 'danny-glide-prev' : (detailPhotoDir > 0 ? 'danny-glide-next' : 'danny-soft-fade'));
      }).observe(detailImg, { attributes: true, attributeFilter: ['src'] });
    }

    // Hero progress hairline + Desktop Thumbnail Filmstrip
    if (heroSection && !$('heroProgressRail')) {
      const rail = document.createElement('div'); rail.id = 'heroProgressRail'; rail.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div'); fill.id = 'heroProgressFill'; rail.appendChild(fill);
      heroSection.appendChild(rail);
    }
    const syncHeroDockUi = () => {
      const m = ($('heroCounter')?.textContent || '').trim().match(/(\d+)\s*\/\s*(\d+)/);
      const rail = $('heroProgressRail'), fill = $('heroProgressFill');
      if (rail && fill) {
        if (!m) rail.style.opacity = '0';
        else {
          const cur = Math.max(1, Number(m[1])), tot = Math.max(1, Number(m[2]));
          rail.style.opacity = tot > 1 ? '1' : '0';
          fill.style.width = `${Math.min(100, Math.round((cur / tot) * 100))}%`;
        }
      }
      if (!heroSection || isJsdom) return;
      const curIdx = m ? Math.max(0, Number(m[1]) - 1) : 0;
      const tot = m ? Number(m[2]) : cachedVehicles.length;
      let strip = $('heroFilmstrip');
      if (!strip) {
        strip = document.createElement('div'); strip.id = 'heroFilmstrip';
        strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Featured vehicles');
        heroSection.appendChild(strip);
      }
      const srcList = cachedVehicles.length ? cachedVehicles : (window.CMS_DATA ? normalizeList(window.CMS_DATA) : []);
      const list = srcList.slice(0, Math.min(tot || srcList.length, 6));
      if (list.length <= 1) { strip.hidden = true; return; }
      strip.hidden = false;
      const sig = list.map((v) => `${v.id}:${v.image}`).join('|');
      if (strip.dataset.sig !== sig) {
        strip.dataset.sig = sig;
        strip.innerHTML = list.map((v, i) =>
          `<button type="button" class="at-filmstrip-btn${i === curIdx ? ' is-active' : ''}" data-film-idx="${i}" aria-label="${esc([v.year, v.brand, v.model].filter(Boolean).join(' '))}"><img src="${esc(v.image)}" alt="" loading="lazy" decoding="async" /><span class="at-filmstrip-cap">${esc(v.model || v.brand)}</span></button>`
        ).join('');
        strip.onclick = (e) => {
          const btn = e.target.closest?.('[data-film-idx]');
          if (!btn || !heroDock) return;
          const curMatch = ($('heroCounter')?.textContent || '').match(/(\d+)\s*\/\s*(\d+)/);
          const delta = Number(btn.dataset.filmIdx) - (curMatch ? Number(curMatch[1]) - 1 : 0);
          if (!delta) return;
          heroDir = delta < 0 ? -1 : 1;
          const proxy = document.createElement('button');
          proxy.type = 'button'; proxy.hidden = true; proxy.dataset.heroStep = String(delta);
          heroDock.appendChild(proxy); proxy.click(); proxy.remove();
        };
      } else {
        strip.querySelectorAll('.at-filmstrip-btn').forEach((b, i) => b.classList.toggle('is-active', i === curIdx));
      }
    };
    if (heroDock) new MutationObserver(syncHeroDockUi).observe(heroDock, { childList: true, characterData: true, subtree: true });
    document.addEventListener('danny:vehicles-ready', syncHeroDockUi);
    syncHeroDockUi();

    // Header scroll glass + Desktop pointer spotlight, magnetic CTAs & card hover scrubbing
    const topHeader = document.querySelector('body > header');
    if (topHeader && !isJsdom) {
      const syncHdr = () => topHeader.classList.toggle('at-scrolled', window.scrollY > 24);
      window.addEventListener('scroll', syncHdr, { passive: true });
      syncHdr();
    }

    if (isFinePointer) {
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
      ['heroInspectBtn', 'heroWhatsappLink', 'bentoFilterJumpBtn', 'detailWhatsappLink'].forEach((id) => {
        const el = $(id);
        if (!el || el.dataset.dannyMagnetic) return;
        el.dataset.dannyMagnetic = '1';
        el.addEventListener('pointermove', (e) => {
          const r = el.getBoundingClientRect();
          el.style.translate = `${(((e.clientX - r.left) / r.width - 0.5) * 8).toFixed(1)}px ${(((e.clientY - r.top) / r.height - 0.5) * 6).toFixed(1)}px`;
        }, { passive: true });
        el.addEventListener('pointerleave', () => { el.style.translate = '0px 0px'; }, { passive: true });
      });

      const bindCardScrub = () => {
        const grid = $('vehicleGrid');
        if (!grid || !cachedVehicles.length) return;
        grid.querySelectorAll('article, .showroom-card').forEach((card) => {
          if (card.dataset.atScrubBound) return;
          const cardImg = card.querySelector('img');
          if (!cardImg) return;
          const rawSrc = cleanUrl(cardImg.getAttribute('src'));
          const carId = card.dataset.vehicleId || card.dataset.id || card.querySelector('[data-vehicle-id]')?.dataset.vehicleId || '';
          const car = (carId && cachedVehicles.find((v) => v.id === carId)) || cachedVehicles.find((v) => v.image && cleanUrl(v.image) === rawSrc);
          const photos = car ? [car.image, ...(car.gallery || []).filter((g) => g.url && !g.isDoc).map((g) => g.url)].filter((u, i, a) => u && a.indexOf(u) === i).slice(0, 5) : [];
          if (photos.length < 2) return;
          card.dataset.atScrubBound = '1';
          const host = cardImg.parentElement;
          if (!host) return;
          if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
          const bars = document.createElement('div');
          bars.className = 'at-scrub-bars'; bars.setAttribute('aria-hidden', 'true');
          bars.innerHTML = photos.map((_, i) => `<span class="at-scrub-seg${i === 0 ? ' is-on' : ''}"></span>`).join('');
          host.appendChild(bars);
          const segs = bars.querySelectorAll('.at-scrub-seg'), origSrc = cardImg.getAttribute('src') || photos[0];
          let activeIdx = 0, warmed = false;
          host.addEventListener('pointerenter', () => {
            if (warmed || navigator.connection?.saveData) return;
            warmed = true;
            photos.slice(1).forEach((u) => { const p = new Image(); p.decoding = 'async'; p.src = u; });
          }, { passive: true });
          host.addEventListener('pointermove', (e) => {
            const r = host.getBoundingClientRect();
            if (!r.width) return;
            const idx = Math.floor(Math.max(0, Math.min(0.999, (e.clientX - r.left) / r.width)) * photos.length);
            if (idx === activeIdx) return;
            activeIdx = idx; cardImg.src = photos[idx];
            segs.forEach((s, i) => s.classList.toggle('is-on', i === idx));
          }, { passive: true });
          host.addEventListener('pointerleave', () => {
            if (activeIdx === 0) return;
            activeIdx = 0; cardImg.src = origSrc;
            segs.forEach((s, i) => s.classList.toggle('is-on', i === 0));
          }, { passive: true });
        });
      };
      const grid = $('vehicleGrid');
      if (grid) new MutationObserver(bindCardScrub).observe(grid, { childList: true });
      document.addEventListener('danny:vehicles-ready', bindCardScrub);
    }

    // Staggered scroll-reveal
    if (canReveal) {
      const revObs = new IntersectionObserver((entries) => {
        entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('danny-revealed'); revObs.unobserve(en.target); } });
      }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });
      const attachReveal = (nodes) => {
        let idx = 0;
        nodes.forEach((n) => {
          if (!n || n.dataset.dannyRevealBound) return;
          n.dataset.dannyRevealBound = '1';
          if (n.getBoundingClientRect().top < window.innerHeight * 0.92) return;
          n.classList.add('danny-reveal-ready');
          n.style.transitionDelay = `${Math.min(idx++ * 45, 220)}ms`;
          revObs.observe(n);
        });
      };
      attachReveal(document.querySelectorAll('.bento-tile'));
      const grid = $('vehicleGrid');
      if (grid) {
        attachReveal(grid.querySelectorAll('article, .showroom-card'));
        new MutationObserver(() => attachReveal(grid.querySelectorAll('article, .showroom-card'))).observe(grid, { childList: true });
      }
    }

    // Footer Shah Alam showroom line
    const sig = $('siteFooter')?.querySelector('.drf-signature');
    if (sig && !$('siteFooter').querySelector('.drf-meta')) {
      const meta = document.createElement('p');
      meta.className = 'drf-meta';
      meta.textContent = 'Shah Alam · Bukit Jelutong & Glenmarie · +60 12-568 6528';
      sig.insertAdjacentElement('afterend', meta);
    }

    // Unified detailModal observer (open, close, switch car, glide animation, desktop panels, sliders)
    let lastModalCarId = '';
    if (detailModal) {
      new MutationObserver(() => {
        const isOpen = detailModal.classList.contains('open');
        const curId = detailModal.dataset.vehicleId || '';
        if (isOpen) {
          syncDesktopPanels();
          if (curId && lastModalCarId && curId !== lastModalCarId) {
            replayAnim(detailModal.querySelector('.quick-car-info'), detailCarDir < 0 ? 'danny-glide-prev' : 'danny-glide-next');
          }
          refreshDetail();
        } else {
          lastRefreshKey = '';
        }
        lastModalCarId = isOpen ? curId : '';
      }).observe(detailModal, { attributes: true, attributeFilter: ['class', 'data-vehicle-id'] });
      refreshDetail();
    }


    // ── Unified Black Alpine Christmas Edition (Wonderful 9 header fairy lights + Santa flyby + zero-lag snow) ──
    (function initChristmasEdition() {
      const FLAKE_SVG = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M4.93 7l14.14 10M19.07 7L4.93 17M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/></svg>';

      const navHost = document.querySelector('header#top .drs-header-inner') || document.querySelector('header nav');
      if (navHost && !navHost.querySelector('.xmas-nav-lights')) {
        const bulbs = [
          { left: '8%',  color: '#FFFFFF', delay: '0s' },
          { left: '19%', color: '#FDE68A', delay: '0.7s' },
          { left: '31%', color: '#38BDF8', delay: '1.4s' },
          { left: '44%', color: '#34D399', delay: '0.3s' },
          { left: '56%', color: '#F43F5E', delay: '1.1s' },
          { left: '69%', color: '#38BDF8', delay: '1.8s' },
          { left: '81%', color: '#FDE68A', delay: '0.5s' },
          { left: '92%', color: '#FFFFFF', delay: '1.3s' }
        ];
        const lights = document.createElement('div');
        lights.className = 'xmas-nav-lights';
        lights.setAttribute('aria-hidden', 'true');
        bulbs.forEach((b) => {
          const dot = document.createElement('span');
          dot.className = 'xmas-fairy-bulb';
          dot.style.left = b.left;
          dot.style.backgroundColor = b.color;
          dot.style.boxShadow = `0 0 8px 1.5px ${b.color}`;
          dot.style.animationDelay = b.delay;
          lights.appendChild(dot);
        });
        navHost.appendChild(lights);
      }

      const addMiniLights = (host) => {
        if (!host || host.querySelector('.xmas-modal-lights')) return;
        const pts = [
          { left: '10%', color: '#FFFFFF', delay: '0.2s' },
          { left: '26%', color: '#FDE68A', delay: '0.9s' },
          { left: '42%', color: '#38BDF8', delay: '1.5s' },
          { left: '58%', color: '#34D399', delay: '0.4s' },
          { left: '74%', color: '#F43F5E', delay: '1.2s' },
          { left: '90%', color: '#FFFFFF', delay: '1.8s' }
        ];
        const bar = document.createElement('div');
        bar.className = 'xmas-modal-lights';
        bar.setAttribute('aria-hidden', 'true');
        pts.forEach((b) => {
          const dot = document.createElement('span');
          dot.className = 'xmas-fairy-bulb';
          dot.style.left = b.left;
          dot.style.backgroundColor = b.color;
          dot.style.boxShadow = `0 0 7px 1.2px ${b.color}`;
          dot.style.animationDelay = b.delay;
          bar.appendChild(dot);
        });
        host.appendChild(bar);
      };
      addMiniLights(document.querySelector('#detailModal .quick-car-top'));
      addMiniLights(document.querySelector('#ownerDrawer .drawer-panel > div:first-child'));
      const decorateAdminModal = () => {
        if (typeof document === 'undefined' || !document || !document.body) return;
        const hdr = document.querySelector('#adminPanelModal .ow-header');
        if (hdr) addMiniLights(hdr);
        const title = $('adminPanelTitle');
        if (title && !title.querySelector('.xmas-brand-mark')) {
          const am = document.createElement('span');
          am.className = 'xmas-brand-mark';
          am.setAttribute('aria-hidden', 'true');
          am.innerHTML = FLAKE_SVG;
          title.appendChild(am);
        }
      };
      decorateAdminModal();
      if (!isJsdom && document.body) {
        new MutationObserver(decorateAdminModal).observe(document.body, { childList: true });
      }
      const studioTitle = $('ownerDrawerTitle');
      if (studioTitle && !studioTitle.querySelector('.xmas-brand-mark')) {
        const sm = document.createElement('span');
        sm.className = 'xmas-brand-mark';
        sm.setAttribute('aria-hidden', 'true');
        sm.innerHTML = FLAKE_SVG;
        studioTitle.appendChild(sm);
      }

      const brandSub = $('siteBrandSub');
      if (brandSub && !brandSub.querySelector('.xmas-brand-mark')) {
        const mark = document.createElement('span');
        mark.className = 'xmas-brand-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.innerHTML = FLAKE_SVG;
        brandSub.appendChild(mark);
      }

      const footerRow = document.querySelector('footer#siteFooter .drf-inner') || document.querySelector('footer.ghost-fibers > div');
      if (footerRow && !footerRow.querySelector('.xmas-footer-center')) {
        const wrap = document.createElement('div');
        wrap.className = 'xmas-footer-center';
        const pill = document.createElement('div');
        pill.className = 'xmas-footer-pill';
        pill.innerHTML = `${FLAKE_SVG}<span>Merry Christmas · Season&#39;s Greetings</span><span class="xmas-holly" aria-hidden="true"><i></i><i></i></span>`;
        wrap.append(pill);
        const actionGroup = footerRow.lastElementChild;
        if (actionGroup && actionGroup !== footerRow.firstElementChild) footerRow.insertBefore(wrap, actionGroup);
        else footerRow.appendChild(wrap);
      }

      if (!isJsdom && !document.getElementById('dannyMobileWaFab') && !document.body.classList.contains('exhibition-detail')) {
        const fab = document.createElement('a');
        fab.id = 'dannyMobileWaFab';
        fab.className = 'danny-mobile-wa-fab';
        fab.href = 'https://wa.me/60125686528';
        fab.target = '_blank';
        fab.rel = 'noopener noreferrer';
        fab.setAttribute('aria-label', 'WhatsApp Danny');
        fab.innerHTML = '<img src="/assets/icons/whatsapp-official.svg" alt="" width="26" height="26" aria-hidden="true" />';
        document.body.appendChild(fab);
      }

      if (isJsdom) return;

      // Lazy-load footer tree & Wonderful 9 Santa+Reindeer art after initial paint (0ms LCP impact)
      fetch('/xmas-assets.json', { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .then((art) => {
          if (!art) return;
          const wrap = document.querySelector('.xmas-footer-center');
          if (art.tree && wrap && !wrap.querySelector('.xmas-footer-tree')) {
            const treeImg = document.createElement('img');
            treeImg.className = 'xmas-footer-tree';
            treeImg.src = art.tree;
            treeImg.alt = '';
            treeImg.setAttribute('aria-hidden', 'true');
            treeImg.loading = 'lazy';
            treeImg.decoding = 'async';
            wrap.insertBefore(treeImg, wrap.firstChild);
          }
          if (art.sleigh && !reducedMotion && !document.querySelector('.xmas-santa-track')) {
            const track = document.createElement('div');
            track.className = 'xmas-santa-track';
            track.setAttribute('aria-hidden', 'true');
            const sleigh = document.createElement('img');
            sleigh.className = 'xmas-santa-img';
            sleigh.src = 'https://lh3.googleusercontent.com/d/14g9m-5x22iYePgDjsjcO4Jt9eNx-yI-v';
            sleigh.referrerPolicy = 'no-referrer';
            sleigh.onerror = () => { if (art.sleigh && sleigh.src !== art.sleigh) sleigh.src = art.sleigh; };
            sleigh.alt = '';
            sleigh.loading = 'lazy';
            sleigh.decoding = 'async';
            const stage = document.createElement('div');
            stage.className = 'xmas-santa-stage';
            stage.setAttribute('aria-hidden', 'true');
            track.appendChild(sleigh);
            stage.appendChild(track);
            document.body.appendChild(stage);
          }
        })
        .catch(() => {});

      if (reducedMotion || $('dannySnowCanvas')) return;
      const canvas = document.createElement('canvas');
      canvas.id = 'dannySnowCanvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      let w = 0, h = 0, flakes = [], rafId = 0, lastTs = 0;
      const makeFlake = (randomY) => {
        const depth = 0.45 + Math.random() * 0.55;
        return {
          x: Math.random() * w,
          y: randomY ? Math.random() * h : -10 - Math.random() * 24,
          r: (0.75 + Math.random() * 1.45) * depth,
          vy: (18 + Math.random() * 26) * depth,
          vx: (Math.random() - 0.5) * 12,
          phase: Math.random() * Math.PI * 2,
          sway: 8 + Math.random() * 14,
          alpha: 0.28 + depth * 0.48
        };
      };

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const target = w < 768 ? 16 : 30;
        if (flakes.length < target) while (flakes.length < target) flakes.push(makeFlake(true));
        else if (flakes.length > target) flakes.length = target;
      };

      const isPaused = () =>
        document.hidden ||
        Boolean(document.querySelector('#detailModal.open, #ownerDrawer.open, #compareModal.open, #spotlightModal.open'));

      const step = (ts) => {
        rafId = 0;
        if (isPaused()) return;
        const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
        lastTs = ts;
        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.phase += dt * 0.9;
          f.y += f.vy * dt;
          f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt;
          if (f.y > h + 12) { f.y = -10; f.x = Math.random() * w; }
          if (f.x < -12) f.x = w + 10;
          else if (f.x > w + 12) f.x = -10;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(224,242,254,${f.alpha.toFixed(2)})`;
          ctx.fill();
        }
        rafId = requestAnimationFrame(step);
      };

      const kick = () => {
        const paused = isPaused();
        document.body.classList.toggle('xmas-paused', paused);
        if (paused) {
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
          ctx.clearRect(0, 0, w, h);
          return;
        }
        if (!rafId) { lastTs = 0; rafId = requestAnimationFrame(step); }
      };

      resize();
      kick();
      let rTimer = 0;
      window.addEventListener('resize', () => { clearTimeout(rTimer); rTimer = setTimeout(resize, 180); }, { passive: true });
      document.addEventListener('visibilitychange', kick);

      ['detailModal', 'ownerDrawer', 'compareModal', 'spotlightModal'].forEach((id) => {
        const el = $(id);
        if (el) new MutationObserver(kick).observe(el, { attributes: true, attributeFilter: ['class'] });
      });

      // Default to compact horizontal stock cards on phones so 3-4 cars fit cleanly on screen
      if (window.innerWidth < 720) {
        const morph = $('layoutMorphBtn');
        const gridEl = $('vehicleGrid');
        if (morph && gridEl && !gridEl.classList.contains('layout-list')) {
          setTimeout(() => {
            if (!gridEl.classList.contains('layout-list')) morph.click();
          }, 0);
        }
      }

      // Make Finance Calculator & Visit Showroom headers unmistakably discoverable with icons & subtitles
      const CALC_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="3"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8.01" y2="11"/><line x1="12" y1="11" x2="12.01" y2="11"/><line x1="16" y1="11" x2="16.01" y2="11"/><line x1="8" y1="15" x2="8.01" y2="15"/><line x1="12" y1="15" x2="12.01" y2="15"/><line x1="16" y1="15" x2="16.01" y2="15"/><line x1="8" y1="19" x2="12" y2="19"/></svg>';
      const MAP_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

      const getCardSubs = () => {
        const lang = (document.documentElement.lang || 'en').toLowerCase();
        if (lang.startsWith('zh')) return { calc: '贷款计算器 · 调整首付 / 年限 / 利率', map: '展厅地址 · Google Maps · Waze 导航' };
        if (lang.startsWith('ms')) return { calc: 'Kalkulator pinjaman · Deposit & tempoh', map: 'Lokasi bilik pameran · Maps & Waze' };
        return { calc: 'Loan calculator · Downpayment & tenure', map: 'Showroom location · Google Maps & Waze' };
      };

      const decorateDetailCards = () => {
        const subs = getCardSubs();
        const finLabel = $('detailFinanceLabel');
        if (finLabel) {
          let head = finLabel.closest('.danny-card-head');
          if (!head && finLabel.parentElement) {
            head = document.createElement('span');
            head.className = 'danny-card-head';
            const ico = document.createElement('span');
            ico.className = 'danny-card-ico danny-card-ico--calc';
            ico.innerHTML = CALC_SVG;
            const copy = document.createElement('span');
            copy.className = 'danny-card-copy';
            const sub = document.createElement('span');
            sub.id = 'detailFinanceSub';
            sub.className = 'danny-card-sub';
            sub.textContent = subs.calc;
            finLabel.parentElement.insertBefore(head, finLabel);
            copy.append(finLabel, sub);
            head.append(ico, copy);
          } else {
            const sub = $('detailFinanceSub');
            if (sub) sub.textContent = subs.calc;
          }
        }
        const viewLabel = $('detailViewingLabel');
        if (viewLabel) {
          let head = viewLabel.closest('.danny-card-head');
          if (!head && viewLabel.parentElement) {
            head = document.createElement('span');
            head.className = 'danny-card-head';
            const ico = document.createElement('span');
            ico.className = 'danny-card-ico danny-card-ico--map';
            ico.innerHTML = MAP_SVG;
            const copy = document.createElement('span');
            copy.className = 'danny-card-copy';
            const sub = document.createElement('span');
            sub.id = 'detailViewingSub';
            sub.className = 'danny-card-sub';
            sub.textContent = subs.map;
            viewLabel.parentElement.insertBefore(head, viewLabel);
            copy.append(viewLabel, sub);
            head.append(ico, copy);
          } else {
            const sub = $('detailViewingSub');
            if (sub) sub.textContent = subs.map;
          }
        }
      };
      decorateDetailCards();
      new MutationObserver(decorateDetailCards).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    })();

    const publishErr = $('publishConfirmError');
    if (publishErr) {
      new MutationObserver(enhancePublishConflict).observe(publishErr, { childList: true, attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

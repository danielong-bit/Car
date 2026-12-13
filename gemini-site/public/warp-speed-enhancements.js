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
    })).filter((v) => v.id);
  }

  async function ensureVehicles() {
    if (cachedVehicles.length) return cachedVehicles;
    if (!loadingVehicles) {
      loadingVehicles = fetch('/api/content/published', { credentials: 'same-origin' })
        .then((res) => res.ok ? res.json() : null)
        .then((doc) => { cachedVehicles = normalizeList(doc); })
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

    // Restore blurred ambient backdrop for portrait/fit-mode photos in Quick View (#detailStageFrame)
    function initDetailAmbientBackdrop() {
      const frame = document.getElementById('detailStageFrame');
      const img = document.getElementById('detailImage');
      if (!frame || !img) return;
      if (!document.getElementById('detailAmbientBackdropStyle')) {
        const st = document.createElement('style');
        st.id = 'detailAmbientBackdropStyle';
        st.textContent = [
          '#detailStageFrame .detail-ambient-bg{position:absolute;inset:-18px;width:calc(100% + 36px);height:calc(100% + 36px);object-fit:cover;filter:blur(22px) brightness(.44) saturate(1.15);transform:scale(1.06);opacity:0;transition:opacity .24s ease;pointer-events:none;z-index:0;}',
          '#detailStageFrame .detail-ambient-bg.is-unavail{filter:blur(22px) brightness(.44) grayscale(1);}',
          '#detailStageFrame.is-fit-mode .detail-ambient-bg{opacity:1;}'
        ].join('');
        document.head.appendChild(st);
      }
      let bg = document.getElementById('detailAmbientBg');
      if (!bg) {
        bg = document.createElement('img');
        bg.id = 'detailAmbientBg';
        bg.alt = '';
        bg.setAttribute('aria-hidden', 'true');
        bg.decoding = 'async';
        bg.className = 'detail-ambient-bg';
        frame.insertBefore(bg, frame.firstChild);
      }
      const syncAmbient = () => {
        const fit = frame.classList.contains('is-fit-mode');
        const src = img.getAttribute('src') || '';
        if (fit && src) {
          if (bg.getAttribute('src') !== src) bg.src = src;
          bg.classList.toggle('is-unavail', img.classList.contains('car-photo-unavailable'));
        } else {
          bg.removeAttribute('src');
        }
      };
      new MutationObserver(syncAmbient).observe(frame, { attributes: true, attributeFilter: ['class'] });
      new MutationObserver(syncAmbient).observe(img, { attributes: true, attributeFilter: ['src', 'class'] });
      syncAmbient();
    }
    initDetailAmbientBackdrop();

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

/* Project Warp Speed modular enhancements:
 * 1. Admin 409 Conflict -> "Compare changes" side-by-side diff (Your tab vs Latest saved)
 * 2. Detail modal -> "Plan my viewing" (exact stock ID, showroom address, Maps/Waze, WhatsApp)
 * 3. Detail modal -> "Same budget, different car" (real In Stock alternatives with RM gaps)
 */
(function () {
  'use strict';

  const SHOWROOMS = [
    {
      id: 'mai-auto',
      short: 'Mai Auto',
      name: 'Mai Auto (Bukit Jelutong)',
      address: 'U8, Metropolitan Business Park, 4, Jalan Para U8/103, Bukit Jelutong, 40150 Shah Alam, Selangor',
      maps: 'https://maps.google.com/?q=3.114111,101.553935',
      waze: 'https://waze.com/ul?ll=3.114111,101.553935&navigate=yes',
    },
    {
      id: 'zaman-motors',
      short: 'Zaman Motors',
      name: 'Zaman Motors (Glenmarie)',
      address: 'No. 16, Jalan Kerjaya, Kawasan Perindustrian Glenmarie, 40150 Shah Alam, Selangor',
      maps: 'https://maps.google.com/?q=3.0846,101.5579',
      waze: 'https://waze.com/ul?ll=3.0846,101.5579&navigate=yes',
    },
    {
      id: 'v-ventures',
      short: 'V Ventures',
      name: 'V Ventures (Glenmarie)',
      address: 'Lot 28, Jalan Pemberita U1/49, Temasya Industrial Park, Glenmarie, 40150 Shah Alam, Selangor',
      maps: 'https://maps.google.com/?q=3.0872,101.5641',
      waze: 'https://waze.com/ul?ll=3.0872,101.5641&navigate=yes',
    },
  ];

  const WA_PHONE = '60125686528';
  let cachedVehicles = [];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const formatRM = (n) => (Number(n) > 0 ? `RM ${Math.round(Number(n)).toLocaleString('en-MY')}` : 'Enquire');
  const waUrl = (msg) => `https://wa.me/${WA_PHONE}?text=${encodeURIComponent(msg)}`;

  function normalizeList(doc) {
    const list = Array.isArray(doc?.vehicles) ? doc.vehicles : (Array.isArray(doc?.document?.vehicles) ? doc.document.vehicles : []);
    return list.map((v) => ({
      id: String(v.id || v.stockId || ''),
      brand: v.brand || v.make || '',
      model: v.model || '',
      year: v.year || v.manufactureYear || '',
      price: Number(v.priceRm ?? v.price ?? 0) || 0,
      status: v.status === 'available' || v.status === 'In Stock' ? 'In Stock' : (v.status === 'reserved' || v.status === 'Booked' ? 'Booked' : (v.status === 'sold' || v.status === 'Sold' ? 'Sold' : String(v.status || ''))),
      mileage: v.mileage || (Number(v.mileageKm) > 0 ? `${Number(v.mileageKm).toLocaleString('en-MY')} km` : 'Not listed'),
      showroomId: v.showroomId || (String(v.location || '').toLowerCase().includes('zaman') ? 'zaman-motors' : (String(v.location || '').toLowerCase().includes('venture') ? 'v-ventures' : 'mai-auto')),
      location: v.location || '',
      image: v.coverImageUrl || v.image || (Array.isArray(v.gallery) && v.gallery[0] ? (v.gallery[0].url || v.gallery[0].src || '') : ''),
    })).filter((v) => v.id);
  }

  async function ensureVehicles() {
    if (cachedVehicles.length) return cachedVehicles;
    try {
      const res = await fetch('/api/content/published', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        cachedVehicles = normalizeList(data);
      }
    } catch (_) {}
    return cachedVehicles;
  }

  function findShowroom(car) {
    return SHOWROOMS.find((s) => s.id === car?.showroomId) || SHOWROOMS[0];
  }

  function activeCarFromDom() {
    const hashMatch = (window.location.hash || '').match(/^#car\/([^/?#]+)/);
    const paramId = new URLSearchParams(window.location.search).get('vehicle');
    const id = hashMatch ? decodeURIComponent(hashMatch[1]) : (paramId || '');
    if (id) {
      const found = cachedVehicles.find((v) => v.id === id);
      if (found) return found;
    }
    const title = (document.getElementById('detailTitle')?.textContent || '').trim().toLowerCase();
    return cachedVehicles.find((v) => v.model.toLowerCase() === title) || null;
  }

  function syncPlanViewing(car) {
    const panel = document.getElementById('detailViewingPanel');
    const btn = document.getElementById('detailPlanViewingBtn');
    const hint = document.getElementById('detailViewingToggleHint');
    if (!panel || !btn || !car) return;
    const sr = findShowroom(car);
    panel.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
    if (hint) hint.textContent = `${sr.short} ▾`;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    const setHref = (id, val) => { const el = document.getElementById(id); if (el) el.href = val; };
    set('detailViewingStock', `${car.year} ${car.brand} ${car.model} · Stock #${car.id}`.trim());
    set('detailViewingShowroom', car.location || sr.name);
    set('detailViewingAddress', sr.address);
    setHref('detailViewingMapsLink', sr.maps);
    setHref('detailViewingWazeLink', sr.waze);
    const origin = window.location.origin || 'https://danny.stocklist.workers.dev';
    const link = `${origin}/?vehicle=${encodeURIComponent(car.id)}`;
    setHref('detailViewingWaLink', waUrl(`Hi Danny, I'd like to plan a viewing for the ${car.year} ${car.brand} ${car.model} (Stock #${car.id}) at ${car.location || sr.name}.\n${link}`));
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
            <div class="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">${esc(v.brand)} · #${esc(v.id)}</div>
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

    compareBtn.addEventListener('click', async () => {
      diffBox.classList.remove('hidden');
      diffBox.textContent = 'Loading latest server version…';
      try {
        const infoText = document.getElementById('publishConfirmCarInfo')?.textContent || '';
        const idMatch = infoText.match(/Stock\s*#([A-Za-z0-9_-]+)/i);
        const carId = idMatch ? idMatch[1] : '';
        const res = await fetch('/api/owner/content', { credentials: 'same-origin' });
        const data = res.ok ? await res.json().catch(() => null) : null;
        const latestList = normalizeList(data);
        const latest = latestList.find((v) => v.id === carId);
        if (!latest) {
          diffBox.innerHTML = '<div class="text-rose-400">This stock ID no longer exists in the latest saved version. Reload to sync.</div>';
          return;
        }
        const localPrice = Number(document.getElementById('editPrice')?.value || 0);
        const localStatus = document.querySelector('.edit-status-btn.bg-\\[var\\(--accent\\)\\]')?.getAttribute('data-edit-status') || '';
        const localMileage = (document.getElementById('editMileage')?.value || '').trim();
        const rows = [
          ['Price', localPrice > 0 ? formatRM(localPrice) : '—', formatRM(latest.price)],
          ...(localStatus && localStatus !== latest.status ? [['Status', localStatus, latest.status]] : []),
          ...(localMileage && localMileage !== latest.mileage ? [['Mileage', localMileage, latest.mileage]] : []),
        ].filter(([, mine, theirs]) => mine !== '—' && mine !== theirs);

        if (!rows.length) {
          diffBox.innerHTML = '<div class="text-[var(--text-secondary)]">Another listing or revision changed on the server. Reload to sync before publishing.</div>';
          return;
        }
        diffBox.innerHTML = `<div class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden"><div class="grid grid-cols-3 gap-1 px-2.5 py-1.5 bg-[var(--bg-subtle)] font-bold text-[10px] uppercase tracking-wider text-[var(--text-secondary)]"><span>Field</span><span>Your tab</span><span>Latest saved</span></div>${rows.map(([f, m, t]) => `<div class="grid grid-cols-3 gap-1 px-2.5 py-1.5 border-t border-[var(--border-subtle)]"><span class="font-semibold">${esc(f)}</span><span class="truncate">${esc(m)}</span><span class="truncate font-semibold text-emerald-500">${esc(t)}</span></div>`).join('')}</div>`;
      } catch (_) {
        diffBox.innerHTML = '<div class="text-rose-400">Could not load latest version. Reload to sync.</div>';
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
    const detailTitle = document.getElementById('detailTitle');
    const refreshDetail = async () => {
      if (!detailModal?.classList.contains('open')) return;
      await ensureVehicles();
      const car = activeCarFromDom();
      if (!car) return;
      syncPlanViewing(car);
      syncSameBudgetRail(car);
    };

    if (detailModal) {
      new MutationObserver(() => { refreshDetail(); }).observe(detailModal, { attributes: true, attributeFilter: ['class'] });
    }
    if (detailTitle) {
      new MutationObserver(() => { refreshDetail(); }).observe(detailTitle, { childList: true, characterData: true, subtree: true });
    }
    window.addEventListener('hashchange', refreshDetail);

    const publishErr = document.getElementById('publishConfirmError');
    if (publishErr) {
      new MutationObserver(() => { enhancePublishConflict(); }).observe(publishErr, { childList: true, attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

import {
  diagnoseVehicleForFacebook,
  buildFacebookCatalogFeed,
} from './facebook-catalog.mjs';
import {
  buildFacebookAdUrl,
  buildFacebookAdCampaignData,
  resolveLiveOrigin,
} from './facebook-post.mjs?v=owner-ads-20261119';

const THEME_KEY = 'drs_theme_v1';

const state = {
  view: 'ads', // 'ads' | 'settings'
  doc: { vehicles: [], profile: {}, finance: {}, homepage: {} },
  publishedDoc: { vehicles: [], profile: {}, finance: {}, homepage: {} },
  publishedFeed: { count: 0, items: [], source: 'published' },
  revision: 0,
  search: '',
  filter: 'all', // 'all' | 'infeed' | 'ready' | 'fixes' | 'notinfeed'
  selectedId: null,
  campaign: 'fb_automotive_catalog',
  lang: 'en',
  loading: true,
  savingSettings: false,
  togglingFacebookId: null,
  error: '',
};

const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

function formatRm(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 'Enquire';
  return `RM ${Math.round(num).toLocaleString('en-MY')}`;
}

function getVehicleTitle(v) {
  const year = v?.manufactureYear || v?.year || '';
  const make = v?.make || v?.brand || '';
  const model = v?.model || '';
  return [year, make, model].filter(Boolean).join(' ').trim() || 'Untitled vehicle';
}

function getVehicleCover(v) {
  if (v?.coverImageUrl) return v.coverImageUrl;
  const visible = (v?.gallery || []).find((m) => m && m.url && m.visible !== false && !m.video);
  return visible?.url || v?.galleryUrls?.[0] || '';
}

function hasDraftDifference(draftVehicle, publishedVehicle) {
  if (!draftVehicle) return false;
  if (!publishedVehicle) return true;
  const dPrice = Number(draftVehicle.priceRm ?? draftVehicle.price ?? 0) || 0;
  const pPrice = Number(publishedVehicle.priceRm ?? publishedVehicle.price ?? 0) || 0;
  if (dPrice !== pPrice) return true;
  if (String(draftVehicle.status || '') !== String(publishedVehicle.status || '')) return true;
  if (Boolean(draftVehicle.facebookHidden) !== Boolean(publishedVehicle.facebookHidden)) return true;
  if (Boolean(draftVehicle.websiteHidden) !== Boolean(publishedVehicle.websiteHidden)) return true;
  if (getVehicleTitle(draftVehicle) !== getVehicleTitle(publishedVehicle)) return true;
  if (getVehicleCover(draftVehicle) !== getVehicleCover(publishedVehicle)) return true;
  if (String(draftVehicle.stockId || '') !== String(publishedVehicle.stockId || '')) return true;
  return false;
}

/**
 * Classifies each vehicle into the 3 Facebook eligibility states plus live feed truth:
 * - 'ready': Eligible for Meta catalog (does not mean exported or that Meta is running an ad)
 * - 'fixes': Active (available/reserved) and not Facebook-hidden, but has blockers
 * - 'notinfeed': Removed from Facebook, Draft, Sold, Unavailable, or Archived
 * Also tracks:
 * - inCatalogFeed: true ONLY when present in the actual published /api/facebook/catalog.json feed
 * - isDraftPreview: true when this vehicle is unpublished or has draft edits differing from published
 */
export function classifyVehicleForStudio(vehicle, opts = {}) {
  const v = vehicle || {};
  const publishedVehicle = opts?.publishedVehicle || null;
  const inCatalogFeed = Boolean(opts?.inCatalogFeed);
  const isDraftPreview = opts?.publishedVehicle !== undefined
    ? hasDraftDifference(v, publishedVehicle)
    : v.status === 'draft';
  const diag = diagnoseVehicleForFacebook(v);
  const inActivePool = ['available', 'reserved'].includes(v.status);

  if (v.facebookHidden) {
    return {
      bucket: 'notinfeed',
      label: 'Not in feed',
      badgeClass: 'fb-badge-notinfeed',
      inCatalogFeed,
      isDraftPreview,
      facebookHidden: true,
      diag,
      blockers: ['Removed from Facebook catalog — click Add to Facebook to include it in the feed.'],
      warnings: diag.warnings,
    };
  }

  if (!inActivePool) {
    const reason =
      v.status === 'sold'
        ? 'Marked as Sold — excluded from active Facebook feed'
        : v.status === 'draft'
          ? 'Draft listing — publish in Website Admin to include in feed'
          : v.status === 'archived'
            ? 'Archived listing — restore in Website Admin to include in feed'
            : `Status is "${v.status || 'unavailable'}" — not included in feed`;
    return {
      bucket: 'notinfeed',
      label: 'Not in feed',
      badgeClass: 'fb-badge-notinfeed',
      inCatalogFeed,
      isDraftPreview,
      facebookHidden: false,
      diag,
      blockers: [reason],
      warnings: diag.warnings,
    };
  }

  if (!diag.ready) {
    return {
      bucket: 'fixes',
      label: 'Needs fixes',
      badgeClass: 'fb-badge-fixes',
      inCatalogFeed,
      isDraftPreview,
      facebookHidden: false,
      diag,
      blockers: diag.issues,
      warnings: diag.warnings,
    };
  }

  return {
    bucket: 'ready',
    label: 'Ready',
    badgeClass: 'fb-badge-ready',
    inCatalogFeed,
    isDraftPreview,
    facebookHidden: false,
    diag,
    blockers: [],
    warnings: diag.warnings,
  };
}

let toastTimer = null;
function showToast(message, isError = false) {
  const el = document.getElementById('studioToast');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('is-error', Boolean(isError));
  el.classList.add('is-open');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-open'), 3400);
}

async function copyText(text, successMsg) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    showToast('Copy failed — select and copy manually.', true);
  }
}

function getTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
  const mode = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', mode);
  document.documentElement.classList.toggle('dark', mode === 'dark');
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {}
  const btn = document.getElementById('studioThemeBtn');
  if (btn) {
    btn.textContent = mode === 'dark' ? '☀' : '☾';
    btn.title = mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    btn.setAttribute('aria-label', btn.title);
  }
}

function getLiveOrigin() {
  try {
    return resolveLiveOrigin(document).replace(/\/+$/, '');
  } catch {
    return location.origin.replace(/\/+$/, '');
  }
}

function getPublishedFeedStockIds() {
  const items = Array.isArray(state.publishedFeed?.items) ? state.publishedFeed.items : [];
  const set = new Set();
  for (const item of items) {
    if (item?.id) set.add(String(item.id).toLowerCase());
    if (item?.vehicle_id) set.add(String(item.vehicle_id).toLowerCase());
  }
  return set;
}

function getClassifiedVehicles() {
  const draftList = Array.isArray(state.doc?.vehicles) ? state.doc.vehicles : [];
  const pubList = Array.isArray(state.publishedDoc?.vehicles) ? state.publishedDoc.vehicles : [];
  const pubById = new Map(pubList.filter((v) => v && v.id).map((v) => [v.id, v]));
  const seen = new Set();
  const merged = [];
  for (const v of draftList) {
    if (!v || !v.id) continue;
    seen.add(v.id);
    merged.push({ draft: v, published: pubById.get(v.id) || null });
  }
  for (const pv of pubList) {
    if (!pv || !pv.id || seen.has(pv.id)) continue;
    merged.push({ draft: pv, published: pv });
  }
  const feedIds = getPublishedFeedStockIds();
  return merged.map(({ draft, published }) => {
    const stockKey = String(draft.stockId || draft.id || '').toLowerCase();
    const pubStockKey = String(published?.stockId || published?.id || '').toLowerCase();
    const inCatalogFeed = Boolean(
      (stockKey && feedIds.has(stockKey)) ||
      (pubStockKey && feedIds.has(pubStockKey)) ||
      feedIds.has(String(draft.id || '').toLowerCase())
    );
    return {
      vehicle: draft,
      publishedVehicle: published,
      title: getVehicleTitle(draft),
      stockId: String(draft.stockId || draft.id || '—'),
      cover: getVehicleCover(draft),
      info: classifyVehicleForStudio(draft, { publishedVehicle: published, inCatalogFeed }),
    };
  });
}

function getFilteredVehicles(all) {
  const q = state.search.trim().toLowerCase();
  return all.filter((row) => {
    if (state.filter === 'infeed' && !row.info.inCatalogFeed) return false;
    if (state.filter !== 'all' && state.filter !== 'infeed' && row.info.bucket !== state.filter) return false;
    if (!q) return true;
    return (
      row.title.toLowerCase().includes(q) ||
      row.stockId.toLowerCase().includes(q) ||
      String(row.vehicle.id || '').toLowerCase().includes(q)
    );
  });
}

function buildAdminFixUrl(vehicle) {
  if (!vehicle?.id) return '/#admin';
  if (vehicle.websiteHidden || ['draft', 'archived', 'unavailable'].includes(vehicle.status)) {
    return '/#admin';
  }
  return `/#edit=${encodeURIComponent(vehicle.id)}`;
}

async function toggleFacebookVisibility(vehicleId, nextHidden) {
  if (!vehicleId || state.togglingFacebookId) return;
  const draftCar = (state.doc?.vehicles || []).find((v) => v && v.id === vehicleId)
    || (state.publishedDoc?.vehicles || []).find((v) => v && v.id === vehicleId);
  if (!draftCar) return;
  state.togglingFacebookId = vehicleId;
  render();
  try {
    const res = await fetch('/api/owner/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        baseRevision: state.revision,
        scope: { collection: 'vehicles', id: vehicleId, fields: ['facebookHidden'] },
        patch: { facebookHidden: Boolean(nextHidden) },
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Could not update Facebook catalog status.', true);
      return;
    }
    await refreshData();
    showToast(
      nextHidden
        ? `Removed Stock #${draftCar.stockId || draftCar.id} from Facebook feed (website unchanged)`
        : `Added Stock #${draftCar.stockId || draftCar.id} to Facebook feed (website unchanged)`
    );
  } catch {
    showToast('Network error updating Facebook catalog status.', true);
  } finally {
    state.togglingFacebookId = null;
    render();
  }
}

function renderAdsView() {
  const all = getClassifiedVehicles();
  const liveFeedCount = Number(state.publishedFeed?.count ?? all.filter((r) => r.info.inCatalogFeed).length);
  const counts = {
    all: all.length,
    infeed: all.filter((r) => r.info.inCatalogFeed).length,
    ready: all.filter((r) => r.info.bucket === 'ready').length,
    fixes: all.filter((r) => r.info.bucket === 'fixes').length,
    notinfeed: all.filter((r) => r.info.bucket === 'notinfeed').length,
  };
  const filtered = getFilteredVehicles(all);

  if (!state.selectedId || !all.some((r) => r.vehicle.id === state.selectedId)) {
    state.selectedId = filtered[0]?.vehicle.id || all[0]?.vehicle.id || null;
  }
  const selected = all.find((r) => r.vehicle.id === state.selectedId) || null;
  const origin = getLiveOrigin();

  const listMarkup = filtered.length
    ? filtered
        .map((row) => {
          const isSel = row.vehicle.id === state.selectedId;
          const hiddenTag = row.vehicle.websiteHidden
            ? '<span class="fb-badge fb-badge-hidden">Website hidden</span>'
            : '';
          const draftTag = row.info.isDraftPreview
            ? '<span class="fb-badge fb-badge-draft">Draft preview</span>'
            : '';
          const liveBadge = row.info.inCatalogFeed
            ? '<span class="fb-badge fb-badge-live">In catalog feed</span>'
            : `<span class="fb-badge ${row.info.badgeClass}">${esc(row.info.label)}</span>`;
          return `
            <button type="button" class="fb-car-row${isSel ? ' is-selected' : ''}" data-select-car="${esc(row.vehicle.id)}">
              ${
                row.cover
                  ? `<img class="fb-thumb" src="${esc(row.cover)}" alt="${esc(row.title)}" loading="lazy">`
                  : '<div class="fb-thumb-empty">No photo</div>'
              }
              <div class="fb-row-body">
                <div class="fb-row-title">${esc(row.title)}</div>
                <div class="fb-row-meta">
                  <span>Stock #${esc(row.stockId)}</span>
                  <span>·</span>
                  <span>${esc(formatRm(row.vehicle.priceRm ?? row.vehicle.price))}</span>
                  ${hiddenTag}
                  ${draftTag}
                </div>
              </div>
              <div class="fb-row-badges">
                ${liveBadge}
              </div>
            </button>
          `;
        })
        .join('')
    : '<div class="fb-empty">No matching vehicles found.</div>';

  let inspectorMarkup = '<div class="fb-card fb-empty">Select a vehicle to inspect its Facebook feed status, ad preview, and tracking link.</div>';

  if (selected) {
    const v = selected.vehicle;
    const pubV = selected.publishedVehicle;
    const info = selected.info;
    const fixUrl = buildAdminFixUrl(v);
    const trackingUrl = buildFacebookAdUrl(v, origin, state.campaign, { includeUtm: true });
    const previewSource = info.inCatalogFeed && !info.isDraftPreview && pubV ? pubV : v;
    const campaignData = buildFacebookAdCampaignData(previewSource, state.doc.profile || {}, origin, {
      campaign: state.campaign,
      lang: state.lang,
      tone: 'clean',
      includeMonthly: true,
      finance: state.doc.finance || {},
      includeDraftLink: true,
    });
    const priceLabel = formatRm(v.priceRm ?? v.price);
    const websiteNote = v.websiteHidden
      ? 'Website: Hidden'
      : ['available', 'reserved', 'sold'].includes(v.status)
        ? 'Website: Live'
        : `Website: ${v.status || 'Draft'}`;
    const fbNote = info.inCatalogFeed
      ? 'Facebook: In catalog feed'
      : v.facebookHidden
        ? 'Facebook: Removed from Facebook'
        : 'Facebook: Not in catalog feed';

    const issueItems = [
      ...info.blockers.map(
        (b) => `<li class="fb-issue-item is-blocker"><span>${esc(b)}</span>${v.facebookHidden ? '' : `<a class="fb-btn fb-btn-sm" href="${esc(fixUrl)}">Fix in Admin</a>`}</li>`
      ),
      ...info.warnings.map(
        (w) => `<li class="fb-issue-item is-warning"><span>${esc(w)}</span><a class="fb-btn fb-btn-sm" href="${esc(fixUrl)}">Improve</a></li>`
      ),
    ];

    if (!issueItems.length) {
      if (info.inCatalogFeed) {
        issueItems.push(
          '<li class="fb-issue-item is-ok"><span>In published catalog feed — eligible for Meta Commerce Manager sync (check Meta Ads Manager to confirm active ad delivery).</span></li>'
        );
      } else {
        issueItems.push(
          '<li class="fb-issue-item is-warning"><span>Ready (eligible) in draft, but not yet in the live published catalog feed. Publish in Website Admin to export it.</span><a class="fb-btn fb-btn-sm" href="/#admin">Publish in Admin</a></li>'
        );
      }
    }

    const canToggleFacebook = Boolean(pubV) && ['available', 'reserved'].includes(pubV.status || v.status);
    const isToggling = state.togglingFacebookId === v.id;
    const fbToggleBtn = canToggleFacebook
      ? v.facebookHidden
        ? `<button type="button" class="fb-btn fb-btn-primary" id="studioToggleFacebookBtn" data-fb-action="add" data-fb-car="${esc(v.id)}"${isToggling ? ' disabled' : ''}>${isToggling ? 'Updating…' : 'Add to Facebook'}</button>`
        : `<button type="button" class="fb-btn fb-btn-danger" id="studioToggleFacebookBtn" data-fb-action="remove" data-fb-car="${esc(v.id)}"${isToggling ? ' disabled' : ''}>${isToggling ? 'Updating…' : 'Remove from Facebook'}</button>`
      : '';

    const statusBadges = [
      info.inCatalogFeed
        ? '<span class="fb-badge fb-badge-live">In catalog feed</span>'
        : `<span class="fb-badge ${info.badgeClass}">${esc(info.label)}</span>`,
      info.isDraftPreview ? '<span class="fb-badge fb-badge-draft">Draft preview</span>' : '',
    ].filter(Boolean).join(' ');

    const previewLabel = info.isDraftPreview
      ? '<span class="fb-preview-tag fb-badge-draft">Draft preview (unpublished changes)</span>'
      : info.inCatalogFeed
        ? '<span class="fb-preview-tag fb-badge-live">Published feed preview</span>'
        : '<span class="fb-preview-tag fb-badge-notinfeed">Preview only (not in feed)</span>';

    inspectorMarkup = `
      <div class="fb-card fb-section">
        <div class="fb-inspector-head">
          <div class="fb-inspector-car">
            ${
              selected.cover
                ? `<img class="fb-inspector-photo" src="${esc(selected.cover)}" alt="${esc(selected.title)}">`
                : '<div class="fb-thumb-empty" style="width:84px;height:62px;">No photo</div>'
            }
            <div>
              <h2 class="fb-inspector-title">${esc(selected.title)}</h2>
              <p class="fb-inspector-sub">Stock #${esc(selected.stockId)} · ${esc(priceLabel)} · ${esc(websiteNote)} · ${esc(fbNote)}</p>
            </div>
          </div>
          <div class="fb-row-badges">${statusBadges}</div>
        </div>

        <ul class="fb-issue-list">${issueItems.join('')}</ul>

        <div class="fb-actions-row">
          ${fbToggleBtn}
          <a class="fb-btn" href="${esc(fixUrl)}">${info.bucket === 'ready' ? 'Edit in Website Admin' : 'Fix in Website Admin'}</a>
          <a class="fb-btn" href="${esc(trackingUrl)}" target="_blank" rel="noopener">Open landing link</a>
        </div>
      </div>

      <div class="fb-card fb-section">
        <p class="fb-section-label">Tracking link</p>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <select id="studioCampaignSelect" class="fb-select" aria-label="Campaign preset">
            <option value="fb_automotive_catalog"${state.campaign === 'fb_automotive_catalog' ? ' selected' : ''}>Catalog feed</option>
            <option value="new_arrival"${state.campaign === 'new_arrival' ? ' selected' : ''}>New arrival</option>
            <option value="retargeting"${state.campaign === 'retargeting' ? ' selected' : ''}>Retargeting</option>
            <option value="weekend_promo"${state.campaign === 'weekend_promo' ? ' selected' : ''}>Weekend promo</option>
          </select>
          <select id="studioLangSelect" class="fb-select" aria-label="Ad copy language">
            <option value="en"${state.lang === 'en' ? ' selected' : ''}>English</option>
            <option value="zh"${state.lang === 'zh' ? ' selected' : ''}>中文</option>
            <option value="ms"${state.lang === 'ms' ? ' selected' : ''}>Bahasa Melayu</option>
          </select>
        </div>
        <div class="fb-url-box">
          <input id="studioTrackingUrlInput" class="fb-input" type="text" readonly value="${esc(trackingUrl)}" aria-label="Facebook tracking link">
          <button type="button" class="fb-btn fb-btn-primary" id="studioCopyLinkBtn">Copy link</button>
        </div>
      </div>

      <div class="fb-card fb-section">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <p class="fb-section-label" style="margin:0;">Ad preview</p>
            ${previewLabel}
          </div>
          <button type="button" class="fb-btn fb-btn-sm" id="studioCopyAdTextBtn">Copy ad text</button>
        </div>
        <div class="fb-ad-preview">
          <div class="fb-ad-preview-head">
            <div>${esc(state.doc.profile?.facebookPageId || 'Danny Recon Select')}</div>
            <span>${info.isDraftPreview ? 'Draft preview' : 'Sponsored'}</span>
          </div>
          ${
            selected.cover
              ? `<img class="fb-ad-preview-img" src="${esc(selected.cover)}" alt="${esc(selected.title)}">`
              : '<div class="fb-empty" style="padding:28px;">Add a cover photo in Website Admin to preview ad creative.</div>'
          }
          <div class="fb-ad-preview-foot">
            <div>
              <div class="fb-ad-preview-title">${esc(selected.title)}</div>
              <div class="fb-ad-preview-meta">${esc(priceLabel)} · Stock #${esc(selected.stockId)}</div>
            </div>
            <span class="fb-ad-cta">Learn More</span>
          </div>
        </div>
        <div style="margin-top:12px;">
          <textarea id="studioAdCopyText" class="fb-textarea" readonly aria-label="Facebook ad copy">${esc(campaignData?.postText || '')}</textarea>
        </div>
      </div>
    `;
  }

  return `
    <div class="fb-header">
      <div>
        <h1 class="fb-title">Facebook Ads</h1>
        <p class="fb-subtitle">${liveFeedCount} in catalog feed · ${counts.ready} ready (eligible) · ${counts.fixes} need fixes · ${counts.notinfeed} not in feed</p>
        <p class="fb-truth-note">Ready means eligible for the feed — it does not mean exported or that Meta is running an ad.</p>
      </div>
    </div>

    <div class="fb-controls">
      <div class="fb-search-wrap">
        <svg class="fb-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input id="studioSearchInput" class="fb-search-input" type="search" placeholder="Search car or stock #..." value="${esc(state.search)}" aria-label="Search vehicles">
      </div>
      <div class="fb-filters" role="group" aria-label="Filter by Facebook feed status">
        ${[
          ['all', 'All', counts.all],
          ['infeed', 'In catalog feed', counts.infeed],
          ['ready', 'Ready', counts.ready],
          ['fixes', 'Needs fixes', counts.fixes],
          ['notinfeed', 'Not in feed', counts.notinfeed],
        ]
          .map(
            ([key, label, cnt]) =>
              `<button type="button" class="fb-filter-pill${state.filter === key ? ' is-active' : ''}" data-filter="${key}">${label} <span class="fb-filter-count">${cnt}</span></button>`
          )
          .join('')}
      </div>
    </div>

    <div class="fb-workspace">
      <div class="fb-card fb-list-card">
        <div class="fb-list" id="studioVehicleList">${listMarkup}</div>
      </div>
      <div class="fb-inspector" id="studioInspector">${inspectorMarkup}</div>
    </div>
  `;
}

function renderSettingsView() {
  const origin = getLiveOrigin();
  const csvUrl = `${origin}/api/facebook/catalog.csv`;
  const jsonUrl = `${origin}/api/facebook/catalog.json`;
  const liveCount = Number(state.publishedFeed?.count ?? 0);
  const draftEligibleCount = buildFacebookCatalogFeed(state.doc, { origin, includeSold: false }).count;
  const pixelId = state.doc.profile?.facebookPixelId || '';
  const pageId = state.doc.profile?.facebookPageId || '';
  const diffNote = draftEligibleCount !== liveCount
    ? ` (${draftEligibleCount} eligible in draft — publish in Website Admin to update the live feed.)`
    : '';

  return `
    <div class="fb-header">
      <div>
        <h1 class="fb-title">Settings</h1>
        <p class="fb-subtitle">Catalog feeds, Meta Pixel tracking, and technical controls.</p>
      </div>
    </div>

    <div class="fb-settings-grid">
      <div class="fb-card fb-section">
        <p class="fb-section-label">Meta Catalog Feeds (Published)</p>
        <p class="fb-field-hint" style="margin-bottom:12px;">${liveCount} vehicle(s) currently in the live published feed.${esc(diffNote)}</p>

        <div class="fb-field">
          <label for="studioCsvUrl">Live published CSV feed</label>
          <div class="fb-url-box">
            <input id="studioCsvUrl" class="fb-input" type="text" readonly value="${esc(csvUrl)}">
            <button type="button" class="fb-btn fb-btn-sm" data-copy-url="${esc(csvUrl)}" data-copy-label="Catalog CSV URL copied">Copy</button>
            <button type="button" class="fb-btn fb-btn-sm" id="studioDownloadCsvBtn">Download live CSV</button>
          </div>
        </div>

        <div class="fb-field" style="margin-bottom:0;">
          <label for="studioJsonUrl">Live published JSON feed</label>
          <div class="fb-url-box">
            <input id="studioJsonUrl" class="fb-input" type="text" readonly value="${esc(jsonUrl)}">
            <button type="button" class="fb-btn fb-btn-sm" data-copy-url="${esc(jsonUrl)}" data-copy-label="Catalog JSON URL copied">Copy</button>
            <a class="fb-btn fb-btn-sm" href="${esc(jsonUrl)}" target="_blank" rel="noopener">Open</a>
          </div>
        </div>
      </div>

      <div class="fb-card fb-section">
        <p class="fb-section-label">Meta Pixel & Page</p>
        <form id="studioPixelForm">
          <div class="fb-field">
            <label for="studioPixelInput">Meta Pixel ID</label>
            <input id="studioPixelInput" name="facebookPixelId" class="fb-input" type="text" inputmode="numeric" placeholder="e.g. 123456789012345" value="${esc(pixelId)}">
            <p class="fb-field-hint">8–24 digits. Leave blank to disable Pixel tracking.</p>
          </div>
          <div class="fb-field">
            <label for="studioPageInput">Facebook Page ID or handle</label>
            <input id="studioPageInput" name="facebookPageId" class="fb-input" type="text" placeholder="e.g. DannyReconSelect" value="${esc(pageId)}">
          </div>
          <div class="fb-actions-row">
            <button type="submit" class="fb-btn fb-btn-primary" id="studioSavePixelBtn"${state.savingSettings ? ' disabled' : ''}>${state.savingSettings ? 'Saving…' : 'Save & Publish'}</button>
          </div>
        </form>
      </div>

      <div class="fb-card fb-section" style="grid-column: 1 / -1;">
        <p class="fb-section-label">Website Admin & Backup</p>
        <p class="fb-field-hint" style="margin-bottom:12px;">Website stock, cover photos, pricing, Delete, and Restore are managed directly in Website Admin.</p>
        <div class="fb-actions-row" style="margin-top:0;">
          <a class="fb-btn fb-btn-primary" href="/#admin">Open Website Admin</a>
          <a class="fb-btn" href="/">View Live Showroom</a>
          <button type="button" class="fb-btn" id="studioBackupBtn">Download JSON Backup</button>
        </div>
      </div>
    </div>
  `;
}

function bindEvents() {
  document.querySelectorAll('[data-studio-tab]').forEach((btn) => {
    btn.onclick = () => {
      state.view = btn.dataset.studioTab === 'settings' ? 'settings' : 'ads';
      render();
    };
  });

  const searchInput = document.getElementById('studioSearchInput');
  if (searchInput) {
    searchInput.oninput = (e) => {
      const pos = e.target.selectionStart;
      state.search = e.target.value;
      render();
      const next = document.getElementById('studioSearchInput');
      if (next) {
        next.focus();
        try {
          next.setSelectionRange(pos, pos);
        } catch {}
      }
    };
  }

  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.onclick = () => {
      state.filter = btn.dataset.filter;
      render();
    };
  });

  document.querySelectorAll('[data-select-car]').forEach((btn) => {
    btn.onclick = () => {
      state.selectedId = btn.dataset.selectCar;
      render();
      if (window.innerWidth <= 900) {
        document.getElementById('studioInspector')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
  });

  const toggleFbBtn = document.getElementById('studioToggleFacebookBtn');
  if (toggleFbBtn) {
    toggleFbBtn.onclick = () => {
      const carId = toggleFbBtn.dataset.fbCar;
      const nextHidden = toggleFbBtn.dataset.fbAction === 'remove';
      toggleFacebookVisibility(carId, nextHidden);
    };
  }

  const campaignSel = document.getElementById('studioCampaignSelect');
  if (campaignSel) {
    campaignSel.onchange = (e) => {
      state.campaign = e.target.value;
      render();
    };
  }

  const langSel = document.getElementById('studioLangSelect');
  if (langSel) {
    langSel.onchange = (e) => {
      state.lang = e.target.value;
      render();
    };
  }

  const copyLinkBtn = document.getElementById('studioCopyLinkBtn');
  if (copyLinkBtn) {
    copyLinkBtn.onclick = () => {
      const val = document.getElementById('studioTrackingUrlInput')?.value || '';
      copyText(val, 'Tracking link copied');
    };
  }

  const copyAdBtn = document.getElementById('studioCopyAdTextBtn');
  if (copyAdBtn) {
    copyAdBtn.onclick = () => {
      const val = document.getElementById('studioAdCopyText')?.value || '';
      copyText(val, 'Ad text copied');
    };
  }

  document.querySelectorAll('[data-copy-url]').forEach((btn) => {
    btn.onclick = () => copyText(btn.dataset.copyUrl, btn.dataset.copyLabel || 'Copied');
  });

  const dlCsvBtn = document.getElementById('studioDownloadCsvBtn');
  if (dlCsvBtn) {
    dlCsvBtn.onclick = async () => {
      try {
        const res = await fetch('/api/facebook/catalog.csv', { credentials: 'same-origin' });
        if (!res.ok) throw new Error('Could not fetch live catalog CSV');
        const csvText = await res.text();
        const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'danny-facebook-catalog.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`Downloaded live published CSV (${state.publishedFeed?.count ?? 0} vehicles)`);
      } catch {
        showToast('Could not download live catalog CSV.', true);
      }
    };
  }

  const backupBtn = document.getElementById('studioBackupBtn');
  if (backupBtn) {
    backupBtn.onclick = () => {
      const blob = new Blob([JSON.stringify(state.doc, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `danny-recon-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Backup JSON downloaded');
    };
  }

  const pixelForm = document.getElementById('studioPixelForm');
  if (pixelForm) {
    pixelForm.onsubmit = async (e) => {
      e.preventDefault();
      const pixelVal = String(document.getElementById('studioPixelInput')?.value || '').trim();
      const pageVal = String(document.getElementById('studioPageInput')?.value || '').trim();
      if (pixelVal && !/^\d{8,24}$/.test(pixelVal)) {
        showToast('Meta Pixel ID must be 8–24 digits.', true);
        return;
      }
      if (pageVal && !/^[A-Za-z0-9._-]{3,64}$/.test(pageVal)) {
        showToast('Facebook Page ID or handle is invalid.', true);
        return;
      }
      state.savingSettings = true;
      render();
      const nextDoc = structuredClone(state.doc);
      nextDoc.profile = { ...(nextDoc.profile || {}), facebookPixelId: pixelVal, facebookPageId: pageVal };
      try {
        const res = await fetch('/api/owner/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            baseRevision: state.revision,
            scope: { section: 'settings' },
            document: nextDoc,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Could not save settings.', true);
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (data.revision != null) state.revision = Number(data.revision);
        state.doc = nextDoc;
        showToast('Facebook settings saved & published');
      } catch {
        showToast('Network error saving settings.', true);
      } finally {
        state.savingSettings = false;
        render();
      }
    };
  }
}

function render() {
  document.querySelectorAll('[data-studio-tab]').forEach((btn) => {
    const active = btn.dataset.studioTab === state.view;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  const root = document.getElementById('studioMain');
  if (!root) return;
  if (state.loading) {
    root.innerHTML = '<div class="fb-card fb-empty">Loading Facebook Studio…</div>';
    return;
  }
  if (state.error) {
    root.innerHTML = `<div class="fb-card fb-empty">${esc(state.error)}</div>`;
    return;
  }
  root.innerHTML = state.view === 'settings' ? renderSettingsView() : renderAdsView();
  bindEvents();
}

async function refreshData() {
  const [ownerRes, feedRes] = await Promise.all([
    fetch('/api/owner/content', { credentials: 'same-origin' }),
    fetch('/api/facebook/catalog.json', { credentials: 'same-origin' }).catch(() => null),
  ]);
  if (ownerRes.status === 401) {
    location.href = '/owner-login/';
    return false;
  }
  if (!ownerRes.ok) throw new Error('Could not load inventory.');
  const payload = await ownerRes.json();
  const draftDoc = payload?.draft?.document || payload?.published?.document || { vehicles: [], profile: {}, finance: {}, homepage: {} };
  const pubDoc = payload?.published?.document || { vehicles: [], profile: {}, finance: {}, homepage: {} };
  state.doc = draftDoc;
  state.publishedDoc = pubDoc;
  state.revision = Number(payload?.draft?.revision ?? payload?.published?.revision ?? 0);

  if (feedRes && feedRes.ok) {
    const feedJson = await feedRes.json().catch(() => null);
    if (feedJson && Array.isArray(feedJson.items)) {
      state.publishedFeed = {
        count: Number(feedJson.count ?? feedJson.items.length),
        items: feedJson.items,
        source: 'published-api',
      };
      return true;
    }
  }
  const fallbackFeed = buildFacebookCatalogFeed(pubDoc, { origin: getLiveOrigin(), includeSold: false });
  state.publishedFeed = {
    count: fallbackFeed.count,
    items: fallbackFeed.items,
    source: 'published-fallback',
  };
  return true;
}

async function boot() {
  applyTheme(getTheme());
  document.getElementById('studioThemeBtn')?.addEventListener('click', () => {
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
  });

  render();
  try {
    const ok = await refreshData();
    if (!ok) return;
    state.loading = false;
    render();
  } catch (err) {
    state.loading = false;
    state.error = err?.message || 'Unable to load Facebook Studio.';
    render();
  }
}

if (typeof document !== 'undefined' && document.getElementById('studioMain')) {
  boot();
}

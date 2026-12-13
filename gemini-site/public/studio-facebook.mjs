import {
  diagnoseVehicleForFacebook,
} from './facebook-catalog.mjs';
import {
  buildFacebookAdUrl,
  buildFacebookAdCampaignData,
  resolveLiveOrigin,
} from './facebook-post.mjs?v=owner-ads-20261119';

const THEME_KEY = 'drs_v3_theme';
const THEMES = ['obsidian', 'titanium', 'porcelain'];

const state = {
  view: 'ads', // 'ads' | 'settings'
  doc: { vehicles: [], profile: {}, finance: {}, homepage: {} },
  publishedDoc: { vehicles: [], profile: {}, finance: {}, homepage: {} },
  publishedFeed: null, // null != a verified empty feed
  refreshing: false,
  syncedAt: null,
  detailsOpen: false,
  previewDraft: false,
  edits: null,
  conflict: false,
  settingsError: '',
  stale: false,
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
  const make = String(v?.make || v?.brand || '').replace(/^bmw$/i, 'BMW');
  const model = v?.model || '';
  return [year, make, model].filter(Boolean).join(' ').trim() || 'Untitled vehicle';
}

function coverFor(v) {
  const isPhoto = m => m?.url && m.visible !== false && !m.video &&
    !/\.pdf(?:[?#]|$)/i.test(m.url) && !/^(video|document|pdf)$/i.test(m.type || '');
  const photos = Array.isArray(v?.gallery)
    ? v.gallery.filter(isPhoto)
    : (v?.galleryUrls || []).map(url => ({url})).filter(isPhoto);
  const saved = String(v?.coverImageUrl || v?.image || '');
  const match = photos.find(p => p.id && p.id === v.coverPhotoId) || photos.find(p => p.url === saved) ||
    photos.find(p => [saved, p.url].some(url => url.startsWith('/')) && [saved, p.url].some(url => /^https?:/.test(url)) &&
      p.url.replace(/^https?:\/\/[^/]+/, '') === saved.replace(/^https?:\/\/[^/]+/, ''));
  return match || photos[0] || (!Array.isArray(v?.gallery) && isPhoto({url:saved}) ? {url:saved} : null);
}

function hasDraftDifference(draft, published) {
  if (!draft || !published) return !!draft;
  // The two snapshots come from the same store, but object key ordering isn't a change.
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
  }
  return !same(draft, published);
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
      blockers: ['Excluded from this catalog.'],
      warnings: diag.warnings,
    };
  }

  if (!inActivePool) {
    const reason =
      v.status === 'sold'
        ? 'Sold cars are excluded.'
        : v.status === 'draft'
          ? 'Publish this car in Website Admin first.'
          : v.status === 'archived'
            ? 'Archived. Restore in Website Admin first.'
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


const $ = id => document.getElementById(id);
const icons = {
  back: '<path d="m14 5-7 7 7 7"/>',
  more: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  filter: '<path d="M4 7h16M4 17h16"/><circle cx="15" cy="7" r="2.5" fill="var(--surface)"/><circle cx="9" cy="17" r="2.5" fill="var(--surface)"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="3"/><path d="M4 16a2 2 0 0 1-1-2V6a3 3 0 0 1 3-3h8a2 2 0 0 1 2 1"/>',
  link: '<path d="m9 15 6-6M8 10l-2 2a4.25 4.25 0 1 0 6 6l2-2m-4-8 2-2a4.25 4.25 0 0 1 6 6l-2 2"/>',
  arrow: '<path d="M6 18 18 6H8m10 0v10"/>',
  refresh: '<path d="M20 10a8.5 8.5 0 1 0-.6 6M20 4v6h-6"/>',
  obsidian: '<path d="M20.7 14.4A9 9 0 0 1 9.6 3.3a9 9 0 1 0 11.1 11.1Z"/>',
  titanium: '<path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z"/>',
  porcelain: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 5l-1.5 1.5M5 19l1.5-1.5M19 19l-1.5-1.5"/>',
};
function icon(key) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg>`;
}

function applyTheme(theme, persist = false) {
  const mode = THEMES.includes(theme) ? theme : 'obsidian';
  const root = document.documentElement;
  root.classList.toggle('dark', mode !== 'porcelain');
  root.classList.toggle('theme-titanium', mode === 'titanium');
  root.dataset.theme = mode === 'porcelain' ? 'light' : 'dark';
  root.dataset.finish = mode;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',
    {obsidian:'#050507', titanium:'#0b0a09', porcelain:'#f5f4f0'}[mode]);
  if (persist) try { localStorage.setItem(THEME_KEY, mode); } catch {}
  const btn = $('studioThemeBtn');
  const next = THEMES[(THEMES.indexOf(mode) + 1) % THEMES.length];
  btn.innerHTML = icon(mode);
  btn.title = `Switch to ${next} theme`;
  btn.setAttribute('aria-label', btn.title);
  btn.onclick = () => applyTheme(next, true);
}

function getLiveOrigin() {
  return resolveLiveOrigin(document).replace(/\/+$/, '');
}

function confirmChange(title, message, action, destructive = false) {
  const dialog = $('studioConfirm');
  $('studioConfirmTitle').textContent = title;
  $('studioConfirmMessage').textContent = message;
  $('studioConfirmAction').textContent = action;
  $('studioConfirmAction').classList.toggle('fb-danger', destructive);
  dialog.returnValue = '';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), {once: true});
    dialog.showModal();
  });
}

async function copyField(input, message) {
  if (!input?.value) return;
  try {
    await navigator.clipboard.writeText(input.value);
    showToast(message);
  } catch {
    input.focus();
    input.select();
    showToast('Text selected. Choose Copy to finish.');
  }
}

function adminUrl(v) {
  return v?.id && !v.websiteHidden && ['available','reserved','sold'].includes(v.status) &&
    /^[a-zA-Z0-9_-]+$/.test(v.id) ? `/#edit=${encodeURIComponent(v.id)}` : '/#admin';
}

const stock = v => String(v?.stockId || v?.id || '').trim();
const keyOf = value => String(value ?? '').trim().toLowerCase();
const photoPosition = n => Number.isFinite(Number(n)) && n != null ? Math.max(0, Math.min(100, Number(n))) : 50;
function photo(v, large = false) {
  const item = coverFor(v);
  const position = `${photoPosition(item?.focalX ?? v.focalX)}% ${photoPosition(item?.focalY ?? v.focalY)}%`;
  return `<span class="${large ? 'fb-cover' : 'fb-thumb'}">${item ?
    `<img src="${esc(item.url)}" alt="${large ? esc(getVehicleTitle(v)) : ''}" style="object-position:${position}" loading="${large ? 'eager' : 'lazy'}" decoding="async">` :
    'No photo'}</span>`;
}

// Use only published identifiers for feed membership. Never attribute a live row to an edited draft stock code.
function rowsForStudio() {
  const published = new Map((state.publishedDoc.vehicles || []).filter(v => v?.id).map(v => [v.id, v]));
  const drafts = new Map((state.doc.vehicles || []).filter(v => v?.id).map(v => [v.id, v]));
  const ids = new Set([...published.keys(), ...drafts.keys()]);
  const inFeed = new Set((state.publishedFeed || []).flatMap(item => [item?.id, item?.vehicle_id]).filter(Boolean).map(keyOf));
  return [...ids].map(id => {
    const pub = published.get(id);
    const draft = drafts.get(id);
    const v = pub || draft;
    const live = Boolean(pub && inFeed.has(keyOf(stock(pub))));
    const info = classifyVehicleForStudio(v, {inCatalogFeed:live});
    const changed = hasDraftDifference(draft, pub);
    const active = pub && ['available','reserved'].includes(pub.status);
    const visible = pub && !pub.websiteHidden && (active || (pub.status === 'sold' && state.publishedDoc.homepage?.showSoldVehicles));
    const hidden = Boolean(pub?.facebookHidden);
    const status = !pub ? ['draft', 'Draft only']
      : state.publishedFeed === null ? ['pending','Feed unverified']
      : live ? ['live','In catalog feed']
      : info.bucket === 'fixes' ? ['fixes','Needs fixes']
      : !active || hidden ? ['off','Not in feed']
      : ['pending', 'Awaiting feed'];
    const website = !pub ? 'Draft only' : visible ? 'Listed' : pub.websiteHidden ? 'Hidden' :
      ({archived:'Archived', sold:'Sold', draft:'Draft'}[pub.status] || 'Not listed');
    const linkOk = !!(visible || active && pub.websiteHidden && live && info.diag.ready);
    return {id, v, pub, draft, changed, live, status, info, active, hidden, website, linkOk};
  });
}

function renderStatus(row) {
  return `<span class="fb-status fb-${row.status[0]}">${row.status[1]}</span>`;
}

const filters = [
  ['all', 'All cars', () => true],
  ['infeed', 'In catalog feed', r => r.live],
  ['ready', 'Eligible', r => r.pub && r.info.bucket === 'ready'],
  ['fixes', 'Needs fixes', r => r.info.bucket === 'fixes'],
  ['notinfeed', 'Not in feed', r => r.pub && state.publishedFeed !== null && !r.live],
  ['drafts', 'Draft changes', r => r.changed],
];

function filterRows(rows) {
  const test = filters.find(([key]) => key === state.filter)?.[2] || (() => true);
  const search = keyOf(state.search).replace(/^#/, '');
  return rows.filter(row => test(row) && (!search || [row.v, row.draft].some(v =>
    v && keyOf([getVehicleTitle(v), v.variant, stock(v), v.id].join(' ')).includes(search))));
}

function rowMarkup(row) {
  const {v, id, changed, pub} = row;
  return `<button type="button" class="fb-car-row" data-select-car="${esc(id)}" aria-current="${state.selectedId === id}" aria-controls="studioInspector">
    ${photo(v)}
    <span class="fb-row-body">
      <strong>${esc(getVehicleTitle(v))}</strong>
      <span class="fb-meta">#${esc(stock(v))} · ${esc(formatRm(v.priceRm ?? v.price))}</span>
      <span class="fb-tags">${renderStatus(row)}${changed && pub ? '<span class="fb-draft-note">Draft edits</span>' : ''}</span>
    </span>
    ${icon('more')}
  </button>`;
}

function renderList(filtered) {
  if (!filtered.some(row => row.id === state.selectedId)) {
    state.selectedId = filtered[0]?.id || null;
    state.previewDraft = false;
  }
  if (!filtered.length) {
    state.detailsOpen = false;
    return `<div class="fb-empty">${state.search || state.filter !== 'all' ?
      'No matching cars.<button type="button" class="fb-text" id="studioClearFilter">Clear search and filters</button>' :
      'No cars yet.<a class="fb-text" href="/#admin">Open Website Admin</a>'}</div>`;
  }
  return filtered.map(rowMarkup).join('');
}

function header(title, subtitle) {
  return `<div class="fb-head">
    <div><h1>${title}</h1><p class="fb-meta" id="studioSummary">${esc(subtitle)}</p></div>
    <button type="button" id="studioRefresh" class="fb-icon" aria-label="Refresh from Website Admin and catalog" title="Refresh from Website Admin and catalog" ${busy() ? 'disabled' : ''}>${icon('refresh')}</button>
  </div>
  ${state.stale ? '<p class="fb-alert" role="alert">Sync failed. Refresh before making changes.</p>' :
    !state.publishedFeed ? '<p class="fb-alert" role="alert">Catalog unavailable. Feed status is unverified.</p>' : ''}`;
}

function renderAdsView() {
  const rows = rowsForStudio();
  const filtered = filterRows(rows);
  const cars = renderList(filtered);
  const selected = filtered.find(row => row.id === state.selectedId);
  const count = rows.length;
  const summary = `${count} ${count === 1 ? 'car' : 'cars'}${state.publishedFeed ? ` · ${state.publishedFeed.length} in catalog feed` : ''}`;
  return `<div class="fb-catalog" data-detail="${state.detailsOpen}">
    <div class="fb-list-heading">${header('Facebook Studio', summary)}</div>
    <div class="fb-workspace">
      <section class="fb-list-card" aria-label="Vehicles">
        <div class="fb-filters">
          <label class="fb-search">${icon('search')}
            <input id="studioSearchInput" type="search" placeholder="Search stock" value="${esc(state.search)}" aria-label="Search car or stock number">
          </label>
          <label class="fb-filter${state.filter !== 'all' ? ' is-active' : ''}">
            ${icon('filter')}
            <select id="studioFilter" aria-label="Filter by catalog status">
              ${filters.map(([key, label, test]) => `<option value="${key}"${key === state.filter ? ' selected' : ''}>${label} (${rows.filter(test).length})</option>`).join('')}
            </select>
          </label>
        </div>
        ${state.filter !== 'all' ? `<button type="button" class="fb-filter-reset" id="studioFilterReset">${filters.find(f => f[0] === state.filter)[1]} · ${filtered.length} ${icon('close')}</button>` : ''}
        <div class="fb-list" id="studioVehicleList">${cars}</div>
      </section>
      <section class="fb-inspector" id="studioInspector" aria-label="Catalog details">${renderInspector(selected)}</section>
    </div>
  </div>`;
}

function renderInspector(row) {
  if (!row) return '<div class="fb-empty">Choose a car to preview its ad.</div>';
  const {pub, draft, changed, active, hidden, info, live, linkOk} = row;
  const showDraft = !pub || (changed && state.previewDraft);
  const car = showDraft ? draft : pub;
  const doc = showDraft ? state.doc : state.publishedDoc;
  const previewOnly = showDraft || !linkOk || state.stale;
  const canToggle = !!active && !showDraft && !state.stale && !!state.publishedFeed;
  const ad = buildFacebookAdCampaignData(car, doc.profile || {}, getLiveOrigin(), {
    campaign: state.campaign,
    lang: state.lang,
    tone: 'standard',
    includeMonthly: true,
    finance: doc.finance || {},
    includeDraftLink: false,
  });
  const adText = ad.postText.replace(/^[🔥🚘⭐📞💬📍👇✅🛡️✨]+[ \t]*/gmu, '')
    .replace(/^(.*)/, (_, line) => `${line} · #${stock(car)}`);
  const tracking = !previewOnly ? buildFacebookAdUrl(pub, getLiveOrigin(), state.campaign) : '';
  const note = !pub ? 'Draft only. Publish this car in Website Admin to get a link.' :
    showDraft ? 'Draft preview. Switch to Published to copy ad text.' :
    state.stale ? 'Refresh to verify this listing.' : !linkOk ? 'This listing has no public landing page.' : '';
  const editUrl = adminUrl(pub);
  const diagnosis = showDraft ? classifyVehicleForStudio(car) : info;
  const issues = diagnosis.bucket === 'fixes' ? diagnosis.blockers : [];
  const warnings = diagnosis.warnings;
  const canAdvertise = !previewOnly && active;
  const mileage = car.mileageKm != null && car.mileageKm !== '' && Number.isFinite(+car.mileageKm) ?
    Number(car.mileageKm).toLocaleString('en-MY') + ' km' : car.mileage;
  const changes = pub && changed ? [
    ['Price', formatRm(pub.priceRm ?? pub.price), formatRm(draft.priceRm ?? draft.price)],
    ['Mileage', pub.mileageKm ?? pub.mileage, draft.mileageKm ?? draft.mileage],
    ['Cover', coverFor(pub)?.url, coverFor(draft)?.url],
    ['Stock no.', stock(pub), stock(draft)],
    ['Car', getVehicleTitle(pub), getVehicleTitle(draft)],
    ['Location', pub.location, draft.location],
    ['Variant', pub.variant, draft.variant],
    ['Status', pub.status, draft.status],
  ].filter(([,a,b]) => a !== b).map(([label]) => label).join(', ') || 'Vehicle details' : '';
  const snippet = `<div class="fb-car-details">
        <div class="fb-intro">
          <div class="fb-identity">
            <span class="fb-meta">Stock #${esc(stock(car))}${mileage ? ' · ' + esc(mileage) : ''}</span>
            <h2 tabindex="-1" id="studioVehicleTitle">${esc(getVehicleTitle(car))}</h2>
          </div>
          <strong class="fb-price">${esc(formatRm(car.priceRm ?? car.price))}</strong>
        </div>
        ${pub && changed ? `<div class="fb-compare" role="group" aria-label="Preview version"><button type="button" data-version="public" aria-pressed="${!showDraft}">Published</button><button type="button" data-version="draft" aria-pressed="${showDraft}">Draft edits</button></div>` : ''}
        ${showDraft && changes ? `<p class="fb-meta fb-difference">Changed: ${esc(changes)}</p>` : ''}
      </div>`;
  const controls = `<div class="fb-actions">
    <a class="fb-btn" href="${esc(editUrl)}">Website Admin ${icon('arrow')}</a>
    ${canToggle ? `<button type="button" id="studioToggleFacebookBtn" class="fb-btn ${hidden ? 'fb-primary' : 'fb-remove'}"
      data-fb-action="${hidden ? 'add':'remove'}" data-fb-car="${esc(row.id)}"${busy() ? ' disabled' : ''}>${
        state.togglingFacebookId === row.id ? 'Updating…' : hidden ? 'Add to Facebook' : 'Remove from Facebook'}</button>` : ''}
  </div>`;
  return `
    <button type="button" id="studioBack" class="fb-text fb-back">${icon('back')} All cars</button>
    <section class="fb-card fb-vehicle">
      ${snippet}
      ${photo(car, true)}
      <div class="fb-channel">
        <div class="fb-tags">${renderStatus(row)}<span class="fb-meta">Website: ${esc(row.website)}</span></div>
        ${!previewOnly ? `<a class="fb-text" href="${esc(tracking)}" target="_blank" rel="noopener">View car ${icon('arrow')}</a>` : ''}
      </div>
      ${note ? `<p class="fb-alert">${note}</p>` : ''}
      ${issues.length ? `<div class="fb-alert"><strong>Needs fixes</strong><ul>${issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul><a class="fb-text" href="${esc(editUrl)}">Fix in Website Admin ${icon('arrow')}</a></div>` : ''}
      ${active && !showDraft && !hidden && !live && state.publishedFeed && !issues.length ? '<p class="fb-alert">Eligible, but not in the published feed yet. Refresh to check again.</p>' : ''}
    </section>
    ${canAdvertise ? `<section class="fb-card fb-compose">
        <div class="fb-compose-head">
          <h3>Ad preview</h3>
          <select id="studioLangSelect" aria-label="Ad copy language">${options([
            ['en','English'],['zh','中文'],['ms','Bahasa Melayu'],['bi','English + 中文']
          ], state.lang)}</select>
        </div>
        <textarea id="studioAdCopyText" lang="${state.lang === 'bi' ? 'en' : state.lang}" class="fb-textarea" readonly aria-label="Facebook ad copy">${esc(adText)}</textarea>
        <div class="fb-actions fb-copy-actions">
          <button type="button" class="fb-btn fb-primary" id="studioCopyAdTextBtn">${icon('copy')} Copy ad text</button>
          <button type="button" class="fb-btn" id="studioCopyLinkBtn">${icon('link')} Copy link</button>
        </div>
        <div class="fb-campaign">
          <label for="studioCampaignSelect">Campaign</label>
          <select id="studioCampaignSelect" aria-label="Campaign preset">${options([
            ['fb_automotive_catalog','Catalog feed'],['new_arrival','New arrival'],
            ['retargeting','Retargeting'],['weekend_promo','Weekend promo']
          ], state.campaign)}</select>
        </div>
        <input id="studioTrackingUrlInput" class="fb-input" type="text" readonly value="${esc(tracking)}" aria-label="Facebook tracking link">
      </section>` : ''}
    <section class="fb-card fb-manage">
      <h3>Catalog visibility</h3>
      <p class="fb-meta">${!pub ? 'This car is not published.' :
        !active ? 'Only available or reserved cars can enter the feed.' :
        hidden ? 'Excluded from Facebook. Website visibility is separate.' :
        live ? 'In the catalog feed. Only Meta can confirm ad delivery.' :
        !state.publishedFeed ? 'Refresh to check the catalog.' : 'Website visibility is separate.'}</p>
      ${controls}
      ${warnings.length && active ? `<details><summary>Suggestions (${warnings.length})</summary><ul>${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
    </section>`;
}

function options(items, selected) {
  return items.map(([key, label]) => `<option value="${key}"${key === selected ? ' selected' : ''}>${label}</option>`).join('');
}

function fbSettings(doc) {
  return {facebookPixelId: String(doc.profile?.facebookPixelId || ''), facebookPageId: String(doc.profile?.facebookPageId || '')};
}

function renderSettingsView() {
  const current = fbSettings(state.publishedDoc);
  const {facebookPixelId:pixelId, facebookPageId:pageId} = state.edits || current;
  const ids = `Pixel: ${current.facebookPixelId || 'Off'} · Page: ${current.facebookPageId || 'Not set'}`;
  const feed = state.publishedFeed;
  return `
    ${header('Settings', 'Facebook Studio')}
    <div class="fb-settings-grid">
      <section class="fb-card fb-section">
        <h2>Pixel &amp; Page</h2>
        <form id="studioPixelForm">
          <label class="fb-field">Meta Pixel ID
            <input id="studioPixelInput" name="facebookPixelId" class="fb-input" type="text" inputmode="numeric" autocomplete="off" placeholder="Not connected" value="${esc(pixelId)}"${state.savingSettings?' disabled':''} aria-describedby="pixelHint">
          </label>
          <p id="pixelHint" class="fb-meta">8–24 digits. Leave blank to turn tracking off.</p>
          <label class="fb-field">Facebook Page ID or handle
            <input id="studioPageInput" name="facebookPageId" class="fb-input" type="text" autocomplete="off" placeholder="Page ID or handle" value="${esc(pageId)}"${state.savingSettings?' disabled':''}>
          </label>
          ${state.conflict ? `<div class="fb-alert" role="alert">Newer settings are available. Your entries are still here.<p>Published · ${esc(ids)}</p><button type="button" class="fb-text" id="studioUsePublished">Use published values</button></div>` : ''}
          ${state.settingsError ? `<p class="fb-alert" role="alert">${esc(state.settingsError)}</p>` : ''}
          <div class="fb-actions">
            <button type="submit" class="fb-btn fb-primary" id="studioSavePixelBtn"${busy() || state.stale || !state.edits ? ' disabled' : ''}>${state.savingSettings ? 'Publishing…' : 'Publish Facebook settings'}</button>
          </div>
        </form>
      </section>
      <section class="fb-card fb-section">
        <h2>Catalog feeds</h2>
        <p class="fb-meta">${feed ? `${feed.length} ${feed.length === 1 ? 'car' : 'cars'} in catalog feed` : 'Status unavailable'}</p>
        ${['CSV', 'JSON'].map(type => {
          const url = `${getLiveOrigin()}/api/facebook/catalog.${type.toLowerCase()}`;
          const id = type === 'CSV' ? 'studioCsvUrl' : 'studioJsonUrl';
          return `<label class="fb-field">${type} feed
              <input id="${id}" class="fb-input" type="text" readonly value="${esc(url)}">
            </label>
            <div class="fb-actions">
              <button type="button" class="fb-btn" data-copy-field="${id}" aria-label="Copy ${type} link">${icon('link')} Copy link</button>
              ${type === 'CSV' ? '<button type="button" class="fb-text" id="studioDownloadCsvBtn">Download CSV</button>' :
                `<a class="fb-text" href="${esc(url)}" target="_blank" rel="noopener">Open JSON ${icon('arrow')}</a>`}
            </div>`;
        }).join('')}
      </section>
      <details class="fb-card fb-backup"><summary>Private backup</summary>
        <p class="fb-meta">Includes unpublished website drafts. Keep this JSON file private.</p>
        <button type="button" class="fb-text" id="studioBackupBtn">Download private backup</button>
      </details>
    </div>`;
}

function busy() {
  return state.refreshing || state.savingSettings || !!state.togglingFacebookId;
}

const feedUrl = '/api/facebook/catalog.json';
const isNarrow = () => window.matchMedia('(max-width: 760px)').matches;
const currentRow = () => rowsForStudio().find(row => row.id === state.selectedId);

async function readSnapshots() {
  const init = {credentials:'same-origin', cache:'no-store'};
  const [owner, feed] = await Promise.all([
    fetch('/api/owner/content', init),
    fetch(feedUrl, init).then(r => r.ok ? r.json() : null).catch(() => null),
  ]);
  if (owner.status === 401) {
    if (!state.edits && !state.togglingFacebookId) {
      location.href = '/owner-login/';
      return false;
    }
    throw new Error('Session expired. Sign in again in another tab, then refresh.');
  }
  if (!owner.ok) throw new Error('Could not load inventory. Try again.');
  const data = await owner.json();
  if (!data || !('draft' in data || 'published' in data)) throw new Error('Could not verify the inventory.');
  const revision = Number(data.draft?.revision ?? data.published?.revision ?? 0);
  const empty = {vehicles:[], profile:{}, finance:{}, homepage:{}};
  const nextPublished = data.published?.document || empty;
  if (state.edits && revision !== state.revision && hasDraftDifference(fbSettings(state.publishedDoc), fbSettings(nextPublished))) {
    state.conflict = true;
  }
  state.doc = data.draft?.document || nextPublished;
  state.publishedDoc = nextPublished;
  state.revision = revision;
  state.publishedFeed = Array.isArray(feed?.items) && feed.items.every(item => item?.id || item?.vehicle_id) ? feed.items : null;
  state.stale = false;
  state.error = '';
  state.syncedAt = Date.now();
  return true;
}

async function sync(manual = false) {
  if (busy() || $('studioConfirm').open) return;
  state.refreshing = true;
  const refresh = $('studioRefresh');
  if (refresh) refresh.disabled = true;
  try {
    if (!await readSnapshots()) return;
    if (manual) showToast(state.publishedFeed ? 'Catalog refreshed' : 'Inventory refreshed. Feed unavailable.', !state.publishedFeed);
  } catch (err) {
    state.stale = true;
    state.publishedFeed = null;
    if (!state.syncedAt) state.error = 'Could not load Facebook Studio.';
    else showToast(err.message || 'Sync failed.', true);
  } finally {
    state.loading = state.refreshing = false;
    render();
  }
}

async function publish(scope, patch) {
  const res = await fetch('/api/owner/publish', {
    method:'POST', headers:{'Content-Type':'application/json'}, credentials:'same-origin',
    body:JSON.stringify({baseRevision:state.revision, scope, patch}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.draftOnly || !data.published) {
    if (res.status === 409) {
      state.stale = true;
      if (state.edits) state.conflict = true;
      await readSnapshots();
      throw new Error('A newer version was loaded. Review it before trying again.');
    }
    if (res.status === 401) throw new Error('Session expired. Sign in again, then refresh.');
    throw new Error(data.error || 'Publication was not confirmed. Refresh to check.');
  }
  state.stale = true;
  try {
    if (!await readSnapshots()) return false;
  } catch {
    state.publishedFeed = null;
    throw new Error('Saved, but sync failed. Refresh to verify.');
  }
  return true;
}

async function toggleFacebook(row) {
  if (!row?.active || busy() || state.stale || !state.publishedFeed) return;
  const removing = !row.hidden;
  const action = removing ? 'Remove from Facebook' : 'Add to Facebook';
  const number = stock(row.pub);
  const ok = await confirmChange(`${action}?`,
    `${getVehicleTitle(row.pub)} · Stock #${number}\nOnly the Facebook catalog changes. Website listing unchanged.`,
    removing ? 'Remove' : 'Add', removing);
  if (!ok || busy()) return;
  state.togglingFacebookId = row.id;
  render();
  try {
    if (!await publish({collection:'vehicles', id:row.id, fields:['facebookHidden']}, {facebookHidden:removing})) return;
    const updated = rowsForStudio().find(r => r.id === row.id);
    if (!state.publishedFeed || !updated?.pub || updated.hidden !== removing) {
      showToast(`Saved #${number}. Refresh to verify feed status.`, true);
    } else if (updated.live === removing) {
      showToast(removing ? `#${number} still appears in the feed. Refresh to verify.` :
        `#${number} enabled, but not in the feed yet. Check the listing.`, true);
    } else {
      showToast(`#${number} ${removing ? 'removed from' : 'added to'} the catalog feed`);
    }
  } catch (err) {
    showToast(err.message || 'Update failed. Refresh to check.', true);
  } finally {
    state.togglingFacebookId = null;
    render();
  }
}

async function saveSettings(event) {
  event.preventDefault();
  if (busy() || state.stale || !state.edits) return;
  const pixel = state.edits.facebookPixelId.trim();
  const page = state.edits.facebookPageId.trim();
  if (pixel && !/^\d{8,24}$/.test(pixel)) {
    $('studioPixelInput').focus();
    return showToast('Enter 8–24 digits for the Pixel ID.', true);
  }
  if (page && !/^[A-Za-z0-9._-]{3,64}$/.test(page)) {
    $('studioPageInput').focus();
    return showToast('Use 3–64 letters, numbers, dots, underscores or dashes.', true);
  }
  const patch = {facebookPixelId:pixel, facebookPageId:page};
  const ok = await confirmChange('Publish Facebook settings?',
    `Pixel: ${pixel || 'Off'}\nPage: ${page || 'Not set'}\nNo other drafts will be published.`, 'Publish');
  if (!ok || busy()) return;
  state.savingSettings = true;
  state.settingsError = '';
  render();
  try {
    if (!await publish({section:'facebookSettings'}, patch)) return;
    if (hasDraftDifference(patch, fbSettings(state.publishedDoc))) throw new Error('Published values differ. Review before retrying.');
    state.edits = null;
    state.conflict = false;
    showToast('Facebook settings published');
  } catch (err) {
    state.settingsError = err.message || 'Could not save. Your entries are still here.';
    showToast(state.settingsError, true);
  } finally {
    state.savingSettings = false;
    render();
  }
}

function download(data, type, name) {
  const url = URL.createObjectURL(new Blob([data], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindSettings() {
  const form = $('studioPixelForm');
  form.oninput = () => {
    const values = {facebookPixelId:$('studioPixelInput').value, facebookPageId:$('studioPageInput').value};
    state.edits = hasDraftDifference(values, fbSettings(state.publishedDoc)) ? values : null;
    $('studioSavePixelBtn').disabled = busy() || state.stale || !state.edits;
  };
  form.onsubmit = saveSettings;
  $('studioUsePublished')?.addEventListener('click', () => {
    state.edits = null; state.conflict = false; state.settingsError = '';
    render();
  });
  document.querySelectorAll('[data-copy-field]').forEach(btn => {
    btn.onclick = () => copyField($(btn.dataset.copyField), 'Feed link copied');
  });
  $('studioDownloadCsvBtn').onclick = async () => {
    try {
      const res = await fetch('/api/facebook/catalog.csv', {credentials:'same-origin', cache:'no-store'});
      if (!res.ok) throw new Error();
      download(await res.text(), 'text/csv;charset=utf-8', 'danny-facebook-catalog.csv');
    } catch { showToast('Could not download the catalog.', true); }
  };
  $('studioBackupBtn').onclick = async () => {
    if (await confirmChange('Download a private backup?', 'Includes unpublished website drafts. Do not share it with Meta.', 'Download')) {
      download(JSON.stringify(state.doc, null, 2), 'application/json', `danny-private-backup-${new Date().toISOString().slice(0,10)}.json`);
    }
  };
}

let listPosition = 0;
function openVehicle(id) {
  const narrow = isNarrow();
  if (narrow) {
    listPosition = window.scrollY;
    try { history.pushState({...history.state, studioCar:id}, ''); } catch {}
  }
  state.selectedId = id;
  state.detailsOpen = narrow;
  state.previewDraft = false;
  render();
  if (narrow) {
    window.scrollTo(0, 0);
    $('studioVehicleTitle')?.focus({preventScroll:true});
  } else {
    document.querySelector('.fb-car-row[aria-current=true]')?.focus({preventScroll:true});
    if ($('studioInspector').getBoundingClientRect().top < 0) $('studioInspector').scrollIntoView({block:'start'});
  }
}

function backToList() {
  state.detailsOpen = false;
  state.previewDraft = false;
  render();
  window.scrollTo(0, listPosition);
  document.querySelector('.fb-car-row[aria-current=true]')?.focus({preventScroll:true});
}

function bindInspector() {
  const back = $('studioBack');
  if (!back) return;
  back.onclick = () => {
    if (history.state?.studioCar) history.back();
    else backToList();
  };
  document.querySelectorAll('[data-version]').forEach(btn => {
    btn.onclick = () => {
      state.previewDraft = btn.dataset.version === 'draft';
      render();
      document.querySelector('.fb-compare [aria-pressed=true]')?.focus({preventScroll:true});
    };
  });
  $('studioToggleFacebookBtn')?.addEventListener('click', () => toggleFacebook(currentRow()));
  $('studioCampaignSelect')?.addEventListener('change', e => { state.campaign = e.target.value; render(); });
  $('studioLangSelect')?.addEventListener('change', e => { state.lang = e.target.value; render(); });
  $('studioCopyLinkBtn')?.addEventListener('click', () => copyField($('studioTrackingUrlInput'), 'Tracking link copied'));
  $('studioCopyAdTextBtn')?.addEventListener('click', () => copyField($('studioAdCopyText'), 'Ad text copied'));
}

function bindCatalog() {
  const input = $('studioSearchInput');
  input.oninput = e => {
    state.search = e.target.value;
    // Keep the actual input mounted. Replacing it breaks mobile keyboards and Chinese IME.
    const filtered = filterRows(rowsForStudio());
    const prev = state.selectedId;
    $('studioVehicleList').innerHTML = renderList(filtered);
    if (prev !== state.selectedId) {
      $('studioInspector').innerHTML = renderInspector(filtered.find(row => row.id === state.selectedId));
      bindInspector();
    }
    const reset = $('studioFilterReset');
    if (reset) reset.firstChild.textContent = `${filters.find(f => f[0] === state.filter)[1]} · ${filtered.length} `;
  };
  $('studioFilter').onchange = e => { state.filter = e.target.value; render(); };
  $('studioFilterReset')?.addEventListener('click', () => { state.filter = 'all'; render(); $('studioFilter').focus(); });
  $('studioVehicleList').onclick = e => {
    const btn = e.target.closest('[data-select-car]');
    if (btn) openVehicle(btn.dataset.selectCar);
    if (e.target.id === 'studioClearFilter') {
      state.search = ''; state.filter = 'all'; render(); $('studioSearchInput').focus();
    }
  };
  bindInspector();
}

function render() {
  const root = $('studioMain');
  const focused = document.activeElement;
  const focusId = root.contains(focused) ? focused.id : null;
  const selection = focusId && focused.tagName === 'INPUT' ? [focused.selectionStart, focused.selectionEnd] : null;
  const top = $('studioVehicleList')?.scrollTop || 0;
  document.querySelectorAll('[data-studio-tab]').forEach(btn => {
    const selected = btn.dataset.studioTab === state.view;
    btn.setAttribute('aria-selected', String(selected));
    btn.tabIndex = selected ? 0 : -1;
    if (selected) root.setAttribute('aria-labelledby', btn.id);
  });
  if (state.loading) {
    root.innerHTML = '<p class="fb-empty" role="status">Loading Facebook Studio…</p>';
    return;
  }
  if (state.error) {
    root.innerHTML = `<div class="fb-empty" role="alert">${esc(state.error)}<button class="fb-btn" id="studioRefresh">Try again</button></div>`;
  } else {
    root.innerHTML = state.view === 'settings' ? renderSettingsView() : renderAdsView();
    if (state.view === 'settings') bindSettings();
    else bindCatalog();
  }
  $('studioRefresh').onclick = () => sync(true);
  if ($('studioVehicleList')) $('studioVehicleList').scrollTop = top;
  if (focusId && $(focusId)) {
    $(focusId).focus({preventScroll:true});
    if (selection) try { $(focusId).setSelectionRange(...selection); } catch {}
  }
}

async function boot() {
  const theme = document.documentElement.classList.contains('theme-titanium') ? 'titanium' :
    document.documentElement.classList.contains('dark') ? 'obsidian' : 'porcelain';
  applyTheme(theme);
  try {
    const lang = localStorage.getItem('drs_v3_lang');
    if (['en','zh','ms'].includes(lang)) state.lang = lang;
  } catch {}
  const tabs = [...document.querySelectorAll('[data-studio-tab]')];
  tabs.forEach((btn, index) => {
    btn.onclick = () => {
      state.view = btn.dataset.studioTab;
      if (state.detailsOpen && history.state?.studioCar) history.replaceState({...history.state, studioCar:null}, '');
      state.detailsOpen = false;
      render();
      window.scrollTo(0,0);
    };
    btn.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const target = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : tabs[(index + 1) % tabs.length];
      target.focus();
      target.click();
    };
  });
  $('studioMain').addEventListener('error', event => {
    if (event.target.tagName === 'IMG') event.target.parentElement.textContent = 'Photo unavailable';
  }, true);
  window.addEventListener('popstate', () => {
    if (history.state?.studioCar && isNarrow()) {
      state.selectedId = history.state.studioCar;
      state.detailsOpen = true;
      render();
    } else if (state.detailsOpen) backToList();
  });
  window.addEventListener('storage', e => {
    if (e.key === THEME_KEY && THEMES.includes(e.newValue)) applyTheme(e.newValue);
  });
  window.addEventListener('beforeunload', event => {
    if (state.edits) { event.preventDefault(); event.returnValue = ''; }
  });
  const resume = () => {
    if (!document.hidden && !state.loading && !state.edits && !busy() && Date.now() - state.syncedAt > 1500) sync();
  };
  window.addEventListener('pageshow', e => { if (e.persisted) resume(); });
  document.addEventListener('visibilitychange', resume);
  await sync();
}

if (typeof document !== 'undefined' && $('studioMain')) boot();

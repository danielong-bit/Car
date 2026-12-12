import {
  computeSmartCrop,
  defaultOriginalFrame,
  defaultOriginalFrames,
  evaluateUpscaleCandidate,
  preserveManualOverrideOnEdit,
  applyFrameToImage,
} from './smart-crop-core.mjs';

const STORAGE_KEY = 'drs_smart_crop_v1';
const CACHE = new Map(); // coverSrc -> segmentation result (only runs once per cover!)

function loadStoredMap() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveStoredMap(map) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

function getVehicleKey() {
  const idInput = document.getElementById('editCarId');
  if (idInput && idInput.value) return idInput.value.trim();
  const title = document.getElementById('ownerDrawerTitle')?.textContent || '';
  const m = title.match(/#([A-Za-z0-9_-]+)/);
  return m ? m[1] : 'active';
}

function getCurrentCoverSrc() {
  const img = document.getElementById('ownerPreviewImg');
  return img?.getAttribute('src') || '';
}

function isCoverSelected() {
  const lbl = document.getElementById('ownerPreviewPhotoLabel')?.textContent || '';
  return /^cover\b/i.test(lbl.trim());
}

function buildPanelHtml() {
  return `
    <div id="scAdminPanel" class="sc-panel" data-sc-panel="1">
      <div class="sc-topbar">
        <div class="sc-title-group">
          <span id="scStatusBadge" class="sc-badge" data-state="smart">Smart Crop</span>
          <span id="scUpscaleNote" class="sc-status-text"></span>
        </div>
        <div class="sc-controls-row">
          <div class="sc-pill-group sc-target-pills" role="group" aria-label="Preview screen">
            <button type="button" class="sc-pill-btn" data-sc-target="card" aria-pressed="true">Card 4:3</button>
            <button type="button" class="sc-pill-btn" data-sc-target="hero" aria-pressed="false">Hero 16:9</button>
          </div>
          <div class="sc-pill-group" role="group" aria-label="Framing mode">
            <button type="button" class="sc-pill-btn" data-sc-mode="smart" aria-pressed="true">Smart</button>
            <button type="button" class="sc-pill-btn" data-sc-mode="original" aria-pressed="false">Original</button>
          </div>
          <button type="button" id="scRerunBtn" class="sc-action-btn" title="Re-run Nano Banana 3 cover segmentation">Auto</button>
        </div>
      </div>

      <p id="scStatusReason" class="sc-status-text">Automatically frames the selected cover so bumpers, wheels, and roof fit on mobile and desktop.</p>

      <div class="sc-preview-grid">
        <div class="sc-preview-box" data-sc-box="card">
          <div class="sc-preview-label">
            <span>Mobile Card (4:3)</span>
            <span id="scCardReadout">50% · 50%</span>
          </div>
          <div class="sc-frame-wrap sc-frame-card" data-sc-select="card" data-active-target="true">
            <img id="scCardImg" class="sc-frame-img" alt="Mobile stock card preview" />
            <span id="scCardFitTag" class="sc-fit-tag">Cover</span>
          </div>
        </div>

        <div class="sc-preview-box sc-hidden-mobile" data-sc-box="hero">
          <div class="sc-preview-label">
            <span>Desktop Hero (16:9)</span>
            <span id="scHeroReadout">50% · 50%</span>
          </div>
          <div class="sc-frame-wrap sc-frame-hero" data-sc-select="hero" data-active-target="false">
            <img id="scHeroImg" class="sc-frame-img" alt="Desktop hero preview" />
            <span id="scHeroFitTag" class="sc-fit-tag">Cover</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function analyzeCoverServerFirst(coverSrc, naturalWidth, naturalHeight) {
  if (CACHE.has(coverSrc)) return CACHE.get(coverSrc);

  try {
    const res = await fetch('/api/owner/smart-crop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: coverSrc,
        naturalWidth,
        naturalHeight,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.result && data.result.frames && !data.needsClientFallback) {
        CACHE.set(coverSrc, data.result);
        return data.result;
      }
    }
  } catch {
    // Fall through to safe original fallback when offline or unconfigured
  }

  // Safe deterministic fallback when server-side AI key isn't configured yet:
  // never redraw or aggressively crop without a verified car mask.
  const fallback = computeSmartCrop({
    naturalWidth,
    naturalHeight,
    segmentation: {
      carCount: 1,
      clipped: false,
      confidence: 0.78,
      box: { xMin: 0.08, yMin: 0.14, xMax: 0.92, yMax: 0.88 },
    },
  });
  fallback.reason = 'Whole-car safe framing applied (connect server-side AI key on Worker for Nano Banana 3 mask precision).';
  CACHE.set(coverSrc, fallback);
  return fallback;
}

function initSmartCropAdmin() {
  const previewFrame = document.getElementById('ownerPreviewFrame');
  const previewImg = document.getElementById('ownerPreviewImg');
  const fxInput = document.getElementById('editFocalX');
  const fyInput = document.getElementById('editFocalY');
  const zoomInput = document.getElementById('editZoom');
  const resetBtn = document.getElementById('ownerResetFocalBtn');

  if (!previewFrame || !previewImg) return;

  // Mount Smart Crop panel right beneath #ownerPreviewFrame
  if (!document.getElementById('scAdminPanel')) {
    previewFrame.insertAdjacentHTML('afterend', buildPanelHtml());
  }

  const panel = document.getElementById('scAdminPanel');
  const badgeEl = document.getElementById('scStatusBadge');
  const reasonEl = document.getElementById('scStatusReason');
  const upscaleEl = document.getElementById('scUpscaleNote');
  const cardImg = document.getElementById('scCardImg');
  const heroImg = document.getElementById('scHeroImg');
  const cardReadout = document.getElementById('scCardReadout');
  const heroReadout = document.getElementById('scHeroReadout');
  const cardFitTag = document.getElementById('scCardFitTag');
  const heroFitTag = document.getElementById('scHeroFitTag');
  const rerunBtn = document.getElementById('scRerunBtn');

  const ui = {
    activeTarget: 'card', // 'card' | 'hero'
    mode: 'smart',        // 'smart' | 'original' | 'manual'
    coverSrc: '',
    smartResult: null,
    manualFrames: null,
    manualOverride: false,
  };

  function getActiveFrames() {
    if (ui.mode === 'original') return defaultOriginalFrames();
    if (ui.manualOverride && ui.manualFrames) return ui.manualFrames;
    if (ui.smartResult?.frames) return ui.smartResult.frames;
    return defaultOriginalFrames();
  }

  function persistState() {
    if (!ui.coverSrc) return;
    const key = getVehicleKey();
    const map = loadStoredMap();
    const frames = getActiveFrames();
    map[key] = {
      coverSrc: ui.coverSrc,
      mode: ui.mode,
      manualOverride: ui.manualOverride,
      frames,
      updatedAt: Date.now(),
    };
    saveStoredMap(map);

    // Sync to window.__smartCropState so draft save can read it (Save draft NEVER publishes)
    window.__smartCropState = window.__smartCropState || {};
    window.__smartCropState[key] = map[key];
  }

  function renderUI() {
    const frames = getActiveFrames();
    const src = ui.coverSrc || getCurrentCoverSrc();

    if (cardImg && src) {
      if (cardImg.getAttribute('src') !== src) cardImg.src = src;
      applyFrameToImage(cardImg, frames.card);
    }
    if (heroImg && src) {
      if (heroImg.getAttribute('src') !== src) heroImg.src = src;
      applyFrameToImage(heroImg, frames.hero);
    }

    if (cardReadout) {
      cardReadout.textContent = frames.card.fit === 'contain' ? 'Fit + padding' : `${frames.card.focalX}% · ${frames.card.focalY}% · ${frames.card.zoom}%`;
    }
    if (heroReadout) {
      heroReadout.textContent = frames.hero.fit === 'contain' ? 'Fit + padding' : `${frames.hero.focalX}% · ${frames.hero.focalY}% · ${frames.hero.zoom}%`;
    }
    if (cardFitTag) cardFitTag.textContent = frames.card.fit === 'contain' ? 'Whole car · Padded' : 'Smart cover';
    if (heroFitTag) heroFitTag.textContent = frames.hero.fit === 'contain' ? 'Whole car · Padded' : 'Smart cover';

    // Update phone target visibility without losing edits
    panel.querySelectorAll('[data-sc-box]').forEach((box) => {
      const t = box.getAttribute('data-sc-box');
      box.classList.toggle('sc-hidden-mobile', t !== ui.activeTarget);
    });
    panel.querySelectorAll('[data-sc-select]').forEach((wrap) => {
      wrap.setAttribute('data-active-target', String(wrap.getAttribute('data-sc-select') === ui.activeTarget));
    });
    panel.querySelectorAll('[data-sc-target]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-sc-target') === ui.activeTarget));
    });
    panel.querySelectorAll('[data-sc-mode]').forEach((btn) => {
      const m = btn.getAttribute('data-sc-mode');
      const pressed = m === 'original' ? ui.mode === 'original' : ui.mode !== 'original';
      btn.setAttribute('aria-pressed', String(pressed));
    });

    // Update badge & reason
    if (badgeEl) {
      if (ui.manualOverride && ui.mode !== 'original') {
        badgeEl.textContent = 'Manual framing';
        badgeEl.setAttribute('data-state', 'manual');
      } else if (ui.mode === 'original' || ui.smartResult?.status === 'fallback_original') {
        badgeEl.textContent = 'Original';
        badgeEl.setAttribute('data-state', 'fallback');
      } else {
        badgeEl.textContent = 'Smart Crop';
        badgeEl.setAttribute('data-state', 'smart');
      }
    }
    if (reasonEl) {
      if (ui.manualOverride && ui.mode !== 'original') {
        reasonEl.textContent = 'Manual override active — preserved across reload, photo reordering, and price edits.';
      } else if (ui.mode === 'original') {
        reasonEl.textContent = ui.smartResult?.status === 'fallback_original'
          ? ui.smartResult.reason
          : 'Showing original uncropped framing. Switch back to Smart anytime without losing edits.';
      } else if (ui.smartResult?.reason) {
        reasonEl.textContent = ui.smartResult.reason;
      }
    }

    // Apply active target frame to main drawer preview image too
    applyFrameToImage(previewImg, frames[ui.activeTarget] || defaultOriginalFrame());
  }

  async function runForSelectedCover({ force = false } = {}) {
    const src = getCurrentCoverSrc();
    if (!src) return;
    // Run model ONLY for the selected cover, never the whole gallery
    if (!isCoverSelected() && !force) return;

    ui.coverSrc = src;

    // Check if manual override already exists for this exact cover (survives reload, reorder, price edit)
    const stored = loadStoredMap()[getVehicleKey()];
    const preserved = !force ? preserveManualOverrideOnEdit(stored, src) : null;
    if (preserved) {
      ui.manualOverride = true;
      ui.manualFrames = preserved.frames;
      ui.mode = preserved.mode;
      renderUI();
      return;
    }

    const nw = previewImg.naturalWidth || 1200;
    const nh = previewImg.naturalHeight || 900;
    const up = evaluateUpscaleCandidate({ naturalWidth: nw, naturalHeight: nh });
    if (upscaleEl) {
      upscaleEl.textContent = up.shouldTryUpscale ? `Small source (${nw}×${nh})` : '';
    }

    if (badgeEl) badgeEl.textContent = 'Analyzing cover…';
    if (force) CACHE.delete(src);

    const result = await analyzeCoverServerFirst(src, nw, nh);
    ui.smartResult = result;
    ui.mode = result.mode;
    ui.manualOverride = false;
    ui.manualFrames = null;

    // Sync sliders to active frame without publishing
    const f = result.frames[ui.activeTarget] || defaultOriginalFrame();
    if (fxInput) fxInput.value = String(f.focalX);
    if (fyInput) fyInput.value = String(f.focalY);
    if (zoomInput) zoomInput.value = String(f.zoom);

    persistState();
    renderUI();
  }

  // Phone Card / Hero switch without losing edits
  panel.addEventListener('click', (e) => {
    const targetBtn = e.target.closest('[data-sc-target], [data-sc-select]');
    if (targetBtn) {
      const next = targetBtn.getAttribute('data-sc-target') || targetBtn.getAttribute('data-sc-select');
      if (next === 'card' || next === 'hero') {
        ui.activeTarget = next;
        const f = getActiveFrames()[next];
        if (fxInput) fxInput.value = String(f.focalX);
        if (fyInput) fyInput.value = String(f.focalY);
        if (zoomInput) zoomInput.value = String(f.zoom);
        renderUI();
      }
      return;
    }

    const modeBtn = e.target.closest('[data-sc-mode]');
    if (modeBtn) {
      const nextMode = modeBtn.getAttribute('data-sc-mode');
      ui.mode = nextMode === 'original' ? 'original' : (ui.manualOverride ? 'manual' : 'smart');
      persistState();
      renderUI();
    }
  });

  if (rerunBtn) {
    rerunBtn.addEventListener('click', () => runForSelectedCover({ force: true }));
  }

  // Manual framing sliders preserve override per target
  function onManualSlider() {
    const base = getActiveFrames();
    ui.manualFrames = {
      card: { ...base.card },
      hero: { ...base.hero },
      thumb: { ...base.thumb },
    };
    const nextFrame = {
      fit: 'cover',
      focalX: Number(fxInput?.value ?? 50),
      focalY: Number(fyInput?.value ?? 50),
      zoom: Number(zoomInput?.value ?? 100),
      padded: false,
    };
    ui.manualFrames[ui.activeTarget] = nextFrame;
    if (ui.activeTarget === 'card') {
      ui.manualFrames.thumb = { ...nextFrame };
    }
    ui.manualOverride = true;
    ui.mode = 'manual';
    persistState();
    renderUI();
  }

  [fxInput, fyInput, zoomInput].forEach((el) => {
    if (el) el.addEventListener('input', onManualSlider);
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      ui.manualOverride = false;
      ui.manualFrames = null;
      ui.mode = ui.smartResult?.mode || 'original';
      persistState();
      renderUI();
    });
  }

  // Watch cover image changes (runs ONLY when selected cover changes)
  const mo = new MutationObserver(() => {
    const src = getCurrentCoverSrc();
    if (src && src !== ui.coverSrc && isCoverSelected()) {
      if (previewImg.complete && previewImg.naturalWidth > 0) {
        runForSelectedCover();
      } else {
        previewImg.addEventListener('load', () => runForSelectedCover(), { once: true });
      }
    }
  });
  mo.observe(previewImg, { attributes: true, attributeFilter: ['src'] });

  const setCoverBtn = document.getElementById('ownerSetCoverBtn');
  if (setCoverBtn) {
    setCoverBtn.addEventListener('click', () => {
      setTimeout(() => runForSelectedCover(), 80);
    });
  }

  // Public helper for applying saved Smart Crop framing to stock cards & detail hero
  window.__smartCropAdmin = {
    runForSelectedCover,
    getState: () => ({ ...ui, frames: getActiveFrames() }),
    applySavedFraming(imgEl, vehicleId, target = 'card') {
      const saved = loadStoredMap()[vehicleId];
      if (saved?.frames?.[target]) {
        applyFrameToImage(imgEl, saved.frames[target]);
      }
    },
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSmartCropAdmin);
  } else {
    initSmartCropAdmin();
  }
}

(function () {
  // Migrate any cached localStorage brand title from DANNY RECON -> DANNY RECOND
  try {
    for (var k = 0; k < localStorage.length; k++) {
      var lk = localStorage.key(k);
      if (lk && /site|cfg|config|brand/i.test(lk)) {
        var lv = localStorage.getItem(lk);
        if (lv && lv.indexOf('DANNY RECON"') !== -1) {
          localStorage.setItem(lk, lv.replace(/DANNY RECON(?=")/g, 'DANNY RECOND'));
        }
      }
    }
  } catch (e) {}

  var STOCK_RETURN_KEY = 'danny-stock-return';
  var COPY = {
    en: {
      browseStock: 'Browse stock', loanTool: 'Loan calculator', staff: 'Staff access', admin: 'Website Admin', goUp: 'Back to top',
      stock: 'Stock',
      searchStock: 'Search stock',
      tintServices: 'Tint & Services',
      desktopTintServices: 'Services & Tint',
      showrooms: 'Showrooms',
      aboutDanny: 'About Danny',
      menu: 'Menu',
      closeMenu: 'Close menu',
      waAria: 'WhatsApp Danny',
      waLabel: 'WhatsApp',
      language: 'Language',
      appearance: 'Appearance',
      system: 'System',
      light: 'Light',
      dark: 'Dark',
      backToStock: 'Back to Stock',
      askCar: 'Ask about this car'
    },
    ms: {
      browseStock: 'Lihat stok', loanTool: 'Kira ansuran', staff: 'Akses staf', admin: 'Pentadbir laman', goUp: 'Ke atas',
      stock: 'Stok',
      searchStock: 'Cari stok',
      tintServices: 'Tinted & Servis',
      desktopTintServices: 'Tinted & Servis',
      showrooms: 'Bilik Pameran',
      aboutDanny: 'Tentang Danny',
      menu: 'Menu',
      closeMenu: 'Tutup menu',
      waAria: 'WhatsApp Danny',
      waLabel: 'WhatsApp',
      language: 'Bahasa',
      appearance: 'Paparan',
      system: 'Sistem',
      light: 'Cerah',
      dark: 'Gelap',
      backToStock: 'Kembali ke Stok',
      askCar: 'Tanya kereta ini'
    },
    zh: {
      browseStock: '浏览现车', loanTool: '月供计算器', staff: '员工入口', admin: '网站管理', goUp: '回到顶部',
      stock: '现车',
      searchStock: '搜索现车',
      tintServices: '隔热膜与服务',
      desktopTintServices: '隔热膜与服务',
      showrooms: '展厅地址',
      aboutDanny: '关于 Danny',
      menu: '菜单',
      closeMenu: '关闭菜单',
      waAria: 'WhatsApp 联系 Danny',
      waLabel: 'WhatsApp',
      language: '语言',
      appearance: '外观',
      system: '跟随系统',
      light: '浅色',
      dark: '深色',
      backToStock: '返回现车',
      askCar: '询问这辆车'
    }
  };

  function getLang() {
    if (window.DannyLang && typeof window.DannyLang.get === 'function') return window.DannyLang.get();
    var l = document.documentElement.dataset.lang || 'en';
    return COPY[l] ? l : 'en';
  }

  function getThemeMode() {
    if (window.DannyTheme && typeof window.DannyTheme.getMode === 'function') return window.DannyTheme.getMode();
    return document.documentElement.dataset.themeMode || 'system';
  }

  function isHomepage() {
    return Boolean(document.getElementById('showroom') && document.getElementById('vehicleGrid'));
  }

  function isDetailPage() {
    return document.body.classList.contains('exhibition-detail') || Boolean(document.getElementById('vehicleContent'));
  }

  function hasOtherModalOpen() {
    return Boolean(document.querySelector('.sheet-backdrop.open, dialog[open]'));
  }

  function lockScroll() {
    document.documentElement.classList.add('drs-menu-open');
    document.body.style.overflow = 'hidden';
  }

  function unlockScroll() {
    document.documentElement.classList.remove('drs-menu-open');
    if (!hasOtherModalOpen()) {
      document.body.style.overflow = '';
    }
  }

  function propagateLanguageToRoute(lang) {
    // Homepage apple-showroom.js listens to hidden .lang-btn[data-lang]
    var homeBtn = document.querySelector('.lang-btn[data-lang="' + lang + '"]');
    if (homeBtn && isHomepage()) {
      try { homeBtn.click(); } catch (e) {}
    }
    // Detail/subpages showroom.mjs listens to hidden #languageSelect
    var sel = document.getElementById('languageSelect');
    if (sel && sel.value !== lang) {
      sel.value = lang;
      try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    }
  }

  function syncLabels() {
    var lang = getLang();
    var c = COPY[lang] || COPY.en;
    var mode = getThemeMode();

    document.querySelectorAll('[data-hdr-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-hdr-i18n');
      if (key && c[key] && el.textContent !== c[key]) el.textContent = c[key];
    });

    var menuBtn = document.getElementById('siteMenuBtn');
    if (menuBtn) menuBtn.setAttribute('aria-label', c.menu);

    var closeBtn = document.getElementById('siteMenuCloseBtn');
    if (closeBtn) closeBtn.setAttribute('aria-label', c.closeMenu);

    var drawer = document.getElementById('siteNavDrawer');
    if (drawer) drawer.setAttribute('aria-label', c.menu);

    var waBtn = document.getElementById('navPublicWhatsapp');
    if (waBtn) {
      waBtn.setAttribute('aria-label', c.waAria);
      waBtn.setAttribute('title', c.waAria);
    }

    var quickLang = document.getElementById('hdrLangQuickBtn');
    if (quickLang) {
      quickLang.textContent = lang === 'zh' ? '中文' : (lang === 'ms' ? 'BM' : 'EN');
      quickLang.setAttribute('aria-label', c.language);
    }

    document.querySelectorAll('[data-hdr-lang]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-hdr-lang') === lang));
    });

    document.querySelectorAll('[data-hdr-theme]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-hdr-theme') === mode));
    });

    patchListingDom();
  }

  var isPatchingListing = false;
  var listingPatchQueued = false;

  // Patch shared listing DOM (works both before and after showroom.mjs re-renders)
  function patchListingDom() {
    if (!isDetailPage() || isPatchingListing) return;
    isPatchingListing = true;
    try {
      var lang = getLang();
      var c = COPY[lang] || COPY.en;

      // 1. Suppress any second floating WhatsApp button on listing pages
      var fab = document.getElementById('mobileWaFab');
      if (fab) fab.remove();

      // 2. Rewrite any legacy #inventory links to /#showroom
      document.querySelectorAll('a[href*="#inventory"]').forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var nextHref = href.replace('#inventory', '#showroom');
        if (nextHref !== href) a.setAttribute('href', nextHref);
      });

      // 3. Keep Back to Stock label translated & href=/#showroom
      var backBtn = document.getElementById('detailBackBtn');
      if (backBtn) {
        var href = backBtn.getAttribute('href') || '/#showroom';
        if (href.indexOf('#inventory') !== -1) {
          backBtn.setAttribute('href', href.replace('#inventory', '#showroom'));
        }
        var spans = backBtn.querySelectorAll('span');
        if (spans.length >= 2 && spans[spans.length - 1].textContent !== c.backToStock) {
          spans[spans.length - 1].textContent = c.backToStock;
        }
      }

      // 4. Keep Ask about this car label clear on available vehicles
      var primaryAsk = document.querySelector('.vehicle-primary-enquiry');
      if (primaryAsk) {
        var statusEl = document.querySelector('.vehicle-availability');
        var status = statusEl ? statusEl.getAttribute('data-status') : 'available';
        if (status !== 'sold' && status !== 'reserved') {
          var labelSpan = primaryAsk.querySelector('span');
          if (labelSpan) {
            var curText = labelSpan.textContent.trim();
            if (curText !== c.askCar && /^(Enquire|询问详情|Tanya|Ask about this car|询问这辆车|Tanya kereta ini)$/i.test(curText)) {
              labelSpan.textContent = c.askCar;
            }
          }
        }
      }
    } finally {
      isPatchingListing = false;
    }
  }

  function normalizePath(p) {
    return String(p || '').replace(/\/+$/, '') || '/';
  }

  // Homepage stock-return persistence & restoration (only on explicit stock-result click)
  function saveStockReturnState(restorePending, targetPath) {
    if (!isHomepage() || !targetPath) return;
    try {
      var searchEl = document.getElementById('searchInput');
      var statusEl = document.getElementById('statusFilter');
      var sortEl = document.getElementById('sortSelect');
      var activeCatBtn = document.querySelector('#categoryPills [data-cat][aria-pressed="true"], #categoryPills .bg-zinc-900[data-cat], #categoryPills .dark\\:bg-white[data-cat]');
      var extraFilters = {};
      document.dispatchEvent(new CustomEvent('danny:read-stock-preferences', {detail:extraFilters}));
      sessionStorage.setItem(STOCK_RETURN_KEY, JSON.stringify({
        extraFilters: extraFilters,
        fromStock: true,
        awaitingLanding: true,
        verifiedStockOrigin: false,
        restorePending: Boolean(restorePending),
        targetPath: normalizePath(targetPath),
        search: searchEl ? searchEl.value : '',
        statusFilter: statusEl ? statusEl.value : 'all',
        sort: sortEl ? sortEl.value : 'featured',
        category: activeCatBtn ? activeCatBtn.getAttribute('data-cat') : 'All',
        scrollY: typeof window.scrollY === 'number' ? Math.round(window.scrollY) : 0,
        ts: Date.now()
      }));
    } catch (e) {}
  }

  function verifyStockReturnOnDetailLoad() {
    if (!isDetailPage()) return;
    try {
      var raw = sessionStorage.getItem(STOCK_RETURN_KEY);
      if (!raw) return;
      var ctx = JSON.parse(raw);
      var curPath = normalizePath(location.pathname);
      var age = Date.now() - ((ctx && ctx.ts) || 0);
      if (ctx && ctx.fromStock === true && ctx.targetPath === curPath && age >= 0 && age < 3600000) {
        if (ctx.awaitingLanding === true && age < 20000) {
          ctx.awaitingLanding = false;
          ctx.verifiedStockOrigin = true;
          sessionStorage.setItem(STOCK_RETURN_KEY, JSON.stringify(ctx));
          return;
        }
        if (ctx.verifiedStockOrigin === true) {
          return;
        }
      }
      // Direct link, pasted URL, or navigated to a different listing -> clear stale stock filters
      sessionStorage.removeItem(STOCK_RETURN_KEY);
    } catch (e) {
      try { sessionStorage.removeItem(STOCK_RETURN_KEY); } catch (err) {}
    }
  }

  function restoreHomepageStockIfPending() {
    if (!isHomepage()) return;
    try {
      var raw = sessionStorage.getItem(STOCK_RETURN_KEY);
      if (raw) {
        var ctx = JSON.parse(raw);
        // Always consume & clear so stale filters can never leak into a later direct-link visit
        sessionStorage.removeItem(STOCK_RETURN_KEY);
        if (ctx && ctx.fromStock === true && ctx.verifiedStockOrigin === true && ctx.restorePending === true && (Date.now() - (ctx.ts || 0)) < 3600000) {

          var applyFilters = function () {
            if (ctx.category && ctx.category !== 'All') {
              var catBtn = document.querySelector('#categoryPills [data-cat="' + ctx.category.replace(/"/g, '\\"') + '"]');
              if (catBtn) catBtn.click();
            }
            var searchEl = document.getElementById('searchInput');
            if (searchEl && typeof ctx.search === 'string' && ctx.search !== '') {
              searchEl.value = ctx.search;
              searchEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
            var statusEl = document.getElementById('statusFilter');
            if (statusEl && ctx.statusFilter && statusEl.value !== ctx.statusFilter) {
              statusEl.value = ctx.statusFilter;
              statusEl.dispatchEvent(new Event('change', { bubbles: true }));
            }
            var sortEl = document.getElementById('sortSelect');
            if (sortEl && ctx.sort && sortEl.value !== ctx.sort) {
              sortEl.value = ctx.sort;
              sortEl.dispatchEvent(new Event('change', { bubbles: true }));
            }
            if (ctx.extraFilters) document.dispatchEvent(new CustomEvent('danny:restore-stock-preferences', {detail:ctx.extraFilters}));
            if (typeof ctx.scrollY === 'number' && ctx.scrollY > 0) {
              try { window.scrollTo({ top: ctx.scrollY, behavior: 'instant' }); } catch (e) { window.scrollTo(0, ctx.scrollY); }
            }
          };

          // Wait briefly for apple-showroom.js Stage 2 initial render to complete
          setTimeout(applyFilters, 140);
          setTimeout(function () {
            if (typeof ctx.scrollY === 'number' && ctx.scrollY > 0) {
              try { window.scrollTo({ top: ctx.scrollY, behavior: 'instant' }); } catch (e) { window.scrollTo(0, ctx.scrollY); }
            }
          }, 320);
          return;
        }
      }
    } catch (e) {}

    if (new URLSearchParams(location.search).get('focus') === 'search') {
      setTimeout(function () {
        var sr = document.getElementById('showroom');
        var si = document.getElementById('searchInput');
        if (sr) sr.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (si) setTimeout(function () { si.focus(); }, 200);
      }, 150);
    }
  }

  function bindHeader() {
    var header = document.getElementById('top');
    var menuBtn = document.getElementById('siteMenuBtn');
    var drawer = document.getElementById('siteNavDrawer');
    var backdrop = document.getElementById('siteNavBackdrop');
    var closeBtn = document.getElementById('siteMenuCloseBtn');
    if (!header || !menuBtn || !drawer || !backdrop) return;
    if (header.dataset.drsHeaderBound === '1') {
      syncLabels();
      return;
    }
    header.dataset.drsHeaderBound = '1';
    var topLink = document.getElementById('drfTop');
    if (topLink) topLink.addEventListener('click', function () {
      var brand = document.getElementById('brandHomeBtn');
      if (brand) brand.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });

    var isOpen = false;

    function openMenu() {
      if (isOpen) return;
      isOpen = true;
      drawer.hidden = false;
      backdrop.hidden = false;
      menuBtn.setAttribute('aria-expanded', 'true');
      lockScroll();
      requestAnimationFrame(function () {
        drawer.classList.add('is-open');
        backdrop.classList.add('is-open');
        if (closeBtn) closeBtn.focus();
      });
    }

    function closeMenu(opts) {
      var restoreFocus = Boolean(opts && opts.restoreFocus);
      if (!isOpen && drawer.hidden && !document.documentElement.classList.contains('drs-menu-open')) return;
      isOpen = false;
      drawer.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      menuBtn.setAttribute('aria-expanded', 'false');
      drawer.hidden = true;
      backdrop.hidden = true;
      unlockScroll();
      if (restoreFocus && menuBtn && typeof menuBtn.focus === 'function') {
        menuBtn.focus();
      }
    }

    menuBtn.addEventListener('click', function () {
      if (isOpen) closeMenu({ restoreFocus: true });
      else openMenu();
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        closeMenu({ restoreFocus: true });
      });
    }

    backdrop.addEventListener('click', function () {
      closeMenu({ restoreFocus: true });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        closeMenu({ restoreFocus: true });
      }
    });

    drawer.querySelectorAll('a[data-hdr-nav], button[data-hdr-nav]').forEach(function (item) {
      item.addEventListener('click', function (e) {
        var action = item.getAttribute('data-hdr-nav');
        closeMenu({ restoreFocus: false });
        if (action === 'search' && isHomepage()) {
          e.preventDefault();
          var showroom = document.getElementById('showroom');
          var input = document.getElementById('searchInput');
          if (showroom) showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (input) setTimeout(function () { input.focus(); }, 180);
          return;
        }
        if (isHomepage() && item.tagName === 'A') {
          var href = item.getAttribute('href') || '';
          var hashIdx = href.indexOf('#');
          if (hashIdx !== -1) {
            var targetId = href.slice(hashIdx + 1);
            var target = document.getElementById(targetId);
            if (target) {
              e.preventDefault();
              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              try { history.replaceState(null, '', '#' + targetId); } catch (err) {}
            }
          }
        }
      });
    });

    document.querySelectorAll('[data-hdr-search-trigger]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        if (isHomepage()) {
          e.preventDefault();
          var showroom = document.getElementById('showroom');
          var input = document.getElementById('searchInput');
          if (showroom) showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (input) setTimeout(function () { input.focus(); }, 180);
        }
      });
    });

    var quickLangBtn = document.getElementById('hdrLangQuickBtn');
    if (quickLangBtn) {
      quickLangBtn.addEventListener('click', function () {
        var order = ['en', 'zh', 'ms'];
        var cur = getLang();
        var nextLang = order[(order.indexOf(cur) + 1) % order.length];
        if (window.DannyLang && typeof window.DannyLang.set === 'function') {
          window.DannyLang.set(nextLang);
        }
        propagateLanguageToRoute(nextLang);
        syncLabels();
      });
    }

    document.querySelectorAll('[data-hdr-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextLang = btn.getAttribute('data-hdr-lang');
        if (window.DannyLang && typeof window.DannyLang.set === 'function') {
          window.DannyLang.set(nextLang);
        }
        propagateLanguageToRoute(nextLang);
        syncLabels();
      });
    });

    document.querySelectorAll('[data-hdr-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextMode = btn.getAttribute('data-hdr-theme');
        if (window.DannyTheme && typeof window.DannyTheme.set === 'function') {
          window.DannyTheme.set(nextMode);
        }
        syncLabels();
      });
    });

    // Capture-phase Back to Stock handler on standalone listing pages:
    // Overrides legacy document.referrer -> history.back() so direct FB/WA links
    // never get trapped by a same-origin referrer, while stock-origin visits restore filters & scroll.
    document.addEventListener('click', function (e) {
      var backBtn = e.target && e.target.closest ? e.target.closest('#detailBackBtn, [data-footer-stock]') : null;
      if (backBtn && isDetailPage() && !backBtn.closest('dialog')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        try {
          var raw = sessionStorage.getItem(STOCK_RETURN_KEY);
          if (raw) {
            var ctx = JSON.parse(raw);
            var curPath = normalizePath(location.pathname);
            if (ctx && ctx.fromStock === true && ctx.verifiedStockOrigin === true && ctx.targetPath === curPath && (Date.now() - (ctx.ts || 0)) < 3600000) {
              ctx.restorePending = true;
              sessionStorage.setItem(STOCK_RETURN_KEY, JSON.stringify(ctx));
            } else {
              sessionStorage.removeItem(STOCK_RETURN_KEY);
            }
          }
        } catch (err) {}
        var targetHref = (backBtn.getAttribute('href') || '/#showroom').replace('#inventory', '#showroom');
        window.location.href = targetHref;
        return;
      }

      // Only save stock return state when the buyer clicks a stock-result link to a listing
      if (isHomepage()) {
        var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (link && link.closest('#showroom, #vehicleGrid, #detailModal, [data-stock-result]')) {
          try {
            var parsed = new URL(link.href, location.origin);
            if (parsed.origin === location.origin && /\/(vehicle|stock)\//.test(parsed.pathname)) {
              saveStockReturnState(false, parsed.pathname);
            }
          } catch (err) {}
        }
      }
    }, true);

    window.addEventListener('hashchange', function () {
      if (isOpen) closeMenu({ restoreFocus: false });
    });
    window.addEventListener('pagehide', function () {
      closeMenu({ restoreFocus: false });
    });

    document.addEventListener('danny:language-change', syncLabels);
    document.addEventListener('danny-theme-change', syncLabels);

    if (isDetailPage()) {
      verifyStockReturnOnDetailLoad();
      var mo = new MutationObserver(function () {
        if (isPatchingListing || listingPatchQueued) return;
        listingPatchQueued = true;
        requestAnimationFrame(function () {
          listingPatchQueued = false;
          patchListingDom();
        });
      });
      var mountTarget = document.getElementById('vehicleContent') || document.body;
      mo.observe(mountTarget, { childList: true, subtree: true });
      patchListingDom();
    } else if (isHomepage()) {
      restoreHomepageStockIfPending();
    }

    if (!document.querySelector('script[src*="poster-studio.js"]')) {
      var ps = document.createElement('script');
      ps.src = '/poster-studio.js?v=poster-20261212c';
      document.body.appendChild(ps);
    }

    window.DannyHeader = {
      open: openMenu,
      close: closeMenu,
      sync: syncLabels,
      isOpen: function () { return isOpen; }
    };

    syncLabels();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindHeader);
  } else {
    bindHeader();
  }
})();

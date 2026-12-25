const HEADER_VER = 'unified-20261226a';

export function buildUnifiedHeaderMarkup(isHome = false) {
  const prefix = isHome ? '' : '/';
  const searchHref = isHome ? '#showroom' : '/?focus=search#showroom';
  const adminBtn = isHome
    ? '<button id="ownerModeToggleBtn" type="button" class="drs-admin-btn hidden"><span id="ownerModeDot" style="width:7px;height:7px;border-radius:999px;background:#34d399;display:inline-block;"></span><span data-i18n="adminBtn">Admin</span></button>'
    : '';
  const compatShim = isHome
    ? '<div hidden aria-hidden="true"><button id="navQuickSearchBtn" type="button" tabindex="-1"></button><button id="mobileLangBtn" type="button" tabindex="-1">EN</button><button id="themeToggleBtn" type="button" tabindex="-1"><span id="themeIconMoon"></span><span id="themeIconSparkle"></span><span id="themeIconSun"></span></button><button type="button" class="lang-btn" data-lang="en" tabindex="-1">EN</button><button type="button" class="lang-btn" data-lang="zh" tabindex="-1">中文</button><button type="button" class="lang-btn" data-lang="ms" tabindex="-1">BM</button></div>'
    : '<div hidden aria-hidden="true"><select id="languageSelect" tabindex="-1"><option value="en">EN</option><option value="zh">中文</option><option value="ms">BM</option></select></div>';

  return `<header id="top" class="drs-header">
    <div class="drs-header-inner">
      <a id="brandHomeBtn" href="/" class="drs-brand" aria-label="Danny Recond Select">
        <img src="/assets/brand-symbol-white.png" alt="" aria-hidden="true" width="26" height="20" class="drs-brand-mark drs-brand-mark--dark" />
        <img src="/assets/brand-symbol-black.png" alt="" aria-hidden="true" width="26" height="20" class="drs-brand-mark drs-brand-mark--light" />
        <span class="drs-brand-text">
          <span id="siteBrandTitle" class="drs-brand-title">DANNY RECOND</span>
          <span id="siteBrandSub" class="drs-brand-sub">SELECT</span>
        </span>
      </a>
      <nav class="drs-desktop-nav" aria-label="Primary navigation">
        <a href="${prefix}#showroom" data-desktop-nav="stock" data-hdr-i18n="stock">Stock</a>
        <a href="${searchHref}" data-hdr-search-trigger="1" data-hdr-i18n="searchStock">Search stock</a>
        <a href="/services/" data-desktop-nav="tint" data-hdr-i18n="desktopTintServices">Services &amp; Tint</a>
        <a href="/tools/" data-desktop-nav="tools" data-hdr-i18n="loanTool">Loan calculator</a>
        <a href="${prefix}#location" data-desktop-nav="showrooms" data-hdr-i18n="showrooms">Showrooms</a>
        <a href="${prefix}#bento" data-desktop-nav="about" data-hdr-i18n="aboutDanny">About Danny</a>
      </nav>
      <div class="drs-actions">
        <a id="mobileStockLink" href="${prefix}#showroom" class="drs-mobile-stock" data-hdr-i18n="stock">Stock</a>
        <button id="hdrLangQuickBtn" type="button" class="drs-lang-pill" aria-label="Language">EN</button>
        <a id="navPublicWhatsapp" class="drs-wa-btn nav-contact" href="https://wa.me/60125686528" target="_blank" rel="noopener" aria-label="WhatsApp Danny">
          <img class="drs-wa-icon" src="/assets/icons/whatsapp-official.svg" width="22" height="22" alt="" aria-hidden="true" />
          <span class="drs-wa-label" data-hdr-i18n="waLabel">WhatsApp</span>
        </a>
        ${adminBtn}
        <button id="siteMenuBtn" type="button" class="drs-menu-btn" aria-label="Menu" aria-expanded="false" aria-controls="siteNavDrawer">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      </div>
    </div>
  </header>
  ${compatShim}
  <div id="siteNavBackdrop" class="drs-drawer-backdrop" hidden></div>
  <aside id="siteNavDrawer" class="drs-drawer" role="dialog" aria-modal="true" aria-label="Menu" hidden>
    <div>
      <div class="drs-drawer-head">
        <span class="drs-drawer-title" data-hdr-i18n="menu">Menu</span>
        <button id="siteMenuCloseBtn" type="button" class="drs-drawer-close" aria-label="Close menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <nav class="drs-drawer-nav" aria-label="Menu navigation">
        <a href="${searchHref}" class="drs-drawer-link" data-hdr-nav="search"><span data-hdr-i18n="searchStock">Search stock</span><svg class="drs-drawer-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></a>
        <a href="/services/" class="drs-drawer-link" data-hdr-nav="tint"><span data-hdr-i18n="tintServices">Tint &amp; Services</span><svg class="drs-drawer-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></a>
        <a href="/tools/" class="drs-drawer-link" data-hdr-nav="tools"><span data-hdr-i18n="loanTool">Loan calculator</span><svg class="drs-drawer-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></a>
        <a href="${prefix}#location" class="drs-drawer-link" data-hdr-nav="showrooms"><span data-hdr-i18n="showrooms">Showrooms</span><svg class="drs-drawer-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></a>
        <a href="${prefix}#bento" class="drs-drawer-link" data-hdr-nav="about"><span data-hdr-i18n="aboutDanny">About Danny</span><svg class="drs-drawer-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></a>
      </nav>
    </div>
    <div class="drs-drawer-prefs">
      <div class="drs-pref-group">
        <span class="drs-pref-label" data-hdr-i18n="language">Language</span>
        <div class="drs-seg-row" role="group" aria-label="Language">
          <button type="button" class="drs-seg-btn" data-hdr-lang="en" aria-pressed="true">English</button>
          <button type="button" class="drs-seg-btn" data-hdr-lang="ms" aria-pressed="false">Bahasa Melayu</button>
          <button type="button" class="drs-seg-btn" data-hdr-lang="zh" aria-pressed="false">中文</button>
        </div>
      </div>
      <div class="drs-pref-group drs-pref-group--appearance">
        <span class="drs-pref-label" data-hdr-i18n="appearance">Appearance</span>
        <div class="drs-seg-row" role="group" aria-label="Appearance">
          <button type="button" class="drs-seg-btn" data-hdr-theme="system" aria-pressed="true" data-hdr-i18n="system">System</button>
          <button type="button" class="drs-seg-btn" data-hdr-theme="light" aria-pressed="false" data-hdr-i18n="light">Light</button>
          <button type="button" class="drs-seg-btn" data-hdr-theme="dark" aria-pressed="false" data-hdr-i18n="dark">Dark</button>
        </div>
      </div>
    </div>
  </aside>`;
}

function buildBuyerFooter(templateName) {
  const home = templateName === 'index.html';
  const prefix = home ? '' : '/';
  const link = (href, key, label, extra = '') =>
    `<a href="${href}" ${extra}><span data-hdr-i18n="${key}">${label}</span></a>`;
  const staff = home
    ? '<button id="footerOwnerBtn" type="button" class="drf-owner-link"><span id="footerOwnerLabel" data-hdr-i18n="staff">Owner Dashboard</span><span aria-hidden="true">↗</span></button>'
    : '<a href="/#admin" class="drf-owner-link"><span data-hdr-i18n="staff">Owner Dashboard</span><span aria-hidden="true">↗</span></a>';
  return `<footer id="siteFooter" data-dr-footer class="drf-editorial">
    <div class="drf-xmas-lights" aria-hidden="true"></div>
    <div class="drf-wave-bg" aria-hidden="true"></div>
    <div class="drf-inner">
      <div class="drf-center-stack">
        <a class="drf-brand" href="${home ? '#hero' : '/'}">
          <img src="/assets/brand-symbol-black.png" alt="" width="40" height="30" class="drs-brand-mark drs-brand-mark--light" />
          <img src="/assets/brand-symbol-white.png" alt="" width="40" height="30" class="drs-brand-mark drs-brand-mark--dark" />
          <span class="drf-brand-wordmark"><strong>DANNY</strong><span>RECOND SELECT</span></span>
        </a>
        <nav class="drf-links" aria-label="Danny Recond Select">
          ${link(prefix + '#showroom', 'browseStock', 'Browse Stock', 'data-footer-stock')}
          ${link('/tools/', 'loanTool', 'Loan &amp; Road Tax')}
          ${link('/services/', 'tintServices', 'Tinting &amp; Services')}
          ${link(prefix + '#bento', 'aboutDanny', 'Contact Danny')}
        </nav>
        <div class="drf-owner-row">
          ${staff}
        </div>
      </div>
      <div hidden aria-hidden="true"><a href="#bentoTintTile" tabindex="-1"></a><a href="#location" tabindex="-1"></a></div>
      <div class="drf-divider" aria-hidden="true"></div>
      <div class="drf-bottom-bar">
        <p class="drf-copy">© 2026 Danny Recond Select</p>
        <div class="drf-socials">
          <a href="https://tiktok.com/@dannyongg" target="_blank" rel="noopener noreferrer" aria-label="TikTok" class="drf-social-icon">
            <svg viewBox="0 0 24 24" fill="currentColor" width="19" height="19" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>
          </a>
          <a href="https://www.rednote.com/user/profile/5da422230000000001005fbc" target="_blank" rel="noopener noreferrer" aria-label="小红书 RedNote" class="drf-social-icon drf-social-xhs">
            <span>小红书</span>
          </a>
          <a href="https://www.facebook.com/reel/1834658307548568" target="_blank" rel="noopener noreferrer" aria-label="Facebook" class="drf-social-icon">
            <svg viewBox="0 0 24 24" fill="currentColor" width="19" height="19" aria-hidden="true"><path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z"/></svg>
          </a>
          <button type="button" id="drfTop" class="drf-top-btn" aria-label="Back to top" title="Back to top">
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 16V4m-5 5 5-5 5 5"/></svg>
          </button>
        </div>
      </div>
    </div>
  </footer>`;
}

export function injectUnifiedHeader(html, templateName) {
  const isHome = templateName === 'index.html';
  const isSub = ['cms-vehicle.html', 'audi.html', 'services.html', 'tools.html'].includes(templateName);
  if (!isHome && !isSub) return html;

  let out = html.replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/, () => buildBuyerFooter(templateName));
  if (isHome) {
    out = out.replace(
      /<script>\s*\(function\(\)\{\s*var r=document\.documentElement;[\s\S]*?setTimeout\(function\(\)\{r\.classList\.remove\('app-booting'\);\},450\);\s*\}\)\(\);\s*\<\/script>/,
      `<script>document.documentElement.classList.add('app-booting');setTimeout(function(){document.documentElement.classList.remove('app-booting');},450);</script>\n  <script src="/site-theme-init.js?v=${HEADER_VER}"></script>`
    );
    out = out.replace(
      /<header class="safe-top fixed top-0 inset-x-0 z-40 px-3 sm:px-6">[\s\S]*?<\/header>/,
      buildUnifiedHeaderMarkup(true)
    );
  } else {
    out = out.replace(/\/site-theme-init\.js\?v=[^"]+/, `/site-theme-init.js?v=${HEADER_VER}`);
    out = out.replace(
      /<header class="showroom-header" id="top">[\s\S]*?<\/header>/,
      buildUnifiedHeaderMarkup(false)
    );
  }

  if (!out.includes('site-header.css')) {
    out = out.replace(
      '</head>',
      `  <link rel="stylesheet" href="/site-header.css?v=${HEADER_VER}" />\n  <script defer src="/site-header.js?v=${HEADER_VER}-copy1"></script>\n</head>`
    );
  }
  const PROTECT = '__DRS_PROFILE_ASSET__';
  out = out
    .replaceAll('danny-recon-profile', PROTECT)
    .replace(/(?<![A-Za-z])recon(?![A-Za-z])/gi, (w) => (w === w.toUpperCase() ? 'RECOND' : w[0] === w[0].toUpperCase() ? 'Recond' : 'recond'))
    .replaceAll(PROTECT, 'danny-recon-profile');
  if (!out.includes('editorial-upgrade.css')) {
    out = out.replace('</head>', `  <link rel="stylesheet" href="/editorial-upgrade.css?v=${HEADER_VER}" />\n</head>`);
  }
  if (!out.includes('editorial-upgrade.js')) {
    out = out.replace('</body>', `  <script defer src="/editorial-upgrade.js?v=${HEADER_VER}"></script>\n</body>`);
  }
  return out;
}

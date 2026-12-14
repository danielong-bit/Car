const HEADER_VER = 'unified-20261214a';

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
        <a href="${prefix}#bentoTintTile" data-desktop-nav="tint" data-hdr-i18n="desktopTintServices">Services &amp; Tint</a>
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
        <a href="${prefix}#bentoTintTile" class="drs-drawer-link" data-hdr-nav="tint"><span data-hdr-i18n="tintServices">Tint &amp; Services</span><svg class="drs-drawer-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></a>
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
    ? '<button id="footerOwnerBtn" type="button"><span id="footerOwnerLabel" data-hdr-i18n="staff">Staff access</span></button>'
    : link('/#admin', 'staff', 'Staff access');
  // Other routes already have dedicated enquiries for the vehicle, film or loan.
  const contact = home ? `<a id="footerChat" href="https://wa.me/60125686528" target="_blank" rel="noopener noreferrer">
        <img src="/assets/icons/whatsapp-official.svg" width="21" height="21" alt="" />
        <span data-hdr-i18n="waAria">WhatsApp Danny</span>
      </a>` : '';
  return `<footer id="siteFooter" data-dr-footer>
    <div class="drf-inner">
      <div class="drf-signature">
        <a class="drf-brand" href="${home ? '#hero' : '/'}">
          <img src="/assets/brand-symbol-black.png" alt="" width="34" height="25" class="drs-brand-mark drs-brand-mark--light" />
          <img src="/assets/brand-symbol-white.png" alt="" width="34" height="25" class="drs-brand-mark drs-brand-mark--dark" />
          <span>Danny Recond <span>Select</span></span>
        </a>
        ${contact}
      </div>
      <nav class="drf-links" aria-label="Danny Recond Select">
        ${link(prefix + '#showroom', 'browseStock', 'Browse stock', 'data-footer-stock')}
        ${link(prefix + '#location', 'showrooms', 'Showrooms')}
        ${link(prefix + '#bentoTintTile', 'tintServices', 'Tint &amp; Services')}
        ${templateName === 'tools.html' ? link('/#bento', 'aboutDanny', 'About Danny') : link('/tools/', 'loanTool', 'Loan calculator')}
      </nav>
      <div class="drf-utility">
        ${staff}
        <button type="button" id="drfTop"><span data-hdr-i18n="goUp">Back to top</span>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 17V3m-6 6 6-6 6 6"/></svg>
        </button>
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
      /<script>\s*\(function\(\)\{\s*var r=document\.documentElement;[\s\S]*?setTimeout\(function\(\)\{r\.classList\.remove\('app-booting'\);\},450\);\s*\}\)\(\);\s*<\/script>/,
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
  return out;
}

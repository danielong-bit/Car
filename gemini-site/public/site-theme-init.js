(function () {
  var THEME_MODE_KEY = 'danny-theme-mode';
  var LEGACY_THEME_KEY = 'danny-theme';
  var LEGACY_HOME_THEME_KEY = 'drs_v3_theme';
  var LANG_KEY = 'danny-language';
  var LEGACY_LANG_KEYS = ['drs_v3_lang', 'danny-site-language'];
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: true, addEventListener: function () {} };

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStorage(key, val) {
    try {
      if (val == null) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch (e) {}
  }

  function readThemeMode() {
    var mode = readStorage(THEME_MODE_KEY);
    if (mode === 'system' || mode === 'light' || mode === 'dark') return mode;
    var legacy = readStorage(LEGACY_THEME_KEY);
    if (legacy === 'light' || legacy === 'dark') return legacy;
    var homeLegacy = readStorage(LEGACY_HOME_THEME_KEY);
    if (homeLegacy === 'porcelain' || homeLegacy === 'light') return 'light';
    if (homeLegacy === 'obsidian' || homeLegacy === 'titanium' || homeLegacy === 'dark') return 'dark';
    return 'system';
  }

  function resolveTheme(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    return media.matches ? 'dark' : 'light';
  }

  function applyThemeMode(mode) {
    var m = (mode === 'system' || mode === 'light' || mode === 'dark') ? mode : readThemeMode();
    var resolved = resolveTheme(m);
    var root = document.documentElement;
    root.dataset.themeMode = m;
    root.dataset.theme = resolved;
    root.classList.toggle('dark', resolved === 'dark');
    root.classList.remove('theme-titanium');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#050507' : '#f5f4f0');
    try {
      document.dispatchEvent(new CustomEvent('danny-theme-change', { detail: { theme: resolved, mode: m } }));
    } catch (e) {}
    return resolved;
  }

  function setThemeMode(value) {
    var v = value === 'porcelain' ? 'light' : (value === 'obsidian' || value === 'titanium') ? 'dark' : value;
    if (v !== 'system' && v !== 'light' && v !== 'dark') return applyThemeMode();
    writeStorage(THEME_MODE_KEY, v);
    if (v === 'system') {
      writeStorage(LEGACY_THEME_KEY, null);
      writeStorage(LEGACY_HOME_THEME_KEY, null);
    } else {
      writeStorage(LEGACY_THEME_KEY, v);
      writeStorage(LEGACY_HOME_THEME_KEY, v === 'light' ? 'porcelain' : 'obsidian');
    }
    return applyThemeMode(v);
  }

  function readLang() {
    var raw = readStorage(LANG_KEY);
    if (raw === 'en' || raw === 'ms' || raw === 'zh') return raw;
    for (var i = 0; i < LEGACY_LANG_KEYS.length; i++) {
      var alt = readStorage(LEGACY_LANG_KEYS[i]);
      if (alt === 'en' || alt === 'ms' || alt === 'zh') return alt;
    }
    return 'en';
  }

  function applyLang(lang) {
    var l = (lang === 'en' || lang === 'ms' || lang === 'zh') ? lang : readLang();
    var root = document.documentElement;
    root.lang = l === 'zh' ? 'zh-Hans' : l;
    root.dataset.lang = l;
    try {
      document.dispatchEvent(new CustomEvent('danny:language-change', { detail: l }));
    } catch (e) {}
    return l;
  }

  function setLang(value) {
    if (value !== 'en' && value !== 'ms' && value !== 'zh') return applyLang();
    writeStorage(LANG_KEY, value);
    for (var i = 0; i < LEGACY_LANG_KEYS.length; i++) {
      writeStorage(LEGACY_LANG_KEYS[i], value);
    }
    return applyLang(value);
  }

  window.DannyTheme = {
    get: function () { return document.documentElement.dataset.theme || resolveTheme(readThemeMode()); },
    getMode: function () { return document.documentElement.dataset.themeMode || readThemeMode(); },
    set: setThemeMode,
    apply: function () { return applyThemeMode(readThemeMode()); }
  };

  window.DannyLang = {
    get: function () { return document.documentElement.dataset.lang || readLang(); },
    set: setLang,
    apply: function () { return applyLang(readLang()); }
  };

  applyThemeMode(readThemeMode());
  applyLang(readLang());

  if (media && typeof media.addEventListener === 'function') {
    media.addEventListener('change', function () {
      if (readThemeMode() === 'system') applyThemeMode('system');
    });
  }
  window.addEventListener('storage', function (e) {
    if (e.key === THEME_MODE_KEY || e.key === LEGACY_THEME_KEY || e.key === LEGACY_HOME_THEME_KEY) {
      applyThemeMode(readThemeMode());
    }
    if (e.key === LANG_KEY || LEGACY_LANG_KEYS.indexOf(e.key) !== -1) {
      applyLang(readLang());
    }
  });
})();

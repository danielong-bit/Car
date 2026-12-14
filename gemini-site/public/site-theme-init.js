(function () {
  var THEME_MODE_KEY = 'danny-theme-mode';
  var LEGACY_THEME_KEY = 'danny-theme';
  var LEGACY_HOME_THEME_KEY = 'drs_v3_theme';
  var LANG_KEY = 'danny-language';
  var LEGACY_LANG_KEYS = ['drs_v3_lang', 'danny-site-language'];

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStorage(key, val) {
    try {
      if (val == null) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch (e) {}
  }

  function applyDarkTheme() {
    var root = document.documentElement;
    root.dataset.themeMode = 'dark';
    root.dataset.theme = 'dark';
    root.classList.add('dark');
    root.classList.remove('theme-titanium');
    root.style.colorScheme = 'dark';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', '#050507');
    writeStorage(THEME_MODE_KEY, 'dark');
    writeStorage(LEGACY_THEME_KEY, 'dark');
    writeStorage(LEGACY_HOME_THEME_KEY, 'obsidian');
    try {
      document.dispatchEvent(new CustomEvent('danny-theme-change', { detail: { theme: 'dark', mode: 'dark' } }));
    } catch (e) {}
    return 'dark';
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
    get: function () { return 'dark'; },
    getMode: function () { return 'dark'; },
    set: function () { return applyDarkTheme(); },
    apply: function () { return applyDarkTheme(); }
  };

  window.DannyLang = {
    get: function () { return document.documentElement.dataset.lang || readLang(); },
    set: setLang,
    apply: function () { return applyLang(readLang()); }
  };

  applyDarkTheme();
  applyLang(readLang());

  window.addEventListener('storage', function (e) {
    if (e.key === THEME_MODE_KEY || e.key === LEGACY_THEME_KEY || e.key === LEGACY_HOME_THEME_KEY) {
      applyDarkTheme();
    }
    if (e.key === LANG_KEY || LEGACY_LANG_KEYS.indexOf(e.key) !== -1) {
      applyLang(readLang());
    }
  });
})();

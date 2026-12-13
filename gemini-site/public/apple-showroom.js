(function () {
  'use strict';

  const THEME_KEY = 'drs_v3_theme';
  const LANG_KEY = 'drs_v3_lang';
  const SITE_CFG_KEY = 'drs_v3_site_cfg';
  const SAVED_KEY = 'drs_v3_saved';
  const WA_PHONE = '60125686528';
  const BASE = (window.SITE_BASE || '/').replace(/\/$/, '');
  const ASSETS = BASE + '/assets';
  const NO_PHOTO_PLACEHOLDER = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><rect width="1600" height="900" fill="#18181b"/><text x="800" y="445" fill="#71717a" font-family="system-ui,sans-serif" font-size="38" font-weight="600" text-anchor="middle">No Cover Photo Yet</text><text x="800" y="495" fill="#52525b" font-family="system-ui,sans-serif" font-size="22" text-anchor="middle">Add a photo in Website Admin</text></svg>');
  const isPlaceholderMedia = (u) => !u || u === NO_PHOTO_PLACEHOLDER;
  const displayMediaSrc = (u) => (isPlaceholderMedia(u) ? NO_PHOTO_PLACEHOLDER : u);

  const SHOWROOMS = [
    { id: 'mai-auto', name: 'Mai Auto', label: 'Mai Auto (Bukit Jelutong)', area: 'Bukit Jelutong', lat: 3.114111, lng: 101.553935, address: 'U8, Metropolitan Business Park, 4, Jalan Para U8/103, Bukit Jelutong, 40150 Shah Alam, Selangor' },
    { id: 'zaman-motors', name: 'Zaman Motors', label: 'Zaman Motors (Glenmarie)', area: 'Temasya Glenmarie', lat: 3.086492, lng: 101.576902, address: '24, Jalan Pemberita U1/49, Temasya Industrial Park, Glenmarie, 40150 Shah Alam, Selangor' },
    { id: 'v-ventures', name: 'V Ventures', label: 'V Ventures (Glenmarie)', area: 'Hicom-Glenmarie', lat: 3.08118, lng: 101.55814, address: '18, Jalan Pengetua U1/32, Hicom-glenmarie Industrial Park, 40150 Shah Alam, Selangor' },
  ];

  const DEFAULT_VEHICLES = [
    {
      id: 'audi-s5', showroomId: 'mai-auto', cc: 2995, auctionSheet: `${ASSETS}/auction-report-example.svg`,
      brand: 'Audi', model: 'S5 Avant', variant: 'Daytona Grey · 3.0L TFSI V6 · Quattro', category: 'Performance',
      year: 2025, price: 438000, status: 'In Stock', origin: 'Japan Spec', mileage: '12,500 km', engine: '3.0L TFSI V6 Turbo', color: 'Daytona Grey',
      image: `${ASSETS}/audi-s5/main-car-16x9.jpg`,
      gallery: [
        { label: 'Exterior', cat: 'Exterior', src: `${ASSETS}/audi-s5/main-car-16x9.jpg` },
        { label: 'Cockpit', cat: 'Interior', src: `${ASSETS}/audi-s5/dashboard_16x9.jpg` },
        { label: 'Climate', cat: 'Interior', src: `${ASSETS}/audi-s5/climate_16x9.jpg` },
        { label: 'Boot', cat: 'Interior', src: `${ASSETS}/audi-s5/boot_16x9.jpg` },
        { label: 'V6 Engine', cat: 'Engine', src: `${ASSETS}/audi-s5/engine_16x9.jpg` },
      ],
      focalX: 50, focalY: 54, zoom: 100, highlights: ['Quattro', 'Bang & Olufsen', 'Matrix LED', 'Virtual Cockpit'],
    },
    {
      id: 'alphard-z', showroomId: 'zaman-motors', cc: 2487,
      brand: 'Toyota', model: 'Alphard Z', variant: 'Pearl White · 2.5L Hybrid · Executive', category: 'Luxury MPV',
      year: 2024, price: 329000, status: 'In Stock', origin: 'Japan Spec', mileage: '8,240 km', engine: '2.5L Hybrid', color: 'Pearl White',
      image: `${ASSETS}/alphard-z-example-v26.png`, gallery: [{ label: 'Exterior', cat: 'Exterior', src: `${ASSETS}/alphard-z-example-v26.png` }],
      focalX: 50, focalY: 54, zoom: 100, highlights: ['40-Series', 'Pilot Seats', 'Dual Power Doors', '360° Cam'],
    },
    {
      id: 'gtr-premium', showroomId: 'v-ventures', cc: 3799,
      brand: 'Nissan', model: 'GT-R Premium', variant: 'Stealth Grey · 3.8L Twin-Turbo V6', category: 'Sports',
      year: 2023, price: 598000, status: 'In Stock', origin: 'Japan Spec', mileage: '18,900 km', engine: '3.8L Twin-Turbo V6', color: 'Stealth Grey',
      image: `${ASSETS}/gtr-premium-example-v26.png`, gallery: [{ label: 'Exterior', cat: 'Exterior', src: `${ASSETS}/gtr-premium-example-v26.png` }],
      focalX: 50, focalY: 56, zoom: 100, highlights: ['ATTESA E-TS AWD', 'Brembo', 'Titanium Exhaust', 'BOSE'],
    },
    {
      id: 'civic-type-r', showroomId: 'mai-auto', cc: 1996,
      brand: 'Honda', model: 'Civic Type R FL5', variant: 'Championship White · 6-Speed Manual', category: 'Performance',
      year: 2023, price: 328000, status: 'In Stock', origin: 'Japan Spec', mileage: '21,450 km', engine: '2.0L VTEC Turbo', color: 'Championship White',
      image: `${ASSETS}/civic-type-r-example-v26.png`, gallery: [{ label: 'Exterior', cat: 'Exterior', src: `${ASSETS}/civic-type-r-example-v26.png` }],
      focalX: 50, focalY: 56, zoom: 100, highlights: ['6MT', 'LogR Telemetry', 'Brembo 4-Pot', 'Suede Buckets'],
    },
    {
      id: 'lm500h', showroomId: 'zaman-motors', cc: 2393,
      brand: 'Lexus', model: 'LM 500h Executive', variant: 'Graphite Black · 2.4L Turbo Hybrid', category: 'Luxury MPV',
      year: 2024, price: 518000, status: 'Booked', origin: 'Japan Spec', mileage: '5,950 km', engine: '2.4L Turbo Hybrid', color: 'Graphite Black',
      image: `${ASSETS}/lm500h-example-v26.png`, gallery: [{ label: 'Exterior', cat: 'Exterior', src: `${ASSETS}/lm500h-example-v26.png` }],
      focalX: 50, focalY: 54, zoom: 100, highlights: ['4-Seater Lounge', 'Mark Levinson', 'DIRECT4 AWD'],
    },
    {
      id: 'crown-crossover', showroomId: 'v-ventures', cc: 2393,
      brand: 'Toyota', model: 'Crown Crossover RS', variant: 'Bi-tone Bronze · 2.4L Turbo Hybrid', category: 'SUV / Crossover',
      year: 2022, price: 278000, status: 'In Stock', origin: 'Japan Spec', mileage: '29,800 km', engine: '2.4L Turbo Hybrid', color: 'Bi-tone Bronze',
      image: `${ASSETS}/crown-crossover-example-v26.png`, gallery: [{ label: 'Exterior', cat: 'Exterior', src: `${ASSETS}/crown-crossover-example-v26.png` }],
      focalX: 50, focalY: 54, zoom: 100, highlights: ['E-Four Advanced', 'Bi-Tone', 'Panoramic Roof'],
    },
  ];

  const TINT_PACKAGES = [
    { id: 'xpel-titan', label: 'XPEL Titan', prices: { Standard: 3000, SUV: 3400, MPV: 3600 } },
    { id: 'xpel-pro', label: 'XPEL Pro', prices: { Standard: 3400, SUV: 3800, MPV: 4000 } },
    { id: '3m-blk', label: '3M Crystalline BLK', prices: { Standard: 4000, SUV: 4300, MPV: 4600 } },
    { id: '3m-ir', label: '3M Ceramic IR', prices: { Standard: 3000, SUV: 3200, MPV: 3400 } },
  ];

  const I18N = {
    en: { filters: 'Filters', prevCar: 'Previous car', nextCar: 'Next car', featuredStock: 'Featured stock · Shah Alam', stockNumber: 'Stock no.', viewCar: 'View car', browseStock: 'Browse stock', searchStock: 'Search stock', searchHint: 'Model or stock number', available: 'available', estimate: 'est.', saveCar: 'Save', navStock: 'Stock', navExperience: 'Experience', navShowroom: 'Location', adminBtn: 'Admin', explore: 'Explore', adjust: 'Adjust', specMileage: 'Mileage', specEngine: 'Engine', specMonthly: 'Est. / mo', showroomHeading: 'Current stock', addCar: 'Add Car', import: 'Import', reset: 'Reset', noMatch: 'No matching units', monthlyBudget: 'Monthly Budget', unitsFit: 'Units Fit', viewMatches: 'View', handovers: 'Handovers.', bookTint: 'Book', copy: 'Copy', compare: 'Compare', inspect: 'Inspect', carsHere: 'Cars Here' },
    zh: { filters: '筛选', prevCar: '上一辆', nextCar: '下一辆', featuredStock: '精选现车 · 莎阿南', stockNumber: '库存编号', viewCar: '查看车辆', browseStock: '浏览现车', searchStock: '搜索现车', searchHint: '车型或库存编号', available: '辆现车', estimate: '预估', saveCar: '收藏', navStock: '现车', navExperience: '体验', navShowroom: '展厅', adminBtn: '后台', explore: '探索', adjust: '调车', specMileage: '里程', specEngine: '引擎', specMonthly: '预计月供', showroomHeading: '现车', addCar: '新增车辆', import: '导入', reset: '重置', noMatch: '无匹配车源', monthlyBudget: '月供预算', unitsFit: '辆符合', viewMatches: '查看', handovers: '交车实拍。', bookTint: '预约', copy: '复制', compare: '对比', inspect: '详情', carsHere: '查看此展厅车源' },
    ms: { filters: 'Tapis', prevCar: 'Kereta sebelumnya', nextCar: 'Kereta seterusnya', featuredStock: 'Stok pilihan · Shah Alam', stockNumber: 'No. stok', viewCar: 'Lihat kereta', browseStock: 'Lihat stok', searchStock: 'Cari stok', searchHint: 'Model atau nombor stok', available: 'tersedia', estimate: 'anggaran', saveCar: 'Simpan', navStock: 'Stok', navExperience: 'Pengalaman', navShowroom: 'Lokasi', adminBtn: 'Admin', explore: 'Terokai', adjust: 'Ubah', specMileage: 'Perbatuan', specEngine: 'Enjin', specMonthly: 'Angg. / bln', showroomHeading: 'Stok semasa', addCar: 'Tambah', import: 'Import', reset: 'Reset', noMatch: 'Tiada unit sepadan', monthlyBudget: 'Bajet Bulanan', unitsFit: 'Unit Sesuai', viewMatches: 'Lihat', handovers: 'Serahan.', bookTint: 'Tempah', copy: 'Salin', compare: 'Banding', inspect: 'Lihat', carsHere: 'Kereta Di Sini' },
  };

  // Labels only: the values used for filtering, sorting and stock-return remain stable.
  const STOCK_COPY = {
    en: {
      status: 'Status', sort: 'Sort', layout: 'Switch layout', saved: 'Saved cars',
      statusFilter: { all: 'All statuses', 'In Stock': 'In stock', Booked: 'Booked', Sold: 'Sold' },
      sortSelect: { featured: 'Featured', 'price-asc': 'Price: low to high', 'price-desc': 'Price: high to low', 'year-desc': 'Newest year', 'mileage-asc': 'Lowest mileage' },
      maxPrice: 'Max price (RM)', invalidPrice: 'Enter an amount, e.g. 350,000', remove: 'Remove', grade: 'Auction grade', inside: 'Interior', noPhoto: 'Photo unavailable', hint: 'Model or stock #',
      categories: { All: 'All', Performance: 'Performance', Sports: 'Sports', 'Luxury MPV': 'Luxury MPV', 'SUV / Crossover': 'SUV / Crossover' },
      results: n => `${n} ${n === 1 ? 'result' : 'results'}`, month: 'mo',
      noMatch: 'No cars match your filters', clear: 'Clear filters', empty: 'No cars listed yet',
      askStock: 'Ask on WhatsApp', noMatchHelp: 'Tell Danny what you’re looking for.', searchDetail: 'Looking for',
      cashLimit: 'Max price', monthlyLimit: 'Monthly budget', showroomDetail: 'Showroom', categoryDetail: 'Type',
      askOpening: 'Hi Danny, do you have any cars that match what I’m looking for?',
    },
    zh: {
      status: '车辆状态', sort: '排序', layout: '切换布局', saved: '已收藏',
      statusFilter: { all: '全部状态', 'In Stock': '现车', Booked: '已预订', Sold: '已售' },
      sortSelect: { featured: '精选', 'price-asc': '价格从低到高', 'price-desc': '价格从高到低', 'year-desc': '年份从新到旧', 'mileage-asc': '里程从低到高' },
      maxPrice: '最高售价 (RM)', invalidPrice: '请输入金额，例如 350,000', remove: '移除', grade: '拍卖评级', inside: '内饰评级', noPhoto: '暂无照片', hint: '车型或库存编号',
      categories: { All: '全部', Performance: '性能车', Sports: '跑车', 'Luxury MPV': '豪华 MPV', 'SUV / Crossover': 'SUV / 跨界车' },
      results: n => `找到 ${n} 辆`, month: '月',
      noMatch: '没有符合条件的车辆', clear: '清除筛选', empty: '暂时没有上架车辆',
      askStock: 'WhatsApp 问车', noMatchHelp: '把你的找车条件发给 Danny。', searchDetail: '想找',
      cashLimit: '最高售价', monthlyLimit: '月供预算', showroomDetail: '展厅', categoryDetail: '车型类别',
      askOpening: 'Hi Danny，请问有符合我要求的车吗？',
    },
    ms: {
      status: 'Status', sort: 'Susun', layout: 'Tukar paparan', saved: 'Kereta disimpan',
      statusFilter: { all: 'Semua status', 'In Stock': 'Tersedia', Booked: 'Ditempah', Sold: 'Terjual' },
      sortSelect: { featured: 'Pilihan', 'price-asc': 'Harga: rendah ke tinggi', 'price-desc': 'Harga: tinggi ke rendah', 'year-desc': 'Tahun terkini', 'mileage-asc': 'Perbatuan terendah' },
      maxPrice: 'Harga maks. (RM)', invalidPrice: 'Masukkan nilai, cth. 350,000', remove: 'Buang', grade: 'Gred lelong', inside: 'Dalaman', noPhoto: 'Tiada gambar', hint: 'Model atau no. stok',
      categories: { All: 'Semua', Performance: 'Prestasi', Sports: 'Kereta sport', 'Luxury MPV': 'MPV mewah', 'SUV / Crossover': 'SUV / Crossover' },
      results: n => `${n} padanan`, month: 'bln',
      noMatch: 'Tiada kereta yang sepadan', clear: 'Kosongkan penapis', empty: 'Belum ada kereta disenaraikan',
      askStock: 'Tanya di WhatsApp', noMatchHelp: 'Beritahu Danny kereta yang anda cari.', searchDetail: 'Carian',
      cashLimit: 'Harga maksimum', monthlyLimit: 'Bajet bulanan', showroomDetail: 'Bilik pameran', categoryDetail: 'Jenis',
      askOpening: 'Hai Danny, ada kereta yang sepadan dengan apa yang saya cari?',
    },
  };
  const stockCopy = () => STOCK_COPY[state.lang] || STOCK_COPY.en;
  const statusLabel = status => stockCopy().statusFilter[status] || status;

  function loadPref(k, fb) { try { return localStorage.getItem(k) || fb; } catch (e) { return fb; } }
  function savePref(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function loadSavedIds() { try { const r = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); return Array.isArray(r) ? r : []; } catch (e) { return []; } }
  function saveSavedIds() { try { localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedIds)); } catch (e) {} }
  const DEFAULT_HOURS = 'Mon–Sat 10–5 · Sun 11–4';
  function loadSiteConfig() {
    const def = { brandTitle: 'DANNY RECOND', brandSub: 'SELECT', whatsapp: WA_PHONE, hours: DEFAULT_HOURS, portrait: null, showBudget: true, showHandovers: true, showTint: true, showMap: true };
    try { const raw = localStorage.getItem(SITE_CFG_KEY); return raw ? { ...def, ...JSON.parse(raw) } : def; } catch (e) { return def; }
  }
  function saveSiteConfig() { try { localStorage.setItem(SITE_CFG_KEY, JSON.stringify(state.siteConfig)); } catch (e) {} }

  // Normalize Cloudflare CMS vehicle object into Showroom UI vehicle
  const resolveMediaUrl = (val) => (typeof val === 'string' ? val : (val && typeof val === 'object' ? (val.url || val.src || '') : ''));
  const fixMediaAsset = (u) => {
    const s = resolveMediaUrl(u);
    if (!s) return '';
    if (/^(https?:|data:)/.test(s)) return s;
    return s.startsWith('/') ? BASE + s : `${BASE}/${s}`;
  };
  const sameMediaUrl = (a, b) => {
    const sa = String(a || '').trim(), sb = String(b || '').trim();
    if (!sa || !sb) return false;
    if (sa === sb) return true;
    const pa = sa.startsWith('/') ? sa : (sa.match(/^https?:\/\/[^/]+(\/.*)$/i)?.[1] || '');
    const pb = sb.startsWith('/') ? sb : (sb.match(/^https?:\/\/[^/]+(\/.*)$/i)?.[1] || '');
    return Boolean(pa && pb && pa === pb && (sa.startsWith('/') !== sb.startsWith('/')));
  };
  const derivePhotoCat = (rawCatOrLabel) => (
    /interior|cockpit|seat|climate|boot/i.test(rawCatOrLabel || '') ? 'Interior'
      : /engine/i.test(rawCatOrLabel || '') ? 'Engine'
      : /doc|auction/i.test(rawCatOrLabel || '') ? 'Docs'
      : 'Exterior'
  );

  function mapCmsVehicle(v) {
    const rawCopy = structuredClone(v);
    const rawStatus = String(v.status || 'available').toLowerCase();
    const status = rawStatus === 'sold' ? 'Sold' : (rawStatus === 'reserved' || rawStatus === 'booked') ? 'Booked' : 'In Stock';
    const locStr = String(v.location || '').toLowerCase();
    const showroomId = locStr.includes('zaman') ? 'zaman-motors' : locStr.includes('venture') ? 'v-ventures' : 'mai-auto';
    const visibleRawGal = Array.isArray(v.gallery) ? v.gallery.filter((g) => g && (g.url || g.src) && g.visible !== false) : [];
    const savedCoverId = String(v.coverPhotoId || '').trim();
    const savedCoverCandidate = v.coverImageUrl || v.image || '';
    const matchedById = savedCoverId ? visibleRawGal.find((g) => !g.video && g.id && String(g.id).trim() === savedCoverId) : null;
    const matchedByUrl = !matchedById && savedCoverCandidate ? visibleRawGal.find((g) => !g.video && sameMediaUrl(g.url || g.src, savedCoverCandidate)) : null;
    const matchedVisibleCover = matchedById || matchedByUrl;
    const firstVisiblePhoto = visibleRawGal.find((g) => !g.video);
    const rawCover = (matchedVisibleCover && (matchedVisibleCover.url || matchedVisibleCover.src)) || (firstVisiblePhoto && (firstVisiblePhoto.url || firstVisiblePhoto.src)) || savedCoverCandidate || '';
    const resolvedCoverPhotoId = String((matchedVisibleCover && matchedVisibleCover.id) || (firstVisiblePhoto && firstVisiblePhoto.id) || savedCoverId || '').trim();
    const hiddenGallery = [];
    const gal = [];
    if (Array.isArray(v.gallery) && v.gallery.length) {
      v.gallery.forEach((g, origIdx) => {
        if (!g) return;
        if (g.visible === false || !(g.url || g.src)) {
          hiddenGallery.push({ index: origIdx, item: structuredClone(g) });
          return;
        }
        const item = {
          id: g.id || null,
          label: g.label || g.category || `Photo ${gal.length + 1}`,
          cat: derivePhotoCat(g.category || g.label || ''),
          src: fixMediaAsset(g.url || g.src),
          _rawItem: structuredClone(g),
        };
        if (g.framing != null) item.framing = g.framing;
        if (g.focalX != null && Number.isFinite(Number(g.focalX))) item.focalX = Number(g.focalX);
        if (g.focalY != null && Number.isFinite(Number(g.focalY))) item.focalY = Number(g.focalY);
        const fz = g.focalZoom ?? (g.zoom != null && Number(g.zoom) > 3 ? g.zoom : null);
        if (fz != null && Number.isFinite(Number(fz))) item.focalZoom = Number(fz);
        gal.push(item);
      });
    }
    if (!gal.length && rawCover) {
      gal.push({ id: null, label: 'Exterior', cat: 'Exterior', src: fixMediaAsset(rawCover), _rawItem: null });
    }
    const body = String(v.body || v.category || '');
    const category = /mpv/i.test(body) ? 'Luxury MPV' : /suv|crossover/i.test(body) ? 'SUV / Crossover' : /coupe|sport/i.test(body) ? 'Sports' : 'Performance';
    const extGrade = String(v.auctionGrade || v.grade || '').trim();
    const intGrade = String(v.interiorGrade || '').trim();
    const grade = extGrade && intGrade ? `${extGrade} / ${intGrade}` : (extGrade || intGrade || '—');
    return {
      id: v.id || ('drs-' + Math.random().toString(36).slice(2, 8)),
      stockId: String(v.stockId || '').trim(),
      grade,
      showroomId: v.showroomId || showroomId,
      cc: Number(v.engineCc || v.cc) || 0,
      auctionSheet: resolveMediaUrl(v.auctionReport) ? fixMediaAsset(v.auctionReport) : (resolveMediaUrl(v.auctionSheet) ? fixMediaAsset(v.auctionSheet) : null),
      brand: v.brand || v.make || 'Recond',
      model: v.model || 'Vehicle',
      variant: v.variant || v.sub || `${v.exteriorColor || v.color || ''} · ${v.engine || ''}`.trim(),
      category,
      year: Number(v.manufactureYear || v.year) || 2024,
      price: Number(v.priceRm ?? v.price) || 0,
      status,
      origin: v.origin || 'Japan Spec',
      mileage: v.mileage || (v.mileageKm || v.mileageKm === 0 ? Number(v.mileageKm).toLocaleString('en-MY') + ' km' : '—'),
      engine: v.engine || '—',
      color: v.exteriorColor || v.color || '—',
      image: rawCover ? fixMediaAsset(rawCover) : '',
      coverPhotoId: resolvedCoverPhotoId,
      gallery: gal,
      focalX: Number(v.focalX ?? 50),
      focalY: Number(v.focalY ?? 54),
      zoom: Number(v.zoom ?? 100),
      highlights: Array.isArray(v.highlights) && v.highlights.length ? v.highlights : (Array.isArray(v.specialBadges) ? v.specialBadges : []),
      _hiddenGallery: hiddenGallery,
      _raw: rawCopy,
    };
  }

  function serializeCmsGallery(car) {
    const visibleItems = (car.gallery || []).filter((g) => g && !isPlaceholderMedia(g.src)).map((g, i) => {
      const base = g._rawItem ? structuredClone(g._rawItem) : {};
      const existingId = base.id || g.id;
      const out = {
        ...base,
        id: existingId || `${car.id}-g${Date.now().toString(36)}-${i}`,
        url: g.src,
        category: (base.category && derivePhotoCat(base.category) === g.cat) ? base.category : (g.cat || base.category || 'Exterior'),
        label: g.label || base.label || `Photo ${i + 1}`,
        visible: base.visible !== undefined ? base.visible : true,
      };
      if (g.framing != null) out.framing = g.framing;
      if (g.focalX != null && Number.isFinite(Number(g.focalX))) out.focalX = Number(g.focalX);
      if (g.focalY != null && Number.isFinite(Number(g.focalY))) out.focalY = Number(g.focalY);
      if (g.focalZoom != null && Number.isFinite(Number(g.focalZoom))) out.focalZoom = Number(g.focalZoom);
      return out;
    });
    const hidden = Array.isArray(car._hiddenGallery) ? car._hiddenGallery : [];
    if (!hidden.length) return visibleItems;
    const merged = visibleItems.slice();
    const sortedHidden = hidden.slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    for (const h of sortedHidden) {
      if (!h || !h.item) continue;
      const pos = Math.max(0, Math.min(merged.length, Number(h.index) || 0));
      merged.splice(pos, 0, structuredClone(h.item));
    }
    return merged;
  }

  function serializeCmsAuctionReport(car, raw) {
    if (car._newAuctionReport) return structuredClone(car._newAuctionReport);
    if (raw && raw.auctionReport != null) {
      const rawUrl = resolveMediaUrl(raw.auctionReport);
      if (!car.auctionSheet || (rawUrl && fixMediaAsset(rawUrl) === car.auctionSheet)) {
        return structuredClone(raw.auctionReport);
      }
    }
    return car.auctionSheet || null;
  }

  function computeVehicleEditDiff(car, snap, auctionChanged = false) {
    const uiFields = new Set();
    const cmsFields = new Set();
    if (!snap) return { uiFields, cmsFields: [] };
    const mark = (uiKey, keys) => {
      uiFields.add(uiKey);
      keys.forEach((k) => cmsFields.add(k));
    };
    if (car.brand !== snap.brand) mark('brand', ['brand', 'make']);
    if (car.model !== snap.model) mark('model', ['model']);
    if (car.variant !== snap.variant) mark('variant', ['variant', 'sub']);
    if (car.category !== snap.category) mark('category', ['body']);
    if (Number(car.year) !== Number(snap.year)) mark('year', ['year', 'manufactureYear']);
    if (Number(car.price) !== Number(snap.price)) mark('price', ['price', 'priceRm']);
    if (car.status !== snap.status) mark('status', ['status']);
    if (car.mileage !== snap.mileage) mark('mileage', ['mileage', 'mileageKm']);
    if (car.engine !== snap.engine || Number(car.cc || 0) !== Number(snap.cc || 0)) mark('engine', ['engine', 'engineCc']);
    if (car.color !== snap.color) mark('color', ['color', 'exteriorColor']);
    if (car.showroomId !== snap.showroomId) mark('showroomId', ['location', 'showroomId']);
    if (JSON.stringify(car.highlights || []) !== JSON.stringify(snap.highlights || [])) mark('highlights', ['highlights']);
    const normUrl = (u) => {
      const s = String(u || '').trim();
      if (!s) return '';
      try { const parsed = new URL(s, location.origin); return parsed.origin === location.origin ? parsed.pathname + parsed.search : parsed.href; } catch { return s; }
    };
    if (((car.image || snap.image) && !sameMediaUrl(car.image, snap.image)) || String(car.coverPhotoId || '') !== String(snap.coverPhotoId || '')) mark('image', ['image', 'coverImageUrl', 'coverPhotoId']);
    if (Number(car.focalX ?? 50) !== Number(snap.focalX ?? 50) || Number(car.focalY ?? 54) !== Number(snap.focalY ?? 54) || Number(car.zoom ?? 100) !== Number(snap.zoom ?? 100)) {
      mark('focal', ['focalX', 'focalY', 'zoom']);
    }
    const normGal = (list) => (list || []).map((g) => ({
      id: g.id || null,
      src: normUrl(g.src),
      label: g.label || '',
      cat: g.cat || '',
      focalX: g.focalX ?? null,
      focalY: g.focalY ?? null,
      focalZoom: g.focalZoom ?? null,
    }));
    if (JSON.stringify(normGal(car.gallery)) !== JSON.stringify(normGal(snap.gallery))) {
      mark('gallery', ['gallery']);
    }
    if (auctionChanged || car.auctionSheet !== snap.auctionSheet) {
      mark('auctionSheet', ['auctionReport']);
    }
    return { uiFields, cmsFields: Array.from(cmsFields) };
  }

  // The showroom uses the display string, but sorting and the catalog also need numeric km.
  function ownerMileageFields(value) {
    const reading = String(value ?? '').trim();
    if (!reading || reading === '—') return { mileage: '', mileageKm: null };
    const match = reading.match(/^(\d+|\d{1,3}(?:,\d{3})+)\s*(?:km)?$/i);
    if (!match) return null;
    const km = Number(match[1].replaceAll(',', ''));
    return Number.isSafeInteger(km) ? { mileage: km.toLocaleString('en-MY') + ' km', mileageKm: km } : null;
  }

  function validateEditedMileage(car) {
    if (!state.editIsNew && state.editSnapshot?.mileage === car.mileage) return true;
    const fields = ownerMileageFields(car.mileage);
    if (fields) { car.mileage = fields.mileage; return true; }
    const field = document.getElementById('editMileage');
    const message = 'Enter whole kilometres, e.g. 25,000 km, or leave blank.';
    field?.focus?.();
    field?.setCustomValidity?.(message);
    field?.reportValidity?.();
    field?.setCustomValidity?.('');
    showToast(message);
    return false;
  }

  function toCmsVehicle(car, editedFields = null) {
    const raw = car._raw ? structuredClone(car._raw) : {};
    const sr = SHOWROOMS.find((x) => x.id === car.showroomId) || SHOWROOMS[0];
    if (car._raw && editedFields instanceof Set) {
      const out = raw;
      if (editedFields.has('brand')) { out.brand = car.brand; out.make = car.brand; }
      if (editedFields.has('model')) { out.model = car.model; }
      if (editedFields.has('variant')) { out.variant = car.variant; out.sub = car.variant; }
      if (editedFields.has('category')) { out.body = car.category; }
      if (editedFields.has('year')) { out.year = car.year; out.manufactureYear = car.year; }
      if (editedFields.has('price')) { out.price = car.price; out.priceRm = car.price; }
      if (editedFields.has('status')) { out.status = car.status === 'Sold' ? 'sold' : car.status === 'Booked' ? 'reserved' : 'available'; }
      if (editedFields.has('mileage')) Object.assign(out, ownerMileageFields(car.mileage) || { mileage: car.mileage, mileageKm: null });
      if (editedFields.has('engine')) { out.engine = car.engine; out.engineCc = car.cc || out.engineCc || null; }
      if (editedFields.has('color')) { out.color = car.color; out.exteriorColor = car.color; }
      if (editedFields.has('showroomId')) { out.location = sr.label; out.showroomId = car.showroomId; }
      if (editedFields.has('highlights')) { out.highlights = car.highlights; }
      if (editedFields.has('image')) { const cleanImg = isPlaceholderMedia(car.image) ? '' : car.image; out.image = cleanImg; out.coverImageUrl = cleanImg; out.coverPhotoId = cleanImg ? (car.coverPhotoId || '') : ''; }
      if (editedFields.has('focal')) { out.focalX = car.focalX; out.focalY = car.focalY; out.zoom = car.zoom; }
      if (editedFields.has('auctionSheet')) { out.auctionReport = serializeCmsAuctionReport(car, out); }
      if (editedFields.has('gallery')) { out.gallery = serializeCmsGallery(car); }
      return out;
    }
    return {
      ...raw,
      id: car.id,
      stockId: raw.stockId || car.id.toUpperCase(),
      brand: car.brand,
      make: car.brand,
      model: car.model,
      variant: car.variant,
      sub: car.variant,
      body: car.category,
      year: car.year,
      manufactureYear: car.year,
      price: car.price,
      priceRm: car.price,
      status: car.status === 'Sold' ? 'sold' : car.status === 'Booked' ? 'reserved' : 'available',
      ...(ownerMileageFields(car.mileage) || { mileage: car.mileage }),
      engine: car.engine,
      engineCc: car.cc || raw.engineCc || null,
      color: car.color,
      exteriorColor: car.color,
      location: sr.label,
      showroomId: car.showroomId,
      image: isPlaceholderMedia(car.image) ? '' : car.image,
      coverImageUrl: isPlaceholderMedia(car.image) ? '' : car.image,
      coverPhotoId: isPlaceholderMedia(car.image) ? '' : (car.coverPhotoId || ''),
      focalX: car.focalX,
      focalY: car.focalY,
      zoom: car.zoom,
      highlights: car.highlights,
      auctionReport: serializeCmsAuctionReport(car, raw),
      gallery: serializeCmsGallery(car),
    };
  }

  const BOOT_CMS_DOC = (window.CMS_DATA && Array.isArray(window.CMS_DATA.vehicles)) ? window.CMS_DATA : null;
  const INITIAL_VEHICLES = BOOT_CMS_DOC ? BOOT_CMS_DOC.vehicles.map(mapCmsVehicle) : structuredClone(DEFAULT_VEHICLES);

  const state = {
    vehicles: INITIAL_VEHICLES,
    deletedVehicles: [],
    publicDocument: BOOT_CMS_DOC,
    ownerVehicles: [],
    cmsDocument: BOOT_CMS_DOC,
    publishedDocument: BOOT_CMS_DOC ? structuredClone(BOOT_CMS_DOC) : null,
    draftRevision: 0,
    heroId: INITIAL_VEHICLES[0]?.id || null,
    lang: window.DannyLang?.get?.() || loadPref(LANG_KEY, 'en'),
    theme: loadPref(THEME_KEY, 'obsidian'),
    ownerAuthed: false,
    ownerMode: false,
    publishing: false,
    category: 'All',
    statusFilter: 'all',
    search: '',
    sort: 'featured',
    maxBudgetFilter: null,
    maxPrice: null,
    showroomFilter: null,
    savedIds: loadSavedIds(),
    savedOnly: false,
    compareIds: [],
    activeDetailId: null,
    activeEditId: null,
    activeEditPhotoIdx: 0,
    editSnapshot: null,
    editIsNew: false,
    editDirty: false,
    editAuctionChanged: false,
    editPrevHeroId: null,
    tintSize: 'Standard',
    tintId: 'xpel-titan',
    activeLocId: 'mai-auto',
    mapStyle: 'dark',
    mapZoom: 16,
    userCoords: null,
    layoutMode: 'grid',
    splitCompareActive: false,
    detailFitMode: 'fill',
    galleryCat: 'All',
    galleryIdx: 0,
    siteConfig: loadSiteConfig(),
    undoStack: null,
    hiddenLandingVehicle: window.CMS_DATA?.hiddenLandingVehicle ? mapCmsVehicle(window.CMS_DATA.hiddenLandingVehicle) : null,
  };

  function findCarForDetail(carId) {
    if (!carId) return null;
    const active = state.vehicles.find((v) => v.id === carId);
    if (active) return active;
    if (state.hiddenLandingVehicle && state.hiddenLandingVehicle.id === carId) return state.hiddenLandingVehicle;
    return null;
  }

  // === CLOUDFLARE WORKER LIVE DATA & SERVER-SIDE AUTH ===
  // The buyer surface always reads state.vehicles. Edits use a separate,
  // authenticated working set; closing Admin is never an implicit publish.
  let ownerSessionPending = true;
  let ownerSessionToken = 0;
  let publicReadVersion = 0;
  const isWebsiteListing = (row) => Boolean(row && !row.websiteHidden &&
    (row.status === 'available' || row.status === 'reserved' ||
      (row.status === 'sold' && state.publishedDocument?.homepage?.showSoldVehicles)));

  function hydrateAdmin(payload) {
    const published = payload?.published?.document || state.publicDocument || { vehicles: [] };
    const draft = payload?.draft?.document || published;
    if (!Array.isArray(draft.vehicles) || !Array.isArray(published.vehicles)) return false;
    state.cmsDocument = structuredClone(draft);
    state.publishedDocument = structuredClone(published);
    state.draftRevision = Number(payload?.draft?.revision ?? 0);
    const byId = new Map(published.vehicles.map(v => [v.id, v]));
    for (const v of draft.vehicles) byId.set(v.id, v);
    const rows = [...byId.values()];
    state.ownerVehicles = rows.filter(v => !v.websiteHidden && v.status !== 'archived').map(mapCmsVehicle);
    state.deletedVehicles = [];
    syncArchivedVehiclesFromCms({ vehicles: rows });
    return true;
  }

  function clearAdminSession() {
    ownerSessionToken++;
    state.ownerAuthed = state.ownerMode = false;
    state.ownerVehicles = [];
    state.deletedVehicles = [];
    state.draftRevision = 0;
    state.cmsDocument = state.publicDocument;
    state.publishedDocument = state.publicDocument ? structuredClone(state.publicDocument) : null;
    state.activeEditId = state.editSnapshot = null;
    state.editIsNew = state.editDirty = false;
    adminFilter = 'all';
    document.getElementById('adminPanelModal')?.remove?.();
    document.getElementById('ownerGalleryStrip').innerHTML = '';
    document.getElementById('ownerPreviewImg').removeAttribute?.('src');
    closeAllModals();
    syncAuthChrome(); renderHero(); renderGrid();
  }

  async function loadLivePublishedData(force = false) {
    if (!force && window.CMS_CONTENT_CURRENT && state.publicDocument) return;
    const version = ++publicReadVersion;
    try {
      const qKey = new URLSearchParams(location.search).get('vehicle') || new URLSearchParams(location.search).get('car') || '';
      const pubEndpoint = qKey ? `/api/content/published?resolveHiddenVehicle=${encodeURIComponent(qKey)}` : '/api/content/published';
      const res = await fetch(pubEndpoint, { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      const doc = data?.document || data;
      if (doc && Array.isArray(doc.vehicles) && version === publicReadVersion) {
        state.publicDocument = doc;
        if (!state.ownerAuthed) {
          state.cmsDocument = doc;
          state.publishedDocument = structuredClone(doc);
        }
        state.vehicles = doc.vehicles.map(mapCmsVehicle);
        state.hiddenLandingVehicle = doc.hiddenLandingVehicle ? mapCmsVehicle(doc.hiddenLandingVehicle) : null;
        state.heroId = state.vehicles[0]?.id || null;
        renderCategories(); renderHero(); renderGrid(); updateBudgetBento(); renderDeliveries(); renderLocations();
        if (!state.activeDetailId && !/^#(?:admin$|edit=)/.test(location.hash)) checkDeepLink();
      }
    } catch (e) {}
  }

  async function checkServerSession() {
    const token = ++ownerSessionToken;
    try {
      const res = await fetch('/api/owner/content', { credentials: 'same-origin' });
      const payload = res.ok ? await res.json() : null;
      if (token !== ownerSessionToken) return false;
      if (res.ok && hydrateAdmin(payload)) {
        state.ownerAuthed = true;
        state.ownerMode = true;
        syncAuthChrome(); renderHero(); renderGrid(); renderAdminPanel();
        return true;
      }
    } catch (e) {}
    if (token === ownerSessionToken) {
      state.ownerAuthed = false;
      state.ownerMode = false;
      syncAuthChrome();
    }
    return false;
  }

  // Reconcile only the car acknowledged by the server, never another draft.
  function updatePublicRow(id, index = state.vehicles.length) {
    ++publicReadVersion;
    const raw = state.publishedDocument?.vehicles?.find(v => v.id === id);
    const previous = state.vehicles.findIndex(v => v.id === id);
    if (previous !== -1) state.vehicles.splice(previous, 1);
    if (isWebsiteListing(raw)) {
      const row = mapCmsVehicle(raw);
      state.vehicles.splice(previous < 0 ? Math.min(index, state.vehicles.length) : previous, 0, row);
    }
    if (!state.vehicles.some(v => v.id === state.heroId)) state.heroId = state.vehicles[0]?.id || null;
  }

  async function compressImageForUpload(file, maxEdge = 1600, quality = 0.85) {
    if (!file || (file.type && !/^image\//i.test(file.type))) return file;
    try {
      let srcW = 0, srcH = 0, drawSource = null, cleanup = () => {};
      if (typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(file);
        srcW = bmp.width; srcH = bmp.height; drawSource = bmp;
        cleanup = () => { try { bmp.close(); } catch (e) {} };
      } else {
        const url = URL.createObjectURL(file);
        const im = await new Promise((resolve, reject) => {
          const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url;
        });
        srcW = im.naturalWidth; srcH = im.naturalHeight; drawSource = im;
        cleanup = () => URL.revokeObjectURL(url);
      }
      const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
      const w = Math.max(1, Math.round(srcW * scale)), h = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(drawSource, 0, 0, w, h);
      cleanup();
      let blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', quality));
      if (!blob || blob.type !== 'image/webp') {
        blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
      }
      if (blob && blob.size > 0 && (blob.size < file.size || scale < 1)) return blob;
    } catch (e) {}
    return file;
  }
  async function uploadMediaToCloudflare(file, maxEdge = 1600, quality = 0.85) {
    try {
      const payload = await compressImageForUpload(file, maxEdge, quality);
      const mime = payload.type || file.type || 'image/webp';
      const res = await fetch('/api/owner/media', { method: 'POST', headers: { 'Content-Type': mime }, body: payload, credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        if (data.url) {
          if (payload && typeof payload.size === 'number' && payload.size > 0) imageSizeCache.set(data.url, payload.size);
          return data.url;
        }
      }
    } catch (e) {}
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsDataURL(file);
    });
  }

  async function saveDraftToCloudflare(opts = {}) {
    if (!state.ownerAuthed) return { ok: false, error: 'Please sign in first.' };
    const { vehicleId = null, editedFields = null, cmsFields = null, isNew = false } = opts || {};
    const car = state.ownerVehicles.find((v) => v.id === vehicleId) || null;
    if (!car) return { ok: false, error: 'Vehicle not found.' };
    const updatedCmsCar = toCmsVehicle(car, isNew ? null : editedFields);
    const isFieldPatch = Boolean(!isNew && Array.isArray(cmsFields) && cmsFields.length);
    const scope = isFieldPatch
      ? { collection: 'vehicles', id: vehicleId, fields: cmsFields }
      : { collection: 'vehicles', id: vehicleId };
    const patchObj = isFieldPatch
      ? Object.fromEntries(cmsFields.filter((k) => Object.prototype.hasOwnProperty.call(updatedCmsCar, k)).map((k) => [k, updatedCmsCar[k]]))
      : null;
    const payload = isFieldPatch
      ? { baseRevision: state.draftRevision, scope, patch: patchObj }
      : { baseRevision: state.draftRevision, scope, item: updatedCmsCar };
    try {
      const res = await fetch('/api/owner/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      if (res.status === 409) {
        const err = await res.json().catch(() => ({}));
        const msg = err.error || 'A newer edit exists. Reload before saving to avoid overwriting it.';
        showToast(msg);
        return { ok: false, conflict: true, error: msg };
      }
      if (res.status === 401) {
        clearAdminSession();
        const msg = 'Session expired — please sign in again';
        showToast(msg);
        return { ok: false, error: msg };
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err.error || 'Could not save draft.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      const okData = await res.json().catch(() => ({}));
      if (okData.revision != null) state.draftRevision = Number(okData.revision);
      if (!state.cmsDocument) state.cmsDocument = { vehicles: [], stories: [], homepage: {}, profile: { name: 'Danny', phone: WA_PHONE }, finance: {}, articles: [], tintPackages: [] };
      const list = Array.isArray(state.cmsDocument.vehicles) ? state.cmsDocument.vehicles : [];
      const docIdx = list.findIndex((x) => x && x.id === vehicleId);
      if (isFieldPatch && patchObj && docIdx >= 0) {
        list[docIdx] = { ...list[docIdx], ...structuredClone(patchObj) };
        car._raw = { ...(car._raw || {}), ...structuredClone(patchObj) };
      } else if (docIdx >= 0) {
        list[docIdx] = structuredClone(updatedCmsCar);
        car._raw = structuredClone(updatedCmsCar);
      } else {
        list.push(structuredClone(updatedCmsCar));
        car._raw = structuredClone(updatedCmsCar);
      }
      state.cmsDocument.vehicles = list;
      delete car._localUnsaved;
      delete car._newAuctionReport;
      const sid = getVehicleStockId(car) || car.id;
      showToast(`Draft saved · Stock #${sid} (not live yet)`);
      renderAdminPanel();
      return { ok: true, revision: state.draftRevision };
    } catch (e) {
      showToast('Network error while saving draft');
      return { ok: false, error: 'Network error while saving draft.' };
    }
  }

  const formatRM = (n) => 'RM ' + Math.max(0, Math.round(Number(n) || 0)).toLocaleString('en-MY');
  const formatPrice = (n) => (Number(n) > 0 ? formatRM(n) : 'Enquire');
  const rmAnimMap = new WeakMap();
  function animateRMValue(el, toVal, opts = {}) {
    if (!el) return;
    const { suffixHtml = '', prefixText = '', suffixText = '', fallback = 'Enquire', animate = true, duration = 420 } = opts;
    const prev = rmAnimMap.get(el);
    if (prev && prev.raf) cancelAnimationFrame(prev.raf);
    const target = Number(toVal) || 0;
    const renderVal = (v) => {
      const formatted = `${prefixText}${formatRM(v)}${suffixText}`;
      if (suffixHtml) el.innerHTML = formatted + suffixHtml;
      else el.textContent = formatted;
    };
    if (target <= 0) {
      rmAnimMap.set(el, { val: 0, raf: 0 });
      el.textContent = fallback;
      return;
    }
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fromVal = prev && typeof prev.val === 'number' ? prev.val : 0;
    if (!animate || reduced || fromVal <= 0 || fromVal === target) {
      rmAnimMap.set(el, { val: target, raf: 0 });
      renderVal(target);
      return;
    }
    const start = performance.now();
    const stateObj = { val: fromVal, raf: 0 };
    rmAnimMap.set(el, stateObj);
    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - p, 4);
      const cur = Math.round(fromVal + (target - fromVal) * ease);
      stateObj.val = cur;
      renderVal(cur);
      if (p < 1) {
        stateObj.raf = requestAnimationFrame(step);
      } else {
        stateObj.val = target;
        stateObj.raf = 0;
        renderVal(target);
      }
    };
    stateObj.raf = requestAnimationFrame(step);
  }
  function triggerDetailGlide(el, dir, delayClass = '') {
    if (!el || !dir) return;
    el.classList.remove('detail-glide-next', 'detail-glide-prev', 'detail-glide-d1', 'detail-glide-d2', 'detail-glide-d3');
    void el.offsetWidth;
    el.classList.add(dir > 0 ? 'detail-glide-next' : 'detail-glide-prev');
    if (delayClass) el.classList.add(delayClass);
  }
  const calcMonthly = (price, down, yrs, rate) => {
    const fin = state.publishedDocument?.finance || {};
    const d = down ?? (Number.isFinite(Number(fin.downPayment)) ? Number(fin.downPayment) : 10);
    const y = yrs ?? (Number.isFinite(Number(fin.tenure)) ? Number(fin.tenure) : 9);
    const rt = rate ?? (Number.isFinite(Number(fin.rate)) ? Number(fin.rate) : 2.5);
    const p = Number(price) || 0;
    if (p <= 0) return 0;
    const loan = p * (1 - d / 100);
    const months = Math.max(1, y * 12);
    const method = String(fin.method || 'reducing').toLowerCase();
    if (method === 'flat') return Math.round((loan + loan * (rt / 100) * y) / months);
    const r = Math.pow(1 + rt / 100, 1 / 12) - 1;
    if (r <= 0) return Math.round(loan / months);
    return Math.round((loan * r) / (1 - Math.pow(1 + r, -months)));
  };
  const calcRoadTax = (car) => {
    let cc = Number(car.cc) || 0;
    if (!cc && car.engine) { const m = String(car.engine).match(/(\d+\.\d+)\s*L/i); if (m) cc = Math.round(parseFloat(m[1]) * 1000); }
    if (!cc) return null;
    const nonSaloon = /mpv|suv|crossover/i.test(car.category || '');
    if (cc <= 1600) return nonSaloon ? 20 : 90;
    if (cc <= 1800) return Math.round(200 + (cc - 1600) * 0.4);
    if (cc <= 2000) return Math.round(280 + (cc - 1800) * 0.5);
    if (cc <= 2500) return Math.round(380 + (cc - 2000) * 1.0);
    if (cc <= 3000) return Math.round(880 + (cc - 2500) * 2.5);
    return Math.round(2130 + (cc - 3000) * 4.5);
  };
  const SERVICE_COPY = {
    en: { tintTitle: 'Window tint', tintFilm: 'Choose a film', tintNotice: 'Illustration only. Shade does not indicate heat rejection or JPJ compliance.', budgetView: 'View matching cars', deliveriesTitle: 'Handovers', previewMap: 'Preview map', downLabel: 'down', yearsLabel: 'yr' },
    zh: { tintTitle: '汽车隔热膜', tintFilm: '隔热膜配套', tintNotice: '仅供示意。深浅不代表隔热性能或是否符合 JPJ 规定。', budgetView: '查看符合预算的现车', deliveriesTitle: '交车实拍', previewMap: '预览地图', downLabel: '首付', yearsLabel: '年' },
    ms: { tintTitle: 'Tint cermin', tintFilm: 'Pilih pakej', tintNotice: 'Ilustrasi sahaja. Warna bukan ukuran penolakan haba atau pematuhan JPJ.', budgetView: 'Lihat kereta sepadan', deliveriesTitle: 'Serahan', previewMap: 'Pratonton peta', downLabel: 'deposit', yearsLabel: 'thn' },
  };
  const VISIT_COPY = {
    en: {
      visitTitle: 'Showrooms', copyAddress: 'Copy address', copied: 'Address copied', viewHere: 'View cars',
      nearest: 'Find nearest', locating: 'Locating…', unavailable: 'Location unavailable', permission: 'Allow location access to find the nearest showroom.',
      mapArea: 'Area', mapClose: 'Close-up', mapDark: 'Dark', mapStreet: 'Street', mapSatellite: 'Satellite',
      contactHours: 'Mon–Sat 10am–5pm · Sun 11am–4pm', open: 'Open now', appointment: 'By appointment', call: 'Call Danny',
      prevHandover: 'Previous handover', nextHandover: 'Next handover',
    },
    ms: {
      visitTitle: 'Bilik pameran', copyAddress: 'Salin alamat', copied: 'Alamat disalin', viewHere: 'Lihat kereta',
      nearest: 'Cari terdekat', locating: 'Mencari lokasi…', unavailable: 'Lokasi tidak tersedia', permission: 'Benarkan akses lokasi untuk cari bilik pameran terdekat.',
      mapArea: 'Kawasan', mapClose: 'Dekat', mapDark: 'Gelap', mapStreet: 'Jalan', mapSatellite: 'Satelit',
      contactHours: 'Isn–Sab 10 pagi–5 ptg · Ahd 11 pagi–4 ptg', open: 'Buka sekarang', appointment: 'Dengan janji temu', call: 'Hubungi Danny',
      prevHandover: 'Serahan sebelumnya', nextHandover: 'Serahan seterusnya',
    },
    zh: {
      visitTitle: '展厅位置', copyAddress: '复制地址', copied: '已复制地址', viewHere: '查看现车',
      nearest: '查找最近的展厅', locating: '正在定位…', unavailable: '无法获取位置', permission: '请允许定位以查找最近的展厅。',
      mapArea: '周边', mapClose: '近景', mapDark: '深色', mapStreet: '街道', mapSatellite: '卫星',
      contactHours: '周一至周六 10:00–17:00 · 周日 11:00–16:00', open: '营业中', appointment: '请先预约', call: '致电 Danny',
      prevHandover: '上一张交车照', nextHandover: '下一张交车照',
    },
  };
  const t = (k) => I18N[state.lang]?.[k] || SERVICE_COPY[state.lang]?.[k] || VISIT_COPY[state.lang]?.[k] || I18N.en[k] || SERVICE_COPY.en[k] || VISIT_COPY.en[k] || k;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const statusPillClass = (st) => st === 'In Stock' ? 'status-pill-stock' : st === 'Booked' ? 'status-pill-booked' : 'status-pill-sold';
  const statusDotColor = (st) => st === 'In Stock' ? 'bg-emerald-400' : st === 'Booked' ? 'bg-amber-400' : 'bg-rose-400';
  const cleanAttrVal = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();
  function getAttributionContext() {
    try {
      const params = new URLSearchParams(location.search || '');
      const utmSource = cleanAttrVal(params.get('utm_source') || (params.has('fbclid') ? 'facebook' : '')).slice(0, 24);
      const utmMedium = cleanAttrVal(params.get('utm_medium') || '').slice(0, 24);
      const utmCampaign = cleanAttrVal(params.get('utm_campaign') || '').slice(0, 32);
      const utmContent = cleanAttrVal(params.get('utm_content') || '').slice(0, 32);
      const vehicleId = cleanAttrVal(params.get('vehicle') || params.get('car') || (String(location.pathname || '').match(/\/(?:vehicle|stock)\/([^/?#]+)/i)?.[1] || '')).slice(0, 64);
      if (typeof sessionStorage !== 'undefined' && (utmSource || utmCampaign || utmContent)) {
        sessionStorage.setItem('danny-ad-attribution', JSON.stringify({ s: utmSource, m: utmMedium, c: utmCampaign, k: utmContent }));
      }
      const saved = (typeof sessionStorage !== 'undefined' ? JSON.parse(sessionStorage.getItem('danny-ad-attribution') || 'null') : null) || {};
      return {
        utmSource: utmSource || saved.s || '',
        utmMedium: utmMedium || saved.m || '',
        utmCampaign: utmCampaign || saved.c || '',
        utmContent: utmContent || saved.k || '',
        vehicleId,
      };
    } catch (e) {
      return { utmSource: '', utmMedium: '', utmCampaign: '', utmContent: '', vehicleId: '' };
    }
  }
  async function recordHomepageVisit() {
    try {
      if (new URLSearchParams(location.search).has('local-preview')) return;
      const key = 'danny-visit-session', now = Date.now();
      let session = null;
      try { session = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
      if (!session || now - session.started > 1800000) session = { id: ((typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') ? crypto.randomUUID() : '00000000-0000-4000-8000-' + String(Date.now()).slice(-12)), started: now };
      const { utmSource, utmCampaign, vehicleId } = getAttributionContext();
      const visitSignature = `${utmSource}|${utmCampaign}|${vehicleId}`;
      try { localStorage.setItem(key, JSON.stringify(session)); } catch (e) {}
      if (session.sent && (!visitSignature || session.lastSig === visitSignature)) return;
      const payload = { id: session.id };
      if (utmSource) payload.s = utmSource.slice(0, 24);
      if (utmCampaign) payload.c = utmCampaign.slice(0, 32);
      if (vehicleId) payload.v = vehicleId.slice(0, 48);
      const res = await fetch('/api/analytics/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(payload), keepalive: true });
      if (res.ok) { session.sent = true; session.lastSig = visitSignature; try { localStorage.setItem(key, JSON.stringify(session)); } catch (e) {} }
    } catch (e) {}
  }
  function recordWhatsappLead(vehicleId = '') {
    try {
      if (new URLSearchParams(location.search).has('local-preview')) return;
      const ctx = getAttributionContext();
      let sessionId = '';
      try { sessionId = JSON.parse(localStorage.getItem('danny-visit-session') || 'null')?.id || ''; } catch (e) {}
      const payload = { event: 'whatsapp_lead', id: sessionId || ((typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') ? crypto.randomUUID() : '00000000-0000-4000-8000-' + String(Date.now()).slice(-12)) };
      if (ctx.utmSource) payload.s = ctx.utmSource.slice(0, 24);
      if (ctx.utmCampaign) payload.c = ctx.utmCampaign.slice(0, 32);
      const v = vehicleId || ctx.vehicleId || state.activeDetailId || '';
      if (v) payload.v = String(v).slice(0, 64);
      fetch('/api/analytics/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(payload), keepalive: true }).catch(() => {});
    } catch (e) {}
  }
  function getVehicleStockId(car) {
    return String(car?.stockId || car?._raw?.stockId || '').trim();
  }
  function buildVehicleListingUrl(car) {
    if (!car || !car.id) return '';
    const origin = (typeof location !== 'undefined' && location.origin && location.origin !== 'null') ? location.origin : 'https://danny.stocklist.workers.dev';
    const pathname = (typeof location !== 'undefined' && location.pathname) ? location.pathname : '/';
    return `${origin}${pathname}?vehicle=${encodeURIComponent(car.id)}`;
  }
  function buildVehicleWhatsappText(car, loanSummary = '') {
    const stockId = getVehicleStockId(car);
    const stockPart = stockId ? ` (Stock #${stockId})` : '';
    const listingUrl = buildVehicleListingUrl(car);
    const isSold = String(car?.status || '').toLowerCase() === 'sold';
    const hasPrice = Number(car?.price) > 0;
    let text;
    if (isSold) {
      text = `Hi Danny, I saw the ${car.year} ${car.brand} ${car.model}${stockPart} is sold. Do you have similar stock?`;
    } else if (!hasPrice) {
      text = `Hi Danny, interested in the ${car.year} ${car.brand} ${car.model}${stockPart}. Please share the price.`;
    } else {
      text = `Hi Danny, interested in the ${car.year} ${car.brand} ${car.model}${stockPart} — ${formatRM(car.price)}.`;
      if (loanSummary) text += ` ${loanSummary}`;
    }
    if (listingUrl) text += `\nListing: ${listingUrl}`;
    return text;
  }
  const waUrl = (txt) => {
    let msg = String(txt ?? '');
    if (!msg.includes('\n[Ref: ')) {
      const ctx = getAttributionContext();
      const tag = [ctx.utmSource, ctx.utmCampaign].filter(Boolean).join(' · ');
      if (tag) msg = `${msg}\n[Ref: ${tag}]`;
    }
    return `https://wa.me/${state.siteConfig.whatsapp || WA_PHONE}?text=${encodeURIComponent(msg)}`;
  };

  let toastTimer = null;
  function showToast(msg, undoFn = null) {
    const el = document.getElementById('toast');
    const uBtn = document.getElementById('toastUndoBtn');
    document.getElementById('toastText').textContent = msg;
    state.undoStack = undoFn;
    const sep = document.getElementById('toastSep');
    if (sep) sep.classList.toggle('hidden', !undoFn);
    uBtn.classList.toggle('hidden', !undoFn);
    uBtn.disabled = false;
    el.classList.remove('opacity-0', 'translate-y-2');
    el.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.add('opacity-0', 'translate-y-2'); el.classList.remove('opacity-100', 'translate-y-0'); state.undoStack = null; }, undoFn ? 12000 : 2800);
  }
  document.getElementById('toastUndoBtn').addEventListener('click', async () => {
    const fn = state.undoStack;
    if (typeof fn !== 'function') return;
    state.undoStack = null;
    const uBtn = document.getElementById('toastUndoBtn');
    if (uBtn) { uBtn.disabled = true; uBtn.classList.add('hidden'); }
    clearTimeout(toastTimer);
    const result = await fn();
    if (result === undefined) showToast('Restored');
  });

  function copyText(text, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(msg)).catch(() => fallbackCopy(text, msg));
    } else fallbackCopy(text, msg);
  }
  function fallbackCopy(text, msg) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); showToast(msg); } catch (e) {}
    document.body.removeChild(ta);
  }

  function applySiteConfig() {
    const c = state.siteConfig;
    document.getElementById('siteBrandTitle').textContent = c.brandTitle;
    document.getElementById('siteBrandSub').textContent = c.brandSub;
    updateOpenStatus();
    if (c.portrait) document.getElementById('dannyPortraitImg').src = c.portrait;
    document.getElementById('navPublicWhatsapp').href = `https://wa.me/${c.whatsapp}`;
    const contact = document.getElementById('dannyContactLink');
    if (contact && c.whatsapp) contact.href = document.getElementById('navPublicWhatsapp').href;
    document.getElementById('bentoBudgetTile').classList.toggle('hidden', !c.showBudget);
    document.getElementById('bentoHandoversTile').classList.toggle('hidden', !c.showHandovers || !getDeliveries().length);
    document.getElementById('bentoTintTile').classList.toggle('hidden', !c.showTint);
    document.getElementById('location').classList.toggle('hidden', !c.showMap);
    const footer = document.querySelector('footer[data-dr-footer]');
    if (footer) {
      footer.querySelector('[href="#bentoTintTile"]').hidden = !c.showTint;
      footer.querySelector('[href="#location"]').hidden = !c.showMap;
      syncFooterChat();
    }
  }

  function updateOpenStatus() {
    const { hours, whatsapp } = state.siteConfig;
    const call = document.getElementById('dannyCallLink');
    // Keep Call, the printed number and WhatsApp tied to the same contact.
    const phone = String(whatsapp || WA_PHONE).replace(/[^0-9]/g, '');
    const display = ('+' + phone).replace(/^\+60(1\d)(\d{3,4})(\d{4})$/, '0$1-$2 $3');
    call.href = 'tel:+' + phone;
    call.setAttribute('aria-label', t('call') + ' ' + display);
    const number = call.querySelector('span');
    if (number) number.textContent = display;
    const regular = hours === DEFAULT_HOURS;
    document.getElementById('siteHoursText').textContent = regular ? t('contactHours') : hours;
    // The owner's free-text override may be different. Never invent an open status for it.
    const dot = document.getElementById('liveOpenDot');
    const label = document.getElementById('liveOpenLabel');
    dot.hidden = label.hidden = !regular;
    if (!regular) return;
    const myt = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kuala_Lumpur' }));
    const open = myt.getDay() === 0 ? (myt.getHours() >= 11 && myt.getHours() < 16) : (myt.getHours() >= 10 && myt.getHours() < 17);
    dot.className = open ? 'contact-open' : 'contact-appointment';
    label.textContent = open ? t('open') : t('appointment');
  }

  let iconRaf = 0;
  function scheduleIcons() {
    if (!window.lucide || iconRaf) return;
    iconRaf = requestAnimationFrame(() => { iconRaf = 0; try { lucide.createIcons(); } catch (e) {} });
  }

  let themeTransitionTimer = null;
  let themeViewTransitionActive = false;
  function applyTheme(theme, animate = false) {
    const valid = ['obsidian', 'titanium', 'porcelain'].includes(theme) ? theme : 'obsidian';
    state.theme = valid;
    const root = document.documentElement;
    root.classList.toggle('dark', valid !== 'porcelain');
    root.classList.toggle('theme-titanium', valid === 'titanium');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', valid === 'porcelain' ? '#f5f4f0' : valid === 'titanium' ? '#0b0a09' : '#050507');
    const m = document.getElementById('themeIconMoon'), sp = document.getElementById('themeIconSparkle'), su = document.getElementById('themeIconSun');
    [m, sp, su].forEach((ic) => { if (ic) ic.classList.remove('theme-icon-pop'); });
    if (m) m.classList.toggle('hidden', valid !== 'obsidian');
    if (sp) sp.classList.toggle('hidden', valid !== 'titanium');
    if (su) su.classList.toggle('hidden', valid !== 'porcelain');
    if (animate) {
      const activeIcon = valid === 'obsidian' ? m : valid === 'titanium' ? sp : su;
      if (activeIcon) activeIcon.classList.add('theme-icon-pop');
    }
    savePref(THEME_KEY, valid);
    if (state.mapStyle !== 'satellite') { state.mapStyle = valid === 'porcelain' ? 'street' : 'dark'; updateGoogleMap(false); }
  }

  function triggerThemeSwitch(nextTheme) {
    const root = document.documentElement;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { applyTheme(nextTheme, false); return; }
    if (typeof document.startViewTransition === 'function' && !themeViewTransitionActive) {
      themeViewTransitionActive = true;
      try {
        const vt = document.startViewTransition(() => { applyTheme(nextTheme, true); });
        Promise.resolve(vt.finished).finally(() => { themeViewTransitionActive = false; });
        return;
      } catch (e) {
        themeViewTransitionActive = false;
      }
    }
    clearTimeout(themeTransitionTimer);
    root.classList.add('theme-transitioning');
    applyTheme(nextTheme, true);
    themeTransitionTimer = setTimeout(() => { root.classList.remove('theme-transitioning'); }, 240);
  }

  function syncFooterChat() {
    const chat = document.getElementById('footerChat');
    if (!chat) return;
    chat.hidden = !state.siteConfig.whatsapp;
    chat.href = waUrl(detailText('Hi Danny, which cars are available to view?', 'Danny，你好！请问目前有哪些现车可以看？', 'Hai Danny, kereta mana yang boleh saya lihat sekarang?'));
  }

  function applyLanguage() {
    syncFooterChat();
    const labels = stockCopy();
    for (const [id, name] of [['statusFilter', labels.status], ['sortSelect', labels.sort]]) {
      const select = document.getElementById(id);
      select.setAttribute('aria-label', name);
      for (const option of select.options || []) option.textContent = labels[id][option.value] || option.textContent;
      syncAppleSelect(select);
    }
    const layout = document.getElementById('layoutMorphBtn');
    layout.title = labels.layout;
    layout.setAttribute('aria-label', labels.layout);
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const act = btn.dataset.lang === state.lang;
      btn.className = 'lang-btn px-2.5 py-1 rounded-full transition-all ' + (act ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm' : 'text-[var(--text-secondary)]');
    });
    updateOpenStatus();
    document.getElementById('deliveryPrev').setAttribute('aria-label', t('prevHandover'));
    document.getElementById('deliveryNext').setAttribute('aria-label', t('nextHandover'));
    const searchInput = document.getElementById('searchInput');
    searchInput.placeholder = labels.hint;
    const ceiling = document.getElementById('stockMaxPrice');
    ceiling.placeholder = labels.maxPrice;
    ceiling.setAttribute('aria-label', labels.maxPrice);
    if (ceiling.validity?.customError) setStockPriceError(labels.invalidPrice);
    searchInput.setAttribute('aria-label', t('searchStock'));
    document.getElementById('clearFiltersBtn').textContent = labels.clear;
    renderCompareDock();
    updateBudgetBento();
    renderLocations();
    document.getElementById('mobileLangBtn').textContent = state.lang === 'zh' ? '中文' : state.lang.toUpperCase();
  }

  const displayMake = (brand) => /^bmw$/i.test(brand) ? 'BMW' : brand;
  const displayTrim = (value) => String(value ?? '').split('·').map((part) => part.trim()).filter((part) => part && !/^(base|—|-)$/i.test(part)).join(' · ');

  function renderHero() {
    const car = state.vehicles.find((v) => v.id === state.heroId) || state.vehicles[0];
    const stage = document.getElementById('heroStageWrap');
    const dock = document.getElementById('heroSwitcherDock');
    const focusedSwitch = document.activeElement?.parentElement === dock ? document.activeElement.dataset.heroStep : '';
    stage.hidden = !car;
    document.getElementById('heroPrice').hidden = !car;
    dock.hidden = !car || state.vehicles.length < 2;
    document.getElementById('heroVehicleInfo').hidden = !car;
    document.getElementById('heroFallback').hidden = Boolean(car);
    document.getElementById('heroInspectBtn').hidden = !car;
    document.getElementById('heroWhatsappLink').hidden = !car;
    if (!car) {
      state.heroId = null;
      dock.textContent = '';
      document.getElementById('heroQuickEditBtn').classList.add('hidden');
      return;
    }
    state.heroId = car.id;
    const idx = state.vehicles.findIndex((v) => v.id === car.id);
    const img = document.getElementById('heroImage');
    const note = document.getElementById('heroPhotoNote');
    // Static snapshots keep framing on the chosen photo. Do not substitute
    // another gallery image, recrop the source or mutate the owner's values.
    const cover = car.gallery?.find(g => g.id && g.id === car.coverPhotoId && sameMediaUrl(g.src, car.image));
    const { focalX, focalY, zoom } = getPhotoFraming(car, cover || car.image);
    const focal = `${focalX}% ${focalY}%`;
    img.alt = `${displayMake(car.brand)} ${car.model}`;
    img.style.objectPosition = focal;
    img.style.transformOrigin = focal;
    img.style.transform = `scale(${zoom / 100})`;
    img.className = 'w-full h-full object-cover';
    note.textContent = ({ zh: '暂时没有照片', ms: 'Gambar tidak tersedia' })[state.lang] || 'Photo unavailable';
    const heroSrc = isPlaceholderMedia(car.image) ? '' : car.image;
    // Do not show the previous car under a newly selected stock ID and price.
    if (img.getAttribute('src') !== heroSrc) {
      const settle = () => {
        if (img.getAttribute('src') !== heroSrc || !img.complete) return;
        note.hidden = img.naturalWidth > 0;
        img.dataset.heroLandscape = String(img.naturalWidth > 0 && img.naturalWidth / img.naturalHeight >= 1.25);
        img.removeAttribute('aria-busy');
        if (!note.hidden) img.dataset.missing = '';
      };
      note.hidden = Boolean(heroSrc);
      delete img.dataset.missing;
      delete img.dataset.heroLandscape;
      img.onload = img.onerror = settle;
      if (heroSrc) {
        img.setAttribute('aria-busy', 'true');
        img.src = heroSrc;
        if (img.complete) settle();
      } else {
        img.removeAttribute('src');
        img.removeAttribute('aria-busy');
        img.dataset.missing = '';
      }
    }
    const badge = document.getElementById('heroStatusBadge');
    badge.dataset.status = car.status;
    badge.textContent = statusLabel(car.status);
    document.getElementById('heroOriginBadge').textContent = car.year || '';
    document.getElementById('heroBrand').textContent = displayMake(car.brand);
    const title = document.getElementById('heroTitle');
    title.textContent = car.model;
    title.dataset.length = car.model.length > 12 ? 'long' : 'regular';
    document.getElementById('heroSubtitle').textContent = displayTrim(car.variant);
    const priceText = Number(car.price) > 0 ? formatPrice(car.price) : compareCopy().enquire;
    document.getElementById('heroPrice').textContent = priceText;
    document.getElementById('heroSpecMileage').textContent = car.mileage === '—' ? '' : car.mileage || '';
    const stockNo = getVehicleStockId(car);
    document.getElementById('heroStockSpec').hidden = !stockNo;
    document.getElementById('heroSpecStock').textContent = stockNo ? '#' + stockNo : '';
    document.getElementById('heroWhatsappLink').href = waUrl(buildVehicleWhatsappText(car));
    document.getElementById('heroQuickEditBtn').classList.toggle('hidden', !(state.ownerAuthed && state.ownerMode));

    // Only two controls, regardless of inventory size. Keep the selected stock
    // announcement available to a buyer navigating without seeing the photo.
    document.getElementById('hero').setAttribute('aria-label', t('featuredStock'));
    dock.setAttribute('aria-label', t('browseStock'));
    dock.innerHTML = `<button type="button" data-hero-step="-1" aria-label="${t('prevCar')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
      <span id="heroCounter"></span>
      <span class="sr-only" aria-live="polite" aria-atomic="true">${esc(displayMake(car.brand))} ${esc(car.model)} ${esc(stockNo)} · ${esc(priceText)}</span>
      <button type="button" data-hero-step="1" aria-label="${t('nextCar')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
    document.getElementById('heroCounter').textContent = `${String(idx + 1).padStart(2, '0')} / ${String(state.vehicles.length).padStart(2, '0')}`;
    if (focusedSwitch) dock.querySelector(`[data-hero-step="${focusedSwitch}"]`)?.focus({ preventScroll: true });
  }

  function stepHero(direction) {
    const n = state.vehicles.length;
    if (n < 2) return;
    const i = state.vehicles.findIndex((v) => v.id === state.heroId);
    state.heroId = state.vehicles[(i + n + direction) % n].id;
    renderHero();
  }

  function renderCategories() {
    const pills = document.getElementById('categoryPills');
    const cats = ['All', ...new Set(state.vehicles.map(v => v.category).filter(Boolean))];
    // If every car is in one category, the two choices would mean the same thing.
    pills.hidden = cats.length < 3 && state.category === 'All';
    pills.innerHTML = cats.map(cat => `<button type="button" data-cat="${esc(cat)}" aria-pressed="${state.category === cat}">${esc(stockCopy().categories[cat] || cat)}</button>`).join('');
  }

  const filterDefaults = { category: 'All', statusFilter: 'all', maxPrice: null, maxBudgetFilter: null, showroomFilter: null, savedOnly: false };
  function renderActiveStockFilters() {
    const c = stockCopy(), buttons = [];
    const count = state.vehicles.filter(car => state.savedIds.includes(car.id)).length;
    if (count) buttons.push(`<button type="button" id="toggleSavedOnlyBtn" aria-pressed="${state.savedOnly}"><span aria-hidden="true">♥</span> ${c.saved} (${count})</button>`);
    function add(key, label) {
      buttons.push(`<button type="button" data-clear-stock="${key}" aria-label="${esc(c.remove + ': ' + label)}">${esc(label)} <span aria-hidden="true">×</span></button>`);
    }
    if (state.category !== 'All') add('category', c.categories[state.category] || state.category);
    if (state.statusFilter !== 'all') add('statusFilter', statusLabel(state.statusFilter));
    if (state.maxPrice !== null) add('maxPrice', '≤ ' + formatRM(state.maxPrice));
    if (state.maxBudgetFilter) add('maxBudgetFilter', `≤ ${formatRM(state.maxBudgetFilter)}/${c.month}`);
    if (state.showroomFilter) add('showroomFilter', SHOWROOMS.find(sr => sr.id === state.showroomFilter)?.name || state.showroomFilter);
    const active = Object.keys(filterDefaults).filter(key => state[key] !== filterDefaults[key]).length;
    if (state.sort !== 'featured') add('sort', c.sortSelect[state.sort]);
    if (active > 1 || (active && state.search.trim())) buttons.push(`<button type="button" data-clear-stock="all">${c.clear}</button>`);
    document.getElementById('stockFilterToggle').classList.toggle('has-filters', Boolean(active || state.sort !== 'featured'));
    document.getElementById('activeStockFilters').innerHTML = buttons.join('');
    return active > 0 || Boolean(state.search.trim());
  }

  // Do not let the legacy editor's default year or showroom become a buyer-facing fact.
  function stockYear(car) {
    if (car._raw && !car._raw.manufactureYear && !car._raw.year) return null;
    return Number.isInteger(car.year) && car.year > 0 ? car.year : null;
  }
  function stockLocation(car) {
    const raw = car._raw;
    if (raw && !raw.showroomId) {
      const location = String(raw.location || '').trim();
      return SHOWROOMS.find(sr => sr.label === location)?.name || location;
    }
    return SHOWROOMS.find(sr => sr.id === car.showroomId)?.name || raw?.location || '';
  }
  function stockMileage(car) {
    const raw = car._raw?.mileageKm;
    const value = raw != null && raw !== '' ? String(raw) : String(car.mileage || '');
    const match = value.trim().match(/^([\d,]+(?:\.\d+)?)\s*(?:km)?$/i);
    return match ? Number(match[1].replaceAll(',', '')) : null;
  }
  function getFiltered() {
    const terms = state.search.trim().toLowerCase().replace(/#\s+/g, '#').split(/\s+/).filter(Boolean);
    const list = state.vehicles.filter(v => {
      if (state.category !== 'All' && v.category !== state.category) return false;
      if (state.statusFilter !== 'all' && v.status !== state.statusFilter) return false;
      if (state.maxPrice !== null && !(v.price > 0 && v.price <= state.maxPrice)) return false;
      if (state.maxBudgetFilter && (v.price <= 0 || calcMonthly(v.price) > state.maxBudgetFilter)) return false;
      if (state.showroomFilter && (v.showroomId || 'mai-auto') !== state.showroomFilter) return false;
      if (state.savedOnly && !state.savedIds.includes(v.id)) return false;
      if (!terms.length) return true;
      const stock = getVehicleStockId(v).toLowerCase();
      const text = [v.brand, v.model, v.variant, stockYear(v), v.color, v.engine, stockLocation(v), v._raw?.location, stock].join(' ').toLowerCase();
      return terms.every(s => s.startsWith('#') ? s.length > 1 && stock.includes(s.slice(1)) : text.includes(s));
    });
    if (state.sort === 'featured') return list;
    const value = state.sort === 'year-desc' ? stockYear : state.sort === 'mileage-asc' ? stockMileage : v => v.price > 0 ? v.price : null;
    const direction = state.sort.endsWith('-desc') ? -1 : 1;
    // An unpriced car is not the cheapest, and missing mileage is not zero.
    return list.sort((a, b) => {
      const av = value(a), bv = value(b);
      if (av == null || bv == null) return Number(av == null) - Number(bv == null);
      return direction * (av - bv);
    });
  }

  function stockFacts(car) {
    const c = compareCopy(), labels = stockCopy();
    const interiorOnly = car._raw?.interiorGrade && !car._raw.auctionGrade && !car._raw.grade;
    const km = stockMileage(car);
    const mileage = km != null ? km.toLocaleString('en-MY') + ' km' : car.mileage;
    const facts = [[c.year, stockYear(car)], [c.mileage, mileage], [interiorOnly ? labels.inside : labels.grade, car.grade]];
    return facts.map(([label, value]) => {
      const known = value && !/^(?:-|—|n\/?a|not (?:listed|provided))$/i.test(value);
      return `<div><dt>${label}</dt><dd>${known ? esc(value) : `<span class="sr-only">${c.unknown}</span><span aria-hidden="true">—</span>`}</dd></div>`;
    }).join('');
  }

  function updateStockEnquiry() {
    const c = stockCopy(), entries = [];
    const search = state.search.replace(/\s+/g, ' ').trim().slice(0, 120);
    const showroom = SHOWROOMS.find(sr => sr.id === state.showroomFilter)?.name;
    if (search) entries.push([c.searchDetail, search]);
    if (state.category !== 'All') entries.push([c.categoryDetail, c.categories[state.category] || state.category]);
    if (state.maxPrice > 0) entries.push([c.cashLimit, formatRM(state.maxPrice)]);
    if (state.maxBudgetFilter > 0) entries.push([c.monthlyLimit, formatRM(state.maxBudgetFilter)]);
    if (showroom) entries.push([c.showroomDetail, showroom]);
    if (state.statusFilter !== 'all') entries.push([c.status, statusLabel(state.statusFilter)]);
    const prompt = document.getElementById('stockEnquiryPrompt');
    const summary = document.getElementById('stockEnquirySummary');
    const link = document.getElementById('stockEnquiryLink');
    prompt.textContent = c.noMatchHelp;
    const details = entries.map(([label, value]) => label + ': ' + value);
    summary.textContent = details.join(' · ');
    summary.hidden = !details.length;
    link.textContent = c.askStock;
    link.href = waUrl([c.askOpening, ...details].join('\n'));
  }

  function renderGrid() {
    const list = getFiltered();
    const grid = document.getElementById('vehicleGrid'), empty = document.getElementById('emptyGridState');
    const filtered = renderActiveStockFilters();
    const pill = document.getElementById('liveStockPill');
    pill.textContent = filtered ? stockCopy().results(list.length) : `${state.vehicles.filter((v) => v.status === 'In Stock').length} ${t('available')}`;
    if (!list.length) {
      grid.innerHTML = '';
      const message = empty.querySelector('[data-i18n="noMatch"]');
      if (message) message.textContent = state.vehicles.length ? stockCopy().noMatch : stockCopy().empty;
      document.getElementById('clearFiltersBtn').hidden = !state.vehicles.length;
      updateStockEnquiry();
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');
    grid.innerHTML = list.map((car) => {
      const isComp = state.compareIds.includes(car.id), isSaved = state.savedIds.includes(car.id);
      const photoClass = car.status === 'In Stock' ? 'car-photo-instock' : 'car-photo-unavailable';
      const stockNo = getVehicleStockId(car);
      const locationName = stockLocation(car);
      const name = `${displayMake(car.brand)} ${car.model}`;
      const identity = esc(name + (stockNo ? ' #' + stockNo : ''));
      // The static build keeps owner framing on the gallery photo, not the car.
      const cover = car.gallery?.find(g => g.id && g.id === car.coverPhotoId && sameMediaUrl(g.src, car.image));
      const x = Number(cover?.focalX ?? car.focalX ?? 50), y = Number(cover?.focalY ?? car.focalY ?? 50);
      const zoom = Number(cover?.focalZoom ?? car.zoom ?? 100);
      return `<article class="showroom-card showroom-stock-card overflow-hidden flex flex-col" aria-label="${identity}">
        <div class="showroom-card-cover" data-open-detail="${esc(car.id)}">
          <span${car.image ? ' hidden' : ''}>${stockCopy().noPhoto}</span>
          <img ${car.image ? `src="${esc(car.image)}"` : 'hidden'} alt="${identity}" loading="lazy" decoding="async" class="card-img-zoom ${photoClass}" style="object-position:${x}% ${y}%;transform-origin:${x}% ${y}%;transform:scale(${zoom / 100});" />
        </div>
        <div class="showroom-card-badges">
          <span class="stock-status ${statusPillClass(car.status)}"><span class="w-1.5 h-1.5 rounded-full ${statusDotColor(car.status)}"></span>${esc(statusLabel(car.status))}</span>
          ${stockNo ? `<span class="showroom-card-stock">#${esc(stockNo)}</span>` : ''}
        </div>
        <div class="showroom-card-body">
          <div class="showroom-card-identity">
            <h3 class="showroom-card-title">${esc(name)}</h3>
            ${locationName ? `<p class="showroom-card-spec"><i data-lucide="map-pin" aria-hidden="true"></i>${esc(locationName)}</p>` : ''}
          </div>
          <dl class="showroom-card-facts">${stockFacts(car)}</dl>
          <div class="showroom-card-asking">
            <strong>${car.price > 0 ? formatPrice(car.price) : compareCopy().enquire}</strong>
            ${car.price > 0 ? `<small>${t('estimate')} ${formatRM(calcMonthly(car.price))}/${stockCopy().month}</small>` : ''}
          </div>
          <div class="showroom-card-actions">
            <button type="button" data-open-detail="${esc(car.id)}" class="showroom-primary" aria-label="${t('viewCar')}: ${identity}"><span>${t('viewCar')}</span><svg class="danny-diagonal-arrow" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12 12 4M6 4h6v6"/></svg></button>
            <button type="button" data-toggle-compare="${esc(car.id)}" class="showroom-card-button" aria-label="${t('compare')}: ${identity}" aria-pressed="${isComp}">${t('compare')}</button>
            <button type="button" data-toggle-save="${esc(car.id)}" class="showroom-card-button showroom-card-save" aria-label="${t('saveCar')}: ${identity}" aria-pressed="${isSaved}"><span aria-hidden="true">${isSaved ? '♥' : '♡'}</span></button>
          </div>
          ${state.ownerAuthed && state.ownerMode ? `<div class="pt-3 border-t border-dashed border-[var(--accent)]/40 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <button type="button" data-owner-edit="${esc(car.id)}" class="tap-target px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-bold flex items-center gap-1.5"><i data-lucide="sliders" class="w-3.5 h-3.5"></i><span>${t('adjust')}</span></button>
              <button type="button" data-owner-pin="${esc(car.id)}" class="tap-target px-3 rounded-xl bg-[var(--bg-subtle)] text-xs font-semibold">Preview hero</button>
            </div>
          </div>` : ''}
        </div>
      </article>`;
    }).join('');
    scheduleIcons();
  }

  function updateBudgetBento() {
    const budget = Number(document.getElementById('bentoBudgetSlider').value) || 4500;
    document.getElementById('bentoBudgetValue').textContent = formatRM(budget);
    const matches = state.vehicles.filter((v) => v.status === 'In Stock' && v.price > 0 && calcMonthly(v.price) <= budget);
    document.getElementById('bentoMatchCount').textContent = matches.length;
    const fin = state.publishedDocument?.finance || {};
    const num = (v, fallback) => Number.isFinite(Number(v)) ? Number(v) : fallback;
    const basis = document.getElementById('budgetBasis');
    if (basis) basis.textContent = `${t('estimate')} · ${num(fin.downPayment, 10)}% ${t('downLabel')} · ${num(fin.tenure, 9)} ${t('yearsLabel')} · ${num(fin.rate, 2.5)}%`;
    document.getElementById('bentoBudgetSlider').setAttribute('aria-valuetext', formatRM(budget));
    document.getElementById('bentoFilterJumpBtn').disabled = !matches.length;
  }

  function getDeliveries() {
    // Public API projections omit approval fields after checking consent.
    // Never substitute a real customer's photo for an empty or withdrawn story.
    const stories = state.publicDocument?.stories;
    if (!Array.isArray(stories)) return [];
    return stories
      .filter((s) => s && s.visible !== false && s.published !== false &&
        (s.consent === undefined || s.consent === 'approved') && (s.imageUrl || s.image || s.img || s.photo))
      .map((s) => ({
        title: s.vehicle || s.title || s.model || t('deliveriesTitle'),
        sub: s.location || s.sub || s.date || '',
        img: fixMediaAsset(s.imageUrl || s.image || s.img || s.photo),
        video: s.videoUrl || s.video || '',
      }));
  }

  function syncDeliveryControls() {
    const rail = document.getElementById('deliveryRail');
    const end = rail.scrollWidth - rail.clientWidth;
    document.getElementById('deliveryControls').hidden = !(end > 1);
    document.getElementById('deliveryPrev').disabled = rail.scrollLeft <= 1;
    document.getElementById('deliveryNext').disabled = rail.scrollLeft >= end - 1;
  }
  function renderDeliveries() {
    const list = getDeliveries();
    document.getElementById('bentoHandoversTile').classList.toggle('hidden', !state.siteConfig.showHandovers || !list.length);
    document.getElementById('deliveryRail').innerHTML = list.map((d, i) => `
      <button type="button" data-lightbox-idx="${i}" class="handover-acc-item text-left" aria-label="${esc([d.title, d.sub].filter(Boolean).join(' · '))}">
        <img src="${esc(d.img)}" alt="${esc(d.title)}" loading="lazy" decoding="async" />
        <span class="handover-acc-meta"><strong>${esc(d.title)}</strong>${d.sub ? `<span>${esc(d.sub)}</span>` : ''}</span>
      </button>`).join('');
    requestAnimationFrame(syncDeliveryControls);
  }

  function renderTintBento() {
    // The Visual Tint component owns the quote, including “Not sure” mode.
    if (document.getElementById('vtCarPicker')) return;
    const pkg = TINT_PACKAGES.find((p) => p.id === state.tintId) || TINT_PACKAGES[0];
    const price = pkg.prices[state.tintSize], sizeLabel = state.tintSize === 'Standard' ? 'Sedan' : state.tintSize;
    document.querySelectorAll('.tint-size-btn').forEach((btn) => {
      const act = btn.dataset.size === state.tintSize;
      btn.className = 'tint-size-btn px-2.5 py-1 rounded-full transition-all ' + (act ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm' : 'text-[var(--text-secondary)]');
    });
    document.getElementById('tintPackageGrid').innerHTML = TINT_PACKAGES.map((p) => {
      const act = p.id === state.tintId;
      return `<button type="button" data-tint-id="${p.id}" class="tap-target rounded-xl px-3 py-2 text-left border transition-all ${act ? 'border-[var(--accent)] bg-[var(--accent)]/12' : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'}"><div class="text-xs font-bold truncate">${esc(p.label)}</div><div class="text-[11px] text-[var(--text-secondary)]">${formatRM(p.prices[state.tintSize])}</div></button>`;
    }).join('');
    document.getElementById('tintSelectedName').textContent = `${pkg.label} · ${sizeLabel}`;
    document.getElementById('tintSelectedPrice').textContent = formatRM(price);
    document.getElementById('tintWhatsappBtn').href = waUrl(`Hi Danny, I'd like to book ${pkg.label} (${sizeLabel} - ${formatRM(price)}).`);
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function updateLocateBadge() {
    const txt = document.getElementById('locateMeText');
    if (!txt) return;
    if (!state.userCoords) { txt.textContent = t('nearest'); return; }
    const sr = SHOWROOMS.find((x) => x.id === state.activeLocId) || SHOWROOMS[0];
    const km = haversineKm(state.userCoords.lat, state.userCoords.lng, sr.lat, sr.lng);
    txt.textContent = `≈ ${km.toFixed(1)} km`;
  }
  function updateGoogleMap() {
    const frame = document.getElementById('googleMapFrame');
    if (!frame) return;
    const sr = SHOWROOMS.find((x) => x.id === state.activeLocId) || SHOWROOMS[0];
    const mode = state.mapStyle || 'dark', zoom = state.mapZoom || 16, tParam = mode === 'satellite' ? 'k' : 'm';
    const nextSrc = `https://maps.google.com/maps?q=${sr.lat},${sr.lng}(${encodeURIComponent(sr.name)})&t=${tParam}&z=${zoom}&output=embed&iwloc=`;
    frame.setAttribute('title', t('previewMap') + ': ' + sr.label);
    frame.setAttribute('data-deferred-src', nextSrc);
    if (document.getElementById('showroomMapPanel')?.open && frame.getAttribute('data-current-src') !== nextSrc) {
      frame.src = nextSrc;
      frame.setAttribute('data-current-src', nextSrc);
    }
    frame.style.filter = mode === 'dark' ? 'invert(93%) hue-rotate(180deg) brightness(94%) contrast(94%) saturate(85%)' : 'none';
    document.querySelectorAll('.map-style-btn').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.mapStyle === mode)); b.className = 'map-style-btn px-2.5 py-1 rounded-full transition-all ' + (b.dataset.mapStyle === mode ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'); });
    document.querySelectorAll('.map-zoom-btn').forEach((b) => { b.setAttribute('aria-pressed', String(Number(b.dataset.mapZoom) === zoom)); b.className = 'map-zoom-btn px-2.5 py-1 rounded-full transition-all ' + (Number(b.dataset.mapZoom) === zoom ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'); });
    updateLocateBadge();
  }
  function renderLocations() {
    const sr = SHOWROOMS.find((x) => x.id === state.activeLocId) || SHOWROOMS[0];
    const q = encodeURIComponent(sr.name + ' ' + sr.address);
    const count = state.vehicles.filter((v) => (v.showroomId || 'mai-auto') === sr.id && v.status === 'In Stock').length;
    document.querySelectorAll('.loc-tab').forEach((btn) => {
      const act = btn.dataset.locId === sr.id;
      btn.className = 'loc-tab flex-1 tap-target px-2.5 rounded-xl text-xs font-bold transition-colors ' + (act ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]');
      btn.setAttribute('aria-pressed', String(act));
    });
    document.getElementById('showroomTabs').setAttribute('aria-label', t('visitTitle') + ' · Shah Alam');
    document.getElementById('locTitle').textContent = sr.label;
    document.getElementById('locAddress').textContent = sr.address;
    document.getElementById('locMapsLink').href = 'https://www.google.com/maps/search/?api=1&query=' + q;
    document.getElementById('locWazeLink').href = 'https://waze.com/ul?q=' + q + '&navigate=yes';
    document.getElementById('locUnitsBadge').textContent = `${count} ${t('available')}`;
    document.getElementById('locCarsHereBtn').disabled = !count;
    updateGoogleMap();
  }
  const COMPARE_COPY = {
    en: {
      diff: 'Differences only', all: 'Show all', share: 'Share', shortlist: 'Share shortlist', copied: 'Shortlist link copied',
      close: 'Close comparison', clear: 'Clear comparison', stock: 'Stock', selected: n => `${n} Selected`,
      first: 'Pick one more car to compare', max: 'Max 3 cars', added: 'Added ✓', same: 'No other listed differences.',
      unknown: 'Not listed', enquire: 'Enquire', lowest: 'Lowest listed',
      against: 'Key differences vs', differences: 'Key differences', ask: 'Ask', noPhoto: 'No photo',
      less: n => `${n} km less`, more: n => `${n} km more`, equal: 'Same mileage',
      gradePair: 'Auction Grade / Interior',
      price: 'Price', mileage: 'Mileage', year: 'Year', grade: 'Auction Grade', options: 'Verified Options',
      showroom: 'Showroom', status: 'Status', monthly: 'Est. / mo', roadtax: 'Road Tax', color: 'Color', engine: 'Engine',
    },
    zh: {
      diff: '只看差异', all: '显示全部', share: '分享', shortlist: '分享对比清单', copied: '已复制对比链接',
      close: '关闭对比', clear: '清空对比', stock: '编号', selected: n => `已选 ${n} 辆`,
      first: '再选一辆即可对比', max: '最多可对比 3 辆车', added: '已加入 ✓', same: '未列出其他差异。',
      unknown: '未列明', enquire: '询价', lowest: '最低标价',
      against: '主要差异 · 对比', differences: '主要差异', ask: '询问', noPhoto: '暂无照片',
      less: n => `少 ${n} km`, more: n => `多 ${n} km`, equal: '里程相同',
      gradePair: '拍卖评级 / 内饰',
      price: '售价', mileage: '里程', year: '年份', grade: '拍卖评级', options: '已确认配置',
      showroom: '展厅', status: '车辆状态', monthly: '预估月供', roadtax: '路税', color: '颜色', engine: '引擎',
    },
    ms: {
      diff: 'Perbezaan sahaja', all: 'Semua', share: 'Kongsi', shortlist: 'Kongsi senarai', copied: 'Pautan disalin',
      close: 'Tutup perbandingan', clear: 'Kosongkan perbandingan', stock: 'Stok', selected: n => `${n} dipilih`,
      first: 'Pilih satu lagi untuk dibandingkan', max: 'Maksimum 3 kereta', added: 'Ditambah ✓', same: 'Tiada perbezaan lain yang disenaraikan.',
      unknown: 'Tiada maklumat', enquire: 'Tanya harga', lowest: 'Harga terendah',
      against: 'Beza berbanding', differences: 'Perbezaan utama', ask: 'Tanya', noPhoto: 'Tiada foto',
      less: n => `${n} km kurang`, more: n => `${n} km lebih`, equal: 'Perbatuan sama',
      gradePair: 'Gred lelongan / Dalaman',
      price: 'Harga', mileage: 'Perbatuan', year: 'Tahun', grade: 'Gred lelongan', options: 'Ciri disahkan',
      showroom: 'Bilik pameran', status: 'Status', monthly: 'Anggaran / bln', roadtax: 'Cukai jalan', color: 'Warna', engine: 'Enjin',
    },
  };
  const compareCopy = () => COMPARE_COPY[state.lang] || COMPARE_COPY.en;
  function renderCompareDock() {
    const copy = compareCopy();
    document.getElementById('compareDock').classList.toggle('hidden', state.compareIds.length < 2);
    document.getElementById('compareCountText').textContent = copy.selected(state.compareIds.length);
    document.getElementById('clearCompareBtn').setAttribute?.('aria-label', copy.clear);
    document.getElementById('closeCompareBtn').setAttribute?.('aria-label', copy.close);
    // Keep photographs, focus and the current scroll position intact while selecting.
    document.querySelectorAll('[data-toggle-compare]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(state.compareIds.includes(btn.dataset.toggleCompare)));
    });
  }
  function toggleCompareCar(id) {
    const adding = !state.compareIds.includes(id);
    if (adding && state.compareIds.length >= 3) { showToast(compareCopy().max); return; }
    state.compareIds = adding ? [...state.compareIds, id] : state.compareIds.filter(x => x !== id);
    renderCompareDock();
  }

  const MODAL_IDS = ['detailModal', 'ownerDrawer', 'compareModal', 'cmdPalette', 'lightboxModal', 'ownerLoginModal', 'adminPanelModal', 'deleteConfirmModal', 'publishConfirmModal', 'restoreStatusModal'];
  let modalHistoryPushed = false;
  let suppressHashCheck = false;
  function hasOpenModal() {
    return MODAL_IDS.some((id) => document.getElementById(id)?.classList.contains('open'));
  }
  function syncBodyScrollLock() {
    const locked = hasOpenModal();
    document.body.style.overflow = locked ? 'hidden' : '';
    if (document.documentElement?.style) document.documentElement.style.overflow = '';
    if (!locked && modalHistoryPushed) {
      modalHistoryPushed = false;
      try {
        if (location.hash.startsWith('#car/') || location.hash === '#admin' || location.hash.startsWith('#edit=') || (history.state && history.state.drsModal)) {
          history.replaceState(null, '', location.pathname + location.search);
        }
      } catch (e) {}
    }
  }
  function markModalOpened(targetHash = null) {
    document.body.style.overflow = 'hidden';
    const hash = targetHash ? (targetHash.startsWith('#') ? targetHash : '#' + targetHash) : (location.hash || '');
    const nextUrl = location.pathname + location.search + hash;
    if (!modalHistoryPushed) {
      try { history.pushState({ drsModal: true }, '', nextUrl); modalHistoryPushed = true; } catch (e) {}
    } else if (targetHash) {
      try { history.replaceState({ drsModal: true }, '', nextUrl); } catch (e) {}
    }
  }
  let lightboxFromDetail = false;
  function closeLightboxOnly() {
    document.getElementById('lightboxModal').removeAttribute('data-car-viewer');
    document.getElementById('detailModal').inert = false;
    document.getElementById('detailExpandBtn').focus?.({ preventScroll: true });
    lightboxFromDetail = false;
    document.getElementById('lightboxModal')?.classList.remove('open');
    syncBodyScrollLock();
  }
  let detailReturnScrollY = null;
  let detailReturnFocus = null;
  function closeAllModals(fromPop = false, keepHistory = false) {
    const wasOwnerEdit = document.getElementById('ownerDrawer')?.classList.contains('open');
    const wasDetailOpen = Boolean(document.getElementById('detailModal')?.classList.contains('open'));
    const returnToCompare = !wasDetailOpen && !keepHistory && document.getElementById('compareModal')?.classList.contains('open');
    const restoreScrollY = wasDetailOpen && detailReturnScrollY != null ? detailReturnScrollY : null;
    const restoreFocus = wasDetailOpen ? detailReturnFocus : null;
    if (wasDetailOpen) {
      detailReturnScrollY = null;
      detailReturnFocus = null;
      activeImgSwapSeq += 1;
      if (lightboxFromDetail) closeLightboxOnly();
    }
    lightboxFromDetail = false;
    closeAppleSelectMenu();
    if (document.getElementById('ownerDrawer')?.classList.contains('open') && (state.editSnapshot || state.editIsNew)) {
      cancelOwnerEdit();
    }
    pendingDeleteId = null;
    MODAL_IDS.forEach((id) => {
      const el = document.getElementById(id); if (el) el.classList.remove('open');
    });
    if (returnToCompare) document.getElementById('openCompareModalBtn')?.focus?.({ preventScroll: true });
    suppressHashCheck = true;
    if (!keepHistory) {
      modalHistoryPushed = false;
      try {
        if (location.hash.startsWith('#car/') || location.hash === '#admin' || location.hash.startsWith('#edit=') || (history.state && history.state.drsModal)) {
          history.replaceState(null, '', location.pathname + location.search);
        }
      } catch (e) {}
    } else if (location.hash.startsWith('#car/') || location.hash === '#admin') {
      try { history.replaceState(modalHistoryPushed ? { drsModal: true } : null, '', location.pathname + location.search); } catch (e) {}
    }
    syncBodyScrollLock();
    if (restoreScrollY != null && typeof window.scrollTo === 'function') {
      try { window.scrollTo(0, restoreScrollY); } catch (e) {}
    }
    if (restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
    else if (returnToCompare) document.getElementById('openCompareModalBtn')?.focus?.({ preventScroll: true });
    if (wasOwnerEdit && !keepHistory && !fromPop) returnToAdmin();
    if (fromPop || !state.ownerAuthed) adminReturnToRow = null;
    setTimeout(() => { suppressHashCheck = false; }, 120);
  }
  document.addEventListener('click', (e) => { const btn = e.target.closest('[data-close-modal]'); if (btn) { e.preventDefault(); e.stopPropagation(); if (btn.id === 'closeLightboxBtn' && lightboxFromDetail) closeLightboxOnly(); else closeAllModals(); } }, true);
  window.addEventListener('popstate', () => {
    if (hasOpenModal()) closeAllModals(true);
  });

  const detailText = (en, zh, ms) => state.lang === 'zh' ? zh : state.lang === 'ms' ? ms : en;
  const photoGroup = (cat) => ({
    All: detailText('All', '全部', 'Semua'), Exterior: detailText('Exterior', '外观', 'Luaran'),
    Interior: detailText('Interior', '内饰', 'Dalaman'), Engine: t('specEngine'),
    Docs: detailText('Documents', '文件', 'Dokumen'),
  })[cat] || cat;
  function localizeQuickView(car) {
    const tr = detailText;
    const copy = compareCopy();
    const ask = car.status === 'Sold' ? tr('Ask about similar cars', '询问同款', 'Tanya kereta serupa')
      : !car.price ? copy.enquire : tr('Ask about this car', '询问这辆车', 'Tanya kereta ini');
    const labels = {
      detailReference: getVehicleStockId(car) ? copy.stock + ' #' + getVehicleStockId(car) : '',
      detailWhatsappLabel: ask, detailFullLabel: tr('Full details', '完整车况与配置', 'Butiran penuh'),
      detailFinanceLabel: tr('Finance estimate', '月供估算', 'Anggaran ansuran'),
      detailMonthlyLabel: tr('Monthly payment', '每月供款', 'Ansuran bulanan'),
      detailEstimateLabel: tr('Estimate', '估算', 'Anggaran'), detailTaxLabel: copy.roadtax + tr(' / yr', ' / 年', ' / thn'),
      detailDownLabel: tr('Down payment', '首付', 'Deposit'), detailTenureLabel: tr('Tenure', '贷款年限', 'Tempoh'),
      detailRateLabel: tr('Rate', '年利率', 'Kadar'), detailViewingLabel: tr('Visit showroom', '到店看车', 'Lawat bilik pameran'),
      detailAskViewingLabel: tr('Ask about a viewing', '询问看车时间', 'Tanya waktu lawatan'),
      detailPhotoError: tr('Photo unavailable', '照片暂不可用', 'Foto tidak tersedia'),
      detailImgRetryBtn: tr('Retry', '重试', 'Cuba lagi'), detailShareLabel: tr('Copy link', '复制链接', 'Salin pautan'),
    };
    for (const [id, value] of Object.entries(labels)) document.getElementById(id).textContent = value;
    const prev = tr('Previous photo', '上一张照片', 'Foto sebelumnya');
    const next = tr('Next photo', '下一张照片', 'Foto seterusnya');
    const close = tr('Close', '关闭', 'Tutup');
    for (const [id, value] of Object.entries({
      detailPrevPhotoBtn: prev, detailNextPhotoBtn: next, detailZoomPrev: prev, detailZoomNext: next,
      detailPrevCarBtn: t('prevCar'), detailNextCarBtn: t('nextCar'), closeDetailBtn: close, closeLightboxBtn: close,
      detailExpandBtn: tr('View full screen', '查看大图', 'Skrin penuh'), detailShareLinkBtn: labels.detailShareLabel,
      detailGalleryThumbs: tr('Photos', '照片', 'Foto'),
    })) {
      const el = document.getElementById(id);
      el.setAttribute('aria-label', value);
      if (el.title) el.title = value;
    }
    const link = document.getElementById('detailFullLink');
    const stock = getVehicleStockId(car);
    link.hidden = !stock || !state.vehicles.some(v => v.id === car.id) || !/^[a-z0-9_-]+$/i.test(stock);
    if (!link.hidden) {
      const campaign = new URLSearchParams();
      for (const [key, value] of new URLSearchParams(location.search)) {
        if (/^utm_(source|medium|campaign|term|content|id)$/i.test(key)) campaign.set(key, value);
      }
      link.href = BASE + '/stock/' + encodeURIComponent(stock) + '/' + (campaign.toString() ? '?' + campaign : '');
    }
  }

  function isPdfAsset(url) {
    const s = String(url || '').trim();
    return /\.pdf(?:$|[?#])/i.test(s) || /^data:application\/pdf/i.test(s);
  }
  function getCarPdfDocuments(car) {
    const docs = [];
    const seen = new Set();
    const addDoc = (url, label) => {
      const clean = String(url || '').trim();
      if (!clean || !isPdfAsset(clean) || seen.has(clean)) return;
      seen.add(clean);
      docs.push({ src: displayMediaSrc(clean), rawSrc: clean, label: label || 'Auction / Inspection Report (PDF)' });
    };
    if (Array.isArray(car.gallery)) {
      car.gallery.forEach((g) => { if (g && isPdfAsset(g.src)) addDoc(g.src, g.label || 'Vehicle Document (PDF)'); });
    }
    if (car._raw?.auctionReport?.visible !== false && car.auctionSheet && isPdfAsset(car.auctionSheet)) {
      addDoc(car.auctionSheet, car._raw?.auctionReport?.name || 'Original Auction Report (PDF)');
    }
    return docs;
  }
  function getCarFullGallery(car) {
    const realGal = Array.isArray(car.gallery) ? car.gallery.filter((g) => g && !g._rawItem?.video && !isPlaceholderMedia(g.src) && !isPdfAsset(g.src)) : [];
    const baseList = realGal.length ? realGal : (!isPlaceholderMedia(car.image) && !isPdfAsset(car.image) ? [{ label: 'Exterior', cat: 'Exterior', src: car.image }] : [{ label: 'No Photo', cat: 'Exterior', src: NO_PHOTO_PLACEHOLDER, isPlaceholder: true }]);
    const list = baseList.map((g) => ({
      ...g, cat: g.cat || (g.isDoc ? 'Docs' : /cockpit|interior|seat|climate|boot/i.test(g.label) ? 'Interior' : /engine/i.test(g.label) ? 'Engine' : 'Exterior'),
    }));
    const cover = list.findIndex(g => sameMediaUrl(g.src, car.image));
    if (cover > 0) list.unshift(...list.splice(cover, 1));
    if (car._raw?.auctionReport?.visible !== false && car.auctionSheet && !isPdfAsset(car.auctionSheet) && !list.some(g => sameMediaUrl(g.src, car.auctionSheet))) list.push({ label: 'Auction Sheet', cat: 'Docs', src: car.auctionSheet, isDoc: true });
    return list;
  }
  const preloadedImgs = new Map();
  const lowDataGallery = () => Boolean(navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || ''));
  function rememberDetailPhoto(src, image) {
    preloadedImgs.delete(src);
    preloadedImgs.set(src, image);
    if (preloadedImgs.size > 24) preloadedImgs.delete(preloadedImgs.keys().next().value);
  }
  function warmImage(src) {
    if (!src || preloadedImgs.has(src) || lowDataGallery()) return;
    const im = new Image();
    im.decoding = 'async';
    im.fetchPriority = 'low';
    im.onerror = () => { if (preloadedImgs.get(src) === im) preloadedImgs.delete(src); };
    rememberDetailPhoto(src, im);
    im.src = src;
  }
  const taggedInterior = (photos) => photos.find((photo) => photo.cat === 'Interior' && !photo.isDoc);
  let activeImgSwapSeq = 0;
  let lastGalleryKey = '';
  let lastDetailSrc = '';
  // Retain only committed photos for this tab. Never resume a failed load or a removed photo.
  const recentDetailPhotos = new Map();
  function resumeDetailPhoto(car) {
    state.galleryCat = 'All';
    state.galleryIdx = 0;
    const saved = recentDetailPhotos.get(car.id);
    if (!saved) return;
    const visible = getCarFullGallery(car).filter(g => saved.group === 'All' || g.cat === saved.group);
    const idx = visible.findIndex(g => g.src === saved.src);
    if (idx !== -1) {
      state.galleryCat = saved.group;
      state.galleryIdx = idx;
    }
  }
  function revealPhotoButton(button) {
    const strip = button?.parentElement;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    const bounds = strip.getBoundingClientRect(), item = button.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right)
      strip.scrollLeft += item.left - bounds.left - (bounds.width - item.width) / 2;
  }
  function syncDetailFitUI(car = null) {
    const frame = document.getElementById('detailStageFrame');
    if (frame) frame.classList.remove('is-fit-mode');
    if (car) {
      const full = getCarFullGallery(car);
      const filtered = state.galleryCat === 'All' ? full : full.filter((g) => g.cat === state.galleryCat);
      const list = filtered.length ? filtered : full;
      const cur = list[state.galleryIdx] || list[0];
      if (cur) setDetailMainImage(cur.src, car, 0);
    }
  }
  function getPhotoFraming(car, photoOrSrc) {
    const src = typeof photoOrSrc === 'string' ? photoOrSrc : (photoOrSrc && photoOrSrc.src) || '';
    const item = typeof photoOrSrc === 'object' && photoOrSrc
      ? photoOrSrc
      : (car && Array.isArray(car.gallery) ? car.gallery.find((g) => g.src === src) : null);
    const isCover = Boolean(car && ((car.coverPhotoId && item && item.id) ? String(item.id) === String(car.coverPhotoId) : (src && sameMediaUrl(src, car.image))));
    const fallbackX = isCover ? (car.focalX ?? 50) : 50;
    const fallbackY = isCover ? (car.focalY ?? 54) : 50;
    const fallbackZ = isCover ? (car.zoom ?? 100) : 100;
    return {
      focalX: item && item.focalX != null ? Number(item.focalX) : Number(fallbackX),
      focalY: item && item.focalY != null ? Number(item.focalY) : Number(fallbackY),
      zoom: item && item.focalZoom != null ? Number(item.focalZoom) : Number(fallbackZ),
    };
  }
  function setDetailMainImage(src, car, dir = 0, onCommit, retry = false) {
    const loadSrc = retry && !/^(?:blob|data):/i.test(src)
      ? src.replace(/^[^#]*/, part => part + (part.includes('?') ? '&' : '?') + '_retry=' + Date.now())
      : src;
    const img = document.getElementById('detailImage');
    const frame = document.getElementById('detailStageFrame');
    const shimmer = document.getElementById('detailStageShimmer');
    const seq = ++activeImgSwapSeq;
    const f = getPhotoFraming(car, src);
    const zoom = (f.zoom ?? 100) / 100;
    const origin = `${f.focalX ?? 50}% ${f.focalY ?? 50}%`;
    const pos = `${f.focalX ?? 50}% ${f.focalY ?? 50}%`;
    const item = car.gallery.find(g => g.src === src);
    const fitCls = 'object-cover';
    const baseCls = `relative z-[2] w-full h-full ${fitCls} ` + (car.status === 'In Stock' ? 'car-photo-instock' : 'car-photo-unavailable');
    if (frame) frame.classList.remove('is-fit-mode');
    const errOv = document.getElementById('detailImgErrorOverlay');
    if (errOv) errOv.classList.add('hidden');
    const commitSwap = (loaded) => {
      if (seq !== activeImgSwapSeq) return;
      if (shimmer) shimmer.classList.add('hidden');
      img.style.transition = 'none';
      img.style.opacity = '1';
      const whole = item?.framing === 'full' || item?.isDoc || item?.cat === 'Docs' || src === car.auctionSheet
        || (loaded.naturalWidth < loaded.naturalHeight && item?.framing !== 'crop');
      frame.classList.toggle('is-fit-mode', whole);
      img.style.objectPosition = whole ? '50% 50%' : pos;
      img.style.transformOrigin = origin;
      img.style.transform = whole ? 'none' : `scale(${zoom})`;
      img.className = baseCls;
      img.src = loadSrc;
      lastDetailSrc = src;
      onCommit?.();
    };
    const cached = retry ? null : preloadedImgs.get(src);
    if (cached && cached.complete && cached.naturalWidth > 0) { commitSwap(cached); return; }
    if (shimmer) shimmer.classList.remove('hidden');
    const loader = cached || new Image();
    loader.decoding = 'async';
    loader.onload = () => {
      if (seq !== activeImgSwapSeq) return;
      rememberDetailPhoto(src, loader);
      if (errOv) errOv.classList.add('hidden');
      if (typeof loader.decode === 'function') loader.decode().catch(() => {}).finally(() => commitSwap(loader));
      else commitSwap(loader);
    };
    loader.onerror = () => {
      if (seq !== activeImgSwapSeq) return;
      if (shimmer) shimmer.classList.add('hidden');
      preloadedImgs.delete(src);
      if (lightboxFromDetail) closeLightboxOnly();
      if (errOv) {
        errOv.dataset.retrySrc = src;
        errOv.classList.remove('hidden');
      }
    };
    if (!cached || cached.complete) loader.src = loadSrc;
  }
  function renderDetailGallery(car, dir = 0, retry = false) {
    const full = getCarFullGallery(car), filtered = state.galleryCat === 'All' ? full : full.filter((g) => g.cat === state.galleryCat);
    const activeList = filtered.length ? filtered : full;
    if (state.galleryIdx >= activeList.length) state.galleryIdx = 0;
    const current = activeList[state.galleryIdx] || activeList[0];
    const multi = activeList.length > 1;
    const count = state.galleryIdx + 1;
    const counter = document.getElementById('detailPhotoCounter');
    if (!multi || !lastDetailSrc) counter.classList.add('hidden');
    if (current) setDetailMainImage(current.src, car, dir, () => {
      counter.textContent = `${count} / ${activeList.length}`;
      counter.classList.toggle('hidden', !multi);
      document.getElementById('detailImage').alt = `${car.brand} ${car.model} · ${count} / ${activeList.length}`;
      recentDetailPhotos.delete(car.id);
      recentDetailPhotos.set(car.id, { group: state.galleryCat, src: current.src });
      if (recentDetailPhotos.size > 24) recentDetailPhotos.delete(recentDetailPhotos.keys().next().value);
      if (lightboxFromDetail) syncDetailZoom();
      if (multi) warmImage(activeList[count % activeList.length]?.src);
    }, retry);
    ['detailPrevPhotoBtn', 'detailNextPhotoBtn'].forEach((id) => { const b = document.getElementById(id); b.classList.toggle('hidden', !multi); b.classList.toggle('flex', multi); });
    const gKey = `${car.id}|${state.galleryCat}|${activeList.length}|${car.status}`;
    const thumbsEl = document.getElementById('detailGalleryThumbs');
    if (gKey !== lastGalleryKey) {
      lastGalleryKey = gKey;
      const tabsEl = document.getElementById('detailGalleryTabs');
      const hasCockpit = full[0].cat === 'Exterior' && Boolean(taggedInterior(full));
      const groups = [...new Set(full.map((g) => g.cat))];
      if (groups.length > 1 || hasCockpit) {
        const cats = groups.length > 1 ? ['All', ...groups] : [];
        tabsEl.classList.remove('hidden');
        const pillsHtml = cats.map((cat) => {
          const cnt = cat === 'All' ? full.length : full.filter((g) => g.cat === cat).length, act = state.galleryCat === cat;
          return `<button type="button" data-gal-cat="${esc(cat)}" aria-pressed="${act}" class="tap-target px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 transition-all ${act ? 'bg-[var(--text-primary)] text-[var(--bg-base)]' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}">${esc(photoGroup(cat))} <span class="opacity-70">${cnt}</span></button>`;
        }).join('');
        const splitBtn = hasCockpit ? `<button type="button" id="toggleSplitCompareBtn" class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-[11px] font-bold hover:border-[var(--accent)] transition-colors"><i data-lucide="split-square-horizontal" class="w-3.5 h-3.5"></i><span>${detailText('Split', '分屏', 'Pisah')}</span></button>` : '';
        tabsEl.innerHTML = `<div class="flex flex-wrap items-center gap-1.5">${pillsHtml}</div>${splitBtn}`;
      } else { tabsEl.classList.add('hidden'); tabsEl.innerHTML = ''; }
      thumbsEl.innerHTML = multi
        ? activeList.map((g, gi) => {
            const tf = getPhotoFraming(car, g);
            return `<button type="button" data-gallery-idx="${gi}" aria-label="${detailText('Photo', '照片', 'Foto')} ${gi + 1}" aria-pressed="${gi === state.galleryIdx}" class="gal-thumb-btn relative aspect-[4/3] rounded-lg overflow-hidden bg-zinc-900 border-2 transition-all cursor-pointer ${gi === state.galleryIdx ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/60 opacity-100 scale-[1.02]' : 'border-transparent opacity-70 hover:opacity-100'}"><img src="${esc(g.src)}" alt="" loading="lazy" decoding="async" class="w-full h-full object-cover ${car.status === 'In Stock' ? 'car-photo-instock' : 'car-photo-unavailable'}" style="object-position:${tf.focalX}% ${tf.focalY}%;" /></button>`;
          }).join('')
        : '';
      scheduleIcons();
    } else {
      thumbsEl.querySelectorAll('.gal-thumb-btn').forEach((btn, gi) => {
        const act = gi === state.galleryIdx;
        btn.setAttribute('aria-pressed', String(act));
        btn.classList.toggle('border-[var(--accent)]', act);
        btn.classList.toggle('ring-1', act);
        btn.classList.toggle('ring-[var(--accent)]/60', act);
        btn.classList.toggle('opacity-100', act);
        btn.classList.toggle('scale-[1.02]', act);
        btn.classList.toggle('border-transparent', !act);
        btn.classList.toggle('opacity-70', !act);
      });
    }
    revealPhotoButton(thumbsEl.querySelector?.('[aria-pressed="true"]'));
  }
  function renderDetailMoreRail(currentCar) {
    const wrap = document.getElementById('detailMoreWrap');
    const rail = document.getElementById('detailMoreRail');
    const cnt = document.getElementById('detailMoreCount');
    if (!wrap || !rail) return;
    const others = state.vehicles
      .filter((v) => v.id !== currentCar.id)
      .sort((a, b) => {
        const aStock = a.status === 'In Stock' ? 0 : 1;
        const bStock = b.status === 'In Stock' ? 0 : 1;
        if (aStock !== bStock) return aStock - bStock;
        const aSameCat = a.category === currentCar.category ? 0 : 1;
        const bSameCat = b.category === currentCar.category ? 0 : 1;
        if (aSameCat !== bSameCat) return aSameCat - bSameCat;
        return Math.abs((a.price || 0) - (currentCar.price || 0)) - Math.abs((b.price || 0) - (currentCar.price || 0));
      });
    if (!others.length) {
      wrap.classList.add('hidden');
      rail.innerHTML = '';
      return;
    }
    wrap.classList.remove('hidden');
    if (cnt) cnt.textContent = `${others.length} ${others.length === 1 ? 'unit' : 'units'}`;
    rail.innerHTML = others.map((v) => {
      const photoCls = v.status === 'In Stock' ? 'car-photo-instock' : 'car-photo-unavailable';
      return `<button type="button" data-more-car-id="${esc(v.id)}" class="detail-more-card w-[162px] sm:w-[184px] shrink-0 snap-start rounded-2xl overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-left cursor-pointer flex flex-col">
        <div class="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
          <img src="${displayMediaSrc(v.image)}" alt="${esc(v.brand + ' ' + v.model)}" loading="lazy" decoding="async" class="w-full h-full object-cover ${photoCls}" style="object-position:${v.focalX ?? 50}% ${v.focalY ?? 50}%;" />
          <span class="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/70 text-white backdrop-blur-md">${esc(v.year)}</span>
          ${v.status !== 'In Stock' ? `<span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${statusPillClass(v.status)}">${esc(statusLabel(v.status))}</span>` : ''}
        </div>
        <div class="p-2.5 flex-1 flex flex-col justify-between gap-1">
          <div>
            <div class="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">${esc(v.brand)}</div>
            <div class="text-xs font-bold text-[var(--text-primary)] truncate">${esc(v.model)}</div>
          </div>
          <div class="text-xs font-bold text-[var(--accent)] tabular-nums">${formatPrice(v.price)}</div>
        </div>
      </button>`;
    }).join('');
  }
  function openDetailModal(carId, switchDir = 0) {
    const car = findCarForDetail(carId);
    if (!car) return;
    const isSwitching = switchDir !== 0 && document.getElementById('detailModal').classList.contains('open');
    if (!isSwitching && !document.getElementById('detailModal').classList.contains('open')) {
      detailReturnScrollY = typeof window.scrollY === 'number' ? window.scrollY : 0;
      detailReturnFocus = document.activeElement;
    }
    state.activeDetailId = carId;
    resumeDetailPhoto(car);
    state.splitCompareActive = false;
    lastGalleryKey = '';
    localizeQuickView(car);
    lastDetailSrc = '';
    const mainPhoto = document.getElementById('detailImage');
    mainPhoto.removeAttribute('src');
    mainPhoto.alt = '';
    document.getElementById('compareSplitOverlay').classList.add('hidden');
    document.getElementById('detailLoanCalcBox').open = false;
    document.getElementById('detailViewingWrap').classList.add('hidden');
    document.getElementById('detailViewingStock').textContent = '';
    syncDetailFitUI();
    const badge = document.getElementById('detailStatusBadge');
    badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${statusDotColor(car.status)}"></span><span>${esc(statusLabel(car.status))}</span>`;
    badge.className = 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ' + statusPillClass(car.status);
    const brandTop = document.getElementById('detailBrandTop');
    const titleEl = document.getElementById('detailTitle');
    const variantEl = document.getElementById('detailVariant');
    const priceEl = document.getElementById('detailPrice');
    const specsEl = document.getElementById('detailSpecsGrid');
    const hiEl = document.getElementById('detailHighlights');
    const thumbsEl = document.getElementById('detailGalleryThumbs');
    brandTop.textContent = /^bmw$/i.test(car.brand) ? 'BMW' : car.brand;
    titleEl.textContent = car.model;
    variantEl.textContent = displayTrim(car.variant);
    const copy = compareCopy();
    priceEl.textContent = car.status === 'Sold' ? statusLabel(car.status) : car.price > 0 ? formatRM(car.price) : copy.enquire;
    renderDetailGallery(car, isSwitching ? switchDir : 0);
    hiEl.innerHTML = (car.highlights || []).map((h) => `<span class="px-3 py-1 rounded-full text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-subtle)]">${esc(h)}</span>`).join('');
    const raw = car._raw;
    const knownLocation = !raw || raw.showroomId || /mai auto|zaman motor|v ventures/i.test(raw.location || '');
    const sr = knownLocation && SHOWROOMS.find(x => x.id === car.showroomId);
    const value = v => /^(?:—|-|n\/a|not provided|not listed|null|undefined)?$/i.test(String(v ?? '').trim()) ? copy.unknown : v;
    const year = raw ? raw.manufactureYear || raw.year : car.year;
    const grade = raw && (raw.conditionExample || !(raw.auctionGrade || raw.grade)) ? '' : getVehicleGradeLabel(car);
    const showroom = sr ? sr.label : raw?.location;
    specsEl.innerHTML = [
      [copy.year, year], [copy.mileage, car.mileage], [copy.grade, grade], [copy.showroom, showroom],
    ].map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(value(v))}</dd></div>`).join('');
    const gradeHelp = document.getElementById('detailAuctionGradeHelp');
    if (gradeHelp) {
      const published = state.vehicles.find(v => v.id === car.id)?._raw;
      const report = published?.auctionReport;
      const src = resolveMediaUrl(report);
      const reportUrl = !published?.conditionExample && report?.visible !== false
        && /^(?:\/(?:[a-z0-9_-]+\/)*assets\/[a-z0-9_./%-]+|https:\/\/[a-z0-9.-]+\/[a-z0-9_./%-]+)\.(?:pdf|webp|png|jpe?g)(?:\?[a-z0-9_=&%+.-]*)?$/i.test(src)
        && !src.includes('..') ? fixMediaAsset(src) : '';
      const hasGrade = Boolean(raw && grade && value(grade) !== copy.unknown);
      gradeHelp.hidden = !hasGrade && !reportUrl;
      gradeHelp.open = false;
      const heading = hasGrade
        ? detailText('What does the grade mean?', '这个等级是什么意思？', 'Apakah maksud gred ini?')
        : detailText('Auction report', '拍卖报告', 'Laporan lelong');
      const description = detailText(
        'Auction grades describe condition at the time of auction. Interior grades describe the cabin. Grading varies by auction house.',
        '拍卖等级反映当时的车况，内饰等级反映车厢状况。各拍卖行的评分标准可能不同。',
        'Gred lelong menunjukkan keadaan kereta ketika dilelong. Gred dalaman merujuk kepada kabin. Skala berbeza mengikut rumah lelong.'
      );
      gradeHelp.innerHTML = `<summary>${heading}</summary>${hasGrade ? `<p>${description}</p>` : ''}${reportUrl ? `<a href="${esc(reportUrl)}" target="_blank" rel="noopener">${detailText('View this car’s auction report', '查看这辆车的拍卖报告', 'Lihat laporan lelong kereta ini')} ↗</a>` : ''}`;
    }
    const docsWrap = document.getElementById('detailDocumentsWrap');
    if (docsWrap) {
      const pdfDocs = getCarPdfDocuments(car);
      docsWrap.classList.toggle('hidden', !pdfDocs.length);
      docsWrap.innerHTML = pdfDocs.map((d) => `<a href="${esc(d.src)}" target="_blank" rel="noopener" data-pdf-document="true" class="tap-target inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text-primary)] transition-colors"><span>${esc(d.label)}</span><span class="text-[var(--accent)]">${detailText('Open PDF','打开 PDF','Buka PDF')} ↗</span></a>`).join('');
    }
    if (isSwitching) {
      triggerDetailGlide(brandTop, switchDir);
      triggerDetailGlide(badge, switchDir);
      triggerDetailGlide(titleEl, switchDir, 'detail-glide-d1');
      triggerDetailGlide(variantEl, switchDir, 'detail-glide-d1');
      triggerDetailGlide(specsEl, switchDir, 'detail-glide-d2');
      triggerDetailGlide(hiEl, switchDir, 'detail-glide-d3');
      triggerDetailGlide(thumbsEl, switchDir, 'detail-glide-d2');
    }
    const editBtn = document.getElementById('detailEditBtn');
    editBtn.classList.toggle('hidden', !(state.ownerAuthed && state.ownerMode));
    editBtn.classList.toggle('flex', state.ownerAuthed && state.ownerMode);
    document.getElementById('detailCompareLabel').textContent = state.compareIds.includes(carId) ? compareCopy().added : t('compare');
    document.getElementById('detailCompareToggleBtn').setAttribute?.('aria-pressed', String(state.compareIds.includes(carId)));
    updateLoanCalc(false);
    renderDetailMoreRail(car);
    const detailModal = document.getElementById('detailModal');
    // One exact selection and one showroom address, even when several cars share a name.
    detailModal.dataset.vehicleId = car.id;
    detailModal.dataset.showroomName = sr?.name || '';
    detailModal.dataset.showroomLabel = sr?.label || '';
    detailModal.dataset.showroomAddress = sr?.address || '';
    detailModal.classList.add('open');
    document.getElementById('detailScroll').scrollTop = 0;
    revealPhotoButton(thumbsEl.querySelector?.('[aria-pressed="true"]'));
    revealPhotoButton(detailModal.querySelector?.('[data-gal-cat][aria-pressed="true"]'));
    markModalOpened('#car/' + car.id);
    scheduleIcons();
    if (!isSwitching) document.getElementById('closeDetailBtn')?.focus?.({ preventScroll: true });
  }
  function updateLoanCalc(animateNums = false) {
    const car = findCarForDetail(state.activeDetailId); if (!car) return;
    const hasPrice = Number(car.price) > 0;
    const calcBox = document.getElementById('detailLoanCalcBox');
    if (calcBox) calcBox.classList.toggle('hidden', !hasPrice || car.status === 'Sold');
    const down = Number(document.getElementById('calcDownSlider').value) || 10, yrs = Number(document.getElementById('calcTenureSlider').value) || 9, rate = Number(document.getElementById('calcRateSlider').value) || 2.5;
    if (!hasPrice) {
      const downLabel = document.getElementById('calcDownLabel');
      const monthlyOut = document.getElementById('calcMonthlyOut');
      const roadTaxOut = document.getElementById('calcRoadTaxOut');
      if (downLabel) downLabel.textContent = 'Enquire';
      if (monthlyOut) monthlyOut.textContent = 'Enquire';
      if (roadTaxOut) {
        const rt = calcRoadTax(car);
        roadTaxOut.textContent = rt != null ? formatRM(rt) : '—';
      }
      document.getElementById('detailWhatsappLink').href = waUrl(buildVehicleWhatsappText(car, ''));
      return;
    }
    const monthly = calcMonthly(car.price, down, yrs, rate);
    const downAmt = Math.round(car.price * down / 100);
    animateRMValue(document.getElementById('calcDownLabel'), downAmt, { prefixText: `${down}% (`, suffixText: ')', fallback: 'Enquire', animate: animateNums, duration: 400 });
    document.getElementById('calcTenureLabel').textContent = `${yrs} ${t('yearsLabel')}`;
    document.getElementById('calcRateLabel').textContent = `${rate.toFixed(1)}%`;
    animateRMValue(document.getElementById('calcMonthlyOut'), monthly, { suffixHtml: `<span class="text-xs font-normal text-[var(--text-secondary)]">/${stockCopy().month}</span>`, fallback: 'Enquire', animate: animateNums, duration: 420 });
    const rt = calcRoadTax(car);
    animateRMValue(document.getElementById('calcRoadTaxOut'), rt != null ? rt : 0, { fallback: '—', animate: animateNums, duration: 380 });
    const loanSummary = car.status !== 'Sold' ? `Loan: ${down}% down, ${yrs} yrs (~${formatRM(monthly)}/mo).` : '';
    document.getElementById('detailWhatsappLink').href = waUrl(buildVehicleWhatsappText(car, loanSummary));
  }

  function generateStoryPoster(carId) {
    const car = state.ownerVehicles.find((v) => v.id === carId); if (!car) return;
    const sr = SHOWROOMS.find((x) => x.id === car.showroomId) || SHOWROOMS[0];
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1920;
    const ctx = canvas.getContext('2d'); const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      const bg = ctx.createLinearGradient(0, 0, 0, 1920); bg.addColorStop(0, '#070709'); bg.addColorStop(1, '#050507');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1920);
      ctx.fillStyle = '#fff'; ctx.font = '700 32px Inter,sans-serif'; ctx.fillText('DANNY RECOND SELECT', 72, 118);
      ctx.fillStyle = '#8e8e98'; ctx.font = '600 22px Inter,sans-serif'; ctx.fillText('SHAH ALAM · MALAYSIA', 72, 156);
      ctx.save(); ctx.beginPath(); ctx.roundRect(56, 220, 968, 760, 44); ctx.clip();
      if (car.status !== 'In Stock') ctx.filter = 'grayscale(100%)';
      const sc = Math.max(968 / img.width, 760 / img.height) * ((car.zoom || 100) / 100);
      ctx.drawImage(img, 56 + (968 - img.width * sc) * ((car.focalX ?? 50) / 100), 220 + (760 - img.height * sc) * ((car.focalY ?? 50) / 100), img.width * sc, img.height * sc);
      ctx.restore();
      ctx.fillStyle = '#a1a1aa'; ctx.font = '700 28px Inter,sans-serif'; ctx.fillText(`${car.brand.toUpperCase()} · ${car.year} · ${car.origin.toUpperCase()}`, 72, 1086);
      ctx.fillStyle = '#fff'; ctx.font = '800 76px Inter,sans-serif'; ctx.fillText(car.model, 72, 1178, 936);
      ctx.fillStyle = '#a1a1aa'; ctx.font = '500 32px Inter,sans-serif'; ctx.fillText(`${car.engine} · ${car.mileage} · ${car.color}`, 72, 1238, 936);
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(56, 1310, 968, 280, 36); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8e8e98'; ctx.font = '700 22px Inter,sans-serif'; ctx.fillText('SHOWROOM PRICE', 100, 1378);
      ctx.fillStyle = '#fff'; ctx.font = '800 72px Inter,sans-serif'; ctx.fillText(formatPrice(car.price), 100, 1464);
      const posterRt = calcRoadTax(car);
      const posterMeta = (car.price > 0 ? `EST. ${formatRM(calcMonthly(car.price))}/MO` : 'PRICE UPON REQUEST') + (posterRt != null ? `   ·   ROAD TAX ${formatRM(posterRt)}/YR` : '');
      ctx.fillStyle = '#8e8e98'; ctx.font = '700 22px Inter,sans-serif'; ctx.fillText(posterMeta, 100, 1538);
      ctx.fillStyle = '#fff'; ctx.font = '700 30px Inter,sans-serif'; ctx.fillText(`WhatsApp Danny +60 12-568 6528`, 72, 1740);
      ctx.fillStyle = '#8e8e98'; ctx.font = '500 26px Inter,sans-serif'; ctx.fillText(sr.label, 72, 1790);
      const a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = `danny-recond-${car.id}-story.png`; a.click();
      showToast('9:16 Poster downloaded');
    };
    img.src = displayMediaSrc(car.image);
  }

  function syncAuthChrome() {
    const navAdmin = document.getElementById('ownerModeToggleBtn'), navWa = document.getElementById('navPublicWhatsapp'), fLbl = document.getElementById('footerOwnerLabel');
    navAdmin.classList.toggle('hidden', !state.ownerAuthed); navAdmin.classList.toggle('flex', state.ownerAuthed);
    navWa.classList.toggle('hidden', state.ownerAuthed);
    if (fLbl) {
      fLbl.dataset.hdrI18n = state.ownerAuthed ? 'admin' : 'staff';
      fLbl.textContent = state.ownerAuthed ? detailText('Website Admin', '网站管理', 'Pentadbir laman') : detailText('Staff access', '员工入口', 'Akses staf');
    }
    if (!state.ownerAuthed) state.ownerMode = false;
    document.getElementById('ownerBar').classList.toggle('hidden', !(state.ownerAuthed && state.ownerMode));
  }
  function triggerLoginShake() {
    const panel = document.getElementById('ownerLoginPanel');
    if (!panel) return;
    panel.classList.remove('shake-error');
    void panel.offsetWidth;
    panel.classList.add('shake-error');
  }
  function setLoginPassVisible(visible) {
    const passEl = document.getElementById('loginPass');
    const showIcon = document.getElementById('eyeShowIcon');
    const hideIcon = document.getElementById('eyeHideIcon');
    const btnEl = document.getElementById('toggleLoginPassBtn');
    if (!passEl) return;
    passEl.type = visible ? 'text' : 'password';
    passEl.classList.toggle('tracking-widest', !visible);
    passEl.classList.toggle('tracking-normal', visible);
    passEl.classList.toggle('font-mono', visible);
    if (showIcon) showIcon.classList.toggle('hidden', visible);
    if (hideIcon) hideIcon.classList.toggle('hidden', !visible);
    if (btnEl) btnEl.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  }
  const ownerModalRequests = new Map();
  function loadOwnerModal(id, route, bind) {
    if (ownerModalRequests.has(id)) return ownerModalRequests.get(id);
    const token = ownerSessionToken;
    const request = (async () => {
      const response = await fetch(BASE + '/owner-ui/' + route + '/', {
        credentials: 'same-origin', cache: 'no-store',
      });
      if (!response.ok) throw Object.assign(new Error('Could not open Website Admin.'), { status: response.status });
      const fragment = document.createElement('template');
      fragment.innerHTML = await response.text();
      const modal = fragment.content.firstElementChild;
      if (!modal || modal.id !== id || fragment.content.children.length !== 1) throw new Error('Could not open Website Admin.');
      if (route === 'admin' && (!state.ownerAuthed || token !== ownerSessionToken)) return false;
      document.body.append(modal);
      bind(modal);
      scheduleIcons();
      return true;
    })().finally(() => ownerModalRequests.delete(id));
    ownerModalRequests.set(id, request);
    return request;
  }

  function openOwnerLogin() {
    const modal = document.getElementById('ownerLoginModal');
    if (!modal) {
      return loadOwnerModal('ownerLoginModal', 'login', bindOwnerLogin).then(ready => {
        if (ready && !state.ownerAuthed) openOwnerLogin();
      }).catch(() => showToast('Could not open owner sign-in. Try again.'));
    }
    const userEl = document.getElementById('loginUser');
    const passEl = document.getElementById('loginPass');
    const errEl = document.getElementById('loginError');
    const capsEl = document.getElementById('capsLockHint');
    if (userEl) userEl.value = '';
    if (passEl) passEl.value = '';
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
    if (capsEl) capsEl.classList.add('hidden');
    setLoginPassVisible(false);
    modal.classList.add('open');
    markModalOpened();
    setTimeout(() => { if (userEl) userEl.focus(); }, 60);
  }
  let adminFilter = 'all';
  let adminReturnToRow = null;
  function openAdminPanel() {
    if (!state.ownerAuthed) return openOwnerLogin();
    const modal = document.getElementById('adminPanelModal');
    if (!modal) {
      return loadOwnerModal('adminPanelModal', 'admin', bindAdminPanel).then(ready => {
        if (ready && state.ownerAuthed) openAdminPanel();
      }).catch(error => {
        if (error.status === 401) { clearAdminSession(); return openOwnerLogin(); }
        showToast('Could not open Website Admin. Try again.');
      });
    }
    renderAdminPanel();
    modal.classList.add('open');
    markModalOpened();
    document.getElementById('adminPanelTitle')?.focus?.({ preventScroll: true });
    scheduleIcons();
  }

  function adminMatches(car, query) {
    const text = [getVehicleStockId(car), car.model, car.brand, car.year, car.status, getVehicleShowroomLabel(car)].join(' ').toLowerCase();
    return query.every(part => text.includes(part));
  }

  function adminRow(car, pending, removed = null) {
    const id = esc(car.id);
    const stock = getVehicleStockId(car) || car.id;
    const pub = state.publishedDocument?.vehicles?.find(v => v.id === car.id);
    const onWeb = isWebsiteListing(pub);
    const mood = removed ? 'removed' : (pending ? 'draft' : (onWeb ? 'live' : 'offline'));
    const label = removed ? (removed.localOnly ? 'Unsaved' : 'Removed')
      : car._localUnsaved ? 'Unsaved' : pending ? (onWeb ? 'Draft changes' : 'Draft only') : onWeb ? 'On website' : 'Not listed';
    const name = [displayMake(car.brand), car.model].filter(Boolean).join(' ') || 'New vehicle';
    const identity = esc(name + ' · Stock #' + stock);
    const stateText = removed?.needsStatusChoice ? 'Choose status to restore' : car.status;
    const published = onWeb && pending ? mapCmsVehicle(pub) : null;
    let draftChange = '';
    if (published && car.price !== published.price) draftChange = 'Website: ' + formatPrice(published.price);
    else if (published && car.mileage !== published.mileage) {
      draftChange = 'Mileage ' + (car.mileage || 'not listed') + ' · website ' + (published.mileage || 'not listed');
    } else if (published && car.status !== published.status) draftChange = 'Website: ' + published.status;
    const draftNote = draftChange ? '<p class="ow-diff">' + esc(draftChange) + '</p>' : '';
    const canArchive = Boolean(pub && !['draft','unavailable'].includes(pub.status)) || car._localUnsaved;
    const actions = removed
      ? `<button type="button" data-admin-restore="${id}" aria-label="Restore ${identity}">${removed.needsStatusChoice ? 'Restore…' : 'Undo / Restore'}</button>`
      : `<button type="button" data-admin-edit="${id}" aria-label="Edit ${identity}">Edit</button>
         ${pending ? `<button type="button" data-admin-publish="${id}" aria-label="Review website changes for ${identity}">Review</button>` : ''}
         <button type="button" data-admin-poster="${id}" aria-label="Download 9:16 poster for ${identity}">Poster</button>
         ${canArchive ? `<button type="button" data-admin-delete="${id}" aria-label="Delete ${identity}">Delete</button>` : ''}`;
    return `<article class="ow-row" data-owner-record="${id}" data-owner-state="${mood}">
      <img src="${esc(displayMediaSrc(car.image))}" alt="" loading="lazy" decoding="async" />
      <div class="ow-car"><h3>${esc(name)}</h3>
        <p>Stock #${esc(stock)} · ${esc(car.year)}</p>
        <p class="ow-location">${esc(stockLocation(car))}</p>
      </div>
      <div class="ow-price">
        <strong>${formatPrice(car.price)}</strong>
        <div class="ow-badges"><span class="ow-tag">${label}</span><span>${esc(stateText)}</span></div>
        ${draftNote}
      </div>
      <div class="ow-actions">${actions}</div>
    </article>`;
  }

  function renderAdminPanel() {
    if (!state.ownerAuthed || !document.getElementById('adminPanelModal')) return;
    const avail = state.vehicles.filter(v => v.status === 'In Stock');
    const pendingList = getPendingPublishVehicles();
    const pendingById = new Map(pendingList.map(p => [p.car.id, p]));
    const removed = state.deletedVehicles || [];
    const query = String(document.getElementById('adminStockSearch')?.value || '').trim().toLowerCase().replace(/#/g, '').split(/\s+/).filter(Boolean);
    const visible = state.ownerVehicles.filter(v =>
      adminFilter !== 'removed' && (adminFilter !== 'draft' || pendingById.has(v.id)) && adminMatches(v, query));
    const deleted = removed.filter(entry => adminFilter !== 'draft' && adminMatches(entry.car, query));
    const priceKnown = avail.length && avail.every(v => Number(v.price) > 0);
    const count = visible.length + deleted.length;
    const counts = {
      adminKpiTotal: state.ownerVehicles.length, adminDraftCount: pendingList.length,
      adminKpiAvail: avail.length, adminKpiRes: state.vehicles.length - avail.length,
      adminKpiValue: priceKnown ? formatRM(avail.reduce((n, v) => n + Number(v.price), 0)) : '—',
      adminRemovedCount: removed.length, adminDeletedCount: deleted.length,
      adminSearchCount: count + (count === 1 ? ' matching vehicle' : ' matching vehicles'),
    };
    for (const [id, text] of Object.entries(counts)) document.getElementById(id).textContent = String(text);
    document.getElementById('adminLiveEditLabel').textContent = state.ownerMode ? 'On-page tools: on' : 'On-page tools: off';
    document.getElementById('adminToggleLiveEditBtn').setAttribute('aria-pressed', String(state.ownerMode));
    document.querySelectorAll('[data-owner-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ownerFilter === adminFilter)));
    const review = document.getElementById('adminPublishNowBtn');
    review.hidden = !pendingList.length || adminFilter === 'removed' || Boolean(query.length);
    document.getElementById('adminPublishNowLabel').textContent = pendingList.length > 1 ? 'Review drafts' : 'Review draft';
    document.getElementById('adminInventoryList').innerHTML = visible.map(car => adminRow(car, pendingById.get(car.id))).join('');
    document.getElementById('adminDeletedSection').classList.toggle('hidden', !deleted.length);
    document.getElementById('adminDeletedList').innerHTML = deleted.map(entry => adminRow(entry.car, null, entry)).join('');
    document.getElementById('adminEmpty').hidden = count > 0;
    document.getElementById('adminEmptyLabel').textContent = query.length ? 'No matching cars'
      : adminFilter === 'removed' ? 'No removed listings' : adminFilter === 'draft' ? 'No pending drafts' : 'No vehicles yet';
    document.getElementById('adminClearFilter').hidden = !query.length && adminFilter === 'all';
  }
  function editFromAdmin(id, isNew = false) {
    adminReturnToRow = id || 'new';
    closeAllModals(false, true);
    if (isNew) addNewCar();
    else openOwnerDrawer(id);
  }
  function returnToAdmin() {
    if (!adminReturnToRow || !state.ownerAuthed) return;
    const id = adminReturnToRow;
    adminReturnToRow = null;
    openAdminPanel();
    const button = [...document.querySelectorAll('[data-admin-edit]')].find(b => b.dataset.adminEdit === id);
    (button || document.getElementById('adminPanelTitle'))?.focus?.({ preventScroll: true });
  }

  function setOwnerMode(en) {
    if (en && !state.ownerAuthed) { openOwnerLogin(); return; }
    state.ownerMode = Boolean(en && state.ownerAuthed);
    syncAuthChrome(); applyLanguage(); renderHero(); renderGrid();
    if (document.getElementById('adminPanelModal')?.classList.contains('open')) renderAdminPanel();
  }

  function updateEditDirtyUI() {
    const badge = document.getElementById('ownerUnsavedBadge');
    if (badge) badge.classList.toggle('hidden', !(state.editDirty || state.editIsNew));
  }
  function cancelOwnerEdit(silent = false) {
    const wasDirty = state.editDirty;
    const wasNew = state.editIsNew;
    const targetId = state.activeEditId;
    const snap = state.editSnapshot;
    const prevHero = state.editPrevHeroId;
    state.editSnapshot = null;
    state.editIsNew = false;
    state.editDirty = false;
    state.editAuctionChanged = false;
    state.editPrevHeroId = null;
    state.activeEditId = null;
    updateEditDirtyUI();
    if (wasNew && targetId) {
      state.ownerVehicles = state.ownerVehicles.filter((v) => v.id !== targetId);
      state.heroId = prevHero || state.vehicles[0]?.id || null;
      renderCategories(); renderHero(); renderGrid(); updateBudgetBento(); renderLocations();
      if (!silent) showToast('New vehicle discarded');
    } else if (snap && targetId) {
      const idx = state.ownerVehicles.findIndex((v) => v.id === targetId);
      if (idx >= 0) state.ownerVehicles[idx] = snap;
      if (prevHero) state.heroId = prevHero;
      renderCategories(); renderHero(); renderGrid(); updateBudgetBento(); renderLocations();
      if (wasDirty && !silent) showToast('Changes discarded');
    }
  }
  function ensureCarGallery(car) {
    if (!Array.isArray(car.gallery)) car.gallery = [];
    if (!car.gallery.length && !isPlaceholderMedia(car.image)) {
      car.gallery = [{ label: 'Exterior', cat: 'Exterior', src: car.image }];
    }
    return car.gallery;
  }
  function getActiveEditPhoto(car) {
    const gal = ensureCarGallery(car);
    if (!gal.length) return null;
    if (state.activeEditPhotoIdx < 0 || state.activeEditPhotoIdx >= gal.length) {
      const covIdx = gal.findIndex((g) => g.src === car.image);
      state.activeEditPhotoIdx = covIdx >= 0 ? covIdx : 0;
    }
    return gal[state.activeEditPhotoIdx] || gal[0] || null;
  }
  function syncOwnerSlidersForActivePhoto(car) {
    const active = getActiveEditPhoto(car);
    const f = getPhotoFraming(car, active);
    document.getElementById('editFocalX').value = f.focalX;
    document.getElementById('editFocalY').value = f.focalY;
    document.getElementById('editZoom').value = f.zoom;
  }
  function openOwnerDrawer(carId, isNew = false, initialPhotoSrc = null) {
    if (!state.ownerAuthed) { openOwnerLogin(); return; }
    const car = state.ownerVehicles.find((v) => v.id === carId); if (!car) return;
    state.activeEditId = carId;
    const gal = ensureCarGallery(car);
    let initIdx = initialPhotoSrc ? gal.findIndex((g) => g.src === initialPhotoSrc) : -1;
    if (initIdx < 0) initIdx = gal.findIndex((g) => g.src === car.image);
    state.activeEditPhotoIdx = initIdx >= 0 ? initIdx : 0;
    state.editSnapshot = structuredClone(car);
    state.editIsNew = Boolean(isNew);
    state.editDirty = false;
    state.editAuctionChanged = false;
    state.editPrevHeroId = state.heroId;
    updateEditDirtyUI();
    const pub = state.publishedDocument?.vehicles?.find(v => v.id === car.id);
    const stock = getVehicleStockId(car) || car.id;
    const liveSummary = isWebsiteListing(pub)
      ? `Website: ${formatPrice(pub.priceRm ?? pub.price)} · ${mapCmsVehicle(pub).status}` : 'Not on website';
    document.getElementById('ownerDrawerContext').textContent = `#${stock} · ${liveSummary}`;
    document.getElementById('deleteCarBtn').hidden = !(pub && !['draft','unavailable'].includes(pub.status)) && !car._localUnsaved;
    document.getElementById('pinHeroFromDrawerBtn').hidden = !isWebsiteListing(pub);
    document.getElementById('ownerDrawerTitle').textContent = [displayMake(car.brand), car.model].filter(Boolean).join(' ') || 'New car';
    document.getElementById('editBrand').value = car.brand; document.getElementById('editModel').value = car.model;
    document.getElementById('editPrice').value = car.price; document.getElementById('editYear').value = car.year;
    document.getElementById('editMileage').value = car.mileage || ''; document.getElementById('editColor').value = car.color || '';
    document.getElementById('editEngine').value = car.engine || ''; document.getElementById('editCategory').value = car.category;
    document.getElementById('editShowroom').value = car.showroomId || 'mai-auto';
    document.getElementById('editVariant').value = car.variant || ''; document.getElementById('editHighlights').value = (car.highlights || []).join(', ');
    syncOwnerSlidersForActivePhoto(car);
    syncAppleSelect(document.getElementById('editCategory'));
    syncAppleSelect(document.getElementById('editShowroom'));
    syncOwnerPreview(car);
    document.getElementById('ownerDrawer').classList.add('open');
    const scroll = document.querySelector('#ownerDrawer .modal-scroll-area');
    if (scroll) scroll.scrollTop = 0;
    document.getElementById('ownerDrawerTitle')?.focus?.({ preventScroll: true });
    markModalOpened();
    scheduleIcons();
  }
  const FAST_IMAGE_BYTES = 250 * 1024;
  const imageSizeCache = new Map();
  function formatFileSize(bytes, compact = false) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024 * 1024) {
      const kb = Math.max(1, Math.round(bytes / 1024));
      return compact ? `${kb}K` : `${kb} KB`;
    }
    const mb = bytes / (1024 * 1024);
    return compact ? `${mb.toFixed(1)}M` : `${mb.toFixed(2)} MB`;
  }
  function getSizeHealth(bytes) {
    if (bytes <= 250 * 1024) return { label: 'Fast', badgeCls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', textCls: 'text-emerald-300' };
    if (bytes <= 600 * 1024) return { label: 'Medium', badgeCls: 'bg-amber-500/15 text-amber-400 border-amber-500/30', textCls: 'text-amber-300' };
    return { label: 'Heavy', badgeCls: 'bg-rose-500/15 text-rose-400 border-rose-500/30', textCls: 'text-rose-300' };
  }
  async function getImageByteSize(src) {
    if (!src) return null;
    if (imageSizeCache.has(src)) return imageSizeCache.get(src);
    if (src.startsWith('data:')) {
      const comma = src.indexOf(',');
      const bytes = comma >= 0 ? Math.round((src.length - comma - 1) * 0.75) : src.length;
      imageSizeCache.set(src, bytes);
      return bytes;
    }
    try {
      const absUrl = new URL(src, location.href).href;
      const entries = performance.getEntriesByName ? performance.getEntriesByName(absUrl) : [];
      const hit = entries && entries.length ? entries[entries.length - 1] : null;
      if (hit && hit.encodedBodySize > 0) {
        imageSizeCache.set(src, hit.encodedBodySize);
        return hit.encodedBodySize;
      }
      const headRes = await fetch(src, { method: 'HEAD', credentials: 'same-origin' });
      const cl = Number(headRes.headers.get('content-length'));
      if (headRes.ok && Number.isFinite(cl) && cl > 0) {
        imageSizeCache.set(src, cl);
        return cl;
      }
      const getRes = await fetch(src, { credentials: 'same-origin' });
      if (getRes.ok) {
        const cl2 = Number(getRes.headers.get('content-length'));
        if (Number.isFinite(cl2) && cl2 > 0) {
          imageSizeCache.set(src, cl2);
          return cl2;
        }
        const blob = await getRes.blob();
        if (blob && blob.size > 0) {
          imageSizeCache.set(src, blob.size);
          return blob.size;
        }
      }
    } catch (e) {}
    return null;
  }
  let ownerSizeReqSeq = 0;
  async function refreshOwnerImageSizes(car) {
    const seq = ++ownerSizeReqSeq;
    const badge = document.getElementById('ownerPhotoSizeBadge');
    const totalEl = document.getElementById('ownerGallerySizeTotal');
    const strip = document.getElementById('ownerGalleryStrip');
    const gal = car.gallery && car.gallery.length ? car.gallery : [{ label: 'Cover', src: car.image }];
    const urls = Array.from(new Set([car.image, ...gal.map((g) => g.src)].filter(Boolean)));

    const applyCoverBadge = (bytes) => {
      if (!badge) return;
      if (!bytes) { badge.classList.add('hidden'); return; }
      const h = getSizeHealth(bytes);
      badge.className = `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${h.badgeCls}`;
      badge.textContent = `${formatFileSize(bytes)} · ${h.label}`;
      badge.title = bytes > 600 * 1024 ? 'Heavy image — may slow mobile loading. Use Optimize next to the gallery.' : 'Image file size';
    };

    const activeSrc = getActiveEditPhoto(car)?.src || car.image;
    if (imageSizeCache.has(activeSrc)) applyCoverBadge(imageSizeCache.get(activeSrc));
    else if (badge) {
      badge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]';
      badge.textContent = 'Checking…';
    }

    const sizes = await Promise.all(urls.map((u) => getImageByteSize(u).then((b) => [u, b])));
    if (seq !== ownerSizeReqSeq || state.activeEditId !== car.id) return;
    const sizeMap = new Map(sizes);
    applyCoverBadge(sizeMap.get(getActiveEditPhoto(car)?.src || car.image));

    let totalBytes = 0;
    let heavyCount = 0;
    const seenGal = new Set();
    gal.forEach((g) => {
      const b = sizeMap.get(g.src);
      if (b && !seenGal.has(g.src)) {
        seenGal.add(g.src);
        totalBytes += b;
        if (b > 600 * 1024) heavyCount++;
      }
    });
    if (strip) {
      strip.querySelectorAll('[data-gal-size-idx]').forEach((tag) => {
        const g = gal[Number(tag.dataset.galSizeIdx)];
        const b = g ? sizeMap.get(g.src) : null;
        if (!b) return;
        const h = getSizeHealth(b);
        tag.textContent = formatFileSize(b, true);
        tag.className = `absolute bottom-1 left-1 px-1 py-0.5 rounded bg-black/80 text-[9px] font-mono font-bold leading-none pointer-events-none ${h.textCls}`;
      });
    }
    if (totalEl) {
      if (totalBytes > 0) {
        totalEl.textContent = `· ${formatFileSize(totalBytes)} total${heavyCount ? ` (${heavyCount} heavy)` : ''}`;
        totalEl.className = `text-[10px] font-mono font-semibold truncate ${heavyCount ? 'text-rose-400' : 'text-[var(--text-secondary)]'}`;
      } else {
        totalEl.textContent = '';
      }
    }
    const optBtn = document.getElementById('ownerOptimizeCarBtn');
    const optLbl = document.getElementById('ownerOptimizeCarLabel');
    if (optBtn) {
      const seenOpt = new Set();
      let nonFastCount = 0;
      const checkOpt = (u, isDoc) => {
        if (!u || isDoc || seenOpt.has(u) || !u.includes('/assets/uploads/')) return;
        seenOpt.add(u);
        const b = sizeMap.get(u);
        if (b && b > FAST_IMAGE_BYTES) nonFastCount++;
      };
      checkOpt(car.image, false);
      gal.forEach((g) => checkOpt(g.src, g.cat === 'Docs' || g.isDoc));
      optBtn.classList.toggle('hidden', nonFastCount === 0);
      if (optLbl && !optBtn.disabled) optLbl.textContent = nonFastCount > 0 ? `Optimize (${nonFastCount})` : 'Optimize';
    }
  }
  function syncOwnerPreview(car) {
    const gal = ensureCarGallery(car);
    const active = getActiveEditPhoto(car);
    const f = getPhotoFraming(car, active);
    const isCover = Boolean(active && ((car.coverPhotoId && active.id) ? String(active.id) === String(car.coverPhotoId) : sameMediaUrl(active.src, car.image)));
    const img = document.getElementById('ownerPreviewImg');
    img.src = active ? displayMediaSrc(active.src) : NO_PHOTO_PLACEHOLDER;
    img.style.objectPosition = `${f.focalX}% ${f.focalY}%`;
    img.style.transformOrigin = `${f.focalX}% ${f.focalY}%`;
    img.style.transform = `scale(${f.zoom / 100})`;
    img.className = 'w-full h-full object-cover pointer-events-none ' + (car.status === 'In Stock' ? 'car-photo-instock' : 'car-photo-unavailable');
    document.getElementById('ownerFocalDot').style.left = `${f.focalX}%`;
    document.getElementById('ownerFocalDot').style.top = `${f.focalY}%`;
    document.getElementById('ownerFocalReadout').textContent = `${Math.round(f.focalX)}% · ${Math.round(f.focalY)}% · ${Math.round(f.zoom)}%`;
    const photoLbl = document.getElementById('ownerPreviewPhotoLabel');
    if (photoLbl) photoLbl.textContent = active ? `${isCover ? 'Cover' : 'Photo'} · ${state.activeEditPhotoIdx + 1} / ${gal.length}` : 'No photos yet';
    const setCoverBtn = document.getElementById('ownerSetCoverBtn');
    if (setCoverBtn) setCoverBtn.classList.toggle('hidden', !active || isCover);
    const pill = document.getElementById('ownerPreviewStatusPill'); pill.textContent = car.status; pill.className = 'absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md ' + statusPillClass(car.status);
    document.querySelectorAll('.edit-status-btn').forEach((b) => {
      const act = b.dataset.editStatus === car.status;
      b.setAttribute('aria-pressed', String(act));
      b.className = 'edit-status-btn tap-target rounded-xl border text-xs font-bold ' + (act ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]' : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]');
    });
    const strip = document.getElementById('ownerGalleryStrip');
    strip.innerHTML = gal.map((g, idx) => {
      const selected = idx === state.activeEditPhotoIdx;
      const isCov = (car.coverPhotoId && g.id) ? String(g.id) === String(car.coverPhotoId) : sameMediaUrl(g.src, car.image);
      const gf = getPhotoFraming(car, g);
      return `<div class="relative shrink-0"><img src="${g.src}" alt="${esc(g.label)}" data-select-gal-idx="${idx}" class="w-16 h-12 rounded-lg object-cover cursor-pointer border-2 transition-all ${selected ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40' : 'border-transparent opacity-80 hover:opacity-100'}" style="object-position:${gf.focalX}% ${gf.focalY}%;" />${isCov ? '<span class="pointer-events-none absolute top-0.5 left-0.5 px-1 py-px rounded bg-black/75 text-white text-[8px] font-bold uppercase tracking-wider leading-tight">Cover</span>' : ''}<span data-gal-size-idx="${idx}" class="hidden"></span>${gal.length > 1 ? `<button type="button" data-del-gal-idx="${idx}" class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">×</button>` : ''}</div>`;
    }).join('');
    refreshOwnerImageSizes(car);
  }
  function commitEdit(ev = null) {
    const car = state.ownerVehicles.find((v) => v.id === state.activeEditId); if (!car) return;
    const srcId = ev && ev.target && ev.target.id ? ev.target.id : '';
    const isFocalInput = !srcId || srcId === 'editFocalX' || srcId === 'editFocalY' || srcId === 'editZoom';
    if (!srcId || !['editFocalX', 'editFocalY', 'editZoom'].includes(srcId)) {
      car.brand = document.getElementById('editBrand').value.trim() || 'Brand';
      car.model = document.getElementById('editModel').value.trim() || 'Model';
      car.price = Math.max(0, Number(document.getElementById('editPrice').value) || 0);
      car.year = Math.max(1990, Math.min(2030, Number(document.getElementById('editYear').value) || 2025));
      car.mileage = document.getElementById('editMileage').value.trim();
      car.color = document.getElementById('editColor').value.trim();
      car.engine = document.getElementById('editEngine').value.trim();
      car.category = document.getElementById('editCategory').value;
      car.showroomId = document.getElementById('editShowroom').value;
      car.variant = document.getElementById('editVariant').value.trim();
      car.highlights = document.getElementById('editHighlights').value.split(',').map((x) => x.trim()).filter(Boolean);
    }
    if (isFocalInput) {
      const fx = Number(document.getElementById('editFocalX').value);
      const fy = Number(document.getElementById('editFocalY').value);
      const fz = Number(document.getElementById('editZoom').value);
      const activePhoto = getActiveEditPhoto(car);
      if (activePhoto) {
        activePhoto.focalX = fx;
        activePhoto.focalY = fy;
        activePhoto.focalZoom = fz;
      }
      if (!activePhoto || activePhoto.src === car.image) {
        car.focalX = fx;
        car.focalY = fy;
        car.zoom = fz;
      }
    }
    state.editDirty = true;
    updateEditDirtyUI();
    document.getElementById('ownerDrawerTitle').textContent = [displayMake(car.brand), car.model].filter(Boolean).join(' ') || 'New car';
    // Form edits are private. Avoid re-rendering the entire showroom on each keystroke.
    if (isFocalInput) {
      const img = document.getElementById('ownerPreviewImg');
      const x = document.getElementById('editFocalX').value, y = document.getElementById('editFocalY').value;
      const zoom = document.getElementById('editZoom').value;
      img.style.objectPosition = img.style.transformOrigin = `${x}% ${y}%`;
      img.style.transform = `scale(${Number(zoom) / 100})`;
      const dot = document.getElementById('ownerFocalDot');
      dot.style.left = x + '%'; dot.style.top = y + '%';
      document.getElementById('ownerFocalReadout').textContent = `${x}% · ${y}% · ${zoom}%`;
    }
  }
  function addNewCar() {
    const u = { id: 'drs-' + Date.now(), _localUnsaved: true, showroomId: state.activeLocId || 'mai-auto', brand: '', model: '', variant: 'Japan Spec', category: 'Sports', year: new Date().getFullYear(), price: 0, status: 'In Stock', origin: 'Japan Spec', mileage: '', engine: '', color: '', image: '', coverPhotoId: '', gallery: [], focalX: 50, focalY: 54, zoom: 100, highlights: [] };
    state.ownerVehicles.unshift(u); openOwnerDrawer(u.id, true);
  }

  function getVehicleShowroomLabel(car) {
    const rawLoc = String(car?._raw?.location || '').trim();
    if (rawLoc && !/mai|zaman|venture/i.test(rawLoc)) return rawLoc;
    const sr = SHOWROOMS.find((x) => x.id === car?.showroomId);
    return sr ? sr.label : (rawLoc || '—');
  }

  function getVehicleGradeLabel(car) {
    if (car?.grade && car.grade !== '—') return String(car.grade).trim();
    const ext = String(car?._raw?.auctionGrade || car?._raw?.grade || '').trim();
    const intG = String(car?._raw?.interiorGrade || '').trim();
    if (ext && intG) return `${ext} / ${intG}`;
    return ext || intG || '—';
  }

  state.compareMode = 'diff'; // 'diff' (Differences only) | 'all' (Show all)
  function buildCompareShortlistUrl(cars) {
    const u = new URL(location.href);
    u.hash = '';
    u.searchParams.delete('vehicle');
    u.searchParams.delete('car');
    u.searchParams.set('compare', cars.map((c) => getVehicleStockId(c) || c.id).join(','));
    return u.toString();
  }
  // Only compare measured kilometres. A range, miles or an absent reading isn't a number.
  function compareKilometres(car) {
    const reading = String(car.mileage || '').trim();
    const match = reading.match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*km$/i);
    if (match) return Number(match[1].replace(/,/g, ''));
    if (reading && !/^[—-]$/.test(reading)) return null;
    const km = car._raw?.mileageKm;
    return km != null && /^\d+(?:\.\d+)?$/.test(String(km)) ? Number(km) : null;
  }
  function renderCompareBody(rowsOnly = false) {
    const copy = compareCopy();
    const cars = state.compareIds.slice(0, 3).map((id) => state.vehicles.find((v) => v.id === id)).filter(Boolean);
    if (cars.length < 2) return false;
    const missing = (val) => {
      const s = String(val ?? '').trim();
      return (!s || /^(—|-|n\/a|not provided|not listed|unknown)$/i.test(s)) ? copy.unknown : s;
    };
    const norm = (val) => missing(val).toLowerCase().replace(/\s+/g, ' ');
    const num = n => n.toLocaleString('en-MY');
    const price = c => Number.isFinite(c.price) && Math.round(c.price) > 0 ? Math.round(c.price) : null;
    // The homepage mapper has legacy defaults. Never use them as facts in a comparison.
    const year = c => c._raw && !/^\d{4}$/.test(String(c._raw.manufactureYear || c._raw.year)) ? copy.unknown : missing(c.year);
    const showroom = c => c._raw && !String(c._raw.location || '').trim() && !c._raw.showroomId
      ? copy.unknown : missing(getVehicleShowroomLabel(c));
    const status = c => c._raw && !/^(available|in stock|reserved|booked|sold)$/i.test(c._raw.status || '')
      ? copy.unknown : statusLabel(missing(c.status));
    const mileage = c => {
      const km = compareKilometres(c);
      return km == null ? (c._raw && !c._raw.mileage ? copy.unknown : missing(c.mileage)) : num(km) + ' km';
    };
    const hasInterior = cars.some(c => c._raw?.interiorGrade);
    const grade = c => {
      if (!hasInterior) return missing(getVehicleGradeLabel(c));
      const ext = missing(c._raw ? (c._raw.auctionGrade || c._raw.grade) : c.grade);
      const int = missing(c._raw?.interiorGrade);
      return ext === copy.unknown && int === copy.unknown ? copy.unknown : ext + ' / ' + int;
    };
    const options = c => {
      const badges = new Set(Array.isArray(c._raw?.specialBadges) ? c._raw.specialBadges.map(norm) : []);
      const features = (c.highlights || []).filter(x => typeof x === 'string' && x.trim() && !badges.has(norm(x)) && !/^low\s*km$/i.test(x.trim()));
      return missing(features.join(' · '));
    };
    const model = c => [displayMake(c.brand), c.model].filter(Boolean).join(' ');
    const inName = model(cars[0]).length <= 26 && cars.every(c => norm(model(c)) === norm(model(cars[0]))
      && missing(c.color) !== copy.unknown && year(c) !== copy.unknown);
    const identity = c => inName ? [year(c), c.color].join(' · ') : model(c);
    const columnLabel = i => getVehicleStockId(cars[i]) ? '#' + getVehicleStockId(cars[i]) : String.fromCharCode(65 + i);
    const specsList = [
      ['mileage', mileage],
      ['grade', grade, hasInterior ? copy.gradePair : copy.grade],
      ['year', year],
      ['status', status],
      ['showroom', showroom],
      ['monthly', c => price(c) && calcMonthly(price(c)) > 0 ? formatRM(calcMonthly(price(c))) : copy.unknown],
      ['color', c => missing(c.color)],
      ['options', options],
      ['engine', c => missing(c.engine)],
      ['roadtax', c => c.cc > 0 && calcRoadTax(c) != null ? formatRM(calcRoadTax(c)) : copy.unknown],
    ];
    const cols = `compare-cols-${cars.length}`;
    const body = document.getElementById('compareBody');
    const renderRow = (key, label, values) => {
      const isDiff = new Set(values.map(norm)).size > 1;
      if (state.compareMode === 'diff' && key !== 'price' && (!isDiff || (inName && ['year', 'color'].includes(key)))) return '';
      return `<section data-compare-row="${key}" data-compare-diff="${isDiff}">
        <h3 id="compare-${key}">${label}</h3>
        <div class="${cols}">${values.map((value, i) => `
          <div class="compare-cell" data-stock-label="${esc(columnLabel(i))}" role="group" aria-labelledby="compare-${key} compare-stock-${i}">${esc(value)}</div>`).join('')}
        </div>
      </section>`;
    };
    const rowsHtml = specsList.map(([key, value, label]) => renderRow(key, label || copy[key], cars.map(value))).join('')
      || `<p class="compare-match">${copy.same}</p>`;
    // Filter in place: no lost keyboard focus, scroll jump, or reloading three covers.
    const specs = body.querySelector?.('.compare-specs');
    if (rowsOnly && specs?.parentElement === body) {
      specs.innerHTML = rowsHtml;
      body.querySelectorAll('[data-compare-mode]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn.dataset.compareMode === state.compareMode));
      });
      return true;
    }
    const prices = cars.map(price);
    const known = prices.filter(n => n != null);
    const priceRow = renderRow('price', copy.price, prices.map(n => n ? formatPrice(n) : copy.enquire));
    // Keep the buyer's order. Reference the lowest *listed* price, never an unpriced car.
    const basePrice = known.length ? Math.min(...known) : null;
    const base = basePrice == null ? null : cars[prices.indexOf(basePrice)];
    const sid = getVehicleStockId(base);
    const baseKm = base && compareKilometres(base);
    const hasGap = new Set(known).size > 1;
    const insights = hasGap ? `<section class="compare-insights" data-compare-base="${esc(sid)}">
      <h3 id="compare-against">${sid ? copy.against + ' #' + esc(sid) : copy.differences}</h3>
      <div class="${cols}">${cars.map((c, i) => {
        const km = compareKilometres(c);
        const change = km == null || baseKm == null ? null : Math.round((km - baseKm) * 1000) / 1000;
        const delta = !prices[i] ? copy.unknown : prices[i] === basePrice ? copy.lowest : '+' + formatRM(prices[i] - basePrice);
        const distance = !sid || c === base || change == null ? mileage(c) :
          change === 0 ? copy.equal : (change < 0 ? copy.less : copy.more)(num(Math.abs(change)));
        return `<div role="group" data-stock-label="${esc(columnLabel(i))}" aria-labelledby="compare-against compare-stock-${i}">
          <strong>${esc(delta)}</strong><span>${esc(distance)}</span></div>`;
      }).join('')}</div>
    </section>` : '';
    const toolbar = `<div class="compare-tools">
      <div role="group" aria-label="${t('compare')}">
        <button type="button" data-compare-mode="diff" aria-pressed="${state.compareMode === 'diff'}">${copy.diff}</button>
        <button type="button" data-compare-mode="all" aria-pressed="${state.compareMode === 'all'}">${copy.all}</button>
      </div>
      <button type="button" id="shareCompareShortlistBtn" data-shortlist-url="${esc(buildCompareShortlistUrl(cars))}" aria-label="${copy.shortlist}">
        <svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/></svg>
        <span>${copy.share}</span>
      </button>
    </div>
    <input id="compareShareUrl" hidden readonly aria-label="${copy.shortlist}">`;
    const photos = `<div class="compare-photos ${cols}">${cars.map(car => {
      const src = !isPlaceholderMedia(car.image) && !isPdfAsset(car.image) ? car.image : '';
      const { focalX, focalY } = getPhotoFraming(car, src);
      return `<div class="compare-cover">${src
        ? `<img class="compare-card-img" src="${esc(src)}" alt="" decoding="async" style="object-position:${focalX}% ${focalY}%">` : copy.noPhoto}</div>`;
    }).join('')}</div>`;
    const names = `<div class="compare-names ${cols}">${cars.map((car, i) => {
      const sid = getVehicleStockId(car);
      return `<div id="compare-stock-${i}"><strong>${esc(identity(car))}</strong>
        <span data-compare-stock-id="${esc(sid)}">${sid ? `${copy.stock} #${esc(sid)}` : columnLabel(i) + ' · ' + copy.unknown}</span></div>`;
    }).join('')}</div>`;
    const enquiries = `<div class="compare-actions ${cols}">${cars.map((car, i) => {
      const messageCar = { ...car, brand: displayMake(car.brand), year: year(car) === copy.unknown ? '' : car.year, price: price(car) };
      return `<a class="compare-enquiry" href="${esc(waUrl(buildVehicleWhatsappText(messageCar)))}" target="_blank" rel="noopener noreferrer"
        aria-label="${esc(copy.ask + ' ' + columnLabel(i) + ' · ' + model(car) + ' · WhatsApp')}">
        <img width="16" height="16" src="${ASSETS}/icons/whatsapp-official.svg" alt=""><span>${copy.ask} ${esc(columnLabel(i))}</span></a>`;
    }).join('')}</div>`;
    document.getElementById('compareTitle').textContent = t('compare') + (inName ? ' · ' + model(cars[0]) : '');
    body.innerHTML = `${toolbar}<div class="compare-lineup">${photos}${names}</div>${priceRow}${insights}<div class="compare-specs">${rowsHtml}</div>${enquiries}`;
    return true;
  }
  function openCompareModal() {
    state.compareMode = 'diff';
    if (!renderCompareBody()) return;
    document.getElementById('compareModal').classList.add('open'); markModalOpened();
    document.getElementById('compareBody').scrollTop = 0;
    document.getElementById('closeCompareBtn')?.focus?.({ preventScroll: true });
  }

  function openCmdPalette() {
    const inp = document.getElementById('cmdInput'); inp.value = ''; renderCmdResults('');
    document.getElementById('cmdPalette').classList.add('open'); setTimeout(() => inp.focus(), 50);
  }
  function renderCmdResults(q) {
    const term = q.trim().toLowerCase();
    const items = [
      { label: state.ownerAuthed ? 'Open Admin Panel' : 'Owner Login', meta: 'Shift+E', opensModal: true, run: openAdminPanel },
      { label: 'Switch Theme', meta: state.theme, run: () => { const o = ['obsidian', 'titanium', 'porcelain']; triggerThemeSwitch(o[(o.indexOf(state.theme) + 1) % 3]); } },
      ...state.vehicles.map((v) => ({ label: `${v.brand} ${v.model} (${v.year})`, meta: `${formatPrice(v.price)} · ${v.status}`, opensModal: true, run: () => openDetailModal(v.id) })),
    ].filter((i) => !term || i.label.toLowerCase().includes(term) || i.meta.toLowerCase().includes(term));
    const wrap = document.getElementById('cmdResults');
    wrap.innerHTML = items.map((it, i) => `<button type="button" data-ci="${i}" class="w-full px-3.5 py-3 rounded-xl hover:bg-[var(--bg-subtle)] flex items-center justify-between text-left"><span class="text-sm font-medium">${esc(it.label)}</span><span class="text-xs text-[var(--text-secondary)]">${esc(it.meta)}</span></button>`).join('');
    wrap.querySelectorAll('[data-ci]').forEach((b) => b.addEventListener('click', () => { const it = items[Number(b.dataset.ci)]; closeAllModals(false, !!it.opensModal); it.run(); }));
  }

  // Event Wiring
  document.getElementById('brandHomeBtn').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.getElementById('themeToggleBtn').addEventListener('click', () => { const o = ['obsidian', 'titanium', 'porcelain']; triggerThemeSwitch(o[(o.indexOf(state.theme) + 1) % 3]); });
  document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => { state.lang = b.dataset.lang; savePref(LANG_KEY, state.lang); applyLanguage(); renderCategories(); renderHero(); renderGrid(); }));
  document.getElementById('mobileLangBtn').addEventListener('click', () => { const o = ['en', 'zh', 'ms']; state.lang = o[(o.indexOf(state.lang) + 1) % 3]; savePref(LANG_KEY, state.lang); applyLanguage(); renderCategories(); renderHero(); renderGrid(); });
  document.getElementById('ownerModeToggleBtn').addEventListener('click', openAdminPanel);
  document.getElementById('footerOwnerBtn').addEventListener('click', openAdminPanel);
  document.getElementById('heroInspectBtn').addEventListener('click', () => openDetailModal(state.heroId));
  document.getElementById('heroQuickEditBtn').addEventListener('click', () => openOwnerDrawer(state.heroId));
  document.getElementById('heroSwitcherDock').addEventListener('click', (e) => {
    const button = e.target.closest('[data-hero-step]');
    if (button) stepHero(Number(button.dataset.heroStep));
  });
  const stockFilterToggle = document.getElementById('stockFilterToggle');
  const stockFilterPanel = document.getElementById('stockFilterPanel');
  stockFilterToggle.addEventListener('click', () => {
    stockFilterPanel.hidden = !stockFilterPanel.hidden;
    stockFilterToggle.setAttribute('aria-expanded', String(!stockFilterPanel.hidden));
  });
  stockFilterPanel.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || activeAppleSelect) return;
    e.stopPropagation();
    stockFilterPanel.hidden = true;
    stockFilterToggle.setAttribute('aria-expanded', 'false');
    stockFilterToggle.focus();
  });

  const priceCeiling = document.getElementById('stockMaxPrice');
  const stockSearch = document.getElementById('searchInput');
  let searchTimer;
  function setStockPriceError(message) {
    priceCeiling.setCustomValidity?.(message);
    priceCeiling.setAttribute('aria-invalid', String(Boolean(message)));
    document.getElementById('stockPriceHint').textContent = message;
  }
  function resetStockFilters(key = 'all') {
    clearTimeout(searchTimer);
    if (key === 'all') {
      Object.assign(state, filterDefaults, { search: '' });
      stockSearch.value = '';
    } else if (key === 'sort') state.sort = 'featured';
    else if (Object.hasOwn(filterDefaults, key)) state[key] = filterDefaults[key];
    if (key === 'all' || key === 'maxPrice') {
      priceCeiling.value = '';
      setStockPriceError('');
    }
    for (const [id, value] of [['statusFilter', state.statusFilter], ['sortSelect', state.sort]]) {
      const select = document.getElementById(id);
      select.value = value;
      syncAppleSelect(select);
    }
    renderCategories();
    renderGrid();
  }

  document.getElementById('categoryPills').addEventListener('click', e => {
    const button = e.target.closest('[data-cat]');
    if (!button) return;
    state.category = button.dataset.cat;
    button.parentNode.querySelectorAll('[data-cat]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    renderGrid();
  });
  document.getElementById('activeStockFilters').addEventListener('click', e => {
    if (e.target.closest('#toggleSavedOnlyBtn')) {
      state.savedOnly = !state.savedOnly;
      renderGrid();
      document.getElementById('toggleSavedOnlyBtn')?.focus({ preventScroll: true });
      return;
    }
    const button = e.target.closest('[data-clear-stock]');
    if (!button) return;
    resetStockFilters(button.dataset.clearStock);
    stockFilterToggle.focus({ preventScroll: true });
  });
  document.getElementById('clearFiltersBtn').addEventListener('click', () => {
    resetStockFilters();
    stockSearch.focus();
  });
  function queueStockSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderGrid, 100);
  }
  stockSearch.addEventListener('input', () => { state.search = stockSearch.value; queueStockSearch(); });
  priceCeiling.addEventListener('input', () => {
    const text = priceCeiling.value.normalize('NFKC').trim().replace(/^rm\s*/i, '');
    const match = text.match(/^(\d+|\d{1,3}(?:,\d{3})+)\s*(k)?$/i);
    const amount = match && Number(match[1].replaceAll(',', '')) * (match[2] ? 1000 : 1);
    if (priceCeiling.value.trim() && (!Number.isSafeInteger(amount) || amount <= 0)) {
      setStockPriceError(stockCopy().invalidPrice);
      return;
    }
    setStockPriceError('');
    state.maxPrice = amount || null;
    queueStockSearch();
  });
  priceCeiling.addEventListener('blur', () => {
    if (priceCeiling.validity.valid && state.maxPrice) priceCeiling.value = state.maxPrice.toLocaleString('en-MY');
  });
  [stockSearch, priceCeiling].forEach(input => input.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || !input.validity.valid) return;
    clearTimeout(searchTimer);
    renderGrid();
    input.blur();
  }));
  document.getElementById('statusFilter').addEventListener('change', e => { state.statusFilter = e.target.value; syncAppleSelect(e.target); renderGrid(); });
  document.getElementById('sortSelect').addEventListener('change', e => { state.sort = e.target.value; syncAppleSelect(e.target); renderGrid(); });

  document.getElementById('layoutMorphBtn').addEventListener('click', e => {
    const list = state.layoutMode !== 'list';
    state.layoutMode = list ? 'list' : 'grid';
    document.getElementById('vehicleGrid').classList.toggle('layout-list', list);
    e.currentTarget.setAttribute('aria-pressed', String(list));
    e.currentTarget.innerHTML = list ? '<i data-lucide="layout-grid" class="w-4 h-4"></i>' : '<i data-lucide="layout-list" class="w-4 h-4"></i>';
    scheduleIcons();
  });

  // Preserve the active stock view when an explicit stock result opens its own page.
  document.addEventListener('danny:read-stock-preferences', ({detail}) => {
    if (!detail) return;
    for (const key of ['maxPrice', 'maxBudgetFilter', 'showroomFilter', 'savedOnly', 'layoutMode']) detail[key] = state[key];
  });
  document.addEventListener('danny:restore-stock-preferences', ({detail}) => {
    if (!detail || typeof detail !== 'object') return;
    const positive = value => Number.isSafeInteger(value) && value > 0 ? value : null;
    state.maxPrice = positive(detail.maxPrice);
    state.maxBudgetFilter = positive(detail.maxBudgetFilter);
    state.showroomFilter = state.vehicles.some(v => v.showroomId === detail.showroomFilter) ? detail.showroomFilter : null;
    state.savedOnly = detail.savedOnly === true && state.vehicles.some(car => state.savedIds.includes(car.id));
    if ((detail.layoutMode === 'list') !== (state.layoutMode === 'list')) document.getElementById('layoutMorphBtn').click();
    priceCeiling.value = state.maxPrice?.toLocaleString('en-MY') || '';
    setStockPriceError('');
    clearTimeout(searchTimer);
    renderGrid();
  });

  const stockGrid = document.getElementById('vehicleGrid');
  stockGrid.addEventListener('error', e => {
    if (!e.target.matches?.('.showroom-card-cover img')) return;
    e.target.hidden = true;
    e.target.previousElementSibling.hidden = false;
  }, true);
  stockGrid.addEventListener('click', (e) => {
    const save = e.target.closest('[data-toggle-save]');
    if (save) {
      const id = save.dataset.toggleSave, adding = !state.savedIds.includes(id);
      state.savedIds = adding ? [...state.savedIds, id] : state.savedIds.filter(x => x !== id);
      saveSavedIds();
      if (state.savedOnly) {
        if (!state.vehicles.some(car => state.savedIds.includes(car.id))) state.savedOnly = false;
        renderGrid();
        (document.getElementById('toggleSavedOnlyBtn') || stockFilterToggle).focus({ preventScroll: true });
      } else {
        // Keep the current card and its loaded photo in place, including keyboard focus.
        save.setAttribute('aria-pressed', String(adding));
        save.querySelector('span').textContent = adding ? '♥' : '♡';
        renderActiveStockFilters();
      }
      return;
    }
    const open = e.target.closest('[data-open-detail]'); if (open) { openDetailModal(open.dataset.openDetail); return; }
    const comp = e.target.closest('[data-toggle-compare]');
    if (comp) { toggleCompareCar(comp.dataset.toggleCompare); return; }
    const edit = e.target.closest('[data-owner-edit]'); if (edit) { openOwnerDrawer(edit.dataset.ownerEdit); return; }
    const pin = e.target.closest('[data-owner-pin]');
    if (pin) { state.heroId = pin.dataset.ownerPin; renderHero(); showToast('Hero preview on this device only'); }
  });

  function stepDetailCar(dir) { if (!state.activeDetailId) return; const i = state.vehicles.findIndex((v) => v.id === state.activeDetailId); openDetailModal(state.vehicles[(i + dir + state.vehicles.length) % state.vehicles.length].id, dir); }
  function stepDetailPhoto(dir) {
    const car = findCarForDetail(state.activeDetailId); if (!car) return;
    const full = getCarFullGallery(car), list = state.galleryCat === 'All' ? full : full.filter((g) => g.cat === state.galleryCat);
    if (list.length <= 1) return;
    state.splitCompareActive = false; document.getElementById('compareSplitOverlay').classList.add('hidden');
    state.galleryIdx = (state.galleryIdx + dir + list.length) % list.length; renderDetailGallery(car, dir);
  }
  document.getElementById('detailPrevCarBtn').addEventListener('click', () => stepDetailCar(-1));
  document.getElementById('detailNextCarBtn').addEventListener('click', () => stepDetailCar(1));
  document.getElementById('detailMoreRail')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-more-car-id]');
    if (!card) return;
    const nextId = card.dataset.moreCarId;
    const curIdx = state.vehicles.findIndex((v) => v.id === state.activeDetailId);
    const nextIdx = state.vehicles.findIndex((v) => v.id === nextId);
    const dir = nextIdx >= curIdx ? 1 : -1;
    openDetailModal(nextId, dir);
    document.getElementById('closeDetailBtn').focus?.({ preventScroll: true });
  });
  document.getElementById('detailPrevPhotoBtn').addEventListener('click', (e) => { e.stopPropagation(); stepDetailPhoto(-1); });
  document.getElementById('detailNextPhotoBtn').addEventListener('click', (e) => { e.stopPropagation(); stepDetailPhoto(1); });
  document.getElementById('detailModal').addEventListener('click', (e) => { if (e.target.id === 'detailModal') closeAllModals(); });
  document.getElementById('detailModal').addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !e.currentTarget.classList.contains('open')) return;
    const tabbable = [...e.currentTarget.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),summary')]
      .filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
    if (!tabbable.length) return;
    const first = tabbable[0], last = tabbable.at(-1);
    if ((e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  });
  document.getElementById('detailEditBtn').addEventListener('click', () => {
    const id = state.activeDetailId;
    const car = state.vehicles.find((v) => v.id === id);
    let currentSrc = null;
    if (car) {
      const full = getCarFullGallery(car);
      const filtered = state.galleryCat === 'All' ? full : full.filter((g) => g.cat === state.galleryCat);
      const list = filtered.length ? filtered : full;
      const cur = list[state.galleryIdx] || list[0];
      if (cur && !cur.isDoc) currentSrc = cur.src;
    }
    closeAllModals(false, true);
    openOwnerDrawer(id, false, currentSrc);
  });
  document.getElementById('detailShareLinkBtn').addEventListener('click', () => { const c = findCarForDetail(state.activeDetailId); if (c) copyText(buildVehicleListingUrl(c), `Share link copied`); });
  document.getElementById('detailPosterBtn')?.addEventListener('click', () => generateStoryPoster(state.activeDetailId));
  document.getElementById('drawerPosterBtn').addEventListener('click', () => generateStoryPoster(state.activeEditId));
  ['calcDownSlider', 'calcTenureSlider', 'calcRateSlider'].forEach((id) => document.getElementById(id).addEventListener('input', () => updateLoanCalc(false)));
  document.getElementById('detailCompareToggleBtn').addEventListener('click', () => {
    const id = state.activeDetailId; if (!id) return;
    toggleCompareCar(id);
    document.getElementById('detailCompareLabel').textContent = state.compareIds.includes(id) ? compareCopy().added : t('compare');
    document.getElementById('detailCompareToggleBtn').setAttribute?.('aria-pressed', String(state.compareIds.includes(id)));
  });
  document.getElementById('detailGalleryTabs').addEventListener('click', (e) => {
    const car = findCarForDetail(state.activeDetailId);
    if (!car) return;
    if (e.target.closest('#toggleSplitCompareBtn')) {
      const full = getCarFullGallery(car), interior = taggedInterior(full); if (!interior) return;
      state.splitCompareActive = !state.splitCompareActive;
      const ov = document.getElementById('compareSplitOverlay');
      if (state.splitCompareActive) { setDetailMainImage(full[0].src, car); document.getElementById('compareSplitTopImg').src = interior.src; ov.classList.remove('hidden'); } else { ov.classList.add('hidden'); syncDetailFitUI(car); }
      return;
    }
    const b = e.target.closest('[data-gal-cat]');
    if (b) {
      state.splitCompareActive = false;
      document.getElementById('compareSplitOverlay').classList.add('hidden');
      state.galleryCat = b.dataset.galCat;
      state.galleryIdx = 0;
      renderDetailGallery(car);
      const selected = e.currentTarget.querySelector('[data-gal-cat][aria-pressed="true"]');
      revealPhotoButton(selected);
      selected?.focus({ preventScroll: true });
    }
  });
  document.getElementById('detailGalleryThumbs').addEventListener('click', (e) => {
    const car = findCarForDetail(state.activeDetailId); if (!car) return;
    const b = e.target.closest('[data-gallery-idx]');
    if (b) { state.splitCompareActive = false; document.getElementById('compareSplitOverlay').classList.add('hidden'); const nextIdx = Number(b.dataset.galleryIdx) || 0; const dir = nextIdx === state.galleryIdx ? 0 : (nextIdx > state.galleryIdx ? 1 : -1); state.galleryIdx = nextIdx; renderDetailGallery(car, dir); }
  });

  const splitOv = document.getElementById('compareSplitOverlay'); let splitDrag = false;
  const moveSplit = (e) => { const r = splitOv.getBoundingClientRect(), cx = e.touches ? e.touches[0].clientX : e.clientX, p = Math.max(5, Math.min(95, ((cx - r.left) / r.width) * 100)); document.getElementById('compareSplitTopImg').style.clipPath = `inset(0 ${100 - p}% 0 0)`; document.getElementById('compareSplitDivider').style.left = p + '%'; };
  splitOv.addEventListener('mousedown', (e) => { splitDrag = true; moveSplit(e); });
  window.addEventListener('mousemove', (e) => { if (splitDrag) moveSplit(e); });
  window.addEventListener('mouseup', () => { splitDrag = false; });
  splitOv.addEventListener('touchstart', (e) => { splitDrag = true; moveSplit(e); }, { passive: true });
  splitOv.addEventListener('touchmove', (e) => { if (splitDrag) moveSplit(e); }, { passive: true });
  window.addEventListener('touchend', () => { splitDrag = false; });

  // The enlarged view follows the same committed image as the sheet.
  function syncDetailZoom() {
    const image = document.getElementById('detailImage');
    const zoom = document.getElementById('lightboxImg');
    zoom.src = image.src;
    zoom.alt = image.alt;
    document.getElementById('lightboxTitle').textContent = image.alt;
    const single = document.getElementById('detailNextPhotoBtn').classList.contains('hidden');
    for (const id of ['detailZoomPrev','detailZoomNext']) document.getElementById(id).hidden = single;
  }
  function openDetailPhotoLightbox() {
    if (!lastDetailSrc || state.splitCompareActive || !document.getElementById('detailImgErrorOverlay').classList.contains('hidden')) return;
    lightboxFromDetail = true;
    syncDetailZoom();
    document.getElementById('lightboxVideoLink')?.classList.add('hidden');
    const viewer = document.getElementById('lightboxModal');
    viewer.dataset.carViewer = 'true';
    viewer.classList.add('open');
    document.getElementById('detailModal').inert = true;
    document.getElementById('closeLightboxBtn').focus?.({ preventScroll: true });
  }
  document.getElementById('detailExpandBtn').addEventListener('click', openDetailPhotoLightbox);
  document.getElementById('detailImage').addEventListener('click', openDetailPhotoLightbox);
  document.getElementById('detailZoomPrev').addEventListener('click', () => stepDetailPhoto(-1));
  document.getElementById('detailZoomNext').addEventListener('click', () => stepDetailPhoto(1));
  document.getElementById('lightboxModal').addEventListener('keydown', e => {
    if (!lightboxFromDetail) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      stepDetailPhoto(e.key === 'ArrowLeft' ? -1 : 1);
    } else if (e.key === 'Tab') {
      const controls = [...e.currentTarget.querySelectorAll('button:not([hidden])')];
      const step = e.shiftKey ? -1 : 1;
      e.preventDefault();
      controls[(controls.indexOf(document.activeElement) + step + controls.length) % controls.length]?.focus();
    }
  });

  // Only warm a cover on intentional desktop hover; never on touch or Save-Data.
  document.getElementById('vehicleGrid').addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target.closest('[data-open-detail]');
    if (!card) return;
    const car = state.vehicles.find((v) => v.id === card.dataset.openDetail);
    if (!car) return;
    warmImage(getCarFullGallery(car)[0]?.src);
  }, true);

  // The number in the service card is an in-stock count, independent of a previous search.
  function openServiceStock({ budget = null, showroom = null }) {
    Object.assign(state, { category: 'All', search: '', savedOnly: false, statusFilter: 'In Stock',
      maxPrice: null, maxBudgetFilter: budget, showroomFilter: showroom });
    priceCeiling.value = stockSearch.value = '';
    setStockPriceError('');
    const status = document.getElementById('statusFilter');
    status.value = state.statusFilter;
    syncAppleSelect(status);
    renderCategories();
    renderGrid();
    document.getElementById('showroom').scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'instant' : 'smooth' });
  }
  document.getElementById('bentoBudgetSlider').addEventListener('input', updateBudgetBento);
  document.getElementById('bentoFilterJumpBtn').addEventListener('click', () => openServiceStock({ budget: Number(document.getElementById('bentoBudgetSlider').value) }));
  const deliveryRailEl = document.getElementById('deliveryRail');
  deliveryRailEl.addEventListener('scroll', syncDeliveryControls, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncDeliveryControls).observe(deliveryRailEl);
  else window.addEventListener('resize', syncDeliveryControls);
  for (const [key, direction] of [['deliveryPrev', -1], ['deliveryNext', 1]]) {
    document.getElementById(key).addEventListener('click', () => {
      const [first, second] = deliveryRailEl.children;
      if (!second) return;
      const step = second.offsetLeft - first.offsetLeft;
      deliveryRailEl.scrollBy({ left: step * direction, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
  }
  deliveryRailEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lightbox-idx]'); if (!b) return;
    const d = getDeliveries()[Number(b.dataset.lightboxIdx)];
    if (!d) return;
    document.getElementById('lightboxImg').src = d.img;
    document.getElementById('lightboxTitle').textContent = [d.title, d.sub].filter(Boolean).join(' · ');
    const vl = document.getElementById('lightboxVideoLink'); if (d.video) { vl.href = d.video; vl.classList.remove('hidden'); } else vl.classList.add('hidden');
    lightboxFromDetail = false;
    document.getElementById('lightboxImg').alt = d.title;
    document.getElementById('lightboxModal').classList.add('open'); markModalOpened();
  });
  document.getElementById('lightboxModal').addEventListener('click', (e) => { if (e.target.id === 'lightboxModal') { if (lightboxFromDetail) closeLightboxOnly(); else closeAllModals(); } });
  document.getElementById('tintSizeToggle').addEventListener('click', (e) => { const b = e.target.closest('[data-size]'); if (b) { state.tintSize = b.dataset.size; renderTintBento(); } });
  document.getElementById('tintPackageGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-tint-id]'); if (b) { state.tintId = b.dataset.tintId; renderTintBento(); } });
  document.getElementById('showroomTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-loc-id]'); if (b) { state.activeLocId = b.dataset.locId; renderLocations(); } });
  document.getElementById('copyAddressBtn').addEventListener('click', () => { const sr = SHOWROOMS.find((x) => x.id === state.activeLocId) || SHOWROOMS[0]; copyText(`${sr.label} — ${sr.address}`, t('copied')); });
  document.getElementById('locCarsHereBtn').addEventListener('click', () => openServiceStock({ showroom: state.activeLocId }));
  document.getElementById('showroomMapPanel')?.addEventListener('toggle', updateGoogleMap);
  document.querySelectorAll('.map-style-btn').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); state.mapStyle = b.dataset.mapStyle; updateGoogleMap(); }));
  document.querySelectorAll('.map-zoom-btn').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); state.mapZoom = Number(b.dataset.mapZoom); updateGoogleMap(); }));
  document.getElementById('locateMeBtn').addEventListener('click', () => {
    const txt = document.getElementById('locateMeText');
    if (!navigator.geolocation) { showToast(t('unavailable')); return; }
    txt.textContent = t('locating');
    navigator.geolocation.getCurrentPosition((pos) => {
      state.userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      let nearest = SHOWROOMS[0], best = Infinity;
      SHOWROOMS.forEach((s) => { const d = haversineKm(state.userCoords.lat, state.userCoords.lng, s.lat, s.lng); if (d < best) { best = d; nearest = s; } });
      state.activeLocId = nearest.id; renderLocations(); updateLocateBadge(); showToast(`${nearest.name} · ≈ ${best.toFixed(1)} km`);
    }, () => { updateLocateBadge(); showToast(t('permission')); }, { timeout: 6000 });
  });

  // Owner modal controls only exist once their separate shell is mounted.
  function bindOwnerLogin(modal) {
    modal.addEventListener('click', (e) => { if (e.target.id === 'ownerLoginModal') closeAllModals(); });

    document.getElementById('toggleLoginPassBtn')?.addEventListener('click', (e) => {
      e.preventDefault();
      const passEl = document.getElementById('loginPass');
      if (!passEl) return;
      setLoginPassVisible(passEl.type === 'password');
      passEl.focus();
    });

    ['keydown', 'keyup'].forEach((evName) => {
      document.getElementById('loginPass')?.addEventListener(evName, (e) => {
        const capsEl = document.getElementById('capsLockHint');
        if (capsEl && typeof e.getModifierState === 'function') {
          capsEl.classList.toggle('hidden', !e.getModifierState('CapsLock'));
        }
      });
    });

    ['loginUser', 'loginPass'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', () => {
        document.getElementById('loginError')?.classList.add('hidden');
      });
    });

    document.getElementById('loginUser')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('loginPass')?.focus();
      }
    });

    document.getElementById('ownerLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('loginError');
      const submitBtn = document.getElementById('submitLoginBtn');
      const username = (document.getElementById('loginUser')?.value || '').trim();
      const password = document.getElementById('loginPass')?.value || '';
      errEl.classList.add('hidden');
      if (!username || !password) {
        errEl.textContent = !username ? 'Enter owner ID.' : 'Enter passcode.';
        errEl.classList.remove('hidden');
        triggerLoginShake();
        return;
      }
      submitBtn.disabled = true; submitBtn.textContent = 'Verifying…';
      try {
        const res = await fetch('/api/owner/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          if (!await checkServerSession()) {
            errEl.textContent = 'Could not load your stock. Please try again.';
            errEl.classList.remove('hidden');
            return;
          }
          document.getElementById('ownerLoginModal').classList.remove('open');
          if (location.hash.startsWith('#edit=')) checkDeepLink();
          else openAdminPanel();
          showToast('Signed in ✓');
        } else {
          errEl.textContent = data.error || 'Incorrect owner ID or passcode.';
          errEl.classList.remove('hidden');
          triggerLoginShake();
        }
      } catch (err) {
        errEl.textContent = 'Owner login requires Cloudflare deployment.';
        errEl.classList.remove('hidden');
        triggerLoginShake();
      } finally {
        submitBtn.disabled = false; submitBtn.textContent = 'Unlock Admin Panel';
      }
    });
  }

  function bindAdminPanel(modal) {
    modal.addEventListener('click', (e) => { if (e.target.id === 'adminPanelModal') closeAllModals(); });
    document.getElementById('adminToggleLiveEditBtn').addEventListener('click', () => setOwnerMode(!state.ownerMode));
    document.getElementById('adminSignOutBtn').addEventListener('click', async () => {
      clearAdminSession();
      try {
        const res = await fetch('/api/owner/logout', { method: 'POST', credentials: 'same-origin' });
        if (!res.ok) throw Error('Sign-out not confirmed');
        showToast('Signed out');
      } catch (e) { showToast('Sign-out not confirmed. Reconnect and try again.'); }
    });
    document.getElementById('adminAddCarBtn').addEventListener('click', () => editFromAdmin(null, true));
    document.getElementById('adminStockSearch').addEventListener('input', renderAdminPanel);
    document.querySelectorAll('[data-owner-filter]').forEach(b => b.addEventListener('click', () => {
      adminFilter = b.dataset.ownerFilter;
      renderAdminPanel();
    }));
    document.getElementById('adminClearFilter').addEventListener('click', () => {
      adminFilter = 'all';
      document.getElementById('adminStockSearch').value = '';
      renderAdminPanel();
      document.getElementById('adminStockSearch').focus();
    });
    document.getElementById('adminExportBtn').addEventListener('click', () => {
      if (!state.ownerAuthed) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state.ownerVehicles, null, 2)], { type: 'application/json' }));
      a.download = 'danny-recond-inventory.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });
    document.getElementById('adminImportInput').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file || !state.ownerAuthed) return;
      event.target.value = '';
      try {
        if (file.size > 2_000_000) throw Error('Use an inventory export under 2 MB.');
        const rows = JSON.parse(await file.text());
        if (!Array.isArray(rows) || !rows.length || rows.length > 500 || rows.some(car => !car || !/^[a-zA-Z0-9_-]{1,90}$/.test(car.id) || typeof car.model !== 'string' || !Array.isArray(car.gallery))) throw Error('Choose a Website Admin inventory export.');
        if (!state.ownerAuthed) return;
        const incoming = new Map(rows.map(car => [car.id, car]));
        if (incoming.size !== rows.length) throw Error('Duplicate ID in inventory.');
        const ids = new Set([...state.ownerVehicles, ...state.deletedVehicles].map(v => v.id));
        const additions = rows.filter(v => !ids.has(v.id));
        if (!additions.length) { showToast('Already in inventory. No cars changed.'); return; }
        if (!window.confirm(`Import ${additions.length} new cars as local drafts? Existing cars stay unchanged.`)) return;
        state.ownerVehicles.unshift(...additions.map(car => ({ ...car, _localUnsaved: true })));
        adminFilter = 'draft';
        document.getElementById('adminStockSearch').value = '';
        document.querySelector('[data-admin-tab="stock"]')?.click();
        renderAdminPanel();
        showToast('Local drafts only. Open a car to save it.');
      } catch (e) { showToast(e instanceof SyntaxError ? 'Invalid inventory JSON.' : e.message); }
    });
    document.getElementById('adminPublishNowBtn')?.addEventListener('click', (e) => {
      e.preventDefault();
      openPublishConfirm(null, 'admin');
    });
    document.getElementById('adminInventoryList').addEventListener('click', (e) => {
      const pb = e.target.closest('[data-admin-publish]'); if (pb) { openPublishConfirm(pb.dataset.adminPublish, 'admin'); return; }
      const ed = e.target.closest('[data-admin-edit]'); if (ed) { editFromAdmin(ed.dataset.adminEdit); return; }
      const ps = e.target.closest('[data-admin-poster]'); if (ps) { generateStoryPoster(ps.dataset.adminPoster); return; }
      const dl = e.target.closest('[data-admin-delete]'); if (dl) openDeleteConfirm(dl.dataset.adminDelete);
    });
    document.querySelectorAll('.admin-tab-btn').forEach((btn) => btn.addEventListener('click', () => {
      const tab = btn.dataset.adminTab;
      document.querySelectorAll('.admin-tab-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.adminTab === tab)));
      document.getElementById('adminWorkspaceScroll').scrollTop = 0;
      document.getElementById('adminTabStock').classList.toggle('hidden', tab !== 'stock');
      document.getElementById('adminTabWebsite').classList.toggle('hidden', tab !== 'website');
      document.getElementById('adminTabBrand').classList.toggle('hidden', tab !== 'brand');
      if (tab === 'website') {
        const c = state.siteConfig;
        document.getElementById('siteEditTitle').value = c.brandTitle; document.getElementById('siteEditSub').value = c.brandSub;
        document.getElementById('siteEditWa').value = c.whatsapp; document.getElementById('siteEditHours').value = c.hours;
        document.getElementById('toggleModBudget').checked = c.showBudget; document.getElementById('toggleModHandovers').checked = c.showHandovers;
        document.getElementById('toggleModTint').checked = c.showTint; document.getElementById('toggleModMap').checked = c.showMap;
      }
    }));
    const syncSite = () => {
      state.siteConfig.brandTitle = document.getElementById('siteEditTitle').value.trim() || 'DANNY RECOND';
      state.siteConfig.brandSub = document.getElementById('siteEditSub').value.trim() || 'SELECT';
      state.siteConfig.whatsapp = document.getElementById('siteEditWa').value.replace(/[^\d]/g, '') || WA_PHONE;
      state.siteConfig.hours = document.getElementById('siteEditHours').value.trim() || 'Mon–Sat 10–5 · Sun 11–4';
      state.siteConfig.showBudget = document.getElementById('toggleModBudget').checked; state.siteConfig.showHandovers = document.getElementById('toggleModHandovers').checked;
      state.siteConfig.showTint = document.getElementById('toggleModTint').checked; state.siteConfig.showMap = document.getElementById('toggleModMap').checked;
      saveSiteConfig(); applySiteConfig();
    };
    ['siteEditTitle', 'siteEditSub', 'siteEditWa', 'siteEditHours'].forEach((id) => document.getElementById(id).addEventListener('input', syncSite));
    ['toggleModBudget', 'toggleModHandovers', 'toggleModTint', 'toggleModMap'].forEach((id) => document.getElementById(id).addEventListener('change', syncSite));
    document.querySelectorAll('[data-admin-palette]').forEach((b) => b.addEventListener('click', () => triggerThemeSwitch(b.dataset.adminPalette)));
    document.getElementById('adminPortraitUpload').addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      state.siteConfig.portrait = await uploadMediaToCloudflare(f);
      saveSiteConfig(); applySiteConfig(); showToast('Portrait preview updated on this device'); e.target.value = '';
    });
    document.getElementById('adminDeletedList')?.addEventListener('click', async (e) => { const btn = e.target.closest('[data-admin-restore]'); if (btn) await undoDeleteListing(btn.dataset.adminRestore); });
  }
  // Allows an already mounted shell in the in-memory owner preview.
  const mountedLogin = document.getElementById('ownerLoginModal');
  const mountedAdmin = document.getElementById('adminPanelModal');
  if (mountedLogin) bindOwnerLogin(mountedLogin);
  if (mountedAdmin) bindAdminPanel(mountedAdmin);
  document.getElementById('addCarBtn').addEventListener('click', addNewCar);
  document.getElementById('ownerManageBtn').addEventListener('click', openAdminPanel);
  document.querySelectorAll('[data-owner-section]').forEach(btn => btn.addEventListener('click', () => {
    const section = document.getElementById(btn.dataset.ownerSection);
    section?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    const focus = btn.dataset.ownerSection === 'ownerPriceField' ? document.getElementById('editPrice') : section;
    focus?.focus?.({ preventScroll: true });
  }));

  document.getElementById('saveDraftBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('saveDraftBtn');
    const car = state.ownerVehicles.find((v) => v.id === state.activeEditId);
    if (!car) { closeAllModals(); return; }
    if (!validateEditedMileage(car)) return;
    const isNew = Boolean(state.editIsNew || car._localUnsaved);
    const diff = (!isNew && state.editSnapshot)
      ? computeVehicleEditDiff(car, state.editSnapshot, state.editAuctionChanged)
      : { uiFields: new Set(), cmsFields: [] };
    if (!isNew && state.editSnapshot && diff.uiFields.size === 0) {
      state.editSnapshot = null; state.editIsNew = false; state.editDirty = false; state.editAuctionChanged = false; state.editPrevHeroId = null;
      updateEditDirtyUI(); closeAllModals();
      return;
    }
    if (btn) btn.disabled = true;
    let res = { ok: true };
    try {
      if (state.ownerAuthed) {
        res = await saveDraftToCloudflare({
          vehicleId: car.id,
          editedFields: isNew ? null : diff.uiFields,
          cmsFields: isNew ? null : diff.cmsFields,
          isNew,
        });
      }
    } finally {
      if (btn) btn.disabled = false;
    }
    if (!res.ok) return;
    state.editSnapshot = null;
    state.editIsNew = false;
    state.editDirty = false;
    state.editAuctionChanged = false;
    state.editPrevHeroId = null;
    updateEditDirtyUI();
    closeAllModals();
  });

  document.getElementById('doneEditBtn').addEventListener('click', async () => {
    const car = state.ownerVehicles.find((v) => v.id === state.activeEditId);
    if (!car) { closeAllModals(); return; }
    if (!validateEditedMileage(car)) return;
    openPublishConfirm(car.id, 'drawer');
  });
  document.getElementById('cancelEditBtn')?.addEventListener('click', () => { closeAllModals(); });
  document.getElementById('ownerDrawer').addEventListener('click', (e) => { if (e.target.id === 'ownerDrawer') closeAllModals(); });
  ['editBrand', 'editModel', 'editPrice', 'editYear', 'editMileage', 'editColor', 'editEngine', 'editCategory', 'editShowroom', 'editVariant', 'editHighlights', 'editFocalX', 'editFocalY', 'editZoom'].forEach((id) => document.getElementById(id).addEventListener('input', commitEdit));
  document.querySelectorAll('.studio-step-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const inp = document.getElementById(btn.dataset.stepTarget);
      if (!inp) return;
      const delta = Number(btn.dataset.stepDelta) || 0;
      const cur = Number(inp.value) || (inp.id === 'editYear' ? 2024 : 0);
      const min = inp.min !== '' ? Number(inp.min) : -Infinity;
      const max = inp.max !== '' ? Number(inp.max) : Infinity;
      const next = Math.max(min, Math.min(max, cur + delta));
      inp.value = String(next);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  document.querySelectorAll('.edit-status-btn').forEach((b) => b.addEventListener('click', () => { const c = state.ownerVehicles.find((v) => v.id === state.activeEditId); if (c) { c.status = b.dataset.editStatus; state.editDirty = true; updateEditDirtyUI(); syncOwnerPreview(c); } }));
  document.querySelectorAll('.aspect-preset-btn').forEach((b) => b.addEventListener('click', () => {
    const f = document.getElementById('ownerPreviewFrame');
    f.classList.remove('aspect-[4/3]', 'aspect-[16/9]');
    f.classList.add(b.dataset.aspect);
    document.querySelectorAll('.aspect-preset-btn').forEach((btn) => {
      const act = btn === b;
      btn.className = 'aspect-preset-btn px-2.5 py-1 rounded-lg ' + (act ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-bold' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]');
    });
  }));
  document.getElementById('ownerResetFocalBtn')?.addEventListener('click', () => {
    document.getElementById('editFocalX').value = 50;
    document.getElementById('editFocalY').value = 50;
    document.getElementById('editZoom').value = 100;
    commitEdit();
  });
  const pFrame = document.getElementById('ownerPreviewFrame'); let pDrag = false;
  const setFocal = (e) => { const r = pFrame.getBoundingClientRect(), cx = e.touches ? e.touches[0].clientX : e.clientX, cy = e.touches ? e.touches[0].clientY : e.clientY; document.getElementById('editFocalX').value = Math.round(Math.max(0, Math.min(100, ((cx - r.left) / r.width) * 100))); document.getElementById('editFocalY').value = Math.round(Math.max(0, Math.min(100, ((cy - r.top) / r.height) * 100))); commitEdit(); };
  pFrame.addEventListener('mousedown', (e) => { if (e.target.closest('button')) return; pDrag = true; setFocal(e); }); window.addEventListener('mousemove', (e) => { if (pDrag) setFocal(e); }); window.addEventListener('mouseup', () => { pDrag = false; });
  // Let a completed tap use the browser's compatibility mouse event. A vertical
  // swipe must only scroll the editor, never change the cover's focal point.
  document.getElementById('ownerSetCoverBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const c = state.ownerVehicles.find((v) => v.id === state.activeEditId);
    if (!c) return;
    const active = getActiveEditPhoto(c);
    if (!active) return;
    c.image = active.src;
    c.coverPhotoId = active.id || '';
    if (active.focalX != null || active.focalY != null || active.focalZoom != null) {
      const f = getPhotoFraming(c, active);
      c.focalX = f.focalX; c.focalY = f.focalY; c.zoom = f.zoom;
    }
    state.editDirty = true; updateEditDirtyUI();
    syncOwnerPreview(c);
    showToast('Cover selected · Not saved yet');
  });
  document.getElementById('ownerPhotoUpload').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const c = state.ownerVehicles.find((v) => v.id === state.activeEditId); if (!c) return;
    showToast('Uploading photo…');
    const url = await uploadMediaToCloudflare(f);
    c.image = url;
    c.coverPhotoId = '';
    const gal = ensureCarGallery(c);
    const existingIdx = gal.findIndex((g) => g.src === url);
    if (existingIdx >= 0) { state.activeEditPhotoIdx = existingIdx; c.coverPhotoId = gal[existingIdx].id || ''; }
    else { gal.unshift({ label: 'Exterior', cat: 'Exterior', src: url, focalX: c.focalX ?? 50, focalY: c.focalY ?? 50, focalZoom: c.zoom ?? 100 }); state.activeEditPhotoIdx = 0; }
    syncOwnerSlidersForActivePhoto(c);
    state.editDirty = true; updateEditDirtyUI();
    syncOwnerPreview(c); showToast('Cover added · Not saved yet'); e.target.value = '';
  });
  document.getElementById('ownerAuctionUpload').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const c = state.ownerVehicles.find((v) => v.id === state.activeEditId); if (!c) return;
    showToast('Uploading auction sheet…');
    const url = await uploadMediaToCloudflare(f, 2200, 0.88);
    c.auctionSheet = url;
    c._newAuctionReport = { url, name: f.name || 'auction-sheet', ...(f.type ? { type: f.type } : {}) };
    state.editAuctionChanged = true;
    state.editDirty = true; updateEditDirtyUI();
    showToast('Auction sheet ready — tap Save'); e.target.value = '';
  });
  document.getElementById('ownerGalleryAdd').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []), c = state.ownerVehicles.find((v) => v.id === state.activeEditId);
    if (!c || !files.length) return;
    if (!Array.isArray(c.gallery)) c.gallery = !isPlaceholderMedia(c.image) ? [{ label: 'Exterior', cat: 'Exterior', src: c.image }] : [];
    const cat = document.getElementById('ownerUploadCat').value || 'Exterior';
    showToast(`Uploading ${files.length} photo(s)…`);
    for (const f of files) {
      const url = await uploadMediaToCloudflare(f);
      c.gallery.push({ label: `${cat} ${c.gallery.length + 1}`, cat, src: url });
      if (isPlaceholderMedia(c.image)) c.image = url;
    }
    state.editDirty = true; updateEditDirtyUI();
    syncOwnerPreview(c); showToast('Photos added · Not saved yet'); e.target.value = '';
  });
  const ownerGalStrip = document.getElementById('ownerGalleryStrip');
  ownerGalStrip.addEventListener('wheel', (e) => {
    if (ownerGalStrip.scrollWidth > ownerGalStrip.clientWidth && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      e.preventDefault();
      ownerGalStrip.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  document.getElementById('ownerGalleryPrevBtn')?.addEventListener('click', () => {
    ownerGalStrip.scrollBy({ left: -240, behavior: 'smooth' });
  });
  document.getElementById('ownerGalleryNextBtn')?.addEventListener('click', () => {
    ownerGalStrip.scrollBy({ left: 240, behavior: 'smooth' });
  });
  document.getElementById('ownerOptimizeCarBtn')?.addEventListener('click', async () => {
    if (!state.ownerAuthed) { openOwnerLogin(); return; }
    const car = state.ownerVehicles.find((v) => v.id === state.activeEditId);
    if (!car) return;
    const btn = document.getElementById('ownerOptimizeCarBtn');
    const lbl = document.getElementById('ownerOptimizeCarLabel');
    const urls = new Set();
    if (car.image && car.image.includes('/assets/uploads/')) urls.add(car.image);
    (car.gallery || []).forEach((g) => { if (g.src && g.src.includes('/assets/uploads/') && g.cat !== 'Docs' && !g.isDoc) urls.add(g.src); });
    const list = Array.from(urls).filter((u) => {
      const cached = imageSizeCache.get(u);
      return !cached || cached > FAST_IMAGE_BYTES;
    });
    if (!list.length) { showToast('All photos on this car are already Fast (≤ 250 KB) ✓'); return; }
    btn.disabled = true;
    const replaced = new Map();
    let savedBytes = 0, done = 0;
    try {
      for (const oldUrl of list) {
        done++;
        if (lbl) lbl.textContent = `${done}/${list.length}…`;
        const resp = await fetch(oldUrl, { credentials: 'same-origin' });
        if (!resp.ok) continue;
        const origBlob = await resp.blob();
        if (origBlob.size <= FAST_IMAGE_BYTES) {
          imageSizeCache.set(oldUrl, origBlob.size);
          continue;
        }
        const small = await compressImageForUpload(origBlob, 1600, 0.82);
        if (!small || small.size >= origBlob.size * 0.88) {
          imageSizeCache.set(oldUrl, origBlob.size);
          continue;
        }
        const upRes = await fetch('/api/owner/media', { method: 'POST', headers: { 'Content-Type': small.type || 'image/jpeg' }, body: small, credentials: 'same-origin' });
        if (!upRes.ok) continue;
        const upData = await upRes.json().catch(() => ({}));
        if (upData.url) {
          imageSizeCache.set(upData.url, small.size);
          replaced.set(oldUrl, upData.url);
          savedBytes += (origBlob.size - small.size);
        }
      }
      if (replaced.size > 0) {
        if (replaced.has(car.image)) car.image = replaced.get(car.image);
        (car.gallery || []).forEach((g) => { if (replaced.has(g.src)) g.src = replaced.get(g.src); });
        preloadedImgs.clear();
        state.editDirty = true;
        updateEditDirtyUI();
        syncOwnerPreview(car);
        renderHero();
        renderGrid();
        showToast(`Optimized ${replaced.size} photo(s) · saved ${formatFileSize(savedBytes)} — tap Save`);
      } else {
        syncOwnerPreview(car);
        showToast('Photos are already as fast as possible ✓');
      }
    } catch (err) {
      showToast('Optimization paused — please retry');
    } finally {
      btn.disabled = false;
      refreshOwnerImageSizes(car);
    }
  });
  ownerGalStrip.addEventListener('click', (e) => {
    const c = state.ownerVehicles.find((v) => v.id === state.activeEditId); if (!c || !Array.isArray(c.gallery)) return;
    const del = e.target.closest('[data-del-gal-idx]');
    if (del && c.gallery.length > 1) {
      const delIdx = Number(del.dataset.delGalIdx);
      const rm = c.gallery.splice(delIdx, 1)[0];
      if (rm && rm.src === c.image) {
        c.image = c.gallery[0].src;
        c.coverPhotoId = c.gallery[0].id || '';
        const nf = getPhotoFraming(c, c.gallery[0]);
        c.focalX = nf.focalX; c.focalY = nf.focalY; c.zoom = nf.zoom;
      }
      if (state.activeEditPhotoIdx >= c.gallery.length) state.activeEditPhotoIdx = c.gallery.length - 1;
      else if (delIdx < state.activeEditPhotoIdx) state.activeEditPhotoIdx = Math.max(0, state.activeEditPhotoIdx - 1);
      syncOwnerSlidersForActivePhoto(c);
      state.editDirty = true; updateEditDirtyUI(); syncOwnerPreview(c);
      return;
    }
    const sel = e.target.closest('[data-select-gal-idx]');
    if (sel) {
      const idx = Number(sel.dataset.selectGalIdx);
      if (Number.isFinite(idx) && c.gallery[idx]) {
        state.activeEditPhotoIdx = idx;
        syncOwnerSlidersForActivePhoto(c);
        syncOwnerPreview(c);
      }
    }
  });
  document.getElementById('pinHeroFromDrawerBtn').addEventListener('click', () => { if (state.activeEditId) { state.heroId = state.activeEditId; renderHero(); showToast('Hero preview on this device only'); } });
  let pendingDeleteId = null;
  let deletingListing = false;
  let restoringListingId = null;

  function uiStatusToCmsStatus(status) {
    if (status === 'Booked') return 'reserved';
    if (status === 'Sold') return 'sold';
    return 'available';
  }

  function isVehicleLiveInFacebookFeed(car) {
    if (!car || car._localUnsaved) return false;
    const pubList = Array.isArray(state.publishedDocument?.vehicles) ? state.publishedDocument.vehicles : null;
    const raw = (pubList ? pubList.find((x) => x && x.id === car.id) : null)
      || (pubList ? null : ((state.cmsDocument?.vehicles || []).find((x) => x && x.id === car.id) || car._raw || null));
    if (!raw || raw.facebookHidden) return false;
    const cmsStatus = raw.status || uiStatusToCmsStatus(car.status);
    if (!['available', 'reserved'].includes(cmsStatus)) return false;
    const make = String(raw.make || raw.brand || car.brand || '').trim();
    const model = String(raw.model || car.model || '').trim();
    const stockId = String(raw.stockId || getVehicleStockId(car) || '').trim();
    const rawPrice = raw.priceRm ?? raw.price ?? car.price;
    const numericPrice = rawPrice != null && rawPrice !== '' && Number.isFinite(Number(rawPrice)) ? Number(rawPrice) : 0;
    const hasPhoto = Array.isArray(raw.gallery)
      ? raw.gallery.some((m) => m && m.url && m.visible !== false && !m.video)
      : Boolean(raw.coverImageUrl || car.image || (Array.isArray(car.gallery) && car.gallery.some((g) => g && g.src)));
    return Boolean(make && model && stockId && numericPrice > 0 && hasPhoto);
  }

  function syncArchivedVehiclesFromCms(doc) {
    if (!doc || !Array.isArray(doc.vehicles)) return;
    const existingById = new Map((state.deletedVehicles || []).map((e) => [e.id, e]));
    const activeIds = new Set(state.ownerVehicles.map((v) => v.id));
    doc.vehicles.forEach((raw) => {
      if (!raw || activeIds.has(raw.id)) return;
      const isWebsiteHidden = Boolean(raw.websiteHidden);
      const isLegacyArchived = raw.status === 'archived';
      if (!isWebsiteHidden && !isLegacyArchived) return;
      if (!existingById.has(raw.id)) {
        const mapped = mapCmsVehicle(raw);
        const knownPrev = ['available', 'reserved', 'sold'].includes(raw.previousStatus) ? raw.previousStatus : null;
        const needsStatusChoice = Boolean(isLegacyArchived && !isWebsiteHidden && !knownPrev);
        if (needsStatusChoice) {
          mapped.status = 'Archived';
        } else if (knownPrev) {
          mapped.status = knownPrev === 'sold' ? 'Sold' : knownPrev === 'reserved' ? 'Booked' : 'In Stock';
        }
        existingById.set(raw.id, {
          id: raw.id,
          car: mapped,
          index: 0,
          prevCmsStatus: needsStatusChoice ? null : (knownPrev || raw.status || uiStatusToCmsStatus(mapped.status)),
          needsStatusChoice,
          restoreMode: isLegacyArchived ? 'archived' : 'websiteHidden',
          localOnly: false,
          deletedAt: Date.now(),
        });
      }
    });
    state.deletedVehicles = Array.from(existingById.values());
  }

  function formatDeleteVehicleLabel(car) {
    return [car?.year, car?.brand, car?.model].filter(Boolean).join(' ').trim() || 'Untitled listing';
  }

  function closeDeleteConfirm() {
    if (deletingListing) return;
    pendingDeleteId = null;
    const modal = document.getElementById('deleteConfirmModal');
    if (modal) modal.classList.remove('open');
    const errBox = document.getElementById('deleteConfirmError');
    if (errBox) { errBox.textContent = ''; errBox.classList.add('hidden'); }
    syncBodyScrollLock();
  }

  function openDeleteConfirm(carId) {
    const car = state.ownerVehicles.find((v) => v.id === carId);
    if (!car) return;
    pendingDeleteId = car.id;
    const carName = formatDeleteVehicleLabel(car);
    const stockId = getVehicleStockId(car) || '—';
    const titleEl = document.getElementById('deleteConfirmTitle');
    if (titleEl) titleEl.textContent = car._localUnsaved ? 'Discard local draft?' : 'Remove from website?';
    const infoEl = document.getElementById('deleteConfirmCarInfo');
    if (infoEl) infoEl.textContent = `${carName} · Stock #${stockId}`;
    const bodyEl = document.getElementById('deleteConfirmBody');
    if (bodyEl) {
      bodyEl.textContent = isVehicleLiveInFacebookFeed(car)
        ? 'You can restore it in Admin. Facebook listing stays in the feed.'
        : 'You can restore it in Admin.';
    }
    const errBox = document.getElementById('deleteConfirmError');
    if (errBox) { errBox.textContent = ''; errBox.classList.add('hidden'); }
    const confirmBtn = document.getElementById('confirmDeleteCarBtn');
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Remove'; }
    const modal = document.getElementById('deleteConfirmModal');
    if (modal) modal.classList.add('open');
    document.getElementById('cancelDeleteConfirmBtn')?.focus?.({ preventScroll: true });
    syncBodyScrollLock();
    scheduleIcons();
  }

  function removeDeletedVehicleFromClientState(carId) {
    const ownerEditorWasOpen = state.activeEditId === carId && document.getElementById('ownerDrawer')?.classList.contains('open');
    state.ownerVehicles = state.ownerVehicles.filter(v => v.id !== carId);
    const raw = state.publishedDocument?.vehicles?.find(v => v.id === carId);
    if (raw) raw.websiteHidden = true;
    ++publicReadVersion;
    state.vehicles = state.vehicles.filter((v) => v.id !== carId);
    state.compareIds = state.compareIds.filter((id) => id !== carId);
    if (state.savedIds.includes(carId)) {
      state.savedIds = state.savedIds.filter((id) => id !== carId);
      if (!state.savedIds.length) state.savedOnly = false;
      saveSavedIds();
    }
    if (state.cmsDocument && Array.isArray(state.cmsDocument.vehicles)) {
      const idx = state.cmsDocument.vehicles.findIndex((x) => x && x.id === carId);
      if (idx >= 0) state.cmsDocument.vehicles[idx] = { ...state.cmsDocument.vehicles[idx], websiteHidden: true };
    }
    if (state.heroId === carId) state.heroId = state.vehicles[0]?.id || null;
    if (state.activeDetailId === carId) {
      state.activeDetailId = null;
      document.getElementById('detailModal')?.classList.remove('open');
    }
    if (state.activeEditId === carId) {
      state.activeEditId = null;
      state.editSnapshot = null;
      state.editIsNew = false;
      state.editDirty = false;
      document.getElementById('ownerDrawer')?.classList.remove('open');
    }
    const compareModal = document.getElementById('compareModal');
    if (compareModal?.classList.contains('open')) {
      if (state.compareIds.length < 2) compareModal.classList.remove('open');
      else openCompareModal();
    }
    renderCategories();
    renderHero();
    renderGrid();
    renderCompareDock();
    updateBudgetBento();
    renderLocations();
    renderAdminPanel();
    if (document.getElementById('cmdPalette')?.classList.contains('open')) {
      renderCmdResults(document.getElementById('cmdInput')?.value || '');
    }
    syncBodyScrollLock();
    if (ownerEditorWasOpen) returnToAdmin();
  }

  function recordDeletedVehicle(car, origIdx, localOnly) {
    const entry = {
      id: car.id,
      car: structuredClone(car),
      index: origIdx >= 0 ? origIdx : 0,
      prevCmsStatus: uiStatusToCmsStatus(car.status),
      restoreMode: 'websiteHidden',
      localOnly: Boolean(localOnly),
      deletedAt: Date.now(),
    };
    state.deletedVehicles = [entry, ...(state.deletedVehicles || []).filter((e) => e.id !== car.id)];
    return entry;
  }

  async function undoDeleteListing(carId, chosenCmsStatus = null) {
    if (restoringListingId) return false;
    const entry = (state.deletedVehicles || []).find((e) => e.id === carId);
    if (!entry) return false;
    if (entry.needsStatusChoice && !chosenCmsStatus) {
      openRestoreStatusModal(entry);
      return false;
    }
    if (chosenCmsStatus) {
      entry.prevCmsStatus = chosenCmsStatus;
      entry.needsStatusChoice = false;
      entry.car.status = chosenCmsStatus === 'sold' ? 'Sold' : chosenCmsStatus === 'reserved' ? 'Booked' : 'In Stock';
    }
    const carName = formatDeleteVehicleLabel(entry.car);
    const reinsertClientCar = () => {
      if (!state.ownerVehicles.some((v) => v.id === entry.id)) {
        const idx = Math.max(0, Math.min(entry.index ?? 0, state.ownerVehicles.length));
        state.ownerVehicles.splice(idx, 0, structuredClone(entry.car));
      }
      state.deletedVehicles = (state.deletedVehicles || []).filter((e) => e.id !== entry.id);
      if (!entry.localOnly) {
        const pub = state.publishedDocument?.vehicles?.find(v => v.id === entry.id);
        if (pub) {
          pub.websiteHidden = false;
          if (entry.restoreMode === 'archived') pub.status = entry.prevCmsStatus;
        }
        updatePublicRow(entry.id, entry.index);
      }
      if (state.cmsDocument && Array.isArray(state.cmsDocument.vehicles)) {
        const cmsIdx = state.cmsDocument.vehicles.findIndex((x) => x && x.id === entry.id);
        if (cmsIdx >= 0) {
          const updated = { ...state.cmsDocument.vehicles[cmsIdx], websiteHidden: false };
          if (entry.restoreMode === 'archived') updated.status = entry.prevCmsStatus || 'available';
          state.cmsDocument.vehicles[cmsIdx] = updated;
        }
      }
      renderCategories();
      renderHero();
      renderGrid();
      renderCompareDock();
      updateBudgetBento();
      renderLocations();
      renderAdminPanel();
      if (document.getElementById('cmdPalette')?.classList.contains('open')) {
        renderCmdResults(document.getElementById('cmdInput')?.value || '');
      }
      syncBodyScrollLock();
    };
    if (entry.localOnly) {
      reinsertClientCar();
      showToast(`Restored unsaved draft (${carName})`);
      return true;
    }
    restoringListingId = carId;
    try {
      const fields = entry.restoreMode === 'archived' ? ['status', 'websiteHidden'] : ['websiteHidden'];
      const patch = entry.restoreMode === 'archived'
        ? { status: entry.prevCmsStatus || 'available', websiteHidden: false }
        : { websiteHidden: false };
      const res = await fetch('/api/owner/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          baseRevision: state.draftRevision,
          scope: { collection: 'vehicles', id: entry.id, fields },
          patch,
        }),
      });
      if (res.status === 401) {
        clearAdminSession();
        showToast('Session expired — please sign in again.');
        return false;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Could not restore listing. Please try again.');
        return false;
      }
      const okData = await res.json().catch(() => ({}));
      if (okData.revision != null) state.draftRevision = Number(okData.revision);
      reinsertClientCar();
      showToast('Restored to website');
      return true;
    } catch (e) {
      showToast('Network error — could not restore listing. Please try again.');
      return false;
    } finally {
      restoringListingId = null;
    }
  }

  async function confirmDeleteListing() {
    if (deletingListing || !pendingDeleteId) return;
    const origIdx = state.ownerVehicles.findIndex((v) => v.id === pendingDeleteId);
    const car = origIdx >= 0 ? state.ownerVehicles[origIdx] : null;
    if (!car) { closeDeleteConfirm(); return; }
    const carName = formatDeleteVehicleLabel(car);
    const isUnsavedLocalNew = Boolean(
      car._localUnsaved
      || (state.editIsNew && state.activeEditId === car.id && !(state.cmsDocument?.vehicles || []).some((x) => x && x.id === car.id))
    );
    if (isUnsavedLocalNew) {
      recordDeletedVehicle(car, origIdx, true);
      removeDeletedVehicleFromClientState(car.id);
      closeDeleteConfirm();
      showToast('Local draft removed', () => undoDeleteListing(car.id));
      return;
    }
    const confirmBtn = document.getElementById('confirmDeleteCarBtn');
    const errBox = document.getElementById('deleteConfirmError');
    const showDeleteError = (msg) => {
      if (errBox) { errBox.textContent = msg; errBox.classList.remove('hidden'); }
      showToast(msg);
    };
    deletingListing = true;
    if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = 'Removing…'; }
    if (errBox) { errBox.textContent = ''; errBox.classList.add('hidden'); }
    let res;
    try {
      res = await fetch('/api/owner/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          baseRevision: state.draftRevision,
          scope: { collection: 'vehicles', id: car.id, fields: ['websiteHidden'] },
          patch: { websiteHidden: true },
        }),
      });
    } catch (e) {
      deletingListing = false;
      if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Remove'; }
      showDeleteError('Network error — could not remove listing. Please try again.');
      return;
    }
    try {
      if (res.status === 401) {
        clearAdminSession();
        showDeleteError('Session expired — please sign in again.');
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showDeleteError(err.error || 'Could not remove listing. Please try again.');
        return;
      }
      const okData = await res.json().catch(() => ({}));
      if (okData.revision != null) state.draftRevision = Number(okData.revision);
      deletingListing = false;
      recordDeletedVehicle(car, origIdx, false);
      closeDeleteConfirm();
      removeDeletedVehicleFromClientState(car.id);
      showToast('Removed from website', () => undoDeleteListing(car.id));
    } finally {
      deletingListing = false;
      if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Remove'; }
    }
  }

  const UI_FIELD_LABELS = {
    brand: 'Brand', model: 'Model', variant: 'Variant', category: 'Category',
    year: 'Year', price: 'Price', status: 'Status', mileage: 'Mileage',
    engine: 'Engine', color: 'Color', showroomId: 'Showroom', highlights: 'Highlights',
    image: 'Cover', focal: 'Framing', gallery: 'Photos', auctionSheet: 'Auction report',
  };

  function getPublishedCarBaseline(carId) {
    const pubRaw = (state.publishedDocument?.vehicles || []).find((x) => x && x.id === carId);
    return pubRaw ? mapCmsVehicle(pubRaw) : null;
  }

  function computePublishPreview(car, source = 'admin') {
    if (!car) return null;
    const pubBase = getPublishedCarBaseline(car.id);
    const isNew = Boolean(!pubBase || car._localUnsaved || (source === 'drawer' && state.editIsNew));
    const baseSnap = isNew ? null : (source === 'drawer' && state.editSnapshot && !pubBase ? state.editSnapshot : pubBase);
    const diff = isNew
      ? { uiFields: new Set(['new']), cmsFields: [] }
      : computeVehicleEditDiff(car, baseSnap, source === 'drawer' ? state.editAuctionChanged : false);
    const stockId = getVehicleStockId(car) || car.id;
    const changedLabels = isNew
      ? ['New listing']
      : Array.from(diff.uiFields).map((k) => UI_FIELD_LABELS[k] || k);
    const details = [];
    if (isNew) {
      details.push(`New listing (${formatPrice(car.price)} · ${car.status})`);
    } else {
      if (diff.uiFields.has('image')) details.push('Cover photo changed');
      if (diff.uiFields.has('price')) details.push(`Price: ${formatPrice(baseSnap.price)} → ${formatPrice(car.price)}`);
      if (diff.uiFields.has('status')) details.push(`Status: ${baseSnap.status} → ${car.status}`);
      if (diff.uiFields.has('gallery')) details.push(`Photos updated (${(car.gallery || []).length})`);
      for (const k of diff.uiFields) {
        if (['image', 'price', 'status', 'gallery'].includes(k)) continue;
        details.push(`${UI_FIELD_LABELS[k] || k} changed`);
      }
    }
    let summary = '';
    if (isNew) {
      summary = `New listing. Only stock #${stockId} goes live.`;
    } else if (diff.uiFields.size === 0) {
      summary = `No unpublished changes for stock #${stockId}.`;
    } else {
      const lead = changedLabels.length === 1
        ? `${changedLabels[0]} changed.`
        : `${changedLabels.slice(0, -1).join(', ')} and ${changedLabels[changedLabels.length - 1]} changed.`;
      const unchangedNote = diff.uiFields.has('image') && !diff.uiFields.has('price')
        ? ' Price unchanged.'
        : diff.uiFields.has('price') && !diff.uiFields.has('image')
          ? ' Cover unchanged.'
          : '';
      summary = `${lead}${unchangedNote} Only stock #${stockId} goes live.`;
    }
    return { car, stockId, isNew, diff, changedLabels, details, summary, hasChanges: isNew || diff.uiFields.size > 0 };
  }

  function getPendingPublishVehicles() {
    return state.ownerVehicles
      .map((car) => computePublishPreview(car, state.activeEditId === car.id ? 'drawer' : 'admin'))
      .filter((p) => p && p.hasChanges);
  }

  let pendingPublishCarId = null;
  let pendingPublishSource = 'admin';
  let publishingSingleCar = false;

  function closePublishConfirm() {
    if (publishingSingleCar) return;
    pendingPublishCarId = null;
    document.getElementById('publishConfirmModal')?.classList.remove('open');
    const errEl = document.getElementById('publishConfirmError');
    if (errEl) { errEl.innerHTML = ''; errEl.classList.add('hidden'); }
    syncBodyScrollLock();
  }

  function renderPublishConfirmModal(carId, source = 'admin') {
    const allPending = getPendingPublishVehicles();
    const targetCar = (carId ? state.ownerVehicles.find((v) => v.id === carId) : null) || allPending[0]?.car || null;
    const preview = targetCar ? computePublishPreview(targetCar, source) : null;
    pendingPublishCarId = targetCar ? targetCar.id : null;
    pendingPublishSource = source;

    const infoEl = document.getElementById('publishConfirmCarInfo');
    const pickerEl = document.getElementById('publishConfirmPicker');
    const sumEl = document.getElementById('publishConfirmSummary');
    const fieldsEl = document.getElementById('publishConfirmFields');
    const unrelatedEl = document.getElementById('publishConfirmUnrelated');
    const errEl = document.getElementById('publishConfirmError');
    const confirmBtn = document.getElementById('confirmPublishCarBtn');

    if (errEl) { errEl.innerHTML = ''; errEl.classList.add('hidden'); }
    if (!preview || !preview.hasChanges) {
      if (infoEl) infoEl.textContent = targetCar ? `${formatDeleteVehicleLabel(targetCar)} · Stock #${getVehicleStockId(targetCar) || '—'}` : 'All listings up to date';
      if (pickerEl) { pickerEl.innerHTML = ''; pickerEl.classList.add('hidden'); }
      if (sumEl) sumEl.textContent = 'Everything on the website is already up to date.';
      if (fieldsEl) fieldsEl.innerHTML = '';
      if (unrelatedEl) unrelatedEl.classList.add('hidden');
      if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = 'Publish to website'; }
      return;
    }

    if (infoEl) {
      infoEl.textContent = `${formatDeleteVehicleLabel(preview.car)} · Stock #${preview.stockId}`;
      if (infoEl.dataset) Object.assign(infoEl.dataset, { vehicleId: preview.car.id, stockId: preview.stockId, coverPhotoId: preview.car.coverPhotoId || '', status: preview.car.status, price: preview.car.price, mileage: preview.car.mileage });
    }
    if (pickerEl) {
      if (source === 'admin' && allPending.length > 1) {
        pickerEl.classList.remove('hidden');
        pickerEl.innerHTML = allPending.map((p) => {
          const active = p.car.id === preview.car.id;
          return `<button type="button" data-publish-pick="${esc(p.car.id)}" class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${active ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]'}">Stock #${esc(p.stockId)}</button>`;
        }).join('');
      } else {
        pickerEl.innerHTML = '';
        pickerEl.classList.add('hidden');
      }
    }
    if (sumEl) sumEl.textContent = preview.summary;
    if (fieldsEl) {
      fieldsEl.innerHTML = preview.details.map((d) => `<li class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span><span>${esc(d)}</span></li>`).join('');
    }
    const others = allPending.filter((p) => p.car.id !== preview.car.id);
    if (unrelatedEl) {
      if (others.length) {
        unrelatedEl.textContent = `Unrelated drafts stay unpublished: ${others.map((o) => `#${o.stockId}`).join(', ')}.`;
        unrelatedEl.classList.remove('hidden');
      } else {
        unrelatedEl.classList.add('hidden');
      }
    }
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Publish to website'; }
  }

  function openPublishConfirm(carId = null, source = 'admin') {
    if (!state.ownerAuthed) { openOwnerLogin(); return; }
    renderPublishConfirmModal(carId, source);
    document.getElementById('publishConfirmModal')?.classList.add('open');
    document.getElementById('cancelPublishConfirmBtn')?.focus?.({ preventScroll: true });
    syncBodyScrollLock();
    scheduleIcons();
  }

  async function confirmPublishSingleCar() {
    if (publishingSingleCar || !pendingPublishCarId) return;
    const car = state.ownerVehicles.find((v) => v.id === pendingPublishCarId);
    if (!car) { closePublishConfirm(); return; }
    const preview = computePublishPreview(car, pendingPublishSource);
    if (!preview || !preview.hasChanges) { closePublishConfirm(); return; }
    const confirmBtn = document.getElementById('confirmPublishCarBtn');
    const errEl = document.getElementById('publishConfirmError');
    publishingSingleCar = true;
    if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = 'Publishing…'; }
    if (errEl) { errEl.innerHTML = ''; errEl.classList.add('hidden'); }
    let ok = false;
    let conflictMsg = '';
    try {
      const updatedCmsCar = toCmsVehicle(car, preview.isNew ? null : preview.diff.uiFields);
      const isFieldPatch = Boolean(!preview.isNew && preview.diff.cmsFields.length);
      const scope = isFieldPatch
        ? { collection: 'vehicles', id: car.id, fields: preview.diff.cmsFields }
        : { collection: 'vehicles', id: car.id };
      const patchObj = isFieldPatch
        ? Object.fromEntries(preview.diff.cmsFields.filter((k) => Object.prototype.hasOwnProperty.call(updatedCmsCar, k)).map((k) => [k, updatedCmsCar[k]]))
        : null;
      const payload = isFieldPatch
        ? { baseRevision: state.draftRevision, scope, patch: patchObj }
        : { baseRevision: state.draftRevision, scope, item: updatedCmsCar };
      const res = await fetch('/api/owner/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      if (res.status === 409) {
        const err = await res.json().catch(() => ({}));
        conflictMsg = err.error || 'A newer edit exists. Reload before publishing to avoid overwriting it.';
        if (errEl) {
          errEl.innerHTML = `<div>${esc(conflictMsg)}</div><button type="button" id="publishConflictReloadBtn" class="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold">Reload latest</button>`;
          errEl.classList.remove('hidden');
          document.getElementById('publishConflictReloadBtn')?.addEventListener('click', () => {
            if (typeof window.location?.reload === 'function') window.location.reload();
          });
        }
        showToast(conflictMsg);
        return;
      }
      if (res.status === 401) {
        clearAdminSession();
        if (errEl) { errEl.textContent = 'Session expired — please sign in again.'; errEl.classList.remove('hidden'); }
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err.error || 'Could not publish listing.';
        if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
        showToast(msg);
        return;
      }
      const okData = await res.json().catch(() => ({}));
      if (okData.revision != null) state.draftRevision = Number(okData.revision);
      const applyToDoc = (docObj) => {
        if (!docObj) return;
        const list = Array.isArray(docObj.vehicles) ? docObj.vehicles : [];
        const idx = list.findIndex((x) => x && x.id === car.id);
        if (isFieldPatch && patchObj && idx >= 0) list[idx] = { ...list[idx], ...structuredClone(patchObj) };
        else if (idx >= 0) list[idx] = structuredClone(updatedCmsCar);
        else list.push(structuredClone(updatedCmsCar));
        docObj.vehicles = list;
      };
      if (!state.cmsDocument) state.cmsDocument = { vehicles: [], stories: [], homepage: {}, profile: { name: 'Danny', phone: WA_PHONE }, finance: {}, articles: [], tintPackages: [] };
      if (!state.publishedDocument) state.publishedDocument = { vehicles: [], stories: [], homepage: {}, profile: { name: 'Danny', phone: WA_PHONE }, finance: {}, articles: [], tintPackages: [] };
      applyToDoc(state.cmsDocument);
      if (okData.draftOnly || okData.published === false) {
        if (errEl) {
          errEl.textContent = 'Saved as a draft only. Reload to review the latest website version.';
          errEl.classList.remove('hidden');
        }
        return;
      }
      applyToDoc(state.publishedDocument);
      updatePublicRow(car.id);
      car._raw = isFieldPatch && patchObj ? { ...(car._raw || {}), ...structuredClone(patchObj) } : structuredClone(updatedCmsCar);
      delete car._localUnsaved;
      delete car._newAuctionReport;
      ok = true;
    } catch (e) {
      if (errEl) { errEl.textContent = 'Network error while publishing.'; errEl.classList.remove('hidden'); }
      showToast('Network error while publishing.');
    } finally {
      publishingSingleCar = false;
      if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Publish to website'; }
    }
    if (!ok) return;
    const wasDrawer = pendingPublishSource === 'drawer';
    closePublishConfirm();
    if (wasDrawer) {
      state.editSnapshot = null; state.editIsNew = false; state.editDirty = false; state.editAuctionChanged = false; state.editPrevHeroId = null;
      updateEditDirtyUI();
      document.getElementById('ownerDrawer')?.classList.remove('open');
      syncBodyScrollLock();
    }
    renderCategories(); renderHero(); renderGrid(); renderAdminPanel(); updateBudgetBento(); renderLocations();
    if (wasDrawer) returnToAdmin();
    showToast(`Published Stock #${preview.stockId} to website ✓`);
  }

  let pendingRestoreEntryId = null;
  function closeRestoreStatusModal() {
    pendingRestoreEntryId = null;
    document.getElementById('restoreStatusModal')?.classList.remove('open');
    syncBodyScrollLock();
  }
  function openRestoreStatusModal(entry) {
    if (!entry) return;
    pendingRestoreEntryId = entry.id;
    const infoEl = document.getElementById('restoreStatusCarInfo');
    if (infoEl) infoEl.textContent = `${formatDeleteVehicleLabel(entry.car)} · Stock #${getVehicleStockId(entry.car) || '—'}`;
    document.getElementById('restoreStatusModal')?.classList.add('open');
    syncBodyScrollLock();
    scheduleIcons();
  }

  document.getElementById('publishConfirmPicker')?.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-publish-pick]');
    if (pick) renderPublishConfirmModal(pick.dataset.publishPick, pendingPublishSource);
  });
  document.getElementById('confirmPublishCarBtn')?.addEventListener('click', confirmPublishSingleCar);
  document.getElementById('cancelPublishConfirmBtn')?.addEventListener('click', closePublishConfirm);
  document.getElementById('closePublishConfirmBtn')?.addEventListener('click', closePublishConfirm);
  document.getElementById('publishConfirmModal')?.addEventListener('click', (e) => { if (e.target.id === 'publishConfirmModal') closePublishConfirm(); });

  document.getElementById('cancelRestoreStatusBtn')?.addEventListener('click', closeRestoreStatusModal);
  document.getElementById('closeRestoreStatusBtn')?.addEventListener('click', closeRestoreStatusModal);
  document.getElementById('restoreStatusModal')?.addEventListener('click', async (e) => {
    if (e.target.id === 'restoreStatusModal') { closeRestoreStatusModal(); return; }
    const btn = e.target.closest?.('[data-restore-status-choice]');
    if (!btn) return;
    const id = pendingRestoreEntryId;
    const chosen = btn.dataset.restoreStatusChoice;
    closeRestoreStatusModal();
    if (id && chosen) await undoDeleteListing(id, chosen);
  });

  document.getElementById('deleteCarBtn')?.addEventListener('click', () => { if (state.activeEditId) openDeleteConfirm(state.activeEditId); });
  document.getElementById('confirmDeleteCarBtn')?.addEventListener('click', confirmDeleteListing);
  document.getElementById('cancelDeleteConfirmBtn')?.addEventListener('click', closeDeleteConfirm);
  document.getElementById('closeDeleteConfirmBtn')?.addEventListener('click', closeDeleteConfirm);
  document.getElementById('deleteConfirmModal')?.addEventListener('click', (e) => { if (e.target.id === 'deleteConfirmModal') closeDeleteConfirm(); });

  document.getElementById('openCompareModalBtn').addEventListener('click', openCompareModal);
  document.getElementById('compareBody')?.addEventListener('error', (e) => {
    if (e.target.matches?.('.compare-card-img')) e.target.replaceWith(compareCopy().noPhoto);
  }, true);
  document.getElementById('compareBody')?.addEventListener('click', async (e) => {
    const modeBtn = e.target.closest?.('[data-compare-mode]');
    if (modeBtn) {
      state.compareMode = modeBtn.dataset.compareMode === 'all' ? 'all' : 'diff';
      renderCompareBody(true);
      return;
    }
    const shareBtn = e.target.closest?.('#shareCompareShortlistBtn');
    if (shareBtn) {
      const url = shareBtn.dataset.shortlistUrl;
      if (navigator.share) {
        try { await navigator.share({ title: document.title, url }); return; }
        catch (err) { if (err.name === 'AbortError') return; }
      }
      if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(url); showToast(compareCopy().copied); return; }
        catch { /* Present a selectable link instead. */ }
      }
      const field = document.getElementById('compareShareUrl');
      if (!field || !shareBtn.isConnected) return;
      field.hidden = false;
      field.value = url;
      field.focus();
      field.select();
    }
  });
  document.getElementById('compareModal').addEventListener('keydown', e => {
    if (e.key === 'Escape') return;
    e.stopPropagation(); // Do not move the hero behind the sheet.
    if (e.key !== 'Tab') return;
    const controls = e.currentTarget.querySelectorAll('button:not(:disabled), input:not([hidden]), a[href]');
    const first = controls[0], last = controls[controls.length - 1];
    if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
  });
  document.getElementById('detailImage')?.addEventListener('error', () => {
    const ov = document.getElementById('detailImgErrorOverlay');
    const img = document.getElementById('detailImage');
    if (ov && img && img.src && !img.src.startsWith('data:image/svg')) {
      ov.dataset.retrySrc = img.src;
      ov.classList.remove('hidden');
    }
  });
  document.getElementById('detailImage')?.addEventListener('load', () => {
    document.getElementById('detailImgErrorOverlay')?.classList.add('hidden');
  });
  document.getElementById('detailImgRetryBtn')?.addEventListener('click', () => {
    const car = findCarForDetail(state.activeDetailId);
    if (car) renderDetailGallery(car, 0, true);
  });
  document.getElementById('compareModal').addEventListener('click', (e) => { if (e.target.id === 'compareModal') closeAllModals(); });
  document.getElementById('clearCompareBtn').addEventListener('click', () => {
    const selected = document.querySelector('[data-toggle-compare][aria-pressed="true"]');
    state.compareIds = [];
    renderCompareDock();
    selected?.focus?.({ preventScroll: true });
  });
  document.getElementById('navQuickSearchBtn').addEventListener('click', openCmdPalette);
  document.getElementById('cmdInput').addEventListener('input', (e) => renderCmdResults(e.target.value));
  document.getElementById('cmdPalette').addEventListener('click', (e) => { if (e.target.id === 'cmdPalette') closeAllModals(); });

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); }
    else if (e.key === 'Escape') { if (activeAppleSelect) { closeAppleSelectMenu(); } else if (document.getElementById('restoreStatusModal')?.classList.contains('open')) { closeRestoreStatusModal(); } else if (document.getElementById('publishConfirmModal')?.classList.contains('open')) { closePublishConfirm(); } else if (document.getElementById('deleteConfirmModal')?.classList.contains('open')) { closeDeleteConfirm(); } else if (lightboxFromDetail && document.getElementById('lightboxModal')?.classList.contains('open')) { closeLightboxOnly(); } else { closeAllModals(); } }
    else if (e.shiftKey && e.key.toLowerCase() === 'e' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) openAdminPanel();
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      if (document.getElementById('detailModal').classList.contains('open') && e.target.closest?.('#detailModal') && !state.splitCompareActive) {
        e.preventDefault();
        stepDetailPhoto(dir);
      } else if (!hasOpenModal() && e.target.closest?.('#heroSwitcherDock') && state.vehicles.length > 1) {
        e.preventDefault();
        stepHero(dir);
      }
    }
  });

  function bindSwipe(el, onLeft, onRight) {
    if (!el) return; let sx = 0, sy = 0;
    el.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
    el.addEventListener('touchend', (e) => { if (!sx || state.splitCompareActive) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = 0; if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) { if (dx < 0) onLeft(); else onRight(); } }, { passive: true });
  }
  bindSwipe(document.getElementById('heroStageWrap'), () => stepHero(1), () => stepHero(-1));
  bindSwipe(document.getElementById('lightboxImg'), () => { if (lightboxFromDetail) stepDetailPhoto(1); }, () => { if (lightboxFromDetail) stepDetailPhoto(-1); });
  bindSwipe(document.getElementById('detailStageFrame'), () => { stepDetailPhoto(1); }, () => { stepDetailPhoto(-1); });

  const obs = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-visible'); obs.unobserve(en.target); } }), { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach((el) => obs.observe(el));

  // === CUSTOM APPLE-STYLE DROPDOWN PORTAL ===
  let activeAppleSelect = null;
  const appleSelectMap = new WeakMap();
  let appleSelectMenu = null;

  function ensureAppleSelectMenu() {
    if (appleSelectMenu) return appleSelectMenu;
    appleSelectMenu = document.createElement('div');
    appleSelectMenu.id = 'appleSelectMenu';
    appleSelectMenu.setAttribute('role', 'listbox');
    document.body.appendChild(appleSelectMenu);
    return appleSelectMenu;
  }

  function syncAppleSelect(sel) {
    if (!sel) return;
    const trigger = appleSelectMap.get(sel);
    if (!trigger) return;
    const opt = sel.options[sel.selectedIndex] || sel.options[0];
    const lbl = trigger.querySelector('.apple-select-label');
    if (lbl && opt) lbl.textContent = opt.textContent;
    if (opt && (sel.id === 'statusFilter' || sel.id === 'sortSelect')) {
      trigger.setAttribute('aria-label', `${sel.getAttribute('aria-label')}: ${opt.textContent}`);
    }
  }

  function closeAppleSelectMenu() {
    if (!activeAppleSelect) return;
    const { trigger, field } = activeAppleSelect;
    trigger.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    if (field) field.classList.remove('is-select-open');
    if (appleSelectMenu) appleSelectMenu.classList.remove('open');
    activeAppleSelect = null;
  }

  function openAppleSelectMenu(sel, trigger) {
    if (activeAppleSelect && activeAppleSelect.sel === sel) {
      closeAppleSelectMenu();
      return;
    }
    closeAppleSelectMenu();
    const menu = ensureAppleSelectMenu();
    const field = trigger.closest('.studio-field');
    activeAppleSelect = { sel, trigger, field };
    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    if (field) field.classList.add('is-select-open');

    menu.innerHTML = Array.from(sel.options).map((opt) => {
      const selected = opt.value === sel.value;
      return `<button type="button" role="option" aria-selected="${selected}" data-opt-val="${esc(opt.value)}" class="apple-select-opt ${selected ? 'is-selected' : ''}">
        <span class="truncate">${esc(opt.textContent)}</span>
        <svg class="apple-select-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
      </button>`;
    }).join('');

    const anchorRect = (field || trigger).getBoundingClientRect();
    const stockSelect = sel.id === 'statusFilter' || sel.id === 'sortSelect';
    menu.classList.toggle('stock-select', stockSelect);
    const menuWidth = Math.max(anchorRect.width, stockSelect ? 245 : 168);
    menu.style.width = `${Math.min(menuWidth, window.innerWidth - 16)}px`;
    const estH = Math.min(260, sel.options.length * (stockSelect ? 46 : 40) + 14);
    const spaceBelow = window.innerHeight - anchorRect.bottom;
    const flipUp = spaceBelow < estH + 12 && anchorRect.top > estH + 12;
    menu.classList.toggle('flip-up', flipUp);
    const left = Math.max(8, Math.min(anchorRect.left, window.innerWidth - menuWidth - 8));
    menu.style.left = `${left}px`;
    if (flipUp) {
      menu.style.top = 'auto';
      menu.style.bottom = `${window.innerHeight - anchorRect.top + 6}px`;
    } else {
      menu.style.bottom = 'auto';
      menu.style.top = `${anchorRect.bottom + 6}px`;
    }
    requestAnimationFrame(() => {
      if (activeAppleSelect?.sel !== sel) return;
      menu.classList.add('open');
      if (stockSelect) menu.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
    });
  }

  function enhanceAppleSelects() {
    const menu = ensureAppleSelectMenu();
    menu.addEventListener('keydown', e => {
      if (!activeAppleSelect || !menu.classList.contains('stock-select')) return;
      const options = [...menu.querySelectorAll('[data-opt-val]')];
      const index = options.indexOf(e.target);
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.stopPropagation();
        activeAppleSelect.trigger.focus({ preventScroll: true });
        closeAppleSelectMenu();
        return;
      }
      const target = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 }[e.key];
      if (typeof target !== 'number') return;
      e.preventDefault();
      options[(target + options.length) % options.length]?.focus();
    });
    menu.addEventListener('click', (e) => {
      const optBtn = e.target.closest('[data-opt-val]');
      if (!optBtn || !activeAppleSelect) return;
      const { sel, trigger } = activeAppleSelect;
      const nextVal = optBtn.dataset.optVal;
      if (sel.value !== nextVal) {
        sel.value = nextVal;
        syncAppleSelect(sel);
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      closeAppleSelectMenu();
      trigger.focus();
    });

    document.querySelectorAll('select[data-apple-select]').forEach((sel) => {
      if (appleSelectMap.has(sel)) return;
      const variant = sel.dataset.appleSelect || 'compact';
      sel.classList.add('apple-select-native');
      sel.setAttribute('tabindex', '-1');
      sel.setAttribute('aria-hidden', 'true');
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = `apple-select-trigger variant-${variant}`;
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      if (sel.getAttribute('aria-label')) trigger.setAttribute('aria-label', sel.getAttribute('aria-label'));
      trigger.innerHTML = `<span class="apple-select-label truncate"></span><svg class="apple-select-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
      sel.parentNode.insertBefore(trigger, sel.nextSibling);
      appleSelectMap.set(sel, trigger);
      syncAppleSelect(sel);

      const field = trigger.closest('.studio-select-field');
      const openTarget = field || trigger;
      openTarget.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openAppleSelectMenu(sel, trigger);
      });
      trigger.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault();
          openAppleSelectMenu(sel, trigger);
        }
      });
    });

    document.addEventListener('click', (e) => {
      if (!activeAppleSelect) return;
      if (appleSelectMenu && appleSelectMenu.contains(e.target)) return;
      if (activeAppleSelect.trigger.contains(e.target)) return;
      if (activeAppleSelect.field && activeAppleSelect.field.contains(e.target)) return;
      closeAppleSelectMenu();
    });
    window.addEventListener('resize', closeAppleSelectMenu);
    window.addEventListener('scroll', (e) => {
      if (activeAppleSelect && e.target !== appleSelectMenu) closeAppleSelectMenu();
    }, true);
  }

  // Stage 1: Paint above-the-fold immediately and glide page in
  applyTheme(state.theme, false);
  applyLanguage();
  applySiteConfig();
  enhanceAppleSelects();
  syncAuthChrome();
  renderHero();
  scheduleIcons();
  requestAnimationFrame(() => {
    document.documentElement.classList.remove('app-booting');
    // Stage 2: Populate below-the-fold on next frame so initial paint is 60/120fps smooth
    requestAnimationFrame(() => {
      renderCategories();
      renderGrid();
      updateBudgetBento();
      renderDeliveries();
      renderTintBento();
      renderLocations();
      renderCompareDock();
      scheduleIcons();
    });
  });

  // Boot live Cloudflare data & verify real HttpOnly session cookie
  loadLivePublishedData();
  checkServerSession().finally(() => {
    ownerSessionPending = false;
    if (/^#(?:admin$|edit=)/.test(location.hash)) checkDeepLink();
  });

  function checkDeepLink() {
    if (suppressHashCheck) return;
    if (ownerSessionPending && /^#(?:admin$|edit=)/.test(location.hash)) return;
    if (location.hash === '#admin') { openAdminPanel(); return; }
    const editMatch = String(location.hash || '').match(/^#edit=([a-zA-Z0-9_-]+)$/);
    if (editMatch?.[1]) {
      const editId = editMatch[1];
      if (state.ownerAuthed) {
        if (state.ownerVehicles.some((v) => v.id === editId)) openOwnerDrawer(editId);
        else openAdminPanel();
      } else {
        openOwnerLogin();
      }
      return;
    }
    const qCompare = new URLSearchParams(location.search).get('compare');
    if (qCompare) {
      const tokens = qCompare.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 3);
      const matched = tokens.map((tok) => state.vehicles.find((v) => String(v.id || '').toLowerCase() === tok || String(getVehicleStockId(v) || '').toLowerCase() === tok)).filter(Boolean);
      const uniq = Array.from(new Set(matched.map((v) => v.id))).slice(0, 3);
      if (uniq.length >= 2) {
        state.compareIds = uniq;
        renderCompareDock();
        openCompareModal();
        return;
      }
    }
    const qVehicle = new URLSearchParams(location.search).get('vehicle');
    const hashMatch = String(location.hash || '').match(/^#car\/([a-zA-Z0-9_-]+)$/);
    const target = (qVehicle || (hashMatch && hashMatch[1]) || '').trim();
    if (!target) return;
    const match = state.vehicles.find((v) => v.id === target || String(v._raw?.stockId || '').toLowerCase() === target.toLowerCase());
    if (match) {
      state.heroId = match.id;
      renderHero();
      openDetailModal(match.id);
      return;
    }
    const hidden = state.hiddenLandingVehicle;
    if (hidden && (hidden.id === target || String(hidden._raw?.stockId || '').toLowerCase() === target.toLowerCase())) {
      openDetailModal(hidden.id);
    }
  }
  ['detailWhatsappLink', 'heroWhatsappLink', 'navPublicWhatsapp', 'tintWhatsappBtn'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => {
      const vid = id === 'detailWhatsappLink' ? state.activeDetailId : id === 'heroWhatsappLink' ? state.heroId : '';
      recordWhatsappLead(vid || '');
    });
  });
  recordHomepageVisit();
  window.addEventListener('hashchange', checkDeepLink);
  checkDeepLink();
})();

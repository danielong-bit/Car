(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const WA_BASE = 'https://wa.me/60125686528';

  const BULBS = [
    '#e0f2fe', '#38bdf8', '#fde68a', '#fb7185', '#34d399',
    '#e0f2fe', '#38bdf8', '#fde68a', '#fb7185', '#34d399',
    '#e0f2fe', '#38bdf8', '#fde68a', '#fb7185', '#34d399', '#e0f2fe'
  ];

  // 1. Twinkling Christmas Fairy Lights along Footer Top Edge + Subpage Header
  function mountLights(container, count) {
    if (!container || container.childElementCount) return;
    const list = count ? BULBS.slice(0, count) : BULBS;
    list.forEach((col, i) => {
      const dot = document.createElement('span');
      dot.className = 'xmas-fairy-bulb';
      dot.style.left = (((i + 0.5) / list.length) * 100).toFixed(2) + '%';
      dot.style.background = col;
      dot.style.boxShadow = `0 0 8px ${col}`;
      dot.style.animationDelay = (i * 0.24).toFixed(2) + 's';
      container.appendChild(dot);
    });
  }

  function mountHolidayDecor() {
    mountLights(document.querySelector('#siteFooter .drf-xmas-lights'));

    // 1b. Lazy-load Christmas presents footer backdrop
    const footerEl = document.querySelector('#siteFooter.drf-editorial');
    if (footerEl && !footerEl.querySelector('.drf-presents-bg')) {
      const bg = document.createElement('div');
      bg.className = 'drf-presents-bg';
      bg.setAttribute('aria-hidden', 'true');
      footerEl.insertBefore(bg, footerEl.firstChild);
      fetch('/xmas-footer-presents.json', { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .then((art) => {
          if (art && art.footerPresents) {
            bg.style.backgroundImage = `url("${art.footerPresents}")`;
            bg.classList.add('is-ready');
          }
        })
        .catch(() => {});
    }

    // Re-position existing xmas-footer-center neatly inside .drf-center-stack if present
    const center = document.querySelector('#siteFooter .drf-center-stack');
    const xmasCenter = document.querySelector('#siteFooter .xmas-footer-center');
    if (center && xmasCenter && xmasCenter.parentElement !== center) {
      const ownerRow = center.querySelector('.drf-owner-row');
      if (ownerRow) center.insertBefore(xmasCenter, ownerRow);
      else center.appendChild(xmasCenter);
    }

    // Mount matching subtle fairy lights on /services/ & /tools/ unified header bar
    const isSubpage = document.body.classList.contains('exhibition-services') || document.body.classList.contains('exhibition-tools');
    const hdrBar = document.querySelector('#top .drs-header-inner');
    if (isSubpage && hdrBar && !hdrBar.querySelector('.xmas-fairy-bulb, .xmas-nav-lights')) {
      const host = document.createElement('div');
      host.className = 'drs-subpage-header-lights';
      host.setAttribute('aria-hidden', 'true');
      hdrBar.appendChild(host);
      mountLights(host, 10);
    }
  }

  // 2. Collapsible Monthly Budget Drawer + Zero-Unit Stale-Chip Fix
  function getLang() {
    return (document.documentElement.getAttribute('lang') || localStorage.getItem('danny_lang') || 'en').toLowerCase().slice(0, 2);
  }

  let refreshBudgetCta = null;
  function setupBudgetDrawer() {
    const toggle = $('budgetDrawerToggle');
    const tile = $('bentoBudgetTile');
    const slider = $('bentoBudgetSlider');
    const matchEl = $('bentoMatchCount');
    const jumpBtn = $('bentoFilterJumpBtn');
    const zeroCta = $('budgetZeroCta');
    const zeroCtaLabel = $('budgetZeroCtaLabel');
    if (!toggle || !tile) return;

    const syncBudgetState = (isCommit) => {
      if (!slider || !matchEl) return;
      const val = Number(slider.value) || 0;
      const formatted = val.toLocaleString('en-MY');
      const countMatch = (matchEl.textContent || '').trim().match(/\d+/);
      const count = countMatch ? Number(countMatch[0]) : 0;
      const staleChip = document.querySelector('#activeStockFilters [data-clear-stock="maxBudgetFilter"]');
      toggle.classList.toggle('is-active', Boolean(staleChip) || !tile.hidden);

      if (count <= 0) {
        if (staleChip) staleChip.click();
        if (jumpBtn) jumpBtn.hidden = true;
        if (zeroCta) {
          const lang = getLang();
          const msg = lang === 'zh'
            ? `你好 Danny，我想找月供约 RM ${formatted}/月以内的复新车，可以帮我留意或寻车吗？`
            : lang === 'ms'
              ? `Hi Danny, saya mencari kereta recond bawah RM ${formatted}/bulan. Boleh bantu carikan stok?`
              : `Hi Danny, I'm looking for a recond car under RM ${formatted}/mo. Can you help source one?`;
          zeroCta.href = `${WA_BASE}?text=${encodeURIComponent(msg)}`;
          if (zeroCtaLabel) {
            zeroCtaLabel.textContent = lang === 'zh'
              ? `找 Danny 代寻 RM ${formatted}/月`
              : lang === 'ms'
                ? `Minta Danny cari bawah RM ${formatted}/bln`
                : `Ask Danny to source ≤ RM ${formatted}/mo`;
          }
          zeroCta.hidden = false;
        }
      } else {
        if (zeroCta) zeroCta.hidden = true;
        if (jumpBtn) jumpBtn.hidden = false;
        if (isCommit && staleChip && jumpBtn && !jumpBtn.disabled) {
          jumpBtn.click();
        }
      }
    };

    toggle.addEventListener('click', () => {
      const willOpen = tile.hidden;
      tile.hidden = !willOpen;
      toggle.setAttribute('aria-expanded', String(willOpen));
      toggle.classList.toggle('is-active', willOpen || Boolean(document.querySelector('#activeStockFilters [data-clear-stock="maxBudgetFilter"]')));
      if (willOpen) syncBudgetState(false);
    });

    if (slider) {
      slider.addEventListener('input', () => setTimeout(() => syncBudgetState(false), 16));
      slider.addEventListener('change', () => setTimeout(() => syncBudgetState(true), 24));
    }
    if (matchEl) {
      new MutationObserver(() => syncBudgetState(false)).observe(matchEl, { childList: true, characterData: true, subtree: true });
    }
    const activeFilters = $('activeStockFilters');
    if (activeFilters) {
      new MutationObserver(() => {
        const hasChip = Boolean(activeFilters.querySelector('[data-clear-stock="maxBudgetFilter"]'));
        toggle.classList.toggle('is-active', hasChip || !tile.hidden);
      }).observe(activeFilters, { childList: true, subtree: true });
    }
    refreshBudgetCta = () => syncBudgetState(false);
    setTimeout(() => syncBudgetState(false), 320);
  }

  // 3. Trilingual sync for Homepage FAQ, Unified Contact Bento & Budget Toggle
  const FAQ_COPY = {
    en: {
      budgetToggle: 'Budget',
      title: 'Frequently asked<br />questions',
      eyebrow: 'PRIVATE APPOINTMENT & DIRECT CONCIERGE',
      contactTitle: 'Contact Danny',
      contactSub: 'Speak with Danny about your next recond car, vehicle details, and availability.',
      hoursLabel: 'VIEWING HOURS',
      assuranceLabel: 'ASSURANCE',
      assuranceText: 'Original Auction Sheet · Pre-Purchase Inspection',
      waCta: 'WhatsApp Danny',
      qa: [
        ['Can I verify the auction report?', 'Yes. Every recond car can be reviewed with its original Japanese auction sheet, exterior and interior grade, mileage record, and condition notes. Independent pre-purchase inspection is always welcome.'],
        ['How do I get a financing quote?', 'Tap the Budget filter in Current Stock or open our <a href="/tools/" class="dr-faq-link">Loan &amp; Road Tax calculator</a> for an instant estimate, then send your preferred deposit and tenure to Danny on WhatsApp for a bank quote.'],
        ['What warranty and tint options are available?', 'Warranty coverage and XPEL or 3M tint packages can be arranged before delivery based on vehicle body type. <a href="/services/" class="dr-faq-link">Explore Tinting &amp; Services ↗</a>'],
        ['How do I book a showroom viewing in Shah Alam?', 'Message Danny on WhatsApp with the car model or stock reference so the vehicle can be prepared for your visit at our Bukit Jelutong / Glenmarie showrooms in Shah Alam.']
      ]
    },
    zh: {
      budgetToggle: '月供预算',
      title: '常见问题',
      eyebrow: '私人预约 · 一对一选车顾问',
      contactTitle: '联系 Danny',
      contactSub: '直接咨询复新车车况、拍卖报告、贷款报价或预约 Shah Alam 展厅看车。',
      hoursLabel: '看车营业时间',
      assuranceLabel: '车况保障',
      assuranceText: '原版日本拍卖单 · 支持第三方购前验车',
      waCta: 'WhatsApp 联系 Danny',
      qa: [
        ['可以查看拍卖报告吗？', '可以。每辆日本进口复新车都提供原版拍卖等级、内饰等级、真实里程与车况记录，并欢迎独立第三方购前验车。'],
        ['如何获取贷款报价？', '点击库存栏里的「月供预算」或打开 <a href="/tools/" class="dr-faq-link">贷款与路税计算器</a> 估算月供，再把首付和年限发给 Danny 即可获取银行报价。'],
        ['有哪些保修与隔热膜配套？', '交车前可根据车型安排保修方案及 XPEL / 3M 隔热膜配套。<a href="/services/" class="dr-faq-link">查看隔热膜与服务详情 ↗</a>'],
        ['如何预约 Shah Alam 看车？', '通过 WhatsApp 发送车型或库存编号给 Danny，我们会提前把实车准备好，方便您到 Bukit Jelutong / Glenmarie 展厅品鉴。']
      ]
    },
    ms: {
      budgetToggle: 'Bajet',
      title: 'Soalan lazim',
      eyebrow: 'TEMU JANJI PERIBADI · KHIDMAT TERUS',
      contactTitle: 'Hubungi Danny',
      contactSub: 'Berhubung terus dengan Danny mengenai kereta recond, spesifikasi dan ketersediaan stok.',
      hoursLabel: 'WAKTU LAWATAN',
      assuranceLabel: 'JAMINAN',
      assuranceText: 'Laporan Lelong Asal · Pemeriksaan Pra-Belian',
      waCta: 'WhatsApp Danny',
      qa: [
        ['Bolehkah saya menyemak laporan lelong?', 'Ya. Setiap kereta recond boleh disemak bersama laporan lelong Jepun asal, gred luaran &amp; dalaman serta rekod perbatuan. Pemeriksaan bebas juga dialu-alukan.'],
        ['Bagaimanakah cara mendapatkan sebut harga pembiayaan?', 'Ketik penapis Bajet dalam stok atau buka <a href="/tools/" class="dr-faq-link">kalkulator Pinjaman &amp; Cukai Jalan</a>, kemudian hantarkan deposit dan tempoh pilihan anda kepada Danny di WhatsApp.'],
        ['Apakah pilihan waranti dan tinted yang tersedia?', 'Perlindungan waranti serta pakej tinted XPEL atau 3M boleh diatur sebelum serahan mengikut jenis kereta. <a href="/services/" class="dr-faq-link">Lihat Tinting &amp; Servis ↗</a>'],
        ['Bagaimanakah cara menempah lawatan showroom di Shah Alam?', 'Mesej Danny di WhatsApp bersama model atau nombor stok supaya kereta dapat disediakan di showroom Bukit Jelutong / Glenmarie, Shah Alam.']
      ]
    }
  };

  function syncLang() {
    const copy = FAQ_COPY[getLang()] || FAQ_COPY.en;
    const btEl = $('budgetToggleLabel'); if (btEl) btEl.textContent = copy.budgetToggle;
    const tEl = $('homeFaqTitle'); if (tEl) tEl.innerHTML = copy.title;
    const eEl = $('contactEyebrow'); if (eEl) eEl.textContent = copy.eyebrow;
    const ctEl = $('contactTitle'); if (ctEl) ctEl.textContent = copy.contactTitle;
    const csEl = $('contactSubtitle'); if (csEl) csEl.textContent = copy.contactSub;
    const hlEl = $('contactHoursLabel'); if (hlEl) hlEl.textContent = copy.hoursLabel;
    const alEl = $('contactAssuranceLabel'); if (alEl) alEl.textContent = copy.assuranceLabel;
    const atEl = $('contactAssuranceText'); if (atEl) atEl.textContent = copy.assuranceText;
    const wcEl = $('contactWaCtaLabel'); if (wcEl) wcEl.textContent = copy.waCta;
    if (typeof refreshBudgetCta === "function") refreshBudgetCta();
    copy.qa.forEach(([q, a], i) => {
      const qNode = document.querySelector(`[data-faq-q="${i}"]`);
      const aNode = document.querySelector(`[data-faq-a="${i}"]`);
      if (qNode) qNode.textContent = q;
      if (aNode) aNode.innerHTML = a;
    });
  }

  function boot() {
    mountHolidayDecor();
    setTimeout(mountHolidayDecor, 260);
    setupBudgetDrawer();
    syncLang();
    new MutationObserver(syncLang).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    document.addEventListener('click', (ev) => {
      if (ev.target.closest?.('[data-hdr-lang], #hdrLangQuickBtn, .lang-btn')) {
        setTimeout(syncLang, 40);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();

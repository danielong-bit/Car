import {cp, link, mkdir, readFile, readdir, rm, stat, unlink, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {transform} from 'esbuild';
import {createBuyerCssBundler, precompileHomeUtilities, replaceRuntimeTailwind} from './build-buyer-css.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.resolve(projectRoot, process.env.PAGES_OUTPUT || 'dist-pages');
if (!outputDirectory.startsWith(projectRoot + path.sep)) {
  throw new Error('The Pages output directory must stay inside the repository.');
}

const repositoryName = process.env.GITHUB_REPOSITORY?.split('/')[1] || 'Car-Recond-Japan';
const defaultBase = (process.env.CF_PAGES === '1' || process.env.CLOUDFLARE_PAGES === '1') ? '/' : `/${repositoryName}/`;
const requestedBase = process.env.PAGES_BASE_PATH || defaultBase;
const segments=requestedBase.split('/').filter(Boolean);
const basePath = segments.length ? `/${segments.join('/')}/` : '/';
const baseWithoutTrailingSlash = basePath.slice(0, -1);
const siteOrigin = process.env.OWNER_WORKER_BUILD === '1' ? 'https://danny.stocklist.workers.dev' : 'https://danielong-bit.github.io';
const previewEditor=process.env.PREVIEW_EDITOR==='1';
if(previewEditor&&(process.env.OWNER_WORKER_BUILD==='1'||outputDirectory!==path.join(projectRoot,'dist-preview')))throw new Error('The preview editor may only be built into dist-preview.');
import {publicDocument} from '../lib/cms/contracts.mjs';
import {normalizeDocument} from '../public/inventory-domain.mjs';
import {prepareExhibition} from './prepare-exhibition.mjs';
import {buildUiIslands} from './build-ui-islands.mjs';
import {ownerSidebarMarkup} from '../public/workbench-navigation.mjs';
import {initialVehicleMarkup} from '../public/vehicle-initial.mjs';
import {injectUnifiedHeader} from './header-inject.mjs';
import {showroomIcons} from './build-showroom-icons.mjs';
import {welcomeHeadMarkup,welcomeInitialMarkup} from '../public/dashboard-welcome-boot.mjs';
import {buildFacebookCatalogFeed} from '../public/facebook-catalog.mjs';
const publicDataPath = path.resolve(projectRoot, process.env.PAGES_SNAPSHOT_PATH || 'data/public-site.json');
const publicAssetsPath = path.join(projectRoot, 'public');
const templatesPath = path.join(projectRoot, 'templates');
const excludedPublicFiles = new Set([
  'admin.css',
  'admin.js',
  'admin-dashboard.css',
  'admin-dashboard.js',
  'cms-studio.js',
  'cms-import.js',
  'cms-charts.js',
  'cms-calculator.js',
  'cms-calculator-v26.js',
  'enhancements.css',
  'finance-planner.css',
  'showroom-data.js',
  'showroom.css',
  'site-languages.css',
  'site-languages.js',
  'assets/configs/leads.json',
  'smart-crop-core.mjs',
  'smart-crop-admin.js',
  'smart-crop-admin.css',
]);

function prefixRootPath(value) {
  if (!value.startsWith('/') || value.startsWith('//')) return value;
  if (value === baseWithoutTrailingSlash || value.startsWith(basePath)) return value;
  return `${baseWithoutTrailingSlash}${value}`;
}

function rewriteMarkupPaths(source) {
  return source.replace(
    /((?:href|src|action|poster|formaction|xlink:href)\s*=\s*["'])\/(?!\/)([^"']*)/gi,
    (_match, prefix, rest) => `${prefix}${prefixRootPath(`/${rest}`)}`,
  );
}

function rewriteJavaScriptPaths(source) {
  source=source.replace(/(from\s*['"])(\.\/[^'"]+\.mjs)(?:\?[^'"]*)?(['"])/g,(_m,a,p,q)=>a+p+'?v=owner-20261022c'+q);
  let result = rewriteMarkupPaths(source);
  result = result.replace(
    /(['"`])\/(?=(?:assets|vehicle|stock|calculator|audi(?:\.html)?|studio)(?:[/?#]|$)|#)([^'"`\s]*)/g,
    (_match, quote, rest) => `${quote}${prefixRootPath(`/${rest}`)}`,
  );
  result = result.replace(
    /(\b(?:window\.)?location\.(?:href|assign|replace)\s*(?:=\s*|\(\s*)["'\x60])(\/(?!\/)[^"'\x60]*)/g,
    (_match, prefix, absolutePath) => `${prefix}${prefixRootPath(absolutePath)}`,
  );
  return result;
}

function rewriteCssPaths(source) {
  return source.replace(/url\(\s*(["']?)\/(?!\/)([^)"']*)\1\s*\)/gi, (_match, quote, rest) => {
    const value = prefixRootPath(`/${rest}`);
    return `url(${quote}${value}${quote})`;
  });
}

function normalizePublicPaths(value) {
  if (Array.isArray(value)) return value.map(normalizePublicPaths);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalizePublicPaths(item)]));
  }
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return value;
  if (value.startsWith('/api/')) {
    if(process.env.CMS_API_BASE)return process.env.CMS_API_BASE.replace(/\/$/,'')+value;
    throw new Error(`This photo needs a permanent public URL before static export: ${value}`);
  }
  return prefixRootPath(value);
}

async function walk(directory, relative = '') {
  const entries = await readdir(directory, {withFileTypes: true});
  const files = [];
  for (const entry of entries) {
    const nextRelative = path.posix.join(relative.split(path.sep).join('/'), entry.name);
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(absolute, nextRelative));
    else if (entry.isFile()) files.push({absolute, relative: nextRelative});
  }
  return files;
}


const TINT_CAR_ASSETS = {
  'sedan-clear.webp': '1nBabXQW7XIjx7Pc2qMfVHlEaHn-WSoes',
  'sedan-tinted.webp': '1U-wH0ClPGvcLbZibUP6Qj9yT2qy3IhD8',
  'suv-clear.webp': '14fbyBsjSg2JcunUW23JNXSplXzhhtyrv',
  'suv-tinted.webp': '1Jlm2RcpVom4G3srdx1k14XJgw35E0vVQ',
  'mpv-clear.webp': '1P89OSWxLmmO_EzqFeVsIVRRsOXPfTWrU',
  'mpv-tinted.webp': '1WaSLa9Eq6EzmiG6CTsHOOJ2K8bsj0dDZ',
};

async function ensureTintCarAssets() {
  const dir = path.join(outputDirectory, 'assets', 'tint-cars');
  await mkdir(dir, {recursive: true});
  await Promise.all(Object.entries(TINT_CAR_ASSETS).map(async ([name, fileId]) => {
    const dest = path.join(dir, name);
    try {
      const s = await stat(dest);
      if (s.size > 10000) return;
    } catch {}
    let buf;
    if (process.env.OFFLINE_TINT_ASSET_DIR) {
      // The preview must use local, already-approved assets and never fetch.
      buf = await readFile(path.join(process.env.OFFLINE_TINT_ASSET_DIR, name));
    } else {
      const res = await fetch(`https://drive.google.com/uc?export=download&id=${fileId}`, {redirect: 'follow'});
      if (!res.ok) throw new Error(`Failed to fetch tint asset ${name}: HTTP ${res.status}`);
      buf = Buffer.from(await res.arrayBuffer());
    }
    if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
      throw new Error(`Invalid WebP payload for ${name}`);
    }
    await writeFile(dest, buf);
  }));
}

async function copyPublicAssets() {
  for (const {absolute, relative} of await walk(publicAssetsPath)) {
    if (excludedPublicFiles.has(relative) || /^(?:admin|cms-studio|cms-import|cms-charts|audi|app|catalog|showroom-data|select-home|select-polish)(?:[.-]|$)/.test(relative) || /audi-s5-(hq|v2)\/.*\.(txt|b64)$/.test(relative)) continue;
    const destination = path.join(outputDirectory, relative);
    await mkdir(path.dirname(destination), {recursive: true});
    const extension = path.extname(relative).toLowerCase();
    if (['.css', '.js', '.mjs', '.html', '.svg', '.xml', '.webmanifest'].includes(extension)) {
      let content = await readFile(absolute, 'utf8');
      if (extension === '.css') content = rewriteCssPaths(content);
      // Native modules resolve against SITE_BASE themselves. Rewriting their path
      // comparisons would corrupt both photo URLs and canonical upload ZIP keys.
      else if (extension === '.js') content = rewriteJavaScriptPaths(content);
      else if (extension === '.mjs') {content=content.replace(/(from\s*['"])(\.\/[^'"]+\.mjs)(?:\?[^'"]*)?(['"])/g,(_m,a,p,q)=>a+p+'?v=owner-20261022c'+q);}
      else content = rewriteMarkupPaths(content);
      await writeFile(destination, content);
    } else {
      try {
        const [srcStat, dstStat] = await Promise.all([stat(absolute), stat(destination)]);
        if (srcStat.ino === dstStat.ino && srcStat.size === dstStat.size) continue;
        await unlink(destination);
      } catch {}
      try { await link(absolute, destination); } catch { await cp(absolute, destination); }
    }
  }
}

function safeInlineJson(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
}

function escapeAttr(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const cssBundleCache = new Map();

function normalizeBundleCssUrls(css, cssRelDir) {
  return css.replace(/url\(\s*(["']?)([^)"']+)\1\s*\)/gi, (full, quote, rawUrl) => {
    const trimmed = rawUrl.trim();
    if (!trimmed || /^(?:data:|https?:|\/\/|#|\/)/i.test(trimmed)) return full;
    const resolved = path.posix.normalize(path.posix.join('/', cssRelDir === '.' ? '' : cssRelDir, trimmed));
    return `url(${quote}${prefixRootPath(resolved)}${quote})`;
  });
}

async function bundleStylesheets(html) {
  const linkRe = /<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi;
  const matches = [];
  for (const match of html.matchAll(linkRe)) {
    const tag = match[0];
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const rawHref = hrefMatch[1].split('?')[0].split('#')[0];
    if (/^(?:https?:|\/\/)/i.test(rawHref)) continue;
    let relPath = rawHref;
    if (baseWithoutTrailingSlash && relPath.startsWith(baseWithoutTrailingSlash + '/')) {
      relPath = relPath.slice(baseWithoutTrailingSlash.length);
    }
    relPath = relPath.replace(/^\/+/, '');
    if (!relPath) continue;
    matches.push({tag, relPath, index: match.index});
  }
  if (matches.length <= 1) return html;
  const dedupedMatches = [];
  const seenRel = new Map();
  for (const item of matches) {
    if (seenRel.has(item.relPath)) {
      dedupedMatches[seenRel.get(item.relPath)] = null;
    }
    seenRel.set(item.relPath, dedupedMatches.length);
    dedupedMatches.push(item);
  }
  const uniqueMatches = dedupedMatches.filter(Boolean);
  const cacheKey = uniqueMatches.map(m => m.relPath).join('|');
  let bundleHref = cssBundleCache.get(cacheKey);
  if (!bundleHref) {
    const chunks = [];
    for (const item of uniqueMatches) {
      const filePath = path.join(outputDirectory, item.relPath);
      const css = await readFile(filePath, 'utf8').catch(() => null);
      if (css == null) return html;
      const normalized = normalizeBundleCssUrls(css, path.posix.dirname(item.relPath));
      const {code: minCss, warnings} = await transform(normalized, {loader: 'css', minify: true, legalComments: 'none'});
      if (warnings.length) {
        const detail = warnings.map(w => `${w.location?.line ?? '?'}:${w.text}`).join('; ');
        throw new Error(`CSS syntax warning in ${item.relPath}: ${detail}`);
      }
      if (minCss) chunks.push(minCss);
    }
    const code = chunks.join('\n');
    const hash = createHash('sha1').update(code).digest('hex').slice(0, 10);
    const bundleFile = `bundle-${hash}.css`;
    await writeFile(path.join(outputDirectory, bundleFile), code);
    bundleHref = prefixRootPath(`/${bundleFile}`);
    cssBundleCache.set(cacheKey, bundleHref);
  }
  let replacedFirst = false;
  return html.replace(linkRe, tag => {
    if (!matches.some(m => m.tag === tag)) return tag;
    if (!replacedFirst) {
      replacedFirst = true;
      return `<link rel="stylesheet" href="${bundleHref}">`;
    }
    return '';
  });
}


const VISUAL_TINT_MARKUP = `        <div id="bentoTintTile" class="bento-tile no-tilt md:col-span-12 vt-tile">
          <div id="tintSizeToggle" class="hidden" aria-hidden="true"></div>
          <div class="vt-header">
            <div>
              <h3 class="vt-title" data-i18n="tintTitle">Window tint</h3>
              <button type="button" id="vtUnsureBtn" aria-controls="vtUnsureWrap" aria-expanded="false" class="vt-unsure-toggle" title="Not sure? Tell us your car model.">Other model?</button>
            </div>
            <div id="vtMatchedChip" class="vt-matched-chip hidden">
              <span id="vtMatchedText"></span>
              <button type="button" id="vtMatchedClearBtn" class="vt-matched-clear" aria-label="Clear matched listing">Clear</button>
            </div>
          </div>

          <div class="vt-root">
            <div class="vt-body-section">
              <div id="vtCarPicker" class="vt-picker-grid" role="group" aria-label="Which one looks like your car?"></div>
              <div id="vtUnsureWrap" class="hidden">
                <input id="vtUnsureInput" type="text" maxlength="80" placeholder="e.g. Toyota Sienta" class="vt-unsure-input" aria-label="Your car model" />
              </div>
            </div>

            <div class="vt-stage-card">
              <div class="vt-stage-top">
                <div class="vt-mode-pill" role="group" aria-label="Window tint preview mode">
                  <button type="button" id="vtModeClear" class="vt-mode-btn" aria-pressed="false">Clear</button>
                  <button type="button" id="vtModeTinted" class="vt-mode-btn" aria-pressed="true">Tinted</button>
                </div>
              </div>

              <div id="vtPreviewViewport" class="vt-stage-viewport"></div>

              <div class="vt-stage-footer">
                <div class="vt-stage-caption-row">
                  <span id="vtStageCaption" class="vt-stage-caption-strong" aria-live="polite">Sedan · Tinted glass</span>
                  <span class="vt-drag-hint">Drag to compare</span>
                </div>
                <input id="vtSplitSlider" type="range" min="0" max="100" value="100" class="vt-split-range" aria-label="Compare Clear and Tinted windows" />
                <p class="vt-stage-disclaimer" data-i18n="tintNotice">Illustration only. Shade does not indicate heat rejection or JPJ compliance.</p>
              </div>
            </div>

            <div class="vt-pkg-section">
              <div class="vt-pkg-header">
                <span class="vt-pkg-kicker" data-i18n="tintFilm">Film</span>
                <span class="vt-eyebrow">XPEL · 3M</span>
              </div>
              <div id="tintPackageGrid" class="vt-pkg-grid"></div>
            </div>

            <div class="vt-quote-bar">
              <div class="vt-quote-summary" role="status" aria-atomic="true">
                <div id="tintSelectedName" class="vt-quote-name"></div>
                <div id="tintSelectedPrice" class="vt-quote-price"></div>
              </div>
              <a id="tintWhatsappBtn" href="https://wa.me/60125686528" target="_blank" rel="noopener" class="vt-wa-btn"><span>Ask on WhatsApp</span><i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i></a>
            </div>
          </div>
        </div>
`;

function injectVisualTintMarkup(html) {
  if (!html.includes('id="bentoTintTile"')) return html;
  let out = html.replace(
    /[ \t]*<div id="bentoTintTile"[\s\S]*?(?=[ \t]*<div id="location")/,
    VISUAL_TINT_MARKUP + '\n',
  );
  if (!out.includes('visual-tint.css')) {
    out = out.replace('</head>', '  <link rel="stylesheet" href="/visual-tint.css?v=buyer-20261212c" />\n</head>');
  }
  if (!out.includes('visual-tint.js')) {
    out = out.replace('</body>', '  <script defer src="/visual-tint.js?v=vt-20261212c"></script>\n</body>');
  }
  return out;
}

async function renderTemplate(templateName, {route = '', title, bundleCss = true} = {}) {
  let html = await readFile(path.join(templatesPath, templateName), 'utf8');
  if (templateName === 'index.html') html = injectVisualTintMarkup(html);
  html = injectUnifiedHeader(html, templateName);
  if (templateName === 'index.html') html = await showroomIcons(html, publicAssetsPath, outputDirectory);
  if (title) html = html.replace(/<title>[^<]*<\/title>/i, `<title>${String(title).replaceAll('&','&amp;').replaceAll('<','&lt;')}</title>`);

  const canonicalPath = route ? `${basePath}${route.replace(/^\/+|\/+$/g, '')}/` : basePath;
  const canonicalUrl = `${siteOrigin}${canonicalPath}`;
  const isVehicleTemplate = ['cms-vehicle.html', 'audi.html'].includes(templateName);
  const key = isVehicleTemplate ? decodeURIComponent(route.split('/').at(-1) || '') : '';
  const vehicle = isVehicleTemplate
    ? publicData.vehicles.find(v => v.id === key || v.stockId === key || (key === 'audi' && v.id === 'audi-s5'))
    : null;

  const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
  const resolvedTitle = (title || (titleMatch ? titleMatch[1] : 'Danny Recon Select · Japan Recond by Danny')).trim();
  const existingDescMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const vehicleTitle = vehicle ? [vehicle.year, vehicle.make || vehicle.brand, vehicle.model, vehicle.variant].filter(Boolean).join(' ') : '';
  const vehiclePrice = vehicle
    ? (vehicle.status === 'sold' ? 'SOLD' : vehicle.priceRm != null ? `RM ${Number(vehicle.priceRm).toLocaleString('en-MY')}` : 'Enquire for price')
    : '';
  const vehicleSpecs = vehicle
    ? [vehicle.conditionType === 'Recond' ? 'Japan Recond' : vehicle.conditionType, vehicle.mileage, vehicle.transmission, vehicle.exteriorColor].filter(Boolean).join(' · ')
    : '';
  const resolvedDescription = vehicle
    ? `${vehicleTitle} (${vehiclePrice})${vehicleSpecs ? ` — ${vehicleSpecs}` : ''}. Stock #${vehicle.stockId || vehicle.id} at Danny Recon Select, Bukit Jelutong, Shah Alam.`
    : (existingDescMatch ? existingDescMatch[1] : 'Selected Japanese and continental reconditioned cars in Bukit Jelutong, Shah Alam — inspect photos, compare models, and message Danny on WhatsApp.');

  const rawImage = (vehicle && vehicle.gallery?.find(m => m.visible !== false && !m.video)?.url) || '/assets/audi-s5-v2/cover-front-left.webp';
  const imageUrl = /^https?:\/\//i.test(rawImage) ? rawImage : `${siteOrigin}${prefixRootPath(rawImage)}`;

  const schemaObj = vehicle ? {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: vehicleTitle || resolvedTitle,
    sku: vehicle.stockId || vehicle.id,
    brand: {'@type': 'Brand', name: vehicle.make || vehicle.brand || 'Recon'},
    model: vehicle.model || '',
    ...(vehicle.year ? {vehicleModelDate: String(vehicle.year)} : {}),
    ...(vehicle.body ? {bodyType: vehicle.body} : {}),
    ...(vehicle.transmission ? {vehicleTransmission: vehicle.transmission} : {}),
    ...(vehicle.exteriorColor ? {color: vehicle.exteriorColor} : {}),
    ...(vehicle.fuelType ? {fuelType: vehicle.fuelType} : {}),
    image: imageUrl,
    description: resolvedDescription,
    url: canonicalUrl,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'MYR',
      ...(vehicle.priceRm != null ? {price: Number(vehicle.priceRm)} : {}),
      availability: vehicle.status === 'sold' ? 'https://schema.org/SoldOut' : vehicle.status === 'reserved' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
      seller: {'@type': 'AutoDealer', name: 'Danny Recon Select', telephone: '+60125686528'},
    },
  } : (!route ? {
    '@context': 'https://schema.org',
    '@type': 'AutoDealer',
    name: 'Danny Recon Select',
    description: resolvedDescription,
    url: canonicalUrl,
    telephone: '+60125686528',
    email: 'dannyong2004@gmail.com',
    image: imageUrl,
    priceRange: 'RM 100,000 - RM 1,000,000',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'U8, Metropolitan Business Park, 4, Jalan Para U8/103, Bukit Jelutong',
      addressLocality: 'Shah Alam',
      addressRegion: 'Selangor',
      postalCode: '40150',
      addressCountry: 'MY',
    },
  } : null);

  if (existingDescMatch && vehicle) {
    html = html.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeAttr(resolvedDescription)}">`);
  }
  const descMeta = !existingDescMatch ? `<meta name="description" content="${escapeAttr(resolvedDescription)}">` : '';
  const schemaScript = schemaObj ? `<script type="application/ld+json">${safeInlineJson(schemaObj)}</script>` : '';
  const productMeta = vehicle ? `<meta property="product:brand" content="${escapeAttr(vehicle.make || vehicle.brand || 'Recond')}"><meta property="product:availability" content="${vehicle.status === 'sold' ? 'oos' : vehicle.status === 'reserved' ? 'pending' : 'instock'}"><meta property="product:retailer_item_id" content="${escapeAttr(vehicle.stockId || vehicle.id)}">${vehicle.priceRm != null ? `<meta property="product:price:amount" content="${escapeAttr(Math.round(Number(vehicle.priceRm)))}"><meta property="product:price:currency" content="MYR">` : ''}` : '';
  const metadata = `${descMeta}<link rel="canonical" href="${canonicalUrl}"><meta property="og:site_name" content="Danny Recon Select"><meta property="og:locale" content="en_MY"><meta property="og:type" content="${vehicle ? 'product' : 'website'}"><meta property="og:title" content="${escapeAttr(resolvedTitle)}"><meta property="og:description" content="${escapeAttr(resolvedDescription)}"><meta property="og:image" content="${escapeAttr(imageUrl)}"><meta property="og:image:alt" content="${escapeAttr(vehicleTitle || resolvedTitle)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${canonicalUrl}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeAttr(resolvedTitle)}"><meta name="twitter:description" content="${escapeAttr(resolvedDescription)}"><meta name="twitter:image" content="${escapeAttr(imageUrl)}">${productMeta}${schemaScript}`;
  const runtime = `<base href="${basePath}"><script>window.SITE_BASE=${safeInlineJson(basePath)};window.GITHUB_PAGES_STATIC=true;window.DANNY_PREVIEW_EDITOR=${previewEditor};window.CMS_DATA=${safeInlineJson(publicData)};</script>`;
  if (!/<head(?:\s[^>]*)?>/i.test(html) || !/<\/body>/i.test(html)) {
    throw new Error(`Template ${templateName} is missing its document head or body.`);
  }
  html = html.replace(/<head(?:\s[^>]*)?>/i, match => `${match}${runtime}${metadata}<link rel="stylesheet" href="/choice-controls.css?v=choices-20261026a"><link rel="stylesheet" href="/layout-refinements.css?v=showroom-restore-1">`);
  if (vehicle) {
    html = html.replace(/(<main[^>]*id="vehicleContent"[^>]*>)[\s\S]*?(<\/main>)/, (_match, open, close) => open + initialVehicleMarkup(vehicle, publicData, {base: basePath, pathname: canonicalPath}) + close);
  }
  const rewritten = rewriteMarkupPaths(html);
  return bundleCss ? bundleStylesheets(rewritten) : rewritten;
}

async function dashboardPage() {
  const page = await renderTemplate('workbench.html', {route:'studio',title:'Inventory workbench · Danny Recond Select', bundleCss: false});
  // The Facebook workflow is a dedicated owner surface, not the retired workbench.
  if (/id=["']studioMain["']/.test(page)) return bundleStylesheets(page);
  const styled = page
    .replace(/<head(?:\s[^>]*)?>/i,match=>match+welcomeHeadMarkup)
    .replace(/<body\b[^>]*>/i,match=>match+welcomeInitialMarkup)
    .replace(/<aside class="wb-sidebar">[\s\S]*?<\/aside>/,()=>ownerSidebarMarkup('/'))
    .replace('<div id="workspaceContent">', (previewEditor?'<p class="preview-editor-notice" role="status">Preview workspace · Changes are saved in this browser. The live website stays unchanged.</p>':'')+'<div id="workspaceContent">')
    .replace('</head>', `<link rel="stylesheet" href="${prefixRootPath('/assets/workbench-ui.css?v=owner-ui-20261026a')}"><link rel="stylesheet" href="${prefixRootPath('/workbench-hierarchy.css?v=owner-nav-20261023b')}"><link rel="stylesheet" href="${prefixRootPath('/workbench-apple.css?v=omega-studio-20261207')}"></head>`)
    .replace('</body>', `<div id="workbenchUiMount"></div><script type="module" src="${prefixRootPath('/assets/workbench-ui.js?v=owner-ui-20261026a')}"></script></body>`);
  return bundleStylesheets(styled);
}

const snapshot = JSON.parse(await readFile(publicDataPath, 'utf8'));
if (!snapshot.document || !Array.isArray(snapshot.document.vehicles)) {
  throw new Error('data/public-site.json must contain the currently published public vehicle list.');
}
if (!/^\d{8,15}$/.test(snapshot.document.profile?.phone || '')) {
  throw new Error('The public site snapshot is missing a valid WhatsApp number.');
}
const publicData = {
  // Use recorded permissions, not the editor's defaults, for public handovers.
  ...normalizePublicPaths(publicDocument({...normalizeDocument(snapshot.document), stories: snapshot.document.stories || []})),
  staticSite: true,
  preview: false,
  revision: snapshot.revision || 0,
};

if (process.env.KEEP_OUTPUT !== '1' && (outputDirectory !== path.resolve(projectRoot, 'dist-preview') || process.env.CLEAN_OUTPUT === '1')) {
  await rm(outputDirectory, {recursive: true, force: true});
}
await mkdir(outputDirectory, {recursive: true});
for (const entry of await readdir(outputDirectory)) {
  if (/^bundle-[a-f0-9]+\.css$/.test(entry)) {
    await unlink(path.join(outputDirectory, entry)).catch(() => {});
  }
}
await rm(path.join(outputDirectory, 'assets', 'styles'), {recursive: true, force: true});
await prepareExhibition();
await copyPublicAssets();
await ensureTintCarAssets();
await buildUiIslands(outputDirectory, {includeOwner: process.env.OWNER_WORKER_BUILD==='1'||previewEditor});
await writeFile(path.join(outputDirectory,'published-baseline.json'),JSON.stringify({document:publicData}));
const catalogOrigin = process.env.OWNER_WORKER_BUILD==='1'
  ? 'https://danny.stocklist.workers.dev'
  : 'https://danielong-bit.github.io'+baseWithoutTrailingSlash;
const catalogFeed = buildFacebookCatalogFeed(publicData,catalogOrigin);
await writeFile(path.join(outputDirectory,'facebook-catalog.csv'),catalogFeed.csv);
await writeFile(path.join(outputDirectory,'facebook-catalog.json'),JSON.stringify({items:catalogFeed.items,stats:catalogFeed.stats},null,2));
const pages = [
  {template:'tools.html',file:'tools/index.html',route:'tools',title:'Calculator & JPJ · Danny Recon Select'},
  {template: 'index.html', file: 'index.html', route: '', title: 'Danny Recond Select · Japan Recond by Danny'},
  {template: 'services.html', file: 'services/index.html', route: 'services', title: 'Services & XPEL / 3M Tinting · Danny Recond Select'},
  {template: 'calculator-redirect.html', file: 'calculator/index.html', route: 'calculator', title: 'Car payment calculator · Danny Recond Select'},
  {template: 'audi.html', file: 'audi/index.html', route: 'audi', title: 'Audi S5 Avant · Danny Recond Select'},
];
for (const vehicle of publicData.vehicles) {
  const vehicleMake = vehicle.make || vehicle.brand || '';
  const vehicleHeading = [vehicle.year, vehicleMake, vehicle.model].filter(Boolean).join(' ');
  pages.push({
    template: 'cms-vehicle.html',
    file: `vehicle/${vehicle.id}/index.html`,
    route: `vehicle/${vehicle.id}`,
    title: `${vehicleHeading} · Danny Recon Select`,
  });
  pages.push({
    template: 'cms-vehicle.html',
    file: `stock/${vehicle.stockId}/index.html`,
    route: `stock/${vehicle.stockId}`,
    title: `${vehicleHeading} · Danny Recon Select`,
  });
}

const buyerCss = createBuyerCssBundler({directory: outputDirectory, prefixRootPath, baseWithoutTrailingSlash});
const renderedPages = await Promise.all(pages.map(async page => ({
  ...page,
  html: await renderTemplate(page.template, {route: page.route, title: page.title, bundleCss: false}),
})));
for (const page of await buyerCss.render(renderedPages)) {
  const destination = path.join(outputDirectory, page.file);
  await mkdir(path.dirname(destination), {recursive: true});
  let html = page.html;
  if (page.template === 'index.html') {
    const utilityCss = await precompileHomeUtilities({
      projectRoot,
      html: html.replace(/<script>window\.SITE_BASE=[\s\S]*?<\/script>/, ''),
    });
    html = replaceRuntimeTailwind(html, await buyerCss.utilities(utilityCss));
  }
  await writeFile(destination, html);
}

const audiAlias = await readFile(path.join(outputDirectory, 'audi', 'index.html'));
await writeFile(path.join(outputDirectory, 'audi.html'), audiAlias);
const calculatorAlias = await readFile(path.join(outputDirectory, 'calculator', 'index.html'));
await writeFile(path.join(outputDirectory, 'calculator.html'), calculatorAlias);
await mkdir(path.join(outputDirectory, 'studio'), {recursive: true});
await mkdir(path.join(outputDirectory, 'workbench'), {recursive: true});
await mkdir(path.join(outputDirectory, 'dashboard'), {recursive: true});
await mkdir(path.join(outputDirectory, 'admin'), {recursive: true});
if(process.env.OWNER_WORKER_BUILD!=='1')await writeFile(path.join(outputDirectory,'inventory-workbench.json'),JSON.stringify({document:publicData}));
const dashboard = process.env.OWNER_WORKER_BUILD==='1'||previewEditor ? await dashboardPage() : `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=https://danny.stocklist.workers.dev/studio/"><title>Owner Log In</title></head><body><a href="https://danny.stocklist.workers.dev/studio/">Continue to Owner Log In</a></body></html>`;
await writeFile(path.join(outputDirectory, 'studio', 'index.html'), dashboard);
await writeFile(path.join(outputDirectory, 'workbench', 'index.html'), previewEditor?dashboard:'<html><head><meta http-equiv="refresh" content="0;url=/studio/"></head><body><a href="/studio/">Owner dashboard</a></body></html>');
await writeFile(path.join(outputDirectory, 'dashboard', 'index.html'), previewEditor?dashboard:'<html><head><meta http-equiv="refresh" content="0;url=/studio/"></head><body><a href="/studio/">Owner dashboard</a></body></html>');
await writeFile(path.join(outputDirectory, 'admin', 'index.html'), dashboard);
await writeFile(path.join(outputDirectory,'admin.html'),dashboard);
if(previewEditor){await mkdir(path.join(outputDirectory,'owner-login'),{recursive:true});await writeFile(path.join(outputDirectory,'owner-login','index.html'),'<html><head><meta http-equiv="refresh" content="0;url=/studio/"></head><body><a href="/studio/">Open preview editor</a></body></html>');}
await writeFile(
  path.join(outputDirectory, '404.html'),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${basePath}"><title>Page not found · Danny Recond Select</title><link rel="stylesheet" href="design-system.css"></head><body><main class="public-cms-wrap"><section class="public-panel"><p class="stories-eyebrow">DANNY RECOND SELECT</p><h1 class="public-title">We couldn’t find this page.</h1><p class="public-muted">Browse the current vehicles or return to the home page.</p><div class="public-actions"><a href="${basePath}#showroom">Browse inventory</a><a class="secondary" href="${basePath}">Home</a></div></section></main></body></html>`,
);
await writeFile(path.join(outputDirectory, '.nojekyll'), '');
await writeFile(
  path.join(outputDirectory, '_headers'),
  `# Cloudflare Pages edge cache & security headers\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/*.css\n  Cache-Control: no-cache\n/*.mjs\n  Cache-Control: no-cache\n`,
);

console.log(`Built ${pages.length + 1} static pages at ${outputDirectory} for ${basePath}`);

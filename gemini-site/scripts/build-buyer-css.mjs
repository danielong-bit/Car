import {createHash} from 'node:crypto';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {transform} from 'esbuild';

const stylesheetRe = /<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi;
const legacyTailwindHost = 'cdn.tailwindcss.com';

// Keep the same config and plugin version as the removed browser compiler.
export async function precompileHomeUtilities({projectRoot, html}) {
  const [{default: postcss}, {default: tailwind}] = await Promise.all([
    import('postcss'), import('tailwindcss-legacy'),
  ]);
  const publicRoot = path.join(projectRoot, 'public');
  const files = [
    'apple-showroom.js', 'warp-speed-enhancements.js', 'site-header.js',
    'visual-tint.js', 'tint-packages.mjs',
    'owner-ui/**/*.html',
  ].map(file => path.join(publicRoot, file));
  const {css} = await postcss([tailwind({
    darkMode: 'class',
    theme: {extend: {fontFamily: {sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"Inter"', 'system-ui', 'sans-serif']}}},
    // The generated HTML contains injected nav/Tint markup, but not CMS inventory data.
    content: [{raw: html.replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, ''), extension: 'html'}, ...files],
  })]).process('@tailwind base;\n@tailwind components;\n@tailwind utilities;', {from: undefined});
  return css;
}

export function replaceRuntimeTailwind(html, stylesheet) {
  return html
    .replace(/<link\b[^>]*href=["']https:\/\/cdn\.tailwindcss\.com[^"']*["'][^>]*>\s*/gi, '')
    .replace(/<script\b[^>]*src=["']https:\/\/cdn\.tailwindcss\.com[^"']*["'][^>]*>\s*<\/script>\s*/gi, '')
    .replace(/<script>\s*tailwind\.config\s*=[\s\S]*?<\/script>\s*/gi, '')
    .replace(/<\/head>/i, `<link rel="stylesheet" href="${stylesheet}">\n</head>`);
}

export function createBuyerCssBundler({directory, prefixRootPath, baseWithoutTrailingSlash}) {
  const assetDir = 'assets/styles';
  const chunks = new Map();
  const sourceCache = new Map();
  function readSheets(html) {
    const raw = [];
    for (const {0:tag} of html.matchAll(stylesheetRe)) {
      const href = tag.match(/href=["']([^"']+)["']/i)?.[1]?.split(/[?#]/, 1)[0];
      if (!href || /^(?:https?:|\/\/)/i.test(href)) continue;
      const rel = (baseWithoutTrailingSlash && href.startsWith(baseWithoutTrailingSlash + '/')
        ? href.slice(baseWithoutTrailingSlash.length) : href).replace(/^\/+/, '');
      raw.push({tag, rel});
    }
    const seen = new Set();
    const local = [...raw].reverse().filter(({rel}) => !seen.has(rel) && seen.add(rel)).reverse();
    return {raw, local};
  }

  const minify = async (css, name) => {
    const {code, warnings} = await transform(css, {loader: 'css', minify: true, legalComments: 'none'});
    if (warnings.length) throw new Error(`CSS syntax warning in ${name}: ${warnings.map(w => w.text).join('; ')}`);
    return code;
  };
  function source(rel) {
    if (!sourceCache.has(rel)) sourceCache.set(rel, (async () => {
      const cssDir = path.posix.dirname(rel);
      const raw = await readFile(path.join(directory, rel), 'utf8');
      const css = raw.replace(/url\(\s*(["']?)([^)"']+)\1\s*\)/gi, (full, quote, url) => {
        const value = url.trim();
        if (!value || /^(?:data:|https?:|\/\/|#|\/)/i.test(value)) return full;
        const absolute = path.posix.normalize(path.posix.join('/', cssDir === '.' ? '' : cssDir, value));
        return `url(${quote}${prefixRootPath(absolute)}${quote})`;
      });
      return minify(css, rel);
    })());
    return sourceCache.get(rel);
  }
  async function emit(css, prefix) {
    const hash = createHash('sha256').update(css).digest('hex').slice(0, 16);
    const rel = `${assetDir}/${prefix}-${hash}.css`;
    if (!chunks.has(rel)) chunks.set(rel, (async () => {
      await mkdir(path.join(directory, assetDir), {recursive: true});
      await writeFile(path.join(directory, rel), css);
    })());
    await chunks.get(rel);
    return prefixRootPath('/' + rel);
  }

  return {
    async utilities(css) { return emit(await minify(css, legacyTailwindHost), 'utilities'); },
    async render(pages) {
      // Routes with the same sequence (e.g. every stock ID) count as one layout.
      const layouts = new Map();
      const planned = pages.map(page => {
        const sheets = readSheets(page.html);
        const key = JSON.stringify(sheets.local.map(m => m.rel));
        if (!layouts.has(key)) layouts.set(key, {id: layouts.size, paths: sheets.local.map(m => m.rel)});
        return {...page, ...sheets, layout: layouts.get(key)};
      });
      const occurrences = new Map();
      const previous = new Map();
      const next = new Map();
      const track = (map, key, value) => {
        if (!map.has(key)) map.set(key, new Set());
        map.get(key).add(value);
      };
      for (const {id, paths} of layouts.values()) paths.forEach((p, i) => {
        track(occurrences, p, id);
        track(previous, p, paths[i - 1]);
        track(next, p, paths[i + 1]);
      });
      const layoutLinks = new Map();
      return Promise.all(planned.map(async page => {
        if (!layoutLinks.has(page.layout.id)) layoutLinks.set(page.layout.id, (async () => {
          const groups = [];
          for (const rel of page.layout.paths) {
            const signature = [...occurrences.get(rel)].join(',');
            const prior = groups.at(-1)?.paths.at(-1);
            const merge = groups.at(-1)?.signature === signature
              && next.get(prior)?.size === 1 && previous.get(rel)?.size === 1;
            if (merge) groups.at(-1).paths.push(rel);
            else groups.push({signature, paths: [rel]});
          }
          return Promise.all(groups.map(async ({signature, paths}) => {
            // Existing authored order is retained, including before/after page-only overrides.
            // Match original builder order and one minified input per line.
            const code = (await Promise.all(paths.map(source))).join('\n');
            return emit(code, signature.includes(',') ? 'shared' : 'route');
          }));
        })());
        const links = await layoutLinks.get(page.layout.id);
        const originals = new Set(page.raw.map(m => m.tag));
        let first = true;
        const html = page.html.replace(stylesheetRe, link => {
          if (!originals.has(link)) return link;
          if (!first) return '';
          first = false;
          return links.map(href => `<link rel="stylesheet" href="${href}">`).join('');
        });
        return {...page, html};
      }));
    },
  };
}

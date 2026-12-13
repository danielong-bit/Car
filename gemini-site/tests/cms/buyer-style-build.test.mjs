import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createBuyerCssBundler, precompileHomeUtilities, replaceRuntimeTailwind} from '../../scripts/build-buyer-css.mjs';

const authored = name => `<link rel="stylesheet" href="/Car/${name}.css?v=dev">`;
const refs = html => [...html.matchAll(/href="\/Car\/([^"]+\.css)"/g)].map(m => m[1]);

test('Buyer CSS assets are content hashed, reused and retain exact route-specific cascade order', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'buyer-style-build-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const styles = {
    base: '.b {color: red}', home: '.h {color: blue}', detail: '.d {color: green}',
    common: '.c {color: black}', tools: '.t {color: gray}', service: '.s {color: yellow}',
    footer: '.f {background-image:url(./leaf.png)}',
  };
  await Promise.all(Object.entries(styles).map(([name, css]) => writeFile(path.join(root, name + '.css'), css)));
  const layouts = [
    ['base', 'home', 'common', 'footer'],
    ['base', 'detail', 'common', 'footer'],
    ['base', 'detail', 'common', 'footer'],
    ['base', 'common', 'tools', 'footer'],
    ['base', 'service', 'common', 'footer'],
  ];
  const bundler = createBuyerCssBundler({directory: root, prefixRootPath: href => '/Car' + href, baseWithoutTrailingSlash: '/Car'});
  const pages = await bundler.render(layouts.map(order => ({html: order.map(authored).join('')})));
  const cache = new Map();
  for (const [i, page] of pages.entries()) {
    const links = refs(page.html);
    assert.ok(links.every(link => /^assets\/styles\/(?:shared|route)-[a-f0-9]{16}\.css$/.test(link)));
    for (const file of links) {
      if (!cache.has(file)) cache.set(file, await readFile(path.join(root, file), 'utf8'));
    }
    const combined = links.map(name => cache.get(name)).join('');
    const names = [...combined.matchAll(/\.([a-z])\{/g)].map(m => m[1]);
    assert.deepEqual(names, layouts[i].map(x => x[0]));
    assert.match(combined, /url\(\/Car\/leaf\.png\)/);
  }
  const shared = refs(pages[0].html).filter(link => /\/shared-/.test(link));
  assert.ok(shared.every(link => pages.every(page => refs(page.html).includes(link))));
  assert.deepEqual(refs(pages[1].html), refs(pages[2].html));
  assert.equal([...cache.values()].reduce((sum, css) => sum + (css.match(/\.c\{/g) || []).length, 0), 1);
});

test('Homepage builds local Tailwind utilities, including responsive and dark variants', async () => {
  const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
  const input = '<head><link rel="preconnect" href="https://cdn.tailwindcss.com"><script src="https://cdn.tailwindcss.com/3.4.17"></script><script>tailwind.config = {};</script></head><p class="sm:px-6 dark:block bg-[var(--bg-subtle)]">Buyer</p>';
  const css = await precompileHomeUtilities({projectRoot, html: input});
  assert.match(css, /\.sm\\:px-6/);
  assert.match(css, /\.dark\\:block/);
  assert.match(css, /background-color: var\(--bg-subtle\)/);
  const html = replaceRuntimeTailwind(input, '/Car/assets/styles/utilities-123.css');
  assert.match(html, /<link rel="stylesheet" href="\/Car\/assets\/styles\/utilities-123\.css">/);
  assert.doesNotMatch(html, /cdn\.tailwindcss\.com|tailwind\.config/);
});

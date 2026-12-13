import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {JSDOM} from 'jsdom';
import {injectUnifiedHeader} from '../../scripts/header-inject.mjs';
import {showroomIcons} from '../../scripts/build-showroom-icons.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const publicDir = path.join(root, 'public');

test('homepage uses a small local icon set for static and dynamically inserted controls', async t => {
  const out = await mkdtemp(path.join(tmpdir(), 'showroom-icons-'));
  t.after(() => rm(out, {recursive: true, force: true}));
  const home = await readFile(path.join(root, 'templates/index.html'), 'utf8');
  const html = await showroomIcons(injectUnifiedHeader(home, 'index.html'), publicDir, out);
  assert.doesNotMatch(html, /unpkg\.com/);
  const dom = new JSDOM(html, {runScripts: 'outside-only'});
  t.after(() => dom.window.close());
  const {window} = dom;
  const {document} = window;
  const src = document.querySelector('script[defer][src^="/showroom-icons-"]').getAttribute('src');
  assert.match(src, /^\/showroom-icons-[a-f0-9]{12}\.js$/);
  const js = await readFile(path.join(out, src), 'utf8');
  assert.ok(gzipSync(js).length < 8192, 'avoid shipping the entire icon catalog');
  window.eval(js);
  const count = document.querySelectorAll('i[data-lucide]').length;
  assert.ok(count > 0);
  window.lucide.createIcons();
  assert.equal(document.querySelectorAll('svg[data-lucide]').length, count);

  // The layout button is created by apple-showroom.js, not the template.
  document.body.insertAdjacentHTML('beforeend', '<i id="later" class="w-4 h-4" data-lucide="layout-list" aria-label="List"></i>');
  window.lucide.createIcons();
  const icon = document.querySelector('svg#later.lucide.w-4.h-4');
  assert.equal(icon.getAttribute('aria-label'), 'List');
  assert.equal(icon.hasAttribute('aria-hidden'), false);
  window.lucide.createIcons();
  assert.equal(document.querySelector('#later'), icon, 'existing SVGs must not be replaced on every refresh');
});

test('missing icon names fail at build time rather than leaving empty buttons', async () => {
  await assert.rejects(showroomIcons('<i data-lucide="not-an-icon"></i>', publicDir, ''), /Unknown showroom icon/);
});

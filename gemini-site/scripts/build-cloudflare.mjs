import {spawnSync} from 'node:child_process';
import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const result = spawnSync(process.execPath, ['scripts/build-github-pages.mjs'], {
  cwd: root,
  stdio: 'inherit',
  env: {...process.env, PAGES_BASE_PATH: '/', PAGES_OUTPUT: 'dist-cloudflare', OWNER_WORKER_BUILD: '1'},
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const distDir = fileURLToPath(new URL('../dist-cloudflare/', import.meta.url));
const {buildOwnerLogin} = await import('./build-owner-login.mjs');
await buildOwnerLogin(distDir);

// Normalize all customer-facing "recon" -> "recond" across built Cloudflare assets
const PROTECT_PROFILE = '__DRS_PROFILE_ASSET__';
const SKIP_FILES = new Set(['inventory-domain.mjs', 'site-ui.js', 'workbench-ui.js']);
const EXTS = new Set(['.html', '.js', '.mjs', '.json', '.svg']);

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry === 'owner-login') continue;
      walk(full);
    } else if (EXTS.has(path.extname(entry).toLowerCase()) && !SKIP_FILES.has(entry)) {
      const orig = readFileSync(full, 'utf8');
      if (!/recon/i.test(orig)) continue;
      const next = orig
        .replaceAll('danny-recon-profile', PROTECT_PROFILE)
        .replace(/(?<![A-Za-z])recon(?![A-Za-z])/gi, (w) => (w === w.toUpperCase() ? 'RECOND' : w[0] === w[0].toUpperCase() ? 'Recond' : 'recond'))
        .replaceAll(PROTECT_PROFILE, 'danny-recon-profile');
      if (next !== orig) writeFileSync(full, next, 'utf8');
    }
  }
}
walk(distDir);

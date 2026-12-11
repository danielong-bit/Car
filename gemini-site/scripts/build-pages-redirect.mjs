import {mkdir, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(projectRoot, 'dist-pages');
const CANONICAL = 'https://danny.stocklist.workers.dev';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Danny Recon Select — Redirecting…</title>
  <link rel="canonical" href="${CANONICAL}/" />
  <meta http-equiv="refresh" content="1;url=${CANONICAL}/" />
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050507;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif;text-align:center;padding:24px}
    a{color:#34d399;font-weight:600;text-decoration:none}
  </style>
  <script>
    (function(){
      var base = '${CANONICAL}';
      var p = location.pathname.replace(/^\\/Car(?:\\/|$)/i, '/');
      if (!p.startsWith('/')) p = '/' + p;
      location.replace(base + p + location.search + location.hash);
    })();
  </script>
</head>
<body>
  <main>
    <p>Redirecting to <strong>Danny Recon Select</strong>…</p>
    <p><a href="${CANONICAL}/">Continue to Showroom →</a></p>
  </main>
</body>
</html>
`;

await rm(outDir, {recursive: true, force: true});
await mkdir(outDir, {recursive: true});
await writeFile(path.join(outDir, 'index.html'), html, 'utf8');
await writeFile(path.join(outDir, '404.html'), html, 'utf8');
await writeFile(path.join(outDir, '.nojekyll'), '', 'utf8');
console.log('Built canonical GitHub Pages redirect in dist-pages/');

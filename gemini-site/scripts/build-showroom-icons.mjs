import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import path from 'node:path';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as icons from 'lucide-react';

// The browser only needs these SVGs, not React or the entire icon library.
// Render each icon once, then clone it for new buttons as stock is filtered.
function mountIcons(markup) {
  const cache = new Map();
  window.lucide = {
    createIcons() {
      for (const node of document.querySelectorAll('i[data-lucide]')) {
        const name = node.getAttribute('data-lucide');
        if (!Object.hasOwn(markup, name)) continue;
        if (!cache.has(name)) {
          const template = document.createElement('template');
          template.innerHTML = markup[name];
          cache.set(name, template.content.firstElementChild);
        }
        const svg = cache.get(name).cloneNode(true);
        for (const attr of node.attributes) {
          if (attr.name === 'class') svg.classList.add(...node.classList);
          else svg.setAttribute(attr.name, attr.value);
        }
        if (node.hasAttribute('aria-label') && !node.hasAttribute('aria-hidden')) svg.removeAttribute('aria-hidden');
        node.replaceWith(svg);
      }
    },
  };
}

export async function showroomIcons(html, publicDir, outputDir) {
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']\/(?!\/)([^"'?#]+)\b[^"']*["']/gi)]
    .map(match => match[1]).filter(file => file !== 'showroom-icons.js');
  const sources = [html, ...await Promise.all(scripts.map(file => readFile(path.join(publicDir, file), 'utf8')))];
  const names = new Set(sources.flatMap(source => [...source.matchAll(/data-lucide=["']([^"']+)["']/g)].map(m => m[1])));
  const markup = {};
  for (const name of [...names].sort()) {
    const key = name.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('');
    if (!icons[key]) throw new Error('Unknown showroom icon: ' + name);
    markup[name] = renderToStaticMarkup(createElement(icons[key]));
  }
  const license = await readFile(createRequire(import.meta.url).resolve('lucide-react/LICENSE'), 'utf8');
  const code = '/*! ' + license + ' */\n(' + mountIcons.toString() + ')(' + JSON.stringify(markup) + ');\n';
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 12);
  const filename = 'showroom-icons-' + hash + '.js';
  await writeFile(path.join(outputDir, filename), code);
  return html.replace('/showroom-icons.js', '/' + filename);
}

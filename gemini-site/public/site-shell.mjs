import {bindThemeControls} from './site-theme.mjs';

function clearStockReturnIfOffFlow(){
 const path=location.pathname.replace(/\/+$/,'')||'/';
 const basePath=new URL(window.SITE_BASE||'/',location.origin).pathname.replace(/\/+$/,'')||'/';
 const isHome=path===basePath;
 const isVehicle=/\/(vehicle|stock)\//.test(path)||path.endsWith('/audi');
 if(!isHome&&!isVehicle){
  try{sessionStorage.removeItem('danny-stock-return');}catch{}
 }
}

function syncNavigation(){
 const base=new URL(window.SITE_BASE||'/',location.origin).pathname.replace(/\/+$/,'')||'/';
 const path=location.pathname.replace(/\/+$/,'')||'/';
 const isStock=path===base?(location.hash==='#showroom'):(/\/(vehicle|stock)\//.test(path)||path.endsWith('/audi'));
 const isTint=path.endsWith('/services')||location.hash==='#bentoTintTile';
 const isLocations=location.hash==='#location';
 const isAbout=location.hash==='#bento';
 document.querySelectorAll('#top .drs-desktop-nav a').forEach(link=>{
  const nav=link.dataset.desktopNav||'';
  const active=(nav==='stock'&&isStock)||(nav==='tint'&&isTint)||(nav==='showrooms'&&isLocations)||(nav==='about'&&isAbout);
  if(active)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 });
}
window.addEventListener('hashchange',syncNavigation);

export function renderShell(lang='en'){
 clearStockReturnIfOffFlow();
 if(window.DannyHeader&&typeof window.DannyHeader.sync==='function'){
  window.DannyHeader.sync();
 }
 syncNavigation();
 bindThemeControls();
 enhanceLanguageControls();
}

export function enhanceLanguageControls(){
 document.querySelectorAll('.language-control select,.danny-language select').forEach(select=>{
  select.parentElement.dataset.languageControl='true';
 });
 document.dispatchEvent(new Event('danny:choices-refresh'));
}

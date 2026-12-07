import {displayPhoto} from './photo-sources.mjs';
import {icon} from './stock-icons.mjs';
import {escapeHtml as esc,translator} from './vehicle-tools.mjs';
import {appendAttributionToMessage} from './visitor-stats.mjs';

const ALIAS_GROUPS=[
 ['alphard','埃尔法','阿法','alfard'],
 ['vellfire','威尔法'],
 ['toyota','丰田'],
 ['lexus','雷克萨斯','凌志'],
 ['audi','奥迪'],
 ['honda','本田'],
 ['nissan','日产','尼桑'],
 ['porsche','保时捷'],
 ['mercedes','benz','mercedes-benz','奔驰'],
 ['bmw','宝马'],
 ['mazda','马自达'],
 ['subaru','斯巴鲁'],
 ['volkswagen','vw','大众'],
 ['crown','皇冠'],
 ['civic','思域'],
 ['type r','typer','红标'],
 ['gt-r','gtr','战神'],
 ['avant','旅行车','瓦罐','wagon','estate'],
 ['mpv','保姆车','商务车','七座'],
 ['suv','越野'],
 ['sedan','saloon','轿车'],
 ['coupe','跑车','双门'],
 ['hybrid','混动','混合动力','hibrid'],
 ['auto','automatic','自动','automatik'],
 ['manual','手动','手排'],
 ['white','pearl','白','白色','珍珠白','putih'],
 ['black','graphite','obsidian','黑','黑色','石墨黑','hitam'],
 ['grey','gray','daytona','stealth','charcoal','灰','灰色','深灰','kelabu'],
 ['silver','chrome','sonic','银','银色','perak'],
 ['bronze','brown','gold','铜','古铜','棕','金','gangsa','coklat'],
 ['blue','蓝','蓝色','biru'],
 ['red','红','红色','merah']
];

const TOKEN_ALIAS_MAP=new Map();
for(const group of ALIAS_GROUPS){
 const normalized=group.map(term=>term.toLowerCase());
 for(const term of normalized){
  const existing=TOKEN_ALIAS_MAP.get(term)||new Set();
  for(const peer of normalized)existing.add(peer);
  TOKEN_ALIAS_MAP.set(term,existing);
 }
}

const normalizeText=v=>String(v??'').toLowerCase().normalize('NFKC').trim();

export function parseSpotlightBudget(rawQuery=''){
 const raw=normalizeText(rawQuery);
 if(!raw)return {amount:null,mode:null,stripped:''};
 let working=raw;
 let mode='target';
 const maxTrigger=/\b(?:under|below|max|budget|bawah|kurang)\b|<=|<(?!\d*-)|以下|以内|不超过/.test(working);
 if(maxTrigger)mode='max';

 let amount=null;
 const patterns=[
  /(?:<=|<|under|below|max|budget|bawah|kurang|rm|预算)?\s*(\d+(?:\.\d+)?)\s*(?:万|w\b)/i,
  /(?:<=|<|under|below|max|budget|bawah|kurang|rm|预算)?\s*(\d+(?:\.\d+)?)\s*k\b/i,
  /(?:rm\s*|<=|<|under|below|max|budget|bawah)\s*(\d{2,3}(?:,\d{3})+|\d{5,7})\b/i,
  /\b(\d{2,3},\d{3}|\d{5,7})\b/
 ];

 for(let i=0;i<patterns.length;i++){
  const match=working.match(patterns[i]);
  if(!match)continue;
  const num=Number(match[1].replace(/,/g,''));
  if(!Number.isFinite(num)||num<=0)continue;
  if(i===0)amount=Math.round(num*10000);
  else if(i===1)amount=Math.round(num*1000);
  else if(num>=10000)amount=Math.round(num);
  if(amount!=null){
   working=working.replace(match[0],' ').trim();
   break;
  }
 }

 if(amount==null)return {amount:null,mode:null,stripped:raw};
 working=working
  .replace(/\b(?:under|below|max|budget|bawah|kurang|rm|myr)\b|<=|<|以下|以内|不超过|预算/g,' ')
  .replace(/\s+/g,' ')
  .trim();
 return {amount,mode,stripped:working};
}

function editDistance(a,b){
 if(a===b)return 0;
 const m=a.length,n=b.length;
 if(!m)return n;
 if(!n)return m;
 if(Math.abs(m-n)>2)return 99;
 const dp=Array.from({length:n+1},(_,j)=>j);
 for(let i=1;i<=m;i++){
  let prev=dp[0];
  dp[0]=i;
  for(let j=1;j<=n;j++){
   const temp=dp[j];
   const cost=a[i-1]===b[j-1]?0:1;
   dp[j]=Math.min(dp[j]+1,dp[j-1]+1,prev+cost);
   prev=temp;
  }
 }
 return dp[n];
}

function isSubsequence(needle,haystack){
 if(needle.length<3||needle.length>haystack.length)return false;
 let i=0;
 for(let j=0;j<haystack.length&&i<needle.length;j++){
  if(needle[i]===haystack[j])i++;
 }
 return i===needle.length;
}

function expandToken(token){
 const out=new Set([token]);
 const direct=TOKEN_ALIAS_MAP.get(token);
 if(direct)for(const t of direct)out.add(t);
 for(const [key,peers] of TOKEN_ALIAS_MAP.entries()){
  if(token.length>=2&&key.includes(token)){
   out.add(key);
   for(const p of peers)out.add(p);
  }
 }
 return [...out];
}

function vehicleSearchFields(v){
 const color=v.exteriorColor||v.color||'';
 const year=v.year||v.manufactureYear||'';
 const primary=[v.stockId,v.make||v.brand,v.model,v.variant,year,color,v.body,v.transmission,v.fuelType,v.chassisCode].map(normalizeText).filter(Boolean);
 const fullText=primary.join(' ');
 const words=fullText.split(/[\s,/·\-_#]+/).filter(Boolean);
 return {
  stockId:normalizeText(v.stockId),
  make:normalizeText(v.make||v.brand),
  model:normalizeText(v.model),
  variant:normalizeText(v.variant),
  year:normalizeText(year),
  color:normalizeText(color),
  fullText,
  words
 };
}

function scoreTokenAgainstVehicle(token,fields){
 const variants=expandToken(token);
 let best=0;
 for(const term of variants){
  if(!term)continue;
  if(fields.stockId===term||fields.stockId.replace(/^#/,'')===term)best=Math.max(best,120);
  else if(fields.stockId.includes(term))best=Math.max(best,95);
  if(fields.model===term||fields.make===term)best=Math.max(best,110);
  if(fields.make.includes(term)||fields.model.includes(term)||fields.variant.includes(term))best=Math.max(best,90);
  if(fields.color.includes(term)||fields.year===term)best=Math.max(best,84);
  if(fields.fullText.includes(term))best=Math.max(best,72);
  if(term.length>=3){
   const maxDist=term.length>=6?2:1;
   for(const word of fields.words){
    if(word.length<3)continue;
    if(word.startsWith(term))best=Math.max(best,82);
    const dist=editDistance(term,word);
    if(dist<=maxDist)best=Math.max(best,70-dist*14);
    else if(term.length>=4&&isSubsequence(term,word))best=Math.max(best,48);
   }
  }
 }
 return best;
}

const statusRank=v=>v?.status==='available'?0:v?.status==='reserved'?1:2;
const vehiclePrice=v=>{
 const raw=v?.priceRm??v?.price;
 if(raw==null||raw==='')return null;
 const n=Number(raw);
 return Number.isFinite(n)&&n>0?n:null;
};

export function searchSpotlightVehicles(vehicles=[],query=''){
 const list=Array.isArray(vehicles)?vehicles.filter(Boolean):[];
 const {amount:budgetRm,mode:budgetMode,stripped}=parseSpotlightBudget(query);
 const cleanQuery=normalizeText(stripped);
 const tokens=cleanQuery?cleanQuery.split(/[\s,/]+/).map(t=>t.replace(/^#/,'')).filter(Boolean):[];

 if(!tokens.length&&budgetRm==null){
  const results=[...list].sort((a,b)=>{
   const sr=statusRank(a)-statusRank(b);
   if(sr!==0)return sr;
   if(Boolean(b.isFeatured||b.featured)!==Boolean(a.isFeatured||a.featured))return Number(Boolean(b.isFeatured||b.featured))-Number(Boolean(a.isFeatured||a.featured));
   return (vehiclePrice(a)||Infinity)-(vehiclePrice(b)||Infinity);
  });
  return {results,recommendations:[],budgetRm:null,budgetMode:null,tokens:[]};
 }

 const scored=[];
 for(const v of list){
  const fields=vehicleSearchFields(v);
  let textScore=0;
  let allTokensMatched=true;
  for(const token of tokens){
   const s=scoreTokenAgainstVehicle(token,fields);
   if(s<=0){allTokensMatched=false;break;}
   textScore+=s;
  }
  if(!allTokensMatched)continue;
  if(tokens.length&&fields.fullText.includes(cleanQuery))textScore+=35;

  let budgetScore=0;
  if(budgetRm!=null){
   const price=vehiclePrice(v);
   if(price==null)continue;
   if(budgetMode==='max'){
    if(price>budgetRm)continue;
    budgetScore=80-Math.min(40,Math.round(((budgetRm-price)/Math.max(1,budgetRm))*40));
   }else{
    const minOk=budgetRm*0.7;
    const maxOk=budgetRm*1.15;
    if(price<minOk||price>maxOk)continue;
    const diffRatio=Math.abs(price-budgetRm)/Math.max(1,budgetRm);
    budgetScore=90-Math.min(50,Math.round(diffRatio*140));
   }
  }

  scored.push({
   vehicle:v,
   score:textScore+budgetScore+(v.status==='available'?15:v.status==='reserved'?5:0),
   budgetDiff:budgetRm!=null&&vehiclePrice(v)!=null?Math.abs(vehiclePrice(v)-budgetRm):Infinity
  });
 }

 scored.sort((a,b)=>{
  if(b.score!==a.score)return b.score-a.score;
  if(a.budgetDiff!==b.budgetDiff)return a.budgetDiff-b.budgetDiff;
  const sr=statusRank(a.vehicle)-statusRank(b.vehicle);
  if(sr!==0)return sr;
  return (vehiclePrice(a.vehicle)||Infinity)-(vehiclePrice(b.vehicle)||Infinity);
 });

 const results=scored.map(item=>item.vehicle);
 if(results.length)return {results,recommendations:[],budgetRm,budgetMode,tokens};

 const pool=list.filter(v=>v.status!=='sold');
 const fallbackPool=pool.length?pool:list;
 const recommendations=[...fallbackPool]
  .sort((a,b)=>{
   const sr=statusRank(a)-statusRank(b);
   if(sr!==0)return sr;
   const pa=vehiclePrice(a);
   const pb=vehiclePrice(b);
   if(budgetRm!=null){
    if(pa!=null&&pb!=null)return Math.abs(pa-budgetRm)-Math.abs(pb-budgetRm);
    if(pa!=null)return -1;
    if(pb!=null)return 1;
   }
   if(Boolean(b.isFeatured||b.featured)!==Boolean(a.isFeatured||a.featured))return Number(Boolean(b.isFeatured||b.featured))-Number(Boolean(a.isFeatured||a.featured));
   return (pa??Infinity)-(pb??Infinity);
  })
  .slice(0,4);

 return {results:[],recommendations,budgetRm,budgetMode,tokens};
}

let controller=null;

export function initSpotlightSearch(options={}){
 const state={
  getVehicles:typeof options.getVehicles==='function'?options.getVehicles:()=>Array.isArray(options.getVehicles)?options.getVehicles:[],
  getLang:typeof options.lang==='function'?options.lang:()=>options.lang||'en',
  detailsUrl:typeof options.detailsUrl==='function'?options.detailsUrl:v=>`${window.SITE_BASE||'/'}vehicle/${encodeURIComponent(v.id)}/`,
  waUrl:typeof options.waUrl==='function'?options.waUrl:null,
  onSelectVehicle:typeof options.onSelectVehicle==='function'?options.onSelectVehicle:null
 };

 if(!controller){
  controller=createSpotlightController(state);
 }else{
  controller.updateState(state);
 }
 return {
  open:initialQuery=>controller.open(initialQuery),
  close:()=>controller.close(),
  refresh:()=>controller.renderResults()
 };
}

function createSpotlightController(initialState){
 let state=initialState;
 let activeIndex=0;
 let currentItems=[];
 let openerEl=null;

 const getDialog=()=>{
  let dialog=document.getElementById('spotlightModal');
  if(!dialog){
   dialog=document.createElement('dialog');
   dialog.id='spotlightModal';
   dialog.className='spotlight-dialog';
   dialog.setAttribute('aria-labelledby','spotlightTitle');
   dialog.innerHTML=`<div class="spotlight-shell">
    <h2 id="spotlightTitle" class="sr-only">Spotlight search</h2>
    <div class="spotlight-search-bar">
     <span class="spotlight-search-icon" aria-hidden="true">${icon('search')}</span>
     <input id="spotlightInput" class="spotlight-input" type="search" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="spotlightResults">
     <button type="button" class="spotlight-clear-btn" data-spotlight-clear hidden aria-label="Clear search">×</button>
     <kbd class="spotlight-kbd-hint" aria-hidden="true">ESC</kbd>
     <button type="button" class="spotlight-close-btn" data-spotlight-close aria-label="Close search">×</button>
    </div>
    <div class="spotlight-quick-chips" role="group"></div>
    <div id="spotlightResults" class="spotlight-results" role="listbox"></div>
    <div class="spotlight-footer">
     <div class="spotlight-shortcuts" aria-hidden="true">
      <span><kbd>↑↓</kbd> <em data-spot-nav>Navigate</em></span>
      <span><kbd>↵</kbd> <em data-spot-open>Open</em></span>
      <span><kbd>⌘↵</kbd> <em data-spot-wa>WhatsApp Danny</em></span>
     </div>
     <span class="spotlight-count" aria-live="polite"></span>
    </div>
   </div>`;
   document.body.appendChild(dialog);
   bindDialogEvents(dialog);
  }
  return dialog;
 };

 const buildWaHref=(v,query='')=>{
  const title=[v.year,v.make||v.brand,v.model,v.variant].filter(Boolean).join(' ');
  const priceText=v.priceRm!=null?`, RM ${Number(v.priceRm).toLocaleString('en-MY')}`:'';
  const msg=appendAttributionToMessage([
   `Hi Danny, I found this car via Spotlight Search${query?` ("${query}")`:''}:`,
   `${title}${v.stockId?` · Stock #${v.stockId}`:''}${priceText}`,
   'Please share availability and details.'
  ].join('\n'));
  if(state.waUrl){
   const candidate=state.waUrl(v,msg);
   if(typeof candidate==='string'&&candidate&&!candidate.includes('object%20Object'))return candidate;
  }
  return `https://wa.me/60125686528?text=${encodeURIComponent(msg)}`;
 };

 const buildSourcingWaHref=(query='')=>{
  const msg=appendAttributionToMessage(
   query
    ?`Hi Danny, I searched "${query}" on your showroom and would like your recommendation on matching or upcoming recond stock.`
    :'Hi Danny, could you help recommend an available recond car matching my budget?'
  );
  return `https://wa.me/60125686528?text=${encodeURIComponent(msg)}`;
 };

 const openItemDetail=v=>{
  if(!v)return;
  const dialog=getDialog();
  if(dialog.open)dialog.close();
  if(state.onSelectVehicle){
   state.onSelectVehicle(v);
  }else{
   window.location.assign(state.detailsUrl(v));
  }
 };

 const openItemWhatsApp=(v,query)=>{
  if(!v)return;
  const href=buildWaHref(v,query);
  window.open(href,'_blank','noopener');
 };

 const syncActiveOption=dialog=>{
  const rows=[...dialog.querySelectorAll('.spotlight-item')];
  rows.forEach((row,idx)=>{
   const selected=idx===activeIndex;
   row.classList.toggle('is-active',selected);
   row.setAttribute('aria-selected',String(selected));
   if(selected)row.scrollIntoView({block:'nearest'});
  });
  const input=dialog.querySelector('#spotlightInput');
  if(input){
   const activeRow=rows[activeIndex];
   if(activeRow?.id)input.setAttribute('aria-activedescendant',activeRow.id);
   else input.removeAttribute('aria-activedescendant');
  }
 };

 const renderResults=()=>{
  const dialog=getDialog();
  const lang=state.getLang()||'en';
  const tr=translator(lang);
  const base=window.SITE_BASE||'/';
  const input=dialog.querySelector('#spotlightInput');
  const clearBtn=dialog.querySelector('[data-spotlight-clear]');
  const closeBtn=dialog.querySelector('[data-spotlight-close]');
  const chipsHost=dialog.querySelector('.spotlight-quick-chips');
  const resultsHost=dialog.querySelector('#spotlightResults');
  const countEl=dialog.querySelector('.spotlight-count');

  const query=input.value||'';
  if(clearBtn){
   clearBtn.hidden=!query.trim();
   clearBtn.setAttribute('aria-label',tr('Clear search','清除搜索','Kosongkan carian'));
  }
  if(closeBtn)closeBtn.setAttribute('aria-label',tr('Close search','关闭搜索','Tutup carian'));
  input.placeholder=tr('Search model, colour, stock #, or budget (e.g. 200k, 18万, 埃尔法, putih)…','搜索车型、颜色、编号或预算（如 200k、18万、埃尔法、白色）…','Cari model, warna, stok # atau bajet (cth: 200k, Alphard, putih)…');
  dialog.querySelector('#spotlightTitle').textContent=tr('Spotlight vehicle search','Spotlight 快捷搜车','Carian pantas Spotlight');
  const navLbl=dialog.querySelector('[data-spot-nav]'),openLbl=dialog.querySelector('[data-spot-open]'),waLbl=dialog.querySelector('[data-spot-wa]');
  if(navLbl)navLbl.textContent=tr('Navigate','选择','Navigasi');
  if(openLbl)openLbl.textContent=tr('Open detail','查看详情','Buka butiran');
  if(waLbl)waLbl.textContent=tr('WhatsApp Danny','WhatsApp 联系','WhatsApp Danny');

  const quickChips=[
   {q:'300k',label:tr('Under RM 300k','30万以内','Bawah RM 300k'),val:'under 300k'},
   {q:'Alphard',label:tr('Alphard / 埃尔法','埃尔法 / MPV','Alphard / MPV'),val:'Alphard'},
   {q:'white',label:tr('White / 白 / Putih','白色现车','Warna Putih'),val:'white'},
   {q:'Hybrid',label:tr('Hybrid','混动车型','Hibrid'),val:'hybrid'}
  ];
  chipsHost.setAttribute('aria-label',tr('Quick search suggestions','快捷搜索建议','Cadangan carian pantas'));
  chipsHost.innerHTML=quickChips.map(c=>`<button type="button" class="spotlight-chip ${normalizeText(query)===normalizeText(c.val)?'is-active':''}" data-spot-chip="${esc(c.val)}">${esc(c.label)}</button>`).join('');

  const vehicles=state.getVehicles()||[];
  const {results,recommendations,budgetRm}=searchSpotlightVehicles(vehicles,query);
  const isZeroMatch=query.trim().length>0&&results.length===0;
  currentItems=isZeroMatch?recommendations:results;
  if(activeIndex>=currentItems.length)activeIndex=0;

  const renderRow=(v,idx)=>{
   const title=[v.year||v.manufactureYear,v.make||v.brand,v.model].filter(Boolean).join(' ');
   const color=v.exteriorColor||v.color||'';
   const mileage=v.mileageKm!=null?`${Number(v.mileageKm).toLocaleString('en-MY')} km`:'';
   const status=v.status==='sold'?'sold':v.status==='reserved'?'reserved':'available';
   const statusLabel=status==='sold'?tr('SOLD','已售','TERJUAL'):status==='reserved'?tr('BOOKED','已预订','DITEMPAH'):tr('AVAILABLE','可售','TERSEDIA');
   const rawPrice=v.priceRm??v.price;
   const priceText=rawPrice!=null&&rawPrice!==''?`RM ${Number(rawPrice).toLocaleString('en-MY')}`:tr('Enquire','欢迎垂询','Tanya');
   const src=v.coverImageUrl?displayPhoto(v.coverImageUrl,'card',base):'';
   const waHref=buildWaHref(v,query.trim());
   return `<div id="spotlightOption-${idx}" class="spotlight-item ${idx===activeIndex?'is-active':''}" role="option" aria-selected="${idx===activeIndex}" data-index="${idx}" data-vehicle-id="${esc(v.id)}">
    <div class="spotlight-thumb">${src?`<img src="${esc(src)}" alt="" loading="eager" decoding="async">`:`<span class="spotlight-thumb-empty">${icon('photo')}</span>`}</div>
    <div class="spotlight-item-main">
     <div class="spotlight-item-title"><strong>${esc(title)}</strong>${v.variant?`<span>${esc(v.variant)}</span>`:''}</div>
     <div class="spotlight-item-meta"><code>#${esc(v.stockId||v.id)}</code>${mileage?`<span>${esc(mileage)}</span>`:''}${color?`<span>${esc(color)}</span>`:''}<span class="spotlight-status is-${status}">${esc(statusLabel)}</span></div>
    </div>
    <div class="spotlight-item-price"><strong>${esc(priceText)}</strong></div>
    <div class="spotlight-item-actions">
     <a class="spotlight-wa-btn" href="${esc(waHref)}" target="_blank" rel="noopener" data-wa-vehicle="${esc(v.id)}" aria-label="${esc(tr('Ask Danny on WhatsApp','WhatsApp 询问 Danny','Tanya Danny di WhatsApp'))}" title="⌘↵ WhatsApp">${icon('wa')}</a>
    </div>
   </div>`;
  };

  if(isZeroMatch){
   const emptyTitle=budgetRm!=null
    ?tr(`No exact cars around RM ${budgetRm.toLocaleString('en-MY')}.`,`暂未找到约 RM ${budgetRm.toLocaleString('en-MY')} 的精确匹配车辆。`,`Tiada padanan tepat sekitar RM ${budgetRm.toLocaleString('en-MY')}.`)
    :tr(`No exact matches for “${query.trim()}”.`,`未找到与“${query.trim()}”完全匹配的车辆。`,`Tiada padanan tepat untuk “${query.trim()}”.`);
   const recHeading=budgetRm!=null
    ?tr('Closest available cars by budget in our showroom','展厅最接近您预算的现车推荐','Kereta tersedia paling hampir dengan bajet anda')
    :tr('Available cars you can inspect right now','目前可预约看车的精选现车','Kereta tersedia untuk dilihat sekarang');
   resultsHost.innerHTML=`<div class="spotlight-empty">
    <div class="spotlight-empty-copy">
     <strong>${esc(emptyTitle)}</strong>
     <p>${esc(recHeading)}</p>
    </div>
    <div class="spotlight-rec-list">${recommendations.map(renderRow).join('')}</div>
    <a class="button whatsapp-action spotlight-source-wa" href="${esc(buildSourcingWaHref(query.trim()))}" target="_blank" rel="noopener">${icon('wa')}<span>${esc(tr('Ask Danny for personal sourcing','让 Danny 为您专属寻车','Minta Danny carikan kereta'))}</span>${icon('arrow')}</a>
   </div>`;
   countEl.textContent=tr(`${recommendations.length} closest recommendations`,`${recommendations.length} 辆接近推荐`,`${recommendations.length} cadangan hampir`);
  }else if(!currentItems.length){
   resultsHost.innerHTML=`<div class="spotlight-empty"><div class="spotlight-empty-copy"><strong>${esc(tr('No showroom vehicles loaded yet.','暂未加载车辆库存。','Tiada stok dimuatkan lagi.'))}</strong></div></div>`;
   countEl.textContent='0';
  }else{
   resultsHost.innerHTML=currentItems.map(renderRow).join('');
   countEl.textContent=tr(`${currentItems.length} vehicles`,`共 ${currentItems.length} 辆`,`${currentItems.length} kereta`);
  }
  syncActiveOption(dialog);
 };

 function bindDialogEvents(dialog){
  const input=dialog.querySelector('#spotlightInput');
  dialog.addEventListener('click',e=>{
   if(e.target===dialog){dialog.close();return;}
   if(e.target.closest('[data-spotlight-close]')){dialog.close();return;}
   if(e.target.closest('[data-spotlight-clear]')){
    input.value='';activeIndex=0;renderResults();input.focus();return;
   }
   const chip=e.target.closest('[data-spot-chip]');
   if(chip){
    input.value=chip.dataset.spotChip||'';activeIndex=0;renderResults();input.focus();return;
   }
   if(e.target.closest('.spotlight-wa-btn')){return;}
   const row=e.target.closest('.spotlight-item');
   if(row){
    const idx=Number(row.dataset.index);
    const car=currentItems[idx];
    if(car)openItemDetail(car);
   }
  });

  input.addEventListener('input',()=>{
   activeIndex=0;
   renderResults();
  });

  dialog.addEventListener('keydown',e=>{
   if(e.key==='ArrowDown'){
    if(!currentItems.length)return;
    e.preventDefault();
    activeIndex=(activeIndex+1)%currentItems.length;
    syncActiveOption(dialog);
   }else if(e.key==='ArrowUp'){
    if(!currentItems.length)return;
    e.preventDefault();
    activeIndex=(activeIndex-1+currentItems.length)%currentItems.length;
    syncActiveOption(dialog);
   }else if(e.key==='Enter'){
    const car=currentItems[activeIndex];
    if(!car)return;
    e.preventDefault();
    if(e.metaKey||e.ctrlKey)openItemWhatsApp(car,input.value.trim());
    else openItemDetail(car);
   }
  });

  dialog.addEventListener('close',()=>{
   openerEl?.focus?.();
   openerEl=null;
  });
 }

 const open=(initialQuery='')=>{
  const dialog=getDialog();
  if(!dialog.open)openerEl=document.activeElement;
  const input=dialog.querySelector('#spotlightInput');
  if(typeof initialQuery==='string'&&initialQuery)input.value=initialQuery;
  activeIndex=0;
  renderResults();
  if(!dialog.open)dialog.showModal();
  input.focus();
  input.select?.();
 };

 const close=()=>{
  const dialog=document.getElementById('spotlightModal');
  if(dialog?.open)dialog.close();
 };

 document.addEventListener('click',e=>{
  const trigger=e.target instanceof Element?e.target.closest('[data-open-spotlight]'):null;
  if(!trigger)return;
  e.preventDefault();
  open(trigger.dataset.spotlightQuery||'');
 });

 document.addEventListener('keydown',e=>{
  const key=String(e.key||'').toLowerCase();
  const isCmdK=(e.metaKey||e.ctrlKey)&&key==='k';
  const target=e.target instanceof Element?e.target:null;
  const typing=Boolean(target&&target.closest('input,textarea,select,[contenteditable]'));
  const isSlash=e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!typing;
  if(isCmdK){
   e.preventDefault();
   const dialog=document.getElementById('spotlightModal');
   if(dialog?.open)close();
   else open();
   return;
  }
  if(isSlash){
   const openOtherModal=document.querySelector('dialog[open]:not(#spotlightModal)');
   if(openOtherModal)return;
   e.preventDefault();
   open();
  }
 });

 document.addEventListener('danny:language-change',()=>{
  const dialog=document.getElementById('spotlightModal');
  if(dialog?.open)renderResults();
 });

 return {
  open,
  close,
  renderResults,
  updateState(next){state=next;}
 };
}

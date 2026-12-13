import {applyPhotoFraming,photoFrameStyle} from './photo-framing.mjs';
import {displayPhoto,photoMeta} from './photo-sources.mjs';
import {buildEditorialAlbumPlan,classifyPhotoAspect} from './photo-layout.mjs';
import {photoUrl} from './browser-stock.mjs';
import {escapeHtml as esc,translator} from './vehicle-tools.mjs';

export function photoCategory(value='') {
 const text=String(value).toLowerCase();
 if(/engine|引擎|发动机/.test(text))return 'engine';
 if(/interior|seat|dashboard|climate|audio|olufsen|boot|trunk|内饰|座|车厢/.test(text))return 'interior';
 if(/exterior|wheel|tyre|外观|轮/.test(text))return 'exterior';
 return 'details';
}
export function wrapIndex(index,length){return length?((index%length)+length)%length:0;}
export function createGalleryPhotoCache(resolveSource,makeImage=()=>new Image(),{maxEntries=24}={}){
 const entries=new Map();
 const cap=Math.max(2,Number(maxEntries)||24);
 return {
  get size(){return entries.size;},
  load(path,priority='high'){
   if(entries.has(path)){
    const cached=entries.get(path);
    entries.delete(path);
    entries.set(path,cached);
    return cached;
   }
   if(entries.size>=cap){
    const oldest=entries.keys().next().value;
    if(oldest!==undefined)entries.delete(oldest);
   }
   const promise=(async()=>{
    const source=await resolveSource(path),image=makeImage();
    image.decoding='async';image.fetchPriority=priority;image.src=source;
    await image.decode();return source;
   })();
   entries.set(path,promise);
   promise.catch(()=>entries.delete(path));return promise;
  }
 };
}
function staticSrc(url,base=(typeof window!=='undefined'&&window.SITE_BASE)||'/',size='detail'){return displayPhoto(url,size,base);}

function resolvePhotoDimensions(photo,base,size='detail'){
 const meta=photo?.url?photoMeta(photo.url,base):null;
 const width=Number(photo?.width??photo?.naturalWidth??(size==='card'?meta?.cardWidth:meta?.detailWidth)??meta?.width)||1600;
 const height=Number(photo?.height??photo?.naturalHeight??(size==='card'?meta?.cardHeight:meta?.detailHeight)??meta?.height)||1000;
 return {width,height,aspect:classifyPhotoAspect(width,height)};
}

function stageFrameStyle(photo={},aspect='landscape'){
 const hasExplicitCrop=photo.cropX!=null||photo.cropY!=null||(Number(photo.cropZoom)>100)||photo.framing==='crop';
 if(photo.framing==='full'){
  return 'object-fit:contain;object-position:50% 50%;transform-origin:50% 50%;transform:scale(1);filter:none';
 }
 if(aspect==='portrait'&&!hasExplicitCrop){
  return 'object-fit:cover;object-position:50% 45%;transform-origin:50% 45%;transform:scale(1);filter:none';
 }
 return `${photoFrameStyle(photo)};filter:none`;
}

function categoryLabel(category,tr){
 const labels={exterior:tr('Exterior','外观','Luaran'),interior:tr('Interior','内饰','Dalaman'),engine:tr('Engine','引擎','Enjin'),details:tr('Details','细节','Butiran')};
 return labels[photoCategory(category)];
}

export function galleryBentoMarkup(photos,title,lang,base=(typeof window!=='undefined'&&window.SITE_BASE)||'/'){
 const tr=translator(lang);
 const plan=buildEditorialAlbumPlan(photos);
 if(!plan.slots.length)return '';
 return plan.slots.map(slot=>{
  const cardSrc=staticSrc(slot.photo.url,base,'card');
  const catLabel=categoryLabel(slot.photo.category,tr);
  return `<button type="button" class="gallery-bento-item" data-bento-index="${slot.index}" data-role="${esc(slot.role)}" data-span="${esc(slot.span)}" data-aspect="${esc(slot.aspect)}" style="aspect-ratio:${esc(slot.frameAspect)}" aria-label="${esc(title)} · ${esc(catLabel)} (${slot.index+1})"><img ${cardSrc?`src="${esc(cardSrc)}"`:''} data-source="${esc(slot.photo.url)}" width="${slot.width}" height="${slot.height}" data-aspect="${esc(slot.aspect)}" style="object-fit:${esc(slot.objectFit)};object-position:${esc(slot.objectPosition)};filter:none" alt="${esc(slot.photo.category||title)}" loading="lazy" decoding="async"><span class="gallery-bento-meta"><span class="gallery-bento-cat">${esc(catLabel)}</span><span class="gallery-bento-num">${slot.index+1}/${plan.count}</span></span></button>`;
 }).join('');
}

export function galleryMarkup(inputPhotos,title,lang,base=(typeof window!=='undefined'&&window.SITE_BASE)||'/'){
 const photos=(inputPhotos||[]).filter(m=>m&&m.url&&!/\.pdf(?:$|[?#])/i.test(String(m.url))&&!/^data:application\/pdf/i.test(String(m.url)));
 const tr=translator(lang),labels={all:tr('All photos','全部照片','Semua foto'),exterior:tr('Exterior','外观','Luaran'),interior:tr('Interior','内饰','Dalaman'),engine:tr('Engine','引擎','Enjin'),details:tr('Details','细节','Butiran')};
 if(!photos.length)return `<section class="vehicle-gallery" id="vehicleGallery"><div class="gallery-empty">${tr('Photos will be added soon.','照片待上传。','Foto akan ditambah.')}</div></section>`;
 const groups=[...new Set(photos.map(m=>photoCategory(m.category)))];
 const firstPhoto=photos[0]||{};
 const firstUrl=staticSrc(firstPhoto.url,base);
 const firstDims=resolvePhotoDimensions(firstPhoto,base,'detail');
 const plan=buildEditorialAlbumPlan(photos);
 const viewToggle=photos.length>1?`<div class="gallery-view-toggle" id="galleryViewToggle" role="group" aria-label="${tr('Gallery view','图库视图','Paparan galeri')}"><button type="button" class="gallery-view-btn is-active" data-gallery-view="stage" aria-pressed="true">${tr('Stage','大图浏览','Paparan Utama')}</button><button type="button" class="gallery-view-btn" data-gallery-view="bento" aria-pressed="false">${tr('Editorial Sheet','杂志拼图','Lembaran Editorial')}</button></div>`:'';
 return `<section class="vehicle-gallery" id="vehicleGallery" data-photo-count="${photos.length}" data-gallery-view="stage" data-aspect="${esc(firstDims.aspect)}" aria-label="${tr('Photo gallery','车辆图库','Galeri foto')}" tabindex="0"><div class="gallery-stage" data-aspect="${esc(firstDims.aspect)}"><button class="detail-main-photo" id="mainPhoto" aria-label="${tr('Enlarge photo','放大照片','Besarkan foto')}" ${photos.length?'':'disabled'}><img id="activePhoto" width="${firstDims.width}" height="${firstDims.height}" data-aspect="${esc(firstDims.aspect)}" style="aspect-ratio:${firstDims.width} / ${firstDims.height};${stageFrameStyle(firstPhoto,firstDims.aspect)}" ${firstUrl?`src="${esc(firstUrl)}"`:''} alt="${esc(title)}" fetchpriority="high" decoding="async"></button><div id="galleryImgErrorOverlay" hidden style="position:absolute;inset:0;z-index:8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:rgba(9,9,11,0.88);color:#fff;text-align:center;padding:16px;"><span style="font-size:13px;font-weight:600;">Photo couldn't load</span><button type="button" id="galleryImgRetryBtn" style="padding:8px 18px;border-radius:999px;border:none;background:#fff;color:#09090b;font-size:12px;font-weight:700;cursor:pointer;">Retry</button></div><button type="button" class="gallery-arrow gallery-prev" id="galleryPrevious" aria-label="${tr('Previous photo','上一张照片','Foto sebelumnya')}" ${photos.length<2?'disabled hidden':''}><svg class="gallery-arrow-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button type="button" class="gallery-arrow gallery-next" id="galleryNext" aria-label="${tr('Next photo','下一张照片','Foto seterusnya')}" ${photos.length<2?'disabled hidden':''}><svg class="gallery-arrow-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button><span class="gallery-enlarge" aria-hidden="true">↗ ${tr('tap to enlarge','点击放大','ketik untuk besarkan')}</span><span class="gallery-stage-counter" id="galleryStageCount" aria-hidden="true">1 / ${photos.length}</span></div><div class="gallery-bento" id="galleryBento" data-layout="${esc(plan.layout)}" data-count="${plan.count}" hidden>${photos.length>1?galleryBentoMarkup(photos,title,lang,base):''}</div><div class="gallery-caption"><span id="galleryCaption"></span><span class="gallery-caption-right">${viewToggle}<span id="galleryCount" role="status" aria-live="polite" aria-atomic="true"></span></span></div>${groups.length>1?`<div class="gallery-categories" aria-label="${tr('Photo categories','照片分类','Kategori foto')}">${['all',...groups].map(group=>`<button type="button" data-photo-category-filter="${group}" aria-pressed="${group==='all'}">${labels[group]} <span>${group==='all'?photos.length:photos.filter(m=>photoCategory(m.category)===group).length}</span></button>`).join('')}</div>`:''}<div class="detail-thumbs" id="galleryThumbnails" ${photos.length<2?'hidden':''}></div></section>`;
}

export function bindGallery(photos,title,lang,base,openPhoto){
 const stage=document.getElementById('vehicleGallery');if(!stage||!photos.length)return;
 const tr=translator(lang),dialog=document.getElementById('photoModal');
 let filtered=photos.map((_,i)=>i),position=0,displayedPosition=0,request=0,touch=null,swiped=false,viewMode='stage';
 const cache=createGalleryPhotoCache(path=>photoUrl(path,base));
 const current=()=>photos[filtered[position]];
 const stageBox=stage.querySelector('.gallery-stage');
 const bentoBox=document.getElementById('galleryBento');
 const activeImgEl=document.getElementById('activePhoto');
 const errOverlay=document.getElementById('galleryImgErrorOverlay');
 const retryBtn=document.getElementById('galleryImgRetryBtn');
 if(activeImgEl&&errOverlay&&retryBtn){
  errOverlay.setAttribute('role','alert');
  errOverlay.querySelector('span').textContent=tr('Photo unavailable','照片暂不可用','Foto tidak tersedia');
  retryBtn.textContent=tr('Retry','重试','Cuba lagi');
  activeImgEl.addEventListener('error',()=>{if(stage.dataset.photoLoading!=='true')errOverlay.hidden=false;});
  // The displayed image can still be the last good photo. Retry the selected one, not img.src.
  retryBtn.addEventListener('click',()=>select(position,true));
 }

 function resolveLazyImages(container){
  container?.querySelectorAll('img[data-source]').forEach(async img=>{
   if(img.getAttribute('src'))return;
   try{img.src=await photoUrl(staticSrc(img.dataset.source,base,'card'),base);}
   catch{img.alt=tr('Photo unavailable','照片暂不可用','Foto tidak tersedia');}
  });
 }

 function setViewMode(mode){
  viewMode=mode==='bento'&&filtered.length>1?'bento':'stage';
  stage.dataset.galleryView=viewMode;
  const isBento=viewMode==='bento';
  if(stageBox)stageBox.hidden=isBento;
  if(bentoBox)bentoBox.hidden=!isBento;
  if(isBento)resolveLazyImages(bentoBox);
  const strip=document.getElementById('galleryThumbnails');
  if(strip)strip.hidden=isBento||filtered.length<2;
  stage.querySelectorAll('[data-gallery-view]').forEach(btn=>{
   const active=btn.dataset.galleryView===viewMode;
   btn.setAttribute('aria-pressed',String(active));
   btn.classList.toggle('is-active',active);
  });
 }

 function renderBento(){
  if(!bentoBox)return;
  const filteredPhotos=filtered.map(index=>photos[index]);
  const plan=buildEditorialAlbumPlan(filteredPhotos);
  bentoBox.dataset.layout=plan.layout;
  bentoBox.dataset.count=String(plan.count);
  bentoBox.innerHTML=filteredPhotos.length>1?galleryBentoMarkup(filteredPhotos,title,lang,base):'';
  bentoBox.querySelectorAll('[data-bento-index]').forEach(btn=>{
   btn.onclick=()=>{
    const idx=Number(btn.dataset.bentoIndex);
    setViewMode('stage');
    select(idx);
   };
  });
  if(viewMode==='bento')resolveLazyImages(bentoBox);
 }

 function thumbs(){
  const strip=document.getElementById('galleryThumbnails');
  strip.hidden=viewMode==='bento'||filtered.length<2;
  strip.innerHTML=filtered.map((index,i)=>{
   const p=photos[index],s=staticSrc(p.url,base,'card'),dims=resolvePhotoDimensions(p,base,'card');
   return `<button type="button" data-photo="${i}" data-aspect="${esc(dims.aspect)}" aria-label="${tr('Photo','照片','Foto')} ${i+1}" aria-pressed="${i===position}"><img ${s?`src="${esc(s)}"`:''} data-source="${esc(p.url)}" width="${dims.width}" height="${dims.height}" data-aspect="${esc(dims.aspect)}" style="filter:none" alt="${esc(p.category||title)}" loading="lazy" decoding="async"></button>`;
  }).join('');
  stage.querySelectorAll('[data-photo]').forEach(button=>button.onclick=()=>{if(strip.dataset.dragMoved==='true')return;select(Number(button.dataset.photo));});
  resolveLazyImages(strip);
 }
 const thumbStrip=document.getElementById('galleryThumbnails');
 if(thumbStrip&&!thumbStrip.dataset.dragBound){
  thumbStrip.dataset.dragBound='true';
  let dragStartX=0,dragScrollLeft=0,isDragging=false;
  thumbStrip.addEventListener('pointerdown',e=>{
   if(e.pointerType==='mouse'&&e.button===0){
    isDragging=true;
    thumbStrip.dataset.dragMoved='false';
    dragStartX=e.clientX;
    dragScrollLeft=thumbStrip.scrollLeft;
   }
  });
  window.addEventListener('pointermove',e=>{
   if(!thumbStrip.isConnected){isDragging=false;return;}
   if(!isDragging)return;
   const dx=e.clientX-dragStartX;
   if(Math.abs(dx)>5){
    thumbStrip.dataset.dragMoved='true';
    thumbStrip.classList.add('is-dragging');
    thumbStrip.scrollLeft=dragScrollLeft-dx;
   }
  });
  window.addEventListener('pointerup',()=>{
   if(!isDragging)return;
   isDragging=false;
   thumbStrip.classList.remove('is-dragging');
   setTimeout(()=>{thumbStrip.dataset.dragMoved='false';},40);
  });
  thumbStrip.addEventListener('wheel',e=>{
   if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&thumbStrip.scrollWidth>thumbStrip.clientWidth){
    e.preventDefault();
    thumbStrip.scrollLeft+=e.deltaY;
   }
  },{passive:false});
 }
 function modalState(source){
  if(!dialog.open||dialog.dataset.gallery!=='true')return;
  document.getElementById('lightboxPhoto').src=source;document.getElementById('photoTitle').textContent=title;
  document.getElementById('lightboxCount').textContent=`${displayedPosition+1} / ${filtered.length}`;
  ['lightboxPrevious','lightboxNext'].forEach(id=>{const el=document.getElementById(id);el.disabled=filtered.length<2;el.hidden=filtered.length<2;});
 }
 async function select(index,retry=false){
  if(errOverlay)errOverlay.hidden=true;
  const token=++request;position=wrapIndex(index,filtered.length);const selectedPosition=position,photo=current();
  stage.querySelectorAll('[data-photo]').forEach(button=>{
   const active=Number(button.dataset.photo)===position;
   button.setAttribute('aria-pressed',String(active));
  });
  const strip=document.getElementById('galleryThumbnails'),activeBtn=strip?.querySelector('[data-photo="'+position+'"]');
  if(strip&&activeBtn&&strip.scrollWidth>strip.clientWidth){
   const targetLeft=activeBtn.offsetLeft-(strip.clientWidth/2)+(activeBtn.clientWidth/2);
   strip.scrollTo({left:Math.max(0,targetLeft),behavior:'smooth'});
  }
  ['galleryPrevious','galleryNext'].forEach(id=>{const el=document.getElementById(id);el.disabled=filtered.length<2;el.hidden=filtered.length<2;});
  if(!photo)return;
  const img=document.getElementById('activePhoto'),path=staticSrc(photo.url,base),preview=staticSrc(photo.url,base,'card');
  const detail=retry&&path&&!/^(?:data|blob):/.test(path)
   ?path.replace(/^[^#]*/,part=>part+(part.includes('?')?'&':'?')+'_retry='+Date.now()):path;
  const dims=resolvePhotoDimensions(photo,base,'detail');
  stage.dataset.aspect=dims.aspect;
  if(stageBox)stageBox.dataset.aspect=dims.aspect;
  img.dataset.aspect=dims.aspect;
  img.setAttribute('width',String(dims.width));
  img.setAttribute('height',String(dims.height));
  img.style.aspectRatio=`${dims.width} / ${dims.height}`;
  img.style.filter='none';
  stage.dataset.photoLoading='true';stage.setAttribute('aria-busy','true');
  document.getElementById('galleryCount').textContent=tr('Loading photo','正在加载照片','Memuatkan foto')+` ${selectedPosition+1} / ${filtered.length}`;
  let detailShown=false,previewShown=false;
  const commit=(source,full=false)=>{
   if(token!==request||!stage.isConnected||(!full&&detailShown))return;
   if(full)detailShown=true;previewShown=true;displayedPosition=selectedPosition;
   if(errOverlay)errOverlay.hidden=true;
   img.src=source;img.alt=title+' · '+(photo.category||tr('Photo','照片','Foto'));
   const actualAspect=img.naturalWidth&&img.naturalHeight?classifyPhotoAspect(img.naturalWidth,img.naturalHeight):dims.aspect;
   stage.dataset.aspect=actualAspect;
   if(stageBox)stageBox.dataset.aspect=actualAspect;
   img.dataset.aspect=actualAspect;
   if(img.naturalWidth&&img.naturalHeight){
    img.setAttribute('width',String(img.naturalWidth));
    img.setAttribute('height',String(img.naturalHeight));
    img.style.aspectRatio=`${img.naturalWidth} / ${img.naturalHeight}`;
   }
   const hasExplicitCrop=photo.cropX!=null||photo.cropY!=null||(Number(photo.cropZoom)>100)||photo.framing==='crop';
   if(photo.framing==='full'){
    applyPhotoFraming(img,{...photo,framing:'full'});
   }else if(actualAspect==='portrait'&&!hasExplicitCrop){
    applyPhotoFraming(img,{...photo,framing:'crop',cropX:50,cropY:45,cropZoom:100});
   }else{
    applyPhotoFraming(img,photo);
   }
   img.style.filter='none';
   stage.dataset.photoLoading='false';stage.setAttribute('aria-busy','false');
   const count=`${selectedPosition+1} / ${filtered.length}`;
   document.getElementById('galleryCount').textContent=count;
   document.getElementById('galleryStageCount').textContent=count;
   document.getElementById('galleryCaption').textContent=categoryLabel(photo.category,tr);
   modalState(source);
  };
  const thumbnail=stage.querySelector(`[data-photo="${selectedPosition}"] img`);
  if(img.complete&&img.naturalWidth&&img.getAttribute('src')===detail)commit(detail,true);
  else if(thumbnail?.complete&&thumbnail.naturalWidth)commit(thumbnail.currentSrc||thumbnail.src);
  else if(!retry&&preview!==detail)void cache.load(preview).then(source=>commit(source)).catch(()=>{});
  try{
   const source=await cache.load(detail);commit(source,true);
   if(token!==request||!stage.isConnected)return;
   const saveData=Boolean(typeof navigator!=='undefined'&&navigator.connection&&navigator.connection.saveData);
   if(!saveData&&filtered.length>1){
    const nextPhoto=photos[filtered[wrapIndex(selectedPosition+1,filtered.length)]];
    if(nextPhoto&&nextPhoto!==photo)void cache.load(staticSrc(nextPhoto.url,base),'low').catch(()=>{});
   }
  }catch{
   if(token!==request||!stage.isConnected||previewShown)return;
   stage.dataset.photoLoading='false';stage.setAttribute('aria-busy','false');
   if(errOverlay)errOverlay.hidden=false;
   if(dialog?.open&&dialog.dataset.gallery==='true')dialog.close();
   document.getElementById('galleryCaption').textContent=tr('Photo unavailable. Try another photo.','照片暂不可用，请试试其他照片。','Foto tidak tersedia. Cuba foto lain.');
  }
 }
 const move=step=>select(position+step);
 document.getElementById('galleryPrevious').onclick=()=>move(-1);document.getElementById('galleryNext').onclick=()=>move(1);
 stage.querySelectorAll('[data-gallery-view]').forEach(btn=>btn.onclick=()=>setViewMode(btn.dataset.galleryView));
 stage.querySelectorAll('[data-photo-category-filter]').forEach(button=>button.onclick=()=>{
  const category=button.dataset.photoCategoryFilter;filtered=photos.map((_,i)=>i).filter(i=>category==='all'||photoCategory(photos[i].category)===category);position=0;
  const viewToggleEl=document.getElementById('galleryViewToggle');
  if(viewToggleEl)viewToggleEl.hidden=filtered.length<2;
  if(filtered.length<2&&viewMode==='bento')setViewMode('stage');
  renderBento();thumbs();select(0);
  stage.querySelectorAll('[data-photo-category-filter]').forEach(node=>node.setAttribute('aria-pressed',String(node===button)));
 });
 document.getElementById('mainPhoto').onclick=()=>{if(swiped){swiped=false;return;}if(stage.dataset.photoLoading==='true'||errOverlay?.hidden===false)return;const photo=current();if(!photo)return;openPhoto(document.getElementById('activePhoto').src,title,{previous:()=>move(-1),next:()=>move(1),count:`${displayedPosition+1} / ${filtered.length}`,disabled:filtered.length<2});};
 const onKey=event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();move(event.key==='ArrowLeft'?-1:1);};
 stage.onkeydown=onKey;dialog.onkeydown=event=>{if(dialog.dataset.gallery==='true')onKey(event);};
 dialog.onclose=()=>{touch=null;swiped=false;};
 for(const target of [stage.querySelector('.gallery-stage'),dialog.querySelector('.lightbox-stage')]){
  if(!target)continue;
  target.addEventListener('touchstart',event=>{if(!event.touches?.length)return;touch={x:event.touches[0].clientX,y:event.touches[0].clientY};swiped=false;},{passive:true});
  target.addEventListener('touchend',event=>{if(!touch||!event.changedTouches?.length)return;const dx=event.changedTouches[0].clientX-touch.x,dy=event.changedTouches[0].clientY-touch.y;touch=null;if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy)*1.15){swiped=true;move(dx<0?1:-1);}},{passive:true});
  target.onpointerdown=event=>{if(event.pointerType==='touch'&&(!dialog.open||dialog.dataset.gallery==='true')){touch={x:event.clientX,y:event.clientY};swiped=false;}};
  target.onpointerup=event=>{if(!touch)return;const dx=event.clientX-touch.x,dy=event.clientY-touch.y;touch=null;if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy)*1.15){swiped=true;move(dx<0?1:-1);}};
  target.onpointercancel=()=>{touch=null;swiped=false;};
 }
 renderBento();thumbs();select(0);
}

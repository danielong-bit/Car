const clamp=value=>Math.max(0,Math.min(100,Number(value)||0));
const clampZoom=value=>Math.max(100,Math.min(200,Math.round(Number(value)||100)));

export function clampCropState(input={}){
 const framing=input.framing==='full'?'full':'crop';
 return {
  framing,
  cropX:Math.round(clamp(input.cropX??50)),
  cropY:Math.round(clamp(input.cropY??50)),
  cropZoom:clampZoom(input.cropZoom??100),
 };
}

// Local contrast-based crop suggestion. This never sends a photograph to an AI service.
export function suggestFrame({data,width,height},aspect=1.6){
 if(!width||!height||!data?.length)return {cropX:50,cropY:50};
 const horizontal=width/height>aspect,length=horizontal?width:height;
 const visible=Math.min(length,Math.round(horizontal?height*aspect:width/aspect));
 if(visible>=length)return {cropX:50,cropY:50};
 const energy=new Float64Array(length),grey=(x,y)=>{
  const i=(y*width+x)*4;return .2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
 };
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const edge=Math.abs(grey(x+1,y)-grey(x-1,y))+Math.abs(grey(x,y+1)-grey(x,y-1));
  const dx=(x/width-.5)/.28,dy=(y/height-.54)/.28;
  const centre=.1+.9*Math.exp(-.5*(dx*dx+dy*dy));
  energy[horizontal?x:y]+=edge*centre;
 }
 if(energy.reduce((a,b)=>a+b,0)<1)return {cropX:50,cropY:50};
 let best=-Infinity,bestStart=(length-visible)/2;
 for(let start=0;start<=length-visible;start++){
  let score=0;for(let i=start;i<start+visible;i++)score+=energy[i];
  score*=1-.25*Math.abs((start+visible/2)/length-.5)*2;
  if(score>best){best=score;bestStart=start;}
 }
 const value=Math.round(clamp(100*bestStart/(length-visible)));
 return horizontal?{cropX:value,cropY:50}:{cropX:50,cropY:value};
}

export async function suggestPhotoFrame(source){
 let image,close=()=>{};
 if(source instanceof Blob){image=await createImageBitmap(source,{imageOrientation:'from-image'});close=()=>image.close();}
 else{image=new Image();image.crossOrigin='anonymous';image.src=source;await image.decode();}
 try{
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
  const scale=Math.min(1,96/Math.max(width,height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0,canvas.width,canvas.height);
  return suggestFrame(context.getImageData(0,0,canvas.width,canvas.height));
 }finally{close();}
}

export function photoFrameStyle(photo={}){
 const full=photo.framing==='full';
 const position=full?'50% 50%':`${clamp(photo.cropX??50)}% ${clamp(photo.cropY??50)}%`;
 const zoom=full?1:clampZoom(photo.cropZoom)/100;
 return `object-fit:${full?'contain':'cover'};object-position:${position};transform-origin:${position};transform:scale(${zoom})`;
}
export function applyPhotoFraming(image,photo){
 if(!image)return;
 for(const rule of photoFrameStyle(photo).split(';')){
  const [property,value]=rule.split(':');
  image.style.setProperty(property,value);
 }
}

export function frameControlsMarkup(index,photo){
 return `<div class="photo-frame-tools"><button type="button" class="photo-adjust-crop-btn" data-open-crop-studio="${index}">Adjust framing</button><button type="button" data-auto-frame="${index}" ${photo.framing==='full'?'hidden':''}>Auto crop</button><details class="photo-position"><summary>Framing</summary><label class="photo-fit-choice"><span>How the photo appears</span><select data-photo-framing aria-label="Photo ${index+1} framing"><option value="full" ${photo.framing==='full'?'selected':''}>Show whole photo</option><option value="crop" ${photo.framing!=='full'?'selected':''}>Crop to fill</option></select></label><div data-manual-framing ${photo.framing==='full'?'hidden':''}>${[['cropX','Left / right'],['cropY','Up / down'],['cropZoom','Zoom (%)']].map(([axis,label])=>{const zoom=axis==='cropZoom',min=zoom?100:0,max=zoom?200:100,value=zoom?clampZoom(photo[axis]):clamp(photo[axis]??50);return `<label class="photo-position-field"><span>${label}</span><input type="range" min="${min}" max="${max}" step="1" value="${value}" data-crop="${index}" data-axis="${axis}" aria-label="Photo ${index+1} ${label}"><input type="number" min="${min}" max="${max}" step="1" value="${value}" data-crop-number="${index}" data-axis="${axis}" aria-label="Photo ${index+1} ${label} value"></label>`;}).join('')}<button type="button" data-reset-frame="${index}">Reset crop</button></div></details></div>`;
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/**
 * Opens an Apple Photos-style interactive drag-to-pan and zoom cropper dialog.
 * @param {object} photo
 * @param {string} srcUrl
 * @param {object} [options]
 */
export function openInteractiveCropper(photo={},srcUrl='',{onApply=()=>{},analyze=suggestPhotoFrame,title='Adjust framing',doc=typeof document!=='undefined'?document:null}={}){
 if(!doc)return null;
 doc.querySelectorAll('dialog.crop-studio-dialog').forEach(el=>el.remove());
 let state=clampCropState(photo);
 const dialog=doc.createElement('dialog');
 dialog.className='crop-studio-dialog';
 dialog.setAttribute('aria-labelledby','cropStudioTitle');
 const resolvedSrc=srcUrl||photo.url||'';
 dialog.innerHTML=`
  <header class="crop-studio-head">
   <div>
    <span class="crop-studio-eyebrow">SHOWROOM FRAMING STUDIO</span>
    <h2 id="cropStudioTitle">${esc(title)}</h2>
   </div>
   <button type="button" class="crop-studio-close" data-crop-cancel aria-label="Close framing studio">×</button>
  </header>
  <div class="crop-studio-body">
   <div class="crop-studio-main">
    <div class="crop-studio-stage" id="cropStudioStage" tabindex="0" aria-label="Drag to reposition photo, scroll to zoom">
     <img id="cropStudioImg" src="${esc(resolvedSrc)}" alt="${esc(title)}" draggable="false">
     <div class="crop-grid-overlay" aria-hidden="true">
      <span></span><span></span><span></span><span></span>
     </div>
     <span class="crop-stage-hint" aria-hidden="true">Drag to pan · Scroll to zoom</span>
    </div>
    <div class="crop-studio-presets" role="group" aria-label="Framing presets">
     <button type="button" class="crop-preset-btn" data-crop-preset="fit">100% Fit</button>
     <button type="button" class="crop-preset-btn" data-crop-preset="tight">122% Tight</button>
     <button type="button" class="crop-preset-btn" data-crop-preset="close">145% Close</button>
     <button type="button" class="crop-preset-btn" data-crop-preset="auto">Auto Focus</button>
     <button type="button" class="crop-preset-btn" data-crop-preset="full">Full Photo</button>
     <button type="button" class="crop-preset-btn" data-crop-preset="reset">Reset</button>
    </div>
    <label class="crop-zoom-control">
     <span>Zoom <strong id="cropZoomReadout">${state.framing==='full'?'Full':state.cropZoom+'%'}</strong></span>
     <input id="cropZoomSlider" type="range" min="100" max="200" step="1" value="${state.cropZoom}" aria-label="Crop zoom percentage">
    </label>
   </div>
   <aside class="crop-studio-sidebar" aria-label="Live showroom previews">
    <span class="crop-studio-eyebrow">LIVE SHOWROOM PREVIEWS</span>
    <div class="crop-studio-previews">
     <div class="crop-preview-box">
      <div class="crop-preview-frame crop-preview-card"><img src="${esc(resolvedSrc)}" alt="4:3 Card preview" draggable="false"></div>
      <small>4:3 Stock Card</small>
     </div>
     <div class="crop-preview-box">
      <div class="crop-preview-frame crop-preview-detail"><img src="${esc(resolvedSrc)}" alt="16:10 Detail preview" draggable="false"></div>
      <small>16:10 Detail Hero</small>
     </div>
    </div>
    <p class="crop-studio-coords" id="cropCoordsReadout"></p>
   </aside>
  </div>
  <footer class="crop-studio-foot">
   <button type="button" class="button quiet" data-crop-cancel>Cancel</button>
   <button type="button" class="button" data-crop-done>Done</button>
  </footer>`;

 const stage=dialog.querySelector('#cropStudioStage');
 const stageImg=dialog.querySelector('#cropStudioImg');
 const cardImg=dialog.querySelector('.crop-preview-card img');
 const detailImg=dialog.querySelector('.crop-preview-detail img');
 const zoomSlider=dialog.querySelector('#cropZoomSlider');
 const zoomReadout=dialog.querySelector('#cropZoomReadout');
 const coordsReadout=dialog.querySelector('#cropCoordsReadout');

 const syncView=()=>{
  state=clampCropState(state);
  applyPhotoFraming(stageImg,state);
  applyPhotoFraming(cardImg,state);
  applyPhotoFraming(detailImg,state);
  stage.dataset.framing=state.framing;
  zoomSlider.value=String(state.cropZoom);
  zoomReadout.textContent=state.framing==='full'?'Full':`${state.cropZoom}%`;
  coordsReadout.textContent=state.framing==='full'
   ?'Showing full uncropped photo'
   :`Focus ${state.cropX}% × ${state.cropY}% · Zoom ${state.cropZoom}%`;
  dialog.querySelectorAll('[data-crop-preset]').forEach(btn=>{
   const key=btn.dataset.cropPreset;
   const active=key==='full'
    ?state.framing==='full'
    :state.framing!=='full'&&((key==='fit'&&state.cropZoom===100)||(key==='tight'&&state.cropZoom===122)||(key==='close'&&state.cropZoom===145));
   btn.classList.toggle('is-active',active);
   btn.setAttribute('aria-pressed',String(active));
  });
 };

 const setState=patch=>{
  state=clampCropState({...state,...patch});
  syncView();
 };

 // Direct pointer/touch drag-to-pan clamped [0, 100] via requestAnimationFrame
 let dragging=false,startX=0,startY=0,originX=state.cropX,originY=state.cropY,raf=0,pendingMove=null;
 stage.addEventListener('pointerdown',e=>{
  if(e.button!==undefined&&e.button!==0&&e.pointerType==='mouse')return;
  e.preventDefault();
  if(state.framing==='full')state.framing='crop';
  dragging=true;
  startX=e.clientX;startY=e.clientY;
  originX=state.cropX;originY=state.cropY;
  stage.classList.add('is-dragging');
  stage.setPointerCapture?.(e.pointerId);
 });
 stage.addEventListener('pointermove',e=>{
  if(!dragging)return;
  pendingMove={x:e.clientX,y:e.clientY};
  if(raf)return;
  raf=requestAnimationFrame(()=>{
   raf=0;
   if(!pendingMove)return;
   const rect=stage.getBoundingClientRect();
   const scaleX=100/Math.max(120,(rect.width||360)*0.55);
   const scaleY=100/Math.max(90,(rect.height||225)*0.55);
   const dx=pendingMove.x-startX,dy=pendingMove.y-startY;
   setState({framing:'crop',cropX:originX-dx*scaleX,cropY:originY-dy*scaleY});
  });
 });
 const endDrag=()=>{
  if(!dragging)return;
  dragging=false;
  pendingMove=null;
  if(raf){cancelAnimationFrame(raf);raf=0;}
  stage.classList.remove('is-dragging');
 };
 stage.addEventListener('pointerup',endDrag);
 stage.addEventListener('pointercancel',endDrag);

 stage.addEventListener('wheel',e=>{
  e.preventDefault();
  const delta=e.deltaY<0?6:-6;
  setState({framing:'crop',cropZoom:state.cropZoom+delta});
 },{passive:false});

 zoomSlider.addEventListener('input',()=>{
  setState({framing:'crop',cropZoom:Number(zoomSlider.value)});
 });

 dialog.querySelectorAll('[data-crop-preset]').forEach(btn=>{
  btn.onclick=async()=>{
   const preset=btn.dataset.cropPreset;
   if(preset==='fit')setState({framing:'crop',cropZoom:100});
   else if(preset==='tight')setState({framing:'crop',cropZoom:122});
   else if(preset==='close')setState({framing:'crop',cropZoom:145});
   else if(preset==='full')setState({framing:'full'});
   else if(preset==='reset')setState({framing:'crop',cropX:50,cropY:50,cropZoom:100});
   else if(preset==='auto'){
    btn.disabled=true;btn.textContent='Focusing…';
    try{
     const frame=await analyze(resolvedSrc);
     setState({framing:'crop',cropX:frame.cropX,cropY:frame.cropY});
    }catch{}
    finally{btn.disabled=false;btn.textContent='Auto Focus';}
   }
  };
 });

 const prevOverflow=doc.body.style.overflow;
 const closeDialog=()=>{
  if(typeof dialog.close==='function'){
   if(dialog.open)dialog.close();
  }else{
   dialog.removeAttribute('open');
   doc.body.style.overflow=prevOverflow;
   dialog.remove();
  }
 };
 dialog.addEventListener('close',()=>{
  doc.body.style.overflow=prevOverflow;
  dialog.remove();
 });
 dialog.addEventListener('click',e=>{
  if(e.target===dialog)closeDialog();
 });
 dialog.querySelectorAll('[data-crop-cancel]').forEach(b=>b.onclick=closeDialog);
 dialog.querySelector('[data-crop-done]').onclick=()=>{
  const committed=clampCropState(state);
  Object.assign(photo,committed);
  closeDialog();
  onApply(photo);
 };

 syncView();
 doc.body.append(dialog);
 doc.body.style.overflow='hidden';
 if(typeof dialog.showModal==='function')dialog.showModal();
 else dialog.setAttribute('open','');
 return dialog;
}

export function bindPhotoFraming(tiles,photos,{analyze=suggestPhotoFrame,onChange=()=>{},source=photo=>photo.url,onError=()=>{},title='Adjust framing'}={}){
 const currentPhotos=typeof photos==='function'?photos:()=>photos;
 tiles.forEach((tile,index)=>{
  const image=tile.querySelector('img');
  const fit=tile.querySelector('[data-photo-framing]');
  const auto=tile.querySelector('[data-auto-frame]');
  const syncPhoto=()=>{
   const photo=currentPhotos()[index];
   const full=photo.framing==='full';
   fit.value=full?'full':'crop';
   tile.querySelector('[data-manual-framing]').hidden=full;
   auto.hidden=full;
   tile.querySelectorAll('[data-axis]').forEach(input=>{
    const axis=input.dataset.axis;
    input.value=axis==='cropZoom'?clampZoom(photo[axis]):clamp(photo[axis]??50);
   });
   applyPhotoFraming(image,photo);
  };
  fit.onchange=()=>{
   const photo=currentPhotos()[index];
   photo.framing=fit.value;
   syncPhoto();
   onChange(photo);
  };
  syncPhoto();
  const update=(axis,value)=>{
   const photo=currentPhotos()[index];
   photo[axis]=axis==='cropZoom'?clampZoom(value):clamp(value);applyPhotoFraming(image,photo);
   tile.querySelectorAll(`[data-axis="${axis}"]`).forEach(input=>input.value=photo[axis]);onChange(photo);
  };
  tile.querySelectorAll('[data-crop],[data-crop-number]').forEach(input=>{
   input.draggable=false;input.addEventListener('pointerdown',e=>e.stopPropagation());
   input.oninput=()=>update(input.dataset.axis,input.value);
  });
  tile.querySelector('[data-reset-frame]').onclick=()=>{update('cropX',50);update('cropY',50);update('cropZoom',100);};
  tile.querySelector('[data-auto-frame]').onclick=async event=>{
   const button=event.currentTarget;button.disabled=true;button.textContent='Framing…';
   try{const frame=await analyze(await source(currentPhotos()[index]));if(!tile.isConnected)return;update('cropX',frame.cropX);update('cropY',frame.cropY);}
   catch(error){onError(error);}
   finally{button.disabled=false;button.textContent='Auto crop';}
  };
  tile.querySelectorAll('[data-open-crop-studio]').forEach(btn=>{
   btn.onclick=async e=>{
    e.preventDefault();e.stopPropagation();
    const photo=currentPhotos()[index];
    if(!photo)return;
    let resolved=photo.url;
    try{resolved=await source(photo);}catch{}
    openInteractiveCropper(photo,resolved,{
     analyze,
     title:typeof title==='function'?title(photo,index):`${title} · Photo ${index+1}`,
     doc:tile.ownerDocument||document,
     onApply:updated=>{
      syncPhoto();
      onChange(updated);
     }
    });
   };
  });
 });
}

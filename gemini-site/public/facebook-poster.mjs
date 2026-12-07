import {estimate} from './inventory-domain.mjs';
import {choosePosterLayout,pickBestCoverPhoto} from './photo-layout.mjs';
import {displayPhoto,photoMeta} from './photo-sources.mjs';

const clean=value=>String(value??'').replace(/[\r\n]+/g,' ').trim();
const usable=value=>clean(value)&&!/\b(demo|not provided|to verify)\b/i.test(clean(value));

export const POSTER_FORMATS={
 '4:5':{id:'4:5',label:'4:5 Feed (1080×1350)',shortLabel:'4:5 Feed',width:1080,height:1350,targetFormat:'4:5'},
 '1:1':{id:'1:1',label:'1:1 Carousel (1080×1080)',shortLabel:'1:1 Square',width:1080,height:1080,targetFormat:'1:1'},
 '9:16':{id:'9:16',label:'9:16 Reels / Story (1080×1920)',shortLabel:'9:16 Story',width:1080,height:1920,targetFormat:'9:16'},
};

export const POSTER_THEMES={
 light:{
  id:'light',
  label:'Apple Gallery Light',
  bg:'#F6F5F1',
  surface:'#FFFFFF',
  surfaceAlt:'#EFEDE7',
  ink:'#111317',
  muted:'#5B616D',
  accent:'#087F5B',
  hairline:'rgba(17,19,23,0.11)',
  chipBg:'rgba(17,19,23,0.055)',
  ctaBg:'#111317',
  ctaInk:'#FFFFFF',
 },
 dark:{
  id:'dark',
  label:'Porsche Night Metallic',
  bg:'#0B0D11',
  surface:'#131720',
  surfaceAlt:'#1B202B',
  ink:'#F4F5F7',
  muted:'#A2AAB8',
  accent:'#C8A97E',
  hairline:'rgba(255,255,255,0.14)',
  chipBg:'rgba(255,255,255,0.08)',
  ctaBg:'#F4F5F7',
  ctaInk:'#0B0D11',
 },
};

function formatPhoneDisplay(rawPhone=''){
 const digits=clean(rawPhone).replace(/\D/g,'');
 if(!digits)return '';
 const m=digits.match(/^60(\d{2})(\d{3})(\d{4})$/);
 if(m)return `+60 ${m[1]}-${m[2]} ${m[3]}`;
 return '+'+digits;
}

/**
 * Builds a strictly zero-fabrication poster data payload from a vehicle record.
 * @param {object} vehicle
 * @param {object} [profile]
 * @param {object} [options]
 * @returns {object}
 */
export function buildPosterPayload(vehicle={},profile={},options={}){
 const v=vehicle||{};
 const format=POSTER_FORMATS[options.format]||POSTER_FORMATS['4:5'];
 const theme=POSTER_THEMES[options.theme]||POSTER_THEMES.light;
 const yearRaw=v.manufactureYear??v.year;
 const year=yearRaw!=null&&clean(yearRaw)!==''&&Number(yearRaw)>0?clean(yearRaw):'';
 const make=clean(v.make||v.brand||'');
 const model=clean(v.model||'');
 const variant=clean(v.variant||'');
 const title=[year,make,model,variant].filter(Boolean).join(' ')||'Danny Recon Select';
 const rawPrice=v.priceRm??v.price;
 const hasNumericPrice=rawPrice!=null&&clean(rawPrice)!==''&&Number.isFinite(Number(rawPrice))&&Number(rawPrice)>0;
 const priceText=v.status==='sold'
  ?'SOLD'
  :hasNumericPrice
   ?`RM ${Number(rawPrice).toLocaleString('en-MY')}`
   :'Enquire for Price';
 const includeMonthly=options.includeMonthly!==false;
 const monthly=includeMonthly&&hasNumericPrice&&v.status!=='sold'
  ?estimate({priceRm:Number(rawPrice)},options.finance||{})
  :null;
 const monthlyText=monthly!=null?`Est. RM ${monthly.toLocaleString('en-MY')}/mo`:'';
 const km=v.mileageKm;
 const kmText=km!=null&&clean(km)!==''&&Number.isFinite(Number(km))&&Number(km)>0
  ?`${Number(km).toLocaleString('en-MY')} km`
  :'';
 const colorText=usable(v.exteriorColor||v.color)?clean(v.exteriorColor||v.color):'';
 const grade=[clean(v.auctionGrade),clean(v.interiorGrade)].filter(Boolean).join('/');
 const gradeText=grade?(v.conditionExample?`Example Grade ${grade}`:`Grade ${grade}`):'';
 const transmissionText=usable(v.transmission)?clean(v.transmission):'';
 const facts=[kmText,gradeText,colorText,transmissionText].filter(Boolean).slice(0,4);
 const stockRef=clean(v.stockId)?`#${clean(v.stockId)}`:'';
 const locationText=usable(v.location||profile.location)?clean(v.location||profile.location):'';
 const sellerName=clean(profile.name||'Danny Ong');
 const sellerLine=[sellerName,locationText].filter(Boolean).join(' · ');
 const phoneDisplay=formatPhoneDisplay(profile.phone||'60125686528');
 const promo=clean(options.promoHeadline||'');
 const condRaw=clean(v.conditionType||'');
 const eyebrow=promo||(condRaw&&!/^recon(d)?$/i.test(condRaw)?condRaw.toUpperCase():'JAPAN RECOND SELECT');
 const status=v.status==='sold'?'SOLD':v.status==='reserved'?'BOOKED':v.status==='available'?'AVAILABLE':'DRAFT';
 const visibleGallery=Array.isArray(v.gallery)?v.gallery.filter(m=>m&&m.url&&m.visible!==false&&!m.video):[];
 const bestCover=pickBestCoverPhoto(visibleGallery);
 const photoUrl=clean(v.coverImageUrl||bestCover?.url||'');
 const meta=photoUrl?photoMeta(photoUrl,options.base||'/'):null;
 const width=Number(options.photoWidth||bestCover?.width||meta?.width||1600);
 const height=Number(options.photoHeight||bestCover?.height||meta?.height||1000);
 const layout=choosePosterLayout({
  width,
  height,
  targetFormat:format.targetFormat,
  hasClearSky:Boolean(options.hasClearSky),
  hasClearGround:Boolean(options.hasClearGround),
  carBounds:options.carBounds||null,
 });

 return {
  format,
  theme,
  eyebrow,
  title,
  status,
  priceText,
  monthlyText,
  facts,
  stockRef,
  sellerLine,
  phoneDisplay,
  photoUrl,
  photoDimensions:{width,height},
  layout,
 };
}

/**
 * Wraps poster text into up to maxLines lines within maxWidth using canvas measureText (or char fallback).
 * @param {CanvasRenderingContext2D|null} ctx
 * @param {string} text
 * @param {number} maxWidth
 * @param {number} [maxLines]
 * @returns {string[]}
 */
export function wrapPosterText(ctx,text,maxWidth,maxLines=2){
 const words=clean(text).split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 const measure=ctx&&typeof ctx.measureText==='function'
  ?(s=>ctx.measureText(s).width)
  :(s=>s.length*24);
 const lines=[];
 let current='';
 for(const word of words){
  const next=current?`${current} ${word}`:word;
  if(measure(next)<=maxWidth||!current){
   current=next;
  }else{
   lines.push(current);
   current=word;
   if(lines.length>=maxLines)break;
  }
 }
 if(current&&lines.length<maxLines)lines.push(current);
 if(lines.length===maxLines){
  const consumed=lines.join(' ').split(/\s+/).length;
  if(consumed<words.length){
   let last=lines[maxLines-1];
   while(last.length>3&&measure(last+'…')>maxWidth)last=last.slice(0,-1).trimEnd();
   lines[maxLines-1]=last+'…';
  }
 }
 return lines;
}

function roundedRectPath(ctx,x,y,w,h,r){
 const radius=Math.min(r,w/2,h/2);
 ctx.beginPath();
 ctx.moveTo(x+radius,y);
 ctx.arcTo(x+w,y,x+w,y+h,radius);
 ctx.arcTo(x+w,y+h,x,y+h,radius);
 ctx.arcTo(x,y+h,x,y,radius);
 ctx.arcTo(x,y,x+w,y,radius);
 ctx.closePath();
}

function drawImageSafely(ctx,img,dx,dy,dw,dh,preferContain=false){
 const iw=img.naturalWidth||img.width||dw;
 const ih=img.naturalHeight||img.height||dh;
 if(!iw||!ih)return;
 const srcRatio=iw/ih,dstRatio=dw/dh;
 ctx.save();
 if(preferContain){
  const scale=Math.min(dw/iw,dh/ih);
  const w=iw*scale,h=ih*scale;
  ctx.drawImage(img,dx+(dw-w)/2,dy+(dh-h)/2,w,h);
 }else{
  let sx=0,sy=0,sw=iw,sh=ih;
  if(srcRatio>dstRatio){
   sw=ih*dstRatio;
   sx=(iw-sw)/2;
  }else{
   sh=iw/dstRatio;
   sy=Math.max(0,(ih-sh)*0.52);
  }
  ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);
 }
 ctx.restore();
}

function loadPosterImage(url,base='/',ImageCtor=typeof Image!=='undefined'?Image:null){
 if(!url||!ImageCtor)return Promise.resolve(null);
 const candidates=[displayPhoto(url,'detail',base),url.startsWith('/assets/')&&base!=='/'?base+url.slice(1):url];
 const unique=[...new Set(candidates.filter(Boolean))];
 return new Promise(resolve=>{
  let idx=0;
  const tryNext=()=>{
   if(idx>=unique.length){resolve(null);return;}
   const src=unique[idx++];
   const img=new ImageCtor();
   if(/^https?:/i.test(src))img.crossOrigin='anonymous';
   img.onload=()=>resolve(img);
   img.onerror=tryNext;
   img.src=src;
  };
  tryNext();
 });
}

function drawStatusPill(ctx,x,y,status,theme){
 const isAvail=status==='AVAILABLE';
 const isBad=status==='SOLD'||status==='BOOKED';
 const fill=isAvail?'#087F5B':isBad?'#BD3138':theme.chipBg;
 const ink=isAvail||isBad?'#FFFFFF':theme.ink;
 ctx.save();
 ctx.font='700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
 const w=ctx.measureText(status).width+38;
 roundedRectPath(ctx,x-w,y,w,44,22);
 ctx.fillStyle=fill;
 ctx.fill();
 ctx.fillStyle=ink;
 ctx.textBaseline='middle';
 ctx.textAlign='center';
 ctx.fillText(status,x-w/2,y+22);
 ctx.restore();
}

function drawFactChips(ctx,facts,x,y,maxWidth,theme,maxY=Infinity){
 if(!facts.length)return 0;
 ctx.save();
 ctx.font='600 23px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
 let cx=x,cy=y;
 const rowHeight=44,gap=10;
 for(const fact of facts){
  const pillW=Math.min(maxWidth,ctx.measureText(fact).width+32);
  if(cx+pillW>x+maxWidth&&cx>x){
   if(cy+rowHeight+10+rowHeight>maxY)break;
   cx=x;
   cy+=rowHeight+10;
  }
  if(cy+rowHeight>maxY)break;
  roundedRectPath(ctx,cx,cy,pillW,rowHeight,14);
  ctx.fillStyle=theme.chipBg;
  ctx.fill();
  ctx.strokeStyle=theme.hairline;
  ctx.lineWidth=1.5;
  ctx.stroke();
  ctx.fillStyle=theme.ink;
  ctx.textBaseline='middle';
  ctx.textAlign='left';
  ctx.fillText(fact,cx+16,cy+rowHeight/2);
  cx+=pillW+gap;
 }
 ctx.restore();
 return cy-y+rowHeight;
}

/**
 * Renders a 1080px luxury Facebook Ad poster onto a Canvas element using choosePosterLayout().
 * Keeps 100% original car photography color and strictly zero-fabrication fields.
 * @param {HTMLCanvasElement} canvas
 * @param {object} vehicle
 * @param {object} [profile]
 * @param {object} [options]
 * @returns {Promise<{canvas:HTMLCanvasElement, payload:object, layout:object, format:object, theme:object}>}
 */
export async function renderAdPosterToCanvas(canvas,vehicle={},profile={},options={}){
 const payload=buildPosterPayload(vehicle,profile,options);
 const {format,theme,layout}=payload;
 if(!canvas)throw new Error('Canvas element is required.');
 canvas.width=format.width;
 canvas.height=format.height;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('2D canvas context unavailable.');

 const W=format.width,H=format.height,pad=64,innerW=W-pad*2;
 const img=options.imageElement||await loadPosterImage(payload.photoUrl,options.base||'/',options.Image);

 // 1. Background
 ctx.fillStyle=theme.bg;
 ctx.fillRect(0,0,W,H);

 const imgAspect=(img?.naturalWidth&&img?.naturalHeight)?(img.naturalWidth/img.naturalHeight):(payload.photoDimensions.width/payload.photoDimensions.height||1.6);
 const isPortraitPhoto=imgAspect<0.95;

 if(layout.mode==='full-bleed'&&img){
  // Draw photo edge-to-edge in 100% original color, only applying soft scrims in clear top/bottom zones
  drawImageSafely(ctx,img,0,0,W,H,false);
  if(layout.textZone==='top'||layout.textZone==='top-and-bottom'){
   const topGrad=ctx.createLinearGradient(0,0,0,H*0.38);
   topGrad.addColorStop(0,'rgba(11,13,17,0.84)');
   topGrad.addColorStop(1,'rgba(11,13,17,0)');
   ctx.fillStyle=topGrad;
   ctx.fillRect(0,0,W,H*0.38);
  }
  if(layout.textZone==='bottom'||layout.textZone==='top-and-bottom'){
   const botGrad=ctx.createLinearGradient(0,H*0.58,0,H);
   botGrad.addColorStop(0,'rgba(11,13,17,0)');
   botGrad.addColorStop(1,'rgba(11,13,17,0.90)');
   ctx.fillStyle=botGrad;
   ctx.fillRect(0,H*0.58,W,H*0.42);
  }
  const lightTextTheme=POSTER_THEMES.dark;
  ctx.fillStyle=lightTextTheme.muted;
  ctx.font='700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textBaseline='top';
  ctx.fillText(`DANNY RECON SELECT  ·  ${payload.eyebrow}`,pad,56);
  drawStatusPill(ctx,W-pad,48,payload.status,lightTextTheme);

  const titleY=layout.textZone==='bottom'?H-360:112;
  ctx.font='700 54px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const titleLines=wrapPosterText(ctx,payload.title,innerW,2);
  ctx.fillStyle=lightTextTheme.ink;
  titleLines.forEach((line,i)=>ctx.fillText(line,pad,titleY+i*64));

  const footerTop=H-210;
  ctx.font='800 52px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillStyle=lightTextTheme.ink;
  ctx.fillText(payload.priceText,pad,footerTop);
  if(payload.monthlyText){
   ctx.font='600 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
   ctx.fillStyle=lightTextTheme.accent;
   ctx.fillText(payload.monthlyText,pad,footerTop+64);
  }
  ctx.font='600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillStyle=lightTextTheme.muted;
  ctx.fillText([payload.sellerLine,payload.stockRef,payload.phoneDisplay].filter(Boolean).join('  ·  '),pad,H-88);
  return {canvas,payload,layout,format,theme};
 }

 // 2. Editorial Split mode (guarantees zero text overlap with car body)
 const isTall=H>=1800,isSquare=H===W;
 const headerY=isTall?74:54;
 ctx.textBaseline='top';
 ctx.textAlign='left';
 ctx.fillStyle=theme.ink;
 ctx.font=`800 ${isTall?28:26}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
 ctx.fillText('DANNY RECON SELECT',pad,headerY);

 ctx.fillStyle=theme.muted;
 ctx.font=`600 ${isTall?22:20}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
 ctx.fillText(payload.eyebrow,pad,headerY+(isTall?38:34));

 drawStatusPill(ctx,W-pad,headerY+4,payload.status,theme);

 // Photo stage rectangle
 const stageTop=headerY+(isTall?94:86);
 const footerReserve=isTall?780:isSquare?440:510;
 const maxStageH=H-stageTop-footerReserve;
 const naturalStageH=isTall
  ?Math.min(maxStageH,isPortraitPhoto?Math.round(H*0.48):Math.round(H*0.44))
  :isPortraitPhoto
   ?Math.min(maxStageH,innerW*0.90)
   :Math.min(maxStageH,Math.round(innerW/1.55));
 const stageH=Math.max(340,naturalStageH);
 const useContainInStage=isPortraitPhoto||(isTall&&imgAspect>=1.25);

 ctx.save();
 roundedRectPath(ctx,pad,stageTop,innerW,stageH,28);
 ctx.fillStyle=theme.surfaceAlt;
 ctx.fill();
 if(isTall&&useContainInStage&&!isPortraitPhoto){
  const spotlight=ctx.createRadialGradient(W/2,stageTop+stageH/2,40,W/2,stageTop+stageH/2,innerW*0.65);
  spotlight.addColorStop(0,theme.id==='dark'?'rgba(255,255,255,0.08)':'rgba(255,255,255,0.85)');
  spotlight.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=spotlight;
  ctx.fillRect(pad,stageTop,innerW,stageH);
 }
 ctx.clip();
 if(img){
  // 100% original car photo color; contain portrait shots & wide 9:16 shots so bumpers/roof are never clipped
  drawImageSafely(ctx,img,pad,stageTop,innerW,stageH,useContainInStage);
 }else{
  ctx.fillStyle=theme.muted;
  ctx.font='600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText('Add vehicle photograph in Workbench',W/2,stageTop+stageH/2);
 }
 if(isTall&&useContainInStage&&!isPortraitPhoto){
  ctx.fillStyle=theme.muted;
  ctx.font='600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign='left';
  ctx.textBaseline='top';
  if(payload.stockRef)ctx.fillText(payload.stockRef,pad+28,stageTop+24);
  ctx.textAlign='right';
  ctx.fillText('100% ORIGINAL GALLERY PHOTO',pad+innerW-28,stageTop+24);
  ctx.textAlign='left';
 }
 ctx.restore();

 ctx.save();
 roundedRectPath(ctx,pad,stageTop,innerW,stageH,28);
 ctx.strokeStyle=theme.hairline;
 ctx.lineWidth=2;
 ctx.stroke();
 ctx.restore();

 // Editorial Typography Block cleanly below photo stage
 let cursorY=stageTop+stageH+(isTall?50:32);
 ctx.textAlign='left';
 ctx.textBaseline='top';
 ctx.font=`700 ${isTall?58:isSquare?44:50}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
 const titleLines=wrapPosterText(ctx,payload.title,innerW,2);
 ctx.fillStyle=theme.ink;
 titleLines.forEach(line=>{
  ctx.fillText(line,pad,cursorY);
  cursorY+=isTall?68:isSquare?52:58;
 });

 cursorY+=isTall?18:12;
 ctx.font=`800 ${isTall?64:isSquare?46:54}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
 ctx.fillStyle=payload.status==='SOLD'?'#BD3138':theme.ink;
 ctx.fillText(payload.priceText,pad,cursorY);
 const priceW=ctx.measureText(payload.priceText).width;
 if(payload.monthlyText){
  if(isTall){
   cursorY+=74;
   ctx.font='600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
   ctx.fillStyle=theme.accent;
   ctx.fillText(payload.monthlyText,pad,cursorY);
   cursorY+=46;
  }else{
   ctx.font='600 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
   ctx.fillStyle=theme.accent;
   ctx.fillText(`  ·  ${payload.monthlyText}`,pad+priceW+4,cursorY+16);
   cursorY+=isSquare?64:74;
  }
 }else{
  cursorY+=isTall?84:isSquare?64:74;
 }

 // Bottom concierge bar & 9:16 assurance strip coordinates calculated first so chips never overlap
 const barY=H-(isTall?144:112);
 const assuranceReserve=isTall?170:28;
 const chipsH=drawFactChips(ctx,payload.facts,pad,cursorY,innerW,theme,barY-assuranceReserve);
 if(chipsH>0)cursorY+=chipsH+20;

 if(isTall){
  const stripH=124;
  const stripY=barY-stripH-28;
  ctx.save();
  roundedRectPath(ctx,pad,stripY,innerW,stripH,22);
  ctx.fillStyle=theme.surface;
  ctx.fill();
  ctx.strokeStyle=theme.hairline;
  ctx.lineWidth=1.5;
  ctx.stroke();

  const items=[
   ['Direct with Danny Ong','Shah Alam private showroom viewing'],
   ['Original Auction Sheet','Independent pre-purchase inspection welcome']
  ];
  items.forEach(([heading,sub],idx)=>{
   const rowY=stripY+24+idx*46;
   ctx.beginPath();
   ctx.arc(pad+30,rowY+12,5.5,0,Math.PI*2);
   ctx.fillStyle=theme.accent;
   ctx.fill();
   ctx.textAlign='left';
   ctx.textBaseline='top';
   ctx.fillStyle=theme.ink;
   ctx.font='700 23px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
   ctx.fillText(heading,pad+50,rowY);
   const headW=ctx.measureText(heading).width;
   ctx.fillStyle=theme.muted;
   ctx.font='500 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
   ctx.fillText(`  ·  ${sub}`,pad+50+headW,rowY+1);
  });
  ctx.restore();
 }

 // Bottom concierge bar
 ctx.strokeStyle=theme.hairline;
 ctx.lineWidth=1.5;
 ctx.beginPath();
 ctx.moveTo(pad,barY-20);
 ctx.lineTo(W-pad,barY-20);
 ctx.stroke();

 ctx.textBaseline='top';
 ctx.fillStyle=theme.ink;
 ctx.font='700 25px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
 ctx.fillText(payload.sellerLine||'Danny Ong',pad,barY);

 ctx.fillStyle=theme.muted;
 ctx.font='500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
 ctx.fillText([payload.phoneDisplay,payload.stockRef].filter(Boolean).join('  ·  '),pad,barY+34);

 // CTA pill right-aligned
 const ctaLabel='WhatsApp Danny ↗';
 ctx.font='700 23px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
 const ctaW=ctx.measureText(ctaLabel).width+48;
 roundedRectPath(ctx,W-pad-ctaW,barY+4,ctaW,54,27);
 ctx.fillStyle=theme.ctaBg;
 ctx.fill();
 ctx.fillStyle=theme.ctaInk;
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillText(ctaLabel,W-pad-ctaW/2,barY+31);

 return {canvas,payload,layout,format,theme};
}

export function downloadPosterPng(canvas,filename='danny-recon-poster.png',doc=typeof document!=='undefined'?document:null){
 if(!canvas||!doc)return false;
 const safeName=String(filename||'danny-recon-poster.png').replace(/[^a-zA-Z0-9._-]+/g,'-');
 const triggerDownload=href=>{
  const a=doc.createElement('a');
  a.href=href;
  a.download=safeName;
  doc.body.append(a);
  a.click();
  a.remove();
 };
 if(typeof canvas.toBlob==='function'){
  canvas.toBlob(blob=>{
   if(!blob){triggerDownload(canvas.toDataURL('image/png'));return;}
   const url=URL.createObjectURL(blob);
   triggerDownload(url);
   setTimeout(()=>URL.revokeObjectURL(url),4000);
  },'image/png');
  return true;
 }
 triggerDownload(canvas.toDataURL('image/png'));
 return true;
}

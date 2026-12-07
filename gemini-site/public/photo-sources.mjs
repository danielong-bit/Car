import {optimizedPhotos,optimizedPhotoMeta} from './optimized-photos.mjs';

function canonicalAssetKey(path,base='/'){
 const value=String(path||'');
 let key=value;
 if(/^https?:/.test(value)){
  try{const url=new URL(value);if(url.hostname!=='danny.stocklist.workers.dev')return {external:true,value,key:''};key=url.pathname;}catch{return {external:true,value,key:''};}
 }
 if(base&&base!=='/'&&key.startsWith(base))key='/'+key.slice(base.length);
 if(key.startsWith('assets/'))key='/'+key;
 const idx=key.indexOf('/assets/');
 if(idx>0)key=key.slice(idx);
 return {external:false,value,key};
}

// Uploaded originals remain available for downloads. Known public photos have
// smaller, immutable display copies; later uploads are compressed on upload.
export function displayPhoto(path,size='card',base='/'){
 const {external,value,key}=canonicalAssetKey(path,base);
 if(external)return value;
 const variant=optimizedPhotos[key]?.[size];
 const source=variant||value;
 if(base!=='/'&&source.startsWith(base))return source;
 return source.startsWith('/assets/')?base+source.slice(1):source;
}

export function photoMeta(path,base='/'){
 const {external,key}=canonicalAssetKey(path,base);
 if(external||!key)return null;
 return optimizedPhotoMeta[key]||null;
}

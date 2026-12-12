/* Additional public STAC catalogs. NASA HLS is a harmonized reprocessing of Sentinel/Landsat. */
(() => {
 'use strict';
 const core=globalThis.SatelliteCore;if(!core)return;
 const sentinelSearch=core.search,sentinelLoad=core.load,sentinelVisual=core.loadVisual;
 const PC='https://planetarycomputer.microsoft.com/api/stac/v1';
 const SOURCES={sentinel:{name:'Sentinel-2',resolution:10,api:core.API,collection:core.COLLECTION},landsat:{name:'Landsat 8/9',resolution:30,api:PC,collection:'landsat-c2-l2'},nasa:{name:'NASA HLS',resolution:30,api:PC,collection:'hls2-s30,hls2-l30'}};
 const config=item=>SOURCES[item._geoSource||'sentinel'];
 const assets=item=>{const type=item._geoSource;if(type==='landsat')return {red:'red',nir:'nir08',qa:'qa_pixel',green:'green',blue:'blue'};if(type==='nasa'){const l30=item.collection==='hls2-l30';return {red:'B04',nir:l30?'B05':'B8A',qa:'Fmask',green:'B03',blue:'B02'};}return {red:'red',nir:'nir',qa:'scl',visual:'visual'};};
 const itemUrl=item=>`${config(item).api}/collections/${encodeURIComponent(item.collection||config(item).collection)}/items/${encodeURIComponent(item.id)}`;
 const resolution=item=>config(item).resolution;
 const label=item=>config(item).name+(item._geoSource==='nasa'?` · ${item.collection==='hls2-l30'?'L30':'S30'}`:'');
 const tokenCache=new Map(),tokenPending=new Map();
 async function signed(href,collection,signal){const u=new URL(href);if(u.protocol!=='https:'||!u.hostname.endsWith('.blob.core.windows.net'))throw Error('Неподдерживаемый адрес файла снимка.');let cached=tokenCache.get(collection);if(!cached||cached.expiry<Date.now()+60000){let pending=tokenPending.get(collection);if(!pending){pending=(async()=>{const r=await fetch(`https://planetarycomputer.microsoft.com/api/sas/v1/token/${encodeURIComponent(collection)}`,{signal});if(!r.ok)throw Error(`Не удалось открыть хранилище снимка (${r.status}).`);const data=await r.json();if(!data.token||!data['msft:expiry'])throw Error('Каталог не выдал временный доступ к файлу.');const next={token:data.token.replace(/^\?/,''),expiry:Date.parse(data['msft:expiry'])};tokenCache.set(collection,next);return next;})();tokenPending.set(collection,pending);}try{cached=await pending;}finally{if(tokenPending.get(collection)===pending)tokenPending.delete(collection);}}return `${u.href}${u.search?'&':'?'}${cached.token}`;}
 async function searchPC(geometry,start,end,cloud,source,signal){const collections=source==='nasa'?'hls2-s30,hls2-l30':'landsat-c2-l2',query=new URLSearchParams({collections,bbox:core.bounds(geometry.coordinates[0]).join(','),datetime:`${start}T00:00:00Z/${end}T23:59:59Z`,limit:'100',sortby:'-properties.datetime'});const r=await fetch(`${PC}/search?${query}`,{signal});if(!r.ok)throw Error(`Каталог ${SOURCES[source].name} не ответил (${r.status}).`);const data=await r.json(),seen=new Set();return {truncated:!!data.links?.some(l=>l.rel==='next'),items:(data.features||[]).filter(f=>{const a=assets({...f,_geoSource:source}),cc=f.properties?.['eo:cloud_cover'];if(seen.has(f.id)||!f.assets?.[a.red]||!f.assets?.[a.nir]||!f.assets?.[a.qa]||cc!=null&&cc>cloud)return false;seen.add(f.id);return true;}).map(f=>({...f,_geoSource:source}))};}
 core.search=async function(geometry,start,end,cloud,signal,source='sentinel'){
  core.validate(geometry);if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end||Date.parse(end)-Date.parse(start)>366*86400000||end>new Date().toISOString().slice(0,10))throw Error('Укажите период до года без будущих дат.');
  const targets=source==='auto'?['sentinel','landsat','nasa']:[source];if(targets.some(s=>!SOURCES[s]))throw Error('Неизвестный источник снимков.');
  const found=await Promise.allSettled(targets.map(s=>s==='sentinel'?sentinelSearch(geometry,start,end,cloud,signal).then(x=>({...x,items:x.items.map(f=>({...f,_geoSource:s}))})):searchPC(geometry,start,end,cloud,s,signal)));
  signal?.throwIfAborted();const errors=found.filter(x=>x.status==='rejected').map(x=>x.reason?.message||String(x.reason));const good=found.filter(x=>x.status==='fulfilled').map(x=>x.value);if(!good.length)throw Error(errors.join(' · '));
  return {items:good.flatMap(x=>x.items).sort((a,b)=>b.properties.datetime.localeCompare(a.properties.datetime)),truncated:good.some(x=>x.truncated),errors};
 };
 function qaClear(source,value){if(!Number.isFinite(value)||value===255)return false;if(source==='landsat')return !(value&((1<<0)|(1<<1)|(1<<2)|(1<<3)|(1<<4)|(1<<5)|(1<<7)));return !(value&((1<<0)|(1<<1)|(1<<2)|(1<<3)|(1<<4)|(1<<5)));}
 async function raster(item,key,box,signal){const asset=item.assets[key];if(!asset?.href)throw Error(`В снимке нет канала ${key}.`);const href=await signed(asset.href,item.collection,signal),tiff=await GeoTIFF.fromUrl(href,{allowFullFile:false,blockSize:65536,cacheSize:40},signal),image=await tiff.getImage(),origin=image.getOrigin(),res=image.getResolution(),step=res[0];if(!(step>0)||Math.abs(res[1]+step)>.001)throw Error('Неподдерживаемая сетка снимка.');const window=[Math.max(0,Math.floor((box[0]-origin[0])/step)-1),Math.max(0,Math.floor((origin[1]-box[3])/step)-1),Math.min(image.getWidth(),Math.ceil((box[2]-origin[0])/step)+1),Math.min(image.getHeight(),Math.ceil((origin[1]-box[1])/step)+1)];if(window[0]>=window[2]||window[1]>=window[3])throw Error('Снимок не покрывает выбранное поле.');if((window[2]-window[0])*(window[3]-window[1])>1500000)throw Error('Поле слишком большое для браузерного расчёта.');const data=(await image.readRasters({window,samples:[0],signal}))[0];return {data,width:window[2]-window[0],height:window[3]-window[1],origin:[origin[0]+window[0]*step,origin[1]-window[1]*step],step,meta:asset['raster:bands']?.[0]||{}};}
 const index=(r,x,y)=>{const px=Math.floor((x-r.origin[0])/r.step),py=Math.floor((r.origin[1]-y)/r.step);return px>=0&&py>=0&&px<r.width&&py<r.height?py*r.width+px:-1;};
 core.load=async function(item,geometry,deps,signal,onProgress=()=>{}){if(!item._geoSource||item._geoSource==='sentinel')return sentinelLoad(item,geometry,deps,signal,onProgress);const epsg=item.properties['proj:epsg']||Number(String(item.properties['proj:code']||'').replace('EPSG:','')),projection=core.crs(epsg),ring=core.validate(geometry).coordinates[0].map(p=>deps.proj4('EPSG:4326',projection,p)),box=core.bounds(ring),a=assets(item),names=[a.red,a.nir,a.qa];let count=0;const [red,nir,qa]=await Promise.all(names.map(async n=>{const r=await raster(item,n,box,signal);onProgress(`Загружено каналов: ${++count} из 3`);return r;}));signal?.throwIfAborted();const values=new Float32Array(red.data.length).fill(NaN),mask=new Uint8Array(values.length);let rejected=0;const fallback=item._geoSource==='landsat'?{scale:.0000275,offset:-.2,nodata:0}:{scale:.0001,offset:0,nodata:-9999};for(let i=0;i<values.length;i++){const x=red.origin[0]+(i%red.width+.5)*red.step,y=red.origin[1]-(Math.floor(i/red.width)+.5)*red.step;if(!core.inside([x,y],ring))continue;mask[i]=1;const ni=index(nir,x,y),qi=index(qa,x,y);if(ni<0||qi<0||!qaClear(item._geoSource,qa.data[qi])){rejected++;continue;}const value=core.ndvi(red.data[i],nir.data[ni],{...fallback,...red.meta},{...fallback,...nir.meta});if(Number.isFinite(value))values[i]=value;else rejected++;}const expected=Math.abs(ring.reduce((sum,p,i)=>i?sum+ring[i-1][0]*p[1]-p[0]*ring[i-1][1]:sum,0))/2/(red.step*red.step),stats=core.summarize(values,mask);stats.expected=expected;stats.inTileCoverage=expected?Math.min(1,stats.total/expected):0;stats.fieldCoverage=expected?Math.min(1,stats.valid/expected):0;return {item,geometry,epsg,origin:red.origin,step:red.step,width:red.width,height:red.height,values,mask,stats,rejected,calibration:{red:red.meta,nir:nir.meta},computedAt:new Date().toISOString()};};
 core.loadVisual=async function(item,result,deps,signal){if(!item._geoSource||item._geoSource==='sentinel')return sentinelVisual(item,result,deps,signal);const a=assets(item),ring=result.geometry.coordinates[0].map(p=>globalThis.proj4('EPSG:4326',core.crs(result.epsg),p)),box=core.bounds(ring),[r,g,b]=await Promise.all([a.red,a.green,a.blue].map(key=>raster(item,key,box,signal)));const pixels=r.width*r.height,bands=[new Uint8Array(pixels),new Uint8Array(pixels),new Uint8Array(pixels)],fallback=item._geoSource==='landsat'?{scale:.0000275,offset:-.2}:{scale:.0001,offset:0};for(let i=0;i<pixels;i++){const x=r.origin[0]+(i%r.width+.5)*r.step,y=r.origin[1]-(Math.floor(i/r.width)+.5)*r.step;[r,g,b].forEach((band,j)=>{const ix=index(band,x,y),v=ix<0?0:band.data[ix]*((band.meta.scale??fallback.scale))+(band.meta.offset??fallback.offset);bands[j][i]=Math.max(0,Math.min(255,Math.round(v*255/.35)));});}return {bands,width:r.width,height:r.height,origin:r.origin,stepX:r.step,stepY:r.step};};
 // Keep the band keys, physical descriptions and per-product QA together.
 const originalIndex=core.loadIndex;
 function bandPlan(item,kind){
   if(!item||!['NDMI','NDRE','SAVI'].includes(kind))return null;
   const type=item._geoSource||'sentinel',s30=type==='nasa'&&item.collection==='hls2-s30';
   const l30=type==='nasa'&&item.collection==='hls2-l30',isLandsat=type==='landsat';
   if(type!=='sentinel'&&!isLandsat&&!s30&&!l30)return null;
   const group=type==='sentinel'?'sentinel':s30?'s30':l30?'l30':'landsat';
   const pairs={
     sentinel:{NDMI:['nir08','swir16','B8A и B11',20],NDRE:['nir08','rededge1','B8A и B05',20],SAVI:['nir','red','B08 и B04',10]},
     landsat:{NDMI:['nir08','swir16','B05 и B06',30],SAVI:['nir08','red','B05 и B04',30]},
     l30:{NDMI:['B05','B06','B05 и B06',30],SAVI:['B05','B04','B05 и B04',30]},
     s30:{NDMI:['B8A','B11','B8A и B11',30],NDRE:['B8A','B05','B8A и B05',30],SAVI:['B8A','B04','B8A и B04',30]}
   };
   const pair=pairs[group][kind];if(!pair)return null;
   const [a,b,bands,step]=pair,qa=assets(item).qa;
   if(![a,b,qa].every(k=>item.assets?.[k]?.href))return null;
   return {kind,a,b,qa,bands,step};
 }
 async function loadIndex(item,geometry,deps,signal,onProgress=()=>{},request={}){
   const plan=bandPlan(item,request.kind);
   if(!plan)throw Error('Для этого индекса у снимка нет нужных каналов.');
   if(!item._geoSource||item._geoSource==='sentinel')return originalIndex(item,geometry,deps,signal,onProgress,plan);
   const epsg=item.properties['proj:epsg']||Number(String(item.properties['proj:code']||'').replace('EPSG:',''));
   const projection=core.crs(epsg);
   const ring=core.validate(geometry).coordinates[0].map(p=>deps.proj4('EPSG:4326',projection,p));
   const box=core.bounds(ring),ls=item._geoSource==='landsat';
   let completed=0;
   const [nir,other,qa]=await Promise.all([plan.a,plan.b,plan.qa].map(async name=>{
     const r=await raster(item,name,box,signal);
     onProgress(`Загружено каналов · ${++completed} из 3`);return r;
   }));
   signal?.throwIfAborted();
   if([nir,other,qa].some(r=>Math.abs(r.step-plan.step)>.001))throw Error('Неподходящий шаг сетки снимка.');
   const reflect=(r,i)=>{
     const v=r.data[i],m=r.meta;
     if(!Number.isFinite(v)||v===(m.nodata??(ls?0:-9999))||(ls?v===0||v===65535:v===-9999||v===12000))return NaN;
     return v*(m.scale??(ls ? .0000275 : .0001))+(m.offset??(ls ? -.2 : 0));
   };
   const {origin,width,height,step}=nir;
   const values=new Float32Array(width*height).fill(NaN),mask=new Uint8Array(values.length);
   for(let i=0;i<values.length;i++){
     const x=origin[0]+(i%width+.5)*step,y=origin[1]-(Math.floor(i/width)+.5)*step;
     if(!core.inside([x,y],ring))continue;
     mask[i]=1;
     const bi=index(other,x,y),qi=index(qa,x,y);
     if(bi<0||qi<0||!qaClear(item._geoSource,qa.data[qi]))continue;
     values[i]=FarmCore.index(plan.kind,reflect(nir,i),reflect(other,bi));
   }
   const stats=core.summarize(values,mask);
   const expected=Math.abs(ring.reduce((sum,p,i)=>i?sum+ring[i-1][0]*p[1]-p[0]*ring[i-1][1]:sum,0))/2/(step*step);
   stats.expected=expected;
   stats.inTileCoverage=expected?Math.min(1,stats.total/expected):0;
   stats.fieldCoverage=expected?Math.min(1,stats.valid/expected):0;
   return {item,geometry,epsg,origin,step,width,height,values,mask,stats,kind:plan.kind,rejected:stats.total-stats.valid,
     calibration:{[plan.a]:nir.meta,[plan.b]:other.meta},computedAt:new Date().toISOString()};
 }
 Object.assign(core,{SOURCES,label,itemUrl,resolution,bandPlan,loadIndex});
})();

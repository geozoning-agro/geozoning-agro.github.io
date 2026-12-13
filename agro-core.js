'use strict';
const AgroCore=(()=>{
 const avg=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
 const norm=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
 const finite=Number.isFinite;
 const year=d=>+String(d).slice(0,4);
 const distance=(a,b)=>{const rad=Math.PI/180,dx=(a[0]-b[0])*Math.cos((a[1]+b[1])*rad/2);return Math.hypot(dx,a[1]-b[1])*111195};
 // Fixed WGS84 bin edges for all years. The projection is local to each source raster.
 function grid(geometry,C,pixel=20,limit=110){
   const ring=geometry.coordinates[0],box=C.bounds(ring),[w,s,e,n]=box;
   const width=distance([w,(s+n)/2],[e,(s+n)/2]),height=(n-s)*111195;
   const step=Math.max(pixel,Math.max(width,height)/limit);
   const nx=Math.max(1,Math.round(width/step)),ny=Math.max(1,Math.round(height/step));
   const dx=(e-w)/nx,dy=(n-s)/ny,points=[],mask=[];
   for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
     const xy=[w+(i+.5)*dx,n-(j+.5)*dy];points.push(xy);mask.push(C.inside(xy,ring));
   }
   return {nx,ny,box,dx,dy,mx:width/nx,my:height/ny,points,mask};
 }
 function bin(g,r,C,proj){
   const project=proj(C.crs(r.epsg),'EPSG:4326'),sum=new Float64Array(g.mask.length),count=new Uint32Array(sum.length);
   for(let i=0;i<r.values.length;i++){
     const v=r.values[i];if(!finite(v)||!r.mask[i])continue;
     const [lng,lat]=project.forward([r.origin[0]+(i%r.width+.5)*r.step,r.origin[1]-(Math.floor(i/r.width)+.5)*r.step]);
     const x=Math.floor((lng-g.box[0])/g.dx),y=Math.floor((g.box[3]-lat)/g.dy),p=x+y*g.nx;
     if(x>=0&&x<g.nx&&y>=0&&y<g.ny&&g.mask[p]){sum[p]+=v;count[p]++}
   }
   const minCount=Math.max(1,Math.floor(g.mx*g.my/(r.step*r.step)*.5));
   return Array.from(sum,(v,i)=>count[i]>=minCount?Math.round(v/count[i]*1000):null);
 }
 function stability(g,frames,threshold=.07){
   const n=g.mask.length;
   const layers=[...new Map(frames.filter(x=>x.coverage>=.7&&finite(x.mean)&&x.grid?.length===n).map(x=>[year(x.date),x])).values()];
   const counts=[0,0,0,0,0,0];
   const cells=g.mask.map((yes,i)=>{
     if(!yes)return null;
     const a=layers.filter(x=>finite(x.grid[i])).map(x=>x.grid[i]/1000-x.mean);
     const low=a.filter(x=>x<=-threshold).length,high=a.filter(x=>x>=threshold).length,k=a.length;
     const code=k<3?0:low/k>=.75?1:low>=2?2:high/k>=.75?4:low+high?3:5;
     counts[code]++;return {code,low,high,k,diff:avg(a)};
   });
   return {cells,counts,total:counts.reduce((s,v)=>s+v,0),years:layers.length};
 }
 function forecast(records,crop,target){
   const matching=records.filter(r=>norm(crop)&&norm(r.crop)===norm(crop)&&r.year<target&&finite(r.rate)&&r.rate>=0&&r.verified===true);
   const rows=[...new Map(matching.map(r=>[r.year,r])).values()].sort((a,b)=>a.year-b.year);
   const rates=rows.map(r=>r.rate),n=rates.length;
   if(n<3)return {n,rows};
   // Walk forward with no leakage from the test season.
   const estimate=a=>avg(a.slice(-5));
   const errors=rates.slice(2).map((v,i)=>Math.abs(v-estimate(rates.slice(0,i+2))));
   return {n,rows,rate:estimate(rates),mae:avg(errors),tests:errors.length,low:Math.min(...rates.slice(-5)),high:Math.max(...rates.slice(-5))};
 }
 function gradient(n,s,w,e,dx,dy){
   if(![n,s,w,e,dx,dy].every(finite)||dx<=0||dy<=0)return null;
   return 100*Math.hypot((e-w)/(2*dx),(n-s)/(2*dy));
 }
 function growth(rows){
   const usable=rows.filter(r=>r.coverage>=.7&&finite(r.mean)),high=usable.filter(r=>r.mean>=.5);
   return {high:high.length,total:usable.length,flag:new Set(high.map(r=>r.date.slice(0,7))).size>=3};
 }
 return {grid,bin,stability,forecast,gradient,avg,norm,distance,growth};
})();
if(typeof module!=='undefined')module.exports=AgroCore;

/* Shared selection, field status and economic calculations. */
'use strict';
const FarmCore=(()=>{
 const day=86400000;
 const age=(date,now=Date.now())=>Math.max(0,Math.floor(now/day)-Math.floor(Date.parse(date.slice(0,10))/day));
 const stamp=x=>x.properties.datetime;
 const score=(r,method,now)=>{
   const coverage=r.stats.fieldCoverage, days=age(stamp(r.item),now);
   if(!r.stats.valid||!Number.isFinite(r.stats.mean)||!Number.isFinite(coverage)||coverage<.50||coverage>1||!Number.isFinite(days))return -Infinity;
   const finer=r.step===10?.01:0;
   if(method==='fresh')return -days+coverage*.5+finer;
   if(method==='quality')return coverage*10000+finer*10-days/1000;
   return coverage+finer-days*.009;
 };
 // An upper bound avoids downloading every raster when no older date can win.
 async function pick(items,method,load,signal,progress=()=>{},now=Date.now()){
   const top=item=>score({item,stats:{fieldCoverage:1,valid:1,mean:0},step:10},method,now);
   const ordered=items.slice().sort((a,b)=>method==='quality'?
     (a.properties['eo:cloud_cover']??100)-(b.properties['eo:cloud_cover']??100)||stamp(b).localeCompare(stamp(a)):
     stamp(b).slice(0,10).localeCompare(stamp(a).slice(0,10))||
       (a._geoSource==='sentinel'?0:1)-(b._geoSource==='sentinel'?0:1)||(a.properties['eo:cloud_cover']??100)-(b.properties['eo:cloud_cover']??100));
   let best=null,high=-Infinity,checked=0,errors=0;
   async function worker(){
     while(queue.length){
       signal.throwIfAborted();
       const item=queue.shift();
       if(top(item)<=high)continue;
       progress(++checked,ordered.length,item);
       try{
         const r=await load(item,signal);
         signal.throwIfAborted();
         const value=score(r,method,now);
         if(value>high){high=value;best=r}
       }catch(e){signal.throwIfAborted();errors++}
     }
   }
   const queue=ordered.slice();
   await Promise.all([worker(),worker()]);
   return {best,checked,errors};
 }
 function economic(ha,rate,price,cost){
   if(![ha,rate,price,cost].every(v=>Number.isFinite(v)&&v>=0)||!ha)return null;
   const mass=ha*rate,revenue=Math.round(mass*price*100)/100,profit=cost>0?Math.round((revenue-cost)*100)/100:null;
   if(!Number.isFinite(revenue)||!Number.isFinite(mass))return null;
   return {mass,revenue,profit,perHa:profit==null?null:profit/ha,roi:cost?100*profit/cost:null,breakEven:price&&cost?cost/(ha*price):null};
 }
 function status(f,now=Date.now()){
   const s=f.shot;
   if(!f.geometry)return [0,'Нет контура'];
   if(!s||s.mean==null)return [1,'Нужен снимок'];
   if(age(s.date,now)>30)return [1,'Архив'];
   if(s.coverage<.8)return [1,'Мало данных'];
   if(f.stage==='mature')return [0,'Созревание'];
   if(f.stage==='bare')return [0,'Вне вегетации'];
   if(!['early','growing','flowering','filling'].includes(f.stage))return [1,'Уточнить фазу'];
   if(s.diff!=null&&s.diff<=-.10)return [3,'Проверить спад'];
   if(s.diff!=null&&s.diff<=-.04||s.mean<.30&&f.stage!=='early')return [2,'Осмотреть'];
   return s.diff==null?[0,'Нет сравнения']:[0,'Без резкого спада'];
 }
 function index(kind,n,b){
   if(!Number.isFinite(n)||!Number.isFinite(b)||n<0||b<0||!(n+b))return NaN;
   return kind==='SAVI'?1.5*(n-b)/(n+b+.5):(n-b)/(n+b);
 }
 return {age,score,pick,economic,status,index};
})();
if(typeof module!=='undefined')module.exports=FarmCore;

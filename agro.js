'use strict';
(()=>{
 const C=SatelliteCore,A=AgroCore,F=Farm,S=GZsat,H=GeoZoningFieldHub,field=F.active;
 const $=id=>document.getElementById(id),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],esc=x=>escapeHTML(String(x??''));
 const now=new Date(),Y=now.getFullYear(),today=()=>{const t=new Date();return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,10)};
 const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('ru-RU',{maximumFractionDigits:d}):'—',rub=n=>Number.isFinite(n)?fmt(n,0)+' ₽':'—',day=d=>d?d.slice(0,10).split('-').reverse().join('.'):'—';
 const names='Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь'.split(' ');
 const seq=(lo,hi)=>Array.from({length:hi-lo+1},(_,i)=>i+lo),years=seq(2017,Y).reverse();
 const opt=(key,label,on=false)=>`<option value="${esc(key)}" ${on?'selected':''}>${esc(label)}</option>`;
 const yrOpts=(sel,end=Y+1)=>seq(2000,end).reverse().map(y=>opt(y,y,+sel===y)).join('');
 const tile=(key,value,note='')=>`<div><span>${key}</span><b>${value}</b>${note?`<small>${note}</small>`:''}</div>`;
 const metrics=rows=>`<div class="gz-stats">${rows.map(a=>tile(...a)).join('')}</div>`;
 const row=(heading,btn='')=>`<div class="gz-row"><h3>${heading}</h3>${btn}</div>`;
 const jump=(page,text,cls='')=>`<a class="gz-link ${cls}" href="#${page}">${text} <span aria-hidden="true">↗</span></a>`;
 const page=()=>document.body.dataset.page,uid=()=>crypto.randomUUID();
 const empty=()=>`<div class="gz-empty"><b>Нужна граница поля</b><p>Обведите участок или импортируйте GeoJSON. Для знакомства откройте спутниковый пример Ставрополья.</p><div class="gz-flex"><button class="primary" data-new>Добавить поле</button><button data-tour>Открыть демо-поле</button></div></div>`;
 const csv=(name,rows)=>download(new Blob(['\uFEFF'+rows.map(a=>a.map(v=>'"'+(typeof v==='number'?String(+v.toFixed(7)).replace('.',','):String(v??'').replace(/^\s*[=+\-@]/,"'$&")).replaceAll('"','""')+'"').join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name+'.csv');
 const notify=msg=>toast(msg),validLL=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)&&Math.abs(v[0])<=180&&Math.abs(v[1])<=90;
 function initField(f){
   f.agro??={};const x=f.agro;for(const k of ['surveys','harvest','outlines','usage'])x[k]??=[];
   x.plans??={};x.observations??={};
   if(!f.budgetYear){f.budgetYear=String(Y);x.plans[Y]={rate:f.rate||'',price:f.price||''}}
 }
 const data=(f=field())=>(initField(f),f.agro);
 const budget=f=>{data(f).plans[f.budgetYear]={rate:f.rate,price:f.price}};
 const commit=()=>{const ok=F.persist();F.refresh();H.refresh();return ok};
 const same=(g,h)=>JSON.stringify(g)===JSON.stringify(h);
 function saveBoundary(f,g){
   if(!f.geometry||same(f.geometry,g))return;
   const a=data(f);a.outlines.unshift({date:today(),g:f.geometry,label:'До правки контура'});
   a.observations={};a.rain={};a.revision=uid();delete a.lastMonth;
 }
 // Only numeric summaries live in localStorage. Photos and rasters have separate storage.
 const cache=new Map();
 function db(key,value){
   if(F.practice){if(value!==undefined)cache.set(key,value);return Promise.resolve(cache.get(key))}
   return new Promise((ok,fail)=>{
     const req=indexedDB.open('gz-agro-assets',1);
     req.onupgradeneeded=()=>req.result.createObjectStore('records');
     req.onerror=()=>fail(req.error);
     req.onsuccess=()=>{const d=req.result,t=d.transaction('records',value===undefined?'readonly':'readwrite'),s=t.objectStore('records');
       const r=value===undefined?s.get(key):s.put(value,key);t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=()=>{d.close();fail(t.error)}};
   });
 }
 const asset=(f,k)=>f.id+'/'+k,gridKey=(f,id)=>asset(f,(data(f).revision||'original')+'/grid/'+id);
 async function exportData(f){
   const x=data(f),out={photos:{},grids:{}};
   for(const a of x.surveys)if(a.photo){const img=await db(asset(f,a.photo));if(!img)throw Error();out.photos[a.photo]=img}
   for(const a of Object.values(x.observations)){const grid=await db(gridKey(f,a.id));if(grid)out.grids[a.id]=grid}
   return out;
 }
 async function importData(f,raw){
   if(!raw.agro)return initField(f);
   const x=raw.agro,media=raw.media||{},bad=()=>{throw Error('Файл данных повреждён')};
   const date=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d);
   if(!['surveys','usage','outlines','harvest'].every(k=>Array.isArray(x[k])))bad();
   for(const a of x.surveys){
     if(!date(a.date)||!validLL(a.ll)||typeof a.note!=='string'||(a.rate!=null&&!Number.isFinite(a.rate)))bad();
     if(a.photo){
       const src=media.photos?.[a.photo];if(!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(src)||src.length>4000000)bad();
       a.photo=uid();await db(asset(f,a.photo),src);
     }
   }
   for(const a of x.usage)if(!date(a.date)||typeof a.type!=='string')bad();
   for(const a of x.outlines){a.g=C.validate(a.g);if(!date(a.date))bad()}
   for(const r of x.harvest)if(!Number.isInteger(r.year)||r.year<2000||r.year>Y||typeof r.crop!=='string'||!Number.isFinite(r.rate)||r.rate<0||!Number.isFinite(r.tons)||!Number.isFinite(r.area)||r.area<=0||Math.abs(r.tons/r.area-r.rate)>.00001)bad();
   if(Array.isArray(x.plans)||Array.isArray(x.observations)||!x.plans||!x.observations||typeof x.plans!=='object'||typeof x.observations!=='object')bad();
   for(const [k,r] of Object.entries(x.plans))if(!/^\d{4}$/.test(k)||![r.rate,r.price].every(t=>Number.isFinite(+t)&&+t>=0))bad();
   f.agro=x;f.budgetYear=/^\d{4}$/.test(raw.budgetYear)?String(raw.budgetYear):String(Y);
   for(const [k,r] of Object.entries(x.observations)){
     if(!date(r.date)||k!==r.date.slice(0,7)||typeof r.id!=='string'||!Number.isFinite(r.mean)||!Number.isFinite(r.coverage))bad();
     const g=media.grids?.[r.id];if(Array.isArray(g)&&g.length<=12100&&g.every(v=>v===null||Number.isFinite(v)))await db(gridKey(f,r.id),g);
   }
 }
 // Navigation and field overview.
 const nav=q('.app-nav');
 const order=['home','monitor','satellite','yield','stability','terrain','land','inspect','forecast','field','map','assistant'];
 const labels={home:'Обзор',monitor:'Мои поля',satellite:'Спутник',yield:'Сезонность',inspect:'Осмотр с GPS',field:'Паспорт поля'};
 for(const [i,k] of order.entries()){
   const a=nav.querySelector('[data-page-link="'+k+'"]');a.querySelector('small').textContent=String(i+1).padStart(2,'0');
   if(labels[k])a.querySelector('span').textContent=a.dataset.label=labels[k];nav.append(a);
 }
 for(const [k,caption] of [['satellite','Анализ'],['inspect','Работа в поле']]){
   const h=document.createElement('div');h.className='gz-label';h.textContent=caption;nav.querySelector('[data-page-link="'+k+'"]').before(h)
 }
 const moneyLink=document.createElement('a');
 moneyLink.href='#economy';moneyLink.dataset.label=moneyLink.title='Экономика поля';moneyLink.dataset.pageLink='economy';
 moneyLink.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 20V4h6a4.5 4.5 0 1 1 0 9H5m0 4h10"/></svg><span>Экономика поля</span>';
 nav.querySelector('[data-page-link="forecast"]').after(moneyLink);
 const dock=document.createElement('nav');dock.className='gz-dock';dock.setAttribute('aria-label','Быстрые действия');
 for(const [k,label] of [['home','Обзор'],['monitor','Поля'],['satellite','Карта'],['inspect','Осмотр']]){
   const a=nav.querySelector('[data-page-link="'+k+'"]').cloneNode(true);a.querySelector('span').textContent=label;dock.append(a)
 }
 dock.insertAdjacentHTML('beforeend','<button id="gzMore" aria-expanded="false"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="4" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="20" cy="12" r="2"/></svg>Ещё</button>');
 document.body.append(dock);
 const menu=document.createElement('dialog');menu.className='gz-menu';menu.innerHTML=row('Разделы','<button aria-label="Закрыть">×</button>')+nav.outerHTML;
 document.body.append(menu);$('gzMore').onclick=()=>{menu.showModal();$('gzMore').setAttribute('aria-expanded','true')};menu.onclose=()=>$('gzMore').setAttribute('aria-expanded','false');
 menu.onclick=e=>{if(e.target.closest('a,button')||e.target===menu)menu.close()};
 const home=$('page-home'),hero=q('.home-hero');
 q('.hero-tag').innerHTML='<i></i> СПУТНИКОВЫЙ МОНИТОРИНГ';
 q('.hero-copy p').textContent='Найдите участки с отклонениями, сравните сезоны и возьмите на выезд карту с точками осмотра.';
 const start=document.createElement('section');start.className='gz-tools';hero.after(start);
 const tiles=[['stability','Зоны стабильности','Участки с повторяющимися отклонениями'],['terrain','Высоты и уклоны','Рельеф внутри границы поля'],['land','Земельный надзор','Использование и изменения границ'],['forecast','Прогноз урожая','Расчёт по истории сборов']];
 start.innerHTML='<div class="gz-row"><h2>Инструменты агронома</h2>'+jump('inspect','В режим осмотра')+'</div><div class="gz-tools-grid">'+tiles.map(([k,a,b])=>`<a href="#${k}">${nav.querySelector('[data-page-link="'+k+'"] svg').outerHTML}<strong>${a}</strong><span>${b}</span></a>`).join('')+'</div>';
 const board=document.createElement('div');board.className='gz-board';hero.before(board);
 const overview=q('.overview-metrics');const oldMetrics=overview.innerHTML;
 function highlightBudget(on){
   if(page()!=='field')return;
   for(const a of all('[data-page-link="field"],[data-page-link="economy"]')){
     const selected=a.dataset.pageLink===(on?'economy':'field');
     a.classList.toggle('current',selected);if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
   }
   $('currentSection').textContent=on?'Экономика поля':'Паспорт поля';
   $('pageHeading').textContent=on?'Экономика поля':'Паспорт поля';
   document.title=$('currentSection').textContent+' · GeoZoning';
   q('.pagehead p').textContent=on?'Сравните затраты, выручку и прибыль по годам урожая.':'Культура, работы, экономика и история выбранного поля.';
 }
 document.addEventListener('gz:hub',e=>{
   if(page()!=='field')return;
   const on=e.detail==='costs';highlightBudget(on);
   if(on&&location.hash==='#field')history.replaceState(null,'','#economy');
   if(!on&&location.hash==='#economy')history.replaceState(null,'','#field')
 });
 const routeField=()=>{if(page()==='field')H.open(location.hash==='#economy'?'costs':'summary')};
 document.addEventListener('gz:page',routeField);
 routeField();
 function overviewPaint(f){
   const a=data(f),s=f.shot,photo=state.result,has=f.geometry||photo,fs=F.fields().filter(r=>!r.demo);
   board.hidden=!has;hero.hidden=!!has;home.classList.toggle('gz-working',!!has);
   if(!has){if(overview.dataset.ready){overview.innerHTML=oldMetrics;delete overview.dataset.ready};return}
   const status=f.shot&&FarmCore.status(f)[1]==='Архив'?'Архивный снимок':FarmCore.status(f)[1],n=fs.reduce((s,r)=>s+(+r.area||0),0),done=a.surveys.length;
   const next=f.geometry?(!s?'Подобрать снимок':!f.crop||f.stage==='unknown'?'Указать культуру и фазу':!f.visits.length?'Выбрать точки на карте':'Начать осмотр'):'Перейти к замерам';
   const dest=f.geometry?(!s?'satellite':!f.crop||f.stage==='unknown'?'field':!f.visits.length?'satellite':'inspect'):'yield';
   board.innerHTML=`<div class="gz-board-content"><div class="gz-over">${f.demo?'УЧЕБНОЕ ПОЛЕ':'ОБЗОР ХОЗЯЙСТВА'} · ${day(today())}</div><h2>${esc(f.name||'Моё поле')}</h2><p>${esc(f.crop||'Культура не указана')} ${f.area?' · '+fmt(+f.area)+' га':''} · ${esc(status)}</p><div class="gz-flex">${jump(dest,next,'gz-lime')}${jump('monitor','Все поля')}<button data-new>＋ Добавить</button></div></div><div class="gz-board-map">${outlineSvg(f.geometry)}<small>${f.geometry?'Граница':'По фотографии'} · ${f.demo?'Демонстрационный контур':`В хозяйстве · ${fs.length} шт. · ${fmt(n)} га`}</small></div>`;
   const cards=[
     ['homeSat','satellite','Средний NDVI',s?fmt(s.mean):'—',s?day(s.date)+' · видно '+fmt(s.coverage*100,1)+'%':'Выбрать дату'],
     ['homeZones',f.geometry?'inspect':'map',f.geometry?'Точки осмотра':'Зоны на фото',f.geometry?f.visits.length:photo?.regions.length||0,f.geometry?'План выезда':'Покрытие зеленью'],
     ['homeSamples',f.geometry?'inspect':'yield','Полевые пробы',a.surveys.filter(x=>x.rate!=null).length+Object.values(cornData.records).flat().length,'Внести замер'],
     ['homeVisited','inspect','Наблюдения',done,'Осмотры с координатами']];
   overview.dataset.ready="1";overview.innerHTML=cards.map(([id,d,l,v,t],i)=>`<a href="#${d}"><span>${l}</span><strong id="${id}">${v}</strong><small ${!i?'id="homeSatNote"':''}>${t} ↗</small></a>`).join('');
 }
 function outlineSvg(g){
   if(!g)return q('.farm-art').innerHTML;
   const [w,s,e,n]=C.bounds(g.coordinates[0]),k=Math.cos((s+n)*Math.PI/360),scale=Math.min(250/((e-w)*k),136/(n-s));
   const ps=g.coordinates[0].map(([x,y])=>[155+(x-(e+w)/2)*k*scale,80+((n+s)/2-y)*scale].join(',')).join(' ');
   return `<svg viewBox="0 0 310 160" aria-label="Граница текущего поля"><defs><pattern id="gzHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><rect width="8" height="8" fill="#79b379" fill-opacity=".7"/><path d="M1 0V8" stroke="#daf397" stroke-opacity=".42" stroke-width="2"/></pattern></defs><polygon points="${ps}" fill="url(#gzHatch)" stroke="#e0ffa6" stroke-width="2"/></svg>`;
 }
 const bar=q('.farm-context');bar.insertAdjacentHTML('beforeend',jump('inspect','Осмотр с GPS','gz-to-gps'));
 $('farmVisits').after(Object.assign(document.createElement('div'),{id:'gzVisitAction'}));
 $('gzVisitAction').innerHTML=jump('inspect','На карту осмотра и проб');
 $('satCsv').insertAdjacentHTML('afterend',jump('inspect','Осмотр с GPS'));
 $('fieldCostType').closest('label').insertAdjacentHTML('afterend','<label>Сезон урожая<select id="expenseSeason"></select></label>');
 $('calcResults').parentElement.insertAdjacentHTML('afterbegin','<div class="gz-row gz-year"><label>Сезон урожая <select id="budgetYear"></select></label>'+jump('forecast','Прогноз урожая')+'</div>');
 $('calcResults').parentElement.insertAdjacentHTML('beforeend','<div id="budgetCompare"></div>');
 $('expenseSeason').onchange=()=>setBudgetYear($('expenseSeason').value);
 $('budgetYear').onchange=()=>setBudgetYear($('budgetYear').value);
 function setBudgetYear(y){
   const f=field();budget(f);f.budgetYear=String(y);const pair=data(f).plans[y];f.rate=pair?.rate||'';f.price=pair?.price||'';
   F.syncInputs();commit();
 }
 function finance(f){
   for(const k of ['budgetYear','expenseSeason'])if($(k).dataset.field!==f.id||$(k).value!==f.budgetYear){$(k).innerHTML=yrOpts(f.budgetYear);$(k).dataset.field=f.id}
   const plans=data(f).plans,yy=[...new Set([f.budgetYear,...Object.keys(plans),...f.costs.map(r=>String(r.season||r.date.slice(0,4)))])].sort().reverse();
   $('budgetCompare').innerHTML=row('Сравнение сезонов')+'<div class="gz-table"><table><thead><tr><th>Год</th><th>т/га</th><th>Расходы</th><th>Выручка</th><th>Прибыль</th><th>На гектар</th></tr></thead><tbody>'+yy.map(y=>{
     const p=plans[y],cost=f.costs.filter(x=>String(x.season||x.date.slice(0,4))===y).reduce((s,r)=>s+r.amount,0);
     const r=p&&p.rate!==''&&p.price!==''?FarmCore.economic(+f.area,+p.rate,+p.price,cost):null;
     return `<tr><th>${esc(y)}</th><td>${p?.rate?fmt(+p.rate):'—'}</td><td>${cost?rub(cost):'—'}</td><td>${rub(r?.revenue)}</td><td>${rub(r?.profit)}</td><td>${rub(r?.perHa)}</td></tr>`;
   }).join('')+'</tbody></table></div><p>Расходы из старых записей отнесены к году операции. Для новых выберите год урожая.</p>';
 }
 $('fieldCostForm').addEventListener('reset',()=>queueMicrotask(()=>{$('expenseSeason').value=field().budgetYear}));


 // One acquisition per month, reused by charts, land review and the stability map.
 const seasons=$('fieldSeasonPanel'),oldCard=seasons.querySelector('.season-card'),oldHistory=seasons.querySelector('.farm-past');
 const compare=document.createElement('section');compare.className='gz gz-card';seasons.prepend(compare);
 const screen=(k)=>$('page-'+k);const kinds=['NDVI','NDMI','NDRE','SAVI'];
 const pads=m=>String(m).padStart(2,'0'),lab={NDVI:'Растительность',NDMI:'Влага в растительности',NDRE:'Красный край',SAVI:'Поправка на фон почвы',rain:'Осадки, мм'};
 const checks=(list,selected,labels)=>list.map((v,i)=>`<label class="gz-chip"><input type="checkbox" value="${v}" ${selected.includes(v)?'checked':''}><span>${labels?labels[i]:v}</span></label>`).join('');
 const chosen=id=>all('#'+id+' input:checked').map(i=>+i.value);
 let job=null,map=null,mapPage='',generation=0,tracker=null,target=null,position=null,accuracy=0,userPin=null;
 compare.innerHTML=`<div class="gz-over">АНАЛИТИКА ПОЛЯ</div>${row('Сравнение сезонов',jump('stability','Зоны стабильности'))}
 <div class="gz-row"><b>Годы</b><button id="gzFive">Последние 5 лет</button></div><div class="gz-chips" id="gzYears">${checks(years,[Y,Y-1])}</div>
 <div class="gz-row"><b>Месяцы</b><div class="gz-flex"><button id="gzGrowing">Апрель – сентябрь</button><button id="gzWhole">Весь год</button></div></div>
 <div id="gzMonths" class="gz-chips">${checks(seq(1,12),[4,5,6],names.map(n=>n.slice(0,3)))}</div>
 <div class="gz-row gz-metric-controls"><label>Показатель <select id="gzMetric">${kinds.concat('rain').map(k=>opt(k,k==='rain'?lab[k]:k+' · '+lab[k])).join('')}</select></label><div class="gz-flex"><button id="gzRain" aria-pressed="false">+ Осадки</button><button id="gzCompare" class="primary">Сравнить сезоны</button></div></div>
 <div id="gzSeasonOutput"></div><details><summary>Как подбираются данные</summary><p>Для каждого месяца проверяем до четырёх наименее облачных сцен Sentinel-2. Берём лучшую по покрытию поля от 70%. На графике указана одна дата наблюдения за месяц. Для дополнительных индексов используем ту же сцену. Если канал недоступен, останется пропуск. Для пересчёта и загрузки недостающих дат повторите сбор.</p><p>Осадки по модели Open-Meteo для центра области поля. Координаты передаются поставщику только при запросе осадков. Текущий неполный месяц пропускается для осадков.</p></details>`;
 const sampleNav=q('.field-analytics-nav');sampleNav.insertAdjacentHTML('afterend','<div id="gzSampleLink" class="gz gz-card">'+row('Пробы на местности',jump('inspect','Ввести пробу на карте','gz-dark'))+'<div id="gzSampleText"></div></div>');
 sampleNav.querySelector('button').textContent='Сезоны и отчёты';
 const film=document.createElement('details');film.className='gz-film';film.innerHTML='<summary>Снимки по месяцам и годовой отчёт</summary>';oldCard.before(film);film.append(oldCard);
 const historyBox=document.createElement('details');historyBox.className='gz-film';historyBox.innerHTML='<summary>Архив NDVI по всем годам</summary>';oldHistory.before(historyBox);historyBox.append(oldHistory);
 if($('seasonCompareLink'))$('seasonCompareLink').onclick=e=>{e.preventDefault();compare.scrollIntoView({block:'start'})};
 oldHistory.classList.add('gz-archive');seasons.querySelector(':scope > a').hidden=true;
 const progress=document.createElement('div');progress.className='gz-progress';progress.hidden=true;progress.innerHTML='<span role="status"></span><progress></progress><button>Остановить</button>';bar.after(progress);
 progress.querySelector('button').onclick=()=>job?.abort();
 function reportInfo(txt,i,max){progress.querySelector('span').textContent=txt;const p=progress.querySelector('progress');p.max=max;p.value=i}
 function cacheRows(f){
   const obs={};for(const arr of Object.values(f.seasons))for(const r of arr)obs[r.date.slice(0,7)]=r;
   return {...obs,...data(f).observations};
 }
 async function observe(f,key,kind,signal,g){
   const a=data(f),old=a.observations[key],kg=kind==='NDVI'?'mean':kind;
   if(old&&Number.isFinite(old[kg])&&(kind!=='NDVI'||await db(gridKey(f,old.id))))return old;
   const [y,m]=key.split('-').map(Number),last=key+'-'+pads(new Date(y,m,0).getDate());
   const found=await C.search(f.geometry,key+'-01',last<today()?last:today(),100,signal,'sentinel');
   const choices=found.items.filter(x=>x.properties.datetime.startsWith(key)).sort((a,b)=>(a.properties['eo:cloud_cover']??100)-(b.properties['eo:cloud_cover']??100));
   let best=null,errors=0;
   for(const item of (old?choices.filter(x=>x.id===old.id):choices.slice(0,4))){
     try{
       const r=await C.load(item,f.geometry,{GeoTIFF,proj4},signal);
       if(r.stats.fieldCoverage>=.7&&Number.isFinite(r.stats.mean)&&(!best||r.stats.fieldCoverage>best.stats.fieldCoverage))best=r;
       if(best?.stats.fieldCoverage>=.985)break;
     }catch{signal.throwIfAborted();errors++}
   }
   if(!best){if(errors||old)throw Error('Снимок недоступен');return null}
   const r=best,item=r.item,meta={...old,source:'Sentinel-2',id:item.id,date:item.properties.datetime.slice(0,10),mean:r.stats.mean,coverage:r.stats.fieldCoverage};
   signal.throwIfAborted();await db(gridKey(f,item.id),A.bin(g,r,C,proj4));
   if(kind!=='NDVI'){
     const more=await C.loadIndex(item,f.geometry,{GeoTIFF,proj4},signal,()=>{},{kind});
     if(more.stats.fieldCoverage<.7||!Number.isFinite(more.stats.mean))return null;
     meta[kind]=more.stats.mean;meta[kind+'Coverage']=more.stats.fieldCoverage;
   }
   signal.throwIfAborted();a.observations[key]=meta;f.seasons[y]=(f.seasons[y]||[]).filter(r=>r.date.slice(0,7)!==key).concat(meta);
   F.record(f,meta);return meta;
 }
 async function loadRain(f,y,signal){
   const [w,s,e,n]=C.bounds(f.geometry.coordinates[0]),end=y===Y?new Date(Date.now()-7*864e5).toISOString().slice(0,10):y+'-12-31';
   if(end<y+'-01-01')return;
   const args=new URLSearchParams({latitude:(s+n)/2,longitude:(e+w)/2,start_date:y+'-01-01',end_date:end,daily:'precipitation_sum',timezone:'auto'});
   const res=await fetch('https://archive-api.open-meteo.com/v1/archive?'+args,{signal});if(!res.ok)throw Error('Нет погоды');
   const {daily}=await res.json(),groups={};daily.time.forEach((d,i)=>{const key=d.slice(0,7);(groups[key]??=[]).push(daily.precipitation_sum[i])});
   signal.throwIfAborted();const a=data(f);a.rain??={};for(const [k,v] of Object.entries(groups))if(v.length===new Date(y,+k.slice(5),0).getDate()&&v.every(Number.isFinite))a.rain[k]=v.reduce((s,n)=>s+n,0);
 }
 async function collect(yy,mm,kind,rain,done){
   if(job)return notify('Сначала завершите текущую загрузку.');
   const f=field();if(!f.geometry)return notify('Сначала обведите поле или импортируйте контур.');
   const keys=yy.flatMap(y=>mm.map(m=>y+'-'+pads(m))).filter(k=>k<=today().slice(0,7));
   if(!keys.length)return notify('Выберите годы и прошедшие месяцы.');
   const task=job=new AbortController(),sig=job.signal,g=A.grid(f.geometry,C);
   let count=0,err=0,no=0,weatherErr=0;progress.hidden=false;
   try{
     if(kind!=='rain')await S.ready();
     if(rain||kind==='rain')for(const y of yy){
       reportInfo('Осадки за '+y,0,keys.length);
       try{await loadRain(f,y,AbortSignal.any([sig,AbortSignal.timeout(25000)]))}catch{sig.throwIfAborted();weatherErr++}
     }
     if(kind!=='rain')for(const key of keys){
       sig.throwIfAborted();reportInfo('Снимок '+key+' · '+(count+1)+' из '+keys.length,count,keys.length);
       try{if(!await observe(f,key,kind,AbortSignal.any([sig,AbortSignal.timeout(55000)]),g))no++}catch{sig.throwIfAborted();err++}
       count++;if(!F.persist())throw Error('Недостаточно места в браузере. Скачайте резервную копию.');
     }
     sig.throwIfAborted();
     const note=[err?'Ошибок загрузки — '+err:'',no?'Месяцев без снимка с покрытием от 70% — '+no:'',weatherErr?'Нет погоды за '+weatherErr+' сез.':''].filter(Boolean).join(' · ');
     done(note||'Сбор завершён');
   }catch(e){if(f===field())done(sig.aborted?'Сбор остановлен. Полученные даты сохранены.':e.message)}
   finally{job=null;progress.hidden=true;if(f===field()){
        F.persist();F.refresh();S.compareHistory();
        if(page()==='yield')seasonsChart();
        if(page()==='stability')$('gzStMonth')?.dispatchEvent(new Event('change',{bubbles:true}));
        if(page()==='land')$('gzLandYear')?.dispatchEvent(new Event('change'))
      }}
 }
 let rainOn=false,seasonMessage='';
 function seasonsChart(){
   const f=field(),yy=chosen('gzYears'),mm=chosen('gzMonths'),key=$('gzMetric').value,weather=key==='rain',a=data(f),obs=cacheRows(f);
   const area=$('gzSeasonOutput'),get=(y,m)=>{const k=y+'-'+pads(m),r=obs[k];return {date:r?.date,v:weather?a.rain?.[k]:r?.[key==='NDVI'?'mean':key],rain:a.rain?.[k],coverage:r?.[key+'Coverage']??r?.coverage}};
   if(!f.geometry){area.innerHTML=empty();return}
   const valid=yy.flatMap(y=>mm.map(m=>get(y,m).v)).filter(Number.isFinite),count=valid.length;
   const info=`<p role="status">${esc(seasonMessage||'Доступно')} · ${count} из ${mm.length*yy.length} значений</p>`;
   if(!count){area.innerHTML=(seasonMessage?info:'')+`<div class="gz-empty"><b>${Object.keys(obs).length?'В истории поля есть наблюдения':'Выберите период для первого сравнения'}</b><p>${Object.keys(obs).length?'Измените период или откройте все сохранённые даты.':'После сбора здесь появятся график и точные даты съёмки.'}</p>${Object.keys(obs).length?'<button id="gzAllObs">Показать историю NDVI</button>':''}</div>`;
     if($('gzAllObs'))$('gzAllObs').onclick=()=>{check('gzYears',Object.keys(obs).map(k=>+k.slice(0,4)));check('gzMonths',Object.keys(obs).map(k=>+k.slice(5)));$('gzMetric').value='NDVI';seasonsChart()};return}
   const colors=['#137360','#ca672a','#415eb1','#973f75','#658628','#8058b5','#108b9b','#ac4835','#545c68','#987000'];
   const lo=weather?0:Math.min(0,...valid),hi=weather?Math.max(1,...valid):Math.max(1,...valid);
   const plotWidth=Math.max(280,84+43*(mm.length-1),Math.min(area.clientWidth||720,720));
   const X=i=>mm.length===1?(plotWidth+20)/2:52+i*((plotWidth-84)/(mm.length-1)),V=n=>202-178*(n-lo)/(hi-lo);
   let svg=seq(0,4).map(i=>`<path d="M46 ${24+i*44.5}H${plotWidth-19}" stroke="#dce8df"/><text x="38" y="${29+i*44.5}" text-anchor="end">${fmt(hi-i*(hi-lo)/4,2)}</text>`).join('');
   svg+=mm.map((m,i)=>`<text x="${X(i)}" y="229" text-anchor="middle">${names[m-1].slice(0,3)}</text>`).join('');
   const lines=yy.map((y,j)=>{
     let before=null;
     const color=colors[j%colors.length];let points='';
     const cells=mm.map((m,i)=>{
       const r=get(y,m),v=r.v,crop=f.rotation.find(t=>+t.year===y)?.crop;
       if(!Number.isFinite(v)){before=null;return '<td>—</td>'}
       if(before&&before.m+1===m)points+=`<path d="M${before.x} ${before.y} L${X(i)} ${V(v)}" fill="none" stroke="${color}" stroke-width="3"/>`;
       before={m,x:X(i),y:V(v)};
       points+=`<circle cx="${X(i)}" cy="${V(v)}" r="5" stroke="white" stroke-width="1.5" fill="${color}"><title>${y} · ${names[m-1]} · ${fmt(v,3)} ${weather?'мм':day(r.date)}</title></circle>`;
       return `<td><b>${fmt(v,weather?1:3)}</b>${weather?'':`<small>${day(r.date)} · ${fmt(r.coverage*100,0)}%</small>`}${rainOn&&!weather?`<small>Осадки ${fmt(r.rain,1)} мм</small>`:''}</td>`;
     }).join('');
     svg+=points;
     return `<tr><th><i style="background:${color}"></i>${y}<small>${esc(f.rotation.find(t=>+t.year===y)?.crop||'')}</small></th>${cells}</tr>`;
   }).join('');
   const shared=yy.length>=2?mm.filter(m=>[0,1].every(i=>Number.isFinite(get(yy[i],m).v))):[];
   const delta=shared.length?A.avg(shared.map(m=>get(yy[0],m).v-get(yy[1],m).v)):null;
   area.innerHTML=info+row(lab[key],'<button id="gzChartFile">Скачать CSV</button>')+`<div class="gz-legend">${yy.map((y,i)=>`<span><i style="background:${colors[i%colors.length]}"></i>${y}</span>`).join('')}</div>
   <div class="gz-chart"><svg viewBox="0 0 ${plotWidth} 245" style="min-width:${plotWidth}px" role="img" aria-label="Сравнение по месяцам">${svg}</svg></div>
   ${delta==null?'':`<p class="gz-tip"><b>${yy[0]} к ${yy[1]} · ${delta>0?'+':''}${fmt(delta,3)} ${weather?'мм':key}</b> в среднем за совпадающие месяцы (${shared.length}). ${weather?'':'Сверьте даты, культуру и фазу роста. По индексу нельзя определить плодородие.'}</p>`}
   <div class="gz-table"><table><thead><tr><th>Год</th>${mm.map(m=>'<th>'+names[m-1]+'</th>').join('')}</tr></thead><tbody>${lines}</tbody></table></div>`;
   $('gzChartFile').onclick=()=>csv('GeoZoning-seasons',[['Год','Месяц','Съёмка',key,'Покрытие, %','Осадки, мм'],...yy.flatMap(y=>mm.map(m=>{const r=get(y,m);return [y,m,weather?'':r.date,r.v,!weather&&r.coverage!=null?r.coverage*100:'',r.rain]}))]);
 }
 let chartWidth=0;
 if(window.ResizeObserver)new ResizeObserver(([entry])=>{
   const w=Math.round(entry.contentRect.width);
   if(w>0&&w!==chartWidth&&page()==='yield'){chartWidth=w;seasonsChart()}
 }).observe($('gzSeasonOutput'));
 const check=(id,list)=>all('#'+id+' input').forEach(el=>el.checked=list.includes(+el.value));
 compare.onchange=()=>{seasonMessage='';seasonsChart()};
 $('gzFive').onclick=()=>{check('gzYears',years.slice(0,5));seasonsChart()};
 $('gzGrowing').onclick=()=>{check('gzMonths',seq(4,9));seasonsChart()};
 $('gzWhole').onclick=()=>{check('gzMonths',seq(1,12));seasonsChart()};
 $('gzRain').onclick=()=>{rainOn=!rainOn;$('gzRain').setAttribute('aria-pressed',String(rainOn));seasonsChart()};
 $('gzCompare').onclick=()=>collect(chosen('gzYears'),chosen('gzMonths'),$('gzMetric').value,rainOn,note=>{seasonMessage=note;seasonsChart()});


 // Shared Leaflet view. All numerical layers are clipped to the selected polygon.
 const mapbox=(side,footer='')=>`<div class="gz-map-layout"><div id="gzMap" class="gz-map" aria-label="Интерактивная карта поля"></div><aside>${side}</aside></div>${footer}`;
 function closeMap(){
   generation++;if(map){map.remove();map=null}mapPage='';userPin=null;
   if(tracker!=null){navigator.geolocation?.clearWatch(tracker);tracker=null}
   position=null;accuracy=0;
 }
 async function setupMap(f,fn){
   const ver=generation;
   try{
     await S.ready();
     if(ver!==generation||!$('gzMap'))return;
     mapPage=page();map=L.map('gzMap',{scrollWheelZoom:false,attributionControl:true,maxZoom:19});map.attributionControl.setPrefix(false);
     const image=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles © Esri, Vantor, Earthstar Geographics',maxZoom:19}).addTo(map);
     const border=L.geoJSON(f.geometry,{color:'#e4ffbd',weight:3,fillOpacity:.05,interactive:false}).addTo(map);
     map.fitBounds(border.getBounds(),{padding:[26,26],maxZoom:17});L.control.scale({imperial:false}).addTo(map);
     const control=L.control({position:'topright'});control.onAdd=()=>{const b=L.DomUtil.create('button','gz-fit');b.textContent='К полю';b.type='button';L.DomEvent.disableClickPropagation(b);b.onclick=()=>map.fitBounds(border.getBounds(),{padding:[26,26],maxZoom:17});return b};control.addTo(map);
     fn(map,border);requestAnimationFrame(()=>{if(ver===generation)map?.invalidateSize()});
   }catch(e){if(ver===generation&&$('gzMap'))$('gzMap').textContent='Карта недоступна. '+e.message}
 }
 function layer(m,g,color){
   const [w,s,e,n]=g.box,canvas=document.createElement('canvas');canvas.width=g.nx;canvas.height=g.ny;
   const ctx=canvas.getContext('2d');g.mask.forEach((v,i)=>{if(v){ctx.fillStyle=color(i);ctx.fillRect(i%g.nx,Math.floor(i/g.nx),1,1)}});
   return L.imageOverlay(canvas.toDataURL(),[[s,w],[n,e]],{opacity:.83,className:'gz-grid'}).addTo(m);
 }
 function cell(g,ll){
   const i=Math.floor((ll.lng-g.box[0])/g.dx),j=Math.floor((g.box[3]-ll.lat)/g.dy);
   if(i<0||j<0||i>=g.nx||j>=g.ny||!g.mask[i+j*g.nx])return -1;return i+j*g.nx;
 }
 function routePoint(ll,reason){
   target={ll,reason,field:field().id};GZgo('inspect');
 }
 const codes=['Мало данных','Устойчивое отставание','Повторное отставание','Переменная зона','Стабильно выше','В пределах порога'];
 const palette=['#adb5b1','#c23930','#f38c32','#f3d361','#198864','#9bcb88'];
 const monthOptions=m=>names.map((n,i)=>opt(i+1,n,i+1===+m)).join('');
 function stability(f,root){
   const a=data(f),defaultMonth=a.lastMonth||5;
   root.innerHTML=`<div class="gz-card"><div class="gz-row">${row('Повторяемость отклонений')}${jump('terrain','Проверить рельеф')}</div>
   <div id="gzStYears" class="gz-chips">${checks(years,years.slice(0,5))}</div>
   <div class="gz-flex gz-st-controls"><label>Месяц<select id="gzStMonth">${monthOptions(defaultMonth)}</select></label><label>Отклонение NDVI<select id="gzTolerance"><option value="0.07">±0,07</option><option value="0.05">±0,05</option><option value="0.1">±0,10</option><option value="0.15">±0,15</option></select></label><button class="primary" id="gzStCollect">Построить за 5 лет</button></div>
   <p role="status" id="gzStStatus"></p><div id="gzStResult"></div></div>
   <details class="gz-card"><summary>Как читать зоны</summary><p>Для каждого года сравниваем NDVI ячейки со средним NDVI поля на ту же дату. При отклонении от выбранного порога в 75% и более пригодных лет зона считается устойчивой. Повторное отставание означает минимум два года ниже порога. Один выход за порог или чередование направлений отмечаем жёлтым. Для оценки нужны хотя бы три года на ячейку.</p><p>Площадь оценочная. Облака, разные сроки посева, смена культуры, уборка и края поля могут менять результат. Сверьте даты и севооборот перед выездом.</p></details>`;
   let runId=0;
   async function plot(){
     const run=++runId;
     closeMap();
     const g=A.grid(f.geometry,C),mm=+$('gzStMonth').value,yy=chosen('gzStYears'),t=+$('gzTolerance').value;
     $('gzStCollect').textContent='Построить · '+yy.length+' сез.';
     const rows=yy.map(y=>a.observations[y+'-'+pads(mm)]).filter(Boolean);
     const frames=await Promise.all(rows.map(async x=>({...x,grid:await db(gridKey(f,x.id)).catch(()=>null)})));
     if(run!==runId||page()!=='stability'||field()!==f||!$('gzStResult'))return;
     const {cells,counts,total,years:n}=A.stability(g,frames,t);
     const ha=i=>total?+f.area*counts[i]/total:0;
     const missing=yy.filter(y=>!frames.some(x=>x.grid&&x.date.startsWith(String(y))));
     const seen=frames.filter(x=>x.grid).map(r=>`<span>${day(r.date)} · ${fmt(r.coverage*100,0)}% ${esc(f.rotation.find(t=>+t.year===+r.date.slice(0,4))?.crop||'')}</span>`).join('');
     const active=n>=3&&total>counts[0];
     $('gzStResult').innerHTML=mapbox(`<div class="gz-over">${names[mm-1]} · ${n} из ${yy.length} сез.</div><h3>${active?fmt(ha(1))+' га устойчиво отстают':'Нужны сопоставимые снимки'}</h3>
     ${active?`<div class="gz-codes">${[1,2,3,4,5,0].map(i=>`<div><i style="background:${palette[i]}"></i>${codes[i]}<b>${fmt(ha(i))} га</b></div>`).join('')}</div>
     <p>Нажмите на участок карты, чтобы увидеть его историю и отправить точку на осмотр.</p><button id="gzStFile">Ячейки в CSV</button>`:'<p>Выберите минимум три прошедших года и один месяц активного роста. Нажмите «Построить». Снимки Sentinel-2 загружаются поочерёдно.</p>'}
     <div id="gzCellDetails"></div>`,`<div class="gz-legend">${seen}</div>${missing.length&&n?'<p>Без пригодного снимка на сетке · '+missing.join(', ')+'. Повторите сбор или выберите другой месяц.</p>':''}<p>Сетка около ${fmt(g.mx,0)} × ${fmt(g.my,0)} м. Контур определён пользователем. Учитывайте различия фаз и культур.</p>`);
     setupMap(f,m=>{
       if(!active)return;
       layer(m,g,i=>palette[cells[i].code]);let pin;
       m.on('click',ev=>{
         const i=cell(g,ev.latlng);if(i<0)return;const c=cells[i],p=g.points[i];
         pin?.remove();pin=L.circleMarker([p[1],p[0]],{color:'white',fillColor:'#163c30',fillOpacity:1,radius:7}).addTo(m);
         $('gzCellDetails').innerHTML=`<div class="gz-tip"><b>${codes[c.code]}</b><p>Ниже порога в ${c.low} из ${c.k} сез. Среднее отклонение ${fmt(c.diff,3)}.</p>${frames.filter(x=>Number.isFinite(x.grid?.[i])).map(x=>`<div>${day(x.date)} · ${fmt(x.grid[i]/1000,3)}</div>`).join('')}<button id="gzInspectCell" class="primary">Проверить точку</button></div>`;
         $('gzInspectCell').onclick=()=>routePoint(p,codes[c.code]+' · '+names[mm-1]);
       });
     });
     if(active)$('gzStFile').onclick=()=>csv('GeoZoning-stability',[['Долгота','Широта','Месяц','Класс','Лет','Ниже порога','Среднее отклонение','Порог'],...cells.flatMap((c,i)=>c?[[...g.points[i],mm,codes[c.code],c.k,c.low,c.diff,t]]:[])]);
   }
   $('gzStCollect').onclick=()=>{
     const yy=chosen('gzStYears'),m=+$('gzStMonth').value;
     if(yy.filter(y=>y<Y||m<=now.getMonth()+1).length<3)return notify('Отметьте минимум три года, для которых выбранный месяц уже наступил.');
     a.lastMonth=m;const stamp=$('gzStStatus');
     collect(yy,[m],'NDVI',false,msg=>{if(stamp.isConnected&&page()==='stability'){stamp.textContent=msg}});
   };
   root.onchange=()=>{if(page()==='stability')plot()};plot()
 }
 // Terrarium encoded elevations. Use a one-sample halo, including across tile edges.
 async function dem(g,signal){
   const z=12,N=256*2**z,tiles=new Map();
   const coord=([lon,lat])=>[Math.floor((lon+180)/360*N),Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*N)];
   async function tile(x,y){
     const key=(x>>8)+'/'+(y>>8);
     if(!tiles.has(key))tiles.set(key,(async()=>{
       const r=await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+key+'.png',{signal});if(!r.ok)throw Error('Высоты временно недоступны');
       const img=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none'}),canvas=document.createElement('canvas');canvas.width=canvas.height=256;
       const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);img.close();return ctx.getImageData(0,0,256,256).data;
     })());
     return tiles.get(key)
   }
   const [w,s,e,n]=g.box,[x0,y0]=coord([w,n]),[x1,y1]=coord([e,s]);
   const radius=Math.max(1,Math.ceil(35/(40075016.69*Math.cos((n+s)*Math.PI/360)/N)));
   for(let x=(x0-radius)>>8;x<=((x1+radius)>>8);x++)for(let y=(y0-radius)>>8;y<=((y1+radius)>>8);y++)await tile(x*256,y*256);
   const blocks=new Map();for(const [k,p] of tiles)blocks.set(k,await p);
   const get=(x,y)=>{const a=blocks.get((x>>8)+'/'+(y>>8));if(!a)return null;const p=4*((y&255)*256+(x&255)),v=a[p]*256+a[p+1]+a[p+2]/256-32768;return a[p+3]&&v>=-500&&v<=9000?v:null};
   return g.points.map((xy,i)=>{
     if(!g.mask[i])return null;const [x,y]=coord(xy),v=get(x,y),d=radius*40075016.69*Math.cos(xy[1]*Math.PI/180)/N;
     return v===null?null:{v,slope:A.gradient(get(x,y-radius),get(x,y+radius),get(x-radius,y),get(x+radius,y),d,d)}
   })
 }
 function terrain(f,root){
   let g=A.grid(f.geometry,C,35,100),values=null,mode='v',overlay;
   root.innerHTML=`<div class="gz-card">${row('Карта рельефа',jump('stability','Зоны стабильности'))}
   <div class="gz-flex"><button id="gzDem" class="primary">Загрузить высоты</button><button id="gzHeight" aria-pressed="true">Высота, м</button><button id="gzSlope" aria-pressed="false">Уклон, %</button><button id="gzElevCsv" disabled>Скачать CSV</button></div>
   <p id="gzReliefHint" role="status">Для расчёта загружаются тайлы высот окрестностей поля из AWS.</p>
   ${mapbox('<div id="gzReliefOut"><h3>Перепады внутри поля</h3><p>Загрузите модель рельефа. Нажмите на карту, чтобы увидеть высоту и уклон и выбрать место осмотра.</p></div><div id="gzElevPoint"></div>')}
   <p>Данные <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">источники и атрибуция</a>. Уклон в процентах рассчитан по разности соседних высот. Подходит для планирования осмотра. Микрорельеф уточняйте на месте.</p></div>`;
   function paint(){
     if(!values||!map||mapPage!=='terrain')return;
     const list=values.filter(Boolean).map(r=>r[mode]).filter(Number.isFinite);
     if(!list.length){$('gzReliefHint').textContent='Нет пригодных значений в контуре. Уточните границу.';return}
     const lo=Math.min(...list),hi=Math.max(...list),unit=mode==='v'?' м':'%',colors=mode==='v'?['#206a83','#419783','#a9ce90','#e8d584','#d0974b','#ac603c']:['#32856f','#7abe78','#d4ce73','#e8ad50','#d3783b','#b03732'];
     overlay?.remove();overlay=layer(map,g,i=>{const val=values[i]?.[mode];return Number.isFinite(val)?colors[Math.min(5,Math.floor((val-lo)/(hi-lo||1)*6))]:'#9aa8a6'});
     $('gzReliefOut').innerHTML=`<div class="gz-over">${mode==='v'?'Высота над уровнем моря':'Уклон поверхности'}</div><h3>${fmt(lo,1)} – ${fmt(hi,1)}${unit}</h3><div class="gz-gradient" style="background:linear-gradient(90deg,${colors.join(',')})"></div><div class="gz-row"><small>Ниже</small><small>Выше</small></div>${metrics([['Среднее',fmt(A.avg(list),1)+unit],['Размах',fmt(hi-lo,1)+unit]])}<p>Шаг сетки около ${fmt(g.mx,0)} × ${fmt(g.my,0)} м. Выберите точку на карте.</p>`;
   }
   setupMap(f,m=>{paint();m.on('click',e=>{const i=cell(g,e.latlng),r=values?.[i];if(!r)return;
     $('gzElevPoint').innerHTML=`<p class="gz-tip">Высота ${fmt(r.v,1)} м · уклон ${fmt(r.slope,1)}%</p><button id="gzVisitElev">Проверить на месте</button>`;
     $('gzVisitElev').onclick=()=>routePoint(g.points[i],'Рельеф · '+fmt(r.v,1)+' м')
   })});
   for(const [id,key] of [['gzHeight','v'],['gzSlope','slope']])$(id).onclick=()=>{mode=key;$('gzHeight').setAttribute('aria-pressed',mode==='v');$('gzSlope').setAttribute('aria-pressed',mode==='slope');paint()};
   const btn=$('gzDem'),info=$('gzReliefHint');
   btn.onclick=async()=>{btn.disabled=true;info.textContent='Получаем высоты и рассчитываем уклоны…';try{
     values=await dem(g,AbortSignal.timeout(35000));if(!btn.isConnected)return;
     info.textContent='Готово · '+values.filter(Boolean).length+' точек с высотами';$('gzElevCsv').disabled=false;paint();
   }catch{info.textContent='Источник высот не ответил. Проверьте подключение и повторите загрузку.'}finally{btn.disabled=false}};
   $('gzElevCsv').onclick=()=>csv('GeoZoning-elevation',[['Долгота','Широта','Высота, м','Уклон, %'],...values.flatMap((r,i)=>r?[[...g.points[i],r.v,r.slope]]:[])]);
 }


 function land(f,root){
   const a=data(f),activity=['Посев','Уборка урожая','Обработка растений','Внесение удобрений','Полив'];
   root.innerHTML=`<div class="gz-card">${row('История использования',jump('yield','Сравнить сезоны'))}
   <div class="gz-row"><label>Год проверки <select id="gzLandYear">${yrOpts(Y,Y)}</select></label>${jump('inspect','Проверить на месте')}</div>
   <div id="landSignal"></div><form id="gzUse" class="gz-inputs"><label>Дата<input type="date" name="date" min="2000-01-01" value="${today()}" max="${today()}" required></label>
   <label>Использование<select name="use">${['Пашня','Залежь','Пар','Пастбище','Сенокос','Многолетние насаждения','Признаки зарастания','Другое'].map(s=>opt(s,s)).join('')}</select></label>
   <label>Основание<input name="note" maxlength="250" required placeholder="Осмотр, культура, документ"></label><button class="primary">Записать</button></form>
   <div id="gzUsage"></div><button id="gzLandCsv">История в CSV</button></div>
   <div class="gz-card">${row('Изменения границы','<button id="gzSaveOutline">Сохранить текущий контур</button>')}<div class="gz-flex"><label>Контур для сравнения<select id="gzReference"></select></label><button id="gzImportOutline">Сравнить с GeoJSON</button><input id="gzCompareFile" type="file" accept=".json,.geojson" hidden></div>
   ${mapbox('<div id="gzDiff"></div>')}<p>Светлая линия показывает текущую границу, оранжевая — выбранную версию. При правке контур сохраняется автоматически. Импорт для сравнения оставляет рабочее поле без изменений.</p></div>`;
   let before=null,borderRef;
   function showUsage(){
     const obs=Object.values(cacheRows(f)),year=$('gzLandYear').value,events=a.usage.concat(a.harvest.filter(r=>r.verified).map(r=>({date:r.year+'-01-01',type:'Уборка урожая',note:r.crop+' · '+fmt(r.rate)+' т/га',onlyYear:true})),f.journal.map(r=>({...r,origin:'Журнал'})),f.rotation.map(r=>({date:r.year+'-01-01',type:'Севооборот',note:r.crop,onlyYear:true}))).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
     const active=events.filter(r=>String(r.date).startsWith(year)),r=A.growth(obs.filter(r=>r.date.startsWith(year)));
     const use=active.some(r=>activity.includes(r.type)||r.onlyYear||['Пашня','Пастбище','Сенокос','Многолетние насаждения','Пар'].includes(r.type));
     const text=active.some(r=>r.type==='Признаки зарастания')?'Есть запись о признаках зарастания':r.flag&&!use?'Возможное зарастание · нужен осмотр':r.total<3?'Для оценки нужны снимки за три месяца':r.flag?'Устойчивая растительность · сверьте вид использования':'Сигнал устойчивого высокого NDVI не выявлен';
     $('landSignal').innerHTML=`<div class="gz-tip"><b>${text}</b><p>${year} г. · ${r.high} из ${r.total} месяцев с NDVI от 0,50. ${use?'Есть данные о землепользовании.':'Нет подтверждённых записей о работах или культуре.'}</p><p>Предварительный признак — три месяца с NDVI от 0,50 при покрытии от 70% и отсутствии сведений об использовании. Посевы и естественная растительность могут выглядеть одинаково. Вывод о нарушении по этим данным сделать нельзя.</p></div>`;
     $('gzUsage').innerHTML=events.map(r=>`<div class="gz-line"><time>${esc(r.onlyYear?r.date.slice(0,4):day(r.date))}</time><b>${esc(r.type)}</b><span>${esc(r.note)}</span></div>`).join('')||'<p>Запишите способ использования. Здесь также появятся работы из журнала и севооборот.</p>';
     $('gzLandCsv').onclick=()=>csv('GeoZoning-land',[['Дата','Событие','Основание'],...events.map(r=>[r.onlyYear?r.date.slice(0,4):r.date,r.type,r.note]),...obs.map(r=>[r.date,'NDVI',r.mean])]);
   }
   $('gzLandYear').onchange=showUsage;showUsage();
   $('gzUse').onsubmit=e=>{e.preventDefault();const p=new FormData(e.target),date=p.get('date');if(!p.get('note').trim())return;
     a.usage.unshift({date,type:p.get('use'),note:p.get('note').trim()});if(!commit()){a.usage.shift();return}e.target.reset();$('gzLandYear').value=date.slice(0,4);showUsage()};
   function diff(){
     const o=a.outlines[+$('gzReference').value],g=o?.g;
     before?.remove();before=null;
     if(!g){$('gzDiff').innerHTML='<h3>Текущий контур</h3><p>'+fmt(+f.area)+' га. Загрузите прежнюю границу или сохраните эту версию перед правкой.</p>';return}
     if(map&&mapPage==='land'){
       before=L.geoJSON(g,{color:'#ff9d42',fillOpacity:.08,weight:3,dashArray:'8 5'}).addTo(map);
       map.fitBounds(before.getBounds().extend(borderRef.getBounds()),{padding:[25,25]});
     }
     const ha=C.area(g.coordinates[0]),cur=C.area(f.geometry.coordinates[0]);
     const estimate=(p,q)=>{const gr=A.grid(p,C,5,140),all=gr.points.filter((v,i)=>gr.mask[i]);return all.length?C.area(p.coordinates[0])*all.filter(x=>!C.inside(x,q.coordinates[0])).length/all.length:null};
     const add=estimate(f.geometry,g),lost=estimate(g,f.geometry);
     $('gzDiff').innerHTML=`<h3>${esc(o.label)}</h3>${metrics([['Ранее, га',fmt(ha)],['Сейчас, га',fmt(cur)],['Разница, га',fmt(cur-ha,3)],['Прибавилось ≈ га',fmt(add)],['Выбыло ≈ га',fmt(lost)]])}<p>Прирост и выбытие оценены по сетке. Результат зависит от точности обводки.</p><button id="gzBoundFile">Скачать обе границы</button>`;
     $('gzBoundFile').onclick=()=>download(new Blob([JSON.stringify({type:'FeatureCollection',features:[g,f.geometry].map((geometry,i)=>({type:'Feature',properties:{version:i?'current':'reference'},geometry}))})],{type:'application/geo+json'}),'GeoZoning-borders.geojson')
   }
   function refreshList(){$('gzReference').innerHTML=a.outlines.map((o,i)=>opt(i,day(o.date)+' · '+o.label)).join('')||opt('','Нет сохранённых версий');diff()}
   const add=(g,label)=>{a.outlines.unshift({g,label,date:today()});if(!commit()){a.outlines.shift();return}refreshList()};
   $('gzReference').onchange=diff;$('gzSaveOutline').onclick=()=>add(structuredClone(f.geometry),'Сохранённая версия');
   $('gzImportOutline').onclick=()=>$('gzCompareFile').click();
   $('gzCompareFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>2e6)throw Error();const g=C.validate(JSON.parse(await file.text()));if(f===field()&&page()==='land')add(g,file.name.slice(0,85))}catch{notify('Нужен GeoJSON с одной границей WGS84 без отверстий, до 2 МБ.')}};
   refreshList();setupMap(f,(m,ref)=>{borderRef=ref;diff()});
 }
 function forecast(f,root){
   const a=data(f);
   root.innerHTML=`<div class="gz-card">${row('Оценка по истории уборок','<button id="gzToCosts">К экономике →</button>')}
   <div class="gz-inputs"><label>Культура<input id="gzCrop" list="gzCrops" maxlength="80" placeholder="Например, озимая пшеница" value="${esc(f.crop||a.harvest[0]?.crop)}"></label><datalist id="gzCrops">${[...new Set(a.harvest.map(r=>r.crop))].map(s=>opt(s,s)).join('')}</datalist>
   <label>Год прогноза<select id="gzTarget">${yrOpts(Y+1)}</select></label></div><div id="gzPrediction"></div></div>
   <div class="gz-card">${row('Фактические сборы','<button id="gzHarvestExport">Скачать CSV</button>')}
   <form class="gz-inputs" id="gzHarvest"><label>Год уборки<select name="year">${yrOpts(Y-1,Y)}</select></label>
   <label>Культура<input name="crop" maxlength="80" required placeholder="Культура этого года" value="${esc(f.crop)}"></label>
   <label>Убрано, га<input type="number" step="any" min="0.001" required name="area" value="${esc(f.area)}"></label>
   <label>Собрано, т<input type="number" step="any" min="0" required name="tons"></label>
   <label class="gz-check"><input type="checkbox" required name="verified">Сверено с учётом хозяйства</label><button class="primary">Сохранить сбор</button></form>
   <div id="gzHistory"></div></div>
   <details class="gz-card"><summary>Как проверяется прогноз</summary><p>Базовый прогноз равен среднему до пяти последних подтверждённых урожаев одной культуры на том же поле до выбранного года. Нужны три разных года. Для проверки последовательно предсказываем каждый год начиная с третьего только по более ранним данным. Показываем среднюю абсолютную ошибку, а также размах фактических значений. Это ориентир для планирования. Погода будущего сезона и изменения технологии в модель не входят.</p></details>`;
   $('gzToCosts').onclick=()=>{GZgo('field');H.open('costs')};
   function paint(){
     const crop=$('gzCrop').value.trim(),y=+$('gzTarget').value,r=A.forecast(a.harvest,crop,y);
     $('gzPrediction').innerHTML=r.rate==null?`<div class="gz-empty"><b>Подтверждённые сезоны · ${r.n} из 3</b><p>${!crop?'Укажите культуру. ':''}Добавьте данные ещё за ${3-r.n} ${r.n===2?'сезон':'сезона'} до ${y} года. Учитываются данные только этого поля и культуры.</p></div>`:`<div class="gz-forecast"><div class="gz-over">БАЗОВЫЙ ПРОГНОЗ · ${y}</div><h2>${fmt(r.rate)} т/га</h2><p>${esc(crop)} · ${f.area?fmt(r.rate*+f.area)+' т на '+fmt(+f.area)+' га':'Уточните площадь для оценки сбора'}</p><button id="gzApplyRate">Перенести в экономику на ${y} год</button></div>
     ${metrics([['Фактический диапазон',fmt(r.low)+' – '+fmt(r.high),'т/га за последние сезоны'],['Средняя ошибка',fmt(r.mae)+' т/га','Проверок на прошлых годах · '+r.tests],['Учтено сезонов',Math.min(5,r.n),'Из '+r.n+' подтверждённых']])}<p>Ориентировочная средняя урожайность по прошлым сборам. Надёжность оценки зависит от объёма истории.</p>`;
     if($('gzApplyRate'))$('gzApplyRate').onclick=()=>{if(a.plans[y]?.rate&&!confirm('Заменить урожайность в плане на '+y+' год?'))return;
       setBudgetYear(y);$('calcRate').value=r.rate.toFixed(3);$('calcRate').dispatchEvent(new Event('input',{bubbles:true}));$('gzToCosts').click()};
     $('gzHistory').innerHTML=a.harvest.map((r,i)=>`<div class="gz-line"><time>${r.year}</time><b>${esc(r.crop)}</b><span>${fmt(r.tons)} т / ${fmt(r.area)} га</span><strong>${fmt(r.rate)} т/га</strong><button data-rm="${i}">Убрать</button></div>`).join('')||'<p>Сохранённые сборы появятся здесь. Пробы отдельных точек не заменяют итог уборки.</p>';
     $('gzHarvestExport').disabled=!a.harvest.length;
   }
   $('gzHistory').onclick=e=>{const b=e.target.closest('[data-rm]');if(!b||!confirm('Убрать этот сбор из истории?'))return;a.harvest.splice(+b.dataset.rm,1);commit();paint()};
   $('gzHarvestExport').onclick=()=>csv('GeoZoning-harvest',[['Год','Культура','га','т','т/га'],...a.harvest.map(r=>[r.year,r.crop,r.area,r.tons,r.rate])]);
   $('gzHarvest').onsubmit=e=>{
     e.preventDefault();const p=new FormData(e.target),year=+p.get('year'),area=+p.get('area'),crop=p.get('crop').trim(),tons=+p.get('tons'),rate=tons/area;
     if(!crop||!Number.isFinite(rate)||rate>500)return notify('Проверьте культуру, тонны и площадь.');
     if(!f.name&&!f.geometry)return notify('Назовите поле в паспорте или добавьте границу.');
     const pos=a.harvest.findIndex(r=>r.year===year&&A.norm(r.crop)===A.norm(crop));
     if(pos>=0&&!confirm('Обновить фактический сбор этой культуры за '+year+' год?'))return;
     const prior=a.harvest;a.harvest=[...prior.filter((_,i)=>i!==pos),{year,crop,area,tons,rate,verified:true}].sort((a,b)=>b.year-a.year);
     if(!commit()){a.harvest=prior;return}
     $('gzCrops').innerHTML=[...new Set(a.harvest.map(r=>r.crop))].map(s=>opt(s,s)).join('');$('gzCrop').value=crop;const form=e.target.elements;form.tons.value='';form.verified.checked=false;form.year.value=String(Math.max(2000,year-1));paint()
   };
   $('gzTarget').onchange=paint;$('gzCrop').oninput=paint;paint();
 }


 async function photo(file){
   if(!file?.size)return null;
   if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>30*1024*1024)throw Error('Выберите JPG, PNG или WebP до 30 МБ.');
   const im=await createImageBitmap(file),ratio=Math.min(1,1280/Math.max(im.width,im.height));
   const c=document.createElement('canvas');c.width=Math.round(im.width*ratio);c.height=Math.round(im.height*ratio);c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close();return c.toDataURL('image/jpeg',.79)
 }
 function inspection(f,root){
   const a=data(f),g=f.geometry,pre=target?.field===f.id?target:null;target=null;
   let pin=null,chosen=pre?.ll||null,reason=pre?.reason||'',origin='map',markers=[];
   root.innerHTML=`<div class="gz-card">${row('План выезда','<button id="gzPlan">Подобрать точки по снимку</button>')}
   <div class="gz-flex"><button id="gzTrack" class="primary">Включить GPS</button><button id="gzHere" disabled>Я на месте</button>${jump('satellite','Спутник')}</div>
   <p role="status" id="gzLocation">GPS включается по вашему запросу. Можно выбрать место вручную на карте.</p>
   ${mapbox('<div class="gz-over">ТОЧКИ ОСМОТРА</div><div id="gzStops"></div><div id="gzSelected" class="gz-tip"></div>')}
   <p>Местоположение используется в этой вкладке до выхода из раздела. Заметки и уменьшенные фото хранятся на устройстве. Точки спутника привязаны к дате снимка.</p></div>
   <div class="gz-card" id="gzVisit">${row('Наблюдение в точке')}<form id="gzVisitForm">
   <div class="gz-inputs"><label>Дата<input type="date" name="date" min="2000-01-01" required value="${today()}" max="${today()}"></label>
   <label>Результат<select name="result">${['Без отклонений','Редкие всходы','Сорняки','Переувлажнение','Пересушено','Уплотнение','Повреждения','Нужна повторная проверка','Другое'].map(x=>opt(x,x,x==='Нужна повторная проверка')).join('')}</select></label>
   <label>Фото с места<input name="image" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"></label>
   <label>Задача<select name="task" id="gzAssigned"></select></label></div>
   <label>Заметка<textarea name="note" rows="2" maxlength="1500" placeholder="Что увидели, что проверить повторно"></textarea></label>
   <details id="gzProbe"><summary>Добавить пробу урожайности</summary><div class="gz-inputs">
   <label>Площадь пробы, м²<input name="area" type="number" step="any" min="0.001" placeholder="10"></label>
   <label>Масса, кг<input name="kg" type="number" step="any" min="0" placeholder="4"></label>
   <label>Влажность, % <input name="moisture" type="number" min="0" max="99.9" step="any" placeholder="Необязательно"></label>
   <label>Базисная влажность, % <input name="base" type="number" min="0" max="99.9" step="any" placeholder="Для пересчёта"></label></div><p id="gzProbeResult">Оценка относится только к пробной площади. Для пересчёта заполните оба поля влажности.</p></details>
   <div class="gz-row"><button type="submit" class="primary">Сохранить осмотр</button><span id="gzVisitStatus" role="status"></span></div></form></div>
   <div class="gz-card">${row('Журнал точек','<button id="gzVisitCSV">Скачать CSV</button>')}<div id="gzVisitList"></div></div>`;
   const form=$('gzVisitForm'),status=$('gzLocation'),track=$('gzTrack');
   const rate=()=>{
     const {area,kg,moisture,base}=form.elements;
     if(!area.value&&!kg.value&&!moisture.value&&!base.value)return null;
     if(!area.value||!kg.value||!!moisture.value!==!!base.value||+area.value<=0||![area,kg,moisture,base].every(el=>el.validity.valid))return NaN;
     return +kg.value*10/(+area.value)*(moisture.value?(100-moisture.value)/(100-base.value):1);
   };
   form.oninput=()=>{const v=rate();$('gzProbeResult').textContent=v===null?'Масса в килограммах с измеренной площади.':Number.isFinite(v)?fmt(v)+' т/га по этой пробе'+(form.elements.base.value?' с поправкой на влажность':' при фактической влажности'):'Укажите массу и площадь. Влажность заполняйте парой или оставьте оба поля пустыми.'};
   function select(ll,title,kind='map',fly=true){
     if(!validLL(ll)||!C.inside(ll,g.coordinates[0])){status.textContent='Точка за пределами выбранного контура. Выберите место внутри поля.';return}
     chosen=ll;reason=title;origin=kind;
     if(map){pin?.remove();pin=L.circleMarker([ll[1],ll[0]],{radius:10,color:'#fff',weight:3,fillColor:'#f39232',fillOpacity:1}).addTo(map);if(fly)map.panTo([ll[1],ll[0]])}selected()
   }
   function selected(){
     $('gzSelected').innerHTML=chosen?`<b>${esc(reason)}</b><p>${chosen[1].toFixed(6)}, ${chosen[0].toFixed(6)}${position?' · до точки '+fmt(A.distance(position,chosen),0)+' м':''}</p><button id="gzToNote">Записать результат ↓</button>`:'Нажмите на карту или выберите точку из плана.';
     if($('gzToNote'))$('gzToNote').onclick=()=>$('gzVisit').scrollIntoView({block:'start',behavior:'smooth'});
   }
   function stops(){
     markers.forEach(x=>x.remove());markers=[];
     const visits=f.visits||[];
     $('gzStops').innerHTML=(visits.length?'<p>'+day(f.visitsDate)+(f.visitsDate!==f.shot?.date?' · точки с другой даты':'')+'</p>':'<p>Пока нет точек. Выберите место вручную или подберите точки со спутника.</p>')+
       visits.map((p,i)=>`<button data-stop="${i}"><b>${i+1}</b> NDVI ${fmt(p.ndvi,3)} <small>${a.surveys.some(x=>x.date>=f.visitsDate&&A.distance(p.ll,x.ll)<10)?'Осмотрено':'Выбрать'}</small></button>`).join('');
     if(map)for(const [i,p] of visits.entries())markers.push(L.marker([p.ll[1],p.ll[0]],{icon:L.divIcon({className:'gz-pin',html:String(i+1),iconSize:[30,30]}),title:'Точка '+(i+1)}).on('click',()=>select(p.ll,'Точка '+(i+1),'plan')).addTo(map));
     const prior=$('gzAssigned').value;$('gzAssigned').innerHTML=opt('','Без задачи')+f.tasks.filter(t=>!t.done).map(t=>opt(t.id,'Завершить · '+t.title,t.id===prior)).join('');
   }
   $('gzPlan').onclick=()=>{if(!same(f.geometry,S.snapshot().geometry)||!S.pointPlan()){notify('Откройте снимок выбранного поля на спутниковой карте.');return}stops()};
   $('gzStops').onclick=e=>{const b=e.target.closest('[data-stop]');if(!b)return;const i=+b.dataset.stop;select(f.visits[i].ll,'Точка '+(i+1),'plan')};
   function stop(){if(tracker!=null)navigator.geolocation?.clearWatch(tracker);tracker=null;userPin?.remove();position=null;track.textContent='Включить GPS';$('gzHere').disabled=true;selected()}
   track.onclick=()=>{
     if(tracker!=null){stop();status.textContent='GPS выключен.';return}
     if(!navigator.geolocation||!window.isSecureContext){status.textContent='GPS недоступен. Откройте HTTPS или выберите точку на карте.';return}
     track.textContent='Выключить GPS';status.textContent='Ожидаем координаты…';
     tracker=navigator.geolocation.watchPosition(({coords:c})=>{
       if(!track.isConnected||tracker==null)return;
       position=[c.longitude,c.latitude];accuracy=c.accuracy;
       const inside=C.inside(position,g.coordinates[0]);$('gzHere').disabled=!inside;
       status.textContent=(inside?'Вы внутри поля':'Вы вне контура')+' · точность GPS ±'+fmt(accuracy,0)+' м. '+(inside?'Нажмите «Я на месте», чтобы выбрать позицию.':'Координаты можно выбрать вручную.');
       userPin?.remove();if(map&&inside)userPin=L.circleMarker([position[1],position[0]],{radius:7,color:'white',fillColor:'#2264ee',fillOpacity:1}).addTo(map);selected()
     },err=>{if(!track.isConnected)return;stop();status.textContent=err.code===1?'Доступ к GPS закрыт. Выберите точку вручную.':'Не удалось определить место. Повторите или укажите точку вручную.'},{enableHighAccuracy:true,timeout:18000,maximumAge:5000});
   };
   let fixAccuracy=null;
   $('gzHere').onclick=()=>{if(position){fixAccuracy=accuracy;select(position.slice(),'Позиция GPS','GPS')}};
   function logs(){
     $('gzVisitCSV').disabled=!a.surveys.length;
     $('gzVisitList').innerHTML=a.surveys.map((p,i)=>`<article class="gz-log"><div><b>${day(p.date)} · ${esc(p.result)}</b><small>${esc(p.reason)} · ${p.ll[1].toFixed(6)}, ${p.ll[0].toFixed(6)} ${p.accuracy?' · ±'+fmt(p.accuracy,0)+' м':''}</small><p>${esc(p.note)} ${p.rate==null?'':fmt(p.rate)+' т/га по пробе'}</p><button data-show="${i}">На карте</button></div>${p.photo?`<a id="gzP${i}" download="осмотр-${p.date}.jpg"></a>`:''}</article>`).join('')||'<p>Сохранённые осмотры появятся здесь и в журнале работ.</p>';
     a.surveys.forEach(async(p,i)=>{if(!p.photo)return;const el=$('gzP'+i);try{const src=await db(asset(f,p.photo));if(!src)throw Error();const img=new Image();img.src=src;img.alt='Скачать фотографию осмотра';el.href=src;el.append(img)}catch{el.textContent='Фото недоступно'}});
   }
   $('gzVisitList').onclick=e=>{const b=e.target.closest('[data-show]');if(!b)return;const p=a.surveys[+b.dataset.show];select(p.ll,p.reason);$('gzMap').scrollIntoView({block:'center'})};
   $('gzVisitCSV').onclick=()=>csv('GeoZoning-surveys',[['Дата','Долгота','Широта','Источник','Точность GPS, м','Результат','Запись','м²','кг','Влажность','Базис','т/га'],...a.surveys.map(p=>[p.date,...p.ll,p.origin,p.accuracy,p.result,p.note,p.area,p.kg,p.moisture,p.base,p.rate])]);
   form.onsubmit=async e=>{
     e.preventDefault();const p=new FormData(form),v=rate(),msg=$('gzVisitStatus'),btn=form.querySelector('[type=submit]');
     if(!chosen||!C.inside(chosen,g.coordinates[0])){msg.textContent='Выберите точку внутри поля.';return}
     if(Number.isNaN(v)){msg.textContent='Проверьте параметры пробы.';$('gzProbe').open=true;return}
     const r={id:uid(),date:p.get('date'),ll:chosen.slice(),origin,reason,result:p.get('result'),note:p.get('note').trim(),rate:v,accuracy:origin==='GPS'?fixAccuracy:null};
     for(const k of ['area','kg','moisture','base'])r[k]=p.get(k)===''?null:+p.get(k);
     btn.disabled=true;
     try{
       const src=await photo(p.get('image'));if(src){r.photo=uid();await db(asset(f,r.photo),src)}
       if(f!==field()||!form.isConnected)return;
       const task=f.tasks.find(t=>t.id===p.get('task'));
       a.surveys.unshift(r);if(task)task.done=true;
       f.journal.unshift({id:Date.now(),date:r.date,type:'Осмотр поля',note:[r.reason,r.result,r.note,r.ll.slice().reverse().map(v=>v.toFixed(5)).join(', '),v===null?'':fmt(v)+' т/га по пробе'].filter(Boolean).join(' · ')});
       if(!F.persist()){a.surveys.shift();f.journal.shift();if(task)task.done=false;msg.textContent='Не удалось сохранить. Освободите место в браузере и повторите.';return}
       F.refresh();H.refresh();form.reset();form.oninput();logs();stops();msg.textContent='Осмотр сохранён в журнале поля.';notify('Осмотр сохранён');
     }catch(err){msg.textContent=err.message||'Запись не сохранена. Проверьте свободное место.'}finally{btn.disabled=false}
   };
   setupMap(f,()=>{map.on('click',e=>select([e.latlng.lng,e.latlng.lat],'Точка на карте','map',false));stops();if(chosen)select(chosen,reason)});
   selected();stops();logs();
 }
 const pages={stability,terrain,land,forecast,inspect:inspection};let currentRoot=null,lastField;
 function draw(){
   const f=field(),k=page();initField(f);closeMap();
   if(currentRoot){currentRoot.replaceChildren();currentRoot.onchange=null;currentRoot=null}
   if(k==='yield'){seasonsChart();return}
   if(!pages[k])return;
   const root=currentRoot=screen(k);root.classList.add('gz');
   if(!f.geometry&&k!=='forecast'){root.innerHTML=empty();return}
   if(k==='forecast'&&!f.name&&!f.geometry){root.innerHTML=empty();return}
   pages[k](f,root)
 }
 function refresh(f){
   const a=data(f);
   if(page()==='home')overviewPaint(f);
   finance(f);
   if($('fieldScoutHost'))$('fieldScoutHost').hidden=!!f.geometry&&!state.result;
   $('gzSampleText').textContent=f.geometry?`Для этого поля сохранено проб с координатами — ${a.surveys.filter(x=>x.rate!=null).length}. Выберите точку на карте или используйте GPS.`:'Добавьте контур для проб с координатами. Для замеров по фото используйте форму ниже.';
   if(!state.result&&f.geometry){$('fieldSampleState').textContent=String(a.surveys.filter(x=>x.rate!=null).length);$('fieldSampleState').nextElementSibling.textContent='Проб с координатами'}
   else $('fieldSampleState').nextElementSibling.textContent='Участков с пробами урожайности';
   $('fieldCostState').title='Сезон '+f.budgetYear;
   if(lastField!==f.id){lastField=f.id;seasonMessage=''}
 }
 window.GZA={budget,initField,refresh,saveBoundary,exportData,importData};
 document.addEventListener('gz:active',()=>{job?.abort();seasonMessage='';queueMicrotask(draw)});
 document.addEventListener('gz:page',()=>{if(!currentRoot||currentRoot!==screen(page()))draw()});
 document.addEventListener('gz:season',()=>{if(page()==='yield')queueMicrotask(seasonsChart)});
 document.addEventListener('click',e=>{if(e.target.closest('[data-tour]'))$('homeDemo').click()});
 window.addEventListener('pagehide',()=>{if(tracker!=null){navigator.geolocation?.clearWatch(tracker);tracker=null}});
 window.addEventListener('pageshow',e=>{if(e.persisted)draw()});
 $('helpButton').addEventListener('click',e=>{
   if(!pages[page()])return;e.stopImmediatePropagation();
   const help=document.createElement('dialog');help.className='farm-dialog gz';help.innerHTML=row('Как работать с полем','<button>Закрыть</button>')+'<p>Выберите поле вверху. В сезонности сравните одинаковые месяцы. В зонах стабильности нажмите на участок карты, чтобы выбрать точку осмотра. Сохраните заметку и фото в разделе GPS. В надзоре укажите способ использования, а для прогноза внесите проверенные сборы.</p><p>Поля и фото хранятся в этом браузере. В разделе «Мои поля» скачайте резервную копию для переноса на другое устройство.</p>';document.body.append(help);help.querySelector('button').onclick=()=>help.close();help.onclose=()=>help.remove();help.showModal()
 },true);
 for(const [k,l] of Object.entries(labels)){const el=nav.querySelector('[data-page-link="'+k+'"]');el.setAttribute('aria-label',l)}
 initField(field());F.refresh();H.refresh();draw()
})();

/* GeoZoning • farm workspace. Satellite metadata and photo projects stay on this device. */
'use strict';
(()=>{
 const hub=GeoZoningFieldHub,sat=GZsat,core=FarmCore,esc=escapeHTML,go=GZgo;
 const practice=new URLSearchParams(location.search).get('demo')==='1';
 const q=s=>document.querySelector(s),key=practice?'gz-demo-v9':'gz-farm-v9',today=()=>{
   const now=new Date();return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
 };
 if(practice)q('.pagehead').insertAdjacentHTML('afterend','<div class="farm-practice">Учебный режим · поля и журнал доступны только в этой вкладке. Фото хранятся до перезагрузки. <a href="?v=1001#home">Вернуться в хозяйство</a></div>');
 const temporaryPhotos=new Map(); // Учебные фотографии не попадают в основное хранилище.
 const fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('ru-RU',{maximumFractionDigits:d}):'—';
 const money=n=>Number.isFinite(n)?fmt(n,0)+' ₽':'—',day=s=>s?new Date(s+'T12:00:00').toLocaleDateString('ru-RU'):'—';
 const fresh=(name='')=>({id:crypto.randomUUID(),name,crop:'',stage:'unknown',area:'',geometry:null,shot:null,seasons:{},history:[],journal:[],costs:[],tasks:[],visits:[],rotation:[],rate:'',price:''});
 const fieldName=f=>f.name||'Новое поле',area=g=>String(Number(SatelliteCore.area(g.coordinates[0]).toFixed(2)));
 const read=(k,fallback)=>{try{return JSON.parse((practice?sessionStorage:localStorage).getItem(k))??fallback}catch{return fallback}};
 const saved=read(key,[]),archived=saved.filter(f=>f.archived),fields=saved.filter(f=>!f.archived);
 if(practice)for(const f of saved){
   f.photo=false;
   for(const s of f.agro?.surveys||[])delete s.photo;
 }
 if(!practice&&!saved.length){
   const old=hub.initial();
   if(old.costs.length||old.journal.length||old.area)fields.push({...fresh('Журнал до обновления'),...old});
   for(const entry of read('pole-satellite-fields-v1',[])){
     try{const g=SatelliteCore.validate(entry.geometry);fields.push({...fresh(entry.name),geometry:g,area:area(g)})}catch{}
   }
 }
 let active=fields.find(f=>f.id===read(key+'-active',''))||fresh(),switching=false,writing=null,scan=null,saveTimer,photoRevision=0;
 const known=()=>fields.includes(active),remember=()=>{if(!known())fields.push(active)};
 function persist(){
   if(!known()&&(active.name||active.crop||active.geometry||active.costs.length||active.journal.length||active.tasks.length||active.agro?.surveys?.length||active.agro?.harvest?.length||active.area||active.rotation.length||active.rate||active.price||active.sow||active.stage!=='unknown'))remember();
   try{
     const storage=practice?sessionStorage:localStorage;
     storage.setItem(key,JSON.stringify(fields.concat(archived)));
     storage.setItem(key+'-active',JSON.stringify(known()?active.id:''));
     return true;
   }catch{toast('Не удалось сохранить данные. Выгрузите копию хозяйства.');return false}
 }
 function photoDb(id,project){
   if(practice){if(project)temporaryPhotos.set(id,structuredClone(project));return Promise.resolve(structuredClone(temporaryPhotos.get(id)))}
   return new Promise((ok,fail)=>{
     const req=indexedDB.open('gz-projects',1);
     req.onupgradeneeded=()=>req.result.createObjectStore('photos');
     req.onerror=()=>fail(req.error);
     req.onsuccess=()=>{
       const db=req.result,tx=db.transaction('photos',project?'readwrite':'readonly'),store=tx.objectStore('photos');
       const r=project?store.put(project,id):store.get(id);
       tx.oncomplete=()=>{db.close();ok(r.result)};tx.onabort=()=>{db.close();fail(tx.error)};
     }
   })
 }
 async function storePhoto(f=active){
   if(f!==active||!state.source)return;
   const version=photoRevision,project=packProject();
   writing=photoDb(f.id,project);
   await writing;f.photo=true;persist();if(f===active&&version===photoRevision)projectDirty=false;
 }
 function dirty(){
   if(switching||!active.photo)return;
   photoRevision++;clearTimeout(saveTimer);
   saveTimer=setTimeout(()=>{if(!state.busy&&state.result&&!state.drawing)storePhoto().catch(()=>toast('Не удалось обновить сохранённое фото. Скачайте проект.'))},650);
 }
 async function saveActive(){
   if(!active.geometry&&!active.name&&!state.result&&!known())return openNew();
   if(!active.name)active.name=state.demo?'Учебный пример':state.name||'Поле '+(fields.length+1);
   remember();persist();syncInputs();refresh();
   try{
     if(state.source)await storePhoto();
     if(persist())toast(practice?'Учебное поле сохранено во вкладке.':'Поле сохранено в этом браузере'+(state.source?' вместе с фото и замерами.':'.'));
     refresh();
   }catch(e){toast('Фото не сохранено. Завершите анализ и скачайте проект.')}
 }
 function summary(){
   const f=active,s=f.shot,total=state.result?.regions?.length||0,n=Object.values(cornData.records).filter(a=>a.length).length;
   $('fieldHubTitle').textContent=fieldName(f);
   $('fieldPassportName').textContent=f.name||'Не указано';
   $('fieldPassportCrop').textContent=f.crop||'Не указана';
   $('fieldPassportDate').textContent=s?day(s.date):day($('surveyDate').value);
   $('fieldPassportEntries').textContent=f.journal.length+f.costs.length;
   $('fieldMapState').textContent=total?total+' зон':s&&s.mean!=null?'NDVI '+fmt(s.mean,2):f.geometry?'Контур готов':'Нет данных';
   $('fieldMapHint').textContent=[f.area?f.area+' га':'',s?s.source+' · '+day(s.date):'',total?state.demo?'Учебное фото':'Анализ фото':''].filter(Boolean).join(' · ')||'Добавьте границу или снимок';
   $('fieldSampleState').textContent=total?n+' / '+total:'—';$('fieldDoneState').textContent=f.journal.length;
   const task=f.tasks.filter(t=>!t.done).sort((a,b)=>a.date.localeCompare(b.date))[0];
   const next=task?['Запланирован выезд',task.title+' · '+day(task.date),'work','Открыть задачи']:
     s&&core.age(s.date)>30?['Выберите свежий снимок','Наблюдение от '+day(s.date)+' подходит для исторического сравнения.','satellite','К снимкам']:
     total&&!n?['Добавьте полевые замеры','Оцените урожайность участков по фактическим пробам.','yield','Ввести замеры']:
     s?['Проверьте выбранные участки','Сравните даты и зафиксируйте результат выезда в журнале.','work','Записать осмотр']:
     f.geometry?['Откройте снимок','Подберите дату с хорошей видимостью поля.','satellite','Открыть карту']:
     total?['Запишите наблюдения','Сохраните результаты полевой проверки.','work','Открыть журнал']:
     ['Добавьте поле','Обведите границу или загрузите снимок.','new','Добавить поле'];
   $('fieldNextTitle').textContent=next[0];$('fieldNextText').textContent=next[1];
   const a=$('fieldNextAction');a.textContent=next[3]+' →';a.href='#'+next[2];
   a.onclick=e=>{e.preventDefault();e.stopPropagation();if(next[2]==='work')hub.open('work');else if(next[2]==='new')openNew();else{go(next[2]);if(next[2]==='yield')sat.selectAnalytics(true);else sat.tab('settings')}};
 }
 const monitor=$('page-monitor');
 monitor.innerHTML=`<div class="farm-banner"><div><div class="farm-overline">ОБЗОР ХОЗЯЙСТВА</div><div id="farmTotals"></div></div><div class="farm-acts"><button id="farmScan">Обновить снимки</button><button class="primary" data-new>＋ Добавить поле</button></div></div>
 <section class="farm-box farm-table"><div class="farm-row"><h2>Поля</h2><input id="farmSearch" type="search" aria-label="Поиск поля" placeholder="Название или культура"><select id="farmSort" aria-label="Сортировка"><option value="priority">По приоритету</option><option value="name">По названию</option><option value="area">По площади</option></select></div>
 <p id="farmProgress" role="status"></p><div id="farmList"></div>
 <details id="farmShelf" hidden><summary id="farmShelfTitle"></summary><div id="farmShelfList"></div></details>
 <div class="farm-row farm-foot"><span>Данные хранятся в этом браузере</span><button id="farmBackup">Скачать копию</button><button id="farmImport">Импорт копии</button><input id="farmFile" type="file" accept=".json" hidden></div></section>
 <div class="farm-box"><div class="farm-row"><h3>Календарь выездов</h3><button data-task>＋ Назначить осмотр</button></div><div id="farmAgenda"></div></div>
 <details class="farm-box"><summary>Как устроен мониторинг</summary><p>Обновление проверяет последние 90 дней для всех сохранённых границ, кроме примеров. Оно работает, пока вкладка открыта. Координаты области поиска передаются открытым каталогам. Новые снимки не заменяют выбранную вручную дату на карте.</p><p>В списке показано последнее наблюдение. Разница средних NDVI за две даты с покрытием от 80% служит ориентиром. Для сравнения общих пикселей откройте карту. В период роста спад от 0,10 получает высокий приоритет, от 0,04 — обычный. После 30 дней наблюдение считается архивным. Причину определяют на месте.</p></details>`;
 const dialog=document.createElement('dialog');dialog.className='farm-dialog';document.body.append(dialog);
 function modal(title,html){
   dialog.innerHTML=`<div class="farm-row"><h2>${title}</h2><button aria-label="Закрыть" id="farmClose">×</button></div>${html}`;
   $('farmClose').onclick=()=>dialog.close();dialog.showModal();
 }
 function openNew(){
   modal('Добавить поле',`<p>Выберите, с чего начать</p><div class="farm-options">
   <button data-start="map"><b>Обвести на карте</b><span>Найдите хозяйство и укажите границу</span></button>
   <button data-start="file"><b>Импорт GeoJSON</b><span>Готовый контур в координатах WGS84</span></button>
   <button data-start="photo"><b>Загрузить фотографию</b><span>JPG, PNG или WebP до 30 МБ</span></button>
   <button data-start="demo"><b>Открыть пример</b><span>Ставропольский край · июль 2025</span></button></div>${practice?'':'<p><a href="?v=1001&amp;demo=1#home" target="_blank" rel="noopener">Попробовать в отдельной учебной вкладке ↗</a></p>'}`);
   dialog.querySelectorAll('[data-start]').forEach(b=>b.onclick=async()=>{
     const kind=b.dataset.start;dialog.close();
     if(!await change(fresh(),kind==='photo'?'map':'satellite'))return;
     if(kind==='photo')return openFile();
     await sat.ready();
     if(kind==='demo')return GeoZoningSatellite.startTour();
     sat.tab(kind==='file'?'settings':'field');
     if(kind==='file')$('satImport').click();else $('satMapPlace').focus();
   });
 }
 $('homeUpload').onclick=openNew;
 $('homeDemo').onclick=async()=>{if(await change(fresh(),'satellite'))GeoZoningSatellite.startTour()};
 const bar=document.createElement('div');bar.className='farm-context';
 bar.innerHTML=`<select id="farmCurrent" aria-label="Текущее поле"></select><span id="farmContext"></span><button id="farmKeep">Сохранить поле</button><button data-new>＋ Новое</button>`;
 q('.pagehead').after(bar);
 const passport=document.createElement('section');passport.className='farm-box';
 passport.innerHTML=`<div class="farm-row"><h3>Карточка поля</h3><small id="farmSaved"></small></div><div class="farm-inputs">
 <label>Название<input id="farmName" maxlength="100" placeholder="Например, Северное"></label>
 <label>Культура<input id="farmCrop" maxlength="80" placeholder="Озимая пшеница"></label>
 <label>Фаза развития<select id="farmStage">${optionHTML(D.stages)}</select></label>
 <label>Дата посева<input id="farmSow" type="date"></label></div><div id="farmScene"></div>`;
 q('[data-field-panel="summary"]').prepend(passport);
 const work=document.createElement('section');work.className='farm-box';
 work.innerHTML=`<div class="farm-row"><h3>План осмотра</h3><button data-task>＋ Назначить осмотр</button></div><div id="farmTasks"></div><div id="farmVisits"></div>`;
 q('[data-field-panel="work"]').prepend(work);
 const history=document.createElement('section');history.className='farm-box';
 history.innerHTML=`<div class="farm-row"><h3>Севооборот</h3></div><form class="farm-row" id="rotationForm"><label>Год<input type="number" min="1900" max="2100" id="rotationYear" required value="${new Date().getFullYear()-1}"></label><label>Культура<input id="rotationCrop" maxlength="80" required></label><button>Добавить</button></form><div id="rotationList"></div><h3>Наблюдения со спутника</h3><div id="farmArchive"></div>`;
 q('[data-field-panel="history"]').prepend(history);
 $('rotationForm').onsubmit=e=>{e.preventDefault();const year=$('rotationYear').value,crop=$('rotationCrop').value.trim();if(!crop)return;
   if(active.rotation.some(x=>x.year===year)&&!confirm('Заменить культуру за выбранный год?'))return;
   active.rotation=active.rotation.filter(x=>x.year!==year);active.rotation.push({year,crop});$('rotationCrop').value='';persist();refresh()};
 const calc=document.createElement('section');calc.className='farm-box';
 calc.innerHTML=`<div class="farm-row"><h3>Рентабельность поля</h3><button id="farmCSV">Скачать CSV</button></div>
 <div class="farm-inputs"><label>Площадь, га<input type="number" id="calcArea" min="0" step="any"></label><label>Урожайность, т/га<input id="calcRate" type="number" min="0" step="any" placeholder="Введите значение"></label><label>Цена, ₽/т<input id="calcPrice" type="number" min="0" step="any" placeholder="Введите значение"></label><label>Расходы по журналу<input id="calcCosts" readonly></label></div><div id="calcResults"></div><p>В расчёт входят затраты выбранного сезона, в том числе осенние работы под урожай следующего года.</p>`;
 q('[data-field-panel="costs"]').prepend(calc);$('fieldArea').step='any';
 function economics(){
   const f=active,year=String(f.budgetYear||today().slice(0,4)),cost=f.costs.filter(x=>String(x.season||x.date.slice(0,4))===year).reduce((sum,c)=>sum+c.amount,0);
   $('calcCosts').value=money(cost);
   const r=core.economic($('calcArea').valueAsNumber,$('calcRate').valueAsNumber,$('calcPrice').valueAsNumber,cost);
   $('calcResults').innerHTML=r?`<div class="farm-stats">${[['Сбор',fmt(r.mass,2)+' т'],['Выручка',money(r.revenue)],['Прибыль',money(r.profit)],['Рентабельность затрат',r.roi==null?'—':fmt(r.roi)+'%'],['Прибыль / га',money(r.perHa)],['Безубыточность',r.breakEven==null?'—':fmt(r.breakEven,2)+' т/га']].map(([label,v])=>`<div><span>${label}</span><b>${v}</b></div>`).join('')}</div>`:'<p>Укажите площадь, урожайность и цену для расчёта.</p>';
   if(!cost)$('calcResults').insertAdjacentHTML('beforeend','<p class="gz-warn">Добавьте расходы за выбранный сезон, чтобы рассчитать прибыль и точку безубыточности.</p>');
   $('farmCSV').disabled=!r;
   $('farmCSV').onclick=()=>{const rows=[['Сезон','Площадь, га','т/га','₽/т','Расходы, ₽','Сбор, т','Выручка, ₽','Прибыль, ₽','Рентабельность, %','Прибыль на га, ₽','Порог, т/га'],[year,f.area,f.rate,f.price,cost,r.mass,r.revenue,r.profit,r.roi,r.perHa,r.breakEven].map(v=>v==null?'':String(Number(Number(v).toFixed(2))).replace('.',','))];download(new Blob(['\uFEFF'+rows.map(a=>a.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'GeoZoning-economy.csv')};
 }

 function stats(f){
   const history=f.history.filter(s=>s.mean!=null).slice().sort((a,b)=>b.date.localeCompare(a.date)||b.coverage-a.coverage);
   const shot=history[0]||f.shot;if(!shot)return null;
   const earlier=history.find(x=>x.date<shot.date&&x.coverage>=.8&&Date.parse(shot.date)-Date.parse(x.date)<=45*86400000);
   return {...shot,diff:earlier&&shot.coverage>=.8?shot.mean-earlier.mean:null,prior:earlier?.date};
 }
 function record(f,s){
   f.history=f.history.filter(v=>v.id!==s.id);
   f.history.push(s);f.history.sort((a,b)=>b.date.localeCompare(a.date));f.history=f.history.slice(0,200);
 }
 function tasks(all){
   const list=all?fields:[active];
   const rows=list.flatMap(f=>f.tasks.map(t=>({f,t}))).sort((a,b)=>Number(a.t.done)-Number(b.t.done)||a.t.date.localeCompare(b.t.date));
   return rows.map(({f,t})=>`<div class="farm-row farm-task ${t.done?'completed':''}"><time>${day(t.date)}</time><strong>${esc(t.title)}</strong><span>${esc(fieldName(f))}</span><button data-done="${t.id}" data-for="${f.id}">${t.done?'Вернуть в план':'Выполнено'}</button>${all?`<button data-open="${f.id}" data-target="work">К журналу →</button>`:''}</div>`).join('')||'<p>Запланированных выездов пока нет.</p>';
 }
 function taskForm(f){
   if(!fields.length){toast('Сначала добавьте поле.');return}
   modal('Назначить осмотр',`<form id="farmTaskForm"><label>Поле<select id="farmTarget">${fields.map(x=>`<option value="${x.id}" ${x===f?'selected':''}>${esc(fieldName(x))}</option>`).join('')}</select></label><label>Дата<input type="date" id="farmDue" required value="${today()}"></label><label>Что проверить<input id="farmNote" required maxlength="200" placeholder="Например, осмотреть западную границу"></label><button class="primary">Добавить в план</button></form>`);
   $('farmTaskForm').onsubmit=e=>{e.preventDefault();const title=$('farmNote').value.trim(),target=fields.find(x=>x.id===$('farmTarget').value);if(!target||!title)return;
     target.tasks.push({title,date:$('farmDue').value,done:false,id:crypto.randomUUID()});persist();dialog.close();refresh()};
 }
 function table(){
   const list=fields.map(f=>{const s=stats(f);return {f,s,rank:core.status({...f,shot:s})}});
   const summable=fields.filter(f=>!f.demo),count=list.filter(r=>!r.f.demo&&r.rank[0]>1).length;
   $('farmTotals').innerHTML=[['Полей',summable.length],['Площадь, га',fmt(summable.reduce((a,f)=>a+(+f.area||0),0),2)],['На осмотр',count],['Выездов',summable.flatMap(f=>f.tasks).filter(t=>!t.done).length]].map(([l,v])=>`<div><b>${v}</b><span>${l}</span></div>`).join('');
   const filter=$('farmSearch').value.toLowerCase(),sort=$('farmSort').value;
   const rows=list.filter(({f})=>(fieldName(f)+' '+f.crop).toLowerCase().includes(filter)).sort((a,b)=>sort==='name'?fieldName(a.f).localeCompare(fieldName(b.f),'ru'):sort==='area'?Number(b.f.area)-Number(a.f.area):b.rank[0]-a.rank[0]);
   $('farmList').innerHTML=rows.length?`<div class="farm-scroll"><table><thead><tr><th>Поле и культура</th><th>га</th><th>Снимок</th><th>NDVI</th><th>Δ NDVI</th><th>Состояние</th><th>Действия</th></tr></thead><tbody>${rows.map(({f,s,rank})=>`<tr>
   <td><button class="farm-link" data-open="${f.id}" data-target="summary">${esc(fieldName(f))}</button><small>${esc(f.crop||'Культура не указана')}${f.demo?' · пример':''}</small></td>
   <td>${f.area?fmt(+f.area,2):'—'}</td><td>${day(s?.date)}<small>${s?fmt(s.coverage*100)+'% поля':''}</small></td><td>${fmt(s?.mean,2)}</td><td>${s?.diff>0?'+':''}${fmt(s?.diff,3)}<small>${s?.diff!=null?'с '+day(s.prior):''}</small></td>
   <td><b class="farm-state rank-${rank[0]}">${rank[1]}</b><small>${esc(f.info||'')}</small></td><td><div class="farm-acts">${f.geometry?`<button data-open="${f.id}" data-target="satellite">Карта</button>`:''}<button data-task="${f.id}">Осмотр</button><button data-archive="${f.id}" title="Убрать из сводки с возможностью восстановления">В архив</button></div></td></tr>`).join('')}</tbody></table></div>`:
     fields.length?'<p>Ничего не найдено. Измените запрос.</p>':'<div class="farm-empty"><h3>Добавьте первое поле</h3><p>Обведите границу на карте или откройте GeoJSON. Здесь появятся история снимков, изменения NDVI и план выездов.</p><button class="primary" data-new>Добавить поле</button></div>';
   $('farmAgenda').innerHTML=tasks(true);
   $('farmScan').disabled=!scan&&!fields.some(x=>x.geometry&&!x.demo);
   $('farmBackup').disabled=!fields.length&&!archived.length;
   $('farmShelf').hidden=!archived.length;
   $('farmShelfTitle').textContent='Архив полей · '+archived.length;
   $('farmShelfList').innerHTML=archived.map(f=>`<article class="farm-row"><b>${esc(fieldName(f))}</b><span>${esc(f.crop)} ${f.area?fmt(+f.area,2)+' га':''}</span><button data-return-field="${f.id}">Восстановить</button></article>`).join('');
 }
 $('farmSearch').oninput=$('farmSort').onchange=table;
 $('farmScan').onclick=async()=>{
   if(scan){scan.abort();return}
   const run=scan=new AbortController(),list=fields.filter(x=>x.geometry&&!x.demo);
   $('farmScan').textContent='Остановить';let ok=0;
   try{
     for(const f of list){
       const g=f.geometry;
       const note=s=>$('farmProgress').textContent=fieldName(f)+' · '+s;
       note('Ищем свежие данные…');
       try{
         const r=await sat.scan(f,AbortSignal.any([run.signal,AbortSignal.timeout(180000)]),(n,total)=>note(`Проверено сцен ${n} из ${total}`));
         if(g!==f.geometry)continue;
         record(f,r.shot);if(!f.shot||f!==active&&f.shot.date<=r.shot.date)f.shot=r.shot;
         f.info=r.partial?'Часть источников недоступна':'';ok++;
       }catch(e){if(run.signal.aborted)break;f.info='Обновление не удалось. '+e.message.slice(0,90)}
       persist();table();
     }
   }finally{
     $('farmProgress').textContent=(run.signal.aborted?'Остановлено. ':'')+`Обновлено полей — ${ok} из ${list.length}. ${new Date().toLocaleTimeString('ru-RU')}`;
     scan=null;$('farmScan').textContent='Обновить снимки';refresh()
   }
 };
 const mappings={farmName:'name',fieldName:'name',satName:'name',farmCrop:'crop',cropName:'crop',farmSow:'sow',farmStage:'stage',adviceStage:'stage',calcArea:'area',fieldArea:'area',calcRate:'rate',calcPrice:'price'};
 function syncInputs(exclude=''){
   for(const [id,k] of Object.entries(mappings))if(id!==exclude)$(id).value=active[k]||(k==='stage'?'unknown':'');
   $('fieldArea').readOnly=$('calcArea').readOnly=!!active.geometry;
   adviceData.context.stage=active.stage||'unknown';
 }
 for(const [id,k] of Object.entries(mappings))$(id).addEventListener('input',()=>{
   if(switching)return;
   const val=$(id).value;
   if(['area','price','rate'].includes(k)&&val!==''&&(!Number.isFinite(+val)||+val<0))return;
   active[k]=val.trim();if(['rate','price'].includes(k))window.GZA?.budget(active);syncInputs(id);
   if(k==='area')hub.refresh();
   if(k==='stage'&&state.result)paintAdvice();
   if(k==='name'&&active.shot)$('satResultTitle').textContent=day(active.shot.date)+' · '+fieldName(active);
   persist();dirty();refresh();sat.risks();
 });
 function refresh(){
   const f=active,s=f.shot,total=state.result?.regions?.length||0;
   const options=[...fields];if(!known())options.unshift(f);
   for(const id of ['farmCurrent','satLibrary']){
     const select=$(id);if(document.activeElement===select)continue;
     select.replaceChildren(...options.filter(x=>id!=='satLibrary'||!!x.geometry).map(x=>new Option(fieldName(x),x.id,false,x===f)));
     if(id==='satLibrary'&&!f.geometry)select.prepend(new Option('Выберите поле…','',true,true));
   }
   $('farmKeep').disabled=state.busy||switching;
   $('farmContext').textContent=[f.area?fmt(+f.area,2)+' га':'',f.crop,s?day(s.date):'',f.demo?'Демо-поле':''].filter(Boolean).join(' · ')||'Добавьте контур или фото';
   $('farmSaved').textContent=practice?'Учебный режим':known()?'В этом браузере'+(f.photo?' · фото сохранено':''):'Черновик';
   $('farmScene').innerHTML=s?`<div class="farm-row farm-observation"><b>NDVI ${fmt(s.mean,2)}</b><span>${esc(s.source)} · ${day(s.date)} · видно ${fmt(s.coverage*100)}%</span><button data-sat-view="details">Данные снимка →</button></div>`:'';
   $('homeStatus').textContent=state.busy?'Анализ…':[f.name,f.crop,state.demo?'Учебное фото':''].filter(Boolean).join(' · ')||'Начните с карты или снимка';
   $('homeSat').textContent=s?`${fmt(s.mean,2)}`:'—';$('homeSatNote').textContent=s?day(s.date)+' · '+fmt(s.coverage*100)+'% поля':f.geometry?'Контур добавлен':'Открыть карту →';
   $('homeZones').textContent=total||'—';
   $('homeSamples').textContent=total?Object.values(cornData.records).filter(a=>a.length).length+' / '+total:'—';
   if(!total)$('homeVisited').textContent=f.journal.filter(x=>x.type==='Осмотр поля').length||'—';
   $('farmVisits').innerHTML=f.visits.length?`<p>Точки на ${day(f.visitsDate)} · проверьте доступность на месте</p><div class="farm-acts">${f.visits.map((p,i)=>`<a target="_blank" rel="noopener" href="https://yandex.ru/maps/?pt=${p.ll.map(Number).join(',')}&z=17&l=map">№ ${i+1} · NDVI ${fmt(p.ndvi,2)} ↗</a>`).join('')}</div>`:f.geometry?'<button data-sat-view="details">Подобрать точки по снимку →</button>':'';
   $('farmTasks').innerHTML=tasks(false);
   $('rotationList').innerHTML=f.rotation.map(x=>`<p>${esc(x.year)} · ${esc(x.crop)}</p>`).join('');
   $('farmArchive').innerHTML=f.history.slice(0,30).map(x=>`<div class="farm-row farm-observation"><b>${day(x.date)}</b><span>${esc(x.source)} · NDVI ${fmt(x.mean,2)} · ${fmt(x.coverage*100)}%</span><button data-scene-id="${esc(x.id)}">На карту →</button></div>`).join('')||'<p>Выберите снимок на карте.</p>';
   if(!total&&f.geometry)$('reportState').textContent='Спутниковые материалы доступны в разделе «Спутник → Данные снимка». Ниже расположены отчёты по фотографии.';
   summary();economics();if(document.body.dataset.page==='monitor')table();window.GZA?.refresh(f);
 }

 function use(f){window.GZA?.initField(f);
   active=f;syncInputs();hub.use(f);persist();document.dispatchEvent(new Event('gz:active'));sat.risks();refresh();
 }
 function removePhoto(){
   clearTimeout(saveTimer);
   state.source=false;state.name='';state.demo=false;state.polygon=[];state.draft=[];state.drawing=false;
   for(const id of ['fieldNotes','surveyDate','north','south','east','west'])$(id).value='';
   $('geoConfirm').checked=false;setCornProject(null);setAdviceProject(null);invalidate();paintCorn();updateFieldUI();setBusy(false);
   for(const id of ['fileInfo','zoomTools','mapCaption','displayCanvas','qualityPanel','surveyStrip'])$(id).hidden=true;
   $('emptyState').hidden=false;$('dataBadge').textContent='Нет снимка';$('viewerStatus').textContent='Готово к загрузке';projectDirty=false;
 }
 async function change(f,target='summary',force=false){
   if(!f||switching||state.busy||state.drawing){toast('Завершите текущую операцию.');return false}
   if(f!==active||force||target==='satellite'&&f.geometry&&!sat.snapshot().geometry){
     if(state.source&&f!==active){
       if(!active.photo&&!practice&&!confirm('Сохранить фото и замеры текущего поля в этом браузере перед переключением? Отмена оставит поле открытым.')){for(const id of ['farmCurrent','satLibrary'])$(id).value=active.id;refresh();return false}
       try{remember();await storePhoto()}catch{toast('Не удалось сохранить снимок. Скачайте проект и повторите попытку.');return false}
     }
     switching=true;clearTimeout(saveTimer);sat.stop();
     try{
       if(f!==active){
         if(state.source)removePhoto();use(f);
         if(f.photo){
           try{const photo=await photoDb(f.id);if(!photo)throw Error();await restoreProject(photo);syncInputs()}catch{toast('Карточка открыта. Не удалось восстановить фото из памяти браузера.')}
         }
       }
       if(f.geometry||sat.snapshot().geometry){
         if(target==='satellite'){go('satellite');sat.tab('field')}
         await sat.restore(f);
       }
     }catch(e){toast(e.message)}finally{switching=false;refresh()}
   }
   if(['work','summary','history','costs'].includes(target)){go('field');hub.open(target)}
   else if(target){go(target);if(target==='satellite')sat.tab('field')}
   return true;
 }
 function onBoundary(e){
   if(switching)return;
   const {geometry:g,name}=e.detail;
   const same=x=>JSON.stringify(x.geometry)===JSON.stringify(g);
   let next=same(active)?active:fields.find(same);
   if(!next){
     next=active.geometry||name?.startsWith('Архивный пример')&&(known()||state.source)?fresh():active;
     next.name=name||next.name||'Поле '+(fields.length+1);
     next.geometry=g;next.area=area(g);next.demo=!!name?.startsWith('Архивный пример');
   }
   if(next.demo&&next.name?.startsWith('Архивный пример'))next.name='Ставрополье · демо';
   if(next!==active&&state.source){
     switching=true;removePhoto();switching=false
   }
   use(next);if(next.photo&&!state.source){
     switching=true;refresh();
     photoDb(next.id).then(p=>{if(p&&next===active)return restoreProject(p)}).catch(()=>toast('Не удалось открыть сохранённое фото.')).finally(()=>{switching=false;syncInputs();refresh()});
   }
 }
 document.addEventListener('gz:boundary',onBoundary);
 document.addEventListener('gz:edited',e=>{
   window.GZA?.saveBoundary(active,e.detail.geometry);active.geometry=e.detail.geometry;active.area=area(active.geometry);active.shot=null;active.seasons={};active.history=[];active.visits=[];use(active)
 });
 document.addEventListener('gz:empty',()=>{if(!switching){
   if(state.source){const f=active;if(!f.photo)toast('Контур снят с карты. Сохраните фото перед выбором другого поля.');return}
   use(fresh())
 }});
 document.addEventListener('gz:shot',e=>{
   const f=active,s=e.detail.shot;if(!s||!f.geometry||JSON.stringify(e.detail.geometry)!==JSON.stringify(f.geometry))return;
   if(f.shot?.id===s.id&&s.diff==null&&switching)s.diff=f.shot.diff;
   f.shot=s;record(f,s);f.info='';persist();refresh()
 });
 document.addEventListener('gz:visits',()=>{active.visits=sat.snapshot().points.map(p=>({ll:p.ll,ndvi:p.ndvi}));active.visitsDate=active.shot.date;persist();refresh()});
 document.addEventListener('gz:season',()=>{
   const season=sat.snapshot().season;
   for(const s of season){
     const y=s.date.slice(0,4);active.seasons[y]=(active.seasons[y]||[]).filter(x=>x.date.slice(0,7)!==s.date.slice(0,7)).concat(s);
     record(active,s)
   }
   persist();refresh();
 });
 document.addEventListener('field:source',()=>{
   if(!restoringProject){clearTimeout(saveTimer);if(!active.name)active.name=state.demo?'Учебный пример':state.name;syncInputs();refresh()}
 });
 document.addEventListener('field:analysis',()=>{if(restoringProject&&!switching){
   const meta=projectMetadata();active.name=meta.name||active.name;active.crop=meta.crop==='Не указана'?'':meta.crop;active.stage=adviceData.context.stage;syncInputs();
 }refresh()});
 document.addEventListener('gz:page',e=>{refresh();if(e.detail==='field')hub.refresh()});
 document.addEventListener('click',async e=>{
   const el=e.target.closest('button,a');if(!el)return;
   const d=el.dataset;
   if(el.matches('[data-new]'))openNew();
   if(d.archive||d.returnField){
     const restore=!!d.returnField,from=restore?archived:fields,to=restore?fields:archived;
     const f=from.find(x=>x.id===(d.archive||d.returnField));
     if(!f||switching)return;
     if(scan){toast('Дождитесь окончания обновления снимков.');return}
     if(f===active&&!await change(fresh(),null))return;
     const pos=from.indexOf(f);if(pos<0)return;
     from.splice(pos,1);f.archived=!restore;to.push(f);
     if(!persist()){to.pop();f.archived=restore;from.splice(pos,0,f)}
     else toast(restore?'Поле возвращено в мониторинг.':'Поле перенесено в архив. Все записи сохранены.');
     refresh();return;
   }
   if(el.matches('[data-task]'))taskForm(fields.find(x=>x.id===d.task)||active);
   if(d.done){const f=fields.find(x=>x.id===d.for),task=f?.tasks.find(t=>t.id===d.done);if(task){task.done=!task.done;persist();refresh()}}
   if(d.open){const f=fields.find(x=>x.id===d.open);
     const shot=f&&stats(f),newDate=d.target==='satellite'&&shot&&shot.id!==f.shot?.id;
     if(newDate)f.shot=shot;await change(f,d.target,newDate)}
   if(d.satView){go('satellite');sat.tab(d.satView)}
   if(d.sceneId){const shot=active.history.find(s=>s.id===d.sceneId);if(shot){active.shot=shot;persist();await change(active,'satellite',true)}}
   if(el.closest('.next-task')&&el.hash==='#yield'||el.id==='homeSamples'||el.contains($('homeSamples')))sat.selectAnalytics(true);
 });
 $('farmCurrent').onchange=e=>change(fields.find(x=>x.id===e.target.value),document.body.dataset.page==='field'?null:document.body.dataset.page);
 $('farmKeep').onclick=saveActive;
 document.addEventListener('change',e=>{if(e.target.id==='satLibrary'){e.stopImmediatePropagation();const next=fields.find(x=>x.id===e.target.value);if(next)change(next,'satellite')}},true);
 $('farmBackup').onclick=async()=>{
   try{
     if(active.photo&&state.source)await storePhoto();
     const copies=await Promise.all(fields.concat(archived).map(async f=>({...f,project:f.photo?await photoDb(f.id):null,media:await window.GZA?.exportData(f)})));
     if(copies.some(f=>f.photo&&!f.project))throw Error();
     download(new Blob([JSON.stringify({format:'GeoZoning-farm-1',fields:copies})],{type:'application/json'}),'GeoZoning-'+today()+'.json');
   }catch{toast('Не удалось создать копию. Дождитесь окончания обработки.')}
 };
 $('farmImport').onclick=()=>$('farmFile').click();
 $('farmFile').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   try{
     if(file.size>200*1024*1024)throw Error();
     const pack=JSON.parse(await file.text());
     if(pack.format!=='GeoZoning-farm-1'||!Array.isArray(pack.fields)||pack.fields.length>300)throw Error();
     const additions=[];
     for(const raw of pack.fields){
       const f=fresh(String(raw.name||'Поле').slice(0,100)+' · копия');
       for(const k of ['crop','sow','visitsDate','area','rate','price'])f[k]=String(raw[k]??'');
       if([f.area,f.rate,f.price].some(x=>!Number.isFinite(+x)||+x<0))throw Error();
       if(Object.hasOwn(D.stages,raw.stage))f.stage=raw.stage;
       f.demo=!!raw.demo;f.archived=!!raw.archived;
       if(raw.geometry){f.geometry=SatelliteCore.validate(raw.geometry);f.area=area(f.geometry)}
       for(const k of ['history','journal','costs','rotation','tasks','visits']){
         if(!Array.isArray(raw[k])||raw[k].some(x=>!x||typeof x!=='object'))throw Error();
         f[k]=raw[k];
       }
       f.tasks=f.tasks.map(t=>({...t,id:crypto.randomUUID(),date:String(t.date||'')}));
       if(f.visits.some(x=>!Array.isArray(x.ll)||x.ll.length!==2||!x.ll.every(Number.isFinite)))throw Error();
       if(f.costs.some(x=>!Number.isFinite(x.amount)||x.amount<0||typeof x.type!=='string'))throw Error();
       const validDate=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x);
       if([...f.journal,...f.costs,...f.tasks].some(x=>!validDate(x.date)))throw Error();
       f.shot=raw.shot||null;
       for(const [year,arr] of Object.entries(raw.seasons||{}))if(/^\d{4}$/.test(year)&&Array.isArray(arr))f.seasons[year]=arr;
       for(const s of [...f.history,...Object.values(f.seasons).flat(),...(f.shot?[f.shot]:[])])if(!validDate(s.date)||typeof s.source!=='string'||typeof s.id!=='string'||!Number.isFinite(s.coverage))throw Error();
       await window.GZA?.importData(f,raw);if(raw.project){await photoDb(f.id,FieldProject.validate(raw.project,A));f.photo=true}
       additions.push(f);
     }
     const nf=fields.length,na=archived.length;
     for(const f of additions)(f.archived?archived:fields).push(f);
     if(!persist()){fields.splice(nf);archived.splice(na);return}
     refresh();toast('Добавлено полей — '+additions.length);
   }catch{toast('Проверьте файл копии хозяйства. Импорт не выполнен.')}
 };
 q('.overview-metrics').insertAdjacentHTML('afterbegin','<a href="#satellite"><span>Средний NDVI</span><strong id="homeSat">—</strong><small id="homeSatNote"></small></a>');
 function canReplace(g,name){
   if(switching||!state.source)return true;
   const same=x=>JSON.stringify(x.geometry)===JSON.stringify(g);
   if(same(active)||!active.geometry&&!fields.some(same)&&!name?.startsWith('Архивный пример'))return true;
   if(state.busy||state.drawing||!state.result||!active.photo||projectDirty){
     toast('Перед сменой границы завершите анализ и нажмите «Сохранить поле».');
     return false;
   }
   return true;
 }
 window.Farm={active:()=>active,fields:()=>fields.slice(),change,record,stats,practice,syncInputs,refresh,saveActive,persist,summary,dirty,canReplace};
 $('satSave').textContent='Сохранить поле';
 $('satName').maxLength=100;
 $('helpButton').addEventListener('click',e=>{
   if(!['satellite','monitor','field','yield'].includes(document.body.dataset.page))return;
   e.stopImmediatePropagation();
   modal('Справка GeoZoning',`<p>Добавьте поле через карту или GeoJSON. Название, культуру и фазу можно изменить в паспорте. Контуры и журнал сохраняются в браузере.</p><p>После загрузки фотографии нажмите «Сохранить поле», чтобы сохранить также снимок и замеры на этом устройстве. Для переноса используйте копию в разделе «Мои поля».</p><p>NDVI показывает растительность. Для сравнения двух дат выберите «Поле и снимки» и нажмите «Сравнить». Штриховка означает отсутствие данных.</p><button id="farmHelp">Открыть инструкцию</button>`);
   $('farmHelp').onclick=()=>{dialog.close();go('satellite');sat.tab('help')};
 },true);
 const initial=active;
 use(active);GZrefresh();
 if(initial.geometry||initial.photo){
   switching=true;
   (async()=>{
     try{
       if(initial.photo){const project=await photoDb(initial.id);if(project)await restoreProject(project);syncInputs()}
       if(initial.geometry)await sat.restore(initial);
     }catch(e){toast('Не все материалы загрузились. '+e.message)}finally{switching=false;refresh()}
   })()
 }
})();
(()=>{
 const art=document.querySelector('.hero-field'),hero=document.querySelector('.home-hero');
 const figure=document.createElement('div');figure.className='farm-art';figure.setAttribute('aria-hidden','true');
 figure.innerHTML=`<svg viewBox="0 0 510 342" xmlns="http://www.w3.org/2000/svg" fill="none">
 <defs>
 <pattern id="cropRows" width="6" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)"><path d="M1 0V10" stroke="#fffacc" stroke-width="1.1" opacity=".29"/></pattern>
 <pattern id="gridFarm" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M0 0H38V38" stroke="#bcead3" opacity=".15"/><circle r="1.5" fill="#cae7bc" opacity=".34"/></pattern>
 <linearGradient id="lawn" x2="1" y2="1"><stop stop-color="#7eb972"/><stop offset="1" stop-color="#258369"/></linearGradient>
 <linearGradient id="sweep" x2="0" y2="1"><stop stop-color="#ccff8b" stop-opacity="0"/><stop offset="1" stop-color="#ccff8b" stop-opacity=".62"/></linearGradient>
 <clipPath id="gzClip"><path d="M46 162 231 49 321 79 334 98 464 140 435 193 270 285 64 216Z"/></clipPath>
 </defs><rect width="510" height="342" fill="url(#gridFarm)"/>
 <g stroke="#c1efbc" opacity=".22" stroke-width="1.1">${Array.from({length:8},(_,i)=>`<path transform="translate(${i*8} ${i*6})" d="M-50 128 Q58 156 112 78 T246 0M305 375Q323 288 404 271 T535 180"/>`).join('')}</g>
 <path d="M46 162 64 216 270 285 435 193 464 140V166L435 219 270 311 64 242 46 188Z" fill="#134137" stroke="#658c72"/>
 <path d="M46 176 64 230 270 299 435 207 464 154" stroke="#97ad72"/>
 <g clip-path="url(#gzClip)"><rect width="510" height="342" fill="url(#lawn)"/>
 <path d="M30 160 188 59 288 156 134 194Z" fill="#84b767"/>
 <path d="M186 61 246 10 405 78 288 156Z" fill="#d4e77d"/>
 <path d="M288 156 385 70 495 143 380 205Z" fill="#66b67e"/>
 <path d="M134 194 288 156 380 205 255 305Z" fill="#adc85d"/>
 <path d="M99 164 Q129 133 145 146T207 117L236 139 190 167 133 181Z" fill="#f3b953"/>
 <path d="M240 245 Q241 204 281 196T350 213L309 252 265 272Z" fill="#589654"/>
 <path d="M204 272 230 240Q218 205 271 186T340 217" stroke="#f3f5b5" opacity=".6" stroke-dasharray="3 4"/>
 <rect width="510" height="342" fill="url(#cropRows)"/>
 <path d="M186 61 288 156 385 70M30 160 134 194 288 156 380 205 495 143M134 194 255 305" stroke="#fffbd0" stroke-width="2"/>
 <g class="farm-scan"><rect x="20" y="-75" width="470" height="75" fill="url(#sweep)"/><path d="M20 0H490" stroke="#f6ffc5" stroke-width="3"/></g></g>
 <path d="M46 162 231 49 321 79 334 98 464 140 435 193 270 285 64 216Z" stroke="#efffcf" stroke-width="2"/>
 <g fill="#f4ffd8" stroke="#174432" stroke-width="3"><circle cx="158" cy="152" r="6"/><circle cx="313" cy="222" r="6"/></g>
 <circle class="farm-pulse" cx="158" cy="152" r="16" stroke="#fffdd5" stroke-width="2"/>
 <path d="M158 144V84L121 47H46M313 228V268L345 300H451" stroke="#e4f7c4" opacity=".8"/>
 <g fill="#eaffcf" font-size="12" font-family="monospace" letter-spacing="1"><text x="46" y="39">ОСМОТР</text><text x="347" y="293">СРАВНЕНИЕ</text></g></svg>`;
 art.after(figure);
 hero.querySelector('.hero-copy').insertAdjacentHTML('beforeend','<a class="farm-inside" href="#monitor">Перейти к мониторингу <span>→</span></a>');
})();

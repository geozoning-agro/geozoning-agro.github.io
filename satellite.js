'use strict';
(() => {
 const host=document.getElementById('page-satellite');if(!host)return;
 const C=SatelliteCore,$=id=>document.getElementById(id),fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('ru-RU',{maximumFractionDigits:d,minimumFractionDigits:d}):'—',date=s=>new Date(s).toLocaleDateString('ru-RU',{timeZone:'UTC'}),escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const storageKey='pole-satellite-fields-v1';let map,fieldLayer,overlay,visualOverlay,hoverTooltip,drawLayer,placeMarker,geometry=null,items=[],current=null,previous=null,delta=null,drawing=false,editingBoundary=false,points=[],mode='base',controller=null,operation=0,initialized=false,library=[],pointLayers=[],editMarkers=[],boundaryHistory=[],placeTimer=null,placeController=null,placeCache=new Map(),visualController=null,relativeBreaks=[.3,.6];
 host.innerHTML=`<section class="sat-hero"><div><span class="sat-kicker">НОВЫЙ ВЗГЛЯД НА ПОЛЕ</span><h2>Без дрона.<br><em>С орбиты.</em></h2><p>Выберите поле и дату. Спутник покажет различия в растительности, а сравнение снимков — где стоит присмотреться внимательнее.</p><div class="sat-pills"><span>Sentinel-2 · 10 м</span><span>Landsat / NASA HLS · 30 м</span><span>Открытые данные</span><span>Без регистрации</span></div></div><div class="sat-orbit" aria-hidden="true"><div class="sat-orbit-ring"></div><div class="sat-orbit-ring second"></div><div class="sat-orbit-field"><i></i><i></i><i></i><i></i><i></i><i></i></div><span>↗</span><small>СХЕМА · НЕ СНИМОК</small></div></section>
 <div class="sat-stepbar"><span><b>01</b> Выберите поле</span><span><b>02</b> Найдите снимки</span><span><b>03</b> Сравните и проверьте</span></div>
 <div class="sat-layout"><aside class="sat-controls">
 <section class="sat-card"><span class="sat-kicker">01 / МОЁ ПОЛЕ</span><h3>Найдите поле</h3><label>Город, село или район<input id="satPlace" maxlength="120" autocomplete="off" placeholder="Начните вводить название…"></label><div class="sat-buttons sat-place-actions"><button id="satPlaceSearch" class="primary">Найти место</button><button id="satMyLocation">Моё местоположение</button></div><div id="satPlaceResults" class="sat-place-results" hidden></div><details class="sat-coordinates"><summary>Ввести координаты вручную</summary><div class="sat-two"><label>Широта<input id="satLat" type="number" min="-56" max="83" step="any" value="45.15"></label><label>Долгота<input id="satLon" type="number" min="-180" max="180" step="any" value="42.10"></label></div><button id="satLocate">Перейти к координатам</button></details><label>Название поля<input id="satName" maxlength="80" placeholder="Например, Северное поле 12"></label><p class="sat-help">Приблизьте карту колесом мыши, нажмите «Обвести поле» и ставьте точки по его краю. После завершения нажмите «Править контур», чтобы передвинуть вершины.</p><div class="sat-buttons"><button id="satDraw" class="primary">Обвести поле</button><button id="satUndoField" disabled>↶ Назад</button><button id="satClear" disabled>Очистить</button><button id="satImport">Открыть GeoJSON</button><input id="satFile" type="file" accept=".json,.geojson" hidden></div><div id="satDrawActions" class="sat-buttons" hidden><button id="satFinish" class="primary">Готово</button><button id="satUndo">Убрать точку</button><button id="satCancelDraw">Отмена</button></div><p id="satFieldInfo" class="sat-field-info">Поле ещё не выбрано</p><div class="sat-buttons"><button id="satSave" disabled>Запомнить поле</button><button id="satBoundary" disabled>Скачать границу</button></div><label class="sat-library-label">Сохранённые поля<select id="satLibrary"><option value="">Выберите поле…</option></select></label><button id="satDemo" class="sat-demo">Попробовать реальный архивный пример ↗</button><p class="sat-help">Ставропольский край, лето 2025. Граница учебная, культура не подтверждена. Данные спутника настоящие.</p></section>
 <section class="sat-card"><span class="sat-kicker">02 / АРХИВ СПУТНИКА</span><h3>Когда посмотрим?</h3><div class="sat-two"><label>С даты<input id="satFrom" type="date"></label><label>По дату<input id="satTo" type="date"></label></div><label>Облачность всей сцены<select id="satCloud"><option value="30">До 30% · меньше облаков</option><option value="60" selected>До 60% · больше снимков</option><option value="100">Любая · весь архив</option></select></label><p class="sat-help">Это фильтр большого снимка. Пригодность именно вашего поля посчитаем после загрузки.</p><button id="satSearch" class="primary" disabled>Найти снимки</button><p class="sat-help">Координаты области поиска передаются Earth Search и Microsoft Planetary Computer. Карта загружается из внешних сервисов; расчёт NDVI выполняется в вашем браузере.</p></section></aside>
 <div class="sat-work"><section class="sat-map-card"><div class="sat-map-top"><div class="sat-map-heading"><strong id="satMapTitle">Ваше поле на карте</strong><small id="satMapSubtitle">Обведите поле или откройте готовую границу</small></div><div class="sat-map-inline-search"><span class="sat-search-icon" aria-hidden="true">⌖</span><input id="satMapPlace" autocomplete="off" placeholder="Город, село или район…" aria-label="Поиск места"><button id="satMapPlaceClear" class="sat-search-clear" title="Очистить поиск" hidden>×</button><button id="satMapPlaceSearch">Найти</button><button id="satMapMyLocation" title="Моё местоположение">◎</button><div id="satMapPlaceResults" class="sat-place-results" hidden></div></div><div class="sat-map-actions"><button id="satMapDraw" class="primary">Обвести поле</button><button id="satMapFinish" class="primary" hidden>Готово</button><button id="satMapUndo" disabled>↶ Назад</button><button id="satMapClear" disabled>Очистить</button><button id="satFit" disabled>К полю</button><button id="satFullscreen">На весь экран</button></div></div><div id="satMap" aria-label="Карта для выбора поля и просмотра NDVI"></div><div class="sat-draw-tip" id="satDrawTip" hidden>Ставьте точки по краю поля · минимум 3 точки</div><div class="sat-map-bottom"><div class="sat-layer-buttons" id="satLayers"><button data-sat-layer="base" aria-pressed="false">Подложка</button><button data-sat-layer="relative" aria-pressed="true" disabled>Контраст поля</button><button data-sat-layer="ndvi" aria-pressed="false" disabled>NDVI</button><button data-sat-layer="before" aria-pressed="false" disabled>Ранняя дата</button><button data-sat-layer="delta" aria-pressed="false" disabled>Изменения</button></div><label>Прозрачность<input id="satOpacity" type="range" min="25" max="100" value="100" aria-label="Непрозрачность спутникового слоя"></label></div><div id="satLegend" class="sat-legend">Подложка нужна для ориентира. Дата её съёмки неизвестна; она не участвует в расчётах.</div><p id="satPixel" class="sat-pixel">Нажмите на карту после расчёта, чтобы узнать значение и координаты точки.</p></section>
 <div class="sat-status-row"><p id="satStatus" role="status" aria-live="polite">Начните с границы поля или архивного примера.</p><button id="satStop" hidden>Отменить</button></div>
 <section class="sat-card" id="satResults" hidden><div class="sat-section-head"><div><span class="sat-kicker">ПАСПОРТ СНИМКА</span><h3 id="satResultTitle"></h3></div><span id="satQuality" class="sat-quality"></span></div><div class="sat-visual"><div class="sat-visual-head"><div><span class="sat-kicker">ЭТА ЖЕ СЦЕНА БЕЗ ЦВЕТНЫХ ЗОН</span><h4>Поле со спутника</h4><p>Цветное изображение выбранной даты. Светлая линия — ваша граница.</p></div><button id="satVisualOpen" disabled>Увеличить ↗</button></div><div class="sat-visual-frame"><canvas id="satVisualCanvas" hidden role="img" aria-label="Цветной спутниковый снимок выбранного поля"></canvas><p id="satVisualStatus" role="status">Загружаем исходное изображение этой сцены…</p></div><div class="sat-visual-foot"><span id="satVisualMeta"></span><a id="satVisualSource" target="_blank" rel="noopener">Проверить сцену в каталоге ↗</a></div><p class="sat-help">Это цветная композиция выбранного наблюдения. Серая штриховка внутри поля отмечает участки без пригодных данных для NDVI: облака, тени, снег или отсутствие покрытия.</p></div><div id="satMetrics" class="sat-metrics"></div><div id="satDistribution" class="sat-distribution"></div><p id="satInterpretation" class="sat-help"></p><div id="satChange" class="sat-change" hidden></div><div class="sat-buttons"><button id="satTiff">NDVI в GeoTIFF</button><button id="satReport">Отчёт / PDF</button><button id="satPoints">Точки для осмотра</button><button id="satCsv" hidden>Скачать точки CSV</button></div><p class="sat-help">NDVI — показатель растительности от −1 до 1. Он не измеряет урожай в т/га, азот, фосфор или калий. Значения зависят от фазы роста, почвы и других условий.</p></section><dialog id="satVisualDialog" class="sat-visual-dialog"><div><strong id="satVisualDialogTitle">Поле со спутника</strong><button id="satVisualClose" aria-label="Закрыть снимок">×</button></div><img id="satVisualLarge" alt="Цветной спутниковый снимок поля с границей"><p>Цветная композиция выбранной сцены · облачные пиксели скрыты · линия границы добавлена GeoZoning.</p></dialog>
 <section class="sat-card"><div class="sat-section-head"><div><span class="sat-kicker">ЛЕНТА НАБЛЮДЕНИЙ</span><h3>Доступные снимки</h3></div><span id="satCount" class="sat-count">0</span></div><p class="sat-help">«На карту» — рассчитать NDVI. «Сравнить» — сопоставить с уже открытым снимком на общих пригодных пикселях.</p><div id="satScenes" class="sat-scenes"><div class="sat-empty">Здесь появятся даты съёмки.<br>Выберите поле и нажмите «Найти снимки».</div></div></section>
 </div></div>
 <section class="sat-guide"><div><span class="sat-kicker">КАК ЭТИМ ПОЛЬЗОВАТЬСЯ</span><h3>Карта помогает выбрать,<br>куда идти в первую очередь.</h3><p>Снижение NDVI — повод проверить участок. Это может быть уборка, смена фазы, нехватка воды, повреждение растений или ошибка наблюдения. Причину выясняют на месте.</p><a href="#yield">Оценить урожайность по полевым пробам →</a></div><div class="sat-guide-notes"><article><b>10 или 30 метров</b><p>Один пиксель Sentinel-2 имеет шаг 10 м, Landsat и NASA HLS — 30 м. Спутник видит участки поля, а не отдельные растения. Узкие полосы и маленькие поля требуют более подробной съёмки.</p></article><article><b>Пробел — тоже информация</b><p>Облака, тени, вода, снег и сомнительные пиксели исключаются. Отсутствие данных не означает плохой посев.</p></article><article><b>Сравнивайте похожие условия</b><p>Учитывайте даты посева и уборки, фазу выбранной культуры и погоду. Две даты показывают изменение сигнала, но не объясняют его причину.</p></article></div></section>
 <details class="sat-method sat-card"><summary>Откуда данные и как выполнен расчёт</summary><p>Источники: Copernicus Sentinel-2 L2A через Earth Search / Element 84; Landsat Collection 2 и NASA HLS через Microsoft Planetary Computer. NASA HLS обрабатывает данные тех же Sentinel и Landsat, поэтому это не дополнительный спутник. Доступность файлов зависит от каталогов и сети.</p><p>Для Sentinel-2: Красный канал B04 и ближний инфракрасный B08 имеют шаг 10 м. NDVI = (B08 − B04) / (B08 + B04). Масштаб и смещение отражательной способности берутся из метаданных каждого канала.</p><p>Для Sentinel-2 используется маска SCL с шагом 20 м: учитываем классы 4 (растительность) и 5 (открытая почва). Для Landsat и NASA HLS применяется маска качества соответствующего источника. Для каждого пикселя проверяется его собственный класс качества. Маска может ошибаться; проверка поля обязательна. Значения NDVI ниже 0,3, от 0,3 до 0,6 и от 0,6 — условные группы для ориентации, а не агрономический диагноз.</p><p>Расчёт производится по исходной сетке снимка внутри границы (по центрам пикселей): 10 м для Sentinel-2 или 30 м для Landsat и NASA HLS. Цветная карта перепроецируется для отображения; GeoTIFF сохраняет исходную проекцию. Сравнение использует ближайший пиксель ранней даты и только пересечение пригодных данных. Изменение более ±0,10 — условный порог выделения, а не доказательство стресса.</p><p>До 5 000 га на одно поле, до года на поиск и до 500 записей каталога. Снимки соседних тайлов не сшиваются: неполное покрытие отмечается. Сохранённые поля хранятся только в этом браузере; скачайте GeoJSON для переноса. Новые снимки зависят от пролёта, обработки и облачности.</p><p><a href="https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a" target="_blank" rel="noopener">Каталог источника ↗</a> · <a href="https://sentiwiki.copernicus.eu/web/s2-products" target="_blank" rel="noopener">Описание Sentinel-2 ↗</a> · <a href="https://browser.dataspace.copernicus.eu/" target="_blank" rel="noopener">Copernicus Browser ↗</a></p><small>Contains modified Copernicus Sentinel data. Обработка: GeoZoning. Карта: © OpenStreetMap contributors; спутниковая подложка: Esri и поставщики, указанные на карте.</small></details>`;
 const sourceLabel=document.createElement('label');sourceLabel.className='sat-source-select';sourceLabel.innerHTML='<span>Источник снимков</span><select id="satSource"><option value="auto">Все источники · выбрать снимок</option><option value="sentinel">Sentinel-2 · 10 м</option><option value="landsat">Landsat 8/9 · 30 м</option><option value="nasa">NASA HLS · 30 м</option></select><small>NASA HLS повторно обрабатывает данные Sentinel и Landsat. Это не третий спутник.</small>';$('satCloud').closest('label').before(sourceLabel);const qualityNote=document.createElement('p');qualityNote.id='satSourceNote';qualityNote.className='sat-source-note';qualityNote.textContent='Проверим свежесть и видимость именно вашего поля.';$('satSearch').before(qualityNote);
 const visualLayerButton=document.createElement('button');visualLayerButton.type='button';visualLayerButton.dataset.satLayer='visual';visualLayerButton.textContent='Снимок даты';visualLayerButton.disabled=true;visualLayerButton.setAttribute('aria-pressed','false');$('satLayers').querySelector('[data-sat-layer="relative"]').before(visualLayerButton);$('satLayers').querySelector('[data-sat-layer="relative"]').setAttribute('aria-pressed','false');$('satLayers').querySelector('[data-sat-layer="base"]').setAttribute('aria-pressed','true');const editButton=document.createElement('button');editButton.type='button';editButton.id='satMapEdit';editButton.textContent='Править контур';editButton.disabled=true;editButton.setAttribute('aria-pressed','false');$('satMapDraw').after(editButton);$('satPixel').textContent='Наведите курсор на поле, чтобы увидеть NDVI и координаты точки.';
 const today=new Date(),from=new Date(today);from.setUTCDate(from.getUTCDate()-90);$('satFrom').value=from.toISOString().slice(0,10);$('satTo').value=today.toISOString().slice(0,10);$('satFrom').max=$('satTo').max=$('satTo').value;
 function status(text,error=false){$('satStatus').textContent=text;$('satStatus').classList.toggle('error',error);}
 function download(name,data,type='application/json'){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 function busy(on){host.classList.toggle('sat-busy',on);$('satStop').hidden=!on;host.querySelectorAll('button[data-scene]').forEach(b=>b.disabled=on||b.dataset.action==='compare'&&(!current||date(current.item.properties.datetime)===date(items[Number(b.dataset.scene)].properties.datetime)));['satSearch','satDemo','satDraw','satImport','satFinish','satLocate','satLibrary','satFrom','satTo','satCloud','satSource','satMapSource'].forEach(id=>{const el=$(id);if(el)el.disabled=on||id==='satSearch'&&!geometry;});}
 async function run(task){controller?.abort();const id=++operation;controller=new AbortController();const ownController=controller;const timer=setTimeout(()=>ownController.abort(),180000);busy(true);try{await task(controller.signal,id);}catch(e){if(id===operation)status(e.name==='AbortError'?'Загрузка остановлена. Можно выбрать другую дату или повторить попытку.':/fetch|Request failed|Failed to/i.test(e.message)?'Не удалось загрузить данные. Проверьте интернет и повторите попытку; архив иногда отвечает медленно.':e.message,true);}finally{clearTimeout(timer);ownController.abort();if(id===operation){controller=null;busy(false);}}}
 function clearPoints(){for(const p of pointLayers)p.remove();pointLayers=[];scouting=[];$('storyVisits')?.replaceChildren();$('satCsv').hidden=true;}
 function clearEditHandles(){for(const marker of editMarkers)marker.remove();editMarkers=[];}
 function updateFieldShape(ring){geometry={type:'Polygon',coordinates:[ring]};fieldLayer.setLatLngs(ring.map(p=>[p[1],p[0]]));$('satFieldInfo').textContent=`${fmt(C.area(ring))} га · граница WGS84 · тяните крупные точки, нажимайте «+» для новой вершины`;}
 function renderEditHandles(){clearEditHandles();if(!editingBoundary||!geometry||!map)return;const ring=geometry.coordinates[0],vertices=ring.slice(0,-1);vertices.forEach((p,i)=>{const marker=L.marker([p[1],p[0]],{draggable:true,zIndexOffset:950,icon:L.divIcon({className:'sat-edit-handle',html:'<span title="Перетащить вершину"></span>',iconSize:[20,20],iconAnchor:[10,10]})}).addTo(map);let before=null;marker.on('dragstart',()=>{before=geometry.coordinates[0].map(x=>x.slice());});marker.on('drag',e=>{const next=geometry.coordinates[0].map(x=>x.slice()),ll=e.target.getLatLng();next[i]=[ll.lng,ll.lat];next[next.length-1]=next[0].slice();updateFieldShape(next);});marker.on('dragend',()=>{try{geometry=C.validate(geometry);boundaryHistory.push({geometry:{type:'Polygon',coordinates:[before]},name:$('satName').value});renderEditHandles();stopActive();clearResult();sendField("edited");resetSeason();loadFieldWeather();syncBoundaryActions();status('Граница изменена. Автоматически ищем свежий снимок…');autoAnalyzeLatest();}catch(e){updateFieldShape(before);renderEditHandles();status('Такую границу сохранить нельзя: '+e.message,true);}});editMarkers.push(marker);});vertices.forEach((p,i)=>{const next=vertices[(i+1)%vertices.length],mid=[(p[0]+next[0])/2,(p[1]+next[1])/2],marker=L.marker([mid[1],mid[0]],{zIndexOffset:925,icon:L.divIcon({className:'sat-mid-handle',html:'<span title="Добавить вершину">+</span>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(map);marker.on('click',e=>{L.DomEvent.stopPropagation(e);if(vertices.length>=40)return status('Для одного поля достаточно 40 вершин.',true);const before=geometry.coordinates[0].map(x=>x.slice()),updated=before.slice(0,-1);updated.splice(i+1,0,mid);updated.push(updated[0].slice());boundaryHistory.push({geometry:{type:'Polygon',coordinates:[before]},name:$('satName').value});updateFieldShape(updated);renderEditHandles();stopActive();clearResult();sendField("edited");resetSeason();loadFieldWeather();syncBoundaryActions();status('Добавлена новая вершина. Перетащите крупную точку на край поля.');});editMarkers.push(marker);});}
 function clearResult(){visualController?.abort();current=previous=delta=null;overlay?.remove();overlay=null;visualOverlay?.remove();visualOverlay=null;hoverTooltip?.remove();clearPoints();$('satResults').hidden=true;mode='base';$('satMapTitle').textContent='Ваше поле на карте';$('satMapSubtitle').textContent='Выберите снимок из архива';$('satLegend').textContent='Подложка — ориентир, не снимок для анализа.';$('satPixel').textContent='Наведите курсор на поле после расчёта, чтобы узнать NDVI.';layerButtons();}
 function snapshotBoundary(){return geometry?{geometry:JSON.parse(JSON.stringify(geometry)),name:$('satName').value}:null;}
 function syncBoundaryActions(){const canUndo=drawing?points.length>0:boundaryHistory.length>0,canClear=drawing?points.length>0:!!geometry;$('satUndoField').disabled=$('satMapUndo').disabled=!canUndo;$('satClear').disabled=$('satMapClear').disabled=!canClear;$('satMapFinish').hidden=!drawing;$('satMapFinish').disabled=points.length<3;$('satMapDraw').hidden=drawing;$('satMapEdit').hidden=drawing;$('satMapEdit').disabled=!geometry||drawing;$('satMapEdit').textContent=editingBoundary?'Готово с контуром':'Править контур';$('satMapEdit').setAttribute('aria-pressed',String(editingBoundary));$('satDrawTip').hidden=!drawing;}
 function setField(g,name,auto=true,remember=true){
   const previous=snapshotBoundary(),next=C.validate(g);
   if(name!=null)name=String(name).slice(0,100);
   if(window.Farm?.canReplace(next,name)===false){
     status('Сначала сохраните фото и замеры текущего поля.',true);return false;
   }
   stopActive();geometry=next;editingBoundary=false;clearEditHandles();
   if(remember&&previous)boundaryHistory.push(previous);
   clearResult();items=[];renderScenes();fieldLayer?.remove();
   fieldLayer=L.polygon(geometry.coordinates[0].map(p=>[p[1],p[0]]),{className:'sat-field-outline',color:'#ffffff',weight:4,opacity:1,fillColor:'#ffffff',fillOpacity:0,lineCap:'round',lineJoin:'round'}).addTo(map);
   map.fitBounds(fieldLayer.getBounds(),{padding:[35,35],maxZoom:16});
   $('satName').value=name??(previous?'':$('satName').value);sendField('boundary');
   $('satFieldInfo').textContent=`${fmt(C.area(geometry.coordinates[0]))} га · граница WGS84 · для правки нажмите «Править контур»`;
   $('satSave').disabled=$('satBoundary').disabled=$('satFit').disabled=$('satSearch').disabled=false;
   syncBoundaryActions();loadFieldWeather();resetSeason();status(auto?'Граница готова. Ищем свежий снимок автоматически…':'Граница готова. Выберите период и найдите снимки.');renderRisks();
   if(auto)setTimeout(()=>{if(geometry===next)autoAnalyzeLatest()},0);
   return true;
 }
 function saveLibrary(){try{localStorage.setItem(storageKey,JSON.stringify(library));return true;}catch{status('Браузер не разрешил сохранение. Скачайте границу GeoJSON.',true);return false;}}
 function renderLibrary(){const select=$('satLibrary');select.replaceChildren(new Option('Выберите поле…',''));library.forEach((f,i)=>select.add(new Option(f.name,String(i))));}
 try{library=JSON.parse(localStorage.getItem(storageKey)||'[]').slice(0,12).filter(f=>{try{C.validate(f.geometry);return typeof f.name==='string';}catch{return false;}});}catch{library=[];}renderLibrary();
 function cancelDraw(){drawing=false;points=[];drawLayer?.remove();drawLayer=null;$('satDrawActions').hidden=true;map?.getContainer().classList.remove('sat-drawing');syncBoundaryActions();}
 function drawingTolerance(){if(!map)return 10;const a=map.containerPointToLatLng([0,0]),b=map.containerPointToLatLng([18,0]);return Math.max(3,Math.min(60,map.distance(a,b)));}
 function cleanDrawingPoints(list){const tolerance=drawingTolerance(),clean=[];for(const p of list){if(!clean.length||map.distance(L.latLng(p[0],p[1]),L.latLng(clean.at(-1)[0],clean.at(-1)[1]))>=tolerance)clean.push(p);}if(clean.length>3&&map.distance(L.latLng(clean[0][0],clean[0][1]),L.latLng(clean.at(-1)[0],clean.at(-1)[1]))<tolerance*1.5)clean.pop();return clean;}
 function draw(){drawLayer?.remove();drawLayer=L.layerGroup().addTo(map);if(points.length){const style={color:'#efff96',weight:4,opacity:1,lineCap:'round',lineJoin:'round'};(points.length>=3?L.polygon(points,{...style,fillColor:'#315b45',fillOpacity:.16}):L.polyline(points,style)).addTo(drawLayer);points.forEach((p,i)=>L.circleMarker(p,{radius:i?5:7,color:'#fff',weight:3,fillColor:i?'#315b45':'#d7ee70',fillOpacity:1}).bindTooltip(i?'Вершина':'Начало · нажмите рядом, чтобы замкнуть',{direction:'top',opacity:.9}).addTo(drawLayer));}syncBoundaryActions();$('satDrawTip').textContent=points.length<3?`Поставьте ещё ${3-points.length} ${points.length===2?'точку':'точки'}`:'Нажмите рядом с первой точкой или кнопку «Готово»';status(`Поставлено точек: ${points.length}. ${points.length>=3?'Нажмите рядом с первой точкой, чтобы замкнуть контур.':'Продолжайте ставить точки по краю поля.'}`);}
 function startDraw(){cancelDraw();editingBoundary=false;clearEditHandles();drawing=true;$('satDrawActions').hidden=false;map.getContainer().classList.add('sat-drawing');syncBoundaryActions();status('Ставьте точки по краю поля. Нужно минимум три точки; затем нажмите «Готово».');}
 function finishDraw(){try{points=cleanDrawingPoints(points);if(points.length<3)throw Error('Поставьте минимум три разные точки. Слишком близкие точки объединяются автоматически.');const ring=points.map(p=>[p[1],p[0]]);ring.push(ring[0].slice());if(setField({type:'Polygon',coordinates:[ring]}))cancelDraw();}catch(e){status(e.message,true);}}
 function undoBoundary(){if(drawing){points.pop();draw();return;}const previous=boundaryHistory.pop();if(!previous)return status('Больше нечего отменять.');setField(previous.geometry,previous.name,true,false);status('Предыдущее состояние границы восстановлено.');syncBoundaryActions();}
 function clearBoundary(){if(drawing){points=[];draw();status('Точки текущей обводки очищены. Можно начать заново.');return;}if(!geometry)return;boundaryHistory.push(snapshotBoundary());controller?.abort();editingBoundary=false;clearEditHandles();fieldLayer?.remove();fieldLayer=null;clearResult();geometry=null;sendField("empty");renderRisks();items=[];renderScenes();resetWeather();resetSeason();$('satFieldInfo').textContent='Поле ещё не выбрано';$('satSave').disabled=$('satBoundary').disabled=$('satFit').disabled=$('satSearch').disabled=true;syncBoundaryActions();status('Поле очищено. Нажмите «Назад», чтобы восстановить его, или обведите новое.');}
 async function init(){if(initialized)return;initialized=true;try{
  for(const file of ['vendor/leaflet.js','vendor/proj4.js','vendor/geotiff.js'])await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=file;s.onload=resolve;s.onerror=()=>reject(Error('Не загрузились компоненты карты. Обновите страницу при стабильном интернете.'));document.head.append(s);});
  map=L.map('satMap',{center:[45.15,42.10],zoom:12,scrollWheelZoom:true,doubleClickZoom:true});map.attributionControl.setPrefix(false);
  const street=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});
  const imagery=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles &copy; Esri — Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community'}).addTo(map);
  L.control.layers({'Спутниковая подложка':imagery,'Карта дорог':street},null,{position:'topright'}).addTo(map);L.control.scale({imperial:false}).addTo(map);
  let tileErrors=0;for(const layer of [imagery,street])layer.on('tileerror',()=>{if(++tileErrors===3)status('Подложка карты не загрузилась. Можно переключить её в правом углу или импортировать границу GeoJSON.',true);});
  map.on('click',e=>{if(drawing){const point=[e.latlng.lat,e.latlng.lng],tolerance=drawingTolerance();if(points.length>=3&&map.distance(e.latlng,L.latLng(points[0][0],points[0][1]))<tolerance*1.5){finishDraw();return;}if(points.length&&map.distance(e.latlng,L.latLng(points.at(-1)[0],points.at(-1)[1]))<tolerance){status('Эта точка слишком близко к предыдущей — поставьте её дальше по границе.');return;}points.push(point);draw();return;}if(!current)return;const ll=[e.latlng.lng,e.latlng.lat],v=C.sample(mode==='spectral'?spectral:mode==='before'?previous||current:current,ll,proj4),d=delta&&C.sample({...current,values:delta.values},ll,proj4);$('satPixel').textContent=`${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)} · ${Number.isFinite(v)?`${mode==='spectral'?spectral.kind:'NDVI'} ${fmt(v,3)}`:'нет пригодных данных в этой точке'}${mode==='delta'&&Number.isFinite(d)?` · изменение ${d>0?'+':''}${fmt(d,3)}`:''}`;});
  map.on('mousemove',e=>{if(drawing||!current||!geometry)return;const ll=[e.latlng.lng,e.latlng.lat];if(!C.inside(ll,geometry.coordinates[0])){hoverTooltip?.remove();return;}const target=mode==='spectral'?spectral:mode==='before'?previous||current:current,value=C.sample(target,ll,proj4),change=mode==='delta'&&delta?C.sample({...current,values:delta.values},ll,proj4):NaN;let heading='Нет пригодных данных',detail='Облака, снег, тени или отсутствие данных';if(Number.isFinite(value)){heading=`${mode==='spectral'?spectral.kind:'NDVI'} ${fmt(value,3)}`;detail=mode==='spectral'?spectralInfo[spectral.kind][2]:mode==='relative'?value<relativeBreaks[0]?'Ниже по этому полю':value<relativeBreaks[1]?'Средне по этому полю':'Выше по этому полю':value<.3?'Низкое значение':value<.6?'Среднее значение':'Высокое значение';}if(mode==="delta"&&Number.isFinite(change))detail+=` · изменение ${change>0?'+':''}${fmt(change,3)}`;if(!hoverTooltip)hoverTooltip=L.tooltip({direction:'top',offset:[0,-14],opacity:1,interactive:false,className:'sat-hover-tooltip'});hoverTooltip.setLatLng(e.latlng).setContent(`<strong>${heading}</strong><span>${detail}</span><small>${date(target.item.properties.datetime)} · ${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}</small>`);if(!map.hasLayer(hoverTooltip))hoverTooltip.addTo(map);});map.on('mouseout',()=>hoverTooltip?.remove());
  bind();busy(false);status('Карта готова. Обведите поле или попробуйте архивный пример.');
 }catch(e){initialized=false;status(e.message,true);}}
 function layerButtons(){host.querySelectorAll('[data-sat-layer]').forEach(b=>{const m=b.dataset.satLayer;b.disabled=m==='visual'?!visualOverlay:m==='ndvi'||m==='relative'?!current:m==='before'||m==='delta'?!previous:false;b.setAttribute('aria-pressed',String(m===mode));});}
 const ndviStops=[[-.1,[137,64,61]],[.1,[189,95,64]],[.25,[225,151,73]],[.4,[224,207,109]],[.55,[155,188,100]],[.7,[75,145,85]],[.85,[32,99,68]]];
 function relativeColor(value,low,high){if(!Number.isFinite(value))return [137,146,147];if(high-low<.015)return [228,204,137];const t=Math.max(0,Math.min(1,(value-low)/(high-low)));return ndviColor(.1+.75*t);}
 function ndviColor(value){if(value<=ndviStops[0][0])return ndviStops[0][1];for(let i=1;i<ndviStops.length;i++){const [limit,end]=ndviStops[i],start=ndviStops[i-1];if(value<=limit){const t=(value-start[0])/(limit-start[0]);return end.map((n,j)=>Math.round(start[1][j]+(n-start[1][j])*t));}}return ndviStops.at(-1)[1];}
 function noDataColor(x,y){return (x+y)%12<5?[83,94,103]:[210,217,222];}
 function paint(){if(!current)return;const result=mode==='spectral'?spectral:mode==='before'?previous:current;overlay?.remove();overlay=null;layerButtons();if(mode==='base'){visualOverlay?.remove();$('satLegend').textContent='Подложка нужна для ориентира. Дата её съёмки неизвестна; она не участвует в расчётах.';$('satMapTitle').textContent='Спутниковая подложка';$('satMapSubtitle').textContent='Ориентир на местности · дата съёмки неизвестна';return;}
  if(mode==='visual'){$('satLegend').textContent=visualOverlay?`Цветной снимок ${C.label(result.item)}. Серая штриховка — нет пригодных данных для NDVI.`:'Загружаем цветной снимок выбранной даты…';$('satMapTitle').textContent='Поле со спутника';$('satMapSubtitle').textContent=`${date(result.item.properties.datetime)} · ${C.label(result.item)} · естественные цвета`;if(visualOverlay){visualOverlay.setOpacity(Number($('satOpacity').value)/100);visualOverlay.addTo(map);fieldLayer?.bringToFront();}return;}
  visualOverlay?.remove();
  const b=C.bounds(geometry.coordinates[0]),north=Math.log(Math.tan(Math.PI/4+b[3]*Math.PI/360)),south=Math.log(Math.tan(Math.PI/4+b[1]*Math.PI/360)),ratio=(b[2]-b[0])*Math.PI/180/(north-south),canvas=document.createElement('canvas');canvas.width=ratio>=1?750:Math.max(1,Math.round(750*ratio));canvas.height=ratio>=1?Math.max(1,Math.round(750/ratio)):750;const ctx=canvas.getContext('2d'),image=ctx.createImageData(canvas.width,canvas.height),projection=C.crs(result.epsg),toSource=proj4('EPSG:4326',projection),vals=mode==='delta'?delta.values:result.values,valid=mode==='relative'?[...result.values].filter(Number.isFinite).sort((a,b)=>a-b):[],q1=valid.length?valid[Math.floor((valid.length-1)*.33)]:.3,q2=valid.length?valid[Math.floor((valid.length-1)*.67)]:.6,p10=valid.length?valid[Math.floor((valid.length-1)*.10)]:.1,p90=valid.length?valid[Math.floor((valid.length-1)*.90)]:.8;relativeBreaks=[q1,q2];
  for(let y=0;y<canvas.height;y++){const lat=(2*Math.atan(Math.exp(north-(y+.5)/canvas.height*(north-south)))-Math.PI/2)*180/Math.PI;for(let x=0;x<canvas.width;x++){const lon=b[0]+(x+.5)/canvas.width*(b[2]-b[0]);if(!C.inside([lon,lat],geometry.coordinates[0]))continue;const xy=toSource.forward([lon,lat]),px=Math.floor((xy[0]-result.origin[0])/result.step),py=Math.floor((result.origin[1]-xy[1])/result.step);let v=NaN;if(px>=0&&py>=0&&px<result.width&&py<result.height)v=vals[py*result.width+px];const relativeClass=v<q1?0:v<q2?1:2,color=!Number.isFinite(v)?noDataColor(x,y):mode==='delta'?(v<-.1?[175,92,71]:v>.1?[44,123,115]:[221,217,187]):mode==='relative'?relativeColor(v,p10,p90):mode==='spectral'?relativeColor(v,-1,1):ndviColor(v);const i=(y*canvas.width+x)*4;image.data.set([...color,255],i);}}
  ctx.putImageData(image,0,0);overlay=L.imageOverlay(canvas.toDataURL(),[[b[1],b[0]],[b[3],b[2]]],{opacity:Number($('satOpacity').value)/100,interactive:false}).addTo(map);fieldLayer.bringToFront();
  $('satLegend').innerHTML=mode==='delta'?'<span><i style="background:#af5c47"></i>Снижение &lt; −0,10</span><span><i style="background:#ddd9bb"></i>В пределах ±0,10</span><span><i style="background:#2c7b73"></i>Рост &gt; +0,10</span><span><i class="nodata"></i>Нет общих данных</span>':mode==='relative'?`<div class="sat-gradient-legend"><strong>Контраст внутри поля · относительная шкала</strong><div><span>${fmt(p10,2)}</span><i></i><span>${fmt(p90,2)}</span></div><small>Показаны различия внутри выбранного поля. Даже зелёная зона может иметь низкий абсолютный NDVI.</small></div><span><i class="nodata"></i>Нет оценки</span>`:'<div class="sat-gradient-legend"><strong>Шкала NDVI</strong><div><span>0,0</span><i></i><span>0,8+</span></div><small>Коричневый — ниже индекс · зелёный — выше. Наведите курсор для точного значения.</small></div><span><i class="nodata"></i>Нет оценки</span>';
  if(mode==='spectral'){
    $('satMapTitle').textContent=result.kind+' · '+date(sceneDate(result.item));
    $('satMapSubtitle').textContent=spectralInfo[result.kind][2];
    $('satLegend').innerHTML='<div class="farm-scale"><span>−1</span><i></i><span>+1</span></div><small>'+result.kind+' · штриховка означает пропуски</small>';return;
   }
   $('satMapTitle').textContent=mode==='delta'?'Изменение NDVI':mode==='relative'?'Контраст внутри поля':'Карта растительности · NDVI';$('satMapSubtitle').textContent=mode==='delta'?`${date(previous.item.properties.datetime)} → ${date(current.item.properties.datetime)} · шаг ${current.step} м`:`${date(result.item.properties.datetime)} · ${C.label(result.item)} · шаг ${result.step} м${mode==='relative'?' · относительные зоны':''}`;
 }
 function coreInside(lon,lat,result){return C.inside([lon,lat],result.geometry.coordinates[0]);}
 function drawVisual(canvas,result,visual,maxSize=900){
   const b=C.bounds(result.geometry.coordinates[0]),padX=(b[2]-b[0])*.08,padY=(b[3]-b[1])*.08,west=b[0]-padX,east=b[2]+padX,south=b[1]-padY,north=b[3]+padY;
   const merc=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360)),mNorth=merc(north),mSouth=merc(south),ratio=(east-west)*Math.PI/180/(mNorth-mSouth);
   canvas.width=ratio>=1?maxSize:Math.max(1,Math.round(maxSize*ratio));canvas.height=ratio>=1?Math.max(1,Math.round(maxSize/ratio)):maxSize;
   const ctx=canvas.getContext('2d'),image=ctx.createImageData(canvas.width,canvas.height),projection=proj4('EPSG:4326',C.crs(result.epsg));
   for(let y=0;y<canvas.height;y++){const lat=(2*Math.atan(Math.exp(mNorth-(y+.5)/canvas.height*(mNorth-mSouth)))-Math.PI/2)*180/Math.PI;for(let x=0;x<canvas.width;x++){
    const lon=west+(x+.5)/canvas.width*(east-west),xy=projection.forward([lon,lat]),px=Math.floor((xy[0]-visual.origin[0])/visual.stepX),py=Math.floor((visual.origin[1]-xy[1])/visual.stepY),at=(y*canvas.width+x)*4;
    const insideField=coreInside(lon,lat,result);
    const column=Math.floor((xy[0]-result.origin[0])/result.step);
    const row=Math.floor((result.origin[1]-xy[1])/result.step);
    const valid=column>=0&&row>=0&&column<result.width&&row<result.height&&Number.isFinite(result.values[row*result.width+column]);
    const hasColor=px>=0&&py>=0&&px<visual.width&&py<visual.height;
    if(insideField&&(!valid||!hasColor)){
      image.data.set([...noDataColor(x,y),255],at);
    }else if(hasColor){
      const index=py*visual.width+px;
      image.data.set([visual.bands[0][index],visual.bands[1][index],visual.bands[2][index],255],at);
    }
   }}
   ctx.putImageData(image,0,0);ctx.beginPath();result.geometry.coordinates[0].forEach(([lon,lat],i)=>{const x=(lon-west)/(east-west)*canvas.width,y=(mNorth-merc(lat))/(mNorth-mSouth)*canvas.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();ctx.lineJoin='round';ctx.strokeStyle='#17442e';ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle='#f2ffd1';ctx.lineWidth=3;ctx.stroke();
 }
 async function renderVisual(result){
  visualController?.abort();visualOverlay?.remove();visualOverlay=null;layerButtons();visualController=new AbortController();const signal=visualController.signal;
  const canvas=$('satVisualCanvas'),message=$('satVisualStatus');canvas.hidden=true;message.hidden=false;message.textContent='Загружаем цветное изображение этой сцены…';$('satVisualOpen').disabled=true;
  $('satVisualMeta').textContent=`${date(result.item.properties.datetime)} · ${C.label(result.item)} · ${result.item.id}`;
  $('satVisualSource').href=C.itemUrl(result.item);
  try{
   const visual=await C.loadVisual(result.item,result,{GeoTIFF},signal);
   if(signal.aborted||current!==result)return;
   drawVisual(canvas,result,visual);
   const b=C.bounds(result.geometry.coordinates[0]),padX=(b[2]-b[0])*.08,padY=(b[3]-b[1])*.08;
   visualOverlay=L.imageOverlay(canvas.toDataURL(),[[b[1]-padY,b[0]-padX],[b[3]+padY,b[2]+padX]],{opacity:Number($('satOpacity').value)/100,interactive:false});
   canvas.hidden=false;message.hidden=true;$('satVisualOpen').disabled=false;layerButtons();if(mode==='visual')paint();
  }catch(e){if(signal.aborted||current!==result)return;message.textContent=e.name==='AbortError'?'Загрузка остановлена.':`Цветное изображение этой сцены не загрузилось: ${e.message} Откройте запись в каталоге или выберите другую дату.`;}
 }
 const measuredCoverage=new WeakMap();
 function renderTimeline(){const rail=$('satTimeline');if(!rail)return;rail.hidden=!items.length;rail.replaceChildren();if(!items.length)return;const title=document.createElement('div');title.className='sat-timeline-label';title.innerHTML='<strong>Лента снимков</strong><small>Выберите дату или листайте список стрелками</small>';rail.append(title);const row=document.createElement('div');row.className='sat-timeline-row';const track=document.createElement('div');track.className='sat-timeline-track';track.id='satTimelineTrack';track.tabIndex=0;track.setAttribute('aria-label','Даты спутниковых снимков');items.forEach((item,i)=>{const button=document.createElement('button');button.type='button';button.className='sat-date-chip';button.dataset.scene=i;button.setAttribute('aria-pressed',String(current?.item.id===item.id));button.innerHTML=`<strong>${escape(date(item.properties.datetime))}</strong><small>${escape(C.label(item))} · ${fmt(item.properties['eo:cloud_cover'])}% облаков</small>`;const measured=measuredCoverage.get(item);if(Number.isFinite(measured)){const quality=document.createElement("small");quality.textContent=fmt(measured*100)+"% поля пригодно";button.append(quality);}track.append(button);});for(const [direction,symbol] of [[-1,'‹'],[1,'›']]){const arrow=document.createElement('button');arrow.type='button';arrow.className='sat-timeline-arrow';arrow.dataset.scroll=direction;arrow.setAttribute('aria-label',direction<0?'Более новые даты':'Более ранние даты');arrow.textContent=symbol;if(direction<0)row.append(arrow);else row.append(track,arrow);}rail.append(row);}
 function renderScenes(){renderTimeline();const list=$('satScenes');list.replaceChildren();$('satCount').textContent=items.length;if(!items.length){list.innerHTML='<div class="sat-empty">Снимков пока нет. Выберите поле и период поиска.</div>';return;}items.forEach((f,i)=>{const row=document.createElement('article');row.className='sat-scene';const opened=current?.item.id===f.id||previous?.item.id===f.id;row.innerHTML=`<div class="sat-scene-date"><b>${escape(date(f.properties.datetime))}</b><span>${escape(C.label(f))} · ${C.resolution(f)} м</span></div><div class="sat-cloud"><strong>${fmt(f.properties['eo:cloud_cover'])}%</strong><small>облаков на всей сцене</small></div><div class="sat-scene-actions"><button data-scene="${i}" data-action="view">${opened?'Открыт · на карту':'На карту'}</button><button data-scene="${i}" data-action="compare" ${!current||date(current.item.properties.datetime)===date(f.properties.datetime)?'disabled':''}>Сравнить</button></div>`;list.append(row);});}
 function resultView(){const s=current.stats,coverage=s.fieldCoverage;$('satResults').hidden=false;$('satResultTitle').textContent=`${date(current.item.properties.datetime)} · ${$('satName').value||'Выбранное поле'}`;$('satSourceNote').textContent=`Выбран ${C.label(current.item)} · ${date(current.item.properties.datetime)} · шаг ${current.step} м · видно ${fmt(coverage*100)}% поля. Нет данных на облачных и затенённых пикселях.`;$('satQuality').textContent=coverage>=.8?'Большая часть поля видна':coverage>=.5?'Оценка части поля':'Мало пригодных данных';$('satQuality').dataset.level=coverage>=.8?'good':'partial';$('satMetrics').innerHTML=`<div><span>Пригодно внутри поля</span><strong>${fmt(coverage*100)}<small>%</small></strong></div><div><span>Средний NDVI</span><strong>${fmt(s.mean,2)}</strong></div><div><span>Площадь границы</span><strong>${fmt(C.area(geometry.coordinates[0]))}<small>га</small></strong></div><div><span>Пикселей с оценкой</span><strong>${s.valid.toLocaleString('ru-RU')}</strong></div>`;
  $('satDistribution').innerHTML=s.valid?s.counts.map((n,i)=>`<span style="width:${n/s.valid*100}%;background:${C.colors[i]}" title="${['Ниже 0,3','0,3–0,6','От 0,6'][i]}: ${fmt(n/s.valid*100)}% пригодных пикселей"></span>`).join(''):'';
  $('satInterpretation').textContent=`${s.valid?`Диапазон NDVI ${fmt(s.min,2)}…${fmt(s.max,2)}. Ниже 0,3: ${fmt(s.counts[0]/s.valid*100)}%; 0,3–0,6: ${fmt(s.counts[1]/s.valid*100)}%; от 0,6: ${fmt(s.counts[2]/s.valid*100)}% пригодных пикселей.`:'Пригодных пикселей нет. Попробуйте другую дату.'} ${coverage<.8?'Среднее описывает только видимую часть, а не всё поле. ':''}${s.inTileCoverage<.97?'Снимок покрывает поле частично; соседние тайлы не сшиваются. ':''}${C.area(geometry.coordinates[0])<2?'Для маленького поля результат особенно чувствителен к смешанным пикселям по краям. ':''}Облака и другие исключённые данные показаны серым.`;
  $('satChange').hidden=!delta;if(delta){$('satChange').innerHTML=`<b>${date(previous.item.properties.datetime)} → ${date(current.item.properties.datetime)}</b><strong>${delta.mean===null?'Нет общих данных':`${delta.mean>0?'+':''}${fmt(delta.mean,3)} NDVI`}</strong><p>Общие пригодные данные: ${fmt(delta.coverage*100)}% поля. ${delta.valid?`Снижение более 0,10: ${fmt(delta.down/delta.valid*100)}%; рост: ${fmt(delta.up/delta.valid*100)}% общих пикселей. Площадь снижения около ${fmt(delta.coverage*delta.down/delta.valid*C.area(geometry.coordinates[0]))} га.`:''} ${delta.coverage<.8?'Сравнение неполное. ':''}Изменение не объясняет причину: учитывайте фазу и проведённые работы.</p>`;}
  $('satTiff').disabled=!s.valid;$('satPoints').disabled=!s.valid;paint();renderScenes();renderVisual(current);
 }
 async function loadScene(index,comparison){const item=items[index];if(!item||comparison&&!current)return;cancelDraw();await run(async(signal,id)=>{status('Читаем красный и инфракрасный каналы и маску облаков. Обычно это занимает до минуты…');let result=[current,previous].find(x=>x?.item.id===item.id);if(!result){for(let attempt=0;attempt<2;attempt++){const attemptController=new AbortController();try{result=await C.load(item,geometry,{GeoTIFF,proj4},AbortSignal.any([signal,attemptController.signal]),msg=>{if(id===operation)status(msg+' · считаем только выбранное поле');});break;}catch(e){signal.throwIfAborted();if(attempt||!/fetch|Request failed|Failed to/i.test(e.message))throw e;status('Источник прервал загрузку. Повторяем один раз…');}finally{attemptController.abort();}}}signal.throwIfAborted();measuredCoverage.set(item,result.stats.fieldCoverage);if(comparison){const pair=[current,result].sort((a,b)=>a.item.properties.datetime.localeCompare(b.item.properties.datetime));previous=pair[0];current=pair[1];delta=C.compare(previous,current,proj4);mode='delta';}else{current=result;previous=delta=null;mode='relative';}clearPoints();resultView();status(`Готово · ${C.label(current.item)} · видно ${fmt(current.stats.fieldCoverage*100)}% поля. Облачные пиксели скрыты, остальные показаны на карте.`);});}
 async function search(){cancelDraw();await run(async(signal)=>{status('Ищем реальные снимки в открытом каталоге…');const found=await C.search(geometry,$('satFrom').value,$('satTo').value,Number($('satCloud').value),signal,$('satSource').value);signal.throwIfAborted();items=found.items;renderScenes();$('satSourceNote').textContent=found.errors.length?`Часть каталогов не ответила: ${found.errors.join(' · ')}`:'Снимки из открытых каталогов. Пригодность поля проверяется после загрузки каналов.';status(items.length?`Найдено снимков: ${items.length}. ${found.truncated?'Показана часть архива; сузьте период. ':''}Выберите дату или запустите автоотбор.`:'Подходящих снимков нет. Увеличьте период или допустимую облачность.');});}














































 function fieldFeature(){return {type:'Feature',geometry,properties:{name:$('satName').value||'Поле',area_ha:C.area(geometry.coordinates[0]),source:'GeoZoning user boundary',crs:'WGS84'}};}
 let scouting=[];
 function makePoints(){clearPoints();const candidates=[];for(let i=0;i<current.values.length;i++)if(Number.isFinite(current.values[i]))candidates.push(i);const rank=i=>delta?.values[i]<-.10?-3+delta.values[i]:current.values[i];candidates.sort((a,b)=>rank(a)-rank(b));scouting=[];for(const i of candidates){const xy=[current.origin[0]+(i%current.width+.5)*current.step,current.origin[1]-(Math.floor(i/current.width)+.5)*current.step];if(scouting.some(p=>Math.hypot(xy[0]-p.xy[0],xy[1]-p.xy[1])<100))continue;const ll=proj4(C.crs(current.epsg),'EPSG:4326',xy);scouting.push({xy,ll,ndvi:current.values[i]});if(scouting.length===3)break;}scouting.forEach((p,i)=>{const marker=L.circleMarker([p.ll[1],p.ll[0]],{radius:9,color:'#fff',weight:2,fillColor:'#213f36',fillOpacity:1}).bindTooltip(`Точка ${i+1} · NDVI ${fmt(p.ndvi,3)}`,{permanent:true,direction:'top'}).addTo(map);pointLayers.push(marker);});$('satCsv').hidden=!scouting.length;status(`Выбрано точек: ${scouting.length}. Сначала проверяем снижение, затем низкий NDVI, не готовый GPS-маршрут и не диагноз. Проверьте доступность и фазу посева.`);}
 function exportTiff(){try{const buffer=C.geotiff(current);download(`NDVI_${current.item.properties.datetime.slice(0,10)}.tif`,buffer,'image/tiff');status(`GeoTIFF сохранён: NDVI в исходной сетке UTM, ${current.step} м; нет данных = −9999.`);}catch(e){status('Не удалось создать GeoTIFF: '+e.message,true);}}
 function report(){const s=current.stats;const body=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GeoZoning · спутниковый отчёт</title><style>body{font:16px/1.6 system-ui;max-width:920px;margin:40px auto;padding:24px;color:#234334}h1{font-size:32px}h2{margin-top:32px}table{border-collapse:collapse;width:100%}td,th{text-align:left;border-bottom:1px solid #ddd;padding:10px}small{color:#57675c}button{padding:12px 20px}pre{white-space:pre-wrap;font-size:12px;overflow-wrap:anywhere}@media print{button{display:none}body{margin:0}}</style><button onclick="window.print()">Печать / сохранить PDF</button><p>GEOZONING · СПУТНИКОВЫЙ МОНИТОРИНГ ПОЛЯ</p><h1>${escape($('satName').value||'Выбранное поле')}</h1><p>Дата съёмки: <b>${date(current.item.properties.datetime)}</b>. Источник: ${escape(C.label(current.item))} / ${escape(current.item._geoSource==='sentinel'?'Earth Search':'Microsoft Planetary Computer')}. Расчёт: ${date(current.computedAt)}.</p><table><tr><td>Площадь границы</td><td>${fmt(C.area(geometry.coordinates[0]))} га</td></tr><tr><td>Пригодно внутри всего поля</td><td>${fmt(s.fieldCoverage*100)}%</td></tr><tr><td>Средний NDVI по пригодным пикселям</td><td>${fmt(s.mean,3)}</td></tr><tr><td>Диапазон</td><td>${fmt(s.min,3)}…${fmt(s.max,3)}</td></tr><tr><td>Шаг / проекция</td><td>${current.step} м / EPSG:${current.epsg}</td></tr></table><p>${escape($('satInterpretation').textContent)}</p>${delta?`<h2>Сравнение дат</h2><p>${escape($('satChange').textContent)}</p>`:''}${overlay?`<h2>${escape($('satMapTitle').textContent)}</h2><p>${escape($('satMapSubtitle').textContent)}</p><img alt="Карта NDVI выбранного поля" style="display:block;max-width:100%;max-height:500px;image-rendering:pixelated" src="${overlay.getElement().src}"><p>${escape($('satLegend').textContent)}</p>`:''}<h2>Что проверить</h2><p>Сопоставьте участки с низким NDVI с фазой культуры, сроками сева и выполненными работами. На месте осмотрите растения и почву. По спутниковому индексу не назначаются удобрения и не определяется урожайность в т/га.</p><h2>Воспроизводимость</h2><p>NDVI рассчитывается из красного и ближнего инфракрасного каналов после масштаба и смещения. Облака, тени и снег исключаются по маске качества выбранного источника. Пиксели выбираются по центрам внутри границы. Условные пороги: 0,3 и 0,6. Сравнение: общие пригодные пиксели, ближайший сосед; порог изменения ±0,10.</p><p>Снимок: ${escape(current.item.id)}${previous?`<br>Ранняя дата: ${escape(previous.item.id)}`:''}</p><p><a href="${C.itemUrl(current.item)}">Метаданные источника</a></p><pre>${escape(JSON.stringify({boundary:fieldFeature(),calibration:current.calibration,comparison:previous?{item:previous.item.id,calibration:previous.calibration}:null},null,2))}</pre><small>Contains modified Copernicus Sentinel data. GeoZoning · Developed by Magomedaliev Ibragim.</small></html>`;download('GeoZoning_спутниковый_отчёт.html',body,'text/html');status('Отчёт скачан. Откройте его и нажмите «Печать / сохранить PDF».');}
 function placeIcon(p){const kind=(p.addresstype||p.type||'').toLowerCase();return /city|town|village|municipality|district|county|state/.test(kind)?'⌖':/road|street|house|building/.test(kind)?'▦':/farm|field|allotment/.test(kind)?'◫':'●';}
 function placeTitle(p){return p.name||p.display_name.split(',')[0];}
 function placeDetails(p){const parts=p.display_name.split(',').map(x=>x.trim()).filter(Boolean),title=placeTitle(p);return parts.filter(x=>x.toLowerCase()!==title.toLowerCase()).slice(0,4).join(', ');}
 function highlight(text,q){const safe=escape(text),needle=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return needle?safe.replace(new RegExp(`(${needle})`,'ig'),'<mark>$1</mark>'):safe;}
 function choosePlace(p){const lat=Number(p.lat),lon=Number(p.lon),label=placeTitle(p);$('satPlace').value=$('satMapPlace').value=label;$('satMapPlaceClear').hidden=false;$('satLat').value=lat.toFixed(6);$('satLon').value=lon.toFixed(6);placeMarker?.remove();placeMarker=L.circleMarker([lat,lon],{radius:8,color:'#fff',weight:3,fillColor:'#d95f45',fillOpacity:1}).bindTooltip(label,{direction:'top',offset:[0,-9]}).addTo(map);map.setView([lat,lon],14);$('satPlaceResults').hidden=$('satMapPlaceResults').hidden=true;status(geometry?'Место найдено. Текущее поле осталось сохранено; нажмите «К полю», чтобы вернуться к нему.':'Место найдено. Приблизьте карту и нажмите «Обвести поле».');}
 function activateSuggestion(results,direction){const buttons=[...results.querySelectorAll('[data-place]')];if(!buttons.length)return;let index=buttons.findIndex(b=>b.getAttribute('aria-selected')==='true');index=(index+direction+buttons.length)%buttons.length;buttons.forEach((b,i)=>b.setAttribute('aria-selected',String(i===index)));buttons[index].scrollIntoView({block:'nearest'});}
 async function findPlace(inputId='satPlace',resultsId='satPlaceResults',quiet=false){const input=$(inputId),results=$(resultsId),q=input.value.trim();if(q.length<2){results.hidden=true;if(!quiet)status('Введите хотя бы две буквы названия места.',true);return;}if(!quiet)status('Ищем место на карте…');try{placeController?.abort();placeController=new AbortController();let data=placeCache.get(q.toLowerCase());if(!data){const center=map?.getCenter(),params=new URLSearchParams({q,limit:'10'});if(center){params.set('lat',center.lat.toFixed(5));params.set('lon',center.lng.toFixed(5));}const r=await fetch(`https://photon.komoot.io/api/?${params}`,{signal:placeController.signal,headers:{Accept:'application/json'}});if(!r.ok)throw Error('поиск временно недоступен');const body=await r.json();data=(body.features||[]).map(f=>{const p=f.properties||{},parts=[p.name,p.district,p.city,p.county,p.state,p.country].filter((x,i,a)=>x&&a.indexOf(x)===i);return {name:p.name||parts[0]||'Место',display_name:parts.join(', '),addresstype:p.type||p.osm_value||'',countrycode:p.countrycode||'',lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0]};}).filter((p,i,a)=>a.findIndex(x=>x.name===p.name&&x.display_name===p.display_name)===i);const needle=q.toLocaleLowerCase('ru');data.sort((a,b)=>{const score=p=>(p.name.toLocaleLowerCase('ru').startsWith(needle)?8:0)+(/city|town|village|district|county|state/.test(p.addresstype)?6:0)+(p.countrycode==='RU'?4:0);return score(b)-score(a);});placeCache.set(q.toLowerCase(),data);}if(!data.length)throw Error('ничего не найдено');results.innerHTML=`<div class="sat-results-caption">Подходящие места</div>${data.slice(0,8).map((p,i)=>`<button data-place="${i}" type="button" aria-selected="false"><i>${placeIcon(p)}</i><span><strong>${highlight(placeTitle(p),q)}</strong><small>${highlight(placeDetails(p),q)}</small></span></button>`).join('')}`;results.hidden=false;results.onclick=e=>{const b=e.target.closest('[data-place]');if(b)choosePlace(data[Number(b.dataset.place)]);};results.onmousemove=e=>{const b=e.target.closest('[data-place]');if(!b)return;results.querySelectorAll('[data-place]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));};results._places=data;if(!quiet)status(`Найдено вариантов: ${Math.min(data.length,8)}. Выберите нужное место.`);}catch(e){if(e.name!=='AbortError'){results.innerHTML=`<p class="sat-no-results">${escape(e.message==='ничего не найдено'?'Ничего не найдено. Попробуйте дописать район или область.':'Поиск временно недоступен. Попробуйте ещё раз.')}</p>`;results.hidden=false;if(!quiet)status(`Не удалось найти место: ${e.message}. Можно ввести координаты вручную.`,true);}}}
 function schedulePlaces(inputId,resultsId){clearTimeout(placeTimer);const q=$(inputId).value.trim(),results=$(resultsId);$('satMapPlaceClear').hidden=!$('satMapPlace').value;if(q.length<2){results.hidden=true;return;}results.innerHTML='<p class="sat-searching">Ищем варианты…</p>';results.hidden=false;placeTimer=setTimeout(()=>findPlace(inputId,resultsId,true),280);}
 function myLocation(){if(!navigator.geolocation)return status('Браузер не поддерживает определение местоположения.',true);status('Определяем ваше местоположение…');$('satMyLocation').disabled=$('satMapMyLocation').disabled=true;navigator.geolocation.getCurrentPosition(p=>{const lat=p.coords.latitude,lon=p.coords.longitude;$('satLat').value=lat.toFixed(6);$('satLon').value=lon.toFixed(6);map.setView([lat,lon],15);status(`Местоположение найдено с точностью около ${Math.round(p.coords.accuracy)} м. Теперь найдите поле рядом и обведите его.`);$('satMyLocation').disabled=$('satMapMyLocation').disabled=false;},e=>{status(e.code===1?'Доступ к геопозиции не разрешён. Разрешите его в браузере или воспользуйтесь поиском.':'Не удалось определить местоположение. Воспользуйтесь поиском.',true);$('satMyLocation').disabled=$('satMapMyLocation').disabled=false;},{enableHighAccuracy:true,timeout:12000,maximumAge:60000});}
 function toggleFullscreen(){const card=$('satMap').closest('.sat-map-card');if(document.fullscreenElement)document.exitFullscreen();else if(card.requestFullscreen)card.requestFullscreen();else status('Полноэкранный режим не поддерживается этим браузером.',true);}
 function bind(){
  $('satVisualOpen').onclick=()=>{const canvas=$('satVisualCanvas');if(canvas.hidden)return;$('satVisualLarge').src=canvas.toDataURL('image/png');$('satVisualDialogTitle').textContent=`${date(current.item.properties.datetime)} · Поле со спутника`;$('satVisualDialog').showModal();};$('satVisualClose').onclick=()=>$('satVisualDialog').close();$('satVisualDialog').onclick=e=>{if(e.target===$('satVisualDialog'))$('satVisualDialog').close();};
  $('satLocate').onclick=()=>{const lat=Number($('satLat').value),lon=Number($('satLon').value);if(!$('satLat').value||!$('satLon').value||!Number.isFinite(lat)||!Number.isFinite(lon)||lat<-56||lat>83||Math.abs(lon)>180)return status('Проверьте широту и долготу.',true);map.setView([lat,lon],14);};$('satPlaceSearch').onclick=()=>findPlace();$('satMapPlaceSearch').onclick=()=>findPlace('satMapPlace','satMapPlaceResults');for(const [inputId,resultsId] of [['satPlace','satPlaceResults'],['satMapPlace','satMapPlaceResults']]){$(inputId).oninput=()=>schedulePlaces(inputId,resultsId);$(inputId).onkeydown=e=>{const results=$(resultsId);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!results.hidden)activateSuggestion(results,e.key==='ArrowDown'?1:-1);return;}if(e.key==='Escape'){results.hidden=true;return;}if(e.key==='Enter'){e.preventDefault();const active=results.querySelector('[data-place][aria-selected="true"]');if(active&&results._places){choosePlace(results._places[Number(active.dataset.place)]);return;}findPlace(inputId,resultsId);}};}document.addEventListener('click',e=>{if(!e.target.closest('.sat-map-inline-search')&&!e.target.closest('.sat-controls label'))$('satPlaceResults').hidden=$('satMapPlaceResults').hidden=true;});$('satMapPlaceClear').onclick=()=>{$('satMapPlace').value='';$('satMapPlaceResults').hidden=true;$('satMapPlaceClear').hidden=true;$('satMapPlace').focus();};$('satMyLocation').onclick=$('satMapMyLocation').onclick=myLocation;$('satFullscreen').onclick=toggleFullscreen;document.addEventListener('fullscreenchange',()=>{const active=!!document.fullscreenElement;$('satFullscreen').textContent=active?'Закрыть экран':'На весь экран';setTimeout(()=>map?.invalidateSize(),120);});
  $('satDraw').onclick=$('satMapDraw').onclick=startDraw;$('satMapEdit').onclick=()=>{if(!geometry||drawing)return;editingBoundary=!editingBoundary;renderEditHandles();syncBoundaryActions();status(editingBoundary?'Перетащите точки по краю поля или нажмите «+» на линии.':'Контур сохранён. Теперь карта показана без точек редактирования.');};$('satUndo').onclick=()=>{points.pop();draw();};$('satUndoField').onclick=$('satMapUndo').onclick=undoBoundary;$('satClear').onclick=$('satMapClear').onclick=clearBoundary;$('satCancelDraw').onclick=()=>{cancelDraw();renderEditHandles();status('Рисование отменено.');};$('satFinish').onclick=$('satMapFinish').onclick=finishDraw;
  $('satImport').onclick=()=>$('satFile').click();$('satFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>2000000)throw Error('Файл границы должен быть меньше 2 МБ.');const data=JSON.parse(await f.text());cancelDraw();setField(C.validate(data),data.properties?.name||f.name.replace(/\.(geojson|json)$/i,''));}catch(e){status('Не удалось открыть границу. '+e.message,true);}e.target.value='';};
  $('satSave').onclick=()=>{if(!geometry)return;if(window.Farm){window.Farm.saveActive();return;}const name=$('satName').value.trim()||'Поле '+(library.length+1);const entry={name,geometry},i=library.findIndex(f=>f.name===name);if(i>=0)library[i]=entry;else{if(library.length>=12)return status('Сохранено 12 полей. Используйте существующее название для замены или скачайте GeoJSON.',true);library.push(entry);}if(saveLibrary()){renderLibrary();status('Граница сохранена в этом браузере. Для другого устройства скачайте GeoJSON.');}};
  $('satLibrary').onchange=e=>{if(e.target.value==='')return;cancelDraw();const f=library[Number(e.target.value)];if(f)setField(f.geometry,f.name);};$('satBoundary').onclick=()=>download('граница_поля.geojson',JSON.stringify(fieldFeature(),null,2));$('satFit').onclick=()=>map.fitBounds(fieldLayer.getBounds(),{padding:[30,30]});
  $('satSearch').onclick=search;$('satSource').onchange=()=>{if($('satMapSource'))$('satMapSource').value=$('satSource').value;clearResult();items=[];renderScenes();$('satSourceNote').textContent='Источник изменён. Нажмите «Найти снимки» для обновления архива.';};$('satStop').onclick=()=>controller?.abort();
  $('satDemo').onclick=async()=>{cancelDraw();if(!setField({"type":"Polygon","coordinates":[[[42.0952320098877,45.15340353187175],[42.1018409729004,45.15340353187175],[42.1018409729004,45.142446775169205],[42.0952320098877,45.141659744726155],[42.0952320098877,45.15340353187175]]]},'Архивный пример · культура не подтверждена',false))return;$('satFrom').value='2025-07-01';$('satTo').value='2025-08-01';$('satCloud').value='30';await search();if(items.length)await loadScene(0,false);};
  $('satScenes').onclick=e=>{const b=e.target.closest('[data-scene]');if(b&&!b.disabled)loadScene(Number(b.dataset.scene),b.dataset.action==='compare');};$('satTimeline').onclick=e=>{const arrow=e.target.closest('[data-scroll]');if(arrow){$('satTimelineTrack').scrollBy({left:Number(arrow.dataset.scroll)*Math.max(300,$('satTimelineTrack').clientWidth*.8),behavior:'smooth'});return;}const b=e.target.closest('[data-scene]');if(b&&!b.disabled)loadScene(Number(b.dataset.scene),false);};$('satLayers').onclick=e=>{const b=e.target.closest('[data-sat-layer]');if(!b||b.disabled)return;resetBands();mode=b.dataset.satLayer;paint();};$('satOpacity').oninput=()=>{overlay?.setOpacity(Number($('satOpacity').value)/100);visualOverlay?.setOpacity(Number($('satOpacity').value)/100);};
  $('satTiff').onclick=exportTiff;$('satReport').onclick=report;$('satPoints').onclick=()=>{$('storyScout').click();switchSatTab('field')};$('satCsv').onclick=()=>download('точки_осмотра.csv','\uFEFFточка;широта;долгота;NDVI;дата\n'+scouting.map((p,i)=>[i+1,p.ll[1].toFixed(7),p.ll[0].toFixed(7),p.ndvi.toFixed(4),current.item.properties.datetime.slice(0,10)].join(';')).join('\n'),'text/csv;charset=utf-8');syncBoundaryActions();
 }
 busy(true);$('satStop').hidden=true;status('Подготавливаем карту…');
 const findClearButton=document.createElement('button');findClearButton.type='button';findClearButton.className='primary';findClearButton.textContent='Подобрать снимок';findClearButton.onclick=()=>{if(!geometry)return status('Сначала обведите поле.',true);autoAnalyzeLatest();};document.querySelector('.sat-map-bottom').append(findClearButton);
 const coverageNote=document.createElement('p');coverageNote.className='sat-pixel';coverageNote.textContent='Штриховка — нет пригодных данных. Автоотбор проверяет NDVI внутри поля за последние 90 дней; минимум 50% покрытия. В режиме баланса учитываются дата, покрытие и разрешение.';document.querySelector('.sat-map-bottom').after(coverageNote);
 const mapSource=document.createElement('label');mapSource.className='sat-map-source';mapSource.innerHTML='<span>Спутниковые снимки</span><select id="satMapSource" aria-label="Источник снимков на карте"><option value="auto">Все источники</option><option value="sentinel">Sentinel-2 · 10 м</option><option value="landsat">Landsat 8/9 · 30 м</option><option value="nasa">NASA HLS · 30 м</option></select>'; $('satMap').append(mapSource);$('satMapSource').onchange=()=>{$('satSource').value=$('satMapSource').value;$('satSource').onchange();if(geometry)search();};
 const timeline=document.createElement('div');timeline.id='satTimeline';timeline.className='sat-timeline';timeline.hidden=true;coverageNote.before(timeline);
// Field story uses the same observations as the map.
 const insight=document.createElement('section');insight.className='sat-card field-story';
 insight.innerHTML='<span class="sat-kicker">ПОЛЕ ПРОСТЫМИ СЛОВАМИ</span><h3>От снимка к действию</h3><p id="storySummary">Выберите поле и загрузите снимок. Здесь появится разбор ваших данных.</p><div class="sat-buttons"><button id="storyStart">▶ Разбор поля</button><button id="storyPresent">Показать проект</button><button id="storyScout">План осмотра</button></div><div id="storyTimeline"></div><div id="storyVisits"></div><div id="storySwipe" hidden><label>Сравнение двух дат <input id="storySlider" type="range" min="0" max="100" value="50"></label><p id="storyDates"></p><div id="storyComparison"><img id="storyOld" alt="Ранний NDVI"><img id="storyNew" alt="Поздний NDVI"></div><p>Одинаковая шкала NDVI. Серое — нет оценки. Ползунок открывает раннюю и позднюю даты.</p></div>';
 document.querySelector('.sat-work').prepend(insight);
 const fieldTools=document.createElement('div');fieldTools.className='field-tools-grid';fieldTools.innerHTML=`<section class="sat-card field-weather" aria-labelledby="weatherTitle"><div class="field-tool-head"><div><span class="sat-kicker">ПОГОДА МОЕГО ПОЛЯ</span><h3 id="weatherTitle">Условия для выезда</h3></div><span id="weatherPlace" class="field-tool-badge">Нужно поле</span></div><div id="weatherAdvice" class="weather-advice">Выберите поле — прогноз появится по координатам его центра.</div><div id="weatherDays" class="weather-days"></div><p id="weatherNote" class="sat-help">Модельный прогноз для местности, не показания датчика на поле.</p><button id="weatherRefresh" type="button" disabled>Обновить прогноз</button></section><section class="sat-card season-card" aria-labelledby="seasonTitle"><div class="field-tool-head"><div><span class="sat-kicker">ПОЛЕ ЗА СЕЗОН</span><h3 id="seasonTitle">Как менялась растительность</h3></div><span id="seasonCount" class="field-tool-badge">0 дат</span></div><div id="seasonEmpty" class="season-empty">Выберите поле и период. Мы соберём несколько реальных снимков и покажем изменение NDVI.</div><div id="seasonViewer" class="season-viewer" hidden><img id="seasonImage" alt="Спутниковая карта растительности выбранного поля"><div class="season-overlay"><strong id="seasonDate"></strong><span id="seasonStats"></span></div></div><div id="seasonChart" class="season-chart" aria-label="Средний NDVI по датам"></div><input id="seasonSlider" class="season-slider" type="range" min="0" max="0" value="0" aria-label="Дата в сезонной ленте" disabled><div class="sat-buttons"><button id="seasonBuild" class="primary" type="button" disabled>Собрать сезон</button><button id="seasonPlay" type="button" disabled>▶ Показать изменения</button></div><p id="seasonNote" class="sat-help">Покрытие и дата указаны на каждом кадре. Между снимками значения не достраиваются.</p></section>`;
 insight.after(fieldTools);
 $('seasonViewer').innerHTML='<div class="season-pictures"><figure><figcaption>Поле со спутника · естественные цвета</figcaption><div class="season-picture"><img id="seasonNatural" alt="Цветной снимок выбранного поля за указанную дату"><p id="seasonNaturalStatus" role="status">Загрузка снимка…</p></div></figure><figure><figcaption>Карта растительности · NDVI</figcaption><div class="season-picture"><img id="seasonImage" alt="Карта NDVI выбранного поля"></div></figure></div><div class="season-overlay"><strong id="seasonDate"></strong><span id="seasonStats"></span></div><a id="seasonSource" class="season-source" target="_blank" rel="noopener">Проверить дату и сцену в каталоге ↗</a>';
 $('seasonNote').textContent='Для каждой даты показаны цветной снимок и карта NDVI одной спутниковой сцены. Светлая линия — ваша граница. Пропущенные даты не достраиваются.';
 let weatherRequest=0,seasonFrames=[],seasonTimer=null,seasonIndex=0,seasonVisualJob=null;
 const hero=host.querySelector('.sat-hero'),stepbar=host.querySelector('.sat-stepbar'),layout=host.querySelector('.sat-layout'),guide=host.querySelector('.sat-guide'),method=host.querySelector('.sat-method');
 const subnav=document.createElement('nav');subnav.className='sat-subnav';subnav.setAttribute('aria-label','Разделы спутникового анализа');subnav.innerHTML='<button type="button" class="current" data-sat-tab="field" aria-selected="true">Карта</button><button type="button" data-sat-tab="settings" aria-selected="false">Поле и снимки</button><button type="button" data-sat-tab="details" aria-selected="false">Данные снимка</button><button type="button" data-sat-tab="weather" aria-selected="false">Погода</button><button type="button" data-sat-tab="risk" aria-selected="false">Риски <small id="satRiskBadge">0</small></button><button type="button" data-sat-tab="season" aria-selected="false">Сезон</button><button type="button" data-sat-tab="help" aria-selected="false">Как пользоваться</button>';
 const tabs=document.createElement('div');tabs.className='sat-tab-panels';tabs.innerHTML='<section class="sat-tab-panel sat-field-panel" data-sat-panel="field"></section><section class="sat-tab-panel sat-risk-panel" data-sat-panel="risk" hidden><div class="sat-tab-intro"><div><span class="sat-kicker">КОНТРОЛЬ ПОЛЯ</span><h3>Сначала проверьте главное</h3><p>Сервис объединяет спутниковые изменения, качество снимка, погоду и записи осмотров. Это очередь проверки, а не диагноз растения.</p></div></div><div class="risk-dashboard"><section class="sat-card risk-main"><div class="risk-head"><div><span class="sat-kicker">ЦЕНТР РИСКОВ</span><h3>Что требует внимания</h3><p id="riskLead">Выберите поле — мы соберём сигналы в одном месте.</p></div><div class="risk-score"><strong id="riskScore">—</strong><span>состояние</span></div></div><div class="risk-summary"><div><span>Срочно проверить</span><strong id="riskUrgent">0</strong></div><div><span>Обратить внимание</span><strong id="riskAttention">0</strong></div><div><span>Спокойно</span><strong id="riskCalm">0</strong></div></div><div id="riskList" class="risk-list"></div></section><aside class="sat-card risk-side"><span class="sat-kicker">ЧТО ДЕЛАТЬ</span><h3>Простой порядок</h3><ol><li>Откройте сигнал и посмотрите его причину.</li><li>Сравните похожие даты и погоду.</li><li>Проверьте отмеченный участок на месте.</li><li>Запишите результат в разделе «Моё поле».</li></ol><button id="riskOpenField" type="button" class="primary">Открыть карту поля</button><p class="risk-disclaimer"><strong>Важно:</strong> NDVI и погода не определяют нехватку удобрений или болезнь. Они помогают понять, куда направить агронома.</p></aside></div></section><section class="sat-tab-panel sat-season-panel" data-sat-panel="season" hidden><div class="sat-tab-intro"><div><span class="sat-kicker">ДИНАМИКА ПОЛЯ</span><h3>Сравните поле по месяцам</h3><p>Выберите год и месяцы. Для каждого месяца ищем один снимок, на котором видно хотя бы 35% поля.</p></div></div></section><section class="sat-tab-panel sat-help-panel" data-sat-panel="help" hidden></section>';
 hero.after(subnav,tabs);tabs.querySelector('[data-sat-panel="field"]').append(stepbar,layout);tabs.querySelector('[data-sat-panel="season"]').append(fieldTools);tabs.querySelector('[data-sat-panel="help"]').append(insight,guide,method);
 const weatherCard=fieldTools.querySelector('.field-weather');
 function addSatellitePanel(name){
   const panel=document.createElement('section');
   panel.className='sat-tab-panel';
   panel.dataset.satPanel=name;
   panel.hidden=true;
   tabs.append(panel);
   return panel;
 }
 const settingsPanel=addSatellitePanel('settings');
 const controls=layout.querySelector('.sat-controls');
 settingsPanel.append(controls);
 controls.classList.add('sat-settings-grid');
 const sceneList=$('satScenes').closest('section');
 if(sceneList)settingsPanel.append(sceneList);
 const detailPanel=addSatellitePanel('details');
 const detailEmpty=document.createElement('p');
 detailEmpty.className='sat-card';
 detailEmpty.textContent='Выберите поле и откройте снимок на карте, чтобы увидеть расчёт NDVI и цветное изображение.';
 detailPanel.append(detailEmpty,$('satResults'));
 const resultObserver=new MutationObserver(()=>{detailEmpty.hidden=!$('satResults').hidden;});
 resultObserver.observe($('satResults'),{attributes:true,attributeFilter:['hidden']});
 addSatellitePanel('weather').append(weatherCard);
 hero.hidden=true;
 stepbar.hidden=true;
 layout.classList.add('sat-layout-map-first');
 const mapSettings=document.createElement('button');
 mapSettings.type='button';
 mapSettings.textContent='Настроить поиск';
 mapSettings.onclick=()=>switchSatTab('settings');
 layout.querySelector('.sat-map-bottom').append(mapSettings);
 const mapDetails=document.createElement('button');
 mapDetails.type='button';
 mapDetails.textContent='Данные снимка';
 mapDetails.onclick=()=>switchSatTab('details');
 layout.querySelector('.sat-map-bottom').append(mapDetails);
 const statusRow=$('satStatus').parentElement;
 subnav.after(statusRow);
 const weatherDetails=document.createElement('details');
 weatherDetails.innerHTML='<summary>Прогноз по дням</summary>';
 const hourlyWeather=document.createElement('div');
 hourlyWeather.id='weatherHours';
 weatherDetails.open=true;
 weatherDetails.append(hourlyWeather,$('weatherDays'),$('weatherNote'),$('weatherRefresh'));
 weatherCard.append(weatherDetails);const weatherNow=document.createElement('div');weatherNow.id='weatherNow';weatherNow.className='weather-now';weatherNow.dataset.kind='empty';weatherNow.innerHTML='<div id="weatherArt" class="weather-art" aria-hidden="true"></div><div class="weather-now-copy"><span id="weatherCondition">Погода по вашему полю</span><strong id="weatherTemp">—</strong><small id="weatherRange">Выберите поле на карте</small></div><div class="weather-quick"><span>Осадки за день <b id="weatherRain">—</b></span><span>Порывы за день <b id="weatherWind">—</b></span></div>';weatherCard.insertBefore(weatherNow,$('weatherAdvice'));$('weatherArt').innerHTML=weatherIcon(3);
 const now=new Date(), thisYear=now.getFullYear(), thisMonth=now.getMonth();
 const monthNames=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
 let seasonJob=null;
 const picker=document.createElement('fieldset');
 picker.className='season-picker';
 picker.innerHTML='<legend>Месяцы для сравнения</legend><label>Год <select id="seasonYear"></select></label><div class="season-months"></div>';
 $('seasonEmpty').before(picker);
 for(let year=thisYear;year>=2017;year--) $('seasonYear').add(new Option(String(year),year));
 const monthBox=picker.querySelector('.season-months');
 monthNames.forEach((name,m)=>{
   const label=document.createElement('label'),check=document.createElement('input');
   check.type='checkbox';check.value=m;check.checked=m<=thisMonth&&m>=thisMonth-2;
   label.append(check,document.createTextNode(name));monthBox.append(label);
 });
 function selectedMonths(){return Array.from(monthBox.querySelectorAll('input:checked:not(:disabled)'),input=>Number(input.value));}
 function refreshMonths(){
   monthBox.querySelectorAll('input').forEach(input=>{input.disabled=Number($('seasonYear').value)===thisYear&&Number(input.value)>thisMonth;});
   resetSeason();
   if(!selectedMonths().length)$('seasonEmpty').textContent='Отметьте хотя бы один месяц.';
   renderRisks();
 }
 picker.onchange=refreshMonths;
 window.geoSatelliteSummary=()=>geometry?{
   field:$('satName').value||'Выбранное поле',areaHa:Number(C.area(geometry.coordinates[0]).toFixed(1)),
   date:current?.item.properties.datetime.slice(0,10)||null,
   ndvi:Number.isFinite(current?.stats.mean)?Number(current.stats.mean.toFixed(2)):null,
   visiblePercent:current?Math.round(current.stats.fieldCoverage*100):null,
   forecast:$('weatherAdvice').dataset.level&&$('weatherAdvice').dataset.level!=='error'?$('weatherAdvice').textContent:null,
   season:seasonFrames.map(f=>({date:f.item.properties.datetime.slice(0,10),ndvi:Number(f.result.stats.mean.toFixed(2))}))
 }:null;
 function switchSatTab(name){const selected=tabs.querySelector(`[data-sat-panel="${name}"]`);if(!selected)return;tabs.querySelectorAll('.sat-tab-panel').forEach(panel=>panel.hidden=panel!==selected);subnav.querySelectorAll('[data-sat-tab]').forEach(button=>{const active=button.dataset.satTab===name;button.classList.toggle('current',active);button.setAttribute('aria-selected',String(active));});try{sessionStorage.setItem('geozoning-satellite-tab',name);}catch(_error){}if(name==='field')requestAnimationFrame(()=>map?.invalidateSize());if(name==='risk')renderRisks();}
 subnav.onclick=event=>{const button=event.target.closest('[data-sat-tab]');if(button)switchSatTab(button.dataset.satTab);};$('riskOpenField').onclick=()=>switchSatTab('field');











 try{const savedTab=sessionStorage.getItem('geozoning-satellite-tab');if(savedTab==='field')switchSatTab('field');}catch(_error){}
 const style=document.createElement('style');style.textContent='.field-story{margin-bottom:20px;background:linear-gradient(125deg,#edf4df,#fff);border:1px solid #d3e0c5}.field-story h3{font-size:25px}.field-story p{font-size:13px;line-height:1.7}#storyTimeline{display:flex;gap:8px;overflow:auto;padding:12px 0}#storyTimeline button{flex-shrink:0}#storyVisits a{display:inline-block;margin:8px;padding:10px;background:#e9f0df;border-radius:8px}#storyComparison{height:320px;position:relative;background:#233f32;overflow:hidden;border-radius:14px}#storyComparison img{position:absolute;width:100%;height:100%;object-fit:contain;image-rendering:pixelated}#storyNew{clip-path:inset(0 0 0 50%)}.story-dialog{max-width:820px;background:#f4f7ed}.story-dialog h2{font-size:32px}.story-dialog p{font-size:17px;line-height:1.8}.story-dialog progress{width:100%;accent-color:#315d43}.story-dialog .sat-buttons{margin-top:24px}';
 document.head.append(style);
 const storyDialog=document.createElement('dialog');storyDialog.className='story-dialog';storyDialog.innerHTML='<button id="storyClose" class="close" aria-label="Закрыть">×</button><span class="sat-kicker">GEOZONING · ПОЛЕ ПОД КОНТРОЛЕМ</span><progress id="storyProgress" max="5"></progress><h2 id="storyTitle"></h2><p id="storyText"></p><div class="sat-buttons"><button id="storyBack">Назад</button><button id="storyNext" class="primary">Далее →</button></div>';document.body.append(storyDialog);
 let storyStep=0,presentation=false,storyGeometry='',observations=new Map();
 function storySteps(){const s=current?.stats;return [
 ['Поле начинается с границы',geometry?'Вы выделили '+fmt(C.area(geometry.coordinates[0]))+' га. Расчёт учитывает только выбранный контур.':'Найдите своё поле по названию места и обведите его на карте.'],
 ['Спутник и качество данных',s?'Дата: '+date(current.item.properties.datetime)+'. Пригодно '+fmt(s.fieldCoverage*100)+'% поля. Пропуски остаются без оценки.':'Загрузите снимок Sentinel-2. Сервис проверяет пригодность данных внутри поля.'],
 ['Различия в растительности',s?'Средний NDVI: '+fmt(s.mean,2)+'. Цветные зоны помогают выбрать места для проверки. Низкий индекс сам по себе не устанавливает причину.':'Карта показывает различия растительности. Для объяснения причин нужны наблюдения на месте.'],
 ['От карты к осмотру','Откройте план осмотра: сначала участки с низким индексом, затем средняя и высокая растительность для сравнения. Проверьте фазу, густоту и состояние растений.'],
 ['Результат, который можно использовать','Сохраните отчёт и координаты точек. Польза — быстрее выбрать места осмотра. Экономию и влияние на урожай предстоит измерить в пилоте.']
 ];}
 function renderStory(){const step=storySteps()[storyStep];$('storyTitle').textContent=step[0];$('storyText').textContent=step[1];$('storyProgress').value=storyStep+1;$('storyBack').disabled=!storyStep;$('storyNext').textContent=storyStep===4?'Завершить':'Далее →';if(map&&geometry){map.flyToBounds(fieldLayer.getBounds(),{duration:.7,padding:[35,35]});if(current){mode=storyStep<2?'base':'relative';paint();}}}
 function openStory(showcase){presentation=showcase;storyStep=0;storyDialog.showModal();renderStory();}
 $('storyStart').onclick=()=>openStory(false);$('storyPresent').onclick=()=>openStory(true);$('storyClose').onclick=()=>storyDialog.close();$('storyNext').onclick=()=>{if(storyStep===4)return storyDialog.close();storyStep++;renderStory();};$('storyBack').onclick=()=>{storyStep=Math.max(0,storyStep-1);renderStory();};
 function updateStory(){if(!current)return;const key=JSON.stringify(geometry);if(key!==storyGeometry){observations.clear();storyGeometry=key;}const s=current.stats;observations.set(current.item.id,{item:current.item,coverage:s.fieldCoverage,mean:s.mean});const age=Math.max(0,Math.floor((Date.now()-Date.parse(current.item.properties.datetime))/86400000));$('storySummary').textContent='Снимок '+date(current.item.properties.datetime)+' · '+age+' дн. назад. Оценено '+fmt(s.fieldCoverage*100)+'% поля; без оценки '+fmt((1-s.fieldCoverage)*100)+'%. Средний NDVI '+fmt(s.mean,2)+'. '+(age>30?'Архив. Для оценки состояния сегодня выберите свежую дату.':s.fieldCoverage<.8?'Сначала найдите более полный снимок.':'Следующий шаг — сравнить даты и осмотреть отличающиеся участки.');const timeline=$('storyTimeline');timeline.replaceChildren();for(const entry of [...observations.values()].sort((a,b)=>a.item.properties.datetime.localeCompare(b.item.properties.datetime))){const b=document.createElement('button');b.textContent=date(entry.item.properties.datetime)+' · '+fmt(entry.coverage*100)+'%';b.title='Средний NDVI '+fmt(entry.mean,2);b.onclick=()=>{const index=items.findIndex(x=>x.id===entry.item.id);if(index>=0)loadScene(index,!!current&&current.item.id!==entry.item.id);};timeline.append(b);}if(previous&&delta){const saved=mode;mode='before';paint();$('storyOld').src=overlay.getElement().src;mode='ndvi';paint();$('storyNew').src=overlay.getElement().src;mode=saved;paint();$('storyDates').textContent=date(previous.item.properties.datetime)+' ← → '+date(current.item.properties.datetime)+' · общие данные '+fmt(delta.coverage*100)+'%';$('storySwipe').hidden=false;}else $('storySwipe').hidden=true;}
 function fieldCenter(){if(!geometry)return null;const points=geometry.coordinates[0].slice(0,-1),sum=points.reduce((a,p)=>[a[0]+p[0],a[1]+p[1]],[0,0]);return [sum[0]/points.length,sum[1]/points.length];}
 function weatherKind(code){if(code===0)return 'sun';if(code<=3)return 'cloud';if(code===45||code===48)return 'fog';if(code>=51&&code<=67||code>=80&&code<=82)return 'rain';if(code>=71&&code<=77)return 'snow';if(code>=95)return 'storm';return 'cloud';}
 function weatherIcon(code){const kind=weatherKind(code),sun='<circle cx="28" cy="28" r="11" fill="#ffd46e" stroke="#e9a845" stroke-width="2"/><path d="M28 7v7M28 42v6M7 28h7M42 28h6M13 13l5 5M43 43l5 5M13 43l5-5M43 13l5 5" stroke="#e9b65a" stroke-width="2.5" stroke-linecap="round"/>',cloud='<path d="M20 53h42a12 12 0 0 0 1-24 19 19 0 0 0-35-5 15 15 0 0 0-8 29Z" fill="#fff" stroke="#9eb4bd" stroke-width="2.5" stroke-linejoin="round"/>',extras=kind==='rain'?'<path d="m28 60-3 8m16-8-3 8m16-8-3 8" stroke="#4b9fc5" stroke-width="3" stroke-linecap="round"/>':kind==='snow'?'<path d="M29 59v12m-5-9 10 6m0-6-10 6m21-9v12m-5-9 10 6m0-6-10 6" stroke="#78a9c7" stroke-width="2" stroke-linecap="round"/>':kind==='storm'?'<path d="m44 57-8 11h7l-4 9 14-15h-8l5-5Z" fill="#edb64b"/>':kind==='fog'?'<path d="M21 62h40M28 69h28" stroke="#8aaab3" stroke-width="3" stroke-linecap="round"/>':'';return '<svg viewBox="0 0 80 80" role="presentation" xmlns="http://www.w3.org/2000/svg">'+(kind==='sun'?sun:kind==='cloud'?sun+cloud:cloud)+extras+'</svg>';}
 function renderWeatherNow(today){const kind=weatherKind(today.code),description=weatherDescription(today.code);$('weatherNow').dataset.kind=kind;$('weatherArt').innerHTML=weatherIcon(today.code);$('weatherCondition').textContent=description[1];$('weatherTemp').textContent=fmt(today.max,0)+'°';$('weatherRange').textContent='ночью '+fmt(today.min,0)+'° · днём '+fmt(today.max,0)+'°';$('weatherRain').textContent=fmt(today.rain)+' мм';$('weatherWind').textContent=fmt(today.gust)+' м/с';}
 function weatherDescription(code){if(code===0)return ['☀','Ясно'];if(code<=3)return ['⛅','Переменная облачность'];if(code===45||code===48)return ['≋','Туман'];if(code>=51&&code<=67)return ['☂','Дождь'];if(code>=71&&code<=77)return ['❄','Снег'];if(code>=80&&code<=82)return ['☔','Ливни'];if(code>=95)return ['⚡','Гроза'];return ['◌','Облачно'];}
 function resetWeather(){weatherRequest++;$('weatherHours').replaceChildren();$('weatherNow').dataset.kind='empty';$('weatherArt').innerHTML=weatherIcon(3);$('weatherCondition').textContent='Погода по вашему полю';$('weatherTemp').textContent='—';$('weatherRange').textContent='Выберите поле на карте';$('weatherRain').textContent=$('weatherWind').textContent='—';$('weatherPlace').textContent='Нужно поле';$('weatherAdvice').textContent='Выберите поле — прогноз появится по координатам его центра.';$('weatherAdvice').dataset.level='';$('weatherDays').replaceChildren();$('weatherRefresh').disabled=true;renderRisks();}
 function renderHourlyWeather(data){
   const target=$('weatherHours');
   const hours=data.hourly;
   if(!hours?.time||!data.current?.time)return;
   const cards=hours.time.map((time,index)=>({time,index})).filter(row=>row.time>=data.current.time.slice(0,13)+':00').slice(0,12);
   if(!cards.length)return;
   target.innerHTML='<h4>Ближайшие 12 часов</h4><div class="weather-hour-rail">'+cards.map(({time,index})=>
     '<article><time>'+escape(time.slice(11))+'</time><b>'+fmt(hours.temperature_2m[index],0)+'°</b><small>'+fmt(hours.precipitation[index])+' мм<br>порывы '+fmt(hours.wind_gusts_10m[index])+' м/с</small></article>'
   ).join('')+'</div>';
 }
 async function loadFieldWeather(){const center=fieldCenter();if(!center)return resetWeather();$('weatherAdvice').dataset.level='';const request=++weatherRequest,lon=center[0],lat=center[1];$('weatherNow').dataset.kind='loading';$('weatherCondition').textContent='Уточняем прогноз';$('weatherTemp').textContent='…';$('weatherRange').textContent='По координатам центра поля';$('weatherRain').textContent=$('weatherWind').textContent='—';$('weatherPlace').textContent='Обновляем…';$('weatherAdvice').textContent='Получаем прогноз по центру выбранного поля.';$('weatherDays').replaceChildren();$('weatherHours').replaceChildren();$('weatherRefresh').disabled=true;try{const params=new URLSearchParams({latitude:lat.toFixed(5),longitude:lon.toFixed(5),daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max',timezone:'auto',forecast_days:'7',wind_speed_unit:'ms',current:'temperature_2m,weather_code',hourly:'temperature_2m,precipitation,weather_code,wind_gusts_10m'});
 let source='ECMWF IFS';
 async function forecast(model){
   const query=new URLSearchParams(params);
   if(model)query.set('models',model);
   const response=await fetch('https://api.open-meteo.com/v1/forecast?'+query,{signal:AbortSignal.timeout(9000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   const data=await response.json();
   if(!data.daily?.time?.length||!Number.isFinite(data.daily.temperature_2m_max?.[0])||!Number.isFinite(data.daily.precipitation_sum?.[0]))throw Error('Incomplete forecast');
   return data;
 }
 let data;
 try{data=await forecast('ecmwf_ifs');}
 catch(error){
   if(request!==weatherRequest)return;
   source='Open-Meteo · резервный прогноз';
   data=await forecast('');
 }
 if(request!==weatherRequest||!geometry)return;const d=data.daily,days=d.time.map((time,i)=>({time,code:d.weather_code[i],max:d.temperature_2m_max[i],min:d.temperature_2m_min[i],rain:d.precipitation_sum[i],chance:d.precipitation_probability_max?.[i],gust:d.wind_gusts_10m_max[i],et:null})),today=days[0],weekRain=days.reduce((s,x)=>s+(Number(x.rain)||0),0);let advice='Условия спокойные. Можно планировать осмотр поля.',level='good';renderWeatherNow(today);if(Number.isFinite(data.current?.temperature_2m)){$('weatherTemp').textContent=fmt(data.current.temperature_2m,0)+'°';$('weatherCondition').textContent=weatherDescription(data.current.weather_code??today.code)[1]+' · сейчас по модели';}$('weatherAdvice').dataset.day=date(today.time);if([45,48].includes(data.current?.weather_code??today.code)){advice='Возможен туман. Уточните видимость перед выездом.';level='fog';}else if(today.code>=71&&today.code<=77){advice='Прогнозируется снег. Проверьте подъезд к полю и перенесите осмотр при сложных условиях.';level='snow';}else if(today.chance>=70||today.rain>=5){advice=`Сегодня вероятны осадки: ${fmt(today.rain)} мм, ${Number.isFinite(today.chance)?'вероятность '+fmt(today.chance,0)+'%':'по прогнозу модели'}. Осмотр лучше запланировать до дождя или после просыхания.`;level='rain';}else if(today.gust>=15){advice=`Порывы ветра до ${fmt(today.gust)} м/с. Учтите ветер при выезде и полевых работах.`;level='wind';}else if(today.max>=32){advice=`Днём до ${fmt(today.max,0)} °C. Для осмотра удобнее утро; растения могут испытывать жару.`;level='heat';}else if(weekRain<2&&days.slice(0,4).every(x=>x.max>=25)){advice='В ближайшие дни почти без дождя. Сопоставьте сухой период с участками, где снижается растительный индекс.';level='dry';}$('weatherPlace').textContent=`${lat.toFixed(3)}, ${lon.toFixed(3)}`;$('weatherAdvice').textContent=advice;$('weatherAdvice').dataset.level=level;$('weatherDays').innerHTML=days.map((x,i)=>{const w=weatherDescription(x.code),label=i===0?'Сегодня':new Date(x.time+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short'});return `<article><span>${escape(label)}</span><b><span class="weather-day-icon" aria-hidden="true">${weatherIcon(x.code)}</span>${fmt(x.max,0)}°</b><small>${escape(w[1])}<br>осадки ${fmt(x.rain)} мм · порывы ${fmt(x.gust)} м/с</small></article>`;}).join('');renderHourlyWeather(data);
 renderRisks();$('weatherNote').innerHTML=`Источник: <a href="https://open-meteo.com/en/docs/ecmwf-api" target="_blank" rel="noopener">${escape(source)}</a> через Open-Meteo · получено ${new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:data.timezone||'UTC'})} по времени поля. Осадки за неделю: ${fmt(weekRain)} мм. Прогноз для окрестностей поля.`;
 }catch(e){if(request!==weatherRequest)return;$('weatherPlace').textContent='Нет связи';$('weatherNow').dataset.kind='error';$('weatherCondition').textContent='Прогноз недоступен';$('weatherTemp').textContent='—';$('weatherRange').textContent='Попробуйте обновить позже';$('weatherRain').textContent=$('weatherWind').textContent='—';$('weatherAdvice').textContent='Прогноз сейчас недоступен. Спутниковый анализ продолжит работать без него.';$('weatherAdvice').dataset.level='error';$('weatherNote').textContent='Попробуйте обновить прогноз позднее.';}finally{if(request===weatherRequest){$('weatherRefresh').disabled=!geometry;renderRisks();}}}
 function stopSeason(){if(seasonTimer){clearInterval(seasonTimer);seasonTimer=null;}$('seasonPlay').textContent='▶ Показать изменения';}

 const seasonCard=document.querySelector('.season-card') || fieldTools.querySelector('.season-card');
 const samplesPanel=$('cornPanel');
 const seasonSection=document.createElement('section');
 seasonSection.id='fieldSeasonPanel';
 seasonSection.innerHTML='<a class="button-link" href="#satellite">Выбрать поле на карте</a>';
 seasonSection.append(seasonCard);
 const analyticsNav=document.createElement('nav');
 analyticsNav.className='field-analytics-nav';
 analyticsNav.setAttribute('aria-label','Разделы аналитики поля');
 analyticsNav.innerHTML='<button type="button" aria-pressed="true">Сезон и годовой отчёт</button><button type="button" aria-pressed="false">Полевые замеры</button>';
 samplesPanel.before(analyticsNav,seasonSection);
 function selectAnalytics(showSamples){
   seasonSection.hidden=showSamples;
   samplesPanel.hidden=!showSamples;
   analyticsNav.firstElementChild.setAttribute('aria-pressed',String(!showSamples));
   analyticsNav.lastElementChild.setAttribute('aria-pressed',String(showSamples));
   samplesPanel.parentElement.classList.toggle('show-field-samples',showSamples);
   document.body.classList.toggle('show-field-samples',showSamples);
   if(showSamples)stopSeason();
 }
 analyticsNav.firstElementChild.onclick=()=>selectAnalytics(false);
 analyticsNav.lastElementChild.onclick=()=>selectAnalytics(true);
 selectAnalytics(false);
 const allMonths=document.createElement('button');
 allMonths.type='button';
 allMonths.textContent='Выбрать весь год';
 picker.append(allMonths);
 allMonths.onclick=()=>{
   for(const input of monthBox.querySelectorAll('input'))input.checked=!input.disabled;
   resetSeason();
 };

 subnav.querySelector('[data-sat-tab="season"]').remove();
 const annual=document.createElement('section');
 annual.hidden=true;
 annual.innerHTML='<h3>Годовой отчёт</h3><p id="annualSummary"></p><h4>Пригодная площадь для NDVI</h4><div id="annualCoverage"></div><h4>Пригодность почвы</h4><p>Спутниковые данные помогают выбрать участки для обследования. Для оценки пригодности почвы нужны сведения о культуре, рельефе и результаты полевых проб.</p><button type="button" id="annualDownload">Скачать CSV</button>';
 seasonCard.append(annual);
 function renderAnnual(year,months){
   const chart=$('annualCoverage');
   chart.replaceChildren();
   const rows=[['Год','Месяц','Дата','Источник','Средний NDVI','Пригодная площадь, %']];
   const means=[];
   for(const month of months){
     const frame=seasonFrames.find(entry=>new Date(entry.item.properties.datetime).getUTCMonth()===month);
     const line=document.createElement('div');
     line.style.marginBlock='.7rem';
     line.textContent=monthNames[month]+' · ';
     if(frame){
       const stats=frame.result.stats;
       const coverage=stats.fieldCoverage*100;
       line.append(fmt(coverage)+'% · '+C.label(frame.item));
       const bar=document.createElement('progress');
       bar.max=100;
       bar.value=coverage;
       bar.style.cssText='display:block;width:100%;accent-color:#456e57';
       bar.setAttribute('aria-label',monthNames[month]+', пригодная площадь');
       line.append(bar);
       means.push(stats.mean);
       rows.push([year,monthNames[month],frame.item.properties.datetime.slice(0,10),C.label(frame.item),fmt(stats.mean,3),fmt(coverage)]);
     }else{
       line.append('Нет оценки');
       rows.push([year,monthNames[month],'','','','']);
     }
     chart.append(line);
   }
   const spread=means.length>=3?'Размах средних NDVI: '+fmt(Math.max(...means)-Math.min(...means),2)+'. Учитывайте рост культуры и уборку.':'Для оценки изменчивости нужны данные хотя бы за три месяца.';
   $('annualSummary').textContent=year+' · '+means.length+' из '+months.length+' выбранных месяцев. '+spread;
   $('annualDownload').onclick=()=>download('GeoZoning-'+year+'.csv',String.fromCharCode(65279)+rows.map(row=>row.join(';')).join(String.fromCharCode(13,10)),'text/csv;charset=utf-8');
   annual.hidden=false;
 }
 function resetSeason(){annual.hidden=true;seasonJob?.abort();seasonJob=null;seasonVisualJob?.abort();seasonVisualJob=null;stopSeason();seasonFrames=[];seasonIndex=0;$('seasonCount').textContent='Лента не загружена';$('seasonEmpty').hidden=false;$('seasonEmpty').textContent=geometry?'Нажмите «Собрать сезон»: найдём снимки за отмеченные месяцы.':'Выберите поле и период. Мы соберём несколько реальных снимков и покажем изменение NDVI.';$('seasonViewer').hidden=true;$('seasonChart').replaceChildren();$('seasonSlider').value=0;$('seasonSlider').max=0;$('seasonSlider').disabled=true;$('seasonBuild').disabled=!geometry||!selectedMonths().length;$('seasonPlay').disabled=true;}
 function seasonFrameImage(result){const savedCurrent=current,savedPrevious=previous,savedDelta=delta,savedMode=mode;current=result;previous=delta=null;mode='ndvi';paint();const src=overlay?.getElement()?.src||'';current=savedCurrent;previous=savedPrevious;delta=savedDelta;mode=savedMode;if(savedCurrent)paint();else{overlay?.remove();overlay=null;}return src;}
 function renderSeasonChart(){const chart=$('seasonChart');chart.replaceChildren();const means=seasonFrames.map(x=>x.result.stats.mean).filter(Number.isFinite),min=Math.min(...means),max=Math.max(...means),span=Math.max(.08,max-min);seasonFrames.forEach((frame,i)=>{const button=document.createElement('button');button.type='button';button.className='season-bar';button.style.setProperty('--height',`${28+62*(frame.result.stats.mean-min)/span}%`);button.setAttribute('aria-label',`${date(frame.item.properties.datetime)}, средний NDVI ${fmt(frame.result.stats.mean,2)}`);button.title=`${date(frame.item.properties.datetime)} · NDVI ${fmt(frame.result.stats.mean,2)}`;button.innerHTML=`<i></i><small>${new Date(frame.item.properties.datetime).toLocaleDateString('ru-RU',{month:'short',timeZone:'UTC'})}</small>`;button.onclick=()=>showSeasonFrame(i,false);chart.append(button);});}
 async function prefetchSeasonVisuals(frames){seasonVisualJob?.abort();const job=new AbortController();seasonVisualJob=job;for(const frame of [frames.at(-1),...frames.slice(0,-1)]){if(job.signal.aborted)break;try{const visual=await C.loadVisual(frame.item,frame.result,{GeoTIFF},job.signal);job.signal.throwIfAborted();const canvas=document.createElement('canvas');drawVisual(canvas,frame.result,visual,650);frame.visualUrl=canvas.toDataURL('image/jpeg',.9);}catch(e){if(job.signal.aborted)break;frame.visualError='Цветной снимок не загрузился. Откройте запись в каталоге или выберите другую дату.';}if(seasonFrames[seasonIndex]===frame)showSeasonFrame(seasonIndex,false);}if(seasonVisualJob===job)seasonVisualJob=null;}
 function showSeasonFrame(index,updateMap=false){if(!seasonFrames.length)return;seasonIndex=Math.max(0,Math.min(seasonFrames.length-1,index));const frame=seasonFrames[seasonIndex],s=frame.result.stats;$('seasonSlider').value=seasonIndex;$('seasonImage').src=frame.image;const natural=$('seasonNatural'),message=$('seasonNaturalStatus');if(frame.visualUrl){natural.src=frame.visualUrl;natural.hidden=false;message.hidden=true;}else{natural.removeAttribute('src');natural.hidden=true;message.hidden=false;message.textContent=frame.visualError||'Загружаем цветной снимок этой даты…';}$('seasonDate').textContent=date(frame.item.properties.datetime);$('seasonStats').textContent=`Средний NDVI ${fmt(s.mean,2)} · видно ${fmt(s.fieldCoverage*100)}% поля`;$('seasonSource').href=C.itemUrl(frame.item);document.querySelectorAll('.season-bar').forEach((b,i)=>b.classList.toggle('active',i===seasonIndex));if(updateMap){current=frame.result;previous=delta=null;mode='ndvi';resultView();}renderRisks();}
 async function buildSeason(){
   if(!geometry||!selectedMonths().length)return;
   resetSeason();
   const job=new AbortController(),field=geometry,year=Number($('seasonYear').value),months=selectedMonths();
   seasonJob=job;
   const frames=[],missing=[],failed=[];
   $('seasonBuild').disabled=true;
   try{
     for(const m of months){
       const prefix=year+'-'+String(m+1).padStart(2,'0');
       const end=Math.min(new Date(year,m+1,0).getDate(),year===thisYear&&m===thisMonth?now.getDate():31);
       $('seasonEmpty').textContent='Ищем снимок · '+monthNames[m]+' '+year;
       const timeout=AbortSignal.timeout(60000), signal=AbortSignal.any([job.signal,timeout]);
       let hadError=false;
       try{
         const found=await C.search(field,prefix+'-01',prefix+'-'+String(end).padStart(2,'0'),100,signal,'auto');
         const candidates=found.items.filter(x=>x.properties.datetime.startsWith(prefix)).sort((a,b)=>a.properties['eo:cloud_cover']-b.properties['eo:cloud_cover']);
         const groups=new Map();
         for(const item of candidates){
           const source=item._geoSource||'sentinel';
           const group=groups.get(source)||[];
           if(group.length<2)group.push(item);
           groups.set(source,group);
         }
         let best=null;
         for(const item of [...groups.values()].flat()){
           try{
             const result=await C.load(item,field,{GeoTIFF,proj4},signal);
             signal.throwIfAborted();
             const stats=result.stats;
             if(!stats.valid||!Number.isFinite(stats.mean)||stats.fieldCoverage<.35)continue;
             const score=stats.fieldCoverage+(result.step===10?.04:0);
             if(!best||score>best.score)best={item,result,score};
           }catch(error){if(job.signal.aborted)throw error;hadError=true;if(signal.aborted)break;}
         }
         if(best){
           const image=seasonFrameImage(best.result);
           if(image)frames.push({...best,image});
           else failed.push(monthNames[m]);
         }else (hadError||found.errors.length?failed:missing).push(monthNames[m]);
       }catch(error){if(job.signal.aborted)return;failed.push(monthNames[m]);}
     }
     job.signal.throwIfAborted();
     seasonFrames=frames;
     const notes=[];
     if(missing.length)notes.push('Без подходящего снимка: '+missing.join(', ')+'.');
     if(failed.length)notes.push('Не удалось загрузить: '+failed.join(', ')+'. Можно повторить поиск.');
     $('seasonEmpty').textContent=notes.join(' ');
     $('seasonEmpty').hidden=!notes.length;
     $('seasonCount').textContent='Дат: '+frames.length+' из '+months.length;
     renderAnnual(year,months);sendField('season');previousSeasons();renderRisks();
     if(!frames.length)return;
     renderSeasonChart();$('seasonViewer').hidden=false;
     $('seasonSlider').max=frames.length-1;
     $('seasonSlider').disabled=$('seasonPlay').disabled=frames.length<2;
     showSeasonFrame(frames.length-1,false);prefetchSeasonVisuals(frames);
   }finally{
     if(seasonJob===job){seasonJob=null;$('seasonBuild').disabled=!geometry||!selectedMonths().length;}
   }
 }
 function toggleSeason(){if(seasonTimer){stopSeason();return;}if(seasonFrames.length<2)return;seasonIndex=seasonIndex>=seasonFrames.length-1?0:seasonIndex;$('seasonPlay').textContent='Ⅱ Пауза';showSeasonFrame(seasonIndex,false);seasonTimer=setInterval(()=>{seasonIndex=(seasonIndex+1)%seasonFrames.length;showSeasonFrame(seasonIndex,false);},1400);}
 $('weatherRefresh').onclick=loadFieldWeather;$('seasonBuild').onclick=buildSeason;$('seasonPlay').onclick=toggleSeason;$('seasonSlider').oninput=e=>{stopSeason();showSeasonFrame(Number(e.target.value),false);};
 $('storySlider').oninput=()=>{$('storyNew').style.clipPath='inset(0 0 0 '+$('storySlider').value+'%)';};
 $('storyScout').onclick=()=>{if(!current?.stats.valid)return status('Сначала загрузите снимок с пригодными данными.',true);makePoints();const checks=scouting.length;const indices=Array.from(current.values.keys()).filter(i=>Number.isFinite(current.values[i])).sort((a,b)=>current.values[a]-current.values[b]);for(const fraction of [.5,.9]){const i=indices[Math.floor((indices.length-1)*fraction)],xy=[current.origin[0]+(i%current.width+.5)*current.step,current.origin[1]-(Math.floor(i/current.width)+.5)*current.step],ll=proj4(C.crs(current.epsg),'EPSG:4326',xy);if(scouting.some(p=>Math.hypot(p.xy[0]-xy[0],p.xy[1]-xy[1])<30))continue;scouting.push({xy,ll,ndvi:current.values[i]});pointLayers.push(L.circleMarker([ll[1],ll[0]],{radius:9,color:'#fff',fillColor:'#56894a',fillOpacity:1}).bindTooltip('Контрольная точка '+scouting.length,{permanent:true}).addTo(map));}const visits=$('storyVisits');visits.replaceChildren();scouting.forEach((p,i)=>{const a=document.createElement('a');a.textContent=(i+1)+'. '+(i<checks?'Проверить':'Сравнить')+' · NDVI '+fmt(p.ndvi,2);a.href='https://yandex.ru/maps/?pt='+p.ll.join(',')+'&z=17&l=map';a.target='_blank';a.rel='noopener';visits.append(a);});const note=document.createElement('p');note.textContent='Порядок осмотра, не автомобильный маршрут. Ссылки открывают точки на карте; доступность проверьте на месте. Координаты можно скачать кнопкой CSV.';visits.append(note);sendField("visits");status("Точек для проверки — "+checks+" · для сравнения — "+(scouting.length-checks)+". Координаты доступны в плане и CSV.");};
 const discuss=document.createElement('a');
 discuss.href='#assistant';discuss.className='button-link';discuss.textContent='Обсудить снимок с ИИ-агрономом →';
 function prepareMapQuestion(event){
   if(!current)return;
   if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
   const input=$('aiQuestion');
   if(input)input.value='Объясни карту поля за '+date(current.item.properties.datetime)+'. Что видно по NDVI и что стоит проверить на месте?';
   requestAnimationFrame(()=>input?.focus());
 }
 discuss.onclick=prepareMapQuestion;
 const discussMap=document.createElement('a');
 discussMap.href='#assistant';
 discussMap.className='button-link';
 discussMap.textContent='Обсудить карту с ИИ';
 discussMap.hidden=true;
 discussMap.onclick=prepareMapQuestion;
 mapDetails.after(discussMap);
 const discussVisibility=new MutationObserver(()=>{discussMap.hidden=$('satResults').hidden;});
 discussVisibility.observe($('satResults'),{attributes:true,attributeFilter:['hidden']});
 $('satResults').append(discuss);
 refreshMonths();
 const strategy=document.createElement('label');
 strategy.className='farm-choice';
 strategy.innerHTML='<span>Подбор снимка</span><select id="scenePolicy"><option value="balanced">Баланс даты и качества</option><option value="fresh">Самый свежий</option><option value="quality">Лучшее покрытие</option></select>';
 findClearButton.before(strategy);
 const sceneDate=item=>item.properties.datetime.slice(0,10);
 async function bestScene(field,source,method,signal,progress,mark=false){
   const start=new Date(Date.now()-89*86400000).toISOString().slice(0,10),end=new Date().toISOString().slice(0,10);
   const found=await C.search(field,start,end,100,signal,source);
   const selection=await FarmCore.pick(found.items,method,async (item,signal)=>{
     const r=await C.load(item,field,{GeoTIFF,proj4},AbortSignal.any([signal,AbortSignal.timeout(25000)]));
     if(mark)measuredCoverage.set(item,r.stats.fieldCoverage);
     return r;
   },signal,progress);
   return {...selection,items:found.items,start,end,partial:!!(found.truncated||found.errors.length||selection.errors)};
 }
 async function autoAnalyzeLatest(){
   if(!geometry||controller)return;
   cancelDraw();
   await run(async signal=>{
     const field=geometry;
     status('Проверяем архив за 90 дней…');
     const found=await bestScene(field,$('satSource').value,$('scenePolicy').value,signal,
       (n,total,item)=>status(`Проверяем ${n} из ${total} · ${C.label(item)} · ${date(sceneDate(item))}`),true);
     signal.throwIfAborted();if(geometry!==field)return;
     items=found.items;$('satFrom').value=found.start;$('satTo').value=found.end;$('satCloud').value='100';
     const best=found.best;
     if(!best){renderScenes();status(found.partial?'Часть данных недоступна. Среди проверенных сцен нет покрытия от 50%. Повторите поиск.':'За 90 дней нет снимка с покрытием от 50%. Выберите другую дату вручную.',true);return;}
     current=best;previous=delta=null;mode='relative';clearPoints();resultView();
     const age=FarmCore.age(sceneDate(best.item));
     status(`${C.label(best.item)} · ${date(sceneDate(best.item))} · ${fmt(best.stats.fieldCoverage*100)}% поля · проверено ${found.checked} сцен. ${age>30?'Архивный снимок. ':''}${found.partial?'Часть данных недоступна. Выбор среди проверенных сцен.':''}`);
   });
 }
 function summaryOf(result,change=null){
   return {id:result.item.id,source:C.label(result.item),date:sceneDate(result.item),mean:result.stats.mean,coverage:result.stats.fieldCoverage,
     diff:change?.coverage>=.8?change.mean:null,common:change?.coverage,down:change?.valid?change.down/change.valid:null};
 }
 function renderRisks(){
   if(!$('riskList'))return;
   const f=window.Farm?.active(),signals=[];
   const add=(level,category,title,text,source,action,label)=>signals.push({level,category,title,text,source,action,label});
   const shot=current?summaryOf(current,delta):null,now=new Date().toLocaleDateString('ru-RU'),phase=f?.stage;
   const growing=['early','growing','flowering','filling'].includes(phase);
   const recent=shot&&FarmCore.age(shot.date)<=30;
   if(!geometry)add('info','Начало','Выберите поле','Обведите границу или загрузите GeoJSON.','Граница поля','field','Открыть карту');
   else{
     if(!shot)add('info','Данные','Нужен снимок','Подберите наблюдение для этой границы.','Архив спутника','settings','Выбрать дату');
     else{
       const src=shot.source+' · '+date(shot.date);
       if(!recent)add('attention','Данные','Архивное наблюдение',`Возраст снимка — ${FarmCore.age(shot.date)} дн. По нему нельзя судить о состоянии поля сегодня.`,src,'settings','Найти свежий снимок');
       if(shot.coverage<.8)add('attention','Данные','Поле видно частично',`Оценено ${fmt(shot.coverage*100)}% площади. Сравните с другой датой.`,src,'settings','Выбрать дату');
       else add('calm','Данные','Качество наблюдения',`Видно ${fmt(shot.coverage*100)}% поля. Средний NDVI ${fmt(shot.mean,2)}.`,src,'details','Данные снимка');
       if(recent&&shot.coverage>=.8){
         if(!phase||phase==='unknown')add('info','Задачи','Уточните фазу культуры','Укажите фазу в паспорте, чтобы оценивать изменения с учётом сезона.',src,'passport','Ввести фазу');
         else if(!growing)add('info','Растения','Учитываем фазу культуры','При созревании или после уборки снижение индекса может быть ожидаемым.',src,'passport','К паспорту');
         else if(shot.mean<.30&&phase!=='early')add('attention','Растения','Низкий индекс в период роста',`NDVI ${fmt(shot.mean,2)}. Проверьте посев, влажность и историю работ. Причину определяют на месте.`,src,'field','К карте');
         if(delta){
           const pair=date(sceneDate(previous.item))+' → '+date(shot.date);
           if(delta.coverage<.8)add('info','Данные','Ограниченное сравнение','Общая пригодная площадь меньше 80%.',pair,'details','Открыть данные');
           else if(growing&&FarmCore.age(sceneDate(previous.item))<=60){
             const area=shot.down*delta.coverage*C.area(geometry.coordinates[0]);
             add(delta.mean<=-.1?'urgent':delta.mean<-.04||shot.down>=.1?'attention':'calm','Растения','Изменение NDVI '+fmt(delta.mean,3),`Снижение более 0,10 на ${fmt(area)} га. Уточните фазу и проведённые работы.`,pair,'field','Сравнить');
           }else add('info','Данные','Сравнение с другой датой','Учитывайте фазу роста и интервал между наблюдениями.',pair,'details','Сравнить');
         }
       }
     }
     const weather=$('weatherAdvice'),level=weather.dataset.level;
     if(level)add(level==='good'?'calm':level==='error'?'info':'attention','Погода',level==='error'?'Прогноз недоступен':'Условия для осмотра',weather.textContent,'Open-Meteo · '+(weather.dataset.day||now),'weather','Открыть погоду');
     const last=(f?.journal||[]).filter(i=>i.type==='Осмотр поля'&&i.date<=new Date().toISOString().slice(0,10)).map(i=>i.date).sort().at(-1);
     add('info','Задачи',last?'Последний осмотр · '+date(last):'Нет записей об осмотре','Запишите наблюдения и проверьте, совпадают ли они с картой.','Журнал · '+now,'journal','Записать осмотр');
     if(seasonFrames.length>1){
       const a=seasonFrames[0],b=seasonFrames.at(-1);
       add('info','История','Сезонная динамика',`Изменение средних NDVI ${fmt(b.result.stats.mean-a.result.stats.mean,2)}. Учитывайте разницу в видимости поля.`,date(sceneDate(a.item))+' → '+date(sceneDate(b.item)),'season','Открыть сезон');
     }
   }
   const order={urgent:0,attention:1,info:2,calm:3};signals.sort((a,b)=>order[a.level]-order[b.level]);
   const list=$('riskList');list.replaceChildren();
   for(const s of signals){
     const el=document.createElement('article');el.className='risk-item';el.dataset.level=s.level;
     el.innerHTML=`<div><small>${escape(s.category)} · ${escape(s.source)}</small><h4>${escape(s.title)}</h4><p>${escape(s.text)}</p></div><button class="risk-action">${escape(s.label)} →</button>`;
     el.querySelector('button').onclick=()=>{
       if(s.action==='journal'||s.action==='passport'){window.GZgo('field');GeoZoningFieldHub.open(s.action==='journal'?'work':'summary');if(s.action==='journal')$('fieldJournalNote').focus();}
       else if(s.action==='season'){window.GZgo('yield');selectAnalytics(false)}
       else switchSatTab(s.action);
     };list.append(el);
   }
   const count=k=>signals.filter(s=>s.level===k).length,n=count('urgent')+count('attention');
   $('riskUrgent').textContent=count('urgent');$('riskAttention').textContent=count('attention');$('riskCalm').textContent=count('calm');
   $('satRiskBadge').textContent=n;$('satRiskBadge').hidden=!n;
   $('riskScore').textContent=count('urgent')?'Проверить':n?'Внимание':!shot?'Нет оценки':'Обзор';
   $('riskLead').textContent=geometry?`Требуют внимания — ${n}. Задачи и справочные записи показаны отдельно.`:'Выберите поле для оценки.';
 }

 const indexNames={NDMI:'Влага в растительности',NDRE:'Красный край',SAVI:'Поправка на фон почвы'};
 const spectralInfo={};
 function describeIndex(item,kind){
   const p=C.bandPlan(item,kind);if(!p)return '';
   return `${indexNames[kind]} · ${p.bands} · ${p.step} м${kind==='SAVI'?' · L = 0,5':''}.`;
 }
 let spectral=null,bandJob=null;
 const bandBox=document.createElement('div');bandBox.className='farm-bands';bandBox.hidden=true;
 bandBox.innerHTML='<strong id="bandSource">Индексы</strong>'+Object.keys(indexNames).map(k=>`<button type="button" aria-pressed="false" data-index="${k}" aria-describedby="bandNote">${k}</button>`).join('')+'<button id="bandExport" hidden>GeoTIFF ↓</button><small id="bandNote" role="status" aria-live="polite"></small><button type="button" id="bandUse" class="primary" hidden></button><button type="button" id="bandCancel" hidden>Отмена</button>';
 $('satLayers').parentElement.after(bandBox);
 const bandCache=new WeakMap();
 const noteBand=text=>{$('bandNote').textContent=text};
 function cancelBand(){
   bandJob?.abort();bandJob=null;
   $('bandUse').hidden=$('bandCancel').hidden=true;$('bandUse').onclick=null;
   bandBox.removeAttribute('aria-busy');
 }
 function bandIntro(){
   if(!current)return '';
   if(!C.bandPlan(current.item,'NDRE'))return 'NDRE требует канала красного края. Нажмите NDRE для поиска ближайшего снимка Sentinel-2 или HLS S30.';
   return 'Выберите индекс для этой даты.';
 }
 function resetBands(){
   cancelBand();spectral=null;bandBox.hidden=!current;
   $('bandExport').hidden=true;if(!current)return;
   $('satPixel').textContent='Наведите курсор на поле или нажмите на точку, чтобы узнать NDVI и координаты.';
   $('bandSource').textContent=C.label(current.item)+' · '+date(sceneDate(current.item));
   bandBox.querySelectorAll('[data-index]').forEach(b=>{
     const k=b.dataset.index,desc=describeIndex(current.item,k);
     b.disabled=false;b.setAttribute('aria-pressed','false');
     b.title=desc||'Найти другой снимок с нужными каналами';
   });
   noteBand(bandIntro());
 }
 function bandSummary(result){
   const extra=result.kind==='NDMI'?' Влажность почвы не измеряется.':'';
   return `${describeIndex(result.item,result.kind)} Среднее ${fmt(result.stats.mean,3)} · видно ${fmt(result.stats.fieldCoverage*100)}% поля.${extra}`;
 }
 $('bandCancel').onclick=()=>{cancelBand();noteBand(spectral?bandSummary(spectral):bandIntro());$('bandExport').hidden=!spectral};
 function showIndex(target,result,kind){
   cancelBand();
   const cache=bandCache.get(target)||{};cache[kind]=result;bandCache.set(target,cache);
   result.kind=kind;spectralInfo[kind]=[null,null,describeIndex(result.item,kind)];
   spectral=result;mode='spectral';hoverTooltip?.remove();paint();
   $('satPixel').textContent='Наведите курсор на поле или нажмите на точку, чтобы узнать '+kind+' и координаты.';
   bandBox.querySelectorAll('[data-index]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.index===kind)));
   $('bandExport').hidden=false;noteBand(bandSummary(result));
 }
 // Only move the map to a different acquisition after the user accepts its date.
 async function otherScene(kind,target,field,signal,job){
   const day=86400000,base=Date.parse(sceneDate(target.item)),iso=t=>new Date(t).toISOString().slice(0,10);
   const start=iso(base-30*day),end=iso(Math.min(base+30*day,Date.now()));
   const eligible=i=>!!C.bandPlan(i,kind)&&i.id!==target.item.id;
   const missing=kind==='NDRE'?'У снимка нет канала красного края.':'У снимка нет нужных каналов.';
   noteBand(missing+' Ищем ближайшую дату в пределах 30 дней…');
   const found=await Promise.allSettled(['sentinel','nasa'].map(source=>C.search(field,start,end,100,signal,source)));
   signal.throwIfAborted();
   const distance=i=>Math.abs(Date.parse(sceneDate(i))-base);
   const candidates=[...new Map([...items,...found.flatMap(r=>r.status==='fulfilled'?r.value.items:[])].filter(i=>eligible(i)&&distance(i)<=30*day).map(i=>[i.id,i])).values()];
   candidates.sort((a,b)=>distance(a)-distance(b)||C.resolution(a)-C.resolution(b)||(a.properties['eo:cloud_cover']??100)-(b.properties['eo:cloud_cover']??100));
   let partial=found.some(r=>r.status==='rejected'||r.value.truncated);
   for(const item of candidates){
     signal.throwIfAborted();
     if(current!==target||field!==geometry||job!==bandJob)return;
     if((measuredCoverage.get(item)??1)<.5)continue;
     const when=date(sceneDate(item)),label=C.label(item);
     noteBand(missing+' Проверяем '+label+' · '+when+'…');
     let result,scene;
     try{
       const limit=AbortSignal.any([signal,AbortSignal.timeout(25000)]);
       result=await C.loadIndex(item,field,{GeoTIFF,proj4},limit,()=>{},{kind});
       if(!result.stats.valid||result.stats.fieldCoverage<.5)continue;
       scene=await C.load(item,field,{GeoTIFF,proj4},limit);
       measuredCoverage.set(item,scene.stats.fieldCoverage);
       if(!scene.stats.valid||scene.stats.fieldCoverage<.5)continue;
     }catch(err){signal.throwIfAborted();partial=true;continue}
     signal.throwIfAborted();
     if(current!==target||field!==geometry||job!==bandJob)return;
     bandBox.removeAttribute('aria-busy');
     noteBand(`${missing} ${label} · ${when} · видно ${fmt(result.stats.fieldCoverage*100)}% поля. При открытии карта переключится на этот снимок.`);
     const use=$('bandUse');use.hidden=false;use.textContent='Открыть '+kind+' · '+when;
     use.onclick=()=>{
       if(job!==bandJob||current!==target||field!==geometry)return;
       if(controller){noteBand('Дождитесь окончания загрузки снимка.');return}
       if(!items.some(x=>x.id===item.id))items=[item,...items].sort((a,b)=>b.properties.datetime.localeCompare(a.properties.datetime));
       if($('satSource').value!==item._geoSource)$('satMapSource').value=$('satSource').value='auto';
       if($('satFrom').value>sceneDate(item))$('satFrom').value=sceneDate(item);
       if($('satTo').value<sceneDate(item))$('satTo').value=sceneDate(item);
       if(Number($('satCloud').value)<item.properties['eo:cloud_cover'])$('satCloud').value='100';
       current=scene;previous=delta=null;mode='relative';clearPoints();resultView();showIndex(scene,result,kind);
       status('Выбран снимок · '+label+' · '+when+'. Покрытие по NDVI — '+fmt(scene.stats.fieldCoverage*100)+'% поля.');
     };
     return;
   }
   throw Error(partial?'Часть источников недоступна. Повторите поиск или выберите снимок вручную.':'В пределах 30 дней нет снимка с покрытием от 50%. Попробуйте другую дату.');
 }
 $('bandExport').onclick=()=>{if(spectral)download(spectral.kind+'_'+sceneDate(spectral.item)+'.tif',C.geotiff(spectral),'image/tiff')};
 bandBox.addEventListener('click',async e=>{
   const kind=e.target.dataset.index;if(!kind||!current)return;
   if(controller){noteBand('Дождитесь окончания загрузки снимка.');return}
   const target=current,field=geometry;cancelBand();const job=bandJob=new AbortController();
   $('bandExport').hidden=true;$('bandCancel').hidden=false;bandBox.setAttribute('aria-busy','true');
   const native=C.bandPlan(target.item,kind);
   const signal=AbortSignal.any([job.signal,AbortSignal.timeout(native?60000:120000)]);
   try{
     if(!native)return await otherScene(kind,target,field,signal,job);
     noteBand('Загружаем каналы '+kind+'…');
     const progress=text=>{if(job===bandJob&&!signal.aborted)noteBand(kind+' · '+text)};
     const result=bandCache.get(target)?.[kind]||await C.loadIndex(target.item,field,{GeoTIFF,proj4},signal,progress,{kind});
     signal.throwIfAborted();
     if(job!==bandJob||current!==target||field!==geometry)return;
     if(!result.stats.valid)throw Error('Нет пригодных пикселей в границах поля. Выберите другую дату.');
     showIndex(target,result,kind);
   }catch(err){
     if(job!==bandJob||current!==target||field!==geometry)return;
     const why=signal.aborted?'Время ожидания истекло. Повторите попытку.':/^(Нет пригодных|Часть источников|В пределах)/.test(err.message)?err.message:'Не удалось прочитать каналы. Повторите попытку или выберите другой снимок.';
     cancelBand();$('bandExport').hidden=!spectral;
     noteBand(kind+' · '+why);
   }
 });
 let initPromise;
 async function ready(){
   if(!initialized)initPromise=init();
   if(initPromise)await initPromise;
   if(!map)throw Error('Карта не загрузилась. Обновите страницу.');
 }
 async function startTour(){
   try{await ready();switchSatTab('field');await $('satDemo').onclick();if(current)openStory(true)}catch(e){status(e.message,true)}
 }
 window.GeoZoningSatellite={startTour};
 window.GZsat={
   ready,tab:switchSatTab,risks:renderRisks,selectAnalytics,
   pointPlan(){if(!current?.stats.valid)return false; $("storyScout").click();return true},
   compareHistory:previousSeasons,
   analysisInputs:()=>seasonFrames.slice(),
   snapshot:()=>({geometry,shot:current?summaryOf(current,delta):null,points:scouting,season:seasonFrames.map(x=>summaryOf(x.result))}),
   async restore(f){
     await ready();cancelDraw();stopActive();boundaryHistory=[];
     if(!f.geometry){if(geometry)clearBoundary();boundaryHistory=[];$('satName').value=f.name||'';return}
     setField(f.geometry,f.name,false,false);map.invalidateSize();
     if(f.shot){
       const day=f.shot.date,src=f.shot.source.startsWith('Sentinel')?'sentinel':f.shot.source.startsWith('Landsat')?'landsat':'nasa';
       $('satFrom').value=$('satTo').value=day;$('satCloud').value='100';$('satMapSource').value=$('satSource').value=src;
       await search();const i=items.findIndex(x=>x.id===f.shot.id);
       if(i>=0)await loadScene(i,false);else if(!controller)status('Сохранённая сцена временно недоступна. Выберите другую дату.',true);
     }else autoAnalyzeLatest();
   },
   async scan(f,signal,progress){
     await ready();const result=await bestScene(f.geometry,'auto',$('scenePolicy').value,signal,progress);
     if(!result.best)throw Error(result.partial?'Источники ответили не полностью':'Нет покрытия от 50%');
     return {shot:summaryOf(result.best),partial:result.partial};
   },
   stop:stopActive
 };
 function stopActive(){
   if(controller){controller.abort();controller=null;operation++;busy(false)}
   bandJob?.abort();visualController?.abort();seasonJob?.abort();
 }
 function sendField(event){
   document.dispatchEvent(new CustomEvent('gz:'+event,{detail:{geometry,name:$('satName').value,shot:current?summaryOf(current,delta):null}}));
 }
 const past=document.createElement('section');past.className='farm-box farm-past';seasonSection.append(past);
 function previousSeasons(){
   if(!document.getElementById('seasonCompareIntro')){
     const title=seasonCard.querySelector('h3');
     if(title){
       title.textContent='Сезонность поля';
       title.insertAdjacentHTML('afterend','<div id="seasonCompareIntro" class="season-compare-intro"><div><strong>Сравнивайте поле по годам</strong><p>Для просмотра снимков выберите один год. Для сопоставления нескольких лет используйте «Сравнение» выше.</p></div><a href="#seasonCompare" id="seasonCompareLink">К графику по годам ↓</a></div>');
       $('seasonCompareLink').onclick=e=>{e.preventDefault();(seasonSection.querySelector('.gz-card')||past).scrollIntoView({block:'start'});};
     }
   }
   past.id='seasonCompare';past.tabIndex=-1;
   const groups=window.Farm?.active()?.seasons||{};
   const years=Object.keys(groups).sort().reverse();
   past.innerHTML='<div class="farm-overline">ИСТОРИЯ НАБЛЮДЕНИЙ</div><h3>Сравнение сезонов</h3><p>Здесь хранится история NDVI для текущего контура. Под значением указаны день и месяц съёмки.</p>';
   past.insertAdjacentHTML('beforeend','<p><b>Плодородие почвы</b> оценивают по почвенным анализам. NDVI отражает растительность. Для графиков гумуса, pH, фосфора и калия нужны измерения за соответствующие годы.</p>');
   if(!years.length){past.insertAdjacentHTML('beforeend','<div class="season-empty"><strong>Здесь появится график по годам</strong><p>Выберите поле на карте, затем соберите два сезона.</p></div>');return;}
   past.insertAdjacentHTML('beforeend','<div class="season-empty"><strong>Сезонов на графике: '+years.length+'</strong><p>'+(years.length===1?'Выберите другой год в форме выше и соберите второй сезон.':'Сравните точки за одинаковые месяцы. Наведите курсор на точку, чтобы увидеть дату и покрытие поля.')+'</p></div>');
   const palette=['#176149','#bc662b','#477db2','#9265aa','#ba8e22','#388c95'];
   const width=900,height=300,left=52,right=20,top=20,bottom=44;
   const xx=m=>left+m*(width-left-right)/11,yy=n=>top+(1-n)*(height-top-bottom)/1.2;
   let svg='<svg viewBox="0 0 900 300" role="img" aria-label="Сравнение среднего NDVI по месяцам и годам" style="width:100%;min-width:600px;height:auto;background:white;border-radius:12px">';
   for(const v of [-.2,0,.2,.4,.6,.8,1])svg+=`<line x1="${left}" x2="${width-right}" y1="${yy(v)}" y2="${yy(v)}" stroke="#e1e9e2"/><text x="44" y="${yy(v)+4}" text-anchor="end" font-size="12" fill="#526b5c">${fmt(v,1)}</text>`;
   monthNames.forEach((m,i)=>svg+=`<text x="${xx(i)}" y="280" text-anchor="middle" font-size="12" fill="#526b5c">${m.slice(0,3)}</text>`);
   years.forEach((year,k)=>{const color=palette[k%palette.length];let previousPoint=null;
     for(let month=0;month<12;month++){const s=groups[year].find(x=>Number(x.date.slice(5,7))===month+1&&Number.isFinite(x.mean));
       if(!s){previousPoint=null;continue;}const x=xx(month),y=yy(Math.max(-.2,Math.min(1,s.mean)));
       if(previousPoint)svg+=`<line x1="${previousPoint.x}" y1="${previousPoint.y}" x2="${x}" y2="${y}" stroke="${color}" stroke-width="2.5"/>`;
       svg+=`<circle cx="${x}" cy="${y}" r="5" fill="${color}" tabindex="0"><title>${escape(year)} · ${date(s.date)} · NDVI ${fmt(s.mean,3)} · видно ${fmt(s.coverage*100)}% поля</title></circle>`;
       previousPoint={x,y};
     }
   });
   svg+='</svg>';
   past.insertAdjacentHTML('beforeend','<h4>NDVI по месяцам за разные годы</h4><div class="farm-scroll">'+svg+'</div><div class="farm-row">'+years.map((year,k)=>`<span style="color:${palette[k%palette.length]};font-weight:700">● ${escape(year)}</span>`).join('')+'</div><p>Пробелы означают отсутствие наблюдений. Линии соединяют только соседние месяцы. Разница может зависеть от культуры, даты посева, погоды и качества снимков.</p>');
   const rows=years.map(y=>`<tr><th>${escape(y)}</th>${monthNames.map((m,i)=>{
     const x=groups[y].find(q=>Number(q.date.slice(5,7))===i+1);
     return x?`<td style="background:rgba(95,168,91,${Math.min(.6,Math.max(0,x.mean*.65))})" title="${date(x.date)} · ${fmt(x.coverage*100)}%">${fmt(x.mean,2)}<small>${date(x.date).slice(0,5)}</small></td>`:'<td>—</td>'
   }).join('')}</tr>`).join('');
   past.insertAdjacentHTML('beforeend',`<div class="farm-scroll"><table><thead><tr><th>NDVI</th>${monthNames.map(m=>'<th>'+m.slice(0,3)+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`);
 }
 document.addEventListener('gz:active',previousSeasons);


 const originalResultView=resultView;resultView=function(){resetBands();originalResultView();updateStory();sendField('shot');renderRisks();};
 const originalClearResult=clearResult;clearResult=function(){originalClearResult();resetBands();$('storySummary').textContent='Загрузите снимок для текущей границы.';$('storyVisits').replaceChildren();$('storySwipe').hidden=true;$('storyTimeline').replaceChildren();renderRisks();};
 resetBands();
 

 window.addEventListener('storage',event=>{if(event.key==='geozoning-field-hub-v1')renderRisks();});renderRisks();
 function visible(){if(!host.hidden){ready().then(()=>{map.invalidateSize();if(fieldLayer&&geometry)map.fitBounds(fieldLayer.getBounds(),{padding:[35,35],maxZoom:16})}).catch(e=>status(e.message,true));}}
 new MutationObserver(visible).observe(host,{attributes:true,attributeFilter:['hidden']});visible();
 document.querySelector('.hero-actions')?.insertAdjacentHTML('beforeend','<a href="#satellite" class="sat-home-link">Посмотреть со спутника ↗</a>');
 document.querySelector('.side-note p').textContent='Фото обрабатываются на устройстве. Спутниковый раздел использует открытые внешние сервисы.';
})();


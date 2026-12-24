/* MY FIT — a privacy-first men's wardrobe MVP.
   Public wardrobe loads from GitHub Pages; local edits and outfit logs stay in IndexedDB. */
(() => {
 'use strict';
 const $ = (selector, root=document) => root.querySelector(selector);
 const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
 const S = (value='') => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const categories = {all:'전체', top:'상의', bottom:'하의', outer:'아우터', shoes:'신발', bag:'가방', eyewear:'아이웨어', accessory:'액세서리', fragrance:'향수'};
 const outerLabels={'outer-short':'숏 아우터','outer-long':'롱 아우터'};
 const closetFilters={...categories,outer:'아우터 전체'};
 const filterEntries=Object.entries(closetFilters).flatMap(entry=>entry[0]==='outer'?[entry,...Object.entries(outerLabels)]:[entry]);
 const validOuterLength=value=>value==='short'||value==='long';
 function outerLength(item){
  if(validOuterLength(item.outerLength))return item.outerLength;
  const name=item.name||'';
  if(/숏|크롭|\bshort\b|\bcropped\b/i.test(name))return 'short';
  return /코트|트렌치|발마칸|롱\s*(?:아우터|패딩|다운|자켓|재킷)|\b(?:overcoat|coat|trench|balmacaan|long)\b/i.test(name)?'long':'short';
 }
 const itemCategoryLabel=item=>item.cat==='outer'?outerLabels['outer-'+outerLength(item)]:categories[item.cat];
 function matchesClosetFilter(item,filter){
  if(Object.hasOwn(outerLabels,filter))return item.cat==='outer'&&filter==='outer-'+outerLength(item);
  return filter==='all'||item.cat===filter;
 }
 const colors = {black:'블랙', brown:'브라운', beige:'베이지', cream:'크림', charcoal:'차콜', navy:'네이비', blue:'블루', white:'화이트', green:'그린', silver:'실버', gray:'그레이', yellow:'옐로', orange:'오렌지', pink:'핑크', purple:'퍼플', other:'기타'};
 const cityCoords = {'서울':[37.5665,126.9780],'성남':[37.4201,127.1266],'장성':[35.3018,126.7852],'부산':[35.1796,129.0756],'대전':[36.3504,127.3845]};
 const builtInPlaces = {'인천':[37.4563,126.7052],'대구':[35.8714,128.6014],'광주':[35.1595,126.8526],'울산':[35.5384,129.3114],'세종':[36.4800,127.2890],'수원':[37.2636,127.0286],'용인':[37.2411,127.1776],'고양':[37.6584,126.8320],'창원':[35.2280,128.6811],'청주':[36.6424,127.4890],'전주':[35.8242,127.1480],'천안':[36.8151,127.1139],'포항':[36.0190,129.3435],'강릉':[37.7519,128.8761],'춘천':[37.8813,127.7298],'제주':[33.4996,126.5312],'서귀포':[33.2541,126.5600],'여수':[34.7604,127.6622],'경주':[35.8562,129.2247],'강남구':[37.5172,127.0473],'서초구':[37.4837,127.0324],'송파구':[37.5145,127.1059],'마포구':[37.5663,126.9019],'용산구':[37.5326,126.9905],'성동구':[37.5634,127.0369],'종로구':[37.5735,126.9790],'영등포구':[37.5264,126.8962],'분당':[37.3827,127.1189],'판교':[37.3947,127.1112],'일산':[37.6762,126.7759]};
 const WEAR_PREFS_KEY='myfit-wear-prefs',PLACES_KEY='myfit-custom-places';
 const wearPrefs=(()=>{try{return JSON.parse(localStorage.getItem(WEAR_PREFS_KEY)||'{}')}catch(e){return {}}})();
 const daysSinceWorn=itemId=>{const dates=logs.filter(l=>Array.isArray(l.itemIds)&&l.itemIds.includes(itemId)).map(l=>l.date).sort();if(!dates.length)return Infinity;const last=new Date(dates[dates.length-1]+'T00:00:00');return Math.floor((new Date(new Date().toDateString())-last)/864e5)};
 const styleLabels = {casual:'데일리', date:'데이트', office:'비즈니스 캐주얼', formal:'포멀', travel:'주말 나들이'};
 const ownedItems = list => list.filter(item=>!item.isDemo);
 let database = null, items = [], logs = [], recommendations = [], weather = null;
 let activeLogFilter = 'all', activeHomeFilter = 'all', activeClosetFilter = 'all', activeFeature = 0, tempItemImage = null, tempLogImage = null, preselectedIds = [], lastRoute = 'home';
 let toastTimeout, detailItemId = null, detailPhotoIndex = 0, tempItemAdditionalImages = [], tempItemPhotoLabels = [];
 let styleLibrary=[],referenceIndexes=new Map();
 const referenceEngine=typeof window!=='undefined'?window.MyFitReferences:null;
 const modelEngine=typeof window!=='undefined'?window.MyFitModels:null;
 let modelLibrary=[],recommendationMode='reference',curatedLibrary=[],curatedGroup='all',curatedSeason='spring-fall';
 const curatedEngine=window.MyFitCurated;
 const referenceEditEngine=window.MyFitReferenceEdit;
 let referenceEditLibrary=[],referenceEditKind='all';
 let roomEditor=null,allLooksView=null,photoFitting=null;
 const curatedGroups={all:'전체',office:'출근 · 단정한 날',date:'데이트 · 약속',daily:'데일리',street:'스트리트'};
 const curatedSeasons={'spring-fall':'봄·가을',summer:'여름',winter:'겨울'};
 const failedModelImages=new Set();
 async function loadModelLooks(){
  if(!modelEngine)return;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{const response=await fetch('./model-looks.json?v=20261103-neckdown-release-v3',{signal:controller.signal});if(!response.ok||Number(response.headers?.get('content-length'))>modelEngine.MAX_BYTES)throw Error('Model library unavailable');modelLibrary=modelEngine.parseLibrary(await response.text())}catch{modelLibrary=[];console.warn('Model photos unavailable; showing wardrobe combinations')}finally{clearTimeout(timer)}
 }
 const lookImage=item=>safeImg(item?.lookImage)||itemImage(item);
 const lookName=item=>item.name+(item.lookSide?` · ${item.lookSide} 착용`:'');
 async function loadStyleReferences(){
  if(!referenceEngine)return;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{const response=await fetch('./style-references.json?v=20261102',{signal:controller.signal});if(!response.ok||Number(response.headers?.get('content-length'))>referenceEngine.MAX_BYTES)throw new Error('Reference library unavailable');styleLibrary=referenceEngine.parseLibrary(await response.text())}catch{console.warn('Reference index unavailable; using existing product references')}finally{clearTimeout(timer)}
 }
 const $today = () => {const d = new Date();return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
 const id = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
 const itemById = itemId => items.find(item=>item.id===itemId);
 const safeImg = (source='') => (/^\.\/assets\/[a-z0-9-]+\.webp$/i.test(source) || /^data:image\/(webp|jpeg|png);base64,[a-z0-9+/=]+$/i.test(source)) ? source : '';
 const formatDate = value => {if(!value) return ''; const d=new Date(value+'T12:00:00'); return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('ko-KR',{month:'short',day:'numeric',weekday:'short'}).format(d):S(value)};
 function toast(message){const el=$('#toast'); el.textContent=message;el.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove('show'),3500)}
 function openDb(){return new Promise((resolve,reject)=>{if(!('indexedDB' in window)){reject(new Error('IndexedDB unsupported'));return}const r=indexedDB.open('myfit-closet-db',1);r.onupgradeneeded=()=>{const d=r.result;['items','logs','meta'].forEach(s=>{if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:'id'})})};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
 function dbReq(store,method,argument){if(!database)return Promise.resolve(method==='getAll'?[]:undefined);return new Promise((resolve,reject)=>{const tx=database.transaction(store,method==='get'||method==='getAll'?'readonly':'readwrite');const req=argument===undefined?tx.objectStore(store)[method]():tx.objectStore(store)[method](argument);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
 async function loadData(){try{database=await openDb();items=sortItems(ownedItems(await dbReq('items','getAll')));logs=await dbReq('logs','getAll')}catch(error){console.warn('Local database unavailable',error);items=[];logs=[];toast('옷장 저장소를 열지 못했어요. 페이지를 다시 열거나 백업을 불러와주세요.')}}
 const sortItems = list => [...list].sort((a,b)=>{if(Boolean(a.isDemo)!==Boolean(b.isDemo))return a.isDemo?1:-1;if(a.isDemo){const an=Number(a.id.split('-').pop()),bn=Number(b.id.split('-').pop());return an-bn}return String(b.id).localeCompare(String(a.id))});
 const wearCount = itemId => logs.filter(log=>Array.isArray(log.itemIds)&&log.itemIds.includes(itemId)).length;
 const itemImage = item => safeImg(item?.image)||'';
 const additionalImages = item => Array.isArray(item?.additionalImages) ? item.additionalImages.map(safeImg).filter(Boolean).slice(0,8) : [];
 const photoLabel=(item,index)=>String(item?.photoLabels?.[index]||(index===0?'대표':`상세 ${index}`)).slice(0,24);
 function aiPhotoFields(o){
  const edited=o?.aiEdited===true||(o?.aiEdited===undefined&&String(o?.photoLabels?.[0]||'').startsWith('AI 보정'));
  return {aiEdited:edited&&Boolean(safeImg(o?.image)),aiEditVersion:Math.max(0,Math.min(100,Number(o?.aiEditVersion)||0)),aiEditNote:String(o?.aiEditNote||(edited?'원본 상품 사진을 바탕으로 AI로 정리한 이미지예요. 세부 형태와 색감은 원본 사진과 비교해 주세요.':'')).slice(0,300)};
 }
 const sourceUrl=value=>{try{const u=new URL(String(value||''));return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}};
 function itemPhotos(item){return [itemImage(item)?{src:itemImage(item),label:photoLabel(item,0)}:null,...additionalImages(item).map((src,index)=>({src,label:photoLabel(item,index+1)}))].filter(Boolean)}
 function openItemDetail(itemId,photoIndex=0){const item=itemById(itemId);if(!item)return;detailItemId=itemId;detailPhotoIndex=Number.isInteger(photoIndex)&&photoIndex>=0&&photoIndex<itemPhotos(item).length?photoIndex:0;if(!$('#model-look-modal').hidden)closeModal('model-look-modal');renderItemDetail();openModal('item-detail-modal')}
 function renderItemDetail(){
  const item=itemById(detailItemId);if(!item)return;
  const photos=itemPhotos(item), selected=photos[detailPhotoIndex],isAiPhoto=Boolean(item.aiEdited&&(detailPhotoIndex===0||selected?.label.startsWith('AI 보정')));
  $('#item-detail-title').textContent=item.name;
  $('#item-detail-brand').textContent=item.brand||'MY WARDROBE';
  const source=$('#item-detail-source');const url=sourceUrl(item.sourceUrl);source.hidden=!url;source.textContent=`${isAiPhoto?'원본 출처 · ':''}${item.photoSourceName||'사진 · 상품 출처'} 보기 ↗`;if(url)source.href=url;else source.removeAttribute('href');const note=[isAiPhoto?item.aiEditNote:'',item.photoNote].filter(Boolean).join(' ');$('#item-detail-photo-note').textContent=note;$('#item-detail-photo-note').hidden=!note;$('#item-detail-provenance').textContent=isAiPhoto?(additionalImages(item).length?'AI 보정 이미지 · 원본 사진과 비교할 수 있어요.':'AI 재구성 이미지 · 확인된 상세 사진은 아직 없어요.'):item.photoStatus==='pending'?'상품 사진 확인 필요':item.photoSourceName||'사진 출처 미확인';$('#item-detail-empty').textContent=item.photoStatus==='pending'?'해당 제품의 사진을 아직 확인하지 못했어요.':'아직 등록된 사진이 없어요.';
  $('#item-detail-meta').textContent=[itemCategoryLabel(item),colors[item.color],{all:'사계절',spring:'봄',summer:'여름',fall:'가을',winter:'겨울'}[item.season],{casual:'캐주얼',smart:'스마트 캐주얼',formal:'포멀 / 비즈니스'}[item.formality]].filter(Boolean).join(' · ');
  const image=$('#item-detail-image');image.hidden=!selected;if(selected){image.src=selected.src;image.alt=`${item.name} · ${selected.label}`}else image.removeAttribute('src');
  $('#item-detail-empty').hidden=Boolean(selected);
  $('#item-photo-caption').textContent=selected?`${selected.label} · ${detailPhotoIndex+1} / ${photos.length}`:item.photoStatus==='pending'?'상품 사진 확인 필요':'등록된 사진이 없어요.';
  $('#item-photo-tabs').innerHTML=photos.map((photo,index)=>`<button type="button" data-item-photo="${index}" aria-label="${S(photo.label)} 사진 보기" aria-current="${index===detailPhotoIndex?'true':'false'}"><img src="${S(photo.src)}" alt=""/><span>${S(photo.label)}</span></button>`).join('');
  $('#item-photo-prev').hidden=photos.length<2;$('#item-photo-next').hidden=photos.length<2;
  $('#item-detail-hint').hidden=additionalImages(item).length>0||item.photoStatus==='pending';
 }
 function changeItemPhoto(index){const photos=itemPhotos(itemById(detailItemId));if(!photos.length)return;const restoreTabFocus=document.activeElement?.hasAttribute('data-item-photo');detailPhotoIndex=(index+photos.length)%photos.length;renderItemDetail();if(restoreTabFocus)$(`[data-item-photo="${detailPhotoIndex}"]`)?.focus()}
 function renderAdditionalPhotos(){
  $('#item-additional-previews').innerHTML=tempItemAdditionalImages.map((src,index)=>`<div class="extra-photo"><img src="${S(src)}" alt="${S(tempItemPhotoLabels[index+1]||`상세 ${index+1}`)} 사진"/><span>${S(tempItemPhotoLabels[index+1]||`상세 ${index+1}`)}</span><button type="button" data-remove-item-photo="${index}" aria-label="${S(tempItemPhotoLabels[index+1]||`상세 ${index+1}`)} 사진 제외">×</button></div>`).join('');
  $('#item-additional-count').textContent=`${tempItemAdditionalImages.length} / 8`;
 }
 function itemCard(item){const src=itemImage(item);const count=wearCount(item.id);return `<article class="product-card"><button class="product-media" data-ai-photo="${Boolean(item.aiEdited)}" type="button" data-view-item="${S(item.id)}" aria-label="${S(item.name)} 사진 보기">${src?`<img loading="lazy" src="${S(src)}" alt="${S(item.name)}"/>`:`<div class="product-placeholder">${item.photoStatus==='pending'?'<span>상품 사진<br>확인 필요</span>':'◈'}</div>`}</button><button type="button" class="card-action" data-edit-item="${S(item.id)}" aria-label="${S(item.name)} 편집">⋯</button><div class="product-text"><button type="button" class="product-title" data-view-item="${S(item.id)}">${S(item.name)}</button><p class="product-meta">${item.cat==='outer'?itemCategoryLabel(item)+' · ':''}${item.aiEdited?'AI 보정 · ':item.photoStatus==='pending'?'상품 사진 확인 필요 · ':item.photoStatus==='brand'?'브랜드 공식 · ':item.photoStatus==='retailer'?'공식 판매처 · ':item.photoStatus==='reference'?'상품·실물 참고 · ':''}${count}회 ${item.cat==='fragrance'?'사용':'착용'}</p></div></article>`}
 function renderFilters(rootId,active){const parent=document.getElementById(rootId);if(!parent)return;const rows=filterEntries.map(([key,label])=>`<button type="button" class="filter-chip ${active===key?'active':''}" aria-pressed="${active===key}" data-filter="${key}" data-filter-scope="${rootId}">${label}</button>`).join('');parent.innerHTML=rows}
 function renderCloset(){renderRoom();renderFilters('home-filters',activeHomeFilter);renderFilters('closet-filters',activeClosetFilter);const filteredHome=items.filter(item=>matchesClosetFilter(item,activeHomeFilter));$('#home-items').innerHTML=filteredHome.slice(0,4).map(itemCard).join('')||`<div class="empty-card" style="grid-column:1/-1"><p>해당 카테고리에 등록된 옷이 없어요.</p><button type="button" data-add-item>등록하기 →</button></div>`;const keyword=$('#closet-search').value.trim().toLowerCase();const filtered=items.filter(item=>matchesClosetFilter(item,activeClosetFilter)&&(!keyword||`${item.name} ${item.brand||''} ${colors[item.color]||''} ${itemCategoryLabel(item)||''}`.toLowerCase().includes(keyword)));$('#catalog-grid').innerHTML=filtered.map(itemCard).join('')||`<div class="empty-card" style="grid-column:1/-1"><span>＋</span><p>아직 등록된 아이템이 없습니다.<br>내 옷 사진을 올려보세요.</p><button type="button" data-add-item>옷 등록하기 →</button></div>`;$('#photo-policy-summary').textContent=`대표 사진 · AI 보정 ${items.filter(i=>i.aiEdited).length}개 / 원본 출처 · 브랜드 공식 ${items.filter(i=>i.photoStatus==='brand').length} · 공식 판매처 ${items.filter(i=>i.photoStatus==='retailer').length} · 상품·실물 참고 ${items.filter(i=>i.photoStatus==='reference').length}${items.some(i=>i.photoStatus==='pending')?` · 확인 필요 ${items.filter(i=>i.photoStatus==='pending').length}`:''}`;$('#closet-count').textContent=`${filtered.length.toString().padStart(2,'0')} ITEMS · ${items.filter(i=>!i.isDemo).length} MY OWN`;}

 async function loadCuratedLooks(){
  if(!curatedEngine)return;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6000);
  try{const res=await fetch('./curated-looks.json?v=20261224-winter-spring',{signal:ctrl.signal});if(!res.ok)throw Error('Unavailable');curatedLibrary=curatedEngine.parseLibrary(await res.text())}catch{curatedLibrary=[]}finally{clearTimeout(timer)}
 }
 async function loadReferenceEdit(){
  if(!referenceEditEngine){recommendationMode='curated';return}
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6000);
  try{const res=await fetch('./reference-edit-looks.json?v=20261114-wardrobe',{signal:ctrl.signal});if(!res.ok)throw Error('Unavailable');referenceEditLibrary=referenceEditEngine.parseLibrary(await res.text())}catch{referenceEditLibrary=[];recommendationMode='curated';console.warn('Reference edit unavailable; using seasonal looks')}finally{clearTimeout(timer)}
 }
 function referenceEditRecommendations(){
  const context=getContext();return referenceEditEngine.select(referenceEditLibrary,referenceEditKind).map(row=>{const r=referenceEditEngine.resolve(row,ownedItems(items),modelEngine,curatedEngine);return r?{...r,curated:true,referenceEdit:true,number:Number(row.id.slice(-2)),missing:[],context,description:r.reason,explain:referenceEditEngine.kinds[r.reference.kind],combinationRules:[],referenceMatches:[],score:0,model:null}:null}).filter(Boolean);
 }
 function referenceEditCard(rec,index){
  const photo=rec.image&&!failedModelImages.has(rec.id),ref=rec.reference;
  return `<article class="curated-card reference-edit-card"><div class="curated-photo">${photo?`<button type="button" data-open-reference-edit="${S(rec.id)}" aria-label="${S(rec.title)} 실제 착장과 비교"><img src="${S(rec.image)}" data-curated-image="${S(rec.id)}" width="800" height="1200" loading="lazy" alt="${S(rec.title)} · 내 보유품으로 재구성한 얼굴 없는 AI 착장"/></button>`:curatedTiles(rec.items)}<span class="curated-number">${String(rec.number).padStart(2,'0')}</span>${photo?'<span class="curated-ai-label">내 옷 · AI 예상 착장</span>':''}</div><div class="curated-copy"><div class="ref-edit-source"><span>${S(referenceEditEngine.kinds[ref.kind])}</span>${S(ref.person)}</div><h3>${S(rec.title)}</h3><p>${S(rec.reason)}</p><ul class="ref-edit-anchors">${rec.anchors.map(a=>'<li>'+S(a)+'</li>').join('')}</ul><button type="button" class="ref-edit-compare" data-open-reference-edit="${S(rec.id)}">실제 참고 사진과 비교 ↗</button>${!rec.photoMatches?'<p class="ref-edit-stale">보유품 정보가 바뀌어 완성 사진을 숨겼어요. 현재 아이템을 확인한 뒤 다시 제작해주세요.</p>':''}<details><summary>보유품 · 입는 방법 · 달라진 점</summary>${curatedTiles(rec.items)}<p class="curated-tip">${S(rec.tip)}</p><p class="ref-edit-difference">${S(rec.differences)}</p><a class="ref-edit-source-link" href="${S(ref.sourceUrl)}" target="_blank" rel="noopener noreferrer">${S(ref.publisher)} · 참고 출처 ↗</a></details><button type="button" class="curated-save" data-save-outfit="${index}">이 코디로 착장 기록하기 ↗</button></div></article>`;
 }
 function renderReferenceEdit(){
  $('#curated-groups').setAttribute('aria-label','참고 출처 분류');
  $('#outfit-results').classList.remove('model-results');$('#outfit-results').classList.add('curated-results','reference-results');$('#curated-seasons').hidden=true;$('#curated-groups').hidden=false;
  $('#curated-groups').innerHTML=Object.entries(referenceEditEngine.kinds).map(([key,label])=>`<button type="button" data-ref-edit-kind="${key}" aria-pressed="${key===referenceEditKind}">${label} ${referenceEditEngine.select(referenceEditLibrary,key).filter(r=>referenceEditEngine.resolve(r,ownedItems(items),modelEngine,curatedEngine)).length}</button>`).join('');
  $('#results-count').textContent=String(recommendations.length).padStart(2,'0')+' LOOKS';
  $('#results-desc').textContent='공개 SNS 사복 6 · 공항 2 · 패션위크 2에서 출발한 보유품 코디예요. 실제 참고 사진, 가져온 스타일링, 보유품으로 바꾼 부분을 함께 비교해보세요. AI 모델컷은 얼굴을 제외했어요.';
  $('#outfit-results').innerHTML=recommendations.length?recommendations.map(referenceEditCard).join(''):'<p class="outfit-empty">선택한 출처에 맞는 코디를 찾지 못했어요. 전체를 선택하거나 구성 아이템을 옷장에서 확인해주세요.</p>';
 }
 function openReferenceEdit(id){
  const row=referenceEditLibrary.find(r=>r.id===id),rec=row&&referenceEditEngine.resolve(row,ownedItems(items),modelEngine,curatedEngine);if(!rec)return;
  const ref=rec.reference,photo=rec.image&&!failedModelImages.has(rec.id);$('#model-look-title').textContent=rec.title;
  $('#model-look-modal .dialog').classList.add('reference-edit-dialog');
  $('#model-look-content').innerHTML=`<div class="ref-edit-comparison"><figure><figcaption>내 보유품으로 재구성<small>얼굴 없는 AI 예상 착장</small></figcaption>${photo?`<img class="model-detail-photo" data-curated-image="${S(rec.id)}" src="${S(rec.image)}" alt="${S(rec.title)} · AI 예상 착장"/>`:curatedTiles(rec.items)}</figure><figure><figcaption>${S(ref.person)} · 실제 참고<small>${S(referenceEditEngine.kinds[ref.kind])} · ${S(ref.framing)}</small></figcaption><a class="reference-photo" href="${S(ref.sourceUrl)}" target="_blank" rel="noopener noreferrer"><img data-reference-image src="${S(ref.imageUrl)}" referrerpolicy="no-referrer" decoding="async" alt="${S(ref.person)} 실제 참고 착장 · ${S(ref.publisher)}"/><span class="reference-unavailable">사진을 불러오지 못했어요.<br/>출처에서 착장 보기 ↗</span></a><p class="reference-caption">사진 ${S(ref.credit)}<br/><a href="${S(ref.sourceUrl)}" target="_blank" rel="noopener noreferrer">참고 사진·기사 보기 ↗</a>${ref.profileUrl?` · <a href="${S(ref.profileUrl)}" target="_blank" rel="noopener noreferrer">인스타그램 계정 ↗</a>`:''}<br/>확인 기사 ${S(ref.publishedAt)}</p></figure></div><div class="ref-edit-analysis"><h3>참고 사진에서 관찰한 점</h3><p>${S(rec.observation)}</p><h3>내 옷으로 가져온 스타일링</h3><ul>${rec.anchors.map(a=>'<li>'+S(a)+'</li>').join('')}</ul><h3>보유품으로 달라진 점</h3><p>${S(rec.differences)}</p><h3>구성 아이템 · 입는 방법</h3>${curatedTiles(rec.items)}<p>${S(rec.tip)}</p><p class="fine-print">보유품에 맞춘 스타일링 해석이에요. 연예인이 이 보유품을 착용했다는 뜻은 아니며, AI 컷의 로고·질감·핏은 실제와 차이가 있을 수 있어요. 원본 사진은 출처에서 불러오고 저장소에 복제하지 않아요.</p></div>`;
  openModal('model-look-modal');
 }
 function renderRoom(){roomEditor?.render()}
 function curatedRecommendations(){
  const c=getContext();return curatedEngine.select(curatedLibrary,curatedSeason,curatedGroup).map((row,index)=>{const r=curatedEngine?.resolve(row,ownedItems(items),modelEngine);if(!r)return null;return {...r,curated:true,number:index+1,missing:[],context:c,description:r.reason,explain:r.season+' · '+curatedGroups[r.group],combinationRules:[],referenceMatches:[],score:0,model:null}}).filter(Boolean);
 }
 function curatedTiles(list){return '<div class="curated-pieces">'+list.map(item=>'<button type="button" data-view-item="'+S(item.id)+'" data-view-photo="'+Math.max(0,itemPhotos(item).findIndex(p=>p.src===lookImage(item)))+'"><img loading="lazy" src="'+S(lookImage(item))+'" alt=""/><span>'+S(lookName(item))+'</span></button>').join('')+'</div>'}
 function curatedCard(rec,index){
  const photo=rec.image&&!failedModelImages.has(rec.id);
  return '<article class="curated-card"><div class="curated-photo">'+(photo?'<button type="button" data-open-curated="'+S(rec.id)+'" aria-label="'+S(rec.title)+' 크게 보기"><img src="'+S(rec.image)+'" data-curated-image="'+S(rec.id)+'" width="800" height="1200" loading="lazy" alt="'+S(rec.title)+(curatedEngine.isFlat(rec)?' · 옷만 펼친 사진':' · 얼굴을 제외한 AI 예상 착장')+'"/></button>':curatedTiles(rec.items))+'<span class="curated-number">'+String(rec.number).padStart(2,'0')+'</span>'+(photo?'<span class="curated-ai-label">'+(curatedEngine.isFlat(rec)?'옷만 펼친 사진':'AI 예상 착장')+'</span>':'')+'</div><div class="curated-copy"><p class="curated-kicker">'+S(curatedGroups[rec.group])+' / '+S(rec.season)+'</p><h3>'+S(rec.title)+'</h3><p>'+S(rec.reason)+'</p>'+(rec.idea?'<p><a href="'+S(rec.idea.url)+'" target="_blank" rel="noopener noreferrer">참고 · '+S(rec.idea.name)+' ↗</a></p>':'')+'<details><summary>구성 아이템 · 입는 방법</summary>'+curatedTiles(rec.items)+'<p class="curated-tip">'+S(rec.tip)+'</p>'+(rec.addons.length?'<h4>함께 더해도 좋아요</h4>'+curatedTiles(rec.addons):'')+(rec.fragrance?'<button class="curated-fragrance" type="button" data-view-item="'+S(rec.fragrance.id)+'">향수 선택 · '+S(rec.fragrance.name)+' ↗</button>':'')+'<small class="curated-extra-note">'+(curatedEngine.isFlat(rec)?'':'추가 액세서리와 향수는 모델컷에 포함되지 않은 선택 아이템이에요. ')+'향수는 코디 분위기에 맞춘 제안이에요.</small></details><button class="curated-save" type="button" data-save-outfit="'+index+'">기본 착장으로 기록하기 ↗</button></div></article>';
 }
 function renderCuratedRecommendations(){
  $('#curated-groups').setAttribute('aria-label','코디 분위기');
  $('#outfit-results').classList.remove('model-results');$('#outfit-results').classList.add('curated-results');
  $('#curated-seasons').hidden=false;$('#curated-seasons').innerHTML=Object.entries(curatedSeasons).map(([key,label])=>'<button type="button" data-curated-season="'+key+'" aria-pressed="'+(key===curatedSeason)+'">'+label+' <small>'+curatedLibrary.filter(r=>r.seasonKey===key&&curatedEngine.resolve(r,ownedItems(items),modelEngine)).length+' LOOKS</small></button>').join('');
  $('#curated-groups').hidden=false;$('#curated-groups').innerHTML=Object.entries(curatedGroups).map(([key,label])=>'<button type="button" data-curated-group="'+key+'" aria-pressed="'+(key===curatedGroup)+'">'+label+'</button>').join('');
  $('#results-count').textContent=String(recommendations.length).padStart(2,'0')+' LOOKS';
  $('#results-desc').textContent=curatedSeasons[curatedSeason]+' · '+recommendations.length+'가지 보유품 코디 / 전체 '+curatedLibrary.length+'가지. 색·소재·기장·레이어링을 고려했어요. 모델컷은 얼굴을 제외하고 보유품과 체형 정보를 참고한 AI 예상 착장이고, 새 코디는 옷만 펼친 사진이에요.'+(curatedSeason==='summer'?' 롤업 셔츠와 스카시 가디건은 냉방 실내·선선한 저녁용이에요.':curatedSeason==='winter'?' 울 코트 중심의 겹쳐 입기이고 짧은 재킷은 덜 추운 날용이에요. 한파 장시간 야외에는 추가 보온이 필요해요.':'');
  $('#outfit-results').innerHTML=recommendations.length?recommendations.map(curatedCard).join(''):'<p class="outfit-empty">이 코디에 필요한 보유 아이템을 확인하지 못했어요. 전체 분위기를 선택하거나 옷장을 확인해주세요.</p>';
 }
 function openCuratedLook(id){
  if(id.startsWith('ref-edit-')){openReferenceEdit(id);return}
  $('#model-look-modal .dialog').classList.remove('reference-edit-dialog');
  const row=curatedLibrary.find(r=>r.id===id),rec=row&&curatedEngine.resolve(row,ownedItems(items),modelEngine);if(!rec||!rec.image)return;
  $('#model-look-title').textContent=rec.title;$('#model-look-content').innerHTML='<img class="model-detail-photo" src="'+S(rec.image)+'" alt="'+S(rec.title)+' '+(curatedEngine.isFlat(rec)?'옷만 펼친 사진':'AI 예상 착장')+'"/><p class="fine-print">'+(curatedEngine.isFlat(rec)?'옷장 속 옷 사진을 입는 순서대로 펼쳐 놓은 사진입니다. 실제로 입었을 때의 핏은 다를 수 있어요.':'얼굴을 제외한 AI 예상 착장입니다. 의류의 질감·로고·착용 핏은 실제와 다를 수 있어요.')+'</p>'+curatedTiles(rec.items)+'<p>'+S(rec.tip)+'</p>';openModal('model-look-modal');
 }

 function renderFeatured(){
  const looks=makeRecommendations();activeFeature=looks.length?activeFeature%looks.length:0;const look=looks[activeFeature];
  $('#feature-page').textContent=looks.length?`${String(activeFeature+1).padStart(2,'0')} / ${String(looks.length).padStart(2,'0')}`:'00 / 00';
  $('#feature-title').textContent=look?.title||'내 옷으로 시작하는 코디';
  $('#feature-subtitle').textContent=look?.description||'옷을 등록하면 내 옷장 안에서 조합을 찾아드려요.';
  const curatedPhoto=look?.curated&&look.image&&!failedModelImages.has(look.id);
  $('#hero-own-board').classList.toggle('has-model',Boolean(curatedPhoto||look?.model&&!failedModelImages.has(look.model.id)));
  $('#hero-own-board').innerHTML=curatedPhoto?`<figure class="ai-model-figure"><button type="button" data-open-curated="${S(look.id)}" aria-label="${S(look.title)} 크게 보기"><img src="${S(look.image)}" data-curated-image="${S(look.id)}" alt="${S(look.title)} · ${curatedEngine.isFlat(look)?'옷만 펼친 사진':'AI 예상 착장'}"/><span class="ai-model-badge">${curatedEngine.isFlat(look)?'옷만 펼친 사진':'AI 예상 착장'}</span></button></figure>`:look?(modelPhoto(look)||outfitBoard(look)):'<div class="board-empty">내 옷을 등록해 주세요.</div>';
  $('#feature-items').innerHTML=(look?.items||[]).filter(item=>lookImage(item)).map(item=>`<img loading="lazy" src="${S(lookImage(item))}" title="${S(lookName(item))}" alt="${S(lookName(item))}"/>`).join('');
  const reasons=look?[`내 옷 ${ownedItems(items).length}개에서 선택`,look.missing.length?`${look.missing.map(cat=>categories[cat]).join(' · ')} 미등록 · 있는 옷만 조합`:'상의·하의·신발이 모두 있는 조합',`목적지 ${look.context.destination} · ${styleLabels[look.context.purpose]}`,look.model?'내 옷으로 만든 AI 예상 착장 · 실제 핏은 다를 수 있어요':'사진 속 제품은 모두 내 옷장 등록품']:['첫 옷을 추가해 보세요.'];
  if(look?.curated){reasons[2]=`${curatedGroups[look.group]} · ${look.season}`;reasons[3]=curatedEngine.isFlat(look)?'옷장 속 옷만 펼친 사진 · 실제 핏은 다를 수 있어요':'얼굴을 제외한 AI 예상 착장 · 실제 체형과 핏은 다를 수 있어요';}
  if(look?.referenceEdit)reasons[2]=`${look.reference.person} · ${referenceEditEngine.kinds[look.reference.kind]}에서 출발`;
  $('#feature-reasons').innerHTML=reasons.map((reason,index)=>`<div><span>${['◈','＋','⌖','♡'][index]}</span><p>${S(reason)}</p></div>`).join('');
  $('#feature-prev').disabled=!look;$('#feature-next').disabled=!look;$('#feature-like').disabled=!look;
  const saved=JSON.parse(localStorage.getItem('myfit-favourites')||'[]');const on=saved.includes(activeFeature);$('#feature-like').textContent=on?'♥':'♡';$('#feature-like').classList.toggle('saved',on);
 }
 function renderLogs(){const recent=[...logs].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);$('#home-logs').innerHTML=recent.length?recent.map(log=>{const src=safeImg(log.photo)||getLogFallback(log);return `<article class="log-card"><button type="button" class="log-photo" data-view-log="${S(log.id)}" aria-label="${S(log.destination||'착장 기록')} 확인">${src?`<img loading="lazy" src="${S(src)}" alt="${S(log.destination||'나의 착장 기록')}" />`:'<div class="log-fallback">MY OOTD</div>'}</button><span class="log-date">${S(formatDate(log.date))}</span><span class="log-location">${S(log.destination||'나의 하루')}</span></article>`}).join(''):`<div class="empty-card"><span>✎</span><p>아직 남긴 착장 기록이 없어요.<br>내 옷으로 첫 기록을 남겨보세요.</p><button type="button" data-add-log>첫 착장 기록하기 →</button></div>`;renderArchive()}
 function getLogFallback(log){return (log.itemIds||[]).map(itemById).filter(Boolean).map(itemImage).find(Boolean)||''}
 function renderInsights(){const el=$('#diary-insights');if(!el)return;const own=ownedItems(items);const won=n=>`${Math.round(n).toLocaleString('ko-KR')}원`;
  const priced=own.filter(i=>i.price>0),cpwList=priced.filter(i=>wearCount(i.id)>0).map(i=>i.price/wearCount(i.id));
  const cpw=cpwList.length?`<strong>${won(cpwList.reduce((s,x)=>s+x,0)/cpwList.length)}</strong><p>구매가를 입력한 ${priced.length}개 중 착용 기록이 있는 ${cpwList.length}개 기준 · 많이 입을수록 내려가요.</p>`:`<strong class="muted">—</strong><p>${priced.length?'가격을 넣은 옷의 착장 기록이 쌓이면 계산돼요.':'옷 수정에서 구매가를 입력하면 1회 착용당 비용을 계산해요.'}</p>`;
  const clothes=own.filter(i=>!['fragrance'].includes(i.cat)),sleeping=clothes.filter(i=>daysSinceWorn(i.id)>30);
  const sleep=`<strong>${sleeping.length}<small>벌</small></strong><div class="insight-thumbs">${sleeping.slice(0,4).map(i=>itemImage(i)?`<button type="button" data-view-item="${S(i.id)}" aria-label="${S(i.name)}"><img loading="lazy" src="${S(itemImage(i))}" alt="${S(i.name)}"/></button>`:'').join('')}</div><p>${logs.length?'이번 달이 가기 전에 입어보는 건 어떨까요?':'착장 기록을 남기면 안 입은 옷을 찾아드려요.'}</p>`;
  const wornCats={};logs.forEach(l=>(l.itemIds||[]).map(itemById).filter(Boolean).forEach(i=>{wornCats[i.cat]=(wornCats[i.cat]||0)+1}));const wornTotal=Object.values(wornCats).reduce((s,x)=>s+x,0);
  const colorCount={};clothes.forEach(i=>{colorCount[i.color]=(colorCount[i.color]||0)+1});const topColor=Object.entries(colorCount).sort((a,b)=>b[1]-a[1])[0];
  const topCat=Object.entries(wornCats).sort((a,b)=>b[1]-a[1])[0];
  const bias=`<strong>${topColor?S(colors[topColor[0]]):'—'}<small>${topColor?` ${Math.round(topColor[1]/clothes.length*100)}%`:''}</small></strong><p>보유 옷 중 가장 많은 색${topCat?` · 기록상 ${S(categories[topCat[0]])} 착용이 ${Math.round(topCat[1]/wornTotal*100)}%`:''}.</p>`;
  const core=['top','bottom','shoes'].map(cat=>({cat,n:own.filter(i=>i.cat===cat).length}));const weakest=[...core].sort((a,b)=>a.n-b.n)[0];const others=core.filter(x=>x.cat!==weakest.cat).reduce((p,x)=>p*Math.max(1,x.n),1);
  const gap=`<strong>${S(categories[weakest.cat])} ${weakest.n}개</strong><p>상의·하의·신발 중 가장 적어요. 1개 추가 시 기본 조합 <b>+${others.toLocaleString('ko-KR')}개</b> (나머지 두 분류 수를 곱한 값).</p>`;
  el.innerHTML=[['평균 1회 착용당 비용',cpw],['30일 미착용',sleep],['옷장 편중',bias],['옷장 빈틈 진단',gap]].map(([t,b])=>`<article class="insight-card"><span class="eyebrow">${t}</span>${b}</article>`).join('')}
 function renderArchive(){renderInsights();const total=logs.length;$('#diary-total').textContent=String(total).padStart(2,'0');const scores=items.map(item=>({...item,count:wearCount(item.id)})).sort((a,b)=>b.count-a.count);$('#diary-top-item').textContent=scores[0]?.count?scores[0].name:'—';const archive=$('#archive-grid');if(!logs.length){archive.innerHTML=`<div class="empty-card"><span>✎</span><p>아직 남긴 착장 기록이 없어요.<br>오늘 입은 옷부터 시작해보세요.</p><button type="button" data-add-log>첫 착장 기록하기 →</button></div>`;return}const ordered=[...logs].sort((a,b)=>$('#diary-sort').value==='new'?b.date.localeCompare(a.date):a.date.localeCompare(b.date));archive.innerHTML=ordered.map(log=>{const photo=safeImg(log.photo)||getLogFallback(log);const used=(log.itemIds||[]).map(itemById).filter(Boolean);return `<article class="archive-card"><div class="archive-photo">${photo?`<img loading="lazy" src="${S(photo)}" alt="${S(log.destination||'착장 이미지')}" />`:'<div class="log-fallback">MY OOTD</div>'}<span class="date-stamp">${S(formatDate(log.date))}</span></div><div class="archive-details"><h3>${S(log.destination||'일상의 한 장면')}</h3><p>${S(log.note||'나만의 스타일을 기록했어요.')}</p><div class="archive-used">${used.filter(item=>itemImage(item)).slice(0,4).map(i=>`<img src="${S(itemImage(i))}" title="${S(i.name)}" alt="${S(i.name)}"/>`).join('')}</div><button type="button" data-delete-log="${S(log.id)}">기록 삭제</button></div></article>`}).join('')}
 function openModal(name){document.getElementById(name).hidden=false;document.body.classList.add('modal-open');const first=$('#'+name+' .icon-dismiss');first?.focus()}
 function closeModal(name){document.getElementById(name).hidden=true;if(!$$('.overlay:not([hidden])').length)document.body.classList.remove('modal-open')}
 function openItemModal(itemId=null){const item=itemId?itemById(itemId):null;$('#item-form').reset();$('#item-id').value=item?.id||'';$('#item-dialog-title').textContent=item?'아이템 수정':'새 아이템 등록';$('#item-name').value=item?.name||'';$('#item-brand').value=item?.brand||'';$('#item-category').value=item?.cat==='outer'&&validOuterLength(item.outerLength)?'outer-'+item.outerLength:item?.cat||'outer';$('#item-color').value=item?.color||'black';$('#item-season').value=item?.season||'all';$('#item-formality').value=item?.formality||'casual';$('#item-price').value=item?.price||'';tempItemImage=null;tempItemAdditionalImages=additionalImages(item);tempItemPhotoLabels=Array.from({length:tempItemAdditionalImages.length+1},(_,index)=>photoLabel(item,index));renderAdditionalPhotos();$('#item-photos-status').textContent='뒷면·소재·로고·착용 사진을 자유롭게 추가하세요.';const src=item?itemImage(item):'';$('#item-preview').innerHTML=src?`<img src="${S(src)}" alt="아이템 사진 미리보기" /><span style="position:absolute;bottom:5px;background:#fff9;padding:3px 9px;font-size:11px">사진 변경하기 ↗</span>`:'<strong>＋</strong><span>옷 사진을 추가하세요</span><small>JPG, PNG, WEBP · 최대 12MB</small>';const submit=$('#item-form [type="submit"]');submit.textContent=item?'변경사항 저장 →':'아이템 저장하기 →';let deleteButton=$('#item-delete');if(deleteButton)deleteButton.remove();if(item){deleteButton=document.createElement('button');deleteButton.id='item-delete';deleteButton.type='button';deleteButton.className='button-outline';deleteButton.textContent='삭제';deleteButton.addEventListener('click',()=>deleteItem(item.id));$('#item-form .dialog-actions').prepend(deleteButton)}openModal('item-modal')}
 async function imageFromFile(file){if(!file)return null;if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('JPG, PNG, WEBP 형식의 이미지만 등록할 수 있어요.');if(file.size>12*1024*1024)throw new Error('12MB 이하의 이미지를 선택해주세요.');return new Promise((resolve,reject)=>{const img=new Image();const url=URL.createObjectURL(file);img.onload=()=>{try{const scale=Math.min(1,1150/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#f8f7f3';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);const result=canvas.toDataURL('image/webp',.79);URL.revokeObjectURL(url);resolve(result)}catch(e){URL.revokeObjectURL(url);reject(e)}};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('이미지를 읽지 못했습니다.'))};img.src=url})}
 async function saveItem(event){event.preventDefault();const current=itemById($('#item-id').value);const name=$('#item-name').value.trim();if(!name){toast('아이템 이름을 입력해주세요.');return}const photosChanged=Boolean(tempItemImage)||tempItemAdditionalImages.some(src=>!additionalImages(current).includes(src));const category=$('#item-category').value,length=category.slice(6);const item={id:current?.id||id('item'),name,brand:$('#item-brand').value.trim(),cat:validOuterLength(length)?'outer':category,...(validOuterLength(length)?{outerLength:length}:{}),color:$('#item-color').value,season:$('#item-season').value,formality:$('#item-formality').value,...(()=>{const p=Math.round(Number($('#item-price').value));return p>0&&p<1e9?{price:p}:{}})(),image:tempItemImage||current?.image||'',additionalImages:[...tempItemAdditionalImages],photoLabels:[...tempItemPhotoLabels],sourceUrl:photosChanged?'':sourceUrl(current?.sourceUrl),photoStatus:photosChanged?'unverified':current?.photoStatus||'unverified',photoSourceName:photosChanged?'직접 추가한 사진 · 출처 미확인':current?.photoSourceName||'',photoNote:photosChanged?'':current?.photoNote||'',...aiPhotoFields(tempItemImage?null:current),isDemo:false};try{await dbReq('items','put',item)}catch(e){console.warn(e);toast('저장소 공간을 확인해주세요.');return}if(current){items=items.map(i=>i.id===item.id?item:i)}else{items.unshift(item)}renderCloset();renderFeatured();renderRecommendations(true);renderLogs();closeModal('item-modal');toast(current?'아이템 정보를 수정했어요.':'새 옷이 내 옷장에 추가됐어요.');}
 async function deleteItem(itemId){const item=itemById(itemId);if(!item||!confirm(`“${item.name}” 아이템을 삭제할까요?\n기존 착장 기록은 유지되지만 제품 연결은 사라집니다.`))return;await hidePublishedItem(itemId);await dbReq('items','delete',itemId);items=items.filter(i=>i.id!==itemId);closeModal('item-modal');renderCloset();renderFeatured();renderRecommendations(true);renderLogs();toast('아이템을 삭제했어요.')}
 function openLogModal(ids=[]){preselectedIds=ids;tempLogImage=null;$('#log-form').reset();$('#log-id').value='';$('#log-date').value=$today();$('#log-destination').value=$('#stylist-destination').selectedOptions?.[0]?.textContent||'';$('#log-photo-preview').innerHTML='<span>＋ 착장 사진 올리기</span><small>사진이 없으면 사용한 옷의 이미지가 표시됩니다.</small>';$('#log-item-choices').innerHTML=items.map(item=>`<label class="${preselectedIds.includes(item.id)?'selected':''}"><input type="checkbox" value="${S(item.id)}" ${preselectedIds.includes(item.id)?'checked':''} aria-label="${S(item.name)}"/>${itemImage(item)?`<img loading="lazy" src="${S(itemImage(item))}" alt="${S(item.name)}"/>`:'<span class="board-photo-pending">상품 사진 확인 필요</span>'}<span>${S(item.name)}</span></label>`).join('');activeLogFilter='all';applyLogFilter();openModal('log-modal')}
 function applyLogFilter(){const root=$('#log-filters');if(!root)return;root.innerHTML=filterEntries.map(([key,label])=>`<button type="button" class="filter-chip ${activeLogFilter===key?'active':''}" aria-pressed="${activeLogFilter===key}" data-log-filter="${key}">${label}</button>`).join('');$$('#log-item-choices label').forEach((label,i)=>{label.hidden=!matchesClosetFilter(items[i],activeLogFilter)});updateLogCount()}
 function updateLogCount(){const n=$$('#log-item-choices input:checked').length;const el=$('#log-selected-count');if(el)el.textContent=n?`· ${n}개 선택`:''}
 async function buildOutfitBoard(itemIds){
  const c=document.createElement('canvas'); c.width=720;c.height=900;const g=c.getContext('2d');
  g.fillStyle='#efece7';g.fillRect(0,0,720,900);g.fillStyle='#2c2925';g.font='34px Georgia,serif';g.fillText('MY FIT.',36,60);
  g.font='12px Arial,sans-serif';g.fillStyle='#897e72';g.fillText('TODAY\'S OUTFIT · FLAT LAY',38,86);
  const order=['outer','top','bottom','shoes','bag','eyewear','accessory','fragrance'];
  const chosen=itemIds.map(itemById).filter(Boolean).sort((a,b)=>order.indexOf(a.cat)-order.indexOf(b.cat)).slice(0,6);
  const hasOuter=chosen.some(i=>i.cat==='outer');
  const big=hasOuter?[[30,110,330,390],[370,110,320,330],[470,450,230,420],[40,520,240,200]]:[[40,110,420,400],[470,110,230,520],[40,530,260,210],[310,560,150,150]];
  const small=[[300,560,150,150],[300,720,150,140],[40,740,240,130],[470,700,220,150]];
  const load=src=>new Promise(resolve=>{if(!src){resolve(null);return}const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>resolve(null);image.src=src});
  const photos=await Promise.all(chosen.map(i=>load(itemImage(i))));
  const mainIdx=chosen.map((it,i)=>['outer','top','bottom','shoes'].includes(it.cat)?i:-1).filter(i=>i>=0),restIdx=chosen.map((it,i)=>mainIdx.includes(i)?-1:i).filter(i=>i>=0);
  const used=new Set();const place=(idx,box)=>{const photo=photos[idx];if(!photo)return;const [x,y,w,h]=box;const sf=Math.min(w/photo.naturalWidth,h/photo.naturalHeight);const tw=photo.naturalWidth*sf,th=photo.naturalHeight*sf;g.save();g.globalCompositeOperation='multiply';g.drawImage(photo,x+(w-tw)/2,y+(h-th)/2,tw,th);g.restore()};
  mainIdx.forEach((idx,i)=>{const box=big[i]||small[i];place(idx,box);used.add(box)});
  const freeSmall=small.filter(b=>![...used].some(u=>Math.abs(u[0]-b[0])<120&&Math.abs(u[1]-b[1])<120));
  restIdx.forEach((idx,i)=>{if(freeSmall[i])place(idx,freeSmall[i])});
  g.font='12px Arial,sans-serif';g.fillStyle='#8b8074';g.fillText('YOUR CLOTHES, YOUR STORY.',35,880);
  try{return c.toDataURL('image/webp',.8)}catch(e){return ''}
 }
 async function saveLog(event){event.preventDefault();const itemIds=$$('#log-item-choices input:checked').map(el=>el.value);if(!$('#log-date').value){toast('날짜를 선택해주세요.');return}if(!itemIds.length&&!tempLogImage){toast('착장 사진을 올리거나 착용한 아이템을 선택해주세요.');return}const board=!tempLogImage&&itemIds.length?await buildOutfitBoard(itemIds):'';const log={id:id('log'),date:$('#log-date').value,destination:$('#log-destination').value.trim(),note:$('#log-note').value.trim(),itemIds,photo:tempLogImage||board,type:tempLogImage?'photo':'board'};try{await dbReq('logs','put',log)}catch(e){console.warn(e);toast('저장 공간이 부족할 수 있어요.');return}logs.unshift(log);renderCloset();renderLogs();closeModal('log-modal');toast('오늘의 착장을 기록했어요. ✦');navigate('diary')}
 async function deleteLog(logId){if(!confirm('이 착장 기록을 삭제할까요?'))return;await dbReq('logs','delete',logId);logs=logs.filter(i=>i.id!==logId);renderCloset();renderLogs();toast('착장 기록을 삭제했어요.')}
 function showRoute(route){const view=['home','closet','stylist','diary'].includes(route)?route:'home';lastRoute=view;$$('[data-view]').forEach(panel=>panel.hidden=panel.dataset.view!==view);$$('.nav-item').forEach(btn=>btn.classList.toggle('active',btn.dataset.route===view));$('#mobile-nav').hidden=true;$('#mobile-toggle').setAttribute('aria-expanded','false');window.scrollTo({top:0,behavior:'instant'});if(view==='stylist')renderRecommendations(false);if(view==='diary')renderLogs();}
 function navigate(route){const next=['home','closet','stylist','diary'].includes(route)?route:'home';if(location.hash.slice(1)!==next){location.hash=next}else showRoute(next)}
 function toStylist(){recommendationMode='model';const homeDestination=$('#home-destination').value;const homePurpose=$('#home-purpose').value;const mapping={'도심':'도심','카페':'카페','사무실':'사무실','야외':'야외','행사장':'행사장'};$('#stylist-destination').value=mapping[homeDestination]||'도심';$('#stylist-purpose').value=homePurpose;navigate('stylist');setTimeout(()=>renderRecommendations(true),20)}
 function monthSeason(){const m=new Date().getMonth()+1;return m>=3&&m<=5?'spring':m>=6&&m<=8?'summer':m>=9&&m<=11?'fall':'winter'}
 function itemRules(item,c){
  const rules=[],add=(label,points)=>rules.push({label,points});
  const target=['office','formal'].includes(c.purpose)?'formal':c.purpose==='date'?'smart':'casual';
  if(item.season==='all')add('사계절 아이템',2);
  else if(item.season===c.season)add('현재 계절에 등록된 옷',5);
  else if(c.season==='spring'&&item.season==='fall')add('간절기 아이템',2);
  if(item.formality===target)add(`${styleLabels[c.purpose]} 목적과 등록 스타일 일치`,5);
  if(c.mood==='minimal'&&['black','white','cream','beige','brown','charcoal','navy'].includes(item.color))add('미니멀 선택 · 차분한 색',3);
  if(c.mood==='classic'&&['smart','formal'].includes(item.formality))add('클래식 선택 · 단정한 스타일',3);
  if(c.mood==='casual'&&item.formality==='casual')add('캐주얼 선택과 일치',3);
  if(c.destination==='사무실'&&['smart','formal'].includes(item.formality))add('사무실에 맞는 등록 스타일',3);
  if(c.destination==='행사장'&&item.formality==='formal')add('행사장 · 포멀 아이템',5);
  if(c.destination==='야외'&&['shoes','outer','bottom'].includes(item.cat)&&item.formality==='casual')add('야외 · 캐주얼 아이템',4);
  if(c.destination==='카페'&&item.formality==='smart')add('카페 · 스마트 캐주얼',3);
  if(c.purpose==='travel'&&item.cat==='shoes'&&item.formality==='casual')add('나들이 · 캐주얼 신발',4);
  if(c.temperature!==null&&c.temperature>=24&&item.season==='winter')add('더운 날의 겨울옷',-7);
  if(c.temperature!==null&&c.temperature<9&&item.cat==='outer'&&item.season==='winter')add('낮은 기온 · 겨울 아우터',6);
  if(c.code!==null&&[51,53,55,61,63,65,66,67,80,81,82,95,96,99].includes(c.code)&&item.name.includes('스웨이드'))add('비 예보 · 스웨이드 관리 주의',-8);
  if(c.range!=null&&c.range>=10&&item.cat==='outer')add(`일교차 ${Math.round(c.range)}°C · 겉옷 레이어링`,4);
  if(c.pop!=null&&c.pop>=50&&item.name.includes('스웨이드'))add(`강수확률 ${c.pop}% · 스웨이드 제외`,-8);
  if(c.pop!=null&&c.pop>=50&&item.cat==='bottom'&&['white','cream','beige'].includes(item.color))add(`강수확률 ${c.pop}% · 밝은 하의 주의`,-4);
  if(c.avoidRecent||c.preferUnworn){const d=daysSinceWorn(item.id);
   if(c.avoidRecent&&d<=3)add('최근 3일 안에 착용 · 중복 방지',-9);
   if(c.preferUnworn&&d>30&&!['fragrance'].includes(item.cat))add(d===Infinity?'아직 착용 기록 없음 · 우선':'30일 이상 미착용 · 우선',4);}
  return rules;
 }
 function itemScore(item,c){return itemRules(item,c).reduce((sum,rule)=>sum+rule.points,0)}
 function getContext(){const purpose=$('#stylist-purpose').value;const city=$('#city').value;const season=monthSeason();const mood=$('input[name=mood]:checked')?.value||'minimal';return {purpose,destination:$('#stylist-destination').value,city,mood,season,temperature:weather&&weather.city===city?weather.temp:null,code:weather&&weather.city===city?weather.code:null,range:weather&&weather.city===city?weather.range:null,pop:weather&&weather.city===city?weather.pop:null,avoidRecent:Boolean(wearPrefs.recent),preferUnworn:Boolean(wearPrefs.unworn)}}
 function combinationRules(chosen){
  const rules=[],clothes=chosen.filter(i=>!['accessory','bag','eyewear'].includes(i.cat));const outer=chosen.find(i=>i.cat==='outer'),shoe=chosen.find(i=>i.cat==='shoes');
  if(outer&&shoe&&['smart','formal'].includes(outer.formality)&&['smart','formal'].includes(shoe.formality))rules.push({label:'아우터와 신발을 단정한 스타일로 연결',points:outer.formality===shoe.formality?6:4});
  const palette=[...new Set(clothes.map(i=>i.lookColor||i.color))];
  if(palette.length<=2&&clothes.length>1)rules.push({label:'주요 색을 두 가지 이내로 연결',points:3});
  if(chosen.some(i=>i.id==='item-20261029-14-beigejacket')&&chosen.some(i=>i.id==='item-20261029-15-beigepants'))rules.push({label:'우영미 베이지 셋업의 재킷과 팬츠 연결',points:4});
  if(palette.includes('brown')&&palette.includes('beige'))rules.push({label:'브라운과 베이지의 가까운 색 연결',points:3});
  if(clothes.length>1&&new Set(clothes.map(i=>i.formality)).size===1)rules.push({label:'옷과 신발의 등록 스타일 일치',points:3});
  return rules;
 }
 function makeRecommendations(){
  if(recommendationMode==='reference'&&referenceEditLibrary.length)return referenceEditRecommendations();
  if(recommendationMode==='curated'&&curatedLibrary.length)return curatedRecommendations();
  const c=getContext(),own=ownedItems(items);if(!own.length)return [];
  const cool=c.temperature===null?c.season!=='summer':c.temperature<=22;
  const cats=[...(cool||['formal','office'].includes(c.purpose)?['outer']:[]),'top','bottom','shoes','bag','eyewear','accessory'];
  const prepared=recommendationMode==='model'&&modelEngine?modelEngine.candidates(modelLibrary,own,c):[];
  let candidates=prepared.length?prepared.map(r=>({...r,score:r.items.reduce((s,i)=>s+itemScore(i,c),0)})):[{items:[],score:0}];
  for(const cat of prepared.length?[]:cats){
   const pool=own.filter(i=>i.cat===cat).flatMap(item=>modelEngine?modelEngine.variants(item):[item]).map(item=>({item,score:itemScore(item,c)})).sort((a,b)=>b.score-a.score||a.item.name.localeCompare(b.item.name)).slice(0,12);
   if(!pool.length)continue;
   candidates=candidates.flatMap(base=>pool.map(p=>({items:[...base.items,p.item],score:base.score+p.score}))).sort((a,b)=>b.score-a.score).slice(0,96);
  }
  candidates=candidates.filter(r=>r.items.length).map(r=>{const referenceMatches=referenceEngine?referenceEngine.rank(r.items,styleLibrary):[],referenceBonus=referenceEngine?referenceEngine.bonus(referenceMatches):0;return {...r,referenceMatches,referenceBonus,score:r.score+combinationRules(r.items).reduce((s,x)=>s+x.points,0)+referenceBonus}});
  const selected=[];
  while(candidates.length&&selected.length<(prepared.length?6:3)){
   const adjusted=r=>r.score-(selected.length?Math.max(...selected.map(prev=>r.items.filter(i=>prev.items.some(p=>p.id===i.id)).length))*4:0);
   candidates.sort((a,b)=>adjusted(b)-adjusted(a)||b.score-a.score);
   const outerKey=item=>item?.id+'|'+(item?.lookView||'');
   const usedOuters=new Set(selected.map(r=>outerKey(r.items.find(i=>i.cat==='outer'))));
   const freshOuterIndex=selected.length?candidates.findIndex(r=>{const outer=r.items.find(i=>i.cat==='outer');return outer&&!usedOuters.has(outerKey(outer))}):-1;
   selected.push(candidates.splice(freshOuterIndex>=0?freshOuterIndex:0,1)[0]);
  }
  const distributed=referenceEngine?referenceEngine.distribute(selected.map(r=>r.referenceMatches)):[];
  return selected.map((r,index)=>{
   const chosen=r.items,missing=['top','bottom','shoes'].filter(cat=>!chosen.some(item=>item.cat===cat));
   const outer=chosen.find(i=>i.cat==='outer'),shoe=chosen.find(i=>i.cat==='shoes');
   const model=r.model||(modelEngine?modelEngine.match(modelLibrary,chosen):null);
   const title=model?.title||(outer?.lookSide?`리버서블 ${outer.lookSide} 코디`:outer?.name.includes('MA-1')?'블랙 봄버 캐주얼':outer?.color==='navy'&&shoe?.color==='black'?'네이비 레더와 블랙 슈즈':outer?.color==='beige'&&shoe?.color==='brown'?`베이지 ${outer.name.includes('코트')?'코트':'재킷'}와 브라운 로퍼`:outer?`${colors[outer.color]} 아우터 조합`:shoe?`${colors[shoe.color]} 슈즈 조합`:'보유 아이템 조합');
   const note=missing.length?`${missing.map(cat=>categories[cat]).join(' · ')}가 아직 등록되지 않아, 보유한 제품으로만 구성한 부분 코디예요.`:'등록한 상의·하의·신발을 함께 구성했어요.';
   const purposeNote=['office','formal'].includes(c.purpose)&&chosen.some(item=>item.cat==='top'&&item.formality==='casual')?' 현재 상의는 캐주얼해서 격식 있는 자리에는 추가 상의가 필요해요.':'';
   const temp=c.temperature!==null?`${Math.round(c.temperature)}°C 기준`:'기온 미조회 · 계절 기준';
   return {id:'rec-'+index,number:index+1,title,model,description:(model?.note||note)+purposeNote,items:chosen,missing,context:c,score:r.score,referenceMatches:distributed[index]||[],referenceBonus:r.referenceBonus,explain:`${temp} · 목적지 ${c.destination} · ${styleLabels[c.purpose]} · 내 옷만 사용`,combinationRules:[...combinationRules(chosen),...(r.referenceBonus?[{label:'참고 착장의 전체 아이템·색 조합 연결',points:r.referenceBonus}]:[])]};
  });
 }
 function stylingSummary(rec){
  const outer=rec.items.find(i=>i.cat==='outer'),shoe=rec.items.find(i=>i.cat==='shoes'),top=rec.items.find(i=>i.cat==='top'),bottom=rec.items.find(i=>i.cat==='bottom');
  const reasons=[];
  if(outer?.lookSide==='바람막이 면')reasons.push(`같은 리버서블 자켓의 바람막이 면을 바깥으로 입어요. 블랙·그레이 배색이 포인트예요.${shoe?.name.includes('트랙')?' 트랙 슈즈의 스포티한 디테일과 연결돼요.':''}`);
  else if(outer?.lookSide==='데님 면')reasons.push(`같은 리버서블 자켓의 데님 면을 바깥으로 입어요. 흑청 워싱을 ${bottom?.name.includes('데님')?'데님 하의의 질감':'하의의 색감'}과 연결한 조합이에요.`);
  else if(outer?.name.includes('블레이저')&&top?.color==='white'&&top?.name.includes('셔츠')&&!/티셔츠|후드/.test(top.name))reasons.push(`${colors[outer.color]||''} 블레이저에 화이트 셔츠를 넣어 얼굴 쪽을 밝히고, 차분한 하의와 가죽 신발로 마무리해요.`);
  else if(outer?.color==='beige'&&shoe?.color==='brown')reasons.push(`베이지 아우터와 브라운 신발을 가까운 색으로 연결했어요.${top?.color==='black'?' 블랙 상의가 중심을 잡아줘요.':''}`);
  else if(outer?.name.includes('블레이저')&&top?.name.includes('후드'))reasons.push('블레이저에 후드를 겹쳐 편한 스마트 캐주얼로 입어요. 어깨와 팔에 겹쳐 입을 여유가 있는지 확인해 주세요.');
  else if(outer&&shoe)reasons.push(`${colors[outer.lookColor||outer.color]} 아우터와 ${colors[shoe.color]} 신발의 색·등록 스타일을 함께 비교했어요.`);
  if(top?.color==='white')reasons.push('화이트 상의가 어두운 아우터와 하의 사이에 대비를 만들어요. 셔츠 밑단을 가볍게 넣으면 허리선이 정리돼요.');
  else if(bottom?.color==='brown')reasons.push('브라운 하의로 블랙 중심 조합에 따뜻한 색감을 더했어요.');
  else if(top?.color==='black'&&shoe?.color==='black')reasons.push('블랙 상의와 블랙 신발을 반복해 색이 흩어지지 않게 했어요.');
  else reasons.push('선택한 외출 목적과 옷에 등록된 스타일을 우선했어요.');
  return reasons.slice(0,2);
 }
 const stylingReferences=[
  {match:rec=>rec.items.some(i=>i.id.endsWith('-ma1')),src:'./assets/reference-ma1-look.webp',kind:'보유 제품 · 스튜디오 착용 컷',name:'WOOYOUNGMI MA-1',source:'https://blog.naver.com/takutaku9/222188934892',reason:'같은 MA-1의 짧은 기장과 소매 볼륨을 참고하세요. 판매 자료에 실린 사진이며 공식 원본은 미확인이에요.'},
  {match:rec=>rec.items.some(i=>i.id.endsWith('-leather')),src:'./assets/reference-navy-leather-look.webp',kind:'보유 제품 · 브랜드 컬렉션 컷',name:'WOOYOUNGMI 21FW',source:'https://hypebeast.com/2021/1/wooyoungmi-paris-fashion-week-fall-winter-2021-runway-collection',reason:'네이비 가죽 자켓을 어두운 팬츠와 연결한 컬렉션 착장이에요. 사진 속 니트와 하의는 보유품으로 등록하지 않았어요.'},
  {match:rec=>rec.items.some(i=>i.cat==='outer'&&i.color==='beige'&&i.name.includes('코트'))&&rec.items.some(i=>i.id.endsWith('-loafers')),src:'./assets/reference-coat-loafers-look.webp',kind:'유사 스타일 · STU 공식 착장',name:'긴 코트 + 브라운 로퍼',source:'https://stuoffice.com/product/suede-penny-loafers-brown/2548/',reason:'긴 코트와 로퍼의 비율을 참고하는 사진이에요. 로퍼는 보유 제품이고, 사진 속 코트는 다른 모델이에요.'},
  {match:rec=>rec.items.some(i=>i.id.endsWith('-loafers')&&i.photoStatus==='brand'),src:'./assets/official-loafers-look.webp',kind:'보유 제품 · STU 공식 착장',name:'브라운 로퍼 + 베이지 팬츠',source:'https://stuoffice.com/product/suede-penny-loafers-brown/2548/',reason:'브라운 로퍼에 베이지 팬츠를 연결한 색 조합 참고예요. 사진 속 상의와 팬츠는 미등록 제품이에요.'},
  {match:rec=>rec.items.some(i=>i.id.endsWith('-drmartens')&&i.photoStatus==='brand'),src:'./assets/official-drmartens-look.webp',kind:'보유 제품 · Dr. Martens 공식 착장',name:'1461 + 데님',source:'https://www.drmartens.co.kr/products/1461-napa-mugwang',reason:'블랙 1461을 캐주얼한 데님과 연결한 공식 스타일링이에요. 사진 속 팬츠는 미등록 제품이에요.'},
  {match:rec=>rec.items.some(i=>i.cat==='top'&&i.photoStatus==='brand'&&i.sourceUrl?.includes('/2371/')),src:'./assets/official-hoodie-look.webp',kind:'보유 제품 · WOOYOUNGMI 공식 착장',name:'블랙 후드 + 밝은 팬츠',source:'https://wooyoungmi.com/product/black/2371/',reason:'보유 후드와 밝은 팬츠의 대비를 참고하세요. 사진 속 하의와 신발은 보유품으로 추가하지 않았어요.'}
 ];
 function recommendationEvidence(rec){
  const refs=rec.model||styleLibrary.length?[]:stylingReferences.filter(ref=>ref.match(rec)).slice(0,1);
  return `<section class="styling-summary"><h4>이렇게 입어보세요</h4><ul>${stylingSummary(rec).map(reason=>`<li>${S(reason)}</li>`).join('')}</ul></section><details class="recommendation-reasons"><summary>선택 기준 자세히 보기 <small>규칙 점수 ${rec.score}</small></summary><p class="reason-method">등록한 계절·스타일·색상과 목적·분위기를 비교해요. 참고 착장의 종류·색과 확인 가능한 통이 가까우면 최대 6점을 더해요. 점수는 취향 만족 확률이 아니에요.</p><ul>${rec.items.map(item=>`<li><strong>${S(item.name)}</strong><span>${itemRules(item,rec.context).map(rule=>`${S(rule.label)} (${rule.points>0?'+':''}${rule.points})`).join(' · ')||'보유한 같은 카테고리에서 선택'}</span></li>`).join('')}${rec.combinationRules.map(rule=>`<li>${S(rule.label)} (+${rule.points})</li>`).join('')}</ul><p class="fine-print">${rec.number>1?'가능하면 다른 아우터를 골라 분위기를 나눴고, 앞선 추천과 겹치는 옷은 조합당 점수를 낮춰 골랐어요. ':''}체형·실제 핏·소재 두께는 분석하지 않았어요. ${rec.context.temperature===null?'날씨는 아직 조회하지 않았어요.':''}</p></details>${refs.length?`<section class="outfit-references" aria-label="착장 참고 사진"><h4>착장 참고 사진</h4><p>추천 조합 전체를 그대로 입은 사진은 아니에요. 보유 제품과 유사 스타일을 구분했으며, 사진 속 다른 옷은 내 옷장 등록품이 아닐 수 있어요.</p><div class="reference-grid">${refs.map(ref=>`<figure><span class="reference-kind">${S(ref.kind)}</span><a href="${S(ref.source)}" target="_blank" rel="noopener noreferrer"><img src="${S(ref.src)}" loading="lazy" alt="${S(ref.kind+' · '+ref.name)}"/><figcaption>${S(ref.name)} · 출처 보기 ↗</figcaption></a><p>${S(ref.reason)}</p></figure>`).join('')}</div></section>`:styleLibrary.length?'':'<p class="fine-print">이 조합의 착장 참고 사진은 아직 확인하지 못했어요.</p>'}`;
 }

 function referencePanel(rec){
  if(rec.model)return '';
  const matches=rec.referenceMatches||[];
  if(!matches.length)return styleLibrary.length?'<p class="fine-print">두 가지 이상 구성과 색이 가까운 착장을 아직 찾지 못했어요. 내 옷 조합은 계속 추천해요.</p>':'';
  const key=rec.items.map(i=>i.id).join('|'),index=(referenceIndexes.get(key)||0)%matches.length,m=matches[index],ref=m.reference;
  return `<section class="reference-match" aria-label="조합으로 찾은 착장 참고"><div class="reference-match-heading"><h4>조합으로 찾은 참고 착장</h4><span>${m.matched.length} / ${m.total} 구성 가까움</span></div><p class="reference-publisher">${S(ref.publisher)} · ${S(ref.collection)}</p><a class="reference-photo" href="${S(ref.source)}" target="_blank" rel="noopener noreferrer"><img data-reference-image src="${S(ref.imageUrl)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="${S(ref.name+' · '+ref.framing)}"/><span class="reference-unavailable">사진을 불러오지 못했어요.<br/>출처에서 착장 보기 ↗</span></a><p class="reference-caption"><a href="${S(ref.source)}" target="_blank" rel="noopener noreferrer">${S(ref.name)} · 출처 보기 ↗</a><small>${S(ref.framing)} · 사진 ${S(ref.credit)}</small></p><div class="reference-match-tags">${m.matched.map(p=>`<span>${S(p.label)}</span>`).join('')}</div><p class="reference-difference">${S(m.differences.slice(0,2).join(' ')||'종류와 색 계열이 가까워요. 실제 제품·디테일·착용 핏은 다를 수 있어요.')}</p><p class="reference-disclosure">같은 제품을 모두 입은 사진은 아니에요. 사진 속 다른 옷은 내 옷장에 추가하지 않아요.</p>${matches.length>1?`<div class="reference-controls"><span>${index+1} / ${matches.length} 참고</span><button type="button" data-next-reference="${rec.number-1}" aria-label="LOOK ${rec.number} 다른 참고 착장 보기">다른 참고 보기 →</button></div>`:''}</section>`;
 }

 function modelPhoto(rec){
  if(!rec.model||failedModelImages.has(rec.model.id))return '';
  return `<figure class="ai-model-figure"><button type="button" data-open-model="${S(rec.model.id)}" aria-label="${S(rec.title)} AI 예상 착장 크게 보기"><img data-model-image="${S(rec.model.id)}" src="${S(rec.model.image)}" loading="lazy" decoding="async" width="960" height="1440" alt="${S(rec.title)} · 내 옷으로 만든 AI 예상 착장"/><span class="ai-model-badge">AI 예상 착장</span><span class="ai-model-expand">크게 보기 ↗</span></button></figure>`;
 }
 function openModelLook(modelId){
  $('#model-look-modal .dialog').classList.remove('reference-edit-dialog');
  const selected=modelEngine?.candidates(modelLibrary,ownedItems(items),getContext()).find(r=>r.model.id===modelId);if(!selected)return;
  $('#model-look-title').textContent=selected.model.title;
  $('#model-look-content').innerHTML=`<img class="model-detail-photo" data-model-image="${S(selected.model.id)}" src="${S(selected.model.image)}" alt="${S(selected.model.title)} · AI 예상 착장"/><p class="fine-print">보유 제품 사진을 조합해 만든 AI 모델컷이에요. 실제 착용 사진이 아니며 로고·색감·핏은 원본과 차이가 있을 수 있어요.</p>${outfitBoard(selected)}`;
  openModal('model-look-modal');
 }
 function flatlayBoard(rec){
  const tile=(item,cls)=>{const image=lookImage(item);return `<button type="button" class="flat-piece ${cls}" data-view-photo="${Math.max(0,itemPhotos(item).findIndex(p=>p.src===image))}" data-view-item="${S(item.id)}" aria-label="${S(lookName(item))} 사진 보기">${image?`<img src="${S(image)}" alt="${S(lookName(item))}"/>`:`<span class="board-photo-pending">${item.photoStatus==='pending'?'상품 사진 확인 필요':'사진 미등록'}</span>`}<strong>${S(lookName(item))}</strong></button>`};
  const by=cat=>rec.items.find(i=>i.cat===cat),outer=by('outer');
  const main=['outer','top','bottom','shoes'].map(cat=>{const item=by(cat);if(item)return tile(item,'fp-'+cat);return cat==='outer'?'':`<div class="flat-piece fp-${cat} flat-missing"><span>＋</span><strong>${categories[cat]} 미등록</strong></div>`}).join('');
  const addons=rec.items.filter(i=>['bag','eyewear','accessory','fragrance'].includes(i.cat)).slice(0,4).map(i=>tile(i,'fp-addon')).join('');
  const c=rec.context||{};const badge=c.temperature!=null?`${S(c.city)} ${Math.round(c.temperature)}°C 기준`:'내 옷 플랫레이';
  return `<div class="flatlay-board ${outer?'':'no-outer'}" aria-label="등록한 내 옷으로 구성한 플랫레이"><span class="flatlay-badge">${badge}</span>${main}${addons?`<div class="flat-addons">${addons}</div>`:''}</div>`;
 }
 function outfitBoard(rec,flat=true){
  if(flat&&!rec.model)return flatlayBoard(rec);
  const pieces=['outer','top','bottom','shoes'].map(cat=>{
   const item=rec.items.find(item=>item.cat===cat);
   if(!item)return cat==='outer'?'':`<div class="board-tile board-missing"><span>＋</span><strong>${categories[cat]} 미등록</strong><small>등록한 옷만 사용해요</small></div>`;
   const image=lookImage(item);return `<button type="button" class="board-tile" data-view-photo="${Math.max(0,itemPhotos(item).findIndex(p=>p.src===image))}" data-view-item="${S(item.id)}" aria-label="${S(lookName(item))} 사진 보기">${image?`<img src="${S(image)}" alt="${S(lookName(item))}"/>`:`<span class="board-photo-pending">${item.photoStatus==='pending'?'상품 사진 확인 필요':'사진 미등록'}</span>`}<small>${S(categories[item.cat])}</small><strong>${S(lookName(item))}</strong></button>`;
  });
  for(const item of rec.items.filter(item=>['bag','eyewear','accessory'].includes(item.cat))){pieces.push(`<button type="button" class="board-tile board-addon" data-view-item="${S(item.id)}" aria-label="${S(lookName(item))} 사진 보기">${lookImage(item)?`<img src="${S(lookImage(item))}" alt="${S(lookName(item))}"/>`:'<span class="board-photo-pending">사진 확인 필요</span>'}<small>${S(categories[item.cat])}</small><strong>${S(lookName(item))}</strong></button>`)}
  return `<div class="own-outfit-board" aria-label="등록한 내 옷으로 구성한 코디">${pieces.join('')}</div>`;
 }
 function renderRecommendations(rebuild=true){
  const allMode=recommendationMode==='all-looks'&&allLooksView;
  const allPanel=$('#all-looks');
  if(allPanel)allPanel.hidden=!allMode;
  const fittingMode=recommendationMode==='photo-fitting'&&photoFitting;
  const fittingPanel=$('#photo-fitting');
  if(fittingPanel)fittingPanel.hidden=!fittingMode;
  $('#outfit-results').hidden=Boolean(allMode||fittingMode);
  if(fittingMode){
   $('.styling-workspace').classList.add('show-curated');
   $$('#recommendation-modes [data-recommendation-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recommendationMode==='photo-fitting')));
   $('#curated-groups').hidden=true;$('#curated-seasons').hidden=true;
   const modeNote=$('.model-mode-note');if(modeNote)modeNote.hidden=true;
   $('#results-desc').textContent='분류별로 한 아이템을 골라보세요. 제작된 조합은 선택 즉시 AI 모델컷을 보여드려요.';
   $('#results-count').textContent='';
   photoFitting.render();
   return;
  }
  if(allMode){
   $('.styling-workspace').classList.add('show-curated');
   $$('#recommendation-modes [data-recommendation-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recommendationMode==='all-looks')));
   $('#curated-groups').hidden=true;$('#curated-seasons').hidden=true;
   const modeNote=$('.model-mode-note');if(modeNote)modeNote.hidden=true;
   $('#results-desc').textContent='내 옷으로 가능한 조합을 네 가지 구성으로 살펴보세요.';
   $('#results-count').textContent='';
   allLooksView.render();
   return;
  }
  const legacyModeNote=$('.model-mode-note:not(#trend-source)');if(legacyModeNote)legacyModeNote.hidden=false;
  if(rebuild||!recommendations.length)recommendations=makeRecommendations();
  $('#outfit-results').classList.remove('reference-results');
  $('.styling-workspace').classList.toggle('show-curated',recommendationMode==='curated'&&curatedLibrary.length>0||recommendationMode==='reference'&&referenceEditLibrary.length>0);
  $$('#recommendation-modes [data-recommendation-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recommendationMode===recommendationMode)));
  if(recommendationMode==='reference'&&referenceEditLibrary.length){renderReferenceEdit();renderFeatured();return}
  if(recommendationMode==='curated'&&curatedLibrary.length){renderCuratedRecommendations();renderFeatured();return}
  $('#curated-groups').hidden=true;$('#curated-seasons').hidden=true;$('#outfit-results').classList.remove('curated-results');
  $('#outfit-results').classList.toggle('model-results',recommendations.some(r=>r.model));
  $('#results-count').textContent=`${String(recommendations.length).padStart(2,'0')} LOOKS`;
  const c=getContext(),missing=['top','bottom','shoes'].filter(cat=>!ownedItems(items).some(item=>item.cat===cat));
  const modelCount=recommendations.filter(r=>r.model).length;
  $('#results-desc').textContent=`${c.temperature!==null?`${c.city} ${Math.round(c.temperature)}°C 기준`:'기온 미조회 · 현재 계절 기준'} · 내 옷 ${ownedItems(items).length}개. ${modelCount?`지금 보유한 옷·선택 조건에 맞는 AI 모델컷 ${modelCount}개예요. 실제 핏·디테일은 다를 수 있어요.`:recommendationMode==='model'?'현재 옷장·조건과 일치하는 모델컷이 없어 내 옷 조합으로 보여드려요.':'내 옷 전체에서 다양한 조합을 찾아요.'}${missing.length?` ${missing.map(cat=>categories[cat]).join(' · ')} 미등록.`:''}`;
  $('#outfit-results').innerHTML=recommendations.length?recommendations.map((rec,index)=>`<article class="outfit-card own-outfit-card ${rec.model?'model-outfit-card':''}"><div class="own-outfit-header"><span>LOOK ${String(rec.number).padStart(2,'0')}</span><span>${rec.model?'AI 모델 코디':rec.missing.length?'부분 코디':'내 옷 코디'}</span></div>${modelPhoto(rec)}${rec.model?`<p class="model-pieces-label">${failedModelImages.has(rec.model.id)?'모델컷을 불러오지 못해 제품 사진을 보여드려요.':'이 모델컷에 사용한 내 옷 · 눌러서 상세 보기'}</p>`:''}${outfitBoard(rec,!rec.model)}<div class="outfit-card-body"><h3>${S(rec.title)}</h3><p>${S(rec.description)}</p><div class="outfit-item-names">${rec.items.map(item=>S(lookName(item))).join(' · ')}</div><div class="outfit-action-row"><button type="button" data-save-outfit="${index}">${rec.missing.length?'이 조합으로 기록하기':'이 착장으로 기록하기'} ↗</button></div><div class="fine-print">${S(rec.explain)}</div>${recommendationEvidence(rec)}${referencePanel(rec)}</div></article>`).join(''):`<div class="outfit-empty"><strong>YOUR STYLE STARTS HERE.</strong><p>내 옷을 등록하면 날씨와 목적에 맞춰 조합을 제안할게요.</p><button type="button" class="button-primary" data-add-item>첫 옷 등록하기 →</button></div>`;
  renderFeatured();
 }
 function renderWeatherTags(){const el=$('#weather-tags');if(!el)return;const tags=[];if(weather?.range!=null&&weather.range>=10)tags.push('레이어링 추천');if(weather?.pop!=null&&weather.pop>=50)tags.push('스웨이드 제외','밝은 하의 주의');if(weather?.temp!=null&&weather.temp<5)tags.push('겨울 아우터');el.innerHTML=tags.map(t=>`<span>${S(t)}</span>`).join('');el.hidden=!tags.length}
 function savedPlaces(){try{return JSON.parse(localStorage.getItem(PLACES_KEY)||'{}')}catch(e){return {}}}
 function choosePlace(name,coords){cityCoords[name]=coords;const select=$('#city');if(![...select.options].some(o=>o.value===name)){const o=document.createElement('option');o.value=name;o.textContent=name;select.appendChild(o)}select.value=name;if(name!=='현재 위치'){const saved=savedPlaces();saved[name]=coords;const keys=Object.keys(saved);if(keys.length>8)delete saved[keys[0]];try{localStorage.setItem(PLACES_KEY,JSON.stringify(saved))}catch(e){}}$('#city-results').hidden=true;$('#city-search').value='';weather=null;refreshWeather()}
 let citySearchTimer=null;
 async function searchPlaces(query){const box=$('#city-results');const q=query.trim();if(q.length<2){box.hidden=true;return}
  const local=Object.entries(builtInPlaces).filter(([name])=>name.includes(q)||q.includes(name)).slice(0,4).map(([name,c])=>({name,lat:c[0],lon:c[1],sub:'기본 지역'}));
  let remote=[];try{const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),6000);const r=await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=ko&format=json`,{signal:ctrl.signal});clearTimeout(t);if(r.ok){const d=await r.json();remote=(d.results||[]).map(x=>({name:x.name,lat:x.latitude,lon:x.longitude,sub:[x.admin1,x.country].filter(Boolean).join(' · ')}))}}catch(e){console.warn('Place search failed',e)}
  const seen=new Set(),list=[...local,...remote].filter(p=>{const k=p.name+'|'+p.lat.toFixed(2);if(seen.has(k))return false;seen.add(k);return true}).slice(0,7);
  if($('#city-search').value.trim()!==q)return;
  box.innerHTML=list.length?list.map((p,i)=>`<button type="button" data-place="${i}"><strong>${S(p.name)}</strong><small>${S(p.sub||'')}</small></button>`).join(''):'<p>검색 결과가 없어요. 시·구 이름이나 영문(예: Gangnam)으로 다시 검색해 보세요.</p>';box._places=list;box.hidden=false}
 function locateMe(){const btn=$('#city-locate');if(!navigator.geolocation){toast('이 브라우저는 현재 위치를 지원하지 않아요.');return}btn.disabled=true;btn.textContent='위치 확인 중…';navigator.geolocation.getCurrentPosition(pos=>{btn.disabled=false;btn.textContent='⌖ 현재 위치';choosePlace('현재 위치',[+pos.coords.latitude.toFixed(4),+pos.coords.longitude.toFixed(4)])},()=>{btn.disabled=false;btn.textContent='⌖ 현재 위치';toast('위치 권한이 없어요. 도시 검색을 이용해 주세요.')},{timeout:10000,maximumAge:600000})}
 const BG_DATA='https://staticimgly.com/@imgly/background-removal-data/1.4.5/dist/';
 let bgRemover=null;
 async function loadBgRemover(){if(bgRemover)return bgRemover;try{bgRemover=(await import('./vendor/bg-removal-1.4.5.mjs')).removeBackground}catch(e){console.warn('Local cutout module failed, trying CDN',e);bgRemover=(await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.4.5/+esm')).removeBackground}return bgRemover}
 const paletteRgb={black:[28,28,30],brown:[112,76,50],beige:[204,184,150],cream:[236,228,208],charcoal:[66,66,70],navy:[34,44,74],blue:[72,110,168],white:[246,246,244],green:[72,100,62],silver:[186,186,192],gray:[140,140,142],yellow:[222,190,62],orange:[220,112,42],pink:[226,162,176],purple:[118,82,140]};
 function loadImg(src){return new Promise((ok,no)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=()=>no(new Error('사진을 읽지 못했어요.'));i.src=src})}
 async function dominantColors(src){const img=await loadImg(src);const n=72,c=document.createElement('canvas');c.width=n;c.height=n;const g=c.getContext('2d',{willReadFrequently:true});const sf=Math.min(n/img.naturalWidth,n/img.naturalHeight),w=Math.max(1,Math.round(img.naturalWidth*sf)),h=Math.max(1,Math.round(img.naturalHeight*sf));g.drawImage(img,0,0,w,h);const d=g.getImageData(0,0,w,h).data;
  const px=(x,y)=>{const k=(y*w+x)*4;return [d[k],d[k+1],d[k+2],d[k+3]]};const corners=[px(0,0),px(w-1,0),px(0,h-1),px(w-1,h-1)];const opaqueBg=corners.every(p=>p[3]>200);const bg=corners.reduce((s,p)=>[s[0]+p[0]/4,s[1]+p[1]/4,s[2]+p[2]/4],[0,0,0]);
  const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);const count={};let total=0;
  for(let k=0;k<d.length;k+=4){if(d[k+3]<140)continue;const p=[d[k],d[k+1],d[k+2]];if(opaqueBg&&dist(p,bg)<34)continue;let best='other',bd=1e9;for(const [name,q] of Object.entries(paletteRgb)){const dd=dist(p,q);if(dd<bd){bd=dd;best=name}}count[best]=(count[best]||0)+1;total++}
  return Object.entries(count).sort((x,y)=>y[1]-x[1]).filter(([,v])=>v/total>.12).slice(0,2).map(([k])=>k)}
 async function toWebpDataUrl(blob){const url=URL.createObjectURL(blob);try{const img=await loadImg(url);const max=1400,sf=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*sf);c.height=Math.round(img.naturalHeight*sf);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/webp',.86)}finally{URL.revokeObjectURL(url)}}
 async function autoAnalyzeItem(){const btn=$('#item-auto'),status=$('#item-auto-status');const current=itemById($('#item-id').value);const src=tempItemImage||(current?itemImage(current):'');if(!src){toast('먼저 옷 사진을 넣어주세요.');return}
  btn.disabled=true;let cutDone=false;
  try{status.textContent='분석 모델 준비 중… (처음 한 번만 오래 걸려요)';const remove=await loadBgRemover();status.textContent='배경 지우는 중…';const blob=await remove(src,{publicPath:BG_DATA,model:'small',output:{format:'image/png'},progress:(key,cur,tot)=>{if(tot&&String(key).includes('fetch'))status.textContent=`분석 모델 받는 중… ${Math.round(cur/tot*100)}%`}});tempItemImage=await toWebpDataUrl(blob);cutDone=true;$('#item-preview').innerHTML=`<img src="${tempItemImage}" alt="배경을 지운 의류 사진" class="cutout-preview"/><span class="cutout-badge">● 자동 누끼 완료</span>`}catch(e){console.warn('Cutout failed',e)}
  let colorsFound=[];try{colorsFound=await dominantColors(tempItemImage||src)}catch(e){console.warn('Color failed',e)}
  if(colorsFound[0])$('#item-color').value=colorsFound[0];
  const colorText=colorsFound.length?`대표색 ${colorsFound.map(k=>colors[k]).join(' · ')} → 컬러에 '${colors[colorsFound[0]]}' 적용`:'대표색을 찾지 못했어요';
  status.textContent=`${cutDone?'배경 제거 완료':'배경 제거는 실패했어요(인터넷 확인) · 원본 유지'} · ${colorText}. 저장 전에 직접 바꿀 수 있어요.`;
  toast(cutDone?'자동 누끼와 색 분석을 마쳤어요.':'색 분석만 적용했어요.');btn.disabled=false}
 async function shareBackup(){try{const portable=await portableBackupItems(ownedItems(items));const json=JSON.stringify({version:2,createdAt:new Date().toISOString(),app:'MY FIT',imagePolicy:'ai_edited_representative_with_originals',items:portable,logs});const file=new File([json],`myfit-backup-${$today()}.json`,{type:'application/json'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'MY FIT 백업'});toast('백업 파일을 보냈어요. 다른 기기에서 ‘백업 불러오기’로 열어주세요.')}catch(e){if(e.name!=='AbortError')throw e}return}
  exportBackup();toast('이 기기는 공유를 지원하지 않아 파일로 저장했어요. Drive 등에 올려 다른 기기에서 불러오세요.')}catch(error){console.warn('Share backup failed',error);toast('백업 공유에 실패했어요. ‘내 데이터 백업’을 이용해 주세요.')}}
 async function refreshWeather(){const city=$('#city').value;const coords=cityCoords[city]||builtInPlaces[city];if(!coords){toast('지역을 다시 선택해주세요.');return}const btn=$('#weather-refresh');btn.disabled=true;btn.textContent='조회 중…';$('#weather-source').textContent='확인 중';try{const uri=`https://api.open-meteo.com/v1/forecast?latitude=${coords[0]}&longitude=${coords[1]}&current=temperature_2m,apparent_temperature,precipitation,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=1`;const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),12000);let response;try{response=await fetch(uri,{signal:ctrl.signal})}finally{clearTimeout(timeout)}if(!response.ok)throw new Error('Forecast service unavailable');const data=await response.json();if(typeof data.current?.temperature_2m!=='number')throw new Error('No current temperature');weather={city,temp:data.current.temperature_2m,apparent:data.current.apparent_temperature,code:data.current.weather_code,rain:data.current.precipitation,observed:data.current.time,max:data.daily?.temperature_2m_max?.[0],min:data.daily?.temperature_2m_min?.[0],pop:data.daily?.precipitation_probability_max?.[0]??null};weather.range=typeof weather.max==='number'&&typeof weather.min==='number'?weather.max-weather.min:null;const rainy=[51,53,55,61,63,65,66,67,80,81,82,95,96,99].includes(weather.code);const cloudy=weather.code>=2;const icon=rainy?'☂':cloudy?'☁':'☼';const description=rainy?'비':cloudy?'구름':'맑음';$('#weather-big-icon').textContent=icon;$('#weather-main').textContent=`${city} ${Math.round(weather.temp)}°C · ${description}`;$('#weather-sub').textContent=`체감 ${Math.round(weather.apparent)}°C${weather.range!=null?` · 일교차 ${Math.round(weather.range)}°C`:''}${weather.pop!=null?` · 강수확률 ${weather.pop}%`:` · 강수 ${weather.rain}mm`}`;renderWeatherTags();$('#weather-source').textContent='실시간';$('#weather-header-label').textContent=`${city} · ${Math.round(weather.temp)}°C · ${description}`;$('#hero-weather-label').textContent=`${city} · ${Math.round(weather.temp)}°C · ${description}`;toast(`${city}의 현재 날씨를 반영했어요.`);renderRecommendations(true)}catch(error){console.warn('Weather lookup failed',error);$('#weather-main').textContent='날씨 조회 실패';$('#weather-sub').textContent='인터넷 연결을 확인하고 다시 시도해주세요.';$('#weather-source').textContent='조회 실패';toast('날씨 데이터를 가져오지 못했어요. 계절 기준 추천은 계속 이용할 수 있어요.')}finally{btn.disabled=false;btn.textContent='날씨 조회 ↗'}}
 async function portableBackupItems(list){
  const pending=new Map();
  const portable=src=>{if(!/^\.\/assets\/[a-z0-9-]+\.webp$/i.test(src||''))return Promise.resolve(safeImg(src));if(!pending.has(src))pending.set(src,(async()=>{const response=await fetch(src,{signal:AbortSignal.timeout(15000)});if(!response.ok)throw new Error('Backup photo unavailable');const blob=new Blob([await response.arrayBuffer()],{type:'image/webp'});if(!blob.size)throw new Error('Backup photo empty');return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(safeImg(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob)})})());return pending.get(src)};
  return Promise.all(list.map(async item=>({...item,image:await portable(item.image),additionalImages:await Promise.all(additionalImages(item).map(portable))})));
 }
 async function exportBackup(){try{const portable=await portableBackupItems(ownedItems(items));const json=JSON.stringify({version:2,createdAt:new Date().toISOString(),app:'MY FIT',imagePolicy:'ai_edited_representative_with_originals',items:portable,logs},null,2);const blob=new Blob([json],{type:'application/json'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`myfit-backup-${$today()}.json`;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('옷장과 기록을 JSON 파일로 백업했어요.')}catch(error){console.warn('Backup photo read failed');toast('사진을 모두 읽지 못했어요. 인터넷 연결 후 백업을 다시 시도해 주세요.')}}
 async function importBackup(file){if(!file)return;if(file.size>35*1024*1024){toast('백업 파일이 너무 큽니다.');return}try{const data=JSON.parse(await file.text());if(data.app!=='MY FIT'||!Array.isArray(data.items)||!Array.isArray(data.logs))throw new Error('올바른 MY FIT 백업이 아닙니다.');if(!confirm(`옷 ${data.items.length}개, 착장 기록 ${data.logs.length}개를 가져올까요? 현재 같은 ID의 항목은 덮어씁니다.`))return;for(const o of data.items){const entry=normalizeItem(o);if(!entry)continue;hiddenPublishedIds.delete(entry.id);await dbReq('items','put',entry)}await dbReq('meta','put',{id:'published-closet-hidden',itemIds:[...hiddenPublishedIds]});for(const o of data.logs){if(!o.id||!/^\d{4}-\d{2}-\d{2}$/.test(o.date||''))continue;await dbReq('logs','put',{id:String(o.id).slice(0,90),date:o.date,destination:String(o.destination||'').slice(0,50),note:String(o.note||'').slice(0,240),itemIds:Array.isArray(o.itemIds)?o.itemIds.filter(x=>typeof x==='string').slice(0,20):[],photo:safeImg(o.photo)})}items=mergePublishedItems(await dbReq('items','getAll'));logs=await dbReq('logs','getAll');renderEverything();toast('백업 데이터를 가져왔어요.')}catch(error){console.warn('Import error',error);toast(`가져오기 실패: ${error.message||'파일 형식을 확인하세요.'}`)}}
 let publishedItems = [], hiddenPublishedIds = new Set(), publishedStatus = 'loading';
 function normalizeItem(o){
  if(!o||!o.id||!o.name||!categories[o.cat]||o.cat==='all'||o.isDemo)return null;
  return {id:String(o.id).slice(0,90),name:String(o.name).slice(0,50),brand:String(o.brand||'').slice(0,40),cat:o.cat,...(o.cat==='outer'&&validOuterLength(o.outerLength)?{outerLength:o.outerLength}:{}),color:colors[o.color]?o.color:'other',season:['all','spring','summer','fall','winter'].includes(o.season)?o.season:'all',formality:['casual','smart','formal'].includes(o.formality)?o.formality:'casual',image:safeImg(o.image),additionalImages:additionalImages(o),photoLabels:Array.isArray(o.photoLabels)?o.photoLabels.slice(0,9).map(label=>String(label).slice(0,24)):[],sourceUrl:sourceUrl(o.sourceUrl),photoStatus:['brand','retailer','reference','pending'].includes(o.photoStatus)?o.photoStatus:'unverified',photoSourceName:String(o.photoSourceName||'').slice(0,90),photoNote:String(o.photoNote||'').slice(0,300),...aiPhotoFields(o),...(Number(o.price)>0&&Number(o.price)<1e9?{price:Math.round(Number(o.price))}:{}),isDemo:false};
 }
 // Refresh published media only when the device still has the exact original photo.
 // A locally uploaded replacement photo and all locally edited item fields take precedence.
 function mergePublishedItemMedia(local,published){
  if(!published?.aiEdited||local.image!==published.additionalImages?.[0])return local;
  const localPhotos=itemPhotos(local),publishedPhotos=itemPhotos(published);
  const photos=[publishedPhotos[0],...localPhotos,...publishedPhotos.slice(1)].filter(Boolean).filter((photo,index,list)=>list.findIndex(other=>other.src===photo.src)===index).slice(0,9);
  return {...local,...aiPhotoFields(published),image:published.image,additionalImages:photos.slice(1).map(p=>p.src),photoLabels:photos.map((p,index)=>index===0?'AI 보정 · 대표':p.label.startsWith('원본')?p.label:'원본 · '+p.label)};
 }
 function mergePublishedItems(localItems){
  const merged=new Map(publishedItems.filter(item=>!hiddenPublishedIds.has(item.id)).map(item=>[item.id,item]));
  for(const item of ownedItems(localItems))if(!hiddenPublishedIds.has(item.id))merged.set(item.id,mergePublishedItemMedia(item,merged.get(item.id)));
  return sortItems([...merged.values()]);
 }
 async function publishedJson(path,timeoutMs=15000){
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{const response=await fetch(path,{cache:'no-store',signal:controller.signal});if(!response.ok)throw new Error('Published wardrobe unavailable');return await response.json()}finally{clearTimeout(timer)}
 }
 async function loadPublishedCloset(){
  let cache=null;
  try{cache=await dbReq('meta','get','published-closet-cache');const hidden=await dbReq('meta','get','published-closet-hidden');hiddenPublishedIds=new Set(Array.isArray(hidden?.itemIds)?hidden.itemIds:[])}catch(error){console.warn('Published wardrobe cache unavailable')}
  try{
   const manifest=await publishedJson('./published-closet.json');
   const validRevision=value=>/^\d{4}-[a-f0-9]{16}$/.test(value||'');
   const parts=manifest.schemaVersion===1?[{path:manifest.dataFile,revision:manifest.revision}]:manifest.schemaVersion===2?manifest.dataFiles:null;
   if(!validRevision(manifest.revision)||!Array.isArray(parts)||!parts.length||parts.length>16||parts.some(part=>!/^\.\/data\/wardrobe-[a-f0-9]{16}\.json$/.test(part?.path||'')||!validRevision(part.revision))||new Set(parts.map(part=>part.path)).size!==parts.length)throw new Error('Invalid published wardrobe manifest');
   let payload=cache?.formatVersion===2&&cache.revision===manifest.revision?cache:null;
   if(!payload){
    const chunks=await Promise.all(parts.map(async part=>{const chunk=await publishedJson(part.path,45000);if(chunk.revision!==part.revision||!Array.isArray(chunk.items))throw new Error('Invalid wardrobe part');return chunk}));
    const combined=chunks.flatMap(chunk=>chunk.items);
    if(new Set(combined.map(item=>item.id)).size!==combined.length||combined.length!==manifest.itemCount)throw new Error('Invalid wardrobe count');
    payload={revision:manifest.revision,items:combined};
   }
   if(payload.revision!==manifest.revision||!Array.isArray(payload.items)||payload.items.length>500)throw new Error('Invalid published wardrobe collection');
   publishedItems=payload.items.map(normalizeItem).filter(Boolean);publishedStatus='live';
   if(cache?.formatVersion!==2||cache.revision!==manifest.revision){try{await dbReq('meta','put',{id:'published-closet-cache',formatVersion:2,revision:manifest.revision,items:publishedItems})}catch(error){console.warn('Published wardrobe could not be cached')}}
  }catch(error){
   if(Array.isArray(cache?.items)){publishedItems=cache.items.map(normalizeItem).filter(Boolean);publishedStatus='cached'}else{publishedItems=[];publishedStatus='unavailable'}
   console.warn('Published wardrobe refresh unavailable');
  }
  items=mergePublishedItems(items);
  renderPublishedStatus();
 }
 function renderPublishedStatus(){
  const element=$('#published-closet-status');if(!element)return;
  element.textContent=publishedStatus==='live'?`공개 옷장 ${publishedItems.length}개 · 폰과 PC에서 같은 옷을 자동으로 불러와요.`:publishedStatus==='cached'?'오프라인 · 이 기기에 저장된 공개 옷장을 보여드려요.':publishedStatus==='unavailable'?'공개 옷장을 불러오지 못했어요. 인터넷 연결 후 새로고침해 주세요.':'공개 옷장을 불러오는 중이에요…';
 }
 async function hidePublishedItem(itemId){
  hiddenPublishedIds.add(itemId);
  await dbReq('meta','put',{id:'published-closet-hidden',itemIds:[...hiddenPublishedIds]});
 }

 function renderEverything(){renderCloset();renderFeatured();renderLogs();renderRecommendations(true)}
 function registerActions(){
  document.addEventListener('error',event=>{if(event.target.matches?.('[data-curated-image]')){failedModelImages.add(event.target.dataset.curatedImage);renderRecommendations(false);return}if(event.target.matches?.('[data-reference-image]'))event.target.closest('.reference-photo')?.classList.add('unavailable');if(event.target.matches?.('[data-model-image]')){failedModelImages.add(event.target.dataset.modelImage);if(!$('#model-look-modal').hidden)closeModal('model-look-modal');renderRecommendations(false)}},true);
  document.addEventListener('click',event=>{
   const referenceKind=event.target.closest('[data-ref-edit-kind]');if(referenceKind){referenceEditKind=referenceKind.dataset.refEditKind;renderRecommendations(true);return}
   const referencePhoto=event.target.closest('[data-open-reference-edit]');if(referencePhoto){openReferenceEdit(referencePhoto.dataset.openReferenceEdit);return}
   const seasonTab=event.target.closest('[data-curated-season]');if(seasonTab){curatedSeason=seasonTab.dataset.curatedSeason;curatedGroup='all';renderRecommendations(true);return}
   const group=event.target.closest('[data-curated-group]');if(group){curatedGroup=group.dataset.curatedGroup;renderRecommendations(true);return}
   const room=event.target.closest('[data-room-category]');if(room){activeClosetFilter=room.dataset.roomCategory;$('#closet-search').value='';renderCloset();$('#closet-filters').scrollIntoView({behavior:'smooth',block:'start'});return}
   const curatedPhoto=event.target.closest('[data-open-curated]');if(curatedPhoto){openCuratedLook(curatedPhoto.dataset.openCurated);return}
   const mode=event.target.closest('[data-recommendation-mode]');if(mode){recommendationMode=['reference','curated','more','model','all-looks','photo-fitting'].includes(mode.dataset.recommendationMode)?mode.dataset.recommendationMode:'reference';renderRecommendations(true);return}
   const model=event.target.closest('[data-open-model]');if(model){openModelLook(model.dataset.openModel);return}
   const nextRef=event.target.closest('[data-next-reference]');if(nextRef){const rec=recommendations[Number(nextRef.dataset.nextReference)];if(rec?.referenceMatches?.length){const key=rec.items.map(i=>i.id).join('|');if(referenceIndexes.size>64)referenceIndexes.clear();referenceIndexes.set(key,((referenceIndexes.get(key)||0)+1)%rec.referenceMatches.length);nextRef.closest('.reference-match').outerHTML=referencePanel(rec);$(`[data-next-reference="${rec.number-1}"]`)?.focus()}return}
   const route=event.target.closest('[data-route]');if(route){navigate(route.dataset.route);return}
   const filter=event.target.closest('[data-filter]');if(filter){if(filter.dataset.filterScope==='home-filters')activeHomeFilter=filter.dataset.filter;else activeClosetFilter=filter.dataset.filter;renderCloset();document.getElementById(filter.dataset.filterScope)?.querySelector(`[data-filter="${filter.dataset.filter}"]`)?.focus();return}
   const viewItem=event.target.closest('[data-view-item]');if(viewItem){openItemDetail(viewItem.dataset.viewItem,Number(viewItem.dataset.viewPhoto||0));return}
   const photo=event.target.closest('[data-item-photo]');if(photo){changeItemPhoto(Number(photo.dataset.itemPhoto));return}
   const removePhoto=event.target.closest('[data-remove-item-photo]');if(removePhoto){const index=Number(removePhoto.dataset.removeItemPhoto);tempItemAdditionalImages.splice(index,1);tempItemPhotoLabels.splice(index+1,1);renderAdditionalPhotos();return}
   const edit=event.target.closest('[data-edit-item]');if(edit){openItemModal(edit.dataset.editItem);return}
   if(event.target.closest('[data-add-item]')){openItemModal();return}
   if(event.target.closest('[data-add-log]')){openLogModal();return}
   const save=event.target.closest('[data-save-outfit]');if(save){const rec=recommendations[Number(save.dataset.saveOutfit)];if(rec){openLogModal(rec.items.map(i=>i.id));$('#log-note').value=`${rec.title} · ${rec.explain}`;}return}
   const close=event.target.closest('[data-close]');if(close){closeModal(close.dataset.close);return}
   const del=event.target.closest('[data-delete-log]');if(del){deleteLog(del.dataset.deleteLog);return}
   if(event.target.matches('.overlay'))closeModal(event.target.id);
   const viewLog=event.target.closest('[data-view-log]');if(viewLog){navigate('diary');return}
  });
  window.addEventListener('keydown',event=>{if(event.key==='Escape')$$('.overlay:not([hidden])').forEach(el=>closeModal(el.id))});
  window.addEventListener('keydown',event=>{if($('#item-detail-modal').hidden)return;if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();changeItemPhoto(detailPhotoIndex+(event.key==='ArrowRight'?1:-1))}});
  $('#item-photo-prev').addEventListener('click',()=>changeItemPhoto(detailPhotoIndex-1));
  $('#item-photo-next').addEventListener('click',()=>changeItemPhoto(detailPhotoIndex+1));
  $('#item-detail-edit').addEventListener('click',()=>{closeModal('item-detail-modal');openItemModal(detailItemId)});
  $('#item-additional-trigger').addEventListener('click',()=>$('#item-additional-photos').click());
  $('#item-additional-photos').addEventListener('change',async event=>{
   const files=[...event.target.files||[]];event.target.value='';if(!files.length)return;
   if(tempItemAdditionalImages.length+files.length>8){toast('뒷면·상세 사진은 최대 8장까지 추가할 수 있어요.');return}
   const submit=$('#item-form [type="submit"]');submit.disabled=true;$('#item-photos-status').textContent='사진을 준비하고 있어요…';
   try{const photos=[];for(const file of files)photos.push(await imageFromFile(file));tempItemAdditionalImages.push(...photos);renderAdditionalPhotos();$('#item-photos-status').textContent='사진을 추가했어요. 저장하면 반영됩니다.'}catch(error){$('#item-photos-status').textContent=error.message;toast(error.message)}finally{submit.disabled=false}
  });
  window.addEventListener('hashchange',()=>showRoute(location.hash.slice(1)||'home'));
  $('#mobile-toggle').addEventListener('click',()=>{const menu=$('#mobile-nav');menu.hidden=!menu.hidden;$('#mobile-toggle').setAttribute('aria-expanded',String(!menu.hidden))});
  $('#feature-next').addEventListener('click',()=>{activeFeature=(activeFeature+1)%Math.max(1,makeRecommendations().length);renderFeatured()});
  $('#feature-prev').addEventListener('click',()=>{activeFeature=(activeFeature+Math.max(1,makeRecommendations().length)-1)%Math.max(1,makeRecommendations().length);renderFeatured()});
  $('#feature-like').addEventListener('click',()=>{const saved=JSON.parse(localStorage.getItem('myfit-favourites')||'[]');const next=saved.includes(activeFeature)?saved.filter(n=>n!==activeFeature):[...saved,activeFeature];localStorage.setItem('myfit-favourites',JSON.stringify(next));renderFeatured();toast(next.includes(activeFeature)?'스타일을 관심 목록에 저장했어요.':'관심 목록에서 제거했어요.')});
  $('#feature-use').addEventListener('click',()=>navigate('stylist'));
  $('#hero-recommend').addEventListener('click',toStylist);
  $('#home-add-item').addEventListener('click',()=>openItemModal());
  $('#closet-add').addEventListener('click',()=>openItemModal());
  $('#diary-add').addEventListener('click',()=>openLogModal());
  $('#open-about').addEventListener('click',()=>openModal('about-modal'));
  $('#closet-search').addEventListener('input',renderCloset);
  $('#diary-sort').addEventListener('change',renderArchive);
  $('#item-form').addEventListener('submit',saveItem);
  $('#log-form').addEventListener('submit',saveLog);
  $('#item-photo').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{tempItemImage=await imageFromFile(file);$('#item-preview').innerHTML=`<img src="${tempItemImage}" alt="선택한 의류 사진 미리보기" /><span style="position:absolute;bottom:5px;background:#fff9;padding:3px 9px;font-size:11px">사진 변경하기 ↗</span>`}catch(e){toast(e.message)}});
  $('#log-photo').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{tempLogImage=await imageFromFile(file);$('#log-photo-preview').innerHTML=`<img src="${tempLogImage}" alt="착장 사진 미리보기" /><small>클릭해서 사진 변경</small>`}catch(e){toast(e.message)}});
  $('#log-item-choices').addEventListener('change',event=>{const label=event.target.closest('label');if(label){label.classList.toggle('selected',event.target.checked);updateLogCount()}});
  $('#log-filters').addEventListener('click',event=>{const b=event.target.closest('[data-log-filter]');if(!b)return;activeLogFilter=b.dataset.logFilter;applyLogFilter();$('#log-filters').querySelector(`[data-log-filter="${activeLogFilter}"]`)?.focus()});
  $('#generate-looks').addEventListener('click',()=>{renderRecommendations(true);toast(`내 옷에서 ${recommendations.length}가지 조합을 골랐어요.`);});
  $('#weather-refresh').addEventListener('click',refreshWeather);
  $('#header-weather').addEventListener('click',()=>{recommendationMode='model';navigate('stylist');refreshWeather()});
  $('#hero-weather').addEventListener('click',()=>{recommendationMode='model';navigate('stylist');refreshWeather()});
  $('#stylist-purpose').addEventListener('change',()=>renderRecommendations(true));
  $('#stylist-destination').addEventListener('change',()=>renderRecommendations(true));
  for(const [name,c] of Object.entries(savedPlaces())){cityCoords[name]=c;const o=document.createElement('option');o.value=name;o.textContent=name;$('#city').appendChild(o)}
  $('#city-search').addEventListener('input',e=>{clearTimeout(citySearchTimer);citySearchTimer=setTimeout(()=>searchPlaces(e.target.value),350)});
  $('#city-search').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(citySearchTimer);searchPlaces(e.target.value)}});
  $('#city-results').addEventListener('click',e=>{const b=e.target.closest('[data-place]');if(!b)return;const p=$('#city-results')._places[+b.dataset.place];if(p)choosePlace(p.name,[p.lat,p.lon])});
  $('#city-locate').addEventListener('click',locateMe);
  for(const [key,elId] of [['recent','toggle-recent'],['unworn','toggle-unworn']]){const el=$('#'+elId);el.checked=Boolean(wearPrefs[key]);el.addEventListener('change',()=>{wearPrefs[key]=el.checked;try{localStorage.setItem(WEAR_PREFS_KEY,JSON.stringify(wearPrefs))}catch(e){}renderRecommendations(true);renderFeatured();toast(el.checked?'추천에 반영했어요.':'추천 조건을 해제했어요.')})}
  $('#city').addEventListener('change',()=>{weather=null;$('#weather-source').textContent='다시 조회 필요';$('#weather-main').textContent='새 지역의 날씨를 조회해주세요.';$('#weather-header-label').textContent=`${$('#city').value} · 날씨 조회`;$('#hero-weather-label').textContent=`${$('#city').value} · 날씨 조회`;$('#weather-sub').textContent='기존 날씨는 추천에 사용하지 않습니다.';renderRecommendations(true)});
  $$('#mood-options input').forEach(el=>el.addEventListener('change',()=>renderRecommendations(true)));
  $('#export-data').addEventListener('click',exportBackup);
  {const share=document.createElement('button');share.id='share-data';share.type='button';share.textContent='↗ 백업 공유 (Drive·카톡 등)';$('#export-data').after(share);share.addEventListener('click',shareBackup)}
  $('#item-auto').addEventListener('click',autoAnalyzeItem);
  const importButton=document.createElement('button');importButton.id='import-data';importButton.type='button';importButton.textContent='↥ 백업 불러오기';const importInput=document.createElement('input');importInput.type='file';importInput.accept='.json,application/json';importInput.hidden=true;$('#export-data').before(importButton,importInput);importButton.addEventListener('click',()=>importInput.click());importInput.addEventListener('change',e=>{importBackup(e.target.files?.[0]);e.target.value=''});
 }
 async function init(){registerActions();const referencesReady=Promise.all([loadStyleReferences(),loadModelLooks(),loadCuratedLooks(),loadReferenceEdit()]);await loadData();await loadPublishedCloset();await referencesReady;roomEditor=window.MyFitRoom?.mount({getItems:()=>ownedItems(items),image:itemImage,variants:item=>modelEngine?.variants(item)||[item],photos:itemPhotos,notify:toast,closeModal});
  allLooksView=window.MyFitAllLooksView?.mount($('#all-looks'),{
   getItems:()=>ownedItems(items),outerLength,variants:item=>modelEngine?.variants(item)||[item],
   image:lookImage,name:lookName,photoIndex:item=>Math.max(0,itemPhotos(item).findIndex(p=>p.src===lookImage(item))),escape:S,notify:toast,
  });
  if(modelEngine)photoFitting=window.MyFitPhotoFitting?.mount($('#photo-fitting'),{
   getItems:()=>ownedItems(items),variants:item=>modelEngine?.variants(item)||[item],
   identity:modelEngine.identity,image:lookImage,name:lookName,escape:S,announce:toast,
   existingPhoto:pieces=>{
    const wear=pieces.filter(item=>item.cat!=='fragrance');
    const rowFits=row=>row.image&&!failedModelImages.has(row.id)&&row.pieces.length===wear.length&&row.pieces.every(p=>wear.some(item=>item.id===p.id&&(item.lookView||'')===(p.viewLabel||'')));
    const owned=ownedItems(items);
    for(const row of curatedLibrary.filter(row=>!curatedEngine.isFlat(row)&&rowFits(row))){
     const match=curatedEngine.resolve(row,owned,modelEngine);if(match?.image)return match.image;
    }
    for(const row of referenceEditLibrary.filter(rowFits)){
     const match=referenceEditEngine.resolve(row,owned,modelEngine,curatedEngine);if(match?.image)return match.image;
    }
    return '';
   },
  });
  if(allLooksView&&new URLSearchParams(location.search).get('looks')==='all')recommendationMode='all-looks';
  if(photoFitting&&new URLSearchParams(location.search).get('looks')==='fitting')recommendationMode='photo-fitting';
  renderEverything();showRoute(location.hash.slice(1)||'home');
  const deepItem=new URLSearchParams(location.search).get('item');if(deepItem&&itemById(deepItem))openItemDetail(deepItem);}   // 3D 쇼룸 '옷장에서 보기' → 해당 옷 상세
 init().catch(error=>{console.error(error);toast('화면을 준비하는 중 문제가 발생했어요. 페이지를 다시 열어주세요.')});
})();

'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ACT={everyday:'school run / errands',brunch:'brunch / weekend',work:'polished daytime',evening:'dinner / concert',dressy:'dressy celebration',walks:'walking / fresh air',utility:'hikes / yard work',rehearsal:'rehearsal / indoor A/C',lounge:'home / lounge',pool:'pool / beach',any:'all activities'};
const ROLE={top:'Top',bottom:'Bottom',dress:'One-piece',layer:'Layer',carry:'Carry layer',shoes:'Shoes',bag:'Bag',scarf:'Scarf',hat:'Hat',sunglasses:'Sunglasses',swim:'Choose a suit',cover:'Cover-up'};
const PRESETS={school:{temp:50,sky:'dry',wind:'calm',activity:'everyday'},rain:{temp:54,sky:'rain',wind:'calm',activity:'everyday'},dinner:{temp:58,sky:'dry',wind:'calm',activity:'evening'},yard:{temp:60,sky:'dry',wind:'breezy',activity:'utility'},summer:{temp:85,sky:'dry',wind:'calm',activity:'rehearsal'}};
let DATA=null,ITEMS=new Map(),cryptoKey=null,epoch=0,view='outfits',gapFilter='all',anchor=null,lastLook=null,toastTimer;
let state={temp:58,sky:'dry',wind:'calm',activity:'everyday',cold:false,pants:true,unit:'F',wedding:false};
let weatherRevision=0,weatherTicket=0,weatherMode='manual',cityWeather=null,weatherMessage='';
const SACRAMENTO_WEATHER='https://api.open-meteo.com/v1/forecast?latitude=38.5816&longitude=-121.4944&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FLos_Angeles&forecast_days=1';
let saved=new Set();try{saved=new Set(JSON.parse(localStorage.getItem('closet-edit-saved')||'[]'));}catch{}
const photoCache=new Map(), objectUrls=new Set();
const decode64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-t.length%4)%4)),c=>c.charCodeAt(0));
async function decryptFile(path,key=cryptoKey){const r=await fetch(path,{cache:'no-cache'});if(!r.ok)throw Error('File unavailable');const b=new Uint8Array(await r.arrayBuffer());return crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12));}
async function unlock(code){
  $('#unlockStatus').textContent='Opening your closet…';
  try{
    const raw=decode64(code.trim());if(raw.length!==32)throw Error('Invalid link');
    const key=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']);
    const buffer=await decryptFile('wardrobe.bin',key);const d=JSON.parse(new TextDecoder().decode(buffer));
    if(!Array.isArray(d.items)||!Array.isArray(d.looks)||!Array.isArray(d.gaps))throw Error('Invalid guide');
    cryptoKey=key;DATA=d;ITEMS=new Map(d.items.map(i=>[i.id,i]));epoch++;
    $('#unlockCode').value='';$('#locked').hidden=true;$('#app').hidden=false;
    $('#ownerLabel').textContent=d.title;$('#sourceFreshness').textContent=`${d.items.length} owned pieces · inventory snapshot ${d.updated}`;
    $('#inventoryLink').href=d.inventoryUrl;$('#gapSheetLink').href=d.gapsSheetUrl;
    $('#footerFreshness').textContent=`Closet snapshot · ${d.updated}`;
    $('#closetCategory').innerHTML='<option value="all">All categories</option>'+[...new Set(d.items.map(i=>i.category))].sort().map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
    saved=new Set([...saved].filter(id=>d.looks.some(l=>l.id===id)));renderHero();renderAll();loadSacramentoWeather();
  }catch{
    $('#unlockStatus').textContent='That link or code couldn’t unlock the closet. Please open the private link saved in your inventory, or try again.';
    lock();
    $('#unlockStatus').textContent='That link or code couldn’t unlock the closet. Please open the private link saved in your inventory, or try again.';
  }
}
function lock(){
  epoch++;weatherTicket++;weatherMode='manual';cityWeather=null;if($('#detailDialog').open)$('#detailDialog').close();cryptoKey=null;DATA=null;ITEMS.clear();
  for(const u of objectUrls)URL.revokeObjectURL(u);objectUrls.clear();photoCache.clear();
  for(const id of ['heroBoard','lookGrid','closetGrid','gapGrid','savedGrid','detailContent'])$('#'+id).replaceChildren();
  $('#ownerLabel').textContent='YOUR PERSONAL EDIT';$('#inventoryLink').removeAttribute('href');$('#gapSheetLink').removeAttribute('href');$('#sourceFreshness').textContent='From your closet inventory';$('#footerFreshness').textContent='';$('#app').hidden=true;$('#locked').hidden=false;$('#unlockStatus').textContent='Your closet is locked. Reopen your personal link to step inside.';
  try{history.replaceState(null,'',location.pathname+location.search);}catch{}
  window.scrollTo(0,0);
}
async function photoUrl(id){
  if(photoCache.has(id))return photoCache.get(id);
  const item=ITEMS.get(id);if(!item?.photo)return null;const version=epoch,key=cryptoKey;
  const promise=decryptFile(item.photo,key).then(bytes=>{if(version!==epoch)throw Error('Locked');const u=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));objectUrls.add(u);return u;});
  photoCache.set(id,promise);return promise;
}
const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);loadPhoto(e.target);}},{rootMargin:'250px'});
async function loadPhoto(img){
  const version=epoch;
  try{const u=await photoUrl(img.dataset.photo);if(!u||version!==epoch||!img.isConnected)return;img.src=u;await img.decode();if(version!==epoch)return;img.classList.remove('loading');img.classList.add('loaded');}
  catch{if(img.isConnected&&version===epoch){img.classList.remove('loading');img.alt='Photo temporarily unavailable';}}
}
function hydrate(root=document){root.querySelectorAll('img[data-photo]:not([src])').forEach(img=>observer.observe(img));}
function picture(id,label=''){
  const item=ITEMS.get(id);if(!item)return '';
  if(!item.photo)return `<div class="missing-photo" role="img" aria-label="Photo needed: ${esc(item.name)}"><span>⊞</span><small>Photo needed</small></div>`;
  return `<img class="photo loading" data-photo="${id}" alt="${esc(label||item.name)}" decoding="async">`;
}
function board(look,interactive=true){
  const pieces=Object.entries(look.items).filter(([role])=>!['sunglasses','scarf','hat'].includes(role)).slice(0,6);
  const tag=interactive?'button':'div';
  return `<${tag} class="look-board" data-count="${pieces.length}" ${interactive?`data-look="${look.id}" aria-label="Explore ${esc(look.name)}"`:''}>${pieces.map(([role,id])=>`<span class="piece-tile">${picture(id)}<small>${ROLE[role]||role}</small></span>`).join('')}</${tag}>`;
}
function renderHero(){
  const l=DATA.looks[0];const roles=['top','bottom','shoes'];
  $('#heroBoard').innerHTML=roles.map(role=>`<div class="hero-piece">${picture(l.items[role])}<span>${role==='top'?'your familiar favorite':role==='bottom'?'your new everyday pair':'the easy finish'}</span></div>`).join('')+'<div class="hero-seal">100%<em>your closet</em><b>✳</b></div>';hydrate($('#heroBoard'));
}
const temperature=t=>state.unit==='F'?`${Math.round(t)}°F`:`${Math.round((t-32)*5/9)}°C`;
const range=l=>`${temperature(l.min).replace(/[FC]/,'')}–${temperature(l.max)}`;
function isPants(look){const item=ITEMS.get(look.items.bottom);return item&&['Pants','Jeans','Shorts'].includes(item.category);}
function matches(){
  const t=state.temp-(state.cold?5:0);const w={calm:0,breezy:1,windy:2}[state.wind];
  return DATA.looks.filter(l=>{
    if(anchor&&!Object.values(l.items).includes(anchor))return false;
    if(state.activity!=='any'&&!l.activities.includes(state.activity))return false;
    if(state.wedding&&l.weddingAllowed===false)return false;
    const indoors=state.activity==='lounge';
    if(!indoors&&(t<l.min||t>l.max||!l.weather.includes(state.sky)))return false;
    if(!indoors&&w>l.wind)return false;
    return Object.values(l.items).every(id=>ITEMS.has(id));
  }).map(l=>({l,score:(state.pants&&isPants(l)?35:0)-Math.abs((l.min+l.max)/2-t)+(saved.has(l.id)?1:0)})).sort((a,b)=>b.score-a.score).map(x=>x.l);
}
function syncFilters(){
  $('#temperature').value=state.unit==='F'?Math.round(state.temp):Math.round((state.temp-32)*5/9);
  $('#temperature').min=state.unit==='F'?25:-4;$('#temperature').max=state.unit==='F'?100:38;
  $('#temperature').setAttribute('aria-label',`Feels-like temperature in ${state.unit==='F'?'Fahrenheit':'Celsius'}`);
  $('#tempUnit').textContent='°'+state.unit;$('#unit').textContent=state.unit==='F'?'°C':'°F';$('#unit').setAttribute('aria-label',`Switch to ${state.unit==='F'?'Celsius':'Fahrenheit'}`);
  $('#temperatureRange').value=state.temp;$('#temperatureRange').setAttribute('aria-valuetext',temperature(state.temp));
  $('#rangeCold').textContent=temperature(25)+' · winter';$('#rangeWarm').textContent=temperature(100)+' · summer';
  $$('[data-sky]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sky===state.sky)));
  $$('[data-wind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wind===state.wind)));
  $('#activity').value=state.activity;$('#runCold').checked=state.cold;$('#pantsFirst').checked=state.pants;
  $$('.saved-number').forEach(n=>n.textContent=saved.size);
}
function card(l){
  return `<article class="look-card"><button class="heart" data-save="${l.id}" aria-label="${saved.has(l.id)?'Unsave':'Save'} ${esc(l.name)}" aria-pressed="${saved.has(l.id)}">${saved.has(l.id)?'♥':'♡'}</button>${board(l)}<p class="look-kicker">${esc(ACT[l.activities[0]])}<span class="temperature-label">${esc(range(l))}</span></p><button class="look-title" data-look="${l.id}">${esc(l.name)}</button><p class="look-desc">${esc(l.why)}</p><button class="quiet-button" data-look="${l.id}">See the pieces & styling notes ↗</button></article>`;
}
function renderOutfits(){
  if(!DATA)return;syncFilters();const list=matches();
  $('#forecastSummary').innerHTML=`${state.sky==='rain'?'☂':state.sky==='drizzle'?'☁':state.temp<43?'❄':'☀'} &nbsp;${esc(temperature(state.temp))} · ${esc(state.sky==='dry'?'dry skies':state.sky==='drizzle'?'light drizzle':'rainy skies')} · ${esc(state.wind)} wind · ${esc(state.wedding?'wedding guest':ACT[state.activity])}${state.cold?' · leaning warmer':''}${state.sky!=='dry'&&state.activity!=='lounge'?'<span class="rain-note">Rain-oriented pieces are owned; your raincoat’s fully waterproof construction is not yet verified. See the raincoat gap note.</span>':''}${state.activity==='lounge'?'<span class="rain-note">Indoor looks: use room temperature for comfort; the outdoor forecast is secondary.</span>':''}`;
  $('#showResults').textContent=`See ${list.length} ${list.length===1?'look':'looks'} ↓`;
  $('#lookCount').textContent=`${list.length} ${list.length===1?'look':'looks'} from your actual closet${state.pants?' · pants-first order':''}`;
  $('#lookGrid').innerHTML=list.map(card).join('');$('#noLooks').hidden=!!list.length;$('#surprise').disabled=!list.length;
  $('#noLooksText').textContent=anchor?'No curated look with this piece matches these conditions yet. Clear the piece filter or broaden the activity; the guide won’t invent a substitute.':state.sky!=='dry'&&state.wind==='windy'?'There isn’t a verified windy-and-wet combination in this edit. See the raincoat check note, or change the conditions to explore other looks.':'No exact combination for these filters yet. Broaden the activity or adjust the temperature to explore more of your closet. The gaps view explains where an existing layer may need a trial.';
  $('#anchorNote').hidden=!anchor;$('#anchorText').textContent=anchor?`Outfits using: ${ITEMS.get(anchor)?.name||'your selected piece'}`:'';
  hydrate($('#lookGrid'));
}
function renderCloset(){
  if(!DATA)return;const q=$('#closetSearch').value.toLowerCase().trim(),cat=$('#closetCategory').value,rot=$('#closetRotation').value;
  const list=DATA.items.filter(i=>{
    if(cat!=='all'&&i.category!==cat)return false;
    if(q&&!`${i.name} ${i.brand} ${i.color}`.toLowerCase().includes(q))return false;
    if(rot==='active'&&i.status!=='In rotation')return false;
    if(rot==='utility'&&!i.status.includes('Utility'))return false;
    if(rot==='inactive'&&i.status!=='Do not prioritize')return false;
    return true;
  });
  $('#closetCount').textContent=`${list.length} ${list.length===1?'piece':'pieces'} · ${DATA.items.filter(i=>!i.photo).length} kept pieces still need a photo`;
  $('#closetGrid').innerHTML=list.map(i=>`<article class="closet-card"><button class="closet-photo" data-item="${i.id}" aria-label="View ${esc(i.name)}">${picture(i.id)}</button><h3><button data-item="${i.id}">${esc(i.name)}</button></h3><p>${esc(i.brand)} · ${esc(i.category)}</p><span class="status-pill ${i.status!=='In rotation'?'muted':''}">${esc(i.status==='Do not prioritize'?'Owned · out of rotation':i.status.includes('Utility')?'Outdoor / utility':i.role==='Sleepwear'?'In rotation · sleep only':'In rotation')}</span></article>`).join('');hydrate($('#closetGrid'));
}
function renderGaps(){
  if(!DATA)return;$$('[data-gap-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gapFilter===gapFilter)));
  const list=DATA.gaps.filter(g=>gapFilter==='covered'?g.kind==='Already covered':gapFilter==='consider'?g.kind!=='Already covered'&&g.kind!=='Photo update':true);
  $('#gapGrid').innerHTML=list.map(g=>`<article class="gap-card ${g.kind==='Already covered'?'covered':''}" id="gap-${g.id}"><p class="gap-kind">${esc(g.kind)}</p><h3>${esc(g.name)}</h3><p>${esc(g.why)}</p><div class="owned-strip" aria-label="What you already own">${g.owned.map(id=>`<button data-item="${id}" aria-label="View owned item: ${esc(ITEMS.get(id)?.name)}">${picture(id)}</button>`).join('')}</div><div class="gap-next"><b>${g.buy?'If you choose to add something':'The next useful step'}</b><p>${esc(g.suggestion)}</p></div><div class="gap-meta"><span>${esc(g.status)}</span>${g.link?`<a href="${esc(g.link)}" target="_blank" rel="noopener noreferrer">${esc(g.linkLabel)} ↗</a>`:''}</div></article>`).join('');hydrate($('#gapGrid'));
}
function renderSaved(){if(!DATA)return;const list=DATA.looks.filter(l=>saved.has(l.id));$('#savedGrid').innerHTML=list.map(card).join('');$('#savedEmpty').hidden=!!list.length;hydrate($('#savedGrid'));}
function renderAll(){renderOutfits();renderCloset();renderGaps();renderSaved();}
function changeView(tab,scroll=true){
  view=tab;for(const t of ['outfits','closet','gaps','saved'])$('#'+t+'Panel').hidden=t!==tab;
  $$('nav [data-tab]').forEach(b=>{if(b.dataset.tab===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  $('#hero').hidden=tab!=='outfits';if(tab==='outfits')renderOutfits();else if(tab==='closet')renderCloset();else if(tab==='gaps')renderGaps();else renderSaved();
  if(scroll)$('#workspace').scrollIntoView({behavior:'smooth'});
}
function setFilters(patch){
  if(['temp','sky','wind'].some(k=>Object.hasOwn(patch,k))){weatherRevision++;weatherMode='manual';weatherMessage='Your conditions are set manually. Use Sacramento to return to the current local forecast.';}
  state={...state,...patch};$$('[data-preset]').forEach(b=>b.classList.remove('active'));renderOutfits();renderCityWeather();
}
function normalizeCityWeather(raw){
  const c=raw.current;
  if(!c||!Number.isFinite(c.temperature_2m)||!Number.isFinite(c.apparent_temperature)||!Number.isFinite(c.wind_speed_10m)||!Number.isFinite(c.weather_code)||!Number.isFinite(c.precipitation))throw Error('Incomplete weather');
  const code=c.weather_code,snow=[71,73,75,77,85,86].includes(code);
  let sky=[51,53,55,56,57].includes(code)?'drizzle':[61,63,65,66,67,80,81,82,95,96,99].includes(code)||snow?'rain':'dry';
  if(sky==='dry'&&c.precipitation>0)sky=c.precipitation<.5?'drizzle':'rain';
  const wind=c.wind_speed_10m>=15?'windy':c.wind_speed_10m>=7?'breezy':'calm';
  const condition=snow?'Snow reported':sky==='rain'?'Rain':sky==='drizzle'?'Drizzle':[45,48].includes(code)?'Fog':[1,2,3].includes(code)?'Cloudy':'Clear';
  let observed='';
  if(typeof c.time==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(c.time)&&Number.isFinite(raw.utc_offset_seconds)){
    const stamp=new Date(Date.parse(c.time+'Z')-raw.utc_offset_seconds*1000);
    if(Number.isFinite(stamp.getTime()))observed=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(stamp);
  }
  return {temp:Math.max(25,Math.min(100,Math.round(c.apparent_temperature))),feels:c.apparent_temperature,actual:c.temperature_2m,sky,wind,windMph:c.wind_speed_10m,condition,snow,observed,icon:snow?'❄':sky==='rain'?'☂':sky==='drizzle'?'☁':code!==0?'☁':c.is_day===0?'☾':'☀'};
}
function renderCityWeather(){
  const loading=weatherMode==='loading',live=weatherMode==='live';
  $('#sacramentoWeather').disabled=loading;$('#sacramentoWeather').textContent=loading?'Updating…':live?'Refresh ↻':'Use Sacramento ↻';
  $('#cityWeatherIcon').textContent=cityWeather?.icon||'☁';
  $('#cityWeatherTitle').textContent=loading?'Loading Sacramento weather…':live?`Sacramento, CA · feels like ${temperature(cityWeather.feels)}`:'Sacramento default · manual conditions';
  $('#cityWeatherDetail').textContent=live?`${cityWeather.condition} · ${Math.round(cityWeather.windMph)} mph wind${cityWeather.observed?' · '+cityWeather.observed:''}${cityWeather.snow?' · Wet-weather filter selected; snow-specific protection is not verified.':''}${cityWeather.feels<25||cityWeather.feels>100?' · Guide temperature limited to its 25–100°F range.':''}`:loading?'Using current local feels-like temperature, rain and wind.':weatherMessage||'Adjust the filters or load the current Sacramento forecast.';
}
async function loadSacramentoWeather(){
  if(!DATA)return;const ticket=++weatherTicket,revision=weatherRevision,generation=epoch;
  weatherMode='loading';renderCityWeather();const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
    const r=await fetch(SACRAMENTO_WEATHER,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache'});if(!r.ok)throw Error('Weather unavailable');
    const weather=normalizeCityWeather(await r.json());if(!DATA||generation!==epoch||ticket!==weatherTicket)return;
    cityWeather=weather;
    if(revision!==weatherRevision){weatherMode='manual';renderCityWeather();return;}
    state={...state,temp:weather.temp,sky:weather.sky,wind:weather.wind};weatherMode='live';weatherMessage='';
    $$('[data-preset]').forEach(b=>b.classList.remove('active'));renderOutfits();renderCityWeather();
  }catch{
    if(DATA&&generation===epoch&&ticket===weatherTicket){weatherMode='manual';weatherMessage='Sacramento weather couldn’t load. Your current filters were kept—adjust them manually or tap Use Sacramento to retry.';renderCityWeather();}
  }finally{clearTimeout(timer);}
}
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2400);}
function toggleSave(id){
  if(saved.has(id)){saved.delete(id);toast('Removed from your saved edit.');}else{saved.add(id);toast('A little keeper. Saved for another day.');}
  try{localStorage.setItem('closet-edit-saved',JSON.stringify([...saved]));}catch{}
  syncFilters();renderOutfits();renderSaved();const b=$('#modalSave');if(b)b.textContent=saved.has(id)?'♥ Saved to my edit':'♡ Save this look';
}
function showDialog(){if(!$('#detailDialog').open)$('#detailDialog').showModal();$('#detailDialog').scrollTop=0;document.body.classList.add('modal-open');hydrate($('#detailContent'));}
function closeDialog(){$('#detailDialog').close();}
function openLook(id){
  const l=DATA.looks.find(x=>x.id===id);if(!l)return;lastLook=id;
  const related=matches().filter(x=>x.id!==id&&Object.values(x.items).some(i=>Object.values(l.items).includes(i)));
  $('#detailContent').innerHTML=`<div class="detail-layout"><div class="detail-visual">${board(l,false)}<p class="visual-caption">Your actual pieces. A styling board, not a simulated try-on.</p></div><div class="detail-info"><p class="eyebrow">YOUR CLOSET / THE FULL LOOK</p><h2 id="detailTitle">${esc(l.name)}</h2><div class="detail-chips"><span>${esc(range(l))} · estimated</span><span>${esc(l.weather.join(' / '))}</span></div><p class="detail-why">${esc(l.why)}</p><ul class="detail-items">${Object.entries(l.items).map(([role,i])=>`<li><span>${ROLE[role]||role}</span><button data-item="${i}">${esc(ITEMS.get(i).name)}</button></li>`).join('')}</ul>${l.note?`<div class="detail-note">${esc(l.note)}</div>`:''}<div class="detail-actions"><button class="primary" id="modalSave" data-save="${l.id}">${saved.has(l.id)?'♥ Saved to my edit':'♡ Save this look'}</button><button class="outline-button" id="anotherLook" ${related.length?'':'disabled'}>Another way to wear it ↗</button></div>${l.gaps.length?`<div class="detail-gap-links">${l.gaps.map(id=>`<button data-gap="${id}">Related note: ${esc(DATA.gaps.find(g=>g.id===id)?.name||'wardrobe gap')} ↗</button>`).join('')}</div>`:''}</div></div>`;
  $('#anotherLook').addEventListener('click',()=>{if(related.length)openLook(related[Math.floor(Math.random()*related.length)].id);});showDialog();
}
function openItem(id){
  const i=ITEMS.get(id);if(!i)return;const lookIds=DATA.looks.filter(l=>Object.values(l.items).includes(id));
  const eligible=i.status==='In rotation'&&i.role!=='Sleepwear';
  $('#detailContent').innerHTML=`<div class="detail-layout"><div class="item-detail-image">${picture(id)}</div><div class="detail-info"><p class="eyebrow">A PIECE YOU ALREADY OWN</p><h2 id="detailTitle">${esc(i.name)}</h2><div class="detail-chips"><span>${esc(i.brand)}</span><span>${esc(i.category)}</span><span>${esc(i.status==='Do not prioritize'?'Owned · out of rotation':i.status)}</span></div><p class="item-detail-p">${esc(i.description)}</p><p class="detail-label">Color / material record</p><p class="item-detail-p">${esc(i.color)}</p><p class="detail-label">Your styling note</p><p class="item-detail-p">${esc(i.styling||i.occasion)}</p><p class="detail-label">Photo note</p><p class="item-detail-p">${esc(i.photo?i.photoNote:'This kept item currently has a product reference link, not a stored garment photo. A photo is needed for an accurate visual tile.')}</p><div class="detail-actions">${eligible||i.status.includes('Utility')?`<button class="primary" data-anchor="${id}">See ${lookIds.length} styled ${lookIds.length===1?'look':'looks'} with this ↗</button>`:''}${lastLook?`<button class="outline-button" data-back-look="${lastLook}">Back to the outfit</button>`:''}<a class="outline-button" href="${esc(DATA.inventoryUrl+(i.row?'#range=A'+i.row+':T'+i.row:''))}" target="_blank" rel="noopener noreferrer">Open inventory ↗</a></div><p class="lock-privacy">This is your actual inventory record. Being in rotation does not independently verify fabric, exact fit, or weather performance.</p></div></div>`;showDialog();
}
function openGap(id){if($('#detailDialog').open)closeDialog();gapFilter='all';changeView('gaps');setTimeout(()=>$('#gap-'+id)?.scrollIntoView({behavior:'smooth',block:'start'}),80);}

$('#unlockForm').addEventListener('submit',e=>{e.preventDefault();unlock($('#unlockCode').value);});
$('#lock').addEventListener('click',lock);
$$('nav [data-tab]').forEach(b=>b.addEventListener('click',()=>changeView(b.dataset.tab)));
$('#brandHome').addEventListener('click',e=>{e.preventDefault();changeView('outfits',false);window.scrollTo({top:0,behavior:'smooth'});});
$('#jumpFinder').addEventListener('click',()=>$('#workspace').scrollIntoView({behavior:'smooth'}));
$('#footerInventory').addEventListener('click',()=>{const a=document.createElement('a');a.href=DATA.inventoryUrl;a.target='_blank';a.rel='noopener noreferrer';a.click();});
$('#temperatureRange').addEventListener('input',e=>setFilters({temp:+e.target.value}));
$('#temperature').addEventListener('change',e=>{let t=+e.target.value;if(!Number.isFinite(t))return syncFilters();if(state.unit==='C')t=t*9/5+32;setFilters({temp:Math.round(Math.max(25,Math.min(100,t)))});});
$('#unit').addEventListener('click',()=>{state.unit=state.unit==='F'?'C':'F';renderAll();renderCityWeather();});
$$('[data-sky]').forEach(b=>b.addEventListener('click',()=>setFilters({sky:b.dataset.sky})));
$$('[data-wind]').forEach(b=>b.addEventListener('click',()=>setFilters({wind:b.dataset.wind})));
$('#activity').addEventListener('change',e=>setFilters({activity:e.target.value,wedding:false}));
$('#runCold').addEventListener('change',e=>setFilters({cold:e.target.checked}));$('#pantsFirst').addEventListener('change',e=>setFilters({pants:e.target.checked}));
$$('[data-preset]').forEach(b=>b.addEventListener('click',()=>{anchor=null;setFilters({...PRESETS[b.dataset.preset],cold:false,wedding:false});b.classList.add('active');$('#forecastStatus').textContent='A little starting point. Tweak anything to make it your day.';}));
$('#reset').addEventListener('click',()=>{anchor=null;setFilters({activity:'everyday',cold:false,pants:true,wedding:false});$('#forecastText').value='';$('#forecastStatus').textContent='A fresh Sacramento forecast. You can still override the weather or choose another activity.';loadSacramentoWeather();});
$('#sacramentoWeather').addEventListener('click',loadSacramentoWeather);
$('#clearAnchor').addEventListener('click',()=>{anchor=null;renderOutfits();});
$('#surprise').addEventListener('click',()=>{const a=matches();if(a.length)openLook(a[Math.floor(Math.random()*a.length)].id);});
$('#showGapsQuick').addEventListener('click',()=>changeView('gaps'));$('#emptyGaps').addEventListener('click',()=>changeView('gaps'));
$('#broadenActivity').addEventListener('click',()=>{anchor=null;setFilters({activity:'any',wedding:false});});$('#savedBrowse').addEventListener('click',()=>changeView('outfits'));
for(const id of ['closetSearch','closetCategory','closetRotation'])$('#'+id).addEventListener(id==='closetSearch'?'input':'change',renderCloset);
$$('[data-gap-filter]').forEach(b=>b.addEventListener('click',()=>{gapFilter=b.dataset.gapFilter;renderGaps();}));
document.addEventListener('click',e=>{
  if(!DATA)return;
  const t=e.target.closest('[data-save],[data-look],[data-item],[data-anchor],[data-back-look],[data-gap]');if(!t)return;
  if(t.dataset.save)toggleSave(t.dataset.save);
  else if(t.dataset.item)openItem(t.dataset.item);
  else if(t.dataset.look)openLook(t.dataset.look);
  else if(t.dataset.anchor){anchor=t.dataset.anchor;if($('#detailDialog').open)closeDialog();changeView('outfits');}
  else if(t.dataset.backLook)openLook(t.dataset.backLook);
  else if(t.dataset.gap)openGap(t.dataset.gap);
});
$('#closeDetail').addEventListener('click',closeDialog);$('#detailDialog').addEventListener('close',()=>document.body.classList.remove('modal-open'));
$('#detailDialog').addEventListener('click',e=>{if(e.target===$('#detailDialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();}});
$('#forecastForm').addEventListener('submit',e=>{
  e.preventDefault();const t=$('#forecastText').value.toLowerCase();let patch={},found=0,clamped=false;
  const n=t.match(/(-?\d{1,3}(?:\.\d+)?)\s*(?:°\s*)?(?:degrees?\s*)?(celsius|fahrenheit|c\b|f\b)?/);
  if(n){let f=+n[1];if(n[2]?.startsWith('c')||(!n[2]&&state.unit==='C'))f=f*9/5+32;patch.temp=Math.round(Math.min(100,Math.max(25,f)));found++;clamped=f<25||f>100;}
  else for(const [r,f] of [[/\b(freezing|wintry|frigid)\b/,32],[/\bcold\b/,40],[/\b(chilly|cool|crisp)\b/,52],[/\bmild\b/,62],[/\bwarm\b/,75],[/\bhot\b/,90]])if(r.test(t)){patch.temp=f;found++;break;}
  if(/\b(no rain|not raining|sunny|dry|clear)\b/.test(t)){patch.sky='dry';found++;}else if(/\b(drizzle|drizzly|misty|sprinkl\w*)\b/.test(t)){patch.sky='drizzle';found++;}else if(/\b(rain|rainy|raining|wet|showers|storm\w*)\b/.test(t)){patch.sky='rain';found++;}
  if(/\b(no wind|not windy|calm)\b/.test(t)){patch.wind='calm';found++;}else if(/\b(windy|gust\w*|strong wind)\b/.test(t)){patch.wind='windy';found++;}else if(/\b(breez\w*|coast\w*)\b/.test(t)){patch.wind='breezy';found++;}
  const activities=[[/\b(yard|garden\w*|hik\w*|utility)\b/,'utility'],[/\b(pool|beach|swim\w*)\b/,'pool'],[/\b(rehearsal|a\/?c|air.?condition\w*)\b/,'rehearsal'],[/\b(home|lounge|indoors)\b/,'lounge'],[/\b(wedding|dressy|formal|cocktail|celebration|party)\b/,'dressy'],[/\b(dinner|date|concert|night out|going out)\b/,'evening'],[/\b(work|office|meeting)\b/,'work'],[/\b(brunch|lunch|coffee|weekend)\b/,'brunch'],[/\b(walk\w*|outdoor\w*|fresh air)\b/,'walks'],[/\b(school|errands|everyday|pickup|drop.?off)\b/,'everyday']];
  for(const [r,a] of activities)if(r.test(t)){patch.activity=a;found++;break;}
  if(/\bwedding\b/.test(t)){patch.wedding=true;patch.activity='dressy';}
  if(!found){$('#forecastStatus').textContent='Try a temperature, weather or activity: “55, dry, school run” or “cool and breezy for yard work.”';return;}
  anchor=null;setFilters(patch);$('#forecastStatus').textContent=`Got it: ${temperature(state.temp)}, ${state.sky}, ${state.wind}, ${state.wedding?'wedding guest':ACT[state.activity]}.${clamped?' This guide covers 25–100°F; temperature was set to the nearest end.':''} Other controls stay as you last set them.`;
});
const fragment=new URLSearchParams(location.hash.slice(1));const initialCode=fragment.get('key');if(initialCode)unlock(initialCode);

window.addEventListener('hashchange',()=>{const code=new URLSearchParams(location.hash.slice(1)).get('key');if(code)unlock(code);});

$('#showResults').addEventListener('click',()=>document.querySelector('.results').scrollIntoView({behavior:'smooth'}));

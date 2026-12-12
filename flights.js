/* Qansha Flights: personal flight journal and foreground reminders.
   This client does not have a live flight-status feed or background push service. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const STORE='qansha_flights_v1', NOTIFIED='qansha_flight_reminders_v1', CHECKS='qansha_flight_checklist_v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const AIRPORTS={
 ALA:[43.3521,77.0405,'Алматы'],NQZ:[51.0222,71.4669,'Астана'],CIT:[42.3642,69.4789,'Шымкент'],TAS:[41.2579,69.2812,'Ташкент'],EVN:[40.1473,44.3959,'Ереван'],
 PEK:[40.0799,116.6031,'Пекин'],PKX:[39.5099,116.4109,'Пекин'],PVG:[31.1443,121.8083,'Шанхай'],HND:[35.5494,139.7798,'Токио'],NRT:[35.7647,140.3864,'Токио'],ICN:[37.4602,126.4407,'Сеул'],
 IST:[41.2753,28.7519,'Стамбул'],SAW:[40.8986,29.3092,'Стамбул'],CDG:[49.0097,2.5479,'Париж'],ORY:[48.7233,2.3794,'Париж'],FCO:[41.8003,12.2389,'Рим'],MXP:[45.6306,8.7281,'Милан'],
 ZRH:[47.4647,8.5492,'Цюрих'],GVA:[46.2381,6.1089,'Женева'],LHR:[51.4700,-.4543,'Лондон'],JFK:[40.6413,-73.7781,'Нью-Йорк'],EWR:[40.6895,-74.1745,'Ньюарк'],SFO:[37.6213,-122.3790,'Сан-Франциско'],
 LAX:[33.9416,-118.4085,'Лос-Анджелес'],DXB:[25.2532,55.3657,'Дубай'],DOH:[25.2731,51.6081,'Доха'],BKK:[13.6900,100.7501,'Бангкок'],SIN:[1.3644,103.9915,'Сингапур'],KUL:[2.7456,101.7072,'Куала-Лумпур'],
 HKG:[22.3080,113.9185,'Гонконг'],CAN:[23.3924,113.2988,'Гуанчжоу'],SYX:[18.3029,109.4123,'Санья'],AMS:[52.3105,4.7683,'Амстердам'],BER:[52.3667,13.5033,'Берлин'],PRG:[50.1008,14.2632,'Прага'],
 BCN:[41.2974,2.0833,'Барселона'],MAD:[40.4719,-3.5626,'Мадрид'],VIE:[48.1103,16.5697,'Вена'],TBS:[41.6692,44.9547,'Тбилиси'],GYD:[40.4675,50.0467,'Баку'],FRU:[42.8569,74.4776,'Бишкек'],BSZ:[42.8569,74.4776,'Бишкек'],DYU:[38.5433,68.825,'Душанбе'],KEF:[63.985,-22.6056,'Рейкьявик']
};
let flights=[], notified={}, activeEdit=null, toastTimer=null;
function notifyText(s){const el=$('toast');el.textContent=s;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),3800)}
function parseOffset(v){const s=String(v);if(!/^-?\d{1,4}$/.test(s))return NaN;const n=Number(s);return Number.isInteger(n)&&n>=-720&&n<=840?n:NaN}
function toInstant(local,offset){
 const text=String(local||'');
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text))return NaN;
 const d=Date.parse(text+':00Z'),off=parseOffset(offset);
 if(!Number.isFinite(d)||!Number.isFinite(off))return NaN;
 const check=new Date(d).toISOString().slice(0,16);
 if(check!==text)return NaN;
 return d-off*60000;
}
function cleanRecord(f){
 if(!f||typeof f!=='object')return null;
 const o={id:String(f.id||'').slice(0,65),number:String(f.number||'').trim().slice(0,20).toUpperCase(),
 airline:String(f.airline||'').trim().slice(0,70),from:String(f.from||'').trim().toUpperCase(),to:String(f.to||'').trim().toUpperCase(),
 depart:String(f.depart||''),arrive:String(f.arrive||''),departTz:String(f.departTz||''),arriveTz:String(f.arriveTz||''),
 checkinHours:Number(f.checkinHours),boardingMinutes:Number(f.boardingMinutes),terminal:String(f.terminal||'').slice(0,12),gate:String(f.gate||'').slice(0,10)};
 const a=toInstant(o.depart,o.departTz),b=toInstant(o.arrive,o.arriveTz);
 if(!/^[A-Z]{3}$/.test(o.from)||!/^[A-Z]{3}$/.test(o.to)||o.from===o.to||!/^[-A-Z0-9 ]{2,20}$/.test(o.number)||!Number.isFinite(a)||!Number.isFinite(b)||b<=a||b-a>72*3600000)return null;
 if(o.checkinHours<1||o.checkinHours>168||o.boardingMinutes<10||o.boardingMinutes>180)return null;
 o.departAt=a;o.arriveAt=b;
 if(!o.id)o.id='f-'+Math.random().toString(36).slice(2,13);
 return o;
}
function read(){
 try{const s=JSON.parse(localStorage.getItem(STORE)||'[]');flights=(Array.isArray(s)?s:[]).slice(0,300).map(cleanRecord).filter(Boolean)}catch{flights=[]}
 try{const n=JSON.parse(localStorage.getItem(NOTIFIED)||'{}');notified=n&&typeof n==='object'&&!Array.isArray(n)?n:{}}catch{notified={}}
 const cutoff=Date.now()-30*86400000;for(const key of Object.keys(notified)){if(!Number.isFinite(notified[key])||notified[key]<cutoff)delete notified[key]}
}
function save(){const records=flights.map(({departAt,arriveAt,...fields})=>fields);localStorage.setItem(STORE,JSON.stringify(records))}
function sortFlights(){flights.sort((a,b)=>a.departAt-b.departAt)}
function dateOnly(s){const d=s.slice(0,10);return new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'))}
const clock=s=>s.slice(11,16);
const span=ms=>{const min=Math.max(0,Math.floor(ms/60000));return Math.floor(min/60)+' ч '+String(min%60).padStart(2,'0')+' мин'};
const daysLeft=x=>Math.max(0,Math.ceil((x-Date.now())/86400000));
function stage(f){const n=Date.now();if(n>=f.arriveAt)return 'Рейс завершён (по расписанию)';if(n>=f.departAt)return 'В пути (по расписанию)';if(n>=f.departAt-f.boardingMinutes*60000)return 'Время предполагаемой посадки';if(n>=f.departAt-f.checkinHours*3600000)return 'Период предполагаемой регистрации';return daysLeft(f.departAt)+' дн. до вылета'}
function routeCard(f){
 const isPast=f.arriveAt<Date.now();
 return '<article class="flight-card"><button class="flight-main" type="button" data-flight="'+esc(f.id)+'" aria-label="Изменить '+esc(f.number)+'"><div class="flight-top"><span class="flight-code">✈ '+esc(f.number)+(f.airline?' · '+esc(f.airline):'')+'</span><span class="flight-date">'+esc(dateOnly(f.depart))+'</span></div><div class="flight-route"><strong class="airport-code">'+esc(f.from)+'</strong><span class="route-line"></span><strong class="airport-code">'+esc(f.to)+'</strong></div><div class="flight-bottom"><span>↗ <strong>'+esc(clock(f.depart))+'</strong> · UTC'+esc(formatOffset(f.departTz))+'</span><span>↘ <strong>'+esc(clock(f.arrive))+'</strong> · UTC'+esc(formatOffset(f.arriveTz))+'</span></div></button><div class="flight-foot"><strong>'+esc(stage(f))+'</strong><button data-flight="'+esc(f.id)+'" type="button">Изменить</button></div></article>';
}
function formatOffset(value){const n=parseOffset(value),m=Math.abs(n);return(n>=0?'+':'-')+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
function render(){
 sortFlights();
 const future=flights.filter(f=>f.arriveAt>=Date.now()),past=flights.filter(f=>f.arriveAt<Date.now()).reverse();
 $('upcomingCount').textContent=future.length;$('pastCount').textContent=past.length;
 $('upcoming').innerHTML=future.length?future.map(routeCard).join(''):'<div class="empty"><span class="symbol">✈</span>Пока нет запланированных рейсов.<br>Нажми «+ Рейс» и добавь свой первый перелёт.</div>';
 $('past').innerHTML=past.length?past.map(routeCard).join(''):'<div class="empty">Завершённые рейсы появятся здесь.</div>';
 renderMap();renderConnections();renderPassport();
}
function distance(from,to){
 const a=AIRPORTS[from],b=AIRPORTS[to];if(!a||!b)return null;
 const rad=Math.PI/180,lat=(b[0]-a[0])*rad,lon=(b[1]-a[1])*rad;
 const v=Math.sin(lat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(lon/2)**2;
 return Math.round(6371*2*Math.asin(Math.min(1,Math.sqrt(v))));
}
function renderMap(){
 const routes=flights.filter(f=>AIRPORTS[f.from]&&AIRPORTS[f.to]).slice(-15);
 const coords=code=>{const [lat,lon]=AIRPORTS[code];return {x:18+(lon+180)/360*322,y:18+(90-lat)/180*244}};
 const paths=routes.map((f,i)=>{
  const a=coords(f.from),b=coords(f.to),offset=Math.min(38,Math.abs(a.x-b.x)*.18+9),midX=(a.x+b.x)/2,midY=(a.y+b.y)/2-offset;
  return '<path d="M'+a.x.toFixed(1)+' '+a.y.toFixed(1)+' Q'+midX.toFixed(1)+' '+midY.toFixed(1)+' '+b.x.toFixed(1)+' '+b.y.toFixed(1)+'" stroke="'+(i===routes.length-1?'#81d8ff':'#5999ed')+'" stroke-width="2.7" opacity="'+(.45+i/routes.length*.5)+'" fill="none"/><circle cx="'+a.x.toFixed(1)+'" cy="'+a.y.toFixed(1)+'" r="3.5"/><circle cx="'+b.x.toFixed(1)+'" cy="'+b.y.toFixed(1)+'" r="3.5"/>';
 }).join('');
 $('routeMap').innerHTML=paths;
 $('routeMap').hidden=!routes.length;
}
function renderConnections(){
 const list=$('connections'),all=[...flights].sort((a,b)=>a.departAt-b.departAt),connections=[];
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
  const a=all[i],b=all[j],gap=b.departAt-a.arriveAt;
  if(a.to===b.from&&gap>0&&gap<=24*3600000)connections.push({a,b,gap});
 }
 list.innerHTML=connections.length?connections.map(({a,b,gap})=>'<div class="connection-card"><strong>'+esc(a.from)+' → '+esc(a.to)+' → '+esc(b.to)+'</strong><small>'+esc(a.number)+' → '+esc(b.number)+' · пересадка '+span(gap)+'.</small><small>Проверь терминал, багаж, паспортный контроль, визы и минимальное время пересадки у перевозчика. Подтверждения стыковки нет.</small></div>').join(''):'<p class="hint">Добавь последовательные рейсы через один аэропорт, и мы посчитаем время между прилётом и следующим вылетом.</p>';
}
function renderPassport(){
 $('passportFlights').textContent=flights.length;
 const km=flights.reduce((s,f)=>s+(distance(f.from,f.to)||0),0);
 $('passportKm').textContent=new Intl.NumberFormat('ru-RU').format(km)+' км';
 $('passportAirports').textContent=new Set(flights.flatMap(f=>[f.from,f.to])).size;
 $('passportAirlines').textContent=new Set(flights.map(f=>f.airline||f.number.replace(/\s*\d+.*/, '')).filter(Boolean)).size;
 const unique=[...new Set(flights.map(f=>f.from+' → '+f.to))];
 $('passportRoutes').innerHTML=unique.length?unique.map(x=>'<span>'+esc(x)+'</span>').join(''):'<p class="hint">Здесь появятся маршруты твоих перелётов.</p>';
 if(flights.some(f=>distance(f.from,f.to)==null))$('passportRoutes').innerHTML+='<p class="hint">Расстояние рассчитано только для аэропортов, чьи координаты есть в справочнике приложения; общий километраж может быть неполным.</p>';
}
function initZones(){
 const local=-new Date().getTimezoneOffset(),opts=[];
 for(let n=-720;n<=840;n+=15)opts.push('<option value="'+n+'">UTC'+formatOffset(n)+'</option>');
 for(const el of ['departTz','arriveTz']){$(el).innerHTML=opts.join('');$(el).value=String(local)}
}
function openEditor(id){
 activeEdit=id||null;
 const form=$('flightForm');form.reset();
 $('deleteFlight').hidden=!id;
 if(id){
  const f=flights.find(x=>x.id===id);if(!f)return;
  for(const key of ['number','airline','from','to','depart','arrive','departTz','arriveTz','checkinHours','boardingMinutes','terminal','gate'])form.elements.namedItem(key).value=f[key];
 }else{
  const t=new Date(Date.now()+3*86400000);t.setHours(12,0,0,0);
  const pad=n=>String(n).padStart(2,'0');
  form.elements.namedItem('depart').value=t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())+'T12:00';
  form.elements.namedItem('arrive').value=t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())+'T16:00';
  const offset=String(-new Date().getTimezoneOffset());
  form.elements.namedItem('departTz').value=offset;form.elements.namedItem('arriveTz').value=offset;
 }
 $('flightDialog').showModal();
}
function submitFlight(e){
 e.preventDefault();
 const values=Object.fromEntries(new FormData(e.target).entries());
 values.id=activeEdit||'f-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
 const record=cleanRecord(values);
 if(!record){notifyText('Проверь аэропорты, часовые пояса и времена: прилёт должен быть позже вылета (до 72 часов).');return}
 if(!activeEdit&&flights.length>=300){notifyText('Достигнут лимит 300 рейсов. Экспортируй или удали старые записи.');return}
 if(activeEdit){const at=flights.findIndex(f=>f.id===activeEdit);if(at>=0)flights[at]=record}
 else flights.push(record);
 // Reset reminder history on edits, as the scheduled times may have changed.
 Object.keys(notified).filter(k=>k.startsWith(record.id+':')).forEach(k=>delete notified[k]);
 try{save();localStorage.setItem(NOTIFIED,JSON.stringify(notified))}catch{notifyText('Не удалось сохранить: на устройстве недостаточно места.');return}
 $('flightDialog').close();render();notifyText('Рейс сохранён на этом устройстве');
}
function deleteRecord(){
 if(!activeEdit)return;
 const f=flights.find(x=>x.id===activeEdit);if(!f)return;
 if(!confirm('Удалить рейс '+f.number+'?'))return;
 flights=flights.filter(x=>x.id!==activeEdit);save();$('flightDialog').close();render();notifyText('Рейс удалён');
}
function tab(t){
 for(const name of ['flights','assistant','passport'])$(name+'Tab').hidden=name!==t;
 document.querySelectorAll('[data-tab]').forEach(b=>{const ok=b.dataset.tab===t;b.classList.toggle('active',ok);b.setAttribute('aria-current',ok?'page':'false')});
 window.scrollTo({top:0,behavior:'instant'});
}
async function askNotifications(){
 if(!('Notification' in window)){notifyText('Уведомления недоступны в этом браузере. На iPhone добавь сайт на экран «Домой».');return}
 try{const permission=await Notification.requestPermission();updatePermission();notifyText(permission==='granted'?'Уведомления разрешены (пока приложение открыто)':'Не удалось получить разрешение');}
 catch{notifyText('В этом браузере нельзя включить уведомления. Используй установку на экран «Домой».')}
}
function updatePermission(){
 const state=('Notification' in window)?Notification.permission:'unsupported';
 $('permissionText').textContent=state==='granted'?'Разрешено. Напоминания проверяются только пока приложение открыто.':state==='denied'?'Уведомления заблокированы в настройках устройства.':'Для фоновых push-уведомлений нужен сервер рассылки и подписка, пока доступен только режим открытого приложения.';
}
async function showLocal(title,body){
 if(!('Notification' in window)||Notification.permission!=='granted')return false;
 try{
  if('serviceWorker' in navigator){const registration=await navigator.serviceWorker.ready;if(registration?.showNotification){await registration.showNotification(title,{body,icon:'/flight-icon.svg',tag:'qansha-alert',data:{url:'/flights.html'}});return true}}
  new Notification(title,{body});return true;
 }catch{return false}
}
async function reminders(){
 if(!('Notification' in window)||Notification.permission!=='granted'||document.hidden)return;
 const n=Date.now();
 for(const f of flights){
  const alerts=[['checkin',f.departAt-f.checkinHours*3600000,'Напоминание о регистрации','Для '+f.number+' возможно открылось окно онлайн-регистрации. Уточни время и правила у авиакомпании.'],
  ['boarding',f.departAt-f.boardingMinutes*60000,'Скоро посадка','Рейс '+f.number+' '+f.from+' → '+f.to+'. Проверь посадочный талон и выход у авиакомпании.']];
  for(const [code,at,title,msg] of alerts){
   const key=f.id+':'+code;
   // No stale notification if the app is opened many hours after the event.
   if(n>=at&&n<=at+90*60000&&!notified[key]){
    const shown=await showLocal(title,msg);
    if(shown){notified[key]=n;try{localStorage.setItem(NOTIFIED,JSON.stringify(notified))}catch{}}
   }
  }
 }
}
function exportData(){
 const body=JSON.stringify({version:1,exportedAt:new Date().toISOString(),flights:flights.map(({departAt,arriveAt,...rest})=>rest)},null,2);
 const blob=new Blob([body],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='qansha-flights-backup.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importData(e){
 const file=e.target.files?.[0];if(!file)return;
 if(file.size>3000000){notifyText('Файл слишком большой');e.target.value='';return}
 try{
  const x=JSON.parse(await file.text());if(!x||x.version!==1||!Array.isArray(x.flights))throw Error('format');
  const incoming=x.flights.slice(0,300).map(cleanRecord).filter(Boolean);
  if(incoming.length!==x.flights.length)throw Error('data');
  const byId=new Map(flights.map(f=>[f.id,f]));for(const record of incoming)byId.set(record.id,record);
  if(byId.size>300)throw Error('limit');
  flights=[...byId.values()];save();render();notifyText('Импортировано: '+incoming.length+' рейсов');
 }catch{notifyText('Некорректная резервная копия Qansha Flights')}
 e.target.value='';
}
function initChecklist(){
 let state={};try{state=JSON.parse(localStorage.getItem(CHECKS)||'{}')||{}}catch{}
 document.querySelectorAll('[data-check]').forEach(el=>{el.checked=!!state[el.dataset.check];el.addEventListener('change',()=>{state[el.dataset.check]=el.checked;localStorage.setItem(CHECKS,JSON.stringify(state))})});
}
function init(){
 read();initZones();render();updatePermission();initChecklist();
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
 $('addFlight').addEventListener('click',()=>openEditor());$('addTop').addEventListener('click',()=>openEditor());
 $('flightForm').addEventListener('submit',submitFlight);$('closeFlightDialog').addEventListener('click',()=>$('flightDialog').close());$('deleteFlight').addEventListener('click',deleteRecord);
 for(const id of ['upcoming','past'])$(id).addEventListener('click',e=>{const b=e.target.closest('[data-flight]');if(b)openEditor(b.dataset.flight)});
 $('enableAlerts').addEventListener('click',askNotifications);$('testAlert').addEventListener('click',async()=>{const ok=await showLocal('Qansha Flights','Тестовое уведомление. Реальное отслеживание рейса пока не подключено.');notifyText(ok?'Тестовое уведомление отправлено':'Разреши уведомления и открой приложение с главного экрана iPhone')});
 $('exportData').addEventListener('click',exportData);$('importData').addEventListener('change',importData);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();reminders()}});setInterval(()=>{if(!document.hidden){render();reminders()}},60000);
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/flights-sw.js',{scope:'/'}).catch(()=>{});
 reminders();
}
document.addEventListener('DOMContentLoaded',init);
})();
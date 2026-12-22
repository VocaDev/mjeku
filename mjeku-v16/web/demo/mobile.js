const cities=[['Vushtrri',42.82306,20.96750],['Mitrovicë',42.88333,20.86667],['Prishtinë',42.67272,21.16688],
["Deçan", 42.54, 20.287], ["Dragash", 42.062, 20.653], ["Ferizaj", 42.37, 21.155], ["Fushë Kosovë", 42.642, 21.096], ["Gjakovë", 42.38, 20.43], ["Gjilan", 42.463, 21.469], ["Gllogoc (Drenas)", 42.628, 20.893], ["Graçanicë", 42.602, 21.193], ["Hani i Elezit", 42.15, 21.297], ["Istog", 42.781, 20.487], ["Junik", 42.476, 20.278], ["Kaçanik", 42.232, 21.259], ["Kamenicë", 42.578, 21.581], ["Klinë", 42.622, 20.577], ["Kllokot", 42.37139, 21.37444], ["Leposaviq", 43.103, 20.802], ["Lipjan", 42.522, 21.125], ["Malishevë", 42.483, 20.746], ["Mamushë", 42.33083, 20.72694], ["Mitrovicë e Veriut", 42.895, 20.864], ["Novobërdë", 42.60786, 21.43852], ["Obiliq", 42.687, 21.069], ["Partesh", 42.40194, 21.43361], ["Pejë", 42.66, 20.289], ["Podujevë", 42.911, 21.192], ["Prizren", 42.21, 20.741], ["Rahovec", 42.399, 20.654], ["Ranillug", 42.49212, 21.59873], ["Skenderaj", 42.747, 20.789], ["Shtime", 42.434, 21.039], ["Shtërpcë", 42.239, 21.027], ["Suharekë", 42.359, 20.825], ["Viti", 42.322, 21.358], ["Zubin Potok", 42.915, 20.69], ["Zveçan", 42.907, 20.84]];
let town=-1,kind='Klinika',gps=null,locating=false,gpsError='',gpsVersion=0;
Object.assign(paths,{MapPin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',More:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',Locate:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="2"/>'});
function cityOf(name){return Math.max(0,cities.findIndex(x=>x[0]===docs.find(d=>d[0]===name)?.[2]))}
function mapBtn(i=0,ph=false){return btn((ph?'Barnatorja · ':'Harta · ')+cities[i][0],'mapview',i+(ph?'p':'c'),'quiet mapbtn','MapPin')}
const out=(s,url,css='secondary')=>'<a class="'+css+' outbound" rel="noreferrer noopener" target="_blank" href="'+E(url)+'">'+E(s)+ic('ExternalLink',16)+'</a>';
function distance(c){if(!gps)return '';const rad=Math.PI/180,a=Math.sin((c[1]-gps[0])*rad/2)**2+Math.cos(gps[0]*rad)*Math.cos(c[1]*rad)*Math.sin((c[2]-gps[1])*rad/2)**2;return (12742*Math.asin(Math.min(1,Math.sqrt(a)))).toFixed(1)+' km'}
function mapPage(){
let all=town===-1,c=cities[town]||["Kosovë",42.58,20.91], [name,y,x]=c,city=all?'Kosovo':encodeURIComponent(name+', Kosovo'),url='https://www.google.com/maps/search/?api=1&query=',term=kind==='Klinika'?'medical clinics':'pharmacies';
const options=cities.map(([n],i)=>({n,i})).sort((a,b)=>a.n.localeCompare(b.n,'sq')).map(({n,i})=>'<option value="'+i+'" '+(i===town?'selected':'')+'>'+E(n)+'</option>').join('');
return heading('Harta e Kosovës','Zgjidh qytetin në hartë ose në listë.')+'<div class="mapgrid"><div class="card stack"><div class="between"><select id="pickTown" aria-label="Zgjidh qytetin" style="flex:1;min-width:0;font-size:16px"><option value="-1">E gjithë Kosova</option>'+options+'</select>'+(all?'':btn('Kosova','town',-1,'secondary','MapPin'))+'</div>'+(all?'':directoryPanel())+'<div id="geomap" class="geo" aria-label="Harta e Kosovës"><p class="small">Duke ngarkuar hartën…</p></div><div class="between"><b>'+(all?'38 komuna':name)+'</b>'+out('Hap hartën',url+(all?'Kosovo':city),'link')+'</div><p class="small">'+(all?'Prek një pikë për të parë shërbimet e komunës.':'Mjekët përfshijnë ordinancat dhe stomatologët e listuar. Klinikat përfshijnë spitalet. Mbulimi mund të jetë i pjesshëm.')+'</p><div class="sourceLine">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="providers.js" download>ODbL</a> · 21.12.2026</div></div><div class="stack mapaside">'+(all?'':'<div class="card stack"><div class="between"><h3>Shërbimet në '+E(name)+'</h3><span id="placeCount" aria-live="polite"></span></div><div id="placeRows"></div></div>')+'<div class="card stack"><h3>Afër meje</h3><p class="small">Me lejen tënde, telefoni llogarit largësinë në vijë të drejtë deri në qendrat e qyteteve. Vendndodhja nuk ruhet.</p>'+(gps?cities.map((c,i)=>'<button class="between dist" data-action="town" data-id="'+i+'"><span>'+c[0]+'</span><b>'+distance(c)+'</b></button>').join('')+btn('Hiq vendndodhjen','forgetgps','','quiet'):btn(locating?'Po kërkohet…':'Llogarit largësitë','gps','','secondary','Locate'))+(gpsError?'<p class="small" role="alert">'+gpsError+'</p>':'')+out('Kërko '+kind.toLowerCase()+' afër meje',url+encodeURIComponent(term+' near me'),'link')+'<p class="small">Kërkimi dhe itinerari hapen në Google Maps.</p></div></div></div>'}
function forgetGps(){gpsVersion++;gps=null;locating=false;gpsError=''}
function locate(){if(locating)return;let token=++gpsVersion;locating=true;gpsError='';render();function done(p){if(token!==gpsVersion)return;locating=false;if(p)gps=[p.coords.latitude,p.coords.longitude];else gpsError='Vendndodhja nuk u mor. Zgjidh qytetin ose hap Google Maps.';if(page==='map'||page==='meds')render()}
try{if(!navigator.geolocation)return done();navigator.geolocation.getCurrentPosition(done,()=>done(),{timeout:9000,maximumAge:30000})}catch{done()}}
function quickSearch(q=''){
modal('Kërko','<input type="search" id="finder" placeholder="Shërbim, qytet, lajm…" aria-label="Kërko në aplikacion"><div id="matches" class="nav"></div>');$('#finder').value=q;matches(q);$('#finder').focus()}
function matches(q){let norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),rows=navs[role].map(([id,t,i])=>[t,'nav',id,i]);rows.push(...cities.map((c,i)=>[c[0]+' · Harta','mapview',i+(role==='pharmacy'?'p':'c'),'MapPin']));
if(role==='patient')rows.push(...docs.map((d,i)=>[d.join(' · '),'book',i,'Stethoscope']));
if(role!=='doctor')rows.push(...data.inventory.map(m=>[m.name+' · '+m.pack,role==='patient'?'compare':'stock',m.id,'Package']));
if(role!=='pharmacy')rows.push(...own('appointments').map(a=>[(role==='doctor'?a.patient:a.doctor)+' · '+date(a.date),'appointment',a.id,'CalendarDays']));
let h=rows.filter(r=>norm(r[0]).includes(norm(q.trim()))).map(([t,a,id,i])=>btn(t,a,id,'result',i)).join('');if(q.trim())h+=articles.filter(a=>norm(a.title).includes(norm(q))).map(a=>out(a.title,a.url,'result')).join('');$('#matches').innerHTML=h||'<p>Nuk u gjet rezultat.</p>'}
function menu(){let groups=[['Shërbimet',['doctors','appointments','calendar','schedule','patients','services','favorites','map']],['Dokumentet dhe barnat',['meds','inventory','requests','orders','history','rx','reports','templates','documents','receipts','movements']],['Informacioni dhe llogaria',['analytics','stats','news','messages','profile']]];modal('Më shumë',btn('Kërko','quick','','secondary','Search')+groups.map(([s,ids])=>'<h3 class="gtitle">'+s+'</h3><div class="menugrid">'+navs[role].filter(n=>ids.includes(n[0])).map(n=>btn(n[1],'nav',n[0],'quiet',n[2])).join('')+'</div>').join('')+preferences())}
function preferences(){return btn('Vibrimi i njoftimeve','pulsePrefs','','quiet','Bell')+'<div class="prefs"><h3>Pamja e aplikacionit</h3>'+btn(document.documentElement.classList.contains('dark')?'Pamje e çelët':'Pamje e errët','pref','dark','quiet')+btn(document.documentElement.classList.contains('large')?'Tekst standard':'Tekst i madh','pref','large','quiet')+(installEvent?btn('Instalo aplikacionin','install','','secondary'):'')+'</div>'}
let installEvent;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
for(let k of ['dark','large'])try{document.documentElement.classList.toggle(k,localStorage.getItem('ui-'+k)==='1')}catch{}
function exportTime(id){let a=find('appointments',id),d=a.date.replaceAll('-','')+'T'+a.time.replace(':','')+'00',text=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mjeku//Demo//SQ','BEGIN:VEVENT','UID:'+a.id+'@mjeku.demo','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART:'+d,'SUMMARY:Termin demo · Mjeku','LOCATION:'+cities[cityOf(a.doctor)][0]+' (qyteti demo)','END:VEVENT','END:VCALENDAR',''].join('\r\n');let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}));link.download='termin-demo.ics';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)}
document.addEventListener('input',e=>{if(e.target.id==='finder')matches(e.target.value)});
document.addEventListener('click',async e=>{let b=e.target.closest('[data-action]');if(!b)return;let {action:a,id}=b.dataset;switch(a){
case'mapview':close();kind=id.endsWith('p')?'Barnatore':'Klinika';nav('map',parseInt(id));break;
case'town':resetDirectory();town=+id;render();break;
case'mapkind':kind=id;render();break;
case'gps':locate();break;
case'forgetgps':forgetGps();render();break;
case'quick':quickSearch();break;
case'ics':exportTime(id);break;
case'pref':{let active=document.documentElement.classList.toggle(id);try{localStorage.setItem('ui-'+id,active?'1':'0')}catch{}if($('#modal').open)menu();else render();break}
case'install':if(installEvent){await installEvent.prompt();installEvent=null;close();render()}break;
case'sharenews':{let n=articles.find(n=>n.id===id);try{if(navigator.share)await navigator.share({title:n.title,url:n.url});else{await navigator.clipboard.writeText(n.url);toast('Lidhja u kopjua.')}}catch(err){if(err.name!=='AbortError')modal('Lidhja e lajmit','<input readonly value="'+E(n.url)+'" onclick="this.select()">')}break}
}});
document.addEventListener('change',e=>{if(e.target.id==='pickTown'){resetDirectory();town=Number(e.target.value);render()}});
let activeMap=null,leafletReady;
function drawMap(){
const el=$('#geomap');if(!el)return;
pins=null;if(town>=0)drawDirectory();
if(!leafletReady)leafletReady=new Promise((ok,no)=>{
let css=document.createElement('link');css.rel='stylesheet';css.href='vendor/leaflet.css';document.head.append(css);
let script=document.createElement('script');script.src='vendor/leaflet.js';script.onload=ok;script.onerror=no;document.head.append(script)});
const fallback=()=>{if(!el.isConnected)return;if(activeMap)activeMap.remove();activeMap=null;el.innerHTML='<div class="empty">Harta nuk u ngarkua. Përdor lidhjen “Hap hartën” më poshtë.</div>'};
leafletReady.then(()=>{
if(!el.isConnected)return;el.innerHTML='';
const m=activeMap=L.map(el,{scrollWheelZoom:false,attributionControl:true,zoomSnap:0.1,maxBounds:[[41.6,19.6],[43.6,22.3]],maxBoundsViscosity:1});
const bounds=[[41.85,19.98],[43.28,21.81]];
const overview=m.getBoundsZoom(bounds,false,L.point(30,30));
m.setMinZoom(overview);
if(town<0)m.fitBounds(bounds,{padding:[15,15]});
else m.setView(cities[town].slice(1),13);
m.attributionControl.setPrefix(false);
let success=0;
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).on('tileload',()=>success++).on('load',()=>{if(!success&&m===activeMap)fallback()}).addTo(m);
if(town>=0)drawDirectory();else cities.forEach(([title,y,x],i)=>{
 const selected=i===town;
 const pin=L.circleMarker([y,x],{radius:selected?10:6,fillColor:selected?'#094b87':'#007f73',fillOpacity:1,color:'white',weight:2}).addTo(m);
 pin.bindTooltip(title,{permanent:selected,direction:'top',offset:[0,-8]});
 pin.on('click',()=>{resetDirectory();town=i;render()});
});
}).catch(()=>{leafletReady=null;fallback()})}

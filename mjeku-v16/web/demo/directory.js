const labels=['Mjekë','Klinika','Barnatore'],tones=['#2363c7','#823eb3','#007867'];
const specialties={general:'Mjekësi e përgjithshme',gynaecology:'Gjinekologji',dentist:'Stomatologji',stomatology:'Stomatologji',dentistry:'Stomatologji',paediatrics:'Pediatri',orthopaedics:'Ortopedi',orthodontics:'Ortodonci',ophthalmology:'Oftalmologji',cardiology:'Kardiologji',psychiatry:'Psikiatri',internal:'Mjekësi interne',surgery:'Kirurgji',gastroenterology:'Gastroenterologji',otolaryngology:'ORL',oral_surgery:'Kirurgji orale'};
let category=-1,needle='',limit=20,pins;
const normPlace=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const pointTitle=p=>p[2]||p[6]+' pa emër në hartë';
const pointType=p=>[p[6],...p[7].split(';').map(s=>specialties[s])].filter((x,i,a)=>x&&a.indexOf(x)===i).join(' · ');
const routeTo=p=>'https://www.google.com/maps/dir/?api=1&destination='+p[3]+','+p[4];
function resetDirectory(){needle='';category=-1;limit=20}
function pointSearch(){
 const result=providers[town].filter(p=>normPlace([p[2],p[5],pointType(p),labels[p[1]]].join(' ')).includes(normPlace(needle.trim())));
 const [n,y,x]=cities[town];
 const dist=p=>(p[3]-y)**2+0.54*(p[4]-x)**2;
 return result.sort((a,b)=>dist(a)-dist(b));
}
function directoryPanel(){
 return '<div class="directory"><input type="search" id="placeQuery" aria-label="Kërko në komunë" placeholder="Emri, specialiteti ose rruga" value="'+E(needle)+'"><div id="placeFilters"></div></div>';
}
function drawDirectory(fit=true){
 if(town<0||!$('#placeFilters'))return;
 const points=pointSearch(),shown=points.filter(p=>category<0||category===p[1]);
 $('#placeFilters').innerHTML=['Të gjitha',...labels].map((l,i)=>'<button type="button" data-action="placeFilter" aria-pressed="'+(category===i-1)+'" data-id="'+(i-1)+'">'+(i?'<i style="background:'+tones[i-1]+'"></i>':'')+l+' '+(i?points.filter(p=>p[1]===i-1).length:points.length)+'</button>').join('');
 $('#placeCount').textContent=shown.length+' rezultate';
 $('#placeRows').innerHTML=shown.slice(0,limit).map(p=>'<article><button class="placeCard" data-action="placeInfo" data-id="'+p[0]+'"><span><i style="background:'+tones[p[1]]+'"></i>'+E(pointType(p))+'</span><strong>'+E(pointTitle(p))+'</strong><span>'+E(p[5]||p[3]+', '+p[4])+'</span></button>'+out('Itinerari',routeTo(p),'link')+'</article>').join('')+(shown.length>limit?btn('Shfaq më shumë','morePlaces','','secondary'):shown.length?'':'<p>Nuk ka rezultate për këtë filtër në hartë.</p>'+btn('Hiq filtrat','clearPlaces','','secondary'));
 if(!activeMap)return;
 const m=activeMap;
 if(pins)pins.remove();
 pins=L.layerGroup().addTo(m);
 for(const p of shown){
 const pin=L.circleMarker([p[3],p[4]],{radius:7,weight:2,color:'#fff',fillColor:tones[p[1]],fillOpacity:1}).addTo(pins);
 pin.bindTooltip(E(pointTitle(p)),{direction:'top'});
 pin.on('click',()=>showPlace(p[0]));
 }
 if(fit&&shown.length)m.fitBounds(shown.map(p=>[p[3],p[4]]),{padding:[25,25],maxZoom:16,animate:false});
}
function showPlace(id){
 const p=providers[town].find(a=>a[0]===id);
 if(!p)return;
 const osm='https://www.openstreetmap.org/'+({n:'node',w:'way',r:'relation'})[id[0]]+'/'+id.slice(1);
 modal(pointTitle(p),'<div class="stack"><b>'+E(pointType(p))+'</b><p>'+E(p[5]||'Komuna · '+cities[town][0])+'</p><p class="small">'+p[3]+', '+p[4]+'</p>'+(p[1]===2&&['guest','patient'].includes(role)?sb('Profili i barnatores','Store',id)+btn('Shiko stokun demo','storeMeds',id,'secondary','Pill'):'')+out('Nis itinerarin',routeTo(p),'primary')+(activeMap?btn('Shfaq në hartë','focusPlace',id,'secondary','MapPin'):'')+out('Shiko burimin në OpenStreetMap',osm,'link')+'</div>');
}
document.addEventListener('input',e=>{if(e.target.id==='placeQuery'){needle=e.target.value;limit=20;drawDirectory()}});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const {action,id}=b.dataset;
 if(action==='placeFilter'){category=+id;limit=20;drawDirectory()}
 if(action==='morePlaces'){limit+=20;drawDirectory(false)}
 if(action==='clearPlaces'){resetDirectory();$('#placeQuery').value='';drawDirectory()}
 if(action==='placeInfo')showPlace(id);
 if(action==='focusPlace'&&activeMap){
 const p=providers[town].find(a=>a[0]===id);
 close();$('#geomap').scrollIntoView({block:'center'});
 activeMap.setView([p[3],p[4]],18,{animate:false});
 activeMap.openPopup(E(pointTitle(p)),[p[3],p[4]]);
 }
});

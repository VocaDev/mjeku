'use strict';
const $=s=>document.querySelector(s), E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=(n,size=22)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[n]||({'ChartNoAxesColumn':'<path d="M4 19V11m8 8V5m8 14V8"/>','Wallet':'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M16 12h5"/>','Inbox':'<path d="M3 12l3-7h12l3 7v7H3z"/><path d="M3 12h6l2 3h2l2-3h6"/>'}[n])||paths.Circle)+'</svg>';
const box=(i,col='')=>'<span class="iconbox '+col+'">'+ic(i)+'</span>';
const btn=(s,a,id='',c='primary',i='')=>'<button type="button" class="'+c+'" data-action="'+a+'" data-id="'+E(id)+'">'+(i?ic(i,18):'')+E(s)+'</button>';
const badge=s=>'<span class="badge '+(/Anuluar|Mungon|Pak stok/.test(s)?'cancel':/pritje|përgatitje|E re/.test(s)?'pending':'')+'">'+E(s)+'</span>';
const roles={patient:['Pacienti','Arta Berisha','UserRound'],doctor:['Mjeku','Dr. Luan Krasniqi','Stethoscope'],pharmacy:['Barnatorja','Barnatoret demo','Store']};
const navs={patient:[['home','Ballina','LayoutGrid'],['doctors','Mjekët','Stethoscope'],['meds','Barnat','Pill'],['appointments','Terminet','CalendarDays'],['history','Historiku','FileClock'],['orders','Rezervimet','ShoppingBag'],['messages','Mesazhet','MessageCircle'],['profile','Profili','UserRound']],doctor:[['home','Paneli','LayoutGrid'],['appointments','Terminet','CalendarDays'],['patients','Pacientët','UsersRound'],['reports','Raportet','FileText'],['rx','Recetat','ClipboardList'],['schedule','Orari','Clock'],['messages','Mesazhet','MessageCircle'],['profile','Profili','UserRound']],pharmacy:[['home','Paneli','LayoutGrid'],['orders','Porositë','ShoppingBag'],['rx','Recetat','ClipboardList'],['inventory','Inventari','Package'],['stats','Statistikat','ChartNoAxesColumn'],['messages','Mesazhet','MessageCircle'],['profile','Profili','UserRound']]};
navs.patient.splice(6,0,['rx','Recetat','ClipboardList'],["calendar","Kalendari","CalendarDays"],["requests","Kërkesat për barna","Search"],["documents","Dokumentet","FileText"],["favorites","Mjekët e ruajtur","Heart"],["news","Lajmet","Newspaper"]);navs.doctor.splice(6,0,["calendar","Kalendari","CalendarDays"],["analytics","Analitika","ChartColumn"],["services","Shërbimet","BriefcaseMedical"],["templates","Modelet","FileText"],["news","Lajmet","Newspaper"]);navs.pharmacy.splice(5,0,["requests","Kërkesat për barna","MessageCircle"],["receipts","Dokumentet","FileText"],["movements","Lëvizjet e stokut","Package"],["news","Lajmet","Newspaper"]);
Object.values(navs).forEach(n=>n.splice(2,0,['map','Harta','MapPin']));
Object.values(navs).forEach(n=>n.splice(1,0,['smart','Mjeku Smart','Activity']));
const docs=[['Dr. Luan Krasniqi','Mjekësi familjare','Vushtrri'],['Dr. Elira Gashi','Kardiologji','Mitrovicë'],['Dr. Arian Morina','Dermatologji','Prishtinë'],['Dr. Nora Dema','Pediatri','Vushtrri']];
const seed={appointments:[{id:'A-1024',patient:'Arta Berisha',doctor:docs[0][0],date:'2026-12-23',time:'09:00',reason:'Kontroll rutinor',status:'Konfirmuar'},{id:'A-1025',patient:'Blerim Dema',doctor:docs[0][0],date:'2026-12-22',time:'11:30',reason:'Konsultë',status:'Në pritje'},{id:'A-1026',patient:'Drita Gashi',doctor:docs[0][0],date:'2026-12-22',time:'12:30',reason:'Kontroll',status:'Konfirmuar'}],inventory:[{id:'M1',name:'Paracetamol',pack:'500 mg · 20 tableta',category:'Pa recetë',price:2.8,stock:42},{id:'M2',name:'Vitaminë C',pack:'500 mg · 20 tableta',category:'Vitaminë',price:4.5,stock:25},{id:'M3',name:'Solucion fiziologjik',pack:'0.9% · 100 ml',category:'Kujdes',price:1.8,stock:16},{id:'M4',name:'Fasha sterile',pack:'10 × 10 cm',category:'Kujdes',price:2.1,stock:6},{id:'M5',name:'Termometër digjital',pack:'1 copë',category:'Pajisje',price:7.9,stock:12}],reports:[{id:'R-1001',patient:'Arta Berisha',doctor:docs[0][0],date:'2026-12-12',title:'Kontroll rutinor',diagnosis:'Shembull demonstrimi',notes:'Raport fiktiv për testim të ndërfaqes.',template:'Standard',status:'Dërguar'}],rx:[{id:'RX-1001',patient:'Arta Berisha',doctor:docs[0][0],date:'2026-12-12',item:'Recetë demonstrimi',note:'Nuk përmban udhëzime klinike.',status:'Dërguar'}],orders:[{id:'B-2031',patient:'Arta Berisha',item:'Vitaminë C',med:'M2',quantity:1,price:4.5,status:'Gati',code:'7148',payment:'Në tërheqje'},{id:'B-2032',patient:'Drita Gashi',item:'Fasha sterile',med:'M4',quantity:2,price:4.2,status:'Në pritje',code:'3825',payment:'Në tërheqje'}],messages:[{from:'doctor',to:'patient',text:'Përshëndetje! Termini juaj demonstrues është konfirmuar.'},{from:'pharmacy',to:'patient',text:'Rezervimi B-2031 është gati për tërheqje.'}],blocked:[],notices:[],profiles:{}};
let data;try{data=JSON.parse(localStorage.getItem('voca-mjeku-demo'))||structuredClone(seed)}catch{data=structuredClone(seed)}
extraInit();
let role='guest',page='home',filter='Të gjitha',query='',contact='doctor';
const today='2026-12-22', money=n=>Number(n).toFixed(2)+' €', uid=p=>p+'-'+Date.now().toString(36).toUpperCase(), person=()=>data.profiles[role]?.name||roles[role][1], date=s=>(s.slice(8,10)+' '+['janar','shkurt','mars','prill','maj','qershor','korrik','gusht','shtator','tetor','nëntor','dhjetor'][Number(s.slice(5,7))-1]+' '+s.slice(0,4));
function save(){try{localStorage.setItem('voca-mjeku-demo',JSON.stringify(data))}catch{}}
let timer;function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('show'),3000)}
function notify(to,text){data.notices.unshift({to,text});save()}
function nav(p,cityIndex=-1){if(role==='guest'&&!openPages.some(n=>n[0]===p))return chooseAccount();if(p==='map'){resetDirectory();town=cityIndex;}if(!['map','meds'].includes(p))forgetGps();page=p;query='';filter='Të gjitha';render();window.scrollTo(0,0)}
function changeRole(r){smartTab=0;shopDraft=null;workingReport=null;shots=[];resetMeds();kind=r==='pharmacy'?'Barnatore':'Klinika';town=0;role=r;contact=r==='patient'?'doctor':'patient';nav('home');checkAlerts()}
function close(){stopSmart();stopScanner();draftPhoto=null;locationRequest++;currentOffer=null;if($('#modal').open)$('#modal').close()}
function modal(s,h){close();$('#modalBody').innerHTML='<div class="modal-head"><h2>'+E(s)+'</h2><button class="round" data-action="close" aria-label="Mbyll">'+ic('X')+'</button></div>'+h;sheetGrip();$('#modal').showModal()}
const field=(s,n,t='text',v='',a='')=>'<label>'+E(s)+'<input required name="'+n+'" type="'+t+'" value="'+E(v)+'" '+a+'></label>';
const sel=(s,n,v)=>'<label>'+E(s)+'<select name="'+n+'">'+v.map(x=>'<option>'+E(x)+'</option>').join('')+'</select></label>';
const area=(s,n,v='')=>'<label>'+E(s)+'<textarea required name="'+n+'">'+E(v)+'</textarea></label>';
const hidden=(n,v)=>'<input type="hidden" name="'+n+'" value="'+E(v)+'">';
const form=(n,h,s)=>'<form data-form="'+n+'">'+h+'<button class="primary">'+E(s)+'</button></form>';
const row=(i,h,sub,action='',status='',search='')=>'<div class="listrow searchable" data-search="'+E((h+' '+sub+' '+status+' '+search).toLowerCase())+'">'+box(i)+'<div class="grow"><b>'+E(h)+'</b><p class="small">'+E(sub)+'</p></div>'+(status?badge(status):'')+action+'</div>';
const list=(arr,fn,txt='Nuk ka të dhëna.')=>arr.length?'<div class="card">'+arr.map(fn).join('')+'</div>':'<div class="empty">'+box('Inbox')+'<p>'+txt+'</p></div>';
const section=(s,h,p)=>'<section class="section"><div class="sectiontitle"><h2>'+E(s)+'</h2>'+(p?btn('Shiko të gjitha','nav',p,'link'):'')+'</div>'+h+'</section>';
const heading=(s,sub,a='')=>'<div class="heading"><div><h1>'+E(s)+'</h1><p>'+E(sub)+'</p></div>'+a+'</div>';
const act=(s,sub,i,p,c='')=>'<button class="card action-card" data-action="nav" data-id="'+p+'">'+box(i,c)+'<b>'+E(s)+'</b><p>'+E(sub)+'</p></button>';
const stat=(n,s,i,c='')=>'<div class="card stat">'+box(i,c)+'<div><strong>'+E(n)+'</strong><span class="label">'+E(s)+'</span></div></div>';
const search=s=>'<div class="searchbox">'+ic('Search',19)+'<input id="pageSearch" placeholder="'+E(s)+'" aria-label="'+E(s)+'" value="'+E(query)+'"></div><div style="height:12px"></div>';
const chips=a=>'<div class="filterbar">'+a.map(s=>btn(s,'filter',s,'chip '+(filter===s?'active':''))).join('')+'</div>';
const filtered=(a,k)=>a.filter(x=>filter==='Të gjitha'||x[k]===filter);
const own=k=>data[k].filter(x=>role==='patient'?x.patient==='Arta Berisha':role==='pharmacy'&&k==='rx'?(!x.lines||!!x.approvedAt):true);
const apRow=a=>row('CalendarDays',role==='patient'?a.doctor:a.patient,(role==='doctor'?a.doctor+' · ':'')+date(a.date)+' · '+a.time+' · '+a.reason,btn('Hap','appointment',a.id,'quiet'),a.status);
const orRow=o=>row('ShoppingBag',o.item,shopTitle(o.shop)+' · '+o.patient+' · '+o.quantity+' copë · '+money(o.price),btn('Hap','order',o.id,'quiet'),o.status);
const repRow=r=>row('FileText',r.title,r.patient+' · '+date(r.date),btn('Hap','report',r.id,'quiet'),r.status);
const rxRow=r=>row('ClipboardList',r.item,(role==='patient'?r.doctor:r.patient)+' · '+date(r.date)+(r.shop?' · '+r.pharmacy:''),btn(role==='patient'&&r.status===awaiting?'Shqyrto':'Hap','rxdetail',r.id,'quiet'),r.status);
const stockRow=m=>row('Package',m.name,m.pack+' · '+money(m.price),btn('Ndrysho','stock',m.id,'quiet'),m.stock<10?m.stock+' copë · Pak stok':m.stock+' copë');
const face=i=>'<span class="avatar lg" style="background-position:'+((i%3)*50)+'% '+(Math.floor(i/3)*50)+'%"></span>';
const initials=n=>'<span class="avatar initial">'+E(n.split(' ').slice(0,2).map(x=>x[0]).join(''))+'</span>';
function docCard(d,i){return '<div class="card doctor-card searchable" data-search="'+E(d.join(' ').toLowerCase())+'"><div class="row">'+face(i)+'<div class="grow"><h3>'+E(d[0])+'</h3><p class="small">'+E(d[1])+'</p><p class="small">'+E(d[2])+'</p></div></div><div class="between">'+badge('Disponueshëm')+'<span class="small">Klinika Demo</span></div>'+sb('Profili profesional','Doctor',i)+mapBtn(cityOf(d[0]))+btn('Rezervo termin','book',i,'primary','CalendarDays')+btn(role!=='guest'&&data.favorites.includes(i)?'Hiq nga të ruajturit':'Ruaj mjekun','favorite',i,'quiet','Heart')+'</div>'}

function chart(){return salesChart()}
function home(){if(role==='patient')return heading('Përshëndetje, Arta!','Çfarë mund të bëjmë për shëndetin tënd sot?')+'<div class="hero"><div class="hero-inner"><div class="eyebrow">Shëndeti yt</div><h2>Kujdesi që të duhet, më afër teje.</h2><p>Gjej mjekun, cakto termin dhe menaxho raportet e tua në një vend.</p>'+btn('Gjej mjekun','nav','doctors','primary','Stethoscope')+'</div></div>'+inbox()+section('Shërbimet','<div class="grid four">'+act('Rezervo termin','Mjekë sipas specialitetit','CalendarDays','doctors')+act('Gjej barnat','Kontrollo dhe rezervo','Pill','meds','blue')+act('Raportet e mia','Historiku i vizitave','FileText','history','purple')+act('Kontakto','Mjekun ose barnatoren','MessageCircle','messages','orange')+'</div>')+'<div class="split">'+section('Terminet e ardhshme',list(own('appointments').filter(a=>!['Përfunduar','Anuluar'].includes(a.status)),apRow),'appointments')+section('Rezervimet e barnave',list(own('orders'),orRow),'orders')+'</div>'+section('Mjekë të sugjeruar','<div class="grid three">'+docs.slice(0,3).map(docCard).join('')+'</div>','doctors');
if(role==='doctor')return heading('Paneli i mjekut','E martë, 22 dhjetor · Të gjithë mjekët demo',btn('Raport i ri','newreport','','primary','Plus'))+inbox()+'<div class="grid four">'+stat(own('appointments').filter(a=>a.date===today).length,'Termine sot','CalendarDays')+stat(own('appointments').filter(a=>a.status==='Në pritje').length,'Kërkesa të reja','Clock','orange')+stat(data.reports.length,'Raporte','FileText','purple')+stat(data.rx.length,'Receta','ClipboardList','blue')+'</div>'+section('Veprime të shpejta','<div class="grid four">'+act('Terminet','Menaxho kalendarin','CalendarDays','appointments')+act('Pacientët','Dosjet e pacientëve','UsersRound','patients','blue')+act('Raportet','Krijo dhe dërgo','FileText','reports','purple')+act('Recetat','Dërgo për miratim','ClipboardList','rx','orange')+'</div>')+'<div class="split">'+section('Agjenda e ditës',list(own('appointments').filter(a=>a.date===today),apRow),'appointments')+section('Raportet e fundit',list(data.reports.slice(-3).reverse(),repRow),'reports')+'</div>'+section('Orari i punës','<div class="card between"><div class="row">'+box('Clock')+'<div><b>08:00 – 16:00</b><p class="small">Menaxho disponueshmërinë.</p></div></div>'+btn('Menaxho','nav','schedule','secondary')+'</div>');
return heading('Paneli i barnatores','Simulim · Të gjitha pikat e barnatoreve',btn('Gjenero dokument','shopStart','','primary','FileText'))+'<div class="phoneBar">'+btn('Dokumentet e mia','nav','receipts','secondary','ClipboardList')+btn('Shto produkt','stock','','secondary','Plus')+'</div>'+inbox()+'<div class="grid four">'+stat(data.orders.filter(x=>x.status==='Në pritje').length,'Porosi të reja','ShoppingBag','orange')+stat(data.orders.filter(x=>x.status==='Gati').length,'Gati për tërheqje','CheckCircle2')+stat(data.inventory.length,'Produkte','Package','blue')+stat(data.inventory.filter(x=>x.stock<10).length,'Stok i ulët','TriangleAlert','orange')+'</div>'+section('Veprime të shpejta','<div class="grid four">'+act('Porositë','Përgatit rezervimet','ShoppingBag','orders')+act('Recetat','Nga mjekët','ClipboardList','rx','blue')+act('Inventari','Sasia dhe çmimet','Package','inventory','purple')+act('Statistikat','Analiza e shitjeve','ChartNoAxesColumn','stats','orange')+'</div>')+'<div class="split">'+section('Porositë aktuale',list(data.orders.slice().reverse(),orRow),'orders')+section('Stoku i ulët',list(data.inventory.filter(m=>m.stock<10),stockRow),'inventory')+'</div>'+section('Performanca',chart(),'stats')}
function content(){switch(page){case'smart':return smartPage();case'map':return mapPage();case'home':return smartHero()+phoneBar()+'<div class="fast">'+btn('Harta','nav','map','quiet','MapPin')+btn('Mesazhet','nav','messages','quiet','MessageCircle')+btn('Lajmet','nav','news','quiet','Newspaper')+'</div>'+home()+extraHome();case'doctors':return heading('Gjej mjekun','Kërko sipas emrit, specialitetit ose qytetit.')+search('Kërko mjek ose qytet…')+chips(['Të gjitha',...docs.map(d=>d[1])])+'<div class="grid three">'+docs.map((d,i)=>filter==='Të gjitha'||filter===d[1]?docCard(d,i):'').join('')+'</div>';
case'meds':return medPage();
case'appointments':return smRow(sb(role==='doctor'?'Radha':'Lista e pritjes','Tab',role==='doctor'?0:2))+heading('Terminet','Menaxho vizitat dhe statusin e kërkesave.',role==='patient'?btn('Termin i ri','nav','doctors','primary','Plus'):btn('Kalendari','nav','calendar','quiet'))+search('Kërko termin…')+chips(['Të gjitha','Në pritje','Konfirmuar','Përfunduar','Anuluar'])+list(filtered(own('appointments'),'status').slice().reverse(),apRow)+section('Përmbledhje',apChart());
case'patients':return heading('Pacientët','Dosjet dhe historiku i vizitave demo.')+search('Kërko pacient…')+list([...new Set(data.appointments.map(a=>a.patient))],n=>row('UserRound',n,'Historiku i vizitave',btn('Dosja','patient',n,'secondary')));
case'history':case'reports':return heading(role==='patient'?'Historiku im':'Raportet mjekësore','Raportet e vizitave dhe dokumentet përkatëse.',role==='doctor'?btn('Raport i ri','newreport','','primary','Plus'):'')+search('Kërko raport…')+list(own('reports').slice().reverse(),repRow)+(role==='patient'?section('Recetat e mia',list(own('rx'),rxRow)):'');
case'rx':return heading('Recetat elektronike','Recetat e dërguara nga mjeku.',role==='doctor'?btn('Recetë e re','newrx','','primary','Plus'):role==='pharmacy'?btn('Gjenero dokument','shopStart','','primary','FileText'):'')+list(own('rx').slice().reverse(),rxRow);
case'orders':return heading(role==='patient'?'Rezervimet e mia':'Porositë','Gjurmo statusin dhe kodin e tërheqjes.',role==='patient'?btn('Kërko barnat','nav','meds','primary'):'')+search('Kërko porosi…')+chips(['Të gjitha','Në pritje','Në përgatitje','Gati','Marrë','Anuluar'])+list(filtered(own('orders'),'status').slice().reverse(),orRow);
case'inventory':return stockPage();
case'stats':return heading('Statistikat','Përmbledhje e veprimeve demo.')+'<div class="grid three">'+stat(money(data.orders.filter(o=>o.status==='Marrë').reduce((s,o)=>s+o.price,0)),'Porosi të dorëzuara','Wallet')+stat(data.orders.filter(o=>o.status==='Marrë').length,'Porosi të mbyllura','ShoppingBag','blue')+stat(data.inventory.length,'Produkte','Package','purple')+'</div>'+section('Shitjet','<div class="grid two">'+salesChart()+orderChart()+inventoryChart()+'</div>')+section('Produktet',list(data.inventory.slice().sort((a,b)=>b.stock-a.stock),stockRow));
case'schedule':return heading('Orari dhe disponueshmëria','Blloko oraret ku nuk pranon termine.',btn('Blloko orar','block','','primary','Plus'))+'<div class="card"><h2>08:00 – 16:00</h2><p>E hënë – E premte</p></div>'+section('Bllokimet',list(data.blocked,b=>row('Clock',date(b.date),b.start+' – '+b.end+' · '+b.reason,btn('Hiq','unblock',b.id,'danger'))));
case'messages':{let cs=Object.keys(roles).filter(r=>r!==role);if(!cs.includes(contact))contact=cs[0];return heading('Mesazhet','Bisedat demonstruese mes roleve.')+'<div class="message-layout"><div class="card stack"><h3>Kontaktet</h3>'+cs.map(r=>btn(roles[r][1],'contact',r,contact===r?'secondary':'quiet',roles[r][2])).join('')+'</div><div class="card conversation"><div class="row">'+box(roles[contact][2])+'<div><b>'+E(roles[contact][1])+'</b><p class="small">Bisedë demo</p></div></div><div class="messages">'+data.messages.filter(m=>(m.from===role&&m.to===contact)||(m.from===contact&&m.to===role)).map(m=>'<div class="bubble '+(m.from===role?'own':'')+'">'+E(m.text)+'</div>').join('')+'</div><form class="composer" data-form="message"><input required name="text" aria-label="Mesazhi" placeholder="Shkruaj një mesazh demo…"><button class="primary" aria-label="Dërgo">'+ic('Send')+'</button></form></div></div>'}
case'profile':return preferences()+heading('Profili','Personalizo llogarinë demonstruese.')+'<div class="split"><div class="card stack"><div class="row">'+initials(person())+'<h2>'+E(person())+'</h2></div>'+form('profile',field('Emri demonstrues','name','text',person())+field('Qyteti','city','text',data.profiles[role]?.city||'Vushtrri'),'Ruaj')+'</div><div class="card stack"><h2>Modaliteti demo</h2><p>Llogaritë e provës vlejnë vetëm në këtë shfletues dhe ndajnë të njëjtat të dhëna demo. Mos përdor të dhëna personale. Të dhënat fiktive ruhen në këtë shfletues.</p>'+btn('Ndërro rolin','roles','','secondary')+btn('Dil nga llogaria','logout','','quiet')+btn('Rivendos demo','reset','','danger')+'</div></div>';
default:return extraContent();
}}
function navBtn(n){return '<button class="'+(page===n[0]?'active':'')+'" data-action="nav" data-id="'+n[0]+'">'+ic(n[2])+'<span>'+E(n[1])+'</span></button>'}
function render(){if(activeMap){activeMap.remove();activeMap=null}if(role==='guest'){visitorView();mobileMount();return}const ns=navs[role], mb=role==='patient'?['home','doctors','meds','appointments']:role==='doctor'?['home','appointments','patients','reports']:['home','orders','inventory','rx'];$('#app').innerHTML='<div class="shell"><aside class="sidebar"><button class="brand" data-action="nav" data-id="home"><img src="assets/icon192.png" alt=""><div>Mjeku<small>VOCADEV · UI/UX</small></div></button><div class="roles"><div class="small">Llogaritë demo</div>'+Object.entries(roles).map(([k,v])=>'<button data-action="role" data-id="'+k+'" class="'+(role===k?'active':'')+'">'+ic(v[2],18)+E(v[0])+'</button>').join('')+'</div><nav class="nav" aria-label="Navigimi">'+ns.map(navBtn).join('')+'</nav><div class="sidebarfoot"><p class="small">Prototip me të dhëna fiktive.</p><div style="height:9px"></div>'+btn('Dil nga llogaria','logout','','quiet','UserRound')+'</div></aside><div class="layout"><header class="topbar"><button class="brand" data-action="nav" data-id="home"><img src="assets/icon192.png" alt="">Mjeku</button><div class="searchbox">'+ic('Search',20)+'<input id="globalSearch" placeholder="Kërko në aplikacion…" aria-label="Kërkimi i shpejtë"></div><select class="role-select" id="roleSelect" aria-label="Llogaritë demo">'+Object.entries(roles).map(([k,v])=>'<option value="'+k+'" '+(role===k?'selected':'')+'>'+E(v[0])+'</option>').join('')+'</select>'+btn('Dil','logout','','link mobileonly')+'<button class="round mobileonly" data-action="quick" aria-label="Kërko">'+ic('Search',20)+'</button><button class="round bellbox" data-action="notices" aria-label="Njoftimet">'+ic('Bell')+(data.notices.some(n=>n.to===role&&!n.read)?'<i></i>':'')+'</button><button class="account row" data-action="nav" data-id="profile">'+initials(person())+'<div style="text-align:left"><b>'+E(person())+'</b><div class="small">'+E(roles[role][0])+' · Demo</div></div>'+ic('ChevronDown',18)+'</button></header><main>'+(page!=='home'?btn('Ballina','nav','home','link mobileonly','ChevronLeft'):'')+content()+'<div id="searchEmpty" hidden class="empty">Nuk u gjet rezultat.</div></main></div></div><nav class="mobile-nav" aria-label="Navigimi mobil">'+mb.map(p=>navBtn(ns.find(n=>n[0]===p))).join('')+'<button data-action="more" class="'+(!mb.includes(page)?'active':'')+'">'+ic('More')+'<span>Më shumë</span></button></nav>';mobileMount();applySearch();if(page==='map')drawMap()}
function applySearch(){let rs=[...document.querySelectorAll('.searchable')],n=0;for(const r of rs){let ok=r.dataset.search.includes(query.toLowerCase().trim());r.hidden=!ok;n+=ok?1:0}$('#searchEmpty').hidden=!rs.length||n>0}
const find=(k,id)=>data[k].find(x=>x.id===id);
function status(k,id,s){let o=find(k,id);if(k==='orders'&&s==='Anuluar'&&!['Marrë','Anuluar'].includes(o.status)){let m=find('inventory',o.med);if(m){updateStock(m,o.shop,o.quantity,'Anulim rezervimi')}}o.status=s;if(s==='Marrë')o.closed=stamp();notify(role==='patient'?(k==='orders'?'pharmacy':'doctor'):'patient',id+': '+s);close();render();toast('Statusi u përditësua.')}
function handle(a,id=''){if(/^sm[A-Z]/.test(a))return smartAction(a,id);if(mobileAction(a,id)||shopAction(a,id)||gate(a,id))return;switch(a){
case'nav':close();nav(id);break;case'role':close();changeRole(id);break;case'filter':filter=id;render();break;case'close':shopDraft=null;workingReport=null;close();break;
case'more':menu();break;
case'roles':modal('Llogaritë demo','<div class="stack">'+Object.entries(roles).map(([k,v])=>btn(v[0],'role',k,'secondary',v[2])).join('')+'</div>');break;
case'book':{let d=docs[id];modal('Rezervo termin','<div class="row" style="margin-bottom:16px">'+face(+id)+'<div><b>'+E(d[0])+'</b><p>'+E(d[1]+' · '+d[2])+'</p></div></div>'+form('book',hidden('doctor',d[0])+(+id===0?sel('Shërbimi','service',data.services.map(x=>x.name)):hidden('service','Konsultë'))+field('Data','date','date','2026-12-24','min="2026-12-22"')+sel('Ora','time',['09:00','10:30','13:00','14:30'])+ '<div class="info-note">Receta i shkon barnatores vetëm pasi ta miratosh ti.</div>'+area('Arsyeja e vizitës (demo)','reason','Kontroll rutinor'),'Dërgo kërkesën'));break}
case'appointment':{let x=find('appointments',id);modal('Detajet e terminit','<div class="stack">'+badge(x.status)+'<div class="card stack"><h3>'+E(x.doctor)+'</h3><p>Pacienti: '+E(x.patient)+'</p><p>'+E(date(x.date)+' · '+x.time)+'</p><p>'+E(x.reason)+'</p></div>'+(role==='patient'&&x.status==='Konfirmuar'?qrCard('MJEKU:A:'+id,'Trego QR-në te mjeku')+'<p>'+E(id)+'</p>':'')+visitActions(x)+mapBtn(cityOf(x.doctor))+(x.status==='Konfirmuar'?btn('Shto në kalendar (.ics)','ics',id,'quiet','CalendarDays'):'')+(role==='doctor'&&x.status==='Në pritje'?btn('Konfirmo','apptstatus',id+'|Konfirmuar'):'')+(role==='doctor'&&x.status==='Konfirmuar'?btn('Përfundo vizitën','apptstatus',id+'|Përfunduar'):'')+(role==='doctor'&&x.status==='Përfunduar'?btn('Krijo raport','visitReport',x.id):'')+(!linkedRx(id)&&!['Anuluar','Përfunduar'].includes(x.status)?btn('Anulo','apptstatus',id+'|Anuluar','danger'):'')+'</div>');break}
case'apptstatus':{
 const [key,next]=id.split('|'),a=own('appointments').find(x=>x.id===key);
 if(!a||role==='pharmacy')return;
 const ok=next==='Anuluar'?!linkedRx(key)&&['Konfirmuar','Në pritje'].includes(a.status):role==='doctor'&&((next==='Konfirmuar'&&a.status==='Në pritje')||(next==='Përfunduar'&&a.status==='Konfirmuar'));
 if(!ok){close();return toast('Statusi ka ndryshuar. Hape përsëri terminin.')}
 a.status=next;if(next==='Anuluar')for(const w of smartData().waiting.filter(x=>x.name===a.doctor)){w.slot=a.date+' · '+a.time;notify('patient','U lirua një orar · '+w.name+' · '+w.slot)}
 if(role==='patient'||a.patient==='Arta Berisha')data.notices.unshift({to:role==='patient'?'doctor':'patient',text:a.doctor+' · '+date(a.date)+' · '+a.time+' · '+next,action:'appointment',id:key});
 save();close();render();toast('Termini · '+next);
 if(next==='Konfirmuar')handle('appointment',key);
 break}
case'reserve':reserveAt(id);break;case'storeMeds':close();resetMeds();specificShop=id;medCity=storeOf(id).i;nav('meds');break;case'allStores':specificShop='';render();break;case'compare':compareStores(id);break;case'medClear':specificShop='';medField=medQuery='';medOrder='az';onlyHistory=false;render();break;
case'addLine':$('#rxLines').insertAdjacentHTML('beforeend',medicineLine(++lineNo));break;
case'removeLine':$('#rxLines input[name="item'+id+'"]').closest('.rxLine').remove();break;
case'rxGps':if(currentOffer?.id===id)locateRx(find('rx',id));break;
case'retryRx':if(currentOffer?.id===id)refreshProposal(find('rx',id),currentOffer.city,currentOffer.origin);break;
case'approveRx':case'declineRx':case'reopenRx':return dispatchChange(id,a);
case'dispatchStep':return dispatchOrder(id);
case'order':{let o=find('orders',id);if(o.rxId)return handle('rxdetail',o.rxId);let next={'Në pritje':'Në përgatitje','Në përgatitje':'Gati','Gati':'Marrë'}[o.status];modal('Rezervimi '+id,'<div class="stack">'+badge(o.status)+'<div class="card stack"><h2>'+E(o.item)+'</h2><p>'+E(o.patient+' · '+o.quantity+' copë')+'</p><b>'+money(o.price)+'</b><p>Pagesa: '+E(o.payment)+'</p></div>'+pickupCard(o)+(role==='patient'&&o.status==='Gati'?'<div class="info-note">Kodi demo i tërheqjes · <strong>'+E(o.code)+'</strong></div>':'')+'<b>'+E(shopTitle(o.shop))+'</b>'+(storeOf(o.shop)?out('Itinerari',routeTo(storeOf(o.shop).p)):mapBtn(0,true))+(role==='pharmacy'&&next?(next==='Marrë'?btn('Verifiko kodin','pickup',id,'primary','CheckCircle2'):btn('Shëno: '+next,'orderstatus',id+'|'+next)):'')+(!['Marrë','Anuluar'].includes(o.status)?btn('Anulo rezervimin','orderstatus',id+'|Anuluar','danger'):'')+(o.status==='Marrë'?btn('Faturë demo','receipt',id,'secondary'):'')+'</div>');break}
case'orderstatus':if(find('orders',id.split('|')[0])?.rxId)return dispatchOrder(id);status('orders',...id.split('|'));break;
case'patient':modal('Dosja e pacientit','<div class="stack"><div class="row">'+initials(id)+'<h2>'+E(id)+'</h2></div><h3>Vizitat</h3>'+list(data.appointments.filter(a=>a.patient===id),apRow)+'<h3>Raportet</h3>'+list(data.reports.filter(r=>r.patient===id),repRow)+btn('Raport i ri','newreport',id)+'</div>');break;
case'visitReport':{
 const visit=find('appointments',id);
 if(role==='doctor'&&visit){
 const spec=docs.find(d=>d[0]===visit.doctor)?.[1];
 startReport(visit.patient,specialtiesSQ.find(p=>p.name===spec)?.code||'FAM');
 $('#rDoctor').value=workingReport.doctor=visit.doctor;
 }
 break}
case'newreport':if(role==='doctor')startReport(id);break;
case'readyReport':if(role==='doctor')readyReport();break;
case'editTrial':if(role==='doctor')editReport();break;
case'printTrial':window.print();break;
case'publishDemoReport':deliverReport();break;
case'report':{let r=own('reports').find(x=>x.id===id);if(!r)return;if(r.structured)return reportPreview(r.structured);modal('Raporti '+id,'<div class="stack"><div class="card stack"><div class="row"><img width="36" src="assets/icon192.png" alt=""><b>'+E((data.templates.find(t=>t.name===r.template)?.clinic||'Klinika Demo')+' · Mjeku')+'</b></div><h2>'+E(r.title)+'</h2><p>'+E(r.patient+' · '+date(r.date))+'</p><p>Mjeku: '+E(r.doctor)+'</p><b>Diagnoza e shënuar</b><p>'+E(r.diagnosis)+'</p><b>Shënimet</b><p>'+E(r.notes)+'</p><p>Modeli: '+E(r.template)+'</p><p class="small">'+E(data.templates.find(t=>t.name===r.template)?.footer||'Dokument demonstrues')+'</p><div class="info-note">Raport fiktiv — jo dokument klinik i vlefshëm.</div></div>'+btn('Ruaj si PDF / Printo','print','','primary','FileDown')+'</div>');break}
case'print':window.print();break;
case'newrx':composeRx(id);break;
case'rxdetail':{let r=own('rx').find(x=>x.id===id);if(!r)return;if(r.lines)return dispatchDetail(r);modal('Receta '+id,'<div class="stack">'+badge(r.status)+'<div class="card stack"><h3>'+E(r.item)+'</h3><p>'+E(r.patient+' · '+r.doctor)+'</p><p>'+E(r.specialty||'')+'</p><p>'+E(r.note)+'</p><div class="info-note">'+E(r.pharmacy||'Barnatorja Vita')+' · Recetë fiktive. '+E(r.appointment||'')+'</div></div>'+(role==='patient'?btn('Kërko në barnatore','rxSearch',id,'secondary','Pill'):'')+(role==='pharmacy'&&r.status!=='Verifikuar'?btn('Shëno të verifikuar','rxstatus',id):'')+(data.guides[id]?'<div class="info-note">'+E(data.guides[id])+'</div>':'')+(role==='pharmacy'?btn('Shto shënim demo','guide',id,'secondary'):'')+'</div>');break}
case'rxSearch':specificShop='';medQuery=find('rx',id).item;medField='';onlyHistory=false;close();nav('meds');break;
case'rxstatus':{
 const r=find('rx',id);if(r?.lines||role!=='pharmacy'||r?.status!=='Dërguar')return;
 r.status='Verifikuar';
 for(const to of r.patient==='Arta Berisha'?['patient','doctor']:['doctor'])data.notices.unshift({to,text:'Barnatorja Vita verifikoi recetën '+id,action:'rxdetail',id});
 save();close();render();toast('Receta u verifikua.');break}
case'stock':stockDialog(id);break;
case'block':modal('Blloko orarin',form('block',field('Data','date','date','2026-12-24')+field('Nga','start','time','09:00')+field('Deri','end','time','12:00')+field('Arsyeja','reason','text','I padisponueshëm'),'Ruaj bllokimin'));break;
case'unblock':data.blocked=data.blocked.filter(b=>b.id!==id);save();render();toast('Bllokimi u hoq.');break;
case'contact':contact=id;render();break;
case'notices':data.notices.filter(n=>n.to===role).forEach(n=>n.read=true);save();render();modal('Njoftimet','<div class="stack">'+btn('Cilësimet e vibrimit','pulsePrefs','','secondary','Bell')+(data.notices.filter(n=>n.to===role).map(n=>'<div class="card row">'+box('Bell')+'<p>'+E(n.text)+'</p>'+(n.action?btn('Hap',n.action,n.id,'quiet'):'')+'</div>').join('')||'<div class="info-note">Nuk ka njoftime të reja. Veprimet e roleve shfaqen këtu.</div>')+'</div>');break;
case'reset':modal('Rivendos demonstrimin?','<div class="stack"><p>Fshihen vetëm ndryshimet fiktive në këtë shfletues.</p>'+btn('Po, rivendos','confirmreset','','danger')+btn('Anulo','close','','quiet')+'</div>');break;
case'confirmreset':for(const r of Object.keys(roles))try{localStorage.removeItem('mj-alerts-'+r)}catch{}shots=[];forgetGps();data=structuredClone(seed);extraInit();save();close();nav('home');toast('Demonstrimi u rivendos.');break;
default:deviceAction(a,id);extraAction(a,id);
}}
document.addEventListener('click',e=>{let b=e.target.closest('[data-action]');if(b)handle(b.dataset.action,b.dataset.id||'')});
document.addEventListener('change',e=>{if(e.target.id==='roleSelect'){const r=e.target.value;e.target.value=role;handle('role',r)}});
document.addEventListener('input',e=>{if(e.target.id==='pageSearch'){query=e.target.value;applySearch()}});
document.addEventListener('keydown',e=>{if(role==='guest')return;if(e.target.id==='globalSearch'&&e.key==='Enter')quickSearch(e.target.value);if(e.key==='Escape'&&!$('#modal').open&&page!=='home')nav('home')});
document.addEventListener('submit',e=>{let f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();if(role==='guest')return;let v=Object.fromEntries(new FormData(f)),msg='Ndryshimet u ruajtën.';
switch(f.dataset.form){
case'book':if(data.appointments.some(a=>a.doctor===v.doctor&&a.date===v.date&&a.time===v.time&&!['Anuluar','Përfunduar'].includes(a.status))||(v.doctor===docs[0][0]&&data.blocked.some(b=>b.date===v.date&&v.time>=b.start&&v.time<b.end))){toast('Ky orar nuk është i lirë.');return}data.appointments.push({id:uid('A'),patient:'Arta Berisha',...v,reason:(v.service?v.service+' · ':'')+v.reason,status:'Në pritje'});data.notices.unshift({to:'doctor',text:'Arta Berisha · '+v.doctor+' · '+date(v.date)+' · '+v.time,action:'appointment',id:data.appointments.at(-1).id});page='appointments';msg='Kërkesa për termin u dërgua.';break;
case'reserve':{let m=find('inventory',v.med),q=Number(v.quantity);if(!m||q<1||q>quantityAt(m,v.shop)||!Number.isInteger(q)){toast('Kontrollo sasinë në stok.');return}updateStock(m,v.shop,-q,'Rezervim produkti');data.orders.push({id:uid('B'),patient:'Arta Berisha',item:m.name,med:m.id,shop:v.shop,quantity:q,price:m.price*q,payment:v.payment,status:'Në pritje',code:String(Math.floor(1000+Math.random()*9000))});notify('pharmacy','Rezervim i ri · '+m.name+' · '+shopTitle(v.shop));page='orders';msg='Rezervimi u krijua.';break}
case'report':data.reports.push({id:uid('R'),doctor:docs[0][0],date:today,...v,status:'Dërguar'});notify('patient','Raport i ri: '+v.title);page='reports';msg='Raporti demo u dërgua.';break;
case'rx':if(!issueRx(v))return toast('Kontrollo emrat, sasitë dhe nëse vizita ka tashmë recetë.');page='rx';msg='Receta iu dërgua pacientit për miratim.';break;
case'stock':if(!saveItem(v))return toast('Kontrollo sasinë dhe nëse barkodi përdoret nga një produkt tjetër.');page='inventory';break;
case'block':if(v.end<=v.start){toast('Ora e përfundimit duhet të jetë pas fillimit.');return}data.blocked.push({id:uid('BL'),...v});break;
case'message':data.messages.push({from:role,to:contact,text:v.text.trim()});notify(contact,'Mesazh i ri nga '+roles[role][0]);msg='Mesazhi demo u dërgua.';break;
case'profile':data.profiles[role]=v;break;
default:{let result=extraSubmit(f.dataset.form,v);if(result===false)return;msg=result;}
}save();close();filter='Të gjitha';query='';render();toast(msg)});
const linkedRx = id => data.rx.find(r=>r.appointment===id);
function visitActions(a){
 const r=linkedRx(a.id);
 if(r)return btn('Hap recetën · '+r.status,'rxdetail',r.id,'secondary','ClipboardList');
 return role==='doctor'&&['Konfirmuar','Përfunduar'].includes(a.status)?btn('Shkruaj recetë','newrx',a.id,'primary','ClipboardList'):'';
}
function composeRx(id){
 if(role!=='doctor')return;
 const visits=own('appointments').filter(a=>['Konfirmuar','Përfunduar'].includes(a.status)&&!linkedRx(a.id)).reverse();
 if(!id)return modal('Zgjidh vizitën',list(visits,a=>row('CalendarDays',a.patient,a.doctor+' · '+date(a.date)+' · '+a.time,btn('Zgjidh','newrx',a.id)),'Konfirmo një termin për të shkruar recetë.')+btn('Terminet','nav','appointments','secondary'));
 const a=visits.find(x=>x.id===id);
 if(!a)return toast('Kontrollo statusin e terminit.');
 modal('Shkruaj recetë',form('rx',hidden('appointment',id)+
 '<div class="card"><h3>'+E(a.patient)+'</h3><p>'+E(a.doctor)+' · '+E(date(a.date))+' · '+E(a.time)+'</p></div>'+
 rxCatalog(a)+sb('Kontrollo emrat dhe alergjitë','Check',a.id)+'<div id="smCheck" role="status"></div>'+'<div id="rxLines" class="stack">'+medicineLine()+'</div>'+btn('Shto bar tjetër','addLine','','secondary','Plus')+
 area('Udhëzimi i mjekut (demo)','note')+
 '<div class="info-note">Pacienti e merr recetën dhe vendos nëse e dërgon në barnatore. Përdor vetëm të dhëna fiktive.</div>','Dërgo recetën'));
}
function issueRx(v){
 const a=find('appointments',v.appointment);
 if(role!=='doctor'||!a||!['Konfirmuar','Përfunduar'].includes(a.status)||linkedRx(a.id)||!v.item.trim()||!v.note.trim())return false;
 const lines=prescriptionLines(v);if(!lines)return false;
 const r={id:uid('RX'),appointment:a.id,patient:a.patient,doctor:a.doctor,date:today,lines,item:lines.map(l=>l.name).join(', '),specialty:v.specialty||docs.find(d=>d[0]===a.doctor)?.[1],historyItem:v.historyItem?.trim()||'',note:v.note.trim(),status:awaiting};
 data.rx.push(r);
 alertRx(r,'patient',a.doctor+' të dërgoi një recetë. Shiko dhe mirato barnatoren për tërheqje.');
 return true;
}
function inbox(){
 if(role==='doctor'){
 const pending=own('appointments').filter(a=>a.status==='Në pritje').reverse();
 return pending.length?section('Për konfirmim',list(pending.slice(0,3),apRow),'appointments'):'';
 }
 const rs=own('rx').filter(r=>r.appointment&&(role==='patient'||['Dërguar','Në përgatitje','Gati'].includes(r.status))).reverse();
 return rs.length?section(role==='patient'?'Recetat e mia':'Recetat për tërheqje',list(rs.slice(0,3),rxRow),'rx'):'';
}
window.addEventListener('storage',e=>{
 if(e.key!=='voca-mjeku-demo'||!e.newValue)return;
 data=JSON.parse(e.newValue);extraInit();render();
 checkAlerts();
});
render();

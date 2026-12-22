'use strict';
const compact=()=>typeof matchMedia==='function'&&matchMedia('(max-width:720px)').matches;
const pulseModes={off:'Pa vibrim',soft:'I lehtë',double:'I dyfishtë'};
function pulseChoice(){try{return localStorage.getItem('mj-pulse')||'double'}catch{return 'double'}}
function buzz(mode=pulseChoice()){
 if(mode==='off'||typeof navigator==='undefined'||!navigator.vibrate||document.hidden)return false;
 try{return navigator.vibrate(mode==='soft'?60:[95,65,120])}catch{return false}
}
function notificationSettings(){
 const choice=pulseChoice();
 return '<div class="pulseBox stack"><b>Vibrimi i njoftimeve</b><div class="accessTabs">'+Object.entries(pulseModes).map(([k,v])=>'<button data-action="pulseChoice" data-id="'+k+'" aria-pressed="'+(choice===k)+'">'+v+'</button>').join('')+'</div><p class="small" id="pulseResult" role="status">'+(typeof navigator!=='undefined'&&navigator.vibrate?'Për njoftimet e reja kur aplikacioni është i hapur.':'Ky shfletues nuk ofron vibrim. Njoftimet shfaqen në ekran.')+'</p>'+btn('Provo vibrimin','pulseTest','','secondary','Bell')+'</div>';
}
function checkAlerts(){
 if(role==='guest'||document.hidden)return;
 const key='mj-alerts-'+role,all=data.notices.filter(n=>n.to===role);
 let count=0;try{count=Number(localStorage.getItem(key)||0);localStorage.setItem(key,String(all.length))}catch{return}
 const n=all.slice(0,Math.max(0,all.length-count)).find(n=>!n.read);
 if(!n)return;
 buzz();toast(n.text);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkAlerts()});
function hubCards(){
 const cards=[];
 const push=(label,title,sub,icon,a,id)=>cards.push('<button class="pocketCard" data-action="'+a+'" data-id="'+E(id)+'"><span>'+ic(icon,19)+E(label)+'</span><strong>'+E(title)+'</strong><span>'+E(sub)+'</span></button>');
 if(role==='patient'){
  for(const o of own('orders').filter(o=>o.status==='Gati').reverse().slice(0,2))push('Gati për tërheqje',shopTitle(o.shop),'Hap kodin QR','Scan','order',o.id);
  for(const r of own('rx').filter(r=>r.status===awaiting).reverse().slice(0,2))push('Për miratim',r.doctor,'Shqyrto recetën','ClipboardList','rxdetail',r.id);
  for(const a of own('appointments').filter(a=>a.status==='Konfirmuar').sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,2))push('Termini · '+a.time,a.doctor,date(a.date)+' · QR','CalendarDays','appointment',a.id);
  push('Vizitë e re','Gjej mjekun','Zgjidh specialitetin dhe orarin','Stethoscope','nav','doctors');
 }else if(role==='doctor'){
  for(const a of own('appointments').filter(a=>a.status==='Në pritje').reverse().slice(0,3))push('Kërkesë për termin',a.patient,date(a.date)+' · '+a.time,'CalendarDays','appointment',a.id);
  push('Vizitat','Agjenda ime','Hap kalendarin','CalendarDays','nav','calendar');
  push('Dokumentet','Raport i ri','Zgjidh modelin e raportit','FileText','newreport','');
 }else{
  for(const o of own('orders').filter(o=>['Në pritje','Në përgatitje'].includes(o.status)).reverse().slice(0,3))push(o.status,o.patient,o.item,'ShoppingBag','order',o.id);
  push('Inventari','Kontrollo stokun','Shiko sasitë sipas pikës','Package','nav','inventory');
  push('Tërheqjet','Porositë gati','Verifiko QR-në e pacientit','Scan','scan','pickup');
 }
 return '<section class="pocket"><div class="between"><h2>Në fokus</h2><span class="small" id="cardIndex">1 / '+cards.length+'</span></div><div class="pocketRail">'+cards.join('')+'</div></section>';
}
function actionItems(){
 const items={
 guest:[['Skano barkodin','Scan','scan','product'],['Gjej mjekun','Stethoscope','nav','doctors'],['Fotografo','Camera','signin','patient:camera'],['Kërko barna','Pill','nav','meds'],['Provo raportin','FileText','tryReport',''],['Provo recetën','Store','shopStart','']],
 patient:[['Skano produkt','Scan','scan','product'],['Fotografo','Camera','capture',''],['Cakto termin','CalendarDays','nav','doctors'],['Recetat','ClipboardList','nav','rx'],['Harta','MapPin','nav','map'],['Mesazhet','MessageCircle','nav','messages']],
 doctor:[['Skano termin','Scan','scan','visit'],['Raport i ri','FileText','newreport',''],['Recetë e re','ClipboardList','newrx',''],['Pacientët','UsersRound','nav','patients'],['Kalendari','CalendarDays','nav','calendar'],['Mesazhet','MessageCircle','nav','messages']],
 pharmacy:[['Skano QR','Scan','scan','pickup'],['Barkodi','Camera','scan','product'],['Dokument i ri','FileText','shopStart',''],['Shto produkt','Package','stock',''],['Recetat','ClipboardList','nav','rx'],['Mesazhet','MessageCircle','nav','messages']]
 };
 return items[role].map(([label,icon,a,id])=>'<button data-action="'+a+'" data-id="'+id+'">'+box(icon)+'<span>'+label+'</span></button>').join('');
}
function dockHTML(){
 const tabs=role==='guest'?openPages:navs[role];
 const keys={patient:['home','appointments','meds'],guest:['home','doctors','map'],doctor:['home','appointments','patients'],pharmacy:['home','orders','inventory']}[role];
 const tab=i=>navBtn(tabs.find(n=>n[0]===keys[i]));
 return tab(0)+tab(1)+'<button data-action="pocketActions" class="hotKey" aria-label="Veprimet e shpejta"><i>'+ic('Plus',28)+'</i><span>Veprime</span></button>'+tab(2)+'<button data-action="pocketMore" class="'+(!keys.includes(page)?'active':'')+'">'+ic('More')+'<span>Më shumë</span></button>';
}
function mobileMount(){
 if(!compact())return;
 const dock=$('.mobile-nav');dock.innerHTML=dockHTML();
 dock.querySelectorAll('.active').forEach(el=>el.setAttribute('aria-current','page'));
 if(role!=='guest'){
  const bar=$('.topbar');
  bar.innerHTML='<button class="mobileIdentity" data-action="accountSheet">'+initials(person())+'<span><b>'+E(roles[role][0])+'</b><small>'+E(person())+'</small></span>'+ic('ChevronDown',16)+'</button>'+btn('','quick','','round','Search')+'<button class="round bellbox" data-action="notices" aria-label="Njoftimet">'+ic('Bell')+(data.notices.some(n=>n.to===role&&!n.read)?'<i></i>':'')+'</button>';
  bar.querySelector('[data-action="quick"]').setAttribute('aria-label','Kërko');
  if(page==='home'){
   const main=$('main');main.classList.add('compactHome');
   main.insertAdjacentHTML('afterbegin',hubCards());
   const rail=$('.pocketRail');
   rail.onscroll=()=>{$('#cardIndex').textContent=(1+Math.round(rail.scrollLeft/(rail.firstElementChild.offsetWidth+12)))+' / '+rail.children.length};
  }
 }
}
function morePhone(){
 const links=role==='guest'?openPages:navs[role];
 modal('Më shumë','<div class="pocketMenu">'+links.filter(x=>x[0]!=='home').map(n=>btn(n[1],'nav',n[0],'quiet',n[2])).join('')+'</div><div class="stack">'+(role==='guest'?btn('Kyçu','signin','','secondary'):btn('Llogaria ime','accountSheet','','secondary','UserRound'))+btn('Njoftimet dhe vibrimi','pulsePrefs','','secondary','Bell')+btn('Shto në ekranin kryesor','installInfo','','quiet','Plus')+'</div>');
}
function mobileAction(a,id){
 switch(a){
 case'pocketActions':modal('Veprimet e shpejta','<div class="quickTiles">'+actionItems()+'</div>');break;
 case'pocketMore':morePhone();break;
 case'accountSheet':if(role!=='guest')modal('Llogaria ime','<div class="stack">'+btn('Profili im','nav','profile','secondary','UserRound')+btn('Ndërro rolin','roles','','secondary')+btn('Dil nga llogaria','logout','','danger')+'</div>');break;
 case'pulsePrefs':modal('Njoftimet',notificationSettings());break;
 case'pulseChoice':
  try{localStorage.setItem('mj-pulse',id)}catch{return toast('Ruajtja nuk është e disponueshme.')}
  document.querySelectorAll('[data-action="pulseChoice"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===id)));
  $('#pulseResult').textContent='U zgjodh · '+pulseModes[id];break;
 case'pulseTest':$('#pulseResult').textContent=pulseChoice()==='off'?'Zgjidh një lloj vibrimi për ta provuar.':buzz()?'Kërkesa për vibrim iu dërgua pajisjes.':'Vibrimi nuk është i disponueshëm. Njoftimi shfaqet në ekran.';break;
 case'installInfo':modal('Shto në ekranin kryesor','<div class="stack">'+(installEvent?btn('Instalo Mjeku','install','','primary','Plus'):'')+'<b>iPhone · Safari</b><p>Hap menynë e ndarjes dhe zgjidh “Add to Home Screen”.</p><b>Android · Chrome</b><p>Në menynë me tri pika zgjidh “Add to Home screen” ose “Install app”, nëse shfaqet.</p><p class="small">Ky është prototip web me hyrje private. Për hartën dhe hapjen e faqes duhet internet.</p></div>');break;
 default:return false;
 }
 return true;
}
function sheetGrip(){
 if(!compact())return;
 const modalEl=$('#modal'),content=$('#modalBody');
 content.insertAdjacentHTML('afterbegin','<div class="sheetGrip" aria-hidden="true"><i></i></div>');
 const grip=content.firstElementChild;
 let y=0,dy=0;
 grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);y=e.clientY;dy=0};
 grip.onpointermove=e=>{if(!grip.hasPointerCapture(e.pointerId))return;dy=Math.max(0,e.clientY-y);modalEl.style.transform='translateY('+dy+'px)'};
 grip.onpointerup=e=>{modalEl.style.transform='';if(dy>85&&!content.querySelector('form,textarea,canvas'))handle('close')};
 grip.onpointercancel=()=>modalEl.style.transform='';
}
if(typeof matchMedia==='function'){
 matchMedia('(max-width:720px)').addEventListener?.('change',()=>render());
}

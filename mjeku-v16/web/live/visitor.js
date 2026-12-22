'use strict';
const openPages=[['home','Ballina','LayoutGrid'],['doctors','Mjekët','Stethoscope'],['meds','Barnat','Pill'],['map','Harta','MapPin'],['news','Lajmet','Newspaper']];
function welcome(){
 const service=(name,sub,icon,action,id,color='')=>'<button class="card visitService" data-action="'+action+'" data-id="'+id+'">'+box(icon,color)+'<strong>'+name+'</strong><p>'+sub+'</p></button>';
 return '<section class="hero intro"><div class="hero-inner"><h1>Gjej mjekun dhe cakto termin.</h1><p>Zgjidh mjekun sipas specialitetit ose qytetit. Kyçu kur të jesh gati për rezervim.</p>'+btn('Gjej mjekun','nav','doctors','primary','Search')+'</div></section>'+
 trialCards()+smartIntro()+
 section('Shërbimet','<div class="visitGrid">'+
 service('Terminet','Zgjidh mjekun dhe orarin e vizitës.','CalendarDays','nav','doctors')+
 service('Barnat','Shiko produktet dhe rezervo në barnatore.','Pill','nav','meds','blue')+
 service('Harta e Kosovës','Gjej klinikat dhe barnatoret pranë teje.','MapPin','nav','map','orange')+
 service('Dosja ime','Hap recetat dhe raportet e vizitave.','FileText','signin','patient:documents','purple')+'</div>')+
 '<div class="phoneBar">'+btn('Skano barkodin','scan','product','secondary','Scan')+btn('Fotografo dokument','signin','patient:camera','secondary','Camera')+'</div>'+newest();
}
function visitorView(){
 const links=openPages.map(navBtn).join('');
 $('#app').innerHTML='<div class="visitor"><header><div class="between"><button class="brand" data-action="nav" data-id="home"><img src="assets/icon192.png" alt="">Mjeku</button><nav aria-label="Shërbimet">'+links+'</nav>'+'<div class="guestAccess">'+btn('Regjistrohu','register','','link')+btn('Kyçu','signin','','primary')+'</div>'+'</div></header><main>'+(page==='home'?welcome():content())+'<div id="searchEmpty" class="empty" hidden>Nuk u gjet rezultat.</div><p class="small demoFoot">Prototip demonstrues · Rezervimet dhe llogaritë janë vetëm për provë.</p></main><nav class="mobile-nav" aria-label="Navigimi mobil">'+links+'</nav></div>';
 applySearch();if(page==='map')drawMap();
}
function chooseAccount(mode='login'){loginFor('patient',null,mode)}
function loginFor(r,intent,mode='login',email=''){
 if(demoRole16){r=demoRole16;mode='login';email=r+'@sample.invalid'}
 if(!Object.hasOwn(roles,r))return;
 const fresh=mode==='register',reset=mode==='recover',newPass=fresh||reset;
 const context=intent?.[0]==='book'?'Vazhdo rezervimin te '+(docs[intent[1]]?.[0]||'mjeku')+'.':intent?.[0]==='reserve'?'Vazhdo rezervimin e produktit të zgjedhur.':'';
 const tabs='<div class="accessTabs">'+['Kyçu','Regjistrohu'].map((name,i)=>'<button type="button" aria-pressed="'+(i===+fresh)+'" data-mode="'+(i?'register':'login')+'">'+name+'</button>').join('')+'</div>';
 const list=(demoRole16||intent)?'<div class="row">'+box(roles[r][2])+'<b>'+roles[r][0]+'</b></div>':'<div class="rolePick">'+Object.entries(roles).map(([key,v])=>'<button type="button" data-account="'+key+'" aria-pressed="'+(key===r)+'">'+ic(v[2],23)+E(v[0])+'</button>').join('')+'</div>';
 const pass=(title,name)=>field(title,name,'password','','autocomplete="'+(newPass?'new-password':'current-password')+'" minlength="10" maxlength="128" placeholder="Të paktën 10 karaktere"');
 const fields=(fresh?field(r==='pharmacy'?'Emri i barnatores':'Emri dhe mbiemri','name')+sel('Komuna','city',cities.map(x=>x[0]))+(r==='doctor'?sel('Specializimi','specialty',specialtiesSQ.map(x=>x.name)):'' ):'')+field('Emaili','email','email',email,'autocapitalize="none" autocomplete="username" maxlength="254" placeholder="emri@example.com"')+
 (reset?field('Kodi i rikthimit','backup','text','','autocomplete="off" spellcheck="false" maxlength="64" placeholder="Kodi i ruajtur gjatë regjistrimit"'):'')+
 pass(reset?'Fjalëkalimi i ri':'Fjalëkalimi','password')+(newPass?pass('Përsërit fjalëkalimin','repeat'):'')+
 '<label class="showPin"><input type="checkbox" id="pinVisible">Shfaq fjalëkalimin</label><p role="alert" id="accessError"></p>';
 modal(reset?'Rikthe fjalëkalimin':'Mjeku','<div class="accessForm stack">'+(demoRole16||reset?'':tabs)+list+(context?'<p>'+E(context)+'</p>':'')+
 '<p class="small">'+(demoRole16?'Provë private · Përdor vetëm të dhëna fiktive.':reset?'Përdor kodin e rikthimit ose kodin nga emaili.':'Përdor vetëm të dhëna prove. Profesionistët presin verifikimin nga operatori.')+'</p>'+
 form('access',fields,reset?'Ruaj fjalëkalimin e ri':fresh?'Krijo llogarinë':'Kyçu')+
 (demoRole16||fresh?'':'<button type="button" class="link" data-mode="'+(reset?'login':'recover')+'">'+(reset?'Kthehu te kyçja':'Harrove fjalëkalimin?')+'</button>')+'</div>');
 const f=$('form[data-form="access"]');
 if(demoRole16)f.elements.email.readOnly=true
 $('.accessForm').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.mode||b.dataset.account)loginFor(b.dataset.account||r,intent,b.dataset.mode||mode,f.elements.email.value);
 };
 $('#pinVisible').onchange=e=>{for(const n of ['password','repeat'])if(f.elements[n])f.elements[n].type=e.target.checked?'text':'password'};
 f.onsubmit=e=>{e.preventDefault();e.stopPropagation();access16(f,r,mode,intent)};
 if(reset)f.append(makeButton16('Kërko kod me email',()=>mailCode(f,r)));
 f.append(makeButton16('Verifiko emailin',()=>verify16(f,r)));
}
function gate(a,id){
 if(role==="guest"&&trialAction(a,id))return true;
 if(a==='logout'){shopDraft=null;workingReport=null;shots=[];resetMeds();close();role='guest';kind='Klinika';nav('home');return true}
 if(a==='register'){chooseAccount('register');return true}
 if(a==='signin'||a==='role'){
  const [r,target]=id.split(':');
  if(target==='camera')loginFor('patient',['capture','']);else if(!r)chooseAccount();else if(r===role){close();nav('home')}else loginFor(r,target?['nav',target]:null);
  return true;
 }
 if(role!=='guest')return false;
 if(a==='nav'&&openPages.some(p=>p[0]===id)||a==='filter'&&id!=='Të ruajtura'||['scan','liveScan','pickScan','typedScan','sampleCode','storeMeds','allStores','compare','medClear','close','mapview','town','mapkind','gps','forgetgps','placeFilter','morePlaces','clearPlaces','placeInfo','focusPlace','sharenews'].includes(a))return false;
 if(['book','favorite','reserve','requestnew','bookmark'].includes(a))loginFor('patient',[a,id]);
 else chooseAccount();
 return true;
}

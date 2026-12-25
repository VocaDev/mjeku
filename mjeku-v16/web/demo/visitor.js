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
async function demoHash(value,salt){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(value),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:600000},key,256);
 return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
function loginFor(r,intent,mode='login',email=''){
 if(!Object.hasOwn(roles,r))return;
 const fresh=mode==='register',reset=mode==='recover',newPass=fresh||reset;
 const context=intent?.[0]==='book'?'Vazhdo rezervimin te '+docs[intent[1]][0]+'.':intent?.[0]==='reserve'?'Vazhdo rezervimin e produktit të zgjedhur.':'';
 const tabs='<div class="accessTabs">'+['Kyçu','Regjistrohu'].map((name,i)=>'<button type="button" aria-pressed="'+(i===+fresh)+'" data-mode="'+(i?'register':'login')+'">'+name+'</button>').join('')+'</div>';
 const list=intent?'<div class="row">'+box(roles[r][2])+'<b>'+roles[r][0]+'</b></div>':'<div class="rolePick">'+Object.entries(roles).map(([key,v])=>'<button type="button" data-account="'+key+'" aria-pressed="'+(key===r)+'">'+ic(v[2],23)+E(v[0])+'</button>').join('')+'</div>';
 const pass=(title,name)=>field(title,name,'password','','autocomplete="'+(newPass?'new-password':'current-password')+'" minlength="10" maxlength="128" placeholder="Të paktën 10 karaktere"');
 const fields=field('Emaili','email','email',email,'autocapitalize="none" autocomplete="username" maxlength="254" placeholder="emri@example.com"')+
 (reset?field('Kodi i rikthimit','backup','text','','autocomplete="off" spellcheck="false" maxlength="64" placeholder="Kodi i ruajtur gjatë regjistrimit"'):'')+
 pass(reset?'Fjalëkalimi i ri':'Fjalëkalimi','password')+(newPass?pass('Përsërit fjalëkalimin','repeat'):'')+
 '<label class="showPin"><input type="checkbox" id="pinVisible">Shfaq fjalëkalimin</label><p role="alert" id="accessError"></p>';
 modal(reset?'Rikthe fjalëkalimin':'Mjeku','<div class="accessForm stack">'+(reset?'':tabs)+list+(context?'<p>'+E(context)+'</p>':'')+
 '<p class="small">'+(reset?'Përdor kodin njëpërdorimësh për këtë rol në të njëjtin shfletues. Nuk dërgohet email.':'Demo lokale me të dhëna të përbashkëta. Përdor email dhe fjalëkalim prove. Nëse ke përdorur PIN, regjistrohu një herë me email.')+'</p>'+
 form('access',fields,reset?'Ruaj fjalëkalimin e ri':fresh?'Krijo llogarinë':'Kyçu')+
 (fresh?'':'<button type="button" class="link" data-mode="'+(reset?'login':'recover')+'">'+(reset?'Kthehu te kyçja':'Harrove fjalëkalimin?')+'</button>')+'</div>');
 const f=$('form[data-form="access"]');
 $('.accessForm').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.mode||b.dataset.account)loginFor(b.dataset.account||r,intent,b.dataset.mode||mode,f.elements.email.value);
 };
 $('#pinVisible').onchange=e=>{for(const n of ['password','repeat'])if(f.elements[n])f.elements[n].type=e.target.checked?'text':'password'};
 f.onsubmit=async e=>{
  e.preventDefault();e.stopPropagation();
  const err=$('#accessError'),submit=f.querySelector('button'),password=f.elements.password.value,mail=f.elements.email.value.trim().toLowerCase();
  if(submit.disabled)return;
  err.textContent='';
  if(!mail||password.length<10)return err.textContent='Shkruaj emailin dhe fjalëkalimin me të paktën 10 karaktere.';
  if(newPass&&password!==f.elements.repeat.value)return err.textContent='Fjalëkalimet nuk përputhen.';
  const key='mj-account-v2:'+r+':'+mail;
  const enter=()=>{close();changeRole(r);if(intent)handle(...intent)};
  submit.disabled=true;
  try{
   const old=localStorage.getItem(key),record=old&&JSON.parse(old);
   if(fresh&&record)return err.textContent='Ky email është regjistruar për këtë rol. Zgjidh Kyçu.';
   if(reset){
    const backup=f.elements.backup.value.replace(/[\s-]/g,'').toLowerCase();
    if(!record||await demoHash(backup,record.salt+'-reset')!==record.backup)return err.textContent='Kontrollo rolin, emailin dhe kodin e rikthimit.';
   }else if(!fresh){
    if(!record||await demoHash(password,record.salt)!==record.hash)return err.textContent='Emaili ose fjalëkalimi është i pasaktë për këtë rol.';
    if(f.isConnected&&$('#modal').open&&localStorage.getItem(key)===old)enter();
    return;
   }
   const salt=crypto.randomUUID(),code=crypto.randomUUID().replaceAll('-','');
   const hash=await demoHash(password,salt),backup=await demoHash(code,salt+'-reset');
   if(!f.isConnected||!$('#modal').open)return;
   modal('Ruaj kodin e rikthimit','<div class="stack"><b>'+E(roles[r][0])+' · '+E(mail)+'</b><p>Ruaje këtë kod në një vend të sigurt. Shfaqet vetëm tani dhe përdoret një herë nëse harron fjalëkalimin.</p><code class="backupKey">'+code.match(/.{4}/g).join('-')+'</code><button type="button" class="quiet" id="copyKey">Kopjo kodin</button><p class="small">Ndryshimi ruhet vetëm kur konfirmon më poshtë.</p><p role="alert" id="keyError"></p><button class="primary" id="saveKey">E ruajta kodin · '+(reset?'Kthehu te kyçja':'Vazhdo')+'</button></div>');
   $('#copyKey').onclick=async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(code);b.textContent='Kodi u kopjua'}catch{b.textContent='Përzgjidhe kodin dhe kopjoje manualisht'}};
   $('#saveKey').onclick=()=>{
    try{
     if(localStorage.getItem(key)!==old)return loginFor(r,intent,'login',mail);
     localStorage.setItem(key,JSON.stringify({salt,hash,backup}));
    }catch{return $('#keyError').textContent='Ruajtja lokale nuk është e disponueshme.'}
    $("#modalBody").innerHTML='';
    if(reset){loginFor(r,intent,'login',mail);toast('Fjalëkalimi u ndryshua. Kyçu përsëri.')}else enter();
   };
  }catch{err.textContent='Kërkohet HTTPS dhe ruajtje lokale në shfletues.'}
  finally{submit.disabled=false}
 };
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

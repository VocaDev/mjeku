'use strict'
const $=s=>document.querySelector(s),app=$('#app'),dialog=$('#dialog')
const E=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=n=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(paths[n]||paths.Circle)+'</svg>'
const B=(label,a,id='',c='',i='')=>'<button type="button" data-a="'+a+'" data-id="'+E(id)+'" class="'+c+'">'+(i?icon(i):'')+E(label)+'</button>'
const input=(label,name,type='text',value='',attrs='')=>'<label>'+E(label)+'<input required type="'+type+'" name="'+name+'" value="'+E(value)+'" '+attrs+'></label>'
const select=(label,name,opts)=>'<label>'+E(label)+'<select name="'+name+'" required>'+Object.entries(opts).map(([k,v])=>'<option value="'+E(k)+'">'+E(v)+'</option>').join('')+'</select></label>'
const area=(label,name,max=1500)=>'<label>'+label+'<textarea name="'+name+'" maxlength="'+max+'" required></textarea></label>'
const form=(name,body,send,id='')=>'<form data-action="'+name+'" data-id="'+id+'">'+body+'<p id="failure" role="alert"></p><button>'+send+'</button></form>'
const card=h=>'<section class="stack card">'+h+'</section>',row=h=>'<div class="row">'+h+'</div>',tag=t=>'<span class="tag">'+E(t)+'</span>'
const p=s=>'<p>'+E(s)+'</p>',small=s=>'<small>'+E(s)+'</small>',grid=arr=>arr.length?'<div class="grid">'+arr.join('')+'</div>':card(small('Nuk ka ende të dhëna këtu.'))
const logo='<div class="brand"><img src="assets/icon192.png" alt="">Mjeku</div>'
const roles={patient:'Pacient',doctor:'Mjek',pharmacy:'Barnatore'},labels={pending:'Në pritje',confirmed:'Konfirmuar',completed:'Përfunduar',cancelled:'Anuluar',offered:'Pret miratimin',approved:'Në përgatitje',declined:'Refuzuar',ready:'Gati për tërheqje',collected:'Marrë'}
let S,A,token='',page='home',mode='login',role='patient',mail='',timer,last,revision=0,verifyHint=false
const native=window.Capacitor?.isNativePlatform?.(),preview=window.MJEKU_PREVIEW===true
function toast(s){clearTimeout(timer);$('#toast').textContent=s;timer=setTimeout(()=>$('#toast').textContent='',4200)}
function modal(title,h){dialog.innerHTML='<div class="stack"><div class="row space"><h2>'+E(title)+'</h2>'+B('Mbyll','close','','plain')+'</div>'+h+'</div>';dialog.showModal()}
async function api(path,b){
 if(native&&!window.MJEKU_API)throw Error('Cakto adresën HTTPS përpara ndërtimit të aplikacionit.')
 const res=await fetch((native?window.MJEKU_API:'')+'/api/'+path,{method:b?'POST':'GET',headers:{...(b?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(b),cache:'no-store'})
 const out=await res.json()
 if(!res.ok){if(res.status===401&&path==='state'){S=null;token='';dialog.close();auth();return}throw Error(out.error||'Kërkesa dështoi.')}
 return out
}
function auth(){
 const reg=mode==='register',reset=mode==='reset',verify=mode==='verify'
 const title=reg?'Krijo llogari':reset?'Rikthe fjalëkalimin':verify?'Verifiko emailin':'Mirë se erdhe'
 app.innerHTML='<header>'+logo+tag('Version prove')+'</header><div class="split"><section class="hero"><small>KUJDESI IM</small><h1>Një vend për vizitat dhe recetat.</h1><p>Pacienti cakton termin, mjeku konfirmon vizitën dhe barnatorja përgatit porosinë pas miratimit.</p>'+(native?'':'<a class="tag" href="/demo/">Eksploro prototipin lokal ↗</a>')+'</section>'+
 card('<h2>'+title+'</h2>'+row(Object.entries(roles).map(([k,v])=>B(v,'role',k,role===k?'':'light')).join(''))+
 form(mode,(reg?input(role==='pharmacy'?'Emri i barnatores':'Emri dhe mbiemri','name')+select('Komuna','city',cities.map(c=>c[0]))+(role==='doctor'?input('Specializimi','specialty'):''):'')+
 input('Emaili','email','email',mail,'autocomplete="username"')+
 (reset?input('Kodi i rikthimit','code')+B('Kërko kod me email','forgot','','light'):'')+
 (verify?input('Kodi nga emaili','code','text','','autocomplete="one-time-code"'):
 input(reset?'Fjalëkalimi i ri':'Fjalëkalimi','password','password','','minlength="10" maxlength="128" autocomplete="'+(reg||reset?'new':'current')+'-password"')+
 (reg||reset?input('Përsërit fjalëkalimin','repeat','password','','autocomplete="new-password"'):'')+small('Minimumi 10 karaktere. Vetëm për prova me të dhëna fiktive.')),
 reg?'Regjistrohu':reset?'Ndrysho fjalëkalimin':verify?'Verifiko':'Kyçu')+row(reg||reset||verify?B('Kthehu te kyçja','mode','login','light'):B('Regjistrohu','mode','register','light')+B('Harrove fjalëkalimin?','mode','reset','plain')+(verifyHint?B('Verifiko emailin','mode','verify','plain'):'')) )+'</div>'
}
const money=n=>(n/100).toFixed(2)+' €',date=s=>new Date(s).toLocaleString('sq-AL',{dateStyle:'medium',timeStyle:'short'})
const nav=()=>[['home','Ballina','LayoutGrid'],role==='pharmacy'?['stock','Stoku','Package']:['visits','Terminet','CalendarDays'],['rx','Recetat','ClipboardList'],['chat','Biseda','MessageCircle'],['me','Profili','UserRound']]
function visits(){
 return grid(S.visits.map(v=>{
 const doctor=role==='doctor',prescribed=S.rx.some(r=>r.visit===v.id)
 return card(tag(labels[v.status])+'<h3>'+E(doctor?v.patient_name:v.doctor_name)+'</h3>'+small(date(v.slot))+p(v.reason)+(v.report?'<b>Raporti</b>'+p(v.report):'')+row(
 (doctor&&v.status==='pending'?B('Konfirmo','confirm',v.id):'')+
 (doctor&&v.status==='confirmed'?B('Raporti','report',v.id):'')+
 (doctor&&!prescribed&&['completed','confirmed'].includes(v.status)?B('Shkruaj recetë','prescribe',v.id,'light'):'')+
 (!prescribed&&['pending','confirmed'].includes(v.status)?B('Anulo','cancel',v.id,'warn'):'')+
 B('Mesazh','message',doctor?v.patient:v.doctor,'plain')))
 }))
}
function recipes(){
 return grid(S.rx.map(r=>card(tag(labels[r.status])+'<h3>'+E(role==='patient'?r.doctor_name:r.patient_name)+'</h3>'+r.items.map(x=>p(x.qty+' × '+x.product)).join('')+small(r.instructions)+
 (r.shop_name?p(r.shop_name+' · '+money(r.total)):'')+
 (role==='patient'&&r.status==='offered'?(r.offer?'<b>Oferta më e afërt me stok të plotë</b>'+p(r.offer.name+' · '+r.offer.city+' · '+r.offer.km.toFixed(1)+' km · '+money(r.offer.cents))+small('Largësi në vijë ajrore nga pika e profilit. Vetëm pas miratimit i dërgohet barnatores.')+B('Mirato dhe rezervo','approve',r.id):small('Asnjë barnatore nuk ka të gjithë artikujt. Provo më vonë.'))+B('Refuzo','decline',r.id,'warn'):'')+
 (role==='pharmacy'&&r.status==='approved'?B('Gati · Njofto pacientin','ready',r.id):'')+(role==='pharmacy'&&r.status==='ready'?B('Konfirmo dorëzimin','collect',r.id):'')+
 (role==='patient'&&r.shop?B('Pyet barnatoren','message',r.shop,'light'):role!=='patient'?B('Mesazh','message',r.patient,'light'):'')
 )))
}
function directory(){
 return '<h2>Mjekët</h2>'+grid(S.people.filter(d=>d.role==='doctor').map(d=>card('<span class="icon">'+icon('Stethoscope')+'</span><h3>'+E(d.name)+'</h3>'+small(d.specialty+' · '+d.city)+B('Cakto termin','book',d.id))))+
 '<h2>Kërko në barnatore</h2><input type="search" id="search" placeholder="Emri i barit ose qyteti" aria-label="Kërko barna">'+stock()
}
function stock(){
 return grid(S.stock.filter(x=>role==='pharmacy'?x.shop===S.user.id:x.amount>0).map(m=>{
 const s=S.people.find(x=>x.id===m.shop)
 return card(tag(m.amount+' në stok')+'<h3>'+E(m.product)+'</h3>'+p(money(m.price))+(role==='pharmacy'?B('Redakto','stock',m.product,'light'):small(s.name+' · '+s.city)))
 }))
}
function render(){
 role=S.user.role
 const home=page==='home',unseen=S.events.filter(e=>!e.seen).length
 let h=''
 const waiting=role!=='patient'&&S.user.verification!=='verified'
 if(home)h=(waiting?card('<h2>Profili pret verifikimin</h2>'+p('Operatori kontrollon licencën dhe të dhënat profesionale. Deri atëherë profili nuk shfaqet te pacientët dhe veprimet profesionale janë të mbyllura.')):'')+'<section class="hero"><small>'+roles[role].toUpperCase()+' · '+E(S.user.city)+'</small><h1>Mirë se erdhe, '+E(S.user.name)+'</h1>'+p(role==='pharmacy'?S.rx.filter(r=>r.status==='approved').length+' receta për përgatitje':S.visits.filter(v=>v.status==='pending').length+' termine në pritje')+B(role==='pharmacy'?'Hap recetat':'Shiko terminet','nav',role==='pharmacy'?'rx':'visits')+'</section>'+
 (role==='patient'?directory():role==='doctor'?'<h2>Vizitat</h2>'+visits():'<h2>Recetat</h2>'+recipes())
 if(page==='visits')h='<h2>Terminet</h2>'+(role==='patient'?row(B('Gjej mjek','nav','home')):'')+visits()
 if(page==='rx')h='<h2>Recetat</h2>'+recipes()
 if(page==='stock')h=row(B('Shto produkt','stock'))+stock()
 if(page==='chat')h='<h2>Mesazhet</h2>'+small('Nis bisedën nga termini ose receta.')+grid(S.messages.map(m=>{
 const to=m.sender===S.user.id?m.recipient:m.sender
 const name=S.people.find(x=>x.id===to)?.name||[...S.visits,...S.rx].find(x=>x.patient===to)?.patient_name
 return card(tag(m.sender===S.user.id?'Për '+name:'Nga '+name)+p(m.body)+small(date(m.created))+B('Përgjigju','message',to,'light'))
 }))
 if(page==='events')h=row(B('Shënoji si të lexuara','seen'))+grid(S.events.map(e=>card(tag(e.seen?'Lexuar':'E re')+p(e.body)+small(date(e.created)))))
 if(page==='me')h=card('<h2>'+E(S.user.name)+'</h2>'+p(roles[role]+' · '+S.user.city)+small('Pika e llogaritjes · '+S.user.lat.toFixed(4)+', '+S.user.lng.toFixed(4))+
 (role!=='doctor'?B('Përditëso koordinatat','location','','light','MapPin'):'')+B('Dil nga llogaria','logout','','warn'))+
 '<h2>Siguria</h2><div id="security">'+security()+'</div>'+
  '<h2>Ditari privat</h2>'+row(B('Shto shënim','journal'))+grid(S.journal.map(j=>card(tag(j.kind)+p(j.body)+small(date(j.created)))))
 if(page==='me'&&!A)loadSecurity()
 app.innerHTML='<header>'+logo+row(B('Rifresko','refresh','','plain')+B(String(unseen),'nav','events','light','Bell'))+'</header><div class="stack">'+h+small('Mjedis prove · Përdor vetëm të dhëna fiktive.')+'</div><nav>'+nav().map(([k,t,i])=>B(t,'nav',k,page===k?'light':'plain',i)).join('')+'</nav>'
}
const verification={pending:'Në pritje të verifikimit',verified:'I verifikuar',rejected:'I refuzuar'}
// "Chrome · Android" instead of the whole user agent.
function device(ua){
 if(!ua)return "Pajisje pa emër"
 const browser=/Edg\//.test(ua)?"Edge":/Firefox\//.test(ua)?"Firefox":/Chrome\//.test(ua)?"Chrome":/Safari\//.test(ua)?"Safari":/node/i.test(ua)?"Node":"Shfletues"
 const system=/Android/.test(ua)?"Android":/iPhone|iPad/.test(ua)?"iOS":/Windows/.test(ua)?"Windows":/Mac OS/.test(ua)?"macOS":/Linux/.test(ua)?"Linux":""
 return browser+(system?" · "+system:"")
}
function security(){
 if(!A)return small('Duke ngarkuar…')
 const others=A.sessions.filter(s=>!s.current).length
 return card((role!=='patient'?tag(verification[A.verification]):'')+p('Emaili · '+A.email+(A.emailVerified?' · i verifikuar':A.mail?' · i paverifikuar':''))+
  (!A.emailVerified&&A.mail?row(B('Dërgo kodin','send-code','','light')+B('Fut kodin','verify-code','','plain')):'')+
  row(B('Ndrysho fjalëkalimin','password','','light','KeyRound')+(others?B('Mbyll pajisjet e tjera ('+others+')','revoke-others','','warn'):'')))+
  '<h3>Pajisjet e kyçura</h3>'+grid(A.sessions.map(s=>card((s.current?tag('Kjo pajisje'):'')+p(device(s.agent))+small('Aktive '+date(s.last_seen)+' · kyçur '+date(s.created))+(s.current?'':B('Mbyll','revoke',s.id,'warn')))))+
  '<h3>Kyçjet e fundit</h3>'+grid(A.logins.slice(0,5).map(l=>card(tag(l.success?'E suksesshme':'E dështuar')+small(date(l.created))+p(device(l.agent)))))
}
async function loadSecurity(){
 try{A=await api('account')}catch(e){A=null;return toast(e.message)}
 const el=$('#security');if(el)el.innerHTML=security()
}
async function refresh(){
 const rev=++revision,s=await api('state')
 if(!s||rev!==revision)return
 S=s;last=S.events[0]?.id;render()
}
const line=()=>'<div class="line"><input aria-label="Produkti" list="products" name="product" required placeholder="Produkti"><input aria-label="Sasia" name="qty" required min="1" max="1000" type="number" value="1">'+B('×','remove','','warn')+'</div>'
function coords(lat,lng){return input('Gjerësia','lat','number',lat,'step="any" min="-90" max="90"')+input('Gjatësia','lng','number',lng,'step="any" min="-180" max="180"')}
async function act(b){
 const {a,id}=b.dataset
 if(a==='close')return dialog.close()
 if(a==='mode'||a==='role'){mail=$('[name=email]')?.value||'';if(a==='mode')mode=id;else role=id;return auth()}
 if(a==='forgot'){await api('auth/forgot',{email:$('[name=email]').value,role});return toast('Nëse llogaria ekziston, kontrollo emailin.')}
 if(a==='nav'){page=id;A=null;render();window.scrollTo(0,0);return}
 if(a==='refresh')return refresh()
 if(a==='logout'){await api('auth/logout',{});token='';S=null;A=null;revision++;mode='login';page='home';if(preview){history.replaceState(null,'','/');return prova()}return auth()}
 if(a==='password')return modal('Ndrysho fjalëkalimin',form(a,input('Fjalëkalimi aktual','current','password','','autocomplete="current-password"')+input('Fjalëkalimi i ri','password','password','','minlength="10" maxlength="128" autocomplete="new-password"')+input('Përsërit fjalëkalimin','repeat','password','','autocomplete="new-password"')+small('Pajisjet e tjera do të duhet të kyçen përsëri.'),'Ruaj'))
 if(a==='verify-code')return modal('Verifiko emailin',form(a,input('Kodi nga emaili','code','text','','autocomplete="one-time-code"'),'Verifiko'))
 if(a==='send-code'){await api('account/verify-email',{});return toast('Kodi u dërgua në email.')}
 if(a==='revoke'||a==='revoke-others'){
  if(!confirm(a==='revoke'?'Ta mbyll këtë sesion?':'Të mbyllen të gjitha pajisjet e tjera?'))return
  await api('account/'+a,a==='revoke'?{id}:{});await loadSecurity();return toast('Sesioni u mbyll.')
 }
 if(a==='book')return modal('Cakto termin',form(a,input('Data dhe ora lokale','slot','datetime-local')+area('Arsyeja e vizitës','reason',500),'Dërgo kërkesën',id))
 if(a==='report')return modal('Përfundo vizitën',form(a,area('Anamneza','history')+area('Vlerësimi','assessment')+area('Plani','plan'),'Ruaj dhe dërgo raportin',id))
 if(a==='prescribe')return modal('Recetë prove',form(a,small('Zgjidh emrin dhe paketimin e saktë të produktit nga stoku.')+'<datalist id="products">'+[...new Set(S.stock.map(m=>m.product))].map(n=>'<option>'+E(n)+'</option>').join('')+'</datalist><div id="lines" class="stack">'+line()+'</div>'+B('Shto produkt','add','','light')+area('Udhëzime demo','instructions'),'Dërgo pacientit',id))
 if(a==='add'){if($('#lines').children.length<20)$('#lines').insertAdjacentHTML('beforeend',line());return}
 if(a==='remove'){if($('#lines').children.length>1)b.parentElement.remove();return}
 if(a==='message')return modal('Mesazh',form(a,area('Mesazhi','body'),'Dërgo',id))
 if(a==='journal')return modal('Shënim privat',form(a,select('Kategoria','kind',{'Matje':'Matje','Terapi':'Terapi','Shënim':'Shënim'})+area('Përmbajtja','body'),'Ruaj'))
 if(a==='location')return modal('Pika e llogaritjes',form(a,small('Fillimisht përdoret qendra e komunës. Pikat e barnatoreve janë të dukshme në katalog. Përdor vetëm koordinata prove.')+coords(S.user.lat,S.user.lng)+B('Përdor GPS','gps','','light'),'Ruaj'))
 if(a==='gps')return navigator.geolocation.getCurrentPosition(({coords})=>{if(dialog.open&&$('[name=lat]')){$('[name=lat]').value=coords.latitude;$('[name=lng]').value=coords.longitude}},()=>error(Error('Nuk u mor lokacioni.')))
 if(a==='stock'){
  const m=S.stock.find(x=>x.shop===S.user.id&&x.product===id)
  return modal('Stoku',form(a,input('Produkti · përfshi dozën dhe paketimin','product','text',id,id?'readonly':'')+input('Sasia','amount','number',m?.amount??0,'min="0"')+input('Çmimi për paketë në €','price','number',(m?.price??0)/100,'min="0" step=".01"'),'Ruaj',id))
 }
 if(['decline','cancel','collect','approve'].includes(a)&&!confirm('E konfirmon këtë veprim?'))return
 const offer=S.rx.find(r=>r.id===id)?.offer
 await api(a,a==='collect'?{id,code:prompt('Kodi i pacientit')}:a==='approve'?{id,shop:offer.id,cents:offer.cents}:{id})
 await refresh();toast('U ruajt.')
}
async function send(f){
 const {action:a,id}=f.dataset,d=new FormData(f),v=Object.fromEntries(d)
 if(a==='password'){
  if(v.password!==v.repeat)throw Error('Fjalëkalimet nuk përputhen.')
  await api('account/password',{current:v.current,password:v.password});dialog.close();await loadSecurity();return toast('Fjalëkalimi u ndryshua.')
 }
 if(a==='verify-code'){await api('auth/verify-email',{email:A.email,role,code:v.code});dialog.close();await loadSecurity();return toast('Emaili u verifikua.')}
 if(['register','login','reset','verify'].includes(a)){
  mail=v.email;v.role=role
  if(a==='verify'){await api('auth/verify-email',v);mode='login';verifyHint=false;auth();return toast('Emaili u verifikua. Tani kyçu.')}
  if(a!=='login'&&v.password!==v.repeat)throw Error('Fjalëkalimet nuk përputhen.')
  delete v.repeat
  if(a==='register')[v.city,v.lat,v.lng]=cities[v.city]
  let res
  try{res=await api('auth/'+a,v)}catch(e){if(/Verifiko emailin/.test(e.message)){verifyHint=true;auth()}throw e}
  mode='login';page='home'
  if(res.verifyEmail)verifyHint=true
  if(res.recovery){auth();return modal('Ruaj kodin e rikthimit',p('Shfaqet vetëm tani. Ruaje para se të kyçesh.')+'<code>'+E(res.recovery)+'</code>'+
   (res.verifyEmail?p('Të dërguam një kod në email. Verifikoje me butonin Verifiko emailin.'):'')+(res.pendingReview?p('Profili profesional shfaqet te pacientët pasi operatori ta verifikojë.'):''))}
  token=res.token||'';return refresh()
 }
 v.id=id
 if(a==='location'){v.lat=Number(v.lat);v.lng=Number(v.lng)}
 if(a==='stock'){v.amount=Number(v.amount);v.price=Math.round(Number(v.price)*100);v.previous=S.stock.find(x=>x.product===id&&x.shop===S.user.id)?.amount??null}
 if(a==='book'){v.doctor=id;v.slot=new Date(v.slot).toISOString()}
 if(a==='message')v.to=id
 if(a==='report')v.report='Anamneza\n'+v.history+'\n\nVlerësimi\n'+v.assessment+'\n\nPlani\n'+v.plan
 if(a==='prescribe')v.items=d.getAll('product').map((product,i)=>({product,qty:Number(d.getAll('qty')[i])}))
 await api(a,v);dialog.close();if(a==='book')page='visits';if(a==='prescribe')page='rx';if(a==='message')page='chat';await refresh();toast('U ruajt.')
}
function error(e){const el=$('#failure');if(el)el.textContent=e.message;else toast(e.message)}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b)return;b.disabled=true;try{await act(b)}catch(e){error(e)}finally{b.disabled=false}})
document.addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;if(b)b.disabled=true;try{await send(e.target)}catch(e){error(e)}finally{if(b)b.disabled=false}})
dialog.onclose=()=>{if(!dialog.open)dialog.innerHTML=''}
document.oninput=e=>{if(e.target.id==='search')document.querySelectorAll('#search + .grid .card').forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(e.target.value.toLowerCase()))}
setInterval(async()=>{
 if(!S||document.hidden||dialog.open||$('#search')?.value)return
 const rev=revision
 try{const s=await api('state');if(!s||rev!==revision||dialog.open||$('#search')?.value)return
 const event=s.events[0]
 if(event&&!event.seen&&event.id!==last){toast(event.body);navigator.vibrate?.([80,50,90])}
 last=event?.id;if(JSON.stringify(s)!==JSON.stringify(S)){S=s;render()}}catch{}
},preview?2500:15000)
if(!native&&'serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
if(preview)enterPreview().catch(e=>{prova();error(e)})
else if(native)auth();else refresh().catch(e=>{auth();error(e)})

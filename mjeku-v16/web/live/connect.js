'use strict'
const demoRole16=location.pathname.match(/^\/prova\/(patient|doctor|pharmacy)\/?$/)?.[1]
const demoRoot16=demoRole16?'/prova/'+demoRole16:''
let live,reportVisit,authToken='',rev16=0,pending16=0,saving16=Promise.resolve(),busy16=false,changed16=0,saveError16
const preview16=window.MJEKU_PREVIEW===true,native16=window.Capacitor?.isNativePlatform?.()
const fmt16=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Belgrade',dateStyle:'short',timeStyle:'short'})
const nextDay=()=>fmt16.format(Date.now()+86400000).slice(0,10)
function kosovoTime(day,time){
 const local=Date.parse(day+'T'+time+':00Z')
 return new Date(local*2-Date.parse(fmt16.format(local).replace(' ','T')+':00Z')).toISOString()
}
async function api16(path,body){
 const res=await fetch((native16?window.MJEKU_API:demoRoot16)+'/api/'+path,{cache:'no-store',method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(authToken?{Authorization:'Bearer '+authToken}:{}),...(live&&body?{'X-Account':live.user.id}:{})},body:JSON.stringify(body)})
 const out=await res.json().catch(()=>({}))
 if(!res.ok){
  if(live&&res.status===401)location.replace(demoRoot16+'/')
  throw Object.assign(Error(out.error||'Kërkesa dështoi ('+res.status+').'),{status:res.status})
 }
 return out
}
function show16(e){
 const parent=$('#modal').open?$('#modalBody'):$('#app')
 let msg=$('#saveError16')
 if(!msg||!parent.contains(msg)){msg=document.createElement('p');msg.className='info-note';msg.id='saveError16';msg.role='alert';parent.prepend(msg)}
 msg.textContent=e.message;msg.scrollIntoView({block:'nearest'})
}
function makeButton16(title,fn){
 const b=document.createElement('button');b.type='button';b.className='link';b.textContent=title;b.onclick=fn;return b
}
async function mailCode(f,r){
 try{await api16('auth/forgot',{role:r,email:f.elements.email.value});$('#accessError').textContent='Kontrollo emailin.'}catch(e){show16(e)}
}
function verify16(f,r){
 const email=f.elements.email.value
 if(!email)return show16(Error('Shëno emailin.'))
 modal('Verifiko emailin',form('verifyEmail',field('Kodi','code'),'Verifiko'))
 $('form[data-form=verifyEmail]').onsubmit=async e=>{
  e.preventDefault();e.stopPropagation()
  try{await api16('auth/verify-email',{role:r,email,code:e.target.elements.code.value});loginFor(r,null,'login',email)}catch(e){show16(e)}
 }
}
async function access16(f,r,mode,intent){
 const v=Object.fromEntries(new FormData(f)),b=f.querySelector('button')
 if(b.disabled)return
 b.disabled=true
 try{
  if(v.repeat!==undefined&&v.repeat!==v.password)throw Error('Fjalëkalimet nuk përputhen.')
  const city=cities.find(c=>c[0]===v.city)
  const out=await api16('auth/'+(mode==='recover'?'reset':mode),{...v,role:r,lat:city?.[1],lng:city?.[2],code:v.backup})
  if(mode!=='login'){
   modal('Ruaje kodin e rikthimit','<div class="stack"><p>Ky kod shfaqet vetëm një herë. Ruaje privatisht.</p><strong style="overflow-wrap:anywhere">'+E(out.recovery)+'</strong>'+(out.pendingReview?'<p>Profili pret verifikimin e operatorit.</p>':'')+(out.verifyEmail?'<p>Kontrollo emailin për verifikim.</p>':'')+'</div>')
   $('#modalBody').append(makeButton16('Vazhdo',()=>{loginFor(r,intent,'login',v.email);if(out.verifyEmail)verify16($('form[data-form=access]'),r)}))
   return
  }
  authToken=out.token||''
  close();await load16(true)
  if(intent&&role===r){
   if(intent[0]==='book'||intent[0]==='reserve')nav(intent[0]==='book'?'doctors':'meds')
   else handle(...intent)
  }
 }catch(e){show16(e)}finally{b.disabled=false}
}
function queueSettings(){
 if(!live||role==='guest')return
 const settings=structuredClone(Object.fromEntries(['smart','documents','favorites','savedNews','blocked','services','templates','movements','shopDocs','profiles','products'].map(k=>[k,data[k]])))
 settings.favorites=data.favorites.map(i=>docs[i]?.[3]).filter(Boolean)
 if(settings.smart){delete settings.smart.tasks;delete settings.smart.waiting;delete settings.smart.mine}
 pending16++;changed16++
 saving16=saving16.then(async()=>{
  if(saveError16?.status===409)throw saveError16
  rev16=(await api16('settings16',{settings,rev:rev16})).rev;saveError16=null
 }).catch(e=>{saveError16=e;show16(e)}).finally(()=>pending16--)
}
window.addEventListener('beforeunload',e=>{if(pending16||saveError16){e.preventDefault();e.returnValue=true}})
const servicesFor=id=>live?.v16.schedules.find(x=>x.owner===id)?.services||extDefaults.services
const productKey=m=>m.name.trim().toLowerCase()
const price16=(m,id)=>(live?.stock.find(x=>x.shop===id&&x.product===productKey(m))?.price??0)/100
const shopSelect16=()=>'<label>Barnatorja<select required name="shop">'+stores.map(s=>'<option value="'+E(s.id)+'">'+E(s.name)+'</option>').join('')+'</select></label>'
function fill16(s){
 const u=s.user,ex=s.v16,settings=ex.prefs?.settings||{}
 live=s;rev16=ex.prefs?.rev||0
 data=structuredClone(seed);extraInit()
 Object.assign(data,settings)
 data.profiles[u.role]??={name:u.name,city:u.city}
 patientDemo=u.role==='patient'?u.name:'Dosja personale'
 docs.splice(0,docs.length,...s.people.filter(p=>p.role==='doctor').map(p=>[p.name,p.specialty,p.city,p.id]))
 stores.splice(0,stores.length,...s.people.filter(p=>p.role==='pharmacy').map(p=>({id:p.id,name:p.name+' · '+p.city,i:cities.findIndex(c=>c[0]===p.city),p:[p.id,2,p.name,p.lat,p.lng,p.city]})))
 data.favorites=data.favorites.map(id=>docs.findIndex(d=>d[3]===id)).filter(i=>i>=0)
 const z=smartData()
 z.tasks=ex.tasks;z.waiting=ex.waiting.map(w=>({...w,slot:w.slot?fmt16.format(new Date(w.slot)):''}));z.mine=!!ex.sharing
 if(!ex.shared.some(x=>x.id===selected16))selected16=null
 data.byShop={}
 for(const m of data.inventory){m.stock=0;m.price=0}
 for(const x of s.stock){
  let m=data.inventory.find(m=>productKey(m)===x.product)
  if(!m){m={id:'P'+Array.from(x.product,c=>c.codePointAt(0).toString(16)).join('-'),name:x.product,category:'Bar',pack:'Paketë',price:0,stock:0};data.inventory.push(m)}
  ;(data.byShop[x.shop]??={})[m.id]=x.amount
  if(x.shop===u.id){Object.assign(m,settings.products?.[x.product]||{});m.stock=x.amount;m.price=x.price/100}
 }
 const names=new Map(s.visits.map(v=>[v.patient,v.patient_name]))
 const display=v=>[...names.values()].filter(n=>n===v.patient_name).length>1?v.patient_name+' · '+v.patient.slice(0,8):v.patient_name
 data.appointments=s.visits.map(v=>{
  const [date,time]=fmt16.format(new Date(v.slot)).split(' ')
  return {urgent:z.flags?.[v.id]?.urgent,arrived:z.flags?.[v.id]?.arrived,id:v.id,date,time,doctor:v.doctor_name,patient:display(v),reason:v.reason,status:({pending:'Në pritje',confirmed:'Konfirmuar',completed:'Përfunduar',cancelled:'Anuluar'})[v.status]}
 }).reverse()
 data.reports=s.visits.filter(v=>v.report).map(v=>({id:v.id,title:'Raport vizite',patient:display(v),doctor:v.doctor_name,notes:v.report,date:v.slot.slice(0,10),status:'Dërguar'}))
 for(const x of ex.reports){
  const r=x.body,v=find('appointments',x.visit)
  if(v)data.reports.push({id:x.id,date:x.created.slice(0,10),patient:v.patient,doctor:v.doctor,title:r.title,diagnosis:r.diagnosis,notes:r.history,template:r.profile,structured:r,status:'Dërguar'})
 }
 data.orders=ex.orders.map(x=>({...x,item:x.product,quantity:x.qty,patient:x.patient_name,price:x.total/100,code:x.visible_code}))
 data.rx=s.rx.map(x=>{
  const lines=x.items.map(l=>{
   const m=data.inventory.find(m=>productKey(m)===l.product)
   return {name:m?.name||l.product,med:m?.id,pack:m?.pack||'',q:l.qty}
  })
  const r={id:x.id,appointment:x.visit,date:x.created.slice(0,10),doctor:x.doctor_name,patient:display(x),lines,item:lines.map(l=>l.name).join(', '),note:x.instructions,shop:x.shop,pharmacy:x.shop_name,status:({offered:awaiting,declined:'Pa dërguar',approved:'Në përgatitje',ready:'Gati',collected:'Marrë'})[x.status]}
  const pin=ex.pickup.find(a=>a.rx===x.id)
  if(pin?.guide)data.guides[x.id]=pin.guide
  if(x.shop){
   r.order=x.id;r.approvedAt=x.created
   data.orders.push({id:x.id,rxId:x.id,patient:r.patient,item:r.item,shop:x.shop,quantity:lines.reduce((n,l)=>n+l.q,0),price:x.total/100,payment:'Në tërheqje',status:r.status,code:pin?.code})
  }
  return r
 }).reverse()
 data.notices=s.events.map(x=>({to:u.role,text:x.body,read:x.seen}))
 data.messages=s.messages.slice().reverse()
 data.medicineRequests=ex.requests.map(x=>({...x,patient:x.patient_name,name:x.product,quantity:x.qty,date:x.created.slice(0,10)}))
}
async function load16(first=false,poll=false){
 const epoch=changed16
 const s=await api16('state?v=16')
 if(live&&live.user.id!==s.user.id)return location.replace(demoRoot16+'/')
 if(poll&&(epoch!==changed16||busy16||pending16||saveError16||$('#modal').open||document.activeElement.matches('input,select,textarea')||JSON.stringify(live)===JSON.stringify(s)))return
 const u=s.user
 if(u.role!=='patient'&&u.verification!=='verified'){
  live=s;role='guest'
  $('#app').innerHTML='<div class="shell"><main class="stack"><section class="card stack">'+box('ShieldCheck')+'<h2>'+E(u.name)+'</h2><p>'+(u.verification==='pending'?'Profili pret verifikimin nga operatori.':'Profili nuk është aktiv.')+'</p>'+btn('Siguria','security')+btn('Dil','logout','','quiet')+'</section></main></div>';return
 }
 fill16(s)
 if(first||role==='guest'){changeRole(u.role);medCity=Math.max(0,cities.findIndex(c=>c[0]===u.city))}
 else {render();checkAlerts()}
}
async function run16(path,body,target,after){
 if(busy16)return
 busy16=true;changed16++
 try{
  await saving16
  if(saveError16)throw saveError16
  await api16(path,body)
  if(target){page=target;filter='Të gjitha';query=''}
  await load16();close();after?.();toast('U ruajt.')
 }catch(e){show16(e)}finally{busy16=false}
}
function chooseVisit(name){
 const a=data.appointments.filter(v=>(!name||v.patient===name)&&['Konfirmuar','Përfunduar'].includes(v.status))
 modal('Zgjidh vizitën',list(a,v=>row('CalendarDays',v.patient,date(v.date)+' · '+v.time,btn('Raport','visitReport',v.id)),'Konfirmo një vizitë për të krijuar raport.'))
}
function liveChat(){
 const peers=new Map(),me=live.user.id
 for(const x of [...live.visits,...live.rx]){
  if(role==='patient'){peers.set(x.doctor,x.doctor_name);if(x.shop)peers.set(x.shop,x.shop_name)}
  else peers.set(x.patient,x.patient_name)
 }
 for(const x of live.v16.orders)if(role==='patient')peers.set(x.shop,shopTitle(x.shop));else peers.set(x.patient,x.patient_name)
 if(!peers.has(contact))contact=peers.keys().next().value
 return heading('Mesazhet','Bisedat e mia')+(!contact?list([],String,'Kontaktet shfaqen pas rezervimit të vizitës ose miratimit të recetës.'):'<div class="message-layout"><div class="card stack"><h3>Kontaktet</h3>'+[...peers].map(([id,name])=>btn(name,'contact',id,contact===id?'secondary':'quiet')).join('')+'</div><div class="card conversation"><b>'+E(peers.get(contact))+'</b><div class="messages">'+data.messages.filter(m=>[m.sender,m.recipient].includes(contact)).map(m=>'<div class="bubble '+(m.sender===me?'own':'')+'">'+E(m.body)+'</div>').join('')+'</div><form class="composer" data-form="message"><input required name="text" placeholder="Shkruaj një mesazh"><button class="primary">'+ic('Send')+'</button></form></div></div>')
}
function liveAction(a,key){
 if(a==='logout'){saving16.then(()=>api16('auth/logout',{})).then(()=>location.replace(demoRoot16+'/')).catch(show16);return true}
 if(a==='security'){security16().catch(show16);return true}
 if(!live)return false
 const [id,next]=key.split('|')
 switch(a){
 case 'position16':
  if(!navigator.geolocation)return toast('GPS nuk mbështetet.')||true
  if(confirm(role==='patient'?'Të ruhet ky lokacion për kërkimin e barnatores?':'Ky lokacion do të jetë i dukshëm për përdoruesit e kyçur. Ta ruaj?'))navigator.geolocation.getCurrentPosition(p=>run16('location',{lat:p.coords.latitude,lng:p.coords.longitude}),()=>toast('Nuk u mor lokacioni.'))
  break
 case 'accept16':case 'reject16':run16(a,{id});break
 case 'allow16':run16('share16',{doctor:id});break
 case 'select16':selected16=id;render();break
 case 'join16':run16('wait16',{doctor:id});break
 case 'send16':run16('task16',{...draft16,to:id});break
 case 'role':case 'roles':modal('Ndërro llogarinë',btn('Dil dhe kyçu përsëri','logout'));break
 case 'apptstatus':run16(({'Konfirmuar':'confirm','Anuluar':'cancel','Përfunduar':'finish16'})[next],{id},null,()=>handle('appointment',id));break
 case 'approveRx':if(currentOffer?.shop&&currentOffer.id===id)run16('approve',{id,shop:currentOffer.shop,cents:currentOffer.cents},'rx');break
 case 'declineRx':case 'reopenRx':run16(a==='declineRx'?'decline':'reopen16',{id},'rx');break
 case 'dispatchStep':case 'orderstatus':if(find('orders',id)?.rxId)run16(next==='Gati'?'ready':'cancelRx16',{id});else run16('order16',{id,next});break
 case 'retryRx':run16('location',{lat:live.user.lat,lng:live.user.lng},null,()=>handle('rxdetail',id));break
 default:return false
 }
 return true
}
function liveForm(kind,v){
 const id=v.id
 switch(kind){
 case 'book':run16('book',{doctor:v.doctor,slot:kosovoTime(v.date,v.time),reason:v.service+' · '+v.reason},'appointments');break
 case 'stock':{
  const product=v.name.trim().toLowerCase(),m=find('inventory',id)
  if(m&&productKey(m)!==product){show16(Error('Shto produkt të ri për emër tjetër.'));break}
  const old=live.stock.find(x=>x.shop===live.user.id&&x.product===product)
  run16('stock',{product,amount:Number(v.stock),price:Math.round(Number(v.price)*100),previous:old?.amount??null},'inventory',()=>{
   data.products??={};data.products[product]={pack:v.pack,group:v.group,barcode:v.barcode,category:v.category}
   data.movements.push({name:v.name,delta:Number(v.stock)-(old?.amount||0),reason:'Inventar',date:today});save()
  });break
 }
 case 'rx':{
  const lines=prescriptionLines(v)
  if(!lines){show16(Error('Kontrollo sasinë dhe emrin.'));break}
  run16('prescribe',{id:v.appointment,instructions:v.note,items:lines.map(l=>({product:l.name,qty:l.q}))},'rx');break
 }
 case 'reserve':{const m=find('inventory',v.med);run16('reserve16',{...v,name:m.name,price:Math.round(price16(m,v.shop)*100)},'orders');break}
 case 'requestnew':run16('request16',v,'requests');break
 case 'requestreply':run16('reply16',v);break
 case 'message':run16('message',{to:contact,body:v.text});break
 case 'guide':run16('guide16',v);break
 case 'pickup':run16(find('orders',id)?.rxId?'collect':'order16',{...v,next:'Marrë'});break
 case 'pass16':api16('account/password',v).then(()=>{close();toast('Fjalëkalimi u ndryshua.')}).catch(show16);break
 default:return false
 }
 return true
}
async function security16(){
 const a=await api16('account')
 modal('Siguria','<div class="stack"><b>'+E(a.email)+'</b><h3>Pajisjet e kyçura</h3>'+list(a.sessions,s=>row('Smartphone',s.agent||'Pajisja',new Date(s.last_seen).toLocaleString('sq'),s.current?badge('Këtu'):'<button class="quiet" data-end="'+E(s.id)+'">Mbyll</button>'))+'<h3>Kyçjet e fundit</h3>'+list(a.logins,l=>row('Clock',new Date(l.created).toLocaleString('sq'),l.success?'Me sukses':'Pa sukses'))+form('pass16',field('Fjalëkalimi aktual','current','password')+field('Fjalëkalimi i ri','password','password'),'Ndrysho fjalëkalimin')+'</div>')
 if(demoRole16)$('form[data-form=pass16]')?.remove()
 for(const el of document.querySelectorAll('[data-end]'))el.onclick=()=>api16('account/revoke',{id:el.dataset.end}).then(security16).catch(show16)
}
async function start16(){
 render()
 try{
  const r=new URLSearchParams(location.search).get('role')
  if(preview16&&Object.hasOwn(roles,r))authToken=(await api16('sample',{role:r})).token
  await load16(true)
 }catch(e){if(e.status!==401)show16(e);else if(demoRole16)loginFor(demoRole16,null)}
}
start16()
setInterval(()=>{if(live&&!busy16&&!pending16&&!saveError16&&!document.hidden&&!$('#modal').open&&!['map','meds'].includes(page))load16(false,true).catch(show16)},15000)
let selected16
function shared16(id=selected16){
 const a=live.v16.shared,x=a.find(p=>p.id===id)||(!id&&a[0])
 if(!x)return {mine:false,profile:{},plans:[],notes:[],readings:[]}
 if(!id||id===selected16)patientDemo=x.name
 return {mine:true,profile:x.profile||{},plans:x.plans||[],notes:x.notes||[],readings:x.readings||[]}
}
function sharedList16(){
 return smRow(live.v16.shared.map(x=>btn(x.name+' · '+x.id.slice(0,8),'select16',x.id,'secondary')).join(''))
}
function share16(){
 if(live.v16.sharing)return run16('share16',{doctor:null})
 const choices=new Map(live.visits.filter(v=>['confirmed','completed'].includes(v.status)).map(v=>[v.doctor,v.doctor_name]))
 modal('Ndaj dosjen me një mjek','<p>Mjeku i zgjedhur do të shohë profilin shëndetësor, matjet, shënimet dhe terapinë derisa të heqësh qasjen.</p>'+list([...choices],([id,name])=>row('Stethoscope',name,id.slice(0,8),btn('Lejo qasjen','allow16',id)),'Duhet të kesh një vizitë të konfirmuar.'))
}

function transfers16(){
 const rows=live.v16.transfers
 if(!rows.length)return ''
 return section('Transferimet',list(rows,x=>row('Package',x.product+' · '+x.qty,shopTitle(x.sender)+' → '+shopTitle(x.recipient),x.status==='pending'&&x.recipient===live.user.id?smRow(btn('Prano','accept16',x.id)+btn('Refuzo','reject16',x.id,'quiet')):badge(({pending:'Në pritje',accepted:'Pranuar',rejected:'Refuzuar'})[x.status]))))
}

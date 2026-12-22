'use strict';
const smartTabs={patient:['Dosja ime','Terapia','Kujdesi','Shpenzimet'],doctor:['Radha','Dosja','Kërkesat','Analiza'],pharmacy:['Furnizimi','Seritë','Porositë','Financat']};
let smartTab=0,period=7,rangeDays=30,smartVideo;
let patientDemo='';
function smartData(){
 return data.smart??={profile:{},readings:[],notes:[],plans:[],tasks:[],batches:[],ledger:[],waiting:[],reviews:[],mine:false,clinic:[],family:[],queue:[],prefs:{}};
}
const sb=(t,k,id='',c='secondary',i='')=>btn(t,'sm'+k,id,c,i),sc=h=>'<div class="card stack smCard">'+h+'</div>',smHint=t=>'<p class="small">'+E(t)+'</p>',smRow=h=>'<div class="smRow">'+h+'</div>';
const stamp=()=>{let d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
function smartHero(){
 const t=smartTabs[role];
 return '<div class="smHero"><div class="between"><div><small>ASISTENT LOKAL · DEMO</small><h2>Mjeku Smart</h2></div>'+sb('Pyet','Ask','','quiet','MessageCircle')+'</div>'+smRow(t.map((s,i)=>sb(s,'Tab',i,'smLink')).join(''))+'</div>';
}
function smartPage(){
 const t=smartTabs[role];if(!t[smartTab])smartTab=0;
 const views={patient:[recordPage,therapyPage,carePage,financePage],doctor:[queuePage,recordPage,taskPage,financePage],pharmacy:[supplyPage,batchPage,taskPage,financePage]};
 return '<div class="stack smPage">'+heading('Mjeku Smart','Vetëm për demonstrim me të dhëna fiktive.',sb('Pyet','Ask','','primary','MessageCircle'))+
 '<div class="filterbar">'+t.map((s,i)=>sb(s,'Tab',i,'chip '+(i===smartTab?'active':''))).join('')+'</div>'+views[role][smartTab]()+
 section('Pajisjet dhe lidhjet',smRow(sb('Funksionet mobile','Devices')+sb('Video','Video')+sb('Njoftimet','Alerts')+btn('Mesazhet','nav','messages','secondary')))+'</div>';
}
const infoFields={blood:'Grupi i gjakut',allergy:'Alergjitë dhe intolerancat',chronic:'Diagnozat kronike',operations:'Operacionet dhe hospitalizimet',vaccines:'Vaksinimet',family:'Historiku familjar',contact:'Kontakti emergjent',check:'Kontrolli i radhës'};
function smGraph(values,label){
 const rows=values.slice(-10),nums=rows.map(x=>+x.value),max=Math.max(...nums),min=Math.min(...nums);
 return sc('<div class="between"><b>'+E(label)+'</b>'+badge(nums.at(-1)+' '+rows.at(-1).unit)+'</div><svg viewBox="0 0 300 87" width="100%" role="img" aria-label="'+E(label)+'">'+[15,42,69].map(y=>'<path d="M8 '+y+'H292" stroke="currentColor" opacity=".1"/>').join('')+
 '<polyline fill="none" stroke="#12aa92" stroke-width="3" points="'+nums.map((n,i)=>[15+i*270/Math.max(1,nums.length-1),62-42*(n-min)/(max-min||1)].join(',')).join(' ')+'"/>'+nums.map((n,i)=>'<circle r="4" fill="var(--accent)" cx="'+(15+i*270/Math.max(1,nums.length-1))+'" cy="'+(62-42*(n-min)/(max-min||1))+'"/>').join('')+'</svg>'+smHint(rows.map(x=>x.date+' · '+x.value).join('  /  ')));
}
function recordPage(){
 const z=role==='doctor'?shared16():smartData(),p=z.profile,pt=role==='patient';
 if(!pt&&!z.mine)return sc('<h2>Dosja e pacientit</h2>'+smHint('Pacientja mund ta lejojë qasjen në matje dhe terapi te Dosja ime.')+btn('Dosjet e vizitave','nav','patients'));
 const visits=[...data.appointments,...data.reports,...data.rx,...z.notes].filter(x=>x.patient===patientDemo).sort((a,b)=>b.date.localeCompare(a.date));
 const readings=z.readings.slice().sort((a,b)=>a.date.localeCompare(b.date));
 return (pt?'':sharedList16())+sc('<div class="between"><h2>'+E(patientDemo)+'</h2>'+badge('Demo')+'</div><dl class="smFacts">'+Object.entries(infoFields).map(([k,l])=>'<dt>'+l+'</dt><dd>'+E(p[k]||'Pa shënuar')+'</dd>').join('')+'</dl>'+smRow(pt?sb('Përditëso','Edit')+sb('QR emergjente','Qr')+sb(z.mine?'Hiq qasjen e mjekut':'Ndaj me mjekun','Consent'):btn('Raport i ri','newreport',patientDemo)+sb('Kërkesë klinike','Refer')))+
 section('Matjet dhe analizat',(pt?smRow(sb('Lidh orën demo','Sim',1)+sb('Shto matje','Read')+sb('Shto ngjarje','Note')+btn('Dokumentet','nav','documents','secondary')):therapySummary())+
 '<div class="grid three">'+[...new Set(readings.map(x=>x.name+' · '+x.unit))].map(k=>smGraph(readings.filter(x=>x.name+' · '+x.unit===k),k)).join('')+'</div>'+(!readings.length?smHint('Shto dy matje të së njëjtës njësi për të parë ndryshimin.'):''))
 +section('Kronologjia',list(visits,x=>row('FileText',x.title||x.item||x.reason,x.date+' · '+(x.noteType?x.note:x.diagnosis||x.doctor||x.note||''),x.noteType?'':x.title?sb('Lexo','Summary',x.id):x.item?btn('Receta','rxdetail',x.id,'quiet'):btn('Hap','appointment',x.id,'quiet'))));
}
function therapySummary(){
 const z=role==='doctor'?shared16():smartData(),logs=z.plans.flatMap(p=>Object.values(p.log)),taken=logs.filter(l=>l==='Marrë').length;
 return sc('<h3>Terapia · '+taken+' nga '+logs.length+' të regjistruara si të marra</h3><progress max="'+(logs.length||1)+'" value="'+taken+'"></progress>'+smHint(z.plans.map(x=>x.name+' · '+x.hour+' · '+x.left+' të mbetura').join(' / ')||'Nuk ka kujtesa aktive.'));
}
function therapyPage(){
 const z=smartData();
 return therapySummary()+smRow(sb('Shto kujtesë','Plan','','primary','Plus')+sb('Zëri dhe vibrimi','Alerts')+btn('Recetat','nav','rx','secondary'))+
 smHint('Kujtesat përdorin orën e pajisjes kur kjo faqe është aktive. Ndiq udhëzimin e mjekut. Sasia numërohet në marrje të planifikuara.')+
 list(z.plans,p=>row('Clock',p.hour+' · '+p.name,p.left+' të mbetura'+(+p.left<=3?' · Po përfundon':''),
 smRow((p.log[stamp()]?'':sb('Marrë','Taken',p.id)+sb('Harruar','Miss',p.id,'quiet'))+sb('Rinovo','Renew',p.id,'quiet')+sb('Historiku','Log',p.id,'quiet')+sb('Ndalo','Stop',p.id,'quiet')),p.log[stamp()]||'Në pritje'))+section('Kërkesat',taskList());
}
function carePage(){
 const z=smartData();
 return sc('<h2>Familja dhe kujdestarët</h2>'+smHint('Autorizim i simuluar. Kujtesat familjare regjistrohen vetëm këtu.')+sb('Shto familjar','Family')+z.family.map(x=>row('UsersRound',x.name,x.relation+' · '+(x.ok?'Autorizuar në demo':'Pa qasje'),sb(x.ok?'Hiq qasjen':'Simulo pëlqimin','Allow',x.id))).join('')+smHint(z.family.filter(x=>x.ok).map(x=>x.message).filter(Boolean).join(' · ')))+
 sc('<h2>Terminet dhe pritja</h2>'+smRow(sb('Lista e pritjes','Wait')+sb('Përgatit vizitën','Prep')+btn('Cakto termin','nav','doctors','secondary'))+
 z.waiting.map(x=>row('Clock',x.name,x.slot||'Në pritje',sb('Hiq','Unwait',x.id,'quiet'))).join('')+
 own('appointments').filter(x=>x.status==='Konfirmuar').map(a=>row('CalendarDays',a.doctor,a.date+' · '+a.time,sb('Kalendar','Ics',a.id))).join(''))+section('Nga mjeku dhe barnatorja',taskList());
}
function taskList(){
 return list(smartData().tasks.filter(x=>[x.from,x.to].includes(role)),x=>row('MessageCircle',x.kind+' · '+x.author+' → '+x.destination,x.text+(x.reply?' · '+x.reply:''),!x.reply&&x.to===role?sb('Shqyrto','Reply',x.id):'',x.reply?'Përgjigjur':'Në pritje'));
}
function taskPage(){
 return (role==='doctor'?smRow(sb('Referim ose analizë','Refer')+btn('Recetë e re','newrx')+btn('Gjenero raport','newreport')):smRow(btn('Recetat','nav','rx')+btn('Skano QR','scan','pickup','secondary')+sb('Udhëzim ose alternativë','Alt')))+taskList()+
 (role==='pharmacy'?section('Porositë aktive',list(own('orders').filter(o=>!['Anuluar','Marrë'].includes(o.status)),o=>orRow(o)+smRow(sb('Koha dhe dërgesa','Eta',o.id)))):'');
}
function queuePage(){
 const z=smartData(),a=data.appointments.filter(x=>!['Anuluar','Përfunduar'].includes(x.status)).sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent)||(a.date+a.time).localeCompare(b.date+b.time));
 return smRow(sb('Orar në klinikë','Shift')+btn('Kalendari','nav','calendar','secondary')+btn('Raport me diktim','newreport')+sb('Vërtetim','Cert'))+
 section('Radha e pacientëve',list(a,x=>apRow(x)+smRow(sb(x.urgent?'Hiq përparësinë':'Prioritet','Priority',x.id,'quiet')+sb(x.arrived?'Largo nga radha':'Ka ardhur','Arrive',x.id,'quiet')+badge(x.arrived?'Në radhë':'Pritet'))))+
 section('Klinikat',list(z.clinic,x=>row('Clock',x.name,x.date+' · '+x.start+' – '+x.end,sb('Hiq','Unshift',x.id,'quiet'))))+
 section('Lista e pritjes',list(z.waiting,x=>row('Clock',x.patient,x.name+' · '+(x.slot||'Në pritje'))));
}
function stockForecast(m){
 const z=smartData(),sold=z.ledger.filter(l=>l.med===m.id&&l.type==='Shitje'&&dayGap(l.date)>-7&&dayGap(l.date)<=0).reduce((s,l)=>s+ +l.qty,0);
 return {sold,days:sold?Math.floor(7*m.stock/sold):null,need:Math.max(0,Math.max(10,2*sold)-m.stock)};
}
function dayGap(d){return Math.round((Date.parse(d)-Date.parse(stamp()))/86400000)}
function supplyPage(){
 const items=data.inventory.map(m=>({m,...stockForecast(m)})).sort((a,b)=>b.need-a.need);
 return sc('<h2>Furnizimi · '+E(person())+'</h2>'+smHint('Parashikim nga shitjet e regjistruara në ditar gjatë 7 ditëve. Objektivi është furnizim për 14 ditë, minimumi 10 njësi.')+smRow(sb('Regjistro lëvizje','Move','','primary')+sb('Furnitor','Vendor')+btn('Skano','scan','product','secondary')+btn('Inventari','nav','inventory','secondary')))+
 section('Për t’u furnizuar · '+items.filter(x=>x.need).length,search('Kërko produkt…')+list(items.filter(x=>x.need||x.sold),x=>row('Package',x.m.name,x.m.stock+' në stok · '+(x.days===null?'Pa histori shitjesh':x.days+' ditë të mbetura')+' · Sugjerim +'+x.need,sb('Lëvizje','Move',x.m.id,'quiet'))))+
 section('Furnitorët',list(smartData().vendors||[],x=>row('Store',x.name,x.contact+' · Detyrim '+money(x.debt),sb('Pagesë','Pay',x.id))));
}
function batchPage(){
 const z=smartData();
 return transfers16()+smRow(sb('Shto seri','Batch','','primary')+sb('Transfero stok','Transfer')+sb('Faturë nga foto','Ocr'))+smHint('Regjistër gjurmimi i veçuar nga sasitë. Sinjalizimi i tërheqjes nuk bllokon shitjet e demonstrimit.')+
 smRow([30,60,90,99999].map(n=>sb(n>90?'Të gjitha':n+' ditë','Range',n,rangeDays===n?'primary':'quiet')).join(''))+
 list(z.batches.filter(b=>rangeDays>90||dayGap(b.end)<=rangeDays).sort((a,b)=>a.end.localeCompare(b.end)),x=>row('Package',find('inventory',x.med)?.name||x.med,x.series+' · '+x.end+' · '+x.supplier,sb(x.recalled?'Rikthe':'Tërhiq','Recall',x.id,'quiet'),x.recalled?'Tërhequr':dayGap(x.end)<0?'Skaduar':dayGap(x.end)+' ditë'));
}
function financePage(){
 const z=smartData(),ph=role==='pharmacy',pt=role==='patient';
 const tx=z.ledger.filter(x=>x.role===role&&dayGap(x.date)>-period&&dayGap(x.date)<=0);
 const orders=own('orders').filter(x=>x.status==='Marrë'&&x.closed&&dayGap(x.closed)>-period);
 const sum=tx.reduce((s,x)=>s+(x.type==='Shitje'||!ph?1:x.type==='Kthim'?-1:0)*x.qty*x.price,0)+(role==='doctor'?0:orders.reduce((s,x)=>s+ +x.price,0));
 const groups=Object.create(null);
 for(const x of tx){const key=x.med?find('inventory',x.med)?.name:x.name;groups[key]=(groups[key]||0)+x.qty*x.price*(ph&&x.type!=='Shitje'?0:1)}
 const financial=Object.entries(groups);for(const k of Object.keys(groups))delete groups[k];if(role==='doctor')for(const x of data.reports.filter(x=>dayGap(x.date)>-period&&dayGap(x.date)<=0)){const k=x.diagnosis||x.title;groups[k]=(groups[k]||0)+1}
 const max=Math.max(1,...Object.values(groups));
 return smRow([1,7,30,365].map(n=>sb(n+' ditë','Period',n,period===n?'primary':'quiet')).join(''))+
 sc('<h2>'+money(sum)+'</h2>'+smHint((pt?'Shpenzime':ph?'Shitjet neto':'Të ardhura')+' · Ditari lokal'+(role==='doctor'?'':' dhe porositë e marra me datë mbylljeje'))+sb(ph?'Shto lëvizje':'Shto vlerë',ph?'Move':'Cost')+
 financial.sort((a,b)=>b[1]-a[1]).slice(0,10).map(([n,v])=>'<b>'+E(n)+' · '+E(v.toFixed(2))+'</b><progress value="'+v+'" max="'+max+'"></progress>').join(''))+
 (role==='doctor'?section('Raporte sipas diagnozës',list(Object.entries(groups),([n,v])=>row('FileText',n,v+' raporte'))):'')+section('Ditari',list(tx,x=>row('Wallet',x.type+' · '+(x.name||find('inventory',x.med)?.name),x.date+' · '+x.qty+' × '+money(x.price)+(x.type==='Shitje'?' · Fitim bruto '+money((x.price-x.cost)*x.qty):''))))+
 (pt?section('Vlerëso shërbimin',list([...own('appointments').filter(a=>a.status==='Përfunduar'),...own('orders').filter(o=>o.status==='Marrë')],x=>row('Heart',x.doctor||shopTitle(x.shop),z.reviews.find(y=>y.ref===x.id)?.score||x.status,sb('Vlerëso','Review',x.id)))):'');
}
function smartForm(title,html,done,label='Ruaj'){
 modal(title,form('smart',html+'<p id="smError" role="alert"></p>',label));
 const f=$('form[data-form="smart"]');
 f.onsubmit=e=>{e.preventDefault();e.stopPropagation();const err=done(Object.fromEntries(new FormData(f)));if(err===true)return;if(err)return $('#smError').textContent=err;save();close();render();toast('U ruajt në demo.')};
}
let draft16
function smartTask(to,kind,text){
 const choices=new Map()
 for(const v of [...live.visits.filter(x=>['confirmed','completed'].includes(x.status)),...live.rx,...live.v16.orders]){
  if(v[to]&&v[to]!==live.user.id)choices.set(v[to],v[to+'_name'])
 }
 draft16={kind,body:text}
 modal('Zgjidh marrësin',list([...choices],([id,name])=>row('MessageCircle',name,id.slice(0,8),btn('Dërgo','send16',id)),'Nuk ka ende kontakte të lidhura.'))
 return true
}
function smartAction(a,id){
 const k=a.slice(2);
 if(k==='Doctor'||k==='Drug'||k==='Store')return smProfile(k,id);
 if(role==='guest')return chooseAccount();
 const z=smartData(),pt=role==='patient',ph=role==='pharmacy',doc=role==='doctor',p=z.plans.find(x=>x.id===id),x=z.tasks.find(x=>x.id===id),ap=find('appointments',id);
 const options=(title,n,items)=>'<label>'+title+'<select required name="'+n+'">'+items.map(([v,t])=>'<option value="'+E(v)+'">'+E(t)+'</option>').join('')+'</select></label>';
 const product=()=>options('Produkti','med',data.inventory.slice().sort((a,b)=>a.id===id?-1:b.id===id?1:alpha(a,b)).map(m=>[m.id,m.name+' · '+m.pack]));
 const d=field('Data','date','date',stamp()),qty=field('Sasia','qty','number',1,'min="1" max="100000"'),amount=(n='price',t='Shuma në €')=>field(t,n,'number','','step=".01" min="0" max="1000000"');
 const push=(arr,v)=>{arr.unshift({...v,id:uid('S')})};
 const done=()=>{save();close();render()};
 switch(k){
 case'Tab':smartTab=+id;close();nav('smart');return;
 case'Edit':return smartForm('Dosja ime',Object.entries(infoFields).map(([n,t])=>'<label>'+t+'<input name="'+n+'" maxlength="240" value="'+E(z.profile[n])+'"></label>').join(''),v=>{z.profile=v});
 case'Consent':return share16();
 case'Qr':return modal('Kartela emergjente',smHint('Kushdo që skanon këtë kod lexon vetëm kontaktin demo dhe alergjitë e shënuara. Të paverifikuara.')+qrCard('DEMO · '+patientDemo+' · '+(z.profile.contact||'Pa kontakt')+' · '+(z.profile.allergy||'Pa të dhëna për alergji'),'Vetëm për demonstrim'));
 case'Read':return smartForm('Shto matje',field('Parametri','name','text','','list="metrics"')+'<datalist id="metrics">'+['Pulsi','Tensioni sistolik','Tensioni diastolik','Glukoza','Hapa','Pesha'].map(t=>'<option>'+t+'</option>').join('')+'</datalist>'+field('Vlera','value','number','','step="any"')+field('Njësia','unit')+d,v=>{z.readings.push(v)});
 case'Note':return smartForm('Ngjarje mjekësore',sel('Kategoria','noteType',['Vaksinë','Analizë','Kontroll','MRI','CT','Radiografi','Operacion','Tjetër'])+d+area('Shënim','note'),v=>push(z.notes,{...v,title:v.noteType,patient:patientDemo}));
 case'Plan':return smartForm('Kujtesë ditore',field('Emri i terapisë','name','text',own('rx').find(r=>r.id===id)?.item||'')+field('Ora','hour','time','08:00')+field('Marrje të mbetura','left','number',7,'min="1" max="999"')+smHint('Për orare të ndryshme shto kujtesa veç e veç.'),v=>push(z.plans,{...v,log:{}}));
 case'Taken':case'Miss':if(!p||p.log[stamp()])return;if(k==='Taken'&&!+p.left)return toast('Nuk ka sasi të mbetur.');p.log[stamp()]=k==='Taken'?'Marrë':'Harruar';if(k==='Taken')p.left--;else z.family.filter(f=>f.ok).forEach(f=>f.message=f.name+' · Kujtesë e humbur më '+stamp());if(+p.left===3)notify('patient','Terapia po përfundon.');break;
 case'Log':return modal(p.name,list(Object.entries(p.log),([date,s])=>row('Clock',date,s)));
 case'Stop':z.plans=z.plans.filter(p=>p.id!==id);break;
 case'Renew':return smartForm('Kërko shqyrtim',area('Kërkesë për mjekun', 'note','Rinovim i terapisë · '+p.name),v=>smartTask('doctor','Rinovim',v.note),'Dërgo kërkesën');
 case'Family':return smartForm('Familjar demo',field('Emri','name')+field('Lidhja familjare','relation'),v=>push(z.family,v));
 case'Allow':{const f=z.family.find(f=>f.id===id);f.ok=!f.ok;delete f.message;break}
 case'Wait':return modal('Lista e pritjes',list(docs,d=>row('Clock',d[0],d[1]+' · '+d[2],btn('Më njofto','join16',d[3]))));
 case'Unwait':return run16('wait16',{id});
 case'Prep':return smartForm('Para vizitës',area('Çfarë dëshiron të diskutosh?','note','Kur filluan ankesat?\nÇfarë ka ndryshuar?\nÇfarë pyetjesh kam për mjekun?'),v=>push(z.notes,{...v,noteType:'Plan',title:'Pyetjet e mia',date:stamp(),patient:patientDemo}));
 case'Refer':return smartForm('Kërkesë për pacientin',sel('Lloji','kind',['Referim te specialisti','Analiza laboratorike','Kontroll pasues','Konsultë me video'])+area('Udhëzime','text'),v=>smartTask('patient',v.kind,v.text),'Dërgo në demo');
 case'Alt':return smartForm('Komunikim profesional',sel('Lloji','kind',['Alternativë për shqyrtim nga mjeku','Udhëzim për pacientin'])+area('Shënim dhe referencë e recetës','text'),v=>smartTask(v.kind.startsWith('Alt')?'doctor':'patient',v.kind,v.text),'Dërgo');
 case'Eta':return smartForm('Porosia '+id,field('Gati në orën','hour','time')+sel('Mënyra e propozuar','how',['Tërheqje','Dërgesë demo']),v=>smartTask('patient','Porosia '+id,v.hour+' · '+v.how),'Njofto pacientin');
 case'Reply':if(!x||x.to!==role||x.reply)return;return smartForm(x.kind,smHint(x.text)+area('Përgjigjja','reply'),v=>{run16('answer16',{id,reply:v.reply});return true});
 case'Priority':case'Arrive':if(!doc||!ap)return;{const prop=k==='Priority'?'urgent':'arrived';ap[prop]=!ap[prop];z.flags??={};z.flags[id]={urgent:ap.urgent,arrived:ap.arrived};break}
 case'Shift':return smartForm('Orari i klinikës',field('Klinika','name')+d+field('Fillimi','start','time')+field('Mbarimi','end','time'),v=>{if(v.start>=v.end||z.clinic.some(x=>x.date===v.date&&x.start<v.end&&x.end>v.start))return 'Orar i pavlefshëm ose i zënë.';push(z.clinic,v)});
 case'Unshift':z.clinic=z.clinic.filter(x=>x.id!==id);break;
 case'Cert':return smartForm('Vërtetim',options('Vizita','visit',data.appointments.filter(a=>['Konfirmuar','Përfunduar'].includes(a.status)).map(a=>[a.id,a.patient+' · '+a.date+' '+a.time]))+d+area('Përmbajtja','diagnosis'),v=>{run16('report16',{id:v.visit,report:{title:'Vërtetim',diagnosis:v.diagnosis,sections:[],measures:[],assets:{},stamp:v.date,clinic:person()}},'reports');return true});
 case'Move':return smartForm('Ditari · '+person(),product()+sel('Veprimi','type',['Furnizim','Shitje','Dëmtim','Kthim'])+qty+amount('cost','Kosto për njësi')+amount('price','Çmim për njësi')+d,v=>{
 const m=find('inventory',v.med),q=+v.qty*(['Shitje','Dëmtim'].includes(v.type)?-1:1);if(!ph||m.stock+q<0)return 'Nuk ka stok të mjaftueshëm.';const product=productKey(m),old=live.stock.find(x=>x.shop===live.user.id&&x.product===product);run16('stock',{product,amount:m.stock+q,price:Math.round(+v.price*100),previous:old?.amount??null},null,()=>{push(smartData().ledger,{...v,role});data.movements.push({name:m.name,delta:q,reason:v.type,date:today});save();render()});return true});
 case'Transfer':return smartForm('Transfero stok',product()+options('Barnatorja marrëse','recipient',stores.filter(s=>s.id!==live.user.id).map(s=>[s.id,s.name]))+qty+smHint('Sasia lëviz kur barnatorja pranon kërkesën.'),v=>{run16('transfer16',{...v,product:find('inventory',v.med).name});return true},'Dërgo kërkesën');
 case'Vendor':return smartForm('Furnitori',field('Emri','name')+field('Kontakt','contact')+amount('debt','Detyrim'),v=>push(z.vendors??=[],v));
 case'Pay':return smartForm('Pagesë demo',amount(),v=>{const a=z.vendors.find(x=>x.id===id);if(+v.price>+a.debt)return 'Tejkalon detyrimin.';a.debt=(a.debt-v.price).toFixed(2)});
 case'Batch':return smartForm('Seri produkti',product()+field('Seria','series')+field('Furnitor','supplier')+field('Skadimi','end','date'),v=>{push(z.batches,v);if(dayGap(v.end)<=90)notify('pharmacy','Kontrollo skadimin · '+v.series)});
 case'Recall':{let b=z.batches.find(x=>x.id===id);b.recalled=!b.recalled;break}
 case'Range':rangeDays=+id;break;
 case'Period':period=+id;break;
 case'Cost':return smartForm('Ditari',field('Përshkrimi','name')+amount()+d,v=>push(z.ledger,{...v,qty:1,role,type:pt?'Shpenzim':'Vizitë'}));
 case'Review':return smartForm('Vlerësim privat',sel('Vlerësimi','score',['5 ★','4 ★','3 ★','2 ★','1 ★'])+area('Komenti','text'),v=>push(z.reviews,{...v,ref:id}));
 default:return smartTools(k,id);
 }
 done();
}
function smProfile(k,id){
 if(k==='Doctor'){
 const [name,field,city]=docs[id];
 const slots=['09:00','10:30','13:00','14:30'].filter(t=>!data.appointments.some(a=>a.doctor===name&&a.date===nextDay()&&a.time===t&&a.status!=='Anuluar'));
 return modal(name,sc(face(+id)+'<h3>'+E(field+' · '+city)+'</h3>'+smHint(role==='guest'?'Shembull demonstrues':'Profil i verifikuar')+smHint(date(nextDay())+' · Orari orientues · '+(slots.join(' / ')||'Pa vende'))+btn('Rezervo termin','book',id)+mapBtn(cityOf(name))));
 }
 if(k==='Store'){
 const s=storeOf(id);if(!s)return;
 return modal('Profili i barnatores',sc('<h3>'+E(s.name)+'</h3>'+smHint(s.p[5]||'Adresa e paplotë')+'<p>'+data.inventory.filter(m=>quantityAt(m,id)>0).length+' produkte me stok të simuluar</p>'+smHint('Orari, kujdestaria, farmacisti, qasja, pagesat dhe dërgesat janë të pakonfirmuara. Stoku nuk lidhet me barnatoren reale.')+btn('Shiko ofertën demo','storeMeds',id)+out('Navigo',routeTo(s.p))));
 }
 const m=find('inventory',id);
 modal('Kartela e produktit',sc('<h2>'+E(m.name)+'</h2><p>'+E(m.pack+' · '+m.category)+'</p>'+smHint(fieldsOf(m).join(' / '))+badge(money(m.price)+' · demo')+smHint('Prodhuesi, përbërja, kushtet e ruajtjes dhe statusi i recetës nuk janë verifikuar. Për informacionin klinik kërko fletëudhëzimin zyrtar të produktit te farmacisti.')+btn('Krahaso disponueshmërinë','compare',id)));
}
function smartAsk(q){
 const t=normPlace(q),z=smartData();
 const choices=role==='patient'?[[/termin|kontroll|vizit/,'appointments',own('appointments').filter(a=>a.status==='Konfirmuar'&&a.date>=today).map(a=>a.date+' '+a.time+' · '+a.doctor).sort()[0]||'Pa termin të konfirmuar.'],[/terapi|kujtes|doz/,1,z.plans.map(p=>p.hour+' · '+p.name).join(', ')||'Nuk ke kujtesa.'],[/recet|barna/,'rx',own('rx').map(r=>r.item+' · '+r.status).join(' / ')],[/dosj|raport|analiz/,0,'Ke '+z.readings.length+' matje dhe '+own('reports').length+' raporte.']]:
 role==='doctor'?[[/histor|dosj|permbledh/,1,z.mine?patientDemo+' · '+z.readings.length+' matje · '+z.plans.length+' kujtesa · '+(z.profile.chronic||'Pa shënime kronike'):'Prit miratimin e pacientes.'],[/radh|termin/,0,data.appointments.filter(a=>a.status==='Në pritje').length+' kërkesa në pritje.'],[/raport/,'reports','Hap raportin dhe zgjidh diktimin.'],[/kerkes|rinov/,2,'Shqyrto kërkesat e pacientit dhe barnatores.']]:
 [[/stok|mbar|barna|jav/,0,data.inventory.filter(m=>{let x=stockForecast(m);return x.days!==null&&x.days<=7}).map(m=>m.name).join(', ')||'Nuk ka sinjal 7-ditor nga shitjet e ditarit.'],[/skad|seri/,1,z.batches.filter(x=>dayGap(x.end)<=90).length+' seri brenda pragut 90-ditor ose të skaduara.'],[/porosi|recet/,2,own('orders').filter(x=>x.status==='Në pritje').length+' porosi në pritje.'],[/shitje|fitim/,3,'Hap ditarin sipas periudhës.']];
 const hit=choices.find(c=>c[0].test(t));
 $('#smAnswer').innerHTML=hit?sc('<p>'+E(hit[2]||'Pa të dhëna.')+'</p>'+(typeof hit[1]==='number'?sb('Hap','Tab',hit[1]):btn('Hap','nav',hit[1]))):smHint('Nuk e gjeta këtë pyetje. Provo një shembull më sipër.');
}
function smartTools(k,id){
 const z=smartData();
 switch(k){
 case'Ask':{
 const examples={patient:['Kur e kam termin?','Terapia ime','Raportet e mia'],doctor:['Përmbledhje e dosjes','Radha','Kërkesat'],pharmacy:['Stoku për javën','Skadimet','Shitjet']}[role];
 smartForm('Pyet Mjeku Smart',smHint('Kërkim me fjalë kyçe në të dhënat demo. Nuk jep këshilla klinike.')+smRow(examples.map(q=>sb(q,'Example',q,'quiet')).join(''))+'<label>Pyetja<input id="smQuery" required name="q" maxlength="250"></label>'+sb('Dikto','Voice','smQuery')+'<div id="smAnswer" aria-live="polite"></div>',v=>{smartAsk(v.q);return true},'Kërko');return}
 case'Example':$('#smQuery').value=id;return smartAsk(id);
 case'Voice':{
 const el=$('#'+id),S=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!S)return toast('Diktimi nuk mbështetet. Përdor tastierën.');
 if(!window.confirm('Shfletuesi mund ta dërgojë zërin për transkriptim. Përdor vetëm tekst fiktiv. Vazhdo?'))return;
 const rec=new S();rec.lang='sq-AL';rec.onresult=e=>{if(el.isConnected){el.value=(el.value+' '+e.results[0][0].transcript).trim();el.dispatchEvent(new Event('input',{bubbles:true}))}};rec.onerror=()=>toast('Diktimi nuk u krye. Shkruaj manualisht.');rec.start();return}
 case'Summary':{
 const r=own('reports').find(x=>x.id===id);if(!r)return;
 return modal('Përmbledhje e raportit',sc('<h3>'+E(r.title)+'</h3>'+smHint(r.date+' · '+r.doctor)+'<div id="smOriginal" class="stack">'+[['Historia',r.structured?.history||r.history||r.notes],['Shënimi i mjekut',r.diagnosis],...(r.structured?.sections||r.sections||[])].filter(x=>x[1]).map(([n,v])=>'<b>'+E(n)+'</b><p>'+E(v)+'</p>').join('')+'</div>'+sb('Provo përkthimin lokal · EN','Translate')+'<p class="small" id="smTranslation" role="status"></p>'+btn('Raporti i plotë','report',id)))}
 case'Local':return localDocs();case'Sim':return smartDemo(+id);case'Structure':return smStructure();case'Gaps':{
 const missing=[...document.querySelectorAll('#rDynamic textarea')].filter(e=>!e.value.trim()).map(e=>e.parentElement.firstChild.textContent);
 $('#smGaps').textContent=missing.length?'Pa plotësuar · '+missing.join(' / '):'Fushat e tekstit janë plotësuar. Verifiko përmbajtjen.';return}
 case'Check':{
 const values=[...document.querySelectorAll('#rxLines input[list]')].map(i=>normPlace(i.value.trim())).filter(Boolean);
 const z=shared16(live.visits.find(v=>v.id===id)?.patient),allowed=z.mine;
 const prev=allowed?z.plans.map(p=>normPlace(p.name)):[];
 const hits=values.filter((n,i)=>values.indexOf(n)!==i||prev.includes(n));
 $('#smCheck').textContent=(hits.length?'Emra të përsëritur · '+hits.join(', '):'Pa emra identikë të përsëritur.')+' Alergjitë · '+(allowed?z.profile.allergy||'Pa shënim':'Pa qasje')+'. Verifiko manualisht alergjitë dhe ndërveprimet. Nuk kryhet analizë klinike.';return}
 case'Translate':return translateDemo();
 case'Alerts':return modal('Kujtesat',notificationSettings()+smRow(sb('Aktivizo dhe provo zërin','Sound')+sb('Pa zë','Silent'))+smHint('Zëri vlen për terapinë në skedën aktive gjatë këtij sesioni.'));
 case'Sound':try{smartAudio??=new AudioContext();smartAudio.resume().then(smartTone).catch(()=>toast('Zëri nuk u aktivizua.'))}catch{toast('Zëri nuk mbështetet.')}return;
 case'Silent':if(smartAudio)smartAudio.close();smartAudio=null;return toast('Zëri u çaktivizua.');
 case'Ics':{
 const a=own('appointments').find(x=>x.id===id);if(!a)return;
 const url=URL.createObjectURL(new Blob([['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mjeku//SQ','BEGIN:VEVENT','UID:'+a.id+'@mjeku.demo','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z','DTSTART:'+a.date.replaceAll('-','')+'T'+a.time.replace(':','')+'00','DURATION:PT30M','SUMMARY:Termin demo','END:VEVENT','END:VCALENDAR',''].join('\r\n')],{type:'text/calendar'}));const link=document.createElement('a');link.href=url;link.download='termin.ics';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return}
 case'Video':return modal('Konsulta me video',sc('<video id="smPreview" muted playsinline autoplay style="width:100%;border-radius:18px;background:#12363a"></video>'+smHint('Provë lokale e kamerës pa transmetim te personi tjetër.')+sb('Provo kamerën','Cam')+btn('Mbyll','close','','quiet')+btn('Cakto me mesazh','nav','messages','secondary')));
 case'Cam':{
 const el=$('#smPreview');if(smartVideo||!navigator.mediaDevices)return toast('Kamera nuk është e lirë.');
 navigator.mediaDevices.getUserMedia({video:true}).then(s=>{if(!el.isConnected||!$('#modal').open||smartVideo)return s.getTracks().forEach(t=>t.stop());el.srcObject=smartVideo=s}).catch(()=>toast('Kamera nuk u hap.'));return}
 case'Ocr':{
 modal('Lexo tekst nga foto',sc(smHint('Vetëm imazhe demo. Kontrollo tekstin përpara përdorimit.')+'<input type="file" id="smFile" accept="image/*"><textarea id="smText" rows="6" placeholder="Teksti i njohur ose shënimi manual"></textarea>'+sb('Ruaj shënimin','OcrSave')));
 $('#smFile').onchange=async e=>{const el=$('#smText');try{const img=await readPhoto(e.target.files[0]);el.value=(await new window.TextDetector().detect(img)).map(r=>r.rawValue).join('\n');if(!el.value)throw Error()}catch{toast('OCR nuk u krye. Shkruaj manualisht.')}};return}
 case'OcrSave':{const note=$('#smText').value.trim();if(!note)return toast('Shto tekst.');if(role==='patient')z.notes.unshift({title:'Dokument',noteType:'OCR',patient:patientDemo,note,date:stamp()});else(z.files??=[]).unshift(note);save();close();render();return}
 case'Devices':return modal('Në telefon',sc(smRow(sb('Skedarët','Local')+btn('Skano','scan','product','secondary')+sb('Foto në tekst','Ocr')+btn('Pamja','nav','profile','secondary')+btn('Instalimi','installInfo','','secondary'))+smHint('Parapamje e integrimeve që kërkojnë aplikacion ose shërbim shtesë.')+['Biometria','Ora inteligjente','NFC','Widget','Push','Dokumente offline','Përkthimi'].map((t,i)=>'<details><summary>'+t+' · Koncept</summary><p>'+['Rihapja e sesionit me fytyrë ose gisht.','Importi i pulsit dhe hapave me pëlqim.','Identifikimi i vizitës pa kontakt.','Termini dhe kujtesa e radhës në ekranin kryesor.','Njoftime me aplikacionin e mbyllur.','Ruajtja e dokumenteve të zgjedhura në pajisje të mbrojtur.','Përkthimi dhe shpjegimi i dokumenteve për shqyrtim profesional.'][i]+'</p>'+sb('Provo shembullin','Sim',i)+'</details>').join('')+(z.files||[]).map(smHint).join('')));
 }
}
function stopSmart(){if(smartVideo){smartVideo.getTracks().forEach(t=>t.stop());smartVideo=null}}
function smartTick(){
 if(role==='guest'||document.hidden)return;
 const z=smartData(),now=new Date(),time=now.toTimeString().slice(0,5);
 if(role==='patient')for(const p of z.plans)if(p.hour===time&&+p.left>0&&!p.log[stamp()]&&p.alert!==stamp()){p.alert=stamp();smartTone();notify(role,'Kujtesa e terapisë · '+p.hour);checkAlerts()}
 if(role==='pharmacy')for(const b of z.batches){const days=dayGap(b.end);if([90,60,30,0].includes(days)&&b.alert!==stamp()){b.alert=stamp();notify(role,'Kontrollo serinë '+b.series+' · '+days+' ditë');checkAlerts()}}
}
if(typeof window.setInterval==='function')window.setInterval(smartTick,15000);
document.addEventListener('close',stopSmart,true);
function smartIntro(){
 return '<section class="smHero"><div class="between"><div><small>TRI ROLE · NJË RRJEDHË</small><h2>Mjeku Smart</h2></div>'+ic('Heart',28)+'</div><div class="smDemo"><button data-action="signin" data-id="patient:smart">'+ic('Activity')+'<b>Shëndeti im</b><span>Matjet dhe terapia</span></button><button data-action="signin" data-id="doctor:smart">'+ic('Stethoscope')+'<b>Vizita ime</b><span>Radha dhe diktimi</span></button><button data-action="signin" data-id="pharmacy:smart">'+ic('Package')+'<b>Stoku im</b><span>Parashikimi i furnizimit</span></button></div></section>';
}
function smartDemo(i){
 const z=smartData(),pt=role==='patient';
 const next=own('appointments').filter(x=>x.status==='Konfirmuar').sort((a,b)=>a.date.localeCompare(b.date))[0];
 const items=[
 ['Biometri','Kërkohet identifikim në pajisje.','Simulo verifikimin','Shembull i konfirmimit. Kyçja aktuale vazhdon me fjalëkalim.'],
 ['Ora inteligjente','Matje fiktive · 6 420 hapa dhe puls 76 bpm.',pt?'Importo shembullin':'Shiko mostrën','6 420 hapa · 76 bpm'],
 ['NFC','Afro kartelën demo për identifikim.','Simulo leximin','Kartela DEMO-024 · Kërko konfirmimin e identitetit.'],
 ['Widget','Parapamje në ekranin kryesor.','Shfaq miniaplikacionin',pt?(next?next.date+' · '+next.time:'Pa termin')+' / '+z.plans.length+' kujtesa':role==='doctor'?data.appointments.length+' termine':data.orders.length+' porosi'],
 ['Push','Shembull pa të dhëna personale.','Provo njoftimin lokal','Mjeku · Ke një përditësim. Hape aplikacionin.'],
 ['Dokumente lokale','Dokumente të ruajtura në këtë shfletues.','Hap skedarët',''],
 ['Përkthimi i raportit','Shembull fiks i përkthimit · Kontrolli i radhës','Shfaq në anglisht','Next follow-up appointment']
 ];
 const [t,h,b,msg]=items[i];modal(t+' · Simulim',sc(smHint(h)+'<button class="primary" id="smSim">'+b+'</button><div id="smSimResult" aria-live="polite"></div>'));
 $('#smSim').onclick=e=>{if(i===5)return localDocs();if(i===1&&pt){for(const [name,value,unit] of [['Hapa','6420','hapa'],['Pulsi','76','bpm']])z.readings.push({name,value,unit,date:stamp()});save();render()}if(i===4)buzz();e.currentTarget.disabled=true;$('#smSimResult').innerHTML=sc(E(msg))};
}
async function localDocs(){
 modal('Skedarët e mi',sc(smHint('Vetëm PDF dhe figura fiktive deri në 5 MB. Ruhen në këtë shfletues pa enkriptim shtesë, të përbashkëta për rolin. Hapja fillestare e faqes kërkon internet.')+'<input id="smDoc" type="file" accept="application/pdf,image/png,image/jpeg"><p id="smDocStatus" role="status"></p><div id="smDocs"></div>'));
 const status=$('#smDocStatus'),el=$('#smDocs'),input=$('#smDoc'),owner=role;
 const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 const fail=()=>status.textContent='Ruajtja lokale nuk u krye.';
 try{
 const open=indexedDB.open('mjeku-docs',1);open.onupgradeneeded=()=>open.result.createObjectStore('files',{keyPath:'id'});const db=await req(open);
 const run=(type,...args)=>req(db.transaction('files',type==='getAll'?'readonly':'readwrite').objectStore('files')[type](...args));
 async function refresh(){
 const files=(await run('getAll')).filter(x=>x.owner===owner);
 el.innerHTML=files.map((x,i)=>'<div class="listrow"><b class="grow">'+E(x.file.name)+'</b><button class="secondary" data-file="'+i+'">Shkarko</button><button class="quiet" data-delete="'+i+'">Hiq</button></div>').join('')||smHint('Nuk ka skedarë.');
 el.onclick=async e=>{const b=e.target.dataset;if(b.file!=null){let a=document.createElement('a'),file=files[b.file].file;a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)}else if(b.delete!=null&&confirm('Hiq skedarin lokal?'))try{await run('delete',files[b.delete].id);await refresh()}catch{fail()}};
 }
 input.onchange=async()=>{const file=input.files[0];if(!file)return;if(file.size>5*1024*1024||!['application/pdf','image/png','image/jpeg'].includes(file.type))return status.textContent='Zgjidh PDF, JPG ose PNG deri në 5 MB.';
 try{await run('put',{id:uid('doc'),file,owner});input.value='';status.textContent='U ruajt lokalisht.';await refresh()}catch{fail()}};
 await refresh();
 }catch{fail()}
}
function smStructure(){
 const el=$('#smDictation'),sections=[...document.querySelectorAll('#rDynamic [data-section]')];
 const mapping=[['anamneza',$('#rHistory')],['historiku',$('#rBackground')],['diagnoza',$('#rManual')],['ekzaminimi',sections[0]],['vlerësimi',sections[1]],['plani',sections[2]]];
 const re=/(?:^|\s)(anamneza|historiku|diagnoza|ekzaminimi|vlerësimi|plani)\s*[:.,-]?\s+/gi;
 const tokens=el.value.trim().split(re);let n=0;
 for(let i=1;i<tokens.length;i+=2){const dest=mapping.find(([key])=>key===tokens[i].toLowerCase())?.[1],v=tokens[i+1]?.trim();if(!dest||!v)continue;dest.value=(dest.value+' '+v).trim();dest.dispatchEvent(new Event('input',{bubbles:true}));n++}
 $('#smGaps').textContent=n?'U shtuan '+n+' pjesë. Rishiko fushat dhe tekstin e mbetur para miratimit.':'Përdor titujt e treguar për të ndarë tekstin.';
}
let smartAudio;
function smartTone(){
 if(!smartAudio||smartAudio.state!=='running')return;
 const vol=smartAudio.createGain(),o=smartAudio.createOscillator(),now=smartAudio.currentTime;
 o.frequency.value=660;vol.gain.setValueAtTime(.07,now);vol.gain.exponentialRampToValueAtTime(.0001,now+.46);o.connect(vol);vol.connect(smartAudio.destination);o.start();o.stop(now+.5);
}
function weekList(){
 const byDay=Array.from({length:7},(_,i)=>new Date(Date.parse(calendarDay)+86400000*i).toISOString().slice(0,10));
 return '<details class="card stack"><summary>7 ditë nga '+E(date(calendarDay))+'</summary>'+byDay.map(d=>row('CalendarDays',date(d),own('appointments').filter(a=>a.date===d&&a.status!=='Anuluar').map(a=>a.time+' · '+(role==='patient'?a.doctor:a.patient)).join(', ')||'Pa termine',btn('Hap','calday',d,'quiet'))).join('')+'</details>';
}
async function translateDemo(){
 const el=$('#smTranslation'),source=$('#smOriginal');
 if(!el||!source)return;
 try{
 const t=await window.Translator.create({sourceLanguage:'sq',targetLanguage:'en'});
 el.textContent=await t.translate(source.innerText);t.destroy();
 }catch{el.textContent='Përkthimi lokal shqip–anglisht nuk është i disponueshëm në këtë pajisje.'}
}

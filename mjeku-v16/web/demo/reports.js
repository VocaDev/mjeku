'use strict';
let workingReport;
const byCode=code=>specialtiesSQ.find(p=>p.code===code);
const sqCompare=(a,b)=>a.localeCompare(b,'sq');
const specialtyOf=d=>byCode(d.code);
const reportAssets={logo:'Logoja',signature:'Nënshkrimi',seal:'Vula'};
function reportLayout(p,t){
 if(/^Plan|Rekomandime/.test(t))return ['Objektivat','Hapat e planifikuar','Rivlerësimi'];
 if(/operativ|procedure|intervenimi|implantimi|biopsie/.test(t))return ['Indikacioni','Përshkrimi i procedurës','Ecuria pas ndërhyrjes'];
 if(/Recetë/.test(t))return ['Produkti','Udhëzimi i dokumentuar','Shënime'];
 if(/Holter/.test(t))return ['Kohëzgjatja e regjistrimit','Ritmi dhe episodet','Përfundimi'];
 if(/EKG/.test(t))return ['Ritmi dhe frekuenca','Intervalet dhe morfologjia','Përfundimi'];
 if(/eko|OCT|Doppler|endoskopie|skanimi/.test(t))return ['Teknika dhe regjioni','Gjetjet e ekzaminimit','Përfundimi'];
 if(/Odontogram|dentar|endodontik|periodontal/.test(t))return ['Dhëmbi ose zona','Gjetjet dentare','Procedurat e dokumentuara'];
 if(/Referim|Fletudhëzim/.test(t))return ['Shërbimi pritës','Arsyeja e referimit','Dokumentet shoqëruese'];
 if(/Kartelë|Regjistër|Grafik|Ditar/.test(t))return ['Periudha e regjistrimit','Të dhënat e regjistruara','Ndryshimet e vërejtura'];
 if(/PATH|MICRO|BIOCHEM/.test(p.code))return ['Mostra dhe metoda','Rezultatet','Interpretimi'];
 if(p.group.includes('Stomatologji'))return ['Regjioni oral','Ekzaminimi','Ndjekja'];
 return ['Ekzaminimi · '+p.name,'Vlerësimi i mjekut','Plani dhe kontrolli'];
}
function startReport(patient,code='FAM'){
 const guest=role==='guest';
 workingReport={guest,patient:guest?'Pacienti 024':patient||'Arta Berisha',code,clinic:'Klinika Demo',doctor:guest?'Dr. A. Krasniqi':person(),assets:{},versions:{},model:0,sort:'az',scope:'profile',footer:'',custom:'',stamp:new Date().toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'})};
 editReport();
}
function reportState(d){
 const p=specialtyOf(d);
 const v=d.versions[p.code]??={history:'',background:'',dx:[],manual:'',measures:{},sections:{}};
 v.sections[d.model]??=['','',''];
 return v;
}
function namesHTML(q,sort,code){
 const norm=normPlace(q.trim());
 const list=specialtiesSQ.filter(p=>normPlace([p.name,p.group,p.who,p.code].join(' ')).includes(norm)).sort((a,b)=>sort==='group'?sqCompare(a.group,b.group)||sqCompare(a.name,b.name):sqCompare(a.name,b.name)*(sort==='za'?-1:1));
 return list.map(p=>'<option value="'+p.code+'" '+(p.code===code?'selected':'')+'>'+E((sort==='group'?p.group+' · ':'')+p.name)+'</option>').join('');
}
function editReport(){
 const d=workingReport,p=specialtyOf(d);
 trialModal(d.guest?'Provo raportin elektronik':'Raport i ri',
 '<div class="reportEditor stack"><p class="small">Vetëm për provë. Përdor të dhëna dhe imazhe fiktive.</p>'+
 (d.guest?'':'<label>Pacienti<select id="rPatient">'+medOptions([...new Set([d.patient,...data.appointments.map(a=>a.patient)])],d.patient)+'</select></label>')+
 '<div class="reportPair"><label>Kërko specializimin<input id="rSearch" type="search" placeholder="P.sh. kardiolog"></label><label>Renditja<select id="rSort">'+[['az','A – Z'],['za','Z – A'],['group','Sipas fushës']].map(([k,v])=>'<option value="'+k+'" '+(d.sort===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label></div>'+
 '<label>Specializimi · 53 profile<select id="rSpecialty">'+namesHTML('',d.sort,d.code)+'</select></label><p id="rHint" class="small" role="status"></p>'+
 '<div id="rDynamic" class="stack"></div>'+
 '<details class="rDetail" open><summary>Identiteti i klinikës</summary><div class="stack">'+
 (!d.guest?'<label>Modeli i klinikës<select id="brandPreset"><option value="">Personalizo</option>'+data.templates.map(t=>'<option value="'+E(t.id)+'" '+(t.id===d.custom?'selected':'')+'>'+E(t.name)+'</option>').join('')+'</select></label>':'')+
 '<div class="reportPair"><label>Emri i klinikës<input id="rClinic" maxlength="90" value="'+E(d.clinic)+'"></label><label>Emri i mjekut<input id="rDoctor" maxlength="90" value="'+E(d.doctor)+'"></label></div>'+
 brandInputs(d)+
 '<p class="small">Nënshkrimi dhe vula janë vetëm elemente vizuale. Nuk përbëjnë nënshkrim digjital të verifikuar.</p></div></details>'+
 '<p role="alert" id="rError"></p>'+btn('Gjenero raportin','readyReport','','primary','FileText')+(d.guest?btn('Hap panelin e mjekut','signin','doctor:reports','quiet'):'')+'</div>');
 const editor=$('.reportEditor');
 if(!d.guest){
  const patientDrafts=new Map([[d.patient,d.versions]]);
  $('#rPatient').onchange=e=>{
   d.patient=e.target.value;
   if(!patientDrafts.has(d.patient))patientDrafts.set(d.patient,{});
   d.versions=patientDrafts.get(d.patient);
   renderClinical(d);
  };
  $('#brandPreset').onchange=e=>{d.custom=e.target.value;const t=find('templates',d.custom);d.footer=t?.footer||'';if(t)$('#rClinic').value=d.clinic=t.clinic};
 }
 $('#rClinic').oninput=e=>d.clinic=e.target.value;
 $('#rDoctor').oninput=e=>d.doctor=e.target.value;
 function selectProfile(code){
  if(!code||code===d.code)return;
  d.code=code;d.model=0;renderClinical(d);
 }
 function filterProfiles(){
  d.sort=$('#rSort').value;
  const sel=$('#rSpecialty');
  sel.innerHTML=namesHTML($('#rSearch').value,d.sort,d.code);
  sel.disabled=!sel.options.length;
  $('#rHint').textContent=sel.disabled?'Nuk u gjet profil. Ndrysho kërkimin.':'';
  if($('#rSearch').value.trim()&&sel.options.length>1){
   const q=normPlace($('#rSearch').value.trim());
   const match=[...sel.options].find(o=>normPlace(byCode(o.value).name).startsWith(q));
   if(match)sel.value=match.value;
  }
  selectProfile(sel.value);
 }
 $('#rSearch').oninput=filterProfiles;$('#rSort').onchange=filterProfiles;
 $('#rSpecialty').onchange=e=>selectProfile(e.target.value);
 renderClinical(d);bindBrand(editor,d);
}
function renderClinical(d){
 const p=specialtyOf(d),v=reportState(d);
 $('#rDynamic').innerHTML=(d.guest?'':'<details class="rDetail"><summary>Diktim i strukturuar</summary><div class="stack"><p class="small">Përdor titujt Anamneza, Historiku dhe Diagnoza. Për modelin standard mund të përdorësh edhe Ekzaminimi, Vlerësimi dhe Plani. Kontrollo ndarjen para dërgimit.</p><textarea id="smDictation" placeholder="Anamneza … Diagnoza …"></textarea>'+smRow(sb('Dikto','Voice','smDictation')+sb('Ndaj sipas titujve','Structure'))+'</div></details>')+(d.guest?'':smRow(sb('Dikto anamnezën' ,'Voice','rHistory')+sb('Dikto diagnozën','Voice','rManual')+sb('Rishiko fushat','Gaps')))+'<div id="smGaps" role="status"></div>'+'<label>Modeli i raportit<select id="rModel">'+p.models.map((t,i)=>'<option value="'+i+'" '+(i===d.model?'selected':'')+'>'+E(t)+'</option>').join('')+'</select></label>'+
 '<div class="clinicalBlock stack"><h3>Anamneza · '+E(p.name)+'</h3><label>'+E(p.h)+'<textarea id="rHistory" rows="2" placeholder="Shkruaj historinë e rastit…">'+E(v.history)+'</textarea></label><label>Historiku, alergjitë dhe barnat e mëparshme<textarea rows="2" id="rBackground">'+E(v.background)+'</textarea></label></div>'+
 '<div class="clinicalBlock stack"><h3>Diagnoza ose lloji i rastit</h3>'+out('Kërko në ICD-10 · OBSH','https://icd.who.int/browse10/2019/en/','link')+'<div class="reportPair"><input id="rDxSearch" type="search" aria-label="Kërko diagnozën" placeholder="Kërko diagnozën…"><select id="rScope" aria-label="Lista e diagnozave"><option value="profile">Sipas profilit</option><option value="all" '+(d.scope==='all'?'selected':'')+'>Të gjitha A – Z</option></select></div><div id="rChosen"></div><div id="rMatches"></div><label>Shënim ose diagnozë tjetër<input id="rManual" maxlength="200" value="'+E(v.manual)+'"></label><p class="small">Lista përmban shembuj diagnozash, simptomash dhe llojesh rastesh. Zgjedhjen e bën mjeku.</p></div>'+
 '<details class="rDetail"><summary>Matjet · '+E(p.name)+'</summary><div class="reportPair">'+p.measures.map((m,i)=>'<label>'+E(m)+'<input data-measure="'+i+'" maxlength="80" value="'+E(v.measures[i])+'"></label>').join('')+'</div></details>'+
 '<div class="clinicalBlock stack"><h3>'+E(p.models[d.model])+'</h3>'+reportLayout(p,p.models[d.model]).map((l,i)=>'<label>'+E(l)+'<textarea rows="2" maxlength="1200" data-section="'+i+'">'+E(v.sections[d.model][i])+'</textarea></label>').join('')+'</div>';
 $('#rModel').onchange=e=>{d.model=+e.target.value;renderClinical(d)};
 $('#rHistory').oninput=e=>v.history=e.target.value;
 $('#rBackground').oninput=e=>v.background=e.target.value;
 $('#rManual').oninput=e=>v.manual=e.target.value;
 $('#rDynamic').querySelectorAll('[data-measure]').forEach(el=>el.oninput=()=>v.measures[el.dataset.measure]=el.value);
 $('#rDynamic').querySelectorAll('[data-section]').forEach(el=>el.oninput=()=>v.sections[d.model][el.dataset.section]=el.value);
 function dxList(){
  const q=normPlace($('#rDxSearch').value.trim());
  const choices=[...new Set((d.scope==='all'?specialtiesSQ:[p]).flatMap(s=>s.dx))].filter(x=>normPlace(x).includes(q)&&!v.dx.includes(x)).sort(sqCompare);
  $('#rChosen').innerHTML=v.dx.map((x,i)=>'<button data-unset="'+i+'" aria-label="Hiq '+E(x)+'">'+E(x)+' ×</button>').join('');
  $('#rMatches').innerHTML=choices.map((x,i)=>'<button data-set="'+i+'">+ '+E(x)+'</button>').join('')||'<p class="small">Nuk ka rezultate të tjera.</p>';
  $('#rMatches').onclick=e=>{if(e.target.dataset.set!=null){v.dx.push(choices[e.target.dataset.set]);dxList()}};
  $('#rChosen').onclick=e=>{if(e.target.dataset.unset!=null){v.dx.splice(+e.target.dataset.unset,1);dxList()}};
 }
 $('#rDxSearch').oninput=dxList;$('#rScope').onchange=e=>{d.scope=e.target.value;dxList()};dxList();
}
function bindBrand(editor,d){
 const pad=$('#signPad'),ctx=pad.getContext('2d');
 ctx.strokeStyle='#153e74';ctx.lineWidth=4;ctx.lineCap='round';
 let busy=0,pen=null;
 const tickets={};
 function update(k,url){
  const img=$('#img'+k);img.hidden=!url;
  if(url){d.assets[k]=url;img.src=url}else{delete d.assets[k];img.removeAttribute('src')}
  editor.querySelector('[data-remove="'+k+'"]').hidden=!url;
 }
 function wipe(){ctx.clearRect(0,0,pad.width,pad.height);update('signature','')}
 for(const k in reportAssets){
  editor.querySelector('[data-remove="'+k+'"]').onclick=()=>{tickets[k]={};if(k==='signature')wipe();else update(k,'')};
  $('#file'+k).onchange=async e=>{
   const file=e.target.files[0];if(!file)return;
   const token=tickets[k]={};e.target.value='';
   const make=editor.querySelector('[data-action="readyReport"],[data-action="shopPreview"]');
   make.disabled=true;busy++;$('#rError').textContent='';
   try{
    if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error();
    const img=await readPhoto(file);
    if(editor.isConnected&&token===tickets[k]){
     if(k==='signature')wipe();
     update(k,canvasFor(img,480).toDataURL('image/jpeg',.82));
    }
   }catch{if(editor.isConnected)$('#rError').textContent='Zgjidh një foto PNG, JPG ose WebP deri në 16 MB.'}
   finally{if(!--busy)make.disabled=false}
  };
 }
 const xy=e=>{const r=pad.getBoundingClientRect();return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height]};
 pad.onpointerdown=e=>{pen=e.pointerId;pad.setPointerCapture(pen);ctx.beginPath();ctx.moveTo(...xy(e))};
 pad.onpointermove=e=>{if(e.pointerId===pen){ctx.lineTo(...xy(e));ctx.stroke()}};
 pad.onpointerup=pad.onpointercancel=e=>{if(e.pointerId===pen){pen=null;update('signature',pad.toDataURL('image/png'))}};
 $('#wipePad').onclick=wipe;
}
function readyReport(){
 const d=workingReport,p=specialtyOf(d),v=reportState(d),model=p.models[d.model];
 if($('#rSpecialty').disabled||!d.clinic.trim()||!d.doctor.trim()){
  $('#rError').textContent='Zgjidh një profil dhe plotëso emrin e klinikës dhe të mjekut.';return;
 }
 const report={patient:d.patient,title:model,clinic:d.clinic,doctor:d.doctor,assets:{...d.assets},stamp:d.stamp,profile:p.name,footer:d.footer,
 diagnosis:[...v.dx,v.manual].filter(Boolean).join(' · '),history:v.history,background:v.background,
 measures:p.measures.map((l,i)=>[l,v.measures[i]]).filter(x=>x[1]?.trim()),
 sections:reportLayout(p,model).map((label,i)=>[label,v.sections[d.model][i]])};
 reportPreview(report,true);
}
function reportPreview(r,editing=false){
 const picture=k=>/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(r.assets[k]||'')?'<img class="brandPic" alt="'+reportAssets[k]+'" src="'+r.assets[k]+'">':'';
 const paragraph=(label,val)=>'<section><h3>'+E(label)+'</h3><p class="trialNotes">'+E(val?.trim()||'—')+'</p></section>';
 const guest=role==='guest';
 const html='<article id="paperTrial" class="reportPaper"><div class="row">'+picture('logo')+'<div><strong>'+E(r.clinic)+'</strong><p>'+E(r.profile)+'</p></div></div><hr><small>RAPORT DEMO · '+E(r.stamp)+'</small><h2>'+E(r.title)+'</h2><p>Pacienti · '+E(r.patient)+'</p>'+
 paragraph('Anamneza',r.history)+(r.background?paragraph('Historiku dhe alergjitë',r.background):'')+paragraph('Diagnoza / rasti',r.diagnosis)+
 (r.measures.length?'<h3>Matjet</h3><div class="rMetrics">'+r.measures.map(([l,v])=>'<div><small>'+E(l)+'</small><br><b>'+E(v)+'</b></div>').join('')+'</div>':'')+
 r.sections.map(pair=>paragraph(...pair)).join('')+'<hr><div class="between rSign"><div><b>'+E(r.doctor)+'</b>'+picture('signature')+'<small>Nënshkrimi</small></div><div>'+picture('seal')+'<small>Vula</small></div></div><p>'+E(r.footer)+'</p><small>Dokument prove · Pa vlefshmëri klinike ose ligjore</small></article>';
 trialModal('Raporti elektronik',html+'<div class="phoneBar">'+(editing?btn('Ndrysho','editTrial','','secondary'):'')+btn('Printo / PDF','printTrial','','primary','FileDown')+'</div><p class="small">Për PDF, zgjidh ruajtjen si PDF gjatë printimit.</p>'+
 (guest?btn('Kyçu si mjek','signin','doctor:reports','secondary'):editing?'<p class="small">Raporti dhe imazhet do të ruhen në këtë shfletues për pacientin demo.</p>'+btn('Ruaj dhe dërgo te pacienti','publishDemoReport'):''));
 if(editing)workingReport.preview=r;
}
function deliverReport(){
 if(role!=='doctor'||!workingReport?.preview||workingReport.guest)return;
 const r=workingReport.preview;
 const item={id:uid('R'),date:today,patient:r.patient,doctor:r.doctor,title:r.title,diagnosis:r.diagnosis,notes:r.history,template:r.profile,structured:r,status:'Dërguar'};
 const next={...data,reports:[...data.reports,item],notices:[...data.notices]};
 if(r.patient==='Arta Berisha')next.notices.unshift({to:'patient',text:'Raport i ri · '+r.title,action:'report',id:item.id});
 try{localStorage.setItem('voca-mjeku-demo',JSON.stringify(next))}catch{return toast('Nuk ka hapësirë. Hiq ndonjë imazh ose ruaje raportin si PDF.')}
 data=next;workingReport=null;close();nav('reports');toast('Raporti u ruajt në dosjen demo.');
}

function brandInputs(d){return '<div class="assetsRow">'+Object.entries(reportAssets).map(([k,l])=>'<div><label class="assetPicker">'+l+'<img alt="" id="img'+k+'" '+(d.assets[k]?'src="'+d.assets[k]+'"':'hidden')+'><span>Ngarko foto</span><input type="file" id="file'+k+'" accept="image/jpeg,image/png,image/webp"></label><button data-remove="'+k+'" class="link" '+(d.assets[k]?'':'hidden')+'>Hiq</button></div>').join('')+'</div>'+
 '<details><summary>Nënshkruaj me gisht ose maus</summary><canvas width="720" height="240" id="signPad" aria-label="Zona për nënshkrimin"></canvas><button class="quiet" id="wipePad">Pastro vizatimin</button></details>';}

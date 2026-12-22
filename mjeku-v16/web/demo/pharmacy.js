'use strict';
let shopDraft=null;
const shopModels=['Kontrolli i recetës','Fletë përgatitjeje','Raport i mungesave','Faturë jofiskale','Fletë tërheqjeje'];
const shopPrompts=['Vërejtjet e farmacistit','Shënime për përgatitjen','Kërkesë për furnizim','Shënim për pagesën','Shënim për tërheqjen'];
function shopCatalog(){
 if(role==='pharmacy')return data.inventory;
 const sample=structuredClone(seed.inventory);
 catalog.forEach(([name,g,pack],i)=>sample.push({id:'CAT'+i,name,group:groups[g],pack:pack||'Tableta',stock:5+i%11,price:2+i*.28}));
 return sample;
}
function shopStart(id=''){
 const rx=id&&role==='pharmacy'?own('rx').find(r=>r.id===id&&r.lines&&r.approvedAt):null;
 if(id&&!rx)return;
 const branch=rx?.shop|| (role==='pharmacy'?inventoryShop:'');
 const products=shopCatalog().map(m=>({...m,stock:role==='guest'?m.stock:quantityAt(m,branch)}));
 const order=rx&&find('orders',rx.order);
 const items=rx?rx.lines.map(l=>{
  const product=products.find(m=>m.id===l.med);
  return {...l,stock:product?.stock??0,price:product?.price??0};
 }):products.slice(1,4).map((m,i)=>({...m,med:m.id,q:i===1?2:1}));
 const code=specialtiesSQ.find(p=>p.name===rx?.specialty||rx?.specialty==='Stomatologji'&&p.code==='DENT'||rx?.specialty==='Pneumologji'&&p.code==='PULM')?.code||'FAM';
 shopDraft={items,products,specialty:rx?.specialty||'',code,sort:'az',model:0,brand:role==='guest'?'Barnatorja Demo':shopTitle(branch),author:'Farmacisti demo',patient:rx?.patient||'Pacienti 024',ref:rx?.id||'Provë 024',linked:!!rx,original:order?.price,status:order?.status||'Simulim',assets:{},notes:{},dx:'',stamp:new Date().toLocaleDateString('de-DE'),saved:false};
 shopEditor();
}
function shopProductList(d,q=''){
 const p=byCode(d.code);
 const field=p.group.includes('Stomatologji')||p.code==='MAXFAC'?'Stomatologji':p.code==='PULM'?'Pneumologji':p.code==='ALLERG'?'Alergologji':p.name;
 const items=d.products.filter(m=>!d.items.some(l=>l.med===m.id)&&normPlace(m.name+' '+m.pack).includes(normPlace(q.trim()))&&(!d.restrict||fieldsOf(m).includes(field))).sort((a,b)=>d.sort==='group'?sqCompare(fieldsOf(a)[0],fieldsOf(b)[0])||alpha(a,b):alpha(a,b)*(d.sort==='za'?-1:1));
 return items.map(m=>'<button data-addmed="'+E(m.id)+'"><span>'+E(m.name)+'<small>'+E(m.pack)+' · '+m.stock+' në stok</small></span>'+ic('Plus',18)+'</button>').join('')||'<p class="small">Nuk ka produkte të tjera në këtë përzgjedhje. Provo katalogun e plotë.</p>';
}
function missing(d,l){return d.linked&&d.status!=='Anuluar'?0:Math.max(0,l.q-l.stock)}
function shopTotals(d){
 const qty=d.items.reduce((n,l)=>n+l.q,0),lack=d.items.reduce((n,l)=>n+missing(d,l),0);
 const cost=d.linked?d.original:d.items.reduce((n,l)=>n+Math.round(100*l.price)*l.q,0)/100;
 return {qty,lack,cost};
}
function shopRows(d){
 return d.items.map((l,i)=>'<div class="shopLine"><div><b>'+E(l.name)+'</b><p class="small">'+E(l.pack)+' · '+(d.linked?'Stok aktual ':'Stok demo ')+l.stock+'</p></div>'+
 (d.linked?'<b>× '+l.q+'</b>':'<label>Paketa<input aria-label="Paketa '+E(l.name)+'" type="number" min="1" max="9999" step="1" data-qty="'+i+'" value="'+l.q+'"></label><button data-drop="'+i+'" aria-label="Hiq '+E(l.name)+'" class="round">'+ic('X',17)+'</button>')+'</div>').join('')||'<p>Shto të paktën një produkt nga katalogu.</p>';
}
function refreshShop(d){
 const {qty,lack,cost}=shopTotals(d);
 $('#shopCalc').innerHTML='<div class="between"><b>'+qty+' pako</b><b>'+money(cost)+'</b></div><p>'+(d.linked?'Porosia · '+E(d.status):!qty?'Lista është bosh.':lack?'Mungojnë '+lack+' pako. Kontrollo raportin e mungesave.':'Të gjitha sasitë janë në stokun e provës.')+'</p>';
}
function shopEditor(){
 const d=shopDraft;
 trialModal('Dokumentet e barnatores','<div class="reportEditor stack"><p class="small">'+(d.linked?'Recetë e miratuar · '+E(d.ref)+' · '+E(d.patient)+'. Sasitë e porosisë nuk ndryshohen.':'Përdor vetëm të dhëna prove. Ky dokument nuk ndryshon inventarin dhe nuk njofton pacientë.')+'</p>'+
 '<label>Modeli i dokumentit<select id="shopModel">'+shopModels.map((t,i)=>'<option value="'+i+'" '+(i===d.model?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
 (d.linked?'<p>'+E(d.specialty||byCode(d.code).name)+'</p>':'<div class="reportPair"><label>Kërko profilin<input id="sQuery" type="search" placeholder="P.sh. stomatolog"></label><label>Renditja<select id="sSort">'+[['az','A – Z'],['za','Z – A'],['group','Sipas fushës']].map(([k,v])=>'<option value="'+k+'" '+(d.sort===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label></div><label>Specializimi · 53 profile<select id="sProfile">'+namesHTML('',d.sort,d.code)+'</select></label><label>Diagnoza ose rasti i shënuar nga mjeku (opsionale)<input id="sDx" list="sCases" value="'+E(d.dx)+'" placeholder="Zgjidh ose shkruaj"><datalist id="sCases"></datalist></label>')+
 '<div class="clinicalBlock stack"><h3>Produktet e recetës</h3><div id="sItems">'+shopRows(d)+'</div><div class="stockPlace" id="shopCalc" aria-live="polite"></div>'+
 (d.linked?'':'<details class="rDetail"><summary>Shto produkte nga katalogu</summary><input type="search" id="sMedSearch" aria-label="Kërko produkt" placeholder="Kërko emrin e produktit…"><label class="row medCheck"><input id="sRestrict" type="checkbox" '+(d.restrict?'checked':'')+'>Vetëm produktet e profilit</label><div id="sMedList"></div></details>')+'</div>'+
 '<label><span id="sPrompt">'+shopPrompts[d.model]+'</span><textarea rows="2" id="sNote" maxlength="600">'+E(d.notes[d.model])+'</textarea></label>'+
 '<details class="rDetail" open><summary>Identiteti i barnatores</summary><div class="stack"><div class="reportPair"><label>Emri i barnatores<input id="sBrand" maxlength="100" value="'+E(d.brand)+'"></label><label>Emri i farmacistit<input id="sAuthor" maxlength="90" value="'+E(d.author)+'"></label></div>'+brandInputs(d)+
 '<p class="small">Logoja, nënshkrimi dhe vula janë vetëm për provë, pa verifikim digjital.</p></div></details><p id="rError" role="alert"></p>'+btn('Gjenero dokumentin','shopPreview','','primary','FileText')+
 (role==='guest'?btn('Simulo rezervimin dhe njoftimin','tryStock','full','secondary','Bell'):btn('Dokumentet e ruajtura','nav','receipts','quiet'))+'</div>');
 bindBrand($('.reportEditor'),d);refreshShop(d);
 $('#sAuthor').oninput=e=>d.author=e.target.value;$('#sBrand').oninput=e=>d.brand=e.target.value;
 $('#sNote').oninput=e=>d.notes[d.model]=e.target.value;
 $('#shopModel').onchange=e=>{d.model=+e.target.value;$('#sPrompt').textContent=shopPrompts[d.model];$('#sNote').value=d.notes[d.model]||''};
 if(d.linked)return;
 const list=()=>$('#sMedList').innerHTML=shopProductList(d,$('#sMedSearch').value);
 function draw(){list();$('#sItems').innerHTML=shopRows(d);refreshShop(d)}
 function sync(){
  const code=$('#sProfile').value;
  if(code&&code!==d.code){d.code=code;$('#sDx').value=d.dx=''}
  $('#sCases').innerHTML=medOptions([...byCode(d.code).dx].sort(sqCompare));list();
 }
 function choose(){
  d.sort=$('#sSort').value;
  const sel=$('#sProfile'),q=$('#sQuery').value;
  sel.innerHTML=namesHTML(q,d.sort,d.code);
  if(!sel.options.length)sel.innerHTML='<option value="">Nuk u gjet profili</option>';
  const first=[...sel.options].find(o=>o.value&&normPlace(byCode(o.value).name).startsWith(normPlace(q)));
  if(q&&first)sel.value=first.value;
  sync();
 }
 $('#sProfile').onchange=sync;$('#sSort').onchange=choose;$('#sQuery').oninput=choose;$('#sDx').oninput=e=>d.dx=e.target.value;
 $('#sRestrict').onchange=e=>{d.restrict=e.target.checked;list()};$('#sMedSearch').oninput=list;
 $('#sMedList').onclick=e=>{const b=e.target.closest('[data-addmed]');if(!b)return;const m=d.products.find(p=>p.id===b.dataset.addmed);d.items.push({...m,med:m.id,q:1});draw()};
 $('#sItems').onclick=e=>{const b=e.target.closest('[data-drop]');if(b){d.items.splice(+b.dataset.drop,1);draw()}};
 $('#sItems').oninput=e=>{if(e.target.dataset.qty!=null){d.items[e.target.dataset.qty].q=+e.target.value;refreshShop(d)}};
 sync();
}
function shopValid(){
 const d=shopDraft;
 const valid=d.items.length&&d.items.every(l=>Number.isInteger(l.q)&&l.q>0&&l.q<=9999)&&d.author.trim()&&d.brand.trim()&&(d.linked||$('#sProfile').value);
 if(!valid)$('#rError').textContent='Zgjidh profilin, plotëso emrat dhe shto produkte me sasi të plota nga 1 deri në 9999.';
 else $('#rError').textContent='';
 return !!valid;
}
function pharmacyPaper(d){
 const {qty,lack,cost}=shopTotals(d),k=d.model;
 const rows=d.items.filter(l=>k!==2||missing(d,l)).map(l=>{
 const diff=missing(d,l);
 const extra=[d.linked?'Stok i mbetur · '+l.stock:diff?'Mungojnë '+diff:'Në stok','☐ Kontrolluar',diff+' për furnizim',d.linked?'Sipas porosisë':money(l.price*l.q),'☐ Dorëzuar'][k];
 return '<div class="trialItem"><div><b>'+E(l.name)+'</b><p>'+E(l.pack)+' · × '+l.q+'</p></div><span>'+extra+'</span></div>';
 }).join('');
 const picture=key=>/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(d.assets[key]||'')?'<img class="brandPic" alt="'+reportAssets[key]+'" src="'+d.assets[key]+'">':'';
 return '<article id="paperTrial" class="reportPaper"><div class="row">'+picture('logo')+'<div><strong>'+E(d.brand)+'</strong><p>'+E(d.stamp)+' · '+E(d.ref)+'</p></div></div><h2>'+shopModels[k]+'</h2>'+
 (k!==2?'<p>'+E(d.patient)+' · '+E(d.specialty||byCode(d.code).name)+'</p>':'')+
 (d.dx&&k===0?'<p>Rasti i dokumentuar · '+E(d.dx)+'</p>':'')+
 '<hr>'+(rows||'<p>Nuk ka mungesa për këtë listë.</p>')+'<hr><div class="between"><b>'+(k===2?'Mungesa · '+lack+' pako':qty+' pako')+'</b><b>'+(k===3?'Totali · '+money(cost):E(d.status))+'</b></div>'+
 (k===4?'<p>Data e tërheqjes __________________</p><p>Pranoi __________________</p>':'')+
 (d.notes[k]?'<h3>'+shopPrompts[k]+'</h3><p class="trialNotes">'+E(d.notes[k])+'</p>':'')+
 '<hr><div class="between rSign"><div><b>'+E(d.author)+'</b>'+picture('signature')+'<small>Nënshkrimi</small></div><div>'+picture('seal')+'<small>Vula</small></div></div><small>DEMO · Dokument jofiskal pa vlefshmëri ligjore</small></article>';
}
function previewShop(d,edit){
 trialModal(shopModels[d.model],pharmacyPaper(d)+'<div class="phoneBar">'+(edit?btn('Ndrysho','shopEdit','','secondary'):'')+btn('Printo / PDF','printTrial','','primary','FileDown')+'</div><p class="small">Për PDF, zgjidh ruajtjen si PDF gjatë printimit.</p>'+
 (role==='guest'?btn('Kyçu për të menaxhuar recetat','signin','pharmacy:rx','secondary'):edit?btn('Ruaj dokumentin në demo','saveShopDoc','','secondary'):''));
}
function shopArchive(){
 return section('Dokumentet e barnatores',btn('Dokument i ri','shopStart','','primary','Plus')+list((data.shopDocs||[]).slice().reverse(),d=>row('FileText',shopModels[d.model],d.brand+' · '+d.ref+' · '+d.stamp,btn('Hap','openShopDoc',d.id,'secondary')),'Nuk ka dokumente të ruajtura.'));
}
function shopAction(a,id){
 if(!['guest','pharmacy'].includes(role))return false;
 if(a==='shopStart'){shopStart(id);return true}
 if(a==='openShopDoc'&&role==='pharmacy'){const doc=find('shopDocs',id);if(doc)previewShop(doc,false);return true}
 if(!shopDraft)return false;
 if(a==='shopPreview'){if(shopValid())previewShop(shopDraft,true);return true}
 if(a==='shopEdit'){shopEditor();return true}
 if(a==='saveShopDoc'&&role==='pharmacy'){
  const {products,...doc}=shopDraft;
  const next={...data,shopDocs:[...(data.shopDocs||[]),{...doc,id:uid('P')}]};
  try{localStorage.setItem('voca-mjeku-demo',JSON.stringify(next))}catch{toast('Nuk ka hapësirë. Provo pa imazhe ose ruaje si PDF.');return true}
  data=next;shopDraft=null;close();nav('receipts');toast('Dokumenti u ruajt në këtë shfletues.');return true;
 }
 return false;
}

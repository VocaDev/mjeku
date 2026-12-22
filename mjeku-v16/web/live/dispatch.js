'use strict';
let lineNo=0,locationRequest=0;
const awaiting='Pret miratimin';
function medicineLine(i=0){
 const key=i?'item'+i:'item';
 return '<div class="rxLine">'+field('Bari',''+key,'text','','list="allMeds" autocomplete="off" placeholder="Emri nga katalogu" maxlength="140"')+field('Paketime','qty'+i,'number','1','min="1" step="1"')+(i?btn('Hiq','removeLine',i,'quiet'):'')+'</div>';
}
function prescriptionLines(v){
 const lines=[];
 for(const key of Object.keys(v).filter(k=>/^item\d*$/.test(k))){
  const name=v[key].trim(),q=Number(v['qty'+(key.slice(4)||0)]??1);
  if(!name||!Number.isSafeInteger(q)||q<=0)return null;
  const products=data.inventory.filter(m=>normPlace(m.name.trim())===normPlace(name));
  const m=products.length===1?products[0]:null;
  const same=lines.find(l=>normPlace(l.name)===normPlace(name));
  if(same){same.q+=q;if(!Number.isSafeInteger(same.q))return null}
  else lines.push({med:m?.id||null,name:m?.name||name,pack:m?.pack||'',q});
 }
 return lines.length?lines:null;
}
function productFor(l){
 const m=find('inventory',l.med);
 return m&&m.name===l.name&&m.pack===l.pack?m:null;
}
function proposal(r){
 const offer=live.rx.find(x=>x.id===r.id)?.offer;
 const shop=offer&&storeOf(offer.id);
 return shop?{shop:{...shop,km:offer.km},cents:offer.cents}:null;
}
function rxList(r){
 return '<div class="card stack">'+r.lines.map(l=>'<div class="between"><div><b>'+E(l.name)+'</b><p class="small">'+E(l.pack||'Jashtë katalogut')+'</p></div><b>× '+l.q+'</b></div>').join('')+'</div>';
}
function alertRx(r,to,text){
 if(to==='patient'&&r.patient!=='Arta Berisha')return;
 data.notices.unshift({to,text,action:'rxdetail',id:r.id});
}
function offerView(r,city,origin,warning=''){
 const result=proposal(r,city,origin);
 const unlisted=r.lines.filter(l=>!productFor(l)).map(l=>l.name);
 const where='Nga lokacioni i ruajtur';
 const explanation=unlisted.length?'Nuk u identifikuan në katalog: '+E(unlisted.join(', '))+'. Kontakto mjekun.':'Asnjë barnatore nuk ka të gjitha sasitë. Provo më vonë.';
 const details=result?'<div class="stockPlace stack"><b>'+E(result.shop.name)+'</b><span>'+E(result.shop.p[5]||result.shop.id)+'</span><p>'+where+' · '+distanceText(result.shop)+' në vijë të drejtë</p><b>Të gjitha në stok demo · '+money(result.cents/100)+'</b>'+out('Shiko lokacionin',routeTo(result.shop.p),'link')+'</div>':'<div class="info-note">'+explanation+' Nuk është dërguar asgjë.</div>';
 return '<section class="stack" id="rxOffer"><h3>Barnatorja më e afërt me të gjitha barnat</h3>'+
 '<div class="medOrigin"><label>Pika e nisjes<select id="rxCity">'+(origin?'<option selected value="-1">GPS</option>':'')+cityOptions(origin?-1:city)+'</select></label>'+btn('Përdor GPS-in','rxGps',r.id,'secondary','Locate')+'</div>'+
 '<p class="small" role="status" id="rxMessage">'+E(warning)+'</p>'+details+
 (result?'<p class="small">Me miratimin tënd, receta i dërgohet vetëm kësaj pike dhe rezervohen të gjitha pakot. Simulim pa pagesë reale.</p>'+btn('Miratoj dhe dërgoj recetën','approveRx',r.id):btn('Kontrollo sërish','retryRx',r.id,'secondary'))+
 btn('Mos e dërgo','declineRx',r.id,'quiet')+'</section>';
}
let currentOffer;
function refreshProposal(r,city,origin=null,warning=''){
 if(role!=='patient'||r.status!==awaiting||!$('#rxOffer'))return;
 locationRequest++;
 const result=proposal(r,city,origin);
 currentOffer={id:r.id,city,origin,shop:result?.shop.id,cents:result?.cents};
 $('#rxOffer').outerHTML=offerView(r,city,origin,warning);
 $('#rxCity').onchange=e=>{if(+e.target.value>=0){const [,lat,lng]=cities[+e.target.value];run16('location',{lat,lng},null,()=>handle('rxdetail',r.id))}};
}
function locateRx(r){
 const seq=++locationRequest,city=currentOffer.city;
 $('#rxMessage').textContent='Po përcaktohet vendndodhja…';
 $('#rxOffer').querySelectorAll('button').forEach(b=>b.disabled=true);
 function done(p){
  if(seq!==locationRequest||!$('#modal').open||!$('#rxOffer'))return;
  if(p)run16('location',{lat:p.coords.latitude,lng:p.coords.longitude},null,()=>handle('rxdetail',r.id));else refreshProposal(r,city,null,'GPS-i nuk u mor.')
 }
 if(!navigator.geolocation)return done();
 try{navigator.geolocation.getCurrentPosition(done,()=>done(),{timeout:9000,maximumAge:30000})}catch{done()}
}
function dispatchDetail(r){
 const o=r.order&&find('orders',r.order);
 const patient=role==='patient',pharmacy=role==='pharmacy';
 let controls='';
 if(role==='doctor'&&!r.approvedAt)controls='<div class="info-note">Receta është te pacienti. Asnjë barnatore nuk e ka marrë ende.</div>';
 if(patient&&r.status===awaiting)controls='<div id="rxOffer"></div>';
 if(patient&&r.status==='Pa dërguar')controls=btn('Gjej përsëri barnatoren','reopenRx',r.id,'secondary');
 if(o){
  const s=storeOf(o.shop);if(!s)return toast('Barnatorja nuk është aktive.');
  controls='<div class="stockPlace stack"><b>'+E(r.pharmacy)+'</b><p>'+E(s.p[5]||s.id)+' · '+money(o.price)+' (demo)</p>'+out('Itinerari deri te barnatorja',routeTo(s.p),'link')+'</div>';
  if(o.status==='Gati'&&patient)controls+=pickupCard(o)+'<div class="info-note"><b>Barnat janë gati për tërheqje.</b><p>Kodi i tërheqjes · <strong>'+E(o.code)+'</strong></p></div>';
  if(pharmacy){
   if(o.status==='Në pritje')controls+=btn('Verifiko dhe fillo përgatitjen','dispatchStep',o.id+'|Në përgatitje');
   if(o.status==='Në përgatitje')controls+=btn('Gati · Njofto pacientin','dispatchStep',o.id+'|Gati');
   if(o.status==='Gati')controls+=btn('Verifiko kodin e tërheqjes','pickup',o.id);
   controls+=btn('Gjenero dokument','shopStart',r.id,'secondary','FileText')+btn('Shënim për pacientin','guide',r.id,'secondary');
  }
  if((patient||pharmacy)&&!['Marrë','Anuluar'].includes(o.status))controls+=btn('Anulo rezervimin','dispatchStep',o.id+'|Anuluar','danger');
  if(o.status==='Marrë'&&(patient||pharmacy))controls+=btn('Fatura demo','receipt',o.id,'secondary');
 }
 if(patient&&o?.status==='Marrë')controls+=sb('Aktivizo kujtesën e terapisë','Plan',r.id);
 modal('Receta '+E(r.id),'<div class="stack">'+badge(r.status)+'<p>'+E(r.patient+' · '+r.doctor)+'</p>'+rxList(r)+'<p>'+E(r.note)+'</p>'+(data.guides[r.id]?'<div class="info-note">'+E(data.guides[r.id])+'</div>':'')+controls+'<p class="small">Recetë dhe stok demonstrues. Nuk bëhet porosi reale.</p></div>');
 if(patient&&r.status===awaiting){
  const city=cities.findIndex(c=>normPlace(c[0])===normPlace(data.profiles.patient?.city||'Vushtrri'));
  refreshProposal(r,Math.max(city,0));
 }
}
document.addEventListener('cancel',()=>{locationRequest++;currentOffer=null},true);

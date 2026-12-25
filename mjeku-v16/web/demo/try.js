'use strict';
function trialCards(){
 const sheet='<span class="microSheet"><span class="microHead">'+ic('FileText',18)+'Raport</span><i></i><i></i><i></i><svg width="65" height="26" viewBox="0 0 65 26" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1 21Q24 -8 22 6T11 22Q29 4 27 16T39 13Q37 22 45 15T61 13"/></svg><em>PDF</em></span>';
 const stock='<span class="microSheet stockSample"><span class="microHead">'+ic('Package',18)+'Stoku</span>'+[87,65,77].map(n=>'<span class="meter"><i style="width:'+n+'%"></i>'+ic('CheckCircle2',14)+'</span>').join('')+'<em>3 / 3</em></span>';
 return '<section class="trialZone"><div class="trialHeading"><h2>Provoje pa u kyçur</h2></div><div class="trialCards">'+
 '<button class="trialCard" data-action="tryReport"><span class="trialCopy"><small>'+ic('Stethoscope',18)+'Për mjekët</small><strong>Nga shënimet e vizitës në raport PDF</strong><span>Zgjidh mes 53 profileve dhe personalizo raportin me logon e klinikës.</span><b>Gjenero një raport prove</b></span>'+sheet+'</button>'+
 '<button class="trialCard storeTrial" data-action="shopStart"><span class="trialCopy"><small>'+ic('Store',18)+'Për barnatoret</small><strong>Nga receta te porosia gati për tërheqje</strong><span>Kontrollo mungesat dhe krijo një dokument PDF me logon e barnatores.</span><b>Provo një recetë</b></span>'+stock+'</button></div></section>';
}
function trialModal(title,html){
 modal(title,'<div class="stack trialBody">'+html+'</div>');
 $('#modal').scrollTop=0;
}
function tryStock(mode='full'){
 const d=shopDraft;
 if(!d||mode==='full'&&!shopValid())return;
 const {qty,lack}=shopTotals(d),packed=['packed','sent'].includes(mode),sent=mode==='sent';
 const rows=d.items.map(l=>'<div class="trialItem"><div><b>'+E(l.name)+'</b><p>Sasia · '+l.q+' / '+(packed?'Mbeten '+(l.stock-l.q):'Stok '+l.stock)+'</p></div>'+badge(missing(d,l)?'Mungojnë '+missing(d,l):packed?'Rezervuar':'Në stok')+'</div>').join('');
 trialModal('Përgatitja e porosisë','<p>Simulim pa ndryshim inventari ose njoftime reale.</p><div class="sampleVisit">'+rows+'</div>'+
 (lack?'<p>Mungojnë '+lack+' pako. Ndrysho sasitë e provës për të vazhduar.</p>':sent?'<div class="sampleNotice"><b>'+ic('Bell',18)+'Në telefonin e pacientit</b><p>Porosia është gati për tërheqje te '+E(d.brand)+'. Trego kodin QR kur të vish.</p></div>':packed?btn('Shëno gati dhe simulo njoftimin','tryStock','sent'):btn('Rezervo '+qty+' pako në provë','tryStock','packed'))+
 btn('Kthehu te dokumenti','shopEdit','','secondary')+btn('Kyçu si farmacist','signin','pharmacy:rx','quiet'));
}
function trialAction(a,id){
 switch(a){
 case'tryReport':startReport();break;
 case'readyReport':readyReport();break;
 case'editTrial':editReport();break;
 case'printTrial':window.print();break;
 case'tryStock':tryStock(id||'full');break;
 default:return false;
 }
 return true;
}

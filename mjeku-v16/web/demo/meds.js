'use strict';
const groups=['Mjekësi familjare','Kardiologji','Stomatologji','Dermatologji','Pediatri','Pneumologji','Endokrinologji','Gastroenterologji','Alergologji','Oftalmologji'];
const catalog=[
 ['Amlodipinë',1],['Atorvastatinë',1],['Bisoprolol',1],['Clopidogrel',1],['Metoprolol',1],['Ramipril',1],['Rosuvastatinë',1],['Simvastatinë',1],
 ['Klorheksidinë',2,'Shpëlarës oral'],['Fluorur natriumi',2,'Shpëlarës oral'],['Lidokainë',2,'Anestetik lokal'],
 ['Klotrimazol',3,'Krem'],['Hidrokortizon',3,'Krem'],['Peroksid benzoili',3,'Xhel'],
 ['Salbutamol',5,'Inhalator'],['Budesonid',5,'Inhalator'],['Metforminë',6],['Levotiroksinë',6],
 ['Omeprazol',7],['Pantoprazol',7],['Cetirizinë',8],['Loratadinë',8],['Karmelozë natriumi',9,'Pika për sy'],['Ibuprofen',0],['Paracetamol pediatrik',4,'Suspension oral']
];
function initMeds(){
 data.byShop??={};
 if(data.medVersion)return;
 for(const [i,[name,g,pack]] of catalog.entries())data.inventory.push({id:'CAT'+i,name,group:groups[g],pack:pack||'Tableta',category:'Bar',stock:5+i%11,price:2+i*.28});
 data.medVersion=1;
}
const stores=providers.flatMap((ps,i)=>ps.filter(p=>p[1]===2).map(p=>({id:p[0],p,i,name:pointTitle(p)+' · '+cities[i][0]})));
const storeOf=id=>stores.find(s=>s.id===id);
const shopTitle=id=>storeOf(id)?.name||'Barnatorja Vita · Demo';
const fieldsOf=m=>m.group?[m.group]:m.id==='M1'?[groups[0],groups[2]]:m.id==='M3'?[groups[0],groups[4]]:[groups[0]];
const alpha=(a,b)=>a.name.localeCompare(b.name,'sq');
let specificShop='',medCity=0,medOrder='az',medField='',medQuery='',onlyHistory=false,inventoryShop='',inventoryCity=0;
function resetMeds(){specificShop='';onlyHistory=false;medField='';medQuery='';medOrder='az';inventoryShop='';inventoryCity=medCity=0}
function quantityAt(m,id){
 if(!id)return m.stock;
 if(data.byShop[id]?.[m.id]!=null)return data.byShop[id][m.id];
 if(!/^(CAT\d+|M[1-5])$/.test(m.id))return 0;
 let n=0;for(const ch of id+m.id)n=(n*31+ch.charCodeAt(0))>>>0;
 return Math.max(0,n%20-5);
}
function updateStock(m,id,amount,reason){
 if(id){data.byShop[id]??={};data.byShop[id][m.id]=quantityAt(m,id)+amount}
 else m.stock+=amount;
 trackStock(m,amount,reason+' · '+shopTitle(id));
}
function sortedShops(origin){
 const [y,x]=origin||gps||cities[medCity].slice(1);
 const rad=Math.PI/180;
 return stores.filter(s=>origin?true:specificShop?s.id===specificShop:gps||s.i===medCity).map(s=>{
 const [, , ,a,b]=s.p;
 const km=12742*Math.asin(Math.min(1,Math.hypot(Math.sin((a-y)*rad/2),Math.cos(y*rad)**.5*Math.cos(a*rad)**.5*Math.sin((b-x)*rad/2))));
 return {...s,km};
 }).sort((a,b)=>a.km-b.km);
}
const distanceText=s=>s.km<1?Math.round(s.km*1000)+' m':s.km.toFixed(1)+' km';
function cityOptions(index){
 return cities.map(([name],i)=>({name,i})).sort(alpha).map(c=>'<option value="'+c.i+'" '+(index===c.i?'selected':'')+'>'+E(c.name)+'</option>').join('');
}
function medOptions(items,current){return items.map(g=>'<option '+(current===g?'selected':'')+'>'+E(g)+'</option>').join('')}
function medPage(){
 const personal=role==='patient';
 return heading('Kërko barna','Gjej barnatoren më të afërt me produktin në stok.',btn('Kërko produkt tjetër','requestnew','','secondary','Plus'))+
 '<div class="card stack medControls"><div class="medOrigin"><label>Qyteti<select id="medCity">'+(gps?'<option value="-1" selected>GPS · Kosovë</option>':'')+cityOptions(gps?-1:medCity)+'</select></label>'+btn(gps?'Hiq GPS-in':locating?'Po kërkohet…':'Përdor GPS-in',gps?'forgetgps':'gps','','secondary','Locate')+'</div><p class="small">'+(gps?'Largësitë nga pozicioni yt në vijë të drejtë, në gjithë Kosovën.':'Largësitë nga qendra e qytetit në vijë të drejtë, brenda komunës.')+E(gpsError?' '+gpsError:'')+'</p>'+
 (specificShop?'<div class="between"><b>'+E(shopTitle(specificShop))+'</b>'+btn('Të gjitha barnatoret','allStores','','link')+'</div>':'')+
 btn('Skano barkodin','scan','product','secondary','Scan')+'<input id="medQuery" type="search" aria-label="Kërko emrin e barit" placeholder="Kërko emrin e barit…" value="'+E(medQuery)+'"><div class="medOrigin"><label>Specialiteti<select id="medField"><option value="">Të gjitha</option>'+medOptions([...groups].sort((a,b)=>a.localeCompare(b,'sq')),medField)+'</select></label><label>Renditja<select id="medOrder">'+[['az','A – Z'],['za','Z – A'],['near','Më afër'],['stock','Më shumë stok']].map(([id,t])=>'<option value="'+id+'" '+(medOrder===id?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'+
 (personal?'<label class="row medCheck"><input type="checkbox" id="onlyHistory" '+(onlyHistory?'checked':'')+'>Vetëm nga anamneza dhe recetat e mia</label>':'')+
 '<div class="info-note">Lokacionet janë nga OpenStreetMap. Stoku, çmimet dhe rezervimet janë simulime. Kategoritë shërbejnë për kërkim dhe nuk përcaktojnë trajtimin.</div></div><div id="medGrid">'+medResults()+'</div>';
}
function medResults(){
 const nearby=sortedShops(),history=role==='patient'&&onlyHistory;
 const records=history?own('rx').flatMap(r=>[...(r.lines?r.lines.map(l=>l.name):[r.item]),r.historyItem].filter(Boolean).map(name=>({name,group:r.specialty||docs.find(d=>d[0]===r.doctor)?.[1],date:r.date}))):[];
 const matches=m=>normPlace(m.name).includes(normPlace(medQuery.trim()));
 const result=[];
 for(const m of data.inventory){
 if(!matches(m))continue;
 const visits=records.filter(r=>normPlace(r.name)===normPlace(m.name)&&(!medField||medField===r.group));
 if(history?!visits.length:medField&&!fieldsOf(m).includes(medField))continue;
 const s=nearby.find(s=>quantityAt(m,s.id)>0);
 result.push({m,s,q:s?quantityAt(m,s.id):0,visit:visits.at(-1)});
 }
 const other=records.filter(r=>matches(r)&&(!medField||medField===r.group)&&!data.inventory.some(m=>normPlace(m.name)===normPlace(r.name)));
 result.sort((a,b)=>(medOrder==='near'?(a.s?.km??Infinity)-(b.s?.km??Infinity):medOrder==='stock'?b.q-a.q:0)||(medOrder==='za'?-1:1)*alpha(a.m,b.m));
 return '<div class="sectiontitle"><h2>'+result.length+' produkte</h2>'+btn('Pastro filtrat','medClear','','link')+'</div>'+
 (other.length?'<div class="card stack"><b>Jashtë katalogut</b>'+other.map(r=>'<p>'+E(r.name+' · '+date(r.date))+'</p>').join('')+'</div>':'')+
 (!nearby.length?'<p class="info-note">Nuk ka barnatore të listuara në këtë komunë. Zgjidh qytet tjetër ose përdor GPS-in.</p>':'')+
 (result.length?'<div class="grid three">'+result.map(({m,s,q,visit})=>'<div class="card stack drug"><div class="row">'+box('Pill','blue')+'<div><h3>'+E(m.name)+'</h3><p class="small">'+E(m.pack)+'</p></div></div><p class="small">'+E(visit?visit.group+' · '+date(visit.date):fieldsOf(m).join(' · '))+'</p>'+
 (s?'<div class="stockPlace"><b>'+E(s.name)+'</b><p class="small">'+E(s.p[5]||s.id)+'</p><p>'+distanceText(s)+' · '+q+' copë në stok demo</p><p class="small">'+money(m.price)+' · çmim demo</p></div>':'<p>Pa stok demo në përzgjedhjen tënde.</p>')+
 sb('Kartela e produktit','Drug',m.id)+(s?sb('Profili i barnatores','Store',s.id,'quiet'):'')+(specificShop?out('Itinerari',routeTo(storeOf(specificShop).p)):btn('Krahaso barnatoret','compare',m.id,'secondary','MapPin'))+(s?btn('Rezervo në demo','reserve',m.id+'|'+s.id,'primary'):'')+'</div>').join('')+'</div>':'<p class="empty">Nuk ka produkte që përputhen me filtrat.</p>');
}
function compareStores(id){
 const m=find('inventory',id),options=sortedShops();
 modal(m.name,'<div class="stack"><p>Stok demo · Sipas largësisë '+(gps?'nga GPS-i':'nga qendra e qytetit')+'</p>'+
 (options.map(s=>{const q=quantityAt(m,s.id);return '<div class="card stack"><b>'+E(s.name)+'</b><p class="small">'+E(s.p[5]||s.p[0])+' · '+distanceText(s)+'</p><strong>'+(q?q+' copë · demo':'Pa stok demo')+'</strong><div class="between">'+out('Itinerari',routeTo(s.p),'link')+(q?btn('Rezervo','reserve',id+'|'+s.id):'')+'</div></div>'}).join('')||'<p>Asnjë barnatore e listuar.</p>')+'</div>');
}
function reserveAt(id){
 const [med,shop]=id.split('|'),m=find('inventory',med);
 if(!m)return;
 if(shop===undefined)return compareStores(med);
 const stock=quantityAt(m,shop);
 if(!stock)return toast('Produkti nuk ka më stok.');
 modal('Rezervo produktin','<div class="card stack" style="margin-bottom:15px"><h3>'+E(m.name)+'</h3><p>'+E(m.pack)+' · '+money(m.price)+' / copë</p><b>'+E(shopTitle(shop))+'</b><p>'+E(storeOf(shop)?.p[5]||shop)+' · '+stock+' copë</p><div class="info-note">Vetëm simulim. Nuk dërgohet porosi reale.</div></div>'+form('reserve',hidden('med',med)+hidden('shop',shop)+field('Sasia','quantity','number',1,'min="1" max="'+stock+'" step="1"')+sel('Pagesa','payment',['Në tërheqje','Online (simulim)']),'Rezervo në demo'));
}
function stockPage(){
 const storesHere=stores.filter(s=>s.i===inventoryCity);
 const visible=data.inventory.map(m=>({...m,stock:quantityAt(m,inventoryShop)}));
 return smRow(sb('Furnizimi','Tab',0)+sb('Seritë dhe skadimi','Tab',1))+heading('Inventari','Menaxho stokun demonstrues sipas pikës.',btn('Shto produkt','stock','','primary','Plus'))+
 '<div class="card stack medControls"><label>Qyteti<select id="inventoryCity">'+cityOptions(inventoryCity)+'</select></label><label>Barnatorja · simulim<select id="inventoryShop"><option value="">Barnatorja Vita · Demo</option>'+storesHere.map(s=>'<option value="'+s.id+'" '+(inventoryShop===s.id?'selected':'')+'>'+E(s.name+' · '+(s.p[5]||s.id))+'</option>').join('')+'</select></label><p class="small">Ndryshimet vlejnë vetëm për demonstrimin lokal. Produktet e reja shtohen në katalogun e përbashkët.</p></div>'+
 search('Kërko produkt…')+chips(['Të gjitha','Pak stok','Bar','Pa recetë','Vitaminë','Kujdes','Pajisje'])+
 list(filter==='Pak stok'?visible.filter(m=>m.stock<10):filtered(visible,'category'),stockRow);
}
function stockDialog(id){
 const m=find('inventory',id)||{id:'',name:'',pack:'',category:'Bar',price:0,stock:0};
 const shop=inventoryShop;
 const info=shop&&id?'<b>'+E(m.name+' · '+m.pack)+'</b>':field('Emri','name','text',m.name)+field('Paketimi','pack','text',m.pack)+sel('Kategoria','category',[...new Set([m.category,'Bar','Pa recetë','Vitaminë','Kujdes','Pajisje'])])+
 '<label>Specialiteti<select name="group"><option value="">Sipas katalogut</option>'+medOptions(groups,m.group)+'</select></label>'+field('Çmimi demo i katalogut','price','number',m.price,'min="0" step="0.01"');
 modal(id?'Ndrysho stokun':'Shto produkt',form('stock',hidden('id',id)+hidden('shop',shop)+'<p>'+E(shopTitle(shop))+'</p>'+info+'<label>Barkodi i katalogut (opsional)<input name="barcode" inputmode="numeric" pattern="[0-9]{8,14}" value="'+E(m.barcode||'')+'"></label>'+field('Sasia demo','stock','number',id?quantityAt(m,shop):0,'min="0" step="1"'),'Ruaj'));
}
function saveItem(v){
 const shop=v.shop||'',q=Number(v.stock);
 if(v.barcode&&data.inventory.some(p=>p.id!==v.id&&p.barcode===v.barcode))return false;
 if(!Number.isSafeInteger(q)||q<0)return false;
 let m=find('inventory',v.id);
 if(!m){m={id:uid('M'),stock:0};data.inventory.push(m)}
 if(v.barcode!==undefined)m.barcode=v.barcode;
 if(v.name)Object.assign(m,{name:v.name,pack:v.pack,category:v.category,price:Number(v.price),group:v.group});
 updateStock(m,shop,q-quantityAt(m,shop),'Inventar');
 return true;
}
function rxCatalog(a){
 const specialty=docs.find(d=>d[0]===a.doctor)?.[1]||groups[0];
 return '<label>Specialiteti i vizitës<select id="visitGroup" name="specialty">'+medOptions(groups,specialty)+'</select></label>'+
 '<label>Bari i mëparshëm nga anamneza (opsional)<input name="historyItem" list="allMeds" placeholder="Emri i barit të mëparshëm" maxlength="140"></label><datalist id="allMeds">'+medOptions(data.inventory.slice().sort(alpha).map(m=>m.name))+'</datalist>'+
 '<label>Katalogu sipas specialitetit<select id="rxPick">'+rxOptions(specialty)+'</select></label>';
}
function rxOptions(g){return '<option value="">Zgjidh ose shkruaj më poshtë</option>'+medOptions(data.inventory.filter(m=>fieldsOf(m).includes(g)).sort(alpha).map(m=>m.name))}
document.addEventListener('input',e=>{if(e.target.id==='medQuery'){medQuery=e.target.value;$('#medGrid').innerHTML=medResults()}});
document.addEventListener('change',e=>{
 const {id,value,checked}=e.target;
 switch(id){
 case'medCity':if(+value<0)return;specificShop='';medCity=+value;forgetGps();render();return;
 case'medOrder':medOrder=value;break;
 case'medField':medField=value;break;
 case'onlyHistory':onlyHistory=checked;break;
 case'inventoryCity':inventoryCity=+value;inventoryShop=stores.find(s=>s.i===inventoryCity)?.id||'';render();return;
 case'inventoryShop':inventoryShop=value;render();return;
 case'visitGroup':$('#rxPick').innerHTML=rxOptions(value);return;
 case'rxPick':if(value){
 const inputs=[...document.querySelectorAll('#rxLines input[type="text"]')];
 let target=inputs.find(i=>!i.value.trim());
 if(!target){handle('addLine');target=$('#rxLines .rxLine:last-child input')}
 target.value=value;e.target.value='';
 }return;
 default:return;
 }
 $('#medGrid').innerHTML=medResults();
});

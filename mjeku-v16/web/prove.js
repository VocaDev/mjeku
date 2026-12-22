'use strict'
// Vetëm në provën lokale (window.MJEKU_PREVIEW nga serveri i provës): tri role, secili në skedën e vet.
function prova(){
 const labels={patient:['Pacienti','Mirato recetën dhe shiko kur bëhet gati.','UserRound'],doctor:['Mjeku','Konfirmo termin që pret në radhë.','Stethoscope'],pharmacy:['Barnatorja','Përgatit porosinë dhe njofto pacientin.','Package']}
 app.innerHTML='<header>'+logo+tag('Provë lokale')+'</header><div class="stack"><section class="hero"><small>VUSHTRRI · DEMO</small><h1>Një vizitë, tri role.</h1><p>Hape secilin rol në një skedë. Çdo skedë ka sesionin e vet; të gjitha ndajnë të njëjtën databazë prove.</p></section>'+
  grid(Object.entries(labels).map(([k,[name,desc,i]])=>card('<span class="icon">'+icon(i)+'</span><h2>'+name+'</h2>'+p(desc)+'<a class="hap" href="/?role='+k+'" target="_blank" rel="noopener">Hap · '+name+' ↗</a>')))+
  row(B('Kyçu me email','mode','login','light')+'<a href="/demo/">Prototipi v16 · veçmas</a>')+small('Vetëm shembuj fiktivë. Mos përdor të dhëna reale.')+'</div>'
}
async function enterPreview(){
 const r=new URLSearchParams(location.search).get('role')
 if(!Object.hasOwn(roles,r))return prova()
 token=(await api('sample',{role:r})).token
 page=r==='doctor'?'visits':'rx'
 document.title=roles[r]+' · Mjeku'
 await refresh()
}

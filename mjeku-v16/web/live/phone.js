'use strict';
Object.assign(paths,{Scan:'<path d="M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M3 12h18M7 7v2m5-2v2m5-2v2M7 15v2m5-2v2m5-2v2"/>',Camera:'<path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>'});
let liveStream,scanTimer,sessionNo=0;
function stopScanner(){
 sessionNo++;
 if(scanTimer)clearTimeout(scanTimer);
 liveStream?.getTracks().forEach(t=>t.stop());
 liveStream=null;
}
window.addEventListener('pagehide',stopScanner);
document.addEventListener('cancel',stopScanner,true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&liveStream){stopScanner();const el=$('#scanStatus');if(el)el.textContent='Kamera u ndal. Prek Hap kamerën për të vazhduar.'}});
function phoneBar(){
 const buttons=role==='patient'?btn('Fotografo dokument','capture','','secondary','Camera')+btn('Skano produkt','scan','product','secondary','Scan'):role==='doctor'?btn('Skano termin','scan','visit','secondary','Scan')+btn('Lexo barkodin','scan','product','secondary','Camera'):btn('Skano tërheqjen','scan','pickup','secondary','Scan')+btn('Skano produkt','scan','product','secondary','Camera');
 return '<div class="phoneBar">'+buttons+'</div>';
}
function qrMatrix(text,size){
 return new ZXing.QRCodeWriter().encode(text,ZXing.BarcodeFormat.QR_CODE,size,size,new Map());
}
function qrCard(value,title){
 const matrix=qrMatrix(value,1),n=matrix.getWidth();
 let d='';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(matrix.get(x,y))d+='M'+x+' '+y+'h1v1h-1z';
 return '<div class="ticket"><svg viewBox="0 0 '+n+' '+n+'" role="img" aria-label="'+E(title)+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+d+'" fill="black"/></svg><b>'+E(title)+'</b></div>';
}
function pickupCard(o){
 return role==='patient'&&o.status==='Gati'?qrCard('MJEKU:P:'+o.id+':'+o.code,'Trego QR-në në barnatore'):'';
}
function decodeImage(pixels,w,h){
 const gray=new Uint8ClampedArray(w*h);
 for(let i=0;i<gray.length;i++)gray[i]=(pixels[4*i]+2*pixels[4*i+1]+pixels[4*i+2])>>2;
 const source=new ZXing.RGBLuminanceSource(gray,w,h);
 return new ZXing.MultiFormatReader().decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(source))).getText();
}
function canvasFor(frame,max){
 const w=frame.videoWidth||frame.naturalWidth,h=frame.videoHeight||frame.naturalHeight;
 const a=document.createElement('canvas'),scale=Math.min(1,max/Math.max(w,h));
 a.width=Math.round(w*scale);a.height=Math.round(h*scale);
 const c=a.getContext('2d',{willReadFrequently:true});
 c.fillStyle='white';c.fillRect(0,0,a.width,a.height);c.drawImage(frame,0,0,a.width,a.height);return a;
}
function readFrame(frame,max){
 const a=canvasFor(frame,max);
 return decodeImage(a.getContext('2d').getImageData(0,0,a.width,a.height).data,a.width,a.height);
}
function scanResult(text,mode,target){
 const value=text.trim(),error=t=>{stopScanner();$('#scanStatus').textContent=t;$('#scanVideo').hidden=true};
 if(!value)return error('Shkruaj një kod.');
 if(mode==='visit'&&role==='doctor'){
  const id=value.replace(/^MJEKU:A:/,'');
  const a=find('appointments',id);
  if(!a||a.status!=='Konfirmuar')return error('Nuk u gjet një termin i konfirmuar me këtë kod.');
  handle('appointment',id);
 }else if(mode==='pickup'&&role==='pharmacy'){
  const match=value.match(/^MJEKU:P:([\w-]+):(\d{4})$/);
  const o=find('orders',match?match[1]:target);
  const code=match?match[2]:value;
  if(!o||target&&o.id!==target||o.status!=='Gati'||!/^\d{4}$/.test(code))return error('Kodi nuk përputhet. Për kodin 4-shifror hap porosinë përkatëse.');
  handle('pickup',o.id);
  $('#modalBody input[name="code"]').value=code;
 }else if(mode==='product'){
  const m=data.inventory.find(x=>value==='MJEKU:M:'+x.id||value===x.id||x.barcode===value);
  if(!m){
   if(role==='pharmacy'&&/^\d{8,14}$/.test(value)){
    modal('Barkod i ri','<div class="stack"><p>'+E(value)+' nuk është në katalog. Zgjidh produktin e saktë për ta lidhur.</p><select id="linkProduct" aria-label="Produkti"><option value="">Zgjidh produktin</option>'+data.inventory.slice().sort(alpha).map(x=>'<option value="'+E(x.id)+'">'+E(x.name+' · '+x.pack)+'</option>').join('')+'</select>'+btn('Lidh barkodin në demo','bindBarcode',value)+'</div>');return;
   }
   return error('Kodi nuk është i lidhur me katalogun demo. Provo një kod tjetër ose kërko sipas emrit.');
  }
  if(role==='pharmacy')stockDialog(m.id);
  else if(role==='doctor')modal('Produkti në katalog','<div class="stack"><h3>'+E(m.name)+'</h3><p>'+E(m.pack)+'</p><p>'+E(fieldsOf(m).join(' · '))+'</p></div>');
  else{close();resetMeds();medQuery=m.name;nav('meds')}
 }else return error('Kodi nuk është i vlefshëm për këtë rol.');
 if(typeof navigator!=='undefined')navigator.vibrate?.(45);
}
async function liveScan(mode,target){
 stopScanner();const token=sessionNo,status=$('#scanStatus'),video=$('#scanVideo');
 status.textContent='Lejo kamerën për të lexuar kodin.';
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  if(token!==sessionNo||!video.isConnected){stream.getTracks().forEach(t=>t.stop());return}
  liveStream=stream;video.hidden=false;video.srcObject=stream;await video.play();
  status.textContent='Vendose kodin në qendër të pamjes.';
  function next(){
   if(token!==sessionNo)return;
   let value;
   try{if(video.readyState>=2)value=readFrame(video,880)}catch{}
   if(value){stopScanner();scanResult(value,mode,target)}
   else scanTimer=setTimeout(next,360);
  }
  next();
 }catch{if(token===sessionNo){stopScanner();video.hidden=true;status.textContent='Kamera nuk u hap. Kontrollo lejen ose përdor një foto apo kodin me dorë.'}}
}
async function readPhoto(file){
 if(!file||file.size>16000000)throw Error();
 const url=URL.createObjectURL(file),img=new Image();
 try{img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
function scanner(spec){
 const [mode,target='']=spec.split('|');
 if(mode==='pickup'&&role!=='pharmacy'||mode==='visit'&&role!=='doctor')return;
 const title=mode==='visit'?'Skano QR-në e terminit':mode==='pickup'?'Skano QR-në e tërheqjes':'Skano barkodin e produktit';
 modal(title,'<div class="stack"><p class="small">Përpunimi bëhet në pajisje. Kamera hapet vetëm me lejen tënde.</p><video id="scanVideo" muted playsinline hidden></video><div class="phoneBar">'+btn('Hap kamerën','liveScan',spec,'primary','Camera')+btn('Nga galeria','pickScan','','secondary','Scan')+'</div><input hidden id="scanFile" type="file" accept="image/*"><p role="status" id="scanStatus"></p><label>Kodi manual<input id="typedCode" maxlength="120" autocomplete="off" placeholder="'+(mode==='visit'?'P.sh. A-1024':mode==='pickup'?(target?'Kodi 4-shifror':'Kodi i plotë QR'):'Barkodi ose ID, p.sh. M1')+'"></label>'+btn('Kontrollo kodin','typedScan',spec,'secondary')+(mode==='product'?btn('Provo një QR demo','sampleCode','','quiet'):'')+'</div>');
 $('#scanFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';stopScanner();const token=sessionNo;
  try{const img=await readPhoto(file);if(token===sessionNo)scanResult(readFrame(img,1600),mode,target)}
  catch{if(token===sessionNo)$('#scanStatus').textContent='Nuk u lexua kodi. Zgjidh një foto të qartë deri në 16 MB.'}
 };
}
let shots=[],draftPhoto=null;
function cameraNote(){
 if(role!=='patient')return;
 modal('Fotografo dokumentin','<div class="stack"><p>Vetëm dokumente prove. Fotot qëndrojnë këtu deri në dalje, ndërrim roli ose rifreskim të faqes.</p><div class="phoneBar">'+btn('Kamera','openPhoto','cameraPhoto','primary','Camera')+btn('Galeria','openPhoto','filePhoto','secondary')+'</div><input type="file" hidden accept="image/*" capture="environment" id="cameraPhoto"><input type="file" hidden accept="image/*" id="filePhoto"><p role="status" id="photoMsg"></p><div id="photoEdit" hidden><img id="photoPreview" alt="Dokumenti i fotografuar"><div class="phoneBar">'+btn('Rrotullo','rotatePhoto','','quiet')+btn('Bardhezi','monoPhoto','','quiet')+'</div><label>Titulli<input id="photoTitle" value="Dokument prove" maxlength="80"></label>'+btn('Ruaj për këtë sesion','keepPhoto')+'</div></div>');
 for(const input of [$('#cameraPhoto'),$('#filePhoto')])input.onchange=async e=>{
  const f=e.target.files[0];if(!f)return;input.value='';
  const token=sessionNo;
  try{
   const img=await readPhoto(f);if(token!==sessionNo||!input.isConnected)return;
   draftPhoto=canvasFor(img,1500);$('#photoMsg').textContent='';$('#photoEdit').hidden=false;$('#photoPreview').src=draftPhoto.toDataURL('image/jpeg',.85);
  }catch{if(token===sessionNo)$('#photoMsg').textContent='Provo një foto JPG ose PNG deri në 16 MB.'}
 };
}
function photoList(){
 return role==='patient'&&shots.length?section('Fotot e këtij sesioni',list(shots,d=>row('Camera',d.title,'Vetëm në këtë pajisje',btn('Hap','viewShot',d.id,'quiet')))):'';
}
function deviceAction(a,id){
 switch(a){
 case'scan':scanner(id);break;
 case'liveScan':liveScan(...id.split('|'));break;
 case'pickScan':stopScanner();$('#scanVideo').hidden=true;$('#scanFile').click();break;
 case'typedScan':scanResult($('#typedCode').value,...id.split('|'));break;
 case'sampleCode':modal('QR për provë','<div class="stack">'+qrCard('MJEKU:M:M1','Produkti M1')+'<p>Ruaj një pamje ekrani dhe lexoje nga galeria me skanerin.</p>'+btn('Kthehu te skaneri','scan','product','secondary')+'</div>');break;
 case'bindBarcode':{
  if(role!=='pharmacy')return;
  const m=find('inventory',$('#linkProduct').value);
  if(!m)return toast('Zgjidh produktin.');
  if(data.inventory.some(p=>p.barcode===id))return toast('Ky barkod është i lidhur tashmë.');
  if(m.barcode)return toast('Produkti ka një barkod. Ndryshoje në inventar.');
  m.barcode=id;save();stockDialog(m.id);break;
 }
 case'capture':cameraNote();break;
 case'openPhoto':$('#'+id).click();break;
 case'rotatePhoto':case'monoPhoto':{
  if(!draftPhoto)return;
  const src=draftPhoto,c=document.createElement('canvas'),turn=a==='rotatePhoto';
  c.width=turn?src.height:src.width;c.height=turn?src.width:src.height;const ctx=c.getContext('2d');
  if(turn){ctx.translate(c.width,0);ctx.rotate(Math.PI/2)}
  ctx.drawImage(src,0,0);
  if(!turn){const frame=ctx.getImageData(0,0,c.width,c.height),p=frame.data;for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=(.3*p[i]+.59*p[i+1]+.11*p[i+2]-128)*1.25+128;ctx.putImageData(frame,0,0)}
  draftPhoto=c;$('#photoPreview').src=c.toDataURL('image/jpeg',.85);break;
 }
 case'keepPhoto':if(role==='patient'&&draftPhoto){shots.push({id:uid('F'),title:$('#photoTitle').value.trim()||'Dokument prove',src:$('#photoPreview').src});close();nav('documents')}break;
 case'viewShot':{const d=shots.find(s=>s.id===id);if(d&&role==='patient')modal(d.title,'<div class="stack"><img class="docShot" alt="Dokument prove" src="'+d.src+'">'+btn('Fshi foton','removeShot',id,'danger')+'</div>');break}
 case'removeShot':shots=shots.filter(s=>s.id!==id);close();render();break;
 }
}

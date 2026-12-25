import {extra16,action16,makePin} from './v16.js'
import {check,text,id} from './support.js'
const allowed=()=>check(false,'Nuk ke qasje në këtë veprim.',403)
const alert=(t,user,msg)=>t('insert into events(owner,body) values($1,$2)',user,msg)
const relation=async(t,a,b)=>(await t(`select 1 from visits v left join rx r on r.visit=v.id
 where (v.patient=$1 and (v.doctor=$2 or r.shop=$2)) or (v.patient=$2 and (v.doctor=$1 or r.shop=$1)) union all select 1 from orders16 where (patient=$1 and shop=$2) or (patient=$2 and shop=$1) limit 1`,a,b)).length
export function offers(shops,stock,items,user){
 return shops.flatMap(s=>{
  let cents=0
  for(const l of items){
   const m=stock.find(m=>m.shop===s.id&&m.product===l.product)
   if(!m||m.amount<l.qty)return []
   cents+=l.qty*m.price
  }
  const rad=Math.PI/180
  const h=Math.sin((s.lat-user.lat)*rad/2)**2+Math.cos(s.lat*rad)*Math.cos(user.lat*rad)*Math.sin((s.lng-user.lng)*rad/2)**2
  return [{id:s.id,name:s.name,city:s.city,km:12742*Math.asin(Math.sqrt(Math.min(1,h))),cents}]
 }).sort((a,b)=>a.km-b.km||a.cents-b.cents)
}
export function routes(app,q,tx){
 app.get('/api/state',async({user:u,query},res)=>{
  // Only verified doctors and pharmacies are listed, take bookings and receive prescriptions.
  const people=await q("select id,name,role,specialty,city,lat,lng from accounts where role<>'patient' and verification='verified' order by name")
  const visits=await q('select v.*,p.name as patient_name,d.name as doctor_name from visits v join accounts p on p.id=v.patient join accounts d on d.id=v.doctor where v.patient=$1 or v.doctor=$1 order by slot desc',u.id)
  const stock=await q("select i.* from inventory i join accounts a on a.id=i.shop where a.verification='verified' or i.shop=$1 order by product,shop",u.id)
  const rx=await q(`select r.*,v.patient,v.doctor,p.name as patient_name,d.name as doctor_name,s.name as shop_name,
   (select json_agg(json_build_object('product',product,'qty',qty) order by product) from lines where rx=r.id) as items
   from rx r join visits v on v.id=r.visit join accounts p on p.id=v.patient join accounts d on d.id=v.doctor left join accounts s on s.id=r.shop
   where v.patient=$1 or v.doctor=$1 or r.shop=$1 order by created desc`,u.id)
  if(u.role==='patient')for(const r of rx)if(r.status==='offered')r.offer=offers(people.filter(s=>s.role==='pharmacy'),stock,r.items,u)[0]
  const events=await q('select * from events where owner=$1 order by id desc limit 50',u.id)
  const journal=await q('select * from journal where owner=$1 order by created desc',u.id)
  const messages=await q('select * from messages where sender=$1 or recipient=$1 order by id desc limit 100',u.id)
  res.json({user:u,people,visits,stock,rx,events,journal,messages,...(query.v==='16'?{v16:await extra16(q,u,people)}:{})})
 })
 app.post('/api/:action',async({user:u,body:b,params},res)=>res.json((await act(tx,u,params.action,b))||{ok:true}))
}
// One action of the signed-in user, in one transaction. With an Idempotency-Key a repeated request returns the
// first answer instead of acting twice (the key row is written in the same transaction as the action).
export async function act(tx,u,action,b,idem){
 if(u.role==='admin')allowed()
 if(u.role!=='patient'&&u.verification!=='verified'&&!['seen','journal','message','location'].includes(action))
  check(false,'Profili pret verifikimin nga operatori. Deri atëherë nuk mund të pranosh pacientë ose receta.',403)
 return tx(async t=>{
  if(idem?.key){
   const [row]=await t('insert into idempotency_keys(owner,key,route) values($1,$2,$3) on conflict do nothing returning key',u.id,idem.key,idem.route)
   if(!row){
    const [old]=await t('select route,response from idempotency_keys where owner=$1 and key=$2',u.id,idem.key)
    check(old.route===idem.route,'Ky Idempotency-Key u përdor për një kërkesë tjetër.',409)
    return old.response?.value
   }
  }
  const out=await perform(t,u,action,b)
  // Every change is recorded with its author and target, never with its clinical text.
  if(action!=='seen')await t('insert into audit_logs(actor,action,target) values($1,$2,$3)',u.id,action,
   String(out?.id??b.id??b.doctor??b.to??(action==='stock'?b.product:'')).slice(0,100)||null)
  if(idem?.key)await t('update idempotency_keys set response=$3 where owner=$1 and key=$2',u.id,idem.key,JSON.stringify({value:out??null}))
  return out
 })
}
async function perform(t,u,action,b){
  const only=r=>{if(u.role!==r)allowed()}
  {
   if(action.endsWith('16'))return action16(t,u,b,action)
   if(action==='seen')return void await t('update events set seen=true where owner=$1',u.id)
   if(action==='message'){
    if(!await relation(t,u.id,id(b.to)))allowed()
    await t('insert into messages(sender,recipient,body) values($1,$2,$3)',u.id,b.to,text(b.body,1500))
    return void await alert(t,b.to,'Mesazh i ri nga '+u.name)
   }
   if(action==='journal'){
    await t('insert into journal(owner,kind,body) values($1,$2,$3)',u.id,text(b.kind),text(b.body,2000));return
   }
   if(action==='location'){
    check(Number.isFinite(b.lat)&&Math.abs(b.lat)<=90&&Number.isFinite(b.lng)&&Math.abs(b.lng)<=180)
    await t('update accounts set lat=$1,lng=$2 where id=$3',b.lat,b.lng,u.id);return
   }
   if(action==='stock'){
    only('pharmacy')
    check(Number.isInteger(b.amount)&&b.amount>=0&&b.amount<=100000&&Number.isInteger(b.price)&&b.price>=0&&b.price<=100000)
    const product=text(b.product).toLowerCase()
    const [existing]=await t('select amount from inventory where shop=$1 and product=$2 for update',u.id,product)
    check((existing?.amount??null)===(b.previous??null),'Stoku ndryshoi. Rifresko dhe përdor Redakto.',409)
    await t('insert into inventory values($1,$2,$3,$4) on conflict(shop,product) do update set amount=excluded.amount,price=excluded.price',u.id,product,b.amount,b.price);return
   }
   if(action==='book'){
    only('patient');const date=new Date(b.slot)
    check(date>Date.now()&&date.getUTCSeconds()===0&&date.getUTCMilliseconds()===0,'Zgjidh një orë të ardhshme.')
    check((await t("select 1 from accounts where id=$1 and role='doctor' and verification='verified'",id(b.doctor))).length,'Mjeku nuk u gjet.')
    const [schedule]=await t("select settings->'blocked' as blocks from ui16 where owner=$1 for share",b.doctor)
    const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Belgrade',dateStyle:'short',timeStyle:'short'}).format(date)
    const [day,hour]=local.split(' ')
    check(!schedule?.blocks?.some(x=>x.date===day&&hour>=x.start&&hour<x.end),'Orari është i bllokuar.',409)
    const [v]=await t('insert into visits(patient,doctor,slot,reason) values($1,$2,$3,$4) returning id',u.id,b.doctor,date.toISOString(),text(b.reason,500))
    await alert(t,b.doctor,'Kërkesë e re për termin.');return v
   }
   if(['confirm','cancel','report','prescribe'].includes(action)){
    const [v]=await t('select * from visits where id=$1 for update',id(b.id))
    if(!v||!(v.doctor===u.id||action==='cancel'&&v.patient===u.id))allowed()
    const other=v.patient===u.id?v.doctor:v.patient
    if(action==='prescribe'){
     check(['confirmed','completed'].includes(v.status)&&Array.isArray(b.items)&&b.items.length&&b.items.length<=20)
     const [r]=await t('insert into rx(visit,instructions) values($1,$2) returning id',v.id,text(b.instructions,2000))
     for(const l of b.items){
      check(Number.isInteger(l.qty)&&l.qty>0&&l.qty<=1000)
      await t('insert into lines values($1,$2,$3)',r.id,text(l.product).toLowerCase(),l.qty)
     }
     await alert(t,other,'Recetë e re për miratim.');return r
    }
    if(action==='report'){
     check(v.status==='confirmed')
     await t("update visits set report=$1,status='completed' where id=$2",text(b.report,8000),v.id)
     return void await alert(t,other,'Raporti i vizitës u ruajt.')
    }
    const cancel=action==='cancel'
    check(v.status==='pending'||cancel&&v.status==='confirmed'&&!(await t('select 1 from rx where visit=$1',v.id)).length)
    await t('update visits set status=$1 where id=$2',cancel?'cancelled':'confirmed',v.id)
    if(cancel){
     const freed=await t('update waiting16 set slot=$1 where doctor=$2 returning patient',new Date(v.slot).toISOString(),v.doctor)
     for(const w of freed)await alert(t,w.patient,'U lirua një termin. Kontrollo disponueshmërinë.')
    }
    return void await alert(t,other,cancel?'Termini u anulua.':'Termini u konfirmua.')
   }
   if(['approve','decline','ready','collect'].includes(action)){
    const [r]=await t('select r.*,v.patient from rx r join visits v on v.id=r.visit where r.id=$1 for update of r',id(b.id))
    if(!r)allowed()
    if(['ready','collect'].includes(action)){
     if(r.shop!==u.id)allowed()
     const ready=action==='ready';check(r.status===(ready?'approved':'ready'))
     if(ready)await makePin(t,r.id)
     else {
      const [pin]=await t('select code from pickup16 where rx=$1',r.id)
      if(pin)check(pin.code===b.code,'Kodi nuk përputhet.')
     }
     await t('update rx set status=$1 where id=$2',ready?'ready':'collected',r.id)
     return void await alert(t,r.patient,ready?'Barnat janë gati te '+u.name+'.':'Tërheqja u regjistrua.')
    }
    if(u.id!==r.patient)allowed()
    check(r.status==='offered')
    if(action==='decline')return void await t("update rx set status='declined' where id=$1",r.id)
    const lines=await t('select * from lines where rx=$1 order by product',r.id)
    const shops=await t("select id,lat,lng from accounts where role='pharmacy' and verification='verified'")
    const stock=await t('select * from inventory where product in (select product from lines where rx=$1) order by shop,product for update',r.id)
    const best=offers(shops,stock,lines,u)[0]
    check(best&&best.id===b.shop&&best.cents===b.cents,'Oferta ndryshoi. Rifresko dhe mirato përsëri.',409)
    for(const l of lines)await t('update inventory set amount=amount-$1 where product=$2 and shop=$3',l.qty,l.product,b.shop)
    await t("update rx set shop=$1,total=$2,status='approved' where id=$3",b.shop,b.cents,r.id)
    return void await alert(t,b.shop,'Recetë e miratuar për përgatitje.')
   }
   allowed()
  }
}

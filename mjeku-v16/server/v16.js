import {check,id,text} from './support.js'
import {randomInt} from 'node:crypto'
const pin=()=>String(randomInt(1000,10000))
const notify=(t,to,msg)=>t('insert into events(owner,body) values($1,$2)',to,msg)
export async function extra16(q,u,people){
 const [prefs]=await q('select rev,settings from ui16 where owner=$1',u.id)
 const reports=await q('select r.* from reports16 r join visits v on r.visit=v.id where v.patient=$1 or v.doctor=$1 order by r.created',u.id)
 const pickup=await q('select p.rx,p.guide,case when v.patient=$1 then p.code end as code from pickup16 p join rx r on p.rx=r.id join visits v on v.id=r.visit where v.patient=$1 or r.shop=$1',u.id)
 const orders=await q('select o.*,a.name as patient_name,case when o.patient=$1 then o.code end as visible_code from orders16 o join accounts a on o.patient=a.id where o.patient=$1 or o.shop=$1 order by o.created',u.id)
 for(const o of orders)delete o.code
 const requests=await q('select r.*,a.name as patient_name from requests16 r join accounts a on r.patient=a.id where r.patient=$1 or r.shop=$1 order by r.created',u.id)
 const schedules=u.role==='patient'?await q("select owner,settings->'services' as services,settings->'blocked' as blocked from ui16 where owner=any($1::uuid[])",people.filter(p=>p.role==='doctor').map(p=>p.id)):[]
 const tasks=await q('select t.id,t.kind,t.body as text,t.reply,a.role as "from",b.role as "to",a.name as author,b.name as destination from tasks16 t join accounts a on a.id=t.sender join accounts b on b.id=t.recipient where t.sender=$1 or t.recipient=$1 order by t.created desc',u.id)
 const waiting=await q('select w.id,w.slot,a.name as patient,b.name from waiting16 w join accounts a on a.id=w.patient join accounts b on b.id=w.doctor where w.patient=$1 or w.doctor=$1',u.id)
 const shared=u.role==='doctor'&&u.verification==='verified'?await q(`select a.id,a.name,s.settings->'smart'->'profile' as profile,s.settings->'smart'->'readings' as readings,s.settings->'smart'->'plans' as plans,s.settings->'smart'->'notes' as notes from sharing16 h join accounts a on a.id=h.patient join ui16 s on s.owner=a.id where h.doctor=$1 and exists(select 1 from visits where patient=h.patient and doctor=h.doctor and status in ('confirmed','completed'))`,u.id):[]
 const [sharing]=await q('select doctor from sharing16 where patient=$1',u.id)
 const transfers=u.role==='pharmacy'?await q("select * from transfers16 where sender=$1 or recipient=$1 order by created desc limit 100",u.id):[]
 return {transfers,shared,sharing,tasks,waiting,prefs,reports,pickup,orders,requests,schedules:schedules.map(s=>({...s,blocked:(Array.isArray(s.blocked)?s.blocked:[]).map(({date,start,end})=>({date,start,end}))}))}
}
export async function action16(t,u,b,action){
 const only=r=>check(u.role===r,'Pa qasje.',403)
 if(action==='transfer16'){
  only('pharmacy')
  const qty=Number(b.qty),name=text(b.product).toLowerCase(),recipient=id(b.recipient)
  check(Number.isInteger(qty)&&qty>0&&qty<=100000&&recipient!==u.id)
  check((await t("select 1 from accounts where id=$1 and role='pharmacy' and verification='verified'",recipient)).length)
  check((await t("select 1 from inventory where shop=$1 and product=$2 and amount>=$3",u.id,name,qty)).length,'Stok i pamjaftueshëm.')
  await t('insert into transfers16(sender,recipient,product,qty) values($1,$2,$3,$4)',u.id,recipient,name,qty)
  await notify(t,recipient,'Transferim stoku për miratim.')
  return
 }
 if(action==='accept16'||action==='reject16'){
  only('pharmacy')
  const [x]=await t("select * from transfers16 where id=$1 and recipient=$2 and status='pending' for update",id(b.id),u.id)
  check(x)
  const yes=action==='accept16'
  if(yes){
   check((await t("select 1 from accounts where id=$1 and verification='verified'",x.sender)).length)
   const [stock]=await t("update inventory set amount=amount-$3 where shop=$1 and product=$2 and amount>=$3 returning price",x.sender,x.product,x.qty)
   check(stock,'Stoku ndryshoi.',409)
   await t('insert into inventory(shop,product,amount,price) values($1,$2,$3,$4) on conflict(shop,product) do update set amount=inventory.amount+excluded.amount',u.id,x.product,x.qty,stock.price)
  }
  await t('update transfers16 set status=$2 where id=$1',x.id,yes?'accepted':'rejected')
  await notify(t,x.sender,yes?'Transferimi u krye.':'Transferimi u refuzua.')
  return
 }
 if(action==='share16'){
  only('patient')
  if(!b.doctor)return void await t('delete from sharing16 where patient=$1',u.id)
  check((await t("select 1 from visits v join accounts a on v.doctor=a.id where patient=$1 and doctor=$2 and a.verification='verified' and status in ('confirmed','completed')",u.id,id(b.doctor))).length)
  await t('insert into sharing16 values($1,$2) on conflict(patient) do update set doctor=excluded.doctor',u.id,b.doctor)
  await notify(t,b.doctor,'Një pacient ndau dosjen.')
  return
 }
 if(action==='wait16'){
  only('patient')
  if(b.id)return void await t('delete from waiting16 where patient=$1 and id=$2',u.id,id(b.id))
  check((await t("select 1 from accounts where role='doctor' and verification='verified' and id=$1",id(b.doctor))).length)
  await t('insert into waiting16(patient,doctor) values($1,$2)',u.id,b.doctor)
  await notify(t,b.doctor,'Kërkesë në listën e pritjes.')
  return
 }
 if(action==='task16'){
  const to=id(b.to)
  check(to!==u.id&&(await t(`select 1 from visits v left join rx r on r.visit=v.id where
   (v.status in ('confirmed','completed') and ((v.patient=$1 and v.doctor=$2) or (v.doctor=$1 and v.patient=$2))) or
   (r.shop=$1 and (v.doctor=$2 or v.patient=$2)) or (v.patient=$1 and r.shop=$2)
   union all select 1 from orders16 where shop=$1 and patient=$2`,u.id,to)).length,'S’ka lidhje aktive.',403)
  await t('insert into tasks16(sender,recipient,kind,body) values($1,$2,$3,$4)',u.id,to,text(b.kind),text(b.body,2000))
  await notify(t,to,'Kërkesë e re · Mjeku Smart')
  return
 }
 if(action==='answer16'){
  const [row]=await t('update tasks16 set reply=$3 where recipient=$1 and id=$2 and reply is null returning sender',u.id,id(b.id),text(b.reply,2000))
  check(row)
  await notify(t,row.sender,'Përgjigje · Mjeku Smart')
  return
 }
 if(action==='settings16'){
  const allowed=['smart','documents','favorites','savedNews','blocked','services','templates','movements','shopDocs','profiles','products']
  const payload=Object.fromEntries(Object.entries(b.settings).filter(([k])=>allowed.includes(k)))
  check(Number.isInteger(b.rev)&&b.rev>=0)
  const args=[u.id,JSON.stringify(payload)]
  const [result]=b.rev===0?await t('insert into ui16 values($1,1,$2) on conflict do nothing returning rev',...args):await t('update ui16 set settings=$2,rev=rev+1 where owner=$1 and rev=$3 returning rev',...args,b.rev)
  check(result,'Ka ndryshime në pajisje tjetër. Rifresko faqen.',409)
  return result
 }
 if(action==='finish16'||action==='report16'){
  only('doctor')
  const [v]=await t("select * from visits where doctor=$1 and id=$2 and status in ('confirmed','completed') for update",u.id,id(b.id))
  check(v,'Vizita nuk është konfirmuar.',403)
  if(action==='report16'){
   check(b.report&&typeof b.report.title==='string'&&Array.isArray(b.report.sections)&&Array.isArray(b.report.measures))
   const [patient]=await t('select name from accounts where id=$1',v.patient)
   const report={...b.report,patient:patient.name,doctor:u.name}
   await t('insert into reports16(visit,body) values($1,$2)',v.id,JSON.stringify(report))
   await notify(t,v.patient,'Raporti i vizitës u ruajt.')
  }
  await t("update visits set status='completed' where id=$1",v.id)
  return
 }
 if(action==='reopen16'){
  only('patient')
  check((await t("update rx set status='offered' from visits v where rx.visit=v.id and v.patient=$1 and rx.id=$2 and rx.status='declined' returning rx.id",u.id,id(b.id))).length)
  return
 }
 if(action==='cancelRx16'){
  const [r]=await t("select r.*,v.patient from rx r join visits v on v.id=r.visit where r.id=$1 and (r.shop=$2 or v.patient=$2) and r.status in ('approved','ready') for update of r",id(b.id),u.id)
  check(r)
  const lines=await t('select * from lines where rx=$1 order by product',r.id)
  for(const l of lines)await t('update inventory set amount=amount+$3 where shop=$1 and product=$2',r.shop,l.product,l.qty)
  await t("update rx set shop=null,total=null,status='declined' where id=$1",r.id)
  await t('delete from pickup16 where rx=$1',r.id)
  await notify(t,r.shop===u.id?r.patient:r.shop,'Rezervimi u anulua.')
  return
 }
 if(action==='guide16'){
  only('pharmacy')
  const [r]=await t('select v.patient from rx join visits v on v.id=rx.visit where rx.id=$1 and rx.shop=$2',id(b.id),u.id)
  check(r)
  await t('insert into pickup16(rx,code,guide) values($1,$2,$3) on conflict(rx) do update set guide=excluded.guide',b.id,pin(),text(b.note,1500))
  await notify(t,r.patient,'Shënim i ri nga barnatorja.')
  return
 }
 if(action==='reserve16'||action==='request16'){
  only('patient')
  const qty=Number(b.quantity),product=text(b.name).toLowerCase()
  check(Number.isInteger(qty)&&qty>0&&qty<=1000)
  check((await t("select 1 from accounts where role='pharmacy' and verification='verified' and id=$1",id(b.shop))).length)
  if(action==='reserve16'){
   const [s]=await t('update inventory set amount=amount-$3 where shop=$1 and product=$2 and amount>=$3 and price=$4 returning price',b.shop,product,qty,b.price)
   check(s,'Stoku ose çmimi ndryshoi.',409)
   await t("insert into orders16(patient,shop,product,qty,total,payment,status,code) values($1,$2,$3,$4,$5,$6,'Në pritje',$7)",u.id,b.shop,product,qty,qty*s.price,text(b.payment),pin())
  }else await t("insert into requests16(patient,shop,product,qty,notes,status) values($1,$2,$3,$4,$5,'Në pritje')",u.id,b.shop,product,qty,String(b.notes||'').slice(0,500))
  await notify(t,b.shop,'Kërkesë e re për produkt.')
  return
 }
 if(action==='reply16'){
  only('pharmacy')
  const [r]=await t('update requests16 set status=$3,reply=$4 where id=$1 and shop=$2 returning patient',id(b.id),u.id,text(b.status),text(b.reply,1000))
  check(r)
  await notify(t,r.patient,'Përgjigje nga barnatorja.')
  return
 }
 if(action==='order16'){
  const [o]=await t('select * from orders16 where id=$1 and (patient=$2 or shop=$2) for update',id(b.id),u.id)
  check(o)
  if(b.next==='Anuluar'){
   check(!['Marrë','Anuluar'].includes(o.status))
   await t('update inventory set amount=amount+$3 where shop=$1 and product=$2',o.shop,o.product,o.qty)
  }else{
   check(o.shop===u.id&&({'Në pritje':'Në përgatitje','Në përgatitje':'Gati','Gati':'Marrë'})[o.status]===b.next&&b.next)
   if(b.next==='Marrë')check(o.code===b.code,'Kodi nuk përputhet.')
  }
  await t('update orders16 set status=$2 where id=$1',o.id,b.next)
  await notify(t,u.id===o.shop?o.patient:o.shop,'Porosia · '+b.next)
  return
 }
 check(false)
}
export async function makePin(t,key){await t('insert into pickup16(rx,code) values($1,$2) on conflict do nothing',key,pin())}

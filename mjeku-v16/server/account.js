import {rateLimit} from 'express-rate-limit'
import {timingSafeEqual} from 'node:crypto'
import {check,id} from './support.js'
// Siguria e llogarisë së kyçur: sesionet, fjalëkalimi, kyçjet e fundit dhe verifikimi i emailit.
export function account(app,q,tx,{hash,derive,mail,digest,random}){
 app.get('/api/account',async({user:u},res)=>{
  const sessions=await q('select id,created,last_seen,agent,id=$2 as current from sessions where owner=$1 and expires>now() order by last_seen desc',u.id,u.session)
  const logins=await q('select success,agent,created from login_history where owner=$1 order by id desc limit 20',u.id)
  const [{email}]=await q('select email from accounts where id=$1',u.id)
  res.json({email,sessions,logins,verification:u.verification,emailVerified:u.email_verified,mail:!!mail})
 })
 app.post('/api/account/revoke',async({user:u,body:b},res)=>{
  const gone=await q('delete from sessions where owner=$1 and id=$2 returning id',u.id,id(b.id))
  check(gone.length,'Sesioni nuk u gjet.',404)
  await q("insert into audit_logs(actor,action,target) values($1,'session-revoke',$2)",u.id,b.id)
  res.json({current:b.id===u.session})
 })
 app.post('/api/account/revoke-others',async({user:u},res)=>{
  const gone=await q('delete from sessions where owner=$1 and id<>$2 returning id',u.id,u.session)
  await q("insert into audit_logs(actor,action,target,detail) values($1::uuid,'session-revoke-others',$1::text,$2)",u.id,JSON.stringify({count:gone.length}))
  res.json({count:gone.length})
 })
 app.use('/api/account/password',rateLimit({windowMs:900000,limit:10,message:{error:'Provo përsëri më vonë.'}}))
 app.post('/api/account/password',async({user:u,body:b},res)=>{
  check(typeof b.current==='string'&&b.current.length<=128,'Shkruaj fjalëkalimin aktual.')
  check(b.password!==b.current,'Fjalëkalimi i ri duhet të jetë ndryshe.')
  const fresh=await hash(b.password)
  await tx(async t=>{
   const [row]=await t('select password_hash from accounts where id=$1 for update',u.id)
   const [salt,h]=row.password_hash.split(':')
   check(timingSafeEqual(Buffer.from(h,'hex'),await derive(b.current,salt)),'Fjalëkalimi aktual nuk është i saktë.',403)
   await t('update accounts set password_hash=$1 where id=$2',fresh,u.id)
   // This device stays signed in; every other one has to sign in again.
   await t('delete from sessions where owner=$1 and id<>$2',u.id,u.session)
   await t('delete from resets where owner=$1',u.id)
   await t("insert into audit_logs(actor,action,target) values($1::uuid,'password-change',$1::text)",u.id)
  })
  res.json({})
 })
 app.use('/api/account/verify-email',rateLimit({windowMs:900000,limit:5,message:{error:'Provo përsëri më vonë.'}}))
 app.post('/api/account/verify-email',async({user:u},res)=>{
  check(mail,'Emaili nuk është konfiguruar në server.')
  check(!u.email_verified,'Emaili është verifikuar.')
  const code=random(),[row]=await q('select email,role from accounts where id=$1',u.id)
  await tx(async t=>{
   await t('delete from email_verifications where owner=$1',u.id)
   await t("insert into email_verifications values($1,$2,now()+interval '24 hours')",digest(code),u.id)
  })
  await mail({to:row.email,subject:'Mjeku · Verifiko emailin',text:'Kodi për verifikimin e emailit ('+row.role+'), i vlefshëm 24 orë:\n'+code})
  res.json({})
 })
}

import express from 'express'
import helmet from 'helmet'
import {rateLimit} from 'express-rate-limit'
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import nodemailer from 'nodemailer'
import {connect} from './db.js'
import {routes} from './routes.js'
import {account} from './account.js'
import {check,text} from './support.js'
import {existsSync} from 'node:fs'
import {reviewDatabase} from './review.js'
import {seed} from './sample.js'
const random=()=>randomBytes(32).toString('hex')
const digest=v=>createHash('sha256').update(v).digest('hex')
const derive=async(password,salt)=>promisify(scrypt)(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})
async function hash(password){
 check(typeof password==='string'&&password.trim().length>=10&&password.length<=128,'Përdor 10–128 karaktere.')
 const salt=random()
 return salt+':'+(await derive(password,salt)).toString('hex')
}
const native=['capacitor://localhost','https://localhost']
const agent=req=>(req.get('user-agent')||'').slice(0,200)
// Email goes through SMTP when it is configured. Tests pass their own function.
const smtp=process.env.SMTP_URL&&process.env.MAIL_FROM?m=>nodemailer.createTransport(process.env.SMTP_URL).sendMail({...m,from:process.env.MAIL_FROM}):null
export async function start({url=process.env.DATABASE_URL,dir=process.env.DATA_DIR||'./data',port=Number(process.env.PORT||3000),host=process.env.HOST||'127.0.0.1',mail=smtp,preview=false,review=process.env.RENDER_EXTERNAL_HOSTNAME==='mjeku-demo.onrender.com'||process.env.RENDER_EXTERNAL_URL==='https://mjeku-demo.onrender.com'}={}){
 // The preview is local only: its own PGlite folder, loopback, no external database.
 if(preview&&(url||host!=='127.0.0.1'||!String(dir).startsWith('./.local/')))throw Error('Prova punon vetëm lokalisht, me PGlite te ./.local/.')
 // Email verification can be required only where email can actually be sent.
 const mustVerify=!!mail&&process.env.REQUIRE_EMAIL_VERIFICATION==='true'
 const db=await connect(url,dir,{migrate:preview||process.env.MIGRATE!=='off'}),q=db.query,tx=db.transaction
 const app=express(),secure=!preview&&((process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL)?.startsWith('https://')||false)
 // Behind a hosting proxy (Render) the client address comes from X-Forwarded-For; the rate limits need it.
 if(!preview&&/^\d+$/.test(process.env.TRUST_PROXY||''))app.set('trust proxy',Number(process.env.TRUST_PROXY))
 // A page on another name that resolves to 127.0.0.1 (DNS rebinding) is refused.
 if(preview)app.use((req,res,next)=>req.hostname==='127.0.0.1'?next():res.sendStatus(403))
 app.use(helmet({contentSecurityPolicy:{directives:{'upgrade-insecure-requests':null,'img-src':["'self'",'data:','blob:','https:'],'script-src':["'self'","'wasm-unsafe-eval'"]}},strictTransportSecurity:secure}))
 async function mountApi(app,{query:q,transaction:tx},demoRole='',root=''){
 if(demoRole){
  app.get('/',(req,res)=>res.sendFile(fileURLToPath(new URL('../web/index.html',import.meta.url))))
  app.use('/api',(req,res,next)=>{
   check(Date.now()<Date.parse('2027-01-06T00:00:00+01:00'),'Prova ka përfunduar.',410)
   if(req.method!=='GET'&&/^\/account/i.test(req.path))return res.sendStatus(403)
   next()
  })
 }
 app.use('/api',(req,res,next)=>{
  const origin=req.get('origin')
  res.set('Cache-Control','no-store')
  req.native=!demoRole&&!preview&&native.includes(origin)
  if(req.native){
   res.set({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-Account','Access-Control-Allow-Methods':'GET, POST, OPTIONS'})
   if(req.method==='OPTIONS')return res.sendStatus(204)
  }else if(origin&&origin!==((!preview&&(process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL))||'http://'+req.get('host')))return res.sendStatus(403)
  // In the preview each tab keeps its own token in memory, so three tabs are three separate sessions.
  if(preview)req.native=true
  if(req.method==='POST'&&!req.is('application/json'))return res.sendStatus(415)
  req.token=digest((req.native?req.get('authorization')?.replace(/^Bearer /,''):req.get('cookie')?.match(/(?:^|; *)mj=([a-f0-9]{64})/)?.[1])||'')
  next()
 },(req,res,next)=>express.json({limit:['/settings16','/report16'].includes(req.path)?'3mb':'48kb'})(req,res,next))
 app.use(['/api/collect','/api/order16'],rateLimit({windowMs:60000,limit:10,message:{error:'Provo më vonë.'}}))
 const cookie={httpOnly:true,sameSite:'strict',secure,path:root+'/api'}
 // The health check does not touch the database, so a hosted database can sleep; /api/health/db checks it.
 app.get('/api/health',(req,res)=>res.json({ok:true}))
 app.get('/api/health/db',async(req,res)=>{await q('select 1');res.json({ok:true})})
 if(preview){
  const ids=await seed(tx)
  await q('delete from sessions')
  app.get('/config.js',(req,res)=>res.type('js').send("window.MJEKU_API='';window.MJEKU_PREVIEW=true"))
  app.post('/api/sample',async(req,res)=>{
   const role=req.body.role
   check(Object.hasOwn(ids,role),'Zgjidh një rol prove.')
   const token=random()
   await q("insert into sessions(token,owner,expires,agent) values($1,$2,now()+interval '12 hours','Provë lokale')",digest(token),ids[role])
   res.json({token})
  })
 }
 app.use('/api/auth',rateLimit({windowMs:900000,limit:30,message:{error:'Provo përsëri më vonë.'}}))
 app.post('/api/auth/:action',async(req,res)=>{
  const a=req.params.action,b=req.body
  if(demoRole&&a!=='logout')check(a==='login'&&b.role===demoRole&&b.email===demoRole+'@sample.invalid','Përdor llogarinë e provës.',403)
  if(a==='logout'){await q('delete from sessions where token=$1',req.token);return res.clearCookie('mj',cookie).json({})}
  const role=b.role,email=text(b.email,200).toLowerCase()
  check(['patient','doctor','pharmacy'].includes(role)&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),'Kontrollo emailin dhe rolin.')
  const [u]=await q('select * from accounts where role=$1 and email=$2',role,email)
  const recovery=random()
  if(a==='register'){
   check(Number.isFinite(b.lat)&&Number.isFinite(b.lng)&&Math.abs(b.lat)<=90&&Math.abs(b.lng)<=180,'Kontrollo koordinatat.')
   const h=await hash(b.password),code=random()
   await tx(async t=>{
    const [row]=await t('insert into accounts(email,role,name,city,specialty,lat,lng,password_hash,recovery) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id',email,role,text(b.name),text(b.city),role==='doctor'?text(b.specialty):'',b.lat,b.lng,h,digest(recovery))
    await t("insert into audit_logs(actor,action,target) values($1::uuid,'register',$1::text)",row.id)
    if(mail)await t("insert into email_verifications values($1,$2,now()+interval '24 hours')",digest(code),row.id)
   })
   if(mail)await mail({to:email,subject:'Mjeku · Verifiko emailin',text:'Kodi për verifikimin e emailit ('+role+'), i vlefshëm 24 orë:\n'+code})
   return res.json({recovery,verifyEmail:!!mail,pendingReview:role!=='patient'})
  }
  if(a==='verify-email'){
   const code=digest(text(b.code))
   const ok=await tx(async t=>{
    const [row]=await t('select e.owner from email_verifications e join accounts a on a.id=e.owner where e.token=$1 and a.email=$2 and a.role=$3 and e.expires>now()',code,email,role)
    if(!row)return false
    await t('update accounts set email_verified=now() where id=$1',row.owner)
    await t('delete from email_verifications where owner=$1',row.owner)
    await t("insert into audit_logs(actor,action,target) values($1::uuid,'email-verified',$1::text)",row.owner)
    return true
   })
   check(ok,'Kodi nuk vlen ose ka skaduar.')
   return res.json({})
  }
  if(a==='forgot'){
   check(mail,'Emaili nuk është konfiguruar. Përdor kodin e regjistrimit.')
   if(u){
    const code=random()
    await q("insert into resets values($1,$2,now()+interval '15 minutes')",digest(code),u.id)
    await mail({to:email,subject:'Mjeku · Rikthimi',text:'Kodi 15-minutësh për '+role+'\n'+code})
   }
   return res.json({})
  }
  if(a==='reset'){
   const code=digest(text(b.code)),h=await hash(b.password)
   await tx(async t=>{
    const [row]=await t('select id,recovery from accounts where role=$1 and email=$2 for update',role,email)
    check(row&&(row.recovery===code||(await t('select 1 from resets where token=$1 and owner=$2 and expires>now()',code,row.id)).length),'Kodi nuk vlen.')
    await t('update accounts set password_hash=$1,recovery=$2 where id=$3',h,digest(recovery),row.id)
    for(const table of ['sessions','resets'])await t('delete from '+table+' where owner=$1',row.id)
    await t("insert into audit_logs(actor,action,target) values($1::uuid,'password-reset',$1::text)",row.id)
   });return res.json({recovery})
  }
  check(a==='login'&&typeof b.password==='string'&&b.password.length<=128)
  const [salt,h]=(u?.password_hash||'none:').split(':')
  const result=await derive(b.password,salt)
  const right=!!u&&timingSafeEqual(Buffer.from(h,'hex'),result)
  if(u)await q('insert into login_history(owner,success,agent) values($1,$2,$3)',u.id,right,agent(req))
  check(right,'Kontrollo emailin, fjalëkalimin dhe rolin.',401)
  check(!mustVerify||u.email_verified,'Verifiko emailin para kyçjes.',403)
  check(u.verification!=='rejected','Profili nuk u miratua. Kontakto operatorin.',403)
  const token=random()
  await tx(async t=>{
   check((await t('select id from accounts where id=$1 and password_hash=$2 for update',u.id,u.password_hash)).length)
   await t("insert into sessions(token,owner,expires,agent) values($1,$2,now()+interval '12 hours',$3)",digest(token),u.id,agent(req))
  })
  if(!req.native)res.cookie('mj',token,cookie)
  res.json(req.native?{token}:{})
 })
 app.use('/api',async(req,res,next)=>{
  const [user]=await q('select a.id,a.name,a.role,a.city,a.lat,a.lng,a.specialty,a.verification,a.email_verified is not null as email_verified,s.id as session from accounts a join sessions s on a.id=s.owner where s.token=$1 and s.expires>now()',req.token)
  if(demoRole&&user)check(user.role===demoRole,'Hap modulin e duhur.',403)
  check(user,'Kyçu për të vazhduar.',401);check(!req.get('X-Account')||req.get('X-Account')===user.id,'Llogaria ndryshoi. Rifresko.',409);req.user=user
  // At most one write in five minutes per session, so reading the app does not keep writing.
  await q("update sessions set last_seen=now() where token=$1 and last_seen<now()-interval '5 minutes'",req.token)
  next()
 })
 account(app,q,tx,{hash,derive,mail,digest,random})
 routes(app,q,tx)
 }
 await mountApi(app,db)
 if(review&&!preview){
  const isolated=await reviewDatabase(db)
  for(const role of ['patient','doctor','pharmacy']){
   const root='/prova/'+role,router=express.Router()
   await mountApi(router,isolated,role,root)
   app.use(root,router)
  }
 }
 app.use(express.static(fileURLToPath(new URL('../web',import.meta.url))))
 app.use((err,req,res,next)=>{
  if(err.code==='23505')return res.status(409).json({error:'Ky regjistrim ekziston ose orari është i zënë.'})
  if(!err.safe)console.error('Request error',err.code||err.name)
  res.status(err.status||500).json({error:err.safe?err.message:'Kërkesa nuk u krye.'})
 })
 const server=app.listen(port,host)
 await new Promise((ok,no)=>server.once('listening',ok).once('error',no))
 return {port:server.address().port,db,close:async()=>{await new Promise(r=>server.close(r));await db.close()}}
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(existsSync('.env'))process.loadEnvFile()
 const service=await start()
 console.log('Mjeku · http://localhost:'+service.port)
 for(const name of ['SIGINT','SIGTERM'])process.once(name,async()=>{await service.close();process.exit()})
}

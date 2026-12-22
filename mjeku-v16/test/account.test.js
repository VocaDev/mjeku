import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../server/main.js'
import {setVerification} from '../server/admin.js'
import {database} from '../test-support/database.js'

async function service(t,options={}){
 const {url,dir,drop}=await database()
 const svc=await start({url,dir,port:0,...options})
 t.after(async()=>{await svc.close();await drop()})
 // One cookie jar per "device"; agent makes each device recognisable in the session list.
 const device=(agent='test-device')=>{
  let cookie=''
  return async(path,b,status=200)=>{
   const r=await fetch('http://127.0.0.1:'+svc.port+'/api/'+path,{method:b?'POST':'GET',body:JSON.stringify(b),
    headers:{cookie,'Content-Type':'application/json','user-agent':agent}})
   if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   const out=await r.json();assert.equal(r.status,status,path+' '+out.error);return out
  }
 }
 return {svc,device}
}
const person=(role,name)=>({email:name+'@example.org',role,name,city:'Demo',specialty:'Demo',lat:42.6,lng:21.1,password:'password-for-testing!'})

test('migrations are versioned and run once',async t=>{
 const {svc}=await service(t)
 const rows=await svc.db.query('select version from schema_migrations order by version')
 assert.deepEqual(rows.map(r=>r.version),['001','002','003','004'])
})

test('sessions: list, revoke one, revoke the others, and the login history',async t=>{
 const {svc,device}=await service(t)
 const me=person('patient','sessions'),phone=device('phone'),laptop=device('laptop'),tablet=device('tablet')
 await phone('auth/register',me)
 await phone('auth/login',{...me,password:'wrong-password-123'},401)
 for(const d of [phone,laptop,tablet])await d('auth/login',me)
 const list=(await phone('account')).sessions
 assert.equal(list.length,3)
 assert.deepEqual(list.filter(s=>s.current).map(s=>s.agent),['phone'])
 assert.ok(list.every(s=>!('token' in s)),'the token never leaves the server')

 await phone('account/revoke',{id:list.find(s=>s.agent==='laptop').id})
 await laptop('state',undefined,401)
 await phone('account/revoke',{id:list.find(s=>s.agent==='laptop').id},404)
 await phone('account/revoke-others',{})
 await tablet('state',undefined,401)
 assert.equal((await phone('account')).sessions.length,1)

 // Another account cannot close this session.
 const other=device('other');await other('auth/register',person('patient','other'));await other('auth/login',person('patient','other'))
 await other('account/revoke',{id:(await phone('account')).sessions[0].id},404)

 const logins=(await phone('account')).logins
 assert.deepEqual(logins.map(l=>l.success),[true,true,true,false])
 const audit=await svc.db.query("select action from audit_logs where action like 'session%' order by id")
 assert.deepEqual(audit.map(a=>a.action),['session-revoke','session-revoke-others'])
})

test('changing the password needs the current one and signs out the other devices',async t=>{
 const {device}=await service(t)
 const me=person('doctor','password'),a=device('a'),b=device('b')
 await a('auth/register',me);await a('auth/login',me);await b('auth/login',me)
 await a('account/password',{current:'not-the-password',password:'another-password-1'},403)
 await a('account/password',{current:me.password,password:'short'},400)
 await a('account/password',{current:me.password,password:me.password},400)
 await a('account/password',{current:me.password,password:'another-password-1'})
 await a('state')
 await b('state',undefined,401)
 await b('auth/login',me,401)
 await b('auth/login',{...me,password:'another-password-1'})
})

test('a professional waits for an operator; a rejected one cannot sign in',async t=>{
 const {svc,device}=await service(t)
 const doc=person('doctor','doctor'),pat=person('patient','patient'),d=device(),p=device()
 const reg=await d('auth/register',doc);assert.equal(reg.pendingReview,true)
 await d('auth/login',doc);await p('auth/register',pat);await p('auth/login',pat)
 assert.equal((await d('account')).verification,'pending')
 assert.equal((await p('state')).people.length,0)
 await d('stock',{product:'x',amount:1,price:1},403)

 await setVerification(svc.db.transaction,doc.email,'doctor','verified')
 assert.equal((await p('state')).people.length,1)
 assert.match((await d('state')).events[0].body,/verifikua/)

 await setVerification(svc.db.transaction,doc.email,'doctor','rejected')
 await d('state',undefined,401)
 await d('auth/login',doc,403)
 assert.equal((await p('state')).people.length,0)
 await assert.rejects(setVerification(svc.db.transaction,pat.email,'patient','verified'),/Roli/)
 const audit=await svc.db.query("select detail->>'status' as status from audit_logs where action='verification' order by id")
 assert.deepEqual(audit.map(a=>a.status),['verified','rejected'])
})

test('email verification with a code, and required before login when configured',async t=>{
 const sent=[]
 process.env.REQUIRE_EMAIL_VERIFICATION='true'
 t.after(()=>{delete process.env.REQUIRE_EMAIL_VERIFICATION})
 const {device}=await service(t,{mail:async m=>{sent.push(m)}})
 const me=person('patient','mail'),d=device()
 const reg=await d('auth/register',me)
 assert.equal(reg.verifyEmail,true)
 assert.equal(sent.length,1);assert.equal(sent[0].to,me.email)
 const code=sent[0].text.split('\n').at(-1)
 await d('auth/login',me,403)
 await d('auth/verify-email',{email:me.email,role:'patient',code:'wrong'},400)
 await d('auth/verify-email',{email:me.email,role:'doctor',code},400)
 await d('auth/verify-email',{email:me.email,role:'patient',code})
 await d('auth/verify-email',{email:me.email,role:'patient',code},400)
 await d('auth/login',me)
 assert.equal((await d('account')).emailVerified,true)
 await d('account/verify-email',{},400)
})

test('without email the account works and the client is told so',async t=>{
 const {device}=await service(t,{mail:null})
 const me=person('patient','nomail'),d=device()
 assert.equal((await d('auth/register',me)).verifyEmail,false)
 await d('auth/login',me)
 const info=await d('account');assert.equal(info.mail,false);assert.equal(info.emailVerified,false)
 await d('account/verify-email',{},400)
 await d('auth/forgot',{email:me.email,role:'patient'},400)
})

test('every action leaves an audit row without clinical text',async t=>{
 const {svc,device}=await service(t)
 const p=device(),d=device(),pat=person('patient','audit-p'),doc=person('doctor','audit-d')
 for(const [x,a] of [[p,pat],[d,doc]]){await x('auth/register',a);await x('auth/login',a)}
 await setVerification(svc.db.transaction,doc.email,'doctor','verified')
 const doctor=(await p('state')).people[0].id
 const {id}=await p('book',{doctor,slot:new Date(Math.ceil(Date.now()/60000)*60000+7200000),reason:'Dhimbje koke e fshehtë'})
 await d('confirm',{id});await d('report',{id,report:'Diagnozë sekrete'})
 const rows=await svc.db.query("select action,target,detail::text from audit_logs where action in ('book','confirm','report') order by id")
 assert.deepEqual(rows.map(r=>[r.action,r.target]),[['book',id],['confirm',id],['report',id]])
 assert.ok(!JSON.stringify(rows).match(/fshehtë|sekrete/))
})

test('a database made before versioning is upgraded in place',async t=>{
 const {PGlite}=await import('@electric-sql/pglite')
 const {readFile}=await import('node:fs/promises')
 const {url,dir,drop}=await database()
 if(url){await drop();return t.skip('PGlite only')}
 const old=new PGlite(dir)
 await old.exec(await readFile(new URL('../sql/001_base.sql',import.meta.url),'utf8'))
 await old.exec(`insert into accounts(email,role,name,city,lat,lng,password_hash,recovery) values
  ('p@example.org','patient','P','Demo',42,21,'x:y','r'),('d@example.org','doctor','D','Demo',42,21,'x:y','r')`)
 await old.close()
 const svc=await start({url,dir,port:0})
 t.after(async()=>{await svc.close();await drop()})
 const rows=await svc.db.query('select role,verification from accounts order by role')
 assert.deepEqual(rows.map(r=>[r.role,r.verification]),[['doctor','pending'],['patient','verified']])
})

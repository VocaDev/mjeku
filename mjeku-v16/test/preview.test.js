import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,rmSync} from 'node:fs'
import {start} from '../server/main.js'
import {database} from '../test-support/database.js'

const caller=port=>async(path,token,b,status=200,headers={})=>{
 const res=await fetch('http://127.0.0.1:'+port+'/api/'+path,{method:b?'POST':'GET',body:JSON.stringify(b),
  headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...headers}})
 const out=await res.json().catch(()=>null);assert.equal(res.status,status,path+' '+out?.error);return out
}

test('preview: three roles in separate sessions, the whole flow, and data that survives a restart',async t=>{
 const dir='./.local/test-'+process.pid+'-'+Date.now()
 mkdirSync('./.local',{recursive:true})
 const run=()=>start({preview:true,url:'',dir,port:0,host:'127.0.0.1',mail:null})
 let srv=await run()
 t.after(async()=>{await srv.close();rmSync(dir,{recursive:true,force:true})})
 let call=caller(srv.port)
 const login=async role=>(await call('sample','',{role})).token
 const p=await login('patient'),d=await login('doctor'),f=await login('pharmacy')
 assert.equal(new Set([p,d,f]).size,3)
 assert.equal((await call('state',p)).user.role,'patient')
 assert.equal((await call('state',d)).user.role,'doctor')

 const v=(await call('state',d)).visits.find(x=>x.status==='pending')
 await call('confirm',d,{id:v.id})
 const r=(await call('state',p)).rx[0]
 assert.equal(r.offer.cents,1050)
 assert.equal((await call('state',f)).rx.length,0)
 await call('approve',p,{id:r.id,shop:r.offer.id,cents:r.offer.cents})
 assert.equal((await call('state',f)).rx.length,1)
 await call('ready',f,{id:r.id})
 assert.equal((await call('state',p)).rx[0].status,'ready')

 // A professional who registers in the preview still waits for the operator.
 const fresh={email:'new-doctor@example.org',role:'doctor',name:'Dr. E re',city:'Demo',specialty:'Demo',lat:42.8,lng:20.9,password:'password-for-testing!'}
 await call('auth/register','',fresh)
 const {token}=await call('auth/login','',fresh)
 assert.equal((await call('state',token)).user.verification,'pending')
 await call('confirm',token,{id:v.id},403)

 await srv.close();srv=await run();call=caller(srv.port)
 await call('state',p,undefined,401)
 const s=await call('state',await login('patient'))
 assert.equal(s.rx.length,1);assert.equal(s.rx[0].status,'ready')
 const count=await srv.db.query("select count(*)::int as n from accounts where email like '%@sample.invalid'")
 assert.equal(count[0].n,3)
 assert.equal((await srv.db.query('select count(*)::int as n from visits'))[0].n,2)
})

test('preview refuses anything but loopback and a local PGlite folder',async t=>{
 await assert.rejects(start({preview:true,url:'postgresql://x@127.0.0.1/x',dir:'./.local/x',port:0,host:'127.0.0.1'}),/lokalisht/)
 await assert.rejects(start({preview:true,url:'',dir:'./.local/x',port:0,host:'0.0.0.0'}),/lokalisht/)
 await assert.rejects(start({preview:true,url:'',dir:'./data',port:0,host:'127.0.0.1'}),/lokalisht/)
 const dir='./.local/host-'+process.pid+'-'+Date.now()
 const srv=await start({preview:true,url:'',dir,port:0,host:'127.0.0.1',mail:null})
 t.after(async()=>{await srv.close();rmSync(dir,{recursive:true,force:true})})
 // fetch() does not let a test change Host, so use a raw request like a rebinding page would send.
 const {request}=await import('node:http')
 const status=host=>new Promise((ok,no)=>request({host:'127.0.0.1',port:srv.port,path:'/api/health',headers:{host}},r=>{r.resume();ok(r.statusCode)}).on('error',no).end())
 assert.equal(await status('evil.example:'+srv.port),403)
 assert.equal(await status('127.0.0.1:'+srv.port),200)
})

test('the normal server has no sample login and no preview flag',async t=>{
 const {url,dir,drop}=await database()
 const srv=await start({url,dir,port:0,mail:null})
 t.after(async()=>{await srv.close();await drop()})
 const call=caller(srv.port)
 await call('sample','',{role:'patient'},401)
 assert.equal((await srv.db.query("select count(*)::int as n from accounts"))[0].n,0)
 const config=await (await fetch('http://127.0.0.1:'+srv.port+'/config.js')).text()
 assert.doesNotMatch(config,/PREVIEW/)
})

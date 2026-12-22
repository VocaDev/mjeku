import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../server/main.js'
import {setVerification} from '../server/admin.js'
import {database} from '../test-support/database.js'
test('three roles, isolation, concurrent reservations, recovery and persistence',async t=>{
 const {url,dir,drop}=await database()
 let svc=await start({url,dir,port:0})
 t.after(async()=>{await svc.close();await drop()})
 function client(){
  let cookie=''
  return async(path,b,status=200)=>{
   const r=await fetch('http://127.0.0.1:'+svc.port+'/api/'+path,{headers:{cookie,'Content-Type':'application/json'},method:b?'POST':'GET',body:JSON.stringify(b)})
   if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   const out=await r.json();assert.equal(r.status,status,path+' '+out.error);return out
  }
 }
 async function register(role,name,lat){
  const call=client(),account={email:name+'@example.org',role,name,lat,lng:21,specialty:'Demo',city:'Demo',password:'password-for-testing!'}
  const {recovery}=await call('auth/register',account)
  await call('auth/login',account)
  return Object.assign(call,{account,recovery,id:(await call('state')).user.id})
 }
 await client()('state',undefined,401)
 const a=await register('patient','a',42),b=await register('patient','b',42),d=await register('doctor','d',42),f=await register('pharmacy','f',42.1),g=await register('pharmacy','g',42.01)
 // Choosing a professional role grants nothing until an operator verifies the profile.
 assert.equal((await a('state')).people.length,0)
 await f('stock',{product:'A',amount:2,price:300},403)
 await a('book',{doctor:d.id,slot:new Date(Math.ceil(Date.now()/60000)*60000+3600000),reason:'test'},400)
 for(const x of [d,f,g])await setVerification(svc.db.transaction,x.account.email,x.account.role,'verified')
 assert.equal((await a('state')).people.length,3)
 for(const product of ['A','B'])await f('stock',{product,amount:2,price:300})
 await g('stock',{product:'A',amount:50,price:50})
 for(const [i,p] of [a,b].entries()){
  const body={doctor:d.id,slot:new Date(Math.ceil(Date.now()/60000)*60000+3600000*(i+1)),reason:'test'}
  const {id}=await p('book',body)
  await p('book',body,409);await p('confirm',{id},403);await d('confirm',{id})
  await d('report',{id,report:'test'})
  await d('prescribe',{id,items:[{product:'A',qty:1},{product:'B',qty:2}],instructions:'test'})
  const state=await p('state');assert.equal(state.visits.length,1);assert.equal(state.rx[0].offer.id,f.id)
  p.rx={id:state.rx[0].id,shop:f.id,cents:900}
 }
 assert.equal((await f('state')).rx.length,0)
 await a('approve',b.rx,403);await a('approve',{...a.rx,cents:0},409)
 const settled=await Promise.allSettled([a('approve',a.rx),b('approve',b.rx)])
 assert.equal(settled.filter(x=>x.status==='fulfilled').length,1)
 assert.match(settled.find(x=>x.status==='rejected').reason.message,/Oferta ndryshoi/)
 const winner=settled[0].status==='fulfilled'?a:b
 const orders=await f('state');assert.equal(orders.rx.length,1);assert.equal(orders.stock.find(x=>x.product==='b').amount,0)
 await g('ready',winner.rx,403);await f('ready',winner.rx)
 assert.equal((await winner('state')).rx[0].status,'ready')
 await f('collect',winner.rx,400)
 const code=(await winner('state?v=16')).v16.pickup[0].code
 await f('collect',{...winner.rx,code})
 await winner('message',{to:f.id,body:'demo'});assert.equal((await f('state')).messages.length,1)
 await a('journal',{kind:'test',body:'example'})
 await svc.close();svc=await start({url,dir,port:0})
 assert.equal((await a('state')).journal.length,1)
 const change={...a.account,code:a.recovery,password:'new-example-1234'}
 await a('auth/reset',change);await a('state',undefined,401);await a('auth/reset',change,400)
 await a('auth/login',a.account,401);await a('auth/login',change)
 const base='http://127.0.0.1:'+svc.port+'/api/'
 const origin='capacitor://localhost'
 const login=await fetch(base+'auth/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(change)})
 assert.equal(login.headers.get('access-control-allow-origin'),origin)
 const {token}=await login.json()
 const state=await fetch(base+'state',{headers:{origin,authorization:'Bearer '+token}})
 assert.equal((await state.json()).user.id,a.id)
})

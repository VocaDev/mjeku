import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../server/main.js'
import {mkdirSync,rmSync} from 'node:fs'
test('v16: privacy, sharing, tasks, reports, schedule, reservations and inventory',async t=>{
 const dir='./.local/v16-'+process.pid+'-'+Date.now()
 mkdirSync('./.local',{recursive:true})
 const s=await start({preview:true,url:'',dir,port:0,host:'127.0.0.1',mail:null})
 t.after(async()=>{await s.close();rmSync(dir,{recursive:true,force:true})})
 async function client(role){
  let token=''
  async function call(path='state?v=16',body,status=200){
   const r=await fetch('http://127.0.0.1:'+s.port+'/api/'+path,{headers:{'content-type':'application/json',authorization:'Bearer '+token},method:body?'POST':'GET',body:JSON.stringify(body)})
   const out=await r.json()
   assert.equal(r.status,status,path+' '+out.error)
   return out
  }
  token=(await call('sample',{role})).token
  return call
 }
 const p=await client('patient'),d=await client('doctor'),f=await client('pharmacy')
 const doctor=(await d()).user.id,shop=(await f()).user.id
 const id=(await p()).visits.find(v=>v.status==='completed').id
 const [second]=await s.db.query("insert into accounts(email,role,name,city,lat,lng,password_hash,recovery,verification) values('other@example.org','pharmacy','Other','Test',42,21,'test','test','verified') returning id")
 await s.db.query("insert into inventory values($1,'transfer',5,100)",second.id)
 const {act}=await import('../server/routes.js')
 await act(s.db.transaction,{id:second.id,role:'pharmacy',verification:'verified'},'transfer16',{product:'transfer',recipient:shop,qty:2})
 const transfer=(await f()).v16.transfers[0]
 await f('accept16',{id:transfer.id})
 await f('accept16',{id:transfer.id},400)
 assert.equal((await f()).stock.find(x=>x.shop===shop&&x.product==='transfer').amount,2)
 const settings={smart:{profile:{allergy:'example'}},documents:[{name:'private'}]}
 await p('settings16',{rev:0,settings})
 await p('settings16',{rev:0,settings},409)
 assert.equal((await d()).v16.shared.length,0)
 await p('share16',{doctor})
 const shared=(await d()).v16.shared[0]
 assert.equal(shared.profile.allergy,'example')
 assert.equal(shared.documents,undefined)
 assert.equal((await f()).v16.shared.length,0)
 await p('share16',{doctor:null})
 assert.equal((await d()).v16.shared.length,0)
 await p('task16',{to:doctor,kind:'Test',body:'test'})
 const task=(await d()).v16.tasks[0]
 await f('answer16',{id:task.id,reply:'test'},400)
 await d('answer16',{id:task.id,reply:'test'})
 assert.equal((await p()).v16.tasks[0].reply,'test')
 await d('report16',{id,report:{title:'Test',sections:[],measures:[],assets:{}}})
 assert.equal((await p()).v16.reports.length,1)
 assert.equal((await f()).v16.reports.length,0)
 await p('report16',{id,report:{}},403)
 const date=new Date(Date.now()+86400000*4).toISOString().slice(0,10)
 await d('settings16',{rev:0,settings:{blocked:[{date,start:'08:00',end:'16:00',reason:'private'}]}})
 await p('book',{doctor,slot:date+'T10:00:00Z',reason:'test'},409)
 assert.equal((await p()).v16.schedules[0].blocked[0].reason,undefined)
 await p('reserve16',{shop,name:'produkti a',price:250,quantity:2,payment:'Test'})
 const o=(await f()).v16.orders[0]
 assert.equal(o.visible_code,null)
 assert.equal(o.code,undefined)
 await p('order16',{id:o.id,next:'Anuluar'})
 assert.equal((await f()).stock.find(x=>x.product==='produkti a').amount,30)
 await p('request16',{name:'test',quantity:1,shop})
 await f('reply16',{id:(await f()).v16.requests[0].id,status:'Në pritje',reply:'test'})
 assert.equal((await p()).v16.requests[0].reply,'test')
})

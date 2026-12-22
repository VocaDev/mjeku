import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {readFileSync} from 'node:fs'
import {start} from '../server/main.js'
import {setTimeout as delay} from 'node:timers/promises'
test('web app + API registration and profile',async t=>{
 const svc=await start({url:'',dir:'memory://',port:0})
 const url='http://127.0.0.1:'+svc.port
 const html=await (await fetch(url+"/account.html")).text()
 const dom=new JSDOM(html,{url,runScripts:'outside-only'})
 const w=dom.window
 // jsdom lacks the native modal dialog methods.
 w.HTMLDialogElement.prototype.showModal??=function(){this.open=true}
 w.HTMLDialogElement.prototype.close??=function(){this.open=false;this.dispatchEvent(new w.Event("close"))}
 t.after(async()=>{w.close();await svc.close()})
 let cookie=''
 w.fetch=async(path,opts)=>{
  const res=await fetch(url+path,{...opts,headers:{...opts.headers,cookie,origin:url}})
  if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
  return res
 }
 w.scrollTo=()=>{}
 const $=s=>w.document.querySelector(s)
 const wait=async s=>{for(let i=0;i<250;i++){if($(s))return $(s);await delay(30)}throw Error(s+' '+w.document.body.textContent.slice(0,600))}
 const scripts=[...w.document.scripts].map(x=>readFileSync('web/'+x.getAttribute('src'),'utf8'))
 w.eval(scripts.join('\n;\n'))
 await wait('[data-action="login"]')
 $('[data-id="register"]').click()
 $('[name=name]').value='Test'
 $('[name=email]').value='web@example.org'
 $('[name=password]').value=$('[name=repeat]').value='password-for-testing'
 $('form').requestSubmit()
 await wait('code')
 $('[data-a=close]').click()
 $('[name=password]').value='password-for-testing'
 $('form').requestSubmit()
 await wait('nav')
 $('[data-id=me]').click()
 assert.match(w.document.body.textContent,/Test/)
 $('[data-a=journal]').click()
 $('[name=body]').value='Ditari test'
 $('form').requestSubmit()
 // The profile also lists devices in cards, so wait for the note itself.
 for(let i=0;i<250&&!/Ditari test/.test(w.document.body.textContent);i++)await delay(30)
 assert.match(w.document.body.textContent,/Ditari test/)
 // The security section loads its own data: this device and the successful sign-in.
 assert.match(w.document.body.textContent,/Kjo pajisje/)
 assert.match(w.document.body.textContent,/E suksesshme/)
})

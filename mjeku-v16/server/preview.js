// Prova lokale: `npm run prova` ose Provo-Mjeku.cmd. Nuk lexon .env, punon vetëm në 127.0.0.1 dhe ruan te .local/prova.
import {mkdirSync} from 'node:fs'
import {start} from './main.js'
mkdirSync('.local',{recursive:true})
const service=await start({preview:true,url:'',dir:'./.local/prova',port:Number(process.env.PREVIEW_PORT||4189),host:'127.0.0.1',mail:null})
const base='http://127.0.0.1:'+service.port
console.log('Mjeku · vetëm për prova me të dhëna fiktive\n'+base)
for(const role of ['patient','doctor','pharmacy'])console.log(base+'/?role='+role)
for(const s of ['SIGINT','SIGTERM'])process.once(s,async()=>{await service.close();process.exit()})

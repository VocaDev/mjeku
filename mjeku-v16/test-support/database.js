// Each test gets its own empty database: PGlite in a temporary folder, or a new PostgreSQL database
// when TEST_DATABASE_URL points at a server where the user may create databases (never a shared one).
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import pg from 'pg'
export async function database(){
 const admin=process.env.TEST_DATABASE_URL
 if(!admin){
  const dir=await mkdtemp(join(tmpdir(),'mjeku-'))
  return {url:'',dir,drop:()=>rm(dir,{force:true,recursive:true})}
 }
 const name='mjeku_test_'+randomBytes(6).toString('hex'),url=new URL(admin)
 const run=async sql=>{const c=new pg.Client(admin);await c.connect();try{await c.query(sql)}finally{await c.end()}}
 await run('create database '+name)
 url.pathname='/'+name
 return {url:url.href,dir:'',drop:()=>run('drop database if exists '+name+' with (force)')}
}

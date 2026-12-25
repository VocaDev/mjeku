import {readFile,readdir} from 'node:fs/promises'
import pg from 'pg'
import {PGlite} from '@electric-sql/pglite'
const folder=new URL('../sql/',import.meta.url)
// sql/NNN_name.sql run once each, in order, inside one transaction. schema_migrations remembers them.
// 001 uses IF NOT EXISTS, so databases created before versioning take it again without harm.
async function migrate(run){
 await run('CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY,name text NOT NULL,applied timestamptz NOT NULL DEFAULT now())')
 const done=new Set((await run('select version from schema_migrations')).rows.map(r=>r.version))
 const files=(await readdir(folder)).filter(f=>/^\d{3}_[\w-]+\.sql$/.test(f)).sort()
 for(const file of files){
  const version=file.slice(0,3)
  if(done.has(version))continue
  await run(await readFile(new URL(file,folder),'utf8'))
  await run('insert into schema_migrations(version,name) values($1,$2)',[version,file])
 }
 return files.length
}
// Migrations that have not run yet, without changing anything.
async function pending(run){
 const files=(await readdir(folder)).filter(f=>/^\d{3}_[\w-]+\.sql$/.test(f)).sort()
 const table=(await run("select to_regclass('schema_migrations') as t")).rows[0].t
 const done=table?new Set((await run('select version from schema_migrations')).rows.map(r=>r.version)):new Set()
 return files.filter(f=>!done.has(f.slice(0,3)))
}
// migrate=false (MIGRATE=off) does not change the schema: the server refuses to start while a migration
// is waiting, and the operator runs `npm run migrate` on purpose.
export async function connect(url,dir,{migrate:apply=true}={}){
 const db=url?new pg.Pool({connectionString:url,max:6}):new PGlite(dir)
 // A hosted database (e.g. Neon) may close idle connections; the pool replaces them instead of crashing.
 if(url)db.on('error',e=>console.error('Database connection closed',e.code||e.name))
 const wrap=c=>async(sql,...args)=>(await c.query(sql,args)).rows
 const query=wrap(db)
 const transaction=async fn=>{
  if(!url)return db.transaction(t=>fn(wrap(t),()=>migrate((sql,args)=>args?t.query(sql,args):t.exec(sql).then(r=>r.at(-1)??{rows:[]}))))
  const c=await db.connect()
  try{await c.query('BEGIN');const out=await fn(wrap(c),()=>migrate((sql,args)=>c.query(sql,args)));await c.query('COMMIT');return out}
  catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }
 if(!apply){
  const left=await pending((sql,args)=>db.query(sql,args))
  if(left.length){await (url?db.end():db.close());throw Error('Migrime në pritje: '+left.join(', ')+'. Ekzekuto npm run migrate.')}
 }else if(url){
  const c=await db.connect()
  try{
   await c.query('BEGIN')
   // Two servers starting together wait for each other instead of running the same migration twice.
   await c.query('select pg_advisory_xact_lock(7262021)')
   await migrate((sql,args)=>args?c.query(sql,args):c.query(sql))
   await c.query('COMMIT')
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }else await db.transaction(t=>migrate((sql,args)=>args?t.query(sql,args):t.exec(sql).then(r=>r.at(-1)??{rows:[]})))
 return {query,transaction,close:()=>url?db.end():db.close()}
}

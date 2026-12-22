import {seed} from './sample.js'
// The scrypt hashes (salt:hash) of the three review logins come from the environment, never from Git.
// Without them the sample accounts keep their random hash from seed(), so no one can sign in.
const hashes=Object.fromEntries(['patient','doctor','pharmacy'].map(role=>[role,process.env['REVIEW_HASH_'+role.toUpperCase()]||'']).filter(([,h])=>/^[0-9a-f]{64}:[0-9a-f]{128}$/.test(h)))
// One isolated dataset. SET LOCAL ends with the transaction, including on pooled connections.
export async function reviewDatabase(db){
 const transaction=fn=>db.transaction(async t=>{
  await t('SET LOCAL search_path TO gentian_v16')
  return fn(t)
 })
 await db.transaction(async (t,migrateHere)=>{
  await t('select pg_advisory_xact_lock(7262022)')
  await t('CREATE SCHEMA IF NOT EXISTS gentian_v16')
  await t('SET LOCAL search_path TO gentian_v16')
  if((await t('select current_schema() as name'))[0].name!=='gentian_v16')throw Error('Missing demo schema')
  await migrateHere()
  if((await t('select 1 from accounts limit 1')).length)return
  const ids=await seed(fn=>fn(t))
  for(const role of Object.keys(hashes)){
   await t('update accounts set password_hash=$1,email_verified=now() where id=$2',hashes[role],ids[role])
  }
 })
 return {transaction,query:(...args)=>transaction(t=>t(...args))}
}

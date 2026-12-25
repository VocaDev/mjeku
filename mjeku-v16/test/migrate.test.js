import test from 'node:test'
import assert from 'node:assert/strict'
import {connect} from '../server/db.js'
import {database} from '../test-support/database.js'
test('MIGRATE=off refuses a database with waiting migrations; npm run migrate applies them',async t=>{
 const {url,dir,drop}=await database()
 t.after(drop)
 await assert.rejects(connect(url,dir,{migrate:false}),/Migrime në pritje: 001_base.sql/)
 const db=await connect(url,dir)
 await db.close()
 const again=await connect(url,dir,{migrate:false})
 assert.ok((await again.query('select count(*)::int as n from schema_migrations'))[0].n>=3)
 await again.close()
})

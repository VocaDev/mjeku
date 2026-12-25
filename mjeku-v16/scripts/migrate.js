// npm run migrate: zbaton migrimet në pritje nga sql/ në DATABASE_URL (ose PGlite te DATA_DIR) dhe del.
import {existsSync} from 'node:fs'
import {connect} from '../server/db.js'
if(existsSync('.env'))process.loadEnvFile()
const db=await connect(process.env.DATABASE_URL,process.env.DATA_DIR||'./data')
const rows=await db.query('select version,name,applied from schema_migrations order by version')
for(const r of rows)console.log(r.version,r.name,new Date(r.applied).toISOString())
await db.close()

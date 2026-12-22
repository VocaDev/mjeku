// npm run verify -- <email> <doctor|pharmacy> [verified|rejected|pending]
// Me PGlite (pa DATABASE_URL) ndale serverin para se ta ekzekutosh: databaza lokale lejon vetëm një proces.
import {existsSync} from 'node:fs'
import {connect} from '../server/db.js'
import {setVerification} from '../server/admin.js'
if(existsSync('.env'))process.loadEnvFile()
const [email,role,status='verified']=process.argv.slice(2)
if(!email||!role){console.error('Përdorimi: npm run verify -- <email> <doctor|pharmacy> [verified|rejected|pending]');process.exit(1)}
const db=await connect(process.env.DATABASE_URL,process.env.DATA_DIR||'./data')
try{const row=await setVerification(db.transaction,email,role,status);console.log(row.name+': '+row.verification)}
catch(e){console.error(e.message);process.exitCode=1}
finally{await db.close()}

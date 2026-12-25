import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
if(existsSync('.env'))process.loadEnvFile()
const url=process.env.PUBLIC_URL||process.argv[2]
if(!url||!url.startsWith('https://')||new URL(url).origin!==url)throw Error('Kërkohet PUBLIC_URL me HTTPS pa / në fund.')
const config=readFileSync('web/config.js')
try{
 writeFileSync('web/config.js','window.MJEKU_API='+JSON.stringify(url))
 execFileSync(process.execPath,['node_modules/@capacitor/cli/bin/capacitor','sync'],{stdio:'inherit'})
}finally{writeFileSync('web/config.js',config)}

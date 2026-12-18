// Uso: node cloud/configurar-drive.mjs "ruta absoluta al cliente web descargado"
import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const redirect='https://eda-cuaderno.eda-independiente.workers.dev/oauth/google'
const file=process.argv[2]
if(!file)throw Error('Indica el JSON del cliente OAuth web.')
let client
try{client=JSON.parse(fs.readFileSync(file,'utf8')).web}catch{throw Error('Revisa el JSON del cliente OAuth.')}
if(!client?.client_id?.endsWith('.apps.googleusercontent.com')||!client.client_secret||!client.redirect_uris?.includes(redirect))throw Error('Revisa el cliente web y registra la redirección '+redirect)
const cli=fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url))
const result=spawnSync(process.execPath,[cli,'secret','bulk'],{
 cwd:fileURLToPath(new URL('../',import.meta.url)),
 input:JSON.stringify({GOOGLE_CLIENT_ID:client.client_id,GOOGLE_CLIENT_SECRET:client.client_secret}),
 stdio:['pipe','ignore','ignore'],windowsHide:true
})
if(result.status!==0)throw Error('Cloudflare no confirmó la configuración. Comprueba el acceso de Wrangler.')
console.log('Cliente de Drive instalado en Cloudflare. Prueba la vinculación desde la biblioteca.')

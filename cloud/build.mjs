import fs from 'node:fs'
import {createHash} from 'node:crypto'
const read=file=>fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')
const types={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'}
const pages={'/brasa.b64':['text/plain',fs.readFileSync('dist/brasa.mp4','base64')]}
pages['/apple-touch-icon.png']=['image/png',fs.readFileSync('dist/apple-touch-icon.png').toString('base64')]
const allow='inicio.js index.html acceso.html acceso.js acceso.css summit.svg hoja.svg katex.js formulas.js app.js carpetas.js traslado.js archivos.js aula.css aula.js cuenta.js data.js ink.js media.js music.js nube.js originales.js seleccion.js gestos.js paper.css paper.js practica.js perfil.js reloj.js salon.css salon.js conversacion.js study.css study.js style.css sync.js'
for(const file of allow.split(' ')){
 const text=read('dist/'+file).replace(/https:\/\/[\w.-]+\.chatgpt\.site\//g,'/')
 if(/@gmail\.com|C:\\Users\\|\.chatgpt\.site/i.test(text))throw Error('Dato privado en '+file)
 pages['/'+file]=[types[file.split('.').pop()],text]
}
const titles=JSON.parse(read('dist/data.js').split('const tasks=')[1].split('const colors')[0]).map(x=>x?.[4])
const schema=fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().map(f=>read('drizzle/'+f).replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS ').replaceAll('CREATE INDEX ','CREATE INDEX IF NOT EXISTS ')).join('\n')
const coach=read('worker/coach.mjs')
const shared=coach.slice(coach.indexOf('async function packet('),coach.indexOf('async function coach('))+coach.slice(coach.indexOf('function taskName('))
const core=read('worker/index.mjs')
const routes=core.slice(core.indexOf(' try{\n let b={}'),core.indexOf(" if(p==='/api/submit'")).replace('online:now-await health()<65000','online:env.pcOnline')
if(!routes.includes('/api/sync')||!routes.includes('online:env.pcOnline'))throw Error('Revisar el adaptador de sincronización')
const hashes=Object.fromEntries(fs.readdirSync('dist/material').filter(name=>name.endsWith('.png')).map(name=>[name,createHash('sha256').update(fs.readFileSync('dist/material/'+name)).digest('hex')]))
for(const [name,hash] of Object.entries(JSON.parse(read('cloud/banco-hashes.json')))){
 if(hashes[name]&&hashes[name]!==hash)throw Error('Revisa la fuente de '+name)
 hashes[name]=hash
}
const code="import {validTutorImages} from '../worker/imagenes.mjs'\n"+'export const hashes='+JSON.stringify(hashes)+';\n'+core.slice(0,core.indexOf('export default'))+
 'export const pages='+JSON.stringify(pages)+',schema='+JSON.stringify(schema)+',studyTitles='+JSON.stringify(titles)+';\n'+shared+
 '\nexport async function study(r,env){const url=new URL(r.url),p=url.pathname,post=r.method==="POST",db=env.DB,now=Date.now();\n'+routes+
 '\nreturn bad("Ruta desconocida",404)}catch{return bad("Revisa los datos de la solicitud.")}}\n'
fs.writeFileSync('cloud/generated.mjs',code)
console.log(Object.keys(pages).length,'recursos públicos, sin el directorio de materiales ni credenciales')

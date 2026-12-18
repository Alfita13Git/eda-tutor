import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const base='http://127.0.0.1:18429',data=fs.mkdtempSync(path.join(os.tmpdir(),'eda-test-'))
import {createAccess} from '../acceso.mjs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
const legacy=new DatabaseSync(':memory:')
legacy.exec("CREATE TABLE owner(email,salt,hash);CREATE TABLE sessions(key,expires);CREATE TABLE study_records(name,value);INSERT INTO study_records VALUES('notes','anterior');INSERT INTO owner VALUES('antes@example.invalid','s',x'00')")
const oldToken='a'.repeat(64)
legacy.prepare('INSERT INTO sessions VALUES(?,?)').run(createHash('sha256').update(oldToken).digest('hex'),Date.now()+10000)
for(let i=0;i<2;i++)assert.equal(createAccess(legacy).identify({headers:{cookie:'eda_session='+oldToken}}).id,'principal')
assert.equal(legacy.prepare('SELECT value FROM study_records').get().value,'anterior')
legacy.close()
console.log('Migración de sesión y datos anteriores OK')
let proc
async function start(){
 proc=spawn(process.execPath,['iniciar.mjs','--prueba'],{env:{...process.env,EDA_TEST_DIR:data},windowsHide:true,stdio:['ignore','pipe','inherit']})
 const out=await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('No arrancó el servidor aislado')})])
 assert.equal(out[0].toString().trim(),base)
}
async function stop(){if(proc&&proc.exitCode===null&&proc.signalCode===null){proc.kill();await once(proc,'exit')}}
let cookie='',scope='principal'
async function api(url,body,code=200){
 const r=await fetch(base+'/api/'+url,body?{method:'POST',headers:{cookie,...(url==='session'&&['login','register'].includes(body.action)?{}:{'X-EDA-Account':scope}),Origin:base,'X-EDA':'1','Content-Type':'application/json'},body:JSON.stringify(body)}:{headers:{cookie}})
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 const x=await r.json();assert.equal(r.status,code,JSON.stringify(x).slice(0,150));return x
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function job(body){
 const key=crypto.randomUUID()
 await api('submit',{...body,key})
 for(let i=0;i<185;i++){
  await sleep(1000)
  const r=await api('result?id='+key)
  if(r.answer){assert.equal(r.status,'done',r.answer.slice(0,220));return r.answer}
 }
 throw Error('Sin respuesta')
}
try{
 await start()
 assert((await (await fetch(base)).text()).includes('acceso.js'))
 await api('sync',null,401)
 const person={email:'prueba@example.invalid',password:crypto.randomUUID(),name:'Prueba',remember:true}
 await api('session',{action:'register',...person})
 await api('session',{action:'register',...person},409)
 assert((await (await fetch(base,{headers:{cookie}})).text()).includes('Mi perfil'))
 await api('session',{action:'logout'})
 await api('files',null,401)
 await api('session',{...person,action:'login',password:'contraseña incorrecta'},401)
 await api('session',{action:'login',...person})
 const sessionOne=cookie
 await api('session',{action:'password',...person,nextPassword:crypto.randomUUID()})
 assert.equal((await fetch(base+'/api/sync',{headers:{cookie:sessionOne}})).status,401)
 const cancelled=crypto.randomUUID()
 await api('cancel',{id:cancelled})
 assert.equal((await api('result?id='+cancelled)).status,'cancelled')
 console.log('Registro, sesión, bloqueo de datos, cambio de contraseña y cancelación OK')
 const user=await api('local');assert.equal(user.app,'eda-independiente')
 assert.equal((await fetch(base+'/api/local',{method:'POST',body:'{}'})).status,403)
 await api('claim',{},403)
 await api('local',{action:'off'})
 assert.equal((await api('sync')).online,false)
 const writer=crypto.randomUUID()
 const items=Object.entries({dark:true,'ink.1-a':[{w:4,p:[1,2,3]}],notes:'Guardar','answers.31':'Primer paso'}).map(([key,v])=>({key,rev:0,value:JSON.stringify(v)}))
 assert.equal((await api('sync',{writer,items})).rows.length,5)
 const upload=await fetch(base+'/api/upload?name=Apuntes.txt',{method:'POST',headers:{cookie,'X-EDA-Account':scope,Origin:base,'X-EDA':'1','Content-Type':'application/octet-stream'},body:'Apuntes privados'})
 assert.equal(upload.status,200)
 const stored=await upload.json()
 const fg=await api('files');console.log('Biblioteca',fg.files.length)
 assert(fg.files.length>0)
 const pdf=fg.files.find(f=>f.path.endsWith('.pdf'))
 const range=await fetch(base+'/api/file/'+pdf.hash+'/ejemplo.pdf',{headers:{cookie,Range:'bytes=0-3'}})
 assert.equal(range.status,206);assert.equal(await range.text(),'%PDF')
 const files=fs.readdirSync('dist/material').filter(x=>/\.(png|pdf|jpg)$/.test(x))
 for(const f of files){let r=await fetch(base+'/material/'+encodeURIComponent(f),{headers:{cookie}});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fs.readFileSync('dist/material/'+f))}
 console.log(files.length,'archivos originales verificados')
 await stop();await start()
 assert.equal((await api('local')).type,'off')
 assert.equal(await (await fetch(base+'/api/file/'+stored.hash+'/Apuntes.txt',{headers:{cookie}})).text(),'Apuntes privados')
 assert.equal((await fetch(base+'/api/file/'+stored.hash+'/Apuntes.txt')).status,401)
 console.log('Subida privada conservada al reiniciar OK')
 assert.equal((await api('sync',{items:[{...items[2],value:'"Conflicto"'}],writer:crypto.randomUUID()})).conflicts[0],'notes')
 assert.equal((await api('sync')).rows.find(row=>row.name==='notes').value,'"Guardar"')
 assert.equal((await api('log')).rows.length,4)
 assert.equal((await api('sync')).rows.length,5)
 const session=await api('local',{action:'desktop'})
 assert.equal(session.ok,user.ok)
 console.log('Reinicio, perfil, anotaciones, registro y selección del tutor OK. ChatGPT',session.ok)
 const firstCookie=cookie
 cookie=''
 const second={...person,email:'segunda@example.invalid',name:'Otra estudiante'}
 await api('session',{action:'register',...second})
 const html=await (await fetch(base,{headers:{cookie}})).text()
 const secondId=html.match(/data-account="([0-9a-f]{32})"/)[1]
 await api('sync',{writer,items},401)
 await api('session',{action:'logout'},401)
 await api('session',{action:'password',...second,nextPassword:crypto.randomUUID()},401)
 scope=secondId
 assert.deepEqual((await api('files')).files,[])
 assert.deepEqual((await api('sync')).rows.map(row=>row.name),['profile'])
 assert.equal((await api('log')).rows.length,0)
 await api('result?id='+cancelled,null,404)
 for(const route of ['/api/file/'+stored.hash+'/Apuntes.txt','/material/'+files[0]])assert.equal((await fetch(base+route,{headers:{cookie}})).status,404)
 await api('local',{action:'desktop'},403)
 await api('local',{action:'linked'},403)
 await api('submit',{key:crypto.randomUUID(),id:1,query:'prueba',action:'Pista'},503)
 await api('sync',{writer,items:[{...items[2],value:'"Solo segunda"'},{...items[1],value:'[]'}]})
 const otherFile=await fetch(base+'/api/upload?name=Otra.txt&subject=ARCO',{method:'POST',headers:{cookie,'X-EDA-Account':scope,Origin:base,'X-EDA':'1','Content-Type':'application/octet-stream'},body:'Texto segunda'})
 assert.equal(otherFile.status,200)
 const otherHash=(await otherFile.json()).hash
 const packetId=crypto.randomUUID()
 await api('packet',{id:packetId,label:'personal',task:0,image:'data:image/png;base64,'+fs.readFileSync('pruebas/hoja.png','base64'),prompt:'Corrección'})
 await stop();await start()
 assert.equal((await api('lastpacket')).id,packetId)
 assert.equal((await api('sync')).rows.find(row=>row.name==='notes').value,'"Solo segunda"')
 assert.deepEqual((await api('files')).files.map(f=>f.hash),[otherHash])
 assert.equal((await api('files')).files[0].path,'ARCO/Otra.txt')
 await api('session',{action:'logout'})
 await api('sync',null,401)
 cookie=firstCookie;scope='principal'
 assert.deepEqual(await api('lastpacket'),{})
 assert.equal((await api('sync')).rows.find(row=>row.name==='notes').value,'"Guardar"')
 assert.equal((await api('sync')).rows.find(row=>row.name==='ink.1-a').value,items[1].value)
 assert.equal((await api('log')).rows.length,4)
 assert.equal((await fetch(base+'/api/file/'+otherHash+'/Otra.txt',{headers:{cookie}})).status,404)
 console.log('Dos cuentas, cambio de pestaña, archivos, registro, trazos, PNG y tutor aislados OK')
 if(process.argv.includes('--ia')){
  assert(session.ok)
  const image='data:image/png;base64,'+fs.readFileSync('pruebas/hoja.png','base64')
  const inflight=crypto.randomUUID()
  await api('submit',{key:inflight,audio:'read',text:'Prueba de cancelación de voz. '.repeat(45)})
  let active
  for(let n=0;n<40;n++){
   active=await api('result?id='+inflight)
   if(active.status==='running')break
   await sleep(20)
  }
  assert.equal(active.status,'running')
  assert.equal((await api('cancel',{id:inflight})).ok,true)
  await sleep(200)
  assert.equal((await api('result?id='+inflight)).status,'cancelled')
  console.log('Cancelación de trabajo de voz en ejecución OK')
  const answer=await job({id:0,action:'Pista',query:'Prueba técnica. Indica en una frase qué operación o estructura se evalúa en el recorte, sin resolver el ejercicio.',image})
  console.log('IA',answer.slice(0,180))
  const audio=await job({audio:'read',text:'¿Qué elemento sale primero de la cola?'})
  assert(audio.startsWith('data:audio/'));console.log('Voz OK',audio.length)
 }
}finally{
 await stop()
 const temp=path.resolve(os.tmpdir())
 if(path.dirname(path.resolve(data))===temp&&/^eda-test-[a-zA-Z0-9]{6}$/.test(path.basename(data))){
  fs.rmSync(data,{recursive:true,force:true,maxRetries:4})
 }
}

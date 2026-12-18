import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const base='http://127.0.0.1:18429',data=fs.mkdtempSync(path.join(os.tmpdir(),'eda-test-'))
let proc
async function start(){
 proc=spawn(process.execPath,['iniciar.mjs','--prueba'],{env:{...process.env,EDA_TEST_DIR:data},windowsHide:true,stdio:['ignore','pipe','inherit']})
 const out=await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('No arrancó el servidor aislado')})])
 assert.equal(out[0].toString().trim(),base)
}
async function stop(){if(proc&&proc.exitCode===null&&proc.signalCode===null){proc.kill();await once(proc,'exit')}}
async function api(url,body,code=200){
 const r=await fetch(base+'/api/'+url,body?{method:'POST',headers:{Origin:base,'X-EDA':'1','Content-Type':'application/json'},body:JSON.stringify(body)}:{})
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
 assert((await (await fetch(base)).text()).includes('Mi perfil'))
 const user=await api('local');assert.equal(user.app,'eda-independiente')
 assert.equal((await fetch(base+'/api/local',{method:'POST',body:'{}'})).status,403)
 await api('claim',{},403)
 await api('local',{action:'off'})
 assert.equal((await api('sync')).online,false)
 const writer=crypto.randomUUID()
 const items=Object.entries({profile:{name:'Prueba',created:Date.now()},'ink.1-a':[{w:4,p:[1,2,3]}],notes:'Guardar','answers.31':'Primer paso'}).map(([key,v])=>({key,rev:0,value:JSON.stringify(v)}))
 assert.equal((await api('sync',{writer,items})).rows.length,4)
 const fg=await api('files');console.log('Biblioteca',fg.files.length)
 assert(fg.files.length>0)
 const pdf=fg.files.find(f=>f.path.endsWith('.pdf'))
 const range=await fetch(base+'/api/file/'+pdf.hash+'/ejemplo.pdf',{headers:{Range:'bytes=0-3'}})
 assert.equal(range.status,206);assert.equal(await range.text(),'%PDF')
 const files=fs.readdirSync('dist/material').filter(x=>/\.(png|pdf|jpg)$/.test(x))
 for(const f of files){let r=await fetch(base+'/material/'+encodeURIComponent(f));assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fs.readFileSync('dist/material/'+f))}
 console.log(files.length,'archivos originales verificados')
 await stop();await start()
 assert.equal((await api('local')).type,'off')
 assert.equal((await api('sync',{items:[{...items[2],value:'"Conflicto"'}],writer:crypto.randomUUID()})).conflicts[0],'notes')
 assert.equal((await api('sync')).rows.find(row=>row.name==='notes').value,'"Guardar"')
 assert.equal((await api('log')).rows.length,4)
 assert.equal((await api('sync')).rows.length,4)
 const session=await api('local',{action:'desktop'})
 assert.equal(session.ok,user.ok)
 console.log('Reinicio, perfil, anotaciones, registro y selección del tutor OK. ChatGPT',session.ok)
 if(process.argv.includes('--ia')){
  assert(session.ok)
  const image='data:image/png;base64,'+fs.readFileSync('pruebas/hoja.png','base64')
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

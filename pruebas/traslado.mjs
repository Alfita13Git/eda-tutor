import {JSDOM} from 'jsdom'
import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {pages} from '../cloud/generated.mjs'

// Simula únicamente las dos ventanas y su consentimiento. Envía las peticiones
// al Worker local de pruebas. Nunca utiliza credenciales ni documentos personales.
export async function testTransfer(client,other,outsider){
 const portal='https://eda-cuaderno.eda-independiente.workers.dev',pc='http://127.0.0.1:18428'
 const local=new JSDOM('<div id="status"></div>',{runScripts:'outside-only',url:pc})
 const remote=new JSDOM(await client.call('/'),{runScripts:'outside-only',url:portal,pretendToBeVisual:true})
 try{
  const read=file=>fs.readFileSync('dist/'+file,'utf8')
  const host=local.window,web=remote.window
  const run=(dom,s)=>vm.runInContext(s,dom.getInternalVMContext())
  const send=(w,source,origin,data)=>w.dispatchEvent(new w.MessageEvent('message',{source,origin,data}))
  const localRef={postMessage(data,dest){assert.equal(dest,pc);send(host,webRef,portal,data)}}
  let pack
  const webRef={focus(){},postMessage(data,dest){assert.equal(dest,portal);if(data.images)pack={format:'EDa-enunciados-v1',images:data.images};send(web,localRef,pc,data)}}
  host.open=()=>webRef
  host.confirm=web.confirm=()=>true
  host.fetch=async url=>{
   assert.match(url,/^\/material\/[a-z0-9]+\.png$/)
   return new Response(fs.readFileSync('dist'+url))
  }
  run(local,"const hosted=false,accountScope='principal',syncNow=async()=>{},offline=false,dirty=new Set(),syncing=false,accountBackup=async()=>({format:'EDa-2026-v1',data:{notes:'No sustituir','done.30':true}});")
  run(local,read('originales.js')+'\n'+read('traslado.js')+
   "\nconst hostedDummy=0;")
  function status(){return host.document.getElementById('status')}
  run(local,"offerTransfer(document.getElementById('status'))")
  host.document.querySelector('button').click()
  web.opener=localRef
  web.HTMLElement.prototype.scrollIntoView=()=>{}
  web.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  web.HTMLDialogElement.prototype.close=function(){this.open=false}
  web.indexedDB={open(){const req={};queueMicrotask(()=>{req.result={transaction(){return {objectStore(){return {openCursor(){const q={};queueMicrotask(()=>q.onsuccess());return q},put(){}}}}}};req.onsuccess()});return req}}
  web.fetch=async (url,opt={})=>{
   const body=opt.body?JSON.parse(opt.body):undefined
   return Response.json(await client.call(url,body,200,opt.headers||{}))
  }
  for(const script of web.document.querySelectorAll('script[src]'))run(remote,pages['/'+script.getAttribute('src')][1])
  const end=Date.now()+25000
  while(!/completado|interrumpido/.test(status().textContent)&&Date.now()<end)await new Promise(r=>setTimeout(r,50))
  assert.match(status().textContent,/completado/,status().textContent+' '+web.document.getElementById('toolsBox').textContent)
  const {rows}=await other.call('/api/sync')
  const images=JSON.parse(rows.find(r=>r.name==='attachments').value)
  assert.equal(Object.keys(images).length,31)
  assert.equal(JSON.parse(rows.find(r=>r.name==='notes').value),'Repasar')
  assert.equal(JSON.parse(rows.find(r=>r.name==='done.30').value),true)
  for(const {path,hash} of Object.values(images)){
   const url='/api/file/'+hash+'/'+path
   assert.equal(await other.call(url),read('material/'+path))
   await outsider.call(url,null,404)
  }
  const originalFetch=web.fetch
  const stale='f'.repeat(64)
  web.fetch=async (url,opt={})=>{
   if(opt.method!=='HEAD')return originalFetch(url,opt)
   if(url.includes(stale))return new Response(null,{status:404})
   assert.ok(Object.values(images).some(file=>url.includes(file.hash)))
   return new Response(null,{status:200})
  }
  run(remote,"setQuestion('alternar',{hash:'f'.repeat(64),path:'alternar.png'});questionImportPanel()")
  const input=web.document.getElementById('packFile')
  Object.defineProperty(input,'files',{value:[{size:JSON.stringify(pack).length,text:async()=>JSON.stringify(pack)}]})
  await input.onchange()
  assert.match(web.document.getElementById('packNote').textContent,/Añadidos 1 · conservados 30/)
  assert.equal(run(remote,'state.attachments.alternar.hash'),images.alternar.hash)
  await input.onchange()
  assert.match(web.document.getElementById('packNote').textContent,/Añadidos 0 · conservados 31/)
  console.log('31 imágenes privadas, segundo dispositivo, aislamiento, recuperación y reimportación sin duplicar OK')
 }finally{local.window.close();remote.window.close()}
}

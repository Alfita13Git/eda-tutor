import assert from 'node:assert/strict'
import {unstable_dev} from 'wrangler'
import fs from 'node:fs'
const live=process.env.EDA_SMOKE_URL
if(live&&!/^https:\/\/eda-cuaderno\.[\w-]+\.workers\.dev$/.test(live))throw Error('Destino distinto al de EDa')
const app=live?null:await unstable_dev('cloud/index.mjs',{config:'wrangler.jsonc',local:true,persist:false,experimental:{disableExperimentalWarning:true},logLevel:'error'})
const base=live||'http://'+app.address+':'+app.port
const request=(p,opts)=>fetch(base+p,opts)
async function client(email=crypto.randomUUID()+'@example.invalid',password=crypto.randomUUID(),action='register'){
 let cookie='',scope=''
 async function call(p,body,expected=200,extra={}){
  const res=await request(p,{method:body?'POST':'GET',headers:{cookie,...(scope?{'X-EDA-Account':scope}:{}),...(body?{'X-EDA':'1',Origin:base,'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined})
  const raw=await res.text()
  assert.equal(res.status,expected,p+' '+raw.slice(0,170))
  if(res.headers.has('set-cookie')){
   const set=res.headers.get('set-cookie')
   assert.match(set,/Secure; HttpOnly; SameSite=Lax/)
   cookie=set.split(';')[0]
  }
  return res.headers.get('content-type')?.includes('json')?JSON.parse(raw):raw
 }
 await call('/api/session',{action,name:'Prueba',email,password,remember:true})
 const html=await call('/')
 assert.match(html,/data-hosted="yes"/)
 scope=html.match(/data-account="([0-9a-f]{64})"/)[1]
 return {call,email,password,scope}
}
try{
 assert.match(await (await request('/')).text(),/acceso.js/)
 const icon=await request('/apple-touch-icon.png')
 assert.equal(icon.headers.get('content-type'),'image/png')
 assert.deepEqual(Buffer.from(await icon.arrayBuffer()),fs.readFileSync('dist/apple-touch-icon.png'))
 assert.equal((await request('/api/sync')).status,401)
 const a=await client(),b=await client()
 const other=await client(a.email,a.password,'login')
 if(!live){
  assert.deepEqual((await a.call('/api/session')).tutor,{available:false,linked:false})
  await a.call('/api/chatgpt',{action:'link'},403)
  await a.call('/api/chatgpt',{action:'ask'},403)
 }
 assert.equal(a.scope,other.scope);assert.notEqual(a.scope,b.scope)
 const writer=crypto.randomUUID()
 const items=Object.entries({notes:'Repasar',classNotes:{['a'.repeat(64)]:'[00:45] Recorrer'},'ink.1-a':[{w:4,p:[1,2,3]}]}).map(([key,v])=>({key,rev:0,value:JSON.stringify(v)}))
 const res=await a.call('/api/sync',{writer,items,device:'PC'})
 assert.deepEqual(res.conflicts,[])
 assert.equal(res.rows.length,4)
 assert.deepEqual((await other.call('/api/sync')).rows,res.rows)
 assert.equal((await other.call('/api/log')).rows.length,3)
 assert.equal((await b.call('/api/sync')).rows.length,1)
 await b.call('/api/sync',{writer,items},401,{'X-EDA-Account':a.scope})
 await b.call('/api/sync',{writer,items},403,{Origin:'https://example.invalid'})
 await b.call('/material/alternar.png',null,404)
 await b.call('/api/claim',{},404)
 assert.equal((await other.call('/api/sync',{items,writer:crypto.randomUUID()})).conflicts.length,3)
 if(!live){
  const name='alternar.png',data=fs.readFileSync('dist/material/'+name)
  const {hash}=await a.call('/api/original',{name,data:data.toString('base64')})
  const url='/api/file/'+hash+'/'+name
  await b.call(url,null,404)
  await a.call('/api/original',{name,data:'AAAA'},409)
  const image=await other.call(url)
  assert.equal(image,data.toString('utf8'))
  const bytes=Buffer.from([255,216,255,1,2,255,217])
  const custom=await a.call('/api/original',{name,custom:true,data:bytes.toString('base64')})
  assert.deepEqual(await other.call('/api/original?name=alternar.png'),{custom:custom.hash,original:hash})
  assert.deepEqual(await b.call('/api/original?name=alternar.png'),{original:null})
  await other.call('/api/original?name=desconocido.png',null,404)
  assert.equal(await other.call('/api/file/'+custom.hash+'/foto.jpg'),bytes.toString('utf8'))
  await b.call('/api/file/'+custom.hash+'/foto.jpg',null,404)
  console.log('Recorte disponible solo en la cuenta que lo importa OK')
 }
 const id=crypto.randomUUID()
 await a.call('/api/packet',{id,label:'Test',task:1,prompt:'Ensayo',image:'data:image/png;base64,'+fs.readFileSync('pruebas/hoja.png','base64')})
 assert.equal((await other.call('/api/lastpacket')).id,id)
 assert.deepEqual(await b.call('/api/lastpacket'),{})
 assert.equal((await other.call('/api/feedback',{id,answer:'Respuesta de prueba'})).saved,true)
 assert.equal((await a.call('/api/sync?since=4')).rows[0].name,'history.31')
 if(!live){
  await (await import('./traslado.mjs')).testTransfer(a,other,b)
  const extra={task:32,id:crypto.randomUUID(),label:'Prioridad',prompt:'Ensayo',image:'data:image/png;base64,'+fs.readFileSync('pruebas/hoja.png','base64')}
  await a.call('/api/packet',extra)
  await other.call('/api/feedback',{id:extra.id,answer:'Respuesta de práctica'})
  await a.call('/api/packet',{...extra,task:30,id:crypto.randomUUID()},400)
  assert.ok((await a.call('/api/log')).rows.some(row=>row.task==='Coste de una cola con prioridad'))
  const updates={'reinforce.53':[{id:146,day:1}],'ink.184-xn184a':[{w:4,p:[12,10,1]}],'answers.184':'Árbol'}
  const newer=await a.call('/api/sync',{writer,device:'iPad',items:Object.entries(updates).map(([key,v])=>({key,rev:0,value:JSON.stringify(v)}))})
  assert.deepEqual(newer.conflicts,[])
  const copy=await other.call('/api/sync?since='+((await a.call('/api/log')).rows[0].rev-3))
  for(const [key,value] of Object.entries(updates))assert.deepEqual(JSON.parse(copy.rows.find(row=>row.name===key).value),value)
  await a.call('/api/packet',{...extra,task:184,id:crypto.randomUUID()})
  assert.deepEqual(await b.call('/api/original?name=xn184a.png'),{original:null})
 }
 await a.call('/api/session',{action:'password',password:a.password,nextPassword:crypto.randomUUID()})
 await other.call('/api/sync',null,401)
 assert.equal((await a.call('/api/session')).signedIn,true)
 await a.call('/api/session',{action:'logout'})
 await a.call('/api/log',null,401)
 await b.call('/api/session',{action:'logout'})
 console.log('OK',base,'· registro, contraseña, dos dispositivos, dos cuentas, revisión simultánea, historial, PNG manual y rutas privadas')
}finally{await app?.stop()}

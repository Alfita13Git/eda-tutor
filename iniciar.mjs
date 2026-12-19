import {createAccess} from './acceso.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import http from 'node:http'
import {fileURLToPath} from 'node:url'
import {spawn,execFile,execFileSync} from 'node:child_process'
import {promisify} from 'node:util'
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomUUID} from 'node:crypto'
import {pipeline} from 'node:stream/promises'
import {createInterface} from 'node:readline'
import {Readable} from 'node:stream'
const dir=path.dirname(fileURLToPath(import.meta.url))
process.chdir(dir)
const exec=promisify(execFile),win=process.platform==='win32'
const ownerHome=process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share')
const test=process.argv.includes('--prueba')
const data=test?process.env.EDA_TEST_DIR:path.join(ownerHome,'EDaIndependiente')
if(!data||!path.isAbsolute(data))throw Error('Falta la carpeta de datos')
const host=test?'127.0.0.1:18429':'127.0.0.1:18428',origin='http://'+host
fs.mkdirSync(data,{recursive:true,mode:0o700})
execFileSync(process.execPath,['build.mjs'],{windowsHide:true})
const worker=(await import('./dist/server/index.js')).default
const sources=new Map()
for(const name of fs.readdirSync('dist/material')){
 let p=path.join('dist/material',name)
 if(fs.statSync(p).isFile())sources.set('sources/'+createHash('sha256').update(fs.readFileSync(p)).digest('hex'),p)
}

// El servidor elige la carpeta exclusivamente a partir de la sesión verificada.
const notebooks=new Map()
let loginOwner=null
const mainDirectory=data
function openNotebook(account){
 const principal=account.id==='principal'
 if(!principal&&!/^[a-f0-9]{32}$/.test(account.id))throw Error('Cuenta desconocida')
 const data=principal?mainDirectory:path.join(mainDirectory,'cuentas',account.id)
 fs.mkdirSync(data,{recursive:true,mode:0o700})
const db=new DatabaseSync(path.join(data,'cuaderno.sqlite'))
db.exec('PRAGMA journal_mode=WAL;PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS applied(name TEXT PRIMARY KEY);CREATE TABLE IF NOT EXISTS local_settings(name TEXT PRIMARY KEY,value TEXT NOT NULL);')
function tx(fn){db.exec('BEGIN IMMEDIATE');try{let result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())if(!db.prepare('SELECT name FROM applied WHERE name=?').get(f)){
 tx(()=>{db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.prepare('INSERT INTO applied VALUES(?)').run(f)})
}
// El traspaso recupera únicamente los dos campos observados en el plan inicial.
if(principal&&!test&&!db.prepare('SELECT 1 FROM study_records LIMIT 1').get()&&fs.existsSync('../Continuidad/ESTADO-EDa.json')){
 const prev=JSON.parse(fs.readFileSync('../Continuidad/ESTADO-EDa.json','utf8')).progreso_observado
 if(prev?.['done.30']===true&&prev['daysDone.30']===20261218)tx(()=>{
  const insert=db.prepare("INSERT INTO study_records VALUES(?,?,?,'traspaso')")
  insert.run('done.30','true',1);insert.run('daysDone.30','20261218',2)
 })
}
if(!principal){
 db.prepare("INSERT OR IGNORE INTO study_records(name,value,rev,writer) VALUES('profile',?,(SELECT COALESCE(MAX(rev),0)+1 FROM study_records),'registro')").run(JSON.stringify({name:account.name,created:Date.now()}))
}
const DB={prepare(sql){
 const stmt=db.prepare(sql)
 return {a:[],bind(...a){this.a=a;return this},first(){return stmt.get(...this.a)},all(){return {results:stmt.all(...this.a)}},run(){return {meta:stmt.run(...this.a)}}}
},batch(items){return tx(()=>items.map(x=>x.run()))}}
const pkt=k=>{if(!/^packet\/[0-9a-f-]{36}$/.test(k))throw Error('Referencia');return path.join(data,k.slice(7)+'.png')}
const env={DB,BUCKET:{
 async put(k,v){fs.writeFileSync(pkt(k),v,{mode:0o600});return {size:v.byteLength}},
 async get(k){
  const filename=sources.get(k)||pkt(k)
  if(!fs.existsSync(filename))return null
  const body=fs.readFileSync(filename)
  return {body,size:body.length,arrayBuffer:async()=>body.buffer.slice(body.byteOffset,body.byteOffset+body.byteLength)}
 }
}}
const py=win?'python.exe':'python3',cli=win?'codex.exe':'codex'
const baseEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!(/^(OPENAI_|AZURE_OPENAI_|CODEX_API_|CODEX_ACCESS_TOKEN)/i.test(k))))
function cliEnv(type){
 const vars={...baseEnv,EDA_DATA:data,EDA_PRIVATE_MATERIALS:principal?'1':'0'}
 if(type==='linked'||!principal){vars.CODEX_HOME=path.join(data,'cuenta-tutor');vars.EDA_LINKED='1'}
 return vars
}
function mode(){return db.prepare("SELECT value FROM local_settings WHERE name='mode'").get()?.value||(principal?'desktop':'off')}
function setMode(m){
 if(!['desktop','linked','off'].includes(m))throw Error('Modo')
 db.prepare("INSERT OR REPLACE INTO local_settings VALUES('mode',?)").run(m)
 cached=null
 if(helper&&!jobRunning){helper.stdin.end();helper=null}
}
let activeJob=null
let cached=null,login=null,lastLogin='',jobRunning=false,helper=null,helperType,reply
async function status(fresh=false){
 const type=mode()
 if(!fresh&&cached&&cached.type===type&&Date.now()-cached.when<12000)return cached
 let ok=false,installed=true
 if(type!=='off')try{
  const args=await exec(cli,[...(type==='linked'?['-c','cli_auth_credentials_store="file"']:[]),'login','status'],{env:cliEnv(type),windowsHide:true,timeout:10000})
  ok=/logged in using chatgpt/i.test(args.stdout+args.stderr)
 }catch(e){if(e.code==='ENOENT')installed=false}
 return cached={type,ok,installed,when:Date.now(),waiting:!!login,message:lastLogin}
}
function startLogin(){
 if(login||jobRunning||loginOwner)return false
 loginOwner=account.id
 fs.mkdirSync(cliEnv('linked').CODEX_HOME,{recursive:true,mode:0o700})
 lastLogin='Completa el inicio de sesión oficial de ChatGPT en el navegador.'
 const p=login=spawn(cli,['-c','cli_auth_credentials_store="file"','login'],{env:cliEnv('linked'),stdio:'ignore',windowsHide:true,timeout:240000})
 cached=null
 p.once('error',()=>{lastLogin='No se encontró Codex CLI en este PC.';login=null;loginOwner=null;cached=null})
 p.once('exit',async code=>{
  if(login!==p)return
  login=null;loginOwner=null;cached=null
  if(code===0){db.prepare("INSERT OR REPLACE INTO local_settings VALUES('hasLinked','1')").run();setMode('linked');lastLogin='Cuenta del tutor vinculada.'}
  else lastLogin='No se completó el inicio de sesión. Se conserva la selección anterior.'
 })
 return true
}
function askPython(payload){
 return new Promise((resolve,reject)=>{
  const t=mode()
  if(!helper||helperType!==t){
   helper?.stdin.end()
   const p=helper=spawn(py,['-u','-X','utf8','tutor.py','serve'],{env:cliEnv(t),windowsHide:true,detached:!win,stdio:['pipe','pipe','ignore']})
   helperType=t
   createInterface({input:p.stdout}).on('line',line=>{if(helper!==p||!reply)return;try{const v=JSON.parse(line);if(v.answer)reply(v)}catch{}})
   const fail=()=>{if(helper===p){helper=null;reply?.({failed:true,answer:'No se pudo iniciar el tutor. Revisa Python y Codex CLI.'})}}
   p.once('error',fail);p.once('exit',fail);p.stdin.on('error',fail)
  }
  const clock=setTimeout(()=>{helper?.kill();helper=null;reply=null;reject(Error('Tiempo agotado'))},175000)
  reply=x=>{clearTimeout(clock);reply=null;resolve(x)}
  helper.stdin.write(payload+'\n')
 })
}
const internal=(p,body)=>worker.fetch(new Request(origin+'/api/'+p,{method:'POST',headers:{'X-EDA':'1'},body:JSON.stringify(body)}),env)
async function heartbeat(){
 const s=await status()
 if(mode()!==s.type)return heartbeat()
 db.prepare('INSERT OR REPLACE INTO tutor_health(id,updated) VALUES(1,?)').run(s.ok?Date.now():0)
 return s
}
async function run(){
 if(jobRunning||login)return
 jobRunning=true
 try{
  if(!(await heartbeat()).ok)return
  const work=await (await internal('claim',{})).json()
  if(!work.id)return
  if(db.prepare('SELECT status FROM tutor_jobs WHERE id=?').get(work.id)?.status!=='running')return
  activeJob=work.id
  let result
  try{result=await askPython(work.payload)}catch{result={failed:true,answer:'El tutor tardó demasiado. Tu trabajo se conserva.'}}
  await internal('answer',{id:work.id,...result})
 }finally{activeJob=null;jobRunning=false}
}
const uploads=path.join(data,'archivos')
fs.mkdirSync(uploads,{recursive:true,mode:0o700})
db.exec('CREATE TABLE IF NOT EXISTS uploaded (hash TEXT PRIMARY KEY, path TEXT, size INTEGER, modified INTEGER, updated INTEGER)')
async function upload(req,url,send){
 const name=url.searchParams.get('name')?.trim()
 const size=Number(req.headers['content-length'])
 const ext=path.extname(name||'').toLowerCase()
 if(!name||name.length>220||/[\\/\x00-\x1f]/.test(name)||!['.pdf','.mp4','.webm','.mov','.png','.jpg','.jpeg','.txt','.java','.md','.srt','.mp3','.m4a','.wav'].includes(ext))return send({error:'Tipo de archivo no admitido.'},400)
 if(!Number.isSafeInteger(size)||size<=0||size>1073741824)return send({error:'Elige un archivo de hasta 1 GB.'},413)
  const subject=url.searchParams.get('subject')||'Subidos'
  if(!/^[\p{L}\p{N} ._()-]{1,60}$/u.test(subject))return send({error:'Revisa la asignatura.'},400)
 const file=path.join(uploads,randomUUID()+'.part')
 const signature=createHash('sha256')
 try{
  req.on('data',chunk=>signature.update(chunk))
  await pipeline(req,fs.createWriteStream(file,{flags:'wx',mode:0o600}))
  if(fs.statSync(file).size!==size)return send({error:'Subida incompleta.'},400)
  const hash=signature.update(ext).digest('hex')
  const target=path.join(uploads,hash+ext)
  if(!fs.existsSync(target))fs.renameSync(file,target)
  db.prepare('INSERT OR REPLACE INTO uploaded VALUES(?,?,?,?,?)').run(hash,subject+'/'+name,size,Date.now(),Date.now())
  lastIndex=0
  return send({hash})
 }finally{fs.rmSync(file,{force:true})}
}
const catalog=new Map()
let lastIndex=0,refresh=null
async function library(){
 if(lastIndex&&Date.now()-lastIndex<50000)return
 if(refresh)return refresh
 refresh=(async()=>{
  let entries=[]
  if(principal)try{
   const r=await exec(py,['-X','utf8','tutor.py','list'],{env:cliEnv('off'),windowsHide:true,timeout:20000,maxBuffer:5000000})
   entries=JSON.parse(r.stdout)
  }catch{}
  const root=path.resolve(dir,'../..')
  catalog.clear()
  for(let f of entries){
   let p=path.resolve(root,f.path)
   if(p.startsWith(root+path.sep))catalog.set(f.hash,{...f,abs:p})
  }
  if(principal)for(const [key,p] of sources){
   if(!p.endsWith('.pdf'))continue
   const hash=key.slice(8),stat=fs.statSync(p)
   catalog.set(hash,{hash,path:'Originales del plan/'+path.basename(p),abs:path.resolve(p),size:stat.size,modified:stat.mtimeMs,updated:stat.mtimeMs})
  }
  for(const entry of db.prepare('SELECT * FROM uploaded').all()){
   const ext=path.extname(entry.path).toLowerCase()
   catalog.set(entry.hash,{...entry,abs:path.join(uploads,entry.hash+ext)})
  }
  lastIndex=Date.now()
 })()
 try{await refresh}finally{refresh=null}
}
const mime={'.pdf':'application/pdf','.mp4':'video/mp4','.mov':'video/quicktime','.webm':'video/webm','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4','.zip':'application/zip'}
function sendFile(x,req,res){
 if(!x||!fs.existsSync(x.abs))return res.writeHead(404).end()
 const size=fs.statSync(x.abs).size
 let start=0,end=size-1
 const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
 if(range){start=+range[1];if(range[2])end=Math.min(end,+range[2])}
 if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+size}).end()
 res.writeHead(range?206:200,{'Content-Type':mime[path.extname(x.abs).toLowerCase()]||'text/plain; charset=utf-8','Content-Length':end-start+1,'Accept-Ranges':'bytes',...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})})
 if(req.method==='HEAD')return res.end()
 const stream=fs.createReadStream(x.abs,{start,end});stream.on('error',()=>res.destroy());res.once('close',()=>stream.destroy());stream.pipe(res)
}
async function cancelJob(id){
 if(!/^[a-f0-9-]{36}$/.test(id))return false
 db.prepare("INSERT INTO tutor_jobs(id,created,status) VALUES(?,?,'cancelled') ON CONFLICT(id) DO UPDATE SET status='cancelled',payload=NULL,answer=NULL WHERE status IN ('waiting','running')").run(id,Date.now())
 if(activeJob===id&&helper&&reply){
  const child=helper
  const finish=reply
  helper=null
  try{
   if(win)await exec('taskkill.exe',['/pid',String(child.pid),'/t','/f'],{windowsHide:true,timeout:5000})
   else process.kill(-child.pid,'SIGTERM')
  }catch{child.kill()}
  finish({failed:true,answer:'Consulta cancelada.'})
 }
 return true
}

 async function serve(req,res,send,u,p,post,body){
  if(p.startsWith('/material/')&&!principal)return send({},404)
  if(p==='/'||p==='/index.html'){
   const page=fs.readFileSync('dist/index.html','utf8').replace('<html lang="es">','<html lang="es" data-account="'+account.id+'">')
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
   return res.end(page)
  }
  if(p==='/api/upload'&&post)return await upload(req,u,send)
  if(p==='/api/cancel'&&post){
   const ok=await cancelJob(JSON.parse(body).id)
   return send({ok},ok?200:400)
  }
  if(p==='/api/local'){
   if(post){
    const op=JSON.parse(body).action
    if(jobRunning||login||db.prepare("SELECT 1 FROM tutor_jobs WHERE status='waiting' AND created>? LIMIT 1").get(Date.now()-210000))return send({error:'Espera a que termine la operación en curso.'},409)
    if(op==='linked'&&!db.prepare("SELECT 1 FROM local_settings WHERE name='hasLinked'").get())return send({error:'Vincula tu cuenta primero.'},403)
    if(op==='desktop'&&!principal)return send({error:'Utiliza una cuenta propia del tutor.'},403)
    if(op==='login'){
     if(!startLogin())return send({error:'Hay otra vinculación en curso.'},409)
    }
    else if(['desktop','off','linked'].includes(op)){lastLogin='';setMode(op)}
    else return send({},400)
   }
   const s=await status(post);await heartbeat();return send({...s,principal,hasLinked:!!db.prepare("SELECT 1 FROM local_settings WHERE name='hasLinked'").get(),app:'eda-independiente'})
  }
  if(p==='/api/files'||p.startsWith('/api/file/')){
   await library()
   if(p==='/api/files')return send({files:[...catalog.values()].map(({abs,...x})=>x)})
   return sendFile(catalog.get(p.split('/')[3]),req,res)
  }
  if(p==='/api/submit'&&login)return send({error:'Termina primero el cambio de cuenta.'},409)
  if(p==='/api/sync'||p==='/api/submit')await heartbeat()
  const result=await worker.fetch(new Request(u,{method:req.method,headers:req.headers,body}),env)
  const headers=Object.fromEntries(result.headers)
  if(p.startsWith('/material/')||p.endsWith('.html')||p==='/')headers['cache-control']='private, no-store'
  res.writeHead(result.status,headers)
  if(result.body)Readable.fromWeb(result.body).pipe(res);else res.end()
  if(p==='/api/submit'&&result.ok)setImmediate(()=>run().catch(()=>{}))

 }
 const poll=setInterval(()=>{if(!jobRunning&&db.prepare("SELECT 1 FROM tutor_jobs WHERE status='waiting' AND created>? LIMIT 1").get(Date.now()-210000))run().catch(()=>{})},1600)
 function close(){
  clearInterval(poll)
  helper?.kill()
  login?.kill()
  db.close()
 }
 return {serve,close,db}
}
const principalBook=openNotebook({id:'principal'})
notebooks.set('principal',principalBook)
const access=createAccess(principalBook.db)
const app=http.createServer(async(req,res)=>{
 const send=(b,n=200)=>{res.writeHead(n,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(b))}
 res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store')
 try{
  const post=req.method==='POST',u=new URL(req.url,origin),p=decodeURIComponent(u.pathname)
  const uploadRequest=p==='/api/upload'&&post
  const contentType=uploadRequest?'application/octet-stream':'application/json'
  if(req.headers.host!==host||u.origin!==origin||!['GET','HEAD','POST'].includes(req.method)||req.headers.origin&&req.headers.origin!==origin||post&&(req.headers.origin!==origin||req.headers['x-eda']!=='1'||!req.headers['content-type']?.startsWith(contentType)))return send({error:'Origen no permitido'},403)
  if(p!=='/'&&req.headers['sec-fetch-site']==='cross-site')return send({error:'Origen no permitido'},403)
  if(u.pathname.includes('%')&&!p.startsWith('/api/file/')&&!p.startsWith('/material/'))return send({},400)
  if(p==='/mcp'||p==='/api/claim'||p==='/api/answer'||p.startsWith('/api/chunk/')||post&&(p.startsWith('/material/')||p==='/api/files'))return send({},403)
  if(!post&&p==='/apple-touch-icon.png'){
   res.writeHead(200,{'Content-Type':'image/png'})
   return res.end(fs.readFileSync('dist/apple-touch-icon.png'))
  }
  const account=access.identify(req)
  const scope=req.headers['x-eda-account']
  if(scope&&scope!==account?.id)return send({error:'La sesión ha cambiado.'},401)
  const sessionRoute=p==='/api/session'
  if(!account&&!sessionRoute){
   if(p==='/'||p==='/index.html'||p==='/acceso.html'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    return res.end(fs.readFileSync('dist/acceso.html'))
   }
   if(!['/acceso.js','/acceso.css','/summit.svg'].includes(p))return send({error:'Inicia sesión en tu cuaderno.'},401)
   res.writeHead(200,{'Content-Type':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'image/svg+xml'})
   return res.end(fs.readFileSync('dist'+p))
  }
  if(post&&!sessionRoute&&!scope)return send({error:'Recarga la página para continuar.'},403)
  const chunks=[]
  let len=0
  if(post&&!uploadRequest)for await(const chunk of req){
   len+=chunk.length
   if(len>(sessionRoute?4096:1500000))return send({error:'Tamaño excesivo'},413)
   chunks.push(chunk)
  }
  const body=post?Buffer.concat(chunks).toString():undefined
  if(sessionRoute)return await access.handle(req,res,body||'',send,true)
  const current=access.identify(req)
  if(current?.id!==account.id)return send({error:'La sesión ha caducado.'},401)
  if(!notebooks.has(account.id))notebooks.set(account.id,openNotebook({id:account.id,name:account.name}))
  return await notebooks.get(account.id).serve(req,res,send,u,p,post,body)
 }catch{if(!res.headersSent)send({error:'No se pudo realizar la operación local.'},500);else res.end()}
})
app.listen(Number(host.split(':')[1]),'127.0.0.1',()=>console.log(origin))
process.on('exit',()=>{
 for(const notebook of notebooks.values())notebook.close()
})

import {DurableObject} from 'cloudflare:workers'
import {chatgpt,tutorStatus} from './chatgpt.mjs'
import {fromPC,machine,pcOwner,pcStatus,studentPC,expirePC} from './tutor-pc.mjs'
import {pages,schema,study,hashes} from './generated.mjs'
import {driveRequest} from './drive.mjs'
import {googleAvailable, googleStart, googleCallback} from './google.mjs'
import {accountId, cookieParts, hex, random, sessionCookie as cookie, sha, validEmail} from './identidad.mjs'
export {GoogleIdentity} from './google.mjs'

const encoder=new TextEncoder()
const json=(body,code=200,headers={})=>Response.json(body,{status:code,headers})
const fail=(msg,code=400)=>json({error:msg},code)
const anonymous=env=>({local:false,registered:true,signedIn:false,googleAvailable:googleAvailable(env)})
const asset=(file,id)=>{
 const [type,body]=pages[file]
 if(type==='image/png')return new Response(Uint8Array.from(atob(body),c=>c.charCodeAt(0)),{headers:{'Content-Type':type}})
 return new Response(id?body.replace('<html lang="es">','<html lang="es" data-hosted="yes" data-account="'+id+'">'):body,{headers:{'Content-Type':type+'; charset=utf-8'}})
}
const loginPage=()=>asset('/acceso.html')
const publicAssets=['/apple-touch-icon.png','/acceso.js','/acceso.css','/summit.svg']
const methods=['GET','POST','HEAD']
async function route(req,env){
 const url=new URL(req.url),p=url.pathname,post=req.method==='POST',session=p==='/api/session'
 if(!methods.includes(req.method))return fail('Método no permitido.',405)
 if(p==='/api/pc-relay')return fromPC(req,env)
 if(post&&(req.headers.get('Origin')!==url.origin||req.headers.get('X-EDA')!=='1'))return fail('Origen incorrecto.',403)
 if(post){
  const chunk=/^\/api\/drive\/[a-f0-9-]{36}$/.test(p)
  if(req.headers.get('Content-Type')?.split(';')[0]!== (chunk?'application/octet-stream':'application/json'))return fail('Tipo incorrecto.',415)
  const size=Number(req.headers.get('Content-Length'))
  if(!size||size>(session?4096:chunk?8388608:1500000))return fail('Revisa el tamaño.',413)
 }
 if(publicAssets.includes(p)&&!post)return asset(p)
 if(req.method==='GET'&&p==='/oauth/google'&&url.searchParams.get('state')?.startsWith('login.'))return googleCallback(req,env)
 const auth=cookieParts(req)
 let id=auth?.[1]
 if(post&&session){
  const body=await req.clone().json()
  if(['login','register','google','google-link'].includes(body.action)){
   if(!(await env.LOGIN_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'local'})).success)return fail('Espera un minuto y vuelve a intentarlo.',429)
  }
  if(body.action==='google'){
   if(!googleAvailable(env))return fail('Google no está disponible para el acceso.',503)
   return googleStart(req,env,{remember:body.remember===true,link:null})
  }
  if(['login','register'].includes(body.action)){
   const email=String(body.email||'').trim().toLowerCase()
   if(!validEmail(email))return fail('Revisa el correo.')
   id=await accountId(email)
  }
 }
 if(!id){
  if(p==='/'||p==='/index.html')return loginPage()
  if(session&&!post)return json(anonymous(env))
  return fail('Inicia sesión.',401)
 }
 if(!post&&p!=='/'&&p!=='/index.html'&&Object.hasOwn(pages,p))return asset(p)
 return env.BOOKS.get(env.BOOKS.idFromName(id)).fetch(req)
}
export default {async fetch(req,env){
 let response
 try{response=await route(req,env)}catch{response=fail('No se pudo completar la petición. Reintenta.',500)}
 const out=new Response(response.body,response)
 out.headers.set('Cache-Control','private, no-store')
 out.headers.set('X-Frame-Options','DENY')
 out.headers.set('X-Content-Type-Options','nosniff')
 if(!out.headers.has('Referrer-Policy'))out.headers.set('Referrer-Policy','strict-origin-when-cross-origin')
 out.headers.set('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob: data: https:; frame-src https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com; script-src 'self' https://www.youtube.com https://s.ytimg.com; connect-src 'self'")
 return out
}}

async function derive(password,salt){
 // Workers WebCrypto caps a single PBKDF2 invocation at 100k iterations.
 let bytes=encoder.encode(password)
 for(let round=0;round<6;round++){
  const key=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveBits'])
  bytes=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:encoder.encode(salt+':'+round)},key,256)
 }
 return hex(bytes)
}
export class Notebook extends DurableObject {
 constructor(ctx,env){
  super(ctx,env)
  const sql=ctx.storage.sql
  sql.exec(schema)
  sql.exec('CREATE TABLE IF NOT EXISTS questions(name TEXT PRIMARY KEY,hash TEXT NOT NULL,image BLOB NOT NULL); CREATE INDEX IF NOT EXISTS questions_hash ON questions(hash)')
  this.kv=ctx.storage.kv
  this.tutorRequest={}
  this.DB={prepare(query){
   let values=[]
   return {
    bind(...args){values=args;return this},
    first(){return sql.exec(query,...values).toArray()[0]},
    all(){return {results:sql.exec(query,...values).toArray()}},
    run(){sql.exec(query,...values);return {meta:{changes:sql.exec('SELECT changes() AS n').one().n}}}
   }
  },batch:items=>ctx.storage.transactionSync(()=>items.map(item=>item.run()))}
 }
 relay(body){return machine(this.ctx.storage,this.env,body)}
 async alarm(){await expirePC(this.ctx.storage)}
 async fetch(req){
  const url=new URL(req.url),p=url.pathname,post=req.method==='POST'
  const auth=cookieParts(req),kv=this.kv,scope=req.headers.get('X-EDA-Account')
  const sid=auth?await sha(auth[2]):null
  const account=kv.get('account')
  const signed=account&&auth?.[1]===account.id&&account.sessions[sid]>Date.now()
  if(p==='/api/session'&&post){
   const b=await req.json()
   if(['login','register'].includes(b.action))return this.credentials(b)
   if(!signed||scope!==account.id)return fail('Sesión caducada.',401)
   if(b.action==='logout'){
    delete account.sessions[sid];kv.put('account',account)
    return json({ok:true},200,{'Set-Cookie':cookie('',0)})
   }
   if(b.action==='password')return this.credentials(b,account,sid)
   if(b.action==='google-link'){
    if(!googleAvailable(this.env))return fail('Google no está disponible para el acceso.',503)
    if(account.googleSub)return fail('Esta cuenta de EDa ya tiene un acceso de Google.',409)
    return googleStart(req,this.env,{remember:false,link:{id:account.id,sid}})
   }
   return fail('Operación no disponible.')
  }
  if(p==='/'||p==='/index.html')return signed?asset('/index.html',account.id):loginPage()
  if(p==='/api/session'&&!scope&&!signed)return json(anonymous(this.env))
  if(!signed||scope&&scope!==account.id||post&&!scope)return fail('Vuelve a iniciar sesión.',401)
  const withPC=pcOwner(account,this.env)
  if(p==='/api/session')return json({local:false,registered:true,signedIn:true,email:account.email,drive:!!kv.get('google'),driveLink:kv.get('google')?.link,configured:googleAvailable(this.env),googleAvailable:googleAvailable(this.env),googleLinked:!!account.googleSub,hasPassword:!!account.hash,tutor:tutorStatus(this.env,kv),pcTutor:withPC?pcStatus(this.ctx.storage):undefined})
  if(withPC&&['/api/tutor-pc','/api/submit','/api/result','/api/cancel'].includes(p))return studentPC(req,this.ctx.storage)
  if(p==='/api/chatgpt'||p==='/oauth/chatgpt')return chatgpt(req,this.env,kv,sid,this.tutorRequest)
  if(p==='/api/original'&&!post){
   const name=url.searchParams.get('name')
   if(!Object.hasOwn(hashes,name))return fail('Hoja desconocida.',404)
   const custom=this.ctx.storage.sql.exec('SELECT hash FROM questions WHERE name=?',name).toArray()[0]
   const hash=hashes[name]
   const local=kv.get('original:'+hash)
   const supplied=!local&&await this.privateSheet(account,hash,true)
   return json({custom:custom?.hash,original:local||supplied?hash:null})
  }
  if(p==='/api/original'&&post){
   const {name,data,custom}=await req.json()
   if(typeof name!=='string'||!Object.hasOwn(hashes,name)||typeof data!=='string'||data.length>(custom?1000000:550000))return fail('Recorte incorrecto.')
   const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
   if(custom){
    if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail('Selecciona una imagen válida.')
    const hash=hex(await crypto.subtle.digest('SHA-256',bytes))
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO questions VALUES(?,?,?)',name,hash,bytes.buffer)
    return json({hash})
   }
   const hash=hex(await crypto.subtle.digest('SHA-256',bytes))
   if(hashes[name]!==hash)return fail('El recorte no coincide con la fuente.',409)
   kv.put('original:'+hash,bytes.buffer)
   return json({hash})
  }
  if(p.startsWith('/api/file/')&&!post){
   const hash=p.split('/')[3]
   if(!/^[a-f0-9]{64}$/.test(hash))return fail('Identificador incorrecto.')
   const custom=this.ctx.storage.sql.exec('SELECT image FROM questions WHERE hash=? LIMIT 1',hash).toArray()[0]
   if(custom)return new Response(custom.image,{headers:{'Content-Type':'image/jpeg'}})
   if(Object.values(hashes).includes(hash)){
    const bytes=kv.get('original:'+hash)||await this.privateSheet(account,hash,false)
    if(!bytes)return fail('No se ha importado esta hoja.',404)
    return new Response(bytes,{headers:{'Content-Type':'image/png'}})
   }
  }
  if(p.startsWith('/api/file/')&&!kv.get('google'))return fail('Archivo desconocido.',404)
  if(p==='/api/files'||p.startsWith('/api/file/')||p==='/api/drive'||p.startsWith('/api/drive/')||p==='/oauth/google')return driveRequest(req,this.env,kv,sid)
  if(!['/api/sync','/api/log','/api/packet','/api/feedback','/api/lastpacket'].includes(p))return fail('Ruta no disponible.',404)
  // El PNG de la consulta manual ya está en el navegador. Solo persistimos
  // el intento y la respuesta. Los trazos originales viajan por /api/sync.
  return study(req,{DB:this.DB,BUCKET:{put:async()=>{}},pcOnline:withPC&&pcStatus(this.ctx.storage).online})
 }
 async credentials(b,old,sid){
  const kv=this.kv,account=kv.get('account'),now=Date.now()
  const register=b.action==='register',change=!!old
  const strong=v=>typeof v==='string'&&v.length>=10&&v.length<=256
  const nickname=String(b.name||'').trim()
  if(!strong(b.password)||change&&!strong(b.nextPassword)||register&&(!nickname||nickname.length>44))return fail('Revisa el nombre y la contraseña (10 a 256 caracteres).')
  if(account&&register)return fail('Cuenta ya registrada.',409)
  const errors=(kv.get('errors')||[]).filter(t=>t>now-60000)
  if(errors.length>=8)return fail('Espera un minuto para volver a entrar.',429)
  if(!register&&!account?.hash)return fail('Revisa el correo o usa el acceso con Google.',401)
  if(!register){
   kv.put('errors',[...errors,now])
   const result=await derive(b.password,account.salt)
   if(!crypto.subtle.timingSafeEqual(encoder.encode(result),encoder.encode(account.hash)))return fail('Revisa el correo o la contraseña.',401)
  }
  const email=change?account.email:b.email.trim().toLowerCase(),id=await accountId(email)
  const salt=register||change?random():account.salt
  const hash=register||change?await derive(change?b.nextPassword:b.password,salt):account.hash
  const token=random(),key=await sha(token)
  const latest=kv.get('account')
  if(latest?.salt!==account?.salt||change&&!latest?.sessions[sid])return fail('La cuenta ha cambiado. Vuelve a entrar.',409)
  const updated={...latest,email,id,salt,hash}
  if(change)updated.sessions={}
  this.saveSession(updated,key,b.remember,register?nickname:null)
  return json({ok:true},200,{'Set-Cookie':cookie(id+'.'+token,b.remember?2592000:null)})
 }

 saveSession(account,key,remember,newProfile){
  const now=Date.now()
  const live=Object.entries(account.sessions||{}).filter(([,expiry])=>expiry>now)
  const sessions=Object.fromEntries(live.slice(-11))
  sessions[key]=now+(remember?2592000:86400)*1000
  this.ctx.storage.transactionSync(()=>{
   this.kv.put('account',{...account,sessions})
   this.kv.delete('errors')
   if(newProfile)this.ctx.storage.sql.exec("INSERT INTO study_records VALUES('profile',?,1,'registro')",JSON.stringify({name:newProfile,created:now}))
  })
 }

 async privateSheet(account,hash,checkOnly){
  if(!account.googleSub||!this.env.PRIVATE_SHEETS||await accountId(account.email)!==account.id)return null
  const prefix='v1/'+account.id+'/'
  if(checkOnly){
   const index=await this.env.PRIVATE_SHEETS.get(prefix+'index',{type:'json',cacheTtl:300})
   return Array.isArray(index)&&index.includes(hash)
  }
  const bytes=await this.env.PRIVATE_SHEETS.get(prefix+hash,'arrayBuffer')
  if(!bytes||hex(await crypto.subtle.digest('SHA-256',bytes))!==hash)return null
  return bytes
 }

 hasSession(sid){
  return this.kv.get('account')?.sessions[sid] > Date.now()
 }

 async googleSession(profile, id, linkSession, remember, known){
  const account=this.kv.get('account')
  if(linkSession){
   if(!this.hasSession(linkSession))return {marker:'failed'}
   if(account.email!==profile.email)return {marker:'mismatch'}
   if(account.googleSub&&account.googleSub!==profile.sub)return {marker:'conflict'}
   this.kv.put('account',{...account,googleSub:profile.sub})
   return {marker:'linked'}
  }
  const token=random(), key=await sha(token)
  const latest=this.kv.get('account')
  if(!latest&&known)return {marker:'failed'}
  if(latest&&!latest.googleSub)return {marker:'existing'}
  if(latest&&latest.googleSub!==profile.sub)return {marker:'conflict'}
  const identity=latest||{email:profile.email,id,salt:null,hash:null,googleSub:profile.sub}
  this.saveSession(identity,key,remember,latest?null:profile.name)
  return {token:id+'.'+token,remember}
 }
}

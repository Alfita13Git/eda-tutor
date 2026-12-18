import {pages,schema,study,hashes} from './generated.mjs'
import {driveRequest} from './drive.mjs'

const encoder=new TextEncoder()
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
const sha=async data=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(data)))
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const json=(body,code=200,headers={})=>Response.json(body,{status:code,headers})
const fail=(msg,code=400)=>json({error:msg},code)
const anonymous={local:false,registered:true,signedIn:false}
const cookie=(value,ttl)=>'__Host-eda='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax'+(ttl==null?'':'; Max-Age='+ttl)
const cookieParts=req=>req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-eda=([a-f0-9]{64})\.([a-f0-9]{64})(?:;|$)/)
const asset=(file,id)=>{
 const [type,body]=pages[file]
 return new Response(id?body.replace('<html lang="es">','<html lang="es" data-hosted="yes" data-account="'+id+'">'):body,{headers:{'Content-Type':type+'; charset=utf-8'}})
}
const loginPage=()=>asset('/acceso.html')
const publicAssets=['/acceso.js','/acceso.css','/summit.svg']
const methods=['GET','POST','HEAD']
async function route(req,env){
 const url=new URL(req.url),p=url.pathname,post=req.method==='POST',session=p==='/api/session'
 if(!methods.includes(req.method))return fail('Método no permitido.',405)
 if(post&&(req.headers.get('Origin')!==url.origin||req.headers.get('X-EDA')!=='1'))return fail('Origen incorrecto.',403)
 if(post){
  const chunk=/^\/api\/drive\/[a-f0-9-]{36}$/.test(p)
  if(req.headers.get('Content-Type')?.split(';')[0]!== (chunk?'application/octet-stream':'application/json'))return fail('Tipo incorrecto.',415)
  const size=Number(req.headers.get('Content-Length'))
  if(!size||size>(session?4096:chunk?8388608:1500000))return fail('Revisa el tamaño.',413)
 }
 if(publicAssets.includes(p)&&!post)return asset(p)
 const auth=cookieParts(req)
 let id=auth?.[1]
 if(post&&session){
  const body=await req.clone().json()
  if(['login','register'].includes(body.action)){
   const email=String(body.email||'').trim().toLowerCase()
   if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail('Revisa el correo.')
   if(!(await env.LOGIN_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'local'})).success)return fail('Espera un minuto y vuelve a intentarlo.',429)
   id=await sha('eda-v1:'+email)
  }
 }
 if(!id){
  if(p==='/'||p==='/index.html')return loginPage()
  if(session&&!post)return json(anonymous)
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
 out.headers.set('Referrer-Policy','strict-origin-when-cross-origin')
 out.headers.set('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob: data:; frame-src https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com; script-src 'self' https://www.youtube.com https://s.ytimg.com; connect-src 'self'")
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
export class Notebook {
 constructor(ctx,env){
  this.ctx=ctx
  this.env=env
  const sql=ctx.storage.sql
  sql.exec(schema)
  sql.exec('CREATE TABLE IF NOT EXISTS questions(name TEXT PRIMARY KEY,hash TEXT NOT NULL,image BLOB NOT NULL); CREATE INDEX IF NOT EXISTS questions_hash ON questions(hash)')
  this.kv=ctx.storage.kv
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
   return fail('Operación no disponible.')
  }
  if(p==='/'||p==='/index.html')return signed?asset('/index.html',account.id):loginPage()
  if(p==='/api/session'&&!scope&&!signed)return json(anonymous)
  if(!signed||scope&&scope!==account.id||post&&!scope)return fail('Vuelve a iniciar sesión.',401)
  if(p==='/api/session')return json({local:false,registered:true,signedIn:true,email:account.email,drive:!!kv.get('google'),driveLink:kv.get('google')?.link,configured:!!(this.env.GOOGLE_CLIENT_ID&&this.env.GOOGLE_CLIENT_SECRET)})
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
    const bytes=kv.get('original:'+hash)
    if(!bytes)return fail('No se ha importado esta hoja.',404)
    return new Response(bytes,{headers:{'Content-Type':'image/png'}})
   }
  }
  if(p.startsWith('/api/file/')&&!kv.get('google'))return fail('Archivo desconocido.',404)
  if(p==='/api/files'||p.startsWith('/api/file/')||p==='/api/drive'||p.startsWith('/api/drive/')||p==='/oauth/google')return driveRequest(req,this.env,kv,sid)
  if(!['/api/sync','/api/log','/api/packet','/api/feedback','/api/lastpacket'].includes(p))return fail('Ruta no disponible.',404)
  // El PNG de la consulta manual ya está en el navegador. Solo persistimos
  // el intento y la respuesta. Los trazos originales viajan por /api/sync.
  return study(req,{DB:this.DB,BUCKET:{put:async()=>{}}})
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
  if(!register&&!account)return fail('Revisa el correo o la contraseña.',401)
  if(!register){
   kv.put('errors',[...errors,now])
   const result=await derive(b.password,account.salt)
   if(!crypto.subtle.timingSafeEqual(encoder.encode(result),encoder.encode(account.hash)))return fail('Revisa el correo o la contraseña.',401)
  }
  const email=change?account.email:b.email.trim().toLowerCase(),id=await sha('eda-v1:'+email)
  const salt=register||change?random():account.salt
  const hash=register||change?await derive(change?b.nextPassword:b.password,salt):account.hash
  const token=random(),key=await sha(token),ttl=b.remember?2592000:86400
  const latest=kv.get('account')
  if(latest?.salt!==account?.salt||change&&!latest?.sessions[sid])return fail('La cuenta ha cambiado. Vuelve a entrar.',409)
  const sessions=Object.fromEntries(Object.entries(change?{}:latest?.sessions||{}).filter(([,t])=>t>now).slice(-11))
  sessions[key]=now+ttl*1000
  this.ctx.storage.transactionSync(()=>{
   kv.put('account',{email,id,salt,hash,sessions})
   kv.delete('errors')
   if(register)this.ctx.storage.sql.exec("INSERT INTO study_records VALUES('profile',?,1,'registro')",JSON.stringify({name:nickname,created:now}))
  })
  return json({ok:true},200,{'Set-Cookie':cookie(id+'.'+token,b.remember?ttl:null)})
 }
}

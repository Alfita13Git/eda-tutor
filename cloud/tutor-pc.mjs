import {sha} from './identidad.mjs'
import {studyTitles} from './generated.mjs'

const fail=(error,status=400)=>Response.json({error},{status})
const job=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const ttl=300000
const fresh=45000
const nowOnline=(sql,now)=>Number(sql.exec('SELECT updated FROM tutor_health WHERE id=1').toArray()[0]?.updated||0)>now-fresh
const binding=env=>/^([0-9a-f]{64}):([0-9a-f]{64})$/.exec(env.EDA_PC||'')
export const pcOwner=(account,env)=>!!account?.googleSub&&account.id===binding(env)?.[1]
export function pcStatus(store){
 const paused=!!store.kv.get('pc-paused')
 return {online:!paused&&nowOnline(store.sql,Date.now()),paused}
}
// Solo el proceso del PC puede recoger trabajos y devolver resultados. Nunca
// acepta identificadores de usuario, rutas, comandos o credenciales de ChatGPT.
export async function fromPC(req,env){
 const cfg=binding(env),key=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('Authorization')||'')
 if(req.method!=='POST'||req.headers.has('Origin')||req.headers.has('Cookie')||!cfg||!key||await sha(key[1])!==cfg[2])return fail('Acceso denegado.',403)
 if(req.headers.get('Content-Type')!=='application/json'||!(Number(req.headers.get('Content-Length'))<=1400000))return fail('Datos no válidos.',413)
 const book=env.BOOKS.get(env.BOOKS.idFromName(cfg[1]))
 const result=await book.relay(await req.json())
 return Response.json(result)
}
function cleanup(store,now){
 store.sql.exec("DELETE FROM tutor_jobs WHERE created<=?",now-ttl)
}
export async function expirePC(store){
 cleanup(store,Date.now())
 const next=store.sql.exec('SELECT min(created) as t FROM tutor_jobs').one().t
 if(next)await store.setAlarm(next+ttl+1000)
}
export function machine(store,env,b){
 const cfg=binding(env)
 if(!cfg||!pcOwner(store.kv.get('account'),env))return {status:'verify'}
 const sql=store.sql,now=Date.now()
 if(store.kv.get('pc-paused'))return {status:'paused'}
 if(b.action==='answer'&&job.test(b.id)&&typeof b.answer==='string'&&b.answer.trim()&&b.answer.length<=(b.answer.startsWith('data:audio/mpeg;base64,')?1300000:13000)){
  const accepted=sql.exec("UPDATE tutor_jobs SET status=?,answer=?,payload=NULL WHERE id=? AND status='running' AND created>?",b.failed?'failed':'done',b.answer,b.id,now-ttl).rowsWritten
  return {status:accepted?'saved':'discarded'}
 }
 if(!['next','busy','stop'].includes(b.action))return {status:'invalid'}
 const last=sql.exec('SELECT updated FROM tutor_health WHERE id=1').toArray()[0]?.updated||0
 if(b.action==='stop'||last<now-10000)sql.exec('INSERT OR REPLACE INTO tutor_health(id,updated) VALUES(1,?)',b.action==='stop'?0:now)
 if(b.action==='stop')return {status:'stopped'}
 if(b.action==='busy')return {status:sql.exec("SELECT id FROM tutor_jobs WHERE id=? AND status='running' AND created>?",b.id,now-ttl).toArray().length?'running':'cancelled'}
 const next=sql.exec("SELECT id,payload FROM tutor_jobs WHERE status='waiting' AND created>? ORDER BY created LIMIT 1",now-ttl).toArray()[0]
 if(!next)return {status:'idle'}
 sql.exec("UPDATE tutor_jobs SET status='running',payload=NULL WHERE id=?",next.id)
 return {status:'running',id:next.id,request:JSON.parse(next.payload)}
}
function payload(b){
 if(b.audio==='read'&&typeof b.text==='string'&&b.text.length>0&&b.text.length<=1750)return {audio:'read',text:b.text}
 if(b.audio==='record'&&typeof b.clip==='string'&&b.clip.length<1250000&&/^[a-zA-Z0-9+/=]+$/.test(b.clip))return {audio:'record',clip:b.clip}
 if(b.audio||!Number.isInteger(b.id)||b.id<0||(b.id>=24&&(b.id<32||!studyTitles[b.id]))||
    !['Pista','Corregir','Explicar'].includes(b.action)||typeof b.query!=='string'||!b.query.trim()||b.query.length>16000)return null
 if(typeof b.image!=='string'||b.image.length>1200000||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(b.image))return null
 return {id:b.id,query:b.query,image:b.image,action:b.action}
}
export async function studentPC(req,store){
 const url=new URL(req.url),p=url.pathname,post=req.method==='POST',sql=store.sql
 const b=post?await req.json():{},now=Date.now()
 if(p==='/api/tutor-pc'){
  if(post){
   if(typeof b.paused!=='boolean')return fail('Acción desconocida.')
   store.kv.put('pc-paused',b.paused)
   if(b.paused){
    sql.exec('DELETE FROM tutor_health')
    sql.exec("UPDATE tutor_jobs SET status='cancelled',payload=NULL WHERE status IN ('waiting','running')")
   }
  }
  return Response.json(pcStatus(store))
 }
 if(p==='/api/result'&&!post){
  const id=url.searchParams.get('id')
  if(!job.test(id))return fail('Identificador no válido.')
  const record=sql.exec('SELECT status,answer FROM tutor_jobs WHERE id=? AND created>?',id,now-ttl).toArray()[0]
  return record?Response.json(record):fail('Consulta caducada. Tu intento sigue en el cuaderno.',404)
 }
 if(!post)return fail('Método no permitido.',405)
 if(p==='/api/cancel'&&job.test(b.id)){
  sql.exec("UPDATE tutor_jobs SET payload=NULL,answer=NULL,status='cancelled' WHERE id=?",b.id)
  return Response.json({ok:true})
 }
 if(p!=='/api/submit'||!job.test(b.key))return fail('Consulta no válida.')
 if(!pcStatus(store).online)return fail('El tutor del PC está desconectado.',503)
 const input=payload(b)
 if(!input)return fail('Actualiza el enunciado o adjunta una hoja válida.')
 cleanup(store,now)
 if(sql.exec('SELECT id FROM tutor_jobs WHERE id=?',b.key).toArray().length)return Response.json({accepted:true})
 if(sql.exec("SELECT count(*) AS n FROM tutor_jobs WHERE status IN ('waiting','running')").one().n>=3||
    sql.exec('SELECT count(*) AS n FROM tutor_jobs WHERE created>?',now-60000).one().n>=12)return fail('El tutor está ocupado. Espera un momento.',429)
 sql.exec("INSERT INTO tutor_jobs(id,created,status,payload) VALUES(?,?,'waiting',?)",b.key,now,JSON.stringify(input))
 if(await store.getAlarm()===null)await store.setAlarm(now+ttl+1000)
 return Response.json({accepted:true})
}

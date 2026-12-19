// Private one-owner Site. Dispatch authenticates the visitor or service before this Worker.
const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
const bad=(msg,status=400)=>response({error:msg},status)
const jobId=/^[a-f0-9-]{36}$/
const nameRe=/^(pomodoro|sessionTime|timings|classNotes|attachments|fireplace|fireMode|profile|notes|playlist|clock|dark|place|view|vol|pen|player|opened|autotalk|(?:done|draft|level|answers|questions|fixed|reinforce|daysDone|history|review|pending|trace|ink|backups)\.[0-9]{1,3}(?:[a-z]|-[a-z0-9]{1,10})?)$/
export default {async fetch(r,env){
 const url=new URL(r.url),p=decodeURIComponent(url.pathname),post=r.method==='POST',db=env.DB,now=Date.now()
 if(p==='/mcp'&&post){try{return await coach(r,env)}catch{return bad('Consulta no disponible',400)}}
 if(!['GET','POST','HEAD'].includes(r.method))return bad('Método no permitido',405)
 if(post && (r.headers.get('X-EDA')!=='1'||(r.headers.has('Origin')&&r.headers.get('Origin')!==url.origin)))return bad('Origen no válido',403)
 if(p==='/api/files'||p.startsWith('/api/file/')||p.startsWith('/api/chunk/')){
  try{return await libraryHTTP(r,env,p,post)}catch{return bad('Archivo no disponible. Reintenta.',500)}
 }
 if(p.startsWith('/material/')){
  const entry=assets[p.slice(10)]
  if(!entry||!Array.isArray(entry))return bad('No encontrado',404)
  const [hash,mime]=entry
  if(post){
   const raw=await r.arrayBuffer()
   if(raw.byteLength>6000000)return bad('Archivo excesivo',413)
   const sig=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('')
   if(sig!==hash)return bad('Fuente incorrecta',403)
   await env.BUCKET.put('sources/'+hash,raw)
   return response({stored:hash})
  }
  const doc=await env.BUCKET.get('sources/'+hash)
  if(!doc)return bad('Preparando el documento. Recarga en un momento.',503)
  return new Response(doc.body,{headers:{'Content-Type':mime,'Cache-Control':'private, max-age=3600','Content-Length':String(doc.size),'X-Content-Type-Options':'nosniff'}})
 }
 if(!p.startsWith('/api/')){
  const file=pages[p==='/'?'/index.html':p]
  if(!file||!Array.isArray(file))return bad('No encontrado',404)
  return new Response(file[1],{headers:{'Content-Type':file[0]+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}})
 }
 try{
 let b={}
 if(post){
  if(Number(r.headers.get('content-length'))>1500000)return bad('Divide el dibujo en varias hojas.',413)
  b=await r.json()
 }
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const health=async()=>Number((await db.prepare('SELECT updated FROM tutor_health WHERE id=1').first())?.updated||0)
 if(p==='/api/packet'&&post)return await packet(r,env,b)
 if(p==='/api/feedback'&&post)return response(await saveCoach(env,b.id,b.answer))
 if(p==='/api/lastpacket'){
  const last=await db.prepare('SELECT id,task,label,created,response IS NOT NULL as closed FROM eda_packets ORDER BY created DESC LIMIT 1').first()
  return response(last||{})
 }
 if(p==='/api/log'){
  const before=Number(url.searchParams.get('before'))||Number.MAX_SAFE_INTEGER
  const log=(await q('SELECT rev,time,field,device,detail FROM eda_log WHERE rev<? ORDER BY rev DESC LIMIT 100',before).all()).results
  return response({rows:log.map(x=>({...x,task:taskName(x.field)}))})
 }
 if(p==='/api/sync'){
  const since=Number(url.searchParams.get('since')||0)
  if(!Number.isSafeInteger(since)||since<0)return bad('Revisión no válida')
  let conflicts=[]
  if(post){
   if(!Array.isArray(b.items)||!b.items.length||b.items.length>30||!jobId.test(b.writer))return bad('Lote incorrecto')
   const batch=[]
   for(const a of b.items){
    if(!nameRe.test(a.key)||typeof a.value!=='string'||a.value.length>420000||!Number.isSafeInteger(a.rev))return bad('Campo no válido')
    batch.push(q('INSERT INTO study_records(name,value,rev,writer) VALUES (?,?,(SELECT COALESCE(MAX(rev),0)+1 FROM study_records),?) ON CONFLICT(name) DO UPDATE SET value=excluded.value,rev=excluded.rev,writer=excluded.writer WHERE study_records.rev=? OR study_records.writer=?',a.key,a.value,b.writer,a.rev,b.writer))
   }
   const device=['iPad','PC','Móvil','Navegador'].includes(b.device)?b.device:'Navegador'
   for(const a of b.items)batch.push(q("INSERT OR IGNORE INTO eda_log(rev,time,field,device,detail) SELECT rev,?,name,?,? FROM study_records WHERE name=? AND writer=? AND name NOT LIKE 'backups.%'",now,device,logDetail(a.key,a.value),a.key,b.writer))
   const result=await db.batch(batch)
   conflicts=b.items.filter((_,i)=>!result[i].meta.changes).map(a=>a.key)
  }
  const rows=(await q('SELECT name,value,rev,writer FROM study_records WHERE rev>? ORDER BY rev LIMIT 24',since).all()).results
  return response({rows,conflicts,online:now-await health()<65000})
 }
 if(p==='/api/submit'&&post){
  if(!jobId.test(b.key))return bad('Consulta no válida')
  if(b.audio){
   if(b.audio==='read'&&typeof b.text==='string'&&b.text.length>0&&b.text.length<=1750)b={key:b.key,audio:'read',text:b.text}
   else if(b.audio==='record'&&typeof b.clip==='string'&&b.clip.length<1250000&&/^[a-zA-Z0-9+/=]+$/.test(b.clip))b={key:b.key,audio:'record',clip:b.clip}
   else return bad('El audio no es válido o es demasiado largo.')
  }else if(!Number.isInteger(b.id)||b.id<0||(b.id>=24&&(b.id<32||!studyTitles[b.id]))||typeof b.query!=='string'||b.query.length>16000||!['Pista','Corregir','Explicar'].includes(b.action))return bad('Consulta no válida')
  if(now-await health()>=65000)return bad('El tutor del PC está desconectado. Tu ejercicio queda guardado.',503)
  if(b.image&&(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(b.image)||b.image.length>1200000))return bad('El dibujo supera el tamaño admitido.',413)
  await q("DELETE FROM tutor_jobs WHERE created<? OR (created<? AND answer LIKE 'data:audio/%')",now-86400000,now-900000).run()
  let job=await q("INSERT OR IGNORE INTO tutor_jobs(id,created,status,payload) SELECT ?,?,'waiting',? WHERE (SELECT COUNT(*) FROM tutor_jobs WHERE status IN ('waiting','running') AND created>?)<3",b.key,now,JSON.stringify(b),now-240000).run()
  if(!job.meta.changes&&!await q('SELECT id FROM tutor_jobs WHERE id=?',b.key).first())return bad('El tutor está ocupado. Espera a que termine.',429)
  return response({accepted:true})
 }
 if(p==='/api/result'&&!post){
   let id=url.searchParams.get('id');if(!jobId.test(id))return bad('Id no válido')
   const rec=await q('SELECT status,created,answer FROM tutor_jobs WHERE id=?',id).first()
   if(!rec)return bad('Consulta caducada. Puedes repetirla.',404)
   if(now-rec.created>300000&&!rec.answer)return bad('Se agotó el tiempo de consulta. Vuelve a intentarlo.',408)
   return response(rec)
 }
 if(p==='/api/claim'&&post){
  await q('INSERT INTO tutor_health(id,updated) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated',now).run()
  if(b.busy)return response({ok:true})
  const job=await q("UPDATE tutor_jobs SET status='running' WHERE id=(SELECT id FROM tutor_jobs WHERE status='waiting' AND created>? ORDER BY created LIMIT 1) RETURNING id,payload",now-210000).first()
  return response(job||{})
 }
 if(p==='/api/answer'&&post&&jobId.test(b.id)&&typeof b.answer==='string'&&b.answer.length<(b.answer.startsWith('data:audio/mpeg;base64,')?1300000:14000)){
   const result=await q("UPDATE tutor_jobs SET status=?,answer=?,payload=NULL WHERE id=? AND status='running'",b.failed?'failed':'done',b.answer,b.id).run()
   return response({ok:!!result.meta.changes})
 }
 return bad('No encontrado',404)
 }catch(e){return bad('No se pudo completar la operación. Reintenta en unos segundos.',500)}
}}

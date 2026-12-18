const json=(body,status=200)=>Response.json(body,{status})
const fail=(error,status=400)=>json({error},status)
const scope='https://www.googleapis.com/auth/drive.file'
const root='https://www.googleapis.com/drive/v3/files'
const googleToken='https://oauth2.googleapis.com/token'
const allowed=/\.(mp4|mov|webm|pdf|png|jpg|jpeg|txt|md|java|mp3|wav|m4a|srt)$/i
const auth=t=>({Authorization:'Bearer '+t.access_token})
const hashId=async id=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id))),n=>n.toString(16).padStart(2,'0')).join('')
async function token(env,params){
 const r=await fetch(googleToken,{method:'POST',body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,...params})})
 if(!r.ok)return null
 const t=await r.json()
 return {...t,expires:Date.now()+1000*t.expires_in}
}
async function list(t,q){
 const results=[]
 let pageToken=''
 do{
  const args=new URLSearchParams({q:'trashed=false and '+q,fields:'nextPageToken,files(id,name,size,modifiedTime,appProperties)',pageSize:1000,spaces:'drive'})
  if(pageToken)args.set('pageToken',pageToken)
  const r=await fetch(root+'?'+args,{headers:auth(t)})
  if(!r.ok)throw Error('Drive')
  const page=await r.json()
  results.push(...page.files)
  pageToken=page.nextPageToken
 }while(pageToken&&results.length<10000)
 return results
}
async function folder(t,name,parent){
 const folderType='application/vnd.google-apps.folder'
 const matches=await list(t,"name='"+name+"' and mimeType='"+folderType+"' and '"+parent+"' in parents")
 if(matches.length)return matches[0].id
 const r=await fetch(root,{method:'POST',headers:{...auth(t),'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:folderType,parents:[parent]})})
 if(!r.ok)throw Error('Carpeta')
 return (await r.json()).id
}
const kinds={mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4'}
export async function driveRequest(req,env,kv,sid){
 const url=new URL(req.url),p=url.pathname,post=req.method==='POST'
 const body=post&&p==='/api/drive'?await req.json():{}
 const redirect_uri=url.origin+'/oauth/google'
 const user=kv.get('account').id
 let t=kv.get('google')
 if(p==='/api/files'&&!t)return json({files:[]})
 if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return fail('Google Drive aún no está configurado en este sitio.',503)
 if(body.action==='connect'){
  const state=crypto.randomUUID()
  kv.put('oauth',{sid,state,until:Date.now()+600000})
  const params=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri,response_type:'code',scope,access_type:'offline',prompt:'consent select_account',state})
  return json({url:'https://accounts.google.com/o/oauth2/v2/auth?'+params})
 }
 if(p==='/oauth/google'&&!post){
  const check=kv.get('oauth')
  if(!check||check.sid!==sid||check.until<Date.now()||check.state!==url.searchParams.get('state'))return fail('Enlace de autorización caducado.',403)
  kv.delete('oauth')
  const code=url.searchParams.get('code')
  if(!code||url.searchParams.has('error'))return Response.redirect(url.origin+'/?google=driveDenied',303)
  const result=await token(env,{code,grant_type:'authorization_code',redirect_uri})
  if(!result?.refresh_token||!result.scope?.split(' ').includes(scope))return Response.redirect(url.origin+'/?google=driveFailed',303)
  if(kv.get('account').sessions[sid]>Date.now())kv.put('google',{...result,link:crypto.randomUUID()})
  return Response.redirect(url.origin+'/',303)
 }
 if(body.action==='disconnect'){
  kv.delete('oauth');kv.delete('google')
  if(t)await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:t.refresh_token})}).catch(()=>{})
  return json({ok:true})
 }
 if(!t)return fail('Vincula Google Drive desde la biblioteca.',409)
 if(t.expires<Date.now()+60000){
  const fresh=await token(env,{grant_type:'refresh_token',refresh_token:t.refresh_token})
  if(!fresh||kv.get('google')?.link!==t.link)return fail('Vuelve a vincular Google Drive.',409)
  t={...t,...fresh};kv.put('google',t)
 }
 if(p==='/api/files'&&!post){
  const result=await list(t,"appProperties has { key='notebook' and value='"+user+"' }")
  const files=[]
  for(const item of result){
   if(!allowed.test(item.name))continue
   const hash=await hashId(item.id),updated=Date.parse(item.modifiedTime)
   const record={id:item.id,link:t.link,name:item.name.replaceAll('/','-')}
   kv.put('file:'+hash,record)
   files.push({hash,path:(item.appProperties.subject||'General')+'/'+record.name,updated,modified:updated,size:Number(item.size)})
  }
  return json({files})
 }
 if(p.startsWith('/api/file/')&&!post){
  const ref=kv.get('file:'+p.split('/')[3])
  if(!ref||ref.link!==t.link)return fail('Archivo desconocido.',404)
  const headers=auth(t)
  if(req.headers.has('Range'))headers.Range=req.headers.get('Range')
  const r=await fetch(root+'/'+encodeURIComponent(ref.id)+'?alt=media',{headers,method:req.method})
  if(!r.ok)return fail('Archivo no disponible.',r.status===416?416:404)
  const out=new Headers({'Content-Type':kinds[ref.name.split('.').pop().toLowerCase()]||'text/plain; charset=utf-8','Accept-Ranges':'bytes'})
  for(const name of ['Content-Length','Content-Range'])if(r.headers.has(name))out.set(name,r.headers.get(name))
  return new Response(r.body,{status:r.status,headers:out})
 }
 if(body.action==='upload'){
  if(body.link&&body.link!==t.link)return fail('El Drive vinculado ha cambiado. Selecciona de nuevo la carpeta.',409)
  const {name,subject,size}=body
  if(typeof name!=='string'||name.length>220||/[\\/\x00-\x1f]/.test(name)||!allowed.test(name)||typeof subject!=='string'||!/^[\p{L}\p{N} ._()-]{1,60}$/u.test(subject)||new TextEncoder().encode(subject).length>110||!Number.isSafeInteger(size)||size<=0||size>10*1024**3)return fail('Revisa la asignatura, el formato y el tamaño (máximo 10 GB).')
  const parent=await folder(t,subject,await folder(t,'Cuaderno de estudio','root'))
  const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name',{method:'POST',headers:{...auth(t),'Content-Type':'application/json','X-Upload-Content-Length':String(size),'X-Upload-Content-Type':kinds[name.split('.').pop().toLowerCase()]||'text/plain'},body:JSON.stringify({parents:[parent],name,appProperties:{notebook:user,subject}})})
  const location=r.headers.get('location')
  if(!r.ok||!location||new URL(location).origin!=='https://www.googleapis.com')return fail('Drive no pudo iniciar la subida. Comprueba el espacio disponible.',409)
  const id=crypto.randomUUID()
  kv.put('upload:'+id,{size,name,location,link:t.link,expires:Date.now()+86400000})
  return json({id})
 }
 if(post&&/^\/api\/drive\/[a-f0-9-]{36}$/.test(p)){
  const key='upload:'+p.split('/').pop(),job=kv.get(key)
  if(!job||job.link!==t.link||job.expires<Date.now())return fail('La subida ha caducado.',409)
  if(job.hash)return json({hash:job.hash})
  const start=Number(url.searchParams.get('start')),end=start+Number(req.headers.get('Content-Length'))
  if(!Number.isSafeInteger(start)||start<0||start%262144||end>job.size||end<job.size&&end%262144)return fail('Bloque incorrecto.')
  const r=await fetch(job.location,{method:'PUT',redirect:'manual',headers:{...auth(t),'Content-Range':'bytes '+start+'-'+(end-1)+'/'+job.size},body:req.body})
  if(r.status===308)return json({offset:Number(r.headers.get('Range')?.split('-')[1]||-1)+1})
  if(!r.ok)return fail('Drive no pudo guardar el archivo.',409)
  const {id}=await r.json(),hash=await hashId(id)
  kv.put('file:'+hash,{id,link:t.link,name:job.name})
  kv.put(key,{hash,link:t.link,expires:job.expires})
  return json({hash})
 }
 return fail('Operación no disponible.',404)
}

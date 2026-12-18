const unit=4*1024*1024
const fileTypes={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',txt:'text/plain',java:'text/plain',md:'text/plain',srt:'text/plain',zip:'application/zip',rar:'application/vnd.rar'}
function mime(name){const key=name.toLowerCase().split('.').pop();return Object.hasOwn(fileTypes,key)?fileTypes[key]:null}
const validHash=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t)
async function libraryHTTP(r,env,p,post){
 const db=env.DB,bucket=env.BUCKET
 if(p==='/api/files'){
  if(!post)return response({files:(await db.prepare('SELECT * FROM eda_files ORDER BY path').all()).results})
  const {path,hash,size,modified}=await r.json()
  if(typeof path!=='string'||path.length>500||!mime(path)||path.includes('..')||!validHash(hash)||!Number.isSafeInteger(size)||size<=0||size>1024*1024*1024||!Number.isSafeInteger(modified))return bad('Archivo no admitido')
  const last=Math.ceil(size/unit)-1
  const head=await bucket.head('files/'+hash+'/'+last)
  if(head?.size!==size-last*unit)return bad('Falta el final del archivo')
  await db.prepare('INSERT INTO eda_files(path,hash,size,modified,updated) VALUES(?,?,?,?,?) ON CONFLICT(path) DO UPDATE SET hash=excluded.hash,size=excluded.size,modified=excluded.modified,updated=excluded.updated').bind(path,hash,size,modified,Date.now()).run()
  return response({stored:true})
 }
 const [, ,method,hash,index]=p.split('/')
 if(!validHash(hash))return bad('Archivo desconocido',404)
 if(method==='chunk'&&post&&/^\d{1,3}$/.test(index)){
  const bytes=await r.arrayBuffer()
  if(!bytes.byteLength||bytes.byteLength>unit||Number(index)>255)return bad('Tamaño incorrecto',413)
  const stored=await bucket.put('files/'+hash+'/'+index,bytes,{sha256:await crypto.subtle.digest('SHA-256',bytes)})
  return response({stored:stored.size})
 }
 if(post||method!=='file')return bad('No encontrado',404)
 const file=await db.prepare('SELECT * FROM eda_files WHERE hash=? LIMIT 1').bind(hash).first()
 if(!file)return bad('Archivo no encontrado',404)
 const {size}=file,requested=r.headers.get('Range'),match=/^bytes=(\d*)-(\d*)$/.exec(requested||'')
 let start=0,end=size-1
 if(match){
  if(match[1]){start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]))}
  else start=Math.max(0,size-Number(match[2]))
  if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
 }
 const len=end-start+1
 const headers={'Content-Type':mime(file.path),'Cache-Control':'private, max-age=3600','Accept-Ranges':'bytes','Content-Length':String(len),'X-Content-Type-Options':'nosniff','Content-Disposition':"inline; filename*=UTF-8''"+encodeURIComponent(file.path.split('/').pop())}
 if(match)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 if(r.method==='HEAD')return new Response(null,{headers,status:match?206:200})
 let at=start
 const stream=new ReadableStream({async pull(controller){
  if(at>end){controller.close();return}
  const index=Math.floor(at/unit),offset=at%unit,length=Math.min(unit-offset,end-at+1)
  const chunk=await bucket.get('files/'+hash+'/'+index,{range:{offset,length}})
  if(!chunk)throw Error('Falta una parte del archivo')
  const bytes=new Uint8Array(await chunk.arrayBuffer())
  if(bytes.length!==length)throw Error('Tamaño incorrecto')
  controller.enqueue(bytes);at+=length
 }})
 if(typeof FixedLengthStream!=='undefined'){
  const pipe=new FixedLengthStream(len)
  stream.pipeTo(pipe.writable).catch(()=>{})
  return new Response(pipe.readable,{status:match?206:200,headers})
 }
 return new Response(stream,{status:match?206:200,headers})
}

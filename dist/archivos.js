async function addDriveControls(status){
 const info=await sessionInfo
 if(!status.isConnected)return
 const btn=document.createElement('button')
 btn.className='secondary'
 if(!info.configured||!info.drive){
  const upload=status.id==='classStatus'?$('uploadVideo'):$('uploadHere')
  if(upload)upload.hidden=true
  if(!info.configured){
   const note=document.createElement('p')
   note.textContent='La carga de vídeos y documentos estará disponible cuando se configure Google Drive. Puedes añadir imágenes en cada ejercicio.'
   status.before(note)
   return
  }
 }
 btn.textContent=info.drive?'Desvincular Drive':'Vincular Google Drive'
 btn.onclick=async()=>{
  if(info.drive&&!confirm('¿Desvincular Drive? Los archivos se conservan en tu cuenta de Google.'))return
  try{
   const result=await api('drive',{action:info.drive?'disconnect':'connect'})
   if(result.url)location.assign(result.url)
   else location.reload()
  }catch(e){status.textContent=e.message}
 }
 status.before(btn)
 if(!info.drive)btn.after(infoButton('Acceso a Google Drive','Entrar con Google y vincular Drive son pasos independientes. EDa solo usa los archivos que creas o compartes con la aplicación. Si Google muestra «Acceso bloqueado» y menciona el modo de prueba, pide al responsable de EDa que añada el correo elegido a los usuarios de prueba. Puedes seguir estudiando y guardando tu progreso sin Drive.'))
 if(info.drive&&status.id==='fileStatus')await renderFolders(info,status)
 if(!info.drive)status.textContent='Vincula tu Drive para ver tus documentos y vídeos.'
}
async function storeFile(file,subject,status,link,stopped=()=>false){
 const headers={'X-EDA':'1','X-EDA-Account':accountScope,'Content-Type':'application/octet-stream'}
 if(!hosted){
  if(file.size>1073741824)throw Error('Elige archivos de hasta 1 GB en la versión local.')
  const r=await fetch('/api/upload?'+new URLSearchParams({name:file.name,subject}),{method:'POST',headers,body:file})
  const data=await r.json()
  if(!r.ok)throw Error(data.error||'No se pudo guardar el archivo.')
  return data
 }
 const {id}=await api('drive',{action:'upload',name:file.name,subject,size:file.size,link})
 const block=8*1024*1024
 let offset=0,failures=0
 while(offset<file.size){
  if(stopped())throw Error('Copia detenida.')
  const end=Math.min(file.size,offset+block)
  status.textContent=file.name+' · '+Math.floor(100*offset/file.size)+' %'
  try{
   const r=await fetch('/api/drive/'+id+'?start='+offset,{method:'POST',headers,body:file.slice(offset,end)})
   const data=await r.json()
   if(!r.ok)throw Error(data.error||'Error de subida.')
   if(data.hash)return data
   if(!Number.isSafeInteger(data.offset)||data.offset<=offset||data.offset>file.size)throw Error('Drive no pudo confirmar el bloque.')
   offset=data.offset;failures=0
  }catch(error){
   if(++failures>2)throw error
   await new Promise(resolve=>setTimeout(resolve,1000*failures))
  }
 }
 throw Error('Drive no ha confirmado la subida.')
}

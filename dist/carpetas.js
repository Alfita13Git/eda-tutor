// Una carpeta elegida por asignatura. Las copias automáticas son unidireccionales.
function folderStore(link,rows){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(storageScope+'eda-mirrors',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('folders')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,t=db.transaction('folders',rows?'readwrite':'readonly')
   const store=t.objectStore('folders')
   const result=rows?store.put(rows,link):store.get(link)
   t.oncomplete=()=>{db.close();resolve(result.result||[])}
   t.onabort=()=>{db.close();reject(t.error)}
  }
 })
}
async function* subjectFiles(handle,base=''){
 for await(const [name,node] of handle.entries()){
  if(name.startsWith('.')||['node_modules','Panel-EDa','Tutoría EDa','EDa independiente','cuenta-tutor'].includes(name))continue
  if(node.kind==='directory')yield* subjectFiles(node,base+name+'/')
  else if(accepts.test(name)){
   const file=await node.getFile()
   if(file.size>0)yield {file,path:base+name,signature:[file.lastModified,file.size].join('-')}
  }
 }
}
let runningMirror=false,stopMirror=false
const folderMessage=text=>{if($('folderMessage'))$('folderMessage').textContent=text}
async function updateFolders(link){
 if(runningMirror||!link)return
 runningMirror=true;stopMirror=false
 try{
  const rows=await folderStore(link)
  if(!rows.length)return
  let copied=0,blocked=false
  for(const row of rows){
   if(await row.handle.queryPermission({mode:'read'})!=='granted'){blocked=true;continue}
   for await(const {file,path,signature} of subjectFiles(row.handle)){
    if(stopMirror)return
    if(row.done[path]===signature)continue
    const status={set textContent(text){folderMessage(row.subject+' · '+text)}}
    await storeFile(file,row.subject,status,link,()=>stopMirror)
    row.done[path]=signature
    await folderStore(link,rows)
    copied++
   }
  }
  folderMessage(blocked?'Renueva el permiso de lectura para continuar.':copied?'Copias nuevas en Drive · '+copied:'Carpetas al día')
 }catch(e){folderMessage(e.message||'No se pudo actualizar la carpeta.')}
 finally{runningMirror=false}
}
function checkFolders(link){
 if(!navigator.locks)return updateFolders(link)
 return navigator.locks.request(storageScope+'upload',{ifAvailable:true},lock=>lock?updateFolders(link):undefined)
}
async function renderFolders(info,anchor){
 if(!hosted||!info.driveLink||!window.showDirectoryPicker||!anchor.isConnected)return
 const panel=document.createElement('details')
 panel.className='backup'
 panel.innerHTML='<summary>Actualizar carpetas desde este PC</summary><p>Con la web abierta, revisamos las carpetas elegidas cada cinco minutos. Los cambios se suben como nuevas copias. Se conservan las versiones anteriores. El iPad puede abrir lo que ya se ha subido.</p><div id="folderList"></div><div class="pngActions"><button class="secondary" id="linkFolder">Elegir carpeta</button><button class="secondary" id="syncFolders">Actualizar ahora</button></div><small id="folderMessage" role="status"></small>'
 anchor.before(panel)
 const link=info.driveLink
 async function redraw(){
  const rows=await folderStore(link),list=panel.querySelector('#folderList')
  list.replaceChildren()
  for(const row of rows){
   const line=document.createElement('div')
   line.className='pngActions'
   const label=document.createElement('strong')
   label.textContent=row.subject+' · '+row.handle.name
   const remove=document.createElement('button')
   remove.className='link';remove.textContent='Dejar de copiar'
   remove.onclick=async()=>{
    stopMirror=true
    while(runningMirror)await new Promise(r=>setTimeout(r,150))
    const current=await folderStore(link)
    await folderStore(link,current.filter(r=>r.subject!==row.subject))
    await redraw()
   }
   line.append(label,remove)
   if(await row.handle.queryPermission({mode:'read'})!=='granted'){
    const renew=document.createElement('button')
    renew.textContent='Renovar permiso';renew.className='secondary'
    renew.onclick=async()=>{if(await row.handle.requestPermission({mode:'read'})==='granted'){await redraw();await checkFolders(link)}}
    line.append(renew)
   }
   list.append(line)
  }
 }
 $('syncFolders').onclick=()=>checkFolders(link)
 $('linkFolder').onclick=async()=>{
  try{
   if(runningMirror)throw Error('Espera a que termine la actualización.')
   const handle=await showDirectoryPicker({mode:'read'})
   const subject=prompt('Asignatura',handle.name)?.trim()
   if(!subject)return
   if(!/^[\p{L}\p{N} ._()-]{1,60}$/u.test(subject))throw Error('Usa un nombre de asignatura de hasta 60 caracteres, sin barras.')
   const rows=await folderStore(link)
   if(rows.some(r=>r.subject===subject))throw Error('Ya tienes una carpeta para esta asignatura.')
   let count=0,size=0
   for await(const {file} of subjectFiles(handle)){count++;size+=file.size}
   if(!confirm('¿Copiar '+count+' archivos ('+(size/1048576).toFixed(1)+' MB) de «'+handle.name+'» y sus subcarpetas a tu Drive, en «'+subject+'»? También se subirán los archivos de estudio que añadas o modifiques mientras la web esté abierta.'))return
   rows.push({handle,subject,done:{}})
   await folderStore(link,rows);await redraw();await checkFolders(link)
  }catch(e){if(e.name!=='AbortError')folderMessage(e.message)}
 }
 await redraw()
}
if(hosted&&window.showDirectoryPicker){
 window.addEventListener('load',async()=>{
  const info=await sessionInfo
  if(!info.driveLink)return
  await checkFolders(info.driveLink)
  setInterval(()=>{if(!document.hidden)checkFolders(info.driveLink)},300000)
 })
}

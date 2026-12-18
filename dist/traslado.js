const portalURL='https://eda-cuaderno.eda-independiente.workers.dev'
const localURL='http://127.0.0.1:18428'
function setQuestion(key,item){
 state.attachments={...state.attachments,[key]:item}
 currentPaper?.refreshSource?.()
 save()
}
async function importQuestions(images,status){
 if(!hosted)throw Error('Abre tu cuenta de la web para importar los enunciados.')
 const keys=[...new Set(sheets.slice(0,26).flat())]
 if(!images||typeof images!=='object'||!keys.every(key=>typeof images[key]==='string'&&images[key].length<=550000&&images[key].startsWith('iVBORw0KGgo')))throw Error('Elige el paquete completo EDa-enunciados.json.')
 await syncNow()
 let added=0,kept=0
 for(const key of keys){
  const name=originals[key].img
  status.textContent='Comprobando enunciado '+(added+kept+1)+' de '+keys.length+' · '+name
  const previous=state.attachments?.[key]
  if(previous){
   const existing=await fetch(filePath(previous),{method:'HEAD',headers:{'X-EDA-Account':accountScope},cache:'no-store'})
   if(existing.ok){kept++;continue}
   if(existing.status!==404)throw Error('No se pudo comprobar '+name+'. Reintenta sin cerrar tu cuenta.')
  }
  const {hash}=await api('original',{name,data:images[key]})
  if(previous!==state.attachments?.[key]){kept++;continue}
  setQuestion(key,{hash,path:name})
  added++
 }
 for(let i=0;i<100&&(dirty.size||syncing);i++){
  await syncNow()
  if(offline||problem)break
  if(syncing)await new Promise(r=>setTimeout(r,150))
 }
 if(dirty.size||syncing||offline||problem)throw Error('Hay cambios pendientes. Reintenta al recuperar la conexión. Se conservan las hojas ya importadas.')
 status.textContent='Listo · '+keys.length+' enunciados disponibles. Añadidos '+added+' · conservados '+kept+'.'
 return added
}
async function openQuestionPack(archive,status){
 if(archive?.format!=='EDa-enunciados-v1')throw Error('Selecciona el archivo EDa-enunciados.json.')
 const info=await sessionInfo
 if(!info.signedIn)throw Error('Vuelve a iniciar sesión en tu cuenta de EDa.')
 if(!confirm('¿Guardar los 31 enunciados en '+info.email+'? Se conservan las imágenes disponibles y los trazos.'))return
 await importQuestions(archive.images,status)
}
function bindQuestionPack(pack,file,note,other=[]){
 pack.onclick=()=>file.click()
 file.onchange=async()=>{
  const f=file.files[0];file.value=''
  if(!f)return
  try{
   if(f.size>20000000)throw Error('Selecciona EDa-enunciados.json.')
   pack.disabled=true
   for(const el of other)el.inert=true
   await openQuestionPack(JSON.parse(await f.text()),note)
  }catch(e){note.textContent=e.name==='SyntaxError'?'Selecciona EDa-enunciados.json.':e.message}
  finally{
   pack.disabled=false
   for(const el of other)el.inert=false
  }
 }
}
function questionImportPanel(){
 panel('Enunciados de examen','<p>Selecciona <strong>EDa-enunciados.json</strong> para completar las 31 hojas de tu cuenta. Tus trazos y las imágenes que ya funcionan se conservan.</p><button class="primary" id="pickPack">Importar 31 enunciados</button><input id="packFile" type="file" accept=".json,application/json" hidden><p id="packNote" role="status"></p>')
 bindQuestionPack($('pickPack'),$('packFile'),$('packNote'))
}
function questionPicker(key,ref,input){
 const o=originals[key]
 panel('Buscar enunciado','<p>'+h(ref)+'</p><div class="pngActions"><button class="primary" id="pickPhoto">Elegir imagen</button>'+(hosted?'<button class="secondary" id="pickPack">Importar 31 enunciados</button><input id="packFile" type="file" accept=".json,application/json" hidden>':'')+'</div><p id="packNote" role="status"></p><div class="boxTitle"><h3>Mi biblioteca</h3><button class="link" id="queryAgain">Actualizar</button></div><input type="search" id="findPhoto" aria-label="Buscar imagen o PDF" placeholder="Nombre, asignatura o examen"><p class="muted" role="status" id="foundPhotos"></p><div id="photoList"></div>')
 const note=$('packNote'),pick=$('pickPhoto'),pack=$('pickPack'),search=$('findPhoto'),list=$('photoList'),again=$('queryAgain'),found=$('foundPhotos')
 if(pack&&!sheets.slice(0,26).flat().includes(key))pack.hidden=true
 pick.onclick=()=>{toolsBox.close();input.click()}
 if(pack)bindQuestionPack(pack,$('packFile'),note,[pick,list])
 let files=[]
 const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 const rank=x=>[o.img,o.file].map(clean).indexOf(clean(x.path.split('/').pop()))
 function display(){
  const q=clean(search.value.trim())
  const filtered=files.filter(f=>clean(f.path).includes(q))
  found.textContent=filtered.length?(filtered.length+' resultados · pulsa una imagen para verla'):'Sin coincidencias. Puedes elegir una imagen del dispositivo.'
  list.replaceChildren()
  for(const file of filtered.slice(0,60)){
   const pdf=/\.pdf$/i.test(file.path)
   const row=document.createElement(pdf?'a':'button')
   row.className='journal sourceChoice'
   row.textContent=(rank(file)>=0?'Coincide · ':'')+file.path+(pdf?' · pág. '+o.page+' ↗':'')
   if(pdf){
    row.href=filePath(file)+'#page='+o.page;row.target='_blank';row.rel='noopener'
   }else row.onclick=()=>{
    if(!input.isConnected)return
    const pic=document.createElement('img'),use=document.createElement('button'),back=document.createElement('button')
    pic.alt=file.path;pic.className='sourcePreview';use.className='primary';use.textContent='Usar en esta hoja';use.disabled=true
    back.className='link';back.textContent='Volver';back.onclick=display
    found.textContent=file.path
    list.replaceChildren(pic,use,back)
    pic.onload=()=>{use.disabled=false}
    pic.onerror=()=>{if(pic.isConnected)found.textContent='No se pudo abrir la imagen. Actualiza la biblioteca.'}
    pic.src=filePath(file)
    use.onclick=()=>{
     if(!input.isConnected)return
     setQuestion(key,{hash:file.hash,path:file.path.split('/').pop()})
     toolsBox.close()
    }
   }
   list.append(row)
  }
  if(filtered.length>60)found.textContent+=' · se muestran 60, afina la búsqueda'
 }
 async function load(){
  again.disabled=true;found.textContent='Buscando imágenes y exámenes…'
  try{
   files=(await api('files')).files.filter(f=>/\.(png|jpe?g|pdf)$/i.test(f.path)&&/^[a-f0-9]{64}$/.test(f.hash))
   files.sort((a,b)=>(rank(a)<0?2:rank(a))-(rank(b)<0?2:rank(b)))
   display()
  }catch(e){found.textContent=e.message}
  finally{again.disabled=false}
 }
 search.oninput=display;again.onclick=load;load()
}
function offerTransfer(status){
 const button=document.createElement('button')
 button.className='secondary'
 button.textContent='Enviar plan y recortes al iPad'
 button.type='button'
 status.before(button)
 button.onclick=()=>{
  const target=window.open(portalURL+'/','_blank')
  if(!target){status.textContent='Permite abrir la ventana del cuaderno web y vuelve a intentarlo.';return}
  button.disabled=true
  status.textContent='Entra en tu cuenta en la nueva ventana y confirma el traslado.'
  let sent=false
  const stop=message=>{
   window.removeEventListener('message',onMessage)
   clearTimeout(timeout)
   status.textContent=message;button.disabled=false
  }
  const timeout=setTimeout(()=>stop('El traslado ha caducado. Puedes volver a iniciarlo.'),300000)
  async function onMessage(e){
   if(e.origin!==portalURL||e.source!==target)return
   if(e.data?.type==='eda-done'&&sent)return stop('Traslado completado. Usa la misma cuenta web en tu iPad.')
   if(e.data?.type==='eda-stop')return stop('Traslado interrumpido. Puedes reintentarlo sin sustituir el progreso de la web.')
   if(e.data?.type!=='eda-ready'||sent)return
   sent=true
   try{
    if(!confirm('¿Enviar tus anotaciones, intentos y recortes de examen a la cuenta web '+e.data.email+'? Se mantendrán los datos que ya existan en ella.'))return stop('Cancelado.')
    await syncNow()
    if(offline||dirty.size||syncing)throw Error('Espera al guardado y repite el traslado.')
    const archive=await accountBackup(),images={}
    delete archive.data.attachments
    delete archive.log
    const keys=[...new Set(sheets.slice(0,26).flat())]
    for(const key of keys){
     const name=originals[key].img
     const r=await fetch('/material/'+name,{headers:{'X-EDA-Account':accountScope}})
     if(!r.ok)throw Error('No se pudo leer '+name)
     const bytes=new Uint8Array(await r.arrayBuffer())
     let binary=''
     for(let i=0;i<bytes.length;i+=16000)binary+=String.fromCharCode(...bytes.subarray(i,i+16000))
     images[key]=btoa(binary)
    }
    target.postMessage({type:'eda-import',archive,images,account:e.data.account},portalURL)
    status.textContent='Confirma la recepción en la ventana de la web.'
    target.focus()
   }catch(e){stop(e.message)}
  }
  window.addEventListener('message',onMessage)
 }
}
if(hosted&&window.opener){
 const sender=window.opener
 let received=false
 window.addEventListener('message',async event=>{
  const data=event.data
  if(event.origin!==localURL||event.source!==sender||data?.type!=='eda-import'||data.account!==accountScope||received)return
  received=true
  const end=ok=>sender.postMessage({type:ok?'eda-done':'eda-stop'},localURL)
  try{
   const preview=await importProfile(data.archive)
   if(!confirm('¿Incorporar '+preview.add+' campos y hasta '+Object.keys(data.images).length+' recortes privados en tu cuaderno? Los datos existentes se conservan.'))return end(false)
   panel('Trasladar desde el PC','<p id="transferStatus" role="status">Preparando el traslado…</p>')
   const status=$('transferStatus')
   await importProfile(data.archive,true)
   const count=await importQuestions(data.images,status)
   status.textContent='Listo. Se han añadido '+count+' hojas. Ya puedes abrir esta cuenta en el iPad.'
   end(true)
  }catch(error){end(false);panel('Traslado pendiente','<p>'+h(error.message)+'</p>')}
 })
 api('session').then(info=>sender.postMessage({type:'eda-ready',account:accountScope,email:info.email},localURL)).catch(()=>{})
}

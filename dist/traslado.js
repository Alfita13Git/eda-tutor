const portalURL='https://eda-cuaderno.eda-independiente.workers.dev'
const localURL='http://127.0.0.1:18428'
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
    const keys=[...new Set(sheets.flat())]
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
   const uploaded={}
   let count=0
   for(const [key,image] of Object.entries(data.images)){
    if(!Object.hasOwn(originals,key)||state.attachments?.[key])continue
    status.textContent='Guardando hoja '+(++count)+' de '+Object.keys(data.images).length
    const name=originals[key].img
    const {hash}=await api('original',{name,data:image})
    uploaded[key]={hash,path:name}
   }
   state.attachments={...uploaded,...state.attachments}
   save()
   for(let i=0;i<100&&(dirty.size||syncing);i++){
    await syncNow()
    if(offline||problem)break
    if(syncing)await new Promise(r=>setTimeout(r,200))
   }
   if(dirty.size||syncing||offline||problem)throw Error('Quedan cambios pendientes. Revisa el estado de guardado y repite el traslado si es necesario.')
   status.textContent='Listo. Se han añadido '+count+' hojas. Ya puedes abrir esta cuenta en el iPad.'
   end(true)
  }catch(error){end(false);panel('Traslado pendiente','<p>'+h(error.message)+'</p>')}
 })
 api('session').then(info=>sender.postMessage({type:'eda-ready',account:accountScope,email:info.email},localURL)).catch(()=>{})
}

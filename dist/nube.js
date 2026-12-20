const deviceType=/iPad/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'iPad':/iPhone|Android/.test(navigator.userAgent)?'Móvil':'PC'
const extraKeys=['profile','view','place','clock','dark','vol','pen','opened','autotalk','player','pomodoro','sessionTime','timings','classNotes','attachments','fireplace','fireMode']
const stamp=t=>new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(t))
function displayReturn(){
 const x=state.place
 $('returnTo').hidden=!x||!tasks[x.task]
 if(x&&tasks[x.task])$('returnTo').textContent='Continuar · '+tasks[x.task][4]+(sheets[x.task].length>1?' · hoja '+(x.sheet+1):'')
}
function rememberPage(i,j){
 state.place={task:i,sheet:j,focus:!!focusMode}
 if(tasks[i][0]>=0)state.view={day:tasks[i][0]}
 save();displayReturn()
}
function transport(k,v){
 if(v==null)delete state[k];else state[k]=v
 if(k==='profile')profileLabel()
 if(k==='pomodoro')window.applyPomodoro?.()
 if(k==='pomodoro'||k==='sessionTime')window.paintClocks?.()
 if(k==='classNotes')window.refreshClassNotes?.()
 if(k==='fireplace'||k==='fireMode')window.showFireplace?.()
 if(k==='attachments')currentPaper?.refreshSource?.()
 if(k==='place')displayReturn()
 if(k==='dark')theme()
 if(k==='clock'&&v){timer={...v};state.timer=timer;tick()}
 if(k==='view'&&Number.isInteger(v?.day)&&days[v.day]&&!modal.open){day=v.day;filter=0}
 if(k==='vol'&&$('vol'))$('vol').value=v
 if(k==='pen')currentPaper?.applyPen?.(v)
}
function resumeLast(){
 const x=state.place;if(!x||!tasks[x.task])return
 if(tasks[x.task][0]<0)tab=4
 else{day=tasks[x.task][0];tab=filter=0}
 render();launchTask(x.task,!!x.focus)
}
function privateHelp(){
 if(hosted)return panel('Dispositivos','<p>Abre esta dirección con la misma cuenta del cuaderno en tu PC y en tu iPad. Espera a ver «Guardado en tu cuenta» antes de cambiar de dispositivo.</p><p>El progreso y las notas se guardan en Cloudflare. Tus vídeos y documentos van a tu Drive. El acceso a la versión local es independiente. En Perfil y copias puedes importar su progreso.</p>')
 panel('Cuaderno local','<p>Tu progreso, respuestas y dibujos se guardan en este PC. Puedes cambiar de cuenta del tutor sin perderlos. Para trasladarlos, abre <strong>Mi perfil → Descargar copia</strong>.</p><p>Para seguir desde el iPad, abre el <a href="https://eda-plan-22dic-k7q6.grainybasket17.chatgpt.site/" target="_blank" rel="noopener noreferrer">plan original de PC y iPad</a>. Ese plan conserva su propio progreso. Los dos cuadernos no se sincronizan entre sí.</p><div class="pngActions"><button id="probe" class="secondary">Guardar ahora</button><button class="link" data-log>Ver registro</button><button class="link" data-library>Biblioteca</button></div><p id="pcMsg" role="status"></p>')
 $('probe').onclick=async()=>{await syncNow();if($('pcMsg'))$('pcMsg').textContent=$('syncInfo').textContent}
}
async function logBox(){
 panel('Registro de estudio','<p class="muted">Actividad de la cuenta · hora de Madrid. Los cambios consecutivos del mismo tipo se agrupan.</p><div id="events"></div><button class="secondary" id="moreEvents">Cargando…</button>')
 const holder=$('events'),more=$('moreEvents');let cursor='',prev
 async function fetchMore(){
  more.disabled=true
  try{
   const data=await api('log'+(cursor?'?before='+cursor:''))
   for(const e of data.rows){
    cursor=e.rev
    if(prev&&prev.field===e.field&&prev.device===e.device&&prev.detail===e.detail&&prev.time-e.time<120000){prev=e;continue}
    const line=document.createElement('div')
    line.className='journal'
    line.innerHTML='<small>'+stamp(e.time)+' · '+h(e.device)+'</small><strong>'+h(e.detail)+'</strong>'+(e.task?'<span>'+h(e.task)+'</span>':'')
    holder.append(line);prev=e
   }
   more.textContent='Ver anteriores';more.hidden=data.rows.length<100
   if(!cursor)holder.textContent='Aquí verás tus próximos cambios. Se conservan las tareas y los intentos anteriores.'
  }catch{more.textContent='Reintentar'}finally{more.disabled=false}
 }
 more.onclick=fetchMore;await syncNow();await fetchMore()
}
const filePath=x=>'/api/file/'+x.hash+'/'+encodeURIComponent(x.path.split('/').pop())
async function cloudLibrary(query=''){
 panel('Mi biblioteca','<p class="muted">Materiales de este PC y originales del plan. La lista se actualiza al volver a abrirla tras un minuto.</p><div class="pngActions"><button id="uploadHere" class="primary">Subir archivos</button><button id="refreshFiles" class="secondary">Actualizar</button><button class="link" id="localPicker">Ver carpeta local</button></div><div id="lastFile"></div><div class="searchFiles"><input id="cloudSearch" type="search" placeholder="Buscar apuntes, exámenes o clases…" aria-label="Buscar en la biblioteca"><select id="group" aria-label="Carpeta"><option value="">Todas las carpetas</option></select></div><div id="fileStatus" role="status">Abriendo la biblioteca…</div><div id="fileList"></div>')
 if(hosted){
  $('localPicker').hidden=true
  $('uploadHere').closest('.pngActions').previousElementSibling.textContent='Tus documentos privados de Google Drive'
  addDriveControls($('fileStatus'))
 }
 $('uploadHere').onclick=()=>uploadFiles(false)
 $('localPicker').onclick=libraryBox;$('refreshFiles').onclick=cloudLibrary
 const holder=$('fileList'),status=$('fileStatus'),group=$('group'),search=$('cloudSearch')
 if(typeof query==='string')search.value=query
 let files
 try{files=(await api('files')).files}catch{status.textContent='No se pudo cargar la biblioteca. Comprueba tu conexión.';return}
 if(!holder.isConnected)return
 const groupOf=x=>x.path.includes('/')?x.path.split('/')[0]:'General'
 for(let name of [...new Set(files.map(groupOf))].sort())group.add(new Option(name,name))
 const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 function item(x,lead=''){
  const title=x.path.split('/').pop(),a=document.createElement('a')
  a.className='journal';a.target='_blank';a.rel='noopener';a.href=filePath(x)
  a.innerHTML='<strong>'+h(lead+title)+'</strong><small>'+h(x.path.split('/').slice(0,-1).join(' / ')||'General')+' · '+(x.size>1048576?(x.size/1048576).toFixed(1)+' MB':Math.ceil(x.size/1024)+' kB')+'</small>'
  a.onclick=()=>{state.opened={hash:x.hash,name:title,path:x.path};save();syncNow()}
  return a
 }
 const old=files.find(t=>t.path===state.opened?.path)
 if(old)$('lastFile').append(item(old,'Último archivo · '))
 function filterFiles(){
  const q=normalize(search.value)
  const list=files.filter(x=>(!group.value||group.value===groupOf(x))&&normalize(x.path).includes(q))
  status.textContent=list.length+' de '+files.length+' archivos'+(files.length?' · último cambio '+stamp(Math.max(...files.map(x=>x.updated))):'')
  holder.replaceChildren(...list.map(x=>item(x)))
 }
 group.onchange=search.oninput=filterFiles;filterFiles()
}
async function chatBridge(i,action,question='',givenImage='',prepared=null,request=''){
 if(!currentPaper||i!==active||!sheets[i]?.length||i===14&&!done(i))return
 const target=currentPaper,ref=target.label.slice(0,260)
 let prompt=request||query(i,action,question,!!givenImage)
 panel('Estudiar con ChatGPT','<p>'+h(ref)+'</p><p id="outcome" role="status">Preparando el ejercicio y tus anotaciones…</p><div id="handoff"></div>')
 const area=$('handoff'),out=$('outcome')
 try{
  const image=prepared||await target.tutorImages(givenImage,true)
  if(!request)prompt=await withStudyNotes(i,prompt,question)
  if(!area.isConnected||target!==currentPaper)return
  const images=[].concat(image)
  const id=crypto.randomUUID()
  await api('packet',{id,task:i,label:ref,image,prompt})
  if(!area.isConnected)return
  out.textContent='Tu intento queda guardado en tu cuenta.'
  area.innerHTML='<p><strong>1.</strong> Copia la consulta y guarda las imágenes con tus anotaciones.</p><div class="pngActions"><button class="primary" id="copyMsg">Copiar consulta</button><a class="file" download="EDa-consulta.png" id="pngChat">Guardar hoja</a></div><p><strong>2.</strong> <a href="https://chatgpt.com/" target="_blank" rel="noopener">Abre ChatGPT</a>, adjunta todas las imágenes en orden y pega tu consulta. Guarda aquí su respuesta para continuar.</p><textarea id="pasteCoach" rows="4" maxlength="8000" aria-label="Respuesta de ChatGPT" placeholder="Pega la corrección…"></textarea><button class="secondary" id="saveCoach">Guardar respuesta</button><div id="manualMsg"></div>'
  const first=$('pngChat')
  const files=images.map((src,n)=>{
   const link=n?document.createElement('a'):first
   const jpeg=src.startsWith('data:image/jpeg;')
   link.className='file';link.href=src
   link.download='EDa-'+(images.length===1?'consulta':'cara-'+(n+1))+(jpeg?'.jpg':'.png')
   link.textContent=images.length===1?'Guardar hoja':n===sheets[i].length?'Guardar intento':'Guardar cara '+(n+1)
   if(n)first.parentNode.append(link)
   return link.download
  })
  if(hosted&&navigator.share&&navigator.canShare&&typeof File==='function'){
   const payload={files:images.map((src,n)=>src.startsWith('data:image/jpeg;')?
    new File([Uint8Array.from(atob(src.split(',')[1]),ch=>ch.charCodeAt(0))],files[n],{type:'image/jpeg'}):pngAsFile(src,files[n])),text:prompt}
   let supported=false
   try{supported=navigator.canShare(payload)}catch{}
   if(supported){
    const share=document.createElement('button')
    share.className='primary';share.textContent=images.length>1?'Compartir imágenes y consulta':'Compartir hoja y consulta';share.id='shareTutor'
    share.onclick=async()=>{
     try{
      await navigator.share(payload)
      out.textContent='Si la app solo recibió las imágenes, usa «Copiar consulta». Pega aquí la respuesta para guardarla.'
     }catch(e){if(e.name!=='AbortError')out.textContent='Usa «Copiar consulta» y guarda las imágenes por separado.'}
    }
    area.prepend(share)
    $('copyMsg').className='secondary'
    out.textContent='Elige ChatGPT en el menú de compartir si aparece. También puedes hacerlo por separado.'
   }
  }
  function putMessage(b,text){
   b.onclick=async()=>{try{await navigator.clipboard.writeText(text);b.textContent='Copiado'}catch{$('manualMsg').innerHTML='<textarea rows="4" id="manualText" aria-label="Mensaje para copiar"></textarea>';$('manualText').value=text;$('manualText').select()}}
  }
  putMessage($('copyMsg'),prompt)
  $('saveCoach').onclick=async()=>{try{
   const answer=$('pasteCoach').value.trim();if(!answer){$('pasteCoach').focus();return}
   const r=await api('feedback',{id,answer});if(r.error)throw Error(r.error)
   await syncNow();toolsBox.close();feedback(i)
   if(active===i){window.selectSide?.('tutor');modal.querySelector('.mentor')?.closeOptions?.();window.showNewestTurn?.()}
  }catch(e){out.textContent=e.message}}
 }catch(e){out.textContent='No se ha podido preparar la hoja. '+e.message}
}
async function decodedSheet(data){const img=new Image();img.src=data;await img.decode();return img}
function addBridge(i){
 const btn=document.createElement('button');btn.className='secondary chatLink';btn.textContent='Preparar para ChatGPT'
 btn.onclick=()=>chatBridge(i,'Corrige mi intento o atiende mi duda. Antes de avanzar pide una comprobación breve.',$('chatInput')?.value.trim())

 $('feedback').before(btn)
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-log]'))logBox()
 if(e.target.closest('#returnTo'))resumeLast()
 const dayBtn=e.target.closest('[data-day]')
 if(dayBtn){state.view={day};save()}
})
window.addEventListener('pageshow',()=>{if(typeof syncNow==='function')syncNow()})

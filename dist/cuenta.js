// Los permisos del tutor web pertenecen al cuaderno. La sesión de EDa se mantiene.
async function refreshPlanTutor(){
 const info=await api('session')
 planTutor=info.tutor||null
 if(hosted)connected=!!info.pcTutor?.online
 paintStatus()
 return info.pcTutor
}
async function webTutor(){
 panel('Cuenta del tutor','<div id="planInfo" role="status">Comprobando acceso…</div>')
 const box=$('planInfo')
 try{
  const pc=await refreshPlanTutor()
  if(!box.isConnected)return
  const manual='<p>En el ejercicio, pulsa «Preparar para ChatGPT». Comparte todas las caras y la consulta, y pega la respuesta en EDa para guardarla.</p>'
  if(pc&&!planTutor?.available){
   box.innerHTML='<h3>Tutor del PC · '+(pc.paused?'En pausa':pc.online?'Conectado':'Sin conexión')+'</h3>'+
    '<p>'+(pc.paused?'Reanúdalo para recibir consultas desde este cuaderno.':pc.online?'Abre un ejercicio y pulsa «Corregir intento», «Una pista» o «Explícame». La respuesta aparecerá aquí, en tu cuaderno.':'Abre «Iniciar tutor EDa» en el PC. Déjalo conectado y sin suspender. La conexión puede tardar unos segundos.')+'</p>'+
    '<div class="pngActions"><button class="secondary" id="togglePC">'+(pc.paused?'Reanudar tutor':'Pausar tutor')+'</button><button class="link" id="refreshPC">Actualizar</button></div><p role="status" id="pcNotice"></p>'+
    '<details><summary>Privacidad y consumo</summary><p>Al pedir ayuda, tu PC recibe la consulta, el contexto reciente y todas las caras del ejercicio con tus trazos. También se seleccionan tus notas relacionadas de EDa. En el PC, el tutor añade fragmentos de clase y apuntes pertinentes antes de consultar a Codex. Codex utiliza la cuenta de ChatGPT vinculada en ese PC. Al pausar se cancelan las consultas pendientes.</p></details><details><summary>Usar ChatGPT manualmente</summary>'+manual+'</details>'
   $('refreshPC').onclick=webTutor
   $('togglePC').onclick=async e=>{
    const btn=e.currentTarget,notice=$('pcNotice')
    btn.disabled=true
    try{
     const r=await api('tutor-pc',{paused:!pc.paused})
     connected=r.online;paintStatus()
     if(box.isConnected)await webTutor()
    }catch(err){btn.disabled=false;notice.textContent=err.message}
   }
   return
  }
  if(!planTutor?.available){
   box.innerHTML='<h3>ChatGPT · modo manual</h3>'+manual+'<details><summary>¿Por qué no puedo vincular Plus?</summary><p>OpenAI debe habilitar el uso del plan para esta web. No necesitas una clave de API para el modo manual.</p><a href="https://developers.openai.com/siwc/token-sharing-open-source" target="_blank" rel="noopener noreferrer">Requisitos de OpenAI</a></details>'
   return
  }
  const linked=planActive()
  box.innerHTML=(linked?'<h3>'+h(planTutor.label)+'</h3><p>Corrección directa disponible hasta las '+new Date(planTutor.expires).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})+'.</p>':'<h3>Corregir desde el cuaderno</h3>')+
   '<p>Al pedir ayuda, EDa enviará a OpenAI todas las caras del ejercicio con tus trazos, tu consulta y los últimos cinco turnos del ejercicio. La respuesta se guardará en este cuaderno.</p>'+
   '<p>Usa tu plan de ChatGPT en los dispositivos de esta cuenta. Revisa los límites y créditos en ChatGPT antes de aceptar. EDa no usará una clave de pago.</p>'+
   '<div class="pngActions"><button class="primary" data-oai-siwc-button id="planLink">'+(linked?'Cambiar cuenta de ChatGPT':'Continuar con ChatGPT')+'</button>'+(linked?'<button class="secondary" id="planOff">Desvincular</button>':'')+'</div><p id="planError"></p>'+
   (linked?'<small>Puedes iniciar sesión con otra cuenta de ChatGPT. Tu cuaderno y tu progreso se conservan.</small>':'')+'<details><summary>Modo manual</summary>'+manual+'</details>'
  async function change(action){
   const button=$('planLink'),error=$('planError')
   button.disabled=true
   try{
    await syncNow()
    if(action==='link'&&(dirty.size||offline))throw Error('Espera a que se guarden los cambios antes de salir.')
    if(!box.isConnected)return
    const result=await api('chatgpt',{action})
    if(action==='unlink'){planTutor=null;paintStatus();await webTutor();return}
    if(new URL(result.url).origin!=='https://auth.openai.com')throw Error('Acceso no disponible.')
    if(box.isConnected)location.assign(result.url)
   }catch(e){button.disabled=false;error.textContent=e.message}
  }
  $('planLink').onclick=()=>change('link')
  if($('planOff'))$('planOff').onclick=()=>change('unlink')
 }catch{box.textContent='No se pudo comprobar el acceso. Vuelve a abrir la cuenta del tutor.'}
}
;(()=>{
 const button=$('accountTutor')
 if(hosted){button.textContent='Estudiar con ChatGPT';button.onclick=webTutor;return}
 let ticket=0
 function label(info){
  button.textContent=info.waiting?'Vinculando ChatGPT…':info.ok?'Cuenta del tutor · ChatGPT':'Vincular ChatGPT'
 }
 async function refresh(action){
  const area=$('tutorAccess'),id=++ticket
  if(!area)return
  area.querySelectorAll('button').forEach(b=>b.disabled=true)
  try{
   const info=await api('local',action?{action}:null)
   if(ticket!==id)return
   label(info)
   if(action||!info.waiting)await syncNow()
   if(!area.isConnected||ticket!==id)return
   const source={desktop:'Sesión de Codex en el PC',linked:'Cuenta vinculada al tutor',off:'Modo manual'}[info.type]
   const detail=info.waiting?'Termina el acceso en el navegador. Esta ventana se actualizará sola.':info.ok?'Listo para explicar, dar pistas y corregir tus ejercicios.':info.type==='off'?'Puedes trabajar sin IA o preparar una consulta para ChatGPT.':info.installed?'Inicia sesión con ChatGPT o elige otra sesión.':'Instala Codex CLI en este PC para activar la corrección integrada.'
   area.innerHTML='<div class="tutorNotice"><strong>'+h(source)+'</strong><p role="status">'+h(detail)+'</p></div>'+
    (info.message&&!info.waiting?'<p>'+h(info.message)+'</p>':'')+
    '<div class="pngActions"><button class="primary" data-mode="login">'+(info.ok?'Vincular otra cuenta':'Vincular ChatGPT')+'</button><button class="secondary" data-mode="desktop">Usar sesión de Codex</button>'+
    (info.hasLinked&&info.type!=='linked'?'<button class="secondary" data-mode="linked">Volver a la cuenta vinculada</button>':'')+
    '<button class="link" data-mode="off">Usar sin IA</button></div>'
   if(info.principal===false)area.querySelector('[data-mode=desktop]')?.remove()
   area.querySelectorAll('[data-mode]').forEach(b=>{
    b.disabled=info.waiting||b.dataset.mode===info.type&&info.ok
    b.onclick=()=>refresh(b.dataset.mode)
   })
   if(info.waiting)setTimeout(()=>{if(id===ticket&&area.isConnected&&toolsBox.open)refresh()},2000)
  }catch(e){
   if(area.isConnected){area.textContent=e.message+' ';const retry=document.createElement('button');retry.className='secondary';retry.textContent='Comprobar de nuevo';retry.onclick=()=>refresh();area.append(retry)}
  }
 }
 button.onclick=()=>{
  panel('Cuenta del tutor','<div id="tutorAccess">Comprobando la sesión…</div><h3>Tu progreso se queda aquí</h3><p>El perfil, los dibujos y el registro pertenecen a este PC. Puedes cambiar la cuenta que responde sin mover tu cuaderno.</p><p>«Vincular» abre el inicio de sesión oficial de ChatGPT para el tutor. Elige la cuenta en el navegador. Este acceso queda separado de la sesión de Codex del PC.</p><small>Al pedir ayuda, se envían a Codex el ejercicio, tus anotaciones y el contexto de la consulta. Cada cuenta tiene sus límites de uso. No se utiliza una clave de API.</small>')
  refresh()
 }
 api('local').then(label).catch(()=>{button.textContent='Cuenta del tutor'})
})()

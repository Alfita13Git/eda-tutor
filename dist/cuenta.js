// La selección pertenece al tutor local. Nunca se solicitan claves en la web.
;(()=>{
 const button=$('accountTutor')
 if(hosted){button.textContent='Estudiar con ChatGPT';button.onclick=()=>panel('Tutor en la web','<p>En un ejercicio, usa la opción de preparar una consulta. Copia el texto y adjunta tu hoja en ChatGPT. Puedes pegar la respuesta en tu cuaderno para guardarla. La corrección automática con Codex se ejecuta en la versión local.</p>');return}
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

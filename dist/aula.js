Object.assign(shapes,{film:'M3 4H21V20H3ZM3 9H7M3 15H7M17 9H21M17 15H21M7 4V20M17 4V20M7 12H17'})
const sessionInfo=api('session').catch(()=>({local:true}))
const googleLinkFeedback={
 driveDenied:'Drive no se vinculó. Puedes volver a intentarlo en Clases o Biblioteca.',
 driveFailed:'No se pudo conectar Drive. Reinténtalo en Clases o Biblioteca.',
 linked:'Cuenta de Google vinculada. Ya puedes usarla para entrar en EDa.',
 cancelled:'Se canceló la vinculación con Google.',
 failed:'No se pudo vincular Google. Vuelve a intentarlo.',
 mismatch:'Elige la cuenta de Google con el mismo correo que usas en EDa.',
 conflict:'Esta cuenta de Google ya está vinculada a otro cuaderno.'
}
if(hosted){
 sessionInfo.then(info=>{planTutor=info.tutor||null;if(info.pcTutor)connected=info.pcTutor.online;paintStatus()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPlanTutor().catch(()=>{})})
 const currentUrl=new URL(location.href)
 const tutorResult=currentUrl.searchParams.get('tutor')
 if(tutorResult!==null){
  currentUrl.searchParams.delete('tutor')
  history.replaceState(history.state,'',currentUrl)
  const messages={linked:'ChatGPT vinculado. Ya puedes corregir en el cuaderno.',invalid:'No se pudo vincular ChatGPT. Vuelve a intentarlo en Ajustes.',permission:'Falta el permiso para usar tu plan de ChatGPT.',cancelled:'Acceso cancelado. Se conserva tu configuración anterior.'}
  if(Object.hasOwn(messages,tutorResult))sessionInfo.then(info=>notify(tutorResult==='linked'&&!info.tutor?.linked?messages.invalid:messages[tutorResult]))
 }
 const googleResult=currentUrl.searchParams.get('google')
 if(googleResult!==null){
  currentUrl.searchParams.delete('google')
  history.replaceState(history.state,'',currentUrl)
  if(Object.hasOwn(googleLinkFeedback,googleResult))notify(googleLinkFeedback[googleResult])
 }
}
async function openSettings(){
 const info=await sessionInfo
 panel('Ajustes','<div class="identity"><b>'+h(state.profile?.name||'Mi cuaderno')+'</b><small>'+h(info.email)+'</small></div><div class="settingsList" id="settingsList"></div><small id="saveState" role="status"></small>')
 const options=[
  ['pencil','Perfil y copias',accountBox],
  ...(info.hasPassword===false?[]:[['settings','Cambiar contraseña',passwordBox]]),
  ...(hosted&&info.googleAvailable?[['settings','Cuenta de Google',()=>openGoogleAccount(info)]]:[]),
  ['talk',hosted?'Cuenta del tutor · ChatGPT':'Cuenta del tutor',()=>$('accountTutor').click()],
  ['timer','Pomodoro',clockSettings],
  ['music','Música y chimenea',mediaBox],
  [state.dark?'sun':'moon',state.dark?'Usar modo claro':'Usar modo oscuro',()=>{state.dark=!state.dark;save();theme();openSettings()}],
  ['folder','Biblioteca y archivos',cloudLibrary],
  ['chart','Registro de estudio',logBox],
  ['book','Guardado y dispositivos',privateHelp],
  ['close','Cerrar sesión',signOut]
 ]
 for(const [icon,title,fn] of options){
  const button=document.createElement('button')
  button.innerHTML=ic(icon)+'<span>'+title+'</span><span aria-hidden="true">›</span>'
  button.onclick=fn
  $('settingsList').append(button)
 }
 $('saveState').textContent=$('syncInfo').textContent
}
function openGoogleAccount(info){
 if(info.googleLinked){
  panel('Cuenta de Google','<p>Google está vinculado a este cuaderno. Puedes usarlo para iniciar sesión.</p>')
  return
 }
 panel('Cuenta de Google','<p>Vincula la cuenta de Google que usa el mismo correo que tu cuaderno para entrar con ella y conservar tu progreso.</p><button id="googleLink" class="primary">Vincular cuenta de Google</button><p id="googleLinkStatus" role="status"></p>')
 const button=$('googleLink'),status=$('googleLinkStatus')
 button.onclick=async()=>{
  button.disabled=true
  status.textContent=''
  try{
   const {url}=await api('session',{action:'google-link'})
   const destination=new URL(url)
   if(destination.origin!=='https://accounts.google.com')throw Error('No se pudo abrir la autorización de Google.')
   location.assign(destination)
  }catch(error){
   status.textContent=error.message
   button.disabled=false
  }
 }
}
async function signOut(){
 const status=$('saveState')
 try{
  for(let n=0;n<20&&(syncing||dirty.size);n++){
   await syncNow()
   if(syncing)await new Promise(resolve=>setTimeout(resolve,150))
  }
  if(dirty.size||syncing)throw Error('Espera a que se guarden los últimos cambios.')
  await api('session',{action:'logout'})
  localStorage.setItem('eda-logout',String(Date.now()))
  location.replace('/')
 }catch(error){status.textContent=error.message}
}
window.addEventListener('storage',event=>{if(event.key==='eda-logout')location.replace('/')})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
function passwordBox(){
 panel('Cambiar contraseña','<form id="security"><label>Contraseña actual<input type="password" name="password" required autocomplete="current-password"></label><label>Nueva contraseña<input type="password" name="nextPassword" required minlength="10" maxlength="256" placeholder="Al menos 10 caracteres" autocomplete="new-password"></label><button class="primary">Guardar y cerrar las demás sesiones</button><small id="pwStatus" role="status"></small></form>')
 $('security').onsubmit=async event=>{
  event.preventDefault()
  const form=event.currentTarget
  try{
   const response=await fetch('/api/session',{method:'POST',headers:{'X-EDA':'1','X-EDA-Account':accountScope,'Content-Type':'application/json'},body:JSON.stringify({action:'password',...Object.fromEntries(new FormData(form)),remember:true})})
   if(!response.ok)throw Error((await response.json()).error)
   form.reset();$('pwStatus').textContent='Contraseña actualizada.'
  }catch(error){$('pwStatus').textContent=error.message}
 }
}
document.addEventListener('click',event=>{
 if(event.target.closest('[data-settings]'))openSettings()
})
function selectSide(name){
 const side=$('studySide')
 if(!side)return
 const previous=side.dataset.side
 if(previous!==name&&reading&&side.contains(reading))stopVoice()
 side.dataset.side=name
 side.parentElement.desk?.open()
 for(const button of side.querySelectorAll('[data-side-tab]')){
  button.setAttribute('aria-pressed',String(button.dataset.sideTab===name))
 }
 for(const area of side.querySelectorAll('[data-pane]'))area.hidden=area.dataset.pane!==name
 const mentor=side.querySelector('.mentor')
 if(!mentor)return
 if(previous!==name)side.scrollTop=0
 const result=$('response')
 if(name==='tutor'){
  if(previous!=='tutor'||working===active)mentor.closeOptions()
  if(result.parentElement!==mentor)mentor.querySelector('.conversation').before(result)
  sizeTutor(true)
  const log=$('tutorLog')
  if(!log.dataset.ready||log.dataset.unread)showNewestTurn()
  else updateJump()
 }else side.append(result)
}
function setupAnswer(i,tutor,area){
 const composer=tutor.querySelector('.conversation'),input=$('chatInput'),answer=$('attempt')
 const trace=area.querySelector('table')
 const edit=document.createElement('button')
 edit.id='editAnswer';edit.className='link';edit.textContent='Mi respuesta'
 edit.setAttribute('aria-controls','attempt')
 $('moreTutor').before(edit)
 input.before(answer)
 answer.hidden=true
 answer.placeholder='Escribe aquí tu respuesta…'
 answer.setAttribute('aria-label','Editar mi respuesta')
 const send=$('talkSend')
 const back=document.createElement('button')
 back.className='secondary'
 back.id='finishAnswer'
 back.textContent='Listo'
 back.onclick=()=>editing(false)
 send.after(back)
 function refresh(){
  edit.hidden=answer.hidden&&!answer.value.trim()
  edit.setAttribute('aria-pressed',String(!answer.hidden))
  edit.textContent=answer.hidden?'Mi respuesta':'Volver al chat'
  send.hidden=!answer.hidden
  back.hidden=answer.hidden
  composer.classList.toggle('editingAnswer',!answer.hidden)
 }
 function editing(open){
  answer.hidden=!open
  input.hidden=open
  refresh()
 }
 edit.onclick=()=>{
  const opening=answer.hidden
  editing(opening)
  if(opening)answer.focus({preventScroll:true})
  else input.focus({preventScroll:true})
 }
 tutor.refreshAnswer=refresh
 tutor.editAnswer=editing
 tutor.saveAnswer=()=>{
  if(working>=0||state.pending[i])return
  if(answer.hidden&&input.value.trim()){
   answer.value=input.value
   state.answers[i]=input.value
   delete state.draft[i]
   input.value=''
   save()
  }
  editing(false)
 }
 if(trace){
  const button=document.createElement('button')
  button.id='toggleTrace';button.className='link';button.textContent='Traza'
  button.setAttribute('aria-controls','traceTable')
  button.setAttribute('aria-expanded','false')
  edit.before(button)
  area.id='traceTable'
  area.hidden=true
  area.removeAttribute('data-pane')
  area.querySelector('h3')?.remove()
  trace.setAttribute('aria-label','Traza de la cola y la pila')
  $('tutorLog').before(area)
  tutor.trace=open=>{
   area.hidden=!open
   $('tutorLog').hidden=open
   button.setAttribute('aria-expanded',String(open))
   button.textContent=open?'Cerrar traza':'Traza'
   if(!open)updateJump()
   else $('jumpLatest').hidden=true
  }
  button.onclick=()=>{
   const open=area.hidden
   tutor.closeOptions()
   tutor.trace(open)
  }
 }else area.remove()
 refresh()
}
// WebKit no siempre da el foco a los botones pulsados. Conserva la posición
// del editor al cerrar el teclado si el último gesto fue dentro del chat.
let tutorInteraction=null
modal.addEventListener('close',()=>{tutorInteraction=null})
function rememberTutorTarget(e){
 tutorInteraction=e.target.closest?.('#studySide')||null
}
for(const name of ['pointerdown','focusin','wheel'])modal.addEventListener(name,rememberTutorTarget,{passive:true,capture:true})
function sizeTutor(opening=false){
 const side=$('studySide')
 if(side?.dataset.side!=='tutor'||!modal.open)return
 if(side.parentElement.desk){
  if(side.hidden)return
  side.dataset.short=String(side.clientHeight<480)
  updateJump()
  return
 }
 const viewport=window.visualViewport
 const height=viewport?.height||window.innerHeight
 const header=modal.querySelector('.studyHeader').getBoundingClientRect().height
 const top=Math.max(header+8,parseFloat(getComputedStyle(side).top)||0)
 const reserve=window.innerWidth<=860&&!dock.hidden&&dock.classList.contains('compact')?dock.offsetHeight+12:0
 const available=height-top-10-reserve
 const room=Math.max(240,Math.floor(Math.min(available,window.innerWidth<=860?height*.78:height)))
 side.style.setProperty('--tutor-room',room+'px')
 side.dataset.short=String((side.clientHeight||room)<480)
 if((opening===true||side.contains(document.activeElement)||opening?.type==='resize'&&tutorInteraction===side)&&(!viewport||viewport.scale===1)){
  const bounds=side.getBoundingClientRect()
  const offset=viewport?.offsetTop||0
  const overflow=bounds.bottom-(offset+height-10-reserve)
  if(overflow>0)modal.scrollTop+=overflow
  else if(bounds.top<offset+header&&available>=room)modal.scrollTop+=bounds.top-(offset+header+8)
 }
 updateJump()
}
window.addEventListener('resize',sizeTutor)
window.visualViewport?.addEventListener('resize',sizeTutor)
function updateJump(){
 const log=$('tutorLog'),btn=$('jumpLatest')
 if(!log||!btn||!log.clientHeight)return
 const atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<16
 if(atEnd)delete log.dataset.unread
 btn.hidden=atEnd||log.hidden
 btn.textContent=log.dataset.unread?'Nueva ↓':'Última ↓'
}
function showNewestTurn(){
 const log=$('tutorLog')
 if(!log)return
 if(!log.clientHeight){log.dataset.unread='1';return}
 const last=$('feedback').lastElementChild
 log.scrollTop=last?last.offsetTop:0
 log.dataset.ready='1'
 delete log.dataset.unread
 updateJump()
}
function setupTutor(tutor){
 const log=document.createElement('div'),menu=document.createElement('div')
 const composer=tutor.querySelector('.conversation'),head=tutor.querySelector('.boxTitle')
 log.id='tutorLog';log.tabIndex=0;log.setAttribute('role','region');log.setAttribute('aria-label','Historial del ejercicio')
 log.append($('feedback'),$('tutorTail'))
 log.onscroll=()=>{
  if(log.scrollTop<log.lastPosition)log.followNext=false
  log.lastPosition=log.scrollTop
  updateJump()
 }
 if(window.ResizeObserver){
  const observer=new ResizeObserver(()=>sizeTutor())
  observer.observe($('studySide'))
  modal.addEventListener('close',()=>observer.disconnect(),{once:true})
 }
 menu.id='tutorOptions';menu.hidden=true
 const bar=document.createElement('div')
 bar.className='tutorBar'
 bar.innerHTML='<button class="link" id="jumpLatest" aria-label="Ir al final del chat" hidden>Última ↓</button><button class="link" id="moreTutor" aria-expanded="false" aria-controls="tutorOptions">Opciones</button>'
 bar.prepend($('online'))
 head.querySelector('h3')?.remove()
 const doubt=$('doubt'),controls=doubt.nextElementSibling
 menu.append(doubt,controls,$('speechInfo'),tutor.querySelector('.chatLink'),$('copyQuery').parentElement,head)
 composer.querySelector('h3')?.remove()
 $('chatInput').placeholder='Escribe tu intento o pregunta…'
 $('chatInput').setAttribute('aria-label','Intento o pregunta al tutor')
 $('chatInput').addEventListener('focus',()=>requestAnimationFrame(sizeTutor))
 $('chatInput').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();$('talkSend').click()}
 })
 tutor.prepend(bar,log,menu)
 function options(open){
  tutor.trace?.(false)
  menu.hidden=!open;log.hidden=open
  $('moreTutor').textContent=open?'Volver al chat':'Opciones'
  $('moreTutor').setAttribute('aria-expanded',String(open))
  if(open)$('jumpLatest').hidden=true
  else if(log.dataset.unread)showNewestTurn()
  else updateJump()
 }
 $('moreTutor').onclick=()=>options(menu.hidden)
 $('jumpLatest').onclick=()=>{log.scrollTop=log.scrollHeight;updateJump()}
 $('talkSend').addEventListener('click',()=>options(false))
 tutor.closeOptions=()=>options(false)
}
function updateTutor(i){
 if(!$('response')||active!==i)return
 const busy=state.pending[i]||working===i
 for(const button of modal.querySelectorAll('[data-ask],#getSolution,#talkSend'))button.disabled=!!busy
 if(busy){
  const button=document.createElement('button')
  button.className='secondary'
  button.textContent='Cancelar'
  button.id='cancelTutor'
  button.onclick=()=>{button.disabled=true;cancelTutor(i)}
  $('response').append(button)
 }
 if($('solutionContent')){
  const last=state.history[i]?.findLast(answer=>answer.kind==='solution')
  if($('solutionContent').answer!==last?.a){
   if(reading&&$('solutionContent').contains(reading))stopVoice()
   $('solutionContent').answer=last?.a
   $('solutionContent').innerHTML=last?'<button class="link" id="hearSolution">'+ic('sound')+'Escuchar solución</button>'+visualizeReply(last.a)+supportDetails(last):''
   if(last)$('hearSolution').onclick=e=>voice(last.a,e.currentTarget)
  }
  $('getSolution').textContent=last?'Volver a explicar':'Mostrar solución'
 }
}
function infoButton(title,message){
 const button=document.createElement('button')
 button.className='infoBtn';button.textContent='i';button.title=title
 button.setAttribute('aria-label',title)
 button.onclick=()=>panel(title,'<p>'+h(message)+'</p>')
 return button
}
function layoutExercise(i){
 const top=modal.querySelector('.boxTitle')
 if(!top||!$('attempt'))return
 const actions=modal.querySelector('.actions')
 const close=top.querySelector('[data-close]')
 const header=document.createElement('div')
 header.className='studyHeader'
 const clocks=document.createElement('div')
 clocks.className='clockPair'
 clocks.innerHTML='<div class="pomQuick"><button id="pomoMini" title="Ajustar Pomodoro"></button><button id="pomoToggle"></button></div><div class="taskClock"></div>'
 const taskClock=clocks.querySelector('.taskClock')
 taskClock.append($('mini'),actions.querySelector('[data-run]'))
 taskClock.insertAdjacentHTML('beforeend','<button id="finishTask" class="primary">Finalizar</button>')
 header.append(top,clocks)
 modal.prepend(header)
 $('pomoMini').onclick=clockSettings
 $('pomoToggle').onclick=()=>longReason(prefs())?takeLongRest():toggle()
 $('finishTask').onclick=()=>finishExercise(i)
 const context=modal.querySelector('.source')
 const desc=Array.from(modal.children).find(child=>child.tagName==='P')
 const work=document.createElement('div')
 work.className='workArea'
 const main=document.createElement('div')
 main.className='sheetArea'
 const side=document.createElement('section')
 side.id='studySide'
 modal.append(work)
 work.append(main,side)
 const tabs=document.createElement('div')
 tabs.className='sideTabs'
 const responseArea=document.createElement('div')
 responseArea.dataset.pane='attempt'
 const tutor=modal.querySelector('.mentor')
 if(tutor){
  for(const [name,title] of [['tutor','Tutor'],['solution','Solución']]){
   const button=document.createElement('button')
   button.dataset.sideTab=name;button.textContent=title
   button.onclick=()=>selectSide(name)
   tabs.append(button)
  }
  side.append(tabs)
 }
 side.append(responseArea)
 const end=modal.querySelector('.modalEnd')
 const paper=$('paper')
 if(desc)main.append(desc)
 if(paper)main.append(paper)
 else main.append(context)
 for(const el of modal.querySelectorAll(':scope > h3,:scope > table,:scope > textarea'))responseArea.append(el)
 if(tutor){
  const buttons=tutor.querySelector('.mentorActions')
  const result=$('response')
  tutor.dataset.pane='tutor'
  const solution=document.createElement('div')
  solution.dataset.pane='solution'
  solution.innerHTML='<button class="secondary" id="getSolution">Mostrar solución</button><div id="solutionContent"></div>'
  side.append(tutor,solution)
  $('getSolution').onclick=()=>ask(i,'Muéstrame la solución completa de todo el ejercicio. La solicito expresamente. Justifica cada paso, usa un esquema y termina con una comprobación del resultado.')
  tutor.querySelector('.boxTitle').append(infoButton('Cómo trabaja el tutor','Al pedir ayuda, el tutor recibe todas las caras del ejercicio con tus anotaciones, la duda y el contexto reciente. El tutor del PC autorizado busca ejemplos, apuntes, capturas y fragmentos de clase. Despliega «Material de apoyo» para ver qué recibió. También se incluyen notas relacionadas de este cuaderno y de las clases de EDa. Puedes cancelar mientras responde. El dictado admite 30 segundos y se puede revisar antes de enviarlo.'))
  tutor.querySelector('button[data-pc]')?.remove()
  setupTutor(tutor)
  setupAnswer(i,tutor,responseArea)
  tutor.querySelector('.conversation').before(buttons,result)
  $('tutorOptions').append(end)
 }else side.append(end)
 if(context&&paper)context.remove()
 const tools=document.createElement('div')
 tools.className='workTools'
 tools.append(actions,infoButton('Tiempo de estudio','El reloj del ejercicio descuenta las pausas. Al finalizar verás el tiempo activo y sugerencias. El Pomodoro controla tus bloques de estudio y descanso por separado.'))
 header.after(tools)
 tools.after(work)
 // Al recolocar el área de trabajo, el navegador reinicia el desplazamiento.
 if(paper)paper.querySelector('.sheetScroll').scrollLeft=2*paper.querySelector('.pageInk').getBoundingClientRect().width
 if(paper&&(i!==14||done(14))){
  const similar=document.createElement('button')
  similar.className='subBtn';similar.textContent='Otro similar';similar.id='anotherExercise'
  similar.onclick=()=>chooseSimilar(i)
  actions.insertAdjacentHTML('beforeend',flagButton(i))
  actions.append(similar)
 }
 close.title=tab===4?'Volver a practicar':'Volver al plan'
 selectSide(tutor?state.pending[i]?.kind||'tutor':'attempt')
 if(paper&&tutor){
  setupDesk(work,header,tools,desc,paper,side,tabs)
  paper.querySelector('.sheetScroll').scrollLeft=2*paper.querySelector('.pageInk').getBoundingClientRect().width
 }
 updateTutor(i);paintClocks();showFireplace();dockIn()
}
// El escritorio comparte la misma hoja y conversación en ambas orientaciones.
function setupDesk(work,header,tools,desc,paper,side,tabs){
 work.classList.add('bookDesk')
 tools.id='deskOptions'
 tools.hidden=true
 header.insertAdjacentHTML('beforeend','<div id="deskTabs"><button id="openTutor">'+ic('talk')+'Tutor</button></div><button id="deskMenu" aria-label="Más opciones del ejercicio" aria-expanded="false" aria-controls="deskOptions">•••</button>')
 const menu=$('deskMenu')
 const title=header.querySelector('h2')
 const source=document.createElement('small')
 title.after(source)
 const heading=document.createElement('div')
 title.before(heading)
 heading.append(title,source)
 const files=document.createElement('div')
 files.id='deskFiles'
 if(desc)tools.append(desc)
 tools.append(files)
 function options(show){
  tools.hidden=!show
  menu.setAttribute('aria-expanded',String(show))
 }
 menu.onclick=()=>options(tools.hidden)
 header.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))options(false)})
 work.addEventListener('pointerdown',()=>{if(!tools.hidden)options(false)})
 tools.addEventListener('click',e=>{
  if(e.target.closest('.actions button')&&!e.target.closest('#read,.difficultyFlag'))options(false)
 })
 const grip=document.createElement('div')
 grip.id='deskGrip'
 grip.tabIndex=0
 grip.setAttribute('role','separator')
 grip.setAttribute('aria-label','Tamaño del panel de estudio')
 grip.setAttribute('aria-controls','studySide')
 side.before(grip)
 tabs.insertAdjacentHTML('beforeend','<button id="hidePanel" aria-label="Ocultar panel" title="Ocultar panel">'+ic('close')+'</button>')
 let restore=false
 function visible(open){
  if(!open&&!side.hidden){
   if(reading&&side.contains(reading))stopVoice()
   recognition?.stop()
   if(tape?.state==='recording')tape.stop()
  }
  work.classList.toggle('solo',!open)
  side.hidden=grip.hidden=!open
  $('deskTabs').hidden=open
  $('inkTutor')?.setAttribute('aria-pressed',String(open&&side.dataset.side==='tutor'))
  if(open)sizeTutor()
 }
 const desk=work.desk={
  open(){visible(true)},
  full(on){
   options(false)
   if(on){restore=!side.hidden;visible(false)}
   else visible(restore)
  }
 }
 $('hidePanel').onclick=()=>{
  visible(false)
  const target=currentPaper.view.expanded()?$('inkTutor'):$('openTutor')
  target.focus({preventScroll:true})
 }
 $('openTutor').onclick=()=>selectSide('tutor')

 function adjust(value){
  const stacked=window.innerWidth<920
  const extent=stacked?work.clientHeight:work.clientWidth
  const min=stacked?344:330,max=Math.max(min,Math.floor(extent*(stacked ? .65 : .52)))
  const size=Math.round(Math.max(min,Math.min(max,value??(stacked?side.clientHeight:side.clientWidth))))
  if(value!==undefined)work.style.setProperty(stacked?'--panelH':'--panelW',size+'px')
  grip.setAttribute('aria-orientation',stacked?'horizontal':'vertical')
  grip.setAttribute('aria-valuemin',min)
  grip.setAttribute('aria-valuemax',max)
  grip.setAttribute('aria-valuenow',size)
 }
 grip.onpointerdown=e=>{if(e.isPrimary&&e.button===0)grip.setPointerCapture(e.pointerId)}
 grip.onpointermove=e=>{
  if(!grip.hasPointerCapture(e.pointerId))return
  const bounds=work.getBoundingClientRect()
  adjust(window.innerWidth<920?bounds.bottom-e.clientY-10:bounds.right-e.clientX-10)
 }
 grip.onkeydown=e=>{
  const stacked=window.innerWidth<920
  const delta=stacked?{ArrowUp:32,ArrowDown:-32}:{ArrowLeft:32,ArrowRight:-32}
  if(!delta[e.key])return
  e.preventDefault()
  adjust((stacked?side.clientHeight:side.clientWidth)+delta[e.key])
 }
 grip.ondblclick=()=>{work.style.removeProperty('--panelW');work.style.removeProperty('--panelH');adjust()}
 if(window.ResizeObserver){
  const observer=new ResizeObserver(()=>{if(!side.hidden)adjust()})
  observer.observe(side)
  modal.addEventListener('close',()=>observer.disconnect(),{once:true})
 }else adjust()
 paper.refreshDesk=()=>{
  source.textContent=paper.querySelector('.ref strong').textContent.split(' · ').slice(0,3).join(' · ')
  files.replaceChildren(...paper.querySelectorAll(':scope > .ref,:scope > .pngActions'))
  $('inkScreen').insertAdjacentHTML('beforebegin','<button id="inkTutor" title="Tutor" aria-label="Tutor">'+ic('talk')+'</button>')
  window.installVoiceButton?.(work)
  $('inkTutor').onclick=()=>!side.hidden&&side.dataset.side==='tutor'?visible(false):selectSide('tutor')
  $('inkTutor').setAttribute('aria-pressed',String(!side.hidden&&side.dataset.side==='tutor'))
  const status=paper.querySelector('.questionStatus')
  if(status){
   const locate=document.createElement('button')
   locate.className='link locateSource'
   locate.textContent='Buscar enunciado'
   locate.onclick=()=>$('addQuestion').click()
   status.after(locate)
  }
 }
 paper.refreshDesk()
 fitDesk()
 visible(window.innerWidth>=920||!!state.pending[active])
}
function fitDesk(){
 const view=window.visualViewport
 if(!modal.querySelector('.bookDesk')||view&&view.scale!==1)return
 const height=view?.height||window.innerHeight||document.documentElement.clientHeight
 modal.style.setProperty('--deskHeight',height+'px')
 modal.style.setProperty('--deskTop',(view?.offsetTop||0)+'px')
 modal.classList.toggle('lowDesk',height<570)
}
window.addEventListener('resize',fitDesk)
window.visualViewport?.addEventListener('resize',fitDesk)
window.visualViewport?.addEventListener('scroll',fitDesk)
modal.addEventListener('cancel',e=>{
 if($('deskOptions')&&!$('deskOptions').hidden){
  e.preventDefault()
  $('deskMenu').click()
  $('deskMenu').focus()
 }
})
let firePlayer,fireGeneration=0,fireReady=false,firePaused=false,fireClip
function lightFire(generation){
 const video=document.createElement('video')
 video.id='fireVideo';video.muted=true;video.loop=true;video.playsInline=true
 video.setAttribute('aria-hidden','true');video.tabIndex=-1
 document.body.prepend(video)
 const warn=()=>{if(generation===fireGeneration)notify('No se pudo reproducir la fogata. Prueba YouTube en Ambiente.')}
 video.onerror=warn
 fireClip??=fetch('/brasa.b64',{headers:{'X-EDA-Account':accountScope}}).then(async response=>{
  if(!response.ok)throw Error()
  return 'data:video/mp4;base64,'+await response.text()
 }).catch(error=>{fireClip=null;throw error})
 fireClip.then(src=>{
  if(generation!==fireGeneration||!video.isConnected)return
  video.src=src
  firePlayer={playVideo:()=>video.play().catch(e=>{if(e.name!=='AbortError')warn()}),pauseVideo:()=>video.pause(),destroy:()=>{video.pause();video.removeAttribute('src');video.load()}}
  fireReady=true;firePaused=true;fireVisibility()
 }).catch(warn)
}
function fireVisibility(){
 if(!state.fireplace)return
 if(!fireReady){
  if(!document.hidden&&!$('fireVideo'))showFireplace()
  return
 }
 if(document.hidden===firePaused)return
 firePaused=document.hidden
 if(firePaused)firePlayer.pauseVideo()
 else firePlayer.playVideo()
}
document.addEventListener('visibilitychange',fireVisibility)
function showFireplace(){
 const old=$('fireVideo')
 document.documentElement.classList.toggle('warm',!!state.fireplace)
 window.refreshFireCanvas?.()
 const light=state.fireMode!=='youtube'
 if(!state.fireplace||old&&light!==(old.tagName==='VIDEO')){
  fireGeneration++
  fireReady=firePaused=false
  firePlayer?.destroy?.();firePlayer=null;old?.remove()
  if(!state.fireplace)return
 }
 // El diálogo se reconstruye en cada ejercicio. El vídeo se queda en el fondo de la página.
 if(old?.isConnected||document.hidden)return
 if(light)return lightFire(++fireGeneration)
 const frame=document.createElement('iframe')
 const generation=++fireGeneration
 frame.id='fireVideo';frame.title='Chimenea de Navidad';frame.allow='autoplay; encrypted-media; fullscreen'
 frame.tabIndex=-1;frame.setAttribute('aria-hidden','true')
 frame.referrerPolicy='strict-origin-when-cross-origin'
 frame.src=ytInfo(hearth).embed+'&autoplay=1&mute=1&loop=1&playlist=xIarzZ3xSM4&enablejsapi=1&origin='+encodeURIComponent(location.origin)
 document.body.prepend(frame)
 youtube().then(YT=>{
  if(generation!==fireGeneration||!frame.isConnected)return
  firePlayer=new YT.Player(frame,{events:{
   onReady:event=>{
    if(generation!==fireGeneration)return
    firePlayer=event.target;fireReady=true;fireVisibility()
   },
   onError:()=>{if(generation===fireGeneration)notify('YouTube no ha podido reproducir la chimenea.')}
  }})
 }).catch(()=>{})
}
modal.addEventListener('close',paintClocks)
async function renderClasses(){
 if($('classScreen')){refreshClassNotes();return}
 $('page').innerHTML='<div class="classLayout"><section><div class="boxTitle"><h2>Mis clases</h2><button class="secondary" id="uploadVideo">Subir vídeo</button></div><div id="classList"></div><video controls playsinline preload="metadata" id="classScreen"></video><p id="classStatus" role="status">Cargando clases…</p></section><section class="box classNotes"><div class="boxTitle"><h2>Apuntes</h2><button id="timestamp" class="secondary">+ Tiempo</button></div><textarea aria-label="Apuntes de clase" id="classText" placeholder="Anota lo que quieres recordar…"></textarea><div id="marks"></div></section></div>'
 const video=$('classScreen')
 const area=$('classText')
 const status=$('classStatus')
 if(hosted){
  $('uploadVideo').hidden=true
  await addDriveControls(status)
  const info=await sessionInfo
  if(!video.isConnected)return
  if(!info.drive){
   video.hidden=true
   area.closest('.classNotes').hidden=true
   if(info.configured)status.textContent='Conecta Drive para subir tus vídeos y tomar apuntes mientras los ves.'
   else status.textContent=''
   return
  }
  $('uploadVideo').hidden=false
 }
 $('uploadVideo').onclick=()=>uploadFiles(true)
 $('timestamp').onclick=()=>{
  const text='['+timeText(video.currentTime)+'] '
  area.setRangeText(text,area.selectionStart,area.selectionEnd,'end')
  area.dispatchEvent(new Event('input'));area.focus()
 }
 area.oninput=()=>{
  if(!video.dataset.key)return
  state.classNotes??={}
  state.classNotes[video.dataset.key]=area.value
  save();showMarks()
 }
 area.maxLength=60000
 api('files').then(({files})=>{
  if(!video.isConnected)return
  const videos=files.filter(item=>/\.(mp4|mov|webm)$/i.test(item.path))
  status.textContent=videos.length?'':hosted?'Sin clases en esta cuenta.':'Sube un vídeo para comenzar.'
  function play(item,btn){
   video.dataset.key=item.hash
   video.src=filePath(item)
   for(const b of $('classList').children)b.setAttribute('aria-pressed',String(b===btn))
   video.onerror=()=>{status.textContent='El navegador no puede abrir este vídeo.'}
   video.onloadedmetadata=()=>{status.textContent=''}
   area.value=state.classNotes?.[item.hash]||''
   showMarks()
  }
  const subjects=[...new Set(videos.map(f=>f.path.split('/')[0]))].sort()
  const select=document.createElement('select')
  select.setAttribute('aria-label','Asignatura de las clases')
  for(const name of subjects)select.add(new Option(name,name))
  if(subjects.length)$('classList').before(select)
  function showClasses(){
   $('classList').replaceChildren()
   for(const item of videos.filter(f=>f.path.split('/')[0]===select.value)){
   const b=document.createElement('button')
   b.textContent=item.path.split('/').pop().replace(/\.[^.]+$/,'')
   b.onclick=()=>play(item,b)
   $('classList').append(b)
  }
   $('classList').firstChild?.click()
  }
  select.onchange=showClasses
  if(videos.length)showClasses()
  else{
   video.hidden=area.closest('.classNotes').hidden=true
   area.disabled=$('timestamp').disabled=true
  }
 }).catch(()=>{status.textContent='No se pudo abrir la lista de clases.'})
}
function refreshClassNotes(){
 const area=$('classText')
 if(!area||document.activeElement===area)return
 area.value=state.classNotes?.[$('classScreen').dataset.key]||''
 showMarks()
}
function showMarks(){
 $('marks').replaceChildren()
 for(const match of $('classText').value.matchAll(/\[(\d+):([0-5]\d)\]/g)){
  const b=document.createElement('button')
  b.className='secondary';b.textContent=match[0].slice(1,-1)
  b.onclick=()=>{$('classScreen').currentTime=Number(match[1])*60+Number(match[2])}
  $('marks').append(b)
 }
}
function uploadFiles(videoOnly=false){
 const picker=document.createElement('input')
 picker.type='file';picker.multiple=true
 picker.accept=videoOnly?'video/mp4,video/webm,video/quicktime':'.mp4,.mov,.webm,.pdf,.png,.jpg,.jpeg,.txt,.md,.java,.mp3,.wav,.m4a,.srt'
 picker.onchange=async()=>{
  const status=videoOnly?$('classStatus'):$('fileStatus')
  try{
   const subject=prompt('Asignatura para estos archivos',document.querySelector('[aria-label="Asignatura de las clases"]')?.value||$('group')?.value||'EDa')?.trim()
   if(!subject)return
   if(!/^[\p{L}\p{N} ._()-]{1,60}$/u.test(subject))throw Error('Indica una asignatura de hasta 60 caracteres, sin barras.')
   for(const file of picker.files){
    status.textContent='Subiendo '+file.name+'…'
    await storeFile(file,subject,status)

   }
   if(videoOnly){$('page').replaceChildren();renderClasses()}else cloudLibrary()
  }catch(error){status.textContent=error.message}
 }
 picker.click()
}
applyPomodoro()
theme()
render()
if(state.fireplace)showFireplace()
if(hosted){
 const entry=new URL(location.href)
 if(entry.searchParams.get('enunciados')==='1'||sessionStorage.getItem('eda-open-questions')==='1'){
  sessionStorage.removeItem('eda-open-questions')
  entry.searchParams.delete('enunciados')
  history.replaceState(history.state,'',entry)
  questionImportPanel()
 }
}

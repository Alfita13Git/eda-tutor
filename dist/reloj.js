const phases=['Estudio','Pausa corta','Pausa larga']
const defaultPomodoro={minutes:[25,5,15],rounds:4,rule:'both',longMinutes:50,longTasks:3,perExercise:true,worked:0,finished:[],ready:'',sound:false,autoRest:false,autoWork:false,count:0}
function prefs(){
 const p={...defaultPomodoro,...state.pomodoro}
 if(!['both','time','tasks','blocks'].includes(p.rule))p.rule='both'
 if(!Array.isArray(p.finished))p.finished=[]
 if(!Number.isFinite(p.worked)||p.worked<0)p.worked=0
 // Las versiones anteriores guardaban sound=true incluso sin tocar los ajustes.
 p.sound=p.soundOptIn===true&&p.sound===true
 return p
}
function timeText(seconds){
 const t=Math.max(0,Math.floor(seconds))
 return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
}
function applyPomodoro(){
 const config=prefs()
 document.querySelectorAll('[data-min]').forEach((button,index)=>{
  button.dataset.min=config.minutes[index]
  button.title=phases[index]+' · '+config.minutes[index]+' min'
 })
}
function clockSettings(){
 const config=prefs()
 const input=(key,title,value,max)=>'<label>'+title+'<input type="number" inputmode="numeric" name="'+key+'" min="1" max="'+max+'" required value="'+Number(value)+'"></label>'
 const flags=['perExercise','sound','autoRest','autoWork']
 const check=(key,title)=>'<label class="option"><input type="checkbox" name="'+key+'" '+(config[key]?'checked':'')+'>'+title+'</label>'
 panel('Ajustes de Pomodoro','<form id="pomForm"><div class="durations phases">'+phases.map((title,index)=>input('phase'+index,title+' (min)',config.minutes[index],180)).join('')+'</div>'+
  '<fieldset class="restRule"><legend>¿Cuándo toca una pausa larga?</legend><select name="rule" aria-label="Criterio para la pausa larga"><option value="both">Minutos o ejercicios</option><option value="time">Solo por minutos</option><option value="tasks">Solo por ejercicios</option><option value="blocks">Por bloques de Pomodoro</option></select>'+
  '<div class="durations">'+input('longMinutes','Minutos',config.longMinutes,480)+input('longTasks','Ejercicios',config.longTasks,50)+input('rounds','Bloques de estudio',config.rounds,12)+'</div>'+
  check('perExercise','Minutos por ejercicio')+'<small id="restPreview" aria-live="polite"></small></fieldset>'+
  check('sound','Avisar con sonido')+check('autoRest','Iniciar descansos automáticamente')+check('autoWork','Reanudar el estudio después de descansar')+'<div class="pngActions"><button class="primary">Guardar</button><button type="button" class="secondary" id="restorePom">Restablecer</button></div></form>')
 const form=$('pomForm'),el=form.elements
 function preview(){
  const rule=el.rule.value,byTime=['both','time'].includes(rule),byTasks=['both','tasks'].includes(rule)
  for(const [key,show] of Object.entries({longMinutes:byTime,perExercise:byTime,longTasks:byTasks,rounds:rule==='blocks'})){
   el[key].disabled=!show;el[key].parentElement.hidden=!show
  }
  const goals=[]
  if(byTime)goals.push((el.longMinutes.value||'…')+(el.perExercise.checked?' min en un ejercicio':' min acumulados'))
  if(byTasks)goals.push((el.longTasks.value||'…')+(el.longTasks.value==='1'?' ejercicio':' ejercicios'))
  if(rule==='blocks')goals.push((el.rounds.value||'…')+' bloques')
  $('restPreview').textContent='Descansa '+(el.phase2.value||'…')+' min tras '+goals.join(' o ')+(rule==='both'?', lo que ocurra antes.':'.')+(byTime?' Si sigues escribiendo, tú eliges cuándo parar.':'')
 }
 el.rule.value=config.rule;form.oninput=preview;form.onchange=preview;preview()
 $('restorePom').onclick=()=>{
  defaultPomodoro.minutes.forEach((value,i)=>el['phase'+i].value=value)
  for(const key of ['rule','longMinutes','longTasks','rounds'])el[key].value=defaultPomodoro[key]
  for(const key of flags)el[key].checked=defaultPomodoro[key]
  preview()
 }
 form.onsubmit=event=>{
  event.preventDefault()
  const minutes=phases.map((_,i)=>Number(el['phase'+i].value))
  const index=Math.max(0,phases.indexOf(timer.kind))
  if(minutes[index]!==config.minutes[index]&&!choose(minutes[index],phases[index]))return
  const changed={...bankWork(),minutes,rule:el.rule.value}
  for(const key of ['longMinutes','longTasks','rounds'])if(!el[key].disabled)changed[key]=Number(el[key].value)
  for(const key of flags)changed[key]=el[key].checked
  changed.soundOptIn=changed.sound
  state.pomodoro=changed
  applyPomodoro();save();tick();toolsBox.close()
 }
}
// Los dos relojes pueden correr a la vez. Contamos la unión de sus intervalos
// y guardamos un corte solo al iniciar, pausar o terminar, nunca en cada tick.
function workMs(p,now=Date.now()){
 const from=p.checkpoint||0
 const exercise=state.sessionTime?.since
 const a=exercise?Math.max(from,exercise):now
 const end=timer.kind==='Estudio'&&timer.end?Math.min(now,timer.end):0
 const start=Math.max(from,timer.started||timer.end-timer.len*1000)
 return p.worked+Math.max(0,now-a)+Math.max(0,Math.min(end,a)-start)
}
function bankWork(){
 const p=prefs(),now=Date.now()
 p.worked=workMs(p,now);p.checkpoint=now
 state.pomodoro=p
 return p
}
function restMinutes(p){
 const session=state.sessionTime
 const ms=p.perExercise&&session?elapsedExercise(session)-(session.restBase||0):workMs(p)
 return Math.max(0,Math.floor(ms/60000))
}
function longReason(p){
 if(p.ready)return p.ready
 if((p.rule==='time'||p.rule==='both')&&restMinutes(p)>=p.longMinutes)return 'Tiempo de estudio cumplido'
 if((p.rule==='tasks'||p.rule==='both')&&p.finished.length>=p.longTasks)return 'Objetivo de ejercicios cumplido'
 return ''
}
function restProgress(p){
 if(longReason(p))return 'Pausa larga disponible · '+p.minutes[2]+' min'
 if(p.rule==='blocks')return 'Bloque '+(p.count%p.rounds+1)+' de '+p.rounds
 const goals=[]
 if(p.rule!=='tasks')goals.push(restMinutes(p)+'/'+p.longMinutes+' min'+(p.perExercise&&state.sessionTime?' en este ejercicio':''))
 if(p.rule!=='time')goals.push(p.finished.length+'/'+p.longTasks+' ejercicios')
 return 'Pausa larga · '+goals.join(' o ')
}
function startPhase(){
 const p=bankWork(),session=state.sessionTime
 if(timer.kind!=='Estudio'&&session?.since){
  session.ms=elapsedExercise(session);session.since=0
 }
 if(timer.kind==='Pausa larga'&&!timer.claimed){
  timer.claimed=true
  p.ready='';p.worked=0;p.finished=[];p.count=0
  if(session)session.restBase=session.ms
 }
 timer.started=Date.now();timer.end=timer.started+timer.left*1000
}
function setPhase(index,run){
 const len=prefs().minutes[index]*60
 timer={kind:phases[index],len,left:len,id:-1,end:0}
 if(run)startPhase()
 persist()
}
function offerLongRest(reason,run){
 const p=bankWork()
 p.ready=reason
 setPhase(2,run)
 notify(run?'Pausa larga iniciada · '+p.minutes[2]+' min':'Has ganado una pausa larga de '+p.minutes[2]+' min')
}
function takeLongRest(){
 if(!longReason(prefs()))return
 bankWork();setPhase(2,true);tick()
}
function checkStudyGoal(){
 if(timer.kind!=='Estudio'||!timer.end||timer.end<=Date.now()||state.sessionTime)return
 const p=prefs(),reason=longReason(p)
 if(reason)offerLongRest(reason,p.autoRest)
}
function onPomodoroEnd(){
 const p=bankWork(),wasStudy=timer.kind==='Estudio'
 if(wasStudy)p.count++
 const reason=longReason(p)||(wasStudy&&p.rule==='blocks'&&p.count%p.rounds===0?'Bloques completados':'')
 if(reason){
  offerLongRest(reason,p.autoRest&&(!state.sessionTime?.since||p.rule==='blocks'))
  return
 }
 const next=wasStudy?1:0
 setPhase(next,wasStudy?p.autoRest:p.autoWork)
 notify('Bloque terminado · '+timer.kind+' de '+p.minutes[next]+' min')
}
function creditExercise(i,reason=''){
 const p=bankWork()
 if(!p.finished.includes(i))p.finished=[...p.finished,i]
 reason=reason||longReason(p)
 if(reason){
  offerLongRest(reason,p.autoRest&&!state.sessionTime?.since)
  tick()
 }else paintClocks()
}
function markForRest(i){
 if(state.sessionTime?.id===i){recordExercise(i,true);return}
 // Finalizar y marcar como hecha son dos acciones sobre el mismo intento.
 const last=state.timings?.findLast(x=>x.id===i)
 if(!last?.credited)creditExercise(i)
}
function elapsedExercise(session){
 return session.ms+(session.since?Math.max(0,Date.now()-session.since):0)
}
function leaveRunningRest(){
 if(timer.kind==='Estudio'||!timer.end)return true
 if(!confirm('¿Terminar el descanso y volver al ejercicio?'))return false
 bankWork();setPhase(0,false);tick()
 return true
}
function startExercise(i){
 const current=state.sessionTime
 if(current?.id===i){
  if(!current.since)toggleExercise(i)
  return
 }
 if(!leaveRunningRest())return
 if(current){
  if(!confirm('¿Guardar el tiempo de «'+tasks[current.id][4]+'» y comenzar este ejercicio?'))return
  recordExercise(current.id)
 }
 const p=bankWork()
 if(p.perExercise)p.worked=0
 state.sessionTime={id:i,ms:0,since:Date.now(),target:tasks[i][2]*60}
 save();paintClocks()
}
function toggleExercise(i){
 const session=state.sessionTime
 if(session?.id!==i){startExercise(i);return}
 if(!session.since&&!leaveRunningRest())return
 bankWork()
 if(session.since){session.ms=elapsedExercise(session);session.since=0}
 else session.since=Date.now()
 save();paintClocks()
}
function recordExercise(i,completed=false){
 if(state.sessionTime?.id!==i)return
 const p=bankWork(),reason=longReason(p)
 const seconds=Math.round(elapsedExercise(state.sessionTime)/1000)
 const result={id:i,credited:completed,seconds,target:state.sessionTime.target,when:Date.now()}
 state.timings=[...(state.timings||[]),result].slice(-200)
 delete state.sessionTime
 if(p.perExercise)p.worked=0
 if(completed)creditExercise(i,reason)
 else if(reason&&!p.ready)offerLongRest(reason,false)
 save();paintClocks()
 return result
}
function speedTip(i){
 const tips=[
 'Dibuja solo el frente de la cola y la cima de la pila. Usa una fila por vuelta y escribe la salida justo después de cada extracción.',
 'Antes de simular, señala si sale la prioridad mayor o menor. Numera las llegadas para resolver empates sin rehacer la cola.',
 'Define k como el número de vueltas. Escribe el coste de una vuelta y cuenta aparte la última comprobación del bucle.',
 'Ordena los vecinos una sola vez. Marca cada vértice al descubrirlo y anota la cola o la pila después de cada expansión.',
 'Anota las alturas desde las hojas. Al encontrar el primer desequilibrio, identifica los dos pasos hacia el nodo insertado antes de girar.',
 'Escribe la firma y el valor que devuelves. Después recorre las aristas y comprueba la dirección antes de visitar el vecino.',
 'Empieza por el árbol vacío. Define en una frase qué devuelve cada llamada y combina los resultados de izquierda y derecha.',
 'Haz una traza de tres elementos antes de programar. Comprueba qué estructura debe conservar el orden inicial.'
 ]
 return tips[tasks[i][3]]||tips[0]
}
function finishExercise(i,mark=false){
 const result=recordExercise(i,true)
 if(!result)return
 if(mark){state.done[i]=true;recordDay(i);save();render()}
 const delta=result.seconds-result.target
 const previous=state.timings.slice(0,-1).reverse().find(x=>x.id===i)
 const config=prefs(),reward=longReason(config)
 const resting=timer.kind==='Pausa larga'&&timer.end
 const restCard='<div class="restCard"><strong>'+(resting?'Pausa larga en curso':reward?'¡Pausa larga conseguida!':h(restProgress(config)))+'</strong>'+
  (reward?'<button class="primary" id="takeRest">'+(done(i)?'Descansar ':'Marcar hecha y descansar ')+config.minutes[2]+' min</button>':'')+'</div>'
 panel('Tiempo del ejercicio','<p>'+h(tasks[i][4])+'</p><div class="timeResult"><strong>'+timeText(result.seconds)+'</strong><span>Objetivo '+timeText(result.target)+'</span><span>'+(delta===0?'En el tiempo previsto':timeText(Math.abs(delta))+(delta>0?' por encima':' por debajo'))+'</span></div>'+
 restCard+(previous?'<p>Intento anterior · '+timeText(previous.seconds)+'</p>':'')+
 (sheets[i]?.length&&i!==14?flagButton(i):'')+'<details class="advice"><summary>Cómo ganar tiempo</summary><p>'+h(speedTip(i))+'</p>'+(sheets[i]?.length&&$('feedback')?'<button class="secondary" id="coachSpeed">Analizar mi intento con el tutor</button>':'')+'</details><div class="pngActions"><button class="secondary" data-dismiss>Revisar</button><button id="leaveTask" class="primary">'+(mark||done(i)?(tab===4?'Volver a practicar':'Volver al plan'):'Marcar hecha y salir')+'</button></div>')
 if($('takeRest'))$('takeRest').onclick=()=>{takeLongRest();$('leaveTask').click()}
 $('leaveTask').onclick=()=>{
  if(!done(i)){state.done[i]=true;recordDay(i);save();render()}
  toolsBox.close();modal.close()
 }
 if($('coachSpeed'))$('coachSpeed').onclick=()=>{
  toolsBox.close();selectSide('tutor')
  ask(i,'He tardado '+result.seconds+' segundos para un objetivo de '+result.target+'. Analiza el intento y dame dos consejos concretos para tardar menos. Evita inventar en qué gasté el tiempo.')
 }
}
function paintClocks(){
 const session=state.sessionTime
 const same=session?.id===active
 const remaining=session?session.target-Math.floor(elapsedExercise(session)/1000):0
 const countdown=(remaining<0?'+':'')+timeText(Math.abs(remaining))
 const label=same?(session.since?'Pausar':'Reanudar'):'Empezar'
 const drawingTime=$('drawingTime')
 if(drawingTime&&currentPaper?.view?.expanded()){
  const clocks=[timer.end?timeText(timer.left):'',same?countdown:''].filter(Boolean).join(' · ')
  if(drawingTime.hidden===!!clocks)drawingTime.hidden=!clocks
  drawingTime.title=timer.end&&same?'Pomodoro y ejercicio':same?'Ejercicio':'Pomodoro'
  setClockText('drawingTime',clocks)
 }
 if(modal.open&&tasks[active]&&$('mini')){
  setClockText('mini',same?countdown:timeText(tasks[active][2]*60))
  $('mini').classList.toggle('over',same&&remaining<0)
  setClockText('runLabel',label)
  if($('finishTask')&&$('finishTask').disabled!==!same)$('finishTask').disabled=!same
 }
 const p=prefs(),reward=!!longReason(p)
 if($('pomoMini')){
  setClockText('pomoMini',reward?'Pausa larga · '+p.minutes[2]+' min':timer.kind+' · '+timeText(timer.left))
  setClockText('pomoToggle',reward?'Descansar':timer.end?'Pausar':'Iniciar')
  $('pomoToggle').classList.toggle('earned',reward)
  const title=reward?'Iniciar pausa larga':timer.end?'Pausar Pomodoro':'Activar Pomodoro'
  if($('pomoToggle').title!==title)$('pomoToggle').title=title
 }
 if($('runningTask')){
  const hidden=!session||modal.open
  if($('runningTask').hidden!==hidden)$('runningTask').hidden=hidden
  if(!hidden)setClockText('runningTask',tasks[session.id][4]+' · '+countdown)
 }
 if($('pomoProgress'))setClockText('pomoProgress',restProgress(p))
 if($('claimRest'))$('claimRest').hidden=!reward||timer.kind==='Pausa larga'
}
$('custom').onclick=clockSettings
$('timerNote').insertAdjacentHTML('beforebegin','<small id="pomoProgress"></small><button class="secondary" id="claimRest" hidden>Iniciar pausa larga</button>')
$('claimRest').onclick=takeLongRest
$('strip').insertAdjacentHTML('beforebegin','<button class="secondary" id="runningTask" hidden></button>')
$('runningTask').onclick=()=>{if(state.sessionTime)launchTask(state.sessionTime.id)}
applyPomodoro()
tick()

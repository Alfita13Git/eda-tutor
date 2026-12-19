const phases=['Estudio','Pausa corta','Pausa larga']
const defaultPomodoro={minutes:[25,5,15],rounds:4,sound:false,autoRest:false,autoWork:false,count:0}
function prefs(){
 const p={...defaultPomodoro,...state.pomodoro}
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
 const input=(key,title,value,max)=>'<label>'+title+'<input type="number" name="'+key+'" min="1" max="'+max+'" required value="'+Number(value)+'"></label>'
 const check=(key,title)=>'<label class="option"><input type="checkbox" name="'+key+'" '+(config[key]?'checked':'')+'>'+title+'</label>'
 panel('Ajustes de Pomodoro','<form id="pomForm"><div class="durations">'+phases.map((title,index)=>input('phase'+index,title+' (min)',config.minutes[index],180)).join('')+input('rounds','Bloques hasta la pausa larga',config.rounds,12)+'</div>'+check('sound','Avisar con sonido')+check('autoRest','Iniciar descansos automáticamente')+check('autoWork','Reanudar el estudio después de descansar')+'<div class="pngActions"><button class="primary">Guardar</button><button type="button" class="secondary" id="restorePom">Restablecer</button></div></form>')
 const form=$('pomForm')
 $('restorePom').onclick=()=>{
  defaultPomodoro.minutes.forEach((value,i)=>form.elements['phase'+i].value=value)
  form.elements.rounds.value=4
  for(const key of ['sound','autoRest','autoWork'])form.elements[key].checked=defaultPomodoro[key]
 }
 form.onsubmit=event=>{
  event.preventDefault()
  const changed={minutes:phases.map((_,i)=>Number(form.elements['phase'+i].value)),rounds:Number(form.elements.rounds.value),count:config.count}
  for(const key of ['sound','autoRest','autoWork'])changed[key]=form.elements[key].checked
  changed.soundOptIn=changed.sound
  const index=Math.max(0,phases.indexOf(timer.kind))
  if(changed.minutes[index]!==config.minutes[index]&&!choose(changed.minutes[index],phases[index]))return
  state.pomodoro=changed
  applyPomodoro();save();tick();toolsBox.close()
 }
}
function onPomodoroEnd(){
 const config=prefs()
 const wasStudy=timer.kind==='Estudio'
 if(wasStudy)config.count++
 const next=wasStudy?(config.count%config.rounds===0?2:1):0
 state.pomodoro=config
 const len=config.minutes[next]*60
 timer={kind:phases[next],len,left:len,id:-1,end:(wasStudy?config.autoRest:config.autoWork)?Date.now()+len*1000:0}
 persist()
 notify('Bloque terminado · '+timer.kind+' de '+config.minutes[next]+' min')
}
function elapsedExercise(session){
 return session.ms+(session.since?Math.max(0,Date.now()-session.since):0)
}
function startExercise(i){
 const current=state.sessionTime
 if(current?.id===i){
  if(!current.since)toggleExercise(i)
  return
 }
 if(current){
  if(!confirm('¿Guardar el tiempo de «'+tasks[current.id][4]+'» y comenzar este ejercicio?'))return
  recordExercise(current.id)
 }
 state.sessionTime={id:i,ms:0,since:Date.now(),target:tasks[i][2]*60}
 save();paintClocks()
}
function toggleExercise(i){
 const session=state.sessionTime
 if(session?.id!==i){startExercise(i);return}
 if(session.since){session.ms=elapsedExercise(session);session.since=0}
 else session.since=Date.now()
 save();paintClocks()
}
function recordExercise(i){
 if(state.sessionTime?.id!==i)return
 const seconds=Math.round(elapsedExercise(state.sessionTime)/1000)
 const result={id:i,seconds,target:state.sessionTime.target,when:Date.now()}
 state.timings=[...(state.timings||[]),result].slice(-200)
 delete state.sessionTime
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
 const result=recordExercise(i)
 if(!result)return
 if(mark){state.done[i]=true;recordDay(i);save();render()}
 const delta=result.seconds-result.target
 const previous=state.timings.slice(0,-1).reverse().find(x=>x.id===i)
 panel('Tiempo del ejercicio','<p>'+h(tasks[i][4])+'</p><div class="timeResult"><strong>'+timeText(result.seconds)+'</strong><span>Objetivo '+timeText(result.target)+'</span><span>'+(delta===0?'En el tiempo previsto':timeText(Math.abs(delta))+(delta>0?' por encima':' por debajo'))+'</span></div>'+
 (previous?'<p>Intento anterior · '+timeText(previous.seconds)+'</p>':'')+
 (sheets[i]?.length&&i!==14?flagButton(i):'')+'<details class="advice"><summary>Cómo ganar tiempo</summary><p>'+h(speedTip(i))+'</p>'+(sheets[i]?.length&&$('feedback')?'<button class="secondary" id="coachSpeed">Analizar mi intento con el tutor</button>':'')+'</details><div class="pngActions"><button class="secondary" data-dismiss>Revisar</button><button id="leaveTask" class="primary">'+(mark||done(i)?(tab===4?'Volver a practicar':'Volver al plan'):'Marcar hecha y salir')+'</button></div>')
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
 if($('pomoMini')){
  setClockText('pomoMini',timer.kind+' · '+timeText(timer.left))
  setClockText('pomoToggle',timer.end?'Pausar':'Iniciar')
  const title=timer.end?'Pausar Pomodoro':'Activar Pomodoro'
  if($('pomoToggle').title!==title)$('pomoToggle').title=title
 }
 if($('runningTask')){
  const hidden=!session||modal.open
  if($('runningTask').hidden!==hidden)$('runningTask').hidden=hidden
  if(!hidden)setClockText('runningTask',tasks[session.id][4]+' · '+countdown)
 }
 if($('pomoProgress'))setClockText('pomoProgress','Bloque '+(prefs().count%prefs().rounds+1)+' de '+prefs().rounds)
}
$('custom').onclick=clockSettings
$('timerNote').insertAdjacentHTML('beforebegin','<small id="pomoProgress"></small>')
$('strip').insertAdjacentHTML('beforebegin','<button class="secondary" id="runningTask" hidden></button>')
$('runningTask').onclick=()=>{if(state.sessionTime)launchTask(state.sessionTime.id)}
applyPomodoro()
paintClocks()

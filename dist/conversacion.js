// Conversación por turnos. Solo esta pestaña puede activar el micrófono o leer sus respuestas.
;(()=>{
 let session=null
 const live=s=>session===s&&s.work.isConnected&&modal.open&&s.exercise===active&&s.sheet===currentPaper?.key
 const prompt='Conversación de voz mientras dibujo. Usa todas las caras del ejercicio y la última pregunta. Responde en español hablado, en dos o tres frases breves, hasta 65 palabras, con un solo paso concreto. Si hay un dibujo, indica dónde mirar. Evita leer código largo, tablas o fórmulas en voz alta. Si no se distingue algo, pregunta. No adelantes la solución salvo petición expresa.'
 function show(s,phase,label,action){
  s.phase=phase
  s.status.textContent=label
  s.dock.dataset.phase=phase
  s.action.hidden=!action
  s.action.textContent=action||''
  s.pause.hidden=['intro','paused','starting'].includes(phase)
  s.hint.hidden=phase!=='intro'
  s.volume.hidden=phase!=='listening'
  s.resize()
 }
 function mute(s,muted){
  for(const t of s.stream?.getAudioTracks()||[])t.enabled=!muted
 }
 function clearTimers(s){
  clearInterval(s.monitor)
  clearTimeout(s.limit)
  clearTimeout(s.next)
 }
 function release(s){
  clearTimers(s)
  ++s.generation
  const rec=s.rec
  s.rec=null
  if(rec&&rec.state!=='inactive'){rec.onstop=null;rec.stop()}
  for(const t of s.stream?.getTracks()||[]){t.onended=null;t.stop()}
  s.stream=null
  s.context?.close().catch(()=>{})
  s.context=s.analyser=null
  if(s.transcription){
   const job=s.transcription
   s.transcription=null
   job.controller.abort()
   api('cancel',{id:job.key}).catch(()=>{})
  }
  if(s.turn){
   const key=s.turn.key
   s.turn=null
   if(state.pending[s.exercise]?.key===key||preparing?.key===key)cancelTutor(s.exercise)
  }
  if(reading===s.host)stopVoice()
 }
 function finish(){
  const s=session
  if(!s)return
  session=null
  release(s)
  s.observer?.disconnect()
  s.dock.remove()
  s.work.style.removeProperty('--callHeight')
  $('talkMode')?.setAttribute('aria-pressed','false')
  $('inkCall')?.setAttribute('aria-pressed','false')
 }
 function pause(s,message){
  if(session!==s)return
  release(s)
  show(s,'paused',message||'En pausa · micrófono apagado','Reanudar')
 }
 function schedule(s){
  if(!live(s))return
  mute(s,true)
  clearTimers(s)
  show(s,'next','Tu turno…','Hablar ya')
  s.next=setTimeout(()=>listen(s),450)
 }
 async function interrupt(s){
  if(!live(s))return
  clearTimers(s)
  if(s.transcription){
   const job=s.transcription
   s.transcription=null
   job.controller.abort()
   api('cancel',{id:job.key}).catch(()=>{})
  }
  if(s.turn){
   const key=s.turn.key,generation=s.generation
   s.turn=null
   show(s,'cancelling','Cancelando el turno…')
   if(state.pending[s.exercise]?.key===key||preparing?.key===key)await cancelTutor(s.exercise)
   if(!live(s)||generation!==s.generation)return
   if(state.pending[s.exercise]){pause(s,'Sigue pendiente una consulta. Cancélala desde el chat.');return}
  }
  if(reading===s.host)stopVoice()
  listen(s)
 }
 function level(s){
  s.analyser.getFloatTimeDomainData(s.samples)
  let sum=0
  for(const v of s.samples)sum+=v*v
  return Math.sqrt(sum/s.samples.length)
 }
 function speak(s,text){
  if(!live(s))return
  show(s,'speaking','Preparando voz…','Interrumpir')
  const generation=s.generation
  const current=()=>live(s)&&s.generation===generation&&s.phase==='speaking'
  s.limit=setTimeout(()=>{if(current())pause(s,'La lectura ha tardado demasiado. La respuesta está en el chat.')},150000)
  voice(text,s.host,{
   done(){if(current())schedule(s)},
   fail(message){if(current())pause(s,message)},
   interrupt(){if(current())interrupt(s)},
   blocked(){if(current())s.status.textContent='Pulsa Seguir para oír la respuesta'},
   playing(){
    if(!current())return
    s.status.textContent=s.hands.checked&&s.analyser?'Di «oye» para interrumpir':'Habla el tutor'
    if(!s.hands.checked||!s.analyser)return
    mute(s,false)
    clearInterval(s.monitor)
    let loud=0
    const since=performance.now()
    // Solo se mide el volumen local. No se guarda ni se envía la voz del tutor.
    s.monitor=setInterval(()=>{
     if(!current()||performance.now()-since<450)return
     loud=level(s)>.032?loud+1:Math.max(0,loud-2)
     if(loud>=5)interrupt(s)
    },45)
   }
  })
 }
 window.checkVoiceTurn=i=>{
  const s=session
  if(!s?.turn||!live(s)||i!==s.exercise)return
  const key=s.turn.key
  const reply=state.history[i]?.find(r=>r.key===key)
  if(!reply&&(state.pending[i]?.key===key||preparing?.key===key))return
  s.turn=null
  clearTimers(s)
  if(reply)speak(s,reply.a)
  else pause(s,state.feedback[i]||'El turno terminó sin respuesta. Prueba otra vez.')
 }
 async function transcribe(s,rec,chunks){
  if(!live(s)||s.rec!==rec)return
  s.rec=null
  const job=s.transcription={key:crypto.randomUUID(),controller:new AbortController()}
  const current=()=>live(s)&&s.transcription===job
  let turn=null
  try{
   const blob=new Blob(chunks,{type:rec.mimeType})
   if(!blob.size||blob.size>920000)throw Error('Grabación vacía o demasiado larga. Prueba una frase más corta.')
   const clip=(await readLocal(blob)).split(',')[1]
   if(!current())return
   const question=(await audioRequest({audio:'record',clip},job)).trim()
   if(!current())return
   if(!question)throw Error('No se entendió la pregunta.')
   if(state.pending[s.exercise]||working>=0)throw Error('Ya hay una consulta en curso.')
   s.transcription=null
   turn=s.turn={key:crypto.randomUUID()}
   show(s,'waiting','Pensando · '+question,'Interrumpir')
   s.limit=setTimeout(()=>{if(s.turn===turn)pause(s,'Se agotó el tiempo del tutor. Revisa el PC.')},200000)
   await ask(s.exercise,prompt,null,question,turn)
   window.checkVoiceTurn(s.exercise)
  }catch(e){
   if(current()||turn&&live(s)&&s.turn===turn)pause(s,e.message)
  }
 }
 function submit(s){
  if(!live(s)||s.phase!=='listening'||s.rec?.state!=='recording')return
  clearTimers(s)
  show(s,'transcribing','Transcribiendo en el PC…','Interrumpir')
  s.rec.stop()
  mute(s,true)
 }
 function listen(s){
  if(!live(s)||s.rec)return
  clearTimers(s)
  if(!s.stream?.active){pause(s,'Micrófono desconectado');return}
  mute(s,false)
  const chunks=[]
  try{
   const mimeType=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(x=>MediaRecorder.isTypeSupported?.(x))
   const rec=s.rec=new MediaRecorder(s.stream,{...(mimeType?{mimeType}:{}),audioBitsPerSecond:64000})
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   rec.onerror=()=>{if(s.rec===rec)pause(s,'No se pudo grabar. Comprueba el micrófono.')}
   rec.onstop=()=>{
    if(s.rec!==rec)return
    if(s.phase==='transcribing')transcribe(s,rec,chunks)
    else pause(s,'La grabación se interrumpió.')
   }
   rec.start()
  }catch{pause(s,'El navegador no pudo grabar audio. Prueba el dictado del teclado.');return}
  const manual='Escuchando · pulsa Enviar al terminar'
  const automatic=s.analyser&&s.context.state==='running'
  show(s,'listening',automatic?'Escuchando…':manual,'Enviar')
  let loud=0,heard=false,last=0,quiet=.003
  const since=performance.now()
  s.limit=setTimeout(()=>{
   if(heard)submit(s)
   else pause(s,'Pausa por silencio · micrófono apagado')
  },29000)
  if(!automatic)return
  s.monitor=setInterval(()=>{
   if(!live(s)||s.phase!=='listening')return
   const rms=level(s),now=performance.now()
   s.volume.value=Math.min(1,rms*12)
   if(now-since<240)return
   if(rms>Math.max(.012,quiet*3)){
    if(++loud>=3)heard=true
    last=now
   }else{
    loud=Math.max(0,loud-1)
    if(!heard)quiet=.94*quiet+.06*rms
   }
   if(heard&&now-last>1350)submit(s)
  },45)
 }
 async function start(s){
  if(!live(s)||!['intro','paused'].includes(s.phase))return
  if(tape||recognition||working>=0||state.pending[s.exercise]){
   show(s,'paused','Termina la grabación o consulta anterior.','Reintentar');return
  }
  stopVoice()
  const generation=++s.generation
  const current=()=>live(s)&&s.generation===generation
  show(s,'starting','Conectando con el tutor…')
  try{
   if(onPC)throw Error('Abre tu cuaderno web con el tutor del PC activo.')
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Este navegador no permite grabar. Usa Safari con HTTPS.')
   const Audio=window.AudioContext||window.webkitAudioContext
   if(Audio)try{s.context=new Audio();s.context.resume().catch(()=>{})}catch{}
   if(hosted){
    if(!(await sessionInfo).pcTutor)throw Error('Esta cuenta no tiene un tutor de PC vinculado.')
    if(!current())return
    const pc=await api('tutor-pc')
    if(!current())return
    connected=!!pc?.online
    paintStatus()
   }
   if(!connected)throw Error('Enciende el tutor EDa en el PC y comprueba la cuenta.')
   s.status.textContent='Permite el micrófono para hablar'
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
   if(!current()){stream.getTracks().forEach(t=>t.stop());return}
   s.stream=stream
   for(const track of stream.getAudioTracks())track.onended=()=>{if(current())pause(s,'Micrófono desconectado')}
   if(s.context){
    try{
     const source=s.context.createMediaStreamSource(stream)
     const analyser=s.context.createAnalyser()
     analyser.fftSize=2048
     source.connect(analyser)
     s.samples=new Float32Array(analyser.fftSize)
     s.analyser=analyser
    }catch{s.analyser=null}
   }
   listen(s)
  }catch(e){
   if(current())pause(s,e.name==='NotAllowedError'?'Permite el micrófono en los ajustes de este sitio.':e.message||'No se pudo iniciar el micrófono.')
  }
 }
 function open(){
  if(session){session.action.focus({preventScroll:true});return}
  const work=modal.querySelector('.bookDesk')
  if(!work||!currentPaper||!modal.open)return
  if($('deskOptions')&&!$('deskOptions').hidden)$('deskMenu').click()
  const dock=document.createElement('section')
  dock.id='voiceDock'
  dock.setAttribute('aria-label','Conversación de voz')
  dock.innerHTML='<div class="callLine">'+ic('mic')+'<strong role="status" id="callState"></strong><meter id="callMeter" aria-label="Volumen del micrófono" min="0" max="1" value="0"></meter></div>'+
   '<div id="callHint"><span>El PC transcribe tu voz. Al hacer una pausa, se envían tu pregunta y tu hoja al tutor de Codex. La respuesta se lee en voz alta.</span><label><input id="handsFree" type="checkbox"> Interrumpir con la voz · usa auriculares</label></div>'+
   '<span id="callHost"></span><div class="callActions"><button id="callAction" class="primary"></button><button id="callPause" class="secondary">Pausa</button><button id="callEnd">Salir</button></div>'
  work.prepend(dock)
  const s=session={dock,work,exercise:active,sheet:currentPaper.key,generation:0,status:$('callState'),action:$('callAction'),pause:$('callPause'),volume:$('callMeter'),host:$('callHost'),hands:$('handsFree'),hint:$('callHint')}
  s.resize=()=>work.style.setProperty('--callHeight',dock.offsetHeight+'px')
  if(window.ResizeObserver){s.observer=new ResizeObserver(s.resize);s.observer.observe(dock)}
  $('talkMode')?.setAttribute('aria-pressed','true')
  $('inkCall')?.setAttribute('aria-pressed','true')
  s.action.onclick=()=>{
   if(s.phase==='listening')submit(s)
   else if(['intro','paused'].includes(s.phase))start(s)
   else interrupt(s)
  }
  s.pause.onclick=()=>pause(s)
  $('callEnd').onclick=finish
  show(s,'intro','Voz · cuota de Plus','Empezar')
 }
 window.installVoiceButton=()=>{
  const button=document.createElement('button')
  button.id='inkCall';button.type='button';button.title='Conversación de voz'
  button.setAttribute('aria-label',button.title)
  button.setAttribute('aria-pressed','false')
  button.innerHTML=ic('mic')
  button.onclick=open
  $('inkTutor').before(button)
 }
 window.openVoiceCall=open
 window.finishCall=finish
 modal.addEventListener('close',finish)
 modal.addEventListener('cancel',e=>{if(session){e.preventDefault();finish()}})
 window.addEventListener('pagehide',finish)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()})
})()

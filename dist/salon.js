let speakingID=0,spoken=null,tape=null,abortTape=null,voiceCache=new Map()
let pendingVoice=null,voiceRate=1
async function audioRequest(body,recordJob=null){
 const key=recordJob?.key||crypto.randomUUID()
 const job=body.audio==='read'?{key,controller:new AbortController()}:null
 if(job)pendingVoice=job
 const signal=(recordJob||job)?.controller.signal
 try{
  await api('submit',{key,...body},signal)
  for(let i=0;i<130;i++){
   await new Promise(resolve=>setTimeout(resolve,recordJob?800:1300))
   if(signal?.aborted)throw Error('Lectura cancelada.')
   const r=await api('result?id='+key,undefined,signal)
   if(r.status==='failed'||r.status==='cancelled')throw Error(r.answer||'Audio cancelado.')
   if(r.answer)return r.answer
  }
  throw Error('Se agotó el tiempo de espera del audio.')
 }finally{if(job===pendingVoice)pendingVoice=null}
}
function speechStatus(msg){
 const out=$('audioHint')||$('speechInfo')
 if(out)out.textContent=msg
}
function stopVoice(){
 speakingID++
 if(pendingVoice){
  const job=pendingVoice
  pendingVoice=null
  job.controller.abort()
  api('cancel',{id:job.key}).catch(()=>{})
 }
 if(spoken){
  spoken.onended=spoken.onerror=spoken.onpause=spoken.onplay=null
  spoken.pause();spoken.remove();spoken=null
 }
 if(reading){
  window.speechSynthesis?.cancel()
  reading.removeAttribute('aria-pressed')
 }
 $('voicePlayer')?.remove()
 reading=null
}
function spokenText(s){
 return tutorMath.parse(s,true).text.replace(/\[\[(.*?)\]\]/g,'$1').replace(/[|]/g,', ').replace(/[*#`~]/g,'').replace(/-{2,}/g,'').replace(/\bBFS\b/g,'recorrido en anchura').replace(/\bDFS\b/g,'recorrido en profundidad').trim()
}
// La lectura nativa funciona mejor con frases breves. El tutor del PC admite 1750 caracteres.
function speechParts(text,limit){
 const parts=[]
 while(text.length>limit){
  const chunk=text.slice(0,limit)
  const stops=Array.from(chunk.matchAll(/[.!?;:]\s|\n/g))
  const boundary=stops.at(-1)?.index??-1
  const space=chunk.lastIndexOf(' ')
  let n=boundary>limit/3?boundary+1:space>0?space:limit
  if(/[\uD800-\uDBFF]/.test(text[n-1]))n--
  parts.push(text.slice(0,n).trim())
  text=text.slice(n).trimStart()
 }
 if(text)parts.push(text)
 return parts
}
function voice(text,b,call=null){
 if(!call)window.finishCall?.()
 if(!b?.isConnected)return
 const same=b===reading
 stopVoice()
 if(same)return
 modal.querySelector('.voiceError')?.remove()
 const content=spokenText(text)
 if(!content){if(call)call.fail('No hay texto para leer.');else notify('No hay texto para leer.');return}
 const synth=window.speechSynthesis
 const available=synth?.getVoices?.()||[]
 const voices=available.filter(v=>v.lang.toLowerCase().startsWith('es'))
 // Safari puede devolver una lista vacía mientras carga sus voces.
 const local=!!(synth&&window.SpeechSynthesisUtterance&&(!available.length||voices.length||!connected))
 let parts=speechParts(content,local?320:1650),index=0,paused=false,useDevice=local,serial=0,restart=false
 const id=speakingID
 reading=b
 b.setAttribute('aria-pressed','true')
 const panel=document.createElement('div')
 panel.id='voicePlayer';panel.setAttribute('role','group');panel.setAttribute('aria-label','Reproductor de voz')
 panel.innerHTML='<span id="voiceProgress" role="status"></span><button type="button" class="link" id="voicePause">Pausar</button><select id="voiceSpeed" aria-label="Velocidad de lectura"><option value="0.8">0,8×</option><option value="1">1×</option><option value="1.25">1,25×</option><option value="1.5">1,5×</option></select><button type="button" class="link" id="voiceStop">Detener</button>'
 if(b.closest('#tutorLog'))$('tutorLog').before(panel)
 else b.after(panel)
 const pause=$('voicePause'),progress=$('voiceProgress'),speed=$('voiceSpeed')
 speed.value=String(voiceRate)
 $('voiceStop').onclick=call?call.interrupt:stopVoice
 function status(label){
  progress.textContent=label||(parts.length>1?(index+1)+' / '+parts.length:'Voz')
  pause.textContent=paused?'Seguir':'Pausar'
 }
 function fail(message){
  if(id!==speakingID)return
  stopVoice()
  if(call){call.fail(message);return}
  const reason=document.createElement('span')
  reason.className='voiceError';reason.setAttribute('role','status')
  reason.textContent=message;b.after(reason)
 }
 function next(){
  if(++index===parts.length){stopVoice();call?.done();return}
  play()
 }
 async function play(){
  const token=++serial
  const live=()=>id===speakingID&&serial===token&&panel.isConnected&&b.isConnected
  pause.disabled=false;paused=false;restart=false;status()
  if(useDevice){
   const utterance=new SpeechSynthesisUtterance(parts[index])
   utterance.lang='es-ES';utterance.voice=voices.find(v=>v.localService)||voices[0]||null
   utterance.rate=voiceRate
   let started=false
   function fallback(){
    if(!live()||paused)return
    serial++;synth.cancel()
    if(!connected){fail('No hay voz disponible. Activa una voz en español en tu dispositivo.');return}
    parts=parts.slice(0,index).concat(speechParts(parts.slice(index).join(' '),1650))
    useDevice=false;play()
   }
   utterance.onstart=()=>{started=true;if(live())call?.playing()}
   utterance.onend=()=>{if(live()){if(paused)restart=true;else next()}}
   utterance.onerror=fallback
   try{
    synth.resume();synth.speak(utterance)
    setTimeout(()=>{if(!started)fallback()},2500)
   }catch{fallback()}
   return
  }
  try{
   if(!connected)throw Error('Conecta el tutor del PC o activa una voz en español.')
   pause.disabled=true;status('Preparando…')
   const s=parts[index]
   let data=voiceCache.get(s)
   if(!data){
    data=await audioRequest({audio:'read',text:s})
    if(!live())return
    if(!data.startsWith('data:audio/mpeg;base64,'))throw Error('Grabación no disponible.')
    if(voiceCache.size>=6)voiceCache.delete(voiceCache.keys().next().value)
    voiceCache.set(s,data)
   }
   const a=spoken??=document.createElement('audio')
   a.src=data;a.playbackRate=voiceRate
   if(call)a.onplay=()=>{if(live())call.playing()}
   a.onended=()=>{if(live())next()}
   a.onerror=()=>{if(live())fail('No se pudo reproducir la voz. Inténtalo de nuevo.')}
   pause.disabled=false;status()
   try{await a.play()}catch{if(live()){paused=true;status('Listo');call?.blocked()}}
  }catch(e){if(live())fail(e.message)}
 }
 pause.onclick=()=>{
  if(useDevice){
   if(paused&&restart){play();return}
   paused=!paused
   if(paused)synth.pause();else synth.resume()
  }else if(spoken){
   if(paused)spoken.play().catch(()=>fail('No se pudo reanudar la lectura.'))
   else spoken.pause()
   paused=!paused
  }
  status()
 }
 speed.onchange=()=>{
  voiceRate=Number(speed.value)
  if(spoken)spoken.playbackRate=voiceRate
  else if(useDevice){serial++;synth.cancel();if(paused)restart=true;else play()}
 }
 play()
}
window.addEventListener('pagehide',stopVoice)
function readLocal(file){
 return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(Error('No se pudo leer el archivo.'));reader.readAsDataURL(file)})
}
async function dictation(field,b){
 window.finishCall?.()
 if(tape){if(tape.state==='recording')tape.stop();return}
 if(recognition){recognition.stop();return}
 stopVoice()
 const prev=b.innerHTML,exercise=active
 function append(t){
  if(!field.isConnected||exercise!==active)return
  field.value+=(field.value?' ':'')+t;field.dispatchEvent(new Event('input'));field.focus()
  speechStatus('Revisa la transcripción antes de enviarla.')
 }
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder||!connected){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!SR){speechStatus('Usa el micrófono del teclado para dictar aquí.');field.focus();return}
  let r=recognition=new SR();r.lang='es-ES';r.onresult=e=>append(e.results[0][0].transcript)
  r.onerror=()=>speechStatus('Comprueba el permiso del micrófono o usa el dictado del teclado.')
  r.onend=()=>{recognition=null;b.innerHTML=prev}
  try{r.start();b.textContent='Terminar'}catch{recognition=null;speechStatus('Usa el dictado del teclado.')}
  return
 }
 let stream
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true})
  const close=()=>stream.getTracks().forEach(x=>x.stop())
  if(!field.isConnected||field.closest('[hidden]')){close();b.innerHTML=prev;return}
  const mimeType=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(x=>MediaRecorder.isTypeSupported(x))
  const rec=tape=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),audioBitsPerSecond:64000})
  const chunks=[];let cancelled=false
  abortTape=()=>{cancelled=true;if(rec.state==='recording')rec.stop();close()}
  const timeout=setTimeout(()=>{if(rec.state==='recording')rec.stop()},30000)
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  rec.onstop=async()=>{
   clearTimeout(timeout);close();tape=abortTape=null
   if(cancelled)return
   b.disabled=true;b.textContent='Transcribiendo…'
   try{
    const blob=new Blob(chunks,{type:rec.mimeType})
    if(!blob.size||blob.size>920000)throw Error('Prueba una grabación más corta.')
    const clip=(await readLocal(blob)).split(',')[1]
    append(await audioRequest({audio:'record',clip}))
   }catch(e){if(field.isConnected)speechStatus(e.message)}
   finally{b.innerHTML=prev;b.disabled=false}
  }
  rec.start();b.textContent='Terminar grabación';speechStatus('Grabando hasta 30 s. Pulsa de nuevo para transcribir en el PC.')
 }catch{stream?.getTracks().forEach(x=>x.stop());tape=abortTape=null;b.innerHTML=prev;speechStatus('Permite el micrófono del sitio o usa el dictado del teclado.');field.focus()}
}
function visualizeReply(raw){
 const {text,restore}=tutorMath.parse(raw)
 const lines=text.split('\n'),out=[]
 const cells=t=>t.trim().replace(/^\||\|$/g,'').split('|').slice(0,6).map(t=>t.trim())
 for(let i=0;i<lines.length;i++){
  const t=lines[i].trim(),m=t.match(/^\[\[(cola|pila|lista|camino)\|(.+)\]\]$/i)
  if(m){
   const kind=m[1].toLowerCase(),values=m[2].split('|').slice(0,16)
   out.push('<div class="visual"><small>'+({cola:'Cola · frente a la izquierda',pila:'Pila · cima arriba',lista:'Lista · desde el índice 0',camino:'Camino · desde el origen'})[kind]+'</small><div class="draw '+kind+'">'+values.map((v,j)=>'<b>'+(kind==='lista'?'<small>'+j+'</small>':'')+h(v.trim())+'</b>').join(kind==='camino'?' → ':'')+'</div></div>')
  }else if(t.includes('|')&&lines[i+1]?.includes('---')&&/^[ |:\-]+$/.test(lines[i+1])){
   let table='<table><thead><tr>'+cells(t).map(c=>'<th>'+fmtText(c)+'</th>').join('')+'</tr></thead><tbody>';i++
   while(lines[i+1]?.includes('|')&&!lines[i+1].includes('[['))table+='<tr>'+cells(lines[++i]).map(c=>'<td>'+fmtText(c)+'</td>').join('')+'</tr>'
   out.push('<div class="answerTable">'+table+'</tbody></table></div>')
  }else if(t.startsWith('```')){
   const code=[];while(i+1<lines.length&&!lines[++i].trim().startsWith('```'))code.push(lines[i])
   out.push('<pre>'+h(code.join('\n'))+'</pre>')
  }else if(/^\0\d+\0$/.test(t)){
   out.push(t)
  }else if(t){
   const heading=t.match(/^(?:#{1,6}\s+(.+)|\*\*([^*]+)\*\*(?:[ \t]{2,}(.+))?)$/)
   if(heading){
    out.push('<strong class="replyHeading">'+fmtText(heading[1]||heading[2])+'</strong>')
    if(heading[3])out.push('<span class="replyLine">'+fmtText(heading[3])+'</span>')
   }else out.push('<span class="replyLine">'+fmtText(t)+'</span>')
  }else if(out.length&&lines[i+1]?.trim()&&!lines[i+1].trim().startsWith('\0')&&!out.at(-1).startsWith('\0'))out.push('<span class="replyGap"></span>')
 }
 return restore(out.join(''))
}
function addConversation(i){
 const area=document.createElement('section');area.className='conversation'
 area.innerHTML='<h3>Conversación con el tutor</h3><textarea id="chatInput" aria-label="Pregunta al tutor" rows="2" placeholder="¿Por qué cambia el tamaño de la cola?"></textarea><div class="footline"><button class="secondary" id="talkMic">'+ic('mic')+'Dictar</button><button class="secondary" id="talkMode">Conversar</button><button class="primary" id="talkSend">Preguntar</button></div><small id="audioHint" role="status"></small>'
 $('feedback').before(area)
 $('chatInput').value=state.draft[i]||''
 $('chatInput').oninput=e=>{state.draft[i]=e.target.value;save()}
 $('talkMode').onclick=()=>window.openVoiceCall?.()
 $('talkMic').onclick=()=>dictation($('chatInput').hidden?$('attempt'):$('chatInput'),$('talkMic'))
 $('talkSend').onclick=()=>{
  const text=$('chatInput').value.trim()
  if(!text){$('chatInput').focus();speechStatus('Escribe o dicta tu pregunta.');return}
  if(state.pending[i]||working>=0){speechStatus('Espera a que termine el turno actual.');return}
  ask(i,'Explícame de forma breve y visual la última pregunta. Mantén el hilo de la conversación y pon un ejemplo distinto. No adelantes la solución salvo que te la pida.',null,text)
 }
}
modal.addEventListener('close',()=>abortTape?.())

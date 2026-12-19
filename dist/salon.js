let speakingID=0,spoken=null,tape=null,abortTape=null,voiceCache=new Map()
async function audioRequest(body){
 const key=crypto.randomUUID()
 await api('submit',{key,...body})
 for(let i=0;i<130;i++){
  await new Promise(resolve=>setTimeout(resolve,1300))
  const r=await api('result?id='+key)
  if(r.status==='failed')throw Error(r.answer)
  if(r.answer)return r.answer
 }
 throw Error('Se agotó el tiempo de espera del audio.')
}
function speechStatus(msg){
 const out=$('audioHint')||$('speechInfo')
 if(out)out.textContent=msg
}
function stopVoice(){
 speakingID++
 if(spoken){spoken.pause();spoken.remove();spoken=null}
 window.speechSynthesis?.cancel()
 if(reading?.dataset.before)reading.innerHTML=reading.dataset.before
 reading=null
}
function spokenText(s){
 return tutorMath.parse(s,true).text.replace(/\[\[(.*?)\]\]/g,'$1').replace(/[|]/g,', ').replace(/[*#`~]/g,'').replace(/-{2,}/g,'').replace(/\bBFS\b/g,'recorrido en anchura').replace(/\bDFS\b/g,'recorrido en profundidad').slice(0,1700)
}
async function voice(text,b){
 if(!b)return
 const same=b===reading;stopVoice();if(same)return
 const id=speakingID,s=spokenText(text)
 reading=b;b.dataset.before=b.innerHTML
 function finish(){if(id===speakingID)stopVoice()}
 async function fallback(){
  if(id!==speakingID)return
  b.textContent='Preparando voz…'
  try{
   if(!connected)throw Error('Conecta el tutor del PC o activa una voz española en el dispositivo.')
   let data=voiceCache.get(s)
   if(!data){data=await audioRequest({audio:'read',text:s});if(voiceCache.size>=6)voiceCache.delete(voiceCache.keys().next().value);voiceCache.set(s,data)}
   if(id!==speakingID)return
   if(!data.startsWith('data:audio/mpeg;base64,'))throw Error('Grabación no disponible.')
   const a=spoken=document.createElement('audio')
   a.controls=true;a.setAttribute('aria-label','Respuesta del tutor');a.src=data;a.className='spoken';b.after(a);b.textContent='Parar audio';a.onended=finish
   try{await a.play()}catch{speechStatus('Audio preparado. Pulsa reproducir en el control de audio.');a.scrollIntoView({block:'nearest'})}
  }catch(e){if(id===speakingID){finish();speechStatus(e.message);b.title=e.message}}
 }
 const synth=window.speechSynthesis
 if(!synth||!window.SpeechSynthesisUtterance)return fallback()
 const voices=synth.getVoices().filter(v=>v.lang.toLowerCase().startsWith('es'))
 if(!voices.length&&connected)return fallback()
 const m=new SpeechSynthesisUtterance(s)
 m.lang='es-ES';m.voice=voices.find(v=>v.localService)||voices[0]||null;m.rate=.96
 let started=false,switched=false
 function backup(){if(switched||id!==speakingID)return;switched=true;m.onend=null;m.onerror=null;synth.cancel();fallback()}
 m.onstart=()=>{started=true};m.onend=finish;m.onerror=backup
 b.textContent='Parar audio'
 try{synth.resume();synth.speak(m);setTimeout(()=>{if(!started)backup()},2300)}catch{backup()}
}
function readLocal(file){
 return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(Error('No se pudo leer el archivo.'));reader.readAsDataURL(file)})
}
async function dictation(field,b){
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
  if(!field.isConnected){close();return}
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
 area.innerHTML='<h3>Conversación con el tutor</h3><textarea id="chatInput" aria-label="Pregunta al tutor" rows="2" placeholder="¿Por qué cambia el tamaño de la cola?"></textarea><div class="footline"><button class="secondary" id="talkMic">'+ic('mic')+'Hablar</button><button class="primary" id="talkSend">Preguntar</button></div><label><input id="autotalk" type="checkbox" checked> Escuchar la respuesta</label><small id="audioHint" role="status"></small>'
 $('feedback').before(area)
 $('chatInput').value=state.draft[i]||''
 $('chatInput').oninput=e=>{state.draft[i]=e.target.value;save()}
 $('autotalk').checked=state.autotalk!==false
 $('autotalk').onchange=e=>{state.autotalk=e.target.checked;save()}
 $('talkMic').onclick=()=>dictation($('chatInput'),$('talkMic'))
 $('talkSend').onclick=()=>{
  const text=$('chatInput').value.trim()
  if(!text){$('chatInput').focus();speechStatus('Escribe o dicta tu pregunta.');return}
  if(state.pending[i]||working>=0){speechStatus('Espera a que termine el turno actual.');return}
  ask(i,'Explícame de forma breve y visual la última pregunta. Mantén el hilo de la conversación y pon un ejemplo distinto. No adelantes la solución salvo que te la pida.',null,text)
 }
}
modal.addEventListener('close',()=>abortTape?.())

const pc='http://127.0.0.1:18426',onPC=location.origin===pc,toolsBox=$('toolsBox')
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
Object.assign(shapes,{moon:'M20 14A9 9 0 0 1 10 3A9.2 9.2 0 1 0 20 14Z',sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6 6M18 18L19 19M5 19L6 18M18 6L19 5',focus:'M3 9V4H9M15 4H21V9M21 15V20H15M9 20H3V15M16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12',fire:'M11 2C13 9 4 9 5 15C6 24 20 24 20 14C20 11 19 9 17 7C17 10 16 11 15 11C16 7 14 4 11 2ZM12 13C12 16 8 16 10 20M12 13C16 17 16 19 14 21',sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19',mic:'M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 10V11A7 7 0 0 0 19 11V10M12 18V22M9 22H15',music:'M9 17V5L20 3V15M9 17A3 3 0 1 1 3 17A3 3 0 1 1 9 17M20 15A3 3 0 1 1 14 15A3 3 0 1 1 20 15',folder:'M2 6Q2 4 4 4H9L12 7H20Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18ZM2 10H22',talk:'M4 3H20Q22 3 22 5V15Q22 17 20 17H10L4 21V17Q2 17 2 15V5Q2 3 4 3ZM7 8H17M7 12H13'})
for(let k of ['daysDone','questions','history','fixed','feedback','draft'])state[k]??={}
let active=-1,reading=null,recognition=null,working=-1,connected=onPC,focusMode=false
const heroButtons=document.createElement('div')
heroButtons.className='controls'
document.querySelector('.head').append(heroButtons)
function theme(){
 document.documentElement.classList.toggle('dark',!!state.dark)
 heroButtons.innerHTML='<button data-settings class="personal" aria-label="Cuenta y ajustes" title="Cuenta y ajustes">'+ic('settings')+'<span id="avatar">'+h((state.profile?.name||'Yo').slice(0,2).toUpperCase())+'</span></button>'

}
function recordDay(i){if(done(i)&&today()>=20261218&&today()<=20261221)state.daysDone[i]=today();else delete state.daysDone[i]}
function openQuestions(){return Object.keys(state.questions).filter(i=>state.questions[i].trim()&&!state.fixed[i])}
function nextId(){return ids(day).find(i=>!done(i))??ids(day).at(-1)}
function refreshStudy(){
 const dates=new Set(Object.values(state.daysDone)),last=Math.min(today(),20261221)
 let n=0,j=dates.has(last)?last:last-1
 while(j>=20261218&&dates.has(j--))n++
 let target=Math.max(n,Math.min(4,n+Math.max(0,20261222-Math.max(today(),20261218))-(dates.has(today())?1:0)))
 const q=openQuestions().length
 $('strip').innerHTML='<button class="streak" data-streak>'+ic('fire')+(n?n+' día'+(n>1?'s':'')+' de racha':today()<=20261221?'Empieza tu racha':'Tu racha')+'<span class="beads">'+[18,19,20,21].map(x=>'<b class="'+(dates.has(20261200+x)?'lit':'')+'" title="'+x+' de diciembre"></b>').join('')+'</span></button><div class="stripTools"><button data-qs>'+ic('talk')+'Dudas'+(q?' ('+q+')':'')+'</button><button data-media>'+ic('music')+'Ambiente</button><button class="focusBtn" data-focus>'+ic('focus')+'Focus</button></div>'
 $('strip').querySelector('[data-streak]').onclick=()=>panel('Tu racha hasta el examen','<p>'+n+' de '+target+' días consecutivos posibles en este tramo. Cuenta el día real en Madrid cuando marcas una tarea hecha. El martes no necesitas mantener la racha.</p><div class="daymarks">'+[18,19,20,21].map(x=>'<span class="'+(dates.has(20261200+x)?'lit':'')+'">'+x+' dic '+(dates.has(20261200+x)?'✓':'·')+'</span>').join('')+'</div><p>'+(dates.has(today())?'Objetivo diario cubierto. Haz una pausa si la necesitas.':today()<20261222?'Una tarea de cinco minutos ya cuenta. Si pierdes un día, retoma con una tarea pequeña.':'Hoy prima llegar con calma.')+'</p>')
}
function panel(title,body){toolsBox.innerHTML='<div class="boxTitle"><h2>'+h(title)+'</h2><button class="plain" data-dismiss aria-label="Cerrar panel">'+ic('close')+'</button></div>'+body;if(!toolsBox.open)toolsBox.showModal();toolsBox.scrollTop=0}
function explanation(i){return tasks[i][4]+'. '+tasks[i][5]+' '+(i===0?'Al terminar el primer bucle, representa la pila y la cola por separado. En el segundo, indica qué devuelve cada llamada y qué se imprime.':'')}
function query(i,mode){
 const prior=(state.history[i]||[]).slice(-5).map(a=>a.q.slice(-550)+' '+(a.attempt||'').slice(-260)+'\nTutor: '+a.a.slice(-1050)).join('\n')
 return ['Soy estudiante de EDa de la ESI UCLM. Objetivo de práctica 5,5. Dirige mi aprendizaje en español, un paso cada vez. Evita dar la solución hasta que la pida.','Ejercicio: '+tasks[i][4]+' · '+tasks[i][6],tasks[i][5],'Para explicar, usa una regla académica, un ejemplo resuelto distinto y un esquema visual. Si pido pista o corrección céntrate solo en un paso.',currentPaper?.caption||'',(i===15||i===16)?'Mi entrega de texto: '+(state.answers[14]||''):'',prior?'Conversación anterior:\n'+prior:'','Mi intento (en la traza q y s son los valores extraídos. La salida se escribe sin separadores):\n'+answer(i),'Mi duda: '+(state.questions[i]||'—'),'Petición: '+mode+' Si se solicita corrección, termina con una línea aislada [AVANZAR] solo si el ejercicio completo está bien. Si falta algo termina con [REINTENTAR]. No incluyas estas etiquetas en las pistas.'].join('\n').slice(-15500)
}
function fmtText(t){
 return h(t).replace(/\x60([^\x60]+)\x60|\*\*([^*]+)\*\*/g,(_,code,bold)=>code!==undefined?'<code>'+code+'</code>':'<strong>'+bold+'</strong>')
}
function feedback(i){
 if(active!==i||!$('feedback'))return
 const list=$('feedback'),log=$('tutorLog'),turns=state.history[i]||[]
 const signature=JSON.stringify(turns)
 const changed=list.chatContent!==signature
 const follow=log&&(!log.dataset.ready||log.scrollHeight-log.scrollTop-log.clientHeight<30||log.followNext)
 const position=log?.scrollTop
 if(changed){
  list.chatContent=signature
  list.innerHTML=turns.map((a,j)=>'<article><small>'+h(a.q)+'</small><div>'+visualizeReply(a.a)+'</div><button class="link" data-listen="'+j+'">'+ic('sound')+'Escuchar</button></article>').join('')
 }
 const last=state.history[i]?.at(-1)
 $('tutorTail').innerHTML=last?'<div class="footline">'+(last.advance?'<button class="primary" id="keepGoing">Completar y seguir</button>':last.retry?'<button class="secondary" id="retry">Rehacer mi paso</button>':'')+'<button class="link" id="clearChat">Borrar conversación</button></div>':''
 if($('clearChat'))$('clearChat').onclick=()=>{panel('¿Borrar la conversación?','<p>Tu intento y tu duda se conservarán. Solo se eliminarán las respuestas del tutor en este ejercicio.</p><div class="actions"><button class="secondary" data-dismiss>Cancelar</button><button class="primary" id="confirmClear">Borrar respuestas</button></div>');$('confirmClear').onclick=()=>{delete state.history[i];delete state.feedback[i];save();toolsBox.close();feedback(i)}}
 if($('retry'))$('retry').onclick=()=>{window.selectSide?.('attempt');const el=i===0?modal.querySelector('input[data-trace]'):$('attempt');el.focus();el.scrollIntoView({block:'center'})}
 if($('keepGoing'))$('keepGoing').onclick=()=>{
 state.done[i]=true;recordDay(i);state.fixed[i]=true;save();render()
 let n=tasks[i][0]<0?similarIds(i).find(j=>!done(j)):ids(tasks[i][0]).find(j=>!done(j))
 if(n===undefined){modal.close();notify(tasks[i][0]<0?'Práctica completada.':'Has terminado el día. Descansa.');return}
 window.recordExercise?.(i)
 stopVoice();recognition?.abort();moveDock(document.body);if($('campfire'))document.body.appendChild($('campfire'));launchTask(n,focusMode);dockIn()
 }
 $('response').textContent=state.pending[i]||working===i?'Preparando respuesta…':state.feedback[i]||''
 window.updateTutor?.(i)
 if(changed&&log){
  log.followNext=false
  if(follow||!turns.length)showNewestTurn()
  else{log.scrollTop=position;log.dataset.unread='1';updateJump()}
 }
}
function switchFocus(v){focusMode=v;modal.classList.toggle('focused',v);if($('focusToggle'))$('focusToggle').innerHTML=ic('focus')+(v?'Salir de Focus':'Focus')}
function launchTask(i,f=false){
 try{makeExercise(i,f)}finally{window.layoutExercise?.(i)}
}
function makeExercise(i,f){
 currentPaper=null;active=i;task(i);modal.classList.add('study');switchFocus(f)
 const actions=modal.querySelector('.actions')
 actions.insertAdjacentHTML('beforeend','<button class="subBtn" id="focusToggle"></button><button class="subBtn" id="read" title="Escuchar el planteamiento">'+ic('sound')+'Escuchar</button><button class="subBtn" data-media>'+ic('music')+'Ambiente</button>')
 switchFocus(f);$('focusToggle').onclick=()=>{switchFocus(!focusMode);rememberPage(i,currentPaper?.sheet||0)}
 $('read').onclick=e=>voice(explanation(i),e.currentTarget)
 const label=modal.querySelector('.source')
 label.insertAdjacentHTML('afterend','<div class="focusShade"></div>')
 if(!sheets[i]?.length){rememberPage(i,0);$('attempt').placeholder='Notas personales';return}
 mountPaper(i)
 if(i===14&&!done(i)){
 $('read').onclick=e=>voice(tasks[i][5],e.currentTarget)
 modal.querySelector('.modalEnd').insertAdjacentHTML('beforebegin','<p class="muted">Modo examen. Al entregar, marca la tarea hecha y pasa a la corrección del simulacro.</p>');return
 }
 let trail=modal.querySelector('.modalEnd')
 trail.insertAdjacentHTML('beforebegin','<section class="mentor"><div class="boxTitle"><h3>'+ic('talk')+' Tutor de EDa</h3><span class="muted" id="online">'+(connected?'Codex · PC':'Comprobando…')+'</span></div><textarea rows="2" id="doubt" placeholder="¿Dónde te has atascado? Guarda una duda o pídeme una pista." aria-label="Mi duda"></textarea><div class="footline"><button class="link" id="dictate" title="Dictar mi duda">'+ic('mic')+'Dictar</button><button class="link" id="fixed"></button></div><small id="speechInfo"></small><div class="mentorActions"><button class="primary" data-ask="0">Corregir intento</button><button class="secondary" data-ask="1">Una pista</button><button class="secondary" data-ask="2">Explícame</button></div><div id="feedback"></div><div id="response" role="status"></div><div id="tutorTail"></div><div class="footline"><button class="link" id="copyQuery">Copiar consulta</button><button class="link" data-pc>Conexión y privacidad</button></div></section>')
 $('doubt').value=state.questions[i]||''
 function fixedLabel(){$('fixed').hidden=!state.questions[i]?.trim();$('fixed').textContent=!state.questions[i]?.trim()?'':state.fixed[i]?'Reabrir duda':'Marcar resuelta'}
 $('doubt').oninput=e=>{state.questions[i]=e.target.value;state.fixed[i]=false;fixedLabel();save();refreshStudy()}
 $('fixed').onclick=()=>{state.fixed[i]=!state.fixed[i];save();fixedLabel();refreshStudy()};fixedLabel()
 $('dictate').onclick=e=>dictation($('doubt'),e.currentTarget)
 $('copyQuery').onclick=async e=>{const b=e.currentTarget,txt=query(i,'Corrige el primer fallo o responde a mi duda sin adelantar la solución.');try{await navigator.clipboard.writeText(txt);b.textContent='Consulta copiada'}catch{panel('Copia la consulta','<textarea id="selectQ"></textarea>');$('selectQ').value=txt;$('selectQ').select()}}
 addConversation(i);addBridge(i);feedback(i)
 paintStatus();window.updateFixed=fixedLabel
 if(i!==14){
 const send=document.createElement('button');send.className='link insertVoice';send.innerHTML=ic('mic')+'Dictar mi intento'
 send.onclick=()=>dictation($('attempt'),send);$('attempt').before(send)
 }
}
function pcPanel(){privateHelp()}
function showQs(){
 let items=Object.keys(state.questions).filter(i=>state.questions[i]?.trim()).sort((a,b)=>Number(!!state.fixed[a])-Number(!!state.fixed[b]))
 panel('Mis dudas',items.length?items.map(i=>'<button class="question" data-q="'+i+'"><strong>'+h(tasks[i][4])+'</strong><span>'+h(state.questions[i])+'</span><small>'+(state.fixed[i]?'Resuelta':'Pendiente')+'</small></button>').join(''):'<p>Escribe o dicta tu duda dentro de un ejercicio. Se guardará aquí hasta que la resuelvas.</p><button class="primary" data-q="'+nextId()+'">Abrir tarea</button>')
}
modal.addEventListener('close',()=>{stopVoice();recognition?.abort();modal.classList.remove('study','focused');active=-1;focusMode=false;currentPaper=null;window.updateFixed=null})
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 const x=b.dataset
 if('theme'in x){state.dark=!state.dark;save();theme()}
 if('focus'in x){if(tab===4){const id=filteredPractice()[0];if(id!==undefined)launchTask(id,true);else notify('Elige otro tema o cambia el filtro.');return}if(ids(day).every(done))panel('Sesión completada','<p>Has terminado las tareas de este día. Puedes descansar o revisar tus dudas.</p><button class="secondary" data-qs>Mis dudas</button>');else launchTask(nextId(),true)}
 if('dismiss'in x)toolsBox.close()
 if('pc'in x)pcPanel()
 if('qs'in x)showQs()
 if('q'in x){toolsBox.close();tab=tasks[+x.q][0]<0?4:0;if(!tab)day=tasks[+x.q][0];filter=0;render();launchTask(+x.q)}
 if('ask'in x)ask(active,['Corrige mi intento. Si hay un error, identifica el primero, explícame por qué y pídeme corregirlo. Si acierto, propón el siguiente paso.','Dame una sola pista. Adapta la pregunta al bloqueo, sin mostrar la solución.','Explícame el ejercicio o mi duda con un ejemplo distinto y una única pregunta de comprobación.'][+x.ask])
 if('listen'in x)voice(state.history[active][+x.listen].a,b)
})
document.querySelector('footer').insertAdjacentHTML('beforeend','<button data-pc class="link">Dónde se guarda</button>')
theme();refreshStudy()

const hosted=document.documentElement.dataset.hosted==='yes'
const accountScope=document.documentElement.dataset.account||'principal'
const storageScope=accountScope==='principal'?'':'eda-'+accountScope+'-'
const $=id=>document.getElementById(id)
const shapes={calendar:'M3 6Q3 4 5 4H19Q21 4 21 6V19Q21 21 19 21H5Q3 21 3 19ZM7 2V6M17 2V6M3 10H21M7 14H9M13 14H15M7 17H9',chart:'M4 20V12M12 20V4M20 20V8',book:'M12 6Q6 3 2 5V19Q6 17 12 20Q18 17 22 19V5Q18 3 12 6V20',timer:'M9 2H15M12 2V5M19 5L21 7M12 13L15 10M20.5 13.5A8.5 8.5 0 1 1 3.5 13.5A8.5 8.5 0 0 1 20.5 13.5',settings:'M3 6H14M18 6H21M3 12H6M10 12H21M3 18H13M17 18H21M14 4H18V8H14ZM6 10H10V14H6ZM13 16H17V20H13Z',reset:'M4 10A8.5 8.5 0 1 1 5 17M4 4V10H10',pencil:'M4 16L17 3Q18 2 19 3L21 5Q22 6 21 7L8 20L3 21ZM15 5L19 9',layers:'M2 7L12 2 22 7 12 12ZM2 12L12 17 22 12M2 17L12 22 22 17',star:'M12 2L15 9 22 9 17 14 18 21 12 17 6 21 7 14 2 9 9 9Z',graph:'M10 7L6 16M14 7L18 16M8 19H16M15 5A3 3 0 1 1 9 5A3 3 0 0 1 15 5M8 19A3 3 0 1 1 2 19A3 3 0 0 1 8 19M22 19A3 3 0 1 1 16 19A3 3 0 0 1 22 19',tree:'M9 3H15V9H9ZM12 9V12M5 15V12H19V15M2 15H8V21H2ZM16 15H22V21H16Z',code:'M7 7L2 12 7 17M17 7L22 12 17 17M14 4L10 20',play:'M6 4L20 12 6 20Z',pause:'M8 5V19M16 5V19',check:'M5 12L10 17 20 7',close:'M5 5L19 19M5 19L19 5',clock:'M21 12A9 9 0 1 1 3 12A9 9 0 0 1 21 12M12 7V12L16 14',more:'M9 6L15 12 9 18'}
const ic=k=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=ic(x.dataset.icon))
const today=()=>Number(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date()).replaceAll('-',''))
let tab=0,day=Math.max(0,Math.min(4,today()-20261218)),filter=0,state={},toastId
try{state=JSON.parse(localStorage.getItem(storageScope+'eda-final-26'))||{}}catch{}
if(!state.originales){
 if(Object.keys(state.answers||{}).length||Object.keys(state.trace||{}).length){try{localStorage.setItem(storageScope+'eda-version-anterior',JSON.stringify(state))}catch{}}
 for(const i of [0,1,2,3,4,5,10,11,12,13,17,18,23])for(const field of ['answers','done','history','daysDone','questions','fixed'])if(state[field])delete state[field][i]
 state.trace={};state.originales=true
}
if(!state.fresh24){
 state.prior24={trace:state.trace||{}}
 for(let f of ['done','answers','questions','fixed','daysDone','history','pending','feedback']){
  if(state[f]){state.prior24[f]=[state[f][0],state[f][1]];delete state[f][0];delete state[f][1]}
 }
 state.fresh24=true;state.trace={}
}
state.done??={};state.level??={};state.answers??={};state.trace??={};state.notes??=''
function save(){try{localStorage.setItem(storageScope+'eda-final-26',JSON.stringify(state))}catch{$('save').textContent='Almacenamiento no disponible. Copia el resumen antes de salir.'}}
function notify(msg){$('toast').textContent=msg;$('toast').style.display='block';clearTimeout(toastId);toastId=setTimeout(()=>$('toast').style.display='none',3500)}
const levels=['Sin comprobar','Con ayuda','Autónomo','A tiempo']
const all=tasks.slice(0,26).map((_,i)=>i),ids=d=>[...(window.extraForDay?.(d)||[]),...all.filter(i=>tasks[i][0]===d)],done=i=>!!state.done[i],total=l=>l.filter(done).length
const names=['Mi plan de estudio','Mi progreso','Materiales','Clases en vídeo','Banco de exámenes','Inicio'],tabs=['Plan','Progreso','Materiales','Clases','Practicar']
const tile=n=>'<span class="tile c'+n+'">'+ic(colors[n])+'</span>'
const duration=m=>m>=60?Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':''):m+' min'
const files=k=>k==='both'?['Enero-Cuestiones.pdf','Junio-Cuestiones.pdf']:k==='sim'?['Simulacro-Cuestiones.pdf','Simulacro-Grafos.pdf','Simulacro-Arboles.pdf']:k?[k]:[]
const fileLink=(f,t)=>'<a class="file" target="_blank" rel="noopener" href="material/'+f+'">'+t+'</a>'
function render(){
 if(window.refreshStudy)refreshStudy()
 document.body.dataset.tab=tab
 $('nav').innerHTML=[0,4,1,2,3].map(i=>'<button data-tab="'+i+'" class="'+(i===tab?'on':'')+'" aria-pressed="'+(i===tab)+'">'+ic(['calendar','chart','book','film','layers'][i])+tabs[i]+'</button>').join('')
 $('heading').textContent=names[tab]
 $('subtitle').textContent=['18–22 de diciembre · 13 h de preparación','Objetivo del simulacro · 5,5 sobre 10','Enunciados y referencia de Java','Vídeos y apuntes','Finales de 2017 a 2026 · Duración y dificultad orientativas'][tab]
 const scheduled=[...all,...(window.reviews?.()||[]).map(x=>x.id)]
 let n=total(scheduled),p=Math.round(100*n/scheduled.length)
 if(tab===0&&scheduled.length>all.length)$('subtitle').textContent='18–22 de diciembre · '+(scheduled.length-all.length)+' ejercicios de refuerzo añadidos'
 $('count').textContent=n+' de '+scheduled.length+' tareas';$('percent').textContent=p+'% completado';$('bar').style.width=p+'%'
 if(tab===5){renderHome();return}
 if(tab===3){renderClasses();return}
 if(tab===4){renderPractice();return}
 if(tab===1){$('page').innerHTML='<div class="boxTitle"><h2>Dominio por tema</h2><button class="secondary" data-log>Ver registro</button></div><p class="intro">Actualiza cada tema tras corregirlo. Marca «A tiempo» después de dos aciertos sin pistas en problemas distintos dentro del plazo.</p>'+topics.map((t,i)=>'<section class="box topic"><div class="headInfo">'+tile(i)+'<h3>'+t+'</h3></div><div class="filters">'+levels.map((a,j)=>'<button data-level="'+i+','+j+'" aria-pressed="'+((state.level[i]||0)===j)+'" class="'+((state.level[i]||0)===j?'on':'')+'">'+a+'</button>').join('')+'</div></section>').join('');return}
 if(tab===2&&accountScope!=='principal'){
  $('page').innerHTML='<div class="box"><h2>Mis documentos</h2><p>Sube tus apuntes, imágenes y enunciados para consultarlos desde tu cuenta.</p><button class="primary" data-library>Abrir mi biblioteca</button></div>'
  if(hosted){
   const open=$('page').querySelector('[data-library]')
   open.insertAdjacentHTML('beforebegin','<form class="materialSearch"><input type="search" aria-label="Buscar en mis documentos" placeholder="Busca un archivo o asignatura…" id="materialQuery"><button class="secondary">Buscar</button></form>')
   $('materialQuery').form.onsubmit=e=>{e.preventDefault();cloudLibrary($('materialQuery').value)}
  }
  return
 }
 if(tab===2){
 let group=(name,arr)=>'<h2>'+name+'</h2>'+arr.map(([k,t,d,c])=>'<div class="resource">'+tile(c)+'<div><strong>'+t+'</strong><small>'+d+'</small></div>'+fileLink(k,'Abrir')+'</div>').join('')
 $('page').innerHTML='<div class="actions libraryLine"><button class="secondary" data-library>Mi carpeta</button><button class="secondary" data-media>Vídeo y sonido</button></div>'+group('Material de clase',[['TAD.pdf','Implementación de TAD en Java','Pilas · colas · listas · grafos · árboles',5],['Clase-Pasadizos.pdf','Pasadizos de Hogwarts','Grafos · curso 2026/27',3],['Clase-Incendio.pdf','Incendio en árboles binarios','Recursividad · curso 2026/27',4]])+'<div class="space"></div>'+group('Finales de 2025/26',['Enero','Junio'].flatMap(m=>['Cuestiones','Grafos','Arboles'].map((t,j)=>[m+'-'+t+'.pdf',m+' · '+['Cuestiones','Grafos','Árboles'][j],m==='Enero'?'Ordinaria · 21 de enero':'Extraordinaria · 15 de junio',[0,3,4][j]])))+'<details class="box"><summary>Simulacro reservado para el domingo</summary><div class="files">'+files('sim').map((f,i)=>fileLink(f,['Cuestiones','Grafos','Árboles'][i])).join('')+'</div></details>'
 const line=$('page').querySelector('.libraryLine')
 line.insertAdjacentHTML('beforebegin','<div class="materialSearch"><input id="materialQuery" type="search" aria-label="Buscar materiales" placeholder="Busca por tema o convocatoria…"><span role="status" id="materialCount"></span></div>')
 const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 $('materialQuery').oninput=e=>{
  const q=clean(e.target.value.trim())
  let count=0
  for(const entry of $('page').querySelectorAll('.resource')){
   entry.hidden=!clean(entry.textContent).includes(q)
   if(!entry.hidden)count++
  }
  for(const heading of $('page').querySelectorAll(':scope>h2')){
   let row=heading.nextElementSibling
   while(row?.classList.contains('resource')&&row.hidden)row=row.nextElementSibling
   heading.hidden=!row?.classList.contains('resource')
  }
  $('materialCount').textContent=q?count+' resultados':''
 }
 return}
 let list=ids(day),next=list.find(i=>!done(i))
 let rows=list.filter(i=>!filter||done(i)===(filter===2)).map(i=>{
 let [,t,m,c,title]=tasks[i]
 return '<div class="row '+(done(i)?'done':i===next?'next':'')+'"><button role="checkbox" aria-checked="'+done(i)+'" aria-label="Completar '+title+'" class="check" data-check="'+i+'">'+(done(i)?ic('check'):'')+'</button>'+tile(c)+'<button class="taskText" data-task="'+i+'"><strong>'+title+'</strong><small>'+ic('clock')+(i>=32?'Refuerzo':t)+' · '+duration(m)+(i<24?' · '+originals[sheets[i][0]].exam.split(' · ')[1]:'')+'</small></button><button aria-label="Abrir '+title+'" class="'+(i===next?'primary':'plain')+'" data-task="'+i+'">'+(i===next?'Empezar':ic('more'))+'</button></div>'}).join('')
 $('page').innerHTML='<div class="days">'+days.map(([d,_,m],i)=>'<button class="day '+(day===i?'on':'')+'" aria-pressed="'+(day===i)+'" data-day="'+i+'"><span>'+(today()===20261218+i?'Hoy':d.slice(0,3)+'<span class="desk">'+d.slice(3)+'</span>')+'</span><strong>'+(18+i)+' dic</strong><small>'+duration(m+(window.extraForDay?.(i)||[]).reduce((sum,id)=>sum+tasks[id][2],0))+'</small><div class="track"><div style="width:'+100*total(ids(i))/ids(i).length+'%"></div></div></button>').join('')+'</div><div class="boxTitle"><h2>'+days[day][1]+'</h2><small>'+total(list)+' de '+list.length+' hechas</small></div><div class="filters">'+['Todas','Pendientes','Hechas'].map((t,i)=>'<button data-filter="'+i+'" class="'+(filter===i?'on':'')+'">'+t+'</button>').join('')+'<button class="mobile" data-scroll="1">'+ic('timer')+'Reloj</button></div>'+(rows||'<div class="box empty">'+(filter===2?'Todavía no has marcado ninguna tarea.':'Has terminado las tareas de este día.')+'</div>')+'<p class="muted">'+(day===4?'Examen a las 09:00. Prioriza llegar con tiempo.':'Las franjas son flexibles. Reserva 5 min de descanso entre bloques y 5 min para cerrar cada hora de estudio. El simulacro es continuo.')+'</p>'
}
const modal=$('modal')
function openBox(title,body){if(typeof moveDock==="function")moveDock(document.body);modal.innerHTML='<div class="boxTitle"><h2 id="modalTitle"></h2><button class="plain" aria-label="Cerrar" data-close="1">'+ic('close')+'</button></div>'+body;$('modalTitle').textContent=title;if(!modal.open)modal.showModal();modal.scrollTop=0}
function task(i){
 let [d,t,m,c,title,desc,src,k]=tasks[i]
 openBox(title,'<div class="source">'+(d<0?'Práctica libre':days[d][0]+' '+(18+d)+' · '+t)+' · '+duration(m)+'</div><p>'+desc+'</p><div class="actions"><button class="secondary" data-run="'+i+'">'+ic('timer')+'<span id="runLabel">Iniciar '+duration(m)+'</span></button><strong id="mini"></strong></div>'+(i===0?'<h3>Traza con teclado · opcional</h3><table><thead><tr><th>Fila</th><th>Sale de q</th><th>Sale de s</th><th>Salida acumulada</th></tr></thead><tbody>'+[1,2,3,4,5].map(r=>'<tr><td>'+r+'</td>'+['q','s','salida'].map(a=>'<td><input aria-label="Fila '+r+' '+a+'" data-trace="'+r+(a==="salida"?"l":a)+'"></td>').join('')+'</tr>').join('')+'</tbody></table>':'')+'<textarea id="attempt" aria-label="Mi intento" placeholder="'+(i===0?'¿Qué imprime el programa?':'Escribe tu respuesta o dibuja en la hoja…')+'"></textarea><div class="modalEnd"><button class="secondary" data-share="'+i+'">Copiar intento</button><button class="primary" data-done="'+i+'">'+(done(i)?'Marcar pendiente':'Marcar hecha')+'</button></div>')
 if(i===0){modal.querySelectorAll('input[data-trace]').forEach(x=>{x.value=state.trace[x.dataset.trace]||'';x.oninput=()=>{state.trace[x.dataset.trace]=x.value;save()}})}
 $('attempt').value=state.answers[i]||'';$('attempt').oninput=e=>{state.answers[i]=e.target.value;save()};tick()
}
function answer(i,text=state.answers[i]){return tasks[i][4]+' · '+tasks[i][6]+'\n'+(i===0?[1,2,3,4,5].map(n=>n+'. '+['q','s','salida'].map(k=>k+' = '+(state.trace[n+(k==='salida'?'l':k)]||'—')).join(' | ')).join('\n')+'\n':'')+(text||'')}
async function copy(text,btn){try{await navigator.clipboard.writeText(text);btn.textContent='Copiado';setTimeout(()=>btn.textContent=btn.id==='copy'?'Copiar resumen':'Copiar intento',1800)}catch{openBox('Selecciona y copia el texto','<textarea id="manualCopy" aria-label="Texto para copiar"></textarea>');$('manualCopy').value=text;$('manualCopy').select()}}
$('notes').value=state.notes;$('notes').oninput=e=>{state.notes=e.target.value;save()}
$('copy').onclick=e=>copy('EDa · 22/12/2026 a las 09:00 · Objetivo 5,5\nHechas: '+(all.filter(done).map(i=>tasks[i][4]).join(', ')||'Ninguna')+'\n'+topics.map((t,i)=>t+' · '+levels[state.level[i]||0]).join('\n')+'\nNotas: '+state.notes+'\nSiguiente: '+(tasks[all.find(i=>!done(i))]?.[4]||'Plan terminado'),e.currentTarget)
let timer=state.clock?{...state.clock}:state.timer||{len:1500,left:1500,end:0,kind:'Estudio',id:-1}
function persist(){state.timer=timer;state.clock={...timer};save()}
function setClockText(id,text){
 const node=$(id)
 if(node&&node.textContent!==text)node.textContent=text
}
function tick(){
 window.checkStudyGoal?.()
 if(timer.end){timer.left=Math.max(0,Math.ceil((timer.end-Date.now())/1000));if(!timer.left){window.onPomodoroEnd?.();if(state.pomodoro?.soundOptIn===true&&state.pomodoro.sound===true)try{let ctx=new AudioContext(),o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(ctx.destination);g.gain.value=.08;o.start();o.stop(ctx.currentTime+.4);o.onended=()=>ctx.close()}catch{}}}
 let time=[Math.floor(timer.left/60),timer.left%60].map(s=>String(s).padStart(2,'0')).join(':'),run=!!timer.end
 setClockText('time',time)
 const offset=String(100*(1-timer.left/timer.len))
 if($('arc').style.strokeDashoffset!==offset)$('arc').style.strokeDashoffset=offset
 setClockText('phase',!timer.left?'Tiempo cumplido':timer.kind==='Estudio'?'Concentración':'Descanso')
 let caption=run?'Pausar':timer.left===timer.len?'Iniciar':timer.left?'Reanudar':'Repetir'
 if($('start').textContent!==caption)$('start').innerHTML=ic(run?'pause':'play')+caption
 setClockText('timerNote',timer.id>=0?tasks[timer.id][4]:'')
 document.querySelectorAll('[data-min]').forEach(b=>b.classList.toggle('on',b.textContent===timer.kind))
 window.paintClocks?.()

}
function choose(minutes,kind='Estudio',id=-1){if(timer.left<timer.len&&timer.left>0||timer.end){if(!confirm('¿Cambiar el tiempo y dejar el bloque actual?'))return false}bankWork();timer={len:minutes*60,left:minutes*60,kind,id,end:0};persist();tick();return true}
function toggle(){
 tick()
 if(timer.end){bankWork();timer.end=0}
 else{if(!timer.left)timer.left=timer.len;startPhase()}
 persist();tick()
}
$('start').onclick=toggle;$('reset').onclick=()=>{bankWork();timer.end=0;timer.left=timer.len;persist();tick()}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const x=b.dataset
 if('tab'in x){if(tab===5&&+x.tab===0){day=currentDay();filter=0}tab=+x.tab;render()}
 if('day'in x){day=+x.day;filter=0;render()}
 if('filter'in x){filter=+x.filter;render()}
 if('task'in x){launchTask(+x.task);if(b.classList.contains('primary'))startExercise(+x.task)}
 if('close'in x)modal.close()
 if('scroll'in x)document.querySelector('.timer').scrollIntoView({behavior:'smooth'})
 if('level'in x){let [i,v]=x.level.split(',').map(Number);state.level[i]=v;save();render()}
 if('check'in x||'done'in x){let i=Number(x.check??x.done);if('done'in x&&state.sessionTime?.id===i&&!done(i)){finishExercise(i,true);return}state.done[i]=!done(i);recordDay(i);save();if(modal.open)modal.close();render()}
 if('share'in x){
  const i=+x.share
  const draft=$('chatInput')
  copy(answer(i,draft&&!draft.hidden&&draft.value.trim()?draft.value:state.answers[i]),b)
 }
 if('min'in x)choose(+x.min,b.textContent)
 if('run'in x)toggleExercise(+x.run)
})
render()
setInterval(()=>{
 if(timer.end)tick()
 else if(state.sessionTime?.since&&!document.hidden)window.paintClocks?.()
},400)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})

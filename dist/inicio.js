// El plan original no cambia de identificadores. Los refuerzos son tareas del banco.
const planStart=20261218,planEnd=20261221
const currentDay=()=>Math.min(4,Math.max(0,today()-planStart))
function flagKey(i){
 if(i>=32)return i
 return practiceIds.find(id=>sheets[id].length===sheets[i]?.length&&sheets[id].every(k=>sheets[i].includes(k)))??i
}
function isMarkedSource(i){return Array.isArray(state.reinforce[flagKey(i)])}
function inReviewBank(i){
 return isMarkedSource(i)||reviews().some(p=>p.id===i)||Object.keys(state.reinforce).some(k=>sheets[k]?.some(s=>sheets[i].includes(s)))
}
function reviews(){
 const seen=new Set(),out=[]
 for(const [key,picks] of Object.entries(state.reinforce)){
  if(!tasks[key]||!Array.isArray(picks))continue
  for(const p of picks){
   if(tasks[p?.id]?.[0]!==-1||seen.has(p.id)||!Number.isInteger(p.day)||p.day<0||p.day>3)continue
   seen.add(p.id);out.push({...p,from:+key})
  }
 }
 return out
}
function extraForDay(d){return reviews().filter(x=>x.day===d).map(x=>x.id)}
function markDifficult(i,from=currentDay()){
 const key=flagKey(i)
 if(isMarkedSource(i)){
  delete state.reinforce[key]
  save();render();paintDifficulty()
  return
 }
 const taken=reviews()
 const blocked=new Set([...sheets[i],...(!done(14)?sheets[14]:[]),...taken.flatMap(p=>sheets[p.id]),...all.filter(id=>done(id)||tasks[id][0]>=from).flatMap(id=>sheets[id])])
 const similar=similarIds(i).filter(id=>!done(id)&&!isMarkedSource(id)&&!sheets[id].some(k=>blocked.has(k)))
 const picks=[]
 for(let d=from;d<4&&picks.length<2;d++){
  const load=taken.filter(p=>p.day===d&&!done(p.id)).reduce((n,p)=>n+tasks[p.id][2],0)
  const n=similar.findIndex(id=>!load||load+tasks[id][2]<=25)
  if(n<0)continue
  picks.push({id:similar.splice(n,1)[0],day:d})
 }
 state.reinforce[key]=picks
 save();render();paintDifficulty()
}
function flagButton(i){
 const marked=isMarkedSource(i)
 return '<button class="subBtn difficultyFlag" data-reinforce="'+i+'" aria-pressed="'+marked+'" title="Añadir o quitar práctica similar del plan">'+ic('flag')+(marked?'En refuerzo':'Me cuesta')+'</button>'
}
function paintDifficulty(){
 for(const b of document.querySelectorAll('[data-reinforce]')){
  const marked=isMarkedSource(+b.dataset.reinforce)
  b.setAttribute('aria-pressed',String(marked))
  b.innerHTML=ic('flag')+(marked?'En refuerzo':'Me cuesta')
 }
}
function showReview(i){
 const marked=isMarkedSource(i)
 if(!marked)markDifficult(i)
 const picks=state.reinforce[flagKey(i)]
 panel('Refuerzo personal','<strong>'+h(tasks[i][4])+'</strong>'+
  (picks.length?'<p>Ejercicios similares en tu plan</p>'+picks.map(p=>'<div class="reviewItem"><b>'+(p.day+18)+' dic</b><span>'+h(tasks[p.id][4])+'</span><small>'+(done(p.id)?'Hecho':duration(tasks[p.id][2]))+'</small></div>').join(''):
  '<p>Guardado en «Para reforzar». '+(currentDay()===4?'El plan ha terminado.':'No quedan ejercicios similares libres que encajen antes del examen.')+'</p>')+
  '<div class="pngActions"><button class="primary" data-dismiss>Continuar</button><button class="link" id="removeReview">Quitar refuerzo</button></div>')
 $('removeReview').onclick=()=>{if(isMarkedSource(i))markDifficult(i);toolsBox.close()}
}
Object.assign(shapes,{flag:'M5 21V4C10 1 14 7 20 4V14C14 17 10 11 5 14'})
function streakInfo(now=today()){
 const dates=new Set(Object.values(state.daysDone).filter(d=>d>=planStart&&d<=Math.min(now,planEnd)))
 let n=0,last=Math.min(now,planEnd)
 if(!dates.has(last)&&now<=planEnd)last--
 while(dates.has(last--))n++
 const covered=dates.has(now),ended=now>planEnd
 let best=0,run=0
 for(let d=planStart;d<=planEnd;d++){run=dates.has(d)?run+1:0;best=Math.max(best,run)}
 return {n:ended?best:n,best,dates,covered,ended}
}
function streakHTML(){
 const {n,dates,covered,ended}=streakInfo()
 const status=ended?'Mejor racha':covered?'Objetivo de hoy cumplido':n?'Un ejercicio para mantenerla':'Completa un ejercicio hoy'
 return '<button class="streak runCard" data-streak><span class="flame '+(covered?'earned':'')+'">'+ic('fire')+'</span><span class="runText"><strong>'+(n?n+' día'+(n>1?'s':'')+' de racha':'Empieza tu racha')+'</strong><small>'+status+'</small></span><span class="runDays">'+[18,19,20,21].map(x=>'<span class="'+(dates.has(20261200+x)?'earned':today()===20261200+x?'now':'')+'" aria-label="'+x+' de diciembre'+(dates.has(20261200+x)?' completado':'')+'">'+(dates.has(20261200+x)?ic('check'):x)+'</span>').join('')+'</span></button>'
}
function streakPanel(){
 const {best,dates,covered,ended}=streakInfo(),d=currentDay()
 const pick=ids(d).filter(id=>!done(id)&&sheets[id]?.length).sort((a,b)=>tasks[a][2]-tasks[b][2])[0]??practiceIds.find(i=>tasks[i][2]<=6&&!done(i)&&sheets[i].every(k=>!sheets[14].includes(k)))
 panel('Tu racha hasta el examen','<div class="runSummary">'+ic('fire')+'<strong>'+dates.size+' de 4 días</strong><span>Mejor racha · '+best+(best===1?' día':' días')+'</span></div>'+
  '<p>'+(ended?'Se acabó el tramo de estudio. El día del examen queda libre.':covered?'Hoy ya has cumplido. '+(d===3?'Descansa antes del examen.':'Mañana puedes sumar otro día.'):'Marca como hecho un ejercicio del plan o del banco. Cuenta el día en que lo acabas, según la hora de Madrid.')+'</p>'+
  (!ended&&!covered&&pick!==undefined?'<button class="primary" id="dailyPick">'+h(tasks[pick][4])+' · '+duration(tasks[pick][2])+'</button>':''))
 if($('dailyPick'))$('dailyPick').onclick=()=>{toolsBox.close();launchTask(pick)}
}
function renderHome(){
 const d=currentDay(),list=ids(d),next=list.find(i=>!done(i))
 const last=state.place?.task,resume=tasks[last]&&!done(last)&&last!==24&&last!==25&&d<4
 const start=resume?last:next
 const pending=reviews().filter(p=>!done(p.id)).sort((a,b)=>a.day-b.day)
 const name=state.profile?.name?.trim().split(/\s+/)[0]
 $('heading').textContent=name?'Hola, '+name:'Tu estudio de hoy'
 $('subtitle').textContent=d===4?'Examen · 22 de diciembre a las 09:00':(22-18-d===1?'Mañana es el examen':'Quedan '+(4-d)+' días para el examen')+' · '+total(list)+' de '+list.length+' tareas de hoy'
 $('page').innerHTML='<section class="homeNext box"><div class="sectionLabel">'+(resume?'CONTINUAR ESTUDIANDO':'SIGUIENTE PASO')+'</div>'+
 (start!==undefined?'<h2>'+h(tasks[start][4])+'</h2><p>'+h(tasks[start][6])+' · '+duration(tasks[start][2])+'</p><div class="pngActions"><button class="primary" id="homeStart">'+ic('play')+(resume?'Continuar':'Empezar')+'</button><button data-tab="0" class="secondary">Plan de hoy</button></div>':'<h2>Has terminado por hoy</h2><button class="secondary" data-tab="0">Ver el plan</button>')+'</section>'+
 '<div class="homeLinks"><button class="box" id="homeBank">'+ic('layers')+'<strong>Banco de exámenes</strong><small>'+practiceIds.length+' ejercicios por tema</small></button><button class="box" id="homeReviews">'+ic('flag')+'<strong>Refuerzo</strong><small>'+(pending.length?pending.length+' pendientes':'Marca «Me cuesta» al practicar')+'</small></button></div>'+
 (pending.length?'<h2 class="reviewTitle">Para reforzar</h2>'+pending.slice(0,3).map(p=>'<button class="reviewItem" data-task="'+p.id+'"><b>'+(p.day+18)+' dic</b><span>'+h(tasks[p.id][4])+'</span><small>'+duration(tasks[p.id][2])+'</small></button>').join(''):'')
 if($('homeStart'))$('homeStart').onclick=()=>{if(resume)resumeLast();else{day=d;launchTask(start);if(sheets[start]?.length)startExercise(start)}}
 $('homeBank').onclick=()=>{resetFilters();tab=4;render()}
 $('homeReviews').onclick=()=>{resetFilters();practiceFilter='hard';tab=4;render()}
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-reinforce]')
 if(!button)return
 const i=+button.dataset.reinforce
 if(button.closest('#toolsBox')&&$('leaveTask')){
  markDifficult(i)
  $('timedReview')?.remove()
  button.insertAdjacentHTML('afterend','<small id="timedReview" role="status">'+(isMarkedSource(i)?'Refuerzo guardado · '+state.reinforce[flagKey(i)].length+' ejercicios añadidos':'Refuerzo retirado')+'</small>')
 }else showReview(i)
})
document.querySelector('.brand').onclick=()=>{tab=5;day=currentDay();filter=0;render();document.documentElement.scrollTop=0}
if(tab===0)tab=5

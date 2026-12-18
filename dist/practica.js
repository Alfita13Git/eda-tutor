// Las claves 30 y 31 pertenecen al historial de las primeras tareas del plan.
const practiceIds=tasks.flatMap((t,i)=>t?.[0]===-1?[i]:[])
const practiceTags=['Pilas','Colas','Listas','Prioridad','RAM','Grafos','Árboles','Java']
const tagTitle=t=>({Prioridad:'Colas con prioridad',RAM:'Complejidad y RAM'}[t]||t)
const planTags=[
 ['Colas','Pilas'],['RAM'],['Grafos'],['Árboles','Java'],['Listas'],['Prioridad','Colas'],
 ['Pilas','Listas'],['Prioridad','Listas'],['Colas','RAM'],['RAM','Pilas','Colas'],
 ['Grafos'],['Grafos','Java'],['Árboles'],['Árboles','Java'],[],['Pilas','Listas','Prioridad'],
 ['Grafos','Árboles','Java'],['Grafos','Java'],['Árboles','Java'],['Grafos'],['Árboles'],
 ['Grafos','Java'],['Árboles','Java'],['Pilas','Listas']
]
let practiceTag='',practiceFilter='pending'
function similarIds(i){
 const tags=tasks[i]?.[7]||planTags[i]||[]
 const score=id=>{
  const task=tasks[id]
  const common=tags.filter(t=>task[7].includes(t))
  const primary=tags[0]
  if(primary&&!common.some(t=>t!=='Java'))return -1
  return (task[7].includes(primary)?16:0)+(task[3]===tasks[i][3]?8:0)+common.length*4+
   (tags.includes('Java')===task[7].includes('Java')?3:0)-Math.min(2,Math.abs(task[2]-tasks[i][2])/10)
 }
 const candidates=practiceIds.filter(id=>id!==i&&score(id)>=0)
 return candidates.sort((a,b)=>Number(done(a))-Number(done(b))||score(b)-score(a)||a-b)
}
function practiceRow(i,switching=false){
 const task=tasks[i],status=done(i)?'Hecho':state.answers[i]?.trim()||state.history[i]?.length||sheets[i].some(k=>inkBank['ink.'+i+'-'+k]?.length)?'En curso':''
 return '<button class="practiceRow" '+(switching?'data-switch':'data-task')+'="'+i+'">'+tile(task[3])+
  '<span><strong>'+h(task[4])+'</strong><small>'+h(task[6])+'</small></span><span class="practiceTime">'+duration(task[2])+
  (status?'<small>'+status+'</small>':'')+'</span></button>'
}
function filteredPractice(){
 return practiceIds.filter(i=>(!practiceTag||tasks[i][7].includes(practiceTag))&&
  (practiceFilter==='all'||done(i)===(practiceFilter==='done')))
}
function renderPractice(){
 const list=filteredPractice()
 const next=list[0]
 const controls=['',...practiceTags].map(tag=>'<button data-topic="'+tag+'" aria-pressed="'+(practiceTag===tag)+'" class="'+(practiceTag===tag?'on':'')+'">'+(tag?tagTitle(tag):'Todos')+'</button>').join('')
 $('page').innerHTML='<section class="practice"><div class="boxTitle"><h2>Banco de exámenes</h2><strong>'+total(practiceIds)+' de '+practiceIds.length+' hechos</strong></div>'+
  '<div class="filters practiceTags" aria-label="Temas">'+controls+'</div>'+
  '<div class="boxTitle practiceOptions"><label><select aria-label="Estado de los ejercicios" id="practiceFilter"><option value="pending">Pendientes</option><option value="all">Todos los ejercicios</option><option value="done">Hechos</option></select> · '+list.length+'</label>'+
  (next!==undefined?'<button class="primary" data-task="'+next+'">'+(practiceFilter==='done'?'Repasar':'Empezar')+' · '+duration(tasks[next][2])+'</button>':'')+'</div>'+
  (list.length?list.map(i=>practiceRow(i)).join(''):'<div class="box empty"><p>'+(practiceFilter==='done'?'Aún no has completado ejercicios de este tema.':'Has terminado este tema.')+'</p><button id="allPractice" class="secondary">Ver todos los ejercicios del tema</button></div>')+'</section>'
 $('practiceFilter').value=practiceFilter
 $('practiceFilter').onchange=e=>{practiceFilter=e.target.value;renderPractice()}
 for(const button of $('page').querySelectorAll('[data-topic]'))button.onclick=()=>{
  practiceTag=button.dataset.topic;renderPractice()
  $('page').querySelector('[aria-pressed="true"][data-topic]')?.focus({preventScroll:true})
 }
 if($('allPractice'))$('allPractice').onclick=()=>{practiceFilter='all';renderPractice()}
}
function chooseSimilar(i){
 const ids=similarIds(i)
 const running=state.sessionTime?.id===i&&state.sessionTime.since
 panel('Otro ejercicio similar',(running?'<p>Al abrir otro ejercicio se pausará el actual.</p>':'')+
  ids.map(id=>practiceRow(id,true)).join('')+'<button id="goPractice" class="secondary">Ver todos los temas</button>')
 const leave=()=>{
  if(state.sessionTime?.id===i&&state.sessionTime.since)toggleExercise(i)
  toolsBox.close()
  stopVoice();recognition?.abort();moveDock(document.body)
  if($('campfire'))document.body.appendChild($('campfire'))
 }
 for(const button of toolsBox.querySelectorAll('[data-switch]'))button.onclick=()=>{
  leave();launchTask(+button.dataset.switch,focusMode)
 }
 $('goPractice').onclick=()=>{leave();modal.close();tab=4;practiceTag='';practiceFilter='all';render()}
}
if(hosted){
 const url=new URL(location.href)
 if(url.searchParams.get('practica')==='1'||sessionStorage.getItem('eda-open-practice')==='1'){
  sessionStorage.removeItem('eda-open-practice');url.searchParams.delete('practica')
  history.replaceState(history.state,'',url);tab=4
 }
}

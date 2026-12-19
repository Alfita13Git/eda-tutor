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
let practiceTag='',practiceFilter='all',practiceSearch='',practiceYear='',practiceTime='',practiceDifficulty='',practiceOrder='recent'
const normalizeSearch=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const practiceMeta=new Map(practiceIds.map(id=>{
 const t=tasks[id],src=originals[sheets[id][0]]
 const year=Number(src.exam.match(/20\d{2}$/)?.[0])
 const period=src.exam.startsWith('Ordinaria')?0:src.exam.startsWith('Extra')?1:2
 const difficulty=t[2]>=18||[32,75,97,163,164].includes(id)?'Alta':t[2]<=7?'Baja':'Media'
 const ram=[41,53,75,97,111,146].includes(id)
 const search=normalizeSearch([t[4],t[6],src.file,t[7].map(tagTitle).join(' '),ram?'modelo RAM':''].join(' '))
 return [id,{year,period,difficulty,ram,search}]
}))
function similarIds(i){
 const tags=tasks[i]?.[7]||planTags[i]||[]
 const ram=i===1||practiceMeta.get(i)?.ram
 const score=id=>{
  const task=tasks[id],common=tags.filter(t=>task[7].includes(t))
  if(!common.some(t=>t!=='Java')||sheets[id].some(k=>sheets[i].includes(k)))return -1
  return (ram&&practiceMeta.get(id).ram?60:0)+(task[7].includes(tags[0])?16:0)+(task[3]===tasks[i][3]?8:0)+common.length*4+
   (tags.includes('Java')===task[7].includes('Java')?3:0)-Math.min(3,Math.abs(task[2]-tasks[i][2])/10)
 }
 const candidates=practiceIds.filter(id=>id!==i&&score(id)>=0)
 return candidates.sort((a,b)=>Number(done(a))-Number(done(b))||score(b)-score(a)||a-b)
}
function practiceRow(i,switching=false){
 const task=tasks[i],status=done(i)?'Hecho':state.answers[i]?.trim()||state.draft[i]?.trim()||state.history[i]?.length||sheets[i].some(k=>inkBank['ink.'+i+'-'+k]?.length)?'En curso':''
 const meta=practiceMeta.get(i)
 return '<button class="practiceRow" '+(switching?'data-switch':'data-task')+'="'+i+'">'+tile(task[3])+
  '<span><strong>'+h(task[4])+'</strong><small>'+h(task[6])+(isMarkedSource(i)?' · Para reforzar':'')+(status?' · '+status:'')+'</small></span><span class="practiceTime">'+duration(task[2])+
  '<small class="grade grade'+meta.difficulty+'">'+meta.difficulty+'</small></span></button>'
}
function filteredPractice(){
 const words=normalizeSearch(practiceSearch).split(/\s+/)
 const list=practiceIds.filter(i=>{
  const m=practiceMeta.get(i),time=tasks[i][2]
  return (!practiceTag||tasks[i][7].includes(practiceTag))&&
   (practiceFilter==='all'||(practiceFilter==='hard'?inReviewBank(i):done(i)===(practiceFilter==='done')))&&
   (!practiceYear||m.year===+practiceYear)&&(!practiceDifficulty||m.difficulty===practiceDifficulty)&&
   (!practiceTime||(practiceTime==='long'?time>20:time<=+practiceTime))&&words.every(w=>m.search.includes(w))
 })
 return list.sort((a,b)=>{
  const x=practiceMeta.get(a),y=practiceMeta.get(b)
  const byYear=(practiceOrder==='oldest'?1:-1)*(x.year-y.year)||x.period-y.period
  const byField=practiceOrder==='name'?tasks[a][4].localeCompare(tasks[b][4],'es'):practiceOrder==='time'?tasks[a][2]-tasks[b][2]:0
  return byField||byYear||tasks[a][6].localeCompare(tasks[b][6],'es',{numeric:true})||a-b
 })
}
function renderPractice(){
 const controls=['',...practiceTags].map(tag=>'<button data-topic="'+tag+'" aria-pressed="'+(practiceTag===tag)+'" class="'+(practiceTag===tag?'on':'')+'">'+(tag?tagTitle(tag):'Todos')+'</button>').join('')
 const select=(id,label,items)=>'<select id="'+id+'" aria-label="'+label+'">'+items.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select>'
 const years=[...new Set([...practiceMeta.values()].map(m=>m.year))].sort((a,b)=>b-a)
 $('page').innerHTML='<section class="practice"><div class="boxTitle"><h2>Explorar ejercicios</h2><strong>'+total(practiceIds)+' de '+practiceIds.length+' hechos</strong></div>'+
  '<input type="search" id="practiceSearch" placeholder="Busca por nombre, tema o convocatoria" aria-label="Buscar por nombre, tema o convocatoria">'+
  '<div class="filters practiceTags" aria-label="Temas">'+controls+'</div><button class="secondary" id="toggleFilters" aria-controls="bankFilters" aria-expanded="false">'+ic('settings')+'Filtros</button><div class="practiceOptions" id="bankFilters">'+
  select('practiceYear','Año',[['','Todos los años'],...years.map(y=>[y,y])])+
  select('practiceTime','Tiempo estimado',[['','Duración'],[7,'Hasta 7 min'],[10,'Hasta 10 min'],[15,'Hasta 15 min'],[20,'Hasta 20 min'],['long','Más de 20 min']])+
  select('practiceDifficulty','Dificultad estimada',[['','Dificultad'],...['Baja','Media','Alta'].map(v=>[v,v])])+
  select('practiceFilter','Estado',[['all','Estado'],['pending','Pendientes'],['done','Hechos'],['hard','Para reforzar']])+
  select('practiceOrder','Orden',[['recent','Más recientes'],['oldest','Más antiguos'],['name','Por nombre'],['time','Más cortos']])+
  '</div><div class="boxTitle resultCount"><span id="matches" role="status"></span><button class="link" id="resetPractice">Limpiar filtros</button></div><div id="bankResults"></div></section>'
 const refresh=()=>{
  const list=filteredPractice()
  const applied=[practiceYear,practiceTime,practiceDifficulty,practiceFilter!=='all',practiceOrder!=='recent'].filter(Boolean).length
  $('toggleFilters').innerHTML=ic('settings')+'Filtros'+(applied?' · '+applied:'')
  $('matches').textContent=list.length+' de '+practiceIds.length+' ejercicios'
  $('bankResults').innerHTML=list.map(i=>practiceRow(i)).join('')||'<div class="box empty">No hay coincidencias. Prueba con menos filtros.</div>'
 }
 $('toggleFilters').onclick=()=>{const btn=$('toggleFilters');btn.setAttribute('aria-expanded',String(btn.getAttribute('aria-expanded')!=='true'))}
 $('practiceSearch').value=practiceSearch
 $('practiceSearch').oninput=e=>{practiceSearch=e.target.value;refresh()}
 for(const [id,value,set] of [['practiceFilter',practiceFilter,v=>practiceFilter=v],['practiceYear',practiceYear,v=>practiceYear=v],['practiceTime',practiceTime,v=>practiceTime=v],['practiceDifficulty',practiceDifficulty,v=>practiceDifficulty=v],['practiceOrder',practiceOrder,v=>practiceOrder=v]]){
  $(id).value=value;$(id).onchange=e=>{set(e.target.value);refresh()}
 }
 for(const button of $('page').querySelectorAll('[data-topic]'))button.onclick=()=>{
  practiceTag=button.dataset.topic;renderPractice()
  $('page').querySelector('[aria-pressed="true"][data-topic]')?.focus({preventScroll:true})
 }
 $('resetPractice').onclick=()=>{resetFilters();renderPractice();$('practiceSearch').focus({preventScroll:true})}
 refresh()
}
function resetFilters(){
 practiceTag=practiceSearch=practiceYear=practiceTime=practiceDifficulty='';practiceFilter='all';practiceOrder='recent'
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
 $('goPractice').onclick=()=>{leave();modal.close();tab=4;resetFilters();render()}
}
if(hosted){
 const url=new URL(location.href)
 if(url.searchParams.get('practica')==='1'||sessionStorage.getItem('eda-open-practice')==='1'){
  sessionStorage.removeItem('eda-open-practice');url.searchParams.delete('practica')
  history.replaceState(history.state,'',url);tab=4
 }
}

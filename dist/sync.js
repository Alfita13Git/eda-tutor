const localSave=save,inkBank={},fields=['reinforce','draft','answers','questions','history','fixed','daysDone','done','level','pending','trace']
state.pending??={};state.playlist??=[];state.reinforce??={}
function cloudKey(f,id){
 if(f==='trace')return 'trace.6'+id
 return f+'.'+(f!=='level'&&(+id===0||+id===1)?30+(+id):id)
}
let dbInk,readyInk=false,offline=false,syncing=false,syncTimer,problem='',lastSync=0
let planTutor=null
function planActive(){return hosted&&planTutor?.linked&&planTutor.expires>Date.now()+15000}
let meta=JSON.parse(localStorage.getItem(storageScope+'eda-sync-3')||'null')||{writer:crypto.randomUUID(),rev:{},cursor:0,dirty:[]}
const dirty=new Set(meta.dirty)
function flatten(){
 const d={}
 for(const k of extraKeys)if(state[k]!=null)d[k]=JSON.stringify(state[k])
 if(state.playlist.length)d.playlist=JSON.stringify(state.playlist)
 if(state.notes)d.notes=JSON.stringify(state.notes)
 for(const f of fields)for(const [id,v] of Object.entries(state[f]))if(v!=null)d[cloudKey(f,id)]=JSON.stringify(v)
 return d
}
if(state.timer&&!state.clock)state.clock={...state.timer}
let baseState=flatten()
displayReturn()
function remember(){
 meta.dirty=[...dirty]
 try{localStorage.setItem(storageScope+'eda-sync-3',JSON.stringify(meta))}catch{problem='No queda espacio local. Guarda una copia.'}
}
function paintStatus(){
 const msg=onPC?'Versión local · sin sincronizar':problem||(offline?'Sin conexión · pendiente':dirty.size?'Guardando…':!lastSync?'Conectando…':(hosted?'Guardado en tu cuenta':'Guardado en este PC'))
 $('syncInfo').textContent=msg+' · '+(planActive()?'ChatGPT vinculado':connected?'Tutor activo':'Tutor manual')
 $('syncInfo').classList.toggle('good',msg===(hosted?'Guardado en tu cuenta':'Guardado en este PC'))
 $('save').textContent=msg
 $('saveWarning').hidden=!(problem||offline)
 $('saveWarning').textContent=msg
 if($('online'))$('online').textContent=planActive()?'ChatGPT · '+planTutor.label:planTutor?.linked?'ChatGPT · Vuelve a vincular':connected?'Tutor activo · PC':'Corrección manual'
 if($('inkStatus'))$('inkStatus').textContent=problem||(!readyInk?'Preparando la hoja…':msg+' · '+(active===14&&!done(14)?'Simulacro sin pistas':sheets[active]?.length>1?'Tutor · '+sheets[active].length+' caras con tus trazos':'Tutor · Hoja con tus trazos'))
}
function schedule(){
 remember();paintStatus();clearTimeout(syncTimer);syncTimer=setTimeout(syncNow,650)
}
save=function(){
 localSave()
 const next=flatten()
 for(const k of new Set([...Object.keys(next),...Object.keys(baseState)]))if(baseState[k]!==next[k])dirty.add(k)
 baseState=next
 if(dirty.size)schedule()
}
function storeInk(k,v){
 if(!dbInk)return
 let t=dbInk.transaction('data','readwrite');t.objectStore('data').put(v,k)
 t.onabort=()=>{problem='No queda espacio para la copia local.';paintStatus()}
}
function commitInk(k,v){inkBank[k]=v;storeInk(k,v);dirty.add(k);schedule()}
function valueOfKey(k){return k.startsWith('ink.')?JSON.stringify(inkBank[k]||[]):baseState[k]??'null'}
async function api(url,body,signal){
 const headers={'X-EDA-Account':accountScope}
 if(body)Object.assign(headers,{'X-EDA':'1','Content-Type':'application/json'})
 const res=await fetch('/api/'+url,{cache:'no-store',headers,signal,...(body?{method:'POST',body:JSON.stringify(body)}:{})})
 let out
 try{out=await res.json()}catch{throw Error('Vuelve a iniciar el cuaderno local.')}
 if(res.status===401&&typeof location.replace==='function')location.replace('/')
 if(!res.ok)throw Object.assign(Error(out.error||'Conexión interrumpida.'),{status:res.status})
 return out
}
function receive(k,json){
 const v=JSON.parse(json),[field,cloudId]=k.split('.')
 let id=cloudId
 if(extraKeys.includes(field)){transport(field,v);return}
 if(field==='playlist'){state.playlist=v||[];window.refreshQueue?.();return}
 if(field==='trace'){if(!/^6[1-5][qsl]$/.test(id))return;id=id.slice(1)}
 else if(fields.includes(field)&&field!=='level'){
  if(id==='0'||id==='1')return
  if(id==='30'||id==='31')id=String(+id-30)
 }
 if(field==='backups')return
 if(field==='ink'){inkBank[k]=v||[];storeInk(k,v||[]);if(currentPaper?.key===k)currentPaper.redraw();return}
 if(field==='notes'){state.notes=v||'';$('notes').value=state.notes;return}
 if(!fields.includes(field))return
 if(v==null)delete state[field][id];else state[field][id]=v
 const el=field==='trace'?modal.querySelector('[data-trace="'+id+'"]'):+id===active?$(field==='answers'?'attempt':field==='questions'?'doubt':field==='draft'?'chatInput':'_'):null
 if(el&&el.value!==(v||''))el.value=v||''
 if(field==='answers'&&+id===active)modal.querySelector('.mentor')?.refreshAnswer?.()
 if(+id===active&&field==='done'&&modal.querySelector('[data-done]'))modal.querySelector('[data-done]').textContent=v?'Marcar pendiente':'Marcar hecha'
}
async function syncNow(){
 if(onPC||syncing||!readyInk){paintStatus();return}
 syncing=true;let again=false
 try{
  let items=[],size=0
  for(const key of dirty){
   const value=valueOfKey(key),len=new Blob([JSON.stringify(value)]).size
   if(value.length>420000){problem='Un campo es demasiado largo para sincronizarlo.';continue}
   if(items.length>=18||size+len>1240000)break
   size+=len;items.push({key,value,rev:meta.rev[key]||0})
  }
  const res=await api('sync?since='+meta.cursor,items.length?{items,writer:meta.writer,device:deviceType}:null)
  offline=false;connected=res.online;lastSync=Date.now()
  for(const a of items)if(!res.conflicts.includes(a.key)&&valueOfKey(a.key)===a.value)dirty.delete(a.key)
  let changed=false
  for(const r of res.rows){
   const k=r.name
   if(r.rev<=meta.cursor)continue
   if(k===currentPaper?.key&&currentPaper.drawing&&r.writer!==meta.writer)break
   if(r.writer!==meta.writer&&valueOfKey(k)!==r.value&&dirty.has(k)){
    const backup=valueOfKey(k)
    if(k.startsWith('ink.'))storeInk('copy-'+Date.now()+'-'+k,JSON.parse(backup))
    else localStorage.setItem(storageScope+'eda-copy-'+Date.now()+'-'+k,backup)
    problem='Edición simultánea · copia local guardada'
   }
   if(r.writer!==meta.writer||!dirty.has(k)){
    if(valueOfKey(k)!==r.value){receive(k,r.value);changed=true}
    dirty.delete(k)
   }
   meta.rev[k]=r.rev;meta.cursor=r.rev
  }
  if(changed){
   baseState=flatten();localSave();render();window.paintDifficulty?.();window.updateFixed?.();feedback(active);pollTutor()
  }
  remember();again=(res.rows.length===24||dirty.size>0)&&!problem
 }catch(e){offline=true;connected=false}
 finally{syncing=false;paintStatus();if(again){clearTimeout(syncTimer);syncTimer=setTimeout(syncNow,500)}}
}
const polling=new Set()
function recordReply(i,p,answer){
 const header=/^Material de apoyo EDa · ([^\r\n]{1,1400})\r?\n/.exec(answer)
 const refs=header?header[1].split(' | ').slice(0,8):undefined
 if(header)answer=answer.slice(header[0].length)
 const hist=state.history[i]??=[]
 if(!hist.some(x=>x.key===p.key))hist.push({refs,key:p.key,kind:p.kind,q:p.question,a:answer.replace(/\[(AVANZAR|REINTENTAR)\]/g,'').trim(),attempt:p.written,advance:p.action==='Corregir'&&answer.trim().endsWith('[AVANZAR]'),retry:answer.trim().endsWith('[REINTENTAR]')})
 state.history[i]=hist.slice(-30);state.feedback[i]=''
}
async function pollTutor(){
 for(const [id,p] of Object.entries(state.pending)){
  if(polling.has(p.key))continue
  polling.add(p.key);const i=+id
  try{
   const r=await api('result?id='+p.key)
   if(state.pending[i]?.key!==p.key||p.cancelled)continue
   if(r.status==='cancelled'){delete state.pending[i];save();feedback(i);continue}
   if(!r.answer)continue
   if(r.status==='failed')state.feedback[i]=r.answer
   else recordReply(i,p,r.answer)
   delete state.pending[i];save();feedback(i)
   if(p.talk&&i===active)speechStatus('')
   if(i!==active||!modal.open)notify('El tutor ha respondido en '+tasks[i][4])
  }catch(e){
   if([404,408].includes(e.status)&&state.pending[i]?.key===p.key){delete state.pending[i];state.feedback[i]=e.message;save();feedback(i)}
  }finally{polling.delete(p.key)}
 }
}
let preparing=null
async function cancelTutor(i){
 const current=state.pending[i]||(preparing?.task===i?preparing:null)
 if(!current)return
 current.cancelled=true
 if(current.controller){
  current.controller.abort()
  if(current.sent)api('chatgpt',{action:'cancel',id:current.key}).catch(()=>{})
  state.feedback[i]='Consulta cancelada.'
  return
 }
 try{
  await api('cancel',{id:current.key})
  if(state.pending[i]?.key===current.key)delete state.pending[i]
  state.feedback[i]='Consulta cancelada.'
  if(current.talk&&!state.draft[i]){
   state.draft[i]=current.question
   if(active===i&&$('chatInput'))$('chatInput').value=current.question
  }
  save()
 }catch{
  current.cancelled=false
  state.feedback[i]='No se pudo cancelar. Reintenta.'
  notify(state.feedback[i])
 }finally{feedback(i)}
}
async function ask(i,mode,png=null,chat='',turn=null){
 if(!turn)window.finishCall?.()
 if(!currentPaper||state.pending[i]||working>=0||i===14&&!done(i))return
 const action=mode.startsWith('Corrige')?'Corregir':mode.startsWith('Dame')?'Pista':'Explicar'
 const paper=currentPaper,attempt=answer(i).slice(0,1600)
 let request=query(i,mode,chat,!!png)
 if(action==='Corregir'&&!png&&!paper.hasInk()&&!state.answers[i]?.trim()&&!(i===0&&Object.values(state.trace).some(x=>x.trim()))&&!([15,16].includes(i)&&state.answers[14]?.trim())){
  $('response').textContent='Escribe o dibuja tu primer paso. Si te has bloqueado, pulsa «Una pista».';return
 }
 const info={key:crypto.randomUUID(),task:i,kind:mode.startsWith('Muéstrame la solución')?'solution':'tutor',action,written:attempt,question:chat||((png?'Analizar PNG':action)+' · '+paper.label+(state.questions[i]?' · '+state.questions[i]:'')),talk:!!chat}
 if(turn){info.key=turn.key;info.talk=false}
 if(!turn&&planActive()){info.controller=new AbortController();info.link=planTutor.link}
 preparing=info;working=i;state.feedback[i]='';if(!turn)window.selectSide?.(info.kind);feedback(i)
 if($('tutorLog'))$('tutorLog').followNext=true
 let image
 const manual=()=>paper===currentPaper&&chatBridge(i,mode,chat,png||'',image,request)
 try{
  image=await paper.tutorImages(png,false,()=>info.cancelled)
  if(!info.cancelled&&(state.notes||state.classNotes))request=await withStudyNotes(i,request,chat)
  if(info.cancelled)return
  if(onPC)throw Error('Abre el sitio privado para consultar al tutor.')
  if(info.controller){
   if(!image)throw Error('Actualiza el enunciado o adjunta una hoja antes de consultar a ChatGPT.')
   info.sent=true
   const r=await api('chatgpt',{action:'ask',id:info.key,link:info.link,query:request,image},info.controller.signal)
   if(info.cancelled)return
   recordReply(i,info,r.answer)
   if(chat&&state.draft[i]?.trim()===chat){delete state.draft[i];if(i===active&&$('chatInput'))$('chatInput').value=''}
   save();feedback(i)
   if(i!==active||!modal.open)notify('ChatGPT ha respondido en '+tasks[i][4])
   else if(chat)speechStatus('')
   return
  }
  if(hosted&&!connected&&(await sessionInfo).pcTutor){
   const pc=await api('tutor-pc')
   connected=pc.online;paintStatus()
   if(info.cancelled)return
  }
  if(turn&&!connected)throw Error('El tutor del PC está desconectado.')
  if(!connected){await manual();return}
  if(hosted&&!image)throw Error('Actualiza el enunciado o adjunta una hoja antes de pedir ayuda.')
  await api('submit',{key:info.key,id:i,action,query:request,image})
  if(info.cancelled){await api('cancel',{id:info.key});return}
  state.pending[i]=info
  if(chat&&!turn){
   if(state.draft[i]?.trim()===chat){
    delete state.draft[i]
    if(active===i&&$('chatInput'))$('chatInput').value=''
   }
   if(active===i)speechStatus(Array.isArray(image)?'Pregunta enviada con las '+sheets[i].length+' caras del ejercicio.':'Pregunta enviada. El tutor está preparando la respuesta.')
  }
  save();pollTutor()
 }catch(e){
  if(info.cancelled)return
  if(info.controller&&[403,409].includes(e.status))refreshPlanTutor().catch(()=>{})
  if(!turn&&!info.controller&&image!==undefined&&e.status===503&&active===i){connected=false;paintStatus();await manual();return}
  state.feedback[i]=e.message||'No se pudo enviar la consulta.'
  if(active===i&&chat&&!turn)speechStatus(state.feedback[i])
 }
 finally{preparing=null;working=-1;feedback(i)}
}
async function initStudy(){
 if(!hosted&&!localStorage.getItem(storageScope+'eda-v5-init')){
  for(const k of extraKeys)if(baseState[k]!==undefined&&!meta.rev[k])dirty.add(k)
  localStorage.setItem(storageScope+'eda-v5-init','1')
 }
 if(!hosted&&!localStorage.getItem(storageScope+'eda-sync-3'))for(const k of Object.keys(baseState))dirty.add(k)
 try{
  await new Promise((ok,fail)=>{
   const q=indexedDB.open(storageScope+'eda-cuaderno',1)
   q.onupgradeneeded=()=>q.result.createObjectStore('data')
   q.onerror=fail
   q.onsuccess=()=>{dbInk=q.result;let r=dbInk.transaction('data').objectStore('data').openCursor()
    r.onerror=fail;r.onsuccess=()=>{let c=r.result;if(!c){ok();return}if(c.key.startsWith('ink.'))inkBank[c.key]=c.value;c.continue()}
   }
  })
 }catch{problem='Sin copia local de los trazos. Mantén la conexión.'}
 readyInk=true;currentPaper?.redraw();localSave();remember();paintStatus();await syncNow();pollTutor()
}
window.addEventListener('online',syncNow)
document.addEventListener('visibilitychange',()=>{syncNow();if(!document.hidden)pollTutor()})
setInterval(()=>{if(!document.hidden)syncNow()},hosted?30000:5500)
setInterval(()=>{if(!document.hidden)pollTutor()},3300)
initStudy()

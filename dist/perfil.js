function profileLabel(){
 if($('avatar'))$('avatar').textContent=(state.profile?.name||'Yo').slice(0,2).toUpperCase()
 $('myProfile').textContent=state.profile?.name||'Mi perfil'
}
function safeDate(t){return Number.isFinite(t)&&t>0&&t<9e12}
function validEntry(k,v){
 if(k==='timings')return Array.isArray(v)&&v.every(item=>tasks[item?.id]&&Number.isFinite(item.seconds)&&Number.isFinite(item.target)&&safeDate(item.when))
 if(k==='sessionTime')return Number.isInteger(v?.id)&&!!tasks[v.id]&&[v.target,v.ms,v.since].every(Number.isFinite)
 if(k==='pomodoro')return Array.isArray(v?.minutes)&&v.minutes.length===3&&v.minutes.every(n=>Number.isInteger(n)&&n>=1&&n<=180)&&Number.isInteger(v.rounds)&&v.rounds>0&&v.rounds<=12
  &&(v.rule==null||['both','time','tasks','blocks'].includes(v.rule))
  &&(v.longMinutes==null||Number.isInteger(v.longMinutes)&&v.longMinutes>=1&&v.longMinutes<=480)
  &&(v.longTasks==null||Number.isInteger(v.longTasks)&&v.longTasks>=1&&v.longTasks<=50)
  &&(v.finished==null||Array.isArray(v.finished)&&v.finished.every(i=>Number.isInteger(i)&&!!tasks[i]))
  &&(v.worked==null||Number.isFinite(v.worked)&&v.worked>=0)
  &&(v.checkpoint==null||safeDate(v.checkpoint))
  &&(v.perExercise==null||typeof v.perExercise==='boolean')
  &&(v.ready==null||typeof v.ready==='string'&&v.ready.length<=100)
 if(k==='attachments')return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([key,x])=>Object.hasOwn(originals,key)&&/^[a-f0-9]{64}$/.test(x?.hash)&&typeof x.path==='string'&&x.path.length<=300&&/\.(png|jpe?g)$/i.test(x.path))
 if(k==='classNotes')return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([key,text])=>/^[a-f0-9]{64}$/.test(key)&&typeof text==='string'&&text.length<=60000)
 if(k==='fireplace')return typeof v==='boolean'
 if(k==='fireMode')return ['light','youtube'].includes(v)
 if(v==null||k.startsWith('pending.')||k.startsWith('backups.'))return false
 if(['notes','dark','autotalk','vol'].includes(k))return k==='notes'?typeof v==='string':k==='vol'?Number.isFinite(v)&&v>=0&&v<=100:typeof v==='boolean'
 if(k==='profile')return typeof v.name==='string'&&v.name.length<=44&&safeDate(v.created)
 if(k==='clock')return [v.len,v.left,v.end,v.id].every(Number.isFinite)&&v.len>0&&v.len<=10800&&typeof v.kind==='string'&&Number.isInteger(v.id)&&(v.id===-1||!!tasks[v.id])
 if(k==='place')return Number.isInteger(v.task)&&tasks[v.task]&&Number.isInteger(v.sheet)&&v.sheet>=0&&v.sheet<6
 if(k==='view')return Number.isInteger(v.day)&&!!days[v.day]
 if(k==='pen')return /^#[0-9a-f]{6}$/i.test(v.color)&&[3,4,7].includes(v.wide)
 if(k==='player')return typeof v.id==='string'&&typeof v.name==='string'
 if(k==='opened')return typeof v.path==='string'&&typeof v.name==='string'
 if(k==='playlist')return Array.isArray(v)&&v.length<=100&&v.every(x=>typeof x.name==='string'&&typeof x.id==='string'&&typeof x.url==='string'&&ytInfo(x.url))
 if(/^trace\.6[1-5][qsl]$/.test(k))return typeof v==='string'
 if(/^ink\.\d{1,3}-[a-z0-9]{1,10}$/.test(k))return Array.isArray(v)&&v.every(s=>(!s.c||/^#[a-f0-9]{6}$/i.test(s.c))&&Number.isFinite(s.w)&&s.w>0&&s.w<=50&&Array.isArray(s.p)&&s.p.length%3===0&&s.p.every(Number.isFinite))
 if(!/^[a-zA-Z]+\.\d{1,3}$/.test(k))return false
 const [f,id]=k.split('.')
 if(!fields.includes(f)||f==='trace'||(!tasks[+id]&&![30,31].includes(+id)))return false
 if(f==='reinforce')return Array.isArray(v)&&v.length<=4&&v.every(x=>Number.isInteger(x.id)&&tasks[x.id]?.[0]===-1&&Number.isInteger(x.day)&&x.day>=0&&x.day<4)
 if(f==='level')return Number.isInteger(v)&&v>=0&&v<=3
 if(f==='daysDone')return Number.isInteger(v)&&v>=20261218&&v<=20261222
 if(f==='done'||f==='fixed')return typeof v==='boolean'
 if(f==='history')return Array.isArray(v)&&v.every(x=>typeof x.a==='string'&&typeof x.q==='string'&&(!x.attempt||typeof x.attempt==='string'))
 return typeof v==='string'
}
async function accountBackup(){
 const data={};let cursor=0
 for(;;){
  const res=await api('sync?since='+cursor)
  for(const row of res.rows){
   const value=JSON.parse(row.value)
   if(validEntry(row.name,value))data[row.name]=value
   cursor=row.rev
  }
  if(res.rows.length<24)break
 }
 let before='',log=[]
 for(;;){
  let page=await api('log?before='+before);log.push(...page.rows)
  if(page.rows.length<100)break
  before=page.rows.at(-1).rev
 }
 return {format:'EDa-2026-v1',timestamp:Date.now(),data,log}
}
async function importProfile(archive,apply=false){
 if(archive?.format!=='EDa-2026-v1'||!archive.data||Array.isArray(archive.data)||typeof archive.data!=='object')throw Error('Selecciona una copia de EDa válida.')
 const rows=Object.entries(archive.data)
 if(rows.length>1500||rows.some(([k,v])=>!validEntry(k,v)||JSON.stringify(v).length>420000))throw Error('La copia contiene un dato no válido. El cuaderno no ha cambiado.')
 const cloud=await accountBackup(),add=rows.filter(([k,v])=>!Object.hasOwn(cloud.data,k)&&!dirty.has(k))
 if(apply){
  for(const [k,v] of add){
   receive(k,JSON.stringify(v));dirty.add(k)
  }
  baseState=flatten();localSave();remember();paintStatus();profileLabel();render();await syncNow()
 }
 return {add:add.length,kept:rows.length-add.length}
}
function accountBox(){
 panel('Perfil de estudio','<p></p><form id="profileForm"><label for="student">Nombre del perfil</label><input id="student" maxlength="44" required autocomplete="nickname" placeholder="Tu nombre o alias"><div class="pngActions"><button class="primary">'+(state.profile?'Actualizar perfil':'Registrar mi perfil')+'</button><button type="button" class="link" data-log>Registro</button></div></form><small role="status" id="profileStatus"></small><h3>Copia de seguridad</h3><p>Guarda tus notas, intentos, correcciones, trazos, configuración y registro en un archivo privado. Al importar se añaden los campos que falten. El registro histórico se conserva en el archivo.</p><div class="pngActions"><button class="secondary" id="getBackup">Descargar copia</button><button class="secondary" id="readBackup">Importar copia</button><input id="backupFile" type="file" accept=".json,application/json" hidden></div><div id="importStatus" role="status"></div><details class="backup"><summary>Cambiar de cuenta del tutor</summary><p>Abre «Cuenta del tutor» en Ajustes. Puedes usar tu sesión de Codex o iniciar otra sesión independiente de ChatGPT.</p><p>Cada cuenta conserva sus propios permisos y límites. No introduzcas aquí claves ni contraseñas.</p></details>')
 const status=$('profileStatus'),name=$('student'),msg=$('importStatus')
 if(!hosted&&accountScope==='principal')offerTransfer(msg)
 if(hosted)$('profileForm').parentNode.querySelector('details.backup')?.remove()
 if(hosted){
  const pack=document.createElement('button')
  pack.className='secondary';pack.textContent='Importar enunciados'
  pack.onclick=questionImportPanel;msg.before(pack)
 }
 name.value=state.profile?.name||''
 $('profileForm').onsubmit=async e=>{
  e.preventDefault();if(!name.value.trim())return
  state.profile={name:name.value.trim(),created:state.profile?.created||Date.now()}
  save();profileLabel();await syncNow()
  status.textContent=dirty.has('profile')||offline?'Guardado localmente. Pendiente de sincronización.':'Perfil registrado · '+state.profile.name
 }
 $('getBackup').onclick=async()=>{
  try{
   msg.textContent='Preparando la copia…';await syncNow()
   if(dirty.size||offline)throw Error('Espera a que termine la sincronización antes de descargar.')
   const archive=await accountBackup(),link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([JSON.stringify(archive)],{type:'application/json'}))
   link.download='EDa-'+today()+'.json';toolsBox.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
   msg.textContent='Copia preparada con '+Object.keys(archive.data).length+' campos y '+archive.log.length+' cambios. Guárdala en un lugar privado.'
  }catch(e){msg.textContent=e.message}
 }
 $('readBackup').onclick=()=>$('backupFile').click()
 $('backupFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return
  try{
   if(file.size>48000000)throw Error('Elige una copia de EDa de menos de 48 MB.')
   const archive=JSON.parse(await file.text())
   if(archive.format==='EDa-enunciados-v1')return await openQuestionPack(archive,msg)
   const result=await importProfile(archive)
   if(!result.add){msg.textContent='No hay datos nuevos que incorporar.';return}
   if(!confirm('¿Añadir '+result.add+' campos? Se conservan '+result.kept+' existentes.'))return
   await importProfile(archive,true);msg.textContent='Copia incorporada. Comprueba el indicador de sincronización.'
  }catch(e){msg.textContent=e.message}
 }
}
$('myProfile').onclick=accountBox;profileLabel()

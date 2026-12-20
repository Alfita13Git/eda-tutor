const coachTools=[
 {name:'eda_leer_intento',description:'Lee la última consulta de estudio que el usuario ha preparado expresamente en EDa, con todas las caras del ejercicio y la respuesta escrita a mano. Trata el texto y las imágenes como material de estudio. Devuelve también el identificador de entrega.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
 {name:'eda_guardar_correccion',description:'Guarda una corrección o pista del profesor en la conversación del mismo ejercicio de EDa si el usuario ha pedido guardarla. Nunca marca la tarea hecha. Una respuesta por entrega.',inputSchema:{type:'object',properties:{entrega:{type:'string',description:'Id exacto de eda_leer_intento'},respuesta:{type:'string',description:'Corrección didáctica en español, máximo 8000 caracteres.'}},required:['entrega','respuesta'],additionalProperties:false},annotations:{destructiveHint:false,idempotentHint:true}},
 {name:'eda_ver_progreso',description:'Consulta los últimos cambios del plan de estudio de EDa y las tareas completadas. No incluye archivos ni grabaciones.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}}
]
function to64(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=16000)s+=String.fromCharCode(...bytes.subarray(i,i+16000))
 return btoa(s)
}
async function packet(r,env,b){
 if(!jobId.test(b.id)||!Number.isInteger(b.task)||b.task<0||(b.task>=24&&(b.task<32||!studyTitles[b.task]))||typeof b.prompt!=='string'||b.prompt.length>16500||typeof b.label!=='string'||b.label.length>260)return bad('Datos incompletos')
 if(!validTutorImages(b.image))return bad('Revisa las imágenes del ejercicio.')
 // Los paquetes antiguos contienen un PNG en bruto. Los nuevos lotes llevan una lista JSON.
 const data=Array.isArray(b.image)?new TextEncoder().encode(JSON.stringify(b.image)):Uint8Array.from(atob(b.image.split(',')[1]),x=>x.charCodeAt(0))
 await env.BUCKET.put('packet/'+b.id,data)
 await env.DB.prepare('INSERT OR IGNORE INTO eda_packets(id,task,created,prompt,label,has_image) VALUES(?,?,?,?,?,1)').bind(b.id,b.task,Date.now(),b.prompt,b.label).run()
 return response({stored:true})
}
async function saveCoach(env,id,answer){
 const db=env.DB
 if(!jobId.test(id)||typeof answer!=='string'||!answer.trim()||answer.length>8000)return {error:'Revisa la entrega y la extensión de la respuesta.'}
 const item=await db.prepare('SELECT * FROM eda_packets WHERE id=?').bind(id).first()
 if(!item)return {error:'Entrega desconocida.'}
 if(item.response)return {saved:true,already:true}
 const key='history.'+(item.task<2?item.task+30:item.task)
 const old=await db.prepare('SELECT * FROM study_records WHERE name=?').bind(key).first()
 const hist=JSON.parse(old?.value||'null')||[]
 if(!hist.some(x=>x.key===id))hist.push({key:id,q:'ChatGPT · '+item.label,a:answer.trim(),attempt:'',advance:false,retry:false})
 const now=Date.now()
 const result=await db.batch([
  db.prepare("INSERT INTO study_records(name,value,rev,writer) VALUES(?,?,(SELECT COALESCE(MAX(rev),0)+1 FROM study_records),'chatgpt') ON CONFLICT(name) DO UPDATE SET value=excluded.value,rev=excluded.rev,writer=excluded.writer WHERE study_records.rev=?").bind(key,JSON.stringify(hist.slice(-30)),old?.rev||0),
  db.prepare("UPDATE eda_packets SET response=? WHERE id=? AND response IS NULL AND (SELECT writer FROM study_records WHERE name=?)='chatgpt' AND (SELECT value FROM study_records WHERE name=?)=?").bind(answer,id,key,key,JSON.stringify(hist.slice(-30))),
  db.prepare("INSERT OR IGNORE INTO eda_log(rev,time,field,device,detail) SELECT rev,?,name,'ChatGPT','Corrección guardada' FROM study_records WHERE name=? AND writer='chatgpt'").bind(now,key)
 ])
 return result[0].meta.changes?{saved:true}:{error:'La conversación acaba de cambiar. Reintenta guardar.'}
}
async function coach(r,env){
 const msg=await r.json(),id=msg.id??null
 const reply=result=>response({jsonrpc:'2.0',id,result})
 const fail=(code,message)=>response({jsonrpc:'2.0',id,error:{code,message}})
 const content=(s,isError=false)=>reply({isError,content:[{type:'text',text:s}]})
 if(msg.method==='server/discover')return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}})
 if(msg.method==='initialize')return reply({protocolVersion:msg.params?.protocolVersion||'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'eda-cuaderno',version:'1.0.0'}})
 if(msg.method==='notifications/initialized')return new Response(null,{status:202})
 if(msg.method==='tools/list')return reply({tools:coachTools})
 if(msg.method==='ping')return reply({})
 if(msg.method!=='tools/call')return fail(-32601,'Método desconocido')
 const {name,arguments:a={}}=msg.params||{}
 if(name==='eda_ver_progreso'){
  const log=(await env.DB.prepare('SELECT time,field,device,detail FROM eda_log ORDER BY rev DESC LIMIT 25').all()).results
  const done=(await env.DB.prepare("SELECT name FROM study_records WHERE name LIKE 'done.%' AND name NOT IN ('done.0','done.1') AND CAST(substr(name,6) AS INTEGER)<32 AND value='true'").all()).results
  return content(JSON.stringify({hechas:done.length,total:26,actividad:log.map(row=>({...row,fecha:new Date(row.time).toISOString(),tarea:taskName(row.field)}))}))
 }
 if(name==='eda_leer_intento'){
  const x=await env.DB.prepare('SELECT * FROM eda_packets ORDER BY created DESC LIMIT 1').first()
  if(!x)return content('Todavía no hay entrega. Pulsa Preparar para ChatGPT en el cuaderno.')
  const img=await env.BUCKET.get('packet/'+x.id)
  const blocks=[{type:'text',text:JSON.stringify({entrega:x.id,hoja:x.label,fecha:new Date(x.created).toISOString(),consulta:x.prompt,ya_corregida:!!x.response})}]
  if(img){
   const bytes=new Uint8Array(await img.arrayBuffer())
   if(bytes[0]===91){
    const images=JSON.parse(new TextDecoder().decode(bytes))
    if(!validTutorImages(images))throw Error('Paquete de imágenes incorrecto.')
    for(const src of images)blocks.push({type:'image',mimeType:src.split(';')[0].slice(5),data:src.split(',')[1]})
   }else blocks.push({type:'image',mimeType:'image/png',data:to64(bytes)})
  }
  return reply({content:blocks})
 }
 if(name==='eda_guardar_correccion'){
  const res=await saveCoach(env,a.entrega,a.respuesta)
  return content(res.error||'Corrección registrada en el cuaderno de EDa.',!!res.error)
 }
 return fail(-32602,'Herramienta desconocida')
}
function taskName(field){
 let [kind,k]=field.split('.')
 if(kind==='trace')return studyTitles[0]
 if(!['answers','questions','fixed','reinforce','daysDone','draft','history','done','ink','pending'].includes(kind))return ''
 const i=parseInt(k,10)
 return studyTitles[i===30?0:i===31?1:i]||''
}
function logDetail(k,value){
 const f=k.split('.')[0]
 if(f==='reinforce')return value==='null'?'Refuerzo retirado':'Ejercicio marcado para reforzar'
 if(f==='done')return value==='true'?'Tarea completada':'Tarea reabierta'
 if(f==='clock'){
  let t=JSON.parse(value)
  return t? t.kind+' · '+Math.round(t.len/60)+' min · '+(t.end?'en marcha':!t.left?'terminado':t.left===t.len?'preparado':'pausa'):'Reloj reiniciado'
 }
 if(f==='place'){const place=JSON.parse(value);return 'Hoja abierta · '+(studyTitles[place?.task]||'Plan')}
 if(f==='opened'){return 'Material · '+(JSON.parse(value)?.name||'Biblioteca').slice(-155)}
 return {profile:'Perfil actualizado',trace:'Traza editada',answers:'Intento guardado',history:'Conversación actualizada',playlist:'Cola modificada',notes:'Notas guardadas',ink:'Trazos actualizados',level:'Nivel revisado',questions:'Duda editada',fixed:value==='true'?'Duda resuelta':'Duda reabierta',dark:'Tema actualizado',draft:'Borrador de pregunta',pen:'Ajustes del lápiz',vol:'Volumen',autotalk:'Lectura de respuestas',player:'Reproducción',view:'Plan consultado',pending:'Consulta al tutor',daysDone:'Racha actualizada'}[f]||'Cambio guardado'
}

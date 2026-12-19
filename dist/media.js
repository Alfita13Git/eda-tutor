let library=[],localUrl='',fireCtx,fireVolume,fireAnimation,lastObject,drawFire
function dbHandle(handle){
 return new Promise((resolve,reject)=>{
 let req=indexedDB.open(storageScope+'eda-files',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('folders')
 req.onerror=()=>reject(req.error)
 req.onsuccess=()=>{let db=req.result;let t=db.transaction('folders',handle===undefined?'readonly':'readwrite'),o=t.objectStore('folders'),op=handle===undefined?o.get('study'):handle===null?o.delete('study'):o.put(handle,'study')
 op.onsuccess=()=>resolve(op.result);op.onerror=()=>reject(op.error);t.oncomplete=()=>db.close()}
 })
}
const accepts=/\.(pdf|mp4|mov|webm|wav|mp3|m4a|jpg|jpeg|png|java|srt|md|txt)$/i
async function walk(dir,base=''){
 for await(const [name,node] of dir.entries()){
 if(name.startsWith('.')||['Panel-EDa','node_modules','Trabajo tutor'].includes(name))continue
 if(node.kind==='directory')await walk(node,base+name+'/')
 else if(accepts.test(name))library.push({name:base+name,handle:node})
 }}
function listLibrary(){
 if(!$('libSearch'))return
 let s=$('libSearch').value.toLowerCase(),items=library.map((f,i)=>[f,i]).filter(([f])=>f.name.toLowerCase().includes(s))
 $('libCount').textContent=items.length+' archivos · solo lectura'
 $('libItems').innerHTML=items.map(([f,i])=>'<button class="question" data-item="'+i+'"><strong>'+h(f.name.split('/').pop())+'</strong><small>'+h(f.name.split('/').slice(0,-1).join(' / '))+'</small></button>').join('')
}
async function libraryBox(){
 panel('Carpeta local','<p class="muted">'+(onPC?'EDA Wuolah y EDa Lab se consultan en este PC. Actualiza para ver archivos nuevos.':'Selecciona EDA Wuolah para abrir documentos y vídeos de este dispositivo. El navegador puede volver a pedir permiso.')+' Este selector solo abre archivos locales. El servicio de EDa mantiene la copia privada de los materiales de estudio.</p><div class="actions"><button id="browseDir" class="secondary">'+(onPC?'Actualizar':'Elegir carpeta')+'</button><button class="link" data-pc>Tutor del PC</button><button class="link" id="forget" hidden>Desvincular</button></div><input hidden type="file" id="dirInput" webkitdirectory multiple><p id="libCount" role="status"></p><input id="libSearch" type="search" placeholder="Buscar por nombre, tema o extensión" aria-label="Buscar archivos"><div id="libItems"></div>')
 const label=$('libCount'),pick=$('browseDir'),input=$('dirInput')
 $('libSearch').oninput=listLibrary
 async function loadDir(dir){library=[];label.textContent='Leyendo el índice…';await walk(dir);listLibrary();try{await dbHandle(dir);if($('forget'))$('forget').hidden=false}catch{}}
 $('forget').onclick=async()=>{await dbHandle(null);library=[];listLibrary();$('forget').hidden=true;pick.textContent='Elegir carpeta';pick.onclick=select}
 async function select(){
 try{
 if(onPC){label.textContent='Actualizando…';library=await (await fetch('/library',{headers:{'X-EDA':'1'}})).json();listLibrary();return}
 if(!window.showDirectoryPicker){input.click();return}
 await loadDir(await window.showDirectoryPicker({mode:'read'}))
 }catch(err){if(err.name!=='AbortError'){label.textContent='No se pudo acceder. Prueba seleccionando los archivos.';if(!onPC)input.click()}}
 }
 input.onchange=()=>{library=Array.from(input.files).filter(f=>accepts.test(f.name)).map(file=>({name:file.webkitRelativePath||file.name,file}));listLibrary()}
 pick.onclick=select
 if(onPC){await select();return}
 listLibrary()
 try{const dir=await dbHandle();if(dir&&$('forget')){
 $('forget').hidden=false
 if(await dir.queryPermission({mode:'read'})==='granted')await loadDir(dir)
 else{let b=document.createElement('button');b.className='link';b.textContent='Reconectar '+dir.name;b.onclick=async()=>{if(await dir.requestPermission({mode:'read'})==='granted')await loadDir(dir)};pick.after(b);$('forget').addEventListener('click',()=>b.remove())}
 }}catch{}
}
async function openItem(i){
 let obj=library[i];if(!obj)return
 try{
 const media=/\.(mp4|mov|webm|wav|mp3|m4a)$/i.test(obj.name)
 let url
 if(obj.key)url='/file/'+obj.key
 else{
 let file=obj.file||await obj.handle.getFile()
 if(!media&&/\.(java|txt|md|srt)$/i.test(obj.name))file=new Blob([file],{type:'text/plain;charset=utf-8'})
 if(!media&&/\.pdf$/i.test(obj.name))file=new Blob([file],{type:'application/pdf'})
 url=URL.createObjectURL(file)
 }
 if(media){playLocal(url,obj.name.split('/').pop());return}
 const a=document.createElement('a');a.href=url;a.rel='noopener';a.target='_blank';a.click()
 if(!obj.key)setTimeout(()=>URL.revokeObjectURL(url),120000)
 }catch{if($('libCount'))$('libCount').textContent='Archivo no disponible. Vuelve a abrir la carpeta.'}
}
const dock=$('ambience')
document.body.appendChild(dock)
function dockIn(){
 const parent=modal.open?modal:document.body
 moveDock(parent)
 const camp=$('campfire')
 if(camp&&camp.parentElement!==parent)parent.appendChild(camp)
}
modal.addEventListener('close',dockIn)
function player(label){
 resetYT()
 if(localUrl){URL.revokeObjectURL(localUrl);localUrl=''}
 dockIn();dock.hidden=false;dock.classList.remove('compact')
 dock.innerHTML='<div class="boxTitle"><strong>'+h(label)+'</strong><button class="plain" id="foldMedia" aria-label="Minimizar reproductor">−</button><button class="plain" id="endMedia" aria-label="Cerrar reproductor">'+ic('close')+'</button></div><div id="screen"></div>'
 $('foldMedia').onclick=()=>{
  const compact=dock.classList.toggle('compact')
  $('foldMedia').textContent=compact?'+':'−'
  $('foldMedia').setAttribute('aria-label',compact?'Ampliar reproductor':'Minimizar reproductor')
  if(compact&&modal.open)window.sizeTutor?.(true)
 }
 $('endMedia').onclick=()=>{resetYT();playingId='';dock.innerHTML='';dock.hidden=true;if(localUrl)URL.revokeObjectURL(localUrl);localUrl=''}
 toolsBox.close()
}
function playLocal(url,name,audioOnly=false){
 player(name)
 if(url.startsWith('blob:'))localUrl=url
 let video=document.createElement(audioOnly||/\.(wav|mp3|m4a|ogg|flac|aac|opus)$/i.test(name)?'audio':'video');video.controls=true;video.playsInline=true;video.src=url;video.preload='metadata';$('screen').append(video)
 video.onerror=()=>{$('screen').insertAdjacentHTML('beforeend','<small>Formato no compatible. Prueba otro archivo.</small>')}
}
function ytInfo(input){
 try{
 const url=new URL(input),host=url.hostname.replace(/^(www\.|m\.|music\.)/,'')
 if(url.protocol==='https:'&&!url.username&&!url.password&&/\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(url.pathname)&&!/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|spotify\.com)$/.test(host))return {audio:true,link:url.href}
 if(host==='open.spotify.com'&&url.protocol==='https:'){
  const match=url.pathname.match(/^\/(?:intl-[a-z]+\/)?(?:embed\/)?(track|playlist|album|episode|show|artist)\/([a-zA-Z0-9]{22})\/?$/)
  if(match){
   const path=match[1]+'/'+match[2]
   return {spotify:true,link:'https://open.spotify.com/'+path,embed:'https://open.spotify.com/embed/'+path}
  }
 }
 if(!['youtube.com','youtu.be','youtube-nocookie.com'].includes(host)||!['https:','http:'].includes(url.protocol))return
 const id=host==='youtu.be'?url.pathname.split('/')[1]:url.searchParams.get('v')||url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]
 const list=url.searchParams.get('list')
 let video=/^[\w-]{11}$/.test(id||'')?id:'',pl=/^[\w-]{8,100}$/.test(list||'')?list:''
 if(!video&&!pl)return
 const params=new URLSearchParams({playsinline:'1'})
 if(pl){params.set('listType','playlist');params.set('list',pl)}
 let start=url.searchParams.get('t')||url.searchParams.get('start');if(start&&/^\d+s?$/.test(start))params.set('start',parseInt(start))
 return {embed:'https://www.youtube-nocookie.com/embed/'+(video||'videoseries')+'?'+params,link:video?'https://www.youtube.com/watch?v='+video:'https://www.youtube.com/playlist?list='+pl}
 }catch{}
}
function refreshFireCanvas(){
 clearTimeout(fireAnimation)
 const canvas=$('campfire')
 if(!canvas||!drawFire)return
 canvas.hidden=!!state.fireplace
 if(!canvas.hidden&&!document.hidden)drawFire()
}
document.addEventListener('visibilitychange',refreshFireCanvas)
function startFire(){
 const a=fireCtx=new AudioContext();a.resume();const gain=fireVolume=a.createGain();gain.gain.value=(state.vol??25)/100;gain.connect(a.destination)
 let buf=a.createBuffer(1,a.sampleRate*8,a.sampleRate),data=buf.getChannelData(0),last=0
 for(let i=0;i<data.length;i++){last=.985*last+.028*(Math.random()*2-1);data[i]=last*(.64+.16*Math.cos(i/data.length*8*Math.PI))}
 // Mezclar los chasquidos una vez evita crear nodos de audio mientras se escribe.
 const decay=Math.exp(-6/(a.sampleRate*.075))
 for(let start=0;start<data.length;start+=Math.round(a.sampleRate*.17)){
  if(Math.random()<.48)continue
  let volume=.08+.15*Math.random()
  for(let i=start;i<data.length&&volume>.0001;i++,volume*=decay)data[i]+=(Math.random()*2-1)*volume
 }
 let noise=a.createBufferSource();noise.buffer=buf;noise.loop=true;noise.connect(gain);noise.start()
 document.documentElement.classList.add('fireside')
 let canvas=document.createElement('canvas');canvas.id='campfire';canvas.width=360;canvas.height=170
 document.body.append(canvas);dockIn();const c=canvas.getContext('2d')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const grad=c.createRadialGradient(180,113,5,180,113,115);grad.addColorStop(0,'#ff912585');grad.addColorStop(1,'#ff672000')
 drawFire=()=>{
 const t=performance.now()
 c.clearRect(0,0,360,170);c.fillStyle=grad;c.fillRect(0,0,360,170)
 for(let j=0;j<20;j++){let v=((t/22+j*53)%115);c.fillStyle='rgba(255,195,94,'+(1-v/115)+')';c.beginPath();c.arc(180+27*Math.sin(j*85)+9*Math.sin(v/20+j),123-v,1.3,0,Math.PI*2);c.fill()}
 for(let j=0;j<7;j++){let x=180+[0,-22,19,4,-10,14,0][j],y=125,w=28-j*2.7,l=(j===0?94:79-j*7)+7*Math.sin(t/160+j*2),drift=9*Math.sin(t/190+j)
 c.fillStyle=['#e85626','#ff7128','#ff7a28','#ffa52b','#ffb737','#ffd054','#fff5a8'][j];c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x-w*2,y-13,x-w/5,y-l*.6,x+drift,y-l);c.bezierCurveTo(x+w/3+drift,y-l*.56,x+w*2,y-16,x,y);c.fill()}
 for(let s of [-1,1]){c.save();c.translate(180,131);c.rotate(s*.21);c.fillStyle='#753c35';c.beginPath();c.roundRect(-59,-8,118,17,8);c.fill();c.fillStyle='#db8653';c.beginPath();c.arc(51*s,0,7,0,Math.PI*2);c.fill();c.restore()}
 if(!reduced)fireAnimation=setTimeout(drawFire,50)}
 refreshFireCanvas()
}
function stopFire(){clearTimeout(fireAnimation);drawFire=null;fireCtx?.close();fireCtx=fireVolume=null;$('campfire')?.remove();document.documentElement.classList.remove('fireside')}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return
 if(b.hasAttribute('data-library'))onPC?libraryBox():cloudLibrary()
 if(b.hasAttribute('data-media'))mediaBox()
 if(b.hasAttribute('data-item'))openItem(+b.dataset.item)
 if(modal.open&&(!dock.hidden||fireCtx))dockIn()
})


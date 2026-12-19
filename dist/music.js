const hearth='https://www.youtube.com/watch?v=xIarzZ3xSM4'
let playingId='',localTracks=[],ytPlayer=null,ytReady=null,playToken=0
function moveDock(parent){
 if(dock.parentElement===parent)return
 if(parent.moveBefore&&dock.isConnected&&parent.isConnected)parent.moveBefore(dock,null)
 else parent.appendChild(dock)
}
function resetYT(){
 playToken++
 const media=dock.querySelector('audio,video')
 if(media){
  media.onended=media.onplay=media.onpause=media.onerror=null
  media.pause()
  media.removeAttribute('src')
 }
 try{ytPlayer?.destroy()}catch{}
 ytPlayer=null
}
function youtube(){
 if(window.YT?.Player)return Promise.resolve(window.YT)
 if(!ytReady)ytReady=new Promise((ok,fail)=>{
  window.onYouTubeIframeAPIReady=()=>ok(window.YT)
  const tag=document.createElement('script')
  tag.src='https://www.youtube.com/iframe_api';tag.onerror=()=>{ytReady=null;fail()}
  document.head.appendChild(tag)
  setTimeout(()=>{if(!window.YT?.Player){ytReady=null;fail()}},8500)
 })
 return ytReady
}
function tracks(){return [...state.playlist,...localTracks]}
function playNext(step=1){
 const list=tracks(),n=list.findIndex(t=>t.id===playingId),next=n<0?0:n+step
 if(!list.length||next>=list.length||next<0){
  if($('mediaStatus'))$('mediaStatus').textContent=step===1?'Fin de la cola':'Inicio de la cola'
  return
 }
 playSong(list[next])
}
function playSong(item){
 if(!item)return
 const video=!!item.url,info=video?ytInfo(item.url):null
 if(video&&!info)return
 if(info?.audio)playLocal(info.link,item.name,true)
 else if(video)player(item.name)
 else playLocal(URL.createObjectURL(item.file),item.name,item.audioOnly||item.file.type.startsWith('audio/'))
 playingId=item.id
 if(video){state.player={id:item.id,name:item.name};save()}
 const id=playToken,screen=$('screen')
 dock.insertAdjacentHTML('beforeend','<div class="deck"><button class="link" id="previousSong">Anterior</button><button class="link" id="mySongs">Cola</button><button class="link" id="nextSong">Siguiente</button></div><small id="mediaStatus" role="status"></small>')
 $('mySongs').onclick=mediaBox;$('previousSong').onclick=()=>playNext(-1);$('nextSong').onclick=()=>playNext(1)
 const ended=()=>{if(playToken===id){if(item.id==='hearth')ytPlayer?.playVideo();else playNext()}}
 if(!video||info.audio){
  const a=screen.querySelector('audio,video')
  a.onended=ended
  if(a.tagName==='AUDIO'){
   const button=document.createElement('button')
   button.className='plain';button.id='pauseSong'
   const draw=()=>{
    button.setAttribute('aria-label',a.paused?'Reproducir':'Pausar')
    button.innerHTML=a.paused?ic('play'):'Ⅱ'
   }
   button.onclick=()=>a.paused?a.play().catch(draw):a.pause()
   a.onpause=a.onplay=draw;draw()
   dock.querySelector('.boxTitle').prepend(button)
   $('foldMedia').click()
  }
  a.play().catch(()=>{});return
 }
 if(info.spotify){
  const frame=document.createElement('iframe')
  frame.title=item.name
  frame.src=info.embed
  frame.className='spotifyPlayer'
  frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture'
  screen.append(frame)
  return
 }
 const src=new URL(info.embed)
 src.searchParams.set('origin',location.origin);src.searchParams.set('enablejsapi','1');src.searchParams.set('autoplay','1')
 if(item.id==='hearth'){src.searchParams.set('loop',1);src.searchParams.set('playlist','xIarzZ3xSM4')}
 const frame=document.createElement('iframe');frame.title=item.name;frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.referrerPolicy='strict-origin-when-cross-origin';frame.src=src.href
 screen.append(frame);const link=document.createElement('a');link.className='link';link.target='_blank';link.rel='noopener';link.href=info.link;link.textContent='Abrir en YouTube';screen.append(link)
 const warn=()=>{if(id===playToken&&$('mediaStatus'))$('mediaStatus').textContent='Si el vídeo está bloqueado, ábrelo en YouTube o pulsa Siguiente.'}
 youtube().then(YT=>{
  if(id!==playToken)return
  ytPlayer=new YT.Player(frame,{events:{onStateChange:e=>{if(e.data===0){const playlist=e.target.getPlaylist?.();if(playlist?.length>1&&e.target.getPlaylistIndex()<playlist.length-1)return;ended()}},onError:warn,onAutoplayBlocked:()=>{if(id===playToken)$('mediaStatus').textContent='Pulsa reproducir en el vídeo.'}}})
 }).catch(warn)
}
function addTrack(){
 const input=$('yt').value.trim(),info=ytInfo(input)
 if(!info){$('ytNote').textContent='Usa YouTube, Spotify o un enlace HTTPS directo a un audio.';return}
 if($('audioOnly').checked&&!info.audio){
  $('ytNote').textContent=(info.spotify?'Spotify utiliza su propio reproductor.':'YouTube requiere el reproductor de vídeo.')+' Para solo audio, elige un archivo o un enlace directo a audio.'
  return
 }
 if(state.playlist.length>=100){$('ytNote').textContent='Tu cola tiene 100 enlaces. Retira alguno para continuar.';return}
 const name=$('songName').value.trim()||(info.audio?new URL(info.link).pathname.split('/').pop().slice(0,80):info.spotify?'Spotify · '+info.link.split('/').at(-2):info.link===hearth?'Chimenea de Navidad':('YouTube · '+(info.link.split('=').at(-1)).slice(0,16)))
 const item={url:input,id:crypto.randomUUID(),name}
 state.playlist.push(item);save();$('yt').value='';$('songName').value='';$('ytNote').textContent='Añadida a tu cola.';refreshQueue();return item
}
function refreshQueue(){
 const list=$('queueList');if(!list)return
 const items=tracks()
 $('queueTotal').textContent=items.length+' en cola'
 list.innerHTML=items.map((t,i)=>'<div class="queueItem"><button class="song" data-song="'+i+'">'+ic('play')+'<span>'+h(t.name)+(t.id===playingId?' · En reproducción':'')+'</span></button>'+(t.url?'<button class="link" data-up="'+i+'" '+(!i?'disabled':'')+' aria-label="Subir canción '+(i+1)+'">Subir</button>':'<small>'+(t.audioOnly?'Solo audio':'Local')+'</small>')+'<button class="link" data-out="'+i+'" aria-label="Quitar canción '+(i+1)+'">Quitar</button></div>').join('')||'<small>Añade una canción o una lista para empezar.</small>'
 list.onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  if('song'in b.dataset)return playSong(items[+b.dataset.song])
  if('up'in b.dataset){const j=+b.dataset.up;state.playlist.splice(j-1,0,state.playlist.splice(j,1)[0])}
  if('out'in b.dataset){const item=items[+b.dataset.out];if(item.url)state.playlist=state.playlist.filter(t=>t.id!==item.id);else localTracks=localTracks.filter(t=>t.id!==item.id)}
  save();refreshQueue()
 }
}
function mediaBox(){
 panel('Música y ambiente','<div class="musicTabs"><button id="songsTab" aria-pressed="true">'+ic('music')+'Música</button><button id="fireTab" aria-pressed="false">'+ic('fire')+'Fogata</button></div><section id="firePane" hidden><div class="camp"><div><strong>Fogata</strong><div><select id="fireMode" aria-label="Vídeo de la fogata"><option value="light">Ligera · vídeo integrado</option><option value="youtube">YouTube · Chimenea de Navidad</option></select></div></div><button class="primary" id="fireYT">'+(state.fireplace?'Apagar fogata':'Encender fogata')+'</button></div><div class="camp"><div><strong>Crepitar sin vídeo</strong><small>Puedes combinarlo con tu música.</small></div><button id="fire" class="secondary">'+(fireCtx?'Apagar':'Encender')+'</button></div><label class="volume">Volumen del crepitar <input type="range" min="0" max="100" value="'+(state.vol??25)+'" id="vol"></label></section><section id="songsPane"><label class="audioChoice"><input type="checkbox" id="audioOnly">Solo audio</label><div class="songForm"><input type="url" id="yt" maxlength="1600" aria-label="Enlace de YouTube, Spotify o audio" placeholder="YouTube, Spotify o enlace de audio"><input id="songName" aria-label="Título opcional" placeholder="Título opcional" maxlength="80"></div><div class="pngActions"><button class="primary" id="queueAdd">Añadir a la cola</button><button class="secondary" id="playYT">Reproducir ahora</button></div><small id="ytNote"></small><h3 id="queueTotal"></h3><div id="queueList"></div><div class="pngActions"><button id="importFile" class="secondary">Añadir archivos</button><button class="link" data-library>Mi carpeta</button><input id="localInput" type="file" accept="video/*,audio/*" multiple hidden></div><small>Los archivos locales duran esta sesión.</small></section>')
 const switchPane=fire=>{
  $('firePane').hidden=!fire;$('songsPane').hidden=fire
  $('songsTab').setAttribute('aria-pressed',String(!fire));$('fireTab').setAttribute('aria-pressed',String(fire))
 }
 $('songsTab').onclick=()=>switchPane(false)
 $('fireTab').onclick=()=>switchPane(true)
 $('fireMode').value=state.fireMode==='youtube'?'youtube':'light'
 $('fireMode').onchange=e=>{state.fireMode=e.target.value;save();showFireplace()}
 $('audioOnly').onchange=()=>{$('ytNote').textContent=$('audioOnly').checked?'Archivos propios o enlaces directos a audio. YouTube necesita vídeo.':''}
 if(state.player){
  const item=state.player.id==='hearth'?{id:'hearth',url:hearth,name:'Fogata · Chimenea de Navidad'}:tracks().find(t=>t.id===state.player.id)
  if(item){const resume=document.createElement('button');resume.className='link';resume.textContent='Última selección · '+item.name;resume.onclick=()=>playSong(item);$('queueList').before(resume)}
 }
 $('vol').oninput=e=>{state.vol=+e.target.value;save();if(fireVolume)fireVolume.gain.value=state.vol/100}
 $('fire').onclick=()=>{if(fireCtx){stopFire();$('fire').textContent='Encender'}else{try{startFire();toolsBox.close()}catch{stopFire();$('fire').textContent='Audio no disponible'}}}
 $('fireYT').onclick=()=>{
  if(fireCtx)stopFire()
  state.fireplace=!state.fireplace
  save();toolsBox.close();showFireplace()
 }
 $('queueAdd').onclick=addTrack
 $('playYT').onclick=()=>playSong(addTrack())
 $('importFile').onclick=()=>$('localInput').click()
 $('localInput').onchange=e=>{
  const audioOnly=$('audioOnly').checked
  for(const file of e.target.files)localTracks.push({id:crypto.randomUUID(),file,name:file.name,audioOnly})
  e.target.value='';refreshQueue()
 }
 refreshQueue()
}

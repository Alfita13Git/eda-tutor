let currentPaper=null
// La forma de usar los dedos pertenece a esta pestaña, no al perfil sincronizado.
let panWithFinger=true
Object.assign(shapes,{
 inkPin:'M15 3l6 6-2 2-1.6-.4-4.8 4.8.4 3.6-8-8 3.6.4 4.8-4.8L13 5zM9 15l-6 6',
 inkExpand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
 inkRestore:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
 inkBelow:'M12 3v13m-5-5 5 5 5-5M4 21h16',
 inkAbove:'M12 21V8m-5 5 5-5 5 5M4 3h16',
 inkSelect:'M5 3l14 10-7 1-3.5 6zM12 14l5 7',
 inkLasso:'M9 18C4 17 2 14 2 10C2 5 7 3 12 3S22 6 22 10C22 14 18 17 13 18M12 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M11 20c4-5 6 4 11 0',
 inkCopy:'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 1-2ZM15 5V4H3v11h2',
 inkBin:'M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14M10 10v6m4-6v6',
 inkPen:'M4 20l4.8-1 11-11a2 2 0 0 0 0-3l-.9-.9a2 2 0 0 0-3 0L5 15zM14 6l4 4M5 15l4 4',
 rubber:'M7 20l-4-4a2 2 0 0 1 0-3L13 3a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-9 9H7zM7 9l8 8M12 20h9',
 inkUndo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
 inkRedo:'M15 5l6 6-6 6M21 11H10a6 6 0 0 0-6 6v2',
 magnify:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6M10 7v6',
 shrink:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6',
 panHand:'M7.5 12V5a1.65 1.65 0 0 1 3.3 0v5-6.4a1.7 1.7 0 0 1 3.4 0V10 5a1.65 1.65 0 0 1 3.3 0v6-3.4a1.65 1.65 0 0 1 3.3 0V15a7 7 0 0 1-7 7h-1c-2.7 0-4.2-.9-5.8-3.1L2.6 12a1.8 1.8 0 0 1 2.8-2.1l2.1 2.1Z',
 penMenu:'M7 10l5 5 5-5'
})
function inkButton(id,icon,label){
 return '<button type="button" id="'+id+'" aria-label="'+label+'" title="'+label+'">'+ic(icon)+'</button>'
}
// La misma hoja ocupa la ventana incluso si el navegador no ofrece pantalla completa nativa.
const paperFullscreen=()=>document.fullscreenElement||document.webkitFullscreenElement
function leaveNativePaper(box){
 if(paperFullscreen()!==box)return
 const exit=document.exitFullscreen||document.webkitExitFullscreen
 try{exit?.call(document)?.catch?.(()=>{})}catch{}
}
function drawingView(box){
 const container=()=>box.closest('.bookDesk')||box
 let native=false,oldScroll=0,oldSheet=-1,baseWidth=0
 const expanded=()=>box.classList.contains('drawingOnly')
 function caption(){
  const button=box.querySelector('#inkScreen')
  if(!button)return
  button.setAttribute('aria-pressed',String(expanded()))
  button.title=expanded()?'Salir de pantalla completa':'Dibujar a pantalla completa'
  button.setAttribute('aria-label',button.title)
  button.innerHTML=ic(expanded()?'inkRestore':'inkExpand')
 }
 function set(open){
  if(open===expanded())return
  // El navegador mantiene el elemento fuera del diálogo hasta fullscreenchange.
  // Espera al cambio para calcular la posición con el ancho real del ejercicio.
  if(!open&&paperFullscreen()===container()){
   native=true
   leaveNativePaper(container())
   return
  }
  const scroller=box.querySelector('.sheetScroll')
  const rect=scroller.querySelector('.pageInk').getBoundingClientRect()
  // La ventana cambia de tamaño, pero cada unidad de tinta conserva su escala.
  const y=scroller.scrollTop/rect.width
  const x=(scroller.scrollLeft+scroller.clientWidth/2)/rect.width
  if(open){
   if(reading&&!reading.closest('#voiceDock'))stopVoice()
   oldScroll=modal.scrollTop;oldSheet=currentPaper.sheet
   baseWidth=rect.width/currentPaper.gestures.scale
  }
  currentPaper.gestures.freeze(open?baseWidth:0)
  box.classList.toggle('drawingOnly',open)
  container().desk?.full(open)
  caption()
  if(!open){
   native=false
   currentPaper?.reference?.show(false)
   modal.scrollTop=currentPaper?.sheet===oldSheet?oldScroll:0
  }
  const width=scroller.querySelector('.pageInk').getBoundingClientRect().width
  scroller.scrollLeft=x*width-scroller.clientWidth/2
  scroller.scrollTop=Math.max(open?scroller.querySelector('.blankPaper').offsetTop:0,y*width)
  currentPaper.refreshView()
  if(!open&&scroller.scrollHeight<=scroller.clientHeight+1){
   const bar=box.querySelector('.instruments')
   const header=modal.querySelector('.studyHeader')
   const offset=(header?.getBoundingClientRect().bottom||0)+bar.offsetHeight
   const target=scroller.getBoundingClientRect().top+y*width
   if(y>0||target<offset)modal.scrollTop+=target-offset
  }
  box.querySelector('#inkScreen').focus({preventScroll:true})
  window.paintClocks?.()
 }
 function toggle(){
  if(currentPaper?.drawing)return
  if(expanded()){set(false);return}
  set(true)
  const root=container()
  root.addEventListener('fullscreenchange',changed)
  root.addEventListener('webkitfullscreenchange',changed)
  const request=root.requestFullscreen||root.webkitRequestFullscreen
  if(!request||paperFullscreen())return
  try{
   Promise.resolve(request.call(root)).then(()=>{
    if(!expanded())leaveNativePaper(container())
    else native=paperFullscreen()===container()
   }).catch(()=>{})
  }catch{}
 }
 function changed(){
  if(paperFullscreen()===container())native=true
  else if(native&&box.isConnected)set(false)
 }
 box.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&expanded()&&!e.defaultPrevented&&box.querySelector('#selectionActions')?.hidden){
   e.preventDefault();set(false)
  }
 })
 return {caption,toggle,close:()=>set(false),expanded,get baseWidth(){return baseWidth}}
}
modal.addEventListener('cancel',e=>{
 if(currentPaper?.view?.expanded()){
  e.preventDefault()
  currentPaper.view.close()
 }
})
modal.addEventListener('close',()=>{
 const box=modal.querySelector('#paper.drawingOnly')
 if(box){box.classList.remove('drawingOnly');leaveNativePaper(box.closest('.bookDesk')||box)}
})
function mountPaper(i){
 const list=sheets[i],box=document.createElement('section')
 box.id='paper'
 const view=drawingView(box)
 const block=1390
 modal.querySelector('.actions').after(box)
 const tools=[['#2548bc','Azul'],['#182339','Negro'],['#c02949','Rojo'],['#057e69','Verde']]
 let color=state.pen?.color||tools[0][0],wide=state.pen?.wide||4,mode='pen',eraser='stroke'
 function page(j){
  window.finishCall?.()
  $('deskFiles')?.replaceChildren()
  const keepPin=view.expanded()&&box.querySelector('#pinQuestion')?.getAttribute('aria-pressed')==='true'
  const k=list[j],o=originals[k],ref=o.exam+' · '+o.part+' · pág. '+o.page
  const area={left:-2*o.w,right:3*o.w,width:o.w,height:o.h+4*block}
  const personal=accountScope!=='principal'
  let source=personal&&state.attachments?.[k],refreshSource,attachImage,failed=false
  const inkKey=face=>'ink.'+([15,16].includes(i)?14:i)+'-'+face
  const key=inkKey(k)
  box.innerHTML=(list.length>1?'<div class="folios">'+list.map((p,n)=>'<button aria-pressed="'+(j===n)+'" data-sheet="'+n+'">'+(n+1)+' · '+h(originals[p].part)+'</button>').join('')+'</div>':'')+
  '<div class="ref"><strong>'+h(ref)+'</strong><a target="_blank" rel="noopener" href="material/'+o.file+'#page='+o.page+'">Ver PDF original ↗</a></div>'+
  '<div class="instruments" role="group" aria-label="Herramientas de dibujo">'+
  inkButton('select','inkSelect','Seleccionar por toque o rectángulo')+inkButton('lasso','inkLasso','Selección de lazo')+
  '<div class="penGroup" role="group" aria-label="Lápiz y entrada táctil">'+inkButton('pen','inkPen','Lápiz')+
  '<label class="penInput" title="Dibujar con">'+ic('penMenu')+'<select id="penInput" aria-label="Dibujar con"><option value="pencil">Solo Apple Pencil · el dedo mueve</option><option value="both">Apple Pencil y dedo</option></select></label></div>'+
  '<div class="penGroup">'+inkButton('erase','rubber','Borrador de trazos')+
  '<label class="penInput" title="Tipo de borrador">'+ic('penMenu')+'<select id="eraserMode" aria-label="Tipo de borrador"><option value="stroke">Trazo completo</option><option value="partial">Borrado parcial</option></select></label></div>'+
  inkButton('finger','panHand','Mover la hoja con los dedos')+
  '<div id="selectionActions" role="group" aria-label="Editar selección" hidden><span id="selectionCount" role="status"></span>'+
  inkButton('duplicateInk','inkCopy','Duplicar selección')+inkButton('deleteInk','inkBin','Eliminar selección')+inkButton('deselectInk','close','Quitar selección')+'</div>'+
  '<label class="strokeSize" title="Grosor del lápiz"><span aria-hidden="true"></span><select aria-label="Grosor del lápiz" id="widthPen"><option value="3">Fino</option><option value="4">Medio</option><option value="7">Grueso</option></select></label>'+
  '<div class="inkPalette" role="group" aria-label="Color del lápiz">'+tools.map(([col,n])=>'<button class="swatch" aria-label="'+n+'" title="'+n+'" style="--ink:'+col+'" data-ink="'+col+'"><b></b></button>').join('')+'</div>'+
  inkButton('undo','inkUndo','Deshacer')+inkButton('redo','inkRedo','Rehacer')+inkButton('zoom','magnify','Ampliar')+
  inkButton('pinQuestion','inkPin','Fijar enunciado arriba')+'<span id="drawingTime" hidden></span>'+
  (list.length>1?'<select id="drawingPage" aria-label="Cambiar hoja">'+list.map((p,n)=>'<option value="'+n+'" '+(n===j?'selected':'')+'>'+(n+1)+' / '+list.length+'</option>').join('')+'</select>':'')+
  inkButton('jumpInk','inkBelow','Ir al espacio en blanco')+inkButton('inkScreen','inkExpand','Dibujar a pantalla completa')+'</div>'+
  '<section id="pinnedQuestion" aria-label="Enunciado fijo" hidden><div id="questionClip"></div>'+
  '<div id="questionGrip" tabindex="0" role="separator" aria-label="Altura del enunciado" aria-orientation="horizontal" aria-valuenow="32" aria-valuemin="15" aria-valuemax="58"></div></section>'+
  '<div class="paperTip" id="paperTip"></div><div class="sheetScroll"><div class="pageInk"><img alt="Enunciado original de '+h(ref)+'" width="'+o.w+'" height="'+o.h+'" src="'+(personal?'hoja.svg':'material/'+o.img)+'"><div class="blankPaper" style="aspect-ratio:'+o.w+'/'+(area.height-o.h)+'"></div><canvas tabindex="0" aria-label="Escribe con el Pencil o el ratón sobre el enunciado y el espacio en blanco" width="'+o.w+'" height="'+(o.h+block)+'"></canvas></div></div>'+
  '<div class="ref"><small id="penHelp"></small><button class="link" id="downloadInk">Guardar PNG</button></div><div class="pngActions"><button id="pngView" class="secondary">Ver PNG</button><button class="secondary" id="attachPng">Abrir otro PNG</button><input id="pngFile" hidden type="file" accept=".png,image/png"><small id="pngNote" role="status"></small></div><div class="ref"><small id="inkStatus"></small><button class="link" id="clearInk">Limpiar trazos</button></div>'
  if(personal){
   const image=box.querySelector('.pageInk img')
   image.style.objectFit='contain'
   image.style.height='auto'
   image.style.aspectRatio=o.w+'/'+o.h
   const refLink=box.querySelector('.ref a')
   refLink.outerHTML='<div class="questionButtons"><button class="link" id="refreshQuestion">Actualizar</button><button class="secondary" id="addQuestion">Buscar enunciado</button></div><input id="questionImage" hidden type="file" accept="image/png,image/jpeg">'
   const input=$('questionImage'),button=$('addQuestion'),retry=$('refreshQuestion'),title=box.querySelector('.ref strong')
   const status=document.createElement('div')
   status.className='questionStatus';status.setAttribute('role','status')
   box.querySelector('.ref').after(status)
   const missing=i>=32?'Sin imagen en esta cuenta. Busca el recorte en tu biblioteca.':'Falta el enunciado. Busca una imagen en tu biblioteca o importa el paquete de exámenes.'
   refreshSource=(force=false)=>{
    if(!image.isConnected)return
    const next=state.attachments?.[k]
    if(!force&&source?.hash===next?.hash&&source?.path===next?.path&&!failed)return
    source=next;failed=false
    image.alt=source?'Enunciado de '+ref:'Hoja de trabajo personal'
    title.textContent=source?ref+' · '+source.path:ref
    status.textContent=source?'':missing
    button.textContent=source?'Cambiar enunciado':'Buscar enunciado'
    image.src=source?filePath(source):'hoja.svg'
   }
   async function recover(manual){
    if(!button.isConnected||retry.disabled)return
    retry.disabled=true
    if(!source)status.textContent='Buscando el enunciado en tu cuenta…'
    try{
     if(manual)await syncNow()
     if(!button.isConnected)return
     if(hosted&&(!state.attachments?.[k]||failed)){
      const prev=state.attachments?.[k]
      const saved=await api('original?name='+encodeURIComponent(o.img))
      if(!button.isConnected||state.attachments?.[k]!==prev)return
      const hash=saved.custom||saved.original
      if(hash&&hash!==prev?.hash)setQuestion(k,{hash,path:saved.custom?k+'.jpg':o.img})
     }
     if(button.isConnected&&!source)status.textContent=missing
     if(manual&&button.isConnected){
      refreshSource(true)
      if(!source)questionPicker(k,ref,input)
     }
    }catch{if(button.isConnected)status.textContent='No se pudo consultar la cuenta. Reintenta o busca una imagen.'}
    finally{retry.disabled=false}
   }
   image.onerror=()=>{
    if(!source||!button.isConnected||failed)return
    failed=true;status.textContent='La imagen no está disponible. Pulsa Actualizar o elige otro enunciado.'
    image.src='hoja.svg'
    if(hosted)recover(false)
   }
   refreshSource(true)
   if(hosted&&!source)recover(false)
   retry.onclick=()=>recover(true)
   button.onclick=()=>questionPicker(k,ref,input)
   input.onchange=()=>{const f=input.files[0];input.value='';attachImage(f)}
   attachImage=async f=>{
    if(!f)return
    try{
     if(!/\.(png|jpe?g)$/i.test(f.name)||f.size>15000000)throw Error('Selecciona un PNG o JPG de hasta 15 MB.')
     button.disabled=true;button.textContent='Subiendo…'
     const pic=await createImageBitmap(f)
     let hash
     try{
      if(hosted){
       const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
       const ratio=Math.min(1,2000/Math.max(pic.width,pic.height))
       sheet.width=Math.max(1,Math.round(pic.width*ratio));sheet.height=Math.max(1,Math.round(pic.height*ratio))
       ctx.fillStyle='#fff';ctx.fillRect(0,0,sheet.width,sheet.height)
       ctx.drawImage(pic,0,0,sheet.width,sheet.height)
       for(const quality of [.94,.82,.65,.48]){
        const data=sheet.toDataURL('image/jpeg',quality).split(',')[1]
        if(data.length>1000000)continue
        hash=(await api('original',{name:o.img,custom:true,data})).hash
        break
       }
       if(!hash)throw Error('Recorta la pregunta y vuelve a intentarlo.')
      }else hash=(await storeFile(f,'EDa',status)).hash
     }finally{pic.close()}
     setQuestion(k,{hash,path:f.name})
    }catch(error){button.textContent='Volver a intentar';status.textContent=error.message}
    finally{button.disabled=false}
   }
  }
  if(!personal&&o.onlyCrop){
   const link=box.querySelector('.ref a')
   link.href='material/'+o.img;link.textContent='Ver recorte original ↗'
  }
  const canvas=box.querySelector('canvas'),img=box.querySelector('img'),wrap=box.querySelector('.pageInk')
  let ctx=canvas.getContext('2d')
  const strokes=()=>inkBank[key]||[]
  let past=[],future=[],ptr=null,line,inputType,resumePen=null
  const help=document.createElement('button')
  help.className='infoBtn'
  help.textContent='i'
  help.setAttribute('aria-label','Ayuda de escritura y guardado')
  help.onclick=()=>panel('Escribir en la hoja','<p>'+h($('penHelp').textContent)+'</p><p>La flecha del lápiz permite elegir con qué dibujar. La mano cambia el uso de los dedos sin cambiar de herramienta. El ratón y el Apple Pencil siempre usan la herramienta seleccionada.</p><p>Usa la flecha para tocar un trazo o arrastrar un rectángulo. Con el lazo, rodea lo que quieras seleccionar. Arrastra dentro del marco para moverlo, o pulsa duplicar, eliminar o cerrar.</p><p>La goma elimina trazos completos. Su flecha permite elegir el borrado parcial. Deshacer recupera el último cambio.</p><p>El botón de las cuatro esquinas abre la zona blanca a pantalla completa manteniendo la escala de tu escritura. Usa la flecha vertical para alternar entre el enunciado y la zona en blanco. Puedes escribir dos anchos de hoja más a cada lado. Desplázate hacia abajo para añadir espacio al llegar al borde. La lupa vuelve al centro.</p><p>La chincheta fija el enunciado arriba. Arrastra la barra horizontal para cambiar su altura. Pellizca con dos dedos para ampliar o reducir cada zona por separado. Con la mano activada, desplaza la hoja con un dedo. Con la mano desactivada, usa dos dedos para moverla. La lupa permite volver al ancho original.</p><p>'+h($('inkStatus').textContent)+'</p>')
  box.querySelector('.ref').prepend(help)
  const scroller=box.querySelector('.sheetScroll')
  const blank=box.querySelector('.blankPaper')
  const windowInk=inkWindow({area,canvas,wrap,scroller})
  const reference=questionPane(box,view,img,blank,scroller,()=>ptr!==null)
  const gestures=sheetGestures(scroller,wrap,{
   isPaper:true,
   writing:()=>ptr!==null&&inputType!=='touch',
   cancelTouch(){
    if(ptr===null||inputType!=='touch')return
    ptr=null
    if(editor.active)editor.finish(true)
    else paint(strokes())
   },
   interruptPen(){
    if(ptr===null||inputType!=='pen')return
    // Al mover el papel bajo la punta no unir ambas posiciones con una raya.
    const resume=editor.active?null:{id:ptr,button:line.c?0:5}
    end({pointerId:ptr,type:'pointercancel'})
    resumePen=resume
   },
   onScale(scale,offset){
    const zoom=$('zoom')
    const reset=scale!==1||offset
    const label=reset?'Ajustar hoja · '+Math.round(scale*100)+' %':'Ampliar'
    if(zoom.title===label)return
    if(zoom.dataset.reset!==String(reset))zoom.innerHTML=ic(reset?'shrink':'magnify')
    zoom.dataset.reset=String(reset)
    zoom.title=label
    zoom.setAttribute('aria-label',zoom.title)
   }
  })
  $('inkScreen').onclick=view.toggle
  view.caption()
  if($('drawingPage'))$('drawingPage').onchange=e=>{if(ptr===null)page(+e.target.value)}
  const jump=$('jumpInk')
  const inBlank=()=>scroller.scrollTop>=blank.offsetTop-8
  function updateJumpInk(){
   const up=inBlank()
   if(jump.dataset.up===String(up))return
   jump.dataset.up=String(up)
   jump.innerHTML=ic(up?'inkAbove':'inkBelow')
   jump.title=up?'Volver al enunciado':'Ir al espacio en blanco'
   jump.setAttribute('aria-label',jump.title)
  }
  scroller.addEventListener('scroll',updateJumpInk,{passive:true})
  jump.onclick=()=>{
   if(ptr!==null)return
   const down=!inBlank()
   reference.show(down)
   if(!down)scroller.scrollLeft=2.5*wrap.getBoundingClientRect().width-scroller.clientWidth/2
   scroller.scrollTop=down?blank.offsetTop:0
   updateJumpInk()
  }
  function toolsState(){
   for(const b of box.querySelectorAll('[data-ink]'))b.setAttribute('aria-pressed',mode==='pen'&&b.dataset.ink===color)
   $('widthPen').value=wide
   for(const id of ['pen','erase','select','lasso'])$(id).setAttribute('aria-pressed',mode===id)
   $('eraserMode').value=eraser
   $('erase').title=eraser==='stroke'?'Borrador de trazos':'Borrador parcial'
   $('erase').setAttribute('aria-label',$('erase').title)
   canvas.style.cursor=mode==='select'?'default':'crosshair'
   $('finger').setAttribute('aria-pressed',panWithFinger)
   $('finger').setAttribute('aria-describedby','penHelp')
   $('penInput').value=panWithFinger?'pencil':'both'
   canvas.style.touchAction='none'
   $('widthPen').parentElement.style.setProperty('--stroke',wide+'px')
   $('penHelp').textContent=panWithFinger?'Mano activada. Desliza con un dedo para mover la hoja y escribe con el Apple Pencil.':'Mano desactivada. Puedes dibujar o borrar con el Apple Pencil y con el dedo.'
   $('paperTip').textContent=$('penHelp').textContent
  }
  function segment(ctx,s,n){
   const pts=s.p,u=Math.max(0,n-3)
   ctx.lineJoin=ctx.lineCap='round';ctx.globalCompositeOperation=s.c?'source-over':'destination-out'
   ctx.lineWidth=s.w*pts[n+2]/10;ctx.strokeStyle=s.c||'#000'
   ctx.beginPath();ctx.moveTo(pts[u],pts[u+1]);ctx.lineTo(pts[n]+.01,pts[n+1]);ctx.stroke()
  }
  function paintStroke(ctx,stroke){
   if(!stroke.c||!stroke.smooth){
    for(let n=0;n<stroke.p.length;n+=3)segment(ctx,stroke,n)
    return
   }
   const points=[]
   for(let n=0;n<stroke.p.length;n+=3){
    const pressure=Math.max(.08,Math.min(1,(stroke.p[n+2]-7)/7))
    points.push([stroke.p[n],stroke.p[n+1],pressure])
   }
   const outline=window.inkEngine(points,{size:stroke.w*1.14,thinning:.4,smoothing:.42,streamline:0,simulatePressure:false,last:true})
   if(!outline.length)return
   ctx.globalCompositeOperation='source-over'
   ctx.fillStyle=stroke.c
   ctx.beginPath()
   ctx.moveTo(...outline[0])
   for(const [x,y] of outline)ctx.lineTo(x,y)
   ctx.closePath()
   ctx.fill()
  }
  function paint(items){
   windowInk.prepare()
   ctx=windowInk.clear()
   for(const stroke of items)if(windowInk.visible(stroke))paintStroke(ctx,stroke)
  }
  function extents(items=strokes(),width=o.w){
   let left=0,right=width,bottom=0
   for(const s of items)if(s.c){
    const r=windowInk.bounds(s)
    left=Math.min(left,r.left-32);right=Math.max(right,r.right+32);bottom=Math.max(bottom,r.bottom)
   }
   return {left:Math.max(-2*width,left),right:Math.min(3*width,right),bottom}
  }
  function extend(to){
   const blocks=Math.min(12,Math.ceil((to-o.h)/block))
   const height=o.h+blocks*block
   if(height<=area.height)return
   area.height=height
   blank.style.aspectRatio=o.w+'/'+(height-o.h)
   wrap.querySelector('.inkOverlay').setAttribute('viewBox',[area.left,0,area.right-area.left,height].join(' '))
  }
  function redraw(){
   extend(extents().bottom+400)
   paint(strokes());buttons()
  }
  const editor=inkSelection({canvas,wrap,box,strokes,apply,paint,area})
  function refreshWindow(){
   if(ptr!==null||!wrap.isConnected)return
   if(scroller.scrollTop>0&&scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop<180){
    extend(area.height+block)
   }
   if(windowInk.prepare())paint(strokes())
  }
  scroller.addEventListener('scroll',refreshWindow,{passive:true})
  if(window.ResizeObserver){
   const observer=new ResizeObserver(refreshWindow)
   observer.observe(scroller);observer.observe(wrap)
  }
  function buttons(){
   $('undo').disabled=!past.length&&!strokes().length;$('redo').disabled=!future.length;$('clearInk').disabled=!strokes().length
  }
  function replaceInk(next){
   editor.clear();commitInk(key,next);redraw()
  }
  function apply(next){
   if(JSON.stringify(next).length>410000){editor.clear();redraw();notify('Hoja llena. Guarda el PNG antes de seguir.');return false}
   past.push(strokes());if(past.length>80)past.shift()
   future=[];replaceInk(next)
   return true
  }
  function point(e,r){
   const x=Math.round((e.clientX-r.left)*area.width/r.width),y=Math.round((e.clientY-r.top)*area.width/r.width)
   if(!Number.isFinite(x+y))return
   if(editor.active){
    editor.update([Math.max(area.left,Math.min(area.right,x)),Math.max(0,Math.min(area.height,y))])
    return
   }
   const p=line.p,n=p.length
   if(x<area.left||x>area.right||y<0||y>area.height)return
   if(n&&Math.abs(x-p[n-3])+Math.abs(y-p[n-2])<2)return
   p.push(x,y,e.pointerType==='pen'&&line.c?Math.round(7+7*e.pressure):10);segment(ctx,line,n)
  }
  function end(e){
   if(resumePen?.id===e.pointerId)resumePen=null
   if(ptr===null||e.pointerId!==ptr)return
   if(e.type==='pointerup')point(e,wrap.getBoundingClientRect())
   ptr=null
   if(editor.active){editor.finish(e.type!=='pointerup');return}
   if(line.p.length)apply(strokes().concat(line))
  }
  function startLine(e,button){
   if(ptr!==null||gestures.moving||(e.pointerType==='touch'&&(panWithFinger||e.isPrimary===false))||(button>0&&button!==5)||!readyInk)return
   refreshWindow()
   e.preventDefault();ptr=e.pointerId;inputType=e.pointerType;canvas.setPointerCapture(ptr)
   const tool=button===5||mode==='erase'?eraser:mode,r=wrap.getBoundingClientRect()
   if(['select','lasso','stroke'].includes(tool)){
    canvas.focus({preventScroll:true})
    editor.start(tool,[Math.round((e.clientX-r.left)*area.width/r.width),Math.round((e.clientY-r.top)*area.width/r.width)])
    return
   }
   editor.clear()
   const erasing=tool==='partial'
   line={c:erasing?'':color,w:erasing?35:wide,p:[],smooth:!erasing}
   point(e,r)
  }
  canvas.onpointerdown=e=>startLine(e,e.button)
  wrap.onpointerdown=e=>{if(e.target!==canvas)startLine(e,e.button)}
  canvas.onpointermove=e=>{
   if(resumePen?.id===e.pointerId&&!gestures.moving&&e.buttons){
    const {button}=resumePen;resumePen=null
    startLine(e,button)
    return
   }
   if(ptr!==e.pointerId)return
   e.preventDefault();let r=wrap.getBoundingClientRect(),events=e.getCoalescedEvents?.()
   for(const evt of events?.length?events:[e])point(evt,r)
  }
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=end
  canvas.oncontextmenu=e=>e.preventDefault()
  function use(next){
   if(ptr!==null)return
   editor.clear();mode=next;toolsState()
  }
  for(const b of box.querySelectorAll('[data-sheet]'))b.onclick=()=>{if(ptr===null)page(+b.dataset.sheet)}
  for(const b of box.querySelectorAll('[data-ink]'))b.onclick=()=>{color=b.dataset.ink;state.pen={color,wide};save();use('pen')}
  for(const id of ['pen','erase','select','lasso'])$(id).onclick=()=>use(id)
  $('eraserMode').onchange=e=>{eraser=e.target.value;use('erase')}
  $('penInput').onchange=e=>{panWithFinger=e.target.value==='pencil';use('pen')}
  $('finger').onclick=()=>{panWithFinger=!panWithFinger;toolsState()}
  $('zoom').onclick=()=>{if(ptr===null)gestures.fit()}
  $('widthPen').onchange=e=>{wide=+e.target.value;state.pen={color,wide};save();use('pen')}
  $('undo').onclick=()=>{
   if(ptr!==null)return
   future.push(strokes());replaceInk(past.length?past.pop():strokes().slice(0,-1))
  }
  $('redo').onclick=()=>{if(ptr===null&&future.length){past.push(strokes());replaceInk(future.pop())}}
  $('clearInk').onclick=()=>{if(ptr===null&&confirm('¿Borrar todos los trazos de esta hoja en tus dispositivos?'))apply([])}
  function renderSheet(face,picture,contained,items,limit,maxHeight,full=false){
   const {left,right,bottom}=extents(items,face.w),usedWidth=right-left
   const usedHeight=Math.min(maxHeight,Math.max(face.h+(full?block:0),Math.ceil(bottom+100)))
   const fit=Math.min(1,Math.sqrt(12000000/(usedWidth*usedHeight)),8000/usedHeight,
    limit?2400/usedWidth:1,limit?4800/usedHeight:1)
   const t=document.createElement('canvas')
   for(const factor of (limit?[1,.86,.72,.58,.46,.36,.28]:[1])){
    const size=fit*factor
    t.width=Math.floor(usedWidth*size);t.height=Math.floor(usedHeight*size)
    const c=t.getContext('2d')
    c.scale(t.width/usedWidth,t.height/usedHeight)
    c.translate(-left,0)
    for(const stroke of items)paintStroke(c,stroke)
    // La goma solo borra tinta. El original y el papel van detrás.
    c.globalCompositeOperation='destination-over'
    if(contained){
     const scale=Math.min(face.w/picture.naturalWidth,face.h/picture.naturalHeight)
     const w=picture.naturalWidth*scale,height=picture.naturalHeight*scale
     c.drawImage(picture,(face.w-w)/2,(face.h-height)/2,w,height)
    }else c.drawImage(picture,0,0,face.w,face.h)
    c.fillStyle='#fff';c.fillRect(left,0,usedWidth,usedHeight)
    const data=full?t.toDataURL():t.toDataURL('image/jpeg',factor===1 ? .91 : .83)
    t.width=t.height=1
    if(data.startsWith('data:image/')&&(!limit||data.length<=limit))return data
   }
   throw Error('La hoja es demasiado grande. Guarda tu PNG y envía la parte clave por escrito.')
  }
  async function snapshot(send){
   if(failed)throw Error('Actualiza el enunciado antes de guardar la hoja.')
   if(send&&personal&&!source&&!strokes().length)return ''
   try{await img.decode()}catch{throw Error('No se pudo cargar el original. Vuelve a abrir la hoja.')}
   return renderSheet(o,img,source,strokes(),send?1199999:0,area.height,true)
  }
  async function readFace(face,name,attachment){
   if(name===k&&!failed&&img.complete&&img.naturalWidth&&(!personal||attachment&&source?.hash===attachment.hash))return img
   if(!personal)return decodedSheet('material/'+face.img)
   // Si la imagen elegida por el alumno falla, no sustituirla por otro enunciado.
   if(attachment)return decodedSheet(filePath(attachment))
   if(!hosted)throw Error()
   const saved=await api('original?name='+encodeURIComponent(face.img))
   const hash=saved.custom||saved.original
   if(!hash)throw Error()
   return decodedSheet(filePath({hash,path:saved.custom?name+'.jpg':face.img}))
  }
  async function tutorImages(extra='',manual=false,cancelled=()=>false){
   if(list.length===1)return extra||(manual?fitPNG(await decodedSheet(await snapshot(false))):snapshot(true))
   // Congela el conjunto de caras al preguntar sin cambiar de pestaña ni montar otros lienzos.
   const faces=list.map(name=>({name,face:originals[name],items:inkBank[inkKey(name)]||[],attachment:state.attachments?.[name]}))
   const images=[]
   let remaining=1180000
   for(const [n,{name,face,items,attachment}] of faces.entries()){
    if(cancelled())return
    let picture
    try{picture=await readFace(face,name,attachment)}
    catch{throw Error('Falta la cara '+(n+1)+' de '+list.length+' ('+face.part+'). Ábrela y pulsa Actualizar o Buscar enunciado. No se envió la consulta.')}
    if(cancelled())return
    const limit=Math.floor(remaining/(faces.length-n+(extra?1:0)))
    const data=renderSheet(face,picture,personal,items,limit,face.h+12*block)
    images.push(data);remaining-=data.length
   }
   if(extra)images.push(extra.length<=remaining?extra:fitPNG(await decodedSheet(extra),remaining))
   return images
  }
  const filename='EDa-'+k+'-'+(i+1)+'.png'
  function download(data){
   const file=pngAsFile(data,filename),link=document.createElement('a')
   link.href=URL.createObjectURL(file);link.download=file.name;modal.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
   $('pngNote').textContent='Descarga solicitada · '+file.name+' · '+Math.ceil(file.size/1024)+' kB. Si no aparece, usa Ver PNG.'
  }
  async function preview(imported){
   try{
    const data=imported?await readLocal(imported):await snapshot(false)
    if(!data.startsWith('data:image/png;base64,')||!data.split(',')[1].startsWith('iVBORw0KGgo'))throw Error('Selecciona un PNG válido.')
    const allowed=i!==14||done(14)
    panel(imported?'Tu PNG':'Vista previa de la hoja','<p>'+h(ref)+'</p><div class="pngActions"><button class="secondary" id="exportIt">Guardar PNG</button>'+(navigator.canShare?'<button class="secondary" id="shareIt">Compartir o guardar</button>':'')+(allowed?'<button class="primary" id="analyzeIt">Analizar PNG con IA</button>':'')+'</div><small id="imageHint" role="status">'+(allowed?'El tutor recibirá todas las caras con tus anotaciones.':'Entrega el simulacro antes de pedir la corrección.')+'</small><img id="proofPNG" alt="Vista previa del PNG que puedes guardar o enviar al tutor">')
    const pic=$('proofPNG');pic.src=data
    if(imported&&attachImage){
     const use=document.createElement('button')
     use.className='secondary';use.textContent='Usar como enunciado'
     use.onclick=()=>{toolsBox.close();attachImage(imported)}
     $('exportIt').after(use)
    }
    const handle=$('analyzeIt')
    if(handle)handle.disabled=true
    $('exportIt').onclick=()=>{download(data);$('imageHint').textContent=$('pngNote').textContent}
    const share=$('shareIt')
    if(share){
     const payload={files:[pngAsFile(data,filename)]}
     share.hidden=!navigator.canShare(payload)
     share.onclick=async()=>{try{await navigator.share(payload)}catch(e){if(e.name!=='AbortError')$('imageHint').textContent='Usa Guardar PNG para descargar la imagen.'}}
    }
    await pic.decode()
    if(handle){
     handle.disabled=false
     const cloud=document.createElement('button');cloud.className='secondary';cloud.textContent='Preparar para ChatGPT'
     handle.after(cloud);cloud.onclick=()=>chatBridge(i,'Corrige el PNG y pídeme rehacer el primer fallo.','',imported||list.length===1?fitPNG(pic):null)
     handle.onclick=async()=>{
      try{
       if(state.pending[i]||working>=0)throw Error('Ya hay una consulta en curso.')
       const png=imported||list.length===1?fitPNG(pic):null;toolsBox.close()
       $('response')?.scrollIntoView({block:'center'})
       await ask(i,(imported?'Corrige la última imagen PNG.':'Corrige mi trabajo de todo el ejercicio.')+' Transcribe brevemente lo que se lee de mi respuesta. Compara con el original, localiza el primer fallo y propón una comprobación visual. Si no hay intento legible, pídeme que lo escriba.',png)
      }catch(e){$('imageHint').textContent=e.message}
     }
    }
   }catch(e){if($('imageHint')&&toolsBox.open)$('imageHint').textContent=e.message;else $('pngNote').textContent=e.message}
  }
  $('downloadInk').onclick=async()=>{try{download(await snapshot(false))}catch(e){$('pngNote').textContent=e.message}}
  if(i!==14||done(14))$('pngView').textContent='Analizar PNG'
  $('pngView').onclick=()=>preview()
  $('attachPng').onclick=()=>$('pngFile').click()
  $('pngFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>10000000){$('pngNote').textContent='Elige un PNG de menos de 10 MB.';return}preview(f)}
  currentPaper={key,tutorImages,hasInk:()=>list.some(name=>inkBank[inkKey(name)]?.length),view,area,sheet:j,applyPen(v){if(v){wide=v.wide;color=v.color;toolsState()}},snapshot,redraw(){if(ptr===null){past=[];future=[];editor.clear();redraw()}},get drawing(){return ptr!==null}}
  currentPaper.refreshSource=refreshSource
  currentPaper.reference=reference
  currentPaper.gestures=gestures
  currentPaper.refreshView=()=>{updateJumpInk();refreshWindow()}
  if(view.expanded()){
   gestures.freeze(view.baseWidth)
   scroller.scrollTop=blank.offsetTop
   updateJumpInk()
  }
  if(keepPin)reference.show(true,true)
  const order=list.map((name,n)=>(n+1)+'. '+originals[name].part+' (pág. '+originals[name].page+')').join(' · ')
  Object.defineProperties(currentPaper,{
   label:{get:()=>source?ref+' · '+source.path:ref},
   caption:{get(){
    return list.length===1?'Hoja del ejercicio: '+this.label:
     'Lee las '+list.length+' caras del ejercicio en orden, relaciona sus apartados y revisa todas mis anotaciones. La cara visible es la '+(j+1)+' ('+this.label+'). Orden de las imágenes: '+order
   }}
  })
  box.refreshDesk?.()
  toolsState();redraw();rememberPage(i,j);paintStatus();window.paintClocks?.()
 }
 page(state.place?.task===i&&list[state.place.sheet]?state.place.sheet:0)
}

function pngAsFile(data,name){
 const bytes=Uint8Array.from(atob(data.split(',')[1]),ch=>ch.charCodeAt(0))
 if(bytes.length<30||bytes[0]!==137||bytes[1]!==80)throw Error('No se pudo crear el PNG.')
 return new File([bytes],name,{type:'image/png'})
}
function fitPNG(pic,limit=1190000){
 const c=document.createElement('canvas'),s=Math.min(1,1800/pic.naturalWidth,3700/pic.naturalHeight)
 for(const scale of [s,s*.8,s*.62,s*.45,s*.32,s*.23]){
  c.width=Math.max(1,Math.floor(pic.naturalWidth*scale));c.height=Math.max(1,Math.floor(pic.naturalHeight*scale))
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(pic,0,0,c.width,c.height)
  let result=c.toDataURL();c.width=c.height=1
  if(result.startsWith('data:image/png;base64,')&&result.length<=limit)return result
 }
 throw Error('Recorta la imagen a una sola pregunta.')
}

// El zoom solo cambia la presentación. La tinta y la imagen comparten coordenadas.
function sheetGestures(viewport, surface, {isPaper=false, writing=()=>false, cancelTouch, interruptPen, onScale}={}){
 const fingers=new Map()
 let scale=1, anchor=null, navigating=false, frame=0
 const point=e=>({x:e.clientX,y:e.clientY})
 function center(){
  const [a,b]=fingers.values()
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,d:1}
 }
 function origin(at){
  const r=surface.getBoundingClientRect()
  return {x:(at.x-r.left)/r.width,y:(at.y-r.top)/r.width,d:at.d,scale}
 }
 function place(start,to,next){
  if(!surface.isConnected||!viewport.clientWidth)return
  // Margen lateral desplazable incluso a anchura de página.
  const room=Math.round(viewport.clientWidth*.42)
  viewport.classList.add('movablePaper')
  viewport.style.setProperty('--ink-room',room+'px')
  const factor=Math.min(4,Math.max(.7,next))
  if(scale!==factor){
   scale=factor
   surface.style.width=Number((scale*100).toFixed(3))+'%'
  }
  const r=surface.getBoundingClientRect(),before=viewport.scrollTop
  viewport.scrollLeft+=r.left+r.width*start.x-to.x
  const dy=r.top+r.width*start.y-to.y
  viewport.scrollTop+=dy
  onScale?.(scale,Math.abs(viewport.scrollLeft-room)>1)
  // En escritorio la hoja sin ampliar puede desplazarse dentro del diálogo.
  if(isPaper&&!viewport.closest('.drawingOnly'))modal.scrollTop+=dy-(viewport.scrollTop-before)
 }
 function update(){
  frame=0
  if(!anchor||!fingers.size)return
  const at=center()
  place(anchor,at,anchor.scale*at.d/anchor.d)
 }
 function flush(){
  if(frame){cancelAnimationFrame(frame);update()}
 }
 function begin(){
  anchor=navigating&&fingers.size?origin(center()):null
 }
 function down(e){
  if(e.pointerType!=='touch')return
  // Los contactos anchos se tratan como apoyo de la mano.
  if(Math.max(e.width,e.height)>48||fingers.size>=2){e.stopPropagation();return}
  flush()
  fingers.set(e.pointerId,point(e))
  if(fingers.size===2)cancelTouch?.()
  navigating=fingers.size===2||!isPaper||panWithFinger
  begin()
  if(!navigating)return
  e.preventDefault();e.stopPropagation()
  viewport.setPointerCapture(e.pointerId)
 }
 function move(e){
  if(e.pointerType!=='touch'||!fingers.has(e.pointerId)||!navigating)return
  e.preventDefault();e.stopPropagation()
  fingers.set(e.pointerId,point(e))
  if(writing()){
   if(fingers.size===1){begin();return}
   interruptPen?.()
  }
  if(!frame)frame=requestAnimationFrame(update)
 }
 function end(e){
  if(!fingers.has(e.pointerId))return
  flush()
  fingers.delete(e.pointerId)
  if(navigating)e.stopPropagation()
  if(!fingers.size)navigating=false
  begin()
 }
 viewport.addEventListener('pointerdown',down,true)
 viewport.addEventListener('pointermove',move,true)
 for(const name of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(name,end,true)
 // Safari puede enviar eventos de gesto además de los Pointer Events.
 for(const name of ['touchstart','touchmove','gesturestart','gesturechange']){
  viewport.addEventListener(name,e=>{if(e.cancelable)e.preventDefault()},{passive:false})
 }
 // Conserva la esquina visible del folio al girar el iPad. Los cambios de modo
 // tienen su propia restauración en drawingView.
 if(window.ResizeObserver){
  let width=viewport.clientWidth, expanded=!!viewport.closest('.drawingOnly')
  new ResizeObserver(()=>{
   const next=viewport.clientWidth, full=!!viewport.closest('.drawingOnly')
   if(!next||!viewport.isConnected)return
   if(width&&width!==next&&full===expanded&&!fingers.size){
    const room=parseFloat(viewport.style.getPropertyValue('--ink-room'))||0
    viewport.scrollLeft=room+(viewport.scrollLeft-room)*next/width
    viewport.scrollTop=viewport.scrollTop*next/width
   }
   width=next;expanded=full
  }).observe(viewport)
 }
 function fit(){
  flush()
  const b=viewport.getBoundingClientRect()
  const y=Math.max(b.top,Math.min(innerHeight,b.bottom))
  const at={x:b.left+b.width/2,y:(Math.max(0,b.top)+y)/2,d:1}
  const start=origin(at)
  start.x=.5
  const room=parseFloat(viewport.style.getPropertyValue('--ink-room'))||0
  const next=scale===1&&Math.abs(viewport.scrollLeft-room)<2?1.55:1
  if(viewport.clientWidth)place(start,at,next)
  else{scale=next;surface.style.width=scale*100+'%';onScale?.(scale)}
 }
 return {fit,get moving(){return navigating&&fingers.size>1}}
}

// La referencia tiene su propio desplazamiento, sin copiar el lienzo ni modificar el PNG.
function questionPane(box,view,img,blank,scroller,busy){
 const pin=$('pinQuestion'),pane=$('pinnedQuestion'),clip=$('questionClip'),grip=$('questionGrip')
 const copy=img.cloneNode(false)
 copy.removeAttribute('id')
 copy.draggable=false
 clip.append(copy)
 sheetGestures(clip,copy)
 function refresh(){
  if(copy.getAttribute('src')!==img.getAttribute('src')){
   copy.src=img.getAttribute('src')
   clip.scrollTop=clip.scrollLeft=0
  }
  copy.alt=img.alt
 }
 new MutationObserver(refresh).observe(img,{attributes:true,attributeFilter:['src','alt']})
 function show(visible,jump=false){
  pane.hidden=!visible
  pin.setAttribute('aria-pressed',String(visible))
  pin.title=visible?'Ocultar enunciado fijo':'Fijar enunciado arriba'
  pin.setAttribute('aria-label',pin.title)
  if(visible&&!pane.style.height&&box.clientHeight){
   const height=100*(copy.getBoundingClientRect().height+grip.offsetHeight+1)/box.clientHeight
   resize(height<=48?Math.ceil(height):36)
  }
  if(visible&&jump)scroller.scrollTop=Math.max(scroller.scrollTop,blank.offsetTop)
 }
 show(false)
 pin.onclick=()=>{
  if(busy())return
  if(!view.expanded())view.toggle()
  show(pane.hidden,true)
 }
 let drag=null
 function resize(n){
  const percent=Math.max(15,Math.min(58,Math.round(n)))
  pane.style.height=percent+'%'
  grip.setAttribute('aria-valuenow',percent)
 }
 grip.onpointerdown=e=>{
  if(drag||e.button!==0)return
  e.preventDefault()
  drag={id:e.pointerId,y:e.clientY,height:pane.getBoundingClientRect().height}
  grip.setPointerCapture(e.pointerId)
 }
 grip.onpointermove=e=>{
  if(drag?.id===e.pointerId)resize(100*(drag.height+e.clientY-drag.y)/box.clientHeight)
 }
 grip.onlostpointercapture=grip.onpointerup=grip.onpointercancel=e=>{if(drag?.id===e.pointerId)drag=null}
 grip.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  resize(+grip.getAttribute('aria-valuenow')+(e.key==='ArrowDown'?4:-4))
 }
 return {show}
}

// El zoom solo cambia la presentación. La tinta y la imagen comparten coordenadas.
function sheetGestures(viewport, surface, {isPaper=false, writing=()=>false, cancelTouch, interruptPen, onScale}={}){
 const fingers=new Map()
 let scale=1, anchor=null, navigating=false, frame=0, fixedWidth=0
 function size(){
  surface.style.width=fixedWidth?fixedWidth*scale+'px':Number((scale*100).toFixed(3))+'%'
  if(isPaper)surface.style.marginLeft='calc(2 * '+surface.style.width+')'
 }
 function freeze(width){
  flush()
  fixedWidth=width
  size()
 }
 const centered=()=>2.5*surface.getBoundingClientRect().width-viewport.clientWidth/2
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
  // Solo la referencia tiene márgenes sin tinta.
  const room=Math.round(viewport.clientWidth*.42)
  if(!isPaper){
   viewport.classList.add('movablePaper')
   viewport.style.setProperty('--ink-room',room+'px')
  }
  const factor=Math.min(4,Math.max(.7,next))
  if(scale!==factor){
   scale=factor
   size()
  }
  const r=surface.getBoundingClientRect(),before=viewport.scrollTop
  viewport.scrollLeft+=r.left+r.width*start.x-to.x
  const dy=r.top+r.width*start.y-to.y
  viewport.scrollTop+=dy
  onScale?.(scale,Math.abs(viewport.scrollLeft-(isPaper?centered():room))>1)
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
  // En iPad un dedo puede superar 48 px. Solo filtrar la palma al escribir.
  if(direct||fingers.size>=2||writing()&&Math.max(e.width,e.height)>65){e.stopPropagation();return}
  flush()
  fingers.set(e.pointerId,point(e))
  if(fingers.size===2)cancelTouch?.()
  navigating=fingers.size===2||!isPaper||panWithFinger
  begin()
  if(!navigating)return
  e.preventDefault();e.stopPropagation()
  try{viewport.setPointerCapture(e.pointerId)}catch{}
 }
 function move(e){
  if(e.pointerType!=='touch'||direct||!fingers.has(e.pointerId)||!navigating)return
  e.preventDefault();e.stopPropagation()
  fingers.set(e.pointerId,point(e))
  if(writing()){
   if(fingers.size===1){begin();return}
   interruptPen?.()
  }
  if(!frame)frame=requestAnimationFrame(update)
 }
 function end(e){
  if(direct||!fingers.has(e.pointerId))return
  flush()
  fingers.delete(e.pointerId)
  if(navigating)e.stopPropagation()
  if(!fingers.size)navigating=false
  begin()
 }
 viewport.addEventListener('pointerdown',down,true)
 viewport.addEventListener('pointermove',move,true)
 for(const name of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(name,end,true)
 // Safari puede perder la captura o cancelar el puntero al añadir un dedo.
 // Cuando llegan Touch Events, seguir los contactos directamente hasta soltarlos.
 let direct=false
 function touches(e){
  if(e.cancelable)e.preventDefault()
  const active=Array.from(e.touches).filter(t=>t.touchType!=='stylus'&&viewport.contains(t.target)
   &&!(writing()&&Math.max(t.radiusX,t.radiusY)>33)).slice(0,2)
  if(!direct&&(!active.length||isPaper&&!panWithFinger&&active.length<2))return
  const changed=!direct||active.length!==fingers.size||active.some(t=>!fingers.has(t.identifier))
  if(changed)flush()
  if(!direct&&isPaper&&!panWithFinger)cancelTouch?.()
  direct=navigating=active.length>0
  fingers.clear()
  for(const t of active)fingers.set(t.identifier,point(t))
  if(changed){begin();return}
  if(writing()){
   if(fingers.size===1){begin();return}
   interruptPen?.()
  }
  if(!frame)frame=requestAnimationFrame(update)
 }
 for(const name of ['touchstart','touchmove','touchend','touchcancel']){
  viewport.addEventListener(name,touches,{passive:false})
 }
 for(const name of ['gesturestart','gesturechange']){
  viewport.addEventListener(name,e=>{if(e.cancelable)e.preventDefault()},{passive:false})
 }
 // Conserva la esquina visible del folio al girar el iPad. Los cambios de modo
 // tienen su propia restauración en drawingView.
 if(window.ResizeObserver){
  let width=0, expanded=!!viewport.closest('.drawingOnly')
  new ResizeObserver(()=>{
   const next=viewport.clientWidth, full=!!viewport.closest('.drawingOnly')
   if(!next||!viewport.isConnected)return
   if(width&&width!==next&&full===expanded&&!fingers.size&&!fixedWidth){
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
  const room=isPaper?centered():parseFloat(viewport.style.getPropertyValue('--ink-room'))||0
  const next=scale===1&&(!viewport.clientWidth||Math.abs(viewport.scrollLeft-room)<2)?1.55:1
  if(viewport.clientWidth)place(start,at,next)
  else{scale=next;surface.style.width=scale*100+'%';onScale?.(scale)}
 }
 return {fit,freeze,get scale(){return scale},get moving(){return navigating&&fingers.size>1}}
}

// El área de escritura es lógica. Solo se reserva un mapa de píxeles para la
// parte visible y una franja alrededor, independientemente de la longitud.
function inkWindow({area,canvas,wrap,scroller}){
 let region=null,centered=false
 function prepare(){
  const paper=wrap.getBoundingClientRect()
  if(!paper.width)return false
  if(!centered){scroller.scrollLeft=2.5*paper.width-scroller.clientWidth/2;centered=true}
  if(!scroller.clientWidth)return false
  const unit=area.width/paper.width
  const x=scroller.scrollLeft*unit+area.left,y=scroller.scrollTop*unit
  const w=scroller.clientWidth*unit,h=scroller.clientHeight*unit
  if(region&&x>=region.x-2&&y>=region.y-2&&x+w<=region.x+region.w+2&&y+h<=region.y+region.h+2&&region.height===area.height)return false
  const width=Math.min(area.right-area.left,Math.ceil((w+800)/512)*512)
  const height=Math.min(area.height,Math.ceil((h+1200)/512)*512)
  const left=Math.round(Math.max(area.left,Math.min(area.right-width,x-(width-w)/2)))
  const top=Math.round(Math.max(0,Math.min(area.height-height,y-(height-h)/2)))
  const density=Math.min(1,Math.sqrt(9000000/(width*height)),8000/height)
  region={x:left,y:top,w:width,h:height,height:area.height}
  const cw=Math.ceil(width*density),ch=Math.ceil(height*density)
  if(canvas.width!==cw)canvas.width=cw
  if(canvas.height!==ch)canvas.height=ch
  Object.assign(canvas.style,{
   left:left/area.width*100+'%',top:top/area.height*100+'%',
   width:width/area.width*100+'%',height:height/area.height*100+'%'
  })
  return true
 }
 function clear(){
  const c=canvas.getContext('2d')
  c.resetTransform()
  c.clearRect(0,0,canvas.width,canvas.height)
  if(region){
   c.scale(canvas.width/region.w,canvas.height/region.h)
   c.translate(-region.x,-region.y)
  }
  return c
 }
 const extents=new WeakMap()
 function bounds(s){
  if(extents.has(s))return extents.get(s)
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(let n=0;n<s.p.length;n+=3){
   left=Math.min(left,s.p[n]);right=Math.max(right,s.p[n])
   top=Math.min(top,s.p[n+1]);bottom=Math.max(bottom,s.p[n+1])
  }
  const rect={left,top,right,bottom}
  extents.set(s,rect)
  return rect
 }
 function visible(s){
  if(!region)return true
  const {left,top,right,bottom}=bounds(s)
  return left<=region.x+region.w+s.w&&right>=region.x-s.w&&top<=region.y+region.h+s.w&&bottom>=region.y-s.w
 }
 return {prepare,clear,bounds,visible}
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

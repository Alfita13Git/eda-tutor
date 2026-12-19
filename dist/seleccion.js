// Coordenadas de la hoja, independientes del zoom y de la densidad de pantalla.
const inkGeometry=(()=>{
 function bounds(points,pad=0){
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity
  for(const [u,v] of points){x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u);b=Math.max(b,v)}
  return [x-pad,y-pad,r+pad,b+pad]
 }
 const overlaps=(a,b)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3]
 const contains=([x,y,r,b],[u,v])=>u>=x&&u<=r&&v>=y&&v<=b
 function distance([x,y],[a,b],[c,d]){
  const dx=c-a,dy=d-b
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
  return Math.hypot(x-a-t*dx,y-b-t*dy)
 }
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 function hits(a,b,c,d,r){
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return true
  return distance(a,c,d)<=r||distance(b,c,d)<=r||distance(c,a,b)<=r||distance(d,a,b)<=r
 }
 function inside(path,[x,y]){
  let odd=false
  for(let i=0,j=path.length-1;i<path.length;j=i++){
   const [u,v]=path[j],[r,b]=path[i]
   if((v>y)!==(b>y)&&x<u+(y-v)*(r-u)/(b-v))odd=!odd
  }
  return odd
 }
 function unpack(s){
  const points=[]
  for(let i=0;i<s.p.length;i+=3){
   const point=s.p.slice(i,i+3)
   if(point.length===3&&point.every(Number.isFinite))points.push(point)
  }
  return points
 }
 // Las gomas parciales de hojas anteriores se guardaron como máscaras.
 // Al mover tinta, transportar solo sus fragmentos visibles y dejar la máscara donde estaba.
 function visible(points,masks){
  if(!masks.length)return [points]
  const parts=[]
  let part=[],cut=false
  function visit(p){
   if(masks.some(m=>contains(m.box,p)&&m.points.some((v,i,a)=>distance(p,a[i-1]||v,v)<=m.radius))){
    cut=true
    if(part.length)parts.push(part)
    part=[]
   }else part.push(p)
  }
  visit(points[0])
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],span=bounds([a,b])
   if(masks.some(m=>overlaps(m.box,span))){
    const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3)
    for(let n=1;n<steps;n++)visit(a.map((v,k)=>Math.round(v+(b[k]-v)*n/steps)))
   }
   visit(b)
  }
  if(part.length)parts.push(part)
  return cut?parts:[points]
 }
 function index(strokes){
  const masks=[],entries=[]
  for(let i=strokes.length-1;i>=0;i--){
   const stroke=strokes[i],points=unpack(stroke)
   if(!points.length)continue
   const radius=stroke.w/2,box=bounds(points,radius)
   if(!stroke.c){masks.push({box,points,radius});continue}
   const paths=visible(points,masks.filter(m=>overlaps(box,m.box)))
   if(paths.length)entries.push({stroke,i,paths,box,radius})
  }
  return entries
 }
 function nearest(entries,p,r){
  let best=null,dist=r
  const area=bounds([p],r)
  for(const e of entries){
   if(!overlaps(e.box,area))continue
   for(const path of e.paths)for(let i=0;i<path.length;i++){
    const d=Math.max(0,distance(p,path[i-1]||path[i],path[i])-e.radius)
    if(d<dist){dist=d;best=e}
   }
  }
  return best
 }
 function sweep(entries,a,b,r,removed){
  const area=bounds([a,b],r)
  for(const e of entries){
   if(removed.has(e.i)||!overlaps(e.box,area))continue
   if(e.paths.some(path=>path.some((p,i)=>hits(a,b,path[i-1]||p,p,r+e.radius))))removed.add(e.i)
  }
 }
 function enclosed(entries,path,rect){
  const area=bounds(path)
  return entries.filter(e=>{
   if(!overlaps(area,e.box))return false
   // Exigir la mayor parte del trazo evita llevarse líneas largas que cruzan el lazo.
   let total=0,within=0
   for(const points of e.paths)for(let i=0;i<points.length;i++){
    const a=points[i-1]||points[i],b=points[i]
    const len=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(!len&&points.length>1)continue
    const steps=Math.max(1,Math.ceil(len/8)),weight=(len||1)/steps
    for(let k=0;k<steps;k++){
     const t=(k+.5)/steps,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
     total+=weight
     if(rect?contains(area,p):inside(path,p))within+=weight
    }
   }
   return total>0&&within>=total*.65
  })
 }
 return {bounds,contains,index,nearest,sweep,enclosed}
})()

// El lazo y el marco viven en una capa SVG y no se incluyen en el PNG.
function inkSelection({canvas,wrap,box,strokes,apply,paint,area}){
 const g=inkGeometry,bar=box.querySelector('.instruments'),actions=$('selectionActions')
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox',[area.left,0,area.right-area.left,area.height].join(' '))
 svg.setAttribute('preserveAspectRatio','none')
 svg.setAttribute('aria-hidden','true')
 svg.classList.add('inkOverlay')
 wrap.append(svg)
 let selection=[],frame,gesture=null,index=null,source=null,raf=0
 const scale=()=>area.width/(wrap.getBoundingClientRect().width||canvas.getBoundingClientRect().width||area.width)
 const pathD=path=>'M'+path.map(p=>p[0]+' '+p[1]).join('L')
 const framePath=([l,t,r,b])=>'M'+l+' '+t+'H'+r+'V'+b+'H'+l+'Z'
 function entries(){
  if(source!==strokes()){source=strokes();index=g.index(source)}
  return index
 }
 function show(selected){
  selection=selected
  bar.classList.toggle('hasSelection',!!selection.length)
  actions.hidden=!selection.length
  $('selectionCount').textContent=selection.length+(selection.length===1?' trazo':' trazos')
  svg.replaceChildren()
  frame=null
  if(!selection.length)return
  const paths=selection.flatMap(e=>e.paths)
  frame=g.bounds(paths.flat(),Math.ceil(scale()*6))
  const halo=paths.map(path=>pathD(path)+(path.length===1?'l.01 0':'')).join('')
  svg.innerHTML='<g><path class="inkHalo" d="'+halo+'"/><path class="inkFrame" d="'+framePath(frame)+'"/></g>'
 }
 function clear(){show([])}
 function offset(x,y){
  const [l,t,r,b]=frame
  return [Math.round(Math.max(Math.min(0,area.left-l),Math.min(x,Math.max(0,area.right-r)))),
          Math.round(Math.max(Math.min(0,-t),Math.min(y,Math.max(0,area.height-b))))]
 }
 function without(selected){
  const ids=new Set(selected.map(e=>e.i))
  return strokes().filter((_,i)=>!ids.has(i))
 }
 function translated([dx,dy]){
  return selection.slice().sort((a,b)=>a.i-b.i).flatMap(e=>e.paths.map(path=>({
   ...e.stroke,p:path.flatMap(([x,y,p])=>[x+dx,y+dy,p])
  })))
 }
 function move(delta,copy=false){
  if(!selection.length||!copy&&!delta.some(Boolean))return
  const base=copy?strokes():without(selection)
  const next=base.concat(translated(delta))
  if(apply(next))show(entries().filter(e=>e.i>=base.length))
 }
 function discard(){if(selection.length&&!gesture)apply(without(selection))}
 $('deleteInk').onclick=discard
 $('deselectInk').onclick=()=>{if(!gesture)clear()}
 $('duplicateInk').onclick=()=>{
  if(gesture||!frame)return
  const gap=Math.ceil(scale()*18)
  move(offset(frame[2]+gap>area.right?-gap:gap,frame[3]+gap>area.height?-gap:gap),true)
 }
 function preview(){
  raf=0
  if(!gesture||!canvas.isConnected)return
  const {kind,path,removed,delta}=gesture
  if(kind==='stroke'){
   if(removed.size!==gesture.painted){
    paint(strokes().filter((_,i)=>!removed.has(i)))
    gesture.painted=removed.size
   }
   const [x,y]=path.at(-1)
   svg.innerHTML='<circle class="eraseCursor" cx="'+x+'" cy="'+y+'" r="'+gesture.radius+'"/>'
  }else if(kind==='move'){
   const [x,y]=delta
   svg.firstElementChild.setAttribute('transform','translate('+x+' '+y+')')
  }else{
   const d=kind==='select'?framePath(g.bounds([path[0],path.at(-1)])):pathD(path)+'Z'
   svg.innerHTML='<path class="inkFrame" d="'+d+'"/>'
  }
 }
 function start(kind,p){
  const unit=scale(),radius=unit*7
  gesture={kind,path:[p],unit,radius,removed:new Set(),painted:0,delta:[0,0]}
  if(kind==='stroke'){
   clear()
   const hit=g.nearest(entries(),p,radius)
   if(hit)gesture.removed.add(hit.i)
  }else if(frame&&g.contains(frame,p)){
   gesture.kind='move'
   // Durante el arrastre solo se traslada la capa de tinta seleccionada.
   paint(without(selection))
   const group=svg.firstElementChild
   for(const e of selection)for(const path of e.paths){
    const line=document.createElementNS(svg.namespaceURI,'path')
    line.setAttribute('d',pathD(path)+(path.length===1?'l.01 0':''))
    line.setAttribute('fill','none')
    line.setAttribute('stroke',e.stroke.c)
    line.setAttribute('stroke-width',e.stroke.w)
    group.append(line)
   }
  }else clear()
  preview()
 }
 function update(p){
  const {kind,path,unit,radius,removed}=gesture,prev=path.at(-1)
  if(Math.hypot(p[0]-prev[0],p[1]-prev[1])<unit)return
  if(kind==='stroke')g.sweep(entries(),prev,p,radius,removed)
  if(kind==='move')gesture.delta=offset(p[0]-path[0][0],p[1]-path[0][1])
  path.push(p)
  if(!raf)raf=requestAnimationFrame(preview)
 }
 function finish(cancel){
  if(raf)cancelAnimationFrame(raf)
  raf=0
  const {kind,path,unit,removed,delta}=gesture
  gesture=null
  if(cancel){paint(strokes());show(selection);return}
  if(kind==='stroke'){
   clear()
   if(removed.size){
    const rest=strokes().filter((_,i)=>!removed.has(i))
    apply(rest.some(s=>s.c)?rest:[])
   }
  }else if(kind==='move'){
   if(delta.some(Boolean))move(delta)
   else{paint(strokes());show(selection)}
  }else{
   const [l,t,r,b]=g.bounds(path)
   const tap=Math.hypot(r-l,b-t)<unit*5
   show(tap?[g.nearest(entries(),path[0],unit*9)].filter(Boolean):g.enclosed(entries(),kind==='select'?[path[0],path.at(-1)]:path,kind==='select'))
  }
 }
 function keydown(e){
  if(!selection.length||gesture||e.target.closest('input,textarea,select,[contenteditable]'))return
  const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
  if(e.key==='Escape')clear()
  else if(e.key==='Delete'||e.key==='Backspace')discard()
  else if(Object.hasOwn(arrows,e.key))move(offset(...arrows[e.key].map(n=>n*(e.shiftKey?10:1))))
  else return
  e.preventDefault();e.stopPropagation()
 }
 box.onkeydown=keydown
 return {start,update,finish,clear,get active(){return !!gesture}}
}

import {JSDOM} from 'jsdom'
import vm from 'node:vm'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const project=fileURLToPath(new URL('../',import.meta.url))
const [target='local',folder]=process.argv.slice(2)
assert(['local','sitio','perfil'].includes(target),'Usa local, sitio o perfil.')
if(target==='perfil')assert(folder,'Indica la carpeta compilada con el parche de perfil.')
const root=target==='local'?project:path.resolve(folder||path.join(project,'../Panel-EDa'))
const {default:worker}=await import(pathToFileURL(path.join(root,'dist/server/index.js')))
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const db=new DatabaseSync(':memory:');db.exec(read('drizzle/0000_study.sql'));db.exec(read('drizzle/0001_library.sql'))
const env={DB:{prepare(sql){const stmt=db.prepare(sql);return {a:[],bind(...a){this.a=a;return this},first(){return stmt.get(...this.a)},all(){return {results:stmt.all(...this.a)}},run(){return {meta:stmt.run(...this.a)}}}},batch(items){return items.map(x=>x.run())}}}
const bucket=new Map()
env.BUCKET={async put(k,bytes){bucket.set(k,new Uint8Array(bytes));return {size:bytes.byteLength}},async get(k){const x=bucket.get(k);return x?{arrayBuffer:()=>x.buffer}:null}}
const now=async()=>new Promise(res=>setTimeout(res,10))
let submitted,chosen='desktop'
const fetch=async(url,opt={})=>{
 if(url==='/api/cancel')return Response.json({ok:true})
 if(url==='/api/files'&&target==='local')return Response.json({files:[{path:'videos/Dia 1.mp4',hash:'a'.repeat(64)}]})
 if(url==='/api/local'){
  if(opt.body)chosen=JSON.parse(opt.body).action
  return Response.json({type:chosen,ok:chosen!=='off',hasLinked:true})
 }
 if(url==='/api/submit')submitted=JSON.parse(opt.body)
 return worker.fetch(new Request('https://test.local'+url,{...opt,headers:{...opt.headers,Origin:'https://test.local'}}),env)
}
const pics={}
const material=path.join(root,'dist/material')
for(const file of fs.readdirSync(material)){
 if(file.endsWith('.png'))pics['material/'+file]=await loadImage(path.join(material,file))
}
const all=[]
async function device(hosted=false,session=null){
 const dom=new JSDOM(read('dist/index.html'),{url:'https://test.local/',runScripts:'outside-only',pretendToBeVisual:true})
 const w=dom.window,d=w.document
 if(hosted){d.documentElement.dataset.hosted='yes';d.documentElement.dataset.account='b'.repeat(64)}
 const run=s=>vm.runInContext(s,dom.getInternalVMContext())
 const $=s=>d.getElementById(s)
 w.fetch=async (url,opt)=>{
  if(session&&url==='/api/session'&&!opt?.body)return Response.json(session)
  if(hosted&&session?.drive===false&&url==='/api/files')return Response.json({files:[]})
  return fetch(url,opt)
 }
 w.HTMLElement.prototype.scrollIntoView=()=>{}
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 w.HTMLDialogElement.prototype.close=function(){this.open=false}
 w.HTMLImageElement.prototype.decode=async function(){if(!pics[this.getAttribute('src')])pics[this.getAttribute('src')]=await loadImage(this.src)}
 for(let type of ['Width','Height'])Object.defineProperty(w.HTMLImageElement.prototype,'natural'+type,{get(){return pics[this.getAttribute('src')]?.[type.toLowerCase()]}})
 w.HTMLCanvasElement.prototype.setPointerCapture=()=>{}
 w.HTMLCanvasElement.prototype.getContext=function(){
  if(this.parentElement?.classList.contains('pageInk')){
   this.parentElement.getBoundingClientRect=()=>({left:16,top:25,width:this.width/2})
  }
  if(!this.native||this.width!==this.native.width||this.height!==this.native.height){
   this.native=createCanvas(this.width,this.height);const ctx=this.native.getContext('2d'),draw=ctx.drawImage.bind(ctx)
   ctx.drawImage=(img,...args)=>draw(img.native||pics[img.getAttribute('src')],...args)
   this.ctx=ctx
  }
  return this.ctx
 }
 w.HTMLCanvasElement.prototype.toDataURL=function(){return this.native.toDataURL('image/png')}
 w.HTMLCanvasElement.prototype.getBoundingClientRect=function(){return {left:16,top:25,width:this.width/2,height:this.height/2}}
 w.URL.createObjectURL=f=>{w.saved=f;return 'blob:test'};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{}
 w.indexedDB={open:()=>{const q={result:{transaction(){return {objectStore(){return {openCursor(){let r={};queueMicrotask(()=>r.onsuccess());return r},put(){}}}}}}};queueMicrotask(()=>q.onsuccess());return q}}
 for(let e of d.querySelectorAll('script[src]'))run(read('dist/'+e.getAttribute('src')))
 await now()
 const dev={dom,w,d,run,$};all.push(dev);return dev
}
try{
const a=await device(),b=await device()
const {$,run,d,w}=a
run('launchTask(0)')
assert.equal(d.querySelectorAll('[data-trace]').length,15)
const c=d.querySelector('.pageInk canvas')
function pt(type,x,y,extra={}){c['onpointer'+type]({pointerType:'pen',pointerId:1,button:0,type:'pointer'+type,clientX:x/2+16,clientY:y/2+25,pressure:.5,preventDefault(){},...extra})}
assert.equal(c.style.touchAction,'none')
for(const id of ['pen','erase','select','lasso','undo','redo','zoom','finger']){
 assert($(id).querySelector('svg path').getAttribute('d').startsWith('M'))
 assert.equal($(id).getAttribute('aria-label'),$(id).title)
}
function checkInput(pan){
 assert.equal($('finger').getAttribute('aria-pressed'),String(pan))
 assert.equal($('penInput').value,pan?'pencil':'both')
 assert.equal(c.style.touchAction,'none')
}
function chooseInput(value){
 $('penInput').value=value
 $('penInput').dispatchEvent(new w.Event('change'))
}
checkInput(true)
assert.equal($('finger').title,'Mover la hoja con los dedos')
assert.equal($('penInput').closest('.penGroup'),$('pen').parentElement)
$('finger').click();checkInput(false)
$('pen').click();checkInput(false)
chooseInput('pencil');checkInput(true)
$('widthPen').value='7';$('widthPen').dispatchEvent(new w.Event('change'))
assert.equal($('widthPen').parentElement.style.getPropertyValue('--stroke'),'7px')
$('widthPen').value='4';$('widthPen').dispatchEvent(new w.Event('change'))
pt('down',50,50,{pointerType:'touch'});pt('up',70,70,{pointerType:'touch'})
assert.equal(run('Object.keys(inkBank).length'),0)
pt('down',100,1100,{pressure:.1});pt('move',230,1160,{pressure:.9});pt('move',320,1050,{pressure:.8});pt('up',450,1100)
assert.equal(run('inkBank[currentPaper.key][0].p.length'),12)
assert.notEqual(run('inkBank[currentPaper.key][0].p[2]'),run('inkBank[currentPaper.key][0].p[5]'))
const alpha=()=>c.ctx.getImageData(230,1160,1,1).data[3]
assert(alpha()>0)
$('erase').click();pt('down',230,1160);pt('up',230,1160);assert.equal(alpha(),0)
$('undo').click();assert(alpha()>0);$('redo').click();assert.equal(alpha(),0);$('undo').click()
chooseInput('both');checkInput(false)
const touch={pointerType:'touch',pointerId:6,isPrimary:true}
pt('down',110,1250,touch);pt('move',150,1300,touch);pt('up',170,1300,touch)
assert.equal(run('inkBank[currentPaper.key].length'),2)
pt('down',100,1270,{...touch,isPrimary:false});pt('up',160,1290,{...touch,isPrimary:false})
assert.equal(run('inkBank[currentPaper.key].length'),2)
pt('down',300,1270);pt('down',350,1280,touch);pt('up',390,1300,touch);pt('up',400,1310)
assert.equal(run('inkBank[currentPaper.key].length'),3)
$('erase').click();checkInput(false)
$('eraserMode').value='partial';$('eraserMode').dispatchEvent(new w.Event('change'))
pt('down',150,1300,touch);pt('up',170,1300,touch)
assert.equal(run('inkBank[currentPaper.key].at(-1).c'),'')
$('finger').click();checkInput(true)
assert.equal($('erase').getAttribute('aria-pressed'),'true')
pt('down',230,1160,touch);pt('up',230,1160,touch);assert(alpha()>0)
assert.equal(run('inkBank[currentPaper.key].length'),4)
for(let n=0;n<3;n++)$('undo').click()
$('pen').click();checkInput(true)
assert.equal(run('inkBank[currentPaper.key].length'),1)
console.log('Mano activa para mover, entrada combinada, lápiz, goma y segundo dedo OK')
// Dos trazos nuevos y el original. El lazo es temporal, también al exportar.
const ink=()=>JSON.parse(run("JSON.stringify(inkBank[currentPaper.key])"))
const gesture=(tool,pts,extra={})=>{
 if(tool)$(tool).click()
 pt('down',...pts[0],extra)
 for(const p of pts.slice(1,-1))pt('move',...p,extra)
 pt('up',...pts.at(-1),extra)
}
const baseline=ink()
gesture('pen',[[600,1250],[780,1250]])
gesture('pen',[[600,1340],[780,1340]])
const three=ink(),pngBefore=await run('currentPaper.snapshot(false)')
gesture('lasso',[[550,1210],[810,1210],[810,1390],[555,1390],[550,1210]])
assert.equal($('selectionCount').textContent,'2 trazos')
assert.equal(await run('currentPaper.snapshot(false)'),pngBefore)
assert(d.querySelector('.inkOverlay .inkFrame'))
gesture(null,[[670,1290],[700,1310]],touch)
assert.deepEqual(ink(),three)
gesture(null,[[670,1290],[680,1300],[720,1390]])
assert.deepEqual(ink()[1].p.slice(0,2),[650,1350])
assert.deepEqual(ink()[2].p.slice(0,2),[650,1440])
assert.deepEqual(ink()[0],baseline[0])
$('duplicateInk').click()
assert.equal(ink().length,5)
$('deleteInk').click()
assert.equal(ink().length,3)
$('undo').click();assert.equal(ink().length,5)
$('undo').click();$('undo').click();assert.deepEqual(ink(),three)
gesture('select',[[540,1200],[840,1300]])
assert.equal($('selectionCount').textContent,'1 trazo')
$('deleteInk').click();assert.equal(ink().length,2)
$('undo').click()
gesture('select',[[701,1341],[701,1341]])
assert.equal($('selectionCount').textContent,'1 trazo')
$('deselectInk').click()
assert($('selectionActions').hidden)
$('eraserMode').value='stroke';$('eraserMode').dispatchEvent(new w.Event('change'))
// Un barrido rápido debe detectar la intersección incluso entre muestras.
pt('down',680,1200);pt('move',680,1390);pt('cancel',680,1390)
assert.deepEqual(ink(),three)
gesture('erase',[[680,1200],[680,1400]])
assert.deepEqual(ink(),baseline)
$('undo').click();assert.deepEqual(ink(),three)
$('redo').click();assert.deepEqual(ink(),baseline)
$('undo').click()
$('eraserMode').value='partial';$('eraserMode').dispatchEvent(new w.Event('change'))
gesture('erase',[[690,1250],[690,1250]])
gesture('select',[[560,1210],[826,1280]])
gesture(null,[[680,1250],[680,1520]])
const pixel=(x,y)=>c.ctx.getImageData(x,y,1,1).data[3]
assert.equal(pixel(690,1520),0)
assert(pixel(620,1520)>0&&pixel(760,1520)>0)
$('undo').click();$('undo').click()
assert.deepEqual(ink(),three)
$('undo').click();$('undo').click()
assert.deepEqual(ink(),baseline)
$('pen').click()
console.log('Selección por toque, rectángulo y lazo, mover, duplicar, borrar, cancelar, PNG limpio y goma parcial OK')
const initialHeight=run('currentPaper.area.height'),basePng=await run('currentPaper.snapshot(false)')
assert(d.querySelector('.blankPaper')&&!d.querySelector('.gridPaper'))
$('inkScreen').click()
assert(run('currentPaper.view.expanded()'))
assert.equal($('inkScreen').getAttribute('aria-pressed'),'true')
gesture('pen',[[180,initialHeight-165],[360,initialHeight-105]])
assert.equal(run('currentPaper.area.height'),initialHeight+1390)
assert.equal(d.querySelector('.inkOverlay').getAttribute('viewBox'),[-2*c.width,0,c.width*5,initialHeight+1390].join(' '))
gesture('pen',[[180,initialHeight+200],[360,initialHeight+200]])
const extended=await loadImage(Buffer.from((await run('currentPaper.snapshot(false)')).split(',')[1],'base64'))
assert.equal(extended.height,initialHeight+300)
const scratch=createCanvas(extended.width,extended.height).getContext('2d')
scratch.drawImage(extended,0,0)
assert(scratch.getImageData(251,initialHeight+200,1,1).data[0]<180)
assert(scratch.getImageData(0,initialHeight-500,360,200).data.every(n=>n===255))
$('undo').click();$('undo').click()
assert.deepEqual(ink(),baseline)
assert.equal(await run('currentPaper.snapshot(false)'),basePng)
assert.equal($('modal').dispatchEvent(new w.Event('cancel',{cancelable:true})),false)
assert(!run('currentPaper.view.expanded()'))
assert($('modal').open)
console.log('Pantalla completa, hoja blanca extensible, trazos al pie, deshacer y PNG recortado OK')
$('zoom').click();assert.equal(c.parentNode.style.width,'155%')
$('downloadInk').click();await now()
const saved=await new Promise(ok=>{const r=new w.FileReader();r.onload=()=>ok(Buffer.from(r.result));r.readAsArrayBuffer(w.saved)})
assert(saved.length>100)
const opened=await loadImage(saved),surface=createCanvas(opened.width,opened.height),ctx=surface.getContext('2d')
ctx.drawImage(opened,0,0)
assert.equal(opened.width,1460);assert(opened.height>2000)
assert(ctx.getImageData(230,1160,1,1).data[2]>ctx.getImageData(230,1160,1,1).data[0])
assert(ctx.getImageData(0,0,1200,400).data.some(x=>x<80))
console.log('Pencil simulado · palma, presión, zoom, goma, deshacer y rehacer OK. PNG',saved.length,opened.width,opened.height)
$('notes').value='prueba';$('notes').dispatchEvent(new w.Event('input'))
run("state.trace['1q']='prueba';save();mediaBox()")
$('yt').value=run('hearth');$('queueAdd').click()
$('yt').value='https://youtu.be/xIarzZ3xSM4?t=8';$('queueAdd').click()
assert.equal(run('state.playlist.length'),2)
d.querySelector('[data-up="1"]').click();assert(run('state.playlist[0].url.includes("youtu.be")'))
d.querySelector('[data-out="0"]').click()
assert.equal(run('state.playlist.length'),1)
$('toolsBox').close()
await run('syncNow()');await b.run('syncNow()');b.run('launchTask(0)')
assert.equal(b.$('notes').value,'prueba')
assert.equal(b.run('state.playlist[0].url'),run('hearth'));assert.equal(b.run("state.trace['1q']"),'prueba')
assert(b.d.querySelector('.pageInk canvas').ctx.getImageData(230,1160,1,1).data[3]>0)
gesture('select',[[230,1160],[230,1160]])
gesture(null,[[230,1160],[280,1240]])
await run('syncNow()');await b.run('syncNow()')
assert.equal(b.run('inkBank[currentPaper.key][0].p[0]'),150)
$('eraserMode').value='stroke';$('eraserMode').dispatchEvent(new w.Event('change'))
gesture('erase',[[280,1240],[280,1240]])
await run('syncNow()');await b.run('syncNow()')
assert.equal(b.run('inkBank[currentPaper.key].length'),0)
$('undo').click();$('undo').click();$('pen').click()
await run('syncNow()');await b.run('syncNow()')
assert.equal(b.run('inkBank[currentPaper.key][0].p[0]'),100)
console.log('Segundo dispositivo · selección movida, borrado completo y recuperación sincronizados OK')
console.log('Segundo dispositivo · restaurados trazos, notas, traza y cola OK')
await fetch('/api/claim',{method:'POST',headers:{'X-EDA':1},body:'{}'})
await run('syncNow()');$('pngView').click()
for(let n=0;n<100&&(!$('analyzeIt')||$('analyzeIt').disabled);n++)await now()
assert(!$('analyzeIt').disabled);await $('analyzeIt').onclick();await now()
assert(submitted.image.startsWith('data:image/png;base64,')&&submitted.image.length<1200000)
assert(submitted.query.includes('enero 2024'))
assert(Buffer.from(submitted.image.split(',')[1],'base64').length>100)
console.log('Vista previa y envío PNG a la cola del tutor OK',submitted.image.length)
for(let i=0;i<24;i++){
 run('launchTask('+i+')')
 const keys=run('sheets['+i+']')
 for(let j=0;j<keys.length;j++){
  if(keys.length>1)d.querySelector('[data-sheet="'+j+'"]').click()
  const src=d.querySelector('.pageInk img').getAttribute('src');assert(pics[src])
  assert(d.querySelector('.ref a').href.includes('#page='))
  assert(!['q19','ram'].includes(keys[j]))
 }
}
assert(run('visualizeReply("[[cola|a|b]]")').includes('draw cola'))
assert(run('visualizeReply("A | B\\n--- | ---\\n1 | 2")').includes('<table>'))
if(target==='local'){
 const original=String.raw`\\[ T(4)=9 \quad \checkmark \\]  **Peor caso**  \\[ T(4)=6\cdot4+6=30 \quad \checkmark \\]  **Caso medio**  Calculamos la media directamente:  \\[ \frac{9+15+21+27+30}{5} =\frac{102}{5}=20,4 \\]  Y sustituimos en nuestra función exacta:  \\[ 3\cdot4+9-\frac{3}{4+1} =21-0,6=20,4 \quad \checkmark \\]`
 const renderMath=message=>{
  const box=d.createElement('div')
  box.innerHTML=run('visualizeReply('+JSON.stringify(message)+')')
  return box
 }
 const result=renderMath(original)
 assert.equal(result.querySelectorAll('.mathBlock').length,4)
 assert.equal(result.querySelectorAll('mfrac').length,3)
 assert.deepEqual([...result.querySelectorAll('.replyHeading')].map(n=>n.textContent),['Peor caso','Caso medio'])
 assert.equal(result.textContent.match(/✓/g)?.length,3)
 assert.equal(result.textContent.match(/20,4/g)?.length,2)
 assert.doesNotMatch(result.textContent,/\\|\*\*/)
 const speech=run('spokenText('+JSON.stringify(original)+')')
 assert.match(speech,/6 por 4 más 6 igual a 30/)
 assert.match(speech,/\(102\) entre \(5\)/)
 assert.doesNotMatch(speech,/\\|frac|quad|checkmark/)
 const other=renderMath('Coste \\(O(n^2)\\) y $x_i$.\n$$\n\\frac{n}{2}\n$$\n\\[\nT(n) = n^2\n\\]')
 assert.equal(other.querySelectorAll('.mathInline').length,2)
 assert.equal(other.querySelectorAll('.mathBlock').length,2)
 assert(other.querySelector('msup'));assert(other.querySelector('msub'))
 const code=renderMath('\x60$valor$\x60\n\x60\x60\x60java\nString s = "$x$";\n\x60\x60\x60\n[[cola|a|b]]')
 assert.equal(code.querySelector('code').textContent,'$valor$')
 assert.equal(code.querySelector('pre').textContent,'String s = "$x$";')
 assert(!code.querySelector('math'));assert(code.querySelector('.draw.cola'))
 const safer=renderMath('<img src=x onerror=alert(1)> \\[\\href{javascript:alert(1)}{hola}\\] \\[\\fracc{2}{3}\\] \\[a^2\\]')
 assert(!safer.querySelector('img,script,a,[href],[onclick],[onerror]'))
 assert(safer.querySelector('.mathSource'));assert(safer.querySelector('msup'))
 const id=run('active'),prev=run('state.history[active]')
 w.replyExample=original
 run("state.history[active]=[{kind:'solution',q:'Validar',a:replyExample}];feedback(active)")
 assert.equal($('feedback').querySelectorAll('mfrac').length,3)
 assert.equal($('solutionContent').querySelectorAll('mfrac').length,3)
 assert.equal(run('state.history[active][0].a'),original)
 run("selectSide('tutor');state.history[active]=Array.from({length:25},(_,j)=>({q:'Pregunta '+j,a:replyExample}));feedback(active)")
 const log=$('tutorLog')
 assert.equal(log.querySelectorAll('article').length,25)
 assert.equal(log.querySelectorAll('mfrac').length,75)
 assert(!log.querySelector('#chatInput,#talkSend,.mentorActions'))
 assert.equal(log.parentElement,$('chatInput').closest('.mentor'))
 const first=log.querySelector('article')
 run('feedback(active)')
 assert.equal(log.querySelector('article'),first)
 $('chatInput').value='Mi siguiente pregunta'
 $('moreTutor').click()
 assert(log.hidden&&!$('tutorOptions').hidden&&$('tutorOptions').contains($('doubt')))
 assert(!$('tutorOptions').contains($('talkSend')))
 $('moreTutor').click()
 assert.equal(d.querySelectorAll('[data-side-tab]').length,2)
 assert(!$('openAttempt'))
 run("selectSide('solution');selectSide('tutor')")
 assert(!log.hidden&&$('tutorOptions').hidden)
 assert.equal($('chatInput').value,'Mi siguiente pregunta')
 assert.equal(d.querySelectorAll('#studySide .mentorActions').length,1)
 assert.equal(d.querySelectorAll('#studySide .modalEnd').length,1)
 console.log('Tutor · 25 turnos, editor independiente, opciones y borrador entre pestañas OK')
 w.prevReply=prev
 run('if(prevReply)state.history['+id+']=prevReply;else delete state.history['+id+'];feedback(active)')
 console.log('Tutor · ejemplo RAM, fracciones, negritas, voz, solución, código y entrada mal formada OK')
}
run('launchTask(1)')
w.YT={Player:class {constructor(f,options){w.playerOptions=options;w.currentFrame=f}destroy(){}}}
run('mediaBox()');if(target==='local'){$('fireMode').value='youtube';$('fireMode').dispatchEvent(new w.Event('change'))}$('fireYT').click();await now();assert(w.currentFrame.src.includes('xIarzZ3xSM4'));assert(w.currentFrame.src.includes('loop=1'))
if(target==='local'){
 const original=$('fireVideo'),events=[]
 assert.equal(original.parentElement,d.body)
 const player=run('firePlayer')
 player.pauseVideo=()=>events.push('pause')
 player.playVideo=()=>events.push('play')
 player.destroy=()=>events.push('destroy')
 const visibility=hidden=>{
  Object.defineProperty(d,'hidden',{value:hidden,configurable:true})
  d.dispatchEvent(new w.Event('visibilitychange'))
 }
 visibility(true)
 w.playerOptions.events.onReady({target:player})
 visibility(true);visibility(false);visibility(false)
 assert.deepEqual(events,['pause','play'])
 for(let i=0;i<10;i++){
  $('modal').close();$('modal').dispatchEvent(new w.Event('close'))
  run('launchTask('+(i%2)+')')
  assert.equal($('fireVideo'),original)
  assert.equal(d.querySelectorAll('#fireVideo').length,1)
 }
 await now()
 assert.equal(run('firePlayer'),player)
 const changes=new w.MutationObserver(()=>{})
 changes.observe($('modal'),{attributes:true,childList:true,subtree:true})
 run('for(let i=0;i<20;i++)tick()')
 assert.equal(changes.takeRecords().length,0)
 changes.disconnect()
 w.matchMedia=()=>({matches:false})
 w.AudioContext=class{
  sampleRate=44100
  resume(){} close(){}
  createGain(){return {gain:{},connect(){}}}
  createBuffer(channels,size){return {getChannelData:()=>new Float32Array(size)}}
  createBufferSource(){return {connect(){},start(){}}}
 }
 run('startFire()')
 assert.equal($('campfire').hidden,true)
 assert.equal(run('fireAnimation'),undefined)
 run('state.fireplace=false;showFireplace()')
 assert.equal($('campfire').hidden,false)
 assert.ok(run('fireAnimation'))
 assert.equal($('fireVideo'),null)
 assert.deepEqual(events,['pause','play','destroy'])
 run('stopFire()')
 visibility(true);run('state.fireplace=true;showFireplace()')
 assert.equal($('fireVideo'),null)
 visibility(false);await now()
 assert.ok($('fireVideo'))
 const counts={play:0,pause:0}
 w.HTMLMediaElement.prototype.play=async function(){counts.play++}
 w.HTMLMediaElement.prototype.pause=function(){counts.pause++}
 w.HTMLMediaElement.prototype.load=function(){}
 run('mediaBox()')
 $('fireMode').value='light';$('fireMode').dispatchEvent(new w.Event('change'))
 await now()
 assert.equal($('fireVideo').tagName,'VIDEO')
 assert.equal($('fireVideo').muted,true)
 assert.equal($('fireVideo').loop,true)
 assert.equal($('fireVideo').src,'data:video/mp4;base64,'+fs.readFileSync('dist/brasa.mp4','base64'))
 visibility(true);visibility(false)
 assert.deepEqual(counts,{play:2,pause:1})
 run('state.fireplace=false;showFireplace()')
 assert.equal($('fireVideo'),null)
 $('audioOnly').checked=true
 $('yt').value=run('hearth');$('queueAdd').click()
 assert.match($('ytNote').textContent,/YouTube requiere/)
 $('yt').value='https://media.example.org/ondas.mp3'
 $('playYT').click()
 assert.equal($('screen').querySelector('audio').src,'https://media.example.org/ondas.mp3')
 assert.equal($('screen').querySelector('iframe,video'),null)
 $('endMedia').click()
 run('state.playlist.pop();mediaBox()')
 $('audioOnly').checked=true
 Object.defineProperty($('localInput'),'files',{value:[new w.File(['test'],'concierto.mp4',{type:'video/mp4'})]})
 $('localInput').dispatchEvent(new w.Event('change'))
 d.querySelector('#queueList .queueItem:last-child .song').click()
 assert($('screen').querySelector('audio'))
 assert.equal($('screen').querySelector('video,iframe'),null)
 $('endMedia').click()
 run('localTracks=[]')
 console.log('Vídeo integrado · bytes, bucle y pausa verificados. Audio local y por URL sin iframe OK')
 console.log('Fogata simulada · 1 reproductor en 10 aperturas, pausa y vuelta, 0 cambios del diálogo en 20 ticks en reposo, sin doble animación')
}
run('mediaBox()');$('yt').value='https://youtu.be/xIarzZ3xSM4?t=8';$('queueAdd').click()
d.querySelector('[data-song="0"]').click();await now();w.playerOptions.events.onStateChange({data:0,target:{}})
await now();assert(w.currentFrame.src.includes('start=8'))
$('endMedia').click()
console.log('Enlace de fogata y avance de cola simulado OK')
// Incluso una cuenta antigua que sincroniza la lectura automática debe permanecer en silencio.
run("transport('autotalk',true)")
const spokenTurns=[]
w.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
w.speechSynthesis={getVoices:()=>[{lang:'es-ES',localService:true}],speak(m){spokenTurns.push(m);m.onstart()},pause(){this.paused=true},resume(){this.paused=false},cancel(){}}
assert(!$('autotalk'))
const testTurn=async(text,reply)=>{
 $('chatInput').value=text;$('talkSend').click();await now()
 const item=submitted
 assert.equal(item.id,1)
 assert(item.query.includes(text))
 const post=async(path,payload)=>await (await fetch('/api/'+path,{method:'POST',headers:{'X-EDA':1},body:JSON.stringify(payload)})).json()
 let claimed=await post('claim',{})
 if(claimed.id!==item.key)claimed=await post('claim',{})
 assert.equal(claimed.id,item.key)
 await post('answer',{id:item.key,answer:reply})
 await run('pollTutor()');await now()
 assert(run('state.history[1].at(-1).a')===reply)
 return item
}
await testTurn('¿Cómo se representa una cola?','Ejemplo visual\n[[cola|a|b]]')
assert($('feedback').querySelector('.draw.cola'))
const turn=await testTurn('¿Y el segundo elemento?','Revisa la posición de b.')
assert.equal(spokenTurns.length,0)
assert(!submitted.audio)
const listen=$('feedback').querySelector('[data-listen="1"]')
listen.click()
assert.equal(spokenTurns.length,1)
assert.equal(spokenTurns[0].text,'Revisa la posición de b.')
assert.equal($('voicePlayer').nextElementSibling,$('tutorLog'))
$('voicePause').click();assert(w.speechSynthesis.paused)
$('voicePause').click();assert(!w.speechSynthesis.paused)
$('voiceSpeed').value='1.25';$('voiceSpeed').dispatchEvent(new w.Event('change'))
assert.equal(spokenTurns.at(-1).rate,1.25)
$('voiceStop').click();assert(!$('voicePlayer'))
const oldVoice=spokenTurns.at(-1)
oldVoice.onend()
assert.equal(spokenTurns.length,2)
const longText='Estudia primero la raíz y después sus hijos. '.repeat(64)+'Fin de la explicación.'
w.longText=longText
run("voice(longText,$('read'))")
for(let n=0;n<20&&$('voicePlayer');n++)spokenTurns.at(-1).onend()
assert(!$('voicePlayer'))
assert.equal(spokenTurns.slice(2).map(m=>m.text).join(' '),longText)
assert.equal(run('prefs().sound'),false)
w.savedPom=run('state.pomodoro')
run('state.pomodoro={sound:true};')
assert.equal(run('prefs().sound'),false)
run('state.pomodoro=savedPom')
const localSynth=w.speechSynthesis,localFetch=w.fetch
let readKey,cancelledRead
w.speechSynthesis=undefined
w.fetch=async (url,opt)=>{
 if(url==='/api/submit'){readKey=JSON.parse(opt.body).key;return Response.json({ok:true})}
 if(url==='/api/cancel'){cancelledRead=JSON.parse(opt.body).id;return Response.json({ok:true})}
 return localFetch(url,opt)
}
listen.click()
assert(readKey)
assert($('voicePause').disabled)
$('voiceStop').click()
assert.equal(cancelledRead,readKey)
assert(!run('pendingVoice||reading'))
w.speechSynthesis=localSynth;w.fetch=localFetch
console.log('Tutor en silencio por defecto, lectura manual completa, pausa, velocidad y parada OK')
assert(turn.query.includes('Ejemplo visual')&&turn.query.includes('se representa una cola'))
await run('syncNow()');await b.run('syncNow()')
assert.equal(b.run('state.history[1].length'),2)
console.log('Dos turnos y recuperación de contexto y diagrama en segundo cliente OK')
await run('syncNow()');await b.run('syncNow()')
run('launchTask(6,true)');d.querySelector('[data-sheet="1"]').click()
run('state.dark=true;state.vol=33;state.draft[6]="Borrador";state.autotalk=false;choose(15,"Estudio",6);toggle();save()')
await run('syncNow()');await b.run('syncNow()')
assert.equal(b.run('state.place.sheet'),1);assert.equal(b.run('timer.end'),run('timer.end'))
assert.equal(b.run('state.dark'),true);assert.equal(b.run('state.vol'),33)
b.run('resumeLast()')
assert.equal(b.run('currentPaper.sheet'),1)
assert.equal(b.$('chatInput').value,'Borrador')
assert(!b.$('autotalk'))
assert(b.run('focusMode'))
await b.run('syncNow()');await run('syncNow()')
assert((await (await fetch('/api/log')).json()).rows.some(x=>x.field==='clock'))
if(target==='local'){
 $('accountTutor').click();await now();await now()
 assert($('tutorAccess').textContent.includes('Vincular otra cuenta'))
 for(const mode of ['off','linked','desktop']){
  await $('tutorAccess').querySelector('[data-mode="'+mode+'"]').onclick()
  assert.equal(chosen,mode)
  assert.equal(run('state.notes'),'prueba')
 }
 await run("chatBridge(6,'Corrige el ejercicio')")
 assert($('copyMsg'));assert($('pngChat').href.startsWith('data:image/png'))
 assert.equal($('handoff').querySelectorAll('a[download]').length,2)
 const rpc=await fetch('/mcp',{method:'POST',body:JSON.stringify({id:1,jsonrpc:'2.0',method:'tools/call',params:{name:'eda_leer_intento',arguments:{}}})})
 const parts=(await rpc.json()).result.content
 assert.deepEqual(parts.slice(1).map(item=>item.type),['image','image'])
 assert.notEqual(parts[1].data,parts[2].data)
}else{
 const rpc=async(name,args={})=>{
  const body=JSON.stringify({id:1,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})
  const response=await fetch('/mcp',{method:'POST',body})
  return (await response.json()).result
 }
 await run("chatBridge(6,'Corrige el ejercicio')")
 assert($('copyMsg'))
 const packet=await rpc('eda_leer_intento')
 assert.equal(packet.content[1].type,'image')
 const id=JSON.parse(packet.content[0].text).entrega
 const result=await rpc('eda_guardar_correccion',{entrega:id,respuesta:'Corrección de prueba'})
 assert(!result.isError)
 for(const client of [b,a]){
  await client.run('syncNow()')
  assert.equal(client.run('state.history[6].at(-1).a'),'Corrección de prueba')
 }
 await run("chatBridge(6,'Segunda pregunta')")
 console.log('Lectura y corrección por MCP entre dos clientes OK')
}
$('pasteCoach').value='Manual de prueba';await $('saveCoach').onclick()
await b.run('syncNow()');assert.equal(b.run('state.history[6].at(-1).a'),'Manual de prueba')
console.log('Reloj, tema, volumen, última hoja, Focus, borrador, lectura, registro y corrección manual entre clientes OK')
if(target!=='sitio'){
 $('myProfile').click();$('student').value='Mi cuaderno';await $('profileForm').onsubmit({preventDefault(){}})
 await run('syncNow()');await b.run('syncNow()')
 assert.equal(b.run('state.profile.name'),'Mi cuaderno')
 const file=await run('accountBackup()')
 assert.equal(file.data.profile.name,'Mi cuaderno')
 assert(Object.keys(file.data).some(k=>k.startsWith('ink.')))
 assert(file.log.length>0)
 const res=await run('importProfile('+JSON.stringify(file)+')')
 assert.equal(res.add,0)
 const imported=await run('importProfile({format:"EDa-2026-v1",data:{"answers.8":"Mi nueva solución","notes":"no reemplazar"}},true)')
 assert.equal(imported.add,1);assert.equal(run('state.notes'),'prueba')
 await b.run('syncNow()');assert.equal(b.run('state.answers[8]'),'Mi nueva solución')
 console.log('Registro, copia portable, importación sin sobrescribir y segunda sesión OK')
}
if(target==='local'){
 for(const local of [false,true]){
  const login=new JSDOM(read('dist/acceso.html'),{url:'https://test.local/?google=existing',runScripts:'outside-only'})
  try{
   let requested
   login.window.fetch=async (url,opt)=>{
    assert.equal(url,'/api/session')
    if(opt.body){
     requested=JSON.parse(opt.body)
     return Response.json({error:'Autorización no disponible en la prueba.'},{status:503})
    }
    return Response.json({local,registered:true,signedIn:false,googleAvailable:!local})
   }
   vm.runInContext(read('dist/acceso.js'),login.getInternalVMContext())
   await now()
   const page=login.window.document
   assert.equal(page.getElementById('googleAccess').hidden,local)
   assert.equal(login.window.location.search,'')
   if(!local){
    assert.match(page.getElementById('error').textContent,/Ese correo ya tiene un cuaderno/)
    page.getElementById('access').elements.remember.checked=false
    const button=page.getElementById('googleSignIn')
    await button.onclick({currentTarget:button})
    assert.deepEqual(requested,{action:'google',remember:false})
    assert.equal(page.getElementById('error').textContent,'Autorización no disponible en la prueba.')
    assert.equal(button.disabled,false)
    button.disabled=true
    login.window.dispatchEvent(new login.window.PageTransitionEvent('pageshow',{persisted:true}))
    assert.equal(button.disabled,false)
    assert.match(page.getElementById('error').textContent,/reintentarlo/)
    await button.onclick({currentTarget:button})
    assert.match(page.getElementById('error').textContent,/Autorización no disponible/)
   }
  }finally{login.window.close()}
 }
 await a.run('openSettings()')
 assert.doesNotMatch($('settingsList').textContent,/Cuenta de Google/)
 $('toolsBox').close()
 run('launchTask(1)')
 $('modal').querySelector('[data-run]').click()
 assert.equal($('mini').textContent,'10:00')
 assert.equal($('runLabel').textContent,'Pausar')
 run('state.sessionTime.since-=64000')
 $('modal').querySelector('[data-run]').click()
 assert.equal($('mini').textContent,'08:56')
 assert.equal($('runLabel').textContent,'Reanudar')
 assert($('pomoMini').textContent.includes('Estudio'))
 $('finishTask').click()
 assert.equal(run('state.timings.at(-1).seconds'),64)
 assert($('toolsBox').querySelector('.advice'))
 $('toolsBox').close()
 $('custom').click()
 const form=$('pomForm')
 assert.equal(form.elements.sound.checked,false)
 assert.equal(form.elements.rule.value,'both')
 assert.equal(form.elements.longMinutes.value,'50')
 assert.equal(form.elements.longTasks.value,'3')
 assert(form.elements.perExercise.checked&&form.elements.rounds.disabled)
 form.elements.rule.value='blocks'
 form.elements.rule.dispatchEvent(new w.Event('change',{bubbles:true}))
 assert(!form.elements.rounds.disabled&&form.elements.longMinutes.disabled)
 $('restorePom').click()
 assert(!form.elements.longMinutes.disabled&&form.elements.rounds.disabled)
 form.elements.phase1.value=7
 form.dispatchEvent(new w.Event('submit',{cancelable:true}))
 assert.equal(run('state.pomodoro.minutes[1]'),7)
 run('timer.end=Date.now()-1; tick()')
 assert.equal(run('timer.len'),420)
 assert.equal(run('timer.kind'),'Pausa corta')
 assert(run("ytInfo('https://open.spotify.com/intl-es/playlist/37i9dQZF1DXcBWIGoYBM5M').spotify"))
 $('modal').querySelector('[data-side-tab="solution"]').click()
 $('getSolution').click()
 await now()
 assert(submitted.query.includes('Muéstrame la solución'))
 assert($('cancelTutor'))
 $('cancelTutor').click()
 await now()
 assert(!run('state.pending[1]'))
 assert($('response').textContent.includes('cancelada'))
 $('modal').close()
 run('tab=3;render()')
 await now()
 const video=$('classScreen')
 assert(video.src.includes('/api/file/'))
 video.currentTime=83
 $('timestamp').click()
 assert.equal($('classText').value,'[01:23] ')
 $('classText').value+='Mi apunte'
 $('classText').dispatchEvent(new w.Event('input'))
 await run('syncNow()');await b.run('syncNow()')
 assert.equal(b.run("state.classNotes['a'.repeat(64)]"),'[01:23] Mi apunte')
 assert.equal(b.run('prefs().longMinutes'),50)
 assert.equal(b.run('prefs().longTasks'),3)
 assert.equal(b.run('prefs().minutes[1]'),7)
 assert.deepEqual([...b.run('prefs().finished')],[...run('prefs().finished')])
 assert(b.run('prefs().finished.includes(1)'))
 assert.equal(b.run('timer.kind'),'Pausa corta')
 console.log('Relojes, pausas, consejos, solución, cancelación, Spotify y notas sincronizadas OK')
 const cloud=await device(true,{googleAvailable:true,googleLinked:true,hasPassword:false,configured:true,drive:false})
 await cloud.run('cloudLibrary()')
 const driveHelp=cloud.d.querySelector('button[aria-label="Acceso a Google Drive"]')
 assert(driveHelp)
 driveHelp.click()
 assert.match(cloud.$('toolsBox').textContent,/usuarios de prueba/)
 cloud.$('toolsBox').close()
 cloud.run('tab=3;render()')
 await now()
 assert.equal(cloud.$('classScreen').hidden,true)
 assert.equal(cloud.$('uploadVideo').hidden,true)
 assert.match(cloud.$('classStatus').textContent,/Conecta Drive/)
 assert.match(cloud.$('page').textContent,/Vincular Google Drive/)
 cloud.$('page').querySelector('button[aria-label="Acceso a Google Drive"]').click()
 assert.match(cloud.$('toolsBox').textContent,/Acceso bloqueado/)
 cloud.$('toolsBox').close()
 cloud.run('tab=0;render()')
 await cloud.run('openSettings()')
 assert.doesNotMatch(cloud.$('settingsList').textContent,/Cambiar contraseña/)
 const googleSettings=[...cloud.$('settingsList').querySelectorAll('button')].find(button=>button.textContent.includes('Cuenta de Google'))
 assert(googleSettings)
 googleSettings.click()
 assert.match(cloud.$('toolsBox').textContent,/Google está vinculado/)
 cloud.$('toolsBox').close()
 console.log('Acceso con Google · opciones separadas en el sitio web y el cuaderno local OK')
 cloud.run('launchTask(0)')
 assert(cloud.$('addQuestion'))
 assert.equal(cloud.d.querySelector('.pageInk img').getAttribute('src'),'hoja.svg')
 assert(!cloud.d.querySelector('a[href^="material/"]'))
 const file='/api/file/'+'c'.repeat(64)+'/alternar.png'
 pics[file]=pics['material/alternar.png']
 const liveCanvas=cloud.d.querySelector('.pageInk canvas')
 cloud.$('pinQuestion').click()
 assert(!cloud.$('pinnedQuestion').hidden)
 cloud.run("transport('attachments',{alternar:{hash:'c'.repeat(64),path:'alternar.png'}})")
 await now()
 assert.equal(cloud.d.querySelector('#questionClip img').getAttribute('src'),file)
 cloud.$('inkScreen').click()
 assert(cloud.$('pinnedQuestion').hidden)
 assert.equal(cloud.d.querySelector('.pageInk canvas'),liveCanvas)
 assert.match(cloud.run('currentPaper.caption'),/alternar.png/)
 const previousFetch=cloud.w.fetch
 cloud.w.fetch=async (url,opt)=>url==='/api/files'?Response.json({files:[{path:'EDa/imagen.jpg',hash:'d'.repeat(64)},{path:'EDa/Ord24.pdf',hash:'e'.repeat(64)}]}):previousFetch(url,opt)
 cloud.$('addQuestion').click();await now()
 assert(cloud.$('pickPack'))
 assert.equal(cloud.$('photoList').querySelector('a').hash,'#page=2')
 cloud.$('findPhoto').value='imagen';cloud.$('findPhoto').dispatchEvent(new cloud.w.Event('input'))
 assert.equal(cloud.$('photoList').children.length,1)
 cloud.$('photoList').querySelector('button').click()
 cloud.$('photoList').querySelector('img').dispatchEvent(new cloud.w.Event('load'))
 cloud.$('photoList').querySelector('.primary').click()
 assert.equal(cloud.run('state.attachments.alternar.path'),'imagen.jpg')
 assert.equal(cloud.d.querySelector('.pageInk canvas'),liveCanvas)
 cloud.run("setQuestion('alternar',{hash:'c'.repeat(64),path:'alternar.png'})")
 cloud.w.fetch=previousFetch
 assert.equal(cloud.d.querySelector('.pageInk img').getAttribute('src'),file)
 const png=await cloud.run('currentPaper.snapshot(true)')
 assert(png.startsWith('data:image/png;base64,'))
 assert.equal(cloud.run('storageScope'),'eda-'+'b'.repeat(64)+'-')
 console.log('Interfaz web · sin material del titular, imagen propia y PNG OK')
 await cloud.run('webTutor()')
 assert.match(cloud.$('planInfo').textContent,/modo manual/)
 assert(!cloud.$('planLink'))
 cloud.$('toolsBox').close()
 let shared
 cloud.w.navigator.canShare=p=>p.files[0].type==='image/png'
 cloud.w.navigator.share=async p=>{shared=p}
 await cloud.run("chatBridge(0,'Dame una pista')")
 assert(cloud.$('shareTutor'),cloud.$('outcome')?.textContent)
 cloud.$('shareTutor').click()
 assert.match(shared.text,/Dame una pista/)
 assert(shared.files[0].size>100)
 cloud.$('toolsBox').close()
 let tutor={available:true,linked:false},posted,wait=false
 cloud.w.fetch=async (url,opt)=>{
  if(url==='/api/session')return Response.json({tutor})
  if(url!=='/api/chatgpt')return previousFetch(url,opt)
  const data=JSON.parse(opt.body)
  if(data.action==='unlink'){tutor={available:true,linked:false};return Response.json({ok:true})}
  if(data.action==='cancel')return Response.json({ok:true})
  posted=data
  if(wait)return new Promise((ok,fail)=>opt.signal.addEventListener('abort',()=>fail(Error('cancelled'))))
  return Response.json({answer:'Revisa el frente. [REINTENTAR]'})
 }
 await cloud.run('webTutor()')
 assert.equal(cloud.$('planLink').textContent,'Continuar con ChatGPT')
 tutor={available:true,linked:true,link:'opaque',label:'Estudiante',expires:Date.now()+600000}
 await cloud.run('webTutor()')
 assert.equal(cloud.$('planLink').textContent,'Cambiar cuenta de ChatGPT')
 cloud.$('toolsBox').close()
 // El servidor de prueba se comparte con el caso anterior del tutor local.
 cloud.run('delete state.pending[0]')
 await cloud.run("ask(0,'Corrige el PNG',"+JSON.stringify(png)+")")
 assert(posted,cloud.run('JSON.stringify({working,active,planTutor,reason:state.feedback[0]})'))
 assert.equal(posted.image,png);assert.equal(posted.link,'opaque')
 assert(cloud.run('state.history[0].at(-1).retry'))
 assert.equal(cloud.run('state.history[0].at(-1).a'),'Revisa el frente.')
 cloud.run("transport('autotalk',true)")
 cloud.w.SpeechSynthesisUtterance=w.SpeechSynthesisUtterance
 cloud.w.speechSynthesis=w.speechSynthesis
 const silentBefore=spokenTurns.length
 await cloud.run("ask(0,'Explícame el frente',null,'¿Qué hago con el primero?')")
 assert.equal(spokenTurns.length,silentBefore)
 assert.equal(cloud.run('reading'),null)
 assert.equal(cloud.run('state.history[0].at(-1).q'),'¿Qué hago con el primero?')
 const count=cloud.run('state.history[0].length')
 wait=true
 const inFlight=cloud.run("ask(0,'Dame una pista')")
 await now();cloud.$('cancelTutor').click();await inFlight
 assert.equal(cloud.run('state.history[0].length'),count)
 assert.match(cloud.$('response').textContent,/cancelada/)
 await cloud.run('webTutor()')
 await cloud.$('planOff').onclick()
 assert.equal(cloud.$('planLink').textContent,'Continuar con ChatGPT')
 assert.equal(cloud.run('state.history[0].length'),count)
 cloud.$('toolsBox').close()
 cloud.w.fetch=previousFetch
 console.log('Tutor web simulado · compartir, vincular, cambiar, corregir, cancelar y desvincular sin perder el historial OK')
 let pcPaused=false,pcTask,pcDone=false
 cloud.w.fetch=async (url,opt)=>{
  if(url==='/api/files')return Response.json({files:[{path:'EDa/Día 3.mp4',hash:'a'.repeat(64)},{path:'ArCo/Día 3.mp4',hash:'b'.repeat(64)}]})
  if(url==='/api/session')return Response.json({pcTutor:{online:!pcPaused,paused:pcPaused}})
  if(url==='/api/tutor-pc'){pcPaused=JSON.parse(opt.body).paused;return Response.json({online:!pcPaused,paused:pcPaused})}
  if(url==='/api/submit'){pcTask=JSON.parse(opt.body);return Response.json({accepted:true})}
  if(url.startsWith('/api/result?id='))return Response.json(pcDone?{status:'done',answer:'Material de apoyo EDa · Clase 3 · 00:35:00 | Plantilla Java ESI · pág. 7\nEl primero en entrar sale primero. [AVANZAR]'}:{status:'running'})
  return previousFetch(url,opt)
 }
 await cloud.run('webTutor()')
 assert.match(cloud.$('planInfo').textContent,/Tutor del PC · Conectado/)
 cloud.$('togglePC').click();await now()
 assert(pcPaused);assert.match(cloud.$('planInfo').textContent,/En pausa/)
 cloud.$('togglePC').click();await now()
 assert(!pcPaused)
 cloud.$('toolsBox').close()
 cloud.run("state.notes='La pila tiene cima';state.classNotes={['a'.repeat(64)]:'[23:12] Frente de la cola',['b'.repeat(64)]:'cola ajena'}")
 await cloud.run("ask(0,'Corrige el PNG',"+JSON.stringify(png)+")")
 assert.equal(pcTask.image,png)
 assert.match(pcTask.query,/Frente de la cola/)
 assert.match(pcTask.query,/La pila tiene cima/)
 assert.doesNotMatch(pcTask.query,/cola ajena/)
 assert(pcTask.query.length<=16000)
 await now();pcDone=true;await cloud.run('pollTutor()')
 assert(cloud.run('state.history[0].at(-1).advance'))
 assert.match(cloud.$('feedback').textContent,/primero en entrar/)
 assert.equal(cloud.run('state.history[0].at(-1).a'),'El primero en entrar sale primero.')
 assert.match(cloud.$('feedback').querySelector('.tutorSources').textContent,/Clase 3 · 00:35:00/)
 assert.match(cloud.$('feedback').querySelector('.tutorSources').textContent,/Plantilla Java ESI · pág. 7/)
 assert.equal(cloud.run('state.pending[0]'),undefined)
 cloud.w.fetch=previousFetch
 console.log('Tutor del PC en interfaz web · activar, pausar, procesar PNG y mostrar respuesta en el mismo ejercicio OK')
 const originalProgress=$('count').textContent
 run('modal.close();tab=4;render()')
 assert.equal(d.querySelectorAll('.practiceRow').length,153)
 assert.equal(d.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'),'/apple-touch-icon.png')
 assert.equal(run('new Set(practiceIds.flatMap(i=>sheets[i])).size'),173)
 assert(run("filteredPractice().every((id,n,a)=>{if(!n)return true;const x=practiceMeta.get(id),y=practiceMeta.get(a[n-1]);return x.year<y.year||(x.year===y.year&&x.period>=y.period)})"))
 $('practiceSearch').value='modelo ram'
 $('practiceSearch').dispatchEvent(new w.Event('input'))
 assert.equal(d.querySelectorAll('.practiceRow').length,6)
 for(const [key,value] of [['practiceTime','15'],['practiceYear','2025'],['practiceDifficulty','Media']]){
  $(key).value=value;$(key).dispatchEvent(new w.Event('change'))
 }
 assert.equal(d.querySelectorAll('.practiceRow').length,1)
 assert.equal(d.querySelector('.practiceRow').dataset.task,'53')
 $('resetPractice').click()
 assert.equal(d.querySelectorAll('.practiceRow').length,153)
 d.querySelector('.brand').click()
 assert($('homeBank')&&$('homeStart'))
 $('homeBank').click()
 run('mediaBox()')
 assert($('firePane').hidden&&!$('songsPane').hidden)
 $('fireTab').click()
 assert(!$('firePane').hidden&&$('songsPane').hidden)
 $('toolsBox').close()
 for(const tag of run('practiceTags')){
  d.querySelector('[data-topic="'+tag+'"]').click()
  assert(d.querySelectorAll('.practiceRow').length>0,tag)
  for(const button of d.querySelectorAll('.practiceRow'))assert(run('tasks['+button.dataset.task+'][7]').includes(tag))
 }
 for(const i of run('practiceIds')){
  run('launchTask('+i+')')
  assert($('anotherExercise')&&$('getSolution')&&$('finishTask'))
  for(const key of run('sheets['+i+']')){
   const j=run('sheets['+i+'].indexOf("'+key+'")')
   if(j)d.querySelector('[data-sheet="'+j+'"]').click()
   assert(pics[d.querySelector('.pageInk img').getAttribute('src')],key)
  }
  assert(run('similarIds('+i+').every(id=>id!=='+i+'&&id>=32)'))
 }
 run('launchTask(0);startExercise(0)')
 $('anotherExercise').click()
 assert(d.querySelector('#toolsBox [data-switch]'))
 d.querySelector('#toolsBox [data-switch]').click()
 assert.equal(run('state.sessionTime.since'),0)
 assert(run('active>=32'))
 run('recordExercise(0);launchTask(32)')
 $('attempt').value='Mi intento de práctica'
 $('attempt').dispatchEvent(new w.Event('input'))
 d.querySelector('#modal [data-done]').click()
 assert.equal($('count').textContent,originalProgress)
 assert(run("validEntry('answers.32',state.answers[32])"))
 await run('syncNow()');await b.run('syncNow()')
 assert.equal(b.run('state.answers[32]'),'Mi intento de práctica')
 assert(b.run('state.done[32]'))
 run('markDifficult(1,1)')
 assert.equal(run('reviews().length'),2)
 assert(run('reviews().every((p,n)=>p.day===1+n&&practiceMeta.get(p.id).ram&&p.id!==53&&p.id!==75&&ids(p.day).includes(p.id))'))
 assert(run("validEntry('reinforce.53',state.reinforce[53])"))
 run("state.answers[184]='Prueba larga';save();commitInk('ink.184-xn184a',[{w:4,p:[1,2,3]}])")
 await run('syncNow()');await b.run('syncNow()')
 assert.equal(b.run('JSON.stringify(reviews())'),run('JSON.stringify(reviews())'))
 assert.equal(b.run('state.answers[184]'),'Prueba larga')
 assert(b.run("validEntry('ink.184-xn184a',inkBank['ink.184-xn184a'])"))
 run("launchTask(53)")
 assert.equal(d.querySelector('[data-reinforce]').getAttribute('aria-pressed'),'true')
 d.querySelector('[data-reinforce]').click()
 $('removeReview').click()
 assert.equal(run('reviews().length'),0)
 assert(run('state.done[32]'))
 await run('syncNow()');await b.run('syncNow()')
 assert.equal(b.run('reviews().length'),0)
 run('markDifficult(1,3)')
 assert.equal(run('reviews().length'),1)
 assert.equal(run('reviews()[0].day'),3)
 run('markDifficult(1,3);markDifficult(1,4)')
 assert.equal(run('reviews().length'),0)
 run('markDifficult(1,4)')
 assert(run('(()=>{const prev=state.daysDone;try{state.daysDone={1:20261218,2:20261219,3:20261219};return streakInfo(20261219).n===2&&streakInfo(20261220).n===2&&streakInfo(20261221).n===0&&streakInfo(20261222).best===2}finally{state.daysDone=prev}})()'))
 console.log('Inicio, filtros combinados, racha, refuerzo RAM y trazos de ejercicio 184 en dos dispositivos OK')
 const realFetch=cloud.w.fetch
 cloud.w.fetch=async (url,opt)=>url==='/api/original?name=xprior.png'?Response.json({original:'a'.repeat(64)}):realFetch(url,opt)
 cloud.run('launchTask(32)')
 await now()
 assert.equal(cloud.d.querySelector('.pageInk img').getAttribute('src'),'/api/file/'+'a'.repeat(64)+'/xprior.png')
 assert.equal(cloud.run('state.attachments.xprior.path'),'xprior.png')
 cloud.w.fetch=realFetch
 console.log('Banco · 153 ejercicios, 8 filtros, similares, temporizador, imagen automática y progreso independiente en dos dispositivos OK')
}
console.log('24 actividades y todas las hojas, enlaces y esquemas OK')
}finally{for(const t of all)t.dom.window.close()}

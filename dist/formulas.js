// Las respuestas se conservan como texto. El HTML de las fórmulas se genera
// en el dispositivo y nunca se envían los ejercicios a un conversor externo.
const tutorMath=(()=>{
 const cache=new Map()
 const tokens=/^\s*\x60{3}[^\n]*\n[\s\S]*?(?:^[ \t]*\x60{3}[ \t]*$|(?![\s\S]))|\x60[^\x60\n]+\x60|\\{1,2}\[([\s\S]*?)\\{1,2}\]|\\{1,2}\(([\s\S]*?)\\{1,2}\)|\$\$([\s\S]*?)\$\$|(?<![\\$])\$(?![\s$])([^\n$]*?[^\s$])\$(?![\d$])/gm
 const words={'−':' menos ','+':' más ','=':' igual a ','⋅':' por ','×':' por ','÷':' entre ','✓':' correcto ','≤':' menor o igual que ','≥':' mayor o igual que ','≠':' distinto de ','→':' pasa a ','∑':' sumatorio ','∞':' infinito '}
 function read(node){
  const child=[...node.children].map(read)
  if(node.localName==='mfrac')return ' ('+child[0]+') entre ('+child[1]+') '
  if(node.localName==='msup')return child[0]+' elevado a '+child[1]
  if(node.localName==='msub')return child[0]+' subíndice '+child[1]
  if(node.localName==='msqrt')return ' raíz de '+child.join('')
  if(node.localName==='mspace')return ' '
  return child.length?child.join(''):words[node.textContent]??node.textContent
 }
 function render(source,block){
  const tex=source.trim().replace(/\\\\(?=[A-Za-z]+)/g,'\\').replace(/(\d),(?=\d)/g,'$1{,}')
  const key=(block?'D':'I')+tex
  if(cache.has(key))return cache.get(key)
  let result
  try{
   if(!tex||tex.length>3200)throw Error()
   const temp=document.createElement('template')
   temp.innerHTML=window.katex.renderToString(tex,{
    output:'mathml',displayMode:block,throwOnError:true,trust:false,
    strict:'warn',maxExpand:250,maxSize:8
   })
   const math=temp.content.querySelector('math')
   math.querySelectorAll('annotation').forEach(el=>el.remove())
   const speech=read(math)
   // Cada igualdad puede bajar de línea sin partir una fracción o un exponente.
   const row=math.querySelector('semantics > mrow')
   const parts=[]
   if(block&&row){
    let group=[]
    for(const n of row.children){
     if(n.localName==='mo'&&n.textContent==='='&&group.length){
      parts.push(group);group=[]
     }
     group.push(n.outerHTML)
    }
    parts.push(group)
   }
   const markup=parts.length>1?parts.map(nodes=>'<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow>'+nodes.join('')+'</mrow></math>').join(''):math.outerHTML
   result={html:markup,speech}
  }catch{
   // Un comando desconocido no estropea el resto de la respuesta.
   result={html:'<code class="mathSource">'+h(source.trim())+'</code>',speech:source.trim()}
  }
  if(cache.size>=100)cache.delete(cache.keys().next().value)
  cache.set(key,result)
  return result
 }
 function parse(raw,voice=false){
  const fragments=[]
  const text=String(raw).replace(/\r\n?/g,'\n').replace(/\0/g,'').replace(tokens,(match,display,inline,dollars,single)=>{
   const source=display??inline??dollars??single
   if(source===undefined)return match
   const block=display!==undefined||dollars!==undefined
   const result=render(source,block)
   if(voice)return ' '+result.speech+(block?'. ':' ')
   const marker='\0'+fragments.length+'\0'
   fragments.push('<span class="'+(block?'mathBlock':'mathInline')+'">'+result.html+'</span>')
   return block?'\n'+marker+'\n':marker
  })
  return {text,restore:html=>html.replace(/\0(\d+)\0/g,(_,idx)=>fragments[idx])}
 }
 return {parse}
})()

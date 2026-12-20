import fs from 'node:fs'
import {createHash} from 'node:crypto'
const pages={},assets={},read=p=>fs.readFileSync(p,'utf8')
for(const f of fs.readdirSync('dist')){
 const ext=f.split('.').pop(),type={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml'}[ext]
 if(type)pages['/'+f]=[type,read('dist/'+f)]
}
pages['/brasa.b64']=['text/plain',fs.readFileSync('dist/brasa.mp4','base64')]
for(const f of fs.readdirSync('dist/material')){
 const type={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg'}[f.split('.').pop()]
 if(type)assets[f]=[createHash('sha256').update(fs.readFileSync('dist/material/'+f)).digest('hex'),type]
}
fs.mkdirSync('dist/server',{recursive:true})
const titles=JSON.parse(read('dist/data.js').split('const tasks=')[1].split('const colors')[0]).map(x=>x?.[4])
fs.writeFileSync('dist/server/index.js','const studyTitles='+JSON.stringify(titles)+',pages='+JSON.stringify(pages)+',assets='+JSON.stringify(assets)+';\n'+read('worker/library.mjs')+'\n'+read('worker/imagenes.mjs').replace('export ','')+'\n'+read('worker/coach.mjs')+'\n'+read('worker/index.mjs'))
console.log(Object.keys(pages).length,'resources',Object.keys(assets).length,'documents')

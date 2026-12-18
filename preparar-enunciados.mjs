import fs from 'node:fs'
import vm from 'node:vm'
import {fileURLToPath} from 'node:url'
const dir=new URL('./dist/',import.meta.url)
const {originals,sheets}=vm.runInNewContext(fs.readFileSync(new URL('originales.js',dir),'utf8')+'\n;({originals,sheets})')
const images={}
for(const key of new Set(sheets.slice(0,26).flat())){
 const name=originals[key].img
 if(!/^[a-z0-9_-]+\.png$/i.test(name))throw Error('Nombre no válido')
 images[key]=fs.readFileSync(new URL('material/'+name,dir),'base64')
}
const output=new URL('../EDa-enunciados.json',import.meta.url)
fs.writeFileSync(output,JSON.stringify({format:'EDa-enunciados-v1',images}))
console.log(Object.keys(images).length,'recortes privados en',fileURLToPath(output))

import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {driveRequest} from '../cloud/drive.mjs'
const env={GOOGLE_CLIENT_ID:'ensayo',GOOGLE_CLIENT_SECRET:'prueba'}
const kv=new Map([['account',{id:'a'.repeat(64),sessions:{session:Date.now()+60000}}]])
kv.put=kv.set
const base='https://test.invalid'
const send=(path,body,headers={})=>driveRequest(new Request(base+path,{method:body?'POST':'GET',headers,body:body?Buffer.isBuffer(body)?body:JSON.stringify(body):undefined}),env,kv,'session')
const call=async body=>(await send('/api/drive',body)).json()
const original=globalThis.fetch
try{
 let file,parts=0
 globalThis.fetch=async (url,options)=>{
  const u=new URL(url)
  if(u.hostname==='oauth2.googleapis.com')return Response.json({scope:'https://www.googleapis.com/auth/drive.file',access_token:'access',refresh_token:'refresh',expires_in:3600})
  assert.equal(u.hostname,'www.googleapis.com')
  assert.equal(options.headers.Authorization,'Bearer access')
  if(options.method==='PUT'){
   const data=await new Response(options.body).arrayBuffer()
   if(!parts++){
    assert.equal(options.headers['Content-Range'],'bytes 0-262143/262148')
    assert.equal(data.byteLength,262144)
    return new Response(null,{status:308,headers:{Range:'bytes=0-262143'}})
   }
   assert.equal(data.byteLength,4)
   assert.equal(options.headers['Content-Range'],'bytes 262144-262147/262148')
   return Response.json(file)
  }
  if(u.pathname.startsWith('/upload/')){
   file={...JSON.parse(options.body),id:'video1',modifiedTime:new Date().toISOString(),size:'262148'}
   assert.equal(file.appProperties.subject,'Árboles')
   return new Response(null,{headers:{Location:'https://www.googleapis.com/upload/test'}})
  }
  if(options.method==='POST')return Response.json({id:'folder'})
  if(u.searchParams.get('alt')==='media'){
   assert.equal(options.headers.Range,'bytes=0-3')
   return new Response('test',{status:206,headers:{'Content-Range':'bytes 0-3/262148'}})
  }
  return Response.json({files:file?[file]:[]})
 }
 const cancelled=new URL((await call({action:'connect'})).url)
 const deniedPath='/oauth/google?error=access_denied&state='+cancelled.searchParams.get('state')
 const denied=await send(deniedPath)
 assert.equal(denied.status,303)
 assert.equal(denied.headers.get('Location'),base+'/?google=driveDenied')
 assert.equal(kv.has('google'),false)
 assert.equal((await send(deniedPath)).status,403)
 const link=new URL((await call({action:'connect'})).url)
 assert.equal(link.searchParams.get('scope'),'https://www.googleapis.com/auth/drive.file')
 assert.equal((await send('/oauth/google?state=falso')).status,403)
 assert.equal((await send('/oauth/google?code=test&state='+link.searchParams.get('state'))).status,303)
 assert.equal((await send('/api/drive',{action:'upload',name:'../privado',subject:'EDA',size:10})).status,400)
 assert.equal((await send('/api/drive',{action:'upload',link:'otro'})).status,409)
 const {id}=await call({action:'upload',name:'Clase.mp4',subject:'Árboles',size:262148})
 const chunk=async (start,size)=>(await send('/api/drive/'+id+'?start='+start,Buffer.alloc(size),{'Content-Length':String(size)})).json()
 assert.equal((await chunk(0,262144)).offset,262144)
 const {hash}=await chunk(262144,4)
 const {files}=await (await send('/api/files')).json()
 assert.equal(files[0].path,'Árboles/Clase.mp4');assert.equal(files[0].hash,hash)
 const media=await send('/api/file/'+hash+'/Clase.mp4',null,{Range:'bytes=0-3'})
 assert.equal(media.status,206);assert.equal(await media.text(),'test')
 await call({action:'disconnect'})
 assert.equal((await send('/api/file/'+hash+'/Clase.mp4')).status,409)
 console.log('Drive simulado OK · OAuth, asignatura, vídeo por bloques, lectura parcial, desvinculación')
}finally{globalThis.fetch=original}

const sent=[]
let changed=0,permitted=true
const dir={kind:'directory',async queryPermission(){return permitted?'granted':'denied'},async *entries(){
 for(const name of ['clase.mp4','apuntes.pdf','config.env','.oculto.pdf']){
  yield [name,{kind:'file',getFile:async()=>({name,size:123,lastModified:name==='clase.mp4'?changed:0})}]
 }
}}
const folders=[{subject:'EDa',handle:dir,done:{}}]
const sandbox=vm.createContext({hosted:false,navigator:{},$:()=>null,folders,storeFile:async(file,subject,status,link)=>sent.push([file.name,subject,link])})
vm.runInContext(fs.readFileSync('dist/media.js','utf8').match(/^const accepts=.*$/m)[0]+'\n'+fs.readFileSync('dist/carpetas.js','utf8')+'\nfolderStore=async()=>folders',sandbox)
const update=()=>vm.runInContext("updateFolders('drive1')",sandbox)
await update();await update()
assert.deepEqual(sent,[['clase.mp4','EDa','drive1'],['apuntes.pdf','EDa','drive1']])
changed++;await update();assert.equal(sent.length,3)
permitted=false;changed++;await update();assert.equal(sent.length,3)
console.log('Carpetas simuladas OK · altas, cambios, archivos omitidos y permiso retirado')

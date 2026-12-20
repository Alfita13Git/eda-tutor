import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {workerModules} from './worker-modules.mjs'

const issuer='https://auth.openai.com',base='https://eda.invalid',client='oaiapp_mock'
const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
const {privateKey,publicKey}=await generateKeyPair('RS256')
const jwk={...await exportJWK(publicKey),kid:'test',alg:'RS256'}
const permission='chatgpt.tokens.use.mock'
let pending,mode='ok',exchanges=0,calls=0
async function provider(req){
 if(req.url===issuer+'/.well-known/jwks.json')return Response.json({keys:[jwk]})
 if(req.url===issuer+'/api/accounts/oauth/token'){
  exchanges++
  const b=new URLSearchParams(await req.text())
  assert.equal(b.get('client_secret'),'mock-secret')
  assert.equal(b.get('client_id'),client)
  assert.equal(b.get('redirect_uri'),base+'/oauth/chatgpt')
  assert.equal(createHash('sha256').update(b.get('code_verifier')).digest('base64url'),pending.get('code_challenge'))
  const id_token=await new SignJWT({name:mode==='switch'?'Otra cuenta':'Prueba',nonce:mode==='nonce'?'bad':pending.get('nonce')})
   .setProtectedHeader({alg:'RS256',kid:'test'}).setIssuedAt().setIssuer(issuer)
   .setSubject(mode==='switch'?'other-student':'student').setAudience(mode==='aud'?'other':client).setExpirationTime('5m').sign(privateKey)
  return Response.json({access_token:'test-delegated',token_type:'Bearer',scope:mode==='denied'?'openid':pending.get('scope'),expires_in:3600,id_token})
 }
 assert.equal(req.headers.get('Authorization'),'Bearer test-delegated')
 if(req.url==='https://api.openai.com/v1/models')return Response.json({models:[{visibility:'list',slug:'test-model'}]})
 assert.equal(req.url,'https://api.openai.com/v1/responses')
 const b=await req.json()
 assert.equal(b.stream,true);assert.equal(b.store,false);assert.equal(b.model,'test-model')
 assert.deepEqual(b.input[0].content.slice(1).map(item=>item.image_url),calls===0?[image,jpeg,image]:[image])
 calls++
 if(mode==='limit')return Response.json({},{status:429})
 const delta='data: '+JSON.stringify({type:'response.output_text.delta',delta:'Revisa la pila. [REINTENTAR]'})+'\r\n\r\n'
 const end='data: '+JSON.stringify({type:'response.completed',response:{status:'completed'}})+'\n\n'
 return new Response(delta+(mode==='cut'?'':end),{headers:{'Content-Type':'text/event-stream'}})
}
const app=new Miniflare(convertV4MiniflareOptions({
 modules:await workerModules(config.main),compatibilityDate:config.compatibility_date,
 bindings:{SIWC_CLIENT_ID:client,SIWC_APPROVED:'included-only',SIWC_PLAN_SCOPE:permission,SIWC_AUTH:'client_secret_post',SIWC_CLIENT_SECRET:'mock-secret'},
 durableObjects:Object.fromEntries(config.durable_objects.bindings.map(b=>[b.name,{className:b.class_name,useSQLite:true}])),
 ratelimits:{LOGIN_LIMIT:{namespace_id:'1001',simple:{limit:100,period:60}}},outboundService:provider
}))
async function account(email,password,action){
 let cookie='',scope=''
 async function call(path,body,status=200){
  const payload=body?JSON.stringify(body):undefined
  const headers={cookie,'X-EDA-Account':scope,'X-EDA':'1',Origin:base,'Content-Type':'application/json'}
  if(payload)headers['Content-Length']=String(Buffer.byteLength(payload))
  const r=await app.dispatchFetch(base+path,{method:payload?'POST':'GET',headers,body:payload,redirect:'manual'})
  if(r.headers.has('Set-Cookie'))cookie=r.headers.get('Set-Cookie').split(';')[0]
  const text=await r.text()
  assert.equal(r.status,status,path+' '+text.slice(0,100))
  assert.doesNotMatch(text,/test-delegated|mock-secret|id_token|code_verifier/)
  return status===303?r.headers.get('Location'):JSON.parse(text)
 }
 await call('/api/session',{action,email,password,name:'Estudiante'})
 scope=cookie.split('=')[1].split('.')[0]
 return call
}
const image='data:image/png;base64,iVBORw0KGgoAAA=='
const jpeg='data:image/jpeg;base64,/9j/2Q=='
try{
 const password=crypto.randomUUID()
 const a=await account('a@example.invalid',password,'register'),ipad=await account('a@example.invalid',password,'login'),b=await account('b@example.invalid',password,'register')
 const api='/api/chatgpt'
 async function start(){
  const url=new URL((await a(api,{action:'link'})).url)
  assert.equal(url.origin,issuer)
  pending=url.searchParams
  assert.equal(pending.get('code_challenge_method'),'S256')
  assert.equal(pending.get('client_id'),client)
  return '/oauth/chatgpt?code=mock&state='+pending.get('state')
 }
 const first=await start()
 assert.equal(await ipad(first,null,303),'/?tutor=invalid')
 assert.equal(await a(first+'X',null,303),'/?tutor=invalid')
 assert.equal(await a(first+'&error=access_denied',null,303),'/?tutor=cancelled')
 assert.equal(await a(first,null,303),'/?tutor=invalid')
 assert.equal(exchanges,0)
 for(mode of ['nonce','aud','denied','ok']){
  const path=await start()
  assert.equal(await a(path,null,303),'/?tutor='+({ok:'linked',denied:'permission'}[mode]||'invalid'))
  assert.equal(await a(path,null,303),'/?tutor=invalid')
 }
 const t=(await ipad('/api/session')).tutor
 assert(t.linked);assert.equal(t.label,'Prueba')
 assert.equal((await b('/api/session')).tutor.linked,false)
 const query=()=>({action:'ask',link:t.link,id:crypto.randomUUID(),image,query:'Corrige mi hoja.'})
 const firstAsk={...query(),image:[image,jpeg,image]}
 await b(api,firstAsk,409)
 await ipad(api,{...query(),image:'https://example.invalid'},400)
 await ipad(api,{...query(),image:[image,'https://example.invalid']},400)
 assert.equal(calls,0)
 assert.equal((await ipad(api,firstAsk)).answer,'Revisa la pila. [REINTENTAR]')
 await a(api,firstAsk,409)
 mode='cut';await a(api,query(),502)
 mode='limit';await a(api,query(),429)
 assert.equal(calls,3)
 const switchPath=await start()
 assert.equal(pending.get('prompt'),'select_account')
 assert.equal(await a(switchPath+'&error=access_denied',null,303),'/?tutor=cancelled')
 assert.equal((await ipad('/api/session')).tutor.link,t.link)
 mode='switch'
 assert.equal(await a(await start(),null,303),'/?tutor=linked')
 const changed=(await ipad('/api/session')).tutor
 assert.equal(changed.label,'Otra cuenta')
 assert.notEqual(changed.link,t.link)
 await ipad(api,query(),409)
 await ipad(api,{...query(),link:changed.link})
 assert.equal(calls,4)
 await a(api,{action:'unlink'})
 assert.equal((await ipad('/api/session')).tutor.linked,false)
 await ipad(api,query(),409)
 console.log('ChatGPT simulado · PKCE, sesión, consentimiento, identidad, iPad, PNG, corte, límite, aislamiento y desvinculación OK')
}finally{await app.dispose()}

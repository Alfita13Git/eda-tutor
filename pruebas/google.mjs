import assert from 'node:assert/strict'
import {workerModules} from './worker-modules.mjs'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Miniflare, Response, convertV4MiniflareOptions} from 'miniflare'

const base = 'https://eda.invalid'
const callbackPath = '/oauth/google'
const tokenUrl = 'https://oauth2.googleapis.com/token'
const userInfoUrl = 'https://openidconnect.googleapis.com/v1/userinfo'
const clientId = 'local-google.apps.googleusercontent.com'
const clientSecret = 'fake-local-secret'
const sessionCookie = '__Host-eda'
const stateCookie = '__Host-eda-oauth'
const authorizationCodes = new Map()
const tokens = new Map()
let tokenRequests = 0

async function google(request) {
  if (request.url === tokenUrl) {
    tokenRequests++
    assert.equal(request.method, 'POST')
    const body = new URLSearchParams(await request.text())
    assert.equal(body.get('client_id'), clientId)
    assert.equal(body.get('client_secret'), clientSecret)
    assert.equal(body.get('redirect_uri'), base + callbackPath)
    assert.equal(body.get('grant_type'), 'authorization_code')
    const code = body.get('code')
    const exchange = authorizationCodes.get(code)
    if (!exchange) return Response.json({error: 'invalid_grant'}, {status: 400})
    authorizationCodes.delete(code)
    const verifier = body.get('code_verifier')
    assert.match(verifier ?? '', /^[A-Za-z0-9._~-]{43,128}$/)
    assert.equal(createHash('sha256').update(verifier).digest('base64url'), exchange.challenge)
    const accessToken = crypto.randomUUID()
    tokens.set(accessToken, exchange.claims)
    return Response.json({access_token: accessToken, token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile'})
  }
  assert.equal(request.url, userInfoUrl, 'Las pruebas nunca hacen tráfico externo')
  assert.equal(request.method, 'GET')
  const accessToken = request.headers.get('authorization')?.replace(/^Bearer /, '')
  assert.ok(tokens.has(accessToken), 'userinfo debe usar el token devuelto por Google')
  const claims = tokens.get(accessToken)
  tokens.delete(accessToken)
  return Response.json(claims)
}

const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
const app = new Miniflare(convertV4MiniflareOptions({
  modules: await workerModules(config.main),
  compatibilityDate: config.compatibility_date,
  kvNamespaces: ['PRIVATE_SHEETS'],
  bindings: {GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret,
    EDA_PC:createHash('sha256').update('eda-v1:alice@example.invalid').digest('hex')+':'+createHash('sha256').update('c'.repeat(64)).digest('hex')},
  durableObjects: Object.fromEntries(config.durable_objects.bindings.map(binding => [
    binding.name,
    {className: binding.class_name, useSQLite: true}
  ])),
  ratelimits: {LOGIN_LIMIT: {namespace_id: '1001', simple: {limit: 100, period: 60}}},
  outboundService: google
}))

function browser() {
  const cookies = new Map()
  let scope
  async function request(path, {body, excludeScope = false, excludeCookies = false, status = 200, origin = base} = {}) {
    const headers = {}
    if (!excludeCookies) headers.cookie = Array.from(cookies).map(([key, value]) => key + '=' + value).join('; ')
    if (scope && !excludeScope) headers['X-EDA-Account'] = scope
    let payload
    if (body) {
      payload = JSON.stringify(body)
      Object.assign(headers, {
        'X-EDA': '1',
        'Content-Type': 'application/json',
        'Content-Length': String(Buffer.byteLength(payload)),
        Origin: origin
      })
    }
    const response = await app.dispatchFetch(base + path, {
      method: payload ? 'POST' : 'GET', headers, body: payload, redirect: 'manual'
    })
    for (const header of response.headers.getSetCookie()) {
      if (!header.startsWith('__Host-eda')) continue
      assert.match(header, /;\s*Path=\//i)
      assert.match(header, /;\s*Secure/i)
      assert.match(header, /;\s*HttpOnly/i)
      assert.match(header, /;\s*SameSite=Lax/i)
      const [name, value] = header.split(';', 1)[0].split('=')
      if (value) cookies.set(name, value)
      else cookies.delete(name)
    }
    const raw = await response.text()
    assert.equal(response.status, status, path.split('?')[0] + ' · ' + raw.slice(0, 170))
    return {
      data: response.headers.get('content-type')?.includes('json') && raw ? JSON.parse(raw) : raw,
      location: response.headers.get('location')
    }
  }
  async function identity() {
    const {data: html} = await request('/')
    scope = html.match(/data-account="([0-9a-f]{64})"/)?.[1]
    assert.ok(scope, 'Debe abrir la cuenta de EDa')
    return scope
  }
  return {cookies, request, identity}
}

function claims(email, subject, emailVerified = true) {
  return {email, sub: subject, name: 'Usuario local de Google', email_verified: emailVerified}
}

async function start(client, {action = 'google', remember = true} = {}) {
  const {data} = await client.request('/api/session', {body: {action, remember}})
  const url = new URL(data.url)
  assert.equal(url.origin, 'https://accounts.google.com')
  assert.equal(url.pathname, '/o/oauth2/v2/auth')
  assert.equal(url.searchParams.get('response_type'), 'code')
  assert.equal(url.searchParams.get('client_id'), clientId)
  assert.equal(url.searchParams.get('redirect_uri'), base + callbackPath)
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  assert.deepEqual(url.searchParams.get('scope').split(' ').sort(), ['email', 'openid', 'profile'])
  assert.notEqual(url.searchParams.get('access_type'), 'offline')
  assert.equal(url.searchParams.has('client_secret'), false)
  const state = url.searchParams.get('state')
  const challenge = url.searchParams.get('code_challenge')
  assert.match(state, /^login\./)
  assert.match(challenge ?? '', /^[A-Za-z0-9_-]{43}$/)
  assert.ok(client.cookies.has(stateCookie), 'La transacción queda vinculada al navegador')
  return {state, challenge}
}

function callbackUrl({state, code, error}) {
  const query = new URLSearchParams({state, ...(code ? {code} : {error})})
  return callbackPath + '?' + query
}

async function finish(client, transaction, account, marker = '') {
  const code = crypto.randomUUID()
  authorizationCodes.set(code, {challenge: transaction.challenge, claims: account})
  const url = callbackUrl({state: transaction.state, code})
  const {location} = await client.request(url, {status: 303})
  assert.equal(new URL(location, base).href, base + '/' + marker)
  assert.ok(!client.cookies.has(stateCookie), 'La cookie temporal se borra al consumir la transacción')
  return url
}

try {
  const alice = browser()
  const {data: anon} = await alice.request('/api/session')
  assert.equal(anon.googleAvailable, true)
  assert.equal(anon.signedIn, false)
  await alice.request('/api/session', {body: {action: 'google'}, origin: 'https://externo.invalid', status: 403})
  await alice.request('/api/session', {body: {action: 'google-link'}, status: 401})

  const cancelStart = await start(alice)
  const cancelled = callbackUrl({state: cancelStart.state, error: 'access_denied'})
  await browser().request(cancelled, {status: 403})
  await alice.request(callbackUrl({state: 'login.incorrecto', error: 'access_denied'}), {status: 403})
  assert.equal(new URL((await alice.request(cancelled, {status: 303})).location, base).href, base + '/?google=cancelled')
  await alice.request(cancelled, {status: 403})
  assert.equal(tokenRequests, 0)
  assert.equal(alice.cookies.has(sessionCookie), false)

  await finish(alice, await start(alice), claims('alice@example.invalid', '1001', false), '?google=failed')
  assert.equal(alice.cookies.has(sessionCookie), false)
  await finish(alice, await start(alice), claims('alice@example.invalid', ''), '?google=failed')
  assert.equal(alice.cookies.has(sessionCookie), false)

  const aliceClaims = claims('alice@example.invalid', '1001')
  const completed = await finish(alice, await start(alice), aliceClaims)
  const aliceScope = await alice.identity()
  const {data: googleSession} = await alice.request('/api/session')
  assert.equal(googleSession.email, aliceClaims.email)
  assert.equal(googleSession.googleLinked, true)
  assert.equal(googleSession.hasPassword, false)
  assert.equal(googleSession.drive, false)
  await alice.request(completed, {status: 403})
  await browser().request('/api/session', {
    body: {action: 'register', name: 'Otra persona', email: aliceClaims.email, password: crypto.randomUUID()}, status: 409
  })

  const returning = browser()
  await finish(returning, await start(returning), {...aliceClaims, email: 'alias@example.invalid'})
  assert.equal(await returning.identity(), aliceScope, 'Google sub identifica la misma cuenta aunque cambie su correo')
  const differentSubject = browser()
  await finish(differentSubject, await start(differentSubject), claims(aliceClaims.email, '1002'), '?google=conflict')
  assert.equal(differentSubject.cookies.has(sessionCookie), false)

  const bob = browser()
  const bobEmail = 'bob@example.invalid'
  const password = crypto.randomUUID()
  await bob.request('/api/session', {body: {action: 'register', name: 'Bob', email: bobEmail, password}})
  const bobScope = await bob.identity()
  async function relay(body,status=200,headers={}){
    const text=JSON.stringify(body)
    const r=await app.dispatchFetch(base+'/api/pc-relay',{method:'POST',headers:{Authorization:'Bearer '+'c'.repeat(64),'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(text)),...headers},body:text})
    assert.equal(r.status,status)
    return r.json()
  }
  const paper='data:image/png;base64,'+readFileSync('dist/material/alternar.png').toString('base64')
  const job={key:crypto.randomUUID(),id:32,query:'Revisa mi traza.',image:paper,action:'Corregir',extra:'ignore'}
  await relay({action:'next'},403,{Authorization:'Bearer '+'b'.repeat(64)})
  await relay({action:'next'},403,{Origin:base})
  await alice.request('/api/submit',{body:job,status:503})
  await alice.request('/api/claim',{body:{},status:404})
  assert.equal((await relay({action:'next'})).status,'idle')
  assert.equal((await returning.request('/api/sync')).data.online,true)
  assert.equal((await bob.request('/api/sync')).data.online,false)
  await bob.request('/api/submit',{body:job,status:404})
  await alice.request('/api/submit',{body:{...job,image:'file://secret'},status:400})
  const jpeg='data:image/jpeg;base64,/9j/2Q=='
  for(const image of [[],[paper],[paper,'https://example.invalid'],Array(8).fill(jpeg),Array(7).fill('data:image/jpeg;base64,/9j/'+'A'.repeat(175000))]){
   await alice.request('/api/submit',{body:{...job,image},status:400})
  }
  job.image=[jpeg,paper,jpeg]
  await alice.request('/api/submit',{body:{...job,id:31},status:400})
  await alice.request('/api/submit',{body:job})
  await alice.request('/api/submit',{body:job})
  const claimed=await relay({action:'next'})
  assert.equal(claimed.id,job.key)
  assert.deepEqual(claimed.request.image,job.image)
  assert.equal(claimed.request.extra,undefined)
  assert.equal((await relay({action:'next'})).status,'idle')
  const result='/api/result?id='+job.key
  await bob.request(result,{status:404})
  assert.equal((await returning.request(result)).data.status,'running')
  assert.equal((await relay({action:'answer',id:job.key,answer:'Mira la cabeza de la cola.'})).status,'saved')
  assert.equal((await returning.request(result)).data.answer,'Mira la cabeza de la cola.')
  assert.equal((await relay({action:'answer',id:job.key,answer:'Otra vez'})).status,'discarded')
  for(const action of ['Pista','Explicar']){
    const key=crypto.randomUUID()
    await returning.request('/api/submit',{body:{...job,key,action}})
    assert.equal((await relay({action:'next'})).request.action,action)
    await alice.request('/api/cancel',{body:{id:key}})
    assert.equal((await relay({action:'busy',id:key})).status,'cancelled')
    assert.equal((await relay({action:'answer',id:key,answer:'Tarde'})).status,'discarded')
  }
  await alice.request('/api/tutor-pc',{body:{paused:true}})
  assert.equal((await relay({action:'next'})).status,'paused')
  assert.equal((await returning.request('/api/sync')).data.online,false)
  await returning.request('/api/tutor-pc',{body:{paused:false}})
  assert.equal((await relay({action:'next'})).status,'idle')
  assert.equal((await relay({action:'stop'})).status,'stopped')
  console.log('Tutor PC · solo cuenta verificada, dos dispositivos, entrega única, PNG, pistas, cancelación, pausa y aislamiento OK')
  const sheetsKV=await app.getKVNamespace('PRIVATE_SHEETS')
  const crop=readFileSync('dist/material/alternar.png')
  const cropHash=createHash('sha256').update(crop).digest('hex')
  const cropPath='/api/file/'+cropHash+'/alternar.png'
  const privateIndex='/api/original?name=alternar.png'
  await sheetsKV.put('v1/'+bobScope+'/index',JSON.stringify([cropHash]))
  await sheetsKV.put('v1/'+bobScope+'/'+cropHash,crop)
  assert.equal((await bob.request(privateIndex)).data.original,null)
  await bob.request(cropPath,{status:404})
  assert.equal((await alice.request(privateIndex)).data.original,null)
  await alice.request(cropPath,{status:404})
  await browser().request(cropPath,{status:401})
  const {data: bobSession} = await bob.request('/api/session')
  assert.equal(bobSession.hasPassword, true)
  assert.equal(bobSession.googleLinked, false)
  await bob.request('/api/sync', {
    body: {writer: crypto.randomUUID(), items: [{key: 'notes', rev: 0, value: '"Mi progreso"'}], device: 'PC'}
  })
  const guestBob = browser()
  const bobClaims = claims(bobEmail, '1003')
  await finish(guestBob, await start(guestBob), bobClaims, '?google=existing')
  assert.equal(guestBob.cookies.has(sessionCookie), false)
  await bob.request('/api/session', {body: {action: 'google-link'}, excludeScope: true, status: 401})
  await finish(bob, await start(bob, {action: 'google-link'}), claims('otra@example.invalid', '1004'), '?google=mismatch')
  await finish(bob, await start(bob, {action: 'google-link'}), claims(bobEmail, aliceClaims.sub), '?google=conflict')
  assert.equal((await bob.request('/api/session')).data.googleLinked, false)

  const oldLink = await start(bob, {action: 'google-link'})
  const oldCookie = bob.cookies.get(sessionCookie)
  await bob.request('/api/session', {body: {action: 'logout'}})
  bob.cookies.set(sessionCookie, oldCookie)
  const oldCode = crypto.randomUUID()
  authorizationCodes.set(oldCode, {challenge: oldLink.challenge, claims: bobClaims})
  const before = tokenRequests
  const refused = await bob.request(callbackUrl({state: oldLink.state, code: oldCode}), {status: 303})
  assert.equal(refused.location, '/?google=failed')
  assert.equal(tokenRequests, before, 'Una sesión que se ha cerrado no puede vincular un proveedor')
  authorizationCodes.delete(oldCode)

  await bob.request('/api/session', {body: {action: 'login', email: bobEmail, password}})
  await bob.identity()
  await finish(bob, await start(bob, {action: 'google-link'}), bobClaims, '?google=linked')
  const {data: linked} = await bob.request('/api/session')
  assert.equal(linked.googleLinked, true)
  assert.equal(linked.hasPassword, true)
  assert.equal(linked.drive, false)
  await finish(guestBob, await start(guestBob), bobClaims)
  assert.equal(await guestBob.identity(), bobScope)
  assert.equal((await guestBob.request(privateIndex)).data.original,cropHash)
  assert.ok((await guestBob.request(cropPath)).data===crop.toString('utf8'))
  await alice.request(cropPath,{status:404})
  console.log('Banco privado · solo el cuaderno autorizado con Google verificado ve el recorte')
  const {data: progress} = await guestBob.request('/api/sync')
  assert.ok(progress.rows.some(row => row.name === 'notes' && row.value === '"Mi progreso"'))
  const {data: drive} = await guestBob.request('/api/drive', {body: {action: 'connect'}})
  const driveConsent = new URL(drive.url)
  assert.equal(driveConsent.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file')
  assert.doesNotMatch(driveConsent.searchParams.get('state'), /^login\./)
  const driveCancel = callbackUrl({state: driveConsent.searchParams.get('state'), error: 'access_denied'})
  assert.equal(new URL((await guestBob.request(driveCancel, {status: 303})).location, base).href, base + '/?google=driveDenied')
  assert.equal((await guestBob.request('/api/session')).data.drive, false)

  const updatedPassword = crypto.randomUUID()
  await bob.request('/api/session', {body: {action: 'password', password, nextPassword: updatedPassword}})
  await guestBob.request('/api/sync', {status: 401})
  const afterChange = browser()
  await finish(afterChange, await start(afterChange), bobClaims)
  assert.equal(await afterChange.identity(), bobScope)
  assert.equal((await afterChange.request('/api/session')).data.hasPassword, true)
  const passwordLogin = browser()
  await passwordLogin.request('/api/session', {body: {action: 'login', email: bobEmail, password: updatedPassword}})
  assert.equal(await passwordLogin.identity(), bobScope)
  assert.equal((await passwordLogin.request('/api/session')).data.googleLinked, true)

  console.log('Google local OK · PKCE, estado y cancelación, registro, cuenta existente, vinculación y Drive separado')
} finally {
  await app.dispose()
}

import {DurableObject} from 'cloudflare:workers'
import {accountId, cookieParts, random, sessionCookie, sha, validEmail} from './identidad.mjs'

const statePattern = /^login\.[a-f0-9]{64}$/
const flowSeconds = 600
const callbackPath = '/oauth/google'
const oauthCookie = (value, age) => '__Host-eda-oauth=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age
export const googleAvailable = env => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
const object = (env, name) => env.OAUTH.get(env.OAUTH.idFromName(name))

export async function googleStart(request, env, {remember, link}) {
 const origin = new URL(request.url).origin
 const state = 'login.' + random()
 const verifier = random()
 const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
 const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
 await object(env, state).start({verifier, remember, link, expires: Date.now() + flowSeconds * 1000})
 const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth')
 auth.search = new URLSearchParams({
  client_id: env.GOOGLE_CLIENT_ID,
  redirect_uri: origin + callbackPath,
  response_type: 'code',
  scope: 'openid email profile',
  prompt: 'select_account',
  state,
  code_challenge: challenge,
  code_challenge_method: 'S256'
 })
 return Response.json({url: auth.href}, {headers: {'Set-Cookie': oauthCookie(state, flowSeconds)}})
}

async function googleProfile(code, redirect, verifier, env) {
 const token = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  redirect: 'manual',
  body: new URLSearchParams({
   client_id: env.GOOGLE_CLIENT_ID,
   client_secret: env.GOOGLE_CLIENT_SECRET,
   redirect_uri: redirect,
   grant_type: 'authorization_code',
   code,
   code_verifier: verifier
  })
 })
 if (!token.ok) return null
 const {access_token: accessToken} = await token.json()
 if (typeof accessToken !== 'string' || !accessToken) return null
 const user = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
  redirect: 'manual',
  headers: {Authorization: 'Bearer ' + accessToken}
 })
 if (!user.ok) return null
 const info = await user.json()
 const email = typeof info.email === 'string' ? info.email.trim().toLowerCase() : ''
 if (info.email_verified !== true || !validEmail(email) || typeof info.sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(info.sub)) return null
 const name = typeof info.name === 'string' ? info.name.trim().slice(0, 44) : ''
 return {sub: info.sub, email, name: name || 'Estudiante'}
}

export async function googleCallback(request, env) {
 const url = new URL(request.url)
 const state = url.searchParams.get('state')
 const browserState = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-eda-oauth=(login\.[a-f0-9]{64})(?:;|$)/)?.[1]
 const invalid = () => Response.json({error: 'La solicitud de acceso ha caducado. Vuelve a iniciarla.'}, {status: 403})
 if (!statePattern.test(state || '') || state !== browserState) return invalid()
 const flow = await object(env, state).consume()
 if (!flow || flow.expires <= Date.now()) return invalid()
 const headers = new Headers({'Set-Cookie': oauthCookie('', 0)})
 const finish = (marker = '') => {
  headers.set('Location', marker ? '/?google=' + marker : '/')
  return new Response(null, {status: 303, headers})
 }
 if (flow.link) {
  const auth = cookieParts(request)
  if (!auth || auth[1] !== flow.link.id || await sha(auth[2]) !== flow.link.sid) return finish('failed')
  const notebook = env.BOOKS.get(env.BOOKS.idFromName(flow.link.id))
  if (!await notebook.hasSession(flow.link.sid)) return finish('failed')
 }
 const code = url.searchParams.get('code')
 if (url.searchParams.has('error') || !code) return finish('cancelled')
 if (!googleAvailable(env) || code.length > 4096) return finish('failed')
 try {
  const profile = await googleProfile(code, url.origin + callbackPath, flow.verifier, env)
  if (!profile) return finish('failed')
  const result = await object(env, 'subject:' + await sha(profile.sub)).signIn(profile, flow.link, flow.remember)
  if (result.token) headers.append('Set-Cookie', sessionCookie(result.token, result.remember ? 2592000 : null))
  return finish(result.marker)
 } catch {
  return finish('failed')
 }
}

export class GoogleIdentity extends DurableObject {
 async start(flow) {
  await this.ctx.storage.setAlarm(flow.expires)
  this.ctx.storage.kv.put('flow', flow)
 }

 consume() {
  // Synchronous operations prevent two callbacks from consuming the same flow.
  const flow = this.ctx.storage.kv.get('flow')
  this.ctx.storage.kv.delete('flow')
  return flow
 }

 async alarm() {
  await this.ctx.storage.deleteAll()
 }

 async signIn(profile, link, remember) {
  const emailId = await accountId(profile.email)
  // Serialize the short local exchange so one Google subject can only own one notebook.
  return this.ctx.blockConcurrencyWhile(async () => {
   const knownId = this.ctx.storage.kv.get('notebook')
   if (link && link.id !== emailId) return {marker: 'mismatch'}
   if (link && knownId && knownId !== link.id) return {marker: 'conflict'}
   const id = knownId || emailId
   const notebook = this.env.BOOKS.get(this.env.BOOKS.idFromName(id))
   const result = await notebook.googleSession(profile, id, link?.sid, remember, Boolean(knownId))
   if (result.token || result.marker === 'linked') this.ctx.storage.kv.put('notebook', id)
   return result
  })
 }
}

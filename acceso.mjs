import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto'
import {promisify} from 'node:util'

const derive = promisify(scrypt)
const digest = value => createHash('sha256').update(value).digest('hex')
const passwordKey = (password,salt) => derive(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})
const month = 30*24*3600

export function createAccess(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash BLOB NOT NULL, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS logins (key TEXT PRIMARY KEY, expires INTEGER NOT NULL, account TEXT NOT NULL REFERENCES accounts(id));`)
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='owner'").get()){
    db.exec(`BEGIN IMMEDIATE;
      INSERT OR IGNORE INTO accounts SELECT 'principal',email,salt,hash,'Mi perfil' FROM owner;
      INSERT OR IGNORE INTO logins SELECT key,expires,'principal' FROM sessions WHERE EXISTS(SELECT 1 FROM owner);
      DROP TABLE sessions;
      DROP TABLE owner;
      COMMIT;`)
  }
  const keyOf = req => digest(req.headers.cookie?.match(/(?:^|;\s*)eda_session=([a-f0-9]{64})(?:;|$)/)?.[1]||'')
  const identify = req => db.prepare('SELECT a.* FROM accounts a JOIN logins s ON a.id=s.account WHERE s.key=? AND s.expires>?').get(keyOf(req),Date.now())
  const byEmail = address => db.prepare('SELECT * FROM accounts WHERE email=?').get(address)
  const hasOwner = () => !!db.prepare("SELECT 1 FROM accounts WHERE id='principal'").get()
  const attempts = []
  function setCookie(res,token,age) {
    res.setHeader('Set-Cookie','eda_session='+token+'; Path=/; HttpOnly; SameSite=Strict'+(age!=null?'; Max-Age='+age:'')+(res.socket.encrypted?'; Secure':''))
  }
  async function handle(req,res,body,send,local) {
    const signed=identify(req)
    if(req.method==='GET'){
      const signedIn=!!signed
      return send({app:'eda-independiente',registered:hasOwner(),signedIn,email:signed?.email,local,principal:signed?.id==='principal'})
    }
    if(req.method!=='POST'||body.length>4096)return send({},400)
    const {action,email,password,remember,name,nextPassword}=JSON.parse(body)
    if(['logout','password'].includes(action)&&(!signed||req.headers['x-eda-account']!==signed.id))return send({error:'La sesión ha cambiado.'},401)
    if(action==='logout'){
      db.prepare('DELETE FROM logins WHERE key=?').run(keyOf(req))
      setCookie(res,'',0)
      return send({ok:true})
    }
    const register=action==='register'
    const change=action==='password'
    if(!['register','login','password'].includes(action))return send({},400)
    if(change&&!signed)return send({error:'Vuelve a iniciar sesión.'},401)
    const address=String(email||'').trim().toLowerCase()
    const current=change?signed:byEmail(address)
    if(register&&current)return send({error:'El correo ya está registrado. Inicia sesión.'},409)
    const nickname=String(name||'').trim()
    if(register&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)||address.length>254||!nickname||nickname.length>44))return send({error:'Revisa el nombre y el correo.'},400)
    const strong=p=>typeof p==='string'&&p.length>=10&&p.length<=256
    if(!strong(password)||(change&&!strong(nextPassword)))return send({error:'Usa entre 10 y 256 caracteres.'},400)
    while(attempts.length&&attempts[0]<Date.now()-60000)attempts.shift()
    if(attempts.length>=8)return send({error:'Espera un minuto antes de volver a intentarlo.'},429)
    attempts.push(Date.now())
    if(!register){
      if(!current)return send({error:'Revisa el correo y la contraseña.'},401)
      const computed=await passwordKey(password,current.salt)
      if(!timingSafeEqual(computed,current.hash)||(!change&&current.email!==address))
        return send({error:'Revisa el correo y la contraseña.'},401)
    }
    const salt=randomBytes(16).toString('hex')
    const hash=register||change?await passwordKey(change?nextPassword:password,salt):null
    let account=current?.id
    const token=randomBytes(32).toString('hex')
    db.exec('BEGIN IMMEDIATE')
    try{
      if(register){
        if(byEmail(address)){db.exec('ROLLBACK');return send({error:'Cuenta ya registrada.'},409)}
        account=local&&!hasOwner()?'principal':randomBytes(16).toString('hex')
        db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(account,address,salt,hash,nickname)
        if(account==='principal')db.prepare("INSERT OR IGNORE INTO study_records(name,value,rev,writer) VALUES('profile',?,(SELECT COALESCE(MAX(rev),0)+1 FROM study_records),'registro')").run(JSON.stringify({name:nickname,created:Date.now()}))
      }else if(byEmail(current.email)?.salt!==current.salt){
        db.exec('ROLLBACK')
        return send({error:'Vuelve a iniciar sesión.'},401)
      }
      if(change){
        db.prepare('UPDATE accounts SET salt=?,hash=? WHERE id=?').run(salt,hash,account)
        db.prepare('DELETE FROM logins WHERE account=?').run(account)
      }
      db.prepare('DELETE FROM logins WHERE expires<=? OR key=?').run(Date.now(),keyOf(req))
      db.prepare('INSERT INTO logins VALUES(?,?,?)').run(digest(token),Date.now()+(remember?month:86400)*1000,account)
      db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
    attempts.length=0
    setCookie(res,token,remember?month:null)
    send({ok:true})
  }
  return {identify,handle}
}

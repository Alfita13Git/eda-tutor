const form=document.querySelector('form')
const el=id=>document.getElementById(id)
let registering=false
function selectMode(register){
 registering=register
 el('login').setAttribute('aria-pressed',!register)
 el('register').setAttribute('aria-pressed',register)
 document.querySelector('h2').textContent=register?'Crea tu cuenta':'Inicia sesión'
 el('subtitle').textContent=register?'Elige una contraseña de al menos 10 caracteres.':'Continúa donde lo dejaste.'
 el('nickname').hidden=!register
 form.elements.name.required=register
 form.elements.password.autocomplete=register?'new-password':'current-password'
 form.querySelector('.submit').textContent=register?'Crear cuenta':'Entrar'
 el('error').textContent=''
 form.hidden=false
}
el('show').onclick=()=>{
 const input=form.elements.password
 input.type=input.type==='password'?'text':'password'
 el('show').textContent=input.type==='password'?'Ver':'Ocultar'
}
el('login').onclick=()=>selectMode(false)
el('register').onclick=()=>selectMode(true)
async function session(data){
 const response=await fetch('/api/session',data?{method:'POST',headers:{'Content-Type':'application/json','X-EDA':'1'},body:JSON.stringify(data)}:{cache:'no-store'})
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Vuelve a intentarlo.')
 return result
}
session().then(info=>{
 if(info.signedIn)return location.replace('/')
 document.querySelector('.selector').hidden=info.local&&!info.registered
 el('where').textContent=info.local?(info.registered?'Cuenta local de este PC':'Tu cuenta protegerá el progreso que ya tienes en este PC.'):'Cuenta independiente · Usa la misma en el iPad y en el PC. No uses la contraseña de tu correo.'
 selectMode(info.local&&!info.registered)
}).catch(()=>{el('error').textContent='No hay conexión. Vuelve a cargar la página.'})
form.onsubmit=async event=>{
 event.preventDefault()
 const submit=form.querySelector('.submit')
 submit.disabled=true
 try{
  await session({...Object.fromEntries(new FormData(form)),remember:form.elements.remember.checked,action:registering?'register':'login'})
  localStorage.setItem('eda-logout',String(Date.now()))
  location.replace('/')
 }catch(error){el('error').textContent=error.message}
 finally{submit.disabled=false}
}
